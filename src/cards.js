/**
 * 58-kartový systém zberateľských kariet pre aplikáciu Garáž strojov (3 úrovne, bez 4-strojových kariet):
 * - Bronzová ★ (`bronze`, 18 kariet) — Karty strojov (Prvé úlovky, 1 stroj):
 *   Odomykajú sa nezávisle po 1. stroji v kategórii a NEZAMYKAJÚ stroj pre čaty.
 * - Strieborná ★★ (`silver`, 25 kariet) — Dvojčlenné čaty (2 rôzne stroje):
 *   Prísne 1:1 zamykanie použitých strojov, každá karta maximálne 1×.
 * - Zlatá ★★★ (`gold`, 15 kariet) — Trojčlenné čaty (3 rôzne stroje):
 *   Prísne 1:1 zamykanie použitých strojov, každá karta maximálne 1×.
 *
 * Priorita vyhodnocovania čiat: `gold` (3 stroje) → `silver` (2 stroje).
 * Hračky, LEGO a zaparkované stroje (`Parkovisko` / `garage_full`) sú z kariet aj trofejí vylúčené.
 */

import {
  ALL_SUBCATEGORIES,
  GROUP_IDS,
  getMachineEntries,
  isYellowParkedMachine,
  normalizeSlovakKey,
  resolveSubcategoryById,
} from './categories.js';

const SUB_META_BY_ID = new Map(ALL_SUBCATEGORIES.map((s) => [s.icon, s]));
const REAL_GROUP_ID_SET = new Set(GROUP_IDS);

export const CARD_FRAME_BY_RARITY = Object.freeze({
  bronze: '/cards/frames/frame-bronze.png',
  silver: '/cards/frames/frame-silver.png',
  gold: '/cards/frames/frame-gold.png',
  diamond: '/cards/frames/frame-diamond.png',
});

export const MEDALLION_RING_PATH = '/cards/frames/medallion-ring.png';

/**
 * 18 archetypov pracovných strojov presne namapovaných na `src/categories.js`
 * a na 18 medailónov v `public/cards/medallions/`.
 */
export const MACHINE_ARCHETYPES = Object.freeze({
  bager: Object.freeze({
    id: 'bager',
    label: 'Bager',
    medallion: '/cards/medallions/bager.png',
    subcategoryIds: Object.freeze(['sub-bagre']),
  }),
  sklapac: Object.freeze({
    id: 'sklapac',
    label: 'Sklápač',
    medallion: '/cards/medallions/sklapac.png',
    subcategoryIds: Object.freeze(['sub-sklapace']),
  }),
  nakladac: Object.freeze({
    id: 'nakladac',
    label: 'Čelný nakladač',
    medallion: '/cards/medallions/nakladac.png',
    subcategoryIds: Object.freeze(['sub-nakladace']),
  }),
  domiesavac: Object.freeze({
    id: 'domiesavac',
    label: 'Domiešavač',
    medallion: '/cards/medallions/domiesavac.png',
    subcategoryIds: Object.freeze(['sub-miesacky-beton']),
  }),
  kamion: Object.freeze({
    id: 'kamion',
    label: 'Kamión / valník s rukou',
    medallion: '/cards/medallions/kamion.png',
    subcategoryIds: Object.freeze(['sub-kamiony-valniky']),
  }),
  vozik: Object.freeze({
    id: 'vozik',
    label: 'Vysokozdvižný vozík',
    medallion: '/cards/medallions/vozik.png',
    subcategoryIds: Object.freeze(['sub-voziky']),
  }),
  valec: Object.freeze({
    id: 'valec',
    label: 'Cestný valec',
    medallion: '/cards/medallions/valec.png',
    subcategoryIds: Object.freeze(['sub-valce-cestari']),
    excludePattern: /\b(finiser\w*|asfaltovac\w*|paver)\b/,
  }),
  finiser: Object.freeze({
    id: 'finiser',
    label: 'Finišer',
    medallion: '/cards/medallions/finiser.png',
    subcategoryIds: Object.freeze(['sub-valce-cestari']),
    keywordPattern: /\b(finiser\w*|asfalt\w*|paver|vogele|voegele|dynapac\s*f)\b/,
  }),
  zeriav: Object.freeze({
    id: 'zeriav',
    label: 'Žeriav',
    medallion: '/cards/medallions/zeriav.png',
    subcategoryIds: Object.freeze(['sub-zeriavy-plosiny']),
    excludePattern: /\b(plosin\w*|noznicov\w*|montazn\w*|boom\s*lift|scissor\s*lift|genie|jlg|haulotte)\b/,
  }),
  plosina: Object.freeze({
    id: 'plosina',
    label: 'Vysokozdvižná plošina',
    medallion: '/cards/medallions/plosina.png',
    subcategoryIds: Object.freeze(['sub-zeriavy-plosiny']),
    keywordPattern: /\b(plosin\w*|noznicov\w*|montazn\w*|zdvihac\w*\s+plosin\w*|boom\s*lift|scissor\s*lift|genie|jlg|haulotte)\b/,
  }),
  pluh: Object.freeze({
    id: 'pluh',
    label: 'Snežný pluh / posýpač',
    medallion: '/cards/medallions/pluh.png',
    subcategoryIds: Object.freeze(['sub-snezne-pluhy']),
  }),
  ratrak: Object.freeze({
    id: 'ratrak',
    label: 'Ratrak',
    medallion: '/cards/medallions/ratrak.png',
    subcategoryIds: Object.freeze(['sub-ratraky']),
  }),
  smetiarske: Object.freeze({
    id: 'smetiarske',
    label: 'Smetiarske auto',
    medallion: '/cards/medallions/smetiarske.png',
    subcategoryIds: Object.freeze(['sub-smetiari']),
  }),
  zametacie: Object.freeze({
    id: 'zametacie',
    label: 'Zametacie auto',
    medallion: '/cards/medallions/zametacie.png',
    subcategoryIds: Object.freeze(['sub-zametacie']),
  }),
  traktor: Object.freeze({
    id: 'traktor',
    label: 'Traktor',
    medallion: '/cards/medallions/traktor.png',
    subcategoryIds: Object.freeze(['sub-traktory']),
  }),
  kombajn: Object.freeze({
    id: 'kombajn',
    label: 'Kombajn',
    medallion: '/cards/medallions/kombajn.png',
    subcategoryIds: Object.freeze(['sub-kombajny']),
  }),
  lesny_traktor: Object.freeze({
    id: 'lesny_traktor',
    label: 'Lesný traktor / vyvážačka',
    medallion: '/cards/medallions/lesny-traktor.png',
    subcategoryIds: Object.freeze(['sub-lesne-stroje']),
    excludePattern: /\b(zvoz\s+dreva|lesovoz\w*|klaniciak\w*|timber\s*truck|logging\s*truck)\b/,
  }),
  zvoz_dreva: Object.freeze({
    id: 'zvoz_dreva',
    label: 'Auto na zvoz dreva',
    medallion: '/cards/medallions/zvoz-dreva.png',
    subcategoryIds: Object.freeze(['sub-lesne-stroje', 'sub-kamiony-valniky']),
    keywordPattern: /\b(zvoz\s+dreva|drev\w*|lesovoz\w*|klaniciak\w*|timber\s*truck|logging\s*truck|gulat\w*)\b/,
  }),
});

function makeSlot(archetypeKey) {
  const spec = MACHINE_ARCHETYPES[archetypeKey];
  if (!spec) {
    throw new Error(`Unknown machine archetype: ${archetypeKey}`);
  }
  return Object.freeze({
    id: spec.id,
    label: spec.label,
    medallion: spec.medallion,
    subcategoryIds: spec.subcategoryIds,
    ...(spec.keywordPattern ? { keywordPattern: spec.keywordPattern } : {}),
    ...(spec.excludePattern ? { excludePattern: spec.excludePattern } : {}),
  });
}

function makeMachineCard(
  id,
  name,
  emoji,
  archetypeKey,
  description,
  howItHelps,
  capabilities,
  storyIcon,
  capabilityIcons
) {
  return Object.freeze({
    id,
    name,
    emoji,
    kind: 'machine',
    tier: 'bronze',
    rarity: 'bronze',
    locksMachines: false,
    art: `/cards/art/${id}.webp`,
    description,
    howItHelps,
    capabilities: Object.freeze([...capabilities]),
    storyIcon,
    capabilityIcons: Object.freeze([...capabilityIcons]),
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([makeSlot(archetypeKey)]),
  });
}

function makeCrewCard(id, name, emoji, rarity, archetypeKeys, description) {
  return Object.freeze({
    id,
    name,
    emoji,
    kind: 'crew',
    tier: rarity,
    rarity,
    locksMachines: true,
    art: `/cards/art/${id}.webp`,
    description,
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze(archetypeKeys.map(makeSlot)),
  });
}

/**
 * 18 bronzových kariet strojov („Prvé úlovky“, 1 stroj, NEZAMYKAJÚ stroj pre čaty).
 */
