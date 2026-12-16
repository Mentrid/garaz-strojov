import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SignJWT, importPKCS8 } from 'jose';
import { firebaseConfig } from '../src/firebase-config.js';
import {
  CATEGORY_GROUPS,
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  ALL_SUBCATEGORY_IDS,
  normalizeTaxonomyPair,
  getSubcategoryMeta,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  applyDeterministicCategoryRules,
  normalizeAlternativeSubcategories,
  normalizeCandidateModels,
  formatVisualCluesText,
  normalizeLegoMetadata,
} from '../src/categories.js';

export const DAILY_LIMIT = 10;
const UNLIMITED_EMAIL = 'ipistej@gmail.com';
const DEFAULT_PROJECT_ID = firebaseConfig.projectId || 'garaz-strojov';
const IDENTITY_TOOLKIT_LOOKUP_URL =
  'https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const FIRESTORE_REST_BASE = 'https://firestore.googleapis.com/v1/projects';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIRESTORE_OAUTH_SCOPE = 'https://www.googleapis.com/auth/datastore';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

// Primary & sole model for two-step machine identification pipeline: gemini-4-neon
export const PRIMARY_MODEL = 'gemini-4-neon';
const SERVER_MODEL_CHAIN = [PRIMARY_MODEL];
const ESCALATION_MODEL_CHAIN = [];
export const ESCALATION_CONFIDENCE_THRESHOLD = 0.85;
const PRIMARY_RETRY_DELAY_MS = 600;
const GEMINI_REQUEST_TIMEOUT_MS = 50000;
const STEP2_REQUEST_TIMEOUT_MS = 25000;
export const STEP1_MAX_OUTPUT_TOKENS = 8192;
export const STEP2_MAX_OUTPUT_TOKENS = 8192;
const PRO_ESCALATION_TIMEOUT_MS = 40000;

const REBRICKABLE_API_BASE = 'https://rebrickable.com/api/v3/lego';
export const REBRICKABLE_TIMEOUT_MS = 6000;
export const REBRICKABLE_MIN_INTERVAL_MS = 1000;
export const REBRICKABLE_MAX_SEARCH_REQUESTS = 2;
export const REBRICKABLE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const LEGO_CATALOG_CACHE_COLLECTION = 'lego_catalog_cache';
export const LEGO_WEB_SEARCH_MIN_TIMEOUT_MS = 8000;
export const LEGO_WEB_SEARCH_MAX_TIMEOUT_MS = 16000;
export const LEGO_WEB_SEARCH_TIMEOUT_MS = LEGO_WEB_SEARCH_MAX_TIMEOUT_MS;
export const LEGO_WEB_SEARCH_MAX_OUTPUT_TOKENS = 4096;
export const LEGO_WEB_SEARCH_FALLBACK_MODEL = 'gemini-2.5-flash';
export const LEGO_WEB_SEARCH_RETRY_DELAY_MS = 450;
export const REQUEST_BUDGET_MS = 55000;
export const STEP2_BUDGET_RESERVE_MS = 14000;
export const LEGO_WEB_SEARCH_MIN_REMAINING_MS =
  STEP2_BUDGET_RESERVE_MS + LEGO_WEB_SEARCH_MIN_TIMEOUT_MS;

/**
 * Dynamicky vypočíta timeout pre LEGO Web Search (Google Grounding) z 55 s rozpočtu requestu:
 * vyhradí bezpečnú rezervu pre Krok 2 (14 000 ms) a Web Searchu pridelí
 * `Math.min(16000, Math.max(8000, remainingMs - 14000))`.
 * Ak zostávajúci čas nestačí na rezervu + minimálny timeout, Web Search preskočí s presným dôvodom.
 */
export function computeLegoWebSearchBudget(
  remainingMs,
  {
    reserveMs = STEP2_BUDGET_RESERVE_MS,
    minTimeoutMs = LEGO_WEB_SEARCH_MIN_TIMEOUT_MS,
    maxTimeoutMs = LEGO_WEB_SEARCH_MAX_TIMEOUT_MS,
    envTimeoutOverrideMs = null,
  } = {}
) {
  const safeRemaining = Number.isFinite(Number(remainingMs))
    ? Math.max(0, Math.round(Number(remainingMs)))
    : 0;
  const safeReserve = Math.max(0, Math.round(Number(reserveMs) || STEP2_BUDGET_RESERVE_MS));
  const safeMin = Math.max(1000, Math.round(Number(minTimeoutMs) || LEGO_WEB_SEARCH_MIN_TIMEOUT_MS));
  const safeMax = Math.max(
    safeMin,
    Math.round(Number(maxTimeoutMs) || LEGO_WEB_SEARCH_MAX_TIMEOUT_MS)
  );

  const hasEnvOverride =
    envTimeoutOverrideMs !== null &&
    envTimeoutOverrideMs !== undefined &&
    String(envTimeoutOverrideMs).trim() !== '' &&
    Number.isFinite(Number(envTimeoutOverrideMs)) &&
    Number(envTimeoutOverrideMs) >= 1000;
  const effectiveMax = hasEnvOverride
    ? Math.min(safeMax, Math.round(Number(envTimeoutOverrideMs)))
    : safeMax;
  const effectiveMin = hasEnvOverride ? Math.min(safeMin, effectiveMax) : safeMin;
  const requiredMinRemainingMs = safeReserve + effectiveMin;

  if (safeRemaining < requiredMinRemainingMs) {
    return {
      allowed: false,
      timeoutMs: 0,
      remainingMs: safeRemaining,
      reserveMs: safeReserve,
      requiredMinRemainingMs,
      reason: `Zostávajúci rozpočet ${safeRemaining} ms nestačí na rezervu Kroku 2 (${safeReserve} ms) + min. timeout Web Searchu (${effectiveMin} ms)`,
    };
  }

  const dynamicTimeoutMs = Math.min(
    effectiveMax,
    Math.max(effectiveMin, safeRemaining - safeReserve)
  );
  return {
    allowed: true,
    timeoutMs: dynamicTimeoutMs,
    remainingMs: safeRemaining,
    reserveMs: safeReserve,
    requiredMinRemainingMs,
    reason: null,
  };
}

// Anti-abuse guard for 1 free ambiguity retry with a 2nd photo (15 min TTL, max 1x per ambiguous 1st result)
const AMBIGUITY_RETRY_TTL_MS = 15 * 60 * 1000;
const consumedAmbiguityNonces = new Map();
const pendingAmbiguousSessionByUid = new Map();

export function resetAmbiguityRetryGuardForTests() {
  consumedAmbiguityNonces.clear();
  pendingAmbiguousSessionByUid.clear();
}

function pruneAmbiguityRetryMaps(nowMs = Date.now()) {
  for (const [nonce, exp] of consumedAmbiguityNonces.entries()) {
    if (!Number.isFinite(exp) || exp <= nowMs) {
      consumedAmbiguityNonces.delete(nonce);
    }
  }
  for (const [uidKey, rec] of pendingAmbiguousSessionByUid.entries()) {
    if (!rec || !Number.isFinite(rec.expiresAtMs) || rec.expiresAtMs <= nowMs) {
      pendingAmbiguousSessionByUid.delete(uidKey);
    }
  }
}

function getAmbiguityTokenSecret() {
  return (
    process.env.AMBIGUITY_RETRY_SECRET ||
    process.env.GEMINI_API_KEY ||
    process.env.FIREBASE_WEB_API_KEY ||
    DEFAULT_PROJECT_ID
  );
}

function issueAmbiguityRetryToken(uid, nowMs = Date.now()) {
  if (!uid) return '';
  pruneAmbiguityRetryMaps(nowMs);
  const exp = nowMs + AMBIGUITY_RETRY_TTL_MS;
  const nonce = randomBytes(10).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ uid: String(uid), exp, nonce }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', getAmbiguityTokenSecret())
    .update(payload)
    .digest('base64url');
  pendingAmbiguousSessionByUid.set(String(uid), { expiresAtMs: exp, nonce });
  return `${payload}.${sig}`;
}

function consumeAmbiguityRetryEligibility(uid, token, nowMs = Date.now()) {
  if (!uid) return { granted: false, reason: 'missing_uid' };
  const uidStr = String(uid);
  pruneAmbiguityRetryMaps(nowMs);

  const cleanToken = typeof token === 'string' ? token.trim() : '';
  if (cleanToken) {
    const dotIdx = cleanToken.indexOf('.');
    if (dotIdx <= 0 || dotIdx === cleanToken.length - 1) {
      return { granted: false, reason: 'invalid_token_format' };
    }
    const payloadB64 = cleanToken.slice(0, dotIdx);
    const sigB64 = cleanToken.slice(dotIdx + 1);
    const expectedSigB64 = createHmac('sha256', getAmbiguityTokenSecret())
      .update(payloadB64)
      .digest('base64url');

    const sigBuf = Buffer.from(sigB64, 'utf8');
    const expBuf = Buffer.from(expectedSigB64, 'utf8');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { granted: false, reason: 'invalid_token_signature' };
    }

    let decoded;
    try {
      decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
      return { granted: false, reason: 'invalid_token_payload' };
    }

    if (
      !decoded ||
      decoded.uid !== uidStr ||
      !decoded.nonce ||
      !Number.isFinite(Number(decoded.exp)) ||
      Number(decoded.exp) <= nowMs
    ) {
      return { granted: false, reason: 'expired_or_mismatched_token' };
    }

    const nonceKey = `${uidStr}:${decoded.nonce}`;
    if (consumedAmbiguityNonces.has(nonceKey)) {
      return { granted: false, reason: 'replayed_token' };
    }

    consumedAmbiguityNonces.set(nonceKey, Number(decoded.exp));
    pendingAmbiguousSessionByUid.delete(uidStr);
    return { granted: true, reason: 'token_verified' };
  }

  // Fallback for warm-instance callers without token: allow max 1 free retry per ambiguous 1st result
  const pending = pendingAmbiguousSessionByUid.get(uidStr);
  if (pending && Number.isFinite(pending.expiresAtMs) && pending.expiresAtMs > nowMs) {
    pendingAmbiguousSessionByUid.delete(uidStr);
    if (pending.nonce) {
      consumedAmbiguityNonces.set(`${uidStr}:${pending.nonce}`, pending.expiresAtMs);
    }
    return { granted: true, reason: 'session_verified' };
  }

  return { granted: false, reason: 'no_pending_ambiguity' };
}

// Official Rebrickable root theme IDs for common LEGO construction/machine series
export const KNOWN_REBRICKABLE_THEME_IDS = {
  city: 52,
  technic: 1,
  duplo: 504,
  creator: 22,
  'creator 3-in-1': 672,
  'speed champions': 601,
  friends: 494,
};

// Warm in-memory cache for Rebrickable theme metadata (theme_id -> { id, name, parent_id })
const rebrickableThemeCache = new Map();

export function resetRebrickableThemeCacheForTests() {
  rebrickableThemeCache.clear();
}

// Warm in-memory cache for local static LEGO catalog (`api/_data/lego-catalog.json`)
let cachedLocalLegoCatalog = null;
let testLocalLegoCatalogOverride = null;

export function resetLocalLegoCatalogForTests() {
  cachedLocalLegoCatalog = null;
  testLocalLegoCatalogOverride = null;
}

export function setLocalLegoCatalogForTests(setsArray) {
  if (!Array.isArray(setsArray)) {
    testLocalLegoCatalogOverride = null;
    cachedLocalLegoCatalog = null;
    return;
  }
  testLocalLegoCatalogOverride = buildLocalLegoCatalogIndex(setsArray);
}

function normalizeLocalLegoEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const setNum = String(raw.set_num || '').trim();
  if (!setNum) return null;
  const setNumber = stripRebrickableSetSuffix(setNum);
  const name = String(raw.name || '').trim();
  const year =
    raw.year !== null && raw.year !== undefined && Number.isFinite(Number(raw.year))
      ? Math.trunc(Number(raw.year))
      : null;
  const numParts =
    raw.num_parts !== null &&
    raw.num_parts !== undefined &&
    Number.isFinite(Number(raw.num_parts))
      ? Math.trunc(Number(raw.num_parts))
      : null;
  const themeName =
    String(raw.theme || raw.theme_name || '').trim() || null;
  const themeId =
    raw.theme_id !== null &&
    raw.theme_id !== undefined &&
    Number.isFinite(Number(raw.theme_id))
      ? Math.trunc(Number(raw.theme_id))
      : themeName
      ? KNOWN_REBRICKABLE_THEME_IDS[themeName.toLowerCase()] || null
      : null;
  const imgUrl =
    String(raw.img_url || raw.set_img_url || '').trim() || null;
  const setUrl =
    String(raw.set_url || '').trim() ||
    `https://rebrickable.com/sets/${encodeURIComponent(setNum)}/`;

  return {
    set_num: setNum,
    setNumber,
    name,
    year,
    theme: themeName,
    theme_id: themeId,
    theme_name: themeName,
    num_parts: numParts,
    img_url: imgUrl,
    set_img_url: imgUrl,
    set_url: setUrl,
  };
}

function buildLocalLegoCatalogIndex(rawSets) {
  const sets = [];
  const bySetNum = new Map();
  for (const raw of Array.isArray(rawSets) ? rawSets : []) {
    const entry = normalizeLocalLegoEntry(raw);
    if (!entry) continue;
    sets.push(entry);
    bySetNum.set(entry.set_num.toLowerCase(), entry);
    if (entry.setNumber) {
      bySetNum.set(entry.setNumber.toLowerCase(), entry);
    }
  }
  return { sets, bySetNum };
}

export function loadLocalLegoCatalog() {
  if (process.env.LEGO_LOCAL_CATALOG_DISABLED === '1') {
    return { sets: [], bySetNum: new Map() };
  }
  if (testLocalLegoCatalogOverride) {
    return testLocalLegoCatalogOverride;
  }
  if (cachedLocalLegoCatalog) {
    return cachedLocalLegoCatalog;
  }
  try {
    const catalogUrl = new URL('./_data/lego-catalog.json', import.meta.url);
    const rawText = readFileSync(catalogUrl, 'utf8');
    const parsed = JSON.parse(rawText);
    const rawSets = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.sets)
      ? parsed.sets
      : [];
    cachedLocalLegoCatalog = buildLocalLegoCatalogIndex(rawSets);
    return cachedLocalLegoCatalog;
  } catch {
    cachedLocalLegoCatalog = { sets: [], bySetNum: new Map() };
    return cachedLocalLegoCatalog;
  }
}

/**
 * Rýchle O(1) vyhľadanie LEGO setu v lokálnom katalógu `api/_data/lego-catalog.json`
 * (0 ms, bez sieťového volania na Firestore ani Rebrickable API).
 */
export function findInLocalLegoCatalog(setNum) {
  const clean = String(setNum || '').trim();
  if (!clean) return null;
  const catalog = loadLocalLegoCatalog();
  if (!catalog || catalog.bySetNum.size === 0) return null;

  const lower = clean.toLowerCase();
  if (catalog.bySetNum.has(lower)) {
    return { ...catalog.bySetNum.get(lower) };
  }
  const stripped = stripRebrickableSetSuffix(clean).toLowerCase();
  if (stripped && catalog.bySetNum.has(stripped)) {
    return { ...catalog.bySetNum.get(stripped) };
  }
  const withSuffix = /-\d+$/.test(stripped) ? stripped : `${stripped}-1`;
  if (withSuffix && catalog.bySetNum.has(withSuffix)) {
    return { ...catalog.bySetNum.get(withSuffix) };
  }
  return null;
}

/**
 * Sanitizes REBRICKABLE_API_KEY from env vars: trims whitespace, strips surrounding quotes,
 * optional `REBRICKABLE_API_KEY=` / `Authorization:` prefixes, and repeated `key ` prefixes.
 */
