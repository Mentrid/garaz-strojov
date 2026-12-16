/**
 * 57-kartový systém zberateľských kariet v štýle Warframe Mod pre aplikáciu Garáž strojov:
 * - 19 druhov pracovných strojov × 3 veľkostné triedy (`small` 1★ bronz / `medium` 2★ striebro / `large` 3★ zlato).
 * - Každá karta má `categoryTitle`, `specBadge`, pracovnú doménu `domain` (9 domén polarity),
 *   úroveň hviezdičiek `stars` (1–3), súpravu `setId` / `setName` (7 súprav) a náučný obsah
 *   (`howItHelps`, `capabilities`, `storyIcon`, `capabilityIcons`).
 * - Hračky, LEGO a zaparkované stroje (`Parkovisko` / `garage_full`) sú z kariet aj trofejí vylúčené.
 * - Zachováva aj exporty čiat (`CREW_CARDS`) a trofejí (`TROPHY_CARDS`) pre kompatibilitu so stavbami (`src/buildings.js`) a DB (`src/db.js`).
 */

import {
  ALL_SUBCATEGORIES,
  GROUP_IDS,
  getMachineEntries,
  isYellowParkedMachine,
  normalizeSlovakKey,
  resolveSubcategoryById,
} from './categories.js';
import {
  FREE_MACHINE_CARDS_LIMIT,
  readFullAlbumUnlocked,
} from './utils/featureFlags.js';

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
 * 19 archetypov pracovných strojov presne namapovaných na `src/categories.js`
 * a na medailóny v `public/cards/medallions/`.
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
  buldozer: Object.freeze({
    id: 'buldozer',
    label: 'Buldozér',
    medallion: '/cards/medallions/buldozer.png',
    subcategoryIds: Object.freeze(['sub-buldozery']),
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

export const CARD_DOMAINS = Object.freeze({
  earthworks: Object.freeze({ id: 'earthworks', label: 'Zemné práce' }),
  transport: Object.freeze({ id: 'transport', label: 'Doprava a logistika' }),
  concrete: Object.freeze({ id: 'concrete', label: 'Betón a stavba' }),
  road: Object.freeze({ id: 'road', label: 'Cestné stavby' }),
  lifting: Object.freeze({ id: 'lifting', label: 'Zdvíhanie a výšky' }),
  winter: Object.freeze({ id: 'winter', label: 'Zimná údržba' }),
  municipal: Object.freeze({ id: 'municipal', label: 'Mesto a čistota' }),
  agriculture: Object.freeze({ id: 'agriculture', label: 'Poľnohospodárstvo' }),
  forestry: Object.freeze({ id: 'forestry', label: 'Lesníctvo' }),
});

export const CARD_SETS = Object.freeze({
  excavation_set: Object.freeze({ id: 'excavation_set', name: 'Súprava: Výkop' }),
  heavy_lift_set: Object.freeze({ id: 'heavy_lift_set', name: 'Súprava: Výšky' }),
  road_set: Object.freeze({ id: 'road_set', name: 'Súprava: Cesty' }),
  winter_set: Object.freeze({ id: 'winter_set', name: 'Súprava: Zima' }),
  city_set: Object.freeze({ id: 'city_set', name: 'Súprava: Mesto' }),
  harvest_set: Object.freeze({ id: 'harvest_set', name: 'Súprava: Žatva' }),
  forest_set: Object.freeze({ id: 'forest_set', name: 'Súprava: Les' }),
});

export const SIZE_CLASS_META = Object.freeze({
  small: Object.freeze({
    id: 'small',
    stars: 1,
    rarity: 'bronze',
    tier: 'bronze',
    label: 'Malý / Kompaktný',
    shortLabel: 'Malý',
  }),
  medium: Object.freeze({
    id: 'medium',
    stars: 2,
    rarity: 'silver',
    tier: 'silver',
    label: 'Stredný / Štandardný',
    shortLabel: 'Stredný',
  }),
  large: Object.freeze({
    id: 'large',
    stars: 3,
    rarity: 'gold',
    tier: 'gold',
    label: 'Veľký / Ťažký',
    shortLabel: 'Veľký',
  }),
});

export const SIZE_CLASS_ORDER = Object.freeze(['small', 'medium', 'large']);

/**
 * 19 druhov pracovných strojov s Warframe Mod metadátami a 3 veľkostnými triedami
 * (19 × 3 = 57 zberateľských kariet).
 */
export const MACHINE_TYPE_SPECS = Object.freeze([
  Object.freeze({
    archetypeKey: 'bager',
    categoryTitle: 'Bager',
    emoji: '⛏️',
    domain: 'earthworks',
    setId: 'excavation_set',
    metricUnit: 't',
    thresholds: Object.freeze([6, 20]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['bucket-dig', 'rotate-360', 'breaker-tool']),
    howItHelps:
      'Na stavbe je prvým pomocníkom pri každom výkope. Svojím dlhým ramenom a silnou lyžicou so zubami ľahko rozryje tvrdú zeminu, vyberie ťažké kamene a pripraví priestor pre základy domu či nové potrubie.',
    capabilities: Object.freeze([
      'Vykope hlboké jamy, základy domov a rovné ryhy',
      'Otočí hornú kabínu s ramenom o celých 360° na jednom mieste',
      'Vymení lyžicu za búracie kladivo alebo drapák na balvany',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 6 t • Minibager',
        description: 'Obratný minibager pre úzke dvory, záhrady a prípojky.',
      }),
      medium: Object.freeze({
        specBadge: '6 – 20 t • Stavbársky',
        description: 'Univerzálny stavebný bager na základy domov a cesty.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 20 t • Lomový',
        description: 'Mohutný pásový obor do kameňolomov a veľkých výkopov.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'sklapac',
    categoryTitle: 'Sklápač',
    emoji: '🚛',
    domain: 'transport',
    setId: 'excavation_set',
    metricUnit: 't',
    thresholds: Object.freeze([12, 26]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['tilt-dump', 'mountain-slope', 'gravel-haul']),
    howItHelps:
      'Je neúnavný nosič sypkého nákladu medzi lomom a stavbou. Odvezie tony zeminy, štrku, piesku či kameňa aj po rozbahnenom teréne a na mieste všetko vyloží za pár sekúnd.',
    capabilities: Object.freeze([
      'Vyklopí celú korbu dozadu alebo do boku pomocou silného piestu',
      'Zvládne strmé rampy v lome aj rozbité staveniskové cesty',
      'Odváža vykopanú hlinu od bagra a priváža čerstvý štrk',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 12 t • Kompaktný',
        description: 'Šikovný menší sklápač do úzkych uličiek a menších stavieb.',
      }),
      medium: Object.freeze({
        specBadge: '12 – 26 t • 6×6 Stavba',
        description: 'Klasický stavebný sklápač na každodenný odvoz zeminy a štrku.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 26 t • Lomový 8×8',
        description: 'Ťažký štvornápravový alebo kĺbový sklápač pre najväčšie lomy.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'nakladac',
    categoryTitle: 'Čelný nakladač',
    emoji: '🪨',
    domain: 'earthworks',
    setId: 'excavation_set',
    metricUnit: 't',
    thresholds: Object.freeze([6, 16]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['wide-scoop', 'articulated-turn', 'level-ground']),
    howItHelps:
      'Udržiava na stavbe poriadok a bleskovo presúva veľké kopy materiálu. Jeho široká predná lyžica naberie naraz kopu piesku či štrku a vysype ju priamo do korby sklápača.',
    capabilities: Object.freeze([
      'Naberie veľké množstvo sypkého materiálu jediným záberom',
      'Zlomí sa v strede kĺbového podvozku a otočí na malom priestore',
      'Rozhrnie a zarovná zeminu alebo naloží palety so špeciálnymi vidlami',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 6 t • Kompaktný',
        description: 'Obratný kompaktný nakladač pre dvory, sklady a menšie stavby.',
      }),
      medium: Object.freeze({
        specBadge: '6 – 16 t • Stavebný',
        description: 'Stredný kĺbový nakladač na rýchle nakladanie štrku a piesku.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 16 t • Lomový obor',
        description: 'Obrovský kolesový nakladač s veľkokapacitnou lyžicou do lomu.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'buldozer',
    categoryTitle: 'Buldozér',
    emoji: '🚧',
    domain: 'earthworks',
    setId: 'excavation_set',
    fallbackArt: '/cards/art/first_bager.webp',
    metricUnit: 't',
    thresholds: Object.freeze([12, 28]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['front-blade', 'steep-tracks', 'level-ground']),
    howItHelps:
      'Mocný pásový silák so širokou oceľovou radlicou vpredu. Bez námahy pred sebou hrnie celé hory hliny, kameňov aj štrku, zarovnáva terén pod nové cesty a zadným rozrývačom rozbije aj tvrdú skalu.',
    capabilities: Object.freeze([
      'Širokou prednou radlicou tlačí a presúva tony hliny, štrku a kameniva',
      'Vďaka masívnym oceľovým pásom má obrovský záber v blate aj na strmom svahu',
      'Zadným oceľovým rozrývačom (ripprom) roztrhá zmrznutú zem aj tvrdé podložie',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 12 t • Terénny',
        art: '/cards/art/buldozer_small.webp',
        power: '80 – 110 k',
        bladeType: '6-cestná natáčacia PAT radlica',
        description:
          'Obratný pásový buldozér (80–110 k) so 6-cestnou natáčacou radlicou na presné zarovnávanie dvorov, ciest a menších stavieb.',
      }),
      medium: Object.freeze({
        specBadge: '12 – 28 t • Diaľničný',
        art: '/cards/art/buldozer_medium.webp',
        power: '150 – 265 k',
        bladeType: 'Polouniverzálna SU radlica + rozrývač',
        description:
          'Silný stavebný buldozér (150–265 k) s polouniverzálnou radlicou a zadným rozrývačom pre diaľnice, násypy a veľké staveniská.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 28 t • Lomový obor',
        art: '/cards/art/buldozer_large.webp',
        power: '350 – 850 k',
        bladeType: 'Masívna U-radlica + ťažký rozrývač',
        description:
          'Gigantický ťažký buldozér (350–850 k) s mohutnou U-radlicou a hlbokým rozrývačom na lámanie skál v baniach a kameňolomoch.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'domiesavac',
    categoryTitle: 'Domiešavač',
    emoji: '🧱',
    domain: 'concrete',
    setId: 'excavation_set',
    metricUnit: 'm3',
    thresholds: Object.freeze([6, 9]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['mixer-spin', 'pour-chute', 'water-drop']),
    howItHelps:
      'Funguje ako pojazdná miešačka, ktorá privezie tekutý betón čerstvý priamo z betonárne. Počas celej jazdy sa jeho veľký bubon pomaly krúti, aby betón po ceste nestuhol.',
    capabilities: Object.freeze([
      'Nepretržite mieša betón v otáčajúcom sa bubne vnútornými špirálami',
      'Vyleje betón presne do základov po kovovom výsypnom žľabe',
      'Priamo na stavbe pridá vodu zo svojej nádrže a po práci opláchne žľab',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 6 m³ • Mestský',
        description: 'Kompaktný domiešavač pre úzke ulice a rodinné domy.',
      }),
      medium: Object.freeze({
        specBadge: '6 – 9 m³ • Stavbársky',
        description: 'Štandardný stavebný domiešavač na základy a dosky.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 9 m³ • Veľkoobjemový',
        description: 'Veľký 4-nápravový domiešavač alebo betonpumpa pre mosty a haly.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'kamion',
    categoryTitle: 'Kamión s rukou',
    emoji: '🚚',
    domain: 'transport',
    setId: 'heavy_lift_set',
    metricUnit: 't',
    thresholds: Object.freeze([12, 26]),
    storyIcon: 'cargo-box',
    capabilityIcons: Object.freeze(['stabilizer-legs', 'crane-arm', 'pallet-cargo']),
    howItHelps:
      'Spája nákladné auto a malý žeriav do jedného šikovného stroja. Privezie palety s tehlami, dlažbou alebo drevom a vlastnou hydraulickou rukou ich hneď vyloží presne tam, kde ich murári potrebujú.',
    capabilities: Object.freeze([
      'Vysunie pevné podperné nohy, aby sa auto pri zdvíhaní neprevrátilo',
      'Zdvíha ťažké palety cez plot alebo na poschodie pomocou kĺbovej ruky',
      'Sklopí bočnice korby a bezpečne prevezie rozmerný stavebný materiál',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 12 t • Valník',
        description: 'Menší valník s hydraulickou rukou pre rýchle rozvozy paliet.',
      }),
      medium: Object.freeze({
        specBadge: '12 – 26 t • Stavebný',
        description: 'Stavebný kamión s rukou na tehly, krytinu a rezivo.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 26 t • Ťažká ruka',
        description: 'Ťažký kamión s dlhou rukou na kontajnery a oceľové nosníky.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'vozik',
    categoryTitle: 'Vysokozdvižný vozík',
    emoji: '📦',
    domain: 'transport',
    setId: 'heavy_lift_set',
    metricUnit: 't',
    thresholds: Object.freeze([2.5, 5]),
    storyIcon: 'warehouse',
    capabilityIcons: Object.freeze(['fork-lift-up', 'tight-turn', 'balance-weight']),
    howItHelps:
      'Šikovný pomocník v skladoch, stavebninách aj na pevných plochách stavieb. Svojimi oceľovými vidlami naberie ťažké palety, bezpečne ich prevezie a presne uloží aj vysoko do regálov.',
    capabilities: Object.freeze([
      'Zdvíha ťažký náklad vysoko po zvislom stožiari s reťazami',
      'Otočí sa zadnými riadenými kolesami takmer na mieste v úzkej uličke',
      'Vyváži ťažkú paletu vpredu vďaka masívnemu zadnému protizávažiu',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 2,5 t • Skladový',
        description: 'Obratný elektrický alebo plynový vozík do hál a skladov.',
      }),
      medium: Object.freeze({
        specBadge: '2,5 – 5 t • Dvorový',
        description: 'Robustný vozík do stavebnin a otvorených logistických dvorov.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 5 t • Ťažkotonážny',
        description: 'Ťažký terénny alebo prístavný vozík pre nadrozmerné náklady.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'valec',
    categoryTitle: 'Cestný valec',
    emoji: '🛞',
    domain: 'road',
    setId: 'road_set',
    metricUnit: 't',
    thresholds: Object.freeze([4, 12]),
    storyIcon: 'road-cone',
    capabilityIcons: Object.freeze(['roller-drum', 'vibration-wave', 'water-spray']),
    howItHelps:
      'Keď treba spevniť podklad pod novú cestu, chodník alebo cyklotrasu, nastúpi cestný valec. Svojou hmotnosťou a vibráciami utlačí štrk aj horúci asfalt do dokonale rovného a pevného povrchu.',
    capabilities: Object.freeze([
      'Hutní štrk, zeminu aj čerstvý asfalt ťažkým oceľovým bubnom',
      'Zapína vibrácie bubna, aby sa vrstvy kameňa a asfaltu pevne spojili',
      'Kropí bubon vodou zo zabudovanej nádrže, aby sa naň asfalt nelepil',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 4 t • Chodníkový',
        description: 'Kompaktný tandemový valec na chodníky, dvory a cyklotrasy.',
      }),
      medium: Object.freeze({
        specBadge: '4 – 12 t • Cestný',
        description: 'Klasický cestný valec pre obecné komunikácie a parkoviská.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 12 t • Diaľničný',
        description: 'Ťažký vibračný zemný a asfaltový valec pre diaľnice.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'finiser',
    categoryTitle: 'Finišer',
    emoji: '🛣️',
    domain: 'road',
    setId: 'road_set',
    metricUnit: 'm',
    thresholds: Object.freeze([2.5, 5]),
    storyIcon: 'road-cone',
    capabilityIcons: Object.freeze(['heat-steam', 'asphalt-layer', 'road-slope']),
    howItHelps:
      'Hlavný majster pokládky nových ciest a diaľnic. Do prednej násypky preberie horúcu asfaltovú zmes zo sklápača a za sebou rovnomerne rozprestrie hladký koberec novej vozovky.',
    capabilities: Object.freeze([
      'Prijíma horúci asfalt od cúvajúceho sklápača aj za pomalej jazdy',
      'Rovnomerne rozkladá a predhutňuje pás asfaltu na presnú šírku a hrúbku',
      'Plynulo kopíruje sklon cesty, aby na nej nestála dažďová voda',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 2,5 m • Chodníkový',
        description: 'Úzky kompaktný finišer pre cyklotrasy a mestské chodníky.',
      }),
      medium: Object.freeze({
        specBadge: '2,5 – 5 m • Cestný',
        description: 'Univerzálny cestný finišer na okresné cesty a ulice.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 5 m • Diaľničný',
        description: 'Širokozáberový pásový finišer pre viacprúdové diaľnice.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'zeriav',
    categoryTitle: 'Žeriav',
    emoji: '🏗️',
    domain: 'lifting',
    setId: 'heavy_lift_set',
    metricUnit: 't',
    thresholds: Object.freeze([35, 100]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['boom-extend', 'stabilizer-legs', 'crane-hook']),
    howItHelps:
      'Silák na kolesách, ktorý dosiahne vysoko nad strechy a stromy. Dvíha ťažké oceľové nosníky, drevené krovy, panely aj menšie stroje na miesta, kam sa žiadne iné auto nedostane.',
    capabilities: Object.freeze([
      'Vysúva dlhočizné teleskopické rameno desiatky metrov do výšky',
      'Rozkladá masívne podpery s podložkami pre dokonalú stabilitu',
      'Presne zavesí a prenesie mnohotonový náklad na oceľových lanách s hákom',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 35 t • Mestský',
        description: 'Kompaktný mobilný žeriav na krovy, bazény a mestské stavby.',
      }),
      medium: Object.freeze({
        specBadge: '35 – 100 t • Stavebný',
        description: 'Viacnápravový autožeriav pre priemyselné haly a bytovky.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 100 t • Megažeriav',
        description: 'Obrovský teleskopický alebo vežový žeriav pre mosty a elektrárne.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'plosina',
    categoryTitle: 'Vysokozdvižná plošina',
    emoji: '🪜',
    domain: 'lifting',
    setId: 'heavy_lift_set',
    metricUnit: 'm',
    thresholds: Object.freeze([12, 25]),
    storyIcon: 'hardhat',
    capabilityIcons: Object.freeze(['safety-basket', 'knuckle-reach', 'joystick-control']),
    howItHelps:
      'Bezpečne vyvezie pracovníkov do výšky pri oprave lámp, strihaní stromov v parku či montáži na fasádach. Pracovník v koši má náradie poruke a pohyb si ovláda priamo zhora.',
    capabilities: Object.freeze([
      'Vyzdvihne pracovníka v bezpečnom koši so zábradlím vysoko nad zem',
      'Natiahne sa ponad prekážky vďaka kĺbovo-teleskopickému ramenu',
      'Ovláda každý pohyb plynulo priamo z ovládacieho pultu v koši',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 12 m • Kompaktná',
        description: 'Nožnicová alebo malá montážna plošina do hál a ulíc.',
      }),
      medium: Object.freeze({
        specBadge: '12 – 25 m • Kĺbová',
        description: 'Kĺbovo-teleskopická plošina na lampy, stromy a fasády.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 25 m • Výšková',
        description: 'Vysokodosahová automobilová plošina pre vysoké budovy.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'pluh',
    categoryTitle: 'Snežný pluh',
    emoji: '❄️',
    domain: 'winter',
    setId: 'winter_set',
    metricUnit: 't',
    thresholds: Object.freeze([7.5, 18]),
    storyIcon: 'snowflake',
    capabilityIcons: Object.freeze(['plow-angle', 'snow-drift', 'salt-spread']),
    howItHelps:
      'V zime udržiava cesty a horské priechody bezpečné a prejazdné. Širokou prednou radlicou odhŕňa hrubú vrstvu snehu na kraj cesty a zo zadného sypača rozhadzuje soľ či štrk proti poľadovici.',
    capabilities: Object.freeze([
      'Natáča prednú radlicu doľava alebo doprava podľa smeru odhŕňania',
      'Prerazí aj vysoké naviate záveje na horských cestách',
      'Rovnomerne posýpa vozovku zmesou zo zadnej násypky s rozmetadlom',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 7,5 t • Chodníkový',
        description: 'Kompaktný komunálny nosič na zasnežené chodníky a námestia.',
      }),
      medium: Object.freeze({
        specBadge: '7,5 – 18 t • Cestný',
        description: 'Klasický cestný sypač s prednou radlicou pre mestá a obce.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 18 t • Horský 6×6',
        description: 'Ťažký horský a diaľničný pluh pre silné snehové kalamity.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'ratrak',
    categoryTitle: 'Ratrak',
    emoji: '🏔️',
    domain: 'winter',
    setId: 'winter_set',
    metricUnit: 'hp',
    thresholds: Object.freeze([250, 420]),
    storyIcon: 'snowflake',
    capabilityIcons: Object.freeze(['steep-tracks', 'snow-blade', 'corduroy-lines']),
    howItHelps:
      'Pracuje vysoko v horách na strmých zasnežených svahoch, kam bežné autá nevyjdú. Po celom dni lyžovania vyrovná zjazdovky, rozbije ľadové hrudy a pripraví hladký povrch na ďalšie ráno.',
    capabilities: Object.freeze([
      'Vyšplhá sa po strmom svahu vďaka extra širokým zubatým pásom',
      'Zhrnie a rozhrnie kopy snehu polohovateľnou prednou radlicou',
      'Vytvorí za sebou typický vrúbkovaný „menčester“ zadnou hydraulickou frézou',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 250 k • Bežkársky',
        description: 'Obratný horský ratrak na bežecké trate a menšie svahy.',
      }),
      medium: Object.freeze({
        specBadge: '250 – 420 k • Zjazdovkový',
        description: 'Výkonný zjazdovkový ratrak pre celodennú úpravu tratí.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 420 k • Navijakový',
        description: 'Špičkový alpský ratrak s navijakom na najstrmšie zjazdovky.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'smetiarske',
    categoryTitle: 'Smetiarske auto',
    emoji: '♻️',
    domain: 'municipal',
    setId: 'city_set',
    metricUnit: 't',
    thresholds: Object.freeze([12, 26]),
    storyIcon: 'recycle',
    capabilityIcons: Object.freeze(['bin-lift', 'compress-press', 'recycle']),
    howItHelps:
      'Každý týždeň udržiava ulice čisté a odváža odpad aj triedené suroviny na spracovanie. Automaticky vysype ťažké kontajnery a odpad vnútri stlačí, aby sa ho do nadstavby zmestilo čo najviac.',
    capabilities: Object.freeze([
      'Zdvíha a vysýpa popolnice aj veľké kontajnery hydraulickými ramenami',
      'Silným lisovacím štítom stláča odpad hlboko do uzavretej nadstavby',
      'Bezpečne odvezie veľké množstvo odpadu na zberný dvor či recykláciu',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 12 t • Uličné',
        description: 'Úzke smetiarske auto pre historické centrá a úzke uličky.',
      }),
      medium: Object.freeze({
        specBadge: '12 – 26 t • Mestské',
        description: 'Klasické mestské zvozové vozidlo so zadným vyklápačom.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 26 t • Veľkokapacitné',
        description: 'Veľké trojnápravové vozidlo s vysokoúčinným lisom na sídliská.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'zametacie',
    categoryTitle: 'Zametacie auto',
    emoji: '🧹',
    domain: 'municipal',
    setId: 'city_set',
    metricUnit: 't',
    thresholds: Object.freeze([4, 12]),
    storyIcon: 'sparkles',
    capabilityIcons: Object.freeze(['rotary-brush', 'water-spray', 'vacuum-suction']),
    howItHelps:
      'Stará sa o čisté chodníky, námestia a okraje ciest po zime, daždi aj na jeseň. Prednými rotujúcimi kefami vymetie prach, kamienky aj opadané lístie spod obrubníkov a rovno ich povysáva.',
    capabilities: Object.freeze([
      'Vymetie špinu z rohov a obrubníkov dvoma kruhovými kotúčovými kefami',
      'Kropí cestu jemnou vodnou hmlou, aby sa pri zametaní neprášilo',
      'Nasaje lístie a nečistoty širokou sacou hubicou do zbernej nádrže',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 4 t • Chodníkové',
        description: 'Obratný kompaktný zametač pre parky, chodníky a pešie zóny.',
      }),
      medium: Object.freeze({
        specBadge: '4 – 12 t • Mestské',
        description: 'Mestské zametacie vozidlo s vodnou nádržou na čistenie ulíc.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 12 t • Diaľničné',
        description: 'Veľkokapacitný cestný a diaľničný zametač na rýchlostné ťahy.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'traktor',
    categoryTitle: 'Traktor',
    emoji: '🚜',
    domain: 'agriculture',
    setId: 'harvest_set',
    metricUnit: 'hp',
    thresholds: Object.freeze([90, 200]),
    storyIcon: 'wheat',
    capabilityIcons: Object.freeze(['tow-trailer', 'three-point-hitch', 'pto-gear']),
    howItHelps:
      'Všestranný ťahúň na poli, vo vinohrade aj na dedine. Vďaka obrovským zadným kolesám s hlbokým vzorom sa nezaborí v blate a utiahne ťažkú vlečku aj desiatky rôznych poľnohospodárskych strojov.',
    capabilities: Object.freeze([
      'Ťahá ťažké vlečky plné úrody, dreva alebo hliny',
      'Pripája pluh, sejačku, kosačku či obracačku na zadný trojbodový záves',
      'Poháňa prídavné stroje výkonom motora cez zadný kardanový hriadeľ',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 90 k • Sadový',
        description: 'Kompaktný traktor do sadov, vinohradov a menších fariem.',
      }),
      medium: Object.freeze({
        specBadge: '90 – 200 k • Poľný',
        description: 'Univerzálny poľný traktor na orbu, sejbu aj ťahanie vlečiek.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 200 k • Ťažký ťahúň',
        description: 'Výkonný veľký poľnohospodársky alebo pásový traktor pre šíre lány.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'kombajn',
    categoryTitle: 'Kombajn',
    emoji: '🌾',
    domain: 'agriculture',
    setId: 'harvest_set',
    metricUnit: 'm',
    thresholds: Object.freeze([5, 8]),
    storyIcon: 'wheat',
    capabilityIcons: Object.freeze(['cutter-reel', 'grain-separate', 'unload-spout']),
    howItHelps:
      'Kráľ letnej žatvy, ktorý zvládne prácu celého tímu strojov naraz. Pokosí dozreté obilie, vymláti z klasov čisté zrno a slamu úhľadne uloží za sebou do riadku.',
    capabilities: Object.freeze([
      'Širokou prednou lištou s prihŕňačom pokosí široký pás obilia',
      'Vnútri oddelí čisté zrno od pliev a slamy za nepretržitej jazdy',
      'Vysype plný zásobník zrna cez dlhú rúru priamo do idúcej vlečky',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 5 m • Menší žací',
        description: 'Obratný menší kombajn pre členité a svahovité políčka.',
      }),
      medium: Object.freeze({
        specBadge: '5 – 8 m • Stredný',
        description: 'Výkonný klasický kombajn pre letnú žatvu obilia a repky.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 8 m • Veľkoplošný',
        description: 'Gigantický rotorový kombajn s obrovskou lištou a zásobníkom.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'lesny_traktor',
    categoryTitle: 'Lesný traktor',
    emoji: '🌲',
    domain: 'forestry',
    setId: 'forest_set',
    metricUnit: 'hp',
    thresholds: Object.freeze([110, 190]),
    storyIcon: 'pine-tree',
    capabilityIcons: Object.freeze(['log-grapple', 'chain-wheel', 'front-blade']),
    howItHelps:
      'Silný lesný špecialista, ktorý sa prepletie medzi stromami v strmom a blatistom teréne. Hydraulickými kliešťami alebo navijakom vytiahne spílené kmene z hlbokého lesa až na cestu.',
    capabilities: Object.freeze([
      'Vytiahne ťažkú guľatinu silnými zadnými kliešťami alebo navijakom',
      'Prekoná blato, korene a sneh s reťazami na obrovských lesných kolesách',
      'Odhrnie polámané konáre a zrovná lesnú zvážnicu prednou radlicou',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 110 k • Prebierkový',
        description: 'Obratný lesný traktor pre prebierku v mladých a hustých lesoch.',
      }),
      medium: Object.freeze({
        specBadge: '110 – 190 k • Ťažobný',
        description: 'Silný kĺbový LKT alebo vyvážačka do náročného horského terénu.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 190 k • 8-kolesový',
        description: 'Ťažký 8-kolesový harvestor alebo veľká lesná vyvážačka.',
      }),
    }),
  }),
  Object.freeze({
    archetypeKey: 'zvoz_dreva',
    categoryTitle: 'Auto na zvoz dreva',
    emoji: '🪵',
    domain: 'forestry',
    setId: 'forest_set',
    metricUnit: 't',
    thresholds: Object.freeze([18, 26]),
    storyIcon: 'pine-tree',
    capabilityIcons: Object.freeze(['crane-arm', 'u-stakes', 'forest-bridge']),
    howItHelps:
      'Odváža vyťažené drevo z lesa až na pílu. Nad dlhou korbou s oceľovými klanicami má vlastnú silnú hydraulickú ruku s drapákom, ktorou si naloží aj vyloží celé kmene stromov.',
    capabilities: Object.freeze([
      'Naloží ťažkú guľatinu bez cudzej pomoci vlastnou rukou s drapákom',
      'Bezpečne udrží vysokú hromadu dreva medzi oceľovými klanicami v tvare U',
      'Prejde naložený aj úzkymi horskými cestami a lesnými mostíkmi',
    ]),
    tiers: Object.freeze({
      small: Object.freeze({
        specBadge: 'Do 18 t • Krátke drevo',
        description: 'Obratný lesovoz na kratšie kmene a úzke lesné zvážnice.',
      }),
      medium: Object.freeze({
        specBadge: '18 – 26 t • 6×6 Lesovoz',
        description: 'Klasické 6×6 auto na zvoz dreva s hydraulickou rukou.',
      }),
      large: Object.freeze({
        specBadge: 'Nad 26 t • Súprava',
        description: 'Ťažká dlhá lesná súprava s prívesom na desiatky kubíkov guľatiny.',
      }),
    }),
  }),
]);

export const MACHINE_TYPE_SPEC_BY_KEY = new Map(
  MACHINE_TYPE_SPECS.map((spec) => [spec.archetypeKey, spec])
);

function buildSizeTierCard(spec, sizeClass) {
  const sizeMeta = SIZE_CLASS_META[sizeClass];
  const tierSpec = spec.tiers[sizeClass];
  const setMeta = CARD_SETS[spec.setId];
  const id = `${spec.archetypeKey}_${sizeClass}`;
  const shortTierSuffix = tierSpec.specBadge.split('•')[1]?.trim() || sizeMeta.shortLabel;
  const primaryArt = `/cards/art/${spec.archetypeKey}_${sizeClass}.webp`;
  const fallbackArt = spec.fallbackArt || `/cards/art/first_${spec.archetypeKey}.webp`;

  return Object.freeze({
    id,
    categoryId: spec.archetypeKey,
    archetypeId: spec.archetypeKey,
    sizeTier: sizeClass,
    sizeClass,
    stars: sizeMeta.stars,
    tier: sizeMeta.tier,
    rarity: sizeMeta.rarity,
    kind: 'machine',
    locksMachines: false,
    name: `${spec.categoryTitle} • ${shortTierSuffix}`,
    categoryTitle: spec.categoryTitle,
    specBadge: tierSpec.specBadge,
    ...(tierSpec.power ? { power: tierSpec.power } : {}),
    ...(tierSpec.bladeType ? { bladeType: tierSpec.bladeType } : {}),
    domain: spec.domain,
    setId: spec.setId,
    setName: setMeta?.name || '',
    emoji: spec.emoji,
    art: tierSpec.art || fallbackArt,
    primaryArt,
    fallbackArt,
    description: tierSpec.description,
    howItHelps: spec.howItHelps,
    capabilities: spec.capabilities,
    storyIcon: spec.storyIcon,
    capabilityIcons: spec.capabilityIcons,
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([makeSlot(spec.archetypeKey)]),
  });
}

function makeCrewCard(id, name, emoji, rarity, archetypeKeys, description) {
  return Object.freeze({
    id,
    name,
    categoryTitle: name,
    specBadge: rarity === 'gold' ? '3 stroje • Čata' : '2 stroje • Čata',
    domain: 'earthworks',
    stars: rarity === 'gold' ? 3 : 2,
    setId: 'excavation_set',
    setName: CARD_SETS.excavation_set.name,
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
 * 57 zberateľských kariet strojov vo Warframe Mod systéme:
 * 19 druhov strojov × 3 veľkostné triedy (`small` ★ / `medium` ★★ / `large` ★★★).
 */
export const MACHINE_CARDS = Object.freeze(
  MACHINE_TYPE_SPECS.flatMap((spec) =>
    SIZE_CLASS_ORDER.map((sizeClass) => buildSizeTierCard(spec, sizeClass))
  )
);

/**
 * Zachované definície čiat (25 strieborných + 15 zlatých) pre spätnú kompatibilitu
 * s `src/buildings.js` a perzistenciou v `src/db.js`.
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

export const CREW_CARDS = Object.freeze([
  ...SILVER_CREW_CARDS,
  ...GOLD_CREW_CARDS,
]);

/**
 * Hlavný 57-kartový katalóg (19 druhov strojov × 3 veľkostné triedy: small, medium, large).
 */
export const ALL_CARDS = Object.freeze([...MACHINE_CARDS]);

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

const SMALL_SIZE_KEYWORDS =
  /\b(mini\w*|mikro\w*|kompakt\w*|chodnik\w*|sadov\w*|maly|mala|male|skladov\w*|uzk\w*|bezkarsk\w*)\b/;
const LARGE_SIZE_KEYWORDS =
  /\b(lomov\w*|mega\w*|tazk\w*|obor|obrovsk\w*|8x8|8-koles\w*|dialnic\w*|velkokapacit\w*|velkoplos\w*|velkoobjem\w*|navijakov\w*|suprav\w*|vyskov\w*|klbov\w*\s+sklapac\w*|dump\s*truck|mining)\b/;

function extractMetricNumber(rawText, unit = 't') {
  if (!rawText || typeof rawText !== 'string') return null;
  const text = rawText.replace(/\u00A0/g, ' ');

  if (unit === 't') {
    const tonMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:t\b|ton\w*)/i);
    if (tonMatch) {
      const val = Number.parseFloat(tonMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) return val;
    }
    const kgMatch = text.match(/(\d[\d\s]{2,})\s*kg\b/i);
    if (kgMatch) {
      const val = Number.parseFloat(kgMatch[1].replace(/\s+/g, '')) / 1000;
      if (Number.isFinite(val) && val > 0) return val;
    }
    return null;
  }

  if (unit === 'm3') {
    const m3Match = text.match(/(\d+(?:[.,]\d+)?)\s*(?:m3|m³|kubik\w*)/i);
    if (m3Match) {
      const val = Number.parseFloat(m3Match[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) return val;
    }
    return null;
  }

  if (unit === 'hp') {
    const hpMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:k\b|kon\w*|hp\b|ps\b)/i);
    if (hpMatch) {
      const val = Number.parseFloat(hpMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) return val;
    }
    const kwMatch = text.match(/(\d+(?:[.,]\d+)?)\s*kw\b/i);
    if (kwMatch) {
      const val = Number.parseFloat(kwMatch[1].replace(',', '.')) * 1.36;
      if (Number.isFinite(val) && val > 0) return val;
    }
    return null;
  }

  if (unit === 'm') {
    const mMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:m\b|metr\w*)/i);
    if (mMatch) {
      const val = Number.parseFloat(mMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) return val;
    }
    return null;
  }

  return null;
}

/**
 * Zaradí skutočný stroj do veľkostnej triedy (`small` | `medium` | `large`) pre 54-kartový systém.
 * Priorita: manuálna korekcia `sizeTierOverride` → explicitný `sizeClass` → namerané parametre (t, m³, k, m) →
 * kľúčové slová → skóre hmotnosti/výkonu v `stats` → predvolená stredná trieda (`medium`).
 */
export function classifyMachineSizeTier(machine, archetypeKey = '') {
  if (!machine || typeof machine !== 'object') return 'medium';

  const manualOverride = String(machine.sizeTierOverride || '')
    .trim()
    .toLowerCase();
  if (
    manualOverride === 'small' ||
    manualOverride === 'medium' ||
    manualOverride === 'large'
  ) {
    return manualOverride;
  }

  const explicit = String(machine.sizeClass || '').trim().toLowerCase();
  if (explicit === 'small' || explicit === 'medium' || explicit === 'large') {
    return explicit;
  }

  const spec = MACHINE_TYPE_SPEC_BY_KEY.get(archetypeKey);
  const unit = spec?.metricUnit || 't';
  const [smallMax, largeMin] = spec?.thresholds || [6, 20];

  // 1. Hľadanie presného číselného parametra v poliach stroja a stats
  const statValues = Array.isArray(machine.stats)
    ? machine.stats.map((s) => s?.value || '').filter(Boolean)
    : [];
  const rawMetricSources = [
    machine.weight,
    machine.power,
    machine.capacityOrReach,
    ...statValues,
    machine.exactName,
    machine.name,
    machine.model,
    machine.shortDescription,
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' | ');

  const measured = extractMetricNumber(rawMetricSources, unit);
  if (measured !== null) {
    if (measured < smallMax) return 'small';
    if (measured > largeMin) return 'large';
    return 'medium';
  }

  // Fallback na tonáž aj pri strojoch s inou primárnou jednotkou (napr. veľký žeriav / traktor)
  if (unit !== 't') {
    const fallbackTons = extractMetricNumber(rawMetricSources, 't');
    if (fallbackTons !== null) {
      if (fallbackTons < 5) return 'small';
      if (fallbackTons > 18) return 'large';
      return 'medium';
    }
  }

  // 2. Kľúčové slová v názve/popise
  const searchable = getMachineSearchableText(machine);
  if (SMALL_SIZE_KEYWORDS.test(searchable)) return 'small';
  if (LARGE_SIZE_KEYWORDS.test(searchable)) return 'large';

  // 3. Porovnávacie skóre `stats` (1–5 ★)
  if (Array.isArray(machine.stats) && machine.stats.length > 0) {
    const weightStat =
      machine.stats.find((s) => s?.key === 'weight') ||
      machine.stats.find((s) => s?.key === 'power') ||
      machine.stats[0];
    const score = Number(weightStat?.score ?? weightStat?.stars ?? 0);
    if (Number.isFinite(score) && score > 0) {
      if (score <= 2) return 'small';
      if (score >= 4) return 'large';
      return 'medium';
    }
  }

  return 'medium';
}

export const classifyMachineSizeClass = classifyMachineSizeTier;

/**
 * Vráti kompletné informácie o zaradenej veľkostnej triede pre detail stroja
 * (`1★ Malý`, `2★ Stredný`, `3★ Veľký` + rozsah z karty a možnosti prepínača).
 * Pre hračky/LEGO alebo kategórie mimo 18 druhov kariet vráti `null`.
 */
export function getMachineSizeTierInfo(machine) {
  if (!machine || typeof machine !== 'object' || machine.isToyOrModel) {
    return null;
  }

  let matchedSpec = null;
  for (const spec of MACHINE_TYPE_SPECS) {
    const slot = makeSlot(spec.archetypeKey);
    if (machineMatchesSlot(machine, slot)) {
      matchedSpec = spec;
      break;
    }
  }
  if (!matchedSpec) return null;

  const rawOverride = String(machine.sizeTierOverride || '')
    .trim()
    .toLowerCase();
  const override =
    rawOverride === 'small' || rawOverride === 'medium' || rawOverride === 'large'
      ? rawOverride
      : null;

  const sizeTier = classifyMachineSizeClass(machine, matchedSpec.archetypeKey);
  const meta = SIZE_CLASS_META[sizeTier] || SIZE_CLASS_META.medium;
  const tierSpec = matchedSpec.tiers[sizeTier] || matchedSpec.tiers.medium;
  const specBadge = tierSpec?.specBadge || '';
  const shortRange = specBadge.split('•')[0]?.trim() || '';

  const options = SIZE_CLASS_ORDER.map((tierId) => {
    const m = SIZE_CLASS_META[tierId];
    const ts = matchedSpec.tiers[tierId];
    const range = ts?.specBadge?.split('•')[0]?.trim() || '';
    return {
      id: tierId,
      stars: m.stars,
      shortLabel: `${m.stars}★ ${m.shortLabel}`,
      fullLabel: range
        ? `${m.stars}★ ${m.shortLabel} • ${range}`
        : `${m.stars}★ ${m.shortLabel}`,
      specBadge: ts?.specBadge || '',
    };
  });

  return {
    archetypeKey: matchedSpec.archetypeKey,
    categoryTitle: matchedSpec.categoryTitle,
    sizeTier,
    override,
    stars: meta.stars,
    shortLabel: `${meta.stars}★ ${meta.shortLabel}`,
    badgeLabel: shortRange
      ? `${meta.stars}★ ${meta.shortLabel} • ${shortRange}`
      : `${meta.stars}★ ${meta.shortLabel}`,
    specBadge,
    shortRange,
    cardId: `${matchedSpec.archetypeKey}_${sizeTier}`,
    options,
  };
}

/**
 * Vyhodnotí všetkých 57 kariet strojov (19 druhov × 3 veľkostné triedy).
 * Pri `fullAlbumUnlocked === false` je prvých `FREE_MACHINE_CARDS_LIMIT` (5) splnených kariet
 * odomknutých zadarmo a každá 6. a ďalšia splnená karta dostane `lockedByPaywall: true` („Čaká v trezore“).
 */
export function evaluateMachineCards(activeMachines = [], options = {}) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : [])
    .filter((m) => isEligibleForCrew(m))
    .sort((a, b) => {
      const timeDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      if (timeDiff !== 0) return timeDiff;
      return String(a.id).localeCompare(String(b.id));
    });

  const fullAlbumUnlocked =
    options?.fullAlbumUnlocked !== undefined
      ? Boolean(options.fullAlbumUnlocked)
      : readFullAlbumUnlocked(options?.storage);
  const freeLimit = Number.isFinite(options?.freeLimit)
    ? Math.max(0, options.freeLimit)
    : FREE_MACHINE_CARDS_LIMIT;

  const rawEntries = MACHINE_CARDS.map((card) => {
    const slot = card.slots[0];
    const matchedMachines = eligible.filter(
      (m) =>
        machineMatchesSlot(m, slot) &&
        classifyMachineSizeClass(m, card.archetypeId) === card.sizeClass
    );
    const firstMatch = matchedMachines[0] || null;
    const count = matchedMachines.length;
    const earned = count > 0;
    return {
      card,
      slot,
      matchedMachines,
      firstMatch,
      count,
      earned,
      firstEarnedAt: firstMatch ? Number(firstMatch.createdAt) || 0 : Infinity,
    };
  });

  // Urči poradie prvých `freeLimit` (5) bezplatných kariet podľa času prvého získania
  const freeUnlockedCardIds = new Set();
  if (!fullAlbumUnlocked) {
    const earnedSorted = rawEntries
      .filter((entry) => entry.earned)
      .sort((a, b) => {
        if (a.firstEarnedAt !== b.firstEarnedAt) {
          return a.firstEarnedAt - b.firstEarnedAt;
        }
        return a.card.id.localeCompare(b.card.id);
      });
    for (let i = 0; i < Math.min(freeLimit, earnedSorted.length); i += 1) {
      freeUnlockedCardIds.add(earnedSorted[i].card.id);
    }
  }

  return rawEntries.map(({ card, slot, matchedMachines, firstMatch, count, earned }) => {
    const lockedByPaywall =
      earned && !fullAlbumUnlocked && !freeUnlockedCardIds.has(card.id);
    const unlocked = earned && !lockedByPaywall;
    return {
      card,
      kind: 'machine',
      crew: null,
      crews: [],
      matchedMachines,
      lockedMachines: [],
      count,
      earned,
      unlocked,
      lockedByPaywall,
      locksMachines: false,
      hasBrandBonus: false,
      brandName: null,
      slotStates: [
        {
          slot,
          fulfilled: earned,
          matchedMachine: firstMatch,
        },
      ],
    };
  });
}

/**
 * Zoskupí postup naprieč Warframe Set Bonus súpravami (`excavation_set`, `road_set`, ...).
 */
export function evaluateCardSets(machineSummaries = []) {
  return Object.values(CARD_SETS).map((setMeta) => {
    const items = machineSummaries.filter((s) => s.card?.setId === setMeta.id);
    const unlockedCount = items.filter((s) => s.unlocked).length;
    const totalCount = items.length;
    return {
      ...setMeta,
      unlockedCount,
      totalCount,
      completed: totalCount > 0 && unlockedCount >= totalCount,
    };
  });
}

/**
 * Vyhodnotí Warframe Set Bonusy pre 57-kartový systém:
 * 1) Trojice veľkostí (1★ + 2★ + 3★) rovnakého druhu stroja (19 súprav)
 * 2) Celé pracovné domény (`CARD_DOMAINS`, 9 súprav)
 *
 * Karty zamknuté v trezore (`lockedByPaywall: true`) majú `unlocked: false`,
 * takže súpravu odomknú až po sprístupnení plného albumu.
 */
export function evaluateSetBonuses(machineSummaries = []) {
  const list = Array.isArray(machineSummaries) ? machineSummaries : [];

  const machineTrios = MACHINE_TYPE_SPECS.map((spec) => {
    const items = list.filter(
      (s) => (s.card?.categoryId || s.card?.archetypeId) === spec.archetypeKey
    );
    const byTier = {
      small: items.find((s) => (s.card?.sizeTier || s.card?.sizeClass) === 'small') || null,
      medium: items.find((s) => (s.card?.sizeTier || s.card?.sizeClass) === 'medium') || null,
      large: items.find((s) => (s.card?.sizeTier || s.card?.sizeClass) === 'large') || null,
    };
    const tiers = {
      small: Boolean(byTier.small?.unlocked),
      medium: Boolean(byTier.medium?.unlocked),
      large: Boolean(byTier.large?.unlocked),
    };
    const unlockedCount =
      (tiers.small ? 1 : 0) + (tiers.medium ? 1 : 0) + (tiers.large ? 1 : 0);
    const earnedCount = items.filter((s) => s.earned || s.unlocked).length;
    const totalCount = SIZE_CLASS_ORDER.length;
    const unlocked = unlockedCount >= totalCount;

    return {
      id: `trio_${spec.archetypeKey}`,
      kind: 'machine_trio',
      archetypeKey: spec.archetypeKey,
      categoryTitle: spec.categoryTitle,
      name: spec.categoryTitle,
      subtitle: '1★ + 2★ + 3★',
      domain: spec.domain,
      emoji: spec.emoji,
      badgeMetal: 'gold',
      tiers,
      unlockedCount,
      earnedCount,
      totalCount,
      unlocked,
      completed: unlocked,
    };
  });

  const domainSets = Object.values(CARD_DOMAINS).map((domainMeta) => {
    const items = list.filter((s) => s.card?.domain === domainMeta.id);
    const unlockedCount = items.filter((s) => s.unlocked).length;
    const earnedCount = items.filter((s) => s.earned || s.unlocked).length;
    const totalCount = items.length;
    const unlocked = totalCount > 0 && unlockedCount >= totalCount;

    return {
      id: `domain_${domainMeta.id}`,
      kind: 'domain',
      domain: domainMeta.id,
      name: domainMeta.label,
      subtitle: 'Celá pracovná doména',
      badgeMetal: 'platinum',
      unlockedCount,
      earnedCount,
      totalCount,
      unlocked,
      completed: unlocked,
    };
  });

  const unlockedTriosCount = machineTrios.filter((b) => b.unlocked).length;
  const unlockedDomainsCount = domainSets.filter((b) => b.unlocked).length;

  return {
    machineTrios,
    domainSets,
    allBonuses: [...machineTrios, ...domainSets],
    unlockedTriosCount,
    totalTriosCount: machineTrios.length,
    unlockedDomainsCount,
    totalDomainsCount: domainSets.length,
    unlockedBonusesCount: unlockedTriosCount + unlockedDomainsCount,
    totalBonusesCount: machineTrios.length + domainSets.length,
  };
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
 * Zostaví kompletný prehľad všetkých 57 kariet (19 druhov strojov × 3 veľkostné triedy)
 * vrátane postupu v súpravách (`setSummaries`) a stavu trezoru (`vaultLockedCount`).
 */
export function summarizeAllCardsForGarage(
  activeMachines = [],
  existingCrews = [],
  priorityCardIds = [],
  options = {}
) {
  const fullAlbumUnlocked =
    options?.fullAlbumUnlocked !== undefined
      ? Boolean(options.fullAlbumUnlocked)
      : readFullAlbumUnlocked(options?.storage);
  const freeCardsLimit = Number.isFinite(options?.freeLimit)
    ? Math.max(0, options.freeLimit)
    : FREE_MACHINE_CARDS_LIMIT;

  const machineSummaries = evaluateMachineCards(activeMachines, {
    ...options,
    fullAlbumUnlocked,
    freeLimit: freeCardsLimit,
  });
  const crewSummaries = summarizeCrewCardsForGarage(
    activeMachines,
    existingCrews,
    priorityCardIds,
    options
  );
  const setSummaries = evaluateCardSets(machineSummaries);
  const setBonuses = evaluateSetBonuses(machineSummaries);
  const allSummaries = [...machineSummaries];
  const unlockedMachineCount = machineSummaries.filter((s) => s.unlocked).length;
  const earnedMachineCount = machineSummaries.filter((s) => s.earned).length;
  const vaultLockedCount = machineSummaries.filter((s) => s.lockedByPaywall).length;

  return {
    machineSummaries,
    crewSummaries,
    setSummaries,
    setBonuses,
    allSummaries,
    unlockedMachineCount,
    earnedMachineCount,
    vaultLockedCount,
    fullAlbumUnlocked,
    freeCardsLimit,
    unlockedCrewCount: crewSummaries.filter((s) => s.unlocked).length,
    unlockedTotalCount: unlockedMachineCount,
    earnedTotalCount: earnedMachineCount,
    totalCount: ALL_CARDS.length,
  };
}
