import { auth } from './firebase.js';
import { prepareDualPhotoAiPayloads } from './exif-gps.js';
import {
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  normalizeTaxonomyPair,
  getSubcategoryMeta,
  normalizeSlovakKey,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  normalizeAlternativeSubcategories,
  normalizeCandidateModels,
  formatVisualCluesText,
  normalizeAiDiagnostics,
  normalizeLegoMetadata,
} from './categories.js';

const API_KEY_STORAGE = 'garaz_gemini_api_key';
const MODEL_PREF_STORAGE = 'garaz_gemini_model_pref';
const MODELS_CACHE_STORAGE = 'garaz_gemini_models_cache';
const QUOTA_CACHE_STORAGE = 'garaz_daily_quota_cache';
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const MIN_API_KEY_LENGTH = 20;
export const DEFAULT_DAILY_LIMIT = 10;
export const UNLIMITED_ACCOUNT_EMAIL = 'ipistej@gmail.com';

// Primary model: gemini-4-neon
const FALLBACK_VISION_MODELS = ['gemini-4-neon'];

const SCHEMA_GROUP_ENUM = GROUP_IDS.map((v) => String(v || '').trim()).filter(Boolean);
const SCHEMA_CATEGORY_ENUM = ALL_SUBCATEGORY_NAMES.map((v) => String(v || '').trim()).filter(Boolean);