export function sanitizeRebrickableApiKey(rawKey) {
  let key = String(rawKey || '').trim();
  if (!key) return '';

  for (let pass = 0; pass < 4; pass += 1) {
    const prev = key;
    key = key
      .trim()
      .replace(/^["']+|["']+$/g, '')
      .trim()
      .replace(/^REBRICKABLE_API_KEY\s*=\s*/i, '')
      .trim()
      .replace(/^authorization\s*:\s*/i, '')
      .trim()
      .replace(/^(?:key\s+)+/i, '')
      .trim()
      .replace(/^["']+|["']+$/g, '')
      .trim();
    if (key === prev) break;
  }

  return key;
}

function formatRebrickableHttpError(res, cleanKey) {
  const status = res?.status ?? 0;
  const detail =
    typeof res?.data?.detail === 'string' ? res.data.detail.trim() : '';
  if (status === 401) {
    const detailPart = detail ? `, detail="${detail}"` : '';
    return `HTTP 401, len=${cleanKey.length}${detailPart}`;
  }
  return detail ? `HTTP ${status} (${detail})` : `HTTP ${status}`;
}

function stripRebrickableSetSuffix(setNum) {
  return String(setNum || '')
    .trim()
    .replace(/^#/, '')
    .replace(/-1$/, '')
    .trim();
}

function isStep1LegoToy(step1) {
  if (!step1 || !step1.isMachine || !step1.isToyOrModel) return false;
  const brandText = [step1.brand, step1.exactName, step1.visualNotes]
    .filter(Boolean)
    .join(' ');
  return /\blego\b/i.test(brandText);
}

function resolveRebrickableMinIntervalMs(overrideMs = null) {
  const raw = Number(
    overrideMs ??
      process.env.REBRICKABLE_MIN_INTERVAL_MS ??
      REBRICKABLE_MIN_INTERVAL_MS
  );
  if (!Number.isFinite(raw) || raw < 0) return REBRICKABLE_MIN_INTERVAL_MS;
  return Math.min(Math.round(raw), 5000);
}

/**
 * Vytvorí zdieľaný kontext pre Rebrickable volania v rámci 1 HTTP requestu:
 * stráži 1 req/s rozostup, okamžité zastavenie pri HTTP 429, zoznam overovaných setov a Firestore cache prístup.
 */
export function createRebrickableContext({
  minIntervalMs = null,
  maxSearchRequests = REBRICKABLE_MAX_SEARCH_REQUESTS,
  firestoreAuth = null,
} = {}) {
  return {
    lastRequestAtMs: 0,
    requestCount: 0,
    searchRequestCount: 0,
    maxSearchRequests: Math.max(1, Number(maxSearchRequests) || REBRICKABLE_MAX_SEARCH_REQUESTS),
    minIntervalMs: resolveRebrickableMinIntervalMs(minIntervalMs),
    rateLimited: false,
    rateLimitError: null,
    localCatalogHit: false,
    cacheHit: false,
    cacheSaved: false,
    checkedSetNums: [],
    firestoreAuth: firestoreAuth || null,
  };
}

function recordCheckedSetNum(ctx, setNum) {
  if (!ctx || !setNum) return;
  const normalized = String(setNum).trim();
  if (!normalized) return;
  if (!Array.isArray(ctx.checkedSetNums)) {
    ctx.checkedSetNums = [];
  }
  if (!ctx.checkedSetNums.includes(normalized)) {
    ctx.checkedSetNums.push(normalized);
  }
}

export function resolveRebrickableLookupSource({
  localCatalogHit = false,
  cacheHit = false,
  requestCount = 0,
} = {}) {
  const liveCount = Number(requestCount) || 0;
  if (liveCount > 0 && (localCatalogHit || cacheHit)) return 'mixed';
  if (liveCount > 0) return 'live_api';
  if (localCatalogHit && cacheHit) return 'mixed';
  if (localCatalogHit) return 'local';
  if (cacheHit) return 'firestore_cache';
  return 'none';
}

function stripKeyQueryParamFromUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    if (parsed.searchParams.has('key')) {
      parsed.searchParams.delete('key');
    }
    return parsed.toString();
  } catch {
    return String(rawUrl || '').replace(/([?&])key=[^&]*(&?)/gi, (_, p1, p2) =>
      p1 === '?' && p2 ? '?' : p2 ? p1 : ''
    );
  }
}

function isUnfilteredRebrickableSetsListUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    const pathname = parsed.pathname.replace(/\/+$/, '');
    if (pathname === '/api/v3/lego/sets') {
      const searchVal = String(parsed.searchParams.get('search') || '').trim();
      return !searchVal;
    }
    return false;
  } catch {
    return false;
  }
}

export async function fetchRebrickableJson(url, cleanKey, timeoutMs, ctx = null) {
  const safeUrl = stripKeyQueryParamFromUrl(url);
  if (isUnfilteredRebrickableSetsListUrl(safeUrl)) {
    return {
      ok: false,
      status: 400,
      blockedEmptySearch: true,
      rateLimited: false,
      data: { detail: 'Zakázané volanie /api/v3/lego/sets/ bez parametra search' },
    };
  }
  if (ctx?.rateLimited) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      skippedAfter429: true,
      data: null,
    };
  }

  let effectiveTimeout = Math.max(200, Math.round(Number(timeoutMs) || REBRICKABLE_TIMEOUT_MS));

  // Rešpektuj rate limit Rebrickable API (1 req/s) medzi sekvenčnými volaniami v rámci requestu
  if (ctx && ctx.lastRequestAtMs > 0 && ctx.minIntervalMs > 0) {
    const elapsedSinceLast = Date.now() - ctx.lastRequestAtMs;
    const waitMs = ctx.minIntervalMs - elapsedSinceLast;
    if (waitMs > 0) {
      if (effectiveTimeout <= waitMs + 250) {
        return {
          ok: false,
          status: 0,
          timeout: true,
          data: null,
          error: `Nedostatok časovej rezervy pre 1 req/s rozostup Rebrickable (${effectiveTimeout} ms)`,
        };
      }
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      effectiveTimeout = Math.max(200, effectiveTimeout - waitMs);
    }
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }, effectiveTimeout)
    : null;

  if (ctx) {
    ctx.lastRequestAtMs = Date.now();
    ctx.requestCount += 1;
  }

  try {
    const res = await fetch(safeUrl, {
      method: 'GET',
      headers: {
        Authorization: `key ${cleanKey}`,
        Accept: 'application/json',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    const data = await res.json().catch(() => null);

    if (res.status === 429 && ctx) {
      ctx.rateLimited = true;
      ctx.rateLimitError = formatRebrickableHttpError(
        { status: 429, data },
        cleanKey
      );
    }

    return {
      ok: res.ok,
      status: res.status,
      rateLimited: res.status === 429,
      data,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const SLOVAK_TO_ENGLISH_LEGO_TERMS = [
  [/recyklacn\w*\s*(?:auto|vozidl\w*|naklad\w*)?/i, 'recycling truck'],
  [/smetiarsk\w*\s*(?:auto|vozidl\w*|naklad\w*)?|odpad\w*\s*auto/i, 'garbage truck'],
  [/traktor[\s-]*bager/i, 'backhoe loader'],
  [/domiesavac|miesack\w*\s*(?:betonu)?/i, 'cement mixer'],
  [/autozeriav|mobiln\w*\s*zeriav|vezov\w*\s*zeriav|zeriav/i, 'crane'],
  [/buldozer|dozer/i, 'bulldozer'],
  [/sklapac|vyklapac|damper/i, 'dump truck'],
  [/celn\w*\s*nakladac|kolesov\w*\s*nakladac|smykov\w*\s*nakladac|nakladac/i, 'wheel loader'],
  [/minibager|minirypadlo|rypadlo|bager/i, 'excavator'],
  [/cestn\w*\s*valec|valec/i, 'steamroller'],
  [/kombajn|rezack\w*/i, 'harvester'],
  [/traktor/i, 'tractor'],
  [/hasicsk\w*/i, 'fire truck'],
  [/policajn\w*/i, 'police'],
  [/sanitk\w*/i, 'ambulance'],
  [/snez\w*\s*pluh|ratrak/i, 'snow groomer'],
  [/zametac\w*/i, 'street sweeper'],
  [/vysokozdvizn\w*|jasterk\w*/i, 'forklift'],
  [/odtahov\w*/i, 'tow truck'],
  [/lesn\w*/i, 'forestry'],
  [/tahac|kamion|nakladn\w*\s*auto/i, 'truck'],
];

function stripSlovakDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function translateSlovakLegoTerm(text) {
  const ascii = stripSlovakDiacritics(text).trim();
  if (!ascii) return '';
  for (const [pattern, englishTerm] of SLOVAK_TO_ENGLISH_LEGO_TERMS) {
    if (pattern.test(ascii)) {
      return englishTerm;
    }
  }
  return '';
}

function cleanRawLegoSearchText(text) {
  return String(text || '')
    .replace(/\blego\b/gi, '')
    .replace(/\b(city|technic|duplo|creator|friends|speed\s+champions)\b/gi, '')
    .replace(/\b\d{4,6}(?:-\d{1,2})?\b/g, '')
    .replace(/[()[\],;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Odvodí čistý anglický vyhľadávací výraz (`search`) pre `GET /api/v3/lego/sets/` z výstupu Kroku 1.
 * Ak Krok 1 nevyplnil `legoSearchQuery` (alebo vrátil len slovenský typ stroja), bezpečne ho preloží
 * na anglický výraz (napr. `recycling truck`, `garbage truck`, `excavator`).
 */
export function deriveEnglishLegoSearchQuery(step1 = {}) {
  const rawQuery = cleanRawLegoSearchText(step1?.legoSearchQuery || '');
  if (rawQuery) {
    const translatedRaw = translateSlovakLegoTerm(rawQuery);
    if (translatedRaw) return translatedRaw;
    return rawQuery;
  }

  const fromName = cleanRawLegoSearchText(step1?.exactName || step1?.model || '');
  if (fromName) {
    const translatedName = translateSlovakLegoTerm(fromName);
    if (translatedName) return translatedName;
    // Ak je očistený názov bez diakritiky a vyzerá ako anglický text (aspoň 3 znaky písmen), použime ho
    if (/^[a-zA-Z0-9\s\-/&+]+$/.test(fromName) && /[a-zA-Z]{3,}/.test(fromName)) {
      return fromName;
    }
  }

  const slovakSources = [
    step1?.machineType,
    step1?.exactName,
    step1?.model,
    step1?.visualNotes,
    step1?.visualCues?.workTool,
    ...(Array.isArray(step1?.candidateModels)
      ? step1.candidateModels.map((c) =>
          typeof c === 'string' ? c : `${c?.name || ''} ${c?.hint || ''}`
        )
      : []),
  ];
  for (const src of slovakSources) {
    const translated = translateSlovakLegoTerm(src);
    if (translated) return translated;
  }

  // Posledný fallback: ak candidateModels obsahuje anglický názov modelu (napr. "LEGO City 60386 Recycling Truck")
  if (Array.isArray(step1?.candidateModels)) {
    for (const cand of step1.candidateModels) {
      const nameStr = typeof cand === 'string' ? cand : cand?.name || '';
      const cleaned = cleanRawLegoSearchText(nameStr);
      if (cleaned && /^[a-zA-Z0-9\s\-/&+]+$/.test(cleaned) && /[a-zA-Z]{3,}/.test(cleaned)) {
        return cleaned;
      }
    }
  }

  return '';
}

function resolveRebrickableThemeIdFromStep1(step1 = {}) {
  const directKey = String(step1?.legoSeries || '')
    .trim()
    .toLowerCase();
  if (directKey && KNOWN_REBRICKABLE_THEME_IDS[directKey]) {
    return KNOWN_REBRICKABLE_THEME_IDS[directKey];
  }

  const probeTexts = [
    step1?.exactName,
    step1?.model,
    step1?.brand,
    ...(Array.isArray(step1?.candidateModels)
      ? step1.candidateModels.map((c) => (typeof c === 'string' ? c : c?.name || ''))
      : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  for (const [seriesKey, themeId] of Object.entries(KNOWN_REBRICKABLE_THEME_IDS)) {
    const escaped = seriesKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(probeTexts)) {
      return themeId;
    }
  }
  return null;
}

/**
 * Extrahuje 4–5-ciferné čísla LEGO setov z `step1.candidateModels` (napr. `LEGO City 60386`, `LEGO City 60118`)
 * a normalizuje ich do Rebrickable formátu `XXXXX-1`. Ignoruje roky vydania (1950–2035 bez `-1` prípony).
 */
export function extractCandidateLegoSetNumbers(step1 = {}) {
  const candidates = Array.isArray(step1?.candidateModels) ? step1.candidateModels : [];
  if (candidates.length === 0) return [];

  const result = [];
  const seen = new Set();

  const tryAddToken = (rawToken) => {
    const token = String(rawToken || '').trim();
    if (!token) return;
    const match = token.match(/^(\d{4,5})(?:-(\d{1,2}))?$/);
    if (!match) return;
    const digits = match[1];
    const explicitSuffix = match[2] || null;
    const numericVal = Number(digits);
    // Ochrana proti zámene roku vydania (napr. 2016, 2023, 2026) za 4-ciferné číslo setu
    if (!explicitSuffix && digits.length === 4 && numericVal >= 1950 && numericVal <= 2035) {
      return;
    }
    const normalized = explicitSuffix ? `${digits}-${explicitSuffix}` : `${digits}-1`;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  };

  for (const item of candidates) {
    const textParts =
      typeof item === 'string'
        ? [item]
        : [item?.name || '', item?.hint || ''];
    for (const part of textParts) {
      const str = String(part || '');
      if (!str) continue;
      const matches = str.match(/\b\d{4,5}(?:-\d{1,2})?\b/g) || [];
      for (const m of matches) {
        tryAddToken(m);
      }
    }
  }

  return result.slice(0, 4);
}

/**
 * Zostaví cielenú URL pre `GET /api/v3/lego/sets/` s chytrými filtrami:
 * `search`, `theme_id`, `min_year`, `max_year`, `min_parts`, `max_parts`, `ordering=-year`, `page_size=20`.
 * Nikdy nevracia URL bez `search` parametra a nikdy nevkladá API kľúč do query parametrov URL.
 */
export function buildRebrickableSetsSearchUrl(
  step1 = {},
  { includeTheme = true, includeSmartFilters = true, pageSize = 20 } = {}
) {
  const searchQuery = deriveEnglishLegoSearchQuery(step1);
  if (!searchQuery) {
    return {
      url: null,
      query: '',
      filters: null,
    };
  }

  const knownThemeId = includeTheme ? resolveRebrickableThemeIdFromStep1(step1) : null;

  const safePageSize = Math.max(1, Math.min(Number(pageSize) || 20, 50));
  const params = new URLSearchParams();
  params.set('search', searchQuery);
  params.set('ordering', '-year');
  params.set('page_size', String(safePageSize));

  const appliedFilters = {
    search: searchQuery,
    ordering: '-year',
    page_size: safePageSize,
  };

  if (knownThemeId) {
    params.set('theme_id', String(knownThemeId));
    appliedFilters.theme_id = knownThemeId;
  }

  if (includeSmartFilters) {
    const currentYear = new Date().getUTCFullYear();
    const rawMinYear = Number(step1?.minYearEstimate);
    const rawMaxYear = Number(step1?.maxYearEstimate);
    const exactYear = Number(step1?.legoReleaseYear);

    let minYear =
      Number.isFinite(rawMinYear) && rawMinYear >= 1958 && rawMinYear <= currentYear + 1
        ? Math.trunc(rawMinYear)
        : Number.isFinite(exactYear) && exactYear >= 1958 && exactYear <= currentYear + 1
        ? Math.max(1958, Math.trunc(exactYear) - 1)
        : null;
    let maxYear =
      Number.isFinite(rawMaxYear) && rawMaxYear >= 1958 && rawMaxYear <= currentYear + 1
        ? Math.trunc(rawMaxYear)
        : Number.isFinite(exactYear) && exactYear >= 1958 && exactYear <= currentYear + 1
        ? Math.trunc(exactYear)
        : null;
    if (minYear !== null && maxYear !== null && minYear > maxYear) {
      maxYear = null;
    }
    if (minYear !== null) {
      params.set('min_year', String(minYear));
      appliedFilters.min_year = minYear;
    }
    if (maxYear !== null) {
      params.set('max_year', String(maxYear));
      appliedFilters.max_year = maxYear;
    }

    const rawMinParts = Number(step1?.minPartsEstimate);
    const rawMaxParts = Number(step1?.maxPartsEstimate);
    const minParts =
      Number.isFinite(rawMinParts) && rawMinParts >= 1 && rawMinParts <= 20000
        ? Math.trunc(rawMinParts)
        : null;
    const maxParts =
      Number.isFinite(rawMaxParts) && rawMaxParts >= 1 && rawMaxParts <= 25000
        ? Math.trunc(rawMaxParts)
        : null;
    if (minParts !== null && (maxParts === null || minParts <= maxParts)) {
      params.set('min_parts', String(minParts));
      appliedFilters.min_parts = minParts;
    }
    if (maxParts !== null && (minParts === null || maxParts >= minParts)) {
      params.set('max_parts', String(maxParts));
      appliedFilters.max_parts = maxParts;
    }
  }

  return {
    url: `${REBRICKABLE_API_BASE}/sets/?${params.toString()}`,
    query: searchQuery,
    filters: appliedFilters,
  };
}

/**
 * Zostaví dávkovú URL pre detail viacerých dielikov (`part_nums=...&inc_color_details=0`),
 * aby boli odpovede malé a rýchle (1 request namiesto N).
 */
export function buildRebrickablePartDetailsUrl(partNums = []) {
  const cleaned = (Array.isArray(partNums) ? partNums : [partNums])
    .map((p) => String(p || '').trim())
    .filter((p) => /^[0-9a-zA-Z._-]+$/.test(p))
    .slice(0, 20);
  if (cleaned.length === 0) return null;
  const params = new URLSearchParams({
    part_nums: cleaned.join(','),
    inc_color_details: '0',
  });
  return `${REBRICKABLE_API_BASE}/parts/?${params.toString()}`;
}

/**
 * Zostaví URL pre dieliky setu s `inc_color_details=0` pre minimalizáciu veľkosti payloadu.
 */
export function buildRebrickableSetPartsUrl(setNum, { pageSize = 20 } = {}) {
  const cleanSetNum = String(setNum || '').trim();
  if (!cleanSetNum) return null;
  const safePageSize = Math.max(1, Math.min(Number(pageSize) || 20, 100));
  const params = new URLSearchParams({
    inc_color_details: '0',
    page_size: String(safePageSize),
  });
  return `${REBRICKABLE_API_BASE}/sets/${encodeURIComponent(cleanSetNum)}/parts/?${params.toString()}`;
}

/**
 * Dávkové načítanie metadát viacerých dielikov cez `GET /api/v3/lego/parts/?part_nums=...&inc_color_details=0`.
 */
export async function lookupRebrickablePartsBatch({
  partNums = [],
  apiKey,
  timeoutMs = REBRICKABLE_TIMEOUT_MS,
  ctx = null,
} = {}) {
  const cleanKey = sanitizeRebrickableApiKey(apiKey);
  const url = buildRebrickablePartDetailsUrl(partNums);
  if (!cleanKey || !url) {
    return { ok: false, status: 'skipped', parts: [], rateLimited: Boolean(ctx?.rateLimited) };
  }
  if (ctx?.rateLimited) {
    return { ok: false, status: 'rate_limited', parts: [], rateLimited: true };
  }
  const res = await fetchRebrickableJson(url, cleanKey, timeoutMs, ctx);
  if (res.rateLimited || res.status === 429) {
    return {
      ok: false,
      status: 'rate_limited',
      parts: [],
      rateLimited: true,
      error: formatRebrickableHttpError(res, cleanKey),
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      status: 'error',
      parts: [],
      rateLimited: false,
      error: formatRebrickableHttpError(res, cleanKey),
    };
  }
  return {
    ok: true,
    status: 'ok',
    parts: Array.isArray(res.data?.results) ? res.data.results : [],
    rateLimited: false,
  };
}

/**
 * Spätné hľadanie LEGO setov podľa viditeľného `element_id` alebo dvojice (`part_num`, `color_id`):
 * - `/api/v3/lego/elements/{element_id}/` → získa `part_num` a `color_id`
 * - `/api/v3/lego/parts/{part_num}/colors/{color_id}/sets/` → zúži kandidátske sety.
 */
export async function lookupRebrickableSetsByElementOrPart({
  elementId = null,
  partNum = null,
  colorId = null,
  step1 = {},
  apiKey,
  timeoutMs = REBRICKABLE_TIMEOUT_MS,
  ctx = null,
} = {}) {
  const cleanKey = sanitizeRebrickableApiKey(apiKey);
  const cleanElementId =
    typeof elementId === 'string' || typeof elementId === 'number'
      ? String(elementId).trim().replace(/[^0-9a-zA-Z_-]/g, '')
      : '';
  let resolvedPartNum =
    typeof partNum === 'string' && partNum.trim()
      ? partNum.trim().replace(/[^0-9a-zA-Z._-]/g, '')
      : '';
  let resolvedColorId =
    colorId !== null && colorId !== undefined && Number.isFinite(Number(colorId))
      ? Math.trunc(Number(colorId))
      : null;

  if (!cleanKey || (!cleanElementId && (!resolvedPartNum || resolvedColorId === null))) {
    return {
      called: false,
      status: 'skipped',
      sets: [],
      partNum: resolvedPartNum || null,
      colorId: resolvedColorId,
      rateLimited: Boolean(ctx?.rateLimited),
      error: null,
    };
  }

  if (ctx?.rateLimited) {
    return {
      called: false,
      status: 'rate_limited',
      sets: [],
      partNum: resolvedPartNum || null,
      colorId: resolvedColorId,
      rateLimited: true,
      error: ctx.rateLimitError || 'HTTP 429',
    };
  }

  const deadlineMs = performance.now() + Math.max(500, Number(timeoutMs) || REBRICKABLE_TIMEOUT_MS);

  try {
    // 1. Ak máme element_id, prelož ho na part_num + color_id cez /elements/{element_id}/
    if (cleanElementId && (!resolvedPartNum || resolvedColorId === null)) {
      const rem1 = deadlineMs - performance.now();
      if (rem1 <= 200) {
        return {
          called: true,
          status: 'timeout',
          sets: [],
          partNum: null,
          colorId: null,
          rateLimited: false,
          error: 'Element lookup timeout',
        };
      }
      const elRes = await fetchRebrickableJson(
        `${REBRICKABLE_API_BASE}/elements/${encodeURIComponent(cleanElementId)}/`,
        cleanKey,
        rem1,
        ctx
      );
      if (elRes.rateLimited || elRes.status === 429) {
        return {
          called: true,
          status: 'rate_limited',
          sets: [],
          partNum: null,
          colorId: null,
          rateLimited: true,
          error: formatRebrickableHttpError(elRes, cleanKey),
        };
      }
      if (!elRes.ok || !elRes.data) {
        return {
          called: true,
          status: elRes.status === 404 ? 'no_match' : 'error',
          sets: [],
          partNum: null,
          colorId: null,
          rateLimited: false,
          error: elRes.status === 404 ? null : formatRebrickableHttpError(elRes, cleanKey),
        };
      }
      if (!resolvedPartNum && typeof elRes.data?.part?.part_num === 'string') {
        resolvedPartNum = elRes.data.part.part_num.trim();
      }
      if (
        resolvedColorId === null &&
        elRes.data?.color?.id !== null &&
        elRes.data?.color?.id !== undefined &&
        Number.isFinite(Number(elRes.data.color.id))
      ) {
        resolvedColorId = Math.trunc(Number(elRes.data.color.id));
      }
    }

    if (!resolvedPartNum || resolvedColorId === null) {
      return {
        called: true,
        status: 'no_match',
        sets: [],
        partNum: resolvedPartNum || null,
        colorId: resolvedColorId,
        rateLimited: Boolean(ctx?.rateLimited),
        error: null,
      };
    }

    // 2. Zúž kandidátske sety cez /parts/{part_num}/colors/{color_id}/sets/
    const rem2 = deadlineMs - performance.now();
    if (rem2 <= 200) {
      return {
        called: true,
        status: 'timeout',
        sets: [],
        partNum: resolvedPartNum,
        colorId: resolvedColorId,
        rateLimited: false,
        error: 'Part-color sets lookup timeout',
      };
    }

    const setsParams = new URLSearchParams({
      ordering: '-year',
      page_size: '20',
    });
    const setsRes = await fetchRebrickableJson(
      `${REBRICKABLE_API_BASE}/parts/${encodeURIComponent(
        resolvedPartNum
      )}/colors/${encodeURIComponent(resolvedColorId)}/sets/?${setsParams.toString()}`,
      cleanKey,
      rem2,
      ctx
    );

    if (setsRes.rateLimited || setsRes.status === 429) {
      return {
        called: true,
        status: 'rate_limited',
        sets: [],
        partNum: resolvedPartNum,
        colorId: resolvedColorId,
        rateLimited: true,
        error: formatRebrickableHttpError(setsRes, cleanKey),
      };
    }

    if (!setsRes.ok) {
      return {
        called: true,
        status: setsRes.status === 404 ? 'no_match' : 'error',
        sets: [],
        partNum: resolvedPartNum,
        colorId: resolvedColorId,
        rateLimited: false,
        error: setsRes.status === 404 ? null : formatRebrickableHttpError(setsRes, cleanKey),
      };
    }

    let rawSets = Array.isArray(setsRes.data?.results) ? setsRes.data.results : [];

    // Lokálne zúženie podľa odhadovaného roku/počtu dielikov z Kroku 1 (ak zostane aspoň 1 zhoda)
    const minY = Number(step1?.minYearEstimate);
    const maxY = Number(step1?.maxYearEstimate);
    const minP = Number(step1?.minPartsEstimate);
    const maxP = Number(step1?.maxPartsEstimate);
    const narrowed = rawSets.filter((s) => {
      const y = Number(s?.year);
      const p = Number(s?.num_parts);
      if (Number.isFinite(minY) && minY >= 1958 && Number.isFinite(y) && y < minY) return false;
      if (Number.isFinite(maxY) && maxY >= 1958 && Number.isFinite(y) && y > maxY) return false;
      if (Number.isFinite(minP) && minP > 0 && Number.isFinite(p) && p < minP) return false;
      if (Number.isFinite(maxP) && maxP > 0 && Number.isFinite(p) && p > maxP) return false;
      return true;
    });
    if (narrowed.length > 0) {
      rawSets = narrowed;
    }

    return {
      called: true,
      status: rawSets.length > 0 ? 'found' : 'no_match',
      sets: rawSets.slice(0, 10),
      partNum: resolvedPartNum,
      colorId: resolvedColorId,
      rateLimited: false,
      error: null,
    };
  } catch (err) {
    return {
      called: true,
      status: 'error',
      sets: [],
      partNum: resolvedPartNum || null,
      colorId: resolvedColorId,
      rateLimited: Boolean(ctx?.rateLimited),
      error: err?.message || 'Chyba spätného hľadania dielika v Rebrickable',
    };
  }
}

/**
 * Resolves a Rebrickable `theme_id` up through `parent_id` to its root LEGO series name
 * (e.g., Construction -> City) using an in-memory warm cache and per-request rate-limit guard.
 */
async function resolveRebrickableRootTheme(themeId, cleanKey, deadlineMs, ctx = null) {
  const startId = Number(themeId);
  if (!Number.isFinite(startId) || startId <= 0) return null;

  const visited = new Set();
  let currentId = startId;
  let lastValidName = null;

  for (let hop = 0; hop < 6; hop += 1) {
    if (!Number.isFinite(currentId) || currentId <= 0 || visited.has(currentId)) {
      break;
    }
    visited.add(currentId);

    let themeObj = rebrickableThemeCache.get(currentId);
    if (!themeObj) {
      if (ctx?.rateLimited) break;
      const remainingMs = deadlineMs - performance.now();
      if (remainingMs <= 150) break;
      try {
        const res = await fetchRebrickableJson(
          `${REBRICKABLE_API_BASE}/themes/${encodeURIComponent(currentId)}/`,
          cleanKey,
          remainingMs,
          ctx
        );
        if (res.rateLimited || res.status === 429 || !res.ok || !res.data || typeof res.data !== 'object') {
          break;
        }
        themeObj = {
          id: Number(res.data.id) || currentId,
          name: typeof res.data.name === 'string' ? res.data.name.trim() : '',
          parent_id:
            res.data.parent_id !== null && res.data.parent_id !== undefined
              ? Number(res.data.parent_id)
              : null,
        };
        rebrickableThemeCache.set(currentId, themeObj);
      } catch {
        break;
      }
    }

    if (themeObj.name) {
      lastValidName = themeObj.name;
    }
    if (
      themeObj.parent_id === null ||
      themeObj.parent_id === undefined ||
      !Number.isFinite(themeObj.parent_id) ||
      themeObj.parent_id <= 0
    ) {
      break;
    }
    currentId = themeObj.parent_id;
  }

  return lastValidName ? lastValidName.replace(/^lego\s+/i, '').trim() : null;
}

/**
 * Step 1b: Overenie LEGO stavebnice z Kroku 1 v 3-úrovňovom poradí:
 * 1) Lokálny katalóg `api/_data/lego-catalog.json` (0 ms, bez siete)
 * 2) Firestore cache `lego_catalog_cache` (REST API + `jose`, bez volania Rebrickable)
 * 3) Živé Rebrickable REST API v3 (1 req/s rozostup, 429 ochrana, chytré filtre, zápis noviniek do `lego_catalog_cache`).
 */
export async function lookupRebrickableCatalog(
  step1,
  apiKey,
  timeoutMs = REBRICKABLE_TIMEOUT_MS,
  ctx = null
) {
  const cleanKey = sanitizeRebrickableApiKey(apiKey);
  const rbCtx = ctx || createRebrickableContext();
  const t0 = performance.now();
  const deadlineMs = t0 + Math.max(500, Number(timeoutMs) || REBRICKABLE_TIMEOUT_MS);

  const normalizeSetEntry = async (rawSet, { resolveTheme = true } = {}) => {
    const setNum = String(rawSet?.set_num || '').trim();
    const setNumber = stripRebrickableSetSuffix(setNum);
    const name = String(rawSet?.name || '').trim();
    const year =
      rawSet?.year !== null && rawSet?.year !== undefined && Number.isFinite(Number(rawSet.year))
        ? Math.trunc(Number(rawSet.year))
        : null;
    const numParts =
      rawSet?.num_parts !== null &&
      rawSet?.num_parts !== undefined &&
      Number.isFinite(Number(rawSet.num_parts))
        ? Math.trunc(Number(rawSet.num_parts))
        : null;
    const themeId =
      rawSet?.theme_id !== null && rawSet?.theme_id !== undefined
        ? Number(rawSet.theme_id)
        : null;
    const existingThemeName =
      typeof rawSet?.theme_name === 'string' && rawSet.theme_name.trim()
        ? rawSet.theme_name.trim()
        : typeof rawSet?.theme === 'string' && rawSet.theme.trim()
        ? rawSet.theme.trim()
        : null;
    const rootTheme =
      existingThemeName ||
      (resolveTheme && cleanKey && themeId && !rbCtx.rateLimited
        ? await resolveRebrickableRootTheme(themeId, cleanKey, deadlineMs, rbCtx)
        : null);
    const imgUrl =
      typeof rawSet?.set_img_url === 'string' && rawSet.set_img_url.trim()
        ? rawSet.set_img_url.trim()
        : typeof rawSet?.img_url === 'string' && rawSet.img_url.trim()
        ? rawSet.img_url.trim()
        : null;

    return {
      set_num: setNum,
      setNumber,
      name,
      year,
      theme: rootTheme || step1.legoSeries || null,
      theme_id: themeId,
      theme_name: rootTheme || step1.legoSeries || null,
      num_parts: numParts,
      img_url: imgUrl,
      set_img_url: imgUrl,
      set_url:
        typeof rawSet?.set_url === 'string' && rawSet.set_url.trim()
          ? rawSet.set_url.trim()
          : null,
    };
  };

  const withMeta = (payload) => ({
    localCatalogHit: Boolean(rbCtx.localCatalogHit),
    cacheHit: Boolean(rbCtx.cacheHit),
    checkedSetNums: Array.isArray(rbCtx.checkedSetNums) ? [...rbCtx.checkedSetNums] : [],
    lookupSource: resolveRebrickableLookupSource({
      localCatalogHit: Boolean(rbCtx.localCatalogHit),
      cacheHit: Boolean(rbCtx.cacheHit),
      requestCount: rbCtx.requestCount,
    }),
    ...payload,
  });

  const lookupSingleSetDirect = async (setParam, { resolveTheme = true } = {}) => {
    recordCheckedSetNum(rbCtx, setParam);

    // (1) Lokálny JSON katalóg `api/_data/lego-catalog.json` (0 ms, 0 sieťových volaní)
    const localMatch = findInLocalLegoCatalog(setParam);
    if (localMatch?.set_num) {
      rbCtx.localCatalogHit = true;
      const matchedLocal = await normalizeSetEntry(localMatch, { resolveTheme: false });
      return { ok: true, source: 'local_catalog', set: matchedLocal, status: 200 };
    }

    // (2) Firestore cache `lego_catalog_cache` (pred volaním živého Rebrickable API)
    if (rbCtx.firestoreAuth) {
      const cacheBudgetMs = Math.min(1500, Math.max(0, deadlineMs - performance.now() - 250));
      if (cacheBudgetMs >= 300) {
        const cached = await readRebrickableSetCache(
          rbCtx.firestoreAuth,
          setParam,
          cacheBudgetMs
        );
        if (cached?.set_num) {
          rbCtx.cacheHit = true;
          const matchedCached = await normalizeSetEntry(cached, { resolveTheme: false });
          return { ok: true, source: 'firestore_cache', set: matchedCached, status: 200 };
        }
      }
    }

    // (3) Živé Rebrickable API `GET /api/v3/lego/sets/{set_num}/` (Authorization: key ..., 1 req/s)
    if (!cleanKey) {
      return { ok: false, skippedNoKey: true, status: 0 };
    }
    if (rbCtx.rateLimited) {
      return {
        ok: false,
        rateLimited: true,
        status: 429,
        error: rbCtx.rateLimitError || 'HTTP 429',
      };
    }

    const remainingMs = deadlineMs - performance.now();
    if (remainingMs <= 200) {
      return { ok: false, timeout: true, status: 0, error: 'Rebrickable direct lookup timeout' };
    }

    const directRes = await fetchRebrickableJson(
      `${REBRICKABLE_API_BASE}/sets/${encodeURIComponent(setParam)}/`,
      cleanKey,
      remainingMs,
      rbCtx
    );

    if (directRes.rateLimited || directRes.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        status: 429,
        error: formatRebrickableHttpError(directRes, cleanKey),
      };
    }

    if (directRes.ok && directRes.data?.set_num) {
      const matched = await normalizeSetEntry(directRes.data, { resolveTheme });
      if (rbCtx.firestoreAuth) {
        const writeBudgetMs = Math.min(1500, Math.max(0, deadlineMs - performance.now()));
        if (writeBudgetMs >= 300) {
          await writeRebrickableSetCache(rbCtx.firestoreAuth, matched, writeBudgetMs);
          rbCtx.cacheSaved = true;
        }
      }
      return { ok: true, source: 'direct_set', set: matched, status: 200 };
    }

    return {
      ok: false,
      status: directRes.status,
      error: directRes.status === 404 ? null : formatRebrickableHttpError(directRes, cleanKey),
    };
  };

  try {
    let directSetParam = null;

    // 1a. Priame overenie, ak Krok 1 rozpoznal konkrétne číslo setu (`step1.legoSetNumber`):
    //     Poradie: (1) lokálny api/_data/lego-catalog.json -> (2) Firestore lego_catalog_cache -> (3) živé Rebrickable API
    if (step1.legoSetNumber) {
      const cleanedNum = stripRebrickableSetSuffix(step1.legoSetNumber);
      directSetParam = /-\d+$/.test(cleanedNum) ? cleanedNum : `${cleanedNum}-1`;

      const directLookup = await lookupSingleSetDirect(directSetParam, { resolveTheme: true });
      if (directLookup.ok && directLookup.set) {
        return withMeta({
          called: true,
          status: 'exact_match',
          method: directLookup.source,
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: directLookup.set,
          candidates: [directLookup.set],
          rateLimited: Boolean(rbCtx.rateLimited),
          appliedFilters: null,
          requestCount: rbCtx.requestCount,
          error: null,
        });
      }
      if (directLookup.rateLimited) {
        return withMeta({
          called: true,
          status: 'rate_limited',
          method: 'direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: [],
          rateLimited: true,
          appliedFilters: null,
          requestCount: rbCtx.requestCount,
          error: directLookup.error || 'HTTP 429',
        });
      }
      if (directLookup.skippedNoKey) {
        // Ešte môžeme skúsiť lokálny katalóg / Firestore cache pre prípadné čísla z candidateModels nižšie
      } else if (directLookup.status && directLookup.status !== 404) {
        return withMeta({
          called: true,
          status: 'error',
          method: 'direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: [],
          rateLimited: false,
          appliedFilters: null,
          requestCount: rbCtx.requestCount,
          error: directLookup.error,
        });
      }
    }

    // 1b. Priame overenie 4–5-ciferných čísel setov extrahovaných z `step1.candidateModels`
    //     (napr. `LEGO City 60386`, `LEGO City 60118`) – najprv lokálny JSON, potom Firestore cache, potom živé API.
    const candidateSetNums = extractCandidateLegoSetNumbers(step1).filter(
      (num) => num !== directSetParam
    );
    if (candidateSetNums.length > 0) {
      const verifiedCandidateSets = [];
      let hitRateLimit = false;
      let rateLimitErr = null;

      for (const candSetNum of candidateSetNums) {
        if (deadlineMs - performance.now() <= 200) break;
        const candRes = await lookupSingleSetDirect(candSetNum, {
          resolveTheme: verifiedCandidateSets.length === 0,
        });
        if (candRes.ok && candRes.set) {
          verifiedCandidateSets.push(candRes.set);
        } else if (candRes.rateLimited) {
          hitRateLimit = true;
          rateLimitErr = candRes.error || rbCtx.rateLimitError || 'HTTP 429';
          break;
        }
      }

      if (verifiedCandidateSets.length > 0) {
        return withMeta({
          called: true,
          status: 'candidates',
          method: 'candidate_direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: verifiedCandidateSets,
          rateLimited: Boolean(rbCtx.rateLimited || hitRateLimit),
          appliedFilters: null,
          requestCount: rbCtx.requestCount,
          error: null,
        });
      }

      if (hitRateLimit) {
        return withMeta({
          called: true,
          status: 'rate_limited',
          method: 'candidate_direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: [],
          rateLimited: true,
          appliedFilters: null,
          requestCount: rbCtx.requestCount,
          error: rateLimitErr || 'HTTP 429',
        });
      }
    }

    if (!cleanKey) {
      return withMeta({
        called: false,
        status: 'skipped_no_key',
        method: null,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        rateLimited: false,
        appliedFilters: null,
        requestCount: rbCtx.requestCount,
        error: null,
      });
    }

    // 2. Spätné hľadanie podľa viditeľného element_id alebo part_num + color_id (ak je dostupné)
    if (
      !rbCtx.rateLimited &&
      (step1.legoElementId ||
        (step1.legoPartNum &&
          step1.legoPartColorId !== null &&
          step1.legoPartColorId !== undefined))
    ) {
      const remElMs = deadlineMs - performance.now();
      if (remElMs > 400) {
        const elLookup = await lookupRebrickableSetsByElementOrPart({
          elementId: step1.legoElementId,
          partNum: step1.legoPartNum,
          colorId: step1.legoPartColorId,
          step1,
          apiKey: cleanKey,
          timeoutMs: remElMs,
          ctx: rbCtx,
        });
        if (elLookup.rateLimited) {
          return withMeta({
            called: true,
            status: 'rate_limited',
            method: 'element_part',
            durationMs: Math.max(0, Math.round(performance.now() - t0)),
            exactMatch: null,
            candidates: [],
            rateLimited: true,
            appliedFilters: null,
            requestCount: rbCtx.requestCount,
            error: elLookup.error || 'HTTP 429',
          });
        }
        if (elLookup.sets.length > 0) {
          const normalizedSets = [];
          for (const item of elLookup.sets.slice(0, 5)) {
            if (item?.set_num) {
              normalizedSets.push(
                await normalizeSetEntry(item, {
                  resolveTheme: normalizedSets.length === 0,
                })
              );
            }
          }
          if (normalizedSets.length === 1) {
            if (rbCtx.firestoreAuth) {
              await writeRebrickableSetCache(rbCtx.firestoreAuth, normalizedSets[0], 1500);
              rbCtx.cacheSaved = true;
            }
            return withMeta({
              called: true,
              status: 'exact_match',
              method: 'element_part',
              durationMs: Math.max(0, Math.round(performance.now() - t0)),
              exactMatch: normalizedSets[0],
              candidates: normalizedSets,
              rateLimited: Boolean(rbCtx.rateLimited),
              appliedFilters: {
                ...(step1.legoElementId ? { element_id: step1.legoElementId } : {}),
                ...(elLookup.partNum ? { part_num: elLookup.partNum } : {}),
                ...(elLookup.colorId !== null ? { color_id: elLookup.colorId } : {}),
              },
              requestCount: rbCtx.requestCount,
              error: null,
            });
          }
          if (normalizedSets.length > 1) {
            return withMeta({
              called: true,
              status: 'candidates',
              method: 'element_part',
              durationMs: Math.max(0, Math.round(performance.now() - t0)),
              exactMatch: null,
              candidates: normalizedSets,
              rateLimited: Boolean(rbCtx.rateLimited),
              appliedFilters: {
                ...(step1.legoElementId ? { element_id: step1.legoElementId } : {}),
                ...(elLookup.partNum ? { part_num: elLookup.partNum } : {}),
                ...(elLookup.colorId !== null ? { color_id: elLookup.colorId } : {}),
              },
              requestCount: rbCtx.requestCount,
              error: null,
            });
          }
        }
      }
    }

    // 3. Chytré vyhľadávanie setov (`GET /api/v3/lego/sets/` s povinným `search` + `theme_id` + smart filtrami).
    //    NIKDY nevoláme `/api/v3/lego/sets/` bez `search` parametra!
    const primarySearch = buildRebrickableSetsSearchUrl(step1, {
      includeTheme: true,
      includeSmartFilters: true,
      pageSize: 20,
    });
    const searchQuery = primarySearch.query;

    if (!primarySearch.url || !searchQuery) {
      return withMeta({
        called: Boolean(step1.legoSetNumber || rbCtx.checkedSetNums.length > 0),
        status: 'no_query',
        method: 'search',
        query: '',
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        rateLimited: Boolean(rbCtx.rateLimited),
        appliedFilters: null,
        requestCount: rbCtx.requestCount,
        error: null,
      });
    }

    const runSearch = async ({ includeTheme, includeSmartFilters }) => {
      if (rbCtx.rateLimited) {
        return {
          res: { ok: false, status: 429, rateLimited: true, data: null },
          built: primarySearch,
        };
      }
      if (rbCtx.searchRequestCount >= rbCtx.maxSearchRequests) {
        return {
          res: { ok: true, status: 200, data: { results: [] }, skippedCap: true },
          built: primarySearch,
        };
      }
      const remainingMs = deadlineMs - performance.now();
      if (remainingMs <= 150) {
        throw new Error('Rebrickable search timeout');
      }
      const built = buildRebrickableSetsSearchUrl(step1, {
        includeTheme,
        includeSmartFilters,
        pageSize: 20,
      });
      if (!built.url || !built.query) {
        return {
          res: { ok: false, status: 400, blockedEmptySearch: true, data: null },
          built,
        };
      }
      rbCtx.searchRequestCount += 1;
      const res = await fetchRebrickableJson(built.url, cleanKey, remainingMs, rbCtx);
      return { res, built };
    };

    const primaryRun = await runSearch({
      includeTheme: true,
      includeSmartFilters: true,
    });
    let searchRes = primaryRun.res;
    let appliedFilters = primaryRun.built.filters;

    if (searchRes.rateLimited || searchRes.status === 429) {
      return withMeta({
        called: true,
        status: 'rate_limited',
        method: 'search',
        query: searchQuery,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        rateLimited: true,
        appliedFilters,
        requestCount: rbCtx.requestCount,
        error: formatRebrickableHttpError(searchRes, cleanKey),
      });
    }

    if (!searchRes.ok) {
      return withMeta({
        called: true,
        status: 'error',
        method: 'search',
        query: searchQuery,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        rateLimited: false,
        appliedFilters,
        requestCount: rbCtx.requestCount,
        error: formatRebrickableHttpError(searchRes, cleanKey),
      });
    }

    let rawResults = Array.isArray(searchRes.data?.results)
      ? searchRes.data.results
      : [];

    const hasSmartFilters = Boolean(
      appliedFilters?.min_year ||
        appliedFilters?.max_year ||
        appliedFilters?.min_parts ||
        appliedFilters?.max_parts
    );
    const hasThemeFilter = Boolean(appliedFilters?.theme_id);

    // Max 1 uvoľnený fallback dotaz, ak prísne filtre vrátili 0 setov, nedošlo k 429 a zostáva čas v rozpočte.
    // Ak boli zapnuté smart filtre (rok/dieliky), uvoľníme iba tie a ZACHOVÁME `search` aj rozpoznané `theme_id`.
    if (
      rawResults.length === 0 &&
      (hasSmartFilters || hasThemeFilter) &&
      !rbCtx.rateLimited &&
      rbCtx.searchRequestCount < rbCtx.maxSearchRequests &&
      deadlineMs - performance.now() > rbCtx.minIntervalMs + 350
    ) {
      const broadRun = await runSearch({
        includeTheme: hasSmartFilters ? true : false,
        includeSmartFilters: false,
      });
      if (broadRun.res.rateLimited || broadRun.res.status === 429) {
        return withMeta({
          called: true,
          status: 'rate_limited',
          method: 'search',
          query: searchQuery,
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: [],
          rateLimited: true,
          appliedFilters: broadRun.built.filters,
          requestCount: rbCtx.requestCount,
          error: formatRebrickableHttpError(broadRun.res, cleanKey),
        });
      }
      if (broadRun.res.ok && Array.isArray(broadRun.res.data?.results)) {
        rawResults = broadRun.res.data.results;
        appliedFilters = broadRun.built.filters;
      }
    }

    const candidates = [];
    for (const item of rawResults.slice(0, 5)) {
      if (item && item.set_num) {
        candidates.push(await normalizeSetEntry(item));
      }
    }

    if (candidates.length === 0) {
      return withMeta({
        called: true,
        status: 'no_match',
        method: 'search',
        query: searchQuery,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        rateLimited: Boolean(rbCtx.rateLimited),
        appliedFilters,
        requestCount: rbCtx.requestCount,
        error: null,
      });
    }

    return withMeta({
      called: true,
      status: 'candidates',
      method: 'search',
      query: searchQuery,
      durationMs: Math.max(0, Math.round(performance.now() - t0)),
      exactMatch: null,
      candidates,
      rateLimited: Boolean(rbCtx.rateLimited),
      appliedFilters,
      requestCount: rbCtx.requestCount,
      error: null,
    });
  } catch (err) {
    return withMeta({
      called: true,
      status: rbCtx.rateLimited ? 'rate_limited' : 'error',
      method: step1.legoSetNumber ? 'direct_set' : 'search',
      durationMs: Math.max(0, Math.round(performance.now() - t0)),
      exactMatch: null,
      candidates: [],
      rateLimited: Boolean(rbCtx.rateLimited),
      appliedFilters: null,
      requestCount: rbCtx.requestCount,
      error: err?.message || 'sieťová chyba / timeout',
    });
  }
}

/**
 * Normalizuje kandidátske číslo LEGO setu do kanonického Rebrickable formátu `XXXXX-1`
 * (4–6 číslic + voliteľná prípona `-N`, predvolene `-1`). Odmieta samostatné roky (1990–2035).
 */
export function normalizeLegoSetNumFormat(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  // 1. Priama zhoda z URL rebrickable.com/sets/60498-1/...
  const urlMatch = str.match(/rebrickable\.com\/sets\/(\d{4,6})(?:-(\d{1,2}))?/i);
  if (urlMatch) {
    return `${urlMatch[1]}-${urlMatch[2] || '1'}`;
  }

  // 2. Explicitný formát s príponou (napr. "60498-1")
  const explicitMatch = str.match(/(?:^|[^\d])(\d{4,6})-(\d{1,2})(?:[^\d]|$)/);
  if (explicitMatch) {
    return `${explicitMatch[1]}-${explicitMatch[2]}`;
  }

  // 3. Samostatné číslo setu (4–6 číslic), odmietni kalendárne roky 1990–2035
  const bareMatch = str.match(/^\s*(?:lego\s+)?(?:#\s*)?(\d{4,6})\s*$/i);
  if (bareMatch) {
    const digits = bareMatch[1];
    const numVal = Number(digits);
    if (digits.length === 4 && numVal >= 1990 && numVal <= 2035) {
      return null;
    }
    return `${digits}-1`;
  }

  return null;
}

/**
 * Extrahuje kandidátske čísla LEGO setov vo formáte `XXXXX-1` z Google Search grounded odpovede Gemini:
 * kombinuje JSON blok, voľný text aj `groundingMetadata.groundingChunks[].web` (URL + titulky).
 */
export function extractLegoSetCandidatesFromWebSearch(geminiJson) {
  const seen = new Set();
  const candidateSetNums = [];
  const sources = [];
  const seenSources = new Set();

  const addCandidate = (rawVal) => {
    const normalized = normalizeLegoSetNumFormat(rawVal);
    if (!normalized || seen.has(normalized)) return null;
    seen.add(normalized);
    candidateSetNums.push(normalized);
    return normalized;
  };

  const addSource = (uri) => {
    const clean = typeof uri === 'string' ? uri.trim() : '';
    if (!clean || seenSources.has(clean)) return;
    seenSources.add(clean);
    sources.push(clean);
  };

  const candidate = geminiJson?.candidates?.[0] || null;
  const parts = Array.isArray(candidate?.content?.parts)
    ? candidate.content.parts
    : [];
  const textCombined = parts
    .filter((p) => typeof p?.text === 'string' && !p.thought && p.text.trim())
    .map((p) => p.text.trim())
    .join('\n');

  let bestSetNum = null;
  let summary = '';

  // 1. Skús extrahovať štruktúrovaný JSON blok z odpovede
  if (textCombined) {
    let parsedObj = null;
    try {
      parsedObj = parseJsonSafely(textCombined);
    } catch {
      const jsonBlockMatch = textCombined.match(/\{[\s\S]*\}/);
      if (jsonBlockMatch) {
        try {
          parsedObj = parseJsonSafely(jsonBlockMatch[0]);
        } catch {
          parsedObj = null;
        }
      }
    }

    if (parsedObj && typeof parsedObj === 'object') {
      const parsedBest = addCandidate(
        parsedObj.bestSetNumber ?? parsedObj.bestSetNum ?? parsedObj.setNumber ?? parsedObj.set_num
      );
      if (parsedBest) {
        bestSetNum = parsedBest;
      }
      const listRaw =
        parsedObj.candidateSetNumbers ??
        parsedObj.setNumbers ??
        parsedObj.candidates ??
        [];
      if (Array.isArray(listRaw)) {
        for (const item of listRaw) {
          const val = typeof item === 'object' && item !== null ? item.set_num ?? item.setNumber ?? item.name : item;
          addCandidate(val);
        }
      }
      if (typeof parsedObj.reasoning === 'string' && parsedObj.reasoning.trim()) {
        summary = fixTraktorBagerSpelling(parsedObj.reasoning.trim()).slice(0, 220);
      }
    }
  }

  // 2. Extrahuj `rebrickable.com/sets/XXXXX-1` z groundingChunks (vysoká spoľahlivosť)
  const groundingChunks = Array.isArray(candidate?.groundingMetadata?.groundingChunks)
    ? candidate.groundingMetadata.groundingChunks
    : [];
  for (const chunk of groundingChunks) {
    const web = chunk?.web;
    if (!web || typeof web !== 'object') continue;
    const uri = typeof web.uri === 'string' ? web.uri.trim() : '';
    const title = typeof web.title === 'string' ? web.title.trim() : '';
    if (uri) addSource(uri);

    if (/rebrickable\.com\/sets\//i.test(uri)) {
      const fromUri = addCandidate(uri);
      if (fromUri && !bestSetNum) bestSetNum = fromUri;
    }
    if (title) {
      const explicitInTitle = title.match(/\b(\d{4,6}-\d{1,2})\b/g) || [];
      for (const tok of explicitInTitle) {
        addCandidate(tok);
      }
      const legoTitleMatch = title.match(/\b(?:lego(?:\s+[a-z]+)?|set)\s*#?\s*(\d{4,6})\b/gi) || [];
      for (const m of legoTitleMatch) {
        const digits = m.match(/(\d{4,6})/);
        if (digits) addCandidate(digits[1]);
      }
    }
  }

  // 3. Fallback regex extrakcia z textu odpovede (`rebrickable.com/sets/XXXXX-1`, `XXXXX-1`, `LEGO ... XXXXX`)
  if (textCombined) {
    const rbUrlMatches = textCombined.match(/rebrickable\.com\/sets\/\d{4,6}(?:-\d{1,2})?/gi) || [];
    for (const m of rbUrlMatches) {
      const added = addCandidate(m);
      if (added && !bestSetNum) bestSetNum = added;
    }
    const dashedMatches = textCombined.match(/\b\d{4,6}-\d{1,2}\b/g) || [];
    for (const m of dashedMatches) {
      addCandidate(m);
    }
    const contextualMatches =
      textCombined.match(/\b(?:lego(?:\s+(?:city|technic|duplo|creator|friends|speed\s+champions))?|set(?:\s+number)?)\s*#?:?\s*(\d{4,6})\b/gi) || [];
    for (const m of contextualMatches) {
      const digits = m.match(/(\d{4,6})/);
      if (digits) addCandidate(digits[1]);
    }
  }

  const capped = candidateSetNums.slice(0, 5);
  return {
    candidateSetNums: capped,
    bestSetNum: bestSetNum && capped.includes(bestSetNum) ? bestSetNum : capped[0] || null,
    summary,
    sources: sources.slice(0, 5),
  };
}

/**
 * Zostaví cielený prompt pre webové vyhľadávanie (Google Search grounding) LEGO setu
 * na `rebrickable.com/sets/` a oficiálnych LEGO katalógoch podľa rozlišovacích znakov z Kroku 1
 * (počet náprav, typ mechanizmu/ramena, farby kabíny a nadstavby, prítomnosť minifigúrok).
 */
export function buildLegoWebSearchPrompt(step1 = {}, { verifiedCandidates = [] } = {}) {
  const cues = step1?.visualCues || {};
  const clues = step1?.visualClues || {};
  const visibleText =
    Array.isArray(step1?.visibleText) && step1.visibleText.length > 0
      ? step1.visibleText.join(', ')
      : clues.markingsAndLogos || 'žiadne čitateľné číslo setu';
  const englishSearchTerm = deriveEnglishLegoSearchQuery(step1);

  const colorDetails = [cues.dominantColor, clues.colorSchemeAndDesign]
    .filter((v) => typeof v === 'string' && v.trim())
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(' | ');
  const chassisDetails = [cues.chassis, clues.chassisAndWorkPart]
    .filter((v) => typeof v === 'string' && v.trim())
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(' | ');
  const mechanismDetails = [cues.workTool, clues.workTool, clues.mechanism]
    .filter((v) => typeof v === 'string' && v.trim())
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(' | ');
  const minifigAndExtras = [cues.environment, clues.distinctiveFeatures, clues.minifigures]
    .filter((v) => typeof v === 'string' && v.trim())
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(' | ');

  const candidateModelsText =
    Array.isArray(step1?.candidateModels) && step1.candidateModels.length > 0
      ? step1.candidateModels
          .slice(0, 4)
          .map((c) =>
            typeof c === 'string'
              ? c
              : `${c?.name || ''}${c?.hint ? ` (${c.hint})` : ''}`.trim()
          )
          .filter(Boolean)
          .join('; ')
      : '';

  const verifiedCandidatesText =
    Array.isArray(verifiedCandidates) && verifiedCandidates.length > 0
      ? verifiedCandidates
          .slice(0, 4)
          .map(
            (s) =>
              `${s.set_num} ${s.name || ''}${s.year ? ` (${s.year})` : ''}${
                s.num_parts ? `, ${s.num_parts} dielikov` : ''
              }`.trim()
          )
          .join('; ')
      : '';

  const details = [
    step1.legoSeries ? `LEGO séria: LEGO ${step1.legoSeries}` : 'Výrobca: LEGO',
    step1.machineType ? `Typ stroja: ${step1.machineType}` : '',
    englishSearchTerm ? `Anglický vyhľadávací výraz: ${englishSearchTerm}` : '',
    colorDetails ? `Farby kabíny a nadstavby: ${colorDetails}` : '',
    chassisDetails ? `Podvozok, počet náprav a kolesá/pásy: ${chassisDetails}` : '',
    mechanismDetails ? `Typ mechanizmu / ramena / pracovnej nadstavby: ${mechanismDetails}` : '',
    minifigAndExtras ? `Prítomnosť minifigúrok, doplnkov a kontajnerov: ${minifigAndExtras}` : '',
    `Viditeľné nápisy/čísla: ${visibleText}`,
    step1.visualNotes ? `Ďalšie vizuálne rozlišovacie znaky: ${step1.visualNotes}` : '',
    step1.legoSetNumber ? `Predbežný odhad z Kroku 1 (overiť): ${step1.legoSetNumber}` : '',
    candidateModelsText ? `Kandidáti na porovnanie z Kroku 1: ${candidateModelsText}` : '',
    verifiedCandidatesText
      ? `Overené sety v Rebrickable na rozlíšenie: ${verifiedCandidatesText}`
      : '',
  ]
    .filter(Boolean)
    .join('\n- ');

  return `Si expert na identifikáciu stavebníc LEGO (vrátane najnovších setov z rokov 2024, 2025 a 2026).
Pomocou Google Search vyhľadaj PRESNÉ číslo tohto LEGO setu na stránke site:rebrickable.com/sets/ alebo v oficiálnom LEGO katalógu (lego.com, brickset.com).

POZOROVANÉ ROZLIŠOVACIE ZNAKY Z FOTKY:
- ${details}

POSTUP VYHĽADÁVANIA A ROZLIŠOVANIA ROČNÍKOV:
1. Hľadaj na rebrickable.com/sets/ podľa kombinácie LEGO série, anglického typu stroja (${englishSearchTerm || 'LEGO vehicle/machine'}) a presných rozlišovacích znakov:
   - počet náprav a typ kolies/diskov (napr. 2 nápravy vs 3 nápravy, biele vs sivé disky),
   - typ mechanizmu/ramena/nadstavby (napr. bočný zdvihák kontajnerov vs zadný vyklápací lis vs predné rameno),
   - presné farby kabíny a nadstavby (napr. bielo-zelené recyklačné auto vs zeleno-biele smetiarske auto, tyrkysovo-čierny traktor 60498-1),
   - prítomnosť minifigúrok, smetných kontajnerov, zvierat alebo potlačí/nálepiek.
2. Nezamieňaj podobné ročníky rovnakého typu setu (napr. LEGO City 60386 Recycling Truck 2023 vs 60118 Garbage Truck 2016 vs 60220 Garbage Truck 2019) — porovnaj počet náprav, mechanizmus ramena, farby kabíny a nadstavby a minifigúrky!
3. Čísla setov uvádzaj PRESNE v Rebrickable formáte "XXXXX-1" (napr. "60498-1", "60386-1"). Nikdy nevymýšľaj číslo, ktoré neexistuje vo výsledkoch vyhľadávania!

Odpovedz VÝHRADNE čistým JSON objektom bez markdownu navyše:
{
  "bestSetNumber": "60498-1 alebo null ak nie je jednoznačné",
  "candidateSetNumbers": ["60498-1"],
  "reasoning": "1 krátka slovenská veta, prečo tento set sedí podľa počtu náprav, mechanizmu, farieb a detailov z rebrickable.com"
}`;
}

/**
 * Rozhodne, či sa má spustiť webový fallback (Google Search grounding) pre LEGO set:
 * spúšťa sa IBA pri stavebnici LEGO, keď model nemá vysokú istotu (`modelConfidence !== 'high'`)
 * ALEBO priame volanie Rebrickable API nenašlo presnú zhodu (`!rebrickableResult?.exactMatch`).
 */
export function shouldRunLegoWebSearchFallback(step1, rebrickableResult = null) {
  if (!isStep1LegoToy(step1)) return false;
  const modelConf =
    step1?.confidenceBreakdown?.modelConfidence || step1?.confidence || 'low';
  const hasExactMatch = Boolean(rebrickableResult?.exactMatch);
  return modelConf !== 'high' || !hasExactMatch;
}

/**
 * Deteguje dočasné chyby preťaženia / kapacity Gemini API (HTTP 503/429 alebo textové hlásenia
 * „high demand“, „overloaded“, „unavailable“, „resource exhausted“).
 */
export function isTransientCapacityError(status, message = '') {
  const numStatus = Number(status);
  if (numStatus === 503 || numStatus === 429) return true;
  const text = String(message || '').trim();
  if (!text) return false;
  return /\b(?:503|429)\b|high\s*demand|overload(?:ed)?|unavailable|resource[_\s-]*exhausted|temporarily\s+unavailable|service\s+unavailable|try\s+again\s+later/i.test(
    text
  );
}

/**
 * Cielené webové vyhľadávanie LEGO setu cez Gemini API (`gemini-4-neon`, `thinkingLevel: 'low'`,
 * `maxOutputTokens >= 4096`) so zapnutým `tools: [{ googleSearch: {} }]` a `AbortController` timeoutom.
 * Pri dočasnej chybe kapacity (`503`, `429`, „high demand“, „overloaded“, „unavailable“) vykoná
 * 1 rýchly retry (po ~450 ms) na záložný model podporujúci `googleSearch` (`gemini-2.5-flash`),
 * ak zostáva dostatok času v rozpočte. Nikdy nevyhodí výnimku.
 */
export async function runLegoWebSearchFallback({
  step1,
  geminiApiKey,
  timeoutMs = LEGO_WEB_SEARCH_TIMEOUT_MS,
  imageBase64 = '',
  mimeType = 'image/jpeg',
  fallbackModel = process.env.LEGO_WEB_SEARCH_FALLBACK_MODEL ||
    LEGO_WEB_SEARCH_FALLBACK_MODEL,
  retryDelayMs = null,
  verifiedCandidates = [],
} = {}) {
  const t0 = performance.now();
  const startedAtMs = Date.now();
  const effectiveTimeoutMs = Math.max(
    1000,
    Math.min(Number(timeoutMs) || LEGO_WEB_SEARCH_TIMEOUT_MS, LEGO_WEB_SEARCH_MAX_TIMEOUT_MS)
  );
  const overallDeadlineMs = startedAtMs + effectiveTimeoutMs;

  if (!geminiApiKey) {
    return {
      used: false,
      status: 'skipped_no_key',
      candidateSetNums: [],
      bestSetNum: null,
      summary: '',
      sources: [],
      durationMs: 0,
      modelUsed: PRIMARY_MODEL,
      retried: false,
      retryCount: 0,
      fallbackModelUsed: false,
      error: 'Chýba GEMINI_API_KEY',
    };
  }

  const promptText = buildLegoWebSearchPrompt(step1, { verifiedCandidates });
  const parts = [{ text: promptText }];
  if (imageBase64) {
    parts.push({
      inlineData: {
        mimeType: mimeType || 'image/jpeg',
        data: imageBase64,
      },
    });
  }

  const invokeOnce = async (modelId, attemptTimeoutMs) => {
    const safeAttemptTimeout = Math.max(500, Math.round(attemptTimeoutMs));
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => {
          try {
            controller.abort();
          } catch {
            // Ignore abort errors
          }
        }, safeAttemptTimeout)
      : null;

    try {
      const endpoint = `${GEMINI_BASE_URL}/models/${encodeURIComponent(
        modelId
      )}:generateContent`;
      const generationConfig = {
        temperature: 0.1,
        ...(modelId === PRIMARY_MODEL
          ? { thinkingConfig: { thinkingLevel: 'low' } }
          : {}),
        maxOutputTokens: Math.max(4096, LEGO_WEB_SEARCH_MAX_OUTPUT_TOKENS),
      };
      const requestBody = JSON.stringify({
        contents: [{ role: 'user', parts }],
        tools: [{ googleSearch: {} }],
        generationConfig,
      });

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: requestBody,
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `HTTP ${res.status}`;
        return {
          ok: false,
          httpStatus: res.status,
          status: 'error',
          error: errMsg,
          modelId,
        };
      }

      const geminiJson = await res.json().catch(() => null);
      const extracted = extractLegoSetCandidatesFromWebSearch(geminiJson);
      return {
        ok: true,
        httpStatus: 200,
        extracted,
        modelId,
      };
    } catch (err) {
      const isAbort =
        err?.name === 'AbortError' ||
        /abort|timeout/i.test(String(err?.message || ''));
      return {
        ok: false,
        httpStatus: 0,
        status: isAbort ? 'timeout' : 'error',
        error: isAbort
          ? `Webové vyhľadávanie prekročilo časový limit (${safeAttemptTimeout} ms)`
          : err?.message || 'sieťová chyba webového vyhľadávania',
        modelId,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let attempt = await invokeOnce(PRIMARY_MODEL, effectiveTimeoutMs);
  let retried = false;
  let retryCount = 0;
  let fallbackModelUsed = false;
  let retryReason = null;

  // Pri dočasnej chybe kapacity (503, 429, "high demand", "overloaded", "unavailable")
  // sprav 1 rýchly retry (po ~450 ms) s fallbackom na menej vyťažený model podporujúci googleSearch.
  if (
    !attempt.ok &&
    attempt.status !== 'timeout' &&
    isTransientCapacityError(attempt.httpStatus, attempt.error)
  ) {
    const rawDelay = Number(
      retryDelayMs ??
        process.env.LEGO_WEB_SEARCH_RETRY_DELAY_MS ??
        LEGO_WEB_SEARCH_RETRY_DELAY_MS
    );
    const waitMs = Number.isFinite(rawDelay) && rawDelay >= 0 ? Math.min(rawDelay, 1000) : LEGO_WEB_SEARCH_RETRY_DELAY_MS;
    const remainingForRetryMs = overallDeadlineMs - Date.now();

    if (remainingForRetryMs >= waitMs + 1000) {
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      const nextTimeoutMs = Math.max(800, overallDeadlineMs - Date.now());
      const cleanFallback =
        typeof fallbackModel === 'string' &&
        fallbackModel.trim() &&
        fallbackModel.trim().toLowerCase() !== 'none'
          ? fallbackModel.trim()
          : PRIMARY_MODEL;

      retried = true;
      retryCount = 1;
      retryReason = attempt.error || `HTTP ${attempt.httpStatus || 503}`;
      fallbackModelUsed = cleanFallback !== PRIMARY_MODEL;
      attempt = await invokeOnce(cleanFallback, nextTimeoutMs);
    }
  }

  const durationMs = Math.max(0, Math.round(performance.now() - t0));
  const usedModel = attempt.modelId || PRIMARY_MODEL;

  if (!attempt.ok) {
    return {
      used: true,
      status: attempt.status || 'error',
      candidateSetNums: [],
      bestSetNum: null,
      summary: '',
      sources: [],
      durationMs,
      modelUsed: usedModel,
      retried,
      retryCount,
      fallbackModelUsed,
      ...(retryReason ? { retryReason } : {}),
      error: attempt.error || 'Chyba webového vyhľadávania',
    };
  }

  const extracted = attempt.extracted;
  return {
    used: true,
    status: extracted.candidateSetNums.length > 0 ? 'found_candidates' : 'no_candidates',
    candidateSetNums: extracted.candidateSetNums,
    bestSetNum: extracted.bestSetNum,
    summary: extracted.summary,
    sources: extracted.sources,
    durationMs,
    modelUsed: usedModel,
    retried,
    retryCount,
    fallbackModelUsed,
    ...(retryReason ? { retryReason } : {}),
    error: null,
  };
}

/**
 * Dvojité overenie kandidátov z webového vyhľadávania v 3-úrovňovom poradí:
 * 1) Lokálny katalóg `api/_data/lego-catalog.json` (0 ms)
 * 2) Firestore cache `lego_catalog_cache` (REST API + `jose`)
 * 3) Živé Rebrickable REST API v3 (`/api/v3/lego/sets/{set_num}/`) s 1 req/s rozostupom,
 *    429 ochranou a uložením nového overeného setu do `lego_catalog_cache`.
 */
export async function verifyLegoWebSearchWithRebrickable({
  webSearchResult,
  step1,
  apiKey,
  timeoutMs = REBRICKABLE_TIMEOUT_MS,
  ctx = null,
} = {}) {
  const cleanKey = sanitizeRebrickableApiKey(apiKey);
  const rbCtx = ctx || createRebrickableContext();
  const candidateNums = Array.isArray(webSearchResult?.candidateSetNums)
    ? webSearchResult.candidateSetNums.slice(0, 4)
    : [];

  if (candidateNums.length === 0) {
    return {
      status: webSearchResult?.status || 'no_candidates',
      exactMatch: null,
      verifiedSets: [],
      durationMs: 0,
      rateLimited: Boolean(rbCtx.rateLimited),
      localCatalogHit: false,
      cacheHit: false,
      error: webSearchResult?.error || null,
    };
  }

  const t0 = performance.now();
  const deadlineMs = t0 + Math.max(1000, Number(timeoutMs) || REBRICKABLE_TIMEOUT_MS);
  const verifiedSets = [];
  const bestSetNum = webSearchResult?.bestSetNum || null;
  let anyLocalHit = false;
  let anyCacheHit = false;

  // Prioritizuj bestSetNum na prvé miesto (max 2–3 overenia v rámci 55 s rozpočtu)
  const orderedNums = bestSetNum
    ? [bestSetNum, ...candidateNums.filter((n) => n !== bestSetNum)]
    : [...candidateNums];

  for (const setNum of orderedNums.slice(0, 3)) {
    const remainingMs = deadlineMs - performance.now();
    if (remainingMs <= 200) break;

    try {
      recordCheckedSetNum(rbCtx, setNum);
      // 1. Lokálny JSON katalóg `api/_data/lego-catalog.json` (0 ms, bez siete)
      const localMatch = findInLocalLegoCatalog(setNum);
      if (localMatch?.set_num) {
        anyLocalHit = true;
        rbCtx.localCatalogHit = true;
        verifiedSets.push(localMatch);
        if (bestSetNum && localMatch.set_num === bestSetNum && orderedNums.length === 1) {
          break;
        }
        continue;
      }

      // 2. Firestore cache `lego_catalog_cache` (0 Rebrickable requestov pri hite)
      if (rbCtx.firestoreAuth) {
        const cacheBudgetMs = Math.min(1500, Math.max(0, deadlineMs - performance.now() - 250));
        if (cacheBudgetMs >= 300) {
          const cached = await readRebrickableSetCache(
            rbCtx.firestoreAuth,
            setNum,
            cacheBudgetMs
          );
          if (cached?.set_num) {
            anyCacheHit = true;
            rbCtx.cacheHit = true;
            verifiedSets.push(cached);
            if (bestSetNum && cached.set_num === bestSetNum && orderedNums.length === 1) {
              break;
            }
            continue;
          }
        }
      }

      // 3. Živé Rebrickable API (iba ak máme API kľúč a nenastal HTTP 429)
      if (!cleanKey || rbCtx.rateLimited) {
        continue;
      }

      const liveRemMs = deadlineMs - performance.now();
      if (liveRemMs <= 200) break;

      const directRes = await fetchRebrickableJson(
        `${REBRICKABLE_API_BASE}/sets/${encodeURIComponent(setNum)}/`,
        cleanKey,
        liveRemMs,
        rbCtx
      );
      if (directRes.rateLimited || directRes.status === 429) {
        break;
      }
      if (!directRes.ok || !directRes.data?.set_num) {
        continue;
      }
      const rawSet = directRes.data;
      const themeId =
        rawSet.theme_id !== null && rawSet.theme_id !== undefined
          ? Number(rawSet.theme_id)
          : null;
      const rootTheme =
        themeId && !rbCtx.rateLimited
          ? await resolveRebrickableRootTheme(themeId, cleanKey, deadlineMs, rbCtx)
          : null;
      const imgUrl =
        typeof rawSet.set_img_url === 'string' && rawSet.set_img_url.trim()
          ? rawSet.set_img_url.trim()
          : null;
      const resolvedTheme = rootTheme || step1?.legoSeries || null;
      const normalized = {
        set_num: String(rawSet.set_num).trim(),
        setNumber: stripRebrickableSetSuffix(rawSet.set_num),
        name: String(rawSet.name || '').trim(),
        year:
          rawSet.year !== null && rawSet.year !== undefined && Number.isFinite(Number(rawSet.year))
            ? Math.trunc(Number(rawSet.year))
            : null,
        theme: resolvedTheme,
        theme_id: themeId,
        theme_name: resolvedTheme,
        num_parts:
          rawSet.num_parts !== null &&
          rawSet.num_parts !== undefined &&
          Number.isFinite(Number(rawSet.num_parts))
            ? Math.trunc(Number(rawSet.num_parts))
            : null,
        img_url: imgUrl,
        set_img_url: imgUrl,
        set_url:
          typeof rawSet.set_url === 'string' && rawSet.set_url.trim()
            ? rawSet.set_url.trim()
            : null,
      };
      verifiedSets.push(normalized);

      if (rbCtx.firestoreAuth) {
        const writeBudgetMs = Math.min(1500, Math.max(0, deadlineMs - performance.now()));
        if (writeBudgetMs >= 300) {
          await writeRebrickableSetCache(rbCtx.firestoreAuth, normalized, writeBudgetMs);
          rbCtx.cacheSaved = true;
        }
      }

      // Ak sa overil priamo top kandidát bestSetNum a bol jediný alebo prvý prioritný, máme jednoznačnú zhodu
      if (bestSetNum && normalized.set_num === bestSetNum && orderedNums.length === 1) {
        break;
      }
    } catch {
      // Ignoruj chybu jedného kandidáta a skús ďalšieho
    }
  }

  const durationMs = Math.max(0, Math.round(performance.now() - t0));
  if (verifiedSets.length === 0) {
    return {
      status: rbCtx.rateLimited
        ? 'rate_limited'
        : !cleanKey
        ? 'skipped_no_key'
        : 'unverified',
      exactMatch: null,
      verifiedSets: [],
      durationMs,
      rateLimited: Boolean(rbCtx.rateLimited),
      localCatalogHit: anyLocalHit,
      cacheHit: anyCacheHit,
      error: rbCtx.rateLimited ? rbCtx.rateLimitError || 'HTTP 429' : null,
    };
  }

  const matchedBest = bestSetNum
    ? verifiedSets.find((s) => s.set_num === bestSetNum) || null
    : null;
  const exactMatch = matchedBest || (verifiedSets.length === 1 ? verifiedSets[0] : null);

  return {
    status: exactMatch ? 'verified' : 'candidates',
    exactMatch,
    verifiedSets,
    durationMs,
    rateLimited: Boolean(rbCtx.rateLimited),
    localCatalogHit: anyLocalHit,
    cacheHit: anyCacheHit,
    error: null,
  };
}

const FALLBACK_GROUP_IDS = ['stavba', 'nakladiaky', 'pole-les', 'mesto-zima'];
const FALLBACK_SUBCATEGORY_NAMES = [
  'Bagre',
  'Nakladače',
  'Buldozéry',
  'Žeriavy a plošiny',
  'Miešačky a betón',
  'Valce a cestári',
  'Špeciálne stroje',
  'Sklápače',
  'Kamióny a valníky',
  'Cisterny',
  'Odťahovky a prepravníky',
  'Vysokozdvižné vozíky',
  'Traktory',
  'Kombajny a zberače',
  'Lesné stroje',
  'Kosačky a záhrada',
  'Smetiari',
  'Zametacie a čistiace autá',
  'Snežné pluhy a sypače',
  'Ratraky a horské stroje',
];

const SCHEMA_GROUP_ENUM = (
  Array.isArray(GROUP_IDS) && GROUP_IDS.length > 0 ? GROUP_IDS : FALLBACK_GROUP_IDS
)
  .map((v) => String(v || '').trim())
  .filter(Boolean);

const SCHEMA_CATEGORY_ENUM = (
  Array.isArray(ALL_SUBCATEGORY_NAMES) && ALL_SUBCATEGORY_NAMES.length > 0
    ? ALL_SUBCATEGORY_NAMES
    : FALLBACK_SUBCATEGORY_NAMES
)
  .map((v) => String(v || '').trim())
  .filter(Boolean);

export function estimateBase64Kb(base64Str) {
  const clean = typeof base64Str === 'string' ? base64Str.replace(/\s+/g, '') : '';
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const bytes = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  return Number((bytes / 1024).toFixed(1));
}

export function buildStep1VisionPrompt({
  hasFocusCrop = false,
  hasSecondaryImage = false,
} = {}) {
  let inputImagesBlock = '';
  if (hasSecondaryImage && hasFocusCrop) {
    inputImagesBlock = `\nVSTUPNÉ OBRÁZKY (2 fotografie toho istého stroja z rôznych uhlov/vzdialeností + Focus Crop):\n- Obrázok 1 (1. fotografia): pôvodný záber stroja (kontext, mierka, celok).\n- Obrázok 2 (2. fotografia): doplňujúci záber toho istého stroja z iného uhla alebo bližšie k detailom, logu a nápisom.\n- Obrázok 3 (Focus Crop): priblížený výrez stredu 1. fotky.\n- Vyhodnoť VŠETKY obrázky spoločne pre čo najpresnejšie určenie typu, značky a modelu.\n- POVINNE vyhodnoť pole "bothPhotosValidMachine": nastav true IBA vtedy, ak 1. AJ 2. fotografia skutočne zobrazujú tento pracovný stroj (alebo jeho fyzickú 3D hračku) a nie sú rozmazané, prázdne, obrazovkou/2D obrázkom ani úplne iným nesúvisiacim objektom; inak false.\n`;
  } else if (hasSecondaryImage) {
    inputImagesBlock = `\nVSTUPNÉ OBRÁZKY (2 fotografie toho istého stroja z rôznych uhlov alebo vzdialeností):\n- Obrázok 1 (1. fotografia): pôvodný záber stroja.\n- Obrázok 2 (2. fotografia): doplňujúci záber toho istého stroja z iného uhla alebo bližšie k logu, typovému štítku a pracovnej časti.\n- Vyhodnoť OBA obrázky spoločne pre presnejšie určenie typu, značky a modelu stroja.\n- POVINNE vyhodnoť pole "bothPhotosValidMachine": nastav true IBA vtedy, ak 1. AJ 2. fotografia skutočne zobrazujú tento pracovný stroj (alebo jeho fyzickú 3D hračku) a spĺňajú základné kritériá (nie obrazovka/2D obrázok, nie úplne iný nesúvisiaci objekt); inak false.\n`;
  } else if (hasFocusCrop) {
    inputImagesBlock = `\nVSTUPNÉ OBRÁZKY (2 zábery z jednej fotografie):\n- Obrázok 1 (celý záber): slúži na určenie celkového typu stroja, podvozku, pracovnej nadstavby, mierky a prostredia (skutočný stroj vs. hračka).\n- Obrázok 2 (Focus Crop – priblížený detail stredu tej istej fotky): použi ho na presné prečítanie loga výrobcu, značky, čísla modelu a typových štítkov/nápisov na stroji. Oba obrázky zobrazujú ten istý stroj.\n`;
  }

  return `Si expert na presnú vizuálnu identifikáciu stavebných, nákladných, skladových, poľnohospodárskych, lesných, mestských a zimných pracovných strojov (a ich fyzických 3D hračiek/makiet ako Bruder, Siku, LEGO, Lena).
${inputImagesBlock}
Tvoja úloha je postupovať STRIKTNE OD VIZUÁLNYCH DÔKAZOV K ZÁVERU (Evidence-First) a najprv zaznamenať len to, čo na fotke skutočne vidíš, až potom určiť typ stroja, pôvodného výrobcu (brand) a presný model (model).

POSTUP A POVINNÉ PORADIE POLÍ (EVIDENCE-FIRST):
1. "visibleText" (pole string[]):
   - Vypíš VÝHRADNE presné nápisy, čísla, výrobné štítky a logá, ktoré na stroji skutočne a čitateľne vidíš (napr. ["JCB", "4CX"], ["ZETOR", "7745"], ["LOXAM"]).
   - NIKDY si nápisy nedomýšľaj ani nedopĺňaj nečitateľné znaky. Ak na fotke nie je žiadny čitateľný text/logo, vráť prázdne pole [].

2. "visualCues" (objekt objektívnych pozorovaní):
   - "chassis": podvozok (gumené/oceľové pásy, kolesá + počet náprav, kĺbový podvozok, koľajnice).
   - "workTool": hlavný pracovný nástroj/nadstavba (podkopová lyžica, predná lopata + zadný podkop = traktor bager, široká čelná tlačná radlica pásového buldozéra + zadný rozrývač bez kopacieho ramena a bez nakladacej lyžice = buldozer, hák, žeriavové rameno, miešací bubon, cisterna, kosačka, lis na odpad, tiltrotátor).
   - "dominantColor": dominantná viditeľná farba stroja z fotky.
   - "environment": prostredie (stavenisko, asfalt, hlina, pole, les, zjazdovka, pieskovisko, koberec, stôl, interiér, obrazovka).

3. "scaleAssessment" (skutočný stroj vs. hračka/model):
   - Vyhodnoť mierku na základe okolia, textúry podkladu (zrnká piesku, koberec, drevený stôl, dlažba, detská ruka vs. skutočný asfalt, hlina, budovy, stromy), hrúbky a lesku plastových dielov, viditeľných skrutiek/spojov a detailov hydrauliky.
   - Daj si obzvlášť pozor na odlíšenie kvalitných hračiek (Bruder, Siku, LEGO, Lena) fotených vonku na pieskovisku alebo tráve od skutočných strojov!

4. "confidence" (rozdelená istota: "high" | "medium" | "low"):
   - "typeConfidence": istota určenia typu/kategórie stroja.
   - "brandConfidence": istota určenia pôvodného výrobcu/značky (bez čitateľného loga alebo jednoznačného konštrukčného znaku značky MUSÍ byť "low").
   - "modelConfidence": istota určenia presného číselného/typového označenia modelu (bez jasného označenia alebo jednoznačného rozpoznania generácie MUSÍ byť "low").

5. "photoTip" (voliteľný praktický tip pre používateľa v slovenčine):
   - Ak "isMachine" === true a ("typeConfidence" !== "high" ALEBO "brandConfidence" === "low" ALEBO máš dilemu medzi viacerými modelmi tej istej značky), vyplň krátky, praktický 1-vetný tip v slovenčine, ako stroj lepšie odfotiť na 2. pokus (napr. "Skús odfotiť stroj viac z boku alebo bližšie k typovému štítku na ramene.").
   - Ak sú typ, značka aj model jednoznačné ("high"), nastav "photoTip": null.

6. "candidateModels" (pole 2 až 4 objektov { "name": string, "hint": string } — IBA pre dilemu v rámci jednej známej značky):
   - Vyplň 2 až 4 najpravdepodobnejšie podobné modely TEJ ISTEJ ZNAČKY iba vtedy, keď "isMachine" === true, značka je známa ("brandConfidence" !== "low"), ale presný model nie je jednoznačný ("modelConfidence" !== "high") — platí pre skutočné stroje aj pre hračky/modely (napr. Bruder, LEGO).
   - Každá položka musí začínať tou istou značkou a obsahovať stručný slovenský "hint" pre odlíšenie (napr. [{"name": "CAT 308 CR", "hint": "8-tonový pásový bager, kompaktná zadná časť"}, {"name": "CAT 309 CR", "hint": "väčšia 9-tonová verzia s dlhším ramenom"}]).
   - Ak je značka neznáma ("brandConfidence" === "low"), presný model je istý ("modelConfidence" === "high"), alebo by kandidáti patrili rôznym značkám, VŽDY vráť prázdne pole [].

PRÍSNE PRAVIDLO PROTI HALUCINÁCIÁM (ZÁVÄZNÉ):
- Ak "brandConfidence" === "low", pole "brand" NECHAJ PRÁZDNE ("") a pole "model" NECHAJ PRÁZDNE ("")! NIKDY netipuj značku len podľa farby (napr. NEHÁDAJ automaticky CAT pri každom žltom stroji ani John Deere pri každom zelenom traktore).
- Ak "modelConfidence" === "low", pole "model" NECHAJ PRÁZDNE ("") — NIKDY nevymýšľaj presné číslo modelu!
- Ak "brandConfidence" === "low", nechaj prázdne aj "exactName" (""). Ak je značka spoľahlivá ("high" alebo "medium"), ale "modelConfidence" === "low", do "exactName" uveď IBA samotnú značku (napr. "Wacker Neuson").

REGIONÁLNY KONTEXT (SLOVENSKO / STREDNÁ EURÓPA):
Fotky pochádzajú primárne zo Slovenska a strednej Európy — nezamieňaj európsku techniku s americkými značkami! Bežne sa tu vyskytujú:
- Stavebné a komunálne: Tatra, Locust (UNC), Wacker Neuson, Kramer, Liebherr, JCB, CAT, Volvo, Komatsu, Kubota, Takeuchi, Bobcat, Multicar, Bucher, Aebi, MAN, Mercedes-Benz, Iveco, Scania.
- Poľnohospodárske a lesné: Zetor, LKT, John Deere, Claas, Fendt, New Holland, Case IH, Massey Ferguson, Deutz-Fahr, Valtra.
- Zimná technika: PistenBully, Prinoth.
- Hračky: LEGO (City, Technic, Duplo), Bruder, Siku, Lena.

ĎALŠIE PRAVIDLÁ:
- PRAVIDLO „TVAR NAD FARBOU“ — POŽIČOVNE STROJOV:
  * ÚPLNE IGNORUJ firemné farby a polepy požičovní ako LOXAM (červená), RAMIRENT (sivá/modrá), BOELS (oranžová), Kiloutou (žltá/červená).
  * Do polí "brand", "model" a "exactName" NIKDY nepíš názov požičovne (LOXAM/RAMIRENT/BOELS)! Ak pôvodného výrobcu nevieš spoľahlivo určiť podľa konštrukcie kabíny, kapoty, vetracích mriežok, protizávažia a ramena, nastav "brandConfidence": "low" a "brand": "".
- KEDY NASTAVIŤ "isMachine": false:
  * Ak na fotke NIE JE pracovný stroj ani jeho 3D hračka (bežné osobné auto, SUV, bežná dodávka bez pracovnej nadstavby, človek/tvár, zviera, nábytok, jedlo), ALEBO ide o odfotenú obrazovku/monitor/2D tlačený obrázok, ALEBO je fotka príliš rozmazaná → nastav "isMachine": false, "isToyOrModel": false, "brand": "", "model": "", "exactName": "", "machineType": "", "confidence": {"typeConfidence": "low", "brandConfidence": "low", "modelConfidence": "low"}.
  * Ochrana súkromia: pri človeku/tvári neopisuj osobu, uveď iba "nie je pracovný stroj".
- PRAVOPIS: Nikdy nepoužívaj nesprávny tvar „traktorbagor“ – vždy „traktor bager“.
- HRAČKY ZNAČKY LEGO ("isToyOrModel": true a značka je LEGO):
  * Ak rozpoznáš stavebnicu LEGO (napr. LEGO City, LEGO Technic, LEGO Duplo, LEGO Creator), doplň:
    - "legoSeries": názov série/sady bez slova „LEGO“ (napr. "City", "Technic", "Duplo", "Creator"),
    - "legoSetNumber": presné číslo setu (napr. "60420"), IBA ak je spoľahlivo rozpoznateľné; inak null (NEHÁDAJ!),
    - "legoReleaseYear": rok uvedenia sady na trh ako celé číslo (napr. 2026), IBA ak je spoľahlivo určiteľný; inak null (NEHÁDAJ!),
    - "legoSearchQuery": krátke anglické kľúčové slová pre vyhľadávanie v LEGO katalógu Rebrickable (napr. "yellow construction excavator", "dump truck", "cement mixer", "bulldozer"), BEZ slova "LEGO" a bez názvu série,
    - "minPartsEstimate" a "maxPartsEstimate": orientačný rozsah počtu dielikov modelu (celé čísla, napr. 80 a 250 pre malý City traktor, 400 a 900 pre väčší bager),
    - "minYearEstimate": orientačný minimálny rok vydania podľa modernosti dielikov/dizajnu (napr. 2020 pre moderný set, 2015 pre starší; inak null),
    - "maxYearEstimate": voliteľný horný rok vydania (napr. 2026), inak null,
    - "legoElementId" / "legoPartNum" / "legoPartColorId": IBA ak je na fotke čitateľné 6–8-miestne číslo elementu alebo spoľahlivo rozpoznané číslo špecifického LEGO dielu (napr. "3001", "4599b"); inak null.
  * Ak stroj NIE JE hračka značky LEGO, nastav všetky lego*, minPartsEstimate, maxPartsEstimate, minYearEstimate, maxYearEstimate na null.

Vráť ČISTÝ JSON podľa schémy.`;
}

export const STEP1_VISION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    visibleText: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        '1. POLE (Evidence-First): zoznam presných nápisov, čísel, kódov a log, ktoré na stroji skutočne a čitateľne vidíš. Bez domýšľania; ak nič nie je čitateľné, vráť [].',
    },
    visualCues: {
      type: 'OBJECT',
      description:
        '2. POLE (Evidence-First): stručné vizuálne pozorovania podvozku, pracovného nástroja, dominantnej farby a prostredia.',
      properties: {
        chassis: {
          type: 'STRING',
          description:
            'Podvozok stroja (kolesá / gumené alebo oceľové pásy / koľajnice / počet náprav).',
        },
        workTool: {
          type: 'STRING',
          description:
            'Hlavný pracovný nástroj alebo nadstavba (lyžica, predná lopata + zadný podkop, radlica, hák, žeriav, miešací bubon, kosačka, cisterna, lis na odpad a pod.).',
        },
        dominantColor: {
          type: 'STRING',
          description: 'Dominantná viditeľná farba stroja z fotky.',
        },
        environment: {
          type: 'STRING',
          description:
            'Prostredie záberu (stavenisko, asfalt, hlina, pole, les, zjazdovka, pieskovisko, koberec, stôl, interiér, obrazovka).',
        },
      },
      required: ['chassis', 'workTool', 'dominantColor', 'environment'],
    },
    scaleAssessment: {
      type: 'STRING',
      description:
        '3. POLE (Evidence-First): vyhodnotenie, či ide o skutočný stroj alebo hračku/model podľa mierky okolia, textúry podkladu (piesok/koberec/stôl vs. asfalt/hlina), hrúbky plastových dielov a spojov.',
    },
    confidence: {
      type: 'OBJECT',
      description:
        '4. POLE (Evidence-First): rozdelená miera istoty zvlášť pre typ stroja, značku a presný model.',
      properties: {
        typeConfidence: {
          type: 'STRING',
          enum: ['high', 'medium', 'low'],
          description: 'Istota určenia typu/kategórie stroja ("high" | "medium" | "low").',
        },
        brandConfidence: {
          type: 'STRING',
          enum: ['high', 'medium', 'low'],
          description:
            'Istota určenia značky/výrobcu ("high" | "medium" | "low"). Ak značka nie je jasne overiteľná, MUSÍ byť "low".',
        },
        modelConfidence: {
          type: 'STRING',
          enum: ['high', 'medium', 'low'],
          description:
            'Istota určenia presného modelu ("high" | "medium" | "low"). Ak model nie je jasne overiteľný, MUSÍ byť "low".',
        },
      },
      required: ['typeConfidence', 'brandConfidence', 'modelConfidence'],
    },
    isMachine: {
      type: 'BOOLEAN',
      description:
        'true iba ak je na fotke skutočný pracovný stroj alebo jeho fyzická 3D hračka/model; false ak nejde o stroj, ide o obrazovku/2D obrázok alebo nečitateľnú fotku.',
    },
    isToyOrModel: {
      type: 'BOOLEAN',
      description:
        'true ak ide o fyzickú 3D hračku alebo zberateľský model (napr. Bruder, Siku, LEGO, Lena, interiér/koberec/pieskovisko s plastovými spojmi), false pre skutočný stroj.',
    },
    machineType: {
      type: 'STRING',
      description:
        'Presný slovenský typ stroja (napr. "pásové rýpadlo", "traktor bager", "čelný nakladač", "autodomiešavač", "cestný valec", "smetiarske auto", "poľnohospodársky traktor"). Nikdy nepoužívaj slovo "traktorbagor".',
    },
    brand: {
      type: 'STRING',
      description:
        'Pôvodný výrobca stroja podľa čitateľných nápisov a jednoznačnej konštrukcie (napr. "Tatra", "Locust", "Wacker Neuson", "Zetor", "LKT", "JCB", "Takeuchi", "Kubota", "Liebherr", pri LEGO hračke "LEGO"). NIKDY nie požičovňa (LOXAM, RAMIRENT, BOELS). Ak brandConfidence === "low", MUSÍ byť "" (netipuj!).',
    },
    model: {
      type: 'STRING',
      description:
        'Presné modelové označenie stroja (napr. "ViO57-6", "EZ50", "4CX", "815", "7745", "TB216"), IBA ak modelConfidence nie je "low"; inak MUSÍ byť "" (nevymýšľaj!).',
    },
    exactName: {
      type: 'STRING',
      description:
        'Čistá značka a model stroja (napr. "Yanmar ViO57-6", "JCB 4CX"), alebo iba značka ak modelConfidence === "low". Ak brandConfidence === "low", MUSÍ byť "".',
    },
    visualNotes: {
      type: 'STRING',
      description:
        'Stručné technické zhrnutie detailov konštrukcie (tvar kabíny, kapoty, vetracích mriežok, protizávažia, geometrie ramena), ktoré dopĺňa visualCues a scaleAssessment.',
    },
    photoTip: {
      type: 'STRING',
      nullable: true,
      description:
        'Krátky praktický tip v slovenčine pre druhú fotku (napr. "Skús odfotiť stroj viac z boku alebo bližšie k logu na ramene."), vyplň vždy keď typeConfidence !== "high", brandConfidence === "low" alebo pri dileme viacerých modelov tej istej značky; inak null.',
    },
    candidateModels: {
      type: 'ARRAY',
      nullable: true,
      description:
        'Voliteľné pole 2 až 4 kandidátskych modelov TEJ ISTEJ ZNAČKY ({ name, hint }), vyplň iba keď modelConfidence !== "high" a brandConfidence !== "low"; pri rôznych značkách, neznámej značke alebo istom modeli vráť [].',
      items: {
        type: 'OBJECT',
        properties: {
          name: {
            type: 'STRING',
            description: 'Názov kandidátskeho modelu tej istej značky (napr. "CAT 308 CR").',
          },
          hint: {
            type: 'STRING',
            description:
              'Krátka slovenská nápoveda na odlíšenie modelu (napr. "8-tonový pásový bager, kompaktná zadná časť").',
          },
        },
        required: ['name'],
      },
    },
    bothPhotosValidMachine: {
      type: 'BOOLEAN',
      nullable: true,
      description:
        'Iba pri vstupe s 2 rôznymi fotkami stroja: true ak 1. aj 2. fotografia skutočne zobrazujú tento pracovný stroj (alebo jeho 3D hračku) a sú platné; false ak 2. fotka nezobrazuje stroj alebo je neplatná. Pri 1 fotke null.',
    },
    legoSeries: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO (isToyOrModel === true a značka LEGO): názov série/sady (napr. "City", "Technic", "Duplo", "Creator"). Pre ne-LEGO alebo pri neistote null.',
    },
    legoSetNumber: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: presné číslo setu (napr. "60420"), iba ak je spoľahlivo rozpoznateľné; inak null (nehádaj).',
    },
    legoReleaseYear: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: rok uvedenia na trh ako číslo (napr. 2026), iba ak je spoľahlivo určiteľný; inak null (nehádaj).',
    },
    legoSearchQuery: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: krátke anglické kľúčové slová pre vyhľadávanie v LEGO katalógu Rebrickable (napr. "yellow construction excavator", "dump truck"), bez slova "LEGO". Pre ne-LEGO null.',
    },
    minPartsEstimate: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: orientačný minimálny počet dielikov setu (napr. 80, 150, 400); pre ne-LEGO null.',
    },
    maxPartsEstimate: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: orientačný maximálny počet dielikov setu (napr. 250, 400, 900); pre ne-LEGO null.',
    },
    minYearEstimate: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: orientačný minimálny rok vydania podľa modernosti dielikov (napr. 2020); pre ne-LEGO null.',
    },
    maxYearEstimate: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: voliteľný horný rok vydania (napr. 2026); inak null.',
    },
    legoElementId: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: čitateľné 6–8-miestne element_id na dieliku/nálepke; inak null.',
    },
    legoPartNum: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: spoľahlivo rozpoznané číslo LEGO dielu part_num (napr. "3001"); inak null.',
    },
    legoPartColorId: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: voliteľné Rebrickable color_id rozpoznaného dielu; inak null.',
    },
  },
  required: [
    'visibleText',
    'visualCues',
    'scaleAssessment',
    'confidence',
    'isMachine',
    'isToyOrModel',
    'machineType',
    'brand',
    'model',
    'exactName',
    'visualNotes',
  ],
};

