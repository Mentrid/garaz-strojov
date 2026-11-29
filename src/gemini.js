import { auth } from './firebase.js';

const API_KEY_STORAGE = 'garaz_gemini_api_key';
const MODEL_PREF_STORAGE = 'garaz_gemini_model_pref';
const MODELS_CACHE_STORAGE = 'garaz_gemini_models_cache';
const QUOTA_CACHE_STORAGE = 'garaz_daily_quota_cache';
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const MIN_API_KEY_LENGTH = 20;
export const DEFAULT_DAILY_LIMIT = 10;
export const UNLIMITED_ACCOUNT_EMAIL = 'ipistej@gmail.com';

// 1. Primary model: gemini-2.5-flash
// 2. Fallback model on 503 / 429 / 404: gemini-3.5-flash-lite
const FALLBACK_VISION_MODELS = [
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
];

export function buildMachineVisionPrompt(existingCategories = []) {
  const cleanExisting = Array.isArray(existingCategories)
    ? existingCategories.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  const existingHint =
    cleanExisting.length > 0
      ? `\n  * V garáži používateľa už existujú tieto kategórie: ${cleanExisting
          .map((c) => `"${c}"`)
          .join(', ')}. Pri skutočných strojoch: ak stroj logicky patrí do niektorej z nich, POUŽI PRESNE jej názov (nevytváraj duplicitnú synonymnú kategóriu ako "Rýpadlá", ak už existuje "Bagre"). Pri maketách a hračkách strojov VŽDY použi presne kategóriu "Moje hračky".`
      : '';

  return `Si špičkový znalec stavebných, cestných, komunálnych, lesných, záchranárskych a poľnohospodárskych strojov, ako aj ich hračiek a zberateľských makiet (napr. Bruder, SIKU, LEGO Technic, Dickie Toys, Lena, Wader, Majorette), a zároveň milý sprievodca pre 3-ročné dieťa.
Dôkladne preskúmaj priloženú fotografiu (tvar karosérie, materiál – plast/kov/drevo vs. reálny stroj v exteriéri, typ podvozku, kolesá/pásy, rameno/lyžicu/bubon/výložník/radlicu/valec, farbu laku, logá výrobcu stroja aj výrobcu hračky, mierku a typové štítky).

Pravidlá klasifikácie ("status", "isToyOrModel" a "confidence"):
1. SKUTOČNÝ PRACOVNÝ STROJ (stavebný, poľnohospodársky, komunálny, lesný, cestný, záchranársky) → nastav "status": "ok", "isMachine": true, "isToyOrModel": false, "isExactReplica": false, realistickú "confidence" od 0.0 do 1.0 a vyplň všetky štandardné polia skutočného stroja ("originalMachineName": "", "toyManufacturer": "", "toyDimensions": "").
2. MAKETA ALEBO HRAČKA PRACOVNÉHO STROJA / VOZIDLA (napr. Bruder bager, SIKU traktor, LEGO Technic žeriav, plastový sklápač na piesok, kovový model domiešavača, drevený vláčik/bager):
   - Nastav "status": "ok", "isMachine": true, "isToyOrModel": true.
   - Nastav "category": PRESNE "Moje hračky" a "categoryEmoji": "🧸".
   - Nastav "toyManufacturer": výrobca hračky/makety (napr. "Bruder", "SIKU", "LEGO Technic", "Dickie Toys", "Lena", "Wader", "Majorette"), ak je viditeľný alebo spoľahlivo rozpoznateľný; inak "".
   - Nastav "toyDimensions": rozmery (a prípadne mierku) hračky, napr. "1:16 • 41 × 17 × 25 cm" alebo "1:50 • 18 × 7 × 9 cm", IBA vtedy, ak konkrétny model hračky spoľahlivo poznáš a vieš uviesť reálne rozmery; ak rozmery nevieš spoľahlivo určiť (napr. bežná neznačková hračka), nechaj "" (NEVYMÝŠĽAJ odhady!).
   - Ak ide o PRESNÚ REPLIKU / LICENCOVANÚ MAKETU skutočného stroja (napr. Bruder JCB 3CX, SIKU Claas Xerion, LEGO Volvo L350F, CAT, Liebherr, John Deere, Mercedes-Benz Arocs):
     * Nastav "isExactReplica": true.
     * Nastav "originalMachineName": presný názov skutočného originálneho stroja (napr. "JCB 3CX Eco", "Claas Xerion 5000", "Caterpillar 320").
     * Nastav "exactName": zrozumiteľný slovenský názov repliky s názvom originálu (napr. "Traktorbager JCB 3CX Eco").
     * Nastav "shortDescription": 1 výstižná slovenská veta o tejto hračke/makete.
     * Nastav "detailedDescription": 1 až 2 krátke zaujímavé vety o tom, čo dokáže skutočná predloha tohto stroja.
   - Ak ide o OSTATNÚ / BEŽNÚ HRAČKU stroja (nie je presnou replikou konkrétneho modelu, napr. obyčajný žltý plastový bager na piesok, drevený nákladiak):
     * Nastav "isExactReplica": false.
     * Nastav "originalMachineName": "".
     * Nastav "exactName": krátky hravý slovenský názov hračky (napr. "Plastový bager na piesok", "Žltý hračkársky sklápač").
     * Nastav "shortDescription": IBA 1 krátky opis hračky (1 jednoduchá veta).
     * Nastav "detailedDescription": "" (nechaj prázdne!).
   - Pri všetkých hračkách ("isToyOrModel": true) nechaj "chassis": "", "weight": "", "capacityOrReach": "".
3. Ak je fotka príliš rozmazaná, príliš tmavá alebo je objekt príliš ďaleko na spoľahlivé rozpoznanie → nastav "status": "blurry", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, nízku "confidence" (pod 0.45) a do "retryHint" napíš krátku veselú 1–2 vetnú hlášku pre 3-ročné dieťa (napr. aby telefón chvíľku nehybne podržal a cvakol stroj znova).
4. Ak na fotke NIE JE pracovný stroj ani hračka/maketa pracovného stroja (napr. nábytok, stena, jedlo, zviera, plyšák, bábika, bežné osobné auto) → nastav "status": "not_a_machine", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, nízku "confidence" a do "retryHint" napíš hravú 1–2 vetnú hlášku pre 3-ročné dieťa (môže priateľsky naznačiť, že hľadáme bager, traktor, žeriav alebo hračkársky nákladiak).
5. OCHRANA SÚKROMIA: ak je na fotke človek alebo tvár (a nejde o pracovný stroj), VŽDY vráť "status": "not_a_machine", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, prázdny "detectedObjectLabel": "" a neutrálny hravý "retryHint" BEZ akéhokoľvek opisovania osoby či tváre!

Vráť ČISTÝ JSON objekt v slovenčine s týmito poľami:
- "status": presne jedna z hodnôt "ok", "blurry", "not_a_machine".
- "confidence": číslo od 0.0 do 1.0 vyjadrujúce mieru istoty rozpoznania.
- "retryHint": krátka, veselá 1–2 vetná hláška v slovenčine pre 3-ročné dieťa (povinná pri "blurry", "not_a_machine" alebo nízkej istote; pri jasnom stroji/hračke "").
- "isMachine": boolean (true iba keď "status" === "ok"; inak false).
- "isToyOrModel": boolean (true ak ide o hračku alebo maketu pracovného stroja, false pre skutočný stroj).
- "isExactReplica": boolean (true iba ak ide o hračku/maketu, ktorá je presnou replikou skutočnej značky a modelu stroja; inak false).
- "originalMachineName": presný názov skutočného stroja pri presnej replike (napr. "JCB 3CX Eco", "Volvo L120H"), inak "".
- "toyManufacturer": výrobca hračky/makety (napr. "Bruder", "SIKU", "LEGO Technic", "Lena", "Dickie Toys"), ak je rozpoznateľný; inak "".
- "toyDimensions": mierka a/alebo rozmery hračky (napr. "1:16 • 41 × 17 × 25 cm"), iba ak ich spoľahlivo poznáš pre daný model; inak "".
- "detectedObjectLabel": krátky slovenský názov objektu na fotke (pri ľuďoch/tvárach nechaj "").
- "category": pri hračkách a maketách VŽDY presne "Moje hračky"; pri skutočných strojoch stručný slovenský názov kategórie stroja v množnom čísle (1 až 2 slová s veľkým začiatočným písmenom, napr. "Bagre", "Domiešavače", "Žeriavy", "Traktory", "Nákladiaky", "Cestné valce", "Hasičské autá", "Kombajny").${existingHint}
- "categoryEmoji": pri "Moje hračky" vždy "🧸"; pri skutočných strojoch presne jedno najvýstižnejšie emoji (napr. "🚜", "🚒", "🏗️", "🚛", "🚑", "🚧").
- "exactName": čo najpresnejší slovenský názov stroja (pri skutočnom stroji aj značka a model; pri replike typ + názov originálu; pri bežnej hračke krátky názov hračky).
- "colorName": skutočná farba stroja/hračky z fotky po slovensky.
- "colorHex": platný 6-miestny HEX kód hlavnej farby na fotke (napr. "#FFB800", "#DC2626", "#16A34A").
- "shortDescription": 1 výstižná slovenská veta opisujúca stroj alebo hračku.
- "detailedDescription": pri skutočnom stroji 2–3 vety o častiach a práci stroja; pri presnej replike 1–2 zaujímavé vety o skutočnej predlohe; pri ostatných bežných hračkách prázdny reťazec "".
- "chassis": typ podvozku pri skutočnom stroji (pri hračkách "").
- "weight": odhadovaná hmotnosť pri skutočnom stroji (pri hračkách "").
- "capacityOrReach": hlavný technický údaj pri skutočnom stroji (pri hračkách "").`;
}