export const MACHINE_CARDS = Object.freeze([
  makeMachineCard(
    'first_bager',
    'Prvý bager',
    '⛏️',
    'bager',
    'Tvoj prvý bager v garáži — základ každého výkopu.',
    'Na stavbe je prvým pomocníkom pri každom výkope. Svojím dlhým ramenom a silnou lyžicou so zubami ľahko rozryje tvrdú zeminu, vyberie ťažké kamene a pripraví priestor pre základy domu či nové potrubie.',
    [
      'Vykope hlboké jamy, základy domov a rovné ryhy',
      'Otočí hornú kabínu s ramenom o celých 360° na jednom mieste',
      'Vymení lyžicu za búracie kladivo alebo drapák na balvany',
    ],
    'hardhat',
    ['bucket-dig', 'rotate-360', 'breaker-tool']
  ),
  makeMachineCard(
    'first_sklapac',
    'Prvý sklápač',
    '🚛',
    'sklapac',
    'Tvoj prvý sklápač pripravený odviezť hlinu a štrk.',
    'Je neúnavný nosič sypkého nákladu medzi lomom a stavbou. Odvezie tony zeminy, štrku, piesku či kameňa aj po rozbahnenom teréne a na mieste všetko vyloží za pár sekúnd.',
    [
      'Vyklopí celú korbu dozadu alebo do boku pomocou silného piestu',
      'Zvládne strmé rampy v lome aj rozbité staveniskové cesty',
      'Odváža vykopanú hlinu od bagra a priváža čerstvý štrk',
    ],
    'hardhat',
    ['tilt-dump', 'mountain-slope', 'gravel-haul']
  ),
  makeMachineCard(
    'first_nakladac',
    'Prvý čelný nakladač',
    '🪨',
    'nakladac',
    'Tvoj prvý čelný nakladač na naberanie materiálu.',
    'Udržiava na stavbe poriadok a bleskovo presúva veľké kopy materiálu. Jeho široká predná lyžica naberie naraz kopu piesku či štrku a vysype ju priamo do korby sklápača.',
    [
      'Naberie veľké množstvo sypkého materiálu jediným záberom',
      'Zlomí sa v strede kĺbového podvozku a otočí na malom priestore',
      'Rozhrnie a zarovná zeminu alebo naloží palety so špeciálnymi vidlami',
    ],
    'hardhat',
    ['wide-scoop', 'articulated-turn', 'level-ground']
  ),
  makeMachineCard(
    'first_domiesavac',
    'Prvý domiešavač',
    '🧱',
    'domiesavac',
    'Tvoj prvý domiešavač s čerstvým betónom.',
    'Funguje ako pojazdná miešačka, ktorá privezie tekutý betón čerstvý priamo z betonárne. Počas celej jazdy sa jeho veľký bubon pomaly krúti, aby betón po ceste nestuhol.',
    [
      'Nepretržite mieša betón v otáčajúcom sa bubne vnútornými špirálami',
      'Vyleje betón presne do základov po kovovom výsypnom žľabe',
      'Priamo na stavbe pridá vodu zo svojej nádrže a po práci opláchne žľab',
    ],
    'hardhat',
    ['mixer-spin', 'pour-chute', 'water-drop']
  ),
  makeMachineCard(
    'first_kamion',
    'Prvý kamión s rukou',
    '🚚',
    'kamion',
    'Tvoj prvý kamión alebo valník s hydraulickou rukou.',
    'Spája nákladné auto a malý žeriav do jedného šikovného stroja. Privezie palety s tehlami, dlažbou alebo drevom a vlastnou hydraulickou rukou ich hneď vyloží presne tam, kde ich murári potrebujú.',
    [
      'Vysunie pevné podperné nohy, aby sa auto pri zdvíhaní neprevrátilo',
      'Zdvíha ťažké palety cez plot alebo na poschodie pomocou kĺbovej ruky',
      'Sklopí bočnice korby a bezpečne prevezie rozmerný stavebný materiál',
    ],
    'cargo-box',
    ['stabilizer-legs', 'crane-arm', 'pallet-cargo']
  ),
  makeMachineCard(
    'first_vozik',
    'Prvý vysokozdvižný vozík',
    '📦',
    'vozik',
    'Tvoj prvý vysokozdvižný vozík do skladu a dvora.',
    'Šikovný pomocník v skladoch, stavebninách aj na pevných plochách stavieb. Svojimi oceľovými vidlami naberie ťažké palety, bezpečne ich prevezie a presne uloží aj vysoko do regálov.',
    [
      'Zdvíha ťažký náklad vysoko po zvislom stožiari s reťazami',
      'Otočí sa zadnými riadenými kolesami takmer na mieste v úzkej uličke',
      'Vyváži ťažkú paletu vpredu vďaka masívnemu zadnému protizávažiu',
    ],
    'warehouse',
    ['fork-lift-up', 'tight-turn', 'balance-weight']
  ),
  makeMachineCard(
    'first_valec',
    'Prvý cestný valec',
    '🛞',
    'valec',
    'Tvoj prvý cestný valec na uhladenie asfaltu.',
    'Keď treba spevniť podklad pod novú cestu, chodník alebo cyklotrasu, nastúpi cestný valec. Svojou hmotnosťou a vibráciami utlačí štrk aj horúci asfalt do dokonale rovného a pevného povrchu.',
    [
      'Hutní štrk, zeminu aj čerstvý asfalt ťažkým oceľovým bubnom',
      'Zapína vibrácie bubna, aby sa vrstvy kameňa a asfaltu pevne spojili',
      'Kropí bubon vodou zo zabudovanej nádrže, aby sa naň asfalt nelepil',
    ],
    'road-cone',
    ['roller-drum', 'vibration-wave', 'water-spray']
  ),
  makeMachineCard(
    'first_finiser',
    'Prvý finišer',
    '🛣️',
    'finiser',
    'Tvoj prvý cestný finišer na pokládku asfaltu.',
    'Hlavný majster pokládky nových ciest a diaľnic. Do prednej násypky preberie horúcu asfaltovú zmes zo sklápača a za sebou rovnomerne rozprestrie hladký koberec novej vozovky.',
    [
      'Prijíma horúci asfalt od cúvajúceho sklápača aj za pomalej jazdy',
      'Rovnomerne rozkladá a predhutňuje pás asfaltu na presnú šírku a hrúbku',
      'Plynulo kopíruje sklon cesty, aby na nej nestála dažďová voda',
    ],
    'road-cone',
    ['heat-steam', 'asphalt-layer', 'road-slope']
  ),
  makeMachineCard(
    'first_zeriav',
    'Prvý žeriav',
    '🏗️',
    'zeriav',
    'Tvoj prvý žeriav na dvíhanie ťažkých nosníkov.',
    'Silák na kolesách, ktorý dosiahne vysoko nad strechy a stromy. Dvíha ťažké oceľové nosníky, drevené krovy, panely aj menšie stroje na miesta, kam sa žiadne iné auto nedostane.',
    [
      'Vysúva dlhočizné teleskopické rameno desiatky metrov do výšky',
      'Rozkladá masívne podpery s podložkami pre dokonalú stabilitu',
      'Presne zavesí a prenesie mnohotonový náklad na oceľových lanách s hákom',
    ],
    'hardhat',
    ['boom-extend', 'stabilizer-legs', 'crane-hook']
  ),
  makeMachineCard(
    'first_plosina',
    'Prvá vysokozdvižná plošina',
    '🪜',
    'plosina',
    'Tvoja prvá pracovná plošina pre prácu vo výškach.',
    'Bezpečne vyvezie pracovníkov do výšky pri oprave lámp, strihaní stromov v parku či montáži na fasádach. Pracovník v koši má náradie poruke a pohyb si ovláda priamo zhora.',
    [
      'Vyzdvihne pracovníka v bezpečnom koši so zábradlím vysoko nad zem',
      'Natiahne sa ponad prekážky vďaka kĺbovo-teleskopickému ramenu',
      'Ovláda každý pohyb plynulo priamo z ovládacieho pultu v koši',
    ],
    'hardhat',
    ['safety-basket', 'knuckle-reach', 'joystick-control']
  ),
  makeMachineCard(
    'first_pluh',
    'Prvý snežný pluh',
    '❄️',
    'pluh',
    'Tvoj prvý snežný pluh alebo sypač na zimné cesty.',
    'V zime udržiava cesty a horské priechody bezpečné a prejazdné. Širokou prednou radlicou odhŕňa hrubú vrstvu snehu na kraj cesty a zo zadného sypača rozhadzuje soľ či štrk proti poľadovici.',
    [
      'Natáča prednú radlicu doľava alebo doprava podľa smeru odhŕňania',
      'Prerazí aj vysoké naviate záveje na horských cestách',
      'Rovnomerne posýpa vozovku zmesou zo zadnej násypky s rozmetadlom',
    ],
    'snowflake',
    ['plow-angle', 'snow-drift', 'salt-spread']
  ),
  makeMachineCard(
    'first_ratrak',
    'Prvý ratrak',
    '🏔️',
    'ratrak',
    'Tvoj prvý horský ratrak na zasnežené svahy.',
    'Pracuje vysoko v horách na strmých zasnežených svahoch, kam bežné autá nevyjdú. Po celom dni lyžovania vyrovná zjazdovky, rozbije ľadové hrudy a pripraví hladký povrch na ďalšie ráno.',
    [
      'Vyšplhá sa po strmom svahu vďaka extra širokým zubatým pásom',
      'Zhrnie a rozhrnie kopy snehu polohovateľnou prednou radlicou',
      'Vytvorí za sebou typický vrúbkovaný „menčester“ zadnou hydraulickou frézou',
    ],
    'snowflake',
    ['steep-tracks', 'snow-blade', 'corduroy-lines']
  ),
  makeMachineCard(
    'first_smetiarske',
    'Prvé smetiarske auto',
    '♻️',
    'smetiarske',
    'Tvoje prvé smetiarske auto pre čisté ulice.',
    'Každý týždeň udržiava ulice čisté a odváža odpad aj triedené suroviny na spracovanie. Automaticky vysype ťažké kontajnery a odpad vnútri stlačí, aby sa ho do nadstavby zmestilo čo najviac.',
    [
      'Zdvíha a vysýpa popolnice aj veľké kontajnery hydraulickými ramenami',
      'Silným lisovacím štítom stláča odpad hlboko do uzavretej nadstavby',
      'Bezpečne odvezie veľké množstvo odpadu na zberný dvor či recykláciu',
    ],
    'recycle',
    ['bin-lift', 'compress-press', 'recycle']
  ),
  makeMachineCard(
    'first_zametacie',
    'Prvé zametacie auto',
    '🧹',
    'zametacie',
    'Tvoje prvé zametacie a čistiace auto.',
    'Stará sa o čisté chodníky, námestia a okraje ciest po zime, daždi aj na jeseň. Prednými rotujúcimi kefami vymetie prach, kamienky aj opadané lístie spod obrubníkov a rovno ich povysáva.',
    [
      'Vymetie špinu z rohov a obrubníkov dvoma kruhovými kotúčovými kefami',
      'Kropí cestu jemnou vodnou hmlou, aby sa pri zametaní neprášilo',
      'Nasaje lístie a nečistoty širokou sacou hubicou do zbernej nádrže',
    ],
    'sparkles',
    ['rotary-brush', 'water-spray', 'vacuum-suction']
  ),
  makeMachineCard(
    'first_traktor',
    'Prvý traktor',
    '🚜',
    'traktor',
    'Tvoj prvý poľnohospodársky traktor.',
    'Všestranný ťahúň na poli, vo vinohrade aj na dedine. Vďaka obrovským zadným kolesám s hlbokým vzorom sa nezaborí v blate a utiahne ťažkú vlečku aj desiatky rôznych poľnohospodárskych strojov.',
    [
      'Ťahá ťažké vlečky plné úrody, dreva alebo hliny',
      'Pripája pluh, sejačku, kosačku či obracačku na zadný trojbodový záves',
      'Poháňa prídavné stroje výkonom motora cez zadný kardanový hriadeľ',
    ],
    'wheat',
    ['tow-trailer', 'three-point-hitch', 'pto-gear']
  ),
  makeMachineCard(
    'first_kombajn',
    'Prvý kombajn',
    '🌾',
    'kombajn',
    'Tvoj prvý kombajn na letnú žatvu.',
    'Kráľ letnej žatvy, ktorý zvládne prácu celého tímu strojov naraz. Pokosí dozreté obilie, vymláti z klasov čisté zrno a slamu úhľadne uloží za sebou do riadku.',
    [
      'Širokou prednou lištou s prihŕňačom pokosí široký pás obilia',
      'Vnútri oddelí čisté zrno od pliev a slamy za nepretržitej jazdy',
      'Vysype plný zásobník zrna cez dlhú rúru priamo do idúcej vlečky',
    ],
    'wheat',
    ['cutter-reel', 'grain-separate', 'unload-spout']
  ),
  makeMachineCard(
    'first_lesny_traktor',
    'Prvý lesný traktor',
    '🌲',
    'lesny_traktor',
    'Tvoj prvý lesný traktor alebo vyvážačka do lesa.',
    'Silný lesný špecialista, ktorý sa prepletie medzi stromami v strmom a blatistom teréne. Hydraulickými kliešťami alebo navijakom vytiahne spílené kmene z hlbokého lesa až na cestu.',
    [
      'Vytiahne ťažkú guľatinu silnými zadnými kliešťami alebo navijakom',
      'Prekoná blato, korene a sneh s reťazami na obrovských lesných kolesách',
      'Odhrnie polámané konáre a zrovná lesnú zvážnicu prednou radlicou',
    ],
    'pine-tree',
    ['log-grapple', 'chain-wheel', 'front-blade']
  ),
  makeMachineCard(
    'first_zvoz_dreva',
    'Prvé auto na zvoz dreva',
    '🪵',
    'zvoz_dreva',
    'Tvoje prvé auto na zvoz guľatiny a dreva.',
    'Odváža vyťažené drevo z lesa až na pílu. Nad dlhou korbou s oceľovými klanicami má vlastnú silnú hydraulickú ruku s drapákom, ktorou si naloží aj vyloží celé kmene stromov.',
    [
      'Naloží ťažkú guľatinu bez cudzej pomoci vlastnou rukou s drapákom',
      'Bezpečne udrží vysokú hromadu dreva medzi oceľovými klanicami v tvare U',
      'Prejde naložený aj úzkymi horskými cestami a lesnými mostíkmi',
    ],
    'pine-tree',
    ['crane-arm', 'u-stakes', 'forest-bridge']
  ),
]);