function buildTaxonomyLinesFromCategories() {
  if (!Array.isArray(CATEGORY_GROUPS) || CATEGORY_GROUPS.length === 0) {
    return `- stavba: ${FALLBACK_SUBCATEGORY_NAMES.slice(0, 7).join(', ')}`;
  }
  return CATEGORY_GROUPS.map((g) => {
    const subs = (g.subcategories || [])
      .map((s) => `"${s.name}" [${s.icon}]`)
      .join(', ');
    return `- group="${g.id}": ${subs}`;
  }).join('\n');
}

function truncateStep2Field(value, maxLen = 100) {
  const s = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  return s.length > maxLen ? `${s.slice(0, maxLen - 1).trimEnd()}…` : s;
}

function buildCompactStep1ForStep2(step1 = {}, rebrickableInfo = null) {
  const cues = step1?.visualCues || {};
  const compactCues = {};
  const chassis = truncateStep2Field(cues.chassis, 70);
  const workTool = truncateStep2Field(cues.workTool, 70);
  const dominantColor = truncateStep2Field(cues.dominantColor, 50);
  const environment = truncateStep2Field(cues.environment, 50);
  if (chassis) compactCues.chassis = chassis;
  if (workTool) compactCues.workTool = workTool;
  if (dominantColor) compactCues.dominantColor = dominantColor;
  if (environment) compactCues.environment = environment;

  const hasExactRebrickable = Boolean(rebrickableInfo?.exactMatch);
  const visibleText = Array.isArray(step1.visibleText)
    ? step1.visibleText
        .map((t) => truncateStep2Field(t, 40))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  const scaleAssessment = truncateStep2Field(step1.scaleAssessment, 90);
  const visualNotes = truncateStep2Field(step1.visualNotes, 150);
  const photoTip = truncateStep2Field(step1.photoTip, 120);

  const compact = {
    isToyOrModel: Boolean(step1.isToyOrModel),
    machineType: truncateStep2Field(step1.machineType, 60),
    ...(step1.brand ? { brand: truncateStep2Field(step1.brand, 50) } : {}),
    ...(step1.model ? { model: truncateStep2Field(step1.model, 50) } : {}),
    ...(step1.exactName ? { exactName: truncateStep2Field(step1.exactName, 70) } : {}),
    confidence: step1.confidence || 'low',
    ...(visibleText.length > 0 ? { visibleText } : {}),
    ...(Object.keys(compactCues).length > 0 ? { visualCues: compactCues } : {}),
    ...(scaleAssessment ? { scaleAssessment } : {}),
    ...(visualNotes ? { visualNotes } : {}),
    ...(!hasExactRebrickable && photoTip ? { photoTip } : {}),
    ...(!hasExactRebrickable &&
    Array.isArray(step1.candidateModels) &&
    step1.candidateModels.length >= 2
      ? {
          candidateModels: step1.candidateModels.slice(0, 4).map((c) => ({
            name: truncateStep2Field(c?.name, 60),
            ...(c?.hint ? { hint: truncateStep2Field(c.hint, 80) } : {}),
          })),
        }
      : {}),
  };

  if (step1.isToyOrModel) {
    if (step1.legoSeries) compact.legoSeries = truncateStep2Field(step1.legoSeries, 40);
    if (step1.legoSetNumber) compact.legoSetNumber = truncateStep2Field(step1.legoSetNumber, 20);
    if (step1.legoReleaseYear) compact.legoReleaseYear = step1.legoReleaseYear;
  }

  return compact;
}

