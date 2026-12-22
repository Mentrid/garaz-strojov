/**
 * Centrálna 2-úrovňová stromová taxonómia strojov pre Garáž strojov:
 * 4 hlavné skupiny (group-*) -> 20 podkategórií (sub-*)
 * + spätná kompatibilita pre staršie záznamy z Firestore, IndexedDB a SEED_MACHINES.
 */

export const CATEGORY_GROUPS = [
  {
    id: 'stavba',
    label: 'Stavba',
    subtitle: 'Bagre, žeriavy...',
    subtitleClass: 'text-[#2b1b00]',
    icon: 'group-stavba',
    bg: '#FFB800',
    ledge: '#9E7200',
    cardLedge: '#B46900',
    gradient: 'linear-gradient(180deg, #ffde59 0%, #ffb703 58%, #e5980b 100%)',
    badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #fff4cc 68%, #ffd970 100%)',
    text: '#1F1600',
    subcategories: [
      {
        name: 'Bagre',
        icon: 'sub-bagre',
        rankTitle: 'Bagrista',
        emoji: '🚜',
      },
      {
        name: 'Nakladače',
        icon: 'sub-nakladace',
        rankTitle: 'Strojník nakladača',
        emoji: '🚜',
      },
      {
        name: 'Buldozéry',
        icon: 'sub-buldozery',
        rankTitle: 'Buldozerista',
        emoji: '🚧',
      },
      {
        name: 'Žeriavy a plošiny',
        icon: 'sub-zeriavy-plosiny',
        rankTitle: 'Žeriavnik',
        emoji: '🏗️',
      },
      {
        name: 'Miešačky a betón',
        icon: 'sub-miesacky-beton',
        rankTitle: 'Betonár',
        emoji: '🚛',
      },
      {
        name: 'Valce a cestári',
        icon: 'sub-valce-cestari',
        rankTitle: 'Cestár',
        emoji: '🚧',
      },
      {
        name: 'Špeciálne stroje',
        icon: 'sub-specialne-stroje',
        rankTitle: 'Majster špeciálov',
        emoji: '⚙️',
      },
    ],
  },
  {
    id: 'nakladiaky',
    label: 'Nákladiaky',
    subtitle: 'Sklápače, cisterny...',
    subtitleClass: 'text-white/95',
    icon: 'group-nakladiaky',
    bg: '#FF5500',
    ledge: '#822700',
    cardLedge: '#9A2500',
    gradient: 'linear-gradient(180deg, #ff7e47 0%, #f94c10 58%, #d93805 100%)',
    badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #ffe6db 68%, #ffb494 100%)',
    text: '#FFFFFF',
    subcategories: [
      {
        name: 'Sklápače',
        icon: 'sub-sklapace',
        rankTitle: 'Vodič sklápača',
        emoji: '🚛',
      },
      {
        name: 'Kamióny a valníky',
        icon: 'sub-kamiony-valniky',
        rankTitle: 'Kamionista',
        emoji: '🚚',
      },
      {
        name: 'Cisterny',
        icon: 'sub-cisterny',
        rankTitle: 'Cisternár',
        emoji: '🚛',
      },
      {
        name: 'Odťahovky a prepravníky',
        icon: 'sub-odtahovky',
        rankTitle: 'Odťahovkár',
        emoji: '🛻',
      },
      {
        name: 'Vysokozdvižné vozíky',
        icon: 'sub-voziky',
        rankTitle: 'Skladník',
        emoji: '🏗️',
      },
    ],
  },
  {
    id: 'pole-les',
    label: 'Pole a les',
    subtitle: 'Traktory, kombajny...',
    subtitleClass: 'text-white/95',
    icon: 'group-pole-les',
    bg: '#2ECC71',
    ledge: '#188A48',
    cardLedge: '#0E7032',
    gradient: 'linear-gradient(180deg, #52e389 0%, #22c55e 58%, #159a47 100%)',
    badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #dcfce7 68%, #9be9b7 100%)',
    text: '#052E16',
    subcategories: [
      {
        name: 'Traktory',
        icon: 'sub-traktory',
        rankTitle: 'Traktorista',
        emoji: '🚜',
      },
      {
        name: 'Kombajny a zberače',
        icon: 'sub-kombajny',
        rankTitle: 'Kombajnista',
        emoji: '🌾',
      },
      {
        name: 'Lesné stroje',
        icon: 'sub-lesne-stroje',
        rankTitle: 'Lesník',
        emoji: '🌲',
      },
      {
        name: 'Kosačky a záhrada',
        icon: 'sub-kosacky',
        rankTitle: 'Záhradník',
        emoji: '🌿',
      },
    ],
  },
  {
    id: 'mesto-zima',
    label: 'Mesto a zima',
    subtitle: 'Smetiari, pluhy...',
    subtitleClass: 'text-[#052f3a]',
    icon: 'group-mesto-zima',
    bg: '#00D8F1',
    ledge: '#007A89',
    cardLedge: '#00738A',
    gradient: 'linear-gradient(180deg, #62f2ff 0%, #06cbe5 58%, #00a3bf 100%)',
    badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #dffaff 68%, #9ae9f7 100%)',
    text: '#04252E',
    subcategories: [
      {
        name: 'Smetiari',
        icon: 'sub-smetiari',
        rankTitle: 'Smetiar',
        emoji: '♻️',
      },
      {
        name: 'Zametacie a čistiace autá',
        icon: 'sub-zametacie',
        rankTitle: 'Mestský čistič',
        emoji: '🧹',
      },
      {
        name: 'Snežné pluhy a sypače',
        icon: 'sub-snezne-pluhy',
        rankTitle: 'Zimný cestár',
        emoji: '❄️',
      },
      {
        name: 'Ratraky a horské stroje',
        icon: 'sub-ratraky',
        rankTitle: 'Ratrakár',
        emoji: '🏔️',
      },
    ],
  },
];

export const TOYS_GROUP = {
  id: 'hracky',
  label: 'Hračky',
  icon: 'group-hracky',
  bg: '#8B5CF6',
  ledge: '#5B21B6',
  cardLedge: '#4C1D95',
  gradient: 'linear-gradient(180deg, #b882ff 0%, #8b4cf6 58%, #6d28d9 100%)',
  badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #f3e8ff 68%, #d8b4fe 100%)',
  text: '#FFFFFF',
};

export const PARKING_GROUP = {
  id: 'parkovisko',
  label: 'Parkovisko',
  icon: 'group-parkovisko',
  bg: '#2563EB',
  ledge: '#1E3A8A',
  cardLedge: '#1E3A8A',
  gradient: 'linear-gradient(180deg, #64a8ff 0%, #2563eb 58%, #1d4ed8 100%)',
  badgeBg: 'radial-gradient(circle at 35% 28%, #ffffff 0%, #e0f2fe 68%, #93c5fd 100%)',
  text: '#FFFFFF',
};

export const GROUP_IDS = CATEGORY_GROUPS.map((g) => g.id);

export const ALL_SUBCATEGORIES = CATEGORY_GROUPS.flatMap((group) =>
  group.subcategories.map((sub) => ({
    ...sub,
    groupId: group.id,
    groupLabel: group.label,
    groupIcon: group.icon,
    bg: group.bg,
    ledge: group.ledge,
    text: group.text,
  }))
);

export const ALL_SUBCATEGORY_NAMES = ALL_SUBCATEGORIES.map((s) => s.name);
export const ALL_SUBCATEGORY_IDS = ALL_SUBCATEGORIES.map((s) => s.icon);

export function normalizeSlovakKey(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const GROUP_BY_ID = new Map(CATEGORY_GROUPS.map((g) => [g.id, g]));
const GROUP_BY_NORM = new Map();
for (const g of CATEGORY_GROUPS) {
  GROUP_BY_NORM.set(normalizeSlovakKey(g.id), g);
  GROUP_BY_NORM.set(normalizeSlovakKey(g.label), g);
  GROUP_BY_NORM.set(normalizeSlovakKey(g.icon.replace(/^group-/, '')), g);
}

const SUB_BY_NAME = new Map(ALL_SUBCATEGORIES.map((s) => [s.name, s]));
const SUB_BY_NORM = new Map(
  ALL_SUBCATEGORIES.map((s) => [normalizeSlovakKey(s.name), s])
);
for (const s of ALL_SUBCATEGORIES) {
  SUB_BY_NORM.set(normalizeSlovakKey(s.icon), s);
  SUB_BY_NORM.set(normalizeSlovakKey(s.icon.replace(/^sub-/, '')), s);
}

/**
 * Vyhľadá platnú podkategóriu podľa jej `subcategoryId` (napr. `"sub-lesne-stroje"`)
 * alebo slovenského názvu (napr. `"Lesné stroje"`). Pri neznámej hodnote vráti `null`.
 */
export function resolveSubcategoryById(subcategoryIdOrName) {
  if (typeof subcategoryIdOrName !== 'string') return null;
  const trimmed = subcategoryIdOrName.trim();
  if (!trimmed) return null;
  const found =
    SUB_BY_NAME.get(trimmed) || SUB_BY_NORM.get(normalizeSlovakKey(trimmed)) || null;
  if (!found) return null;
  return {
    ...found,
    subcategoryId: found.icon,
    group: found.groupId,
    category: found.name,
  };
}

/**
 * Vráti správne `groupId` (napr. `"pole-les"`) pre zadané `subcategoryId` alebo názov podkategórie.
 */
export function getGroupIdForSubcategory(subcategoryIdOrName) {
  const found = resolveSubcategoryById(subcategoryIdOrName);
  return found ? found.groupId : null;
}

/**
 * Normalizuje pole alternatívnych `subcategoryId` z Kroku 2:
 * ponechá iba platné a unikátne `sub-*` identifikátory rôzne od hlavnej podkategórie (max `maxItems`).
 */
export function normalizeAlternativeSubcategories(
  rawList,
  primarySubcategoryIdOrName = '',
  maxItems = 3
) {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const primary = resolveSubcategoryById(primarySubcategoryIdOrName);
  const primaryId = primary ? primary.subcategoryId : '';
  const seen = new Set(primaryId ? [primaryId] : []);
  const out = [];

  for (const item of rawList) {
    const resolved = resolveSubcategoryById(item);
    if (!resolved) continue;
    if (seen.has(resolved.subcategoryId)) continue;
    seen.add(resolved.subcategoryId);
    out.push(resolved.subcategoryId);
    if (out.length >= maxItems) break;
  }

  return out;
}

// Explicitné aliasy pre staré jednovrstvové kategórie z predchádzajúcich verzií aplikácie
const LEGACY_CATEGORY_EXACT_MAP = new Map([
  ['bagre', 'Bagre'],
  ['bager', 'Bagre'],
  ['rypadla', 'Bagre'],
  ['rypadlo', 'Bagre'],
  ['minibagre', 'Bagre'],
  ['traktor bager', 'Bagre'],
  ['traktor bagre', 'Bagre'],
  ['traktorbager', 'Bagre'],
  ['traktorbagre', 'Bagre'],
  ['nakladace', 'Nakladače'],
  ['nakladac', 'Nakladače'],
  ['celne nakladace', 'Nakladače'],
  ['smykom riadene nakladace', 'Nakladače'],
  ['teleskopicke manipulatory', 'Nakladače'],
  ['manipulatory', 'Nakladače'],
  ['buldozery', 'Buldozéry'],
  ['buldozer', 'Buldozéry'],
  ['hrnace', 'Buldozéry'],
  ['zeriavy', 'Žeriavy a plošiny'],
  ['zeriav', 'Žeriavy a plošiny'],
  ['autozeriavy', 'Žeriavy a plošiny'],
  ['plosiny', 'Žeriavy a plošiny'],
  ['montazne plosiny', 'Žeriavy a plošiny'],
  ['zdvihacie plosiny', 'Žeriavy a plošiny'],
  ['domiesavace', 'Miešačky a betón'],
  ['domiesavac', 'Miešačky a betón'],
  ['miesacky', 'Miešačky a betón'],
  ['miesacka', 'Miešačky a betón'],
  ['betonpumpy', 'Miešačky a betón'],
  ['cerpadla betonu', 'Miešačky a betón'],
  ['valce', 'Valce a cestári'],
  ['valec', 'Valce a cestári'],
  ['cestne valce', 'Valce a cestári'],
  ['finisery', 'Valce a cestári'],
  ['cestne frezy', 'Valce a cestári'],
  ['grejdre', 'Valce a cestári'],
  ['cestari', 'Valce a cestári'],
  ['specialne stroje', 'Špeciálne stroje'],
  ['vrtne supravy', 'Špeciálne stroje'],
  ['hasicske auta', 'Špeciálne stroje'],
  ['zachranarske stroje', 'Špeciálne stroje'],
  ['zeleznicne stroje', 'Špeciálne stroje'],
  ['sklapace', 'Sklápače'],
  ['sklapac', 'Sklápače'],
  ['dampery', 'Sklápače'],
  ['vyklapace', 'Sklápače'],
  ['kamiony', 'Kamióny a valníky'],
  ['kamion', 'Kamióny a valníky'],
  ['tahace', 'Kamióny a valníky'],
  ['valniky', 'Kamióny a valníky'],
  ['kamiony a tahace', 'Kamióny a valníky'],
  ['cisterny', 'Cisterny'],
  ['cisterna', 'Cisterny'],
  ['odtahovky', 'Odťahovky a prepravníky'],
  ['odtahovka', 'Odťahovky a prepravníky'],
  ['prepravniky', 'Odťahovky a prepravníky'],
  ['podvalniky', 'Odťahovky a prepravníky'],
  ['vysokozdvizne voziky', 'Vysokozdvižné vozíky'],
  ['voziky', 'Vysokozdvižné vozíky'],
  ['paletove voziky', 'Vysokozdvižné vozíky'],
  ['jasterice', 'Vysokozdvižné vozíky'],
  ['traktory', 'Traktory'],
  ['traktor', 'Traktory'],
  ['kombajny', 'Kombajny a zberače'],
  ['kombajn', 'Kombajny a zberače'],
  ['rezacky', 'Kombajny a zberače'],
  ['zberace', 'Kombajny a zberače'],
  ['lesne stroje', 'Lesné stroje'],
  ['harvestery', 'Lesné stroje'],
  ['vyvazacky', 'Lesné stroje'],
  ['lesne traktory', 'Lesné stroje'],
  ['kosacky', 'Kosačky a záhrada'],
  ['kosacka', 'Kosačky a záhrada'],
  ['zahradne traktory', 'Kosačky a záhrada'],
  ['malotraktory', 'Kosačky a záhrada'],
  ['smetiari', 'Smetiari'],
  ['smetiarske auta', 'Smetiari'],
  ['smetiarske auto', 'Smetiari'],
  ['odpadove vozidla', 'Smetiari'],
  ['zametacie auta', 'Zametacie a čistiace autá'],
  ['cistiace auta', 'Zametacie a čistiace autá'],
  ['polievacie auta', 'Zametacie a čistiace autá'],
  ['komunalne auta', 'Zametacie a čistiace autá'],
  ['snezne pluhy', 'Snežné pluhy a sypače'],
  ['sypace', 'Snežné pluhy a sypače'],
  ['snezne frezy', 'Snežné pluhy a sypače'],
  ['zimna udrzba', 'Snežné pluhy a sypače'],
  ['ratraky', 'Ratraky a horské stroje'],
  ['ratrak', 'Ratraky a horské stroje'],
  ['horske stroje', 'Ratraky a horské stroje'],
]);

const KEYWORD_RULES = [
  { pattern: /\b(ratrak|snezn[ey]\s*pas|svahov|pistenbully|prinoth)\b/, target: 'Ratraky a horské stroje' },
  { pattern: /\b(snezn\w*\s*pluh|sypac|snezn\w*\s*frez|odhrnac|posyp)\b/, target: 'Snežné pluhy a sypače' },
  { pattern: /\b(smetiar\w*|odpad\w*|kuka\s*voz|kontajner\w*\s*odpad)\b/, target: 'Smetiari' },
  { pattern: /\b(zametac\w*|cistiac\w*|polievac\w*|kanalizac\w*|kropiac\w*)\b/, target: 'Zametacie a čistiace autá' },
  { pattern: /\b(domiesavac\w*|miesack\w*|beton\w*|autodomiesavac\w*|mix\b)/, target: 'Miešačky a betón' },
  { pattern: /\b(zeriav\w*|autozeriav\w*|plosin\w*|zdvihac\w*\s*plosin)\b/, target: 'Žeriavy a plošiny' },
  { pattern: /\b(valec|valce|valcov\w*|finiser\w*|asfalt\w*|cestn\w*\s*frez\w*|grejder\w*|grader)\b/, target: 'Valce a cestári' },
  { pattern: /\b(buldozer\w*|dozer\w*|hrnac\w*)\b/, target: 'Buldozéry' },
  { pattern: /\b(traktor\s*bag(?:e?r|or)\w*|bager\w*|bagr\w*|rypadl\w*|minibag\w*|kracajuc\w*)\b/, target: 'Bagre' },
  { pattern: /\b(nakladac\w*|manipulator\w*|telehandler|smykom\s*riaden\w*|bobcat|unc\b)/, target: 'Nakladače' },
  { pattern: /\b(kombajn\w*|rezack\w*|zberac\w*|obiln\w*|lexion|claas\s*jaguar)\b/, target: 'Kombajny a zberače' },
  { pattern: /\b(lesn\w*|harvest\w*|vyvazac\w*|forwarder|skidder|lkt\b|ukt\b|drevorub\w*)\b/, target: 'Lesné stroje' },
  { pattern: /\b(kosack\w*|krovinorez\w*|zahradn\w*\s*traktor\w*|mulcovac\w*|malotraktor\w*|rider\b)/, target: 'Kosačky a záhrada' },
  { pattern: /\b(traktor\w*|zetor\w*|fendt\w*|john\s*deere|new\s*holland|massey|valtra)\b/, target: 'Traktory' },
  { pattern: /\b(cistern\w*|fekal\w*|palivov\w*)\b/, target: 'Cisterny' },
  { pattern: /\b(odtahov\w*|prepravnik\w*|podvalnik\w*|autopreprav\w*)\b/, target: 'Odťahovky a prepravníky' },
  { pattern: /\b(vysokozdviz\w*|vozik\w*|jasteric\w*|paletov\w*|retrak\w*|jungheinrich|linde\s*h)\b/, target: 'Vysokozdvižné vozíky' },
  { pattern: /\b(kamion\w*|valnik\w*|tahac\w*|naves\w*|suprav\w*|plachtov\w*|kontajnerov\w*)\b/, target: 'Kamióny a valníky' },
  { pattern: /\b(sklapac\w*|damper\w*|dumper\w*|vyklapac\w*|korb\w*|tatra\b|arocs\b|kipper)\b/, target: 'Sklápače' },
  { pattern: /\b(nakladiak\w*|nakladn\w*\s*aut\w*)\b/, target: 'Sklápače' },
];

export function getGroupById(groupId) {
  if (!groupId) return null;
  return GROUP_BY_ID.get(groupId) || GROUP_BY_NORM.get(normalizeSlovakKey(groupId)) || null;
}

export function getSubcategoryMeta(categoryName) {
  if (!categoryName) return SUB_BY_NAME.get('Špeciálne stroje');
  const direct = SUB_BY_NAME.get(categoryName);
  if (direct) return direct;
  const byNorm = SUB_BY_NORM.get(normalizeSlovakKey(categoryName));
  if (byNorm) return byNorm;
  const resolved = normalizeTaxonomyPair('', categoryName);
  return SUB_BY_NAME.get(resolved.category) || SUB_BY_NAME.get('Špeciálne stroje');
}

/**
 * Normalizuje ľubovoľnú dvojicu (group, category) + doplnkový kontext názvu/popisu
 * na platnú dvojicu z novej 2-úrovňovej stromovej štruktúry (4 skupiny -> 20 podkategórií).
 */
export function normalizeTaxonomyPair(rawGroup, rawCategory, hintText = '') {
  const catNorm = normalizeSlovakKey(rawCategory);
  const groupObj = getGroupById(rawGroup);

  // 1. Ak je category už presne jedna z 20 podkategórií, vráť ju a jej nadradenú skupinu
  if (catNorm && SUB_BY_NORM.has(catNorm)) {
    const sub = SUB_BY_NORM.get(catNorm);
    return {
      group: sub.groupId,
      category: sub.name,
      subcategoryIcon: sub.icon,
      groupIcon: sub.groupIcon,
    };
  }

  // 2. Špecifické staré kategórie ("Nákladiaky" najskôr spresníme podľa názvu stroja, ak je k dispozícii)
  const isGenericLegacy =
    !catNorm ||
    catNorm === 'nakladiaky' ||
    catNorm === 'moje hracky' ||
    catNorm === 'hracky' ||
    catNorm === 'pracovne stroje' ||
    catNorm === 'stavebne stroje';

  if (!isGenericLegacy && LEGACY_CATEGORY_EXACT_MAP.has(catNorm)) {
    const mappedName = LEGACY_CATEGORY_EXACT_MAP.get(catNorm);
    const sub = SUB_BY_NAME.get(mappedName);
    if (sub) {
      return {
        group: sub.groupId,
        category: sub.name,
        subcategoryIcon: sub.icon,
        groupIcon: sub.groupIcon,
      };
    }
  }

  // 3. Analýza kľúčových slov z názvu, originálneho modelu, popisu aj starého názvu kategórie
  const combinedNorm = normalizeSlovakKey(`${rawCategory || ''} ${hintText || ''}`);
  if (combinedNorm) {
    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(combinedNorm)) {
        const sub = SUB_BY_NAME.get(rule.target);
        if (sub) {
          return {
            group: sub.groupId,
            category: sub.name,
            subcategoryIcon: sub.icon,
            groupIcon: sub.groupIcon,
          };
        }
      }
    }
  }

  // 4. Ak bola stará kategória všeobecne "Nákladiaky" bez bližšieho kľúčového slova -> Sklápače
  if (catNorm === 'nakladiaky') {
    const sub = SUB_BY_NAME.get('Sklápače');
    return {
      group: sub.groupId,
      category: sub.name,
      subcategoryIcon: sub.icon,
      groupIcon: sub.groupIcon,
    };
  }

  // 5. Ak máme platnú skupinu, vyber vhodnú predvolenú podkategóriu danej skupiny
  if (groupObj) {
    const fallbackByGroup = {
      stavba: 'Špeciálne stroje',
      nakladiaky: 'Sklápače',
      'pole-les': 'Traktory',
      'mesto-zima': 'Zametacie a čistiace autá',
    };
    const sub =
      SUB_BY_NAME.get(fallbackByGroup[groupObj.id]) || groupObj.subcategories[0];
    const enriched = SUB_BY_NAME.get(sub.name);
    return {
      group: enriched.groupId,
      category: enriched.name,
      subcategoryIcon: enriched.icon,
      groupIcon: enriched.groupIcon,
    };
  }

  // 6. Bezpečný fallback pre netypické pracovné stroje
  const special = SUB_BY_NAME.get('Špeciálne stroje');
  return {
    group: special.groupId,
    category: special.name,
    subcategoryIcon: special.icon,
    groupIcon: special.groupIcon,
  };
}

