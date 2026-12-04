import { SignJWT, importPKCS8 } from 'jose';
import { firebaseConfig } from '../src/firebase-config.js';
import {
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  normalizeTaxonomyPair,
  getSubcategoryMeta,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  formatVisualCluesText,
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

// Primary & sole vision model for machine identification: gemini-4-neon
export const PRIMARY_MODEL = 'gemini-4-neon';
const SERVER_MODEL_CHAIN = [PRIMARY_MODEL];
const ESCALATION_MODEL_CHAIN = [];
export const ESCALATION_CONFIDENCE_THRESHOLD = 0.85;
const PRIMARY_RETRY_DELAY_MS = 600;
const GEMINI_REQUEST_TIMEOUT_MS = 50000;
const PRO_ESCALATION_TIMEOUT_MS = 40000;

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

function buildDefaultMachinePrompt() {
  return `Si špičkový znalec stavebných, nákladných, skladových, poľnohospodárskych, lesných, mestských, komunálnych a zimných pracovných strojov, ako aj ich hračiek a zberateľských makiet (napr. Bruder, SIKU, LEGO Technic, Dickie Toys, Lena, Wader, Majorette), a zároveň milý sprievodca pre 3-ročné dieťa.

POSTUPUJ PRÍSNE V DVOCH KROKOCH (VYNÚTENÉ PORADIE UVAŽOVANIA):
KROK 1 — NAJPRV VYPLŇ POLE "visualClues" (úplne prvé pole v JSON, skôr než určíš značku, model, názov alebo kategóriu!):
- "markingsAndLogos": pozorne prečítaj VŠETKY viditeľné nápisy, logá, výrobné štítky a číselné typové kódy na kapote, kabíne, dverách, protizávaží a ramene (napr. "JCB 4CX", "Komatsu PC138US", "Zetor 7745", "CAT 320", "Tatra 815", alebo logo požičovne "Loxam"/"Boels"/"Ramirent", či logo hračky "Bruder", "SIKU", "LEGO"). Ak nie je čitateľný žiadny text, uveď "bez čitateľného nápisu".
- "colorSchemeAndDesign": popíš tvar a konštrukciu kabíny, tvar protizávažia, profil kapoty a farebnú schému. POZOR NA POŽIČOVNE!
- "chassisAndWorkPart": presne popíš podvozok (pásy vs. kolesá, počet náprav, kĺbový rám) a geometriu ramena / HLAVNÚ pracovnú časť alebo nadstavbu (predná nakladacia lopata + zadné podkopové rameno, rýpadlové rameno, miešací bubon na betón, valcová cisterna, lisovacia nadstavba na odpad, predná snežná radlica / posýpač, hákový nakladač, žacia lišta, výložník žeriava, zametacie kefy).
- "environmentAndScale": presne posúď prostredie a mierku — ide o skutočný exteriér (stavba, cesta, pole, reálny asfalt, veľké kolesá voči okoliu), ALEBO o hračku/model (koberec, stôl, polička, detská ruka, interiér, plastové spoje/skrutky/kĺby, liaty plast bez skiel kabíny, obrovské steblá trávy alebo škáry zámkovej dlažby voči kolesám)?

PRAVIDLO „TVAR NAD FARBOU“ (POŽIČOVNE STROJOV):
- Farba stroja môže byť zmenená požičovňou (napr. Loxam = červená, Boels = oranžová, Ramirent = sivá/modrá, Kiloutou = žltá/červená).
- Ak vidíš logo požičovne, farbu úplne ignoruj a urči skutočného výrobcu výhradne podľa konštrukcie kabíny, tvaru protizávažia, geometrie ramena a malých výrobných štítkov.
- Do polí "brand", "name" a "exactName" uveď skutočného výrobcu a model (napr. "Takeuchi TB216", "Kubota KX019-4", "Wacker Neuson EZ17"), NIE názov požičovne (ten uveď iba v krajnom prípade, ak skutočný výrobca vôbec nie je rozpoznateľný).

KROK 2 — AŽ NA ZÁKLADE "visualClues" URČI POLIA "brand", "model", "name", "exactName", PRESNÚ KLASIFIKÁCIU, ÚROVEŇ ISTOTY ("confidence") A 3 ATRIBÚTY ("stats").

DVOJÚROVŇOVÁ STROMOVÁ TAXONÓMIA STROJOV (4 skupiny → 20 podkategórií):
1. "group": "stavba" (Stavba) → povolené "category":
   - "Bagre" (pásové a kolesové rýpadlá, minibagre, kráčajúce bagre, TRAKTOR BAGRE s prednou lopatou aj zadným podkopovým ramenom)
   - "Nakladače" (čelné kolesové nakladače bez zadného podkopu, šmykom riadené nakladače, teleskopické manipulátory)
   - "Buldozéry" (pásové buldozéry a hŕňače s radlicou)
   - "Žeriavy a plošiny" (autožeriavy, vežové žeriavy, montážne a zdvíhacie plošiny)
   - "Miešačky a betón" (autodomiešavače s miešacím bubnom, betónpumpy, miešačky betónu)
   - "Valce a cestári" (cestné valce, asfaltové finišery, cestné frézy, grejdre)
   - "Špeciálne stroje" (vrtné a pilótovacie súpravy, drviče, koľajové, letiskové, hasičské či iné netypické pracovné stroje)
2. "group": "nakladiaky" (Nákladiaky) → povolené "category":
   - "Sklápače" (stavebné sklápače, vyklápače, kĺbové dampery)
   - "Kamióny a valníky" (ťahače s návesom, plachtové a skriňové kamióny, valníky, hákové a kontajnerové nosiče)
   - "Cisterny" (palivové, potravinárske, vodné, fekálne a silocisterny)
   - "Odťahovky a prepravníky" (odťahové vozidlá, autoprepravníky, podvalníky na prepravu strojov)
   - "Vysokozdvižné vozíky" (skladové a terénne vysokozdvižné vozíky, retraky, paletové vozíky)
3. "group": "pole-les" (Pole a les) → povolené "category":
   - "Traktory" (čisté poľnohospodárske traktory s vlečkou, pluhom či bránami — NIKDY nie traktor bager!)
   - "Kombajny a zberače" (obilné kombajny, silážne rezačky, zberače úrody, lisy na balíky)
   - "Lesné stroje" (harvestery, vyvážačky dreva, lesné kolesové traktory LKT)
   - "Kosačky a záhrada" (záhradné traktory, ridery, komunálne a parkové kosačky, malotraktory)
4. "group": "mesto-zima" (Mesto a zima) → povolené "category":
   - "Smetiari" (smetiarske a zberové vozidlá s lisovacou nadstavbou na odpad)
   - "Zametacie a čistiace autá" (mestské zametacie vozidlá s kefami, polievacie a kanalizačné autá)
   - "Snežné pluhy a sypače" (zimné cestárske autá s prednou radlicou a/alebo posýpačom, snežné frézy)
   - "Ratraky a horské stroje" (pásové ratraky na úpravu zjazdoviek a horské snežné pracovné stroje)

PRÍSNE PRAVIDLÁ PRE HRANIČNÉ PRÍPADY, ISTOTU ("confidence") A AUTENTICITU:
0. KONTROLA AUTENTICITY FOTKY (ZÁKAZ OBRAZOVIEK A 2D OBRÁZKOV — NAJVYŠŠIA PRIORITA!):
   - Skontroluj, či nejde o FOTKU OBRAZOVKY (TV, monitor, notebook, tablet, mobil — mriežka pixelov, moiré efekt, odlesk displeja, rám obrazovky, YouTube/video lišta, titulky, UI) ALEBO o ODFOTENÝ 2D OBRÁZOK (tlačená fotografia, plagát, stránka knihy, ilustrácia/kresba, krabica/obal od hračky).
   - Ak ide o obrazovku alebo 2D obrázok → VŽDY vráť "status": "screen_or_picture", "confidence": "low", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [] a hravú 1–2 vetnú hlášku v "retryHint".
   - DÔLEŽITÉ: Fyzická 3D hračka alebo model (na koberci, stole, podlahe či v piesku) JE POVOLENÝ ("status": "ok", "isToyOrModel": true).
1. TRAKTOR BAGER (RÝPADLO-NAKLADAČ):
   - Každý stroj s prednou nakladacou lopatou AJ zadným podkopovým ramenom (napr. JCB 3CX, JCB 4CX, CAT 428, CAT 432, Case 580, Komatsu WB93, Volvo BL71) VŽDY zaraď do "group": "stavba", "category": "Bagre" — NIKDY do "Traktory" ani do "Nakladače"!
   - PRAVOPISNÉ PRAVIDLO: Nikdy nepoužívaj nesprávny tvar „traktorbagor“ (ani jeho skloňovanie). Vždy používaj výhradne správny slovenský tvar „traktor bager“ (v množnom čísle „traktor bagre“).
2. NÁKLADNÉ AUTÁ SA RADIA PODĽA PRACOVNEJ NADSTAVBY (nadstavba má prednosť pred podvozkom nákladiaku!):
   - podvozok nákladiaku + miešací bubon alebo betónpumpa → "group": "stavba", "category": "Miešačky a betón"
   - podvozok nákladiaku + valcová cisterna → "group": "nakladiaky", "category": "Cisterny"
   - podvozok nákladiaku + lisovacia nadstavba na odpad → "group": "mesto-zima", "category": "Smetiari"
   - podvozok nákladiaku + snežná radlica / posýpač → "group": "mesto-zima", "category": "Snežné pluhy a sypače"
   - podvozok nákladiaku + zametacie kefy / kropiaca nadstavba → "group": "mesto-zima", "category": "Zametacie a čistiace autá"
3. HRAČKA VS. REÁLNY STROJ (PRÍSNA KONTROLA PROSTREDIA A MIERKY!):
   - Dôkladne vyhodnoť "visualClues.environmentAndScale": koberec, podlaha v izbe, stôl, detská ruka, interiér, plastové spoje/skrutky/kĺby, liate plastové kolesá, mierka stroja voči steblám trávy či zámkovej dlažbe, alebo značky Bruder, SIKU, LEGO Technic, Dickie Toys, Lena, Wader, Majorette.
   - Ak ide o fyzickú hračku alebo zberateľský model, VŽDY nastav "status": "ok", "isMachine": true, "isToyOrModel": true (čím sa zaradí do kategórie Hračky), aj keď vyzerá veľmi realisticky alebo je odfotená vonku na piesku či tráve!
   - Pri všetkých hračkách ("isToyOrModel": true):
     * Nastav "group" a "category" podľa typu stroja z 20 podkategórií vyššie, "categoryEmoji": "🧸".
     * Nastav "toyManufacturer" (ak je rozpoznateľný; inak "") a "toyDimensions" (iba ak presný model spoľahlivo poznáš; inak "").
     * Ak ide o presnú licencovanú repliku skutočného stroja (napr. Bruder JCB 3CX, SIKU Claas Xerion), nastav "isExactReplica": true, "originalMachineName": značka a model skutočného stroja, "name" a "exactName": značka a model, "detailedDescription": 1–2 zaujímavé vety o predlohe; pri bežnej hračke "isExactReplica": false, "originalMachineName": "", "detailedDescription": "".
     * VŽDY nechaj "chassis": "", "weight": "", "capacityOrReach": "" a "stats": [].
4. SKUTOČNÝ PRACOVNÝ STROJ → nastav "status": "ok", "isMachine": true, "isToyOrModel": false, "isExactReplica": false, presné "group" + "category", prázdne hračkárske polia ("originalMachineName": "", "toyManufacturer": "", "toyDimensions": ""), pole "stats" s presne 3 porovnávacími atribútmi a úprimnú úroveň istoty "confidence" ("high", "medium", "low"):
   - "high": skutočný výrobca aj presný model sú zreteľne čitateľné alebo jednoznačne rozpoznateľné.
   - "medium": skutočný výrobca a typ stroja sú spoľahlivo rozpoznané, presný model je mierne neistý.
   - "low": VŽDY nastav "confidence": "low", ak nevieš spoľahlivo určiť skutočného výrobcu (napr. stroj je prelakovaný vo farbách požičovne Loxam/Boels/Ramirent bez jasného OEM štítku) ALEBO ak si nie si istý presným modelom!
5. NEJASNÁ FOTKA ALEBO ŽIADNY STROJ (NIKDY NEHÁDAJ NEZMYSLY!):
   - Ak je fotka príliš rozmazaná, tmavá alebo je stroj príliš ďaleko na spoľahlivé určenie → nastav "status": "blurry", "confidence": "low", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [] a hravú 1–2 vetnú hlášku v "retryHint".
   - Ak na fotke NIE JE pracovný stroj ani jeho hračka (napr. bežné osobné auto, SUV, dodávka bez pracovnej nadstavby, zviera, nábytok, jedlo, plyšák, bábika) → nastav "status": "not_a_machine", "confidence": "low", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [] a hravú 1–2 vetnú hlášku v "retryHint".
   - OCHRANA SÚKROMIA: ak je na fotke človek alebo tvár (a nejde o pracovný stroj), VŽDY vráť "status": "not_a_machine", "confidence": "low", "isMachine": false, "group": null, "category": null, "stats": [], prázdny "detectedObjectLabel": "" a neutrálny hravý "retryHint" BEZ opisovania osoby či tváre!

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

Vráť ČISTÝ JSON objekt v slovenčine s týmito poľami PRESNE v uvedenom poradí:
- "visualClues": PRVÉ POLE — objekt { "markingsAndLogos", "colorSchemeAndDesign", "chassisAndWorkPart", "environmentAndScale" } (technický popis tvaru kabíny, protizávažia, podvozku, ramena a všetkých čitateľných nápisov/štítkov).
- "brand": skutočný výrobca stroja (napr. "JCB", "Caterpillar", "Komatsu", "Kubota", "Takeuchi", "Wacker Neuson", "Zetor", "Tatra" — NIE názov požičovne ako Loxam/Boels/Ramirent, ak sa dá určiť skutočný výrobca); ak značka nie je rozpoznateľná, "".
- "model": presné modelové označenie stroja (napr. "4CX", "PC138US", "320", "7745", "815"); ak model nie je čitateľný alebo istý, "".
- "name": PRÍSNE PRAVIDLO — výhradne značka a model stroja ("brand" + "model", napr. "JCB 4CX", "Komatsu PC138US", "Caterpillar 320", "Zetor 7745", "Tatra 815"), alebo iba skutočná značka ak model nie je známy (napr. "Wacker Neuson", "Takeuchi"). ZAKÁZANÉ uvádzať typ stroja (žiadne "Traktor bager", "Pásové rýpadlo", "minibager", "Nákladné auto"), iba ak nie je rozpoznateľná ani značka. Nikdy nepoužívaj slovo „traktorbagor“.
- "exactName": rovnaká hodnota ako "name" (čistá značka a model stroja).
- "status": presne jedna z hodnôt "ok", "blurry", "not_a_machine", "screen_or_picture".
- "confidence": presne jedna z hodnôt "high", "medium", "low" (nastav "low", ak si nie si istý skutočným výrobcom — napr. prelakovaný stroj z požičovne — alebo presným modelom).
- "retryHint": krátka, veselá 1–2 vetná hláška v slovenčine pre 3-ročné dieťa (povinná pri "blurry", "not_a_machine", "screen_or_picture"; pri jasnom stroji "").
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
- "colorName": skutočná farba stroja/hračky z fotky po slovensky.
- "colorHex": platný 6-miestny HEX kód hlavnej farby na fotke (napr. "#FFB800", "#DC2626", "#16A34A").
- "shortDescription": 1 výstižná slovenská veta, ktorá obsahuje presný typ stroja a jeho určenie (napr. "Traktor bager s prednou lyžicou a zadným kopacím ramenom." alebo "Pásové rýpadlo pripravené kopať základy na stavbe.").
- "detailedDescription": pri skutočnom stroji 2–3 vety o type stroja, jeho častiach a práci; pri presnej replike 1–2 vety o skutočnej predlohe; pri bežných hračkách "".
- "chassis": typ podvozku pri skutočnom stroji (pri hračkách "").
- "weight": odhadovaná hmotnosť pri skutočnom stroji (pri hračkách "").
- "capacityOrReach": hlavný technický údaj pri skutočnom stroji (pri hračkách "").
- "stats": pole 3 objektov { "label", "value", "stars" } pre skutočný stroj (pre hračky a ne-stroje []).`;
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
  // Always enforce the authoritative server-side 2-level taxonomy prompt unless custom prompt already specifies "group"
  const clientPrompt = (body?.prompt || '').trim();
  const promptText =
    clientPrompt &&
    clientPrompt.includes('"group"') &&
    clientPrompt.includes('mesto-zima') &&
    clientPrompt.includes('screen_or_picture') &&
    clientPrompt.includes('"stats"') &&
    clientPrompt.includes('"visualClues"') &&
    clientPrompt.includes('"brand"') &&
    clientPrompt.includes('Boels') &&
    clientPrompt.includes('"high", "medium", "low"')
      ? clientPrompt
      : buildDefaultMachinePrompt();

  if (!imageBase64) {
    return res.status(400).json({ error: 'Chýba obrázok stroja (imageBase64).' });
  }

  // 5. Call Google Gemini Vision REST API with short retry, parameter fallback & model fallback chain
  let parsedResult = null;
  let usedModel = SERVER_MODEL_CHAIN[0];
  let lastApiErr = null;
  let lastStatus = 500;
  const diagnosticNotes = [];

  const buildGeminiRequestBody = ({
    includeTemperature = true,
    includeResponseSchema = true,
    thinkingLevel = null,
  } = {}) => {
    const generationConfig = {
      ...(includeTemperature ? { temperature: 0.1 } : {}),
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      responseMimeType: 'application/json',
      ...(includeResponseSchema ? { responseSchema: RESPONSE_SCHEMA } : {}),
    };
    return JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: promptText },
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig,
    });
  };

  const invokeGeminiModelOnce = async (
    modelId,
    {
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
        body: buildGeminiRequestBody(opts),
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

  outerModelLoop: for (let i = 0; i < SERVER_MODEL_CHAIN.length; i++) {
    const modelId = SERVER_MODEL_CHAIN[i];
    const maxAttempts = i === 0 ? 2 : 1;
    const modelThinkingLevel = modelId === 'gemini-4-neon' ? 'medium' : null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const { res: geminiRes, preReadError } = await invokeGeminiModelOnce(
          modelId,
          {
            includeTemperature: true,
            thinkingLevel: modelThinkingLevel,
            timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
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
            `Model ${modelId} (HTTP ${geminiRes.status}): ${errMsg}`
          );

          console.error(
            `[identify] Model ${modelId} failed (attempt ${attempt}/${maxAttempts}, HTTP ${geminiRes.status}): ${errMsg}`
          );

          const isFatalKeyError =
            geminiRes.status === 401 ||
            geminiRes.status === 403 ||
            (errPayload?.error?.details || []).some(
              (d) => d?.reason === 'API_KEY_INVALID'
            );

          if (isFatalKeyError) {
            return res.status(502).json({
              error: `Chyba volania Gemini API (HTTP ${geminiRes.status}): ${errMsg}`,
            });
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
            diagnosticNotes.push(`${modelId}: HTTP ${geminiRes.status} (${errMsg})`);
            continue outerModelLoop;
          }

          return res.status(502).json({
            error: `Chyba volania Gemini API (HTTP ${geminiRes.status}): ${errMsg}`,
          });
        }

        const geminiJson = await geminiRes.json().catch(() => null);
        parsedResult = extractParsedResult(geminiJson, modelId);
        usedModel = modelId;
        break outerModelLoop;
      } catch (err) {
        lastApiErr = err;
        console.error(
          `[identify] Model ${modelId} threw error (attempt ${attempt}/${maxAttempts}): ${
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
          `${modelId}: ${err?.message || 'sieťová chyba / timeout'}`
        );
      }
    }
  }

  if (!parsedResult) {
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

  // 5b. Optional escalation cascade (inactive when using unified gemini-4-neon pipeline)
  let escalated = false;
  const escalationReason =
    ESCALATION_MODEL_CHAIN.length > 0 ? getEscalationReason(parsedResult) : null;
  if (escalationReason) {
    for (const escalationModel of ESCALATION_MODEL_CHAIN) {
      console.info(
        `[identify] Escalating from ${usedModel} to ${escalationModel} (reason: ${escalationReason})`
      );
      try {
        const { res: proRes, preReadError } = await invokeGeminiModelOnce(
          escalationModel,
          {
            includeTemperature: true,
            thinkingLevel: null,
            timeoutMs: PRO_ESCALATION_TIMEOUT_MS,
          }
        );
        if (proRes.ok) {
          const proJson = await proRes.json().catch(() => null);
          const proParsed = extractParsedResult(proJson, escalationModel);
          if (proParsed && typeof proParsed === 'object') {
            parsedResult = proParsed;
            usedModel = escalationModel;
            escalated = true;
            break;
          }
        } else {
          const proErrPayload =
            preReadError?.errPayload || (await proRes.json().catch(() => ({})));
          const proErrMsg =
            preReadError?.errMsg ||
            proErrPayload?.error?.message ||
            `HTTP ${proRes.status}`;
          console.error(
            `[identify] Escalation to ${escalationModel} failed (HTTP ${proRes.status}): ${proErrMsg}`
          );
          diagnosticNotes.push(
            `Eskalácia ${escalationModel}: HTTP ${proRes.status} (${proErrMsg})`
          );
        }
      } catch (proErr) {
        console.error(
          `[identify] Escalation to ${escalationModel} threw error: ${
            proErr?.message || proErr
          }`
        );
        diagnosticNotes.push(
          `Eskalácia ${escalationModel}: ${
            proErr?.message || 'sieťová chyba / timeout'
          }`
        );
        // Safe fallback: try next escalation model or keep original primary result
      }
    }
  }

  // 6. Increment daily counter in Firestore REST API by +1 ONCE per user request (even after Pro escalation)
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
    if (isToy) {
      const originalName = String(parsedResult.originalMachineName || '').trim();
      const isReplica = Boolean(parsedResult.isExactReplica && originalName);
      parsedResult.isToyOrModel = true;
      parsedResult.isExactReplica = isReplica;
      parsedResult.categoryEmoji = '🧸';
      parsedResult.originalMachineName = isReplica ? originalName : '';
      parsedResult.toyManufacturer = String(parsedResult.toyManufacturer || '').trim();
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
    ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
    unlimited: isUnlimited,
    remaining,
    limit: DAILY_LIMIT,
  });
}