export function buildStep2EnrichmentPrompt(step1, rebrickableInfo = null) {
  const taxonomyLines = buildTaxonomyLinesFromCategories();
  const compactStep1 = buildCompactStep1ForStep2(step1, rebrickableInfo);
  const isToy = Boolean(step1?.isToyOrModel);
  const hasExactRebrickable = Boolean(rebrickableInfo?.exactMatch);
  const typeConf =
    step1?.confidenceBreakdown?.typeConfidence || step1?.confidence || 'medium';
  const brandConf =
    step1?.confidenceBreakdown?.brandConfidence || step1?.confidence || 'low';
  const modelConf =
    step1?.confidenceBreakdown?.modelConfidence || step1?.confidence || 'low';

  const brandRule =
    brandConf === 'low' && !hasExactRebrickable
      ? '- ZÁKAZ VYMÝŠĽANIA ZNAČKY (brandConfidence="low"): použi len typ z machineType.'
      : modelConf === 'low' && !hasExactRebrickable
      ? `- ZÁKAZ VYMÝŠĽANIA MODELU (modelConfidence="low"): použi len značku "${step1?.brand || ''}".`
      : '- Zachovaj značku/model z Kroku 1 (nikdy požičovne Loxam/Boels/Ramirent, nikdy "traktorbagor" → vždy "traktor bager").';

  let rebrickableSection = '';
  if (rebrickableInfo?.exactMatch) {
    const m = rebrickableInfo.exactMatch;
    rebrickableSection = `\nREBRICKABLE HIT: set=${m.set_num}, name="${m.name || ''}", series="${m.theme_name || ''}", year=${m.year ?? 'null'}, parts=${m.num_parts ?? 'null'}. Použi presne legoSeries="${m.theme_name || ''}", legoSetNumber="${m.setNumber || ''}", legoReleaseYear=${m.year ?? 'null'}.`;
  } else if (
    Array.isArray(rebrickableInfo?.candidates) &&
    rebrickableInfo.candidates.length > 0
  ) {
    const compactCandidates = rebrickableInfo.candidates.slice(0, 4).map((c) => ({
      set_num: c.set_num,
      name: truncateStep2Field(c.name, 50),
      year: c.year,
      theme: c.theme_name,
    }));
    rebrickableSection = `\nREBRICKABLE KANDIDÁTI: ${JSON.stringify(compactCandidates)} — ak jeden jednoznačne sedí, použi ho; inak nechaj legoSetNumber:null a daj 2–4 sady do candidateModels.`;
  }

  const extraRules = [];
  if (typeConf !== 'high') {
    extraRules.push(
      '- alternativeSubcategories: 2–3 iné platné subcategoryId (napr. ["sub-nakladace","sub-bagre"]).'
    );
  }
  const hasModelDilemma =
    !hasExactRebrickable &&
    brandConf !== 'low' &&
    modelConf !== 'high' &&
    Boolean(step1?.brand);
  if (hasModelDilemma) {
    extraRules.push(
      `- candidateModels: ak váhaš medzi modelmi značky "${step1.brand}", uveď 2–4 {"name":"${step1.brand} ...","hint":"krátky rozdiel"}; inak [].`
    );
  }
  const needsPhotoTip =
    !hasExactRebrickable &&
    (typeConf !== 'high' ||
      brandConf === 'low' ||
      (hasModelDilemma &&
        Array.isArray(step1?.candidateModels) &&
        step1.candidateModels.length >= 2));
  if (needsPhotoTip) {
    extraRules.push('- photoTip: 1 krátka praktická SK veta ako odfotiť 2. uhol.');
  }

  const modeRules = isToy
    ? `HRAČKA (group-hracky): categoryEmoji="🧸", pri replike doplň isExactReplica/originalMachineName/toyManufacturer a max 1–2 vety detailedDescription (inak ""). Pri LEGO doplň legoInfo (napr. "City 60498 (2026)"), pre ne-LEGO nechaj lego* null.`
    : `SKUTOČNÝ STROJ: stručné chassis, weight, capacityOrReach + stats (3 položky, stars 1–5): 1) "Výkon motora" (HP), 2) "Hmotnosť" (t), 3) práca podľa podkategórie (Bagre: Objem lyžice m³, Nakladače: Nosnosť nakladača t, Buldozéry/Pluhy/Ratraky: Šírka radlice m, Žeriavy: Nosnosť/Dosah m/t, Miešačky: Objem bubna m³, Valce: Šírka valca m, Sklápače/Kamióny/Odťahovky/VZV: Nosnosť t, Cisterny: Objem nádrže tis. l, Traktory: Ťažná sila t, Kombajny: Šírka lišty m, Lesné: Dosah ramena m, Kosačky: Šírka záberu m, Smetiari/Zametacie: Objem m³, Špeciálne: Pracovný dosah m/t).`;

  return `Rýchla kategorizácia a stručné SK texty pre Garáž strojov (3-ročné dieťa). Vráť iba kompaktný JSON podľa schémy.

KROK 1: ${JSON.stringify(compactStep1)}${rebrickableSection}

TAXONÓMIA:
${taxonomyLines}

PRIORITY: hračka/scaleAssessment→group-hracky; snežná radlica/posýpač→sub-snezne-pluhy; ratrak/PistenBully/Prinoth→sub-ratraky; traktor bager (vpredu lyžica+vzadu podkop)→sub-bagre; pásový buldozér s čelnou zemnou radlicou bez kopacieho ramena a bez nakladacej lyžice (buldozer: CAT D4–D11, Komatsu D37–D475, Liebherr PR 7xx)→sub-buldozery; miešačka/betónpumpa→sub-miesacky-beton; zametacie kefy→sub-zametacie; cisterna→sub-cisterny; smetiari→sub-smetiari; LKT→sub-lesne-stroje; Locust/UNC→sub-nakladace.

PRAVIDLÁ:
${brandRule}
- Texty (SK, veľmi stručne): shortDescription = 1 krátka veselá veta (max 15 slov); detailedDescription = ${
    isToy ? '1 veta iba pri replike, inak ""' : '2 krátke vety (max 30 slov)'
  }; colorName + colorHex (#RRGGBB); detectedObjectLabel z machineType.
- ${modeRules}${extraRules.length > 0 ? `\n${extraRules.join('\n')}` : ''}`;
}

