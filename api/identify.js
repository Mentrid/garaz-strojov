import { SignJWT, importPKCS8 } from 'jose';
import { firebaseConfig } from '../src/firebase-config.js';
import {
  CATEGORY_GROUPS,
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  normalizeTaxonomyPair,
  getSubcategoryMeta,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  formatVisualCluesText,
  normalizeLegoMetadata,
} from '../src/categories.js';

export const DAILY_LIMIT = 100;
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
const PRO_ESCALATION_TIMEOUT_MS = 40000;

const REBRICKABLE_API_BASE = 'https://rebrickable.com/api/v3/lego';
export const REBRICKABLE_TIMEOUT_MS = 5000;

// Official Rebrickable root theme IDs for common LEGO construction/machine series
const KNOWN_REBRICKABLE_THEME_IDS = {
  city: 52,
  technic: 1,
  duplo: 504,
  creator: 22,
};

// Warm in-memory cache for Rebrickable theme metadata (theme_id -> { id, name, parent_id })
const rebrickableThemeCache = new Map();

export function resetRebrickableThemeCacheForTests() {
  rebrickableThemeCache.clear();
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

async function fetchRebrickableJson(url, cleanKey, timeoutMs) {
  const safeTimeout = Math.max(200, Math.round(timeoutMs));
  const opts = {
    method: 'GET',
    headers: {
      Authorization: `key ${cleanKey}`,
      Accept: 'application/json',
    },
  };
  if (typeof AbortSignal?.timeout === 'function') {
    opts.signal = AbortSignal.timeout(safeTimeout);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/**
 * Resolves a Rebrickable `theme_id` up through `parent_id` to its root LEGO series name
 * (e.g., Construction -> City) using an in-memory warm cache.
 */
async function resolveRebrickableRootTheme(themeId, cleanKey, deadlineMs) {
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
      const remainingMs = deadlineMs - performance.now();
      if (remainingMs <= 150) break;
      try {
        const res = await fetchRebrickableJson(
          `${REBRICKABLE_API_BASE}/themes/${encodeURIComponent(currentId)}/`,
          cleanKey,
          remainingMs
        );
        if (!res.ok || !res.data || typeof res.data !== 'object') {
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
 * Step 1b: Verifies a LEGO toy detected in Step 1 against Rebrickable REST API v3.
 * Never throws; on missing API key, HTTP error, or timeout, returns a safe fallback object.
 */
async function lookupRebrickableCatalog(step1, apiKey, timeoutMs = REBRICKABLE_TIMEOUT_MS) {
  const cleanKey = sanitizeRebrickableApiKey(apiKey);
  if (!cleanKey) {
    return {
      called: false,
      status: 'skipped_no_key',
      method: null,
      durationMs: 0,
      exactMatch: null,
      candidates: [],
      error: null,
    };
  }

  const t0 = performance.now();
  const deadlineMs = t0 + Math.max(500, Number(timeoutMs) || REBRICKABLE_TIMEOUT_MS);

  const normalizeSetEntry = async (rawSet) => {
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
    const rootTheme = themeId
      ? await resolveRebrickableRootTheme(themeId, cleanKey, deadlineMs)
      : null;

    return {
      set_num: setNum,
      setNumber,
      name,
      year,
      theme_id: themeId,
      theme_name: rootTheme || step1.legoSeries || null,
      num_parts: numParts,
    };
  };

  try {
    // 1. Direct lookup if Step 1 provided a concrete set number
    if (step1.legoSetNumber) {
      const cleanedNum = stripRebrickableSetSuffix(step1.legoSetNumber);
      const setParam = /-\d+$/.test(cleanedNum) ? cleanedNum : `${cleanedNum}-1`;
      const remainingMs = deadlineMs - performance.now();
      const directRes = await fetchRebrickableJson(
        `${REBRICKABLE_API_BASE}/sets/${encodeURIComponent(setParam)}/`,
        cleanKey,
        remainingMs
      );

      if (directRes.ok && directRes.data?.set_num) {
        const matched = await normalizeSetEntry(directRes.data);
        return {
          called: true,
          status: 'exact_match',
          method: 'direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: matched,
          candidates: [matched],
          error: null,
        };
      }

      // If non-404 error (e.g. 401/429/5xx), fall back gracefully without breaking analysis
      if (directRes.status !== 404) {
        return {
          called: true,
          status: 'error',
          method: 'direct_set',
          durationMs: Math.max(0, Math.round(performance.now() - t0)),
          exactMatch: null,
          candidates: [],
          error: formatRebrickableHttpError(directRes, cleanKey),
        };
      }
    }

    // 2. Keyword search fallback when set number is null or returned 404
    const rawQuery = String(step1.legoSearchQuery || '').trim();
    const fallbackQuery = String(step1.exactName || step1.model || '')
      .replace(/\blego\b/gi, '')
      .replace(/\b(city|technic|duplo|creator)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const searchQuery = rawQuery || fallbackQuery;

    if (!searchQuery) {
      return {
        called: Boolean(step1.legoSetNumber),
        status: 'no_query',
        method: 'search',
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        error: null,
      };
    }

    const seriesKey = String(step1.legoSeries || '')
      .trim()
      .toLowerCase();
    const knownThemeId = KNOWN_REBRICKABLE_THEME_IDS[seriesKey] || null;

    const runSearch = async (themeIdFilter) => {
      const remainingMs = deadlineMs - performance.now();
      if (remainingMs <= 150) {
        throw new Error('Rebrickable search timeout');
      }
      const params = new URLSearchParams({
        search: searchQuery,
        ordering: '-year',
        page_size: '5',
      });
      if (themeIdFilter) {
        params.set('theme_id', String(themeIdFilter));
      }
      return fetchRebrickableJson(
        `${REBRICKABLE_API_BASE}/sets/?${params.toString()}`,
        cleanKey,
        remainingMs
      );
    };

    let searchRes = await runSearch(knownThemeId);
    if (!searchRes.ok) {
      return {
        called: true,
        status: 'error',
        method: 'search',
        query: searchQuery,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        error: formatRebrickableHttpError(searchRes, cleanKey),
      };
    }

    let rawResults = Array.isArray(searchRes.data?.results)
      ? searchRes.data.results
      : [];

    // Retry broad search without theme_id if filtered search returned 0 sets
    if (rawResults.length === 0 && knownThemeId && deadlineMs - performance.now() > 250) {
      const broadRes = await runSearch(null);
      if (broadRes.ok && Array.isArray(broadRes.data?.results)) {
        rawResults = broadRes.data.results;
      }
    }

    const candidates = [];
    for (const item of rawResults.slice(0, 5)) {
      if (item && item.set_num) {
        candidates.push(await normalizeSetEntry(item));
      }
    }

    if (candidates.length === 0) {
      return {
        called: true,
        status: 'no_match',
        method: 'search',
        query: searchQuery,
        durationMs: Math.max(0, Math.round(performance.now() - t0)),
        exactMatch: null,
        candidates: [],
        error: null,
      };
    }

    return {
      called: true,
      status: 'candidates',
      method: 'search',
      query: searchQuery,
      durationMs: Math.max(0, Math.round(performance.now() - t0)),
      exactMatch: null,
      candidates,
      error: null,
    };
  } catch (err) {
    return {
      called: true,
      status: 'error',
      method: step1.legoSetNumber ? 'direct_set' : 'search',
      durationMs: Math.max(0, Math.round(performance.now() - t0)),
      exactMatch: null,
      candidates: [],
      error: err?.message || 'sieťová chyba / timeout',
    };
  }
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

export function buildStep1VisionPrompt({ hasFocusCrop = false } = {}) {
  const focusCropBlock = hasFocusCrop
    ? `\nVSTUPNÉ OBRÁZKY (2 zábery z jednej fotografie):\n- Obrázok 1 (celý záber): slúži na určenie celkového typu stroja, podvozku, pracovnej nadstavby, mierky a prostredia (skutočný stroj vs. hračka).\n- Obrázok 2 (Focus Crop – priblížený detail stredu tej istej fotky): použi ho na presné prečítanie loga výrobcu, značky, čísla modelu a typových štítkov/nápisov na stroji. Oba obrázky zobrazujú ten istý stroj.\n`
    : '';

  return `Si expert na presnú vizuálnu identifikáciu stavebných, nákladných, skladových, poľnohospodárskych, lesných, mestských a zimných pracovných strojov (a ich fyzických 3D hračiek/makiet ako Bruder, SIKU, LEGO Technic).
${focusCropBlock}
Tvoja JEDINÁ úloha v tomto kroku je maximálne presne určiť, či je na fotke pracovný stroj, či ide o hračku/model, a identifikovať PÔVODNÉHO VÝROBCU (brand), PRESNÝ MODEL (model) a TYP STROJA (machineType).

PRÍSNE PRAVIDLÁ:
1. NAJPRV vyplň "visualNotes" (stručný technický rozbor):
   - Všetky čitateľné nápisy, logá a výrobné štítky.
   - Hlavná viditeľná farba stroja z fotky.
   - Konštrukčné detaily: tvar kabíny a dverí, profil kapoty a vetracích mriežok, tvar protizávažia (zero-tail vs. klasické), geometria a výrezy na ramene, podvozok (gumené/oceľové pásy vs. kolesá, počet náprav) a hlavné pracovné náradie/nadstavba (predná lopata + zadný podkop = traktor bager, miešací bubon, cisterna, radlica, tiltrotátor, lyžica, žeriav).
   - Prostredie a mierka (skutočný exteriér vs. interiér/koberec/stôl/plastové spoje = hračka; alebo fotka obrazovky/monitoru/2D obrázka).

2. PRAVIDLO „TVAR NAD FARBOU“ — POŽIČOVNE STROJOV:
   - ÚPLNE IGNORUJ firemné farby a polepy požičovní ako LOXAM (červená), RAMIRENT (sivá/modrá), BOELS (oranžová), Kiloutou (žltá/červená), Loxam, Boels, Ramirent a pod.!
   - Do polí "brand", "model" a "exactName" NIKDY nepíš názov požičovne (LOXAM/RAMIRENT/BOELS), pokiaľ sa dá konštrukčne určiť pôvodný výrobca!
   - Urči pôvodného výrobcu a model (napr. Yanmar ViO57-6, Wacker Neuson EZ50, Kubota KX057-4, Takeuchi TB260, JCB 4CX, Caterpillar 320, Komatsu PC138US, Volvo ECR58, Bobcat E55, Liebherr, Hitachi, Zetor, Tatra) VÝHRADNE podľa konštrukčných detailov kabíny, kapoty, vetracích otvorov, protizávažia, geometrie ramena, podvozku a malých výrobných štítkov.

3. KEDY NASTAVIŤ "isMachine": false:
   - Ak na fotke NIE JE pracovný stroj ani jeho 3D hračka (napr. bežné osobné auto, SUV, bežná dodávka bez pracovnej nadstavby, človek/tvár, zviera, nábytok, jedlo), ALEBO ak ide o odfotenú obrazovku/monitor/2D tlačený obrázok, ALEBO je fotka príliš rozmazaná na rozpoznanie → nastav "isMachine": false, "isToyOrModel": false, "brand": "", "model": "", "exactName": "", "machineType": "", "confidence": "low".
   - Ochrana súkromia: pri človeku/tvári neopisuj osobu, uveď iba "nie je pracovný stroj".

4. PRAVOPIS A NÁZOV:
   - "exactName": čistá značka + model (napr. "Yanmar ViO57-6", "JCB 4CX") alebo iba značka ("Wacker Neuson"), bez všeobecného typu stroja, ak je značka známa.
   - "confidence": "high" (čitateľný OEM štítok alebo jednoznačný model), "medium" (spoľahlivá značka, model orientačný), "low" (prelakovaný stroj bez OEM štítku alebo neistý výrobca/model).
   - Nikdy nepoužívaj nesprávny tvar „traktorbagor“ – vždy „traktor bager“.

5. HRAČKY ZNAČKY LEGO ("isToyOrModel": true a značka je LEGO):
   - Ak rozpoznáš stavebnicu LEGO (napr. LEGO City, LEGO Technic, LEGO Duplo, LEGO Creator), doplň:
     * "legoSeries": názov série/sady bez slova „LEGO“ (napr. "City", "Technic", "Duplo", "Creator"),
     * "legoSetNumber": presné číslo setu (napr. "60420"), IBA ak je spoľahlivo rozpoznateľné; ak si nie si istý, vráť null (NEHÁDAJ!),
     * "legoReleaseYear": rok uvedenia sady na trh ako celé číslo (napr. 2026), IBA ak je spoľahlivo určiteľný (napr. séria a dizajn jasne zodpovedajú sade ako City 2026); ak si rokom nie si istý, vráť null (NEHÁDAJ!),
     * "legoSearchQuery": krátke anglické kľúčové slová pre vyhľadávanie v LEGO katalógu Rebrickable (napr. "yellow construction excavator", "dump truck", "cement mixer", "bulldozer"), BEZ slova "LEGO" a bez názvu série.
   - Ak stroj NIE JE hračka značky LEGO, nastav "legoSeries": null, "legoSetNumber": null, "legoReleaseYear": null, "legoSearchQuery": null.

Vráť ČISTÝ JSON podľa schémy.`;
}

const STEP1_VISION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    visualNotes: {
      type: 'STRING',
      description:
        'Stručný technický popis čitateľných nápisov/štítkov, hlavnej viditeľnej farby, tvaru kabíny, kapoty, vetracích mriežok, protizávažia, ramena, podvozku, pracovného náradia a mierky/prostredia.',
    },
    isMachine: {
      type: 'BOOLEAN',
      description:
        'true iba ak je na fotke skutočný pracovný stroj alebo jeho fyzická 3D hračka/model; false ak nejde o stroj, ide o obrazovku/2D obrázok alebo nečitateľnú fotku.',
    },
    isToyOrModel: {
      type: 'BOOLEAN',
      description:
        'true ak ide o fyzickú 3D hračku alebo zberateľský model (napr. Bruder, SIKU, LEGO Technic, interiér/koberec/plastové spoje), false pre skutočný stroj.',
    },
    brand: {
      type: 'STRING',
      description:
        'Pôvodný výrobca stroja podľa konštrukcie a štítkov (napr. "Yanmar", "Wacker Neuson", "Kubota", "Takeuchi", "JCB", "Caterpillar", "Komatsu", "Volvo", "Zetor", "Tatra", pri LEGO hračke "LEGO"). NIKDY nie požičovňa (LOXAM, RAMIRENT, BOELS). Ak nerozpoznateľný, "".',
    },
    model: {
      type: 'STRING',
      description:
        'Presné modelové označenie stroja (napr. "ViO57-6", "EZ50", "4CX", "PC138US", "TB216"), ak je spoľahlivo rozpoznateľné; inak "".',
    },
    exactName: {
      type: 'STRING',
      description:
        'Čistá značka a model stroja (napr. "Yanmar ViO57-6", "JCB 4CX"), alebo iba značka ak model nie je istý. Bez všeobecného typu stroja, pokiaľ je značka známa.',
    },
    machineType: {
      type: 'STRING',
      description:
        'Presný slovenský typ stroja (napr. "pásové rýpadlo", "traktor bager", "čelný nakladač", "autodomiešavač", "cestný valec", "smetiarske auto", "poľnohospodársky traktor"). Nikdy nepoužívaj slovo "traktorbagor".',
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
      description:
        'Úroveň istoty určenia pôvodnej značky a modelu: "high", "medium" alebo "low".',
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
  },
  required: [
    'visualNotes',
    'isMachine',
    'isToyOrModel',
    'brand',
    'model',
    'exactName',
    'machineType',
    'confidence',
  ],
};

function buildTaxonomyLinesFromCategories() {
  if (!Array.isArray(CATEGORY_GROUPS) || CATEGORY_GROUPS.length === 0) {
    return `- "stavba": ${FALLBACK_SUBCATEGORY_NAMES.slice(0, 7).join(', ')}`;
  }
  return CATEGORY_GROUPS.map((g, idx) => {
    const subs = (g.subcategories || []).map((s) => `"${s.name}"`).join(', ');
    return `${idx + 1}. "group": "${g.id}" (${g.label}) → povolené "category": ${subs}`;
  }).join('\n');
}

function buildStep2EnrichmentPrompt(step1, rebrickableInfo = null) {
  const taxonomyLines = buildTaxonomyLinesFromCategories();
  let rebrickableSection = '';
  if (rebrickableInfo?.exactMatch) {
    const m = rebrickableInfo.exactMatch;
    rebrickableSection = `
OVERENÝ ZÁZNAM Z OFICIÁLNEHO LEGO KATALÓGU REBRICKABLE (AUTORITATÍVNY ZDROJ — PRIAMY HIT):
${JSON.stringify(
  {
    set_num: m.set_num,
    name: m.name,
    year: m.year,
    theme_name: m.theme_name,
    num_parts: m.num_parts,
  },
  null,
  2
)}
- Použi PRESNE túto hlavnú sériu ("legoSeries": "${m.theme_name || ''}"), číslo setu bez prípony "-1" ("legoSetNumber": "${m.setNumber || ''}") a rok uvedenia ("legoReleaseYear": ${m.year ?? 'null'})!
`;
  } else if (
    Array.isArray(rebrickableInfo?.candidates) &&
    rebrickableInfo.candidates.length > 0
  ) {
    const compactCandidates = rebrickableInfo.candidates.slice(0, 5).map((c) => ({
      set_num: c.set_num,
      name: c.name,
      year: c.year,
      theme_name: c.theme_name,
      num_parts: c.num_parts,
    }));
    rebrickableSection = `
KANDIDÁTI Z OFICIÁLNEHO LEGO KATALÓGU REBRICKABLE (VYHĽADANÍ PODĽA "${rebrickableInfo.query || ''}"):
${JSON.stringify(compactCandidates, null, 2)}
- Porovnaj "visualNotes" z Kroku 1 s týmito kandidátmi z Rebrickable.
- Ak niektorý kandidát JEDNOZNAČNE sedí na typ stroja, farbu a sériu z "visualNotes", použi PRESNE jeho "theme_name" ako "legoSeries", jeho "set_num" bez "-1" ako "legoSetNumber" a jeho "year" ako "legoReleaseYear".
- Ak ŽIADNY z kandidátov jednoznačne nesedí, NEHÁDAJ — nastav "legoSetNumber": null a "legoReleaseYear": null (ponechaj iba "legoSeries", ak je istá).
`;
  }

  return `Si milý a presný sprievodca pracovnými strojmi pre 3-ročné dieťa a odborník na taxonómiu aplikácie Garáž strojov.
Na základe výsledku vizuálnej identifikácie z Kroku 1 zaraď stroj do presnej 2-úrovňovej kategórie a priprav slovenské texty, zaujímavosť a 3 porovnávacie štatistiky.

VÝSLEDOK KROKU 1 (VIZUÁLNA IDENTIFIKÁCIA — ZÁVÄZNÝ PODKLAD):
${JSON.stringify(step1, null, 2)}
${rebrickableSection}
ZÁVÄZNÁ 2-ÚROVŇOVÁ TAXONÓMIA (src/categories.js — 4 skupiny → 20 podkategórií):
${taxonomyLines}

PRÍSNE PRAVIDLÁ KATEGORIZÁCIE A TEXTOV:
1. ZACHOVAJ IDENTIFIKÁCIU Z KROKU 1:
   - Ponechaj "status": "ok", "isMachine": true, "isToyOrModel": ${Boolean(step1.isToyOrModel)}, "confidence": "${step1.confidence || 'low'}".
   - Ponechaj "brand", "model", "name" a "exactName" z Kroku 1 (čistá značka + model, bez typu stroja; NIKDY názov požičovne Loxam/Boels/Ramirent ako značku, ak Krok 1 určil pôvodného výrobcu).
   - "visualClues": rozdeľ technický popis z "visualNotes" prehľadne do 4 polí ("markingsAndLogos", "colorSchemeAndDesign", "chassisAndWorkPart", "environmentAndScale").
2. HRANIČNÉ PRAVIDLÁ TAXONÓMIE:
   - TRAKTOR BAGER (predná nakladacia lopata + zadné podkopové rameno, napr. JCB 3CX/4CX, CAT 428) → VŽDY "group": "stavba", "category": "Bagre" (NIKDY "Traktory" ani "Nakladače"). Nikdy nepíš „traktorbagor“, vždy „traktor bager“.
   - NÁKLADNÉ AUTÁ SA RADIA PODĽA PRACOVNEJ NADSTAVBY:
     * miešací bubon / betónpumpa → "stavba" / "Miešačky a betón"
     * valcová cisterna → "nakladiaky" / "Cisterny"
     * lisovacia nadstavba na odpad → "mesto-zima" / "Smetiari"
     * snežná radlica / sypač → "mesto-zima" / "Snežné pluhy a sypače"
     * zametacie kefy / kropenie → "mesto-zima" / "Zametacie a čistiace autá"
3. DETSKÉ TEXTY A ZAUJÍMAVOSŤ (SLOVENČINA):
   - "shortDescription": 1 veselá, výstižná slovenská veta pre 3-ročné dieťa s presným typom stroja a jeho prácou.
   - "detailedDescription": pri skutočnom stroji 2–3 pútavé vety o častiach stroja, jeho práci a 1 milú zaujímavosť pre malého fanúšika strojov; pri presnej replike hračky 1–2 vety o skutočnej predlohe; pri bežnej hračke "".
   - "colorName" a "colorHex": hlavná viditeľná farba stroja z "visualNotes" (platný 6-miestny HEX s #, napr. "#DC2626", "#FFB800").
   - "detectedObjectLabel": krátky slovenský názov typu stroja z "machineType".
   - "retryHint": "".
4. HRAČKY ("isToyOrModel": true) A LEGO SADY:
   - Nastav "categoryEmoji": "🧸", prípadne "toyManufacturer" / "isExactReplica" / "originalMachineName" / "toyDimensions" z "visualNotes", a VŽDY prázdne "chassis": "", "weight": "", "capacityOrReach": "", "stats": [].
   - Pri LEGO hračke použi overené údaje z Rebrickable katalógu (ak sa našla jednoznačná zhoda), inak prenes z Kroku 1 polia "legoSeries", "legoSetNumber", "legoReleaseYear" bez vymýšľania chýbajúcich hodnôt a doplň formátovaný reťazec "legoInfo" (napr. "City 60420 (2024)", "City 2026" alebo "City"). Pre stroje a hračky, ktoré NIE sú LEGO, nastav všetky 4 polia ("legoSeries", "legoSetNumber", "legoReleaseYear", "legoInfo") na null.
5. SKUTOČNÝ STROJ ("isToyOrModel": false) — PRESNE 3 POROVNÁVACIE ŠTATISTIKY ("stats"):
   - Prázdne hračkárske polia ("isExactReplica": false, "originalMachineName": "", "toyManufacturer": "", "toyDimensions": "") a LEGO polia na null ("legoSeries": null, "legoSetNumber": null, "legoReleaseYear": null, "legoInfo": null).
   - "chassis", "weight", "capacityOrReach": reálne odhadnuté údaje podľa typu a veľkosti stroja.
   - "stats": pole PRESNE 3 objektov v poradí:
     1. {"label": "Výkon motora", "value": "<napr. 55 HP>", "stars": <1..5>}
     2. {"label": "Hmotnosť", "value": "<napr. 5,5 t>", "stars": <1..5>}
     3. Špecifický atribút pre podkategóriu:
        Bagre→"Objem lyžice" (m³), Nakladače→"Nosnosť nakladača" (t), Buldozéry→"Šírka radlice" (m), Žeriavy a plošiny→"Nosnosť / Dosah" (m/t), Miešačky a betón→"Objem bubna" (m³), Valce a cestári→"Šírka valca" (m), Špeciálne stroje→"Pracovný dosah" (m/t), Sklápače→"Nosnosť korby" (t), Kamióny a valníky→"Nosnosť nákladu" (t), Cisterny→"Objem nádrže" (tis. l), Odťahovky a prepravníky→"Nosnosť plošiny" (t), Vysokozdvižné vozíky→"Nosnosť vidiel" (t), Traktory→"Ťažná sila" (t), Kombajny a zberače→"Šírka lišty" (m), Lesné stroje→"Dosah ramena" (m), Kosačky a záhrada→"Šírka záberu" (m), Smetiari→"Objem nadstavby" (m³), Zametacie a čistiace autá→"Objem zásobníka" (m³), Snežné pluhy a sypače→"Šírka radlice" (m), Ratraky a horské stroje→"Šírka radlice" (m).
   - "stars" (1..5 v rámci podkategórie): 1=mini, 2=malý, 3=stredný, 4=veľký, 5=gigant.

Vráť ČISTÝ JSON objekt v slovenčine podľa schémy.`;
}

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

  // Enforce daily limit (100 requests/day on Tier 1 unless ipistej@gmail.com)
  if (!isUnlimited && currentCount >= DAILY_LIMIT) {
    return res.status(429).json({
      error: `Vyčerpal si denný limit ${DAILY_LIMIT} AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.`,
      remaining: 0,
      limit: DAILY_LIMIT,
      unlimited: false,
    });
  }

  // 4. Parse request body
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
  const cropImageBase64 =
    typeof body?.cropImageBase64 === 'string' ? body.cropImageBase64.trim() : '';
  const cropMimeType =
    (typeof body?.cropMimeType === 'string' && body.cropMimeType.trim()) ||
    'image/jpeg';

  if (!imageBase64) {
    return res.status(400).json({ error: 'Chýba obrázok stroja (imageBase64).' });
  }

  const hasFocusCrop = Boolean(cropImageBase64);
  const mainImageKb = estimateBase64Kb(imageBase64);
  const cropImageKb = hasFocusCrop ? estimateBase64Kb(cropImageBase64) : null;
  const totalImageKb = Number((mainImageKb + (cropImageKb || 0)).toFixed(1));
  const inputImages = {
    focusCropUsed: hasFocusCrop,
    mainImageKb,
    cropImageKb,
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
  let step1Normalized = null;
  let rebrickableSummary = null;
  const diagnosticNotes = [
    hasFocusCrop
      ? `Focus Crop: áno (hlavný: ${mainImageKb} KB, výrez: ${cropImageKb} KB, spolu: ${totalImageKb} KB)`
      : `Focus Crop: nie (hlavný: ${mainImageKb} KB)`,
  ];

  const buildGeminiRequestBody = ({
    promptText,
    responseSchema,
    includeImage = true,
    includeTemperature = true,
    includeResponseSchema = true,
    thinkingLevel = null,
  } = {}) => {
    const generationConfig = {
      ...(includeTemperature ? { temperature: 0.1 } : {}),
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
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

    let currentOpts = { includeTemperature, includeResponseSchema, thinkingLevel };
    let res = await runFetch(currentOpts);

    // If a Gemini 4 model rejects sampling, thinkingConfig, or responseSchema/nullable params with HTTP 400,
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
      const canStripThinking = rejectsThinking && Boolean(currentOpts.thinkingLevel);
      const canStripTemp = rejectsTemp && currentOpts.includeTemperature;
      const canStripSchema = rejectsSchema && currentOpts.includeResponseSchema;

      if (canStripThinking || canStripTemp || canStripSchema) {
        currentOpts = {
          includeTemperature: canStripTemp ? false : currentOpts.includeTemperature,
          includeResponseSchema: canStripSchema ? false : currentOpts.includeResponseSchema,
          thinkingLevel: canStripThinking ? null : currentOpts.thinkingLevel,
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

  const extractParsedResult = (geminiJson, modelId) => {
    if (!geminiJson || typeof geminiJson !== 'object') {
      throw new Error(`Model ${modelId} vrátil neplatnú JSON odpoveď.`);
    }
    if (geminiJson?.promptFeedback?.blockReason) {
      throw new Error(
        `Model ${modelId} zablokoval požiadavku (${geminiJson.promptFeedback.blockReason}).`
      );
    }
    const candidate = geminiJson?.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts)
      ? candidate.content.parts
      : [];
    const nonThoughtTexts = parts
      .filter((p) => typeof p?.text === 'string' && !p.thought && p.text.trim())
      .map((p) => p.text.trim());

    if (nonThoughtTexts.length === 0) {
      const reason = candidate?.finishReason || 'NO_CONTENT';
      throw new Error(`Model ${modelId} nevrátil text odpovede (${reason}).`);
    }

    // Try joined non-thought parts first, then individual parts (last-to-first) for thinking/preamble outputs
    let lastParseErr = null;
    try {
      return parseJsonSafely(nonThoughtTexts.join('\n'));
    } catch (err) {
      lastParseErr = err;
    }
    for (let i = nonThoughtTexts.length - 1; i >= 0; i -= 1) {
      try {
        return parseJsonSafely(nonThoughtTexts[i]);
      } catch (err) {
        lastParseErr = err;
      }
    }
    throw lastParseErr || new Error(`Model ${modelId} nevrátil platný JSON objekt.`);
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
    timeoutMs,
  }) => {
    const t0 = performance.now();
    let stepParsed = null;
    let stepModel = SERVER_MODEL_CHAIN[0];
    let fatalErrorResponse = null;

    outerStepLoop: for (let i = 0; i < SERVER_MODEL_CHAIN.length; i++) {
      const modelId = SERVER_MODEL_CHAIN[i];
      const maxAttempts = i === 0 ? 2 : 1;
      const resolvedThinkingLevel =
        modelId === 'gemini-4-neon' ? thinkingLevel : null;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const { res: geminiRes, preReadError } = await invokeGeminiModelOnce(
            modelId,
            {
              promptText,
              responseSchema,
              includeImage,
              includeTemperature: true,
              thinkingLevel: resolvedThinkingLevel,
              timeoutMs,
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
          stepParsed = extractParsedResult(geminiJson, modelId);
          stepModel = modelId;
          break outerStepLoop;
        } catch (err) {
          lastApiErr = err;
          console.error(
            `[identify] ${stepLabel} model ${modelId} threw error (attempt ${attempt}/${maxAttempts}): ${
              err?.message || err
            }`
          );
          if (attempt < maxAttempts) {
            if (retryDelayMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
            }
            continue;
          }
          diagnosticNotes.push(
            `${stepLabel} (${modelId}): ${err?.message || 'sieťová chyba / timeout'}`
          );
        }
      }
    }

    const durationMs = Math.max(0, Math.round(performance.now() - t0));
    return { parsed: stepParsed, modelUsed: stepModel, durationMs, fatalErrorResponse };
  };

  // STEP 1: Focused visual identification WITH image(s) (gemini-4-neon, thinkingLevel: 'low', temperature: 0.1)
  const step1Run = await runGeminiStep({
    stepLabel: 'Krok 1 (vízia)',
    promptText: buildStep1VisionPrompt({ hasFocusCrop }),
    responseSchema: STEP1_VISION_SCHEMA,
    includeImage: true,
    thinkingLevel: 'low',
    timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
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
      });
    }
    return res.status(502).json({
      error: lastApiErr?.message || 'Nepodarilo sa spracovať odpoveď z Gemini API.',
    });
  }

  usedModel = step1Run.modelUsed;
  const s1Raw = step1Run.parsed;
  const s1IsMachine = Boolean(s1Raw.isMachine);
  const s1Brand = fixTraktorBagerSpelling(String(s1Raw.brand || '').trim());
  const s1Model = fixTraktorBagerSpelling(String(s1Raw.model || '').trim());
  const s1Combined =
    s1Brand && s1Model
      ? s1Model.toLowerCase().startsWith(s1Brand.toLowerCase())
        ? s1Model
        : `${s1Brand} ${s1Model}`
      : s1Brand || s1Model;
  const s1ExactName = fixTraktorBagerSpelling(
    String(s1Raw.exactName || s1Combined || '').trim()
  );
  const s1MachineType = fixTraktorBagerSpelling(
    String(s1Raw.machineType || '').trim()
  );
  const s1VisualNotes = fixTraktorBagerSpelling(
    String(s1Raw.visualNotes || '').trim()
  );
  const s1Confidence = normalizeConfidenceLevel(
    s1Raw.confidence,
    s1IsMachine ? 'ok' : 'not_a_machine'
  );

  const s1IsToy = s1IsMachine ? Boolean(s1Raw.isToyOrModel) : false;
  const s1Lego = normalizeLegoMetadata(
    {
      brand: s1Brand,
      exactName: s1ExactName,
      name: s1ExactName,
      legoSeries: s1Raw.legoSeries,
      legoSetNumber: s1Raw.legoSetNumber,
      legoReleaseYear: s1Raw.legoReleaseYear,
    },
    { isToyOrModel: s1IsToy }
  );

  const s1LegoSearchQuery =
    s1IsToy && typeof s1Raw.legoSearchQuery === 'string' && s1Raw.legoSearchQuery.trim()
      ? s1Raw.legoSearchQuery
          .trim()
          .replace(/\blego\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim() || null
      : null;

  step1Normalized = {
    isMachine: s1IsMachine,
    isToyOrModel: s1IsToy,
    brand: s1IsMachine ? s1Brand : '',
    model: s1IsMachine ? s1Model : '',
    exactName: s1IsMachine ? s1ExactName : '',
    machineType: s1IsMachine ? s1MachineType : '',
    confidence: s1Confidence,
    visualNotes: s1VisualNotes,
    legoSeries: s1Lego.legoSeries,
    legoSetNumber: s1Lego.legoSetNumber,
    legoReleaseYear: s1Lego.legoReleaseYear,
    legoSearchQuery: isStep1LegoToy({
      isMachine: s1IsMachine,
      isToyOrModel: s1IsToy,
      brand: s1Brand,
      exactName: s1ExactName,
      visualNotes: s1VisualNotes,
    })
      ? s1LegoSearchQuery
      : null,
  };

  if (!step1Normalized.isMachine) {
    // Early exit: Step 2 is skipped completely when Step 1 determines this is not a working machine.
    step2Ms = 0;
    parsedResult = {
      visualClues: {
        markingsAndLogos: '',
        colorSchemeAndDesign: '',
        chassisAndWorkPart: '',
        environmentAndScale:
          step1Normalized.visualNotes || 'Na fotke nebol rozpoznaný pracovný stroj.',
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
    // STEP 1b: Rebrickable REST API v3 catalog verification (ONLY for LEGO toys!)
    let rebrickableResult = null;
    if (isStep1LegoToy(step1Normalized)) {
      const rebrickableApiKey = sanitizeRebrickableApiKey(
        process.env.REBRICKABLE_API_KEY
      );
      const rebrickableTimeout = Number(
        process.env.REBRICKABLE_TIMEOUT_MS ?? REBRICKABLE_TIMEOUT_MS
      );
      rebrickableResult = await lookupRebrickableCatalog(
        step1Normalized,
        rebrickableApiKey,
        rebrickableTimeout
      );
      rebrickableMs = rebrickableResult.durationMs || 0;
    }

    // STEP 2: Pure text-only categorization, kid-friendly copy & 3 normalized stats (NO image)
    const step2Run = await runGeminiStep({
      stepLabel: 'Krok 2 (kategorizácia a texty)',
      promptText: buildStep2EnrichmentPrompt(step1Normalized, rebrickableResult),
      responseSchema: RESPONSE_SCHEMA,
      includeImage: false,
      thinkingLevel: 'low',
      timeoutMs: STEP2_REQUEST_TIMEOUT_MS,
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
        });
      }
      return res.status(502).json({
        error:
          lastApiErr?.message ||
          'Nepodarilo sa dokončiť kategorizáciu stroja (Krok 2) v Gemini API.',
      });
    }

    const s2 = step2Run.parsed;
    const anchoredBrand = step1Normalized.brand || String(s2.brand || '').trim();
    const anchoredModel = step1Normalized.model || String(s2.model || '').trim();
    const anchoredName =
      step1Normalized.exactName ||
      String(s2.exactName || s2.name || '').trim() ||
      [anchoredBrand, anchoredModel].filter(Boolean).join(' ');

    const s2Clues =
      s2.visualClues && typeof s2.visualClues === 'object'
        ? s2.visualClues
        : {
            markingsAndLogos: '',
            colorSchemeAndDesign: step1Normalized.visualNotes,
            chassisAndWorkPart: step1Normalized.machineType,
            environmentAndScale: step1Normalized.isToyOrModel
              ? 'Hračka / model'
              : 'Reálny exteriér',
          };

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
      rebrickableSummary = {
        called: Boolean(rebrickableResult.called),
        status: verifiedCatalogMatch
          ? 'matched'
          : rebrickableResult.status || 'no_match',
        method: rebrickableResult.method || null,
        query: rebrickableResult.query || null,
        durationMs: rebrickableMs,
        candidateCount: Array.isArray(rebrickableResult.candidates)
          ? rebrickableResult.candidates.length
          : 0,
        matchedSet: verifiedCatalogMatch
          ? {
              set_num: verifiedCatalogMatch.set_num,
              setNumber: verifiedCatalogMatch.setNumber,
              name: verifiedCatalogMatch.name,
              year: verifiedCatalogMatch.year,
              theme_name: verifiedCatalogMatch.theme_name,
              num_parts: verifiedCatalogMatch.num_parts,
            }
          : null,
        ...(rebrickableResult.error ? { error: rebrickableResult.error } : {}),
      };

      if (verifiedCatalogMatch) {
        diagnosticNotes.push(
          `Rebrickable katalóg: zhoda ${verifiedCatalogMatch.set_num}${
            verifiedCatalogMatch.theme_name
              ? ` (${verifiedCatalogMatch.theme_name}${
                  verifiedCatalogMatch.year ? ` ${verifiedCatalogMatch.year}` : ''
                })`
              : ''
          } (${rebrickableMs} ms)`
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

  // 6. Increment daily counter in Firestore REST API by +1 ONCE per user request (both steps = 1 credit)
  let remaining = null;
  if (!isUnlimited && firestoreAuth) {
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
    const subMeta = getSubcategoryMeta(guarded.category);

    parsedResult.group = guarded.group;
    parsedResult.category = guarded.category;

    const isToy = Boolean(guarded.isToyOrModel);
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
        String(parsedResult.categoryEmoji || '').trim() || subMeta.emoji || '🚜';
      parsedResult.stats = normalizeMachineStats(parsedResult.stats, {
        isToy: false,
        category: guarded.category,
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
  }

  const finalConfidence = normalizeConfidenceLevel(
    parsedResult?.confidence,
    parsedResult?.status
  );
  const visualCluesText = formatVisualCluesText(parsedResult?.visualClues);

  return res.status(200).json({
    result: parsedResult,
    modelUsed: usedModel,
    usedModel,
    escalated,
    confidence: finalConfidence,
    visualClues: visualCluesText,
    inputImages,
    ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
    pipeline: {
      twoStep: true,
      step1Ms,
      rebrickableMs,
      step2Ms,
      totalMs: step1Ms + rebrickableMs + step2Ms,
      step1: step1Normalized,
      rebrickable: rebrickableSummary,
      inputImages,
    },
    unlimited: isUnlimited,
    remaining,
    limit: DAILY_LIMIT,
  });
}