export const MACHINE_VISION_PROMPT = buildMachineVisionPrompt();

function getTodayUtc() {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyQuotaSnapshot(user) {
  if (!user?.uid) return null;
  const email = (user.email || '').trim().toLowerCase();
  if (email === UNLIMITED_ACCOUNT_EMAIL) {
    return { unlimited: true, remaining: null, limit: DEFAULT_DAILY_LIMIT };
  }
  const key = `${user.uid}_${getTodayUtc()}`;
  try {
    const raw = JSON.parse(localStorage.getItem(QUOTA_CACHE_STORAGE) || '{}');
    if (raw[key]) {
      return raw[key];
    }
  } catch {
    // Ignore malformed cache
  }
  return { unlimited: false, remaining: DEFAULT_DAILY_LIMIT, limit: DEFAULT_DAILY_LIMIT };
}

export function setDailyQuotaSnapshot(user, quota) {
  if (!user?.uid || !quota) return;
  const key = `${user.uid}_${getTodayUtc()}`;
  try {
    const raw = JSON.parse(localStorage.getItem(QUOTA_CACHE_STORAGE) || '{}');
    raw[key] = {
      unlimited: Boolean(quota.unlimited),
      remaining:
        typeof quota.remaining === 'number' ? quota.remaining : quota.unlimited ? null : 0,
      limit: quota.limit || DEFAULT_DAILY_LIMIT,
    };
    localStorage.setItem(QUOTA_CACHE_STORAGE, JSON.stringify(raw));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchServerDailyQuota(user) {
  if (!user?.uid) return null;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/identify', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return getDailyQuotaSnapshot(user);
    const data = await res.json();
    if (typeof data?.limit === 'number') {
      const normalized = {
        unlimited: Boolean(data.unlimited),
        remaining: typeof data.remaining === 'number' ? data.remaining : null,
        limit: data.limit,
      };
      setDailyQuotaSnapshot(user, normalized);
      return normalized;
    }
  } catch {
    // Silent fallback when running offline or before backend env vars are configured
  }
  return getDailyQuotaSnapshot(user);
}

export function getGeminiApiKey() {
  return (localStorage.getItem(API_KEY_STORAGE) || '').trim();
}

export function validateGeminiApiKey(rawKey) {
  const cleaned = (rawKey || '').trim();
  if (!cleaned) {
    return {
      valid: false,
      reason: 'empty',
      message:
        'Najprv zadaj Gemini API kľúč z Google AI Studio (formát AIza... alebo AQ....).',
    };
  }
  if (cleaned.length < MIN_API_KEY_LENGTH) {
    return {
      valid: false,
      reason: 'too-short',
      message: `Zadaný API kľúč je príliš krátky (${cleaned.length} znakov). Kľúč musí mať aspoň ${MIN_API_KEY_LENGTH} znakov (napr. AIza... alebo AQ....).`,
    };
  }
  return { valid: true, key: cleaned };
}

function formatGoogleApiError(res, errPayload) {
  const codeStatus = errPayload?.error?.status
    ? `HTTP ${res.status} (${errPayload.error.status})`
    : `HTTP ${res.status}`;
  const serverMsg = errPayload?.error?.message;
  return serverMsg ? `${codeStatus}: ${serverMsg}` : codeStatus;
}

export function setGeminiApiKey(key) {
  const cleaned = (key || '').trim();
  const prev = getGeminiApiKey();
  if (cleaned) {
    localStorage.setItem(API_KEY_STORAGE, cleaned);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
  if (cleaned !== prev) {
    localStorage.removeItem(MODELS_CACHE_STORAGE);
  }
}

function isRetiredLegacyModelId(id) {
  const clean = (id || '').trim();
  return (
    clean.startsWith('gemini-1.') ||
    clean.startsWith('gemini-2.0') ||
    (clean.includes('2.5') && clean.includes('lite'))
  );
}

export function getPreferredGeminiModel() {
  const pref = (localStorage.getItem(MODEL_PREF_STORAGE) || '').trim();
  if (isRetiredLegacyModelId(pref)) {
    localStorage.removeItem(MODEL_PREF_STORAGE);
    return '';
  }
  return pref;
}

export function setPreferredGeminiModel(modelId) {
  const cleaned = (modelId || '').trim();
  if (cleaned && !isRetiredLegacyModelId(cleaned)) {
    localStorage.setItem(MODEL_PREF_STORAGE, cleaned);
  } else {
    localStorage.removeItem(MODEL_PREF_STORAGE);
  }
}

export function getCachedVisionModels() {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m) => m?.id && !isRetiredLegacyModelId(m.id));
  } catch {
    return [];
  }
}