const SCHEMA_SUBCATEGORY_ID_ENUM = (
  Array.isArray(ALL_SUBCATEGORY_IDS) && ALL_SUBCATEGORY_IDS.length > 0
    ? ALL_SUBCATEGORY_IDS
    : []
)
  .map((v) => String(v || '').trim())
  .filter(Boolean);

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    visualClues: {
      type: 'OBJECT',
      description:
        'PRVÉ POLE — krátky technický popis tvaru kabíny, protizávažia, podvozku, geometrie ramena a všetkých čitateľných nápisov/štítkov na stroji PRED určením značky a modelu.',
      properties: {
        markingsAndLogos: {
          type: 'STRING',
          description:
            'Všetky čitateľné nápisy, logá, výrobné štítky a číselné kódy na kapote, kabíne, dverách či ramene (napr. "JCB 4CX", "PC138US", "7745", alebo logo požičovne "Loxam"/"Boels").',
        },
        colorSchemeAndDesign: {
          type: 'STRING',
          description:
            'Tvar kabíny, protizávažia, profil kapoty a farebná schéma (pri logu požičovne ako Loxam/Boels/Ramirent určiť výrobcu podľa tvaru konštrukcie, nie farby).',
        },
        chassisAndWorkPart: {
          type: 'STRING',
          description:
            'Podvozok (pásy vs. kolesá) a geometria ramena / pracovná nadstavba (predná lopata + zadné podkopové rameno, miešací bubon, cisterna, lis na odpad, snežná radlica, hákový nakladač).',
        },
        environmentAndScale: {
          type: 'STRING',
          description:
            'Prostredie a mierka: reálny exteriér vs. hračka/model (koberec, detská ruka, interiér, plastové spoje/skrutky, mierka voči tráve/zámkovej dlažbe).',
        },
      },
      required: [
        'markingsAndLogos',
        'colorSchemeAndDesign',
        'chassisAndWorkPart',
        'environmentAndScale',
      ],
    },
    brand: {
      type: 'STRING',
      description:
        'Skutočný výrobca stroja určený z nápisov a tvaru konštrukcie (napr. "JCB", "Caterpillar", "Komatsu", "Kubota", "Takeuchi", "Wacker Neuson", "Zetor", "Tatra"). Pri prelakovanom stroji z požičovne (Loxam/Boels/Ramirent) uviesť skutočného výrobcu, inak "".',
    },
    model: {
      type: 'STRING',
      description:
        'Presné modelové označenie stroja (napr. "4CX", "PC138US", "320", "7745", "815"), ak je rozpoznateľné; inak "".',
    },
    name: {
      type: 'STRING',
      description:
        'Výhradne značka a model stroja (napr. "JCB 4CX", "Komatsu PC138US", "Caterpillar 320", "Zetor 7745", "Tatra 815"), alebo iba skutočná značka ak model nie je známy. ZAKÁZANÉ uvádzať typ stroja, iba ak nie je rozpoznateľná ani značka. Nikdy nepoužívaj tvar "traktorbagor".',
    },
    exactName: {
      type: 'STRING',
      description:
        'Rovnaký čistý názov značky a modelu ako v poli "name" (bez typu stroja, nikdy nie "traktorbagor").',
    },
    status: {
      type: 'STRING',
      enum: ['ok', 'blurry', 'not_a_machine', 'screen_or_picture'],
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
      description:
        'Úroveň istoty identifikácie: "high", "medium" alebo "low". Nastav "low", ak si nie si istý skutočným výrobcom (napr. prelakovaný stroj z požičovne) alebo presným modelom.',
    },
    retryHint: { type: 'STRING' },
    photoTip: {
      type: 'STRING',
      nullable: true,
      description:
        'Voliteľný krátky praktický tip v slovenčine pre druhú fotku (napr. "Skús odfotiť stroj viac z boku alebo bližšie k logu na ramene."), vyplň keď typeConfidence !== "high" alebo brandConfidence === "low"; inak null.',
    },
    isMachine: { type: 'BOOLEAN' },
    group: {
      type: 'STRING',
      enum: SCHEMA_GROUP_ENUM,
      nullable: true,
    },
    category: {
      type: 'STRING',
      enum: SCHEMA_CATEGORY_ENUM,
      nullable: true,
    },
    alternativeSubcategories: {
      type: 'ARRAY',
      nullable: true,
      description:
        'Voliteľné pole max 2–3 platných subcategoryId (napr. ["sub-nakladace", "sub-bagre"]), vyplň iba ak typeConfidence !== "high"; pri typeConfidence === "high" vráť [].',
      items: {
        type: 'STRING',
        ...(SCHEMA_SUBCATEGORY_ID_ENUM.length > 0
          ? { enum: SCHEMA_SUBCATEGORY_ID_ENUM }
          : {}),
      },
    },
    candidateModels: {
      type: 'ARRAY',
      nullable: true,
      description:
        'Voliteľné pole 2 až 4 objektov { name, hint } kandidátskych modelov TEJ ISTEJ ZNAČKY, vyplň iba ak modelConfidence !== "high" a brandConfidence !== "low"; pri neznámej značke, istom modeli alebo rôznych značkách vráť [].',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['name'],
      },
    },
    isToyOrModel: { type: 'BOOLEAN' },
    isExactReplica: { type: 'BOOLEAN' },
    originalMachineName: { type: 'STRING' },
    toyManufacturer: { type: 'STRING' },
    toyDimensions: { type: 'STRING' },
    legoSeries: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: názov série/sady (napr. "City", "Technic", "Duplo", "Creator"); pre ne-LEGO null.',
    },
    legoSetNumber: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: číslo setu (napr. "60420"), ak je známe; inak null.',
    },
    legoReleaseYear: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: rok uvedenia na trh (napr. 2026), ak je známy; inak null.',
    },
    legoInfo: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: formátovaný popis série/setu/roku (napr. "City 2026", "City 60420 (2026)" alebo "City"); pre ne-LEGO null.',
    },
    detectedObjectLabel: { type: 'STRING' },
    categoryEmoji: { type: 'STRING' },
    colorName: { type: 'STRING' },
    colorHex: { type: 'STRING' },
    shortDescription: {
      type: 'STRING',
      description:
        'Stručná slovenská veta s presným typom stroja a bližším určením (napr. "Traktor bager..." alebo "Pásové rýpadlo...").',
    },
    detailedDescription: { type: 'STRING' },
    chassis: { type: 'STRING' },
    weight: { type: 'STRING' },
    capacityOrReach: { type: 'STRING' },
    stats: {
      type: 'ARRAY',
      description:
        'Pre skutočné pracovné stroje (isToyOrModel === false) presne 3 porovnávacie atribúty: 1. Výkon motora (v HP), 2. Hmotnosť (v t), 3. Špecifický atribút práce pre danú podkategóriu; každý s hodnotením stars 1–5 (1=mini, 2=malý, 3=stredný, 4=veľký, 5=gigant). Pre hračky alebo ne-stroje vráť prázdne pole [].',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          value: { type: 'STRING' },
          stars: { type: 'INTEGER' },
        },
        required: ['label', 'value', 'stars'],
      },
    },
  },
  required: [
    'visualClues',
    'brand',
    'model',
    'name',
    'exactName',
    'status',
    'confidence',
    'retryHint',
    'isMachine',
    'isToyOrModel',
    'isExactReplica',
    'originalMachineName',
    'toyManufacturer',
    'toyDimensions',
    'detectedObjectLabel',
    'categoryEmoji',
    'colorName',
    'colorHex',
    'shortDescription',
    'detailedDescription',
    'chassis',
    'weight',
    'capacityOrReach',
    'stats',
  ],
};

/**
 * Zostaví odľahčenú JSON schému pre Krok 2 (bez dlhých popisov a bez polí už pevne
 * ukotvených z Kroku 1 / Rebrickable), čím výrazne zrýchli generovanie odpovede.
 */
export function buildStep2ResponseSchema(step1 = {}, rebrickableInfo = null) {
  const isToy = Boolean(step1?.isToyOrModel);
  const isLego = isStep1LegoToy(step1);
  const hasExactRebrickable = Boolean(rebrickableInfo?.exactMatch);
  const typeConf =
    step1?.confidenceBreakdown?.typeConfidence || step1?.confidence || 'medium';
  const brandConf =
    step1?.confidenceBreakdown?.brandConfidence || step1?.confidence || 'low';
  const modelConf =
    step1?.confidenceBreakdown?.modelConfidence || step1?.confidence || 'low';

  const properties = {
    group: {
      type: 'STRING',
      enum: SCHEMA_GROUP_ENUM,
      nullable: true,
    },
    category: {
      type: 'STRING',
      enum: SCHEMA_CATEGORY_ENUM,
      nullable: true,
    },
    detectedObjectLabel: { type: 'STRING' },
    categoryEmoji: { type: 'STRING' },
    colorName: { type: 'STRING' },
    colorHex: { type: 'STRING' },
    shortDescription: { type: 'STRING' },
    detailedDescription: { type: 'STRING' },
  };

  const required = [
    'group',
    'category',
    'detectedObjectLabel',
    'categoryEmoji',
    'colorName',
    'colorHex',
    'shortDescription',
    'detailedDescription',
  ];

  if (isToy) {
    properties.isExactReplica = { type: 'BOOLEAN' };
    properties.originalMachineName = { type: 'STRING' };
    properties.toyManufacturer = { type: 'STRING' };
    properties.toyDimensions = { type: 'STRING' };
    required.push(
      'isExactReplica',
      'originalMachineName',
      'toyManufacturer',
      'toyDimensions'
    );
    if (isLego) {
      properties.legoSeries = { type: 'STRING', nullable: true };
      properties.legoSetNumber = { type: 'STRING', nullable: true };
      properties.legoReleaseYear = { type: 'INTEGER', nullable: true };
      properties.legoInfo = { type: 'STRING', nullable: true };
    }
  } else {
    properties.chassis = { type: 'STRING' };
    properties.weight = { type: 'STRING' };
    properties.capacityOrReach = { type: 'STRING' };
    properties.stats = {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          value: { type: 'STRING' },
          stars: { type: 'INTEGER' },
        },
        required: ['label', 'value', 'stars'],
      },
    };
    required.push('chassis', 'weight', 'capacityOrReach', 'stats');
  }

  if (typeConf !== 'high') {
    properties.alternativeSubcategories = {
      type: 'ARRAY',
      nullable: true,
      items: {
        type: 'STRING',
        ...(SCHEMA_SUBCATEGORY_ID_ENUM.length > 0
          ? { enum: SCHEMA_SUBCATEGORY_ID_ENUM }
          : {}),
      },
    };
  }

  const hasModelDilemma =
    !hasExactRebrickable &&
    brandConf !== 'low' &&
    modelConf !== 'high' &&
    Boolean(step1?.brand);
  if (hasModelDilemma) {
    properties.candidateModels = {
      type: 'ARRAY',
      nullable: true,
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['name'],
      },
    };
  }

  const needsPhotoTip =
    !hasExactRebrickable &&
    (typeConf !== 'high' ||
      brandConf === 'low' ||
      (hasModelDilemma &&
        Array.isArray(step1?.candidateModels) &&
        step1.candidateModels.length >= 2));
  if (needsPhotoTip) {
    properties.photoTip = { type: 'STRING', nullable: true };
  }

  return {
    type: 'OBJECT',
    properties,
    required,
  };
}

// In-memory cache for Google Service Account OAuth2 token across warm invocations
let cachedServiceToken = {
  clientEmail: '',
  accessToken: '',
  projectId: DEFAULT_PROJECT_ID,
  expiresAtMs: 0,
};

function parseServiceAccountFromEnv() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    throw new Error('Na serveri chýba premenná prostredia FIREBASE_SERVICE_ACCOUNT.');
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
  } catch {
    throw new Error('Premenná FIREBASE_SERVICE_ACCOUNT nemá platný JSON formát.');
  }

  if (!parsed?.client_email || !parsed?.private_key) {
    throw new Error(
      'Premenná FIREBASE_SERVICE_ACCOUNT neobsahuje povinné polia client_email a private_key.'
    );
  }

  parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
  return parsed;
}

/**
 * Generates a short-lived Google OAuth2 access token for Firestore REST API
 * using pure ESM `jose` (`SignJWT` + `importPKCS8`) with zero CommonJS dependencies.
 */
async function getFirestoreAccessToken() {
  const sa = parseServiceAccountFromEnv();
  const nowMs = Date.now();

  if (
    cachedServiceToken.accessToken &&
    cachedServiceToken.clientEmail === sa.client_email &&
    nowMs < cachedServiceToken.expiresAtMs
  ) {
    return {
      accessToken: cachedServiceToken.accessToken,
      projectId: cachedServiceToken.projectId,
    };
  }

  const tokenUri = sa.token_uri || GOOGLE_OAUTH_TOKEN_URL;
  const nowSec = Math.floor(nowMs / 1000);
  const cryptoKey = await importPKCS8(sa.private_key, 'RS256');

  const assertion = await new SignJWT({
    scope: FIRESTORE_OAUTH_SCOPE,
  })
    .setProtectedHeader({
      alg: 'RS256',
      typ: 'JWT',
      ...(sa.private_key_id ? { kid: sa.private_key_id } : {}),
    })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + 3600)
    .sign(cryptoKey);

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    const desc =
      tokenJson?.error_description || tokenJson?.error || `HTTP ${tokenRes.status}`;
    throw new Error(`Nepodarilo sa získať Google OAuth2 token pre Firestore: ${desc}`);
  }

  const expiresInSec = Number(tokenJson.expires_in) || 3600;
  const projectId = sa.project_id || DEFAULT_PROJECT_ID;

  cachedServiceToken = {
    clientEmail: sa.client_email,
    accessToken: tokenJson.access_token,
    projectId,
    expiresAtMs: nowMs + Math.max(60, expiresInSec - 300) * 1000,
  };

  return {
    accessToken: cachedServiceToken.accessToken,
    projectId,
  };
}

/**
 * Verifies Firebase ID token directly via Google Identity Toolkit REST API (`accounts:lookup`).
 */
async function verifyFirebaseIdToken(idToken) {
  const webApiKey = (
    process.env.FIREBASE_WEB_API_KEY ||
    firebaseConfig.apiKey ||
    ''
  ).trim();

  if (!webApiKey) {
    throw new Error('Chýba FIREBASE_WEB_API_KEY pre overenie prihlásenia.');
  }

  const lookupRes = await fetch(
    `${IDENTITY_TOOLKIT_LOOKUP_URL}?key=${encodeURIComponent(webApiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ idToken }),
    }
  );

  const lookupJson = await lookupRes.json().catch(() => ({}));
  const user = lookupJson?.users?.[0];

  if (!lookupRes.ok || !user?.localId || user?.disabled) {
    return null;
  }

  return {
    uid: user.localId,
    email: (user.email || '').trim(),
  };
}

function buildDailyLimitDocUrl(projectId, docId) {
  return `${FIRESTORE_REST_BASE}/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/daily_limits/${encodeURIComponent(docId)}`;
}

async function readDailyLimitCount(accessToken, projectId, docId) {
  const url = buildDailyLimitDocUrl(projectId, docId);
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) {
    return 0;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }

  const countField = data?.fields?.count;
  return Number(countField?.integerValue ?? countField?.doubleValue ?? 0) || 0;
}

async function writeDailyLimitCount(
  accessToken,
  projectId,
  docId,
  { uid, email, date, count }
) {
  const baseUrl = buildDailyLimitDocUrl(projectId, docId);
  const maskQuery = ['uid', 'email', 'date', 'count', 'updatedAt']
    .map((field) => `updateMask.fieldPaths=${field}`)
    .join('&');

  const res = await fetch(`${baseUrl}?${maskQuery}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        uid: { stringValue: String(uid) },
        email: { stringValue: String(email || '') },
        date: { stringValue: String(date) },
        count: { integerValue: String(count) },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
}

function sanitizeRebrickableCacheDocId(setNum) {
  return String(setNum || '')
    .trim()
    .toLowerCase()
    .replace(/[^0-9a-z_-]/g, '');
}

function buildRebrickableCacheDocUrl(projectId, setNum) {
  const docId = sanitizeRebrickableCacheDocId(setNum);
  if (!docId) return null;
  return `${FIRESTORE_REST_BASE}/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/${LEGO_CATALOG_CACHE_COLLECTION}/${encodeURIComponent(docId)}`;
}

/**
 * Číta overený LEGO set z Firestore cache (`lego_catalog_cache/{set_num}`) cez čisté REST API + `jose`.
 * Pri chýbajúcom dokumente, expirácii TTL (30 dní) alebo chybe bezpečne vráti `null`.
 */
export async function readRebrickableSetCache(firestoreAuth, setNum, timeoutMs = 1500) {
  if (!firestoreAuth?.accessToken || !firestoreAuth?.projectId) return null;
  const url = buildRebrickableCacheDocUrl(firestoreAuth.projectId, setNum);
  if (!url) return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }, Math.max(300, Math.round(timeoutMs)))
    : null;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${firestoreAuth.accessToken}`,
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) return null;
    const doc = await res.json().catch(() => null);
    const f = doc?.fields;
    if (!f || typeof f !== 'object') return null;

    const updatedAtIso =
      f.updatedAt?.timestampValue ||
      f.updatedAt?.stringValue ||
      f.cachedAt?.timestampValue ||
      f.cachedAt?.stringValue ||
      '';
    if (updatedAtIso) {
      const updatedAtMs = Date.parse(updatedAtIso);
      if (Number.isFinite(updatedAtMs) && Date.now() - updatedAtMs > REBRICKABLE_CACHE_TTL_MS) {
        return null;
      }
    }

    const cachedSetNum = String(f.set_num?.stringValue || '').trim();
    if (!cachedSetNum) return null;

    const parseIntField = (field) => {
      if (!field) return null;
      const n = Number(field.integerValue ?? field.doubleValue);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    };

    const themeName =
      String(f.theme?.stringValue || f.theme_name?.stringValue || '').trim() || null;
    const imgUrl =
      String(f.img_url?.stringValue || f.set_img_url?.stringValue || '').trim() || null;

    return {
      set_num: cachedSetNum,
      setNumber:
        String(f.setNumber?.stringValue || '').trim() ||
        stripRebrickableSetSuffix(cachedSetNum),
      name: String(f.name?.stringValue || '').trim(),
      year: parseIntField(f.year),
      theme: themeName,
      theme_id: parseIntField(f.theme_id),
      theme_name: themeName,
      num_parts: parseIntField(f.num_parts),
      img_url: imgUrl,
      set_img_url: imgUrl,
      set_url:
        String(f.set_url?.stringValue || '').trim() ||
        `https://rebrickable.com/sets/${encodeURIComponent(cachedSetNum)}/`,
      ...(updatedAtIso ? { updatedAt: updatedAtIso } : {}),
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Uloží nový overený LEGO set do Firestore cache (`lego_catalog_cache/{set_num}`) cez čisté REST API + `jose`.
 * Polia: `set_num`, `name`, `year`, `theme`, `num_parts`, `img_url`, `updatedAt` (+ voliteľné `set_url`, `theme_id`).
 * Nikdy nevyhodí výnimku (best-effort cache).
 */