export function buildMachineVisionPrompt() {
  return `Si špičkový znalec stavebných, nákladných, skladových, poľnohospodárskych, lesných, mestských, komunálnych a zimných pracovných strojov, ako aj ich hračiek a zberateľských makiet (napr. Bruder, SIKU, LEGO Technic, Dickie Toys, Lena, Wader, Majorette), a zároveň milý sprievodca pre 3-ročné dieťa.

POSTUPUJ PRÍSNE V DVOCH KROKOCH (VYNÚTENÉ PORADIE UVAŽOVANIA):
KROK 1 — NAJPRV VYPLŇ POLE "visualClues" (úplne prvé pole v JSON, skôr než určíš značku, model, názov alebo kategóriu!):
- "markingsAndLogos": pozorne prečítaj VŠETKY viditeľné nápisy, logá, výrobné štítky a číselné typové kódy na kapote, kabíne, dverách, protizávaží a ramene (napr. "JCB 4CX", "Komatsu PC138US", "Zetor 7745", "CAT 320", "Tatra 815", alebo logo požičovne "Loxam"/"Boels"/"Ramirent", či logo hračky "Bruder", "SIKU", "LEGO"). Ak nie je čitateľný žiadny text, uveď "bez čitateľného nápisu".
- "colorSchemeAndDesign": popíš tvar a konštrukciu kabíny, tvar protizávažia, profil kapoty a farebnú schému. POZOR NA POŽIČOVNE!
- "chassisAndWorkPart": presne popíš podvozok (pásy vs. kolesá, počet náprav, kĺbový rám) a geometriu ramena / HLAVNÚ pracovnú časť alebo nadstavbu (predná nakladacia lopata + zadné podkopové rameno, rýpadlové rameno, čelná zemná radlica pásového buldozéra + zadný rozrývač, miešací bubon na betón, valcová cisterna, lisovacia nadstavba na odpad, predná snežná radlica / posýpač, hákový nakladač, žacia lišta, výložník žeriava, zametacie kefy).
- "environmentAndScale": presne posúď prostredie a mierku — ide o skutočný exteriér (stavba, cesta, pole, reálny asfalt, veľké kolesá voči okoliu), ALEBO o hračku/model (koberec, stôl, polička, detská ruka, interiér, plastové spoje/skrutky/kĺby, liaty plast bez skiel kabíny, obrovské steblá trávy alebo škáry zámkovej dlažby voči kolesám)?

PRAVIDLO „TVAR NAD FARBOU“ (POŽIČOVNE STROJOV):
- Farba stroja môže byť zmenená požičovňou (napr. Loxam = červená, Boels = oranžová, Ramirent = sivá/modrá, Kiloutou = žltá/červená).
- Ak vidíš logo požičovne, farbu úplne ignoruj a urči skutočného výrobcu výhradne podľa konštrukcie kabíny, tvaru protizávažia, geometrie ramena a malých výrobných štítkov.
- Do polí "brand", "name" a "exactName" uveď skutočného výrobcu a model (napr. "Takeuchi TB216", "Kubota KX019-4", "Wacker Neuson EZ17"), NIE názov požičovne (ten uveď iba v krajnom prípade, ak skutočný výrobca vôbec nie je rozpoznateľný).

KROK 2 — AŽ NA ZÁKLADE "visualClues" URČI POLIA "brand", "model", "name", "exactName", PRESNÚ KLASIFIKÁCIU A 3 ATRIBÚTY ("stats").

DVOJÚROVŇOVÁ STROMOVÁ TAXONÓMIA STROJOV (4 skupiny → 20 podkategórií):
1. "group": "stavba" (Stavba) → povolené "category":
   - "Bagre" (pásové a kolesové rýpadlá, minibagre, kráčajúce bagre, TRAKTOR BAGRE s prednou lopatou aj zadným podkopovým ramenom)
   - "Nakladače" (čelné kolesové nakladače bez zadného podkopu, šmykom riadené nakladače, teleskopické manipulátory)
   - "Buldozéry" (pásové buldozéry a hŕňače s širokou čelnou tlačnou radlicou na zeminu a voliteľným zadným rozrývačom — bez kopacieho ramena bagra a bez nakladacej lyžice čelného nakladača; kategória kariet buldozer, napr. CAT D6/D8, Komatsu D65, Liebherr PR 736)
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

PRÍSNE PRAVIDLÁ PRE HRANIČNÉ PRÍPADY A AUTENTICITU:
0. KONTROLA AUTENTICITY FOTKY (ZÁKAZ OBRAZOVIEK A 2D OBRÁZKOV — NAJVYŠŠIA PRIORITA!):
   - Skontroluj, či nejde o FOTKU OBRAZOVKY (TV, monitor, notebook, tablet, mobil — mriežka pixelov, moiré efekt, odlesk displeja, rám obrazovky, YouTube/video lišta, titulky, UI) ALEBO o ODFOTENÝ 2D OBRÁZOK (tlačená fotografia, plagát, stránka knihy, ilustrácia/kresba, krabica/obal od hračky).
   - Ak ide o obrazovku alebo 2D obrázok → VŽDY vráť "status": "screen_or_picture", "confidence": "low", "isMachine": false, "isToyOrModel": false, "isExactReplica": false, "group": null, "category": null, "stats": [] a hravú 1–2 vetnú hlášku v "retryHint".
   - DÔLEŽITÉ: Fyzická 3D hračka alebo model (na koberci, stole, podlahe či v piesku) JE POVOLENÝ ("status": "ok", "isToyOrModel": true).
1. TRAKTOR BAGER (RÝPADLO-NAKLADAČ):
   - Každý stroj s prednou nakladacou lopatou AJ zadným podkopovým ramenom (napr. JCB 3CX, JCB 4CX, CAT 428, CAT 432, Case 580, Komatsu WB93, Volvo BL71) VŽDY zaraď do "group": "stavba", "category": "Bagre" — NIKDY do "Traktory" ani do "Nakladače"!
   - PRAVOPISNÉ PRAVIDLO: Nikdy nepoužívaj nesprávny tvar „traktorbagor“ (ani jeho skloňovanie). Vždy používaj výhradne správny slovenský tvar „traktor bager“ (v množnom čísle „traktor bagre“).
1b. BULDOZÉR (buldozer) VS. BAGER A ČELNÝ NAKLADAČ:
   - Pásový stroj so širokou čelnou tlačnou radlicou na hrnutie zeminy (bez otočného kopacieho ramena bagra a bez vysoko zdvíhanej nakladacej lyžice čelného nakladača, často so zadným rozrývačom — napr. CAT D4–D11, Komatsu D37–D475, Liebherr PR 716–776) VŽDY zaraď do "group": "stavba", "category": "Buldozéry" — NIKDY do "Bagre" ani do "Nakladače"!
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

export const MACHINE_VISION_PROMPT = buildMachineVisionPrompt();

const VISION_RESPONSE_SCHEMA = {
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
        'Voliteľný krátky praktický tip v slovenčine pre 2. fotku z iného uhla pri neistote; inak null.',
    },
    candidateModels: {
      type: 'ARRAY',
      nullable: true,
      description:
        'Voliteľné pole 2 až 4 kandidátskych modelov tej istej značky ({ name, hint }) pri dileme o presnom modeli; inak [].',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['name'],
      },
    },
    bothPhotosValidMachine: {
      type: 'BOOLEAN',
      nullable: true,
      description:
        'Iba pri vstupe s 2 fotkami stroja: true ak obe fotky zobrazujú stroj; inak false. Pri 1 fotke null.',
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
    isToyOrModel: { type: 'BOOLEAN' },
    isExactReplica: { type: 'BOOLEAN' },
    originalMachineName: { type: 'STRING' },
    toyManufacturer: { type: 'STRING' },
    toyDimensions: { type: 'STRING' },
    legoSeries: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: názov série/sady (napr. "City", "Technic", "Duplo", "Creator"); inak null.',
    },
    legoSetNumber: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: číslo setu (napr. "60420"), iba ak je spoľahlivo rozpoznateľné; inak null (nehádaj).',
    },
    legoReleaseYear: {
      type: 'INTEGER',
      nullable: true,
      description:
        'Iba pre hračky LEGO: rok uvedenia na trh (napr. 2026), iba ak je spoľahlivo určiteľný; inak null (nehádaj).',
    },
    legoInfo: {
      type: 'STRING',
      nullable: true,
      description:
        'Iba pre hračky LEGO: formátovaný text (napr. "City 2026", "City 60420 (2026)" alebo "City"); pre ne-LEGO null.',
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
    clean.startsWith('gemini-2.5') ||
    clean === 'gemini-3.5-flash-lite'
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
  if (id === 'gemini-4-neon') score += 1300;
  else if (id.includes('4-neon')) score += 1220;
  else if (id === 'gemini-4-hydrogen') score += 1120;
  else if (id === 'gemini-4-argon') score += 1100;
  else if (id === 'gemini-4-carbon') score += 1080;
  else if (id === 'gemini-3.8-flash') score += 1050;
  else if (id.includes('4-hydrogen')) score += 970;
  else if (id.includes('4-argon')) score += 950;
  else if (id.includes('4-carbon')) score += 940;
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
  const trimmed = String(rawText || '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .trim();
  if (!trimmed) throw new Error('Prázdna odpoveď z modelu Gemini.');
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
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

  const parsedBrand = fixTraktorBagerSpelling(String(parsed?.brand || '').trim());
  const parsedModel = fixTraktorBagerSpelling(String(parsed?.model || '').trim());
  const combinedBrandModel =
    parsedBrand && parsedModel
      ? parsedModel.toLowerCase().startsWith(parsedBrand.toLowerCase())
        ? parsedModel
        : `${parsedBrand} ${parsedModel}`
      : parsedBrand || parsedModel;

  const rawName = fixTraktorBagerSpelling(
    String(parsed?.exactName || parsed?.name || combinedBrandModel || '').trim()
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
  let confidenceLevel;
  const rawConfStr =
    typeof parsed?.confidence === 'string'
      ? parsed.confidence.trim().toLowerCase()
      : '';
  if (rawConfStr === 'high') {
    confidenceLevel = 'high';
    confidence = status === 'ok' ? 0.9 : 0.2;
  } else if (rawConfStr === 'medium') {
    confidenceLevel = 'medium';
    confidence = status === 'ok' ? 0.72 : 0.2;
  } else if (rawConfStr === 'low') {
    confidenceLevel = 'low';
    // Pri potvrdenom stroji s nízkou istotou značky/modelu (0.55) otvorí potvrdzovaciu obrazovku;
    // pri blurry/not_a_machine (0.2) otvorí obrazovku na opätovné odfotenie.
    confidence = status === 'ok' ? 0.55 : 0.2;
  } else {
    const parsedConf = Number(parsed?.confidence);
    if (
      Number.isFinite(parsedConf) &&
      parsed?.confidence !== null &&
      parsed?.confidence !== ''
    ) {
      confidence = Math.max(0, Math.min(1, parsedConf));
      confidenceLevel =
        confidence >= 0.75 ? 'high' : confidence >= 0.45 ? 'medium' : 'low';
    } else {
      confidence = status === 'ok' ? 0.7 : 0.2;
      confidenceLevel = status === 'ok' ? 'medium' : 'low';
    }
  }

  // Ochrana pred ukladaním nezmyslov pri veľmi nízkej numerickej istote
  if (status === 'ok' && confidence < 0.35) {
    status = 'blurry';
    confidenceLevel = 'low';
  }

  const isMachine = status === 'ok';
  const rawCatNorm = normalizeSlovakKey(rawCategory);
  const rawOriginalName = fixTraktorBagerSpelling(
    String(parsed?.originalMachineName || '').trim()
  );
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
    parsed?.visualClues?.markingsAndLogos,
    parsed?.visualClues?.chassisAndWorkPart,
  ]
    .filter(Boolean)
    .join(' ');

  const baseTaxonomy = isMachine
    ? normalizeTaxonomyPair(rawGroup, rawCategory, hintText)
    : { group: '', category: '', subcategoryIcon: '' };
  const guarded = isMachine
    ? applyEdgeCaseMachineGuards(
        {
          ...parsed,
          exactName: rawName,
          originalMachineName: rawOriginalName,
          shortDescription: cleanShortDesc,
          detectedObjectLabel: cleanDetectedLabel,
          isToyOrModel:
            Boolean(parsed?.isToyOrModel) ||
            rawCatNorm === 'moje hracky' ||
            rawCatNorm === 'hracky',
        },
        baseTaxonomy
      )
    : { group: '', category: '', subcategoryIcon: '', isToyOrModel: false };

  const resolvedTaxonomy = {
    group: guarded.group,
    category: guarded.category,
    subcategoryIcon: guarded.subcategoryIcon,
  };
  const isToyOrModel = Boolean(isMachine && guarded.isToyOrModel);
  const isExactReplica = Boolean(isToyOrModel && parsed?.isExactReplica && rawOriginalName);
  const originalMachineName = isExactReplica ? rawOriginalName : '';
  const legoMeta = normalizeLegoMetadata(
    {
      brand: parsedBrand,
      toyManufacturer: parsed?.toyManufacturer,
      exactName: rawName,
      name: rawName,
      originalMachineName,
      legoSeries: parsed?.legoSeries,
      legoSetNumber: parsed?.legoSetNumber,
      legoReleaseYear: parsed?.legoReleaseYear,
    },
    { isToyOrModel }
  );
  const toyManufacturer = isToyOrModel
    ? String(parsed?.toyManufacturer || '').trim() || (legoMeta.legoInfo ? 'LEGO' : '')
    : '';
  const toyDimensions = isToyOrModel ? String(parsed?.toyDimensions || '').trim() : '';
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

  const resolvedModelUsed = extra?.modelUsed || modelId;
  const resolvedEscalated = Boolean(extra?.escalated);
  const resolvedConfidenceLevel =
    typeof extra?.confidenceLevel === 'string' &&
    ['high', 'medium', 'low'].includes(extra.confidenceLevel.trim().toLowerCase())
      ? extra.confidenceLevel.trim().toLowerCase()
      : confidenceLevel;
  const resolvedVisualClues =
    (typeof extra?.visualClues === 'string' && extra.visualClues.trim()) ||
    formatVisualCluesText(parsed?.visualClues);
  const resolvedDiagnosticNotes = Array.isArray(extra?.diagnosticNotes)
    ? extra.diagnosticNotes.map((n) => String(n || '').trim()).filter(Boolean)
    : [];
  const resolvedRebrickableStatus = extra?.rebrickableStatus || null;
  const resolvedInputImages = extra?.inputImages || null;
  const resolvedConfidenceBreakdown = extra?.confidenceBreakdown || null;
  const resolvedVisibleText = Array.isArray(extra?.visibleText)
    ? extra.visibleText
    : null;
  const resolvedDeterministicOverride = extra?.deterministicOverride || null;
  const resolvedCandidateBrand =
    parsedBrand ||
    (isToyOrModel && (toyManufacturer || (legoMeta.legoInfo ? 'LEGO' : ''))) ||
    '';
  const resolvedCandidateModels = isMachine
    ? normalizeCandidateModels(
        extra?.candidateModels ?? parsed?.candidateModels,
        resolvedCandidateBrand,
        {
          brandConfidence:
            resolvedConfidenceBreakdown?.brandConfidence || resolvedConfidenceLevel,
          modelConfidence:
            resolvedConfidenceBreakdown?.modelConfidence || resolvedConfidenceLevel,
        }
      )
    : [];
  const aiDiagnostics = normalizeAiDiagnostics({
    modelUsed: resolvedModelUsed,
    ...(extra?.step1Model ? { step1Model: extra.step1Model } : {}),
    ...(extra?.step2Model !== undefined ? { step2Model: extra.step2Model } : {}),
    ...(extra?.tokenUsage ? { tokenUsage: extra.tokenUsage } : {}),
    escalated: resolvedEscalated,
    confidence: resolvedConfidenceLevel,
    ...(resolvedConfidenceBreakdown
      ? { confidenceBreakdown: resolvedConfidenceBreakdown }
      : {}),
    ...(resolvedVisibleText !== null ? { visibleText: resolvedVisibleText } : {}),
    visualClues: resolvedVisualClues,
    visualCluesDetails:
      parsed?.visualClues && typeof parsed.visualClues === 'object'
        ? parsed.visualClues
        : undefined,
    ...(resolvedDiagnosticNotes.length > 0
      ? { diagnosticNotes: resolvedDiagnosticNotes }
      : {}),
    ...(resolvedRebrickableStatus
      ? { rebrickableStatus: resolvedRebrickableStatus }
      : {}),
    ...(extra?.rebrickableRateLimited ? { rebrickableRateLimited: true } : {}),
    ...(extra?.rebrickableLocalHit ? { rebrickableLocalHit: true } : {}),
    ...(extra?.rebrickableCacheHit ? { rebrickableCacheHit: true } : {}),
    ...(extra?.rebrickableMethod ? { rebrickableMethod: extra.rebrickableMethod } : {}),
    ...(extra?.rebrickableQuery ? { rebrickableQuery: extra.rebrickableQuery } : {}),
    ...(Array.isArray(extra?.rebrickableCheckedSetNums) &&
    extra.rebrickableCheckedSetNums.length > 0
      ? { rebrickableCheckedSetNums: extra.rebrickableCheckedSetNums }
      : {}),
    ...(extra?.rebrickableLookupSource
      ? { rebrickableLookupSource: extra.rebrickableLookupSource }
      : {}),
    ...(typeof extra?.rebrickableRequestCount === 'number'
      ? { rebrickableRequestCount: extra.rebrickableRequestCount }
      : {}),
    ...(extra?.rebrickableFilters ? { rebrickableFilters: extra.rebrickableFilters } : {}),
    ...(extra?.legoWebSearchUsed ? { legoWebSearchUsed: true } : {}),
    ...(extra?.legoWebSearch ? { legoWebSearch: extra.legoWebSearch } : {}),
    ...(typeof extra?.step2BudgetRemainingMs === 'number'
      ? { step2BudgetRemainingMs: extra.step2BudgetRemainingMs }
      : {}),
    ...(resolvedInputImages ? { inputImages: resolvedInputImages } : {}),
    ...(resolvedDeterministicOverride
      ? { deterministicOverride: resolvedDeterministicOverride }
      : {}),
    ...(resolvedCandidateModels.length >= 2
      ? { candidateModels: resolvedCandidateModels }
      : {}),
  });

  return {
    mode: 'gemini',
    modelUsed: resolvedModelUsed,
    usedModel: resolvedModelUsed,
    escalated: resolvedEscalated,
    status,
    confidence,
    confidenceLevel: resolvedConfidenceLevel,
    ...(resolvedConfidenceBreakdown
      ? { confidenceBreakdown: resolvedConfidenceBreakdown }
      : {}),
    ...(resolvedVisibleText !== null ? { visibleText: resolvedVisibleText } : {}),
    visualClues: resolvedVisualClues,
    ...(resolvedDiagnosticNotes.length > 0
      ? { diagnosticNotes: resolvedDiagnosticNotes }
      : {}),
    ...(resolvedRebrickableStatus
      ? { rebrickableStatus: resolvedRebrickableStatus }
      : {}),
    ...(resolvedInputImages ? { inputImages: resolvedInputImages } : {}),
    ...(resolvedDeterministicOverride
      ? { deterministicOverride: resolvedDeterministicOverride }
      : {}),
    ...(aiDiagnostics ? { aiDiagnostics } : {}),
    retryHint,
    photoTip:
      typeof extra?.photoTip === 'string' && extra.photoTip.trim()
        ? fixTraktorBagerSpelling(extra.photoTip.trim())
        : typeof parsed?.photoTip === 'string' && parsed.photoTip.trim()
        ? fixTraktorBagerSpelling(parsed.photoTip.trim())
        : null,
    ...(typeof extra?.bothPhotosValidMachine === 'boolean'
      ? { bothPhotosValidMachine: extra.bothPhotosValidMachine }
      : typeof parsed?.bothPhotosValidMachine === 'boolean'
      ? { bothPhotosValidMachine: parsed.bothPhotosValidMachine }
      : {}),
    isMachine,
    brand: isMachine ? parsedBrand : '',
    group: isMachine ? resolvedTaxonomy.group : '',
    groupId: isMachine ? resolvedTaxonomy.group : '',
    category: isMachine ? resolvedTaxonomy.category : '',
    subcategoryId: isMachine ? resolvedTaxonomy.subcategoryIcon : '',
    subcategoryIcon: isMachine ? resolvedTaxonomy.subcategoryIcon : '',
    ...(isMachine &&
    resolvedConfidenceBreakdown?.typeConfidence !== 'high' &&
    normalizeAlternativeSubcategories(
      extra?.alternativeSubcategories ?? parsed?.alternativeSubcategories,
      resolvedTaxonomy.subcategoryIcon,
      3
    ).length > 0
      ? {
          alternativeSubcategories: normalizeAlternativeSubcategories(
            extra?.alternativeSubcategories ?? parsed?.alternativeSubcategories,
            resolvedTaxonomy.subcategoryIcon,
            3
          ),
        }
      : {}),
    candidateModels: resolvedCandidateModels,
    isToyOrModel,
    isExactReplica,
    originalMachineName: cleanedOriginalBrandModel,
    toyManufacturer,
    toyDimensions,
    legoSeries: legoMeta.legoSeries,
    legoSetNumber: legoMeta.legoSetNumber,
    legoReleaseYear: legoMeta.legoReleaseYear,
    legoInfo: legoMeta.legoInfo,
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
    candidateModels: resolvedCandidateModels,
  };
}

function buildEmptyErrorResult(mode, errorMessage, extra = {}) {
  return {
    mode,
    status: 'ok',
    confidence: 0,
    retryHint: '',
    photoTip: null,
    isMachine: true,
    group: 'stavba',
    category: 'Špeciálne stroje',
    subcategoryIcon: 'sub-specialne-stroje',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: null,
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

export const MAX_IDENTIFY_REQUEST_BYTES = 3 * 1024 * 1024;

export function buildServerIdentifyJsonBody(base64Jpeg, mimeType, cropOptions = null) {
  const cleanCropB64 =
    typeof cropOptions?.cropImageBase64 === 'string'
      ? cropOptions.cropImageBase64.trim()
      : '';
  const cleanCropMime =
    (typeof cropOptions?.cropMimeType === 'string' && cropOptions.cropMimeType.trim()) ||
    'image/jpeg';
  const cleanSecondaryB64 =
    typeof cropOptions?.secondaryImageBase64 === 'string'
      ? cropOptions.secondaryImageBase64.trim()
      : '';
  const cleanSecondaryMime =
    (typeof cropOptions?.secondaryMimeType === 'string' &&
      cropOptions.secondaryMimeType.trim()) ||
    'image/jpeg';
  const isAmbiguityRetry = Boolean(cropOptions?.isAmbiguityRetry);
  const ambiguityRetryToken =
    typeof cropOptions?.ambiguityRetryToken === 'string'
      ? cropOptions.ambiguityRetryToken.trim()
      : '';

  const basePayload = {
    imageBase64: base64Jpeg,
    mimeType,
  };

  // Pri odosielaní 2. fotografie automaticky preskočíme Focus Crop, aby celkový payload
  // spoľahlivo ostal pod 3 MB (Vercel limit 4,5 MB).
  if (cleanSecondaryB64) {
    const dualPayload = {
      ...basePayload,
      secondaryImageBase64: cleanSecondaryB64,
      secondaryMimeType: cleanSecondaryMime,
      ...(isAmbiguityRetry ? { isAmbiguityRetry: true } : {}),
      ...(ambiguityRetryToken ? { ambiguityRetryToken } : {}),
    };
    const dualJson = JSON.stringify(dualPayload);
    if (dualJson.length <= MAX_IDENTIFY_REQUEST_BYTES) {
      return dualJson;
    }
    return JSON.stringify(basePayload);
  }

  if (cleanCropB64) {
    const withCropJson = JSON.stringify({
      ...basePayload,
      cropImageBase64: cleanCropB64,
      cropMimeType: cleanCropMime,
    });
    if (withCropJson.length <= MAX_IDENTIFY_REQUEST_BYTES) {
      return withCropJson;
    }
  }

  return JSON.stringify(basePayload);
}

/**
 * Calls the secure Vercel Serverless Function `/api/identify` when the user is signed in
 * via Google and has not set a custom Gemini API key.
 */
async function identifyViaServerEndpoint(
  user,
  base64Jpeg,
  mimeType,
  cropOptions = null
) {
  try {
    let finalPrimaryB64 = base64Jpeg;
    let finalPrimaryMime = mimeType;
    let finalOptions = cropOptions;

    if (cropOptions?.secondaryImageBase64) {
      const preparedDual = await prepareDualPhotoAiPayloads({
        primaryDataUrl: cropOptions.primaryPhotoDataUrl || '',
        primaryBase64: base64Jpeg,
        primaryMimeType: mimeType,
        secondaryDataUrl: cropOptions.secondaryPhotoDataUrl || '',
        secondaryBase64: cropOptions.secondaryImageBase64,
        secondaryMimeType: cropOptions.secondaryMimeType || 'image/jpeg',
        maxBytes: MAX_IDENTIFY_REQUEST_BYTES,
      });
      finalPrimaryB64 = preparedDual.aiBase64 || base64Jpeg;
      finalPrimaryMime = preparedDual.mimeType || mimeType;
      finalOptions = {
        ...cropOptions,
        cropImageBase64: null,
        cropMimeType: null,
        secondaryImageBase64: preparedDual.secondaryImageBase64,
        secondaryMimeType: preparedDual.secondaryMimeType || 'image/jpeg',
      };
    }

    const idToken = await user.getIdToken();
    const res = await fetch('/api/identify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: buildServerIdentifyJsonBody(
        finalPrimaryB64,
        finalPrimaryMime,
        finalOptions
      ),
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
          `Vyčerpal si denný limit ${limitVal} AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.`,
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
      const errNotes = Array.isArray(payload?.diagnosticNotes)
        ? payload.diagnosticNotes.map((n) => String(n || '').trim()).filter(Boolean)
        : [];
      if (
        typeof payload?.maxTokensStep === 'string' &&
        payload.maxTokensStep.trim() &&
        !errNotes.some((n) => /MAX_TOKENS/i.test(n))
      ) {
        errNotes.push(`MAX_TOKENS v ${payload.maxTokensStep.trim()}`);
      }
      const errDiag =
        errNotes.length > 0
          ? normalizeAiDiagnostics({
              modelUsed: payload?.modelUsed || 'gemini-4-neon',
              confidence: 'low',
              diagnosticNotes: errNotes,
            })
          : null;
      return buildEmptyErrorResult('api-error', serverErrMsg, {
        viaServer: true,
        ...(errNotes.length > 0 ? { diagnosticNotes: errNotes } : {}),
        ...(errDiag ? { aiDiagnostics: errDiag } : {}),
      });
    }

    if (
      !payload ||
      !payload.result ||
      typeof payload.result !== 'object' ||
      Array.isArray(payload.result) ||
      Object.keys(payload.result).length === 0
    ) {
      return buildEmptyErrorResult(
        'api-error',
        payload?.error || 'Server vrátil neúplnú odpoveď z AI služby. Skús analýzu znova.',
        { viaServer: true }
      );
    }

    const quotaInfo = {
      unlimited: Boolean(payload?.unlimited),
      remaining: typeof payload?.remaining === 'number' ? payload.remaining : null,
      limit: payload?.limit ?? DEFAULT_DAILY_LIMIT,
    };
    setDailyQuotaSnapshot(user, quotaInfo);

    const resolvedModelUsed =
      payload?.modelUsed || payload?.usedModel || 'gemini-4-neon';
    const resolvedStep1Model =
      payload?.step1Model || payload?.pipeline?.step1Model || null;
    const resolvedStep2Model =
      payload?.step2Model !== undefined
        ? payload.step2Model
        : payload?.pipeline?.step2Model !== undefined
        ? payload.pipeline.step2Model
        : undefined;
    const resolvedTokenUsage =
      payload?.tokenUsage || payload?.pipeline?.tokenUsage || null;
    const resolvedInputImages =
      payload?.inputImages || payload?.pipeline?.inputImages || null;
    const resolvedConfidenceBreakdown =
      payload?.confidenceBreakdown ||
      payload?.pipeline?.step1?.confidenceBreakdown ||
      null;
    const resolvedVisibleText = Array.isArray(payload?.visibleText)
      ? payload.visibleText
      : Array.isArray(payload?.pipeline?.step1?.visibleText)
      ? payload.pipeline.step1.visibleText
      : null;
    const resolvedDeterministicOverride =
      payload?.deterministicOverride ||
      payload?.pipeline?.deterministicOverride ||
      null;
    const resolvedAlternativeSubcategories = Array.isArray(
      payload?.alternativeSubcategories
    )
      ? payload.alternativeSubcategories
      : Array.isArray(payload?.result?.alternativeSubcategories)
      ? payload.result.alternativeSubcategories
      : null;
    const resolvedCandidateModels = Array.isArray(payload?.candidateModels)
      ? payload.candidateModels
      : Array.isArray(payload?.result?.candidateModels)
      ? payload.result.candidateModels
      : null;
    const resolvedPhotoTip =
      typeof payload?.photoTip === 'string' && payload.photoTip.trim()
        ? payload.photoTip.trim()
        : typeof payload?.result?.photoTip === 'string' && payload.result.photoTip.trim()
        ? payload.result.photoTip.trim()
        : null;
    const resolvedBothPhotosValid =
      typeof payload?.bothPhotosValidMachine === 'boolean'
        ? payload.bothPhotosValidMachine
        : typeof payload?.result?.bothPhotosValidMachine === 'boolean'
        ? payload.result.bothPhotosValidMachine
        : undefined;

    return normalizeParsedMachine(
      payload.result,
      resolvedModelUsed,
      {
        viaServer: true,
        modelUsed: resolvedModelUsed,
        ...(resolvedStep1Model ? { step1Model: resolvedStep1Model } : {}),
        ...(resolvedStep2Model !== undefined
          ? { step2Model: resolvedStep2Model }
          : {}),
        ...(resolvedTokenUsage ? { tokenUsage: resolvedTokenUsage } : {}),
        escalated: Boolean(payload?.escalated),
        confidenceLevel: payload?.confidence,
        ...(resolvedConfidenceBreakdown
          ? { confidenceBreakdown: resolvedConfidenceBreakdown }
          : {}),
        ...(resolvedVisibleText !== null
          ? { visibleText: resolvedVisibleText }
          : {}),
        visualClues: payload?.visualClues,
        rebrickableStatus: payload?.pipeline?.rebrickable?.status || null,
        ...(payload?.pipeline?.rebrickable?.rateLimited
          ? { rebrickableRateLimited: true }
          : {}),
        ...(payload?.pipeline?.rebrickable?.localCatalogHit
          ? { rebrickableLocalHit: true }
          : {}),
        ...(payload?.pipeline?.rebrickable?.cacheHit
          ? { rebrickableCacheHit: true }
          : {}),
        ...(payload?.pipeline?.rebrickable?.method
          ? { rebrickableMethod: payload.pipeline.rebrickable.method }
          : {}),
        ...(payload?.pipeline?.rebrickable?.query
          ? { rebrickableQuery: payload.pipeline.rebrickable.query }
          : {}),
        ...(Array.isArray(payload?.pipeline?.rebrickable?.checkedSetNums) &&
        payload.pipeline.rebrickable.checkedSetNums.length > 0
          ? { rebrickableCheckedSetNums: payload.pipeline.rebrickable.checkedSetNums }
          : {}),
        ...(payload?.pipeline?.rebrickable?.lookupSource
          ? { rebrickableLookupSource: payload.pipeline.rebrickable.lookupSource }
          : {}),
        ...(typeof payload?.pipeline?.rebrickable?.requestCount === 'number'
          ? { rebrickableRequestCount: payload.pipeline.rebrickable.requestCount }
          : {}),
        ...(payload?.pipeline?.rebrickable?.appliedFilters
          ? { rebrickableFilters: payload.pipeline.rebrickable.appliedFilters }
          : {}),
        ...(payload?.legoWebSearchUsed || payload?.pipeline?.rebrickable?.webSearch?.used
          ? { legoWebSearchUsed: true }
          : {}),
        ...(payload?.legoWebSearch || payload?.pipeline?.rebrickable?.webSearch
          ? {
              legoWebSearch:
                payload?.legoWebSearch || payload?.pipeline?.rebrickable?.webSearch,
            }
          : {}),
        ...(typeof (payload?.step2BudgetRemainingMs ??
          payload?.pipeline?.step2BudgetRemainingMs) === 'number'
          ? {
              step2BudgetRemainingMs:
                payload?.step2BudgetRemainingMs ??
                payload?.pipeline?.step2BudgetRemainingMs,
            }
          : {}),
        ...(resolvedInputImages ? { inputImages: resolvedInputImages } : {}),
        ...(resolvedDeterministicOverride
          ? { deterministicOverride: resolvedDeterministicOverride }
          : {}),
        ...(resolvedAlternativeSubcategories &&
        resolvedAlternativeSubcategories.length > 0
          ? { alternativeSubcategories: resolvedAlternativeSubcategories }
          : {}),
        ...(resolvedCandidateModels && resolvedCandidateModels.length > 0
          ? { candidateModels: resolvedCandidateModels }
          : {}),
        photoTip: resolvedPhotoTip,
        ...(typeof resolvedBothPhotosValid === 'boolean'
          ? { bothPhotosValidMachine: resolvedBothPhotosValid }
          : {}),
        ...(payload?.isAmbiguityRetry
          ? {
              isAmbiguityRetry: true,
              freeRetryGranted: Boolean(payload?.freeRetryGranted),
            }
          : {}),
        ...(typeof payload?.ambiguityRetryToken === 'string' &&
        payload.ambiguityRetryToken.trim()
          ? { ambiguityRetryToken: payload.ambiguityRetryToken.trim() }
          : {}),
        ...(Array.isArray(payload?.diagnosticNotes) &&
        payload.diagnosticNotes.length > 0
          ? { diagnosticNotes: payload.diagnosticNotes }
          : {}),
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
  fallbackUser = null,
  cropOptions = null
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
      return identifyViaServerEndpoint(
        currentUser,
        base64Jpeg,
        mimeType,
        cropOptions
      );
    }
    return buildEmptyErrorResult(
      'missing-key',
      `Pre automatické rozpoznanie stroja sa prihlás cez Google účet (${DEFAULT_DAILY_LIMIT} AI rozpoznaní denne zdarma) alebo zadaj vlastný API kľúč.`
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

  const cleanSecondaryB64 =
    typeof cropOptions?.secondaryImageBase64 === 'string'
      ? cropOptions.secondaryImageBase64.trim()
      : '';
  const cleanSecondaryMime =
    (typeof cropOptions?.secondaryMimeType === 'string' &&
      cropOptions.secondaryMimeType.trim()) ||
    'image/jpeg';
  const cleanCropB64 = cleanSecondaryB64
    ? ''
    : typeof cropOptions?.cropImageBase64 === 'string'
    ? cropOptions.cropImageBase64.trim()
    : '';
  const cleanCropMime =
    (typeof cropOptions?.cropMimeType === 'string' && cropOptions.cropMimeType.trim()) ||
    'image/jpeg';
  const extraImagesInstruction = cleanSecondaryB64
    ? '\n\nVSTUPNÉ OBRÁZKY (2 fotografie toho istého stroja): Prvý obrázok je pôvodný záber stroja a druhý obrázok je ďalší uhol alebo bližší detail toho istého stroja. Vyhodnoť oba zábery spoločne pre čo najpresnejšie určenie typu, značky a modelu.'
    : cleanCropB64
    ? '\n\nVSTUPNÉ OBRÁZKY: Prvý obrázok je celkový záber stroja (pre určenie typu a mierky), druhý obrázok je zväčšený detail stredu tej istej fotky (použi ho na presné prečítanie loga, značky, čísla modelu a nápisov).'
    : '';
  const promptText = `${buildMachineVisionPrompt()}${extraImagesInstruction}`;
  let lastError = null;

  for (const modelId of candidateIds.slice(0, 4)) {
    try {
      const endpoint = `${BASE_URL}/models/${encodeURIComponent(
        modelId
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const buildBody = ({
        includeTemperature = true,
        includeResponseSchema = true,
        includeThinking = modelId === 'gemini-4-neon',
        includeMaxOutputTokens = true,
      } = {}) => {
        const parts = [
          { text: promptText },
          {
            inlineData: {
              mimeType,
              data: base64Jpeg,
            },
          },
        ];
        if (cleanSecondaryB64) {
          parts.push({
            inlineData: {
              mimeType: cleanSecondaryMime,
              data: cleanSecondaryB64,
            },
          });
        } else if (cleanCropB64) {
          parts.push({
            inlineData: {
              mimeType: cleanCropMime,
              data: cleanCropB64,
            },
          });
        }
        return {
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
          generationConfig: {
            ...(includeTemperature ? { temperature: 0.15 } : {}),
            ...(includeThinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
            ...(includeMaxOutputTokens ? { maxOutputTokens: 8192 } : {}),
            responseMimeType: 'application/json',
            ...(includeResponseSchema ? { responseSchema: VISION_RESPONSE_SCHEMA } : {}),
          },
        };
      };

      const doFetch = (opts) =>
        fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(buildBody(opts)),
        });

      let reqOpts = {
        includeTemperature: true,
        includeResponseSchema: true,
        includeThinking: modelId === 'gemini-4-neon',
        includeMaxOutputTokens: true,
      };
      let res = await doFetch(reqOpts);

      if (!res.ok && res.status === 400) {
        const errPayload400 = await res.json().catch(() => ({}));
        const msg400 = errPayload400?.error?.message || '';
        const stripTemp = /temperature|sampling/i.test(msg400) && reqOpts.includeTemperature;
        const stripSchema =
          /schema|nullable|response_schema|responseSchema/i.test(msg400) &&
          reqOpts.includeResponseSchema;
        const stripThinking = /thinking/i.test(msg400) && reqOpts.includeThinking;
        const stripMaxTokens =
          /maxOutputTokens|max_output_tokens/i.test(msg400) &&
          reqOpts.includeMaxOutputTokens;
        if (stripTemp || stripSchema || stripThinking || stripMaxTokens) {
          reqOpts = {
            includeTemperature: stripTemp ? false : reqOpts.includeTemperature,
            includeResponseSchema: stripSchema ? false : reqOpts.includeResponseSchema,
            includeThinking: stripThinking ? false : reqOpts.includeThinking,
            includeMaxOutputTokens: stripMaxTokens
              ? false
              : reqOpts.includeMaxOutputTokens,
          };
          res = await doFetch(reqOpts);
        } else {
          const formatted = formatGoogleApiError(res, errPayload400);
          lastError = new Error(`Model ${modelId} — ${formatted}`);
          continue;
        }
      }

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

      const json = await res.json().catch(() => null);
      if (!json || typeof json !== 'object') {
        throw new Error(`Model ${modelId} vrátil neplatnú JSON odpoveď.`);
      }
      if (json?.promptFeedback?.blockReason) {
        throw new Error(
          `Model ${modelId} zablokoval požiadavku (${json.promptFeedback.blockReason}).`
        );
      }
      const candidate = json?.candidates?.[0];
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

      let parsed = null;
      let parseErr = null;
      try {
        parsed = parseJsonResponseSafely(nonThoughtTexts.join('\n'));
      } catch (e) {
        parseErr = e;
      }
      if (!parsed) {
        for (let i = nonThoughtTexts.length - 1; i >= 0; i -= 1) {
          try {
            parsed = parseJsonResponseSafely(nonThoughtTexts[i]);
            break;
          } catch (e) {
            parseErr = e;
          }
        }
      }
      if (!parsed) {
        throw parseErr || new Error(`Model ${modelId} nevrátil platný JSON objekt.`);
      }

      const directUsage =
        json?.usageMetadata && typeof json.usageMetadata === 'object'
          ? {
              step1: {
                model: modelId,
                ...(reqOpts.includeThinking ? { thinkingLevel: 'low' } : {}),
                ...(typeof json.usageMetadata.promptTokenCount === 'number'
                  ? { promptTokenCount: json.usageMetadata.promptTokenCount }
                  : {}),
                ...(typeof json.usageMetadata.candidatesTokenCount === 'number'
                  ? { candidatesTokenCount: json.usageMetadata.candidatesTokenCount }
                  : {}),
                ...(typeof json.usageMetadata.thoughtsTokenCount === 'number'
                  ? { thoughtsTokenCount: json.usageMetadata.thoughtsTokenCount }
                  : {}),
                ...(typeof json.usageMetadata.totalTokenCount === 'number'
                  ? { totalTokenCount: json.usageMetadata.totalTokenCount }
                  : {}),
              },
            }
          : null;

      return normalizeParsedMachine(parsed, modelId, {
        viaServer: false,
        ...(directUsage ? { tokenUsage: directUsage } : {}),
      });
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