function isVisionCapableGenerateModel(m) {
  const name = (m.name || '').replace(/^models\//, '');
  const methods = m.supportedGenerationMethods || [];
  if (!methods.includes('generateContent')) return false;
  if (!name.startsWith('gemini-')) return false;
  if (isRetiredLegacyModelId(name)) return false;
  const blockedFragments = [
    'embedding',
    'tts',
    'audio',
    'imagen',
    'veo',
    'aqa',
    'thinking-exp',
    'computer-use',
    'live',
  ];
  for (const frag of blockedFragments) {
    if (name.includes(frag)) return false;
  }
  return true;
}

function scoreModelPreference(id) {
  let score = 0;
  if (id === 'gemini-2.5-flash') score += 1200;
  else if (id === 'gemini-3.5-flash-lite') score += 1150;
  else if (id.includes('2.5-flash') && !id.includes('lite')) score += 1050;
  else if (id.includes('3.5-flash-lite')) score += 1000;
  else if (id.includes('flash')) score += 700;
  else if (id.includes('pro')) score += 600;

  if (!id.includes('preview') && !id.includes('exp')) score += 25;
  if (id.endsWith('-latest')) score -= 10;
  return score;
}

export async function discoverVisionModels(explicitKey) {
  const check = validateGeminiApiKey(explicitKey ?? getGeminiApiKey());
  if (!check.valid) {
    throw new Error(check.message);
  }
  const apiKey = check.key;

  const res = await fetch(
    `${BASE_URL}/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
    {
      headers: { 'x-goog-api-key': apiKey },
    }
  );
  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(formatGoogleApiError(res, errPayload));
  }

  const data = await res.json();
  const candidates = (data.models || [])
    .filter(isVisionCapableGenerateModel)
    .map((m) => ({
      id: m.name.replace(/^models\//, ''),
      displayName: m.displayName || m.name.replace(/^models\//, ''),
    }));

  candidates.sort((a, b) => scoreModelPreference(b.id) - scoreModelPreference(a.id));

  const seen = new Set();
  const unique = [];
  for (const c of candidates) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      unique.push(c);
    }
  }

  if (unique.length === 0) {
    throw new Error('Pre tento kľúč sa nenašiel žiadny dostupný Gemini Vision model.');
  }

  localStorage.setItem(MODELS_CACHE_STORAGE, JSON.stringify(unique));

  const currentPref = getPreferredGeminiModel();
  if (currentPref && !unique.some((m) => m.id === currentPref)) {
    setPreferredGeminiModel('');
  }

  return {
    models: unique,
    selectedModel: getPreferredGeminiModel() || unique[0].id,
  };
}

function parseJsonResponseSafely(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) throw new Error('Prázdna odpoveď z modelu Gemini.');
  try {
    return JSON.parse(trimmed);
  } catch {
    const cleaned = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Odpoveď AI nebola v platnom JSON formáte.');
  }
}

const DEFAULT_BLURRY_HINT =
  'Jejda, táto fotka sa trošku rozmazala! Podrž telefón chvíľku nehybne a skús stroj cvaknúť ešte raz.';
const DEFAULT_NOT_MACHINE_HINT =
  'Hmm, tu nevidím žiadny pracovný stroj! Skúsme spolu nájsť bager, traktor, žeriav alebo nákladiak.';

function normalizeParsedMachine(parsed, modelId, extra = {}) {
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(parsed?.colorHex || '')
    ? parsed.colorHex
    : '#FFB800';

  const rawName = String(parsed?.exactName || parsed?.name || '').trim();
  const rawCategory = String(parsed?.category || '').trim();
  const rawStatus = String(parsed?.status || '').trim().toLowerCase();

  let status;
  if (rawStatus === 'ok' || rawStatus === 'blurry' || rawStatus === 'not_a_machine') {
    status = rawStatus;
  } else if (parsed?.isMachine === false) {
    status = 'not_a_machine';
  } else if (rawName && rawCategory) {
    // Backwards compatibility when status is omitted on a valid machine payload
    status = 'ok';
  } else {
    status = 'blurry';
  }

  let confidence;
  const parsedConf = Number(parsed?.confidence);
  if (Number.isFinite(parsedConf) && parsed?.confidence !== null && parsed?.confidence !== '') {
    confidence = Math.max(0, Math.min(1, parsedConf));
  } else {
    confidence = status === 'ok' ? 0.7 : 0.2;
  }

  const isMachine = status === 'ok';
  const rawCatNorm = rawCategory
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const isToyOrModel =
    isMachine &&
    (Boolean(parsed?.isToyOrModel) ||
      rawCatNorm === 'moje hracky' ||
      rawCatNorm === 'hracky');

  const rawOriginalName = String(parsed?.originalMachineName || '').trim();
  const isExactReplica = Boolean(isToyOrModel && parsed?.isExactReplica && rawOriginalName);
  const originalMachineName = isExactReplica ? rawOriginalName : '';
  const toyManufacturer = isToyOrModel ? String(parsed?.toyManufacturer || '').trim() : '';
  const toyDimensions = isToyOrModel ? String(parsed?.toyDimensions || '').trim() : '';

  const cleanCategory = isToyOrModel ? 'Moje hračky' : rawCategory || 'Pracovné stroje';
  const cleanEmoji = isToyOrModel
    ? '🧸'
    : String(parsed?.categoryEmoji || '').trim() || '🚜';

  let retryHint = String(parsed?.retryHint || '').trim();
  if (!retryHint) {
    if (status === 'blurry') {
      retryHint = DEFAULT_BLURRY_HINT;
    } else if (status === 'not_a_machine') {
      retryHint = DEFAULT_NOT_MACHINE_HINT;
    } else if (confidence < 0.45) {
      retryHint = DEFAULT_BLURRY_HINT;
    }
  }

  const rawDetailed = String(parsed?.detailedDescription || parsed?.funFact || '').trim();

  return {
    mode: 'gemini',
    usedModel: modelId,
    status,
    confidence,
    retryHint,
    isMachine,
    isToyOrModel,
    isExactReplica,
    originalMachineName,
    toyManufacturer,
    toyDimensions,
    detectedObjectLabel: parsed?.detectedObjectLabel || '',
    category: isMachine ? cleanCategory : '',
    categoryEmoji: isMachine ? cleanEmoji : '🚜',
    exactName: isMachine
      ? rawName || originalMachineName || parsed?.detectedObjectLabel || (isToyOrModel ? 'Hračkársky stroj' : 'Pracovný stroj')
      : '',
    colorName: isMachine ? parsed?.colorName || 'Stavebná žltá' : '',
    colorHex: validHex,
    shortDescription: isMachine ? parsed?.shortDescription || parsed?.subtitle || '' : '',
    detailedDescription: isMachine
      ? isToyOrModel
        ? isExactReplica
          ? rawDetailed
          : ''
        : rawDetailed
      : '',
    chassis: isMachine && !isToyOrModel ? parsed?.chassis || '' : '',
    weight: isMachine && !isToyOrModel ? parsed?.weight || parsed?.powerStat || '' : '',
    capacityOrReach:
      isMachine && !isToyOrModel ? parsed?.capacityOrReach || parsed?.reachStat || '' : '',
    ...extra,
  };
}

function buildEmptyErrorResult(mode, errorMessage, extra = {}) {
  return {
    mode,
    status: 'ok',
    confidence: 0,
    retryHint: '',
    isMachine: true,
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    category: '',
    categoryEmoji: '🚜',
    exactName: '',
    colorName: '',
    colorHex: '#FFB800',
    shortDescription: '',
    detailedDescription: '',
    chassis: '',
    weight: '',
    capacityOrReach: '',
    errorMessage,
    ...extra,
  };
}

/**
 * Calls the secure Vercel Serverless Function `/api/identify` when the user is signed in
 * via Google and has not set a custom Gemini API key.
 */
async function identifyViaServerEndpoint(
  user,
  base64Jpeg,
  mimeType,
  existingCategories = []
) {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/identify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        imageBase64: base64Jpeg,
        mimeType,
        existingCategories,
        prompt: buildMachineVisionPrompt(existingCategories),
      }),
    });

    const payload = await res.json().catch(() => null);

    if (res.status === 429) {
      const limitVal = payload?.limit ?? DEFAULT_DAILY_LIMIT;
      setDailyQuotaSnapshot(user, {
        unlimited: false,
        remaining: 0,
        limit: limitVal,
      });
      return buildEmptyErrorResult(
        'rate-limit',
        payload?.error ||
          'Vyčerpal si denný limit 10 AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.',
        {
          viaServer: true,
          remaining: 0,
          limit: limitVal,
          unlimited: false,
        }
      );
    }

    if (!res.ok) {
      const serverErrMsg =
        payload?.error ||
        (res.status >= 500
          ? `Na serveri nastala chyba (HTTP ${res.status}). Skús analýzu spustiť znova.`
          : `Požiadavka na /api/identify zlyhala (HTTP ${res.status}).`);
      return buildEmptyErrorResult('api-error', serverErrMsg, { viaServer: true });
    }

    const quotaInfo = {
      unlimited: Boolean(payload?.unlimited),
      remaining: typeof payload?.remaining === 'number' ? payload.remaining : null,
      limit: payload?.limit ?? DEFAULT_DAILY_LIMIT,
    };
    setDailyQuotaSnapshot(user, quotaInfo);

    return normalizeParsedMachine(
      payload?.result || {},
      payload?.usedModel || 'gemini-2.5-flash',
      {
        viaServer: true,
        ...quotaInfo,
      }
    );
  } catch (err) {
    return buildEmptyErrorResult(
      'api-error',
      `Nepodarilo sa spojiť so serverom (/api/identify): ${err?.message || 'Chyba siete'}.`,
      { viaServer: true }
    );
  }
}

/**
 * Identifies the photographed machine:
 * 1. If the user configured a custom Gemini API key in Settings -> calls Gemini directly (unlimited).
 * 2. Else if the user is signed in via Google -> calls `/api/identify` with Firebase ID token & daily quota.
 * 3. Else -> prompts user to sign in with Google or enter a custom Gemini API key.
 */
export async function analyzeMachineWithGemini(
  base64Jpeg,
  mimeType = 'image/jpeg',
  fallbackUser = null,
  existingCategories = []
) {
  const rawCustomKey = getGeminiApiKey();

  // If no custom API key is set, wait for Firebase Auth state restoration and call /api/identify!
  if (!rawCustomKey) {
    if (typeof auth.authStateReady === 'function') {
      try {
        await auth.authStateReady();
      } catch {
        // Ignore if authStateReady fails in offline/mocked environments
      }
    }
    const currentUser = auth.currentUser || fallbackUser;
    if (currentUser) {
      return identifyViaServerEndpoint(
        currentUser,
        base64Jpeg,
        mimeType,
        existingCategories
      );
    }
    return buildEmptyErrorResult(
      'missing-key',
      'Pre automatické rozpoznanie stroja sa prihlás cez Google účet (10 AI rozpoznaní denne zdarma) alebo zadaj vlastný API kľúč.'
    );
  }

  const check = validateGeminiApiKey(rawCustomKey);
  if (!check.valid) {
    return buildEmptyErrorResult('api-error', check.message);
  }

  const apiKey = check.key;

  let candidateIds = [];
  const cached = getCachedVisionModels();
  if (cached.length === 0) {
    try {
      const discovered = await discoverVisionModels(apiKey);
      candidateIds = discovered.models.map((m) => m.id);
    } catch {
      candidateIds = [...FALLBACK_VISION_MODELS];
    }
  } else {
    candidateIds = cached
      .map((m) => m.id)
      .sort((a, b) => scoreModelPreference(b) - scoreModelPreference(a));
  }

  const preferred = getPreferredGeminiModel();
  const basePriority = preferred
    ? [preferred, ...FALLBACK_VISION_MODELS]
    : [...FALLBACK_VISION_MODELS];

  const ordered = [];
  for (const id of [...basePriority, ...candidateIds]) {
    if (id && !isRetiredLegacyModelId(id) && !ordered.includes(id)) {
      ordered.push(id);
    }
  }
  candidateIds = ordered;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      status: {
        type: 'STRING',
        enum: ['ok', 'blurry', 'not_a_machine'],
      },
      confidence: { type: 'NUMBER' },
      retryHint: { type: 'STRING' },
      isMachine: { type: 'BOOLEAN' },
      isToyOrModel: { type: 'BOOLEAN' },
      isExactReplica: { type: 'BOOLEAN' },
      originalMachineName: { type: 'STRING' },
      toyManufacturer: { type: 'STRING' },
      toyDimensions: { type: 'STRING' },
      detectedObjectLabel: { type: 'STRING' },
      category: { type: 'STRING' },
      categoryEmoji: { type: 'STRING' },
      exactName: { type: 'STRING' },
      colorName: { type: 'STRING' },
      colorHex: { type: 'STRING' },
      shortDescription: { type: 'STRING' },
      detailedDescription: { type: 'STRING' },
      chassis: { type: 'STRING' },
      weight: { type: 'STRING' },
      capacityOrReach: { type: 'STRING' },
    },
    required: [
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
      'category',
      'categoryEmoji',
      'exactName',
      'colorName',
      'colorHex',
      'shortDescription',
      'detailedDescription',
      'chassis',
      'weight',
      'capacityOrReach',
    ],
  };

  const promptText = buildMachineVisionPrompt(existingCategories);
  let lastError = null;

  for (const modelId of candidateIds.slice(0, 4)) {
    try {
      const endpoint = `${BASE_URL}/models/${encodeURIComponent(
        modelId
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const body = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType,
                  data: base64Jpeg,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema,
        },
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        const formatted = formatGoogleApiError(res, errPayload);
        const isKeyAuthErr =
          res.status === 401 ||
          res.status === 403 ||
          formatted.toLowerCase().includes('api key') ||
          (errPayload?.error?.details || []).some((d) => d?.reason === 'API_KEY_INVALID');

        if (isKeyAuthErr) {
          const authErr = new Error(formatted);
          authErr.stopRetry = true;
          throw authErr;
        }
        lastError = new Error(`Model ${modelId} — ${formatted}`);
        continue;
      }

      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p) => typeof p.text === 'string' && !p.thought) || parts[0];
      const parsed = parseJsonResponseSafely(textPart?.text || '');

      return normalizeParsedMachine(parsed, modelId, { viaServer: false });
    } catch (err) {
      lastError = err;
      if (err?.stopRetry) {
        break;
      }
    }
  }

  return buildEmptyErrorResult(
    'api-error',
    lastError?.message || 'Nepodarilo sa spojiť so službou Gemini Vision API.'
  );
}