const BACKHOE_LOADER_MODEL_REGEX =
  /\b(jcb\s*[2345]cx|cat(?:erpillar)?\s*4[1234]\d[a-z]?|case\s*580|komatsu\s*wb\s*9\d|volvo\s*bl\s*[67]\d|new\s*holland\s*b\s*(?:9\d|1\d\d)|terex\s*8\d\d|hidromek\s*102|traktor\s*bag(?:e?r|or)\w*|rypadlo\s*[-–]?\s*nakladac\w*)\b/;

const TRUCK_GENERIC_CATEGORIES = new Set([
  'Sklápače',
  'Kamióny a valníky',
  'Špeciálne stroje',
]);

const TOY_BRAND_CLUE_REGEX =
  /\b(bruder|siku|lego\s*technic|dickie\s*toys|wader|majorette|matchbox|hot\s*wheels)\b/;

const TOY_ENVIRONMENT_CLUE_REGEX =
  /\b(detska\s*ruka|na\s*koberci|koberec\s*v\s*izbe|plastov[ey]\s*(?:model|hrack|spoj|skrutk|koles)|maketa\s*na\s*stole|zberatelsk\w*\s*model)\b/;

/**
 * Deterministická poistka pre hraničné prípady klasifikácie po odpovedi Gemini:
 * 1. Traktor bager (JCB 3CX/4CX, CAT 428 a pod.) vždy patrí do „Bagre“ (nie Traktory ani Nakladače).
 * 2. Nákladné autá so špeciálnou nadstavbou sa radia podľa nadstavby (Miešačky a betón, Cisterny, Smetiari, Snežné pluhy a sypače, Zametacie a čistiace autá).
 * 3. Zjavná značka hračky (Bruder, SIKU, LEGO Technic...) alebo zjavné hračkárske prostredie vždy zapne `isToyOrModel = true`.
 */