/**
 * 25 strieborných kariet čiat (2 rôzne stroje, prísne 1:1 zamykanie).
 */
export const SILVER_CREW_CARDS = Object.freeze([
  makeCrewCard('excavation_duo', 'Výkopová dvojka', '⛏️', 'silver', ['bager', 'sklapac'], 'Bager vykope jamu a sklápač odvezie zeminu.'),
  makeCrewCard('loading_crew', 'Nakladacia čata', '🪨', 'silver', ['nakladac', 'sklapac'], 'Čelný nakladač naberie štrk a naloží ho na sklápač.'),
  makeCrewCard('material_transport', 'Doprava materiálu', '📦', 'silver', ['kamion', 'vozik'], 'Kamión dovezie palety a vysokozdvižný vozík ich vyloží.'),
  makeCrewCard('concrete_crew', 'Betonári', '🧱', 'silver', ['domiesavac', 'sklapac'], 'Domiešavač privezie betón a sklápač doplní piesok a štrk.'),
  makeCrewCard('road_crew', 'Cestári', '🛣️', 'silver', ['finiser', 'valec'], 'Finišer položí čerstvý asfalt a cestný valec ho uvalcuje.'),
  makeCrewCard('height_work', 'Výškové práce', '🏗️', 'silver', ['zeriav', 'plosina'], 'Žeriav dvíha nosníky a plošina uľahčuje montáž vo výške.'),
  makeCrewCard('winter_patrol', 'Zimná hliadka', '❄️', 'silver', ['pluh', 'ratrak'], 'Snežný pluh vyčistí horskú cestu a ratrak upraví svah.'),
  makeCrewCard('clean_city', 'Čisté mesto', '♻️', 'silver', ['smetiarske', 'zametacie'], 'Smetiarske a zametacie auto udržiavajú mesto čisté.'),
  makeCrewCard('field_crew', 'Poľná čata', '🌾', 'silver', ['kombajn', 'traktor'], 'Kombajn žne obilie a traktor odváža úrodu z poľa.'),
  makeCrewCard('forest_crew', 'Lesná čata', '🌲', 'silver', ['lesny_traktor', 'zvoz_dreva'], 'Lesný traktor stiahne kmene a auto na zvoz dreva ich odvezie.'),
  makeCrewCard('earthworks_duo', 'Terénne práce', '⛰️', 'silver', ['bager', 'nakladac'], 'Bager a čelný nakladač spolu zarovnajú stavenisko.'),
  makeCrewCard('road_prep', 'Príprava cesty', '🚧', 'silver', ['nakladac', 'valec'], 'Čelný nakladač rozhrnie štrk a valec zhutní podklad.'),
  makeCrewCard('asphalt_haul', 'Asfaltovanie', '🛣️', 'silver', ['finiser', 'sklapac'], 'Sklápač dodáva teplý asfalt priamo do finišera.'),
  makeCrewCard('concrete_lift', 'Betón z výšky', '🏗️', 'silver', ['domiesavac', 'zeriav'], 'Domiešavač namieša betón a žeriav ho vyzdvihne na poschodie.'),
  makeCrewCard('site_convoy', 'Stavebný konvoj', '🚚', 'silver', ['kamion', 'sklapac'], 'Kamión a sklápač zásobujú stavbu materiálom bez prestávky.'),
  makeCrewCard('pothole_repair', 'Oprava výtlkov', '🧹', 'silver', ['valec', 'zametacie'], 'Zametacie auto vyčistí cestu a cestný valec utlačí záplaty.'),
  makeCrewCard('street_maintenance', 'Údržba ulíc', '💡', 'silver', ['plosina', 'zametacie'], 'Plošina opravuje lampy a zametacie auto čistí chodníky.'),
  makeCrewCard('recycling_yard', 'Zberný dvor', '♻️', 'silver', ['smetiarske', 'vozik'], 'Smetiarske auto a vozík udržiavajú poriadok v zbernom dvore.'),
  makeCrewCard('winter_roads', 'Zimné cesty', '❄️', 'silver', ['pluh', 'sklapac'], 'Snežný pluh odhŕňa sneh a sklápač odváža snehové kopy.'),
  makeCrewCard('village_work', 'Dedinská výpomoc', '🚜', 'silver', ['traktor', 'bager'], 'Traktor a bager pomáhajú pri prácach okolo celej dediny.'),
  makeCrewCard('farm_yard', 'Práca na dvore', '🏡', 'silver', ['traktor', 'nakladac'], 'Traktor s čelným nakladačom obsluhujú celý hospodársky dvor.'),
  makeCrewCard('harvest_haul', 'Veľká žatva', '🌾', 'silver', ['kombajn', 'sklapac'], 'Kombajn sype obilie priamo do veľkého sklápača.'),
  makeCrewCard('forest_edge', 'Okraj lesa', '🌲', 'silver', ['lesny_traktor', 'traktor'], 'Lesný traktor a poľný traktor čistia okraj lesa po búrke.'),
  makeCrewCard('sawmill_crew', 'Píla a drevo', '🪵', 'silver', ['zvoz_dreva', 'vozik'], 'Auto privezie drevo na pílu a vysokozdvižný vozík zloží dosky.'),
  makeCrewCard('foundation_pour', 'Základové pásy', '🧱', 'silver', ['bager', 'domiesavac'], 'Bager vykope základové pásy a domiešavač ich hneď zaleje betónom.'),
]);

