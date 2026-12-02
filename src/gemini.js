import { auth } from './firebase.js';
import {
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  normalizeTaxonomyPair,
  getSubcategoryMeta,
  normalizeSlovakKey,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  normalizeMachineStats,
} from './categories.js';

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

const SCHEMA_GROUP_ENUM = GROUP_IDS.map((v) => String(v || '').trim()).filter(Boolean);
const SCHEMA_CATEGORY_ENUM = ALL_SUBCATEGORY_NAMES.map((v) => String(v || '').trim()).filter(Boolean);

export function buildMachineVisionPrompt() {
  return `Si špičkový znalec stavebných, nákladných, skladových, poľnohospodárskych, lesných, mestských, komunálnych a zimných pracovných strojov, ako aj ich hračiek a zberateľských makiet (napr. Bruder, SIKU, LEGO Technic, Dickie Toys, Lena, Wader, Majorette), a zároveň milý sprievodca pre 3-ročné dieťa.
Dôkladne preskúmaj priloženú fotografiu (tvar karosérie, materiál – plast/kov/drevo vs. reálny stroj v exteriéri, typ podvozku, kolesá/pásy, rameno/lyžicu/bubon/výložník/radlicu/valec/kefy/vidly, farbu laku, logá výrobcu stroja aj výrobcu hračky, mierku a typové štítky).

DVOJÚROVŇOVÁ STROMOVÁ TAXONÓMIA STROJOV (4 skupiny → 20 podkategórií):
1. "group": "stavba" (Stavba) → povolené "category":
   - "Bagre" (pásové a kolesové rýpadlá, minibagre, traktor bagre)
   - "Nakladače" (čelné nakladače, šmykom riadené nakladače, teleskopické manipulátory)
   - "Buldozéry" (pásové buldozéry a hŕňače s radlicou)
   - "Žeriavy a plošiny" (autožeriavy, vežové žeriavy, montážne a zdvíhacie plošiny)
   - "Miešačky a betón" (autodomiešavače, betónpumpy, miešačky betónu)
   - "Valce a cestári" (cestné valce, asfaltové finišery, cestné frézy, grejdre)
   - "Špeciálne stroje" (vrtné a pilótovacie súpravy, drviče, koľajové, letiskové, hasičské či iné netypické pracovné stroje)
2. "group": "nakladiaky" (Nákladiaky) → povolené "category":
   - "Sklápače" (stavebné sklápače, vyklápače, kĺbové dampery)
   - "Kamióny a valníky" (ťahače s návesom, plachtové a skriňové kamióny, valníky, kontajnerové nosiče)
   - "Cisterny" (palivové, potravinárske, vodné a silocisterny)
   - "Odťahovky a prepravníky" (odťahové vozidlá, autoprepravníky, podvalníky na prepravu strojov)
   - "Vysokozdvižné vozíky" (skladové a terénne vysokozdvižné vozíky, retraky, paletové vozíky)
3. "group": "pole-les" (Pole a les) → povolené "category":
   - "Traktory" (poľnohospodárske traktory s vlečkou, pluhom či bránami)
   - "Kombajny a zberače" (obilné kombajny, silážne rezačky, zberače úrody, lisy na balíky)
   - "Lesné stroje" (harvestery, vyvážačky dreva, lesné kolesové traktory LKT)
   - "Kosačky a záhrada" (záhradné traktory, ridery, komunálne a parkové kosačky, malotraktory)
4. "group": "mesto-zima" (Mesto a zima) → povolené "category":
   - "Smetiari" (smetiarske a zberové vozidlá na odpad)
   - "Zametacie a čistiace autá" (mestské zametacie vozidlá, polievacie a kanalizačné autá)
   - "Snežné pluhy a sypače" (zimné cestárske autá s radlicou a posypom, snežné frézy)
   - "Ratraky a horské stroje" (pásové ratraky na úpravu zjazdoviek a horské snežné pracovné stroje)

Pravidlá klasifikácie ("status", "group", "category", "isToyOrModel" a "confidence"):
0. KONTROLA AUTENTICITY FOTKY (ZÁKAZ OBRAZOVIEK A 2D OBRÁZKOV — NAJVYŠŠIA PRIORITA!):
   - Dôkladne skontroluj, či nejde o FOTKU OBRAZOVKY (TV, monitor, notebook, tablet, mobil — mriežka pixelov, moiré efekt, odlesk displeja, rám obrazovky, YouTube/video lišta, tlačidlo play, titulky, logo TV alebo rozhranie aplikácie) ALEBO o ODFOTENÝ 2D OBRÁZOK (tlačená fotografia, plagát na stene, stránka knihy, ilustrácia/kresba, krabica/obal od hračky — viditeľný okraj papiera, lesk fotopapiera, prehnutie, štruktúra tlače, plochá 2D perspektíva, reklamný text alebo grafika).
   - Ak ide o obrazovku, tlačenú fotku, plagát, knihu, krabicu alebo kresbu → VŽDY vráť "status": "screen_or_picture", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [], nízku "confidence" (pod 0.3) a do "retryHint" napíš krátku hravú 1–2 vetnú hlášku v slovenčine pre 3-ročné dieťa (napr. že stroj na plagáte alebo v televízore nevie naštartovať, nech odfotíme skutočný stroj vonku alebo jeho hračku).
   - DÔLEŽITÉ ODLÍŠENIE: Fyzická 3D hračka alebo model pracovného stroja (položený na koberci, stole, podlahe či v piesku) JE POVOLENÝ ("status": "ok", "isToyOrModel": true). Zamietaj iba ploché 2D obrázky, obaly/krabice, knihy, kresby a displeje!
1. SKUTOČNÝ PRACOVNÝ ALEBO ÚŽITKOVÝ STROJ → nastav "status": "ok", "isMachine": true, "isToyOrModel": false, "isExactReplica": false, realistickú "confidence" od 0.0 do 1.0, vyber presne jednu zo 4 skupín "group" a presne jednu z 20 podkategórií "category" vyššie (pre netypické pracovné stroje použi "group": "stavba" a "category": "Špeciálne stroje") a vyplň štandardné polia ("originalMachineName": "", "toyManufacturer": "", "toyDimensions": "") aj pole "stats" s presne 3 porovnávacími atribútmi.
2. FYZICKÁ 3D MAKETA ALEBO HRAČKA PRACOVNÉHO STROJA (napr. Bruder bager, SIKU traktor, LEGO Technic žeriav, plastový sklápač na piesok, kovový model domiešavača):
   - Nastav "status": "ok", "isMachine": true, "isToyOrModel": true.
   - Nastav "group" a "category" presne podľa typu pracovného stroja z 20 podkategórií vyššie (napr. hračkársky bager → "group": "stavba", "category": "Bagre"; hračkársky traktor → "group": "pole-les", "category": "Traktory").
   - Nastav "categoryEmoji": "🧸".
   - Nastav "toyManufacturer": výrobca hračky/makety (napr. "Bruder", "SIKU", "LEGO Technic", "Dickie Toys", "Lena", "Wader", "Majorette"), ak je viditeľný alebo spoľahlivo rozpoznateľný; inak "".
   - Nastav "toyDimensions": rozmery (a prípadne mierku) hračky, napr. "1:16 • 41 × 17 × 25 cm", IBA vtedy, ak konkrétny model hračky spoľahlivo poznáš; inak "" (NEVYMÝŠĽAJ odhady!).
   - Ak ide o PRESNÚ REPLIKU / LICENCOVANÚ MAKETU skutočného stroja (napr. Bruder JCB 3CX, SIKU Claas Xerion, LEGO Volvo L350F):
     * Nastav "isExactReplica": true, "originalMachineName": značka a model skutočného stroja (napr. "JCB 3CX"), "exactName": značka a model (napr. "Bruder JCB 3CX" alebo "JCB 3CX"), "shortDescription": 1 výstižná veta o hračke, "detailedDescription": 1–2 zaujímavé vety o skutočnej predlohe.
   - Ak ide o OSTATNÚ / BEŽNÚ HRAČKU stroja:
     * Nastav "isExactReplica": false, "originalMachineName": "", "exactName": čistý krátky typ hračky (napr. "Traktor bager", "Plastový sklápač"), "shortDescription": 1 jednoduchá veta, "detailedDescription": "".
   - Pri všetkých hračkách ("isToyOrModel": true) nechaj "chassis": "", "weight": "", "capacityOrReach": "" a "stats": [].
3. Ak je fotka príliš rozmazaná, príliš tmavá alebo je objekt príliš ďaleko na spoľahlivé rozpoznanie → nastav "status": "blurry", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [], nízku "confidence" (pod 0.45) a do "retryHint" napíš krátku veselú 1–2 vetnú hlášku pre 3-ročné dieťa.
4. Ak na fotke NIE JE pracovný stroj ani hračka pracovného stroja (napr. bežné osobné auto, SUV, dodávka bez pracovnej nadstavby, zviera, nábytok, stena, jedlo, plyšák, bábika) → nastav "status": "not_a_machine", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [], nízku "confidence" a do "retryHint" napíš hravú 1–2 vetnú hlášku pre 3-ročné dieťa (že hľadáme bager, traktor, žeriav alebo nákladiak).
5. OCHRANA SÚKROMIA: ak je na fotke človek alebo tvár (a nejde o pracovný stroj), VŽDY vráť "status": "not_a_machine", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [], prázdny "detectedObjectLabel": "" a neutrálny hravý "retryHint" BEZ akéhokoľvek opisovania osoby či tváre!
6. PRAVOPISNÉ PRAVIDLO: Nikdy nepoužívaj nesprávny tvar „traktorbagor“ (ani jeho skloňovanie). Pre tento typ stroja vždy používaj výhradne správny slovenský tvar „traktor bager“ (v množnom čísle „traktor bagre“).

POROVNÁVACIE ATRIBÚTY ("stats") — IBA PRE SKUTOČNÉ STROJE ("isToyOrModel": false a "status": "ok"):
- Vráť pole "stats" s PRESNE 3 objektmi v tomto poradí:
  1. {"label": "Výkon motora", "value": "<odhad v HP, napr. 110 HP>", "stars": <1..5>}
  2. {"label": "Hmotnosť", "value": "<odhad v tonách so slovenskou desatinnou čiarkou, napr. 8,5 t>", "stars": <1..5>}
  3. Špecifický atribút práce presne podľa zvolenej podkategórie "category" s reálnou odhadnutou hodnotou a jednotkou:
     - Bagre → "Objem lyžice" (v m³, napr. "0,3 m³")
     - Nakladače → "Nosnosť nakladača" (v t, napr. "4,5 t")
     - Buldozéry → "Šírka radlice" (v m, napr. "3,6 m")
     - Žeriavy a plošiny → "Nosnosť / Dosah" (v m alebo t, napr. "35 m" alebo "40 t")
     - Miešačky a betón → "Objem bubna" (v m³, napr. "8 m³")
     - Valce a cestári → "Šírka valca" (v m, napr. "2,1 m")
     - Špeciálne stroje → "Pracovný dosah" (v m alebo t, napr. "15 m")
     - Sklápače → "Nosnosť korby" (v t, napr. "15 t")
     - Kamióny a valníky → "Nosnosť nákladu" (v t, napr. "24 t")
     - Cisterny → "Objem nádrže" (v tis. l, napr. "18 tis. l")
     - Odťahovky a prepravníky → "Nosnosť plošiny" (v t, napr. "12 t")
     - Vysokozdvižné vozíky → "Nosnosť vidiel" (v t, napr. "3 t")
     - Traktory → "Ťažná sila" (v t, napr. "12 t")
     - Kombajny a zberače → "Šírka lišty" (v m, napr. "7,5 m")
     - Lesné stroje → "Dosah ramena" (v m, napr. "10 m")
     - Kosačky a záhrada → "Šírka záberu" (v m, napr. "1,2 m")
     - Smetiari → "Objem nadstavby" (v m³, napr. "20 m³")
     - Zametacie a čistiace autá → "Objem zásobníka" (v m³, napr. "5 m³")
     - Snežné pluhy a sypače → "Šírka radlice" (v m, napr. "3,2 m")
     - Ratraky a horské stroje → "Šírka radlice" (v m, napr. "4,5 m")
- STUPNICA HVIEZDIČIEK ("stars", celé číslo 1 až 5 v rámci danej podkategórie):
  * 1 = mini (najmenšie / kompaktné stroje v podkategórii, napr. minibager 1–3 t)
  * 2 = malý (menšie stroje, napr. menší kolesový bager / malotraktor)
  * 3 = stredný (bežná stredná trieda, napr. JCB 3CX/4CX, štandardný 20 t bager alebo bežný sklápač)
  * 4 = veľký (výkonné veľké stroje, napr. 30–40 t pásové rýpadlo, veľký ťahač alebo silný traktor 250+ HP)
  * 5 = gigant (ťažké / najväčšie stroje v podkategórii, napr. lomový gigant, ťažký buldozér či najväčší kombajn)
- Pre hračky ("isToyOrModel": true) alebo ne-stroje ("status" !== "ok") vráť VŽDY prázdne pole "stats": [].

Vráť ČISTÝ JSON objekt v slovenčine s týmito poľami:
- "status": presne jedna z hodnôt "ok", "blurry", "not_a_machine", "screen_or_picture".
- "confidence": číslo od 0.0 do 1.0 vyjadrujúce mieru istoty rozpoznania.
- "retryHint": krátka, veselá 1–2 vetná hláška v slovenčine pre 3-ročné dieťa (povinná pri "blurry", "not_a_machine", "screen_or_picture" alebo nízkej istote; pri jasnom stroji "").
- "isMachine": boolean (true iba keď "status" === "ok"; inak false).
- "group": pri "status" === "ok" presne jedna z hodnôt "stavba", "nakladiaky", "pole-les", "mesto-zima"; inak null.
- "category": pri "status" === "ok" presne jedna z 20 podkategórií uvedených vyššie; inak null.
- "isToyOrModel": boolean (true ak ide o fyzickú 3D hračku alebo maketu pracovného stroja, false pre skutočný stroj).
- "isExactReplica": boolean (true iba ak ide o hračku/maketu, ktorá je presnou replikou skutočnej značky a modelu stroja; inak false).
- "originalMachineName": značka a model skutočného stroja pri presnej replike (napr. "JCB 3CX"), inak "".
- "toyManufacturer": výrobca hračky/makety, ak je rozpoznateľný; inak "".
- "toyDimensions": mierka a/alebo rozmery hračky, iba ak ich spoľahlivo poznáš; inak "".
- "detectedObjectLabel": krátky slovenský názov objektu na fotke (pri ľuďoch/tvárach nechaj "").
- "categoryEmoji": pri hračkách "🧸", pri skutočných strojoch jedno výstižné emoji (napr. "🚜", "🏗️", "🚛", "❄️").
- "exactName": PRÍSNE PRAVIDLO — musí obsahovať VÝHRADNE značku a model stroja (napr. "JCB 4CX", "Komatsu PC138US", "Caterpillar 320", "Tatra 815"). V tomto poli je ZAKÁZANÉ uvádzať typ alebo kategóriu stroja (žiadne slová ako "Traktor bager", "Pásové rýpadlo", "pásový minibager", "Nákladné auto", "Autodomiešavač" pred alebo za značkou!). Ak nie je známy presný model, uveď IBA značku (napr. "Loxam" alebo "Wacker Neuson"). IBA v prípade, že z fotografie nie je rozpoznateľná ani značka, použi všeobecný slovenský typ stroja (napr. "Traktor bager", "Pásové rýpadlo"). Nikdy nepoužívaj nesprávne slovo „traktorbagor“.
- "colorName": skutočná farba stroja/hračky z fotky po slovensky.
- "colorHex": platný 6-miestny HEX kód hlavnej farby na fotke (napr. "#FFB800", "#DC2626", "#16A34A").
- "shortDescription": 1 výstižná slovenská veta, ktorá obsahuje presný typ stroja a jeho určenie (napr. "Traktor bager s prednou lyžicou a zadným kopacím ramenom." alebo "Pásové rýpadlo pripravené kopať základy na stavbe.").
- "detailedDescription": pri skutočnom stroji 2–3 vety o type stroja, jeho častiach a práci; pri presnej replike 1–2 vety o skutočnej predlohe; pri bežných hračkách "".
- "chassis": typ podvozku pri skutočnom stroji (pri hračkách "").
- "weight": odhadovaná hmotnosť pri skutočnom stroji (pri hračkách "").
- "capacityOrReach": hlavný technický údaj pri skutočnom stroji (pri hračkách "").
- "stats": pole 3 objektov { "label", "value", "stars" } pre skutočný stroj (pre hračky a ne-stroje []).`;
}