export async function writeRebrickableSetCache(firestoreAuth, setObj, timeoutMs = 1500) {
  if (!firestoreAuth?.accessToken || !firestoreAuth?.projectId || !setObj?.set_num) {
    return false;
  }
  const baseUrl = buildRebrickableCacheDocUrl(firestoreAuth.projectId, setObj.set_num);
  if (!baseUrl) return false;

  const themeVal = String(setObj.theme || setObj.theme_name || '').trim();
  const imgVal = String(setObj.img_url || setObj.set_img_url || '').trim();
  const fields = {
    set_num: { stringValue: String(setObj.set_num).trim() },
    name: { stringValue: String(setObj.name || '').trim() },
    ...(Number.isFinite(Number(setObj.year))
      ? { year: { integerValue: String(Math.trunc(Number(setObj.year))) } }
      : {}),
    theme: { stringValue: themeVal },
    ...(Number.isFinite(Number(setObj.num_parts))
      ? { num_parts: { integerValue: String(Math.trunc(Number(setObj.num_parts))) } }
      : {}),
    img_url: { stringValue: imgVal },
    updatedAt: { timestampValue: new Date().toISOString() },
    ...(Number.isFinite(Number(setObj.theme_id))
      ? { theme_id: { integerValue: String(Math.trunc(Number(setObj.theme_id))) } }
      : {}),
    ...(setObj.set_url ? { set_url: { stringValue: String(setObj.set_url).trim() } } : {}),
  };
  const maskQuery = Object.keys(fields)
    .map((field) => `updateMask.fieldPaths=${field}`)
    .join('&');

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }, Math.max(300, Math.round(timeoutMs)))
    : null;

  try {
    const res = await fetch(`${baseUrl}?${maskQuery}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${firestoreAuth.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    return Boolean(res.ok);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const readLegoCatalogCache = readRebrickableSetCache;
export const writeLegoCatalogCache = writeRebrickableSetCache;

export function parseJsonSafely(rawText) {
  const trimmed = String(rawText || '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .trim();
  if (!trimmed) throw new Error('Prázdna odpoveď z modelu Gemini.');
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // Support fenced ```json ... ``` blocks anywhere inside prose/thinking preamble
    const fencedMatches = [...trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)\s*```/gi)];
    for (let i = fencedMatches.length - 1; i >= 0; i -= 1) {
      const candidate = (fencedMatches[i]?.[1] || '').trim();
      if (!candidate) continue;
      try {
        parsed = JSON.parse(candidate);
        break;
      } catch {
        // Try earlier fenced block or brace slicing
      }
    }

    if (!parsed) {
      const cleaned = trimmed
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } else {
        throw new Error('Odpoveď AI nebola v platnom JSON formáte.');
      }
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Odpoveď AI neobsahovala platný JSON objekt.');
  }
  return parsed;
}

const RENTAL_COMPANY_BRAND_REGEX =
  /\b(loxam|boels|ramirent|kiloutou|zeppelin\s*rental|sunbelt|hss\s*hire|cramo)\b/i;

const GENERIC_ONLY_NAME_REGEX =
  /^(?:(?:zlty|zlta|zlte|oranzovy|oranzova|oranzove|cerveny|cervena|cervene|zeleny|zelena|zelene|modry|modra|modre|biely|biela|biele|cierny|cierna|cierne|sivy|siva|sive|stavebny|stavebna|stavebne|pasovy|pasova|pasove|kolesovy|kolesova|kolesove|velky|velka|maly|mala|mini|kompaktny|kompaktna|celny|celna|celne|teleskopicky|teleskopicka|klbovy|klbova|smykom|riadeny|riadena|terenny|terenna|skladovy|skladova|lesny|lesna|zahradny|zahradna|komunalny|komunalna|mestsky|mestska|zimny|zimna|horsky|horska|polnohospodarsky|polnohospodarska|smetiarsky|smetiarska|zametaci|zametacia|nakladny|nakladna|nakladne|pracovny|pracovna|hrackarsky|hrackarska|neznamy|neznama|nezname)\s+)*(?:traktor\s*bager|traktorbager|rypadlo[\s-]*nakladac|bager\s+na\s+pasoch|bager|minibager|rypadlo|nakladac|manipulator|buldozer|zeriav|autozeriav|plosina|miesacka|domiesavac|autodomiesavac|betonpumpa|valec|finiser|grejder|sklapac|vyklapac|damper|kamion|valnik|tahac|cisterna|odtahovka|prepravnik|vozik|vysokozdvizny\s*vozik|traktor|kombajn|rezacka|harvester|vyvazacka|kosacka|malotraktor|smetiar|smetiarske\s*auto|zametacie\s*auto|snezny\s*pluh|sypac|ratrak|pracovny\s*stroj|hrackarsky\s*stroj|nakladne\s*auto|nakladiak|stroj|vozidlo|auto)$/i;

const AMBIGUITY_CLUE_REGEX =
  /\b(rental|pozicovn\w*|prenaj\w*|repainted|prelakovan\w*|prefarben\w*|prestriekan\w*|weathered|vyblednut\w*|opotreben\w*|osuchan\w*|zhrdzaven\w*|hrdzav\w*|znecisten\w*|zablaten\w*|toy|hrack\w*|maket\w*|replik\w*|miniat\w*|plastov\w*|bruder|siku|lego|dickie|wader|majorette|uncertain|unsure|ambiguous|unclear|unreadable|illegible|obscured|blurred|blurry|generic|unknown|neist\w*|nejasn\w*|necitateln\w*|bez\s+citatelneho\s+napisu|bez\s+napisu|bez\s+loga|neznamy|nezname|vseobecn\w*|pravdepodobne|tazko\s+rozoznat|zakryt\w*|loxam|boels|ramirent|kiloutou|zeppelin\s*rental|sunbelt|hss\s*hire|cramo)\b/i;

export function normalizeConfidenceLevel(rawConfidence, status = 'ok') {
  if (typeof rawConfidence === 'string') {
    const clean = rawConfidence.trim().toLowerCase();
    if (clean === 'high' || clean === 'medium' || clean === 'low') {
      return clean;
    }
  }
  const num = Number(rawConfidence);
  if (Number.isFinite(num) && rawConfidence !== null && rawConfidence !== '') {
    if (num >= ESCALATION_CONFIDENCE_THRESHOLD) return 'high';
    if (num >= 0.45) return 'medium';
    return 'low';
  }
  return status === 'ok' ? 'medium' : 'low';
}

function parseStrictConfidenceToken(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return clean === 'high' || clean === 'medium' || clean === 'low' ? clean : null;
}

export function normalizeStep1Confidence(rawConfidence, isMachine = true) {
  if (!isMachine) {
    return {
      typeConfidence: 'low',
      brandConfidence: 'low',
      modelConfidence: 'low',
      overall: 'low',
    };
  }

  if (rawConfidence && typeof rawConfidence === 'object' && !Array.isArray(rawConfidence)) {
    const fallbackOverall = parseStrictConfidenceToken(rawConfidence.overall);
    const typeConfidence =
      parseStrictConfidenceToken(rawConfidence.typeConfidence) ||
      fallbackOverall ||
      'medium';
    const brandConfidence =
      parseStrictConfidenceToken(rawConfidence.brandConfidence) ||
      fallbackOverall ||
      'low';
    const modelConfidence =
      parseStrictConfidenceToken(rawConfidence.modelConfidence) ||
      fallbackOverall ||
      'low';

    let overall = 'medium';
    if (typeConfidence === 'low' || brandConfidence === 'low') {
      overall = 'low';
    } else if (
      typeConfidence === 'high' &&
      brandConfidence === 'high' &&
      modelConfidence === 'high'
    ) {
      overall = 'high';
    }

    return {
      typeConfidence,
      brandConfidence,
      modelConfidence,
      overall,
    };
  }

  // 100 % backwards compatibility for legacy scalar string/number/missing confidence
  const legacyLevel = normalizeConfidenceLevel(rawConfidence, 'ok');
  return {
    typeConfidence: legacyLevel,
    brandConfidence: legacyLevel,
    modelConfidence: legacyLevel,
    overall: legacyLevel,
  };
}