/**
 * 15 zlatých kariet čiat (3 rôzne stroje, prísne 1:1 zamykanie, vyhodnocované PRED striebornými).
 */
export const GOLD_CREW_CARDS = Object.freeze([
  makeCrewCard('heavy_trio', 'Ťažká stavbárska trojka', '🚧', 'gold', ['bager', 'nakladac', 'sklapac'], 'Bager, čelný nakladač a sklápač rozbehnú každú veľkú stavbu.'),
  makeCrewCard('foundation_team', 'Základy a betón', '🧱', 'gold', ['domiesavac', 'sklapac', 'bager'], 'Kompletná zostava pre výkop aj zaliatie pevných základov.'),
  makeCrewCard('highway_pavers', 'Diaľniční stavitelia', '🛣️', 'gold', ['finiser', 'valec', 'sklapac'], 'Finišer, cestný valec a sklápač stavajú novú diaľnicu.'),
  makeCrewCard('tower_assembly', 'Výšková montáž', '🏗️', 'gold', ['zeriav', 'plosina', 'kamion'], 'Kamión privezie konštrukciu, žeriav ju zdvihne a plošina namontuje.'),
  makeCrewCard('alpine_rescue', 'Horská zimná služba', '🏔️', 'gold', ['pluh', 'ratrak', 'sklapac'], 'Pluh, ratrak a sklápač zvládnu aj najväčšiu snehovú kalamitu.'),
  makeCrewCard('urban_care', 'Mestská údržba', '🏙️', 'gold', ['smetiarske', 'zametacie', 'plosina'], 'Trojica komunálnych strojov udržuje mesto čisté a rozsvietené.'),
  makeCrewCard('grain_harvest', 'Žatevná kampaň', '🌾', 'gold', ['kombajn', 'traktor', 'sklapac'], 'Kombajn, traktor a sklápač zvládnu celú letnú žatvu.'),
  makeCrewCard('deep_forest', 'Hlboký les', '🌲', 'gold', ['lesny_traktor', 'zvoz_dreva', 'traktor'], 'Kompletná lesná výprava do hlbokých hôr.'),
  makeCrewCard('structural_build', 'Hrubá stavba', '🏢', 'gold', ['zeriav', 'domiesavac', 'vozik'], 'Žeriav, domiešavač a vozík ťahajú hrubú stavbu do výšky.'),
  makeCrewCard('highway_base', 'Diaľničný násyp', '⛰️', 'gold', ['bager', 'nakladac', 'valec'], 'Bager, nakladač a cestný valec budujú pevný diaľničný násyp.'),
  makeCrewCard('logistics_yard', 'Logistický dvor', '📦', 'gold', ['kamion', 'vozik', 'nakladac'], 'Kamión, vozík a čelný nakladač obsluhujú rušný stavebný sklad.'),
  makeCrewCard('spring_roads', 'Jarná oprava ciest', '🧹', 'gold', ['pluh', 'zametacie', 'valec'], 'Po zime pluh, zametač a valec opravia všetky cesty.'),
  makeCrewCard('modern_sawmill', 'Moderná píla', '🪵', 'gold', ['zvoz_dreva', 'vozik', 'nakladac'], 'Zvoz dreva, vozík a nakladač na modernej drevárskej píle.'),
  makeCrewCard('sorting_center', 'Triediace centrum', '♻️', 'gold', ['smetiarske', 'vozik', 'kamion'], 'Smetiarske auto, vozík a kamión spracujú všetok recyklovaný materiál.'),
  makeCrewCard('farm_estate', 'Hospodársky dvor', '🚜', 'gold', ['kombajn', 'traktor', 'nakladac'], 'Kombajn, traktor a čelný nakladač tvoria srdce veľkej farmy.'),
]);

/**
 * 40 zamykacích kariet čiat (25 strieborných + 15 zlatých).
 * (Zachováva export `CREW_CARDS` pre kompatibilitu so zvyškom aplikácie.)
 */
export const CREW_CARDS = Object.freeze([
  ...SILVER_CREW_CARDS,
  ...GOLD_CREW_CARDS,
]);

/**
 * Kompletný 58-kartový katalóg: 18 bronzových + 25 strieborných + 15 zlatých kariet.
 */
export const ALL_CARDS = Object.freeze([
  ...MACHINE_CARDS,
  ...SILVER_CREW_CARDS,
  ...GOLD_CREW_CARDS,
]);

export const MACHINE_CARD_BY_ID = new Map(MACHINE_CARDS.map((card) => [card.id, card]));
export const CREW_CARD_BY_ID = new Map(CREW_CARDS.map((card) => [card.id, card]));
export const CARD_BY_ID = new Map(ALL_CARDS.map((card) => [card.id, card]));

/**
 * Spätná kompatibilita starších slovenských ID kariet z Fázy 1/2A → nové ID.
 */
export const LEGACY_CARD_ID_ALIASES = Object.freeze({
  'vykopova-dvojka': 'excavation_duo',
  'nakladacia-cata': 'loading_crew',
  betonari: 'concrete_crew',
  'doprava-materialu': 'material_transport',
  cestari: 'road_crew',
  'vyskove-prace': 'height_work',
  'zimna-hliadka': 'winter_patrol',
  'ciste-mesto': 'clean_city',
  'polna-cata': 'field_crew',
  'lesna-cata': 'forest_crew',
  'tazka-stavbarska-trojka': 'heavy_trio',
});

export function resolveCrewCardId(cardId) {
  if (typeof cardId !== 'string') return '';
  const clean = cardId.trim();
  if (!clean) return '';
  if (CREW_CARD_BY_ID.has(clean)) return clean;
  return LEGACY_CARD_ID_ALIASES[clean] || clean;
}

/**
 * 5 jedinečných trofejných pečatí (1×) pre reálne stroje v garáži.
 */
export const TROPHY_CARDS = Object.freeze([
  Object.freeze({
    id: 'prvy-ulovok',
    name: 'Prvý úlovok',
    emoji: '🏅',
    description: 'Ulož svoj prvý skutočný pracovný stroj do garáže.',
    repeatable: false,
    maxCount: 1,
    target: 1,
  }),
  Object.freeze({
    id: 'flotila-znacky',
    name: 'Flotila značky',
    emoji: '🚩',
    description: 'Nazbieraj aspoň 4 skutočné stroje rovnakej značky.',
    repeatable: false,
    maxCount: 1,
    target: 4,
  }),
  Object.freeze({
    id: 'kral-jednej-znacky',
    name: 'Kráľ jednej značky',
    emoji: '👑',
    description: 'Nazbieraj aspoň 8 skutočných strojov rovnakej značky.',
    repeatable: false,
    maxCount: 1,
    target: 8,
  }),
  Object.freeze({
    id: 'prieskumnik-okolia',
    name: 'Prieskumník okolia',
    emoji: '🧭',
    description: 'Objav stroje na 15 rôznych GPS lokalitách.',
    repeatable: false,
    maxCount: 1,
    target: 15,
  }),
  Object.freeze({
    id: 'velky-sef-garaze',
    name: 'Veľký šéf garáže',
    emoji: '🏆',
    description: 'Nazbieraj 25 skutočných strojov naprieč aspoň 5 rôznymi kategóriami.',
    repeatable: false,
    maxCount: 1,
    target: 25,
    targetCategories: 5,
  }),
]);

export const TROPHY_CARD_BY_ID = new Map(TROPHY_CARDS.map((card) => [card.id, card]));