export function applyEdgeCaseMachineGuards(parsed = {}, resolvedTaxonomy = null) {
  const baseTax =
    resolvedTaxonomy ||
    normalizeTaxonomyPair(parsed?.group, parsed?.category, parsed?.exactName || '');

  const clues =
    parsed?.visualClues && typeof parsed.visualClues === 'object'
      ? parsed.visualClues
      : {};

  const fullTextNorm = normalizeSlovakKey(
    [
      parsed?.exactName,
      parsed?.originalMachineName,
      parsed?.shortDescription,
      parsed?.detailedDescription,
      parsed?.detectedObjectLabel,
      clues.markingsAndLogos,
      clues.chassisAndWorkPart,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const superstructureNorm = normalizeSlovakKey(
    [
      parsed?.shortDescription,
      parsed?.detectedObjectLabel,
      clues.chassisAndWorkPart,
    ]
      .filter(Boolean)
      .join(' ')
  );

  let targetCategory = baseTax.category;

  // 1. Traktor bager (predná lopata + zadné podkopové rameno, JCB 3CX/4CX, CAT 428...) -> vždy Bagre
  const hasFrontAndRearBackhoe =
    /\b(predn\w*\s*(?:lopat|lyzic))\b/.test(fullTextNorm) &&
    /\b(podkop\w*|zadn\w*\s*(?:ramen|kopac|lyzic))\b/.test(fullTextNorm);
  if (
    (BACKHOE_LOADER_MODEL_REGEX.test(fullTextNorm) || hasFrontAndRearBackhoe) &&
    (targetCategory === 'Traktory' ||
      targetCategory === 'Nakladače' ||
      targetCategory === 'Špeciálne stroje')
  ) {
    targetCategory = 'Bagre';
  }

  // 2. Nákladiaky podľa pracovnej nadstavby
  if (TRUCK_GENERIC_CATEGORIES.has(targetCategory)) {
    if (
      /\b(miesac\w*\s*bub(?:on|n\w*)|autodomiesavac\w*|domiesavac\w*\s*beton\w*|betonpump\w*|cerpadl\w*\s*beton\w*)\b/.test(
        superstructureNorm
      )
    ) {
      targetCategory = 'Miešačky a betón';
    } else if (
      /\b(lisovac\w*\s*nadstavb\w*|nadstavb\w*\s*na\s*odpad\w*|smetiarsk\w*|kuka\s*voz\w*|zber\w*\s*odpad\w*)\b/.test(
        superstructureNorm
      )
    ) {
      targetCategory = 'Smetiari';
    } else if (
      /\b(snezn\w*\s*pluh\w*|snezn\w*\s*radlic\w*|radlic\w*\s*na\s*sneh\w*|posypac\w*|sypac\w*\s*sol\w*|zimn\w*\s*udrzb\w*)\b/.test(
        superstructureNorm
      )
    ) {
      targetCategory = 'Snežné pluhy a sypače';
    } else if (
      /\b(cistern\w*|valcov\w*\s*nadrz\w*|palivov\w*\s*nadrz\w*|fekaln\w*)\b/.test(
        superstructureNorm
      )
    ) {
      targetCategory = 'Cisterny';
    } else if (
      /\b(zametac\w*\s*kef\w*|zametac\w*\s*aut\w*|kropiac\w*\s*aut\w*|cistiac\w*\s*aut\w*)\b/.test(
        superstructureNorm
      )
    ) {
      targetCategory = 'Zametacie a čistiace autá';
    }
  }

  const finalSub = SUB_BY_NAME.get(targetCategory) || getSubcategoryMeta(targetCategory);
  const finalTaxonomy = {
    group: finalSub.groupId,
    category: finalSub.name,
    subcategoryIcon: finalSub.icon,
    groupIcon: finalSub.groupIcon,
  };

  // 3. Hračka vs. reálny stroj — ak vizuálne indície alebo výrobca jasne indikujú hračku/model
  const toyCheckNorm = normalizeSlovakKey(
    [
      parsed?.toyManufacturer,
      parsed?.exactName,
      clues.markingsAndLogos,
      clues.environmentAndScale,
    ]
      .filter(Boolean)
      .join(' ')
  );
  const isToyOrModel =
    Boolean(parsed?.isToyOrModel) ||
    TOY_BRAND_CLUE_REGEX.test(toyCheckNorm) ||
    TOY_ENVIRONMENT_CLUE_REGEX.test(normalizeSlovakKey(clues.environmentAndScale || ''));

  return {
    ...finalTaxonomy,
    isToyOrModel,
  };
}

const DETERMINISTIC_TOY_BRAND_REGEX =
  /\b(bruder|siku|lego(?:\s*(?:city|technic|duplo|creator))?|lena|dickie\s*toys|wader|majorette|matchbox|hot\s*wheels)\b/;

const DETERMINISTIC_TOY_SCALE_POSITIVE_REGEX =
  /\b(hrack\w*|maket\w*|zberatelsk\w*\s*model|plastov[ey]\s*(?:model|diely|spoj|skrutk|koles)|na\s*koberci|na\s*stole|pieskovisk\w*|detska\s*ruka)\b/;

const DETERMINISTIC_TOY_SCALE_NEGATION_REGEX =
  /\b(?:nie\s+je\s+hrack\w*|nie\s+hrack\w*|nejde\s+o\s+hrack\w*|skutocn\w*\s+(?:stroj|bager|traktor|naklad\w*|ratrak|vozidl\w*)|realn\w*\s+(?:stroj|exterier))\b/;

const DETERMINISTIC_KASSBOHRER_TRAILER_REGEX =
  /\b(naves\w*|prives\w*|cistern\w*|valnik\w*|kontajner\w*|podvalnik\w*)\b/;

export const DETERMINISTIC_MODEL_CATEGORY_RULES = [
  {
    id: 'model-snow-groomer',
    subcategoryId: 'sub-ratraky',
    label: 'PistenBully / Prinoth / Kässbohrer (ratrak)',
    match: ({ brandText, combinedText }) => {
      if (/\b(pisten\s*bully|prinoth)\b/.test(combinedText)) {
        return combinedText.match(/\b(pisten\s*bully|prinoth)\b/)?.[0] || 'ratrak';
      }
      if (
        /\bkassbohrer\b/.test(brandText || combinedText) &&
        !DETERMINISTIC_KASSBOHRER_TRAILER_REGEX.test(combinedText)
      ) {
        return 'Kässbohrer';
      }
      return null;
    },
  },
  {
    id: 'model-lkt-forestry',
    subcategoryId: 'sub-lesne-stroje',
    label: 'LKT (lesný kolesový traktor)',
    match: ({ brandText, combinedText }) => {
      const m =
        brandText.match(/\blkt(?:\s*\d+[a-z]?)?\b/) ||
        combinedText.match(/\blkt(?:\s*\d+[a-z]?)?\b/);
      return m ? m[0].toUpperCase() : null;
    },
  },
  {
    id: 'model-locust-unc-loader',
    subcategoryId: 'sub-nakladace',
    label: 'Locust / UNC (šmykom riadený nakladač)',
    match: ({ brandText, combinedText }) => {
      const m =
        brandText.match(/\b(?:locust|unc)(?:\s*\d+[a-z]?)?\b/) ||
        combinedText.match(/\b(?:locust|unc)(?:\s*\d+[a-z]?)?\b/);
      return m ? m[0] : null;
    },
  },
  {
    id: 'hybrid-ratrak',
    subcategoryId: 'sub-ratraky',
    label: 'Pásy + radlica na úpravu zjazdoviek (ratrak)',
    match: ({ combinedText }) => {
      if (/\bratrak\w*\b/.test(combinedText)) return 'ratrak';
      if (
        /\bpas(?:y|ov\w*)\b/.test(combinedText) &&
        /\b(zjazdovk\w*|lyziarsk\w*\s*(?:svah|trat)\w*|uprav\w*\s*(?:zjazdov|sneh)\w*)\b/.test(
          combinedText
        )
      ) {
        return 'pásy + úprava zjazdoviek';
      }
      return null;
    },
  },
  {
    id: 'hybrid-snow-plow',
    subcategoryId: 'sub-snezne-pluhy',
    label: 'Snežná radlica alebo posýpač',
    match: ({ combinedText }) => {
      const m = combinedText.match(
        /\b(snezn\w*\s*(?:radlic|pluh)\w*|radlic\w*\s*na\s*sneh\w*|posypac\w*|sypac\w*(?:\s*sol\w*)?)\b/
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'hybrid-backhoe-loader',
    subcategoryId: 'sub-bagre',
    label: 'Rýpadlo-nakladač / traktor bager',
    match: ({ combinedText }) => {
      if (BACKHOE_LOADER_MODEL_REGEX.test(combinedText)) {
        return combinedText.match(BACKHOE_LOADER_MODEL_REGEX)?.[0] || 'rýpadlo-nakladač';
      }
      if (
        /\b(predn\w*\s*(?:lopat|lyzic))\b/.test(combinedText) &&
        /\b(podkop\w*|zadn\w*\s*(?:ramen|kopac|lyzic))\b/.test(combinedText)
      ) {
        return 'predná lyžica + zadný podkop';
      }
      return null;
    },
  },
  {
    id: 'hybrid-concrete-mixer',
    subcategoryId: 'sub-miesacky-beton',
    label: 'Miešací bubon na betón / betónpumpa',
    match: ({ combinedText }) => {
      const m = combinedText.match(
        /\b(miesac\w*\s*bub(?:on|n\w*)|autodomiesavac\w*|domiesavac\w*\s*beton\w*|betonpump\w*|cerpadl\w*\s*beton\w*)\b/
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'hybrid-street-sweeper',
    subcategoryId: 'sub-zametacie',
    label: 'Zametacie kefy / čistiace vozidlo',
    match: ({ combinedText }) => {
      const m = combinedText.match(
        /\b(zametac\w*\s*kef\w*|zametac\w*\s*(?:aut|vozidl)\w*|kropiac\w*\s*aut\w*)\b/
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'hybrid-crawler-bulldozer',
    subcategoryId: 'sub-buldozery',
    label: 'Pásový buldozér s čelnou radlicou (CAT D / Komatsu D / Liebherr PR)',
    match: ({ combinedText }) => {
      if (/\b(ratrak\w*|pisten\s*bully|prinoth|zjazdovk\w*|snezn\w*\s*(?:pluh|radlic)\w*)\b/.test(combinedText)) {
        return null;
      }
      const modelMatch = combinedText.match(
        /\b(?:cat(?:erpillar)?\s*d(?:[1-9]|1[01])[a-z]?(?:\b|-)|komatsu\s*d(?:3[179]|51|61|65|71|85|155|275|375|475)[a-z]?|liebherr\s*pr\s*7\d\d|shantui\s*sd\d\d)\b/
      );
      if (modelMatch) return modelMatch[0];
      if (
        /\b(buldozer\w*|dozer\w*)\b/.test(combinedText) &&
        !/\b(traktor\s*bager|rypadlo|bager|nakladac)\b/.test(combinedText)
      ) {
        return combinedText.match(/\b(buldozer\w*|dozer\w*)\b/)?.[0] || 'buldozér';
      }
      return null;
    },
  },
];

function isToyFromStep1OrStep2(step1Result = {}, step2Result = {}) {
  if (step1Result?.isToyOrModel === true || step2Result?.isToyOrModel === true) {
    return true;
  }
  const s2GroupNorm = normalizeSlovakKey(step2Result?.group);
  if (s2GroupNorm === 'hracky' || s2GroupNorm === 'group-hracky') {
    return true;
  }

  const brandAndMarkersNorm = normalizeSlovakKey(
    [
      ...(Array.isArray(step1Result?.visibleText) ? step1Result.visibleText : []),
      step1Result?.brand,
      step1Result?.exactName,
      step2Result?.brand,
      step2Result?.exactName,
      step2Result?.toyManufacturer,
      step2Result?.visualClues?.markingsAndLogos,
    ]
      .filter(Boolean)
      .join(' ')
  );
  if (DETERMINISTIC_TOY_BRAND_REGEX.test(brandAndMarkersNorm)) {
    return true;
  }

  const scaleNorm = normalizeSlovakKey(
    [
      step1Result?.scaleAssessment,
      step1Result?.visualCues?.environment,
      step2Result?.visualClues?.environmentAndScale,
    ]
      .filter(Boolean)
      .join(' ')
  );
  if (!scaleNorm) return false;

  const cleanedScale = scaleNorm.replace(
    new RegExp(DETERMINISTIC_TOY_SCALE_NEGATION_REGEX.source, 'g'),
    ''
  );
  return DETERMINISTIC_TOY_SCALE_POSITIVE_REGEX.test(cleanedScale);
}

/**
 * Deterministický post-processing kategórie po Kroku 2 na základe dôkazov z Kroku 1
 * (`visibleText`, `brand`, `visualCues`, `scaleAssessment`) a výstupu Kroku 2.
 *
 * - Hračky (`isToyOrModel === true` alebo hračkárske znaky zo `scaleAssessment`) vždy zostávajú
 *   v skupine `group-hracky` a nikdy sa neprepíšu na skutočný stroj.
 * - Pri skutočných strojoch aplikuje slovník jednoznačných značiek/modelov (`PistenBully`,
 *   `Prinoth`, `Kässbohrer`, `LKT`, `Locust`, `UNC`) a prioritné pravidlá pre hraničné/hybridné stroje.
 */
export function applyDeterministicCategoryRules(step1Result = {}, step2Result = {}) {
  const s1 = step1Result && typeof step1Result === 'object' ? step1Result : {};
  const s2 = step2Result && typeof step2Result === 'object' ? step2Result : {};

  const currentTax = normalizeTaxonomyPair(
    s2.group,
    s2.category,
    [s2.exactName, s1.machineType, s1.brand].filter(Boolean).join(' ')
  );

  const isToy = isToyFromStep1OrStep2(s1, s2);
  if (isToy) {
    const correctedToToy = s2.isToyOrModel !== true;
    const appliedRule = correctedToToy
      ? {
          ruleId: 'toy-group-guard',
          fromGroup: currentTax.group,
          fromCategory: currentTax.category,
          fromSubcategoryId: currentTax.subcategoryIcon,
          toGroup: currentTax.group,
          toCategory: currentTax.category,
          toSubcategoryId: currentTax.subcategoryIcon,
          targetGroup: TOYS_GROUP.icon,
          reason: 'Hračkárske znaky z Kroku 1 / scaleAssessment → skupina group-hracky',
        }
      : null;

    return {
      group: currentTax.group,
      category: currentTax.category,
      subcategoryId: currentTax.subcategoryIcon,
      groupIcon: TOYS_GROUP.icon,
      effectiveGroup: TOYS_GROUP.icon,
      isToyOrModel: true,
      appliedRule,
      diagnosticNote: appliedRule
        ? `Deterministická oprava kategórie: označené ako hračka (${TOYS_GROUP.icon}) [${appliedRule.reason}]`
        : null,
    };
  }

  const brandText = normalizeSlovakKey(
    [
      ...(Array.isArray(s1.visibleText) ? s1.visibleText : []),
      s1.brand,
      s1.model,
      s1.exactName,
      s2.brand,
      s2.model,
      s2.exactName,
      s2.name,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const cueText = normalizeSlovakKey(
    [
      s1.machineType,
      s1.visualCues?.chassis,
      s1.visualCues?.workTool,
      s1.visualCues?.environment,
      s1.visualNotes,
      s2.detectedObjectLabel,
      s2.shortDescription,
      s2.visualClues?.markingsAndLogos,
      s2.visualClues?.chassisAndWorkPart,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const combinedText = [brandText, cueText].filter(Boolean).join(' ');

  for (const rule of DETERMINISTIC_MODEL_CATEGORY_RULES) {
    const matchedToken = rule.match({ brandText, cueText, combinedText, step1: s1, step2: s2 });
    if (!matchedToken) continue;

    const targetSub = SUB_BY_NORM.get(normalizeSlovakKey(rule.subcategoryId));
    if (!targetSub) continue;

    const changed =
      targetSub.groupId !== currentTax.group || targetSub.name !== currentTax.category;

    const appliedRule = changed
      ? {
          ruleId: rule.id,
          matchedToken: String(matchedToken),
          fromGroup: currentTax.group,
          fromCategory: currentTax.category,
          fromSubcategoryId: currentTax.subcategoryIcon,
          toGroup: targetSub.groupId,
          toCategory: targetSub.name,
          toSubcategoryId: targetSub.icon,
          reason: `${rule.label} (zhoda: "${matchedToken}")`,
        }
      : null;

    return {
      group: targetSub.groupId,
      category: targetSub.name,
      subcategoryId: targetSub.icon,
      groupIcon: targetSub.groupIcon,
      effectiveGroup: targetSub.groupId,
      isToyOrModel: false,
      appliedRule,
      diagnosticNote: appliedRule
        ? `Deterministická oprava kategórie: ${currentTax.category} (${currentTax.subcategoryIcon}) → ${targetSub.name} (${targetSub.icon}) [${appliedRule.reason}]`
        : null,
    };
  }

  return {
    group: currentTax.group,
    category: currentTax.category,
    subcategoryId: currentTax.subcategoryIcon,
    groupIcon: currentTax.groupIcon,
    effectiveGroup: currentTax.group,
    isToyOrModel: false,
    appliedRule: null,
    diagnosticNote: null,
  };
}

/**
 * Opraví nesprávny tvar „traktorbagor“ (vrátane skloňovania) na správny slovenský tvar „traktor bager“.
 */
export function fixTraktorBagerSpelling(value) {
  if (typeof value !== 'string' || !value) return value;
  return value
    .replace(/\btraktorbagor\b/gi, (match) => {
      if (match === match.toUpperCase()) return 'TRAKTOR BAGER';
      if (match[0] === match[0].toUpperCase()) return 'Traktor bager';
      return 'traktor bager';
    })
    .replace(/\btraktorbagr([a-záčďéíĺľňóôŕšťúýž]*)/gi, (match, suffix) => {
      if (match === match.toUpperCase()) return `TRAKTOR BAGR${suffix}`;
      if (match[0] === match[0].toUpperCase()) return `Traktor bagr${suffix}`;
      return `traktor bagr${suffix}`;
    });
}

const LEADING_MACHINE_TYPE_PREFIXES = [
  'traktor\\s+bager',
  'traktorbager',
  'pasove\\s+rypadlo',
  'kolesove\\s+rypadlo',
  'kracajuce\\s+rypadlo',
  'minirypadlo',
  'rypadlo',
  'pasovy\\s+minibager',
  'kolesovy\\s+minibager',
  'pasovy\\s+bager',
  'kolesovy\\s+bager',
  'minibager',
  'bager',
  'smykom\\s+riadeny\\s+nakladac',
  'celny\\s+nakladac',
  'kolesovy\\s+nakladac',
  'pasovy\\s+nakladac',
  'teleskopicky\\s+manipulator',
  'manipulator',
  'nakladac',
  'pasovy\\s+buldozer',
  'buldozer',
  'mobilny\\s+autozeriav',
  'autozeriav',
  'vezovy\\s+zeriav',
  'zeriav',
  'zdvihacia\\s+plosina',
  'montazna\\s+plosina',
  'pracovna\\s+plosina',
  'autodomiesavac',
  'domiesavac\\s+betonu',
  'domiesavac',
  'miesacka\\s+betonu',
  'betonpumpa',
  'vibracny\\s+cestny\\s+valec',
  'cestny\\s+valec',
  'asfaltovy\\s+finiser',
  'cestna\\s+freza',
  'grejder',
  'stavebny\\s+sklapac',
  'klbovy\\s+damper',
  'sklapac',
  'vyklapac',
  'damper',
  'nakladne\\s+auto',
  'nakladny\\s+automobil',
  'nakladiak',
  'tahac\\s+s\\s+navesom',
  'kamion',
  'valnik',
  'cisterna',
  'odtahove\\s+vozidlo',
  'odtahovka',
  'autoprepravnik',
  'vysokozdvizny\\s+vozik',
  'paletovy\\s+vozik',
  'polnohospodarsky\\s+traktor',
  'lesny\\s+kolesovy\\s+traktor',
  'lesny\\s+traktor',
  'zahradny\\s+traktor',
  'malotraktor',
  'traktor',
  'obilny\\s+kombajn',
  'kombajn',
  'silazna\\s+rezacka',
  'harvester',
  'vyvazacka\\s+dreva',
  'vyvazacka',
  'smetiarske\\s+auto',
  'smetiarske\\s+vozidlo',
  'zametacie\\s+auto',
  'zametacie\\s+vozidlo',
  'cistiace\\s+auto',
  'snezny\\s+pluh',
  'sypac',
  'snezna\\s+freza',
  'pasovy\\s+ratrak',
  'ratrak',
  'hasicske\\s+auto',
  'pracovny\\s+stroj',
];

const LEADING_ADJECTIVES =
  '(?:(?:zlty|zlta|zlte|oranzovy|oranzova|oranzove|cerveny|cervena|cervene|zeleny|zelena|zelene|modry|modra|modre|biely|biela|biele|cierny|cierna|cierne|sivy|siva|sive|stavebny|stavebna|stavebne|tazky|tazka|tazke|velky|velka|velke|maly|mala|male|hrackarsky|hrackarska|hrackarske|plastovy|plastova|plastove|kovovy|kovova|kovove|model|maketa)\\s+)*';

const STANDALONE_TYPE_REGEX = new RegExp(
  `^${LEADING_ADJECTIVES}(?:${LEADING_MACHINE_TYPE_PREFIXES.join('|')})$`,
  'i'
);

const STRIP_TYPE_PREFIX_REGEX = new RegExp(
  `^${LEADING_ADJECTIVES}(?:${LEADING_MACHINE_TYPE_PREFIXES.join('|')})(?:\\s*[-–—:]\\s*|\\s+)(.+)$`,
  'i'
);

const NON_BRAND_REMAINDER_REGEX =
  /^(?:s|so|na|pre|v|vo|do|bez|a|aj|pri|od|z|zo|po|ako)\b/i;

/**
 * Ak AI omylom vloží pred značku a model typ stroja (napr. „Traktor bager JCB 4CX“
 * alebo „Pásové rýpadlo Komatsu PC138US“), odstráni úvodný typ a ponechá čistú značku a model.
 * Ak v názve nie je žiadna značka (napr. samostatné „Traktor bager“), nechá ho nedotknutý.
 */
export function stripMachineTypePrefixFromName(value) {
  if (typeof value !== 'string') return '';
  const cleaned = fixTraktorBagerSpelling(value).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const ascii = cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (STANDALONE_TYPE_REGEX.test(ascii)) return cleaned;

  const match = ascii.match(STRIP_TYPE_PREFIX_REGEX);
  if (!match || !match[1]) return cleaned;

  const remainderAscii = match[1].trim();
  if (!remainderAscii || remainderAscii.length < 2) return cleaned;
  if (NON_BRAND_REMAINDER_REGEX.test(remainderAscii)) return cleaned;
  if (STANDALONE_TYPE_REGEX.test(remainderAscii)) return cleaned;

  // Slice the original string from the exact character offset so diacritics in the remainder are preserved
  const prefixLen = ascii.length - match[1].length;
  const originalRemainder = cleaned.slice(prefixLen).trim();
  return originalRemainder.length >= 2 ? originalRemainder : cleaned;
}

/**
 * Normalizuje názov stroja na porovnávací kľúč pre spájanie rovnakých modelov
 * (bez ohľadu na veľkosť písmen a nadbytočné medzery).
 */
export function normalizeMachineNameKey(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const VISUAL_CLUE_LABELS = {
  markingsAndLogos: 'Nápisy a logá',
  colorSchemeAndDesign: 'Farba a dizajn',
  chassisAndWorkPart: 'Podvozok a pracovná časť',
  environmentAndScale: 'Prostredie a mierka',
};

/**
 * Skonvertuje `visualClues` (4-položkový objekt z Gemini alebo hotový text)
 * na čistý čitateľný textový popis po riadkoch.
 */
export function formatVisualCluesText(rawVisualClues) {
  if (!rawVisualClues) return '';
  if (typeof rawVisualClues === 'string') {
    return fixTraktorBagerSpelling(rawVisualClues.trim());
  }
  if (typeof rawVisualClues === 'object' && !Array.isArray(rawVisualClues)) {
    const lines = [];
    for (const [key, label] of Object.entries(VISUAL_CLUE_LABELS)) {
      const val = String(rawVisualClues[key] || '').trim();
      if (val) {
        lines.push(`${label}: ${fixTraktorBagerSpelling(val)}`);
      }
    }
    return lines.join('\n');
  }
  return '';
}

function extractVisualCluesDetails(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const details = {};
  let hasAny = false;
  for (const key of Object.keys(VISUAL_CLUE_LABELS)) {
    const val = String(raw[key] || '').trim();
    if (val) {
      details[key] = fixTraktorBagerSpelling(val);
      hasAny = true;
    }
  }
  return hasAny ? details : null;
}

function normalizeDiagnosticConfidence(rawConfidence, rawLevel, status = 'ok') {
  for (const candidate of [rawLevel, rawConfidence]) {
    if (typeof candidate === 'string') {
      const clean = candidate.trim().toLowerCase();
      if (clean === 'high' || clean === 'medium' || clean === 'low') {
        return clean;
      }
    }
  }
  const num = Number(rawConfidence);
  if (Number.isFinite(num) && rawConfidence !== null && rawConfidence !== '') {
    if (num >= 0.75) return 'high';
    if (num >= 0.6) return 'medium';
    return 'low';
  }
  return status === 'ok' ? 'medium' : 'low';
}

const VALID_REBRICKABLE_STATUSES = new Set([
  'matched',
  'exact_match',
  'candidates',
  'no_match',
  'no_query',
  'rate_limited',
  'error',
  'skipped_no_key',
]);

function normalizeRebrickableStatus(rawStatus, diagnosticNotes = []) {
  if (typeof rawStatus === 'string') {
    const clean = rawStatus.trim().toLowerCase();
    if (clean === 'exact_match') return 'matched';
    if (VALID_REBRICKABLE_STATUSES.has(clean)) return clean;
  }
  if (Array.isArray(diagnosticNotes)) {
    for (const note of diagnosticNotes) {
      const text = String(note || '').toLowerCase();
      if (!text.includes('rebrickable')) continue;
      if (text.includes('429') || text.includes('rate limit')) {
        return 'rate_limited';
      }
      if (text.includes('zhoda ') && !text.includes('bez jednoznačnej zhody')) {
        return 'matched';
      }
      if (text.includes('preskočené')) return 'skipped_no_key';
      if (text.includes('chyba')) return 'error';
      if (text.includes('bez jednoznačnej zhody')) return 'no_match';
    }
  }
  return null;
}

function normalizeInputImagesDiagnostics(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const mainImageKb = Number(raw.mainImageKb);
  const hasMain = Number.isFinite(mainImageKb) && mainImageKb >= 0;
  const cropImageKbRaw =
    raw.cropImageKb !== null && raw.cropImageKb !== undefined
      ? Number(raw.cropImageKb)
      : null;
  const cropImageKb =
    cropImageKbRaw !== null && Number.isFinite(cropImageKbRaw) && cropImageKbRaw >= 0
      ? cropImageKbRaw
      : null;
  const secondaryImageKbRaw =
    raw.secondaryImageKb !== null && raw.secondaryImageKb !== undefined
      ? Number(raw.secondaryImageKb)
      : null;
  const secondaryImageKb =
    secondaryImageKbRaw !== null &&
    Number.isFinite(secondaryImageKbRaw) &&
    secondaryImageKbRaw >= 0
      ? secondaryImageKbRaw
      : null;
  const hasSecondaryPhoto = Boolean(raw.hasSecondaryPhoto || secondaryImageKb !== null);
  const focusCropUsed = Boolean(raw.focusCropUsed || cropImageKb !== null);
  const isAmbiguityRetry = Boolean(raw.isAmbiguityRetry);
  const freeRetryGranted = Boolean(raw.freeRetryGranted);
  const totalRaw = Number(raw.totalImageKb);
  const totalImageKb =
    Number.isFinite(totalRaw) && totalRaw >= 0
      ? totalRaw
      : hasMain
      ? Number((mainImageKb + (secondaryImageKb || 0) + (cropImageKb || 0)).toFixed(1))
      : null;
  if (
    !hasMain &&
    cropImageKb === null &&
    secondaryImageKb === null &&
    raw.focusCropUsed === undefined &&
    raw.hasSecondaryPhoto === undefined
  ) {
    return null;
  }
  return {
    focusCropUsed,
    ...(hasMain ? { mainImageKb } : {}),
    ...(cropImageKb !== null ? { cropImageKb } : {}),
    ...(hasSecondaryPhoto ? { hasSecondaryPhoto: true } : {}),
    ...(secondaryImageKb !== null ? { secondaryImageKb } : {}),
    ...(isAmbiguityRetry ? { isAmbiguityRetry: true, freeRetryGranted } : {}),
    ...(totalImageKb !== null ? { totalImageKb } : {}),
  };
}

function normalizeConfidenceBreakdown(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const pickLevel = (val) => {
    if (typeof val !== 'string') return null;
    const clean = val.trim().toLowerCase();
    return clean === 'high' || clean === 'medium' || clean === 'low' ? clean : null;
  };
  const typeConfidence = pickLevel(raw.typeConfidence);
  const brandConfidence = pickLevel(raw.brandConfidence);
  const modelConfidence = pickLevel(raw.modelConfidence);
  if (!typeConfidence && !brandConfidence && !modelConfidence) return null;
  return {
    typeConfidence: typeConfidence || 'medium',
    brandConfidence: brandConfidence || 'low',
    modelConfidence: modelConfidence || 'low',
  };
}

function normalizeVisibleTextList(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const clean = String(item ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function normalizeDeterministicOverride(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ruleId = String(raw.ruleId || '').trim();
  const reason = String(raw.reason || '').trim();
  if (!ruleId && !reason) return null;
  const fromCategory = String(raw.fromCategory || '').trim();
  const fromSubcategoryId = String(raw.fromSubcategoryId || '').trim();
  const toCategory = String(raw.toCategory || '').trim();
  const toSubcategoryId = String(raw.toSubcategoryId || '').trim();
  const targetGroup = String(raw.targetGroup || '').trim();
  return {
    ...(ruleId ? { ruleId } : {}),
    ...(fromCategory ? { fromCategory } : {}),
    ...(fromSubcategoryId ? { fromSubcategoryId } : {}),
    ...(toCategory ? { toCategory } : {}),
    ...(toSubcategoryId ? { toSubcategoryId } : {}),
    ...(targetGroup ? { targetGroup } : {}),
    ...(reason ? { reason } : {}),
  };
}

function toNonNegIntOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.trunc(num);
}

function normalizeStepTokenEntry(raw, fallbackModel = null) {
  if (!raw || typeof raw !== 'object') {
    return fallbackModel ? { model: fallbackModel } : null;
  }
  const model =
    typeof raw.model === 'string' && raw.model.trim()
      ? raw.model.trim()
      : fallbackModel || null;
  const skipped = Boolean(raw.skipped);
  const thinkingLevel =
    typeof raw.thinkingLevel === 'string' &&
    ['low', 'medium', 'high'].includes(raw.thinkingLevel.trim().toLowerCase())
      ? raw.thinkingLevel.trim().toLowerCase()
      : null;
  const promptTokenCount = toNonNegIntOrNull(raw.promptTokenCount);
  const candidatesTokenCount = toNonNegIntOrNull(raw.candidatesTokenCount);
  const thoughtsTokenCount = toNonNegIntOrNull(raw.thoughtsTokenCount);
  const rawTotal = toNonNegIntOrNull(raw.totalTokenCount);
  const hasAnyToken =
    promptTokenCount !== null ||
    candidatesTokenCount !== null ||
    thoughtsTokenCount !== null ||
    rawTotal !== null;
  const totalTokenCount = hasAnyToken
    ? rawTotal !== null
      ? rawTotal
      : (promptTokenCount ?? 0) +
        (candidatesTokenCount ?? 0) +
        (thoughtsTokenCount ?? 0)
    : null;

  if (!model && !skipped && !hasAnyToken) return null;
  return {
    model,
    ...(skipped ? { skipped: true } : {}),
    ...(thinkingLevel ? { thinkingLevel } : {}),
    ...(promptTokenCount !== null ? { promptTokenCount } : {}),
    ...(candidatesTokenCount !== null ? { candidatesTokenCount } : {}),
    ...(thoughtsTokenCount !== null ? { thoughtsTokenCount } : {}),
    ...(totalTokenCount !== null ? { totalTokenCount } : {}),
  };
}

function normalizeTotalTokenEntry(raw, stepEntries = []) {
  const fromRaw = (() => {
    if (!raw || typeof raw !== 'object') return null;
    const promptTokenCount = toNonNegIntOrNull(raw.promptTokenCount);
    const candidatesTokenCount = toNonNegIntOrNull(raw.candidatesTokenCount);
    const thoughtsTokenCount = toNonNegIntOrNull(raw.thoughtsTokenCount);
    const rawTotal = toNonNegIntOrNull(raw.totalTokenCount);
    if (
      promptTokenCount === null &&
      candidatesTokenCount === null &&
      thoughtsTokenCount === null &&
      rawTotal === null
    ) {
      return null;
    }
    const totalTokenCount =
      rawTotal !== null
        ? rawTotal
        : (promptTokenCount ?? 0) +
          (candidatesTokenCount ?? 0) +
          (thoughtsTokenCount ?? 0);
    return {
      ...(promptTokenCount !== null ? { promptTokenCount } : {}),
      ...(candidatesTokenCount !== null ? { candidatesTokenCount } : {}),
      ...(thoughtsTokenCount !== null ? { thoughtsTokenCount } : {}),
      totalTokenCount,
    };
  })();
  if (fromRaw) return fromRaw;

  let hasPrompt = false;
  let hasCandidates = false;
  let hasThoughts = false;
  let hasAny = false;
  let promptSum = 0;
  let candidatesSum = 0;
  let thoughtsSum = 0;
  let totalSum = 0;

  for (const entry of stepEntries) {
    if (!entry || typeof entry !== 'object') continue;
    const hasEntryTokens =
      typeof entry.promptTokenCount === 'number' ||
      typeof entry.candidatesTokenCount === 'number' ||
      typeof entry.thoughtsTokenCount === 'number' ||
      typeof entry.totalTokenCount === 'number';
    if (!hasEntryTokens) continue;
    hasAny = true;
    if (typeof entry.promptTokenCount === 'number') {
      hasPrompt = true;
      promptSum += entry.promptTokenCount;
    }
    if (typeof entry.candidatesTokenCount === 'number') {
      hasCandidates = true;
      candidatesSum += entry.candidatesTokenCount;
    }
    if (typeof entry.thoughtsTokenCount === 'number') {
      hasThoughts = true;
      thoughtsSum += entry.thoughtsTokenCount;
    }
    totalSum +=
      typeof entry.totalTokenCount === 'number'
        ? entry.totalTokenCount
        : (entry.promptTokenCount || 0) +
          (entry.candidatesTokenCount || 0) +
          (entry.thoughtsTokenCount || 0);
  }

  if (!hasAny) return null;
  return {
    ...(hasPrompt ? { promptTokenCount: promptSum } : {}),
    ...(hasCandidates ? { candidatesTokenCount: candidatesSum } : {}),
    ...(hasThoughts ? { thoughtsTokenCount: thoughtsSum } : {}),
    totalTokenCount: totalSum,
  };
}

/**
 * Normalizuje diagnostické údaje AI identifikácie (`modelUsed`, `step1Model`, `step2Model`, `tokenUsage`, `escalated`, `confidence`, `confidenceBreakdown`, `visibleText`, `visualClues`, `rebrickableStatus`, `inputImages`, `deterministicOverride`)
 * z objektu odpovede API, draftu alebo uloženého stroja/fotografie.
 * Ak záznam nemá diagnostické údaje (napr. staršie stroje pred pridaním funkcie), vráti `null`.
 */
export function normalizeAiDiagnostics(source) {
  if (!source || typeof source !== 'object') return null;
  const base =
    source.aiDiagnostics && typeof source.aiDiagnostics === 'object'
      ? source.aiDiagnostics
      : source;

  const rawTokenUsage =
    base.tokenUsage ?? source.tokenUsage ?? source.pipeline?.tokenUsage ?? null;
  const step1Model = String(
    base.step1Model ??
      source.step1Model ??
      source.pipeline?.step1Model ??
      rawTokenUsage?.step1?.model ??
      ''
  ).trim();
  const rawStep2Model =
    base.step2Model ??
    source.step2Model ??
    source.pipeline?.step2Model ??
    rawTokenUsage?.step2?.model ??
    undefined;
  const step2Model =
    typeof rawStep2Model === 'string' && rawStep2Model.trim()
      ? rawStep2Model.trim()
      : rawStep2Model === null
      ? null
      : undefined;

  const modelUsed = String(
    base.modelUsed || base.usedModel || step1Model || ''
  ).trim();
  const visualCluesDetails =
    extractVisualCluesDetails(base.visualCluesDetails) ||
    extractVisualCluesDetails(base.visualClues) ||
    extractVisualCluesDetails(source.visualCluesDetails) ||
    extractVisualCluesDetails(source.visualClues);
  const visualCluesText =
    formatVisualCluesText(base.visualClues) ||
    formatVisualCluesText(visualCluesDetails) ||
    formatVisualCluesText(source.visualClues);

  if (!modelUsed && !visualCluesText) {
    return null;
  }

  const normalizedStep1Tokens = normalizeStepTokenEntry(
    rawTokenUsage?.step1,
    step1Model || null
  );
  const normalizedStep2Tokens =
    rawTokenUsage?.step2 !== undefined || step2Model !== undefined
      ? normalizeStepTokenEntry(
          rawTokenUsage?.step2 ??
            (step2Model === null ? { model: null, skipped: true } : { model: step2Model }),
          step2Model ?? null
        )
      : null;
  const normalizedWebSearchTokens = rawTokenUsage?.legoWebSearch
    ? normalizeStepTokenEntry(rawTokenUsage.legoWebSearch)
    : null;
  const normalizedTotalTokens = normalizeTotalTokenEntry(rawTokenUsage?.total, [
    normalizedStep1Tokens,
    normalizedWebSearchTokens,
    normalizedStep2Tokens,
  ]);
  const hasHybridTokenUsage = Boolean(
    rawTokenUsage && typeof rawTokenUsage === 'object'
  ) || Boolean(step1Model || step2Model !== undefined);
  const tokenUsage =
    hasHybridTokenUsage &&
    (normalizedStep1Tokens ||
      normalizedStep2Tokens ||
      normalizedWebSearchTokens ||
      normalizedTotalTokens)
      ? {
          ...(normalizedStep1Tokens ? { step1: normalizedStep1Tokens } : {}),
          ...(normalizedStep2Tokens ? { step2: normalizedStep2Tokens } : {}),
          ...(normalizedWebSearchTokens
            ? { legoWebSearch: normalizedWebSearchTokens }
            : {}),
          ...(normalizedTotalTokens ? { total: normalizedTotalTokens } : {}),
        }
      : null;

  const confidence = normalizeDiagnosticConfidence(
    base.confidence ?? source.confidence,
    base.confidenceLevel ?? source.confidenceLevel,
    base.status ?? source.status ?? 'ok'
  );

  const confidenceBreakdown = normalizeConfidenceBreakdown(
    base.confidenceBreakdown ??
      source.confidenceBreakdown ??
      source.pipeline?.step1?.confidenceBreakdown
  );

  const visibleText = normalizeVisibleTextList(
    base.visibleText ?? source.visibleText ?? source.pipeline?.step1?.visibleText
  );

  const rawNotes = base.diagnosticNotes ?? source.diagnosticNotes;
  const diagnosticNotes = Array.isArray(rawNotes)
    ? rawNotes.map((n) => String(n || '').trim()).filter(Boolean)
    : [];

  const rebrickableStatus = normalizeRebrickableStatus(
    base.rebrickableStatus ??
      source.rebrickableStatus ??
      source.pipeline?.rebrickable?.status,
    diagnosticNotes
  );

  const inputImages = normalizeInputImagesDiagnostics(
    base.inputImages ?? source.inputImages ?? source.pipeline?.inputImages
  );

  const deterministicOverride = normalizeDeterministicOverride(
    base.deterministicOverride ??
      source.deterministicOverride ??
      source.pipeline?.deterministicOverride
  );

  const rawDiagCandidates =
    base.candidateModels ??
    source.candidateModels ??
    source.pipeline?.step1?.candidateModels;
  const candidateModels = sanitizeCandidateModelList(rawDiagCandidates, 4);

  const rawWebSearch =
    base.legoWebSearch ??
    source.legoWebSearch ??
    source.pipeline?.rebrickable?.webSearch ??
    null;
  let legoWebSearch = null;
  if (rawWebSearch && typeof rawWebSearch === 'object') {
    const used = Boolean(
      rawWebSearch.used ?? base.legoWebSearchUsed ?? source.legoWebSearchUsed
    );
    const candidateSetNums = Array.isArray(rawWebSearch.candidateSetNums)
      ? rawWebSearch.candidateSetNums
          .map((n) => String(n || '').trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];
    const verifiedSetNum =
      typeof rawWebSearch.verifiedSetNum === 'string' &&
      rawWebSearch.verifiedSetNum.trim()
        ? rawWebSearch.verifiedSetNum.trim()
        : null;
    const verifiedSetName =
      typeof rawWebSearch.verifiedSetName === 'string' &&
      rawWebSearch.verifiedSetName.trim()
        ? rawWebSearch.verifiedSetName.trim()
        : null;
    const verifiedSetYear =
      rawWebSearch.verifiedSetYear !== null &&
      rawWebSearch.verifiedSetYear !== undefined &&
      Number.isFinite(Number(rawWebSearch.verifiedSetYear))
        ? Math.trunc(Number(rawWebSearch.verifiedSetYear))
        : null;
    const verifiedSetUrl =
      typeof rawWebSearch.verifiedSetUrl === 'string' &&
      rawWebSearch.verifiedSetUrl.trim()
        ? rawWebSearch.verifiedSetUrl.trim()
        : null;
    const status = String(rawWebSearch.status || '').trim() || (used ? 'checked' : '');
    const durationMs =
      Number.isFinite(Number(rawWebSearch.durationMs)) &&
      Number(rawWebSearch.durationMs) >= 0
        ? Math.round(Number(rawWebSearch.durationMs))
        : null;
    const wsModelUsed =
      typeof rawWebSearch.modelUsed === 'string' && rawWebSearch.modelUsed.trim()
        ? rawWebSearch.modelUsed.trim()
        : null;
    const retried = Boolean(rawWebSearch.retried);
    const retryCount =
      Number.isFinite(Number(rawWebSearch.retryCount)) &&
      Number(rawWebSearch.retryCount) > 0
        ? Math.trunc(Number(rawWebSearch.retryCount))
        : retried
        ? 1
        : 0;
    const fallbackModelUsed = Boolean(rawWebSearch.fallbackModelUsed);
    const retryReason =
      typeof rawWebSearch.retryReason === 'string' && rawWebSearch.retryReason.trim()
        ? rawWebSearch.retryReason.trim().slice(0, 140)
        : null;
    const wsBudgetRemainingMs =
      rawWebSearch.budgetRemainingMs !== null &&
      rawWebSearch.budgetRemainingMs !== undefined &&
      Number.isFinite(Number(rawWebSearch.budgetRemainingMs)) &&
      Number(rawWebSearch.budgetRemainingMs) >= 0
        ? Math.round(Number(rawWebSearch.budgetRemainingMs))
        : null;
    const timeoutAppliedMs =
      rawWebSearch.timeoutAppliedMs !== null &&
      rawWebSearch.timeoutAppliedMs !== undefined &&
      Number.isFinite(Number(rawWebSearch.timeoutAppliedMs)) &&
      Number(rawWebSearch.timeoutAppliedMs) >= 0
        ? Math.round(Number(rawWebSearch.timeoutAppliedMs))
        : null;
    const skipReason =
      typeof rawWebSearch.skipReason === 'string' && rawWebSearch.skipReason.trim()
        ? rawWebSearch.skipReason.trim().slice(0, 200)
        : null;
    if (
      used ||
      candidateSetNums.length > 0 ||
      verifiedSetNum ||
      status === 'skipped_budget'
    ) {
      legoWebSearch = {
        used,
        status,
        candidateSetNums,
        ...(verifiedSetNum ? { verifiedSetNum } : {}),
        ...(verifiedSetName ? { verifiedSetName } : {}),
        ...(verifiedSetYear ? { verifiedSetYear } : {}),
        ...(verifiedSetUrl ? { verifiedSetUrl } : {}),
        ...(durationMs !== null ? { durationMs } : {}),
        ...(wsModelUsed ? { modelUsed: wsModelUsed } : {}),
        ...(retried ? { retried: true, retryCount } : {}),
        ...(fallbackModelUsed ? { fallbackModelUsed: true } : {}),
        ...(retryReason ? { retryReason } : {}),
        ...(timeoutAppliedMs !== null ? { timeoutAppliedMs } : {}),
        ...(wsBudgetRemainingMs !== null
          ? { budgetRemainingMs: wsBudgetRemainingMs }
          : {}),
        ...(skipReason ? { skipReason } : {}),
      };
    }
  } else if (base.legoWebSearchUsed === true || source.legoWebSearchUsed === true) {
    legoWebSearch = {
      used: true,
      status: 'checked',
      candidateSetNums: [],
    };
  }

  const rawStep2Budget =
    base.step2BudgetRemainingMs ??
    source.step2BudgetRemainingMs ??
    source.pipeline?.step2BudgetRemainingMs;
  const step2BudgetRemainingMs =
    rawStep2Budget !== null &&
    rawStep2Budget !== undefined &&
    Number.isFinite(Number(rawStep2Budget)) &&
    Number(rawStep2Budget) >= 0
      ? Math.round(Number(rawStep2Budget))
      : null;

  const rawRbObj = source.pipeline?.rebrickable || null;
  const rebrickableRateLimited = Boolean(
    base.rebrickableRateLimited ??
      source.rebrickableRateLimited ??
      rawRbObj?.rateLimited ??
      (rebrickableStatus === 'rate_limited')
  );
  const rebrickableLocalHit = Boolean(
    base.rebrickableLocalHit ??
      source.rebrickableLocalHit ??
      rawRbObj?.localCatalogHit ??
      (rawRbObj?.method === 'local_catalog')
  );
  const rebrickableCacheHit = Boolean(
    base.rebrickableCacheHit ??
      source.rebrickableCacheHit ??
      rawRbObj?.cacheHit
  );
  const rebrickableMethod =
    String(
      base.rebrickableMethod ??
        source.rebrickableMethod ??
        rawRbObj?.method ??
        ''
    ).trim() || null;
  const rawRbRequestCount =
    base.rebrickableRequestCount ??
    source.rebrickableRequestCount ??
    rawRbObj?.requestCount;
  const rebrickableRequestCount =
    rawRbRequestCount !== null &&
    rawRbRequestCount !== undefined &&
    Number.isFinite(Number(rawRbRequestCount)) &&
    Number(rawRbRequestCount) >= 0
      ? Math.trunc(Number(rawRbRequestCount))
      : null;
  const rawRbFilters =
    base.rebrickableFilters ??
    source.rebrickableFilters ??
    rawRbObj?.appliedFilters ??
    null;
  let rebrickableFilters = null;
  if (rawRbFilters && typeof rawRbFilters === 'object' && !Array.isArray(rawRbFilters)) {
    const cleanFilters = {};
    for (const key of [
      'search',
      'theme_id',
      'min_year',
      'max_year',
      'min_parts',
      'max_parts',
      'ordering',
      'page_size',
      'element_id',
      'part_num',
      'color_id',
    ]) {
      const val = rawRbFilters[key];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        cleanFilters[key] = val;
      }
    }
    if (Object.keys(cleanFilters).length > 0) {
      rebrickableFilters = cleanFilters;
    }
  }
  const rebrickableQuery =
    String(
      base.rebrickableQuery ??
        source.rebrickableQuery ??
        rawRbObj?.query ??
        rebrickableFilters?.search ??
        ''
    ).trim() || null;
  const rawCheckedSetNums =
    base.rebrickableCheckedSetNums ??
    source.rebrickableCheckedSetNums ??
    rawRbObj?.checkedSetNums ??
    null;
  const rebrickableCheckedSetNums = Array.isArray(rawCheckedSetNums)
    ? Array.from(
        new Set(
          rawCheckedSetNums
            .map((n) => String(n || '').trim())
            .filter(Boolean)
        )
      ).slice(0, 8)
    : [];
  const rawLookupSource = String(
    base.rebrickableLookupSource ??
      source.rebrickableLookupSource ??
      rawRbObj?.lookupSource ??
      ''
  ).trim();
  const rebrickableLookupSource =
    rawLookupSource ||
    (rebrickableRequestCount > 0 && (rebrickableLocalHit || rebrickableCacheHit)
      ? 'mixed'
      : rebrickableRequestCount > 0
      ? 'live_api'
      : rebrickableLocalHit && rebrickableCacheHit
      ? 'mixed'
      : rebrickableLocalHit
      ? 'local'
      : rebrickableCacheHit
      ? 'firestore_cache'
      : null);

  return {
    modelUsed: modelUsed || 'neznámy model',
    ...(step1Model ? { step1Model } : {}),
    ...(step2Model !== undefined ? { step2Model } : {}),
    ...(tokenUsage ? { tokenUsage } : {}),
    escalated: Boolean(base.escalated ?? source.escalated),
    confidence,
    ...(confidenceBreakdown ? { confidenceBreakdown } : {}),
    ...(visibleText !== null ? { visibleText } : {}),
    visualClues: visualCluesText,
    ...(visualCluesDetails ? { visualCluesDetails } : {}),
    ...(diagnosticNotes.length > 0 ? { diagnosticNotes } : {}),
    ...(rebrickableStatus ? { rebrickableStatus } : {}),
    ...(rebrickableRateLimited ? { rebrickableRateLimited: true } : {}),
    ...(rebrickableLocalHit ? { rebrickableLocalHit: true } : {}),
    ...(rebrickableCacheHit ? { rebrickableCacheHit: true } : {}),
    ...(rebrickableMethod ? { rebrickableMethod } : {}),
    ...(rebrickableQuery ? { rebrickableQuery } : {}),
    ...(rebrickableCheckedSetNums.length > 0
      ? { rebrickableCheckedSetNums }
      : {}),
    ...(rebrickableLookupSource ? { rebrickableLookupSource } : {}),
    ...(rebrickableRequestCount !== null ? { rebrickableRequestCount } : {}),
    ...(rebrickableFilters ? { rebrickableFilters } : {}),
    ...(legoWebSearch
      ? { legoWebSearchUsed: Boolean(legoWebSearch.used), legoWebSearch }
      : {}),
    ...(step2BudgetRemainingMs !== null ? { step2BudgetRemainingMs } : {}),
    ...(inputImages ? { inputImages } : {}),
    ...(deterministicOverride ? { deterministicOverride } : {}),
    ...(candidateModels.length >= 2 ? { candidateModels } : {}),
  };
}

const BRAND_ALIAS_GROUPS = [
  ['cat', 'caterpillar'],
  ['mercedes', 'mercedes-benz', 'mercedes benz', 'mb'],
  ['new holland', 'nh'],
  ['case', 'case ih'],
  ['john deere', 'jd'],
  ['wacker neuson', 'wacker'],
  ['massey ferguson', 'mf'],
  ['deutz-fahr', 'deutz fahr', 'deutz'],
  ['pistenbully', 'pisten bully', 'kassbohrer', 'kaessbohrer'],
  ['locust', 'unc'],
  ['lkt'],
  ['jcb'],
  ['volvo'],
  ['komatsu'],
  ['kubota'],
  ['takeuchi'],
  ['bobcat'],
  ['liebherr'],
  ['hitachi'],
  ['doosan', 'develon'],
  ['hyundai'],
  ['yanmar'],
  ['zetor'],
  ['claas'],
  ['fendt'],
  ['valtra'],
  ['tatra'],
  ['man'],
  ['scania'],
  ['iveco'],
  ['multicar'],
  ['bucher'],
  ['aebi'],
  ['prinoth'],
  ['kramer'],
  ['sany'],
  ['kobelco'],
  ['bomag'],
  ['hamm'],
  ['ammann'],
  ['wirtgen'],
  ['vogele'],
  ['putzmeister'],
  ['schwing'],
  ['stetter'],
  ['manitou'],
  ['merlo'],
  ['terex'],
  ['grove'],
  ['tadano'],
  ['demag'],
  ['atlas'],
  ['schaeff'],
  ['neuson'],
  ['lego'],
  ['bruder'],
  ['siku'],
  ['lena'],
  ['dikie', 'dickie'],
];

function getBrandAliasTokens(brand) {
  const norm = normalizeSlovakKey(brand);
  if (!norm) return [];
  for (const group of BRAND_ALIAS_GROUPS) {
    if (group.some((alias) => alias === norm)) {
      return [...new Set([norm, ...group])].sort((a, b) => b.length - a.length);
    }
  }
  return [norm];
}

function escapeRegexForBrand(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function startsWithBrandToken(normText, token) {
  if (!normText || !token) return false;
  if (normText === token) return true;
  const re = new RegExp(`^${escapeRegexForBrand(token)}(?:[\\s\\-/_.,:]|$)`, 'i');
  return re.test(normText);
}

function findMatchingLeadingAlias(normName, aliasTokens) {
  for (const token of aliasTokens) {
    if (startsWithBrandToken(normName, token)) {
      return token;
    }
  }
  return null;
}

function looksLikeBareModelCode(rawName) {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) return false;
  // Bare model code like "308 CR", "4CX", "PC138US", "EZ50", "TB216", "60420"
  const firstToken = trimmed.split(/\s+/)[0] || '';
  if (/^\d/.test(firstToken)) return true;
  if (/^[A-Z]{1,4}[-]?\d{1,5}[A-Za-z0-9-]*$/.test(firstToken)) return true;
  return false;
}

/**
 * Ľahká sanitizácia už overeného zoznamu kandidátskych modelov (`{ name, hint? }`).
 */
export function sanitizeCandidateModelList(rawCandidates, maxItems = 4) {
  if (!Array.isArray(rawCandidates) || rawCandidates.length === 0) return [];
  const cap = Math.max(2, Math.min(Number(maxItems) || 4, 6));
  const seen = new Set();
  const out = [];

  for (const item of rawCandidates) {
    const rawName =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
        ? item.name ?? item.modelName ?? item.label ?? ''
        : '';
    const cleanName = fixTraktorBagerSpelling(
      String(rawName || '').replace(/\s+/g, ' ').trim()
    );
    if (!cleanName) continue;

    const key = normalizeSlovakKey(cleanName);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const rawHint =
      item && typeof item === 'object' && typeof item.hint === 'string'
        ? fixTraktorBagerSpelling(item.hint.replace(/\s+/g, ' ').trim()).slice(0, 140)
        : '';

    out.push(rawHint ? { name: cleanName, hint: rawHint } : { name: cleanName });
    if (out.length >= cap) break;
  }

  return out;
}

/**
 * Prísna validácia `candidateModels` pre dilemu AI v rámci jednej známej značky:
 * - Vráti `[]`, ak je značka neznáma (`brandConfidence === 'low'` alebo prázdna)
 *   alebo ak je presný model už istý (`modelConfidence === 'high'`).
 * - Ponechá iba platné modely patriace k tej istej známej značke (podporuje aliasy ako CAT/Caterpillar),
 *   odfiltruje cudzie značky aj duplikáty a vráti 2 až 4 položky (ak ostane < 2, vráti `[]`).
 */
export function normalizeCandidateModels(
  rawCandidates,
  brand,
  { brandConfidence = 'medium', modelConfidence = 'low', maxItems = 4 } = {}
) {
  const normBrandConf = String(brandConfidence || '').trim().toLowerCase();
  const normModelConf = String(modelConfidence || '').trim().toLowerCase();
  if (normBrandConf === 'low' || normModelConf === 'high') {
    return [];
  }

  const cleanBrand = fixTraktorBagerSpelling(String(brand || '').replace(/\s+/g, ' ').trim());
  if (!cleanBrand) return [];

  if (!Array.isArray(rawCandidates) || rawCandidates.length === 0) {
    return [];
  }

  const targetAliases = getBrandAliasTokens(cleanBrand);
  if (targetAliases.length === 0) return [];
  const cap = Math.max(2, Math.min(Number(maxItems) || 4, 4));

  const seen = new Set();
  const valid = [];

  for (const item of rawCandidates) {
    const rawName =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
        ? item.name ?? item.modelName ?? item.label ?? ''
        : '';
    const cleanedRaw = stripMachineTypePrefixFromName(
      fixTraktorBagerSpelling(String(rawName || '').replace(/\s+/g, ' ').trim())
    );
    if (!cleanedRaw) continue;

    const normCandidate = normalizeSlovakKey(cleanedRaw);
    if (!normCandidate) continue;

    // 1. Check if candidate explicitly starts with target brand (or one of its aliases)
    const matchedAlias = findMatchingLeadingAlias(normCandidate, targetAliases);
    let finalName = '';

    if (matchedAlias) {
      // Skip bare brand name without any model identifier
      if (normCandidate === matchedAlias) continue;
      finalName = cleanedRaw;
    } else if (looksLikeBareModelCode(cleanedRaw)) {
      // Bare model code like "308 CR" or "4CX" -> prefix with known brand
      finalName = `${cleanBrand} ${cleanedRaw}`;
    } else {
      // Candidate starts with a different word/brand -> reject cross-brand candidate
      continue;
    }

    const dedupeKey = normalizeSlovakKey(finalName);
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const rawHint =
      item && typeof item === 'object' && typeof item.hint === 'string'
        ? fixTraktorBagerSpelling(item.hint.replace(/\s+/g, ' ').trim()).slice(0, 140)
        : '';

    valid.push(rawHint ? { name: finalName, hint: rawHint } : { name: finalName });
    if (valid.length >= cap) break;
  }

  return valid.length >= 2 ? valid : [];
}

/**
 * Extrahuje modelovú časť z celého názvu kandidáta (napr. "CAT 308 CR" + "CAT" -> "308 CR").
 */
export function extractModelFromCandidateName(candidateName, brand = '') {
  const cleanName = fixTraktorBagerSpelling(String(candidateName || '').trim());
  if (!cleanName) return '';
  const aliases = getBrandAliasTokens(brand);
  if (aliases.length === 0) return cleanName;

  for (const alias of aliases) {
    const re = new RegExp(`^${escapeRegexForBrand(alias)}(?:[\\s\\-/_.,:]+|$)`, 'i');
    // Match against diacritic-stripped prefix length
    const normName = normalizeSlovakKey(cleanName);
    if (startsWithBrandToken(normName, alias)) {
      const stripped = cleanName.replace(re, '').trim();
      if (stripped && stripped !== cleanName) return stripped;
      // Fallback slice when brand contained diacritics
      const wordCount = alias.split(/\s+/).length;
      const parts = cleanName.split(/\s+/);
      if (parts.length > wordCount) {
        return parts.slice(wordCount).join(' ').trim();
      }
    }
  }
  return cleanName;
}

/**
 * Vypočíta aktualizáciu draftu/stroja po výbere kandidátskeho modelu alebo možnosti „Nie som si istý“:
 * - Výber konkrétneho modelu: doplní zvolený model do názvu, označí stroj ako overený (`manuallyVerified: true`,
 *   zelený stav -> priamo do Garáže) a vymaže aktívne `candidateModels` (zostanú len v `aiDiagnostics`).
 * - Výber „Nie som si istý“ (`'unsure'`): ponechá iba istú značku bez tipovaného čísla modelu,
 *   zachová žltý stav (`manuallyVerified: false`) a uloží `candidateModels` na Parkovisko.
 */
export function buildCandidateSelectionUpdate(source = {}, choice = 'unsure') {
  const src = source && typeof source === 'object' ? source : {};
  const existingCandidates = sanitizeCandidateModelList(
    src.candidateModels ?? src.aiDiagnostics?.candidateModels,
    4
  );
  const existingBrand = fixTraktorBagerSpelling(
    String(src.brand || src.toyManufacturer || '').trim()
  );
  const isToy =
    Boolean(src.isToyOrModel) ||
    normalizeSlovakKey(src.category) === 'moje hracky' ||
    normalizeSlovakKey(src.category) === 'hracky';

  const isUnsure =
    choice === 'unsure' ||
    choice === null ||
    choice === undefined ||
    (typeof choice === 'object' && choice.unsure === true);

  if (isUnsure) {
    const fallbackName =
      existingBrand ||
      fixTraktorBagerSpelling(
        String(src.detectedObjectLabel || src.category || (isToy ? 'Hračkársky stroj' : 'Pracovný stroj')).trim()
      );
    return {
      brand: existingBrand,
      model: '',
      name: fallbackName,
      exactName: fallbackName,
      manuallyVerified: false,
      candidateModels: existingCandidates,
    };
  }

  const selectedName = fixTraktorBagerSpelling(
    String(typeof choice === 'string' ? choice : choice?.name || '').replace(/\s+/g, ' ').trim()
  );
  if (!selectedName) {
    return buildCandidateSelectionUpdate(src, 'unsure');
  }

  const resolvedBrand =
    existingBrand || selectedName.split(/\s+/)[0] || '';
  const extractedModel = extractModelFromCandidateName(selectedName, resolvedBrand);
  const legoUpdates = isToy
    ? normalizeLegoMetadata(
        {
          ...src,
          brand: resolvedBrand,
          exactName: selectedName,
          name: selectedName,
        },
        { isToyOrModel: true }
      )
    : null;

  return {
    brand: resolvedBrand,
    model: extractedModel,
    name: selectedName,
    exactName: selectedName,
    manuallyVerified: true,
    candidateModels: [],
    ...(legoUpdates && legoUpdates.legoInfo
      ? {
          legoSeries: legoUpdates.legoSeries,
          legoSetNumber: legoUpdates.legoSetNumber,
          legoReleaseYear: legoUpdates.legoReleaseYear,
          legoInfo: legoUpdates.legoInfo,
        }
      : {}),
  };
}

/**
 * Vyhodnotí stav zhody pri identifikácii stroja alebo konkrétnej fotky (`entry`)
 * pre zelenú (`matched`) vs. žltú (`review`) indikačnú bodku.
 */
export function getIdentificationMatchStatus(machine, entry = null) {
  const entries = getMachineEntries(machine);
  const targetEntry = entry || entries[0] || null;

  const isManuallyVerified = Boolean(
    machine?.manuallyVerified === true || targetEntry?.manuallyVerified === true
  );
  if (isManuallyVerified) {
    return {
      status: 'matched',
      color: 'green',
      label: 'Overené používateľom',
      reason: 'manual',
    };
  }

  const diag =
    normalizeAiDiagnostics(targetEntry?.aiDiagnostics) ||
    (!entry ? normalizeAiDiagnostics(machine?.aiDiagnostics || machine) : null);

  if (!diag) {
    return {
      status: 'review',
      color: 'yellow',
      label: 'Starší záznam bez AI diagnostiky',
      reason: 'missing_diagnostics',
    };
  }

  if (diag.confidence !== 'high') {
    return {
      status: 'review',
      color: 'yellow',
      label: 'Neistá zhoda pri identifikácii',
      reason: 'low_confidence',
    };
  }

  const isToy =
    Boolean(machine?.isToyOrModel) ||
    normalizeSlovakKey(machine?.category) === 'moje hracky' ||
    normalizeSlovakKey(machine?.category) === 'hracky';
  const brandHint = [
    machine?.brand,
    machine?.toyManufacturer,
    machine?.exactName,
    machine?.name,
    machine?.originalMachineName,
  ]
    .filter(Boolean)
    .join(' ');
  const isLegoToy = isToy && /\blego\b/i.test(brandHint);

  if (isLegoToy) {
    const rbStatus = normalizeRebrickableStatus(
      diag.rebrickableStatus,
      diag.diagnosticNotes
    );
    if (rbStatus && rbStatus !== 'skipped_no_key' && rbStatus !== 'matched') {
      return {
        status: 'review',
        color: 'yellow',
        label: 'LEGO sada zatiaľ bez zhody v katalógu',
        reason: 'lego_unverified',
      };
    }
    if (rbStatus === 'matched') {
      return {
        status: 'matched',
        color: 'green',
        label: 'Overená zhoda v LEGO katalógu',
        reason: 'lego_matched',
      };
    }
  }

  return {
    status: 'matched',
    color: 'green',
    label: 'Presná zhoda pri identifikácii',
    reason: 'high_confidence',
  };
}

/**
 * Určí, či má uložený stroj žltú indikáciu (`low_confidence`, `lego_unverified`
 * alebo `missing_diagnostics`) a patrí na Parkovisko až do overenia / opravy.
 */
export function isYellowParkedMachine(machine) {
  if (!machine || typeof machine !== 'object') return false;
  return getIdentificationMatchStatus(machine).color === 'yellow';
}

/**
 * Určí, či bol overený stroj presmerovaný na Parkovisko kvôli plnej kapacite garáže (`parkingReason: 'garage_full'`).
 */
export function isCapacityParkedMachine(machine) {
  if (!machine || typeof machine !== 'object') return false;
  return (
    typeof machine.parkingReason === 'string' &&
    machine.parkingReason.trim().toLowerCase() === 'garage_full'
  );
}

/**
 * Rozdelí uložené stroje na:
 * - `garageMachines`: iba 100 % zelené (overené / vysoká istota) stroje v aktívnej Garáži (mimo Parkoviska),
 * - `yellowMachines`: všetky stroje na Parkovisku (žlté neoverené aj overené zaparkované pre plnú garáž `garage_full`),
 * - `capacityParkedMachines`: overené stroje zaparkované výhradne kvôli plnej kapacite garáže (`parkingReason: 'garage_full'`).
 */
export function partitionGarageMachines(machines = []) {
  const garageMachines = [];
  const yellowMachines = [];
  const capacityParkedMachines = [];
  if (!Array.isArray(machines)) {
    return { garageMachines, yellowMachines, capacityParkedMachines };
  }
  for (const machine of machines) {
    if (!machine || typeof machine !== 'object') continue;
    if (isCapacityParkedMachine(machine)) {
      capacityParkedMachines.push(machine);
      yellowMachines.push(machine);
    } else if (isYellowParkedMachine(machine)) {
      yellowMachines.push(machine);
    } else {
      garageMachines.push(machine);
    }
  }
  return { garageMachines, yellowMachines, capacityParkedMachines };
}

/**
 * Normalizuje zdroj fotografie (`'camera'` pre priame fotenie, `'gallery-test'` pre testovací režim).
 */
export function normalizeCaptureSource(raw) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'camera' || clean === 'gallery-test') {
    return clean;
  }
  return null;
}

function normalizePositiveFileSize(raw) {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

/**
 * Vráti zoznam všetkých nálezov/fotiek stroja (`entries`) so spätnou kompatibilitou
 * pre staršie jedno-fotkové záznamy aj deduplikované Firestore dokumenty.
 */
export function getMachineEntries(record) {
  if (!record || typeof record !== 'object') return [];
  const topImageUrl = record.imageUrl || record.photoUrl || record.photo || record.image || '';
  const topThumbUrl = record.thumbUrl || '';
  const topOriginalPhotoUrl =
    typeof record.originalPhotoUrl === 'string' ? record.originalPhotoUrl.trim() : '';
  const topOriginalFileSize = normalizePositiveFileSize(record.originalFileSize);
  const topOriginalStoragePath =
    typeof record.originalStoragePath === 'string' ? record.originalStoragePath.trim() : '';
  const topCaptureSource = normalizeCaptureSource(record.captureSource);
  const topImageHash = typeof record.imageHash === 'string' ? record.imageHash.trim() : '';
  const topDiag = normalizeAiDiagnostics(record.aiDiagnostics);
  const topVerified = Boolean(record.manuallyVerified);

  const secondaryPhotoUrl =
    typeof record.secondaryPhotoUrl === 'string' ? record.secondaryPhotoUrl.trim() : '';
  const secondaryThumbUrl =
    typeof record.secondaryThumbUrl === 'string' ? record.secondaryThumbUrl.trim() : '';
  const secondaryOriginalPhotoUrl =
    typeof record.secondaryOriginalPhotoUrl === 'string'
      ? record.secondaryOriginalPhotoUrl.trim()
      : '';
  const secondaryOriginalFileSize = normalizePositiveFileSize(
    record.secondaryOriginalFileSize
  );
  const secondaryOriginalStoragePath =
    typeof record.secondaryOriginalStoragePath === 'string'
      ? record.secondaryOriginalStoragePath.trim()
      : '';
  const secondaryImageHash =
    typeof record.secondaryImageHash === 'string' ? record.secondaryImageHash.trim() : '';

  const isToy =
    Boolean(record.isToyOrModel) ||
    normalizeSlovakKey(record.category) === 'moje hracky' ||
    normalizeSlovakKey(record.category) === 'hracky';

  const buildSecondaryEntryFallback = (baseLocation = '') => {
    if (!secondaryPhotoUrl) return null;
    return {
      id: `entry-${record.id || 'm'}-2`,
      photo: secondaryPhotoUrl,
      imageUrl: secondaryPhotoUrl,
      ...(secondaryThumbUrl ? { thumbUrl: secondaryThumbUrl } : {}),
      ...(secondaryOriginalPhotoUrl
        ? { originalPhotoUrl: secondaryOriginalPhotoUrl }
        : {}),
      ...(secondaryOriginalFileSize
        ? { originalFileSize: secondaryOriginalFileSize }
        : {}),
      ...(secondaryOriginalStoragePath
        ? { originalStoragePath: secondaryOriginalStoragePath }
        : {}),
      ...(topCaptureSource ? { captureSource: topCaptureSource } : {}),
      ...(secondaryImageHash ? { imageHash: secondaryImageHash } : {}),
      location: isToy ? '' : String(baseLocation || record.location || '').trim(),
      lat: isToy ? null : typeof record.lat === 'number' ? record.lat : null,
      lng: isToy ? null : typeof record.lng === 'number' ? record.lng : null,
      gpsSource: isToy ? '' : String(record.gpsSource || '').trim(),
      createdAt: Number(record.createdAt) || 0,
      ...(topDiag ? { aiDiagnostics: topDiag } : {}),
      ...(topVerified ? { manuallyVerified: true } : {}),
    };
  };

  if (Array.isArray(record.entries) && record.entries.length > 0) {
    const normalized = record.entries
      .map((entry, idx) => {
        if (!entry || typeof entry !== 'object') return null;
        const entryImageUrl =
          entry.imageUrl ||
          entry.photoUrl ||
          entry.photo ||
          entry.image ||
          (idx === 0 ? topImageUrl : idx === 1 ? secondaryPhotoUrl : '');
        if (!entryImageUrl) return null;
        const entryThumbUrl =
          entry.thumbUrl ||
          (idx === 0 ? topThumbUrl : idx === 1 ? secondaryThumbUrl : '') ||
          '';
        const entryOriginalPhotoUrl =
          (typeof entry.originalPhotoUrl === 'string' && entry.originalPhotoUrl.trim()) ||
          (idx === 0
            ? topOriginalPhotoUrl
            : idx === 1
            ? secondaryOriginalPhotoUrl
            : '') ||
          '';
        const entryOriginalFileSize =
          normalizePositiveFileSize(entry.originalFileSize) ||
          (idx === 0
            ? topOriginalFileSize
            : idx === 1
            ? secondaryOriginalFileSize
            : null);
        const entryOriginalStoragePath =
          (typeof entry.originalStoragePath === 'string' && entry.originalStoragePath.trim()) ||
          (idx === 0
            ? topOriginalStoragePath
            : idx === 1
            ? secondaryOriginalStoragePath
            : '') ||
          '';
        const entryCaptureSource =
          normalizeCaptureSource(entry.captureSource) ||
          (idx === 0 || idx === 1 ? topCaptureSource : null);
        const entryImageHash =
          (typeof entry.imageHash === 'string' && entry.imageHash.trim()) ||
          (idx === 0 ? topImageHash : idx === 1 ? secondaryImageHash : '') ||
          '';
        const entryDiag =
          normalizeAiDiagnostics(entry.aiDiagnostics) || (idx === 0 ? topDiag : null);
        const entryVerified = topVerified
          ? true
          : typeof entry.manuallyVerified === 'boolean'
          ? entry.manuallyVerified
          : false;
        return {
          id: entry.id || `entry-${record.id || 'm'}-${idx}`,
          photo: entryImageUrl,
          imageUrl: entryImageUrl,
          ...(entryThumbUrl ? { thumbUrl: entryThumbUrl } : {}),
          ...(entryOriginalPhotoUrl ? { originalPhotoUrl: entryOriginalPhotoUrl } : {}),
          ...(entryOriginalFileSize ? { originalFileSize: entryOriginalFileSize } : {}),
          ...(entryOriginalStoragePath
            ? { originalStoragePath: entryOriginalStoragePath }
            : {}),
          ...(entryCaptureSource ? { captureSource: entryCaptureSource } : {}),
          ...(entryImageHash ? { imageHash: entryImageHash } : {}),
          location: isToy
            ? ''
            : String(entry.location ?? (idx === 0 ? record.location : '') ?? '').trim(),
          lat: isToy
            ? null
            : typeof entry.lat === 'number'
            ? entry.lat
            : idx === 0 && typeof record.lat === 'number'
            ? record.lat
            : null,
          lng: isToy
            ? null
            : typeof entry.lng === 'number'
            ? entry.lng
            : idx === 0 && typeof record.lng === 'number'
            ? record.lng
            : null,
          gpsSource: isToy
            ? ''
            : String(entry.gpsSource ?? (idx === 0 ? record.gpsSource : '') ?? '').trim(),
          createdAt: Number(entry.createdAt) || (idx === 0 ? Number(record.createdAt) || 0 : 0),
          ...(entryDiag ? { aiDiagnostics: entryDiag } : {}),
          ...(entryVerified ? { manuallyVerified: true } : {}),
        };
      })
      .filter(Boolean);

    if (
      normalized.length === 1 &&
      secondaryPhotoUrl &&
      secondaryPhotoUrl !== normalized[0].imageUrl
    ) {
      const secEntry = buildSecondaryEntryFallback(normalized[0].location);
      if (secEntry) normalized.push(secEntry);
    }

    if (normalized.length > 0) return normalized;
  }

  if (!topImageUrl) return [];

  const primaryEntry = {
    id: `entry-${record.id || 'legacy'}-0`,
    photo: topImageUrl,
    imageUrl: topImageUrl,
    ...(topThumbUrl ? { thumbUrl: topThumbUrl } : {}),
    ...(topOriginalPhotoUrl ? { originalPhotoUrl: topOriginalPhotoUrl } : {}),
    ...(topOriginalFileSize ? { originalFileSize: topOriginalFileSize } : {}),
    ...(topOriginalStoragePath ? { originalStoragePath: topOriginalStoragePath } : {}),
    ...(topCaptureSource ? { captureSource: topCaptureSource } : {}),
    ...(topImageHash ? { imageHash: topImageHash } : {}),
    location: isToy ? '' : String(record.location || '').trim(),
    lat: isToy ? null : typeof record.lat === 'number' ? record.lat : null,
    lng: isToy ? null : typeof record.lng === 'number' ? record.lng : null,
    gpsSource: isToy ? '' : String(record.gpsSource || '').trim(),
    createdAt: Number(record.createdAt) || 0,
    ...(topDiag ? { aiDiagnostics: topDiag } : {}),
    ...(topVerified ? { manuallyVerified: true } : {}),
  };

  if (secondaryPhotoUrl && secondaryPhotoUrl !== topImageUrl) {
    const secEntry = buildSecondaryEntryFallback(primaryEntry.location);
    if (secEntry) return [primaryEntry, secEntry];
  }

  return [primaryEntry];
}

/**
 * Nájde existujúci stroj s rovnakým normalizovaným názvom, skupinou/podkategóriou
 * a rovnakým režimom (skutočný stroj vs. hračka).
 */
export function findMatchingExistingMachine(machines = [], candidate = null) {
  if (!Array.isArray(machines) || !candidate) return null;
  const targetNameKey = normalizeMachineNameKey(
    candidate.exactName || candidate.name
  );
  if (!targetNameKey) return null;

  const targetTax = normalizeTaxonomyPair(
    candidate.group,
    candidate.category,
    candidate.exactName || candidate.name
  );
  const targetIsToy =
    Boolean(candidate.isToyOrModel) ||
    normalizeSlovakKey(candidate.category) === 'moje hracky' ||
    normalizeSlovakKey(candidate.category) === 'hracky';

  for (const m of machines) {
    if (!m || !m.id) continue;
    if (candidate.existingId && m.id === candidate.existingId) continue;

    const mNameKey = normalizeMachineNameKey(m.exactName || m.name);
    if (!mNameKey || mNameKey !== targetNameKey) continue;

    const mIsToy =
      Boolean(m.isToyOrModel) ||
      normalizeSlovakKey(m.category) === 'moje hracky' ||
      normalizeSlovakKey(m.category) === 'hracky';
    if (mIsToy !== targetIsToy) continue;

    const mTax = normalizeTaxonomyPair(m.group, m.category, m.exactName || m.name);
    if (mTax.group === targetTax.group && mTax.category === targetTax.category) {
      return m;
    }
  }
  return null;
}

/**
 * Špecifický 3. porovnávací atribút práce pre každú z 20 podkategórií strojov
 * (kategória „Hračky“ tieto atribúty nemá).
 */
export const SUBCATEGORY_WORK_STAT_SPEC = {
  Bagre: { label: 'Objem lyžice', shortLabel: 'Lyžica', unit: 'm³', example: '0,3 m³' },
  Nakladače: { label: 'Nosnosť nakladača', shortLabel: 'Nosnosť', unit: 't', example: '4,5 t' },
  Buldozéry: { label: 'Šírka radlice', shortLabel: 'Radlica', unit: 'm', example: '3,6 m' },
  'Žeriavy a plošiny': { label: 'Nosnosť / Dosah', shortLabel: 'Dosah', unit: 'm', example: '35 m' },
  'Miešačky a betón': { label: 'Objem bubna', shortLabel: 'Bubon', unit: 'm³', example: '8 m³' },
  'Valce a cestári': { label: 'Šírka valca', shortLabel: 'Valec', unit: 'm', example: '2,1 m' },
  'Špeciálne stroje': { label: 'Pracovný dosah', shortLabel: 'Dosah', unit: 'm', example: '15 m' },
  Sklápače: { label: 'Nosnosť korby', shortLabel: 'Korba', unit: 't', example: '15 t' },
  'Kamióny a valníky': { label: 'Nosnosť nákladu', shortLabel: 'Náklad', unit: 't', example: '24 t' },
  Cisterny: { label: 'Objem nádrže', shortLabel: 'Nádrž', unit: 'tis. l', example: '18 tis. l' },
  'Odťahovky a prepravníky': { label: 'Nosnosť plošiny', shortLabel: 'Plošina', unit: 't', example: '12 t' },
  'Vysokozdvižné vozíky': { label: 'Nosnosť vidiel', shortLabel: 'Vidly', unit: 't', example: '3 t' },
  Traktory: { label: 'Ťažná sila', shortLabel: 'Ťah', unit: 't', example: '12 t' },
  'Kombajny a zberače': { label: 'Šírka lišty', shortLabel: 'Lišta', unit: 'm', example: '7,5 m' },
  'Lesné stroje': { label: 'Dosah ramena', shortLabel: 'Rameno', unit: 'm', example: '10 m' },
  'Kosačky a záhrada': { label: 'Šírka záberu', shortLabel: 'Záber', unit: 'm', example: '1,2 m' },
  Smetiari: { label: 'Objem nadstavby', shortLabel: 'Objem', unit: 'm³', example: '20 m³' },
  'Zametacie a čistiace autá': { label: 'Objem zásobníka', shortLabel: 'Zásobník', unit: 'm³', example: '5 m³' },
  'Snežné pluhy a sypače': { label: 'Šírka radlice', shortLabel: 'Radlica', unit: 'm', example: '3,2 m' },
  'Ratraky a horské stroje': { label: 'Šírka radlice', shortLabel: 'Radlica', unit: 'm', example: '4,5 m' },
};

export function getWorkStatSpecForCategory(categoryName) {
  const sub = getSubcategoryMeta(categoryName);
  return (
    SUBCATEGORY_WORK_STAT_SPEC[sub?.name] ||
    SUBCATEGORY_WORK_STAT_SPEC[categoryName] || {
      label: 'Pracovný výkon',
      shortLabel: 'Práca',
      unit: '',
      example: '10 t',
    }
  );
}

export function getShortStatLabel(stat, idx, categoryName = '') {
  if (stat?.key === 'power' || idx === 0) return 'Výkon';
  if (stat?.key === 'weight' || idx === 1) return 'Hmotnosť';
  const spec = getWorkStatSpecForCategory(categoryName);
  const rawLabel = String(stat?.label || '').trim();
  if (
    rawLabel &&
    normalizeSlovakKey(rawLabel) === normalizeSlovakKey(spec.label)
  ) {
    return spec.shortLabel;
  }
  if (rawLabel && rawLabel.length <= 12) return rawLabel;
  return spec.shortLabel || rawLabel || 'Práca';
}

/**
 * Normalizuje pole 3 porovnávacích atribútov (`stats`) pre reálne pracovné stroje.
 * Pre hračky (`isToy === true`) alebo staršie záznamy bez `stats` vráti prázdne pole `[]`.
 */
export function normalizeMachineStats(
  rawStats,
  { isToy = false, category = '' } = {}
) {
  if (isToy) return [];
  if (!Array.isArray(rawStats) || rawStats.length === 0) return [];

  const workSpec = getWorkStatSpecForCategory(category);
  const defaultMeta = [
    { key: 'power', label: 'Výkon motora' },
    { key: 'weight', label: 'Hmotnosť' },
    { key: 'work', label: workSpec.label },
  ];

  const normalized = [];
  for (let i = 0; i < Math.min(rawStats.length, 3); i += 1) {
    const item = rawStats[i];
    if (!item || typeof item !== 'object') continue;
    const fallback = defaultMeta[i] || defaultMeta[2];
    const label = fixTraktorBagerSpelling(
      String(item.label || item.name || fallback.label).trim()
    );
    const value = fixTraktorBagerSpelling(
      String(item.value ?? '').trim()
    );
    const parsedStars = Number(item.stars);
    const stars = Number.isFinite(parsedStars)
      ? Math.max(1, Math.min(5, Math.round(parsedStars)))
      : 3;

    if (!label || !value) continue;
    normalized.push({
      key:
        item.key === 'power' || item.key === 'weight' || item.key === 'work'
          ? item.key
          : fallback.key,
      label,
      value,
      stars,
    });
  }

  return normalized;
}

/**
 * Naformátuje kompaktný popis LEGO sady/série a roku uvedenia na trh:
 * - séria + číslo + rok → "City 60420 (2026)"
 * - séria + rok → "City 2026"
 * - séria + číslo → "City 60420"
 * - iba séria → "City"
 * - ak chýbajú všetky údaje → null
 */
export function formatLegoInfo(legoSeries, legoSetNumber, legoReleaseYear) {
  const series = typeof legoSeries === 'string' ? legoSeries.trim() : '';
  const setNum = typeof legoSetNumber === 'string' ? legoSetNumber.trim() : '';
  const year =
    typeof legoReleaseYear === 'number' && Number.isFinite(legoReleaseYear)
      ? String(Math.trunc(legoReleaseYear))
      : typeof legoReleaseYear === 'string' && /^\d{4}$/.test(legoReleaseYear.trim())
      ? legoReleaseYear.trim()
      : '';

  if (series && setNum && year) return `${series} ${setNum} (${year})`;
  if (series && setNum) return `${series} ${setNum}`;
  if (series && year) return `${series} ${year}`;
  if (series) return series;
  if (setNum && year) return `${setNum} (${year})`;
  if (setNum) return setNum;
  if (year) return year;
  return null;
}

const LEGO_EMPTY_TOKENS = new Set([
  '',
  'null',
  'none',
  'n/a',
  'na',
  'unknown',
  'neznama',
  'neznamy',
  'nezname',
  'neuvedene',
  '-',
  '—',
]);

/**
 * Normalizuje voliteľné LEGO polia (`legoSeries`, `legoSetNumber`, `legoReleaseYear`, `legoInfo`).
 * Pre skutočné stroje alebo ne-LEGO hračky vždy vracia všetky polia ako `null`.
 */
export function normalizeLegoMetadata(source, { isToyOrModel } = {}) {
  const empty = {
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: null,
  };
  if (!source || typeof source !== 'object') return empty;

  const isToy =
    typeof isToyOrModel === 'boolean'
      ? isToyOrModel
      : Boolean(
          source.isToyOrModel ||
            normalizeSlovakKey(source.category) === 'moje hracky' ||
            normalizeSlovakKey(source.category) === 'hracky'
        );
  if (!isToy) return empty;

  const brandHint = [
    source.brand,
    source.toyManufacturer,
    source.exactName,
    source.name,
    source.originalMachineName,
  ]
    .filter(Boolean)
    .join(' ');
  const isLegoBrand = /\blego\b/i.test(brandHint);
  if (!isLegoBrand) return empty;

  let legoSeries = null;
  if (typeof source.legoSeries === 'string') {
    const cleanedSeries = source.legoSeries
      .trim()
      .replace(/^lego\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedSeries && !LEGO_EMPTY_TOKENS.has(normalizeSlovakKey(cleanedSeries))) {
      legoSeries = cleanedSeries;
    }
  }

  let legoSetNumber = null;
  if (source.legoSetNumber !== null && source.legoSetNumber !== undefined) {
    const rawSet = String(source.legoSetNumber)
      .trim()
      .replace(/^#/, '')
      .replace(/^set\s*/i, '')
      .replace(/-1$/, '')
      .trim();
    if (
      rawSet &&
      !LEGO_EMPTY_TOKENS.has(normalizeSlovakKey(rawSet)) &&
      /^\d{3,7}(?:-\d+)?$/.test(rawSet)
    ) {
      legoSetNumber = rawSet;
    }
  }

  let legoReleaseYear = null;
  if (source.legoReleaseYear !== null && source.legoReleaseYear !== undefined) {
    const rawYearStr = String(source.legoReleaseYear).trim();
    if (rawYearStr && !LEGO_EMPTY_TOKENS.has(normalizeSlovakKey(rawYearStr))) {
      const yearMatch = rawYearStr.match(/\b(19[5-9]\d|20[0-4]\d)\b/);
      if (yearMatch) {
        const parsedYear = Number(yearMatch[1]);
        const maxYear = new Date().getFullYear() + 3;
        if (parsedYear >= 1958 && parsedYear <= maxYear) {
          legoReleaseYear = parsedYear;
        }
      }
    }
  }

  const legoInfo = formatLegoInfo(legoSeries, legoSetNumber, legoReleaseYear);
  return {
    legoSeries,
    legoSetNumber,
    legoReleaseYear,
    legoInfo,
  };
}

/**
 * Zlúči nový nález stroja do existujúceho záznamu rovnakého modelu.
 * Najnovšia fotka sa zaradí na 1. miesto (`entries[0]`) ako titulka karty.
 */
export function buildMergedMachineRecord(existing, incoming) {
  const existingEntries = getMachineEntries(existing);
  const isToy = Boolean(existing.isToyOrModel);
  const newCreatedAt = Number(incoming.createdAt) || Date.now();
  const incomingDiag = normalizeAiDiagnostics(incoming);
  const incomingImageUrl =
    incoming.imageUrl || incoming.photoUrl || incoming.photo || incoming.photoDataUrl || '';
  const incomingThumbUrl = incoming.thumbUrl || incoming.thumbDataUrl || '';
  const incomingOriginalPhotoUrl =
    typeof incoming.originalPhotoUrl === 'string' ? incoming.originalPhotoUrl.trim() : '';
  const incomingOriginalFileSize = normalizePositiveFileSize(incoming.originalFileSize);
  const incomingOriginalStoragePath =
    typeof incoming.originalStoragePath === 'string'
      ? incoming.originalStoragePath.trim()
      : '';
  const incomingCaptureSource = normalizeCaptureSource(incoming.captureSource);
  const incomingImageHash =
    typeof incoming.imageHash === 'string' ? incoming.imageHash.trim() : '';
  const newEntry = {
    id: `entry-${newCreatedAt}-${Math.random().toString(36).slice(2, 7)}`,
    photo: incomingImageUrl,
    imageUrl: incomingImageUrl,
    ...(incomingThumbUrl ? { thumbUrl: incomingThumbUrl } : {}),
    ...(incomingOriginalPhotoUrl ? { originalPhotoUrl: incomingOriginalPhotoUrl } : {}),
    ...(incomingOriginalFileSize ? { originalFileSize: incomingOriginalFileSize } : {}),
    ...(incomingOriginalStoragePath
      ? { originalStoragePath: incomingOriginalStoragePath }
      : {}),
    ...(incomingCaptureSource ? { captureSource: incomingCaptureSource } : {}),
    ...(incomingImageHash ? { imageHash: incomingImageHash } : {}),
    location: isToy ? '' : String(incoming.location || '').trim(),
    lat: isToy ? null : typeof incoming.lat === 'number' ? incoming.lat : null,
    lng: isToy ? null : typeof incoming.lng === 'number' ? incoming.lng : null,
    gpsSource: isToy ? '' : String(incoming.gpsSource || 'GPS').trim(),
    createdAt: newCreatedAt,
    ...(incomingDiag ? { aiDiagnostics: incomingDiag } : {}),
    ...(incoming.manuallyVerified === true ? { manuallyVerified: true } : {}),
  };

  const mergedEntries = newEntry.imageUrl
    ? [newEntry, ...existingEntries]
    : existingEntries;
  const cover = mergedEntries[0] || newEntry;

  const existingStats = normalizeMachineStats(existing.stats, {
    isToy,
    category: existing.category,
  });
  const incomingStats = normalizeMachineStats(incoming.stats, {
    isToy,
    category: existing.category || incoming.category,
  });
  const mergedStats = isToy
    ? []
    : existingStats.length > 0
    ? existingStats
    : incomingStats;

  const coverDiag =
    normalizeAiDiagnostics(cover.aiDiagnostics) ||
    incomingDiag ||
    normalizeAiDiagnostics(existing.aiDiagnostics);
  const coverImageUrl = cover.imageUrl || cover.photo || existing.imageUrl || existing.photo;
  const coverThumbUrl = cover.thumbUrl || '';
  const coverOriginalPhotoUrl = cover.originalPhotoUrl || '';
  const coverOriginalFileSize = normalizePositiveFileSize(cover.originalFileSize);
  const coverOriginalStoragePath = cover.originalStoragePath || '';
  const coverCaptureSource = normalizeCaptureSource(cover.captureSource);
  const coverImageHash = cover.imageHash || '';
  const existingLego = normalizeLegoMetadata(existing, { isToyOrModel: isToy });
  const incomingLego = normalizeLegoMetadata(incoming, { isToyOrModel: isToy });
  const mergedLego = normalizeLegoMetadata(
    {
      ...existing,
      toyManufacturer: existing.toyManufacturer || incoming.toyManufacturer || '',
      legoSeries: existingLego.legoSeries || incomingLego.legoSeries,
      legoSetNumber: existingLego.legoSetNumber || incomingLego.legoSetNumber,
      legoReleaseYear: existingLego.legoReleaseYear ?? incomingLego.legoReleaseYear,
    },
    { isToyOrModel: isToy }
  );

  const existingWasGreen = getIdentificationMatchStatus(existing).color === 'green';
  const incomingIsGreen =
    Boolean(incoming.manuallyVerified) ||
    getIdentificationMatchStatus(incoming).color === 'green';
  const mergedManuallyVerified = Boolean(
    existing.manuallyVerified === true ||
      cover?.manuallyVerified === true ||
      (existingWasGreen && !incomingIsGreen)
  );

  return normalizeMachineRecord({
    ...existing,
    photo: coverImageUrl,
    imageUrl: coverImageUrl,
    ...(coverThumbUrl ? { thumbUrl: coverThumbUrl } : { thumbUrl: undefined }),
    ...(coverOriginalPhotoUrl
      ? { originalPhotoUrl: coverOriginalPhotoUrl }
      : { originalPhotoUrl: undefined }),
    ...(coverOriginalFileSize
      ? { originalFileSize: coverOriginalFileSize }
      : { originalFileSize: undefined }),
    ...(coverOriginalStoragePath
      ? { originalStoragePath: coverOriginalStoragePath }
      : { originalStoragePath: undefined }),
    ...(coverCaptureSource
      ? { captureSource: coverCaptureSource }
      : { captureSource: undefined }),
    ...(coverImageHash ? { imageHash: coverImageHash } : { imageHash: undefined }),
    location: isToy ? '' : cover.location || existing.location || '',
    lat: isToy ? null : cover.lat ?? existing.lat ?? null,
    lng: isToy ? null : cover.lng ?? existing.lng ?? null,
    gpsSource: isToy ? '' : cover.gpsSource || existing.gpsSource || '',
    createdAt: cover.createdAt || newCreatedAt,
    colorName: existing.colorName || incoming.colorName || 'Stavebná žltá',
    colorHex: existing.colorHex || incoming.colorHex || '#FFB800',
    shortDescription: existing.shortDescription || incoming.shortDescription || '',
    detailedDescription:
      existing.detailedDescription || incoming.detailedDescription || '',
    chassis: isToy ? '' : existing.chassis || incoming.chassis || '',
    weight: isToy ? '' : existing.weight || incoming.weight || '',
    capacityOrReach: isToy
      ? ''
      : existing.capacityOrReach || incoming.capacityOrReach || '',
    toyManufacturer: isToy
      ? existing.toyManufacturer || incoming.toyManufacturer || ''
      : '',
    ...mergedLego,
    ...(mergedStats.length > 0 ? { stats: mergedStats } : {}),
    ...(coverDiag ? { aiDiagnostics: coverDiag } : {}),
    manuallyVerified: mergedManuallyVerified,
    entries: mergedEntries,
  });
}

/**
 * Odstráni jednu konkrétnu fotografiu z `entries` stroja.
 * Ak ide o poslednú fotografiu, vráti `null` (celý záznam stroja treba zmazať).
 */
export function removeEntryFromMachine(machine, entryIndex) {
  const entries = getMachineEntries(machine);
  if (entries.length <= 1) return null;
  const safeIdx = Math.max(0, Math.min(entryIndex, entries.length - 1));
  const remaining = entries.filter((_, idx) => idx !== safeIdx);
  if (remaining.length === 0) return null;

  const isToy = Boolean(machine.isToyOrModel);
  const cover = remaining[0];
  const secondary = remaining[1] || null;
  const coverDiag = normalizeAiDiagnostics(cover.aiDiagnostics);
  const coverImageUrl = cover.imageUrl || cover.photo;

  return normalizeMachineRecord({
    ...machine,
    photo: coverImageUrl,
    imageUrl: coverImageUrl,
    thumbUrl: cover.thumbUrl || undefined,
    originalPhotoUrl: cover.originalPhotoUrl || undefined,
    originalFileSize: normalizePositiveFileSize(cover.originalFileSize) || undefined,
    originalStoragePath: cover.originalStoragePath || undefined,
    captureSource: normalizeCaptureSource(cover.captureSource) || undefined,
    imageHash: cover.imageHash || undefined,
    secondaryPhotoUrl: secondary ? secondary.imageUrl || secondary.photo : undefined,
    secondaryThumbUrl: secondary?.thumbUrl || undefined,
    secondaryOriginalPhotoUrl: secondary?.originalPhotoUrl || undefined,
    secondaryOriginalFileSize:
      normalizePositiveFileSize(secondary?.originalFileSize) || undefined,
    secondaryOriginalStoragePath: secondary?.originalStoragePath || undefined,
    secondaryImageHash: secondary?.imageHash || undefined,
    location: isToy ? '' : cover.location || '',
    lat: isToy ? null : cover.lat ?? null,
    lng: isToy ? null : cover.lng ?? null,
    gpsSource: isToy ? '' : cover.gpsSource || '',
    createdAt: cover.createdAt || machine.createdAt || Date.now(),
    aiDiagnostics: coverDiag || undefined,
    manuallyVerified: Boolean(cover.manuallyVerified),
    entries: remaining,
  });
}

/**
 * Odstráni zo stroja všetky fotografie, ktorých `entry.id` patrí do `entryIdsToRemove`.
 * Ak nezostane žiadna fotografia, vráti `null` (celý stroj sa má považovať za zmazaný).
 */
export function removeEntriesByIdFromMachine(machine, entryIdsToRemove) {
  if (!machine || typeof machine !== 'object') return null;
  const idSet =
    entryIdsToRemove instanceof Set
      ? entryIdsToRemove
      : new Set(Array.isArray(entryIdsToRemove) ? entryIdsToRemove : []);
  if (idSet.size === 0) return machine;

  const entries = getMachineEntries(machine);
  if (entries.length === 0) return null;

  const remaining = entries.filter((entry) => !idSet.has(entry?.id));
  if (remaining.length === entries.length) return machine;
  if (remaining.length === 0) return null;

  const isToy = Boolean(machine.isToyOrModel);
  const cover = remaining[0];
  const secondary = remaining[1] || null;
  const coverDiag = normalizeAiDiagnostics(cover.aiDiagnostics);
  const coverImageUrl = cover.imageUrl || cover.photo;

  return normalizeMachineRecord({
    ...machine,
    photo: coverImageUrl,
    imageUrl: coverImageUrl,
    thumbUrl: cover.thumbUrl || undefined,
    originalPhotoUrl: cover.originalPhotoUrl || undefined,
    originalFileSize: normalizePositiveFileSize(cover.originalFileSize) || undefined,
    originalStoragePath: cover.originalStoragePath || undefined,
    imageHash: cover.imageHash || undefined,
    secondaryPhotoUrl: secondary ? secondary.imageUrl || secondary.photo : undefined,
    secondaryThumbUrl: secondary?.thumbUrl || undefined,
    secondaryOriginalPhotoUrl: secondary?.originalPhotoUrl || undefined,
    secondaryOriginalFileSize:
      normalizePositiveFileSize(secondary?.originalFileSize) || undefined,
    secondaryOriginalStoragePath: secondary?.originalStoragePath || undefined,
    secondaryImageHash: secondary?.imageHash || undefined,
    location: isToy ? '' : cover.location || '',
    lat: isToy ? null : cover.lat ?? null,
    lng: isToy ? null : cover.lng ?? null,
    gpsSource: isToy ? '' : cover.gpsSource || '',
    createdAt: cover.createdAt || machine.createdAt || Date.now(),
    aiDiagnostics: coverDiag || undefined,
    manuallyVerified: Boolean(cover.manuallyVerified),
    entries: remaining,
  });
}

/**
 * Normalizuje celý objekt stroja zo staršej verzie DB (Firestore, IndexedDB)
 * bez straty alebo orezania používateľských dát (vrátane názvu exactName, entries, stats a príznakov hračiek/makiet).
 */
export function normalizeMachineRecord(record) {
  if (!record || typeof record !== 'object') return record;

  const cleanedExactName =
    typeof record.exactName === 'string'
      ? fixTraktorBagerSpelling(record.exactName)
      : record.exactName;
  const cleanedName =
    typeof record.name === 'string'
      ? fixTraktorBagerSpelling(record.name)
      : record.name;
  const cleanedOriginalName =
    typeof record.originalMachineName === 'string'
      ? fixTraktorBagerSpelling(record.originalMachineName)
      : record.originalMachineName;
  const cleanedShortDesc =
    typeof record.shortDescription === 'string'
      ? fixTraktorBagerSpelling(record.shortDescription)
      : record.shortDescription;
  const cleanedDetailedDesc =
    typeof record.detailedDescription === 'string'
      ? fixTraktorBagerSpelling(record.detailedDescription)
      : record.detailedDescription;

  const oldCatNorm = normalizeSlovakKey(record.category);
  const inferredToy =
    Boolean(record.isToyOrModel) ||
    oldCatNorm === 'moje hracky' ||
    oldCatNorm === 'hracky';

  const hintText = [
    cleanedExactName,
    cleanedName,
    cleanedOriginalName,
    cleanedShortDesc,
    record.subtitle,
    cleanedDetailedDesc,
    record.funFact,
    record.detectedObjectLabel,
  ]
    .filter(Boolean)
    .join(' ');

  const resolved = normalizeTaxonomyPair(record.group, record.category, hintText);
  const subMeta = getSubcategoryMeta(resolved.category);
  const hydratedEntries = getMachineEntries({
    ...record,
    isToyOrModel: inferredToy,
    group: resolved.group,
    category: resolved.category,
  });
  const cover = hydratedEntries[0] || null;
  const secondary = hydratedEntries[1] || null;
  const normalizedStats = normalizeMachineStats(record.stats, {
    isToy: inferredToy,
    category: resolved.category,
  });
  const normalizedDiag =
    normalizeAiDiagnostics(record.aiDiagnostics) ||
    normalizeAiDiagnostics(cover?.aiDiagnostics);
  const normalizedManuallyVerified = Boolean(
    record.manuallyVerified === true || cover?.manuallyVerified === true
  );
  const normalizedLego = normalizeLegoMetadata(
    {
      ...record,
      exactName: cleanedExactName,
      name: cleanedName,
      originalMachineName: cleanedOriginalName,
    },
    { isToyOrModel: inferredToy }
  );
  const coverImageUrl =
    cover?.imageUrl || cover?.photo || record.imageUrl || record.photoUrl || record.photo || '';
  const coverThumbUrl = cover?.thumbUrl || record.thumbUrl || '';
  const coverOriginalPhotoUrl =
    (typeof cover?.originalPhotoUrl === 'string' && cover.originalPhotoUrl.trim()) ||
    (typeof record.originalPhotoUrl === 'string' && record.originalPhotoUrl.trim()) ||
    '';
  const coverOriginalFileSize =
    normalizePositiveFileSize(cover?.originalFileSize) ||
    normalizePositiveFileSize(record.originalFileSize);
  const coverOriginalStoragePath =
    (typeof cover?.originalStoragePath === 'string' && cover.originalStoragePath.trim()) ||
    (typeof record.originalStoragePath === 'string' && record.originalStoragePath.trim()) ||
    '';
  const coverCaptureSource =
    normalizeCaptureSource(cover?.captureSource) ||
    normalizeCaptureSource(record.captureSource);
  const coverImageHash =
    (typeof cover?.imageHash === 'string' && cover.imageHash.trim()) ||
    (typeof record.imageHash === 'string' && record.imageHash.trim()) ||
    '';

  const secondaryPhotoUrl =
    (secondary && (secondary.imageUrl || secondary.photo)) ||
    (typeof record.secondaryPhotoUrl === 'string' && record.secondaryPhotoUrl.trim()) ||
    '';
  const secondaryThumbUrl =
    (secondary && secondary.thumbUrl) ||
    (typeof record.secondaryThumbUrl === 'string' && record.secondaryThumbUrl.trim()) ||
    '';
  const secondaryOriginalPhotoUrl =
    (typeof secondary?.originalPhotoUrl === 'string' &&
      secondary.originalPhotoUrl.trim()) ||
    (typeof record.secondaryOriginalPhotoUrl === 'string' &&
      record.secondaryOriginalPhotoUrl.trim()) ||
    '';
  const secondaryOriginalFileSize =
    normalizePositiveFileSize(secondary?.originalFileSize) ||
    normalizePositiveFileSize(record.secondaryOriginalFileSize);
  const secondaryOriginalStoragePath =
    (typeof secondary?.originalStoragePath === 'string' &&
      secondary.originalStoragePath.trim()) ||
    (typeof record.secondaryOriginalStoragePath === 'string' &&
      record.secondaryOriginalStoragePath.trim()) ||
    '';
  const secondaryImageHash =
    (typeof secondary?.imageHash === 'string' && secondary.imageHash.trim()) ||
    (typeof record.secondaryImageHash === 'string' && record.secondaryImageHash.trim()) ||
    '';

  const normalizedRecord = {
    ...record,
    ...(cleanedExactName !== undefined ? { exactName: cleanedExactName } : {}),
    ...(cleanedName !== undefined ? { name: cleanedName } : {}),
    ...(cleanedOriginalName !== undefined
      ? { originalMachineName: cleanedOriginalName }
      : {}),
    ...(cleanedShortDesc !== undefined
      ? { shortDescription: cleanedShortDesc }
      : {}),
    ...(cleanedDetailedDesc !== undefined
      ? { detailedDescription: cleanedDetailedDesc }
      : {}),
    ...(coverImageUrl ? { photo: coverImageUrl, imageUrl: coverImageUrl } : {}),
    ...(hydratedEntries.length > 0 ? { entries: hydratedEntries } : {}),
    group: resolved.group,
    groupId: resolved.group,
    category: resolved.category,
    subcategoryId: resolved.subcategoryIcon,
    subcategoryIcon: resolved.subcategoryIcon,
    isToyOrModel: inferredToy,
    categoryEmoji: inferredToy ? '🧸' : record.categoryEmoji || subMeta.emoji || '🚜',
    legoSeries: normalizedLego.legoSeries,
    legoSetNumber: normalizedLego.legoSetNumber,
    legoReleaseYear: normalizedLego.legoReleaseYear,
    legoInfo: normalizedLego.legoInfo,
  };

  if (coverThumbUrl) {
    normalizedRecord.thumbUrl = coverThumbUrl;
  } else {
    delete normalizedRecord.thumbUrl;
  }

  if (coverOriginalPhotoUrl) {
    normalizedRecord.originalPhotoUrl = coverOriginalPhotoUrl;
  } else {
    delete normalizedRecord.originalPhotoUrl;
  }

  if (coverOriginalFileSize) {
    normalizedRecord.originalFileSize = coverOriginalFileSize;
  } else {
    delete normalizedRecord.originalFileSize;
  }

  if (coverOriginalStoragePath) {
    normalizedRecord.originalStoragePath = coverOriginalStoragePath;
  } else {
    delete normalizedRecord.originalStoragePath;
  }

  if (coverCaptureSource) {
    normalizedRecord.captureSource = coverCaptureSource;
  } else {
    delete normalizedRecord.captureSource;
  }

  if (coverImageHash) {
    normalizedRecord.imageHash = coverImageHash;
  } else {
    delete normalizedRecord.imageHash;
  }

  if (secondaryPhotoUrl) {
    normalizedRecord.secondaryPhotoUrl = secondaryPhotoUrl;
  } else {
    delete normalizedRecord.secondaryPhotoUrl;
  }

  if (secondaryThumbUrl) {
    normalizedRecord.secondaryThumbUrl = secondaryThumbUrl;
  } else {
    delete normalizedRecord.secondaryThumbUrl;
  }

  if (secondaryOriginalPhotoUrl) {
    normalizedRecord.secondaryOriginalPhotoUrl = secondaryOriginalPhotoUrl;
  } else {
    delete normalizedRecord.secondaryOriginalPhotoUrl;
  }

  if (secondaryOriginalFileSize) {
    normalizedRecord.secondaryOriginalFileSize = secondaryOriginalFileSize;
  } else {
    delete normalizedRecord.secondaryOriginalFileSize;
  }

  if (secondaryOriginalStoragePath) {
    normalizedRecord.secondaryOriginalStoragePath = secondaryOriginalStoragePath;
  } else {
    delete normalizedRecord.secondaryOriginalStoragePath;
  }

  if (secondaryImageHash) {
    normalizedRecord.secondaryImageHash = secondaryImageHash;
  } else {
    delete normalizedRecord.secondaryImageHash;
  }

  if (normalizedStats.length > 0) {
    normalizedRecord.stats = normalizedStats;
  } else {
    delete normalizedRecord.stats;
  }

  if (normalizedDiag) {
    normalizedRecord.aiDiagnostics = normalizedDiag;
  } else {
    delete normalizedRecord.aiDiagnostics;
  }

  if (normalizedManuallyVerified) {
    normalizedRecord.manuallyVerified = true;
    delete normalizedRecord.candidateModels;
  } else {
    delete normalizedRecord.manuallyVerified;
    const normalizedCandidates = sanitizeCandidateModelList(
      record.candidateModels,
      4
    );
    if (normalizedCandidates.length >= 2) {
      normalizedRecord.candidateModels = normalizedCandidates;
    } else {
      delete normalizedRecord.candidateModels;
    }
  }

  const cleanParkingReason =
    typeof record.parkingReason === 'string' && record.parkingReason.trim()
      ? record.parkingReason.trim()
      : null;
  if (cleanParkingReason) {
    normalizedRecord.parkingReason = cleanParkingReason;
  } else {
    delete normalizedRecord.parkingReason;
  }

  return normalizedRecord;
}

export function getRankTitleForCategory(categoryName) {
  const sub = getSubcategoryMeta(categoryName);
  return sub?.rankTitle || 'Strojník';
}