export function normalizeStep1VisibleText(rawVisibleText) {
  if (!Array.isArray(rawVisibleText)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawVisibleText) {
    const clean = fixTraktorBagerSpelling(String(item ?? '').replace(/\s+/g, ' ').trim());
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function normalizeStep1VisualCues(rawCues) {
  const src = rawCues && typeof rawCues === 'object' && !Array.isArray(rawCues) ? rawCues : {};
  return {
    chassis: fixTraktorBagerSpelling(String(src.chassis || '').trim()),
    workTool: fixTraktorBagerSpelling(String(src.workTool || '').trim()),
    dominantColor: fixTraktorBagerSpelling(String(src.dominantColor || '').trim()),
    environment: fixTraktorBagerSpelling(String(src.environment || '').trim()),
  };
}

function capitalizeFirstLetter(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function normalizeStep1Output(s1Raw) {
  const raw = s1Raw && typeof s1Raw === 'object' ? s1Raw : {};
  const isMachine = Boolean(raw.isMachine);
  const isToyOrModel = isMachine ? Boolean(raw.isToyOrModel) : false;

  const visibleText = normalizeStep1VisibleText(raw.visibleText);
  const visualCues = normalizeStep1VisualCues(raw.visualCues);
  const scaleAssessment = fixTraktorBagerSpelling(String(raw.scaleAssessment || '').trim());

  const confNorm = normalizeStep1Confidence(raw.confidence, isMachine);
  const confidenceBreakdown = {
    typeConfidence: confNorm.typeConfidence,
    brandConfidence: confNorm.brandConfidence,
    modelConfidence: confNorm.modelConfidence,
  };

  const rawBrand = fixTraktorBagerSpelling(String(raw.brand || '').trim());
  const rawModel = fixTraktorBagerSpelling(String(raw.model || '').trim());
  const rawExactName = fixTraktorBagerSpelling(String(raw.exactName || '').trim());
  const machineType = isMachine
    ? fixTraktorBagerSpelling(String(raw.machineType || '').trim())
    : '';

  // Anti-hallucination enforcement: suppress guessed brand when brandConfidence === 'low',
  // and suppress guessed model when modelConfidence === 'low' (or brand is suppressed).
  const suppressBrand = !isMachine || confidenceBreakdown.brandConfidence === 'low';
  const suppressModel = suppressBrand || confidenceBreakdown.modelConfidence === 'low';

  const brand = suppressBrand ? '' : rawBrand;
  const model = suppressModel ? '' : rawModel;
  const combinedBrandModel =
    brand && model
      ? model.toLowerCase().startsWith(brand.toLowerCase())
        ? model
        : `${brand} ${model}`
      : brand || model;

  const exactName = !isMachine || suppressBrand
    ? ''
    : suppressModel
    ? brand
    : rawExactName || combinedBrandModel;

  const synthesizedNotes = [
    visibleText.length > 0 ? `Nápisy: ${visibleText.join(', ')}` : '',
    visualCues.dominantColor ? `Farba: ${visualCues.dominantColor}` : '',
    visualCues.chassis ? `Podvozok: ${visualCues.chassis}` : '',
    visualCues.workTool ? `Nástroj: ${visualCues.workTool}` : '',
    visualCues.environment ? `Prostredie: ${visualCues.environment}` : '',
    scaleAssessment ? `Mierka: ${scaleAssessment}` : '',
  ]
    .filter(Boolean)
    .join('; ');

  const visualNotes =
    fixTraktorBagerSpelling(String(raw.visualNotes || '').trim()) || synthesizedNotes;

  const legoMeta = normalizeLegoMetadata(
    {
      brand,
      exactName,
      name: exactName,
      legoSeries: raw.legoSeries,
      legoSetNumber: raw.legoSetNumber,
      legoReleaseYear: raw.legoReleaseYear,
    },
    { isToyOrModel }
  );

  const legoSearchQuery =
    isToyOrModel &&
    typeof raw.legoSearchQuery === 'string' &&
    raw.legoSearchQuery.trim()
      ? raw.legoSearchQuery
          .trim()
          .replace(/\blego\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim() || null
      : null;

  const candidateModels = isMachine
    ? normalizeCandidateModels(raw.candidateModels, brand, {
        brandConfidence: confidenceBreakdown.brandConfidence,
        modelConfidence: confidenceBreakdown.modelConfidence,
      })
    : [];

  const rawPhotoTip =
    typeof raw.photoTip === 'string'
      ? fixTraktorBagerSpelling(raw.photoTip.trim())
      : '';
  const photoTip =
    isMachine &&
    (confidenceBreakdown.typeConfidence !== 'high' ||
      confidenceBreakdown.brandConfidence === 'low' ||
      candidateModels.length >= 2) &&
    rawPhotoTip
      ? rawPhotoTip
      : null;

  const bothPhotosValidMachine =
    typeof raw.bothPhotosValidMachine === 'boolean'
      ? raw.bothPhotosValidMachine
      : null;

  const isLegoStep1 = isStep1LegoToy({
    isMachine,
    isToyOrModel,
    brand,
    exactName,
    visualNotes,
  });

  const currentYear = new Date().getUTCFullYear();
  const parseOptionalInt = (val, minVal, maxVal) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const t = Math.trunc(n);
    if (t < minVal || t > maxVal) return null;
    return t;
  };
  let minPartsEstimate = isLegoStep1 ? parseOptionalInt(raw.minPartsEstimate, 1, 20000) : null;
  let maxPartsEstimate = isLegoStep1 ? parseOptionalInt(raw.maxPartsEstimate, 1, 25000) : null;
  if (minPartsEstimate !== null && maxPartsEstimate !== null && minPartsEstimate > maxPartsEstimate) {
    maxPartsEstimate = null;
  }
  let minYearEstimate = isLegoStep1
    ? parseOptionalInt(raw.minYearEstimate, 1958, currentYear + 1)
    : null;
  let maxYearEstimate = isLegoStep1
    ? parseOptionalInt(raw.maxYearEstimate, 1958, currentYear + 1)
    : null;
  if (minYearEstimate !== null && maxYearEstimate !== null && minYearEstimate > maxYearEstimate) {
    maxYearEstimate = null;
  }
  const legoElementId =
    isLegoStep1 &&
    (typeof raw.legoElementId === 'string' || typeof raw.legoElementId === 'number') &&
    /^[0-9]{5,9}$/.test(String(raw.legoElementId).trim())
      ? String(raw.legoElementId).trim()
      : null;
  const legoPartNum =
    isLegoStep1 &&
    typeof raw.legoPartNum === 'string' &&
    /^[0-9a-zA-Z._-]{2,20}$/.test(raw.legoPartNum.trim())
      ? raw.legoPartNum.trim()
      : null;
  const legoPartColorId = isLegoStep1
    ? parseOptionalInt(raw.legoPartColorId, 0, 9999)
    : null;

  return {
    visibleText,
    visualCues,
    scaleAssessment,
    confidenceBreakdown,
    confidence: confNorm.overall,
    isMachine,
    isToyOrModel,
    brand,
    model,
    exactName,
    machineType,
    visualNotes,
    photoTip,
    candidateModels,
    bothPhotosValidMachine,
    legoSeries: legoMeta.legoSeries,
    legoSetNumber: legoMeta.legoSetNumber,
    legoReleaseYear: legoMeta.legoReleaseYear,
    legoSearchQuery: isLegoStep1 ? legoSearchQuery : null,
    minPartsEstimate,
    maxPartsEstimate,
    minYearEstimate,
    maxYearEstimate,
    legoElementId,
    legoPartNum,
    legoPartColorId,
    _suppressedBrand: Boolean(isMachine && suppressBrand && rawBrand),
    _suppressedModel: Boolean(isMachine && suppressModel && rawModel),
  };
}

export function resolveNumericConfidence(rawConfidence, status = 'ok') {
  if (typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)) {
    return Math.max(0, Math.min(1, rawConfidence));
  }
  if (typeof rawConfidence === 'string') {
    const clean = rawConfidence.trim().toLowerCase();
    if (clean === 'high') return 0.92;
    if (clean === 'medium') return 0.72;
    if (clean === 'low') return 0.35;
    const parsed = Number(clean);
    if (Number.isFinite(parsed) && clean !== '') {
      return Math.max(0, Math.min(1, parsed));
    }
  }
  return status === 'ok' ? 0.72 : 0.2;
}

function isGenericOrMissingBrandModelName(name) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  const ascii = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return GENERIC_ONLY_NAME_REGEX.test(ascii);
}

function findAmbiguityClueMatch(parsed) {
  const cluesText = formatVisualCluesText(parsed?.visualClues);
  const combined = [
    cluesText,
    parsed?.shortDescription,
    parsed?.detailedDescription,
    parsed?.detectedObjectLabel,
    parsed?.brand,
    parsed?.model,
    parsed?.name,
    parsed?.exactName,
  ]
    .filter(Boolean)
    .join(' ');
  if (!combined) return '';
  const ascii = combined
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const match = ascii.match(AMBIGUITY_CLUE_REGEX);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Vráti dôvod prípadnej eskalácie (ak je nakonfigurovaná eskalačná kaskáda),
 * alebo prázdny reťazec ak eskalácia nie je potrebná.
 * Vyhodnocuje:
 *  - `confidence < 0.85` (vrátane textových úrovní `"medium"` a `"low"`),
 *  - hračky/makety (`isToyOrModel === true`),
 *  - indície nejednoznačnosti vo `visualClues` alebo popise (`rental`, `repainted`, `weathered`, `toy`, `uncertain`, `generic`, ...),
 *  - chýbajúcu alebo generickú značku / model.
 */
export function getEscalationReason(parsed) {
  if (!parsed || typeof parsed !== 'object') return '';
  const status = String(parsed.status || '').trim().toLowerCase();
  const isMachine = parsed.isMachine === true || status === 'ok';
  if (!isMachine || (status && status !== 'ok')) return '';

  const numericConfidence = resolveNumericConfidence(
    parsed.confidenceScore ?? parsed.confidence,
    status || 'ok'
  );
  if (numericConfidence < ESCALATION_CONFIDENCE_THRESHOLD) {
    return `confidence<${ESCALATION_CONFIDENCE_THRESHOLD} (${
      parsed.confidence ?? numericConfidence
    })`;
  }

  if (parsed.isToyOrModel === true) {
    return 'ambiguity:toy';
  }

  const ambiguityMatch = findAmbiguityClueMatch(parsed);
  if (ambiguityMatch) {
    return `ambiguity:${ambiguityMatch}`;
  }

  const brand = String(parsed.brand || '').trim();
  const model = String(parsed.model || '').trim();
  const name = String(parsed.name || parsed.exactName || '').trim();

  if (!brand || isGenericOrMissingBrandModelName(brand)) return 'missing_brand';
  if (RENTAL_COMPANY_BRAND_REGEX.test(brand)) return 'rental_brand';
  if (isGenericOrMissingBrandModelName(name)) return 'generic_name';
  if (RENTAL_COMPANY_BRAND_REGEX.test(name) && !model) return 'rental_name_without_model';
  if (!model) return 'missing_model';

  return '';
}

/**
 * Rozhodne, či výsledok obsahuje neistotu alebo chýbajúcu značku/model pre prípadnú eskaláciu.
 */
export function shouldEscalateToProModel(parsed) {
  return Boolean(getEscalationReason(parsed));
}

function getTodayUtcDateString() {
  return new Date().toISOString().slice(0, 10);
}

export default async function handler(req, res) {
  const requestStartMs = Date.now();
  const rawBudgetMs = Number(
    process.env.IDENTIFY_REQUEST_BUDGET_MS ?? REQUEST_BUDGET_MS
  );
  const requestBudgetMs =
    Number.isFinite(rawBudgetMs) && rawBudgetMs > 0
      ? rawBudgetMs
      : REQUEST_BUDGET_MS;
  const getRemainingMs = () =>
    Math.max(0, requestBudgetMs - (Date.now() - requestStartMs));
  const getRemainingBudgetMs = (reserveMs = 0) =>
    Math.max(0, getRemainingMs() - Math.max(0, reserveMs));

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Metóda nie je povolená. Použi POST.' });
  }

  // 1. Validate Gemini API key on POST
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiApiKey && req.method === 'POST') {
    return res.status(500).json({
      error: 'Na serveri nie je nastavená premenná GEMINI_API_KEY.',
    });
  }

  // 2. Verify Firebase ID Token via Google Identity Toolkit REST API
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  const idToken = match ? match[1].trim() : '';

  if (!idToken) {
    return res.status(401).json({
      error:
        'Chýba prihlasovací token (Authorization: Bearer). Prihlás sa cez Google účet.',
    });
  }

  let verifiedUser;
  try {
    verifiedUser = await verifyFirebaseIdToken(idToken);
  } catch (verifyErr) {
    return res.status(500).json({
      error: verifyErr?.message || 'Chyba pri overovaní prihlásenia na serveri.',
    });
  }

  if (!verifiedUser) {
    return res.status(401).json({
      error:
        'Neplatné alebo exspirované prihlásenie. Prihlás sa znova cez Google účet.',
    });
  }

  const uid = verifiedUser.uid;
  const email = verifiedUser.email.toLowerCase();
  const isUnlimited = email === UNLIMITED_EMAIL;
  const today = getTodayUtcDateString();
  const docId = `${uid}_${today}`;

  // 3. Read current daily limit from Firestore REST API (skipped for unlimited admin)
  let currentCount = 0;
  let firestoreAuth = null;

  if (!isUnlimited) {
    try {
      firestoreAuth = await getFirestoreAccessToken();
      currentCount = await readDailyLimitCount(
        firestoreAuth.accessToken,
        firestoreAuth.projectId,
        docId
      );
    } catch (dbErr) {
      return res.status(500).json({
        error: `Nepodarilo sa overiť denný limit vo Firestore: ${
          dbErr?.message || 'Chyba DB'
        }`,
      });
    }
  }

  // GET endpoint returns remaining daily quota immediately after login
  if (req.method === 'GET') {
    return res.status(200).json({
      unlimited: isUnlimited,
      remaining: isUnlimited ? null : Math.max(0, DAILY_LIMIT - currentCount),
      limit: DAILY_LIMIT,
      date: today,
    });
  }

  // 4. Parse request body (parsed before daily limit enforcement so 1 validated free ambiguity retry can bypass quota)
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Neplatný JSON formát požiadavky.' });
    }
  }

  const imageBase64 = (body?.imageBase64 || '').trim();
  const mimeType = (body?.mimeType || 'image/jpeg').trim();
  const secondaryImageBase64 =
    typeof body?.secondaryImageBase64 === 'string'
      ? body.secondaryImageBase64.trim()
      : '';
  const secondaryMimeType =
    (typeof body?.secondaryMimeType === 'string' && body.secondaryMimeType.trim()) ||
    'image/jpeg';
  const cropImageBase64 =
    typeof body?.cropImageBase64 === 'string' ? body.cropImageBase64.trim() : '';
  const cropMimeType =
    (typeof body?.cropMimeType === 'string' && body.cropMimeType.trim()) ||
    'image/jpeg';
  const isAmbiguityRetry = Boolean(body?.isAmbiguityRetry);
  const ambiguityRetryToken =
    typeof body?.ambiguityRetryToken === 'string'
      ? body.ambiguityRetryToken.trim()
      : '';

  if (!imageBase64) {
    return res.status(400).json({ error: 'Chýba obrázok stroja (imageBase64).' });
  }

  const hasSecondaryImage = Boolean(secondaryImageBase64);
  const hasFocusCrop = Boolean(cropImageBase64);

  // Anti-abuse guard: 1 free ambiguity retry is granted ONLY when a 2nd photo is attached
  // AND tied to an eligible prior ambiguous 1st identification (verified signed token or 1x warm session).
  let freeRetryGranted = false;
  let retryGuardReason = '';
  if (isAmbiguityRetry) {
    if (!hasSecondaryImage) {
      retryGuardReason = 'missing_secondary_image';
    } else {
      const eligibility = consumeAmbiguityRetryEligibility(uid, ambiguityRetryToken);
      freeRetryGranted = Boolean(eligibility.granted);
      retryGuardReason = eligibility.reason || '';
    }
  }

  // Enforce daily limit (10 requests/day unless ipistej@gmail.com or 1 validated free ambiguity retry)
  if (!isUnlimited && !freeRetryGranted && currentCount >= DAILY_LIMIT) {
    return res.status(429).json({
      error: `Vyčerpal si denný limit ${DAILY_LIMIT} AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.`,
      remaining: 0,
      limit: DAILY_LIMIT,
      unlimited: false,
    });
  }

  const mainImageKb = estimateBase64Kb(imageBase64);
  const secondaryImageKb = hasSecondaryImage
    ? estimateBase64Kb(secondaryImageBase64)
    : null;
  const cropImageKb = hasFocusCrop ? estimateBase64Kb(cropImageBase64) : null;
  const totalImageKb = Number(
    (mainImageKb + (secondaryImageKb || 0) + (cropImageKb || 0)).toFixed(1)
  );
  const inputImages = {
    focusCropUsed: hasFocusCrop,
    mainImageKb,
    cropImageKb,
    ...(hasSecondaryImage
      ? { hasSecondaryPhoto: true, secondaryImageKb }
      : {}),
    ...(isAmbiguityRetry
      ? { isAmbiguityRetry: true, freeRetryGranted }
      : {}),
    totalImageKb,
  };

  // 5. Two-step Gemini REST API pipeline (Step 1: focused vision with image -> Step 2: text-only taxonomy & copy)
  let parsedResult = null;
  let usedModel = SERVER_MODEL_CHAIN[0];
  let lastApiErr = null;
  let lastStatus = 500;
  let escalated = false;
  let step1Ms = 0;
  let rebrickableMs = 0;
  let step2Ms = 0;
  let step2BudgetRemainingMs = null;
  let step1Normalized = null;
  let rebrickableSummary = null;
  let legoWebSearchSummary = null;
  let rebrickableFallbackCandidates = [];
  const diagnosticNotes = [
    hasSecondaryImage
      ? `2 fotky (hlavná: ${mainImageKb} KB, 2. uhol: ${secondaryImageKb} KB${
          hasFocusCrop ? `, výrez: ${cropImageKb} KB` : ''
        }, spolu: ${totalImageKb} KB)`
      : hasFocusCrop
      ? `Focus Crop: áno (hlavný: ${mainImageKb} KB, výrez: ${cropImageKb} KB, spolu: ${totalImageKb} KB)`
      : `Focus Crop: nie (hlavný: ${mainImageKb} KB)`,
  ];
  if (isAmbiguityRetry) {
    diagnosticNotes.push(
      freeRetryGranted
        ? 'Opravný pokus (2 fotky): 1× zadarmo – nezapočítané do denného limitu'
        : `Opravný pokus (2 fotky): započítané do denného limitu (${retryGuardReason || 'vyčerpaný voľný pokus'})`
    );
  }

  const buildGeminiRequestBody = ({
    promptText,
    responseSchema,
    includeImage = true,
    includeTemperature = true,
    includeResponseSchema = true,
    thinkingLevel = null,
    maxOutputTokens = null,
  } = {}) => {
    const generationConfig = {
      ...(includeTemperature ? { temperature: 0.1 } : {}),
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      ...(Number.isFinite(maxOutputTokens) && maxOutputTokens > 0
        ? { maxOutputTokens: Math.round(maxOutputTokens) }
        : {}),
      responseMimeType: 'application/json',
      ...(includeResponseSchema && responseSchema ? { responseSchema } : {}),
    };
    const parts = [{ text: promptText }];
    if (includeImage) {
      parts.push({
        inlineData: {
          mimeType,
          data: imageBase64,
        },
      });
      if (hasSecondaryImage) {
        parts.push({
          inlineData: {
            mimeType: secondaryMimeType,
            data: secondaryImageBase64,
          },
        });
      }
      if (hasFocusCrop) {
        parts.push({
          inlineData: {
            mimeType: cropMimeType,
            data: cropImageBase64,
          },
        });
      }
    }
    return JSON.stringify({
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      generationConfig,
    });
  };

  const invokeGeminiModelOnce = async (
    modelId,
    {
      promptText,
      responseSchema,
      includeImage = true,
      includeTemperature = true,
      includeResponseSchema = true,
      thinkingLevel = null,
      maxOutputTokens = null,
      timeoutMs = GEMINI_REQUEST_TIMEOUT_MS,
    } = {}
  ) => {
    const endpoint = `${GEMINI_BASE_URL}/models/${encodeURIComponent(
      modelId
    )}:generateContent`;
    const runFetch = async (opts) => {
      const fetchOptions = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: buildGeminiRequestBody({
          promptText,
          responseSchema,
          includeImage,
          ...opts,
        }),
      };
      if (typeof AbortSignal?.timeout === 'function') {
        fetchOptions.signal = AbortSignal.timeout(timeoutMs);
      }
      return fetch(endpoint, fetchOptions);
    };

    let currentOpts = {
      includeTemperature,
      includeResponseSchema,
      thinkingLevel,
      maxOutputTokens,
    };
    let res = await runFetch(currentOpts);

    // If a Gemini 4 model rejects sampling, thinkingConfig, maxOutputTokens, or responseSchema/nullable params with HTTP 400,
    // log the exact API error and retry cleanly without the rejected field.
    for (let retry400 = 0; retry400 < 2 && !res.ok && res.status === 400; retry400 += 1) {
      const errPayload = await res.json().catch(() => ({}));
      const errMsg = errPayload?.error?.message || 'HTTP 400 Bad Request';
      console.error(
        `[identify] Model ${modelId} returned HTTP 400 with params ${JSON.stringify(
          currentOpts
        )}: ${errMsg}`
      );
      const rejectsThinking = /thinking/i.test(errMsg);
      const rejectsTemp = /temperature|sampling/i.test(errMsg);
      const rejectsSchema = /schema|nullable|response_schema|responseSchema/i.test(errMsg);
      const rejectsMaxTokens = /maxOutputTokens|max_output_tokens/i.test(errMsg);
      const canStripThinking = rejectsThinking && Boolean(currentOpts.thinkingLevel);
      const canStripTemp = rejectsTemp && currentOpts.includeTemperature;
      const canStripSchema = rejectsSchema && currentOpts.includeResponseSchema;
      const canStripMaxTokens = rejectsMaxTokens && Boolean(currentOpts.maxOutputTokens);

      if (canStripThinking || canStripTemp || canStripSchema || canStripMaxTokens) {
        currentOpts = {
          includeTemperature: canStripTemp ? false : currentOpts.includeTemperature,
          includeResponseSchema: canStripSchema ? false : currentOpts.includeResponseSchema,
          thinkingLevel: canStripThinking ? null : currentOpts.thinkingLevel,
          maxOutputTokens: canStripMaxTokens ? null : currentOpts.maxOutputTokens,
        };
        diagnosticNotes.push(
          `${modelId}: HTTP 400 (${errMsg}) -> opakujem bez nepodporovaného parametra`
        );
        res = await runFetch(currentOpts);
      } else {
        return { res, preReadError: { errPayload, errMsg } };
      }
    }

    return { res, preReadError: null };
  };

  const extractParsedResult = (geminiJson, modelId, stepLabel = '') => {
    if (!geminiJson || typeof geminiJson !== 'object') {
      throw new Error(`Model ${modelId} vrátil neplatnú JSON odpoveď.`);
    }
    if (geminiJson?.promptFeedback?.blockReason) {
      throw new Error(
        `Model ${modelId} zablokoval požiadavku (${geminiJson.promptFeedback.blockReason}).`
      );
    }
    const candidate = geminiJson?.candidates?.[0];
    const finishReason = String(candidate?.finishReason || '').trim();
    const parts = Array.isArray(candidate?.content?.parts)
      ? candidate.content.parts
      : [];
    const nonThoughtTexts = parts
      .filter((p) => typeof p?.text === 'string' && !p.thought && p.text.trim())
      .map((p) => p.text.trim());

    const stepPrefix = stepLabel ? `${stepLabel} – ` : '';

    if (nonThoughtTexts.length === 0) {
      const reason = finishReason || 'NO_CONTENT';
      const err = new Error(
        `${stepPrefix}Model ${modelId} nevrátil text odpovede (${reason}).`
      );
      err.finishReason = reason;
      err.stepLabel = stepLabel;
      throw err;
    }

    // Try joined non-thought parts first, then individual parts (last-to-first) for thinking/preamble outputs
    let lastParseErr = null;
    try {
      const parsed = parseJsonSafely(nonThoughtTexts.join('\n'));
      return { parsed, finishReason };
    } catch (err) {
      lastParseErr = err;
    }
    for (let i = nonThoughtTexts.length - 1; i >= 0; i -= 1) {
      try {
        const parsed = parseJsonSafely(nonThoughtTexts[i]);
        return { parsed, finishReason };
      } catch (err) {
        lastParseErr = err;
      }
    }
    const finalErr =
      finishReason === 'MAX_TOKENS'
        ? new Error(
            `${stepPrefix}Model ${modelId} prerušil JSON odpoveď kvôli limitu tokenov (MAX_TOKENS).`
          )
        : lastParseErr ||
          new Error(`${stepPrefix}Model ${modelId} nevrátil platný JSON objekt.`);
    if (finishReason) {
      finalErr.finishReason = finishReason;
    }
    finalErr.stepLabel = stepLabel;
    throw finalErr;
  };

  const retryDelayMs = Number(
    process.env.GEMINI_RETRY_DELAY_MS ?? PRIMARY_RETRY_DELAY_MS
  );

  const runGeminiStep = async ({
    stepLabel,
    promptText,
    responseSchema,
    includeImage,
    thinkingLevel,
    maxOutputTokens = null,
    timeoutMs,
    reserveBudgetMs = 0,
  }) => {
    const t0 = performance.now();
    let stepParsed = null;
    let stepModel = SERVER_MODEL_CHAIN[0];
    let fatalErrorResponse = null;
    let hitMaxTokens = false;

    outerStepLoop: for (let i = 0; i < SERVER_MODEL_CHAIN.length; i++) {
      const modelId = SERVER_MODEL_CHAIN[i];
      const maxAttempts = i === 0 ? 2 : 1;
      const resolvedThinkingLevel =
        modelId === 'gemini-4-neon' ? thinkingLevel : null;
      let attemptMaxOutputTokens = maxOutputTokens;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const remainingForStep = getRemainingBudgetMs(reserveBudgetMs);
        if (attempt > 1 && remainingForStep < 4000) {
          diagnosticNotes.push(
            `${stepLabel} (${modelId}): preskočené opakovanie (zostáva ${remainingForStep} ms z časového limitu)`
          );
          break;
        }
        const effectiveTimeoutMs = Math.max(
          1500,
          Math.min(timeoutMs, remainingForStep > 0 ? remainingForStep : getRemainingBudgetMs(0) || 1500)
        );

        try {
          const { res: geminiRes, preReadError } = await invokeGeminiModelOnce(
            modelId,
            {
              promptText,
              responseSchema,
              includeImage,
              includeTemperature: true,
              thinkingLevel: resolvedThinkingLevel,
              maxOutputTokens: attemptMaxOutputTokens,
              timeoutMs: effectiveTimeoutMs,
            }
          );

          if (!geminiRes.ok) {
            const errPayload =
              preReadError?.errPayload || (await geminiRes.json().catch(() => ({})));
            const errMsg =
              preReadError?.errMsg ||
              errPayload?.error?.message ||
              `HTTP ${geminiRes.status}`;
            lastStatus = geminiRes.status;
            lastApiErr = new Error(
              `${stepLabel} – Model ${modelId} (HTTP ${geminiRes.status}): ${errMsg}`
            );

            console.error(
              `[identify] ${stepLabel} model ${modelId} failed (attempt ${attempt}/${maxAttempts}, HTTP ${geminiRes.status}): ${errMsg}`
            );

            const isFatalKeyError =
              geminiRes.status === 401 ||
              geminiRes.status === 403 ||
              (errPayload?.error?.details || []).some(
                (d) => d?.reason === 'API_KEY_INVALID'
              );

            if (isFatalKeyError) {
              fatalErrorResponse = {
                status: 502,
                error: `Chyba volania Gemini API (HTTP ${geminiRes.status}): ${errMsg}`,
              };
              break outerStepLoop;
            }

            const isServerOverload =
              geminiRes.status === 503 ||
              geminiRes.status === 500 ||
              geminiRes.status === 502 ||
              geminiRes.status === 504;

            if (isServerOverload && attempt < maxAttempts) {
              if (getRemainingBudgetMs(reserveBudgetMs) < 4000) {
                diagnosticNotes.push(
                  `${stepLabel} (${modelId}): HTTP ${geminiRes.status} (${errMsg}) – nedostatok času na opakovanie`
                );
                continue outerStepLoop;
              }
              if (retryDelayMs > 0) {
                await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
              }
              continue;
            }

            if (
              isServerOverload ||
              geminiRes.status === 429 ||
              geminiRes.status === 404 ||
              geminiRes.status === 400
            ) {
              diagnosticNotes.push(
                `${stepLabel} (${modelId}): HTTP ${geminiRes.status} (${errMsg})`
              );
              continue outerStepLoop;
            }

            fatalErrorResponse = {
              status: 502,
              error: `Chyba volania Gemini API (HTTP ${geminiRes.status}): ${errMsg}`,
            };
            break outerStepLoop;
          }

          const geminiJson = await geminiRes.json().catch(() => null);
          const { parsed: extracted, finishReason } = extractParsedResult(
            geminiJson,
            modelId,
            stepLabel
          );
          if (finishReason === 'MAX_TOKENS') {
            hitMaxTokens = true;
            console.warn(
              `[identify] ${stepLabel} (${modelId}) returned finishReason=MAX_TOKENS (maxOutputTokens=${attemptMaxOutputTokens}) but JSON was recovered`
            );
            diagnosticNotes.push(
              `MAX_TOKENS v ${stepLabel} (${modelId}, limit=${attemptMaxOutputTokens}) – JSON sa podarilo obnoviť`
            );
          }
          stepParsed = extracted;
          stepModel = modelId;
          break outerStepLoop;
        } catch (err) {
          lastApiErr = err;
          const isMaxTokensErr = err?.finishReason === 'MAX_TOKENS';
          if (isMaxTokensErr) {
            hitMaxTokens = true;
            diagnosticNotes.push(
              `MAX_TOKENS v ${stepLabel} (${modelId}, pokus ${attempt}/${maxAttempts}, limit=${attemptMaxOutputTokens})`
            );
          }
          console.error(
            `[identify] ${stepLabel} model ${modelId} threw error (attempt ${attempt}/${maxAttempts}): ${
              err?.message || err
            }`
          );
          if (attempt < maxAttempts && getRemainingBudgetMs(reserveBudgetMs) >= 4000) {
            if (isMaxTokensErr && Number.isFinite(attemptMaxOutputTokens)) {
              attemptMaxOutputTokens = Math.min(16384, attemptMaxOutputTokens * 2);
            }
            if (retryDelayMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
            }
            continue;
          }
          if (!isMaxTokensErr) {
            diagnosticNotes.push(
              `${stepLabel} (${modelId}): ${err?.message || 'sieťová chyba / timeout'}`
            );
          }
        }
      }
    }

    const durationMs = Math.max(0, Math.round(performance.now() - t0));
    return {
      parsed: stepParsed,
      modelUsed: stepModel,
      durationMs,
      fatalErrorResponse,
      hitMaxTokens,
      stepLabel,
    };
  };

  // STEP 1: Focused visual identification WITH image(s) (gemini-4-neon, thinkingLevel: 'low', temperature: 0.1)
  const step1Run = await runGeminiStep({
    stepLabel: 'Krok 1 (vízia)',
    promptText: buildStep1VisionPrompt({ hasFocusCrop, hasSecondaryImage }),
    responseSchema: STEP1_VISION_SCHEMA,
    includeImage: true,
    thinkingLevel: 'low',
    maxOutputTokens: STEP1_MAX_OUTPUT_TOKENS,
    timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
    reserveBudgetMs: STEP2_BUDGET_RESERVE_MS,
  });
  step1Ms = step1Run.durationMs;

  if (step1Run.fatalErrorResponse) {
    return res
      .status(step1Run.fatalErrorResponse.status)
      .json({ error: step1Run.fatalErrorResponse.error });
  }

  if (!step1Run.parsed || typeof step1Run.parsed !== 'object') {
    if (lastStatus === 503 || lastStatus === 429) {
      return res.status(503).json({
        error: `Modely Gemini AI sú momentálne dočasne preťažené (${
          lastApiErr?.message || 'HTTP 503'
        }). Skús to prosím o chvíľu znova.`,
        ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
      });
    }
    return res.status(502).json({
      error: lastApiErr?.message || 'Nepodarilo sa spracovať odpoveď z Gemini API.',
      ...(step1Run.hitMaxTokens ? { maxTokensStep: step1Run.stepLabel } : {}),
      ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
    });
  }

  usedModel = step1Run.modelUsed;
  const s1Raw = step1Run.parsed;
  const {
    _suppressedBrand: step1SuppressedBrand,
    _suppressedModel: step1SuppressedModel,
    ...cleanStep1
  } = normalizeStep1Output(s1Raw);
  step1Normalized = cleanStep1;

  if (step1SuppressedBrand) {
    diagnosticNotes.push(
      'Anti-halucinácia: značka z Kroku 1 potlačená (brandConfidence=low)'
    );
  } else if (step1SuppressedModel) {
    diagnosticNotes.push(
      'Anti-halucinácia: model z Kroku 1 potlačený (modelConfidence=low)'
    );
  }

  if (!step1Normalized.isMachine) {
    // Early exit: Step 2 is skipped completely when Step 1 determines this is not a working machine.
    step2Ms = 0;
    parsedResult = {
      visualClues: {
        markingsAndLogos:
          step1Normalized.visibleText.length > 0
            ? step1Normalized.visibleText.join(', ')
            : '',
        colorSchemeAndDesign: step1Normalized.visualCues.dominantColor || '',
        chassisAndWorkPart: [
          step1Normalized.visualCues.chassis,
          step1Normalized.visualCues.workTool,
        ]
          .filter(Boolean)
          .join(' • '),
        environmentAndScale:
          step1Normalized.scaleAssessment ||
          step1Normalized.visualCues.environment ||
          step1Normalized.visualNotes ||
          'Na fotke nebol rozpoznaný pracovný stroj.',
      },
      brand: '',
      model: '',
      name: '',
      exactName: '',
      status: 'not_a_machine',
      confidence: 'low',
      retryHint:
        'Na fotke nevidím pracovný stroj. Skús odfotiť bager, traktor alebo nákladiak zblízka!',
      isMachine: false,
      group: '',
      category: '',
      isToyOrModel: false,
      isExactReplica: false,
      originalMachineName: '',
      toyManufacturer: '',
      toyDimensions: '',
      legoSeries: null,
      legoSetNumber: null,
      legoReleaseYear: null,
      legoInfo: null,
      detectedObjectLabel: '',
      categoryEmoji: '🚜',
      colorName: '',
      colorHex: '#FFB800',
      shortDescription: '',
      detailedDescription: '',
      chassis: '',
      weight: '',
      capacityOrReach: '',
      stats: [],
    };
    diagnosticNotes.push(
      `Pipeline (Krok 1): ${step1Ms} ms (Krok 2 preskočený – na fotke nie je pracovný stroj)`
    );
  } else {
    // STEP 1b: Rebrickable REST API v3 catalog verification + Google Search grounding fallback (ONLY for LEGO toys!)
    let rebrickableResult = null;
    let rebrickableCtx = null;
    if (isStep1LegoToy(step1Normalized)) {
      const rebrickableApiKey = sanitizeRebrickableApiKey(
        process.env.REBRICKABLE_API_KEY
      );
      const rawRebrickableTimeout = Number(
        process.env.REBRICKABLE_TIMEOUT_MS ?? REBRICKABLE_TIMEOUT_MS
      );
      let cacheAuth = firestoreAuth;
      if (!cacheAuth && (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim()) {
        try {
          cacheAuth = await getFirestoreAccessToken();
        } catch {
          cacheAuth = null;
        }
      }
      rebrickableCtx = createRebrickableContext({
        firestoreAuth: cacheAuth,
      });

      const budgetForRebrickable = getRemainingBudgetMs(STEP2_BUDGET_RESERVE_MS);
      const rebrickableTimeout = Math.max(
        500,
        Math.min(rawRebrickableTimeout, budgetForRebrickable || 500)
      );
      rebrickableResult = await lookupRebrickableCatalog(
        step1Normalized,
        rebrickableApiKey,
        rebrickableTimeout,
        rebrickableCtx
      );
      rebrickableMs = rebrickableResult.durationMs || 0;

      // Webové vyhľadávanie (Google Search grounding) zamerané na rebrickable.com/sets/
      // sa spúšťa IBA pri LEGO sete s neistým modelom alebo bez priamej zhody v Rebrickable API
      // a NIKDY neposiela ďalšie Rebrickable API requesty, ak už v tom istom requeste nastal HTTP 429.
      if (
        !rebrickableCtx.rateLimited &&
        shouldRunLegoWebSearchFallback(step1Normalized, rebrickableResult)
      ) {
        const remainingBeforeWebMs = getRemainingMs();
        const webBudget = computeLegoWebSearchBudget(remainingBeforeWebMs, {
          reserveMs: STEP2_BUDGET_RESERVE_MS,
          minTimeoutMs: LEGO_WEB_SEARCH_MIN_TIMEOUT_MS,
          maxTimeoutMs: LEGO_WEB_SEARCH_MAX_TIMEOUT_MS,
          envTimeoutOverrideMs: process.env.LEGO_WEB_SEARCH_TIMEOUT_MS,
        });
        if (!webBudget.allowed) {
          legoWebSearchSummary = {
            used: false,
            status: 'skipped_budget',
            candidateSetNums: [],
            verifiedSetNum: null,
            verifiedSetName: null,
            verifiedSetYear: null,
            verifiedSetUrl: null,
            verifiedSetImgUrl: null,
            sources: [],
            durationMs: 0,
            modelUsed: PRIMARY_MODEL,
            retried: false,
            retryCount: 0,
            fallbackModelUsed: false,
            timeoutAppliedMs: 0,
            budgetRemainingMs: remainingBeforeWebMs,
            skipReason: webBudget.reason,
          };
          diagnosticNotes.push(
            `LEGO Web Search (Google Grounding): preskočené – ${webBudget.reason}`
          );
        } else {
          const webSearchTimeout = webBudget.timeoutMs;
          const webSearchRes = await runLegoWebSearchFallback({
            step1: step1Normalized,
            geminiApiKey,
            timeoutMs: webSearchTimeout,
            imageBase64,
            mimeType,
            verifiedCandidates: Array.isArray(rebrickableResult?.candidates)
              ? rebrickableResult.candidates
              : [],
          });

          let verifyRes = {
            status: webSearchRes.status,
            exactMatch: null,
            verifiedSets: [],
            durationMs: 0,
            rateLimited: Boolean(rebrickableCtx.rateLimited),
            localCatalogHit: false,
            cacheHit: false,
            error: webSearchRes.error || null,
          };
          if (webSearchRes.candidateSetNums.length > 0 && !rebrickableCtx.rateLimited) {
            const remainingForVerify = getRemainingBudgetMs(STEP2_BUDGET_RESERVE_MS);
            const verifyTimeout = Math.max(
              1000,
              Math.min(rawRebrickableTimeout, remainingForVerify || 1000)
            );
            verifyRes = await verifyLegoWebSearchWithRebrickable({
              webSearchResult: webSearchRes,
              step1: step1Normalized,
              apiKey: rebrickableApiKey,
              timeoutMs: verifyTimeout,
              ctx: rebrickableCtx,
            });
          }

          const totalWebMs =
            (webSearchRes.durationMs || 0) + (verifyRes.durationMs || 0);
          rebrickableMs += totalWebMs;

          if (verifyRes.exactMatch) {
            rebrickableResult = {
              ...rebrickableResult,
              called: true,
              status: 'exact_match',
              method: verifyRes.localCatalogHit
                ? 'local_catalog'
                : verifyRes.cacheHit
                ? 'firestore_cache'
                : 'web_search_rebrickable',
              durationMs: rebrickableMs,
              exactMatch: verifyRes.exactMatch,
              candidates: verifyRes.verifiedSets,
              rateLimited: Boolean(rebrickableCtx.rateLimited),
              localCatalogHit: Boolean(rebrickableCtx.localCatalogHit),
              cacheHit: Boolean(rebrickableCtx.cacheHit),
              checkedSetNums: [...rebrickableCtx.checkedSetNums],
              lookupSource: resolveRebrickableLookupSource(rebrickableCtx),
              requestCount: rebrickableCtx.requestCount,
              error: null,
            };
          } else if (verifyRes.rateLimited || rebrickableCtx.rateLimited) {
            rebrickableResult = {
              ...rebrickableResult,
              called: true,
              status: 'rate_limited',
              durationMs: rebrickableMs,
              rateLimited: true,
              localCatalogHit: Boolean(rebrickableCtx.localCatalogHit),
              cacheHit: Boolean(rebrickableCtx.cacheHit),
              checkedSetNums: [...rebrickableCtx.checkedSetNums],
              lookupSource: resolveRebrickableLookupSource(rebrickableCtx),
              requestCount: rebrickableCtx.requestCount,
              error: verifyRes.error || rebrickableCtx.rateLimitError || 'HTTP 429',
            };
          } else if (verifyRes.verifiedSets.length > 0) {
            const existingCandidates = Array.isArray(rebrickableResult?.candidates)
              ? rebrickableResult.candidates
              : [];
            const mergedMap = new Map();
            for (const s of [...verifyRes.verifiedSets, ...existingCandidates]) {
              if (s?.set_num && !mergedMap.has(s.set_num)) {
                mergedMap.set(s.set_num, s);
              }
            }
            rebrickableResult = {
              ...rebrickableResult,
              called: true,
              status: 'candidates',
              method: 'web_search_rebrickable',
              durationMs: rebrickableMs,
              exactMatch: null,
              candidates: Array.from(mergedMap.values()).slice(0, 5),
              rateLimited: Boolean(rebrickableCtx.rateLimited),
              localCatalogHit: Boolean(rebrickableCtx.localCatalogHit),
              cacheHit: Boolean(rebrickableCtx.cacheHit),
              checkedSetNums: [...rebrickableCtx.checkedSetNums],
              lookupSource: resolveRebrickableLookupSource(rebrickableCtx),
              requestCount: rebrickableCtx.requestCount,
              error: null,
            };
          }

          const verifiedPrimary = verifyRes.exactMatch || null;
          const retryTag = webSearchRes.retried
            ? webSearchRes.fallbackModelUsed
              ? ` [retry → fallback ${webSearchRes.modelUsed}]`
              : ` [retry ×${webSearchRes.retryCount || 1}]`
            : '';
          legoWebSearchSummary = {
            used: Boolean(webSearchRes.used),
            status: verifyRes.status || webSearchRes.status,
            candidateSetNums: webSearchRes.candidateSetNums,
            verifiedSetNum: verifiedPrimary?.set_num || null,
            verifiedSetName: verifiedPrimary?.name || null,
            verifiedSetYear: verifiedPrimary?.year ?? null,
            verifiedSetUrl: verifiedPrimary?.set_url || null,
            verifiedSetImgUrl: verifiedPrimary?.set_img_url || null,
            sources: webSearchRes.sources || [],
            durationMs: totalWebMs,
            modelUsed: webSearchRes.modelUsed || PRIMARY_MODEL,
            retried: Boolean(webSearchRes.retried),
            retryCount: Number(webSearchRes.retryCount) || 0,
            fallbackModelUsed: Boolean(webSearchRes.fallbackModelUsed),
            ...(webSearchRes.retryReason ? { retryReason: webSearchRes.retryReason } : {}),
            timeoutAppliedMs: webSearchTimeout,
            budgetRemainingMs: remainingBeforeWebMs,
            ...(verifyRes.rateLimited ? { rebrickableRateLimited: true } : {}),
            ...(webSearchRes.error ? { error: webSearchRes.error } : {}),
          };

          if (verifiedPrimary) {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: nájdené [${webSearchRes.candidateSetNums.join(
                ', '
              )}] → overené v Rebrickable${
                verifyRes.localCatalogHit
                  ? ' (lokálny JSON)'
                  : verifyRes.cacheHit
                  ? ' (Firestore cache)'
                  : ' API'
              }: ${verifiedPrimary.set_num} – ${verifiedPrimary.name}${
                verifiedPrimary.year ? ` (${verifiedPrimary.year})` : ''
              } (${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          } else if (verifyRes.rateLimited) {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: Rebrickable HTTP 429 (rate limit) – ďalšie overovacie pokusy zastavené (${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          } else if (verifyRes.verifiedSets.length > 0) {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: overení kandidáti v Rebrickable API: ${verifyRes.verifiedSets
                .map((s) => s.set_num)
                .join(', ')} (${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          } else if (webSearchRes.status === 'timeout') {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: timeout po ${totalWebMs} ms (limit ${webSearchTimeout} ms) – použitý pôvodný fallback`
            );
          } else if (webSearchRes.candidateSetNums.length > 0) {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: kandidáti [${webSearchRes.candidateSetNums.join(
                ', '
              )}] neoverení v Rebrickable API (${verifyRes.status}, ${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          } else if (webSearchRes.error) {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: chyba (${webSearchRes.error}, ${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          } else {
            diagnosticNotes.push(
              `LEGO Web Search (Google Grounding)${retryTag}: bez nájdených čísel setov (${totalWebMs} ms / timeout ${webSearchTimeout} ms)`
            );
          }
        }
      }
    }

    // STEP 2: Pure text-only categorization, kid-friendly copy & 3 normalized stats (NO image, slim schema)
    step2BudgetRemainingMs = getRemainingMs();
    diagnosticNotes.push(
      `Krok 2 (časový rozpočet): zostávalo ${step2BudgetRemainingMs} ms z ${requestBudgetMs} ms limitu`
    );
    const step2TimeoutMs = Math.max(
      4000,
      Math.min(STEP2_REQUEST_TIMEOUT_MS, step2BudgetRemainingMs || 4000)
    );
    const step2Run = await runGeminiStep({
      stepLabel: 'Krok 2 (kategorizácia a texty)',
      promptText: buildStep2EnrichmentPrompt(step1Normalized, rebrickableResult),
      responseSchema: buildStep2ResponseSchema(step1Normalized, rebrickableResult),
      includeImage: false,
      thinkingLevel: 'low',
      maxOutputTokens: STEP2_MAX_OUTPUT_TOKENS,
      timeoutMs: step2TimeoutMs,
    });
    step2Ms = step2Run.durationMs;

    if (step2Run.fatalErrorResponse) {
      return res
        .status(step2Run.fatalErrorResponse.status)
        .json({ error: step2Run.fatalErrorResponse.error });
    }

    if (!step2Run.parsed || typeof step2Run.parsed !== 'object') {
      if (lastStatus === 503 || lastStatus === 429) {
        return res.status(503).json({
          error: `Modely Gemini AI sú momentálne dočasne preťažené (${
            lastApiErr?.message || 'HTTP 503'
          }). Skús to prosím o chvíľu znova.`,
          ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
        });
      }
      return res.status(502).json({
        error:
          lastApiErr?.message ||
          'Nepodarilo sa dokončiť kategorizáciu stroja (Krok 2) v Gemini API.',
        ...(step2Run.hitMaxTokens ? { maxTokensStep: step2Run.stepLabel } : {}),
        ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
      });
    }

    const s2 = step2Run.parsed;

    // Determine authoritative LEGO catalog match (never allow Step 2 to hallucinate unverified set/year)
    let verifiedCatalogMatch = null;
    if (rebrickableResult?.exactMatch) {
      verifiedCatalogMatch = rebrickableResult.exactMatch;
    } else if (
      Array.isArray(rebrickableResult?.candidates) &&
      rebrickableResult.candidates.length > 0
    ) {
      const s2SetClean = stripRebrickableSetSuffix(s2.legoSetNumber);
      if (s2SetClean) {
        verifiedCatalogMatch =
          rebrickableResult.candidates.find(
            (c) =>
              c.setNumber === s2SetClean ||
              stripRebrickableSetSuffix(c.set_num) === s2SetClean
          ) || null;
      }
    }

    // Ak Rebrickable API dvojito overilo presný LEGO set (priamo alebo cez Google Search grounding)
    // a typ stroja aj značka LEGO sú rozpoznané, povýš istotu modelu na "high" (zelený -> priamo do Hračiek).
    if (
      verifiedCatalogMatch &&
      step1Normalized.isToyOrModel &&
      step1Normalized.confidenceBreakdown.typeConfidence !== 'low'
    ) {
      const upgradedBrandConf = 'high';
      const upgradedModelConf = 'high';
      const upgradedOverall =
        step1Normalized.confidenceBreakdown.typeConfidence === 'high'
          ? 'high'
          : 'medium';
      const wasUpgraded =
        step1Normalized.confidenceBreakdown.modelConfidence !== 'high' ||
        step1Normalized.confidence !== upgradedOverall;

      step1Normalized = {
        ...step1Normalized,
        confidence: upgradedOverall,
        confidenceBreakdown: {
          typeConfidence: step1Normalized.confidenceBreakdown.typeConfidence,
          brandConfidence: upgradedBrandConf,
          modelConfidence: upgradedModelConf,
        },
        candidateModels: [],
        photoTip: upgradedOverall === 'high' ? null : step1Normalized.photoTip,
      };

      if (wasUpgraded) {
        diagnosticNotes.push(
          `Rebrickable overenie povýšilo istotu LEGO setu na ${upgradedOverall} (${verifiedCatalogMatch.set_num})`
        );
      }
    }

    // Strict anti-hallucination guard in Step 2:
    // If Step 1 reported brandConfidence === 'low' (and no authoritative Rebrickable match exists),
    // Step 2 MUST NOT invent a brand or model!
    const suppressBrandInStep2 =
      step1Normalized.confidenceBreakdown.brandConfidence === 'low' &&
      !verifiedCatalogMatch;
    const suppressModelInStep2 =
      (suppressBrandInStep2 ||
        step1Normalized.confidenceBreakdown.modelConfidence === 'low') &&
      !verifiedCatalogMatch;

    const rawS2Brand = String(s2.brand || '').trim();
    const rawS2Model = String(s2.model || '').trim();

    if (suppressBrandInStep2 && rawS2Brand) {
      diagnosticNotes.push(
        `Anti-halucinácia: Krok 2 nesmie doplniť značku "${rawS2Brand}" pri brandConfidence=low`
      );
    } else if (!suppressBrandInStep2 && suppressModelInStep2 && rawS2Model) {
      diagnosticNotes.push(
        `Anti-halucinácia: Krok 2 nesmie doplniť model "${rawS2Model}" pri modelConfidence=low`
      );
    }

    const anchoredBrand = suppressBrandInStep2
      ? ''
      : step1Normalized.brand || rawS2Brand;
    const anchoredModel = suppressModelInStep2
      ? ''
      : step1Normalized.model || rawS2Model;
    const fallbackTypeLabel = capitalizeFirstLetter(
      step1Normalized.machineType || String(s2.detectedObjectLabel || '').trim()
    );
    const step1NameHasVerifiedSet =
      verifiedCatalogMatch?.setNumber &&
      String(step1Normalized.exactName || '').includes(verifiedCatalogMatch.setNumber);
    const verifiedCatalogFallbackName = verifiedCatalogMatch
      ? [
          anchoredBrand || 'LEGO',
          verifiedCatalogMatch.theme_name || '',
          verifiedCatalogMatch.setNumber || '',
        ]
          .filter(Boolean)
          .join(' ')
      : '';
    const anchoredName = suppressBrandInStep2
      ? fallbackTypeLabel
      : suppressModelInStep2
      ? anchoredBrand
      : verifiedCatalogMatch && !step1NameHasVerifiedSet
      ? String(s2.exactName || s2.name || '').trim() ||
        verifiedCatalogFallbackName ||
        step1Normalized.exactName
      : step1Normalized.exactName ||
        String(s2.exactName || s2.name || '').trim() ||
        [anchoredBrand, anchoredModel].filter(Boolean).join(' ');

    const step1CluesFallback = {
      markingsAndLogos:
        step1Normalized.visibleText.length > 0
          ? step1Normalized.visibleText.join(', ')
          : 'Bez čitateľných nápisov',
      colorSchemeAndDesign:
        [step1Normalized.visualCues.dominantColor, step1Normalized.visualNotes]
          .filter(Boolean)
          .join(' — ') || '',
      chassisAndWorkPart:
        [
          step1Normalized.visualCues.chassis,
          step1Normalized.visualCues.workTool,
        ]
          .filter(Boolean)
          .join(' • ') || step1Normalized.machineType,
      environmentAndScale:
        [
          step1Normalized.visualCues.environment,
          step1Normalized.scaleAssessment,
        ]
          .filter(Boolean)
          .join(' — ') ||
        (step1Normalized.isToyOrModel ? 'Hračka / model' : 'Reálny exteriér'),
    };

    const s2Clues =
      s2.visualClues && typeof s2.visualClues === 'object'
        ? {
            markingsAndLogos:
              String(s2.visualClues.markingsAndLogos || '').trim() ||
              step1CluesFallback.markingsAndLogos,
            colorSchemeAndDesign:
              String(s2.visualClues.colorSchemeAndDesign || '').trim() ||
              step1CluesFallback.colorSchemeAndDesign,
            chassisAndWorkPart:
              String(s2.visualClues.chassisAndWorkPart || '').trim() ||
              step1CluesFallback.chassisAndWorkPart,
            environmentAndScale:
              String(s2.visualClues.environmentAndScale || '').trim() ||
              step1CluesFallback.environmentAndScale,
          }
        : step1CluesFallback;

    const anchoredLego = verifiedCatalogMatch
      ? normalizeLegoMetadata(
          {
            brand: anchoredBrand || 'LEGO',
            toyManufacturer: s2.toyManufacturer || 'LEGO',
            exactName: anchoredName,
            name: anchoredName,
            legoSeries:
              verifiedCatalogMatch.theme_name ||
              step1Normalized.legoSeries ||
              s2.legoSeries,
            legoSetNumber: verifiedCatalogMatch.setNumber || verifiedCatalogMatch.set_num,
            legoReleaseYear: verifiedCatalogMatch.year,
          },
          { isToyOrModel: step1Normalized.isToyOrModel }
        )
      : normalizeLegoMetadata(
          {
            brand: anchoredBrand,
            toyManufacturer: s2.toyManufacturer,
            exactName: anchoredName,
            name: anchoredName,
            legoSeries: step1Normalized.legoSeries ?? s2.legoSeries,
            legoSetNumber: step1Normalized.legoSetNumber,
            legoReleaseYear: step1Normalized.legoReleaseYear,
          },
          { isToyOrModel: step1Normalized.isToyOrModel }
        );

    if (rebrickableResult) {
      const isRbRateLimited = Boolean(
        rebrickableResult.rateLimited ||
          rebrickableCtx?.rateLimited ||
          rebrickableResult.status === 'rate_limited'
      );
      const isRbLocalHit = Boolean(
        rebrickableResult.localCatalogHit || rebrickableCtx?.localCatalogHit
      );
      const isRbCacheHit = Boolean(
        rebrickableResult.cacheHit || rebrickableCtx?.cacheHit
      );
      const rbRequestCount = Number(
        rebrickableResult.requestCount ?? rebrickableCtx?.requestCount ?? 0
      );
      const rbCheckedSetNums = Array.isArray(rebrickableCtx?.checkedSetNums) &&
        rebrickableCtx.checkedSetNums.length > 0
        ? [...rebrickableCtx.checkedSetNums]
        : Array.isArray(rebrickableResult.checkedSetNums)
        ? [...rebrickableResult.checkedSetNums]
        : [];
      const rbLookupSource = resolveRebrickableLookupSource({
        localCatalogHit: isRbLocalHit,
        cacheHit: isRbCacheHit,
        requestCount: rbRequestCount,
      });
      rebrickableSummary = {
        called: Boolean(rebrickableResult.called),
        status: verifiedCatalogMatch
          ? 'matched'
          : isRbRateLimited
          ? 'rate_limited'
          : rebrickableResult.status || 'no_match',
        method: rebrickableResult.method || null,
        query: rebrickableResult.query || rebrickableResult.appliedFilters?.search || null,
        checkedSetNums: rbCheckedSetNums,
        lookupSource: rbLookupSource,
        durationMs: rebrickableMs,
        candidateCount: Array.isArray(rebrickableResult.candidates)
          ? rebrickableResult.candidates.length
          : 0,
        rateLimited: isRbRateLimited,
        localCatalogHit: isRbLocalHit,
        cacheHit: isRbCacheHit,
        requestCount: rbRequestCount,
        ...(rebrickableResult.appliedFilters
          ? { appliedFilters: rebrickableResult.appliedFilters }
          : {}),
        matchedSet: verifiedCatalogMatch
          ? {
              set_num: verifiedCatalogMatch.set_num,
              setNumber: verifiedCatalogMatch.setNumber,
              name: verifiedCatalogMatch.name,
              year: verifiedCatalogMatch.year,
              theme_name: verifiedCatalogMatch.theme_name,
              num_parts: verifiedCatalogMatch.num_parts,
              ...(verifiedCatalogMatch.set_img_url
                ? { set_img_url: verifiedCatalogMatch.set_img_url }
                : {}),
              ...(verifiedCatalogMatch.set_url
                ? { set_url: verifiedCatalogMatch.set_url }
                : {}),
            }
          : null,
        ...(legoWebSearchSummary ? { webSearch: legoWebSearchSummary } : {}),
        ...(rebrickableResult.error ? { error: rebrickableResult.error } : {}),
      };

      if (verifiedCatalogMatch) {
        const sourceTag = isRbLocalHit
          ? ' (lokálny JSON)'
          : isRbCacheHit
          ? ' (Firestore lego_catalog_cache)'
          : '';
        diagnosticNotes.push(
          `Rebrickable katalóg${sourceTag}: zhoda ${
            verifiedCatalogMatch.set_num
          }${
            verifiedCatalogMatch.theme_name
              ? ` (${verifiedCatalogMatch.theme_name}${
                  verifiedCatalogMatch.year ? ` ${verifiedCatalogMatch.year}` : ''
                })`
              : ''
          } (${rebrickableMs} ms)`
        );
      } else if (isRbRateLimited) {
        diagnosticNotes.push(
          `Rebrickable katalóg: HTTP 429 rate limit (${
            rebrickableResult.error || 'Too Many Requests'
          }, ${rebrickableMs} ms) – ďalšie pokusy v tomto requeste zastavené`
        );
      } else if (rebrickableResult.status === 'skipped_no_key') {
        diagnosticNotes.push(
          'Rebrickable katalóg: preskočené (chýba REBRICKABLE_API_KEY)'
        );
      } else if (rebrickableResult.status === 'error') {
        diagnosticNotes.push(
          `Rebrickable katalóg: chyba (${rebrickableResult.error || 'timeout'}, ${rebrickableMs} ms) – použitý fallback z Kroku 1`
        );
      } else {
        diagnosticNotes.push(
          `Rebrickable katalóg: bez jednoznačnej zhody (${rebrickableMs} ms)`
        );
        if (
          Array.isArray(rebrickableResult.candidates) &&
          rebrickableResult.candidates.length >= 2
        ) {
          rebrickableFallbackCandidates = rebrickableResult.candidates
            .slice(0, 4)
            .map((c) => {
              const nameParts = ['LEGO', c.theme_name, c.setNumber].filter(Boolean);
              const hintParts = [c.name, c.year ? `(${c.year})` : ''].filter(Boolean);
              return {
                name: nameParts.join(' '),
                ...(hintParts.length > 0 ? { hint: hintParts.join(' ') } : {}),
              };
            });
        }
      }
    }

    parsedResult = {
      ...s2,
      visualClues: s2Clues,
      brand: anchoredBrand,
      model: anchoredModel,
      name: anchoredName,
      exactName: anchoredName,
      status: 'ok',
      isMachine: true,
      isToyOrModel: step1Normalized.isToyOrModel,
      confidence: step1Normalized.confidence,
      legoSeries: anchoredLego.legoSeries,
      legoSetNumber: anchoredLego.legoSetNumber,
      legoReleaseYear: anchoredLego.legoReleaseYear,
      legoInfo: anchoredLego.legoInfo,
      detectedObjectLabel:
        String(s2.detectedObjectLabel || step1Normalized.machineType || '').trim(),
    };

    diagnosticNotes.push(
      rebrickableMs > 0
        ? `Pipeline (2 kroky): Krok 1 (vízia) ${step1Ms} ms + Krok 1b (Rebrickable) ${rebrickableMs} ms + Krok 2 (kategorizácia a texty) ${step2Ms} ms = ${
            step1Ms + rebrickableMs + step2Ms
          } ms`
        : `Pipeline (2 kroky): Krok 1 (vízia) ${step1Ms} ms + Krok 2 (kategorizácia a texty) ${step2Ms} ms = ${
            step1Ms + step2Ms
          } ms`
    );
  }

  console.info(
    `[identify] Completed two-step pipeline (${usedModel}): step1=${step1Ms}ms, rebrickable=${rebrickableMs}ms, step2=${step2Ms}ms, total=${
      step1Ms + rebrickableMs + step2Ms
    }ms, isMachine=${Boolean(step1Normalized?.isMachine)}`
  );

  // 6. Increment daily counter in Firestore REST API by +1 ONCE per user request (both steps = 1 credit;
  //    1 validated free ambiguity retry with a 2nd photo does NOT increment daily_limits)
  let remaining = null;
  if (!isUnlimited && firestoreAuth) {
    if (freeRetryGranted) {
      remaining = Math.max(0, DAILY_LIMIT - currentCount);
    } else {
      const nextCount = currentCount + 1;
      try {
        await writeDailyLimitCount(
          firestoreAuth.accessToken,
          firestoreAuth.projectId,
          docId,
          {
            uid,
            email: verifiedUser.email,
            date: today,
            count: nextCount,
          }
        );
        remaining = Math.max(0, DAILY_LIMIT - nextCount);
      } catch {
        remaining = Math.max(0, DAILY_LIMIT - nextCount);
      }
    }
  }

  // 7. Sanitize spelling & enforce strict 2-level taxonomy (group + 20 subcategories), edge-case guards & toy consistency
  if (parsedResult) {
    for (const field of [
      'brand',
      'model',
      'name',
      'exactName',
      'originalMachineName',
      'detectedObjectLabel',
      'shortDescription',
      'detailedDescription',
      'retryHint',
    ]) {
      if (typeof parsedResult[field] === 'string') {
        parsedResult[field] = fixTraktorBagerSpelling(parsedResult[field]);
      }
    }
    if (parsedResult.visualClues && typeof parsedResult.visualClues === 'object') {
      for (const clueKey of [
        'markingsAndLogos',
        'colorSchemeAndDesign',
        'chassisAndWorkPart',
        'environmentAndScale',
      ]) {
        if (typeof parsedResult.visualClues[clueKey] === 'string') {
          parsedResult.visualClues[clueKey] = fixTraktorBagerSpelling(
            parsedResult.visualClues[clueKey]
          );
        }
      }
    }

    if (typeof parsedResult.colorHex === 'string') {
      const trimmedHex = parsedResult.colorHex.trim();
      parsedResult.colorHex = /^[0-9A-Fa-f]{6}$/.test(trimmedHex)
        ? `#${trimmedHex.toUpperCase()}`
        : trimmedHex;
    }

    parsedResult.confidence = normalizeConfidenceLevel(
      parsedResult.confidence,
      parsedResult.status
    );
  }

  let deterministicOverride = null;

  if (parsedResult && parsedResult.status === 'ok') {
    const cleanBrand = String(parsedResult.brand || '').trim();
    const cleanModel = String(parsedResult.model || '').trim();
    const combinedBrandModel =
      cleanBrand && cleanModel
        ? cleanModel.toLowerCase().startsWith(cleanBrand.toLowerCase())
          ? cleanModel
          : `${cleanBrand} ${cleanModel}`
        : cleanBrand || cleanModel;

    const rawPreferredName = String(
      parsedResult.name || parsedResult.exactName || combinedBrandModel || ''
    ).trim();

    const hintText = [
      rawPreferredName,
      combinedBrandModel,
      step1Normalized?.machineType,
      step1Normalized?.visualNotes,
      parsedResult.originalMachineName,
      parsedResult.shortDescription,
      parsedResult.detectedObjectLabel,
      parsedResult.visualClues?.markingsAndLogos,
      parsedResult.visualClues?.chassisAndWorkPart,
    ]
      .filter(Boolean)
      .join(' ');

    const finalCleanName = stripMachineTypePrefixFromName(
      rawPreferredName || combinedBrandModel
    );
    parsedResult.brand = cleanBrand;
    parsedResult.model = cleanModel;
    parsedResult.name = finalCleanName;
    parsedResult.exactName = finalCleanName;
    if (typeof parsedResult.originalMachineName === 'string') {
      parsedResult.originalMachineName = stripMachineTypePrefixFromName(
        parsedResult.originalMachineName
      );
    }

    const baseResolved = normalizeTaxonomyPair(
      parsedResult.group,
      parsedResult.category,
      hintText
    );
    const guarded = applyEdgeCaseMachineGuards(parsedResult, baseResolved);
    parsedResult.group = guarded.group;
    parsedResult.category = guarded.category;
    parsedResult.isToyOrModel = Boolean(guarded.isToyOrModel);

    // Deterministic post-processing: unambiguous SK/CE brands/models & hybrid priority rules
    const deterministic = applyDeterministicCategoryRules(
      step1Normalized,
      parsedResult
    );
    parsedResult.group = deterministic.group;
    parsedResult.category = deterministic.category;
    const isToy = Boolean(deterministic.isToyOrModel);
    if (deterministic.appliedRule) {
      deterministicOverride = deterministic.appliedRule;
      if (deterministic.diagnosticNote) {
        diagnosticNotes.push(deterministic.diagnosticNote);
      }
    }

    const subMeta = getSubcategoryMeta(parsedResult.category);
    const step1TypeConf =
      step1Normalized?.confidenceBreakdown?.typeConfidence ||
      step1Normalized?.confidence ||
      'medium';
    const normalizedAlternatives =
      step1TypeConf !== 'high'
        ? normalizeAlternativeSubcategories(
            parsedResult.alternativeSubcategories,
            subMeta.icon,
            3
          )
        : [];
    if (normalizedAlternatives.length > 0) {
      parsedResult.alternativeSubcategories = normalizedAlternatives;
    } else {
      delete parsedResult.alternativeSubcategories;
    }

    const step1BrandConf =
      step1Normalized?.confidenceBreakdown?.brandConfidence ||
      step1Normalized?.confidence ||
      'low';
    const step1ModelConf =
      step1Normalized?.confidenceBreakdown?.modelConfidence ||
      step1Normalized?.confidence ||
      'low';
    const effectiveCandidateBrand =
      parsedResult.brand ||
      (isToy && (parsedResult.toyManufacturer || (parsedResult.legoInfo ? 'LEGO' : ''))) ||
      '';
    let normalizedCandidateModels = normalizeCandidateModels(
      parsedResult.candidateModels,
      effectiveCandidateBrand,
      { brandConfidence: step1BrandConf, modelConfidence: step1ModelConf }
    );
    if (normalizedCandidateModels.length === 0) {
      normalizedCandidateModels = normalizeCandidateModels(
        step1Normalized?.candidateModels,
        effectiveCandidateBrand,
        { brandConfidence: step1BrandConf, modelConfidence: step1ModelConf }
      );
    }
    if (
      normalizedCandidateModels.length === 0 &&
      isToy &&
      rebrickableFallbackCandidates.length >= 2
    ) {
      normalizedCandidateModels = normalizeCandidateModels(
        rebrickableFallbackCandidates,
        effectiveCandidateBrand || 'LEGO',
        { brandConfidence: step1BrandConf, modelConfidence: step1ModelConf }
      );
    }
    parsedResult.candidateModels = normalizedCandidateModels;
    if (normalizedCandidateModels.length >= 2) {
      diagnosticNotes.push(
        `Kandidátske modely (${effectiveCandidateBrand || 'značka'}): ${normalizedCandidateModels
          .map((c) => c.name)
          .join(', ')}`
      );
    }

    const finalLego = normalizeLegoMetadata(parsedResult, { isToyOrModel: isToy });
    parsedResult.legoSeries = finalLego.legoSeries;
    parsedResult.legoSetNumber = finalLego.legoSetNumber;
    parsedResult.legoReleaseYear = finalLego.legoReleaseYear;
    parsedResult.legoInfo = finalLego.legoInfo;

    if (isToy) {
      const originalName = String(parsedResult.originalMachineName || '').trim();
      const isReplica = Boolean(parsedResult.isExactReplica && originalName);
      parsedResult.isToyOrModel = true;
      parsedResult.isExactReplica = isReplica;
      parsedResult.categoryEmoji = '🧸';
      parsedResult.originalMachineName = isReplica ? originalName : '';
      parsedResult.toyManufacturer =
        String(parsedResult.toyManufacturer || '').trim() ||
        (finalLego.legoInfo ? 'LEGO' : '');
      parsedResult.toyDimensions = String(parsedResult.toyDimensions || '').trim();
      if (!isReplica) {
        parsedResult.detailedDescription = '';
      }
      parsedResult.chassis = '';
      parsedResult.weight = '';
      parsedResult.capacityOrReach = '';
      parsedResult.stats = [];
    } else {
      parsedResult.isToyOrModel = false;
      parsedResult.isExactReplica = false;
      parsedResult.originalMachineName = '';
      parsedResult.toyManufacturer = '';
      parsedResult.toyDimensions = '';
      parsedResult.categoryEmoji =
        deterministicOverride
          ? subMeta.emoji || '🚜'
          : String(parsedResult.categoryEmoji || '').trim() || subMeta.emoji || '🚜';
      parsedResult.stats = normalizeMachineStats(parsedResult.stats, {
        isToy: false,
        category: parsedResult.category,
      });
    }
  } else if (parsedResult) {
    parsedResult.group = '';
    parsedResult.category = '';
    parsedResult.isMachine = false;
    parsedResult.confidence = 'low';
    parsedResult.stats = [];
    parsedResult.legoSeries = null;
    parsedResult.legoSetNumber = null;
    parsedResult.legoReleaseYear = null;
    parsedResult.legoInfo = null;
    parsedResult.candidateModels = [];
    delete parsedResult.alternativeSubcategories;
  }

  const finalConfidence = normalizeConfidenceLevel(
    parsedResult?.confidence,
    parsedResult?.status
  );
  const visualCluesText = formatVisualCluesText(parsedResult?.visualClues);
  const finalAlternatives = Array.isArray(parsedResult?.alternativeSubcategories)
    ? parsedResult.alternativeSubcategories
    : [];
  const finalCandidateModels = Array.isArray(parsedResult?.candidateModels)
    ? parsedResult.candidateModels
    : [];
  const finalTypeConf =
    step1Normalized?.confidenceBreakdown?.typeConfidence ||
    finalConfidence ||
    'low';
  const finalBrandConf =
    step1Normalized?.confidenceBreakdown?.brandConfidence ||
    finalConfidence ||
    'low';
  const isAmbiguousResult = Boolean(
    parsedResult?.status === 'ok' &&
      (finalTypeConf !== 'high' ||
        finalBrandConf === 'low' ||
        finalCandidateModels.length >= 2)
  );

  const rawCombinedPhotoTip =
    (typeof parsedResult?.photoTip === 'string' && parsedResult.photoTip.trim()) ||
    (typeof step1Normalized?.photoTip === 'string' && step1Normalized.photoTip.trim()) ||
    '';
  const finalPhotoTip = isAmbiguousResult
    ? fixTraktorBagerSpelling(
        rawCombinedPhotoTip ||
          (finalBrandConf === 'low'
            ? 'Skús odfotiť stroj bližšie k logu, kapote alebo ramenu z iného uhla.'
            : finalCandidateModels.length >= 2
            ? 'Skús odfotiť bližšie typové označenie modelu na ramene alebo kapote.'
            : 'Skús odfotiť celý stroj viac z boku alebo z iného uhla.')
      )
    : null;

  const finalBothPhotosValidMachine = hasSecondaryImage
    ? Boolean(
        parsedResult?.status === 'ok' &&
          step1Normalized?.bothPhotosValidMachine !== false
      )
    : null;

  if (parsedResult) {
    parsedResult.photoTip = finalPhotoTip;
    if (hasSecondaryImage) {
      parsedResult.bothPhotosValidMachine = finalBothPhotosValidMachine;
    } else {
      delete parsedResult.bothPhotosValidMachine;
    }
  }

  if (hasSecondaryImage && finalBothPhotosValidMachine === false) {
    diagnosticNotes.push(
      '2. fotka nespĺňa kritériá pracovného stroja (bothPhotosValidMachine=false) – uloží sa iba 1. fotka'
    );
  }

  // Issue 1x signed retry token ONLY on an ambiguous 1st attempt (never chains a 2nd free retry)
  const issuedAmbiguityRetryToken =
    !isAmbiguityRetry && isAmbiguousResult ? issueAmbiguityRetryToken(uid) : null;

  return res.status(200).json({
    result: parsedResult,
    modelUsed: usedModel,
    usedModel,
    escalated,
    confidence: finalConfidence,
    confidenceBreakdown: step1Normalized?.confidenceBreakdown || null,
    visibleText: Array.isArray(step1Normalized?.visibleText)
      ? step1Normalized.visibleText
      : [],
    ...(finalAlternatives.length > 0
      ? { alternativeSubcategories: finalAlternatives }
      : {}),
    candidateModels: finalCandidateModels,
    photoTip: finalPhotoTip,
    legoWebSearchUsed: Boolean(legoWebSearchSummary?.used),
    ...(legoWebSearchSummary ? { legoWebSearch: legoWebSearchSummary } : {}),
    ...(hasSecondaryImage
      ? { bothPhotosValidMachine: finalBothPhotosValidMachine }
      : {}),
    ...(isAmbiguityRetry ? { isAmbiguityRetry: true, freeRetryGranted } : {}),
    ...(issuedAmbiguityRetryToken
      ? { ambiguityRetryToken: issuedAmbiguityRetryToken }
      : {}),
    visualClues: visualCluesText,
    inputImages,
    ...(typeof step2BudgetRemainingMs === 'number'
      ? { step2BudgetRemainingMs }
      : {}),
    ...(deterministicOverride ? { deterministicOverride } : {}),
    ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
    pipeline: {
      twoStep: true,
      step1Ms,
      rebrickableMs,
      step2Ms,
      totalMs: step1Ms + rebrickableMs + step2Ms,
      requestBudgetMs,
      ...(typeof step2BudgetRemainingMs === 'number'
        ? { step2BudgetRemainingMs }
        : {}),
      step1: step1Normalized,
      rebrickable: rebrickableSummary,
      inputImages,
      ...(deterministicOverride ? { deterministicOverride } : {}),
    },
    unlimited: isUnlimited,
    remaining,
    limit: DAILY_LIMIT,
  });
}