const CANONICAL_BRAND_ALIASES = new Map([
  ['cat', 'CAT'],
  ['caterpillar', 'CAT'],
  ['jcb', 'JCB'],
  ['volvo', 'Volvo'],
  ['liebherr', 'Liebherr'],
  ['komatsu', 'Komatsu'],
  ['hitachi', 'Hitachi'],
  ['kubota', 'Kubota'],
  ['bobcat', 'Bobcat'],
  ['takeuchi', 'Takeuchi'],
  ['yanmar', 'Yanmar'],
  ['wacker neuson', 'Wacker Neuson'],
  ['neuson', 'Wacker Neuson'],
  ['case', 'Case'],
  ['case ih', 'Case IH'],
  ['new holland', 'New Holland'],
  ['john deere', 'John Deere'],
  ['fendt', 'Fendt'],
  ['claas', 'CLAAS'],
  ['zetor', 'Zetor'],
  ['massey ferguson', 'Massey Ferguson'],
  ['deutz fahr', 'Deutz-Fahr'],
  ['valtra', 'Valtra'],
  ['man', 'MAN'],
  ['mercedes', 'Mercedes-Benz'],
  ['mercedes benz', 'Mercedes-Benz'],
  ['scania', 'Scania'],
  ['tatra', 'Tatra'],
  ['iveco', 'Iveco'],
  ['daf', 'DAF'],
  ['renault', 'Renault'],
  ['renault trucks', 'Renault'],
  ['bomag', 'BOMAG'],
  ['hamm', 'Hamm'],
  ['ammann', 'Ammann'],
  ['dynapac', 'Dynapac'],
  ['vogele', 'Vögele'],
  ['wirtgen', 'Wirtgen'],
  ['schwing', 'Schwing'],
  ['putzmeister', 'Putzmeister'],
  ['stetter', 'Stetter'],
  ['cifaa', 'CIFA'],
  ['cifa', 'CIFA'],
  ['manitou', 'Manitou'],
  ['merlo', 'Merlo'],
  ['linde', 'Linde'],
  ['jungheinrich', 'Jungheinrich'],
  ['still', 'Still'],
  ['toyota', 'Toyota'],
  ['hyster', 'Hyster'],
  ['prinoth', 'Prinoth'],
  ['pistenbully', 'PistenBully'],
  ['kassbohrer', 'PistenBully'],
  ['unimog', 'Unimog'],
  ['schmidt', 'Schmidt'],
  ['aebi schmidt', 'Schmidt'],
  ['boki', 'Boki'],
  ['multicar', 'Multicar'],
  ['bucher', 'Bucher'],
  ['hako', 'Hako'],
  ['karcher', 'Kärcher'],
  ['ponsse', 'Ponsse'],
  ['lkt', 'LKT'],
  ['equus', 'Equus'],
  ['komatsu forest', 'Komatsu'],
  ['sany', 'SANY'],
  ['doosan', 'Doosan'],
  ['develon', 'Develon'],
  ['hyundai', 'Hyundai'],
  ['kobelco', 'Kobelco'],
  ['sunward', 'Sunward'],
  ['kramer', 'Kramer'],
  ['weidemann', 'Weidemann'],
  ['schaffer', 'Schäffer'],
  ['avant', 'Avant'],
  ['jlg', 'JLG'],
  ['genie', 'Genie'],
  ['haulotte', 'Haulotte'],
  ['terex', 'Terex'],
  ['grove', 'Grove'],
  ['tadano', 'Tadano'],
  ['sennebogen', 'Sennebogen'],
]);

const UNKNOWN_BRAND_KEYS = new Set([
  '',
  'neznama',
  'neznama znacka',
  'nezname',
  'unknown',
  'n a',
  'none',
  'null',
  'ostatne',
  'ine',
  'iny',
  'stroj',
]);

export function normalizeMachineBrand(machineOrBrand) {
  const raw =
    typeof machineOrBrand === 'string'
      ? machineOrBrand
      : machineOrBrand?.brand || '';
  const trimmed = String(raw || '').trim();
  const key = normalizeSlovakKey(trimmed);
  if (!key || UNKNOWN_BRAND_KEYS.has(key)) {
    return { key: '', label: '' };
  }
  const canonical = CANONICAL_BRAND_ALIASES.get(key) || trimmed;
  return {
    key: normalizeSlovakKey(canonical),
    label: canonical,
  };
}

export function isToyOrLegoMachine(machine) {
  if (!machine || typeof machine !== 'object') return false;
  if (machine.isToyOrModel === true) return true;
  if (machine.group === 'hracky') return true;
  if (
    machine.legoSeries ||
    machine.legoSetNumber ||
    machine.legoInfo ||
    normalizeSlovakKey(machine.brand) === 'lego' ||
    normalizeSlovakKey(machine.toyManufacturer) === 'lego'
  ) {
    return true;
  }
  return false;
}

function isParkedMachineRecord(machine) {
  if (!machine || typeof machine !== 'object') return false;
  if (machine.group === 'parkovisko') return true;
  if (machine.parkingReason) return true;
  if (isYellowParkedMachine(machine)) return true;
  return false;
}

function getMachineSubcategoryId(machine) {
  if (!machine || typeof machine !== 'object') return null;
  if (machine.subcategoryIcon && SUB_META_BY_ID.has(machine.subcategoryIcon)) {
    return machine.subcategoryIcon;
  }
  const byCategory = resolveSubcategoryById(machine.category);
  if (byCategory?.icon && SUB_META_BY_ID.has(byCategory.icon)) {
    return byCategory.icon;
  }
  const catKey = normalizeSlovakKey(machine.category || '');
  for (const sub of ALL_SUBCATEGORIES) {
    if (normalizeSlovakKey(sub.name) === catKey) {
      return sub.icon;
    }
  }
  return null;
}

function getMachineSearchableText(machine) {
  if (!machine || typeof machine !== 'object') return '';
  return normalizeSlovakKey(
    [
      machine.exactName,
      machine.name,
      machine.model,
      machine.detectedObjectLabel,
      machine.machineType,
      machine.shortDescription,
      machine.category,
    ]
      .filter(Boolean)
      .join(' ')
  );
}

/**
 * Vráti `true`, iba ak je stroj skutočný pracovný stroj v aktívnej garáži,
 * oprávnený pre karty strojov, čaty aj trofeje.
 * Vráti `false` pre hračky/LEGO aj pre všetky stroje v Parkovisku (vrátane `garage_full`).
 */
export function isEligibleForCrew(machine) {
  if (!machine || typeof machine !== 'object') return false;
  if (!machine.id || typeof machine.id !== 'string' || !machine.id.trim()) return false;
  if (isToyOrLegoMachine(machine)) return false;
  if (isParkedMachineRecord(machine)) return false;

  const subId = getMachineSubcategoryId(machine);
  if (!subId) return false;

  const subMeta = SUB_META_BY_ID.get(subId);
  if (!subMeta || !REAL_GROUP_ID_SET.has(subMeta.groupId)) return false;

  return true;
}

export function machineMatchesSlot(machine, slot) {
  const subId = getMachineSubcategoryId(machine);
  if (!subId) return false;
  if (!Array.isArray(slot?.subcategoryIds) || !slot.subcategoryIds.includes(subId)) {
    return false;
  }
  const text = getMachineSearchableText(machine);
  if (slot.excludePattern instanceof RegExp && slot.excludePattern.test(text)) {
    return false;
  }
  if (slot.keywordPattern instanceof RegExp && !slot.keywordPattern.test(text)) {
    return false;
  }
  return true;
}

function matchMachinesToCardSlots(card, machines) {
  if (!card || !Array.isArray(card.slots) || !Array.isArray(machines)) return null;
  if (machines.length !== card.slots.length) return null;

  const usedIdx = new Set();
  const ordered = new Array(card.slots.length).fill(null);

  const backtrack = (slotIndex) => {
    if (slotIndex === card.slots.length) return true;
    const slot = card.slots[slotIndex];
    for (let i = 0; i < machines.length; i += 1) {
      if (usedIdx.has(i)) continue;
      if (machineMatchesSlot(machines[i], slot)) {
        usedIdx.add(i);
        ordered[slotIndex] = machines[i];
        if (backtrack(slotIndex + 1)) return true;
        usedIdx.delete(i);
        ordered[slotIndex] = null;
      }
    }
    return false;
  };

  return backtrack(0) ? ordered : null;
}

/**
 * Vypočíta `brandBonus` pre čatu: `true`, iba ak majú VŠETKY stroje v čate rovnakú známu značku.
 */
export function computeCrewBrandBonus(machines = []) {
  if (!Array.isArray(machines) || machines.length < 2) {
    return { brandBonus: false, brandName: null };
  }
  const brands = machines.map((m) => normalizeMachineBrand(m));
  if (brands.some((b) => !b.key)) {
    return { brandBonus: false, brandName: null };
  }
  const firstKey = brands[0].key;
  const allSame = brands.every((b) => b.key === firstKey);
  return {
    brandBonus: allSame,
    brandName: allSame ? brands[0].label : null,
  };
}

export function isCrewLockedOnBuilding(crew) {
  return Boolean(
    crew &&
      typeof crew.assignedBuildingId === 'string' &&
      crew.assignedBuildingId.trim()
  );
}