export const MACHINE_VISION_PROMPT = buildMachineVisionPrompt();

const VISION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    status: {
      type: 'STRING',
      enum: ['ok', 'blurry', 'not_a_machine', 'screen_or_picture'],
    },
    confidence: { type: 'NUMBER' },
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
    detectedObjectLabel: { type: 'STRING' },
    categoryEmoji: { type: 'STRING' },
    exactName: {
      type: 'STRING',
      description:
        'Výhradne značka a model stroja (napr. "JCB 4CX", "Komatsu PC138US", "Caterpillar 320", "Tatra 815"), alebo iba značka ak model nie je známy (napr. "Wacker Neuson", "Loxam"). ZAKÁZANÉ uvádzať typ stroja (žiadne "Traktor bager", "Pásové rýpadlo", "minibager", "Nákladné auto"), iba ak nie je rozpoznateľná ani značka. Nikdy nepoužívaj tvar "traktorbagor".',
    },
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
    'exactName',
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
const DEFAULT_SCREEN_OR_PICTURE_HINT =
  'Aha, tento stroj je len na obrazovke alebo na obrázku a nevie naštartovať! Poďme odfotiť ozajstný vonku alebo tvoju hračku.';

function normalizeParsedMachine(parsed, modelId, extra = {}) {
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(parsed?.colorHex || '')
    ? parsed.colorHex
    : '#FFB800';

  const rawName = fixTraktorBagerSpelling(
    String(parsed?.exactName || parsed?.name || '').trim()
  );
  const rawGroup = String(parsed?.group || '').trim();
  const rawCategory = String(parsed?.category || '').trim();
  const rawStatus = String(parsed?.status || '').trim().toLowerCase();

  let status;
  if (
    rawStatus === 'ok' ||
    rawStatus === 'blurry' ||
    rawStatus === 'not_a_machine' ||
    rawStatus === 'screen_or_picture'
  ) {
    status = rawStatus;
  } else if (parsed?.isMachine === false) {
    status = 'not_a_machine';
  } else if (rawName && rawCategory) {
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
  const rawCatNorm = normalizeSlovakKey(rawCategory);
  const isToyOrModel =
    isMachine &&
    (Boolean(parsed?.isToyOrModel) ||
      rawCatNorm === 'moje hracky' ||
      rawCatNorm === 'hracky');

  const rawOriginalName = fixTraktorBagerSpelling(
    String(parsed?.originalMachineName || '').trim()
  );
  const isExactReplica = Boolean(isToyOrModel && parsed?.isExactReplica && rawOriginalName);
  const originalMachineName = isExactReplica ? rawOriginalName : '';
  const toyManufacturer = isToyOrModel ? String(parsed?.toyManufacturer || '').trim() : '';
  const toyDimensions = isToyOrModel ? String(parsed?.toyDimensions || '').trim() : '';
  const cleanDetectedLabel = fixTraktorBagerSpelling(
    String(parsed?.detectedObjectLabel || '').trim()
  );
  const cleanShortDesc = fixTraktorBagerSpelling(
    String(parsed?.shortDescription || parsed?.subtitle || '').trim()
  );

  const hintText = [
    rawName,
    rawOriginalName,
    cleanShortDesc,
    cleanDetectedLabel,
  ]
    .filter(Boolean)
    .join(' ');

  const resolvedTaxonomy = isMachine
    ? normalizeTaxonomyPair(rawGroup, rawCategory, hintText)
    : { group: '', category: '', subcategoryIcon: '' };
  const subMeta = isMachine ? getSubcategoryMeta(resolvedTaxonomy.category) : null;

  const cleanEmoji = isToyOrModel
    ? '🧸'
    : String(parsed?.categoryEmoji || '').trim() || subMeta?.emoji || '🚜';

  let retryHint = fixTraktorBagerSpelling(String(parsed?.retryHint || '').trim());
  if (!retryHint) {
    if (status === 'screen_or_picture') {
      retryHint = DEFAULT_SCREEN_OR_PICTURE_HINT;
    } else if (status === 'blurry') {
      retryHint = DEFAULT_BLURRY_HINT;
    } else if (status === 'not_a_machine') {
      retryHint = DEFAULT_NOT_MACHINE_HINT;
    } else if (confidence < 0.45) {
      retryHint = DEFAULT_BLURRY_HINT;
    }
  }

  const rawDetailed = fixTraktorBagerSpelling(
    String(parsed?.detailedDescription || parsed?.funFact || '').trim()
  );

  const cleanedBrandModelName = stripMachineTypePrefixFromName(rawName);
  const cleanedOriginalBrandModel = stripMachineTypePrefixFromName(originalMachineName);

  return {
    mode: 'gemini',
    usedModel: modelId,
    status,
    confidence,
    retryHint,
    isMachine,
    group: isMachine ? resolvedTaxonomy.group : '',
    category: isMachine ? resolvedTaxonomy.category : '',
    subcategoryIcon: isMachine ? resolvedTaxonomy.subcategoryIcon : '',
    isToyOrModel,
    isExactReplica,
    originalMachineName: cleanedOriginalBrandModel,
    toyManufacturer,
    toyDimensions,
    detectedObjectLabel: cleanDetectedLabel,
    categoryEmoji: isMachine ? cleanEmoji : '🚜',
    exactName: isMachine
      ? cleanedBrandModelName ||
        cleanedOriginalBrandModel ||
        cleanDetectedLabel ||
        (isToyOrModel ? 'Hračkársky stroj' : 'Pracovný stroj')
      : '',
    colorName: isMachine ? parsed?.colorName || 'Stavebná žltá' : '',
    colorHex: validHex,
    shortDescription: isMachine ? cleanShortDesc : '',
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
    stats: isMachine
      ? normalizeMachineStats(parsed?.stats, {
          isToy: isToyOrModel,
          category: resolvedTaxonomy.category,
        })
      : [],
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
    group: 'stavba',
    category: 'Špeciálne stroje',
    subcategoryIcon: 'sub-specialne-stroje',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    categoryEmoji: '🚜',
    exactName: '',
    colorName: '',
    colorHex: '#FFB800',
    shortDescription: '',
    detailedDescription: '',
    chassis: '',
    weight: '',
    capacityOrReach: '',
    stats: [],
    errorMessage,
    ...extra,
  };
}

/**
 * Calls the secure Vercel Serverless Function `/api/identify` when the user is signed in
 * via Google and has not set a custom Gemini API key.
 */
async function identifyViaServerEndpoint(user, base64Jpeg, mimeType) {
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
        prompt: buildMachineVisionPrompt(),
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
      { viaServer: true, isNetworkError: true }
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
  fallbackUser = null
) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return buildEmptyErrorResult(
      'api-error',
      'Zariadenie nie je pripojené na internet.',
      { isNetworkError: true }
    );
  }

  const rawCustomKey = getGeminiApiKey();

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
      return identifyViaServerEndpoint(currentUser, base64Jpeg, mimeType);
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

  const promptText = buildMachineVisionPrompt();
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
          responseSchema: VISION_RESPONSE_SCHEMA,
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

  const isOfflineNow =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  const errMsg = String(lastError?.message || '');
  const looksLikeNetworkErr =
    isOfflineNow ||
    lastError instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network request failed/i.test(errMsg);

  return buildEmptyErrorResult(
    'api-error',
    lastError?.message || 'Nepodarilo sa spojiť so službou Gemini Vision API.',
    { isNetworkError: looksLikeNetworkErr }
  );
}
