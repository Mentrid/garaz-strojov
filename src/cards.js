/**
 * Fáza 1: Systém zberateľských kariet (12 opakovateľných čiat + 5 jedinečných trofejných pečatí)
 * a prísne párovanie strojov 1:1 pre aplikáciu Garáž strojov.
 *
 * Pravidlá:
 * - Hračky a LEGO sú z párovania do čiat aj z trofejných pečatí zatiaľ vylúčené.
 * - Stroje zaparkované na Parkovisku (vrátane `parkingReason: 'garage_full'` alebo žltých/neoverených)
 *   nie sú oprávnené pre čaty ani pre trofeje.
 * - Prísne párovanie 1:1: jeden stroj smie byť priradený najviac v 1 inštancii čaty naraz.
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
 * 11 unikátnych kariet čiat (CREW_CARDS) pre skutočné stroje (každá maximálne 1×, bez duplikátov),
 * presne namapovaných 1:1 na ilustrácie v `public/cards/art/`, medailóny v `public/cards/medallions/`
 * a existujúce podkategórie (`sub-*`) v `src/categories.js`.
 */
export const CREW_CARDS = Object.freeze([
  Object.freeze({
    id: 'vykopova-dvojka',
    name: 'Výkopová dvojka',
    emoji: '⛏️',
    rarity: 'bronze',
    art: '/cards/art/excavation_duo.webp',
    description: 'Bager vykope jamu a sklápač odvezie zeminu.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'bager',
        label: 'Bager',
        medallion: '/cards/medallions/bager.png',
        subcategoryIds: Object.freeze(['sub-bagre']),
      }),
      Object.freeze({
        id: 'sklapac',
        label: 'Sklápač',
        medallion: '/cards/medallions/sklapac.png',
        subcategoryIds: Object.freeze(['sub-sklapace']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'nakladacia-cata',
    name: 'Nakladacia čata',
    emoji: '🪨',
    rarity: 'bronze',
    art: '/cards/art/loading_crew.webp',
    description: 'Nakladač naberie štrk a naloží ho na sklápač.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'nakladac',
        label: 'Nakladač',
        medallion: '/cards/medallions/nakladac.png',
        subcategoryIds: Object.freeze(['sub-nakladace']),
      }),
      Object.freeze({
        id: 'sklapac',
        label: 'Sklápač',
        medallion: '/cards/medallions/sklapac.png',
        subcategoryIds: Object.freeze(['sub-sklapace']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'betonari',
    name: 'Betonári',
    emoji: '🧱',
    rarity: 'silver',
    art: '/cards/art/concrete_crew.webp',
    description: 'Domiešavač privezie betón a sklápač doplní štrk a piesok.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'miesacka',
        label: 'Miešačka / betón',
        medallion: '/cards/medallions/domiesavac.png',
        subcategoryIds: Object.freeze(['sub-miesacky-beton']),
      }),
      Object.freeze({
        id: 'sklapac',
        label: 'Sklápač',
        medallion: '/cards/medallions/sklapac.png',
        subcategoryIds: Object.freeze(['sub-sklapace']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'doprava-materialu',
    name: 'Doprava materiálu',
    emoji: '📦',
    rarity: 'bronze',
    art: '/cards/art/material_transport.webp',
    description: 'Kamión dovezie palety a vysokozdvižný vozík ich vyloží.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'kamion',
        label: 'Kamión / valník',
        medallion: '/cards/medallions/kamion.png',
        subcategoryIds: Object.freeze(['sub-kamiony-valniky']),
      }),
      Object.freeze({
        id: 'vozik',
        label: 'Vysokozdvižný vozík',
        medallion: '/cards/medallions/vozik.png',
        subcategoryIds: Object.freeze(['sub-voziky']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'cestari',
    name: 'Cestári',
    emoji: '🛣️',
    rarity: 'silver',
    art: '/cards/art/road_crew.webp',
    description: 'Finišer alebo sklápač rozprestrie asfalt a cestný valec ho uvalcuje dohladka.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'valec',
        label: 'Cestný valec',
        medallion: '/cards/medallions/valec.png',
        subcategoryIds: Object.freeze(['sub-valce-cestari']),
      }),
      Object.freeze({
        id: 'finiser',
        label: 'Finišer / sklápač',
        medallion: '/cards/medallions/finiser.png',
        subcategoryIds: Object.freeze(['sub-valce-cestari', 'sub-sklapace']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'vyskove-prace',
    name: 'Výškové práce',
    emoji: '🏗️',
    rarity: 'gold',
    art: '/cards/art/height_work.webp',
    description: 'Autožeriav dvíha nosníky a pracovná plošina uľahčuje montáž vo výške.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'zeriav',
        label: 'Žeriav',
        medallion: '/cards/medallions/zeriav.png',
        subcategoryIds: Object.freeze(['sub-zeriavy-plosiny']),
      }),
      Object.freeze({
        id: 'plosina',
        label: 'Plošina / kamión',
        medallion: '/cards/medallions/plosina.png',
        subcategoryIds: Object.freeze(['sub-zeriavy-plosiny', 'sub-kamiony-valniky']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'zimna-hliadka',
    name: 'Zimná hliadka',
    emoji: '❄️',
    rarity: 'gold',
    art: '/cards/art/winter_patrol.webp',
    description: 'Snežný pluh vyčistí cestu a ratrak upraví zasnežený svah.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'pluh',
        label: 'Snežný pluh / sypač',
        medallion: '/cards/medallions/pluh.png',
        subcategoryIds: Object.freeze(['sub-snezne-pluhy']),
      }),
      Object.freeze({
        id: 'ratrak',
        label: 'Ratrak / horský stroj',
        medallion: '/cards/medallions/ratrak.png',
        subcategoryIds: Object.freeze(['sub-ratraky']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'ciste-mesto',
    name: 'Čisté mesto',
    emoji: '♻️',
    rarity: 'bronze',
    art: '/cards/art/clean_city.webp',
    description: 'Smetiarske a zametacie auto udržiavajú ulice čisté.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'smetiar',
        label: 'Smetiar',
        medallion: '/cards/medallions/smetiarske.png',
        subcategoryIds: Object.freeze(['sub-smetiari']),
      }),
      Object.freeze({
        id: 'zametac',
        label: 'Zametacie / čistiace auto',
        medallion: '/cards/medallions/zametacie.png',
        subcategoryIds: Object.freeze(['sub-zametacie']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'polna-cata',
    name: 'Poľná čata',
    emoji: '🌾',
    rarity: 'silver',
    art: '/cards/art/field_crew.webp',
    description: 'Traktor spolupracuje s kombajnom alebo kosačkou na poli.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'traktor',
        label: 'Traktor',
        medallion: '/cards/medallions/traktor.png',
        subcategoryIds: Object.freeze(['sub-traktory']),
      }),
      Object.freeze({
        id: 'zberac',
        label: 'Kombajn / kosačka',
        medallion: '/cards/medallions/kombajn.png',
        subcategoryIds: Object.freeze(['sub-kombajny', 'sub-kosacky']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'lesna-cata',
    name: 'Lesná čata',
    emoji: '🌲',
    rarity: 'gold',
    art: '/cards/art/forest_crew.webp',
    description: 'Lesný traktor ťaží drevo a vyvážačka či kamión ho zváža z lesa.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'lesny',
        label: 'Lesný stroj',
        medallion: '/cards/medallions/lesny-traktor.png',
        subcategoryIds: Object.freeze(['sub-lesne-stroje']),
      }),
      Object.freeze({
        id: 'odvoz',
        label: 'Zvoz dreva / traktor',
        medallion: '/cards/medallions/zvoz-dreva.png',
        subcategoryIds: Object.freeze(['sub-traktory', 'sub-kamiony-valniky']),
      }),
    ]),
  }),
  Object.freeze({
    id: 'tazka-stavbarska-trojka',
    name: 'Ťažká stavbárska trojka',
    emoji: '🚧',
    rarity: 'gold',
    art: '/cards/art/heavy_trio.webp',
    description: 'Bager, buldozér a žeriav alebo špeciál zvládnu aj najväčšiu stavbu.',
    repeatable: false,
    maxCount: 1,
    slots: Object.freeze([
      Object.freeze({
        id: 'bager',
        label: 'Bager',
        medallion: '/cards/medallions/bager.png',
        subcategoryIds: Object.freeze(['sub-bagre']),
      }),
      Object.freeze({
        id: 'buldozer',
        label: 'Buldozér',
        medallion: '/cards/medallions/nakladac.png',
        subcategoryIds: Object.freeze(['sub-buldozery']),
      }),
      Object.freeze({
        id: 'tazka-technika',
        label: 'Žeriav / špeciál',
        medallion: '/cards/medallions/zeriav.png',
        subcategoryIds: Object.freeze(['sub-zeriavy-plosiny', 'sub-specialne-stroje']),
      }),
    ]),
  }),
]);

export const CREW_CARD_BY_ID = new Map(CREW_CARDS.map((card) => [card.id, card]));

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
  ['doosan', 'Doosan'],
  ['develon', 'Develon'],
  ['hyundai', 'Hyundai'],
  ['case', 'CASE'],
  ['case ih', 'CASE'],
  ['new holland', 'New Holland'],
  ['nh', 'New Holland'],
  ['john deere', 'John Deere'],
  ['jd', 'John Deere'],
  ['fendt', 'Fendt'],
  ['claas', 'Claas'],
  ['zetor', 'Zetor'],
  ['massey ferguson', 'Massey Ferguson'],
  ['mf', 'Massey Ferguson'],
  ['deutz-fahr', 'Deutz-Fahr'],
  ['deutz fahr', 'Deutz-Fahr'],
  ['deutz', 'Deutz-Fahr'],
  ['wacker neuson', 'Wacker Neuson'],
  ['wacker', 'Wacker Neuson'],
  ['bomag', 'Bomag'],
  ['hamm', 'Hamm'],
  ['ammann', 'Ammann'],
  ['man', 'MAN'],
  ['mercedes', 'Mercedes-Benz'],
  ['mercedes-benz', 'Mercedes-Benz'],
  ['mercedes benz', 'Mercedes-Benz'],
  ['mb', 'Mercedes-Benz'],
  ['tatra', 'Tatra'],
  ['scania', 'Scania'],
  ['daf', 'DAF'],
  ['iveco', 'Iveco'],
  ['renault', 'Renault'],
  ['pistenbully', 'PistenBully'],
  ['pisten bully', 'PistenBully'],
  ['kassbohrer', 'PistenBully'],
  ['kaessbohrer', 'PistenBully'],
  ['prinoth', 'Prinoth'],
  ['linde', 'Linde'],
  ['jungheinrich', 'Jungheinrich'],
  ['still', 'Still'],
  ['toyota', 'Toyota'],
  ['manitou', 'Manitou'],
  ['merlo', 'Merlo'],
  ['locust', 'Locust'],
  ['unc', 'Locust'],
  ['lkt', 'LKT'],
  ['ponsse', 'Ponsse'],
  ['schwing', 'Schwing'],
  ['putzmeister', 'Putzmeister'],
]);

const GENERIC_NON_BRAND_KEYS = new Set([
  '',
  'neznama',
  'neznamy',
  'unknown',
  'bez znacky',
  'none',
  'null',
  'n/a',
  'stroj',
  'pracovny stroj',
  'hracka',
  'model',
]);

/**
 * Normalizuje značku stroja na kanonický kľúč + zobrazovaný názov.
 * Vráti `{ key: '', label: '' }` ak značka nie je známa alebo je generická.
 */
export function normalizeMachineBrand(machine) {
  const rawBrand =
    typeof machine === 'string'
      ? machine
      : String(machine?.brand || '').trim();
  let candidate = rawBrand;

  if (!candidate && machine && typeof machine === 'object') {
    const nameText = String(machine.exactName || machine.name || '').trim();
    if (nameText) {
      const normName = normalizeSlovakKey(nameText);
      // Skús rozpoznať známu značku na začiatku názvu stroja (napr. "John Deere 6155M", "CAT 320")
      const sortedAliases = Array.from(CANONICAL_BRAND_ALIASES.keys()).sort(
        (a, b) => b.length - a.length
      );
      for (const alias of sortedAliases) {
        if (normName === alias || normName.startsWith(`${alias} `)) {
          const label = CANONICAL_BRAND_ALIASES.get(alias);
          return { key: normalizeSlovakKey(label), label };
        }
      }
    }
  }

  const norm = normalizeSlovakKey(candidate);
  if (!norm || GENERIC_NON_BRAND_KEYS.has(norm)) {
    return { key: '', label: '' };
  }

  if (CANONICAL_BRAND_ALIASES.has(norm)) {
    const label = CANONICAL_BRAND_ALIASES.get(norm);
    return { key: normalizeSlovakKey(label), label };
  }

  return { key: norm, label: candidate.trim() };
}

/**
 * Určí, či je stroj hračka alebo stavebnica LEGO.
 */
export function isToyOrLegoMachine(machine) {
  if (!machine || typeof machine !== 'object') return false;
  if (machine.isToyOrModel === true) return true;
  const groupNorm = normalizeSlovakKey(machine.group || machine.groupId);
  if (groupNorm === 'hracky' || groupNorm === 'group-hracky') return true;
  const catNorm = normalizeSlovakKey(machine.category);
  if (catNorm === 'hracky' || catNorm === 'moje hracky') return true;
  if (machine.legoSetNumber || machine.legoSeries || machine.legoInfo) return true;
  const manufacturerNorm = normalizeSlovakKey(machine.toyManufacturer);
  if (manufacturerNorm === 'lego') return true;
  const brandNorm = normalizeSlovakKey(machine.brand);
  if (brandNorm === 'lego' || /\blego\b/i.test(brandNorm)) return true;
  return false;
}

/**
 * Určí, či je stroj zaparkovaný na Parkovisku (kvôli plnej garáži, offline uloženiu alebo žltej neistote).
 */
export function isParkedMachineRecord(machine) {
  if (!machine || typeof machine !== 'object') return false;
  if (typeof machine.parkingReason === 'string' && machine.parkingReason.trim() !== '') {
    return true;
  }
  if (machine.isParked === true || machine.inParking === true) return true;
  const groupNorm = normalizeSlovakKey(machine.group || machine.groupId);
  if (groupNorm === 'parkovisko' || groupNorm === 'group-parkovisko') return true;
  const statusNorm = normalizeSlovakKey(machine.status);
  if (statusNorm === 'parked' || statusNorm === 'review' || statusNorm === 'uncertain') {
    return true;
  }
  if (machine.yellowWarning === true) return true;

  // Ak má stroj explicitnú AI diagnostiku alebo explicitne `manuallyVerified === false`,
  // overíme aj jeho stav zhody cez `isYellowParkedMachine` (žltý stroj patrí na Parkovisko).
  const hasExplicitVerificationContext =
    Boolean(machine.aiDiagnostics) ||
    machine.manuallyVerified === false ||
    (Array.isArray(machine.entries) &&
      machine.entries.some((e) => Boolean(e?.aiDiagnostics) || e?.manuallyVerified === false));
  if (hasExplicitVerificationContext && isYellowParkedMachine(machine)) {
    return true;
  }

  return false;
}

/**
 * Rozpozná kanonické `subcategoryId` (napr. `'sub-bagre'`) zo záznamu stroja.
 */
export function getMachineSubcategoryId(machine) {
  if (!machine || typeof machine !== 'object') return null;
  const candidates = [
    machine.subcategoryId,
    machine.subcategoryIcon,
    machine.category,
  ];
  for (const cand of candidates) {
    if (!cand) continue;
    const resolved = resolveSubcategoryById(cand);
    if (resolved?.icon && SUB_META_BY_ID.has(resolved.icon)) {
      return resolved.icon;
    }
  }
  return null;
}

/**
 * Vráti `true`, iba ak je stroj skutočný pracovný stroj v aktívnej garáži,
 * oprávnený pre párovanie do čiat aj pre započítanie do trofejných pečatí.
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

function machineMatchesSlot(machine, slot) {
  const subId = getMachineSubcategoryId(machine);
  if (!subId) return false;
  return Array.isArray(slot?.subcategoryIds) && slot.subcategoryIds.includes(subId);
}

/**
 * Nájde 1:1 priradenie strojov do slotov karty (zvláda aj poradie strojov prehodené oproti definícii slotov).
 * Vráti usporiadané pole `machineIds` v poradí slotov karty alebo `null`, ak stroje kartu nespĺňajú.
 */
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
 * Zvaliduje existujúce aktívne karty čiat s prísnym pravidlom 1:1 bez duplikátov:
 * - každá karta (`cardId`) smie byť aktívna maximálne 1-krát (duplicitné kópie sú odstránené),
 * - odstráni karty s neznámym `cardId`, chýbajúcim/zmazaným/neoprávneným strojom (hračka, LEGO, Parkovisko),
 * - odstráni duplicitné priradenia strojov (každý zamknutý stroj smie byť max. v 1 karte naraz),
 * - overí, že stroje stále spĺňajú požadované podkategórie slotov karty (pri zmene kategórie sa karta zruší a zvyšný stroj uvoľní),
 * - prepočíta `brandBonus` a `brandName`.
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
    const card = CREW_CARD_BY_ID.get(rawCrew.cardId);
    if (!card) continue;
    // Maximálne 1 unikátna aktívna karta na jedno cardId (žiadne duplikáty ×2, ×3)
    if (seenCardIds.has(card.id)) continue;

    const rawIds = Array.isArray(rawCrew.machineIds)
      ? rawCrew.machineIds.filter((id) => typeof id === 'string' && id.trim())
      : [];
    if (rawIds.length !== card.slots.length) continue;

    // Žiadne duplicitné stroje v rámci jednej karty ani naprieč rôznymi kartami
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

/**
 * Pokúsi sa poskladať 1 inštanciu danej karty z dostupných voľných strojov.
 * Ak je viac kandidátov pre 2./3. slot, uprednostní rovnakú značku kvôli `brandBonus`.
 */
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

  // Skús najprv nájsť kombináciu s rovnakou značkou (brandBonus)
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

  // Inak nájdi prvú platnú 1:1 kombináciu voľných strojov (backtracking pre prekrývajúce sa sloty)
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
 * Automatické párovanie voľných strojov podľa modelu „1 unikátna karta na čatu bez duplikátov“:
 * 1. Existujúce platné karty (ručne vytvorené alebo priradené na stavbu) ostávajú nedotknuté (max. 1 na `cardId`).
 * 2. Prechádza karty v poradí (`priorityCardIds` + zvyšok `CREW_CARDS`); pre každú zatiaľ neaktívnu kartu
 *    priradí najviac **1×** inštanciu z voľných (nezamknutých) strojov a použité stroje v nej zamkne (1:1).
 * 3. Zvyšné voľné stroje toho istého typu (napr. 2. sklápač) ostávajú automaticky k dispozícii pre ďalšie karty.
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

  // Zostav poradie kariet: najprv prioritné (bez duplikátov), potom zvyšok `CREW_CARDS`
  const orderedCardIds = [];
  const seenCards = new Set();
  for (const cardId of Array.isArray(priorityCardIds) ? priorityCardIds : []) {
    if (CREW_CARD_BY_ID.has(cardId) && !seenCards.has(cardId)) {
      seenCards.add(cardId);
      orderedCardIds.push(cardId);
    }
  }
  for (const card of CREW_CARDS) {
    if (!seenCards.has(card.id)) {
      seenCards.add(card.id);
      orderedCardIds.push(card.id);
    }
  }

  const createdCrews = [];
  const remainingFree = [...eligibleFree];

  // Jediný prechod: pre každú neaktívnu kartu priraď najviac 1× unikátnu zhodu a zamkni jej stroje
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

/**
 * Rozpustí existujúcu čatu a uvoľní jej zamknuté stroje späť medzi voľné.
 * Čatu priradenú na stavbe (`assignedBuildingId !== null`) nemožno rozpustiť, kým sa neuvoľní zo stavby.
 */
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

/**
 * Vráti zoznam vhodných strojov v garáži pre konkrétny slot karty rozdelený na:
 * - `freeMachines`: voľné stroje pripravené na „Priradiť“,
 * - `movableFromFreeCrews`: stroje v inej voľnej karte pripravené na 1-klikové „Presunúť sem“,
 * - `lockedOnBuilding`: stroje v čate zamknutej na stavbe (len na zobrazenie dôvodu zamknutia).
 */
export function getSlotCandidatesForCard(
  cardId,
  slotIndex,
  activeMachines = [],
  crews = [],
  draftSlotMachineIds = []
) {
  const card = CREW_CARD_BY_ID.get(cardId);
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

/**
 * Priradí voľný stroj alebo jedným kliknutím presunie stroj z inej voľnej karty do zvoleného slotu karty.
 * - Každá karta môže byť aktívna maximálne 1-krát (`reason: 'card_already_active'`).
 * - Ak stroj patrí čate zamknutej na stavbe, operáciu odmietne (`reason: 'locked_on_building'`).
 * - Ak stroj patrí inej voľnej karte, automaticky ju rozpustí a jej zvyšné stroje uvoľní.
 */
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

  const card = CREW_CARD_BY_ID.get(cardId);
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

  if (sourceCrew && sourceCrew.cardId === card.id) {
    return {
      ok: false,
      reason: 'already_in_card',
      completed: false,
      buildingId: null,
      movedFromCrew: null,
      createdCrew: null,
      freedMachineIds: [],
      draftSlotMachineIds: Array.isArray(draftSlotMachineIds) ? [...draftSlotMachineIds] : [],
      crews: validCrews,
    };
  }

  // Ak bol stroj v inej voľnej čate, najprv ju rozpusť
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

  // Zostav sloty cieľovej karty: vybraný slot + platné voľné draft sloty + dopárovanie zvyšných voľných strojov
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

  // Ak sú všetky sloty karty obsadené, vytvor kompletnú novú čatu (manual: true)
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

  // Karta ešte nemá voľné stroje do všetkých slotov — vráť priebežný výber a uvoľnené stroje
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
      // Mriežka 3 desatinných miest (~110 m) zlučuje rovnaké miesto a rozlišuje rôzne lokality
      const key = `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`;
      uniqueKeys.add(key);
    }
  }
  return uniqueKeys.size;
}

/**
 * Vyhodnotí stav odomknutia a progres (`current` / `target`) pre všetkých 5 trofejných pečatí.
 * Hračky, LEGO a zaparkované stroje (`garage_full`, žlté) sú vylúčené.
 */
export function evaluateTrophyCards(activeMachines = []) {
  const eligible = (Array.isArray(activeMachines) ? activeMachines : []).filter((m) =>
    isEligibleForCrew(m)
  );
  const totalCount = eligible.length;

  // Počty strojov podľa kanonickej známej značky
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

  // Unikátne GPS lokality
  const uniqueGpsCount = collectUniqueGpsLocations(eligible);

  // Unikátne podkategórie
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

    // velky-sef-garaze: 25 strojov naprieč aspoň 5 kategóriami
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
 * Zostaví kompletný prehľad všetkých 11 kariet čiat pre zobrazenie v UI (`CardsView.jsx`)
 * z aktívnych strojov garáže a voliteľne existujúcich čiat.
 * - Pri poskladanej čate označí všetky jej sloty ako splnené (`fulfilled: true`) a vráti spárované stroje.
 * - Pri neposkladanej čate označí farebne sloty, pre ktoré už má používateľ voľný oprávnený stroj.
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
      crew: activeCrew,
      crews: matchedCrews,
      lockedMachines: activeCrew ? activeCrew.machines : [],
      count,
      unlocked: Boolean(activeCrew),
      hasBrandBonus: Boolean(activeCrew?.brandBonus),
      brandName: activeCrew?.brandName || null,
      slotStates,
    };
  });
}