/**
 * Vyhodnotí všetkých 18 bronzových kariet strojov („Prvé úlovky“, 1 stroj).
 * DÔLEŽITÉ: Bronzové karty NEZAMYKAJÚ žiadny stroj — vyhodnocujú sa nezávisle nad celou aktívnou garážou.
 */
export function evaluateMachineCards(activeMachines = []) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : [])
    .filter((m) => isEligibleForCrew(m))
    .sort((a, b) => {
      const timeDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      if (timeDiff !== 0) return timeDiff;
      return String(a.id).localeCompare(String(b.id));
    });

  return MACHINE_CARDS.map((card) => {
    const slot = card.slots[0];
    const matchedMachines = eligible.filter((m) => machineMatchesSlot(m, slot));
    const firstMatch = matchedMachines[0] || null;
    const unlocked = Boolean(firstMatch);
    return {
      card,
      kind: 'machine',
      crew: null,
      crews: [],
      matchedMachines,
      lockedMachines: [],
      count: unlocked ? 1 : 0,
      unlocked,
      locksMachines: false,
      hasBrandBonus: false,
      brandName: null,
      slotStates: [
        {
          slot,
          fulfilled: unlocked,
          matchedMachine: firstMatch,
        },
      ],
    };
  });
}

/**
 * Zvaliduje existujúce aktívne karty čiat (strieborné a zlaté) s prísnym pravidlom 1:1 bez duplikátov:
 * - podporuje spätný alias starších ID (`vykopova-dvojka` → `excavation_duo`),
 * - každá karta (`cardId`) smie byť aktívna maximálne 1-krát,
 * - odstráni čaty s chýbajúcim/zmazaným/neoprávneným strojom alebo nesprávnou kategóriou,
 * - každý zamknutý stroj smie byť max. v 1 čate naraz.
 */
export function validateStrictCrews(crews = [], activeMachines = []) {
  if (!Array.isArray(crews) || crews.length === 0) return [];
  const eligibleById = new Map();
  for (const m of Array.isArray(activeMachines) ? activeMachines : []) {
    if (isEligibleForCrew(m)) {
      eligibleById.set(m.id, m);
    }
  }
  if (eligibleById.size === 0) return [];

  const claimedMachineIds = new Set();
  const seenCrewIds = new Set();
  const seenCardIds = new Set();
  const validCrews = [];

  for (let idx = 0; idx < crews.length; idx += 1) {
    const rawCrew = crews[idx];
    if (!rawCrew || typeof rawCrew !== 'object') continue;
    const resolvedCardId = resolveCrewCardId(rawCrew.cardId);
    const card = CREW_CARD_BY_ID.get(resolvedCardId);
    if (!card) continue;
    if (seenCardIds.has(card.id)) continue;

    const rawIds = Array.isArray(rawCrew.machineIds)
      ? rawCrew.machineIds.filter((id) => typeof id === 'string' && id.trim())
      : [];
    if (rawIds.length !== card.slots.length) continue;

    const uniqueIds = new Set(rawIds);
    if (uniqueIds.size !== card.slots.length) continue;
    if (rawIds.some((id) => !eligibleById.has(id) || claimedMachineIds.has(id))) continue;

    const crewMachines = rawIds.map((id) => eligibleById.get(id));
    const orderedMachines = matchMachinesToCardSlots(card, crewMachines);
    if (!orderedMachines) continue;

    seenCardIds.add(card.id);
    for (const id of rawIds) {
      claimedMachineIds.add(id);
    }

    const { brandBonus, brandName } = computeCrewBrandBonus(orderedMachines);
    const baseId =
      typeof rawCrew.id === 'string' && rawCrew.id.trim()
        ? rawCrew.id.trim()
        : `crew-${card.id}-1`;
    let uniqueCrewId = baseId;
    let suffix = 2;
    while (seenCrewIds.has(uniqueCrewId)) {
      uniqueCrewId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seenCrewIds.add(uniqueCrewId);

    const assignedBuildingId =
      typeof rawCrew.assignedBuildingId === 'string' && rawCrew.assignedBuildingId.trim()
        ? rawCrew.assignedBuildingId.trim()
        : null;

    validCrews.push({
      id: uniqueCrewId,
      cardId: card.id,
      machineIds: orderedMachines.map((m) => m.id),
      brandBonus,
      brandName,
      assignedBuildingId,
      manual: Boolean(rawCrew.manual),
      createdAt: Number(rawCrew.createdAt) || Date.now(),
    });
  }

  return validCrews;
}

function buildNextCrewId(cardId, existingIds) {
  let seq = 1;
  while (existingIds.has(`crew-${cardId}-${seq}`)) {
    seq += 1;
  }
  const id = `crew-${cardId}-${seq}`;
  existingIds.add(id);
  return id;
}

function pickFreeMachinesForCard(card, freeMachines) {
  if (!card || !Array.isArray(card.slots) || freeMachines.length < card.slots.length) {
    return null;
  }

  const slotCandidates = card.slots.map((slot) =>
    freeMachines.filter((m) => machineMatchesSlot(m, slot))
  );
  if (slotCandidates.some((list) => list.length === 0)) {
    return null;
  }

  // Uprednostni rovnakú značku kvôli brandBonus
  const firstSlotList = slotCandidates[0];
  for (const firstMachine of firstSlotList) {
    const firstBrand = normalizeMachineBrand(firstMachine);
    if (!firstBrand.key) continue;

    const picked = [firstMachine];
    const pickedIds = new Set([firstMachine.id]);
    let allMatchedBrand = true;

    for (let s = 1; s < slotCandidates.length; s += 1) {
      const sameBrandCandidate = slotCandidates[s].find(
        (m) => !pickedIds.has(m.id) && normalizeMachineBrand(m).key === firstBrand.key
      );
      if (!sameBrandCandidate) {
        allMatchedBrand = false;
        break;
      }
      picked.push(sameBrandCandidate);
      pickedIds.add(sameBrandCandidate.id);
    }

    if (allMatchedBrand && picked.length === card.slots.length) {
      return picked;
    }
  }

  // Inak prvá platná 1:1 kombinácia voľných strojov
  const picked = new Array(card.slots.length).fill(null);
  const pickedIds = new Set();

  const backtrack = (slotIdx) => {
    if (slotIdx === card.slots.length) return true;
    for (const candidate of slotCandidates[slotIdx]) {
      if (pickedIds.has(candidate.id)) continue;
      pickedIds.add(candidate.id);
      picked[slotIdx] = candidate;
      if (backtrack(slotIdx + 1)) return true;
      pickedIds.delete(candidate.id);
      picked[slotIdx] = null;
    }
    return false;
  };

  return backtrack(0) ? picked : null;
}

/**
 * Automatické párovanie voľných strojov pre zamykacie karty čiat (`gold` → `silver`):
 * 1. Existujúce platné čaty (ručne vytvorené alebo priradené na stavbu) ostávajú nedotknuté (max. 1 na `cardId`).
 * 2. Vyhodnocuje prioritne zadané `priorityCardIds`, následne striktne všetky **Zlaté čaty (`gold`, 3 stroje)**
 *    a až potom **Strieborné čaty (`silver`, 2 stroje)**.
 * 3. Prísne 1:1 zamykanie: jeden fyzický stroj nemôže byť súčasne v dvoch kartách čiat.
 *    (Bronzové karty strojov sa tu nehodnotia a žiadny stroj nezamykajú.)
 */
export function autoPairFreeMachines(
  activeMachines = [],
  existingCrews = [],
  priorityCardIds = [],
  options = {}
) {
  const validExisting = validateStrictCrews(existingCrews, activeMachines);
  const usedMachineIds = new Set();
  const existingCrewIds = new Set();
  const activeCardIds = new Set();

  for (const crew of validExisting) {
    existingCrewIds.add(crew.id);
    activeCardIds.add(crew.cardId);
    for (const mId of crew.machineIds) {
      usedMachineIds.add(mId);
    }
  }

  const excludedSet = new Set(
    Array.isArray(options?.excludedMachineIds)
      ? options.excludedMachineIds.filter((id) => typeof id === 'string' && id.trim())
      : options?.excludedMachineIds instanceof Set
      ? [...options.excludedMachineIds]
      : []
  );

  const eligibleFree = (Array.isArray(activeMachines) ? activeMachines : [])
    .filter(
      (m) =>
        isEligibleForCrew(m) &&
        !usedMachineIds.has(m.id) &&
        !excludedSet.has(m.id)
    )
    .sort((a, b) => {
      const timeDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      if (timeDiff !== 0) return timeDiff;
      return String(a.id).localeCompare(String(b.id));
    });

  // Poradie vyhodnocovania: explicitné priority -> ZLATÉ (3 stroje) -> STRIEBORNÉ (2 stroje)
  const orderedCardIds = [];
  const seenCards = new Set();
  for (const rawId of Array.isArray(priorityCardIds) ? priorityCardIds : []) {
    const resolved = resolveCrewCardId(rawId);
    if (CREW_CARD_BY_ID.has(resolved) && !seenCards.has(resolved)) {
      seenCards.add(resolved);
      orderedCardIds.push(resolved);
    }
  }
  for (const card of [...GOLD_CREW_CARDS, ...SILVER_CREW_CARDS]) {
    if (!seenCards.has(card.id)) {
      seenCards.add(card.id);
      orderedCardIds.push(card.id);
    }
  }

  const createdCrews = [];
  const remainingFree = [...eligibleFree];

  for (const cardId of orderedCardIds) {
    if (activeCardIds.has(cardId)) continue;
    const card = CREW_CARD_BY_ID.get(cardId);
    if (!card || remainingFree.length < card.slots.length) continue;

    const picked = pickFreeMachinesForCard(card, remainingFree);
    if (!picked) continue;

    const pickedIdSet = new Set(picked.map((m) => m.id));
    for (let i = remainingFree.length - 1; i >= 0; i -= 1) {
      if (pickedIdSet.has(remainingFree[i].id)) {
        remainingFree.splice(i, 1);
      }
    }

    const { brandBonus, brandName } = computeCrewBrandBonus(picked);
    createdCrews.push({
      id: buildNextCrewId(card.id, existingCrewIds),
      cardId: card.id,
      machineIds: picked.map((m) => m.id),
      brandBonus,
      brandName,
      assignedBuildingId: null,
      manual: false,
      createdAt: Date.now(),
    });
    activeCardIds.add(card.id);
  }

  return [...validExisting, ...createdCrews];
}

export function dissolveCrew(crews = [], crewId) {
  const list = Array.isArray(crews) ? crews : [];
  const target = list.find((c) => c && c.id === crewId) || null;
  if (!target) {
    return {
      ok: false,
      reason: 'not_found',
      buildingId: null,
      dissolvedCrew: null,
      freedMachineIds: [],
      crews: list,
    };
  }
  if (isCrewLockedOnBuilding(target)) {
    return {
      ok: false,
      reason: 'locked_on_building',
      buildingId: target.assignedBuildingId,
      dissolvedCrew: null,
      freedMachineIds: [],
      crews: list,
    };
  }
  return {
    ok: true,
    reason: null,
    buildingId: null,
    dissolvedCrew: target,
    freedMachineIds: Array.isArray(target.machineIds) ? [...target.machineIds] : [],
    crews: list.filter((c) => c.id !== crewId),
  };
}

export function getSlotCandidatesForCard(
  cardId,
  slotIndex,
  activeMachines = [],
  crews = [],
  draftSlotMachineIds = []
) {
  const resolvedId = resolveCrewCardId(cardId);
  const card = CREW_CARD_BY_ID.get(resolvedId);
  const slot = card?.slots?.[slotIndex] || null;
  if (!card || !slot) {
    return {
      freeMachines: [],
      movableFromFreeCrews: [],
      lockedOnBuilding: [],
    };
  }

  const eligible = (Array.isArray(activeMachines) ? activeMachines : []).filter((m) =>
    isEligibleForCrew(m)
  );
  const validCrews = validateStrictCrews(crews, eligible);

  const crewByMachineId = new Map();
  for (const crew of validCrews) {
    for (const mId of crew.machineIds) {
      crewByMachineId.set(mId, crew);
    }
  }

  const draftOtherIds = new Set(
    (Array.isArray(draftSlotMachineIds) ? draftSlotMachineIds : []).filter(
      (id, idx) => idx !== slotIndex && typeof id === 'string' && id.trim()
    )
  );

  const freeMachines = [];
  const movableFromFreeCrews = [];
  const lockedOnBuilding = [];

  for (const machine of eligible) {
    if (!machineMatchesSlot(machine, slot)) continue;
    if (draftOtherIds.has(machine.id)) continue;

    const ownerCrew = crewByMachineId.get(machine.id) || null;
    if (!ownerCrew) {
      freeMachines.push(machine);
      continue;
    }
    const sourceCard = CREW_CARD_BY_ID.get(ownerCrew.cardId) || null;
    if (isCrewLockedOnBuilding(ownerCrew)) {
      lockedOnBuilding.push({
        machine,
        sourceCrew: ownerCrew,
        sourceCard,
        assignedBuildingId: ownerCrew.assignedBuildingId,
      });
      continue;
    }
    if (ownerCrew.cardId !== card.id) {
      movableFromFreeCrews.push({
        machine,
        sourceCrew: ownerCrew,
        sourceCard,
      });
    }
  }

  return {
    freeMachines,
    movableFromFreeCrews,
    lockedOnBuilding,
  };
}

export function assignOrMoveMachineToCard(
  crews = [],
  activeMachines = [],
  { cardId, slotIndex, machineId, draftSlotMachineIds = [] } = {}
) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : []).filter((m) =>
    isEligibleForCrew(m)
  );
  const eligibleById = new Map(eligible.map((m) => [m.id, m]));
  const validCrews = validateStrictCrews(crews, eligible);

  const resolvedId = resolveCrewCardId(cardId);
  const card = CREW_CARD_BY_ID.get(resolvedId);
  const slot = card?.slots?.[slotIndex] || null;
  const targetMachine = eligibleById.get(machineId) || null;
  if (!card || !slot || !targetMachine || !machineMatchesSlot(targetMachine, slot)) {
    return {
      ok: false,
      reason: 'invalid_target',
      completed: false,
      buildingId: null,
      movedFromCrew: null,
      createdCrew: null,
      freedMachineIds: [],
      draftSlotMachineIds: Array.isArray(draftSlotMachineIds) ? [...draftSlotMachineIds] : [],
      crews: validCrews,
    };
  }

  if (validCrews.some((c) => c.cardId === card.id)) {
    return {
      ok: false,
      reason: 'card_already_active',
      completed: false,
      buildingId: null,
      movedFromCrew: null,
      createdCrew: null,
      freedMachineIds: [],
      draftSlotMachineIds: [],
      crews: validCrews,
    };
  }

  const sourceCrew =
    validCrews.find((c) => Array.isArray(c.machineIds) && c.machineIds.includes(machineId)) ||
    null;

  if (sourceCrew && isCrewLockedOnBuilding(sourceCrew)) {
    return {
      ok: false,
      reason: 'locked_on_building',
      completed: false,
      buildingId: sourceCrew.assignedBuildingId,
      movedFromCrew: null,
      createdCrew: null,
      freedMachineIds: [],
      draftSlotMachineIds: Array.isArray(draftSlotMachineIds) ? [...draftSlotMachineIds] : [],
      crews: validCrews,
    };
  }

  let workingCrews = validCrews;
  let movedFromCrew = null;
  let sourceOtherMachineIds = [];
  if (sourceCrew) {
    movedFromCrew = sourceCrew;
    sourceOtherMachineIds = sourceCrew.machineIds.filter((id) => id !== machineId);
    workingCrews = validCrews.filter((c) => c.id !== sourceCrew.id);
  }

  const busyIds = new Set();
  const existingCrewIds = new Set();
  for (const c of workingCrews) {
    existingCrewIds.add(c.id);
    for (const id of c.machineIds) busyIds.add(id);
  }

  const resolvedIds = new Array(card.slots.length).fill(null);
  const pickedIds = new Set([machineId]);
  resolvedIds[slotIndex] = machineId;

  const rawDraft = Array.isArray(draftSlotMachineIds) ? draftSlotMachineIds : [];
  for (let i = 0; i < card.slots.length; i += 1) {
    if (i === slotIndex) continue;
    const candidateId = rawDraft[i];
    if (
      typeof candidateId === 'string' &&
      candidateId &&
      !pickedIds.has(candidateId) &&
      !busyIds.has(candidateId)
    ) {
      const candidateMachine = eligibleById.get(candidateId);
      if (candidateMachine && machineMatchesSlot(candidateMachine, card.slots[i])) {
        resolvedIds[i] = candidateId;
        pickedIds.add(candidateId);
      }
    }
  }

  const freePool = eligible
    .filter((m) => !busyIds.has(m.id) && !pickedIds.has(m.id))
    .sort((a, b) => {
      const timeDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      if (timeDiff !== 0) return timeDiff;
      return String(a.id).localeCompare(String(b.id));
    });

  const targetBrandKey = normalizeMachineBrand(targetMachine).key;
  for (let i = 0; i < card.slots.length; i += 1) {
    if (resolvedIds[i]) continue;
    const slotDef = card.slots[i];
    const candidates = freePool.filter(
      (m) => !pickedIds.has(m.id) && machineMatchesSlot(m, slotDef)
    );
    if (candidates.length === 0) continue;
    const sameBrand = targetBrandKey
      ? candidates.find((m) => normalizeMachineBrand(m).key === targetBrandKey)
      : null;
    const chosen = sameBrand || candidates[0];
    resolvedIds[i] = chosen.id;
    pickedIds.add(chosen.id);
  }

  if (resolvedIds.every(Boolean)) {
    const machinesForCrew = resolvedIds.map((id) => eligibleById.get(id)).filter(Boolean);
    const orderedMachines = matchMachinesToCardSlots(card, machinesForCrew);
    if (orderedMachines) {
      const { brandBonus, brandName } = computeCrewBrandBonus(orderedMachines);
      const createdCrew = {
        id: buildNextCrewId(card.id, existingCrewIds),
        cardId: card.id,
        machineIds: orderedMachines.map((m) => m.id),
        brandBonus,
        brandName,
        assignedBuildingId: null,
        manual: true,
        createdAt: Date.now(),
      };
      const nextCrews = validateStrictCrews([...workingCrews, createdCrew], eligible);
      const createdSet = new Set(createdCrew.machineIds);
      const freedMachineIds = sourceOtherMachineIds.filter((id) => !createdSet.has(id));
      return {
        ok: true,
        reason: null,
        completed: true,
        buildingId: null,
        movedFromCrew,
        createdCrew,
        freedMachineIds,
        draftSlotMachineIds: [],
        crews: nextCrews,
      };
    }
  }

  const nextCrews = validateStrictCrews(workingCrews, eligible);
  return {
    ok: true,
    reason: null,
    completed: false,
    buildingId: null,
    movedFromCrew,
    createdCrew: null,
    freedMachineIds: [...new Set([machineId, ...sourceOtherMachineIds])],
    draftSlotMachineIds: resolvedIds,
    crews: nextCrews,
  };
}

function collectUniqueGpsLocations(machines = []) {
  const uniqueKeys = new Set();
  for (const m of machines) {
    const entries = getMachineEntries(m);
    const coords = [];
    for (const entry of entries) {
      if (
        typeof entry?.lat === 'number' &&
        Number.isFinite(entry.lat) &&
        typeof entry?.lng === 'number' &&
        Number.isFinite(entry.lng)
      ) {
        coords.push({ lat: entry.lat, lng: entry.lng });
      }
    }
    if (
      coords.length === 0 &&
      typeof m?.lat === 'number' &&
      Number.isFinite(m.lat) &&
      typeof m?.lng === 'number' &&
      Number.isFinite(m.lng)
    ) {
      coords.push({ lat: m.lat, lng: m.lng });
    }
    for (const c of coords) {
      const key = `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`;
      uniqueKeys.add(key);
    }
  }
  return uniqueKeys.size;
}

export function evaluateTrophyCards(activeMachines = []) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : []).filter((m) =>
    isEligibleForCrew(m)
  );
  const totalCount = eligible.length;

  const brandCounts = new Map();
  let topBrand = null;
  let topBrandCount = 0;
  for (const m of eligible) {
    const { key, label } = normalizeMachineBrand(m);
    if (!key) continue;
    const prev = brandCounts.get(key) || { label, count: 0 };
    const next = { label: prev.label || label, count: prev.count + 1 };
    brandCounts.set(key, next);
    if (next.count > topBrandCount) {
      topBrandCount = next.count;
      topBrand = next.label;
    }
  }

  const uniqueGpsCount = collectUniqueGpsLocations(eligible);

  const uniqueCategoryIds = new Set();
  for (const m of eligible) {
    const subId = getMachineSubcategoryId(m);
    if (subId) uniqueCategoryIds.add(subId);
  }
  const uniqueCategoriesCount = uniqueCategoryIds.size;

  return TROPHY_CARDS.map((card) => {
    if (card.id === 'prvy-ulovok') {
      const current = totalCount;
      const unlocked = current >= card.target;
      return {
        ...card,
        cardId: card.id,
        unlocked,
        current,
        target: card.target,
        progress: Math.min(1, current / card.target),
      };
    }

    if (card.id === 'flotila-znacky' || card.id === 'kral-jednej-znacky') {
      const current = topBrandCount;
      const unlocked = current >= card.target;
      return {
        ...card,
        cardId: card.id,
        unlocked,
        current,
        target: card.target,
        progress: Math.min(1, current / card.target),
        topBrand,
      };
    }

    if (card.id === 'prieskumnik-okolia') {
      const current = uniqueGpsCount;
      const unlocked = current >= card.target;
      return {
        ...card,
        cardId: card.id,
        unlocked,
        current,
        target: card.target,
        progress: Math.min(1, current / card.target),
      };
    }

    const targetCategories = card.targetCategories || 5;
    const current = totalCount;
    const unlocked = current >= card.target && uniqueCategoriesCount >= targetCategories;
    const machineRatio = Math.min(1, current / card.target);
    const categoryRatio = Math.min(1, uniqueCategoriesCount / targetCategories);
    return {
      ...card,
      cardId: card.id,
      unlocked,
      current,
      target: card.target,
      categoriesCurrent: uniqueCategoriesCount,
      categoriesTarget: targetCategories,
      progress: Math.min(machineRatio, categoryRatio),
    };
  });
}

export const CARD_RARITY_BY_TIER = Object.freeze({
  1: 'bronze',
  2: 'silver',
  3: 'gold',
  4: 'diamond',
});

export function normalizeCardRarity(rarityOrTier = 'bronze') {
  if (rarityOrTier && typeof rarityOrTier === 'object') {
    return normalizeCardRarity(rarityOrTier.rarity ?? rarityOrTier.tier ?? 'bronze');
  }
  if (typeof rarityOrTier === 'number' && CARD_RARITY_BY_TIER[rarityOrTier]) {
    return CARD_RARITY_BY_TIER[rarityOrTier];
  }
  const normalized = String(rarityOrTier ?? '')
    .trim()
    .toLowerCase();
  if (CARD_FRAME_BY_RARITY[normalized]) {
    return normalized;
  }
  if (CARD_RARITY_BY_TIER[Number(normalized)]) {
    return CARD_RARITY_BY_TIER[Number(normalized)];
  }
  return 'bronze';
}

export function getCardFramePath(rarityOrTier = 'bronze') {
  const rarity = normalizeCardRarity(rarityOrTier);
  return CARD_FRAME_BY_RARITY[rarity] || CARD_FRAME_BY_RARITY.bronze;
}

/**
 * Zostaví prehľad 40 zamykacích kariet čiat (25 strieborných + 15 zlatých) pre UI.
 */
export function summarizeCrewCardsForGarage(
  activeMachines = [],
  existingCrews = [],
  priorityCardIds = [],
  options = {}
) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : []).filter((m) =>
    isEligibleForCrew(m)
  );
  const eligibleById = new Map(eligible.map((m) => [m.id, m]));
  const shouldAutoPair = options?.autoPair !== false;
  const allCrews = shouldAutoPair
    ? autoPairFreeMachines(eligible, existingCrews, priorityCardIds, {
        excludedMachineIds: options?.excludedMachineIds,
      })
    : validateStrictCrews(existingCrews, eligible);

  const usedInCrews = new Set();
  const crewsByCardId = new Map();
  for (const crew of allCrews) {
    for (const mId of crew.machineIds) usedInCrews.add(mId);
    const list = crewsByCardId.get(crew.cardId) || [];
    list.push({
      ...crew,
      machines: crew.machineIds.map((id) => eligibleById.get(id)).filter(Boolean),
    });
    crewsByCardId.set(crew.cardId, list);
  }

  const freeMachines = eligible.filter((m) => !usedInCrews.has(m.id));

  return CREW_CARDS.map((card) => {
    const matchedCrews = (crewsByCardId.get(card.id) || []).slice(0, 1);
    const activeCrew = matchedCrews[0] || null;
    const count = activeCrew ? 1 : 0;

    let slotStates;
    if (activeCrew) {
      slotStates = card.slots.map((slot, idx) => ({
        slot,
        fulfilled: true,
        matchedMachine: activeCrew.machines[idx] || null,
      }));
    } else {
      const locallyUsed = new Set();
      slotStates = card.slots.map((slot) => {
        const match =
          freeMachines.find(
            (m) => !locallyUsed.has(m.id) && machineMatchesSlot(m, slot)
          ) || null;
        if (match) locallyUsed.add(match.id);
        return {
          slot,
          fulfilled: Boolean(match),
          matchedMachine: match,
        };
      });
    }

    return {
      card,
      kind: 'crew',
      crew: activeCrew,
      crews: matchedCrews,
      lockedMachines: activeCrew ? activeCrew.machines : [],
      matchedMachines: activeCrew ? activeCrew.machines : [],
      count,
      unlocked: Boolean(activeCrew),
      locksMachines: true,
      hasBrandBonus: Boolean(activeCrew?.brandBonus),
      brandName: activeCrew?.brandName || null,
      slotStates,
    };
  });
}

/**
 * Zostaví kompletný prehľad všetkých 58 kariet (18 bronzových kariet strojov + 40 kariet čiat).
 * Bronzové karty strojov sa vyhodnocujú nezávisle bez zamykania; čaty striktne `gold` → `silver` (1:1).
 */
export function summarizeAllCardsForGarage(
  activeMachines = [],
  existingCrews = [],
  priorityCardIds = [],
  options = {}
) {
  const machineSummaries = evaluateMachineCards(activeMachines);
  const crewSummaries = summarizeCrewCardsForGarage(
    activeMachines,
    existingCrews,
    priorityCardIds,
    options
  );
  const allSummaries = [...machineSummaries, ...crewSummaries];

  return {
    machineSummaries,
    crewSummaries,
    allSummaries,
    unlockedMachineCount: machineSummaries.filter((s) => s.unlocked).length,
    unlockedCrewCount: crewSummaries.filter((s) => s.unlocked).length,
    unlockedTotalCount: allSummaries.filter((s) => s.unlocked).length,
    totalCount: ALL_CARDS.length,
  };
}
