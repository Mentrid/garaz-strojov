/**
 * Čistý modul pre „Štúdio kariet a promptov“ (admin/dev obrazovka).
 * Bez priamej závislosti na `virtual:cards-manifest`, aby bol 100 % testovateľný aj v Node unit testoch.
 *
 * Zlučuje:
 * - definície kariet čiat a trofejí (`src/cards.js`),
 * - stavby (`src/buildings.js`),
 * - kategórie (`src/categories.js`),
 * - živý manifest súborov z `public/cards/` (`virtual:cards-manifest`),
 * - vlastné návrhy a úpravy promptov používateľa z `localStorage` (`garaz_cards_studio_v1`).
 */

import { CARD_FRAME_BY_RARITY, MEDALLION_RING_PATH } from '../cards.js';

export const CARDS_STUDIO_STORAGE_KEY = 'garaz_cards_studio_v1';

export const CARDS_STUDIO_FOLDERS = Object.freeze([
  'art',
  'trophies',
  'buildings',
  'frames',
  'medallions',
]);

export const WATERCOLOR_STYLE_ANCHOR =
  "Warm European children's storybook watercolor illustration with crisp delicate sepia ink outlines, soft morning sunlight, gentle pastel sky, hand-painted gouache highlights, rich natural textures, clean 2:3 vertical composition with generous breathing room at top and bottom for card frame overlay, NO text, NO letters, NO border, NO UI frame, NO watermark.";

export const ANTIGRAVITY_ACTION_TYPES = Object.freeze([
  Object.freeze({
    id: 'add_drafts_to_code',
    label: 'Pridať nové návrhy kariet do src/cards.js',
    description: 'Vygeneruje prompt na dopísanie označených návrhov vrátane slotov, vzácnosti a unit testov.',
  }),
  Object.freeze({
    id: 'audit_missing_assets',
    label: 'Skontrolovať chýbajúce podklady a nepoužité súbory',
    description: 'Zhrnie chýbajúce .webp obrázky, chýbajúce medailóny aj nepoužité súbory v public/cards/.',
  }),
  Object.freeze({
    id: 'prepare_phase_2b',
    label: 'Pripraviť Fázu 2B (Trofeje a Stavenisko v UI)',
    description: 'Vygeneruje technické zadanie pre implementáciu zobrazenia trofejných pečatí a stavieb.',
  }),
  Object.freeze({
    id: 'update_existing_cards',
    label: 'Upraviť definície vybraných kariet v kóde',
    description: 'Prompt na zosúladenie vybraných kariet/stavieb s novou grafikou alebo kategóriami.',
  }),
]);

/**
 * Predvolené krátke scény (Google Flow) a plné Nano Banana 3 prompty pre všetky známe ID
 * čiat (11), trofejí (5) a stavieb (9).
 */
export const DEFAULT_STUDIO_PROMPTS = Object.freeze({
  // === 11 KARIET ČIAT ===
  'vykopova-dvojka': Object.freeze({
    shortScene:
      'Žltý pásový bager naberá hlinu zo stavebnej jamy a nakladá ju do oranžového sklápača na slnečnom stavenisku.',
    fullPrompt: `Yellow tracked hydraulic excavator scooping rich brown earth from a construction trench and loading it into a sturdy orange tipper dump truck parked beside it, sunny hillside construction site, small wooden stakes and gravel piles. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'nakladacia-cata': Object.freeze({
    shortScene:
      'Kolesový čelný nakladač naberá kopu štrku a sype ho na korbu čakaného sklápača v lome.',
    fullPrompt: `Yellow articulated wheel loader lifting a full bucket of river gravel and pouring it into the bed of a heavy dump truck in a sunlit quarry yard, stacked stone hills and warm dust glow in the background. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  betonari: Object.freeze({
    shortScene:
      'Domiešavač s pruhovaným bubnom vylieva čerstvý betón do základov, vedľa stojí sklápač s pieskom.',
    fullPrompt: `Classic concrete mixer truck with blue-and-white striped rotating drum pouring fresh concrete down a chute into wooden foundation forms, accompanied by a tipper truck delivering sand nearby on a tidy sunny building plot. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'doprava-materialu': Object.freeze({
    shortScene:
      'Valníkový kamión s paletami tehál a kompaktný vysokozdvižný vozík pri vykládke v sklade.',
    fullPrompt: `Modern flatbed cargo truck loaded with neatly strapped red brick pallets while an orange forklift carefully lifts a wooden pallet off the side deck at a bright timber-and-brick supply yard. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  cestari: Object.freeze({
    shortScene:
      'Asfaltový finišer kladie čerstvý tmavý pás cesty a za ním ide žltý cestný valec.',
    fullPrompt: `Road construction crew in warm morning light: an asphalt paver laying a smooth dark fresh roadway strip while a bright yellow twin-drum road roller compacts the asphalt behind it, green rolling hills and red-white road cones along the verge. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'vyskove-prace': Object.freeze({
    shortScene:
      'Autožeriav s vysunutým ramenom dvíha drevený nosník a vedľa pracuje zdvíhacia plošina.',
    fullPrompt: `Mobile telescopic crane with extended boom hoisting a timber roof beam high into the sky while an articulated blue aerial work platform rises alongside a bright new building frame, soft fluffy clouds in pastel sky. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'zimna-hliadka': Object.freeze({
    shortScene:
      'Oranžový snežný pluh odhŕňa zasneženú horskú cestu a červený pásový ratrak upravuje biely svah.',
    fullPrompt: `Bright orange municipal snowplow truck clearing a winding alpine road with a spray of powdery snow while a red tracked snowcat groomer smooths corduroy ski slopes in the snowy pine forest behind, crisp winter sunshine. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'ciste-mesto': Object.freeze({
    shortScene:
      'Zelené smetiarske auto a kompaktné zametacie auto s rotujúcimi kefami na čistej rannej ulici.',
    fullPrompt: `Cheerful green municipal garbage collection truck and a compact white-and-orange street sweeper with spinning front brushes cleaning a sunny European cobblestone town square lined with pastel townhouses and flower pots. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'polna-cata': Object.freeze({
    shortScene:
      'Zelený traktor s vlečkou ide popri veľkom žltom kombajne na zlatom obilnom poli pri žatve.',
    fullPrompt: `Vibrant green agricultural tractor pulling a grain trailer alongside a large golden-red combine harvester cutting ripe wheat in a sunlit summer field, distant village church steeple and gentle hills. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'lesna-cata': Object.freeze({
    shortScene:
      'Lesný traktor so žeriavovým ramenom nakladá guľatinu na nákladné auto s drevom na lesnej čistinke.',
    fullPrompt: `Rugged forestry forwarder tractor using its articulated grapple crane to stack freshly cut spruce logs onto a timber logging truck in a sunlit mountain pine clearing with wildflowers and wooden log piles. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'tazka-stavbarska-trojka': Object.freeze({
    shortScene:
      'Mohutný pásový bager, silný buldozér s radlicou a vysoký autožeriav spolu na veľkej stavbe mosta.',
    fullPrompt: `Heroic heavy construction trio working together on a grand bridge site: a massive yellow tracked excavator on the left, a powerful crawler bulldozer pushing earth in the center, and a towering red-and-yellow mobile crane lifting a steel girder on the right, dramatic warm golden-hour sunlight. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),

  // === 5 TROFEJNÝCH PEČATÍ ===
  'prvy-ulovok': Object.freeze({
    shortScene:
      'Zlatý fotoaparát a prvý malý žltý bager stojaci na slnečnom podstavci s vavrínovým vencom.',
    fullPrompt: `Charming emblem scene of a proud gleaming yellow mini excavator parked on a sunlit cobblestone pedestal surrounded by golden laurel leaves and warm sparkles, joyful first-discovery badge composition. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'flotila-znacky': Object.freeze({
    shortScene:
      'Štyri zladené pracovné stroje rovnakej značky zaparkované v úhľadnom polkruhu pred drevenou garážou.',
    fullPrompt: `Proud matching fleet of four coordinated yellow construction machines (excavator, loader, dump truck, roller) parked neatly in a sunny semicircle in front of a wooden timber garage with fluttering pennants. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'kral-jednej-znacky': Object.freeze({
    shortScene:
      'Zlatá koruna nad veľkou prehliadkou ôsmich zladených ťažkých strojov v slnečnom depe.',
    fullPrompt: `Majestic sunlit equipment yard showcasing a grand lineup of eight matching heavy machinery vehicles arranged in formation beneath a glowing golden crown motif in the clouds, celebratory watercolor scene. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'prieskumnik-okolia': Object.freeze({
    shortScene:
      'Akvarelová mapa krajiny s cestami, kopcami, zlatým kompasom a drobnými strojmi na rôznych miestach.',
    fullPrompt: `Whimsical illustrated explorer map of rolling Slovak hills, winding country roads, meadows, and villages with a gleaming brass compass rose in the foreground and tiny construction vehicles spotted across scenic locations. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'velky-sef-garaze': Object.freeze({
    shortScene:
      'Veľká slnečná garáž plná rôznorodých stavebných, poľnohospodárskych a lesných strojov so zlatou prilbou.',
    fullPrompt: `Grand bustling storybook machine garage courtyard with open wooden barn doors showcasing a diverse collection of construction, agricultural, forestry, and municipal vehicles together beneath a shining golden builder's helmet crest. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),

  // === 9 STAVIEB ===
  'detske-ihrisko': Object.freeze({
    shortScene:
      'Slnečné drevené detské ihrisko s pieskoviskom, šmykľavkou, hojdačkami a malým bagrom dokončujúcim chodník.',
    fullPrompt: `Joyful sunny neighborhood children's playground with a bright wooden slide, swing set, sandbox with toy bucket, freshly planted trees, and friendly construction crew finishing the garden path. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'rodinny-dom': Object.freeze({
    shortScene:
      'Útulný rodinný domček s červenou škridlovou strechou, novou príjazdovou cestou a záhradou.',
    fullPrompt: `Cozy newly built European family house with warm cream walls, terracotta tiled roof, wooden pergola, freshly poured concrete driveway, blooming garden beds, and sunny blue sky. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'dedinska-farma': Object.freeze({
    shortScene:
      'Veľká drevená stodola, slnečné obilné polia, balíky slamy a lesný okraj za farmou.',
    fullPrompt: `Idyllic countryside family farm with a big red-and-timber barn, stone courtyard, golden hay bales in the sunlit fields, wooden fence, orchard trees, and forested hills behind. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'mestska-ulica': Object.freeze({
    shortScene:
      'Čistá farebná mestská ulica s novým asfaltom, lampami, stromoradím a farebnými domčekmi.',
    fullPrompt: `Lively freshly paved European town street lined with pastel storybook facades, clean sidewalks, ornate street lamps, young green avenue trees, and crisp white crosswalk markings in warm morning sun. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'nova-dialnica': Object.freeze({
    shortScene:
      'Široká moderná štvorprúdová diaľnica s elegantným mostom ponad zelené údolie.',
    fullPrompt: `Sweeping brand-new four-lane highway curving gracefully across a picturesque green valley on a clean concrete viaduct bridge, fresh white lane markings, guardrails, and distant blue mountain peaks. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'horske-stredisko': Object.freeze({
    shortScene:
      'Zasnežené alpské stredisko s drevenými chatami, lanovkou a upravenými zjazdovkami.',
    fullPrompt: `Enchanting sunny alpine ski resort with cozy timber chalets, glowing warm windows, gondola cable car rising up snowy pine-covered slopes, and freshly groomed ski trails under crisp winter sky. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  mrakodrap: Object.freeze({
    shortScene:
      'Vysoký moderný presklený mrakodrap s architektonickými terasami a záhradami v centre mesta.',
    fullPrompt: `Soaring sunlit contemporary skyscraper with warm sandstone-and-glass facade, lush rooftop sky gardens, wide pedestrian plaza with fountains below, and soft golden clouds floating past its crown. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'horsky-tunel-a-priehrada': Object.freeze({
    shortScene:
      'Impozantná klenutá priehrada s tyrkysovou vodou a kamenný portál horského tunela v skalách.',
    fullPrompt: `Monumental arched hydroelectric dam holding back a sparkling turquoise alpine reservoir alongside a grand arched mountain highway tunnel carved into rugged sunlit granite cliffs surrounded by evergreens. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
  'velka-metropola': Object.freeze({
    shortScene:
      'Panoráma žiarivého mesta budúcnosti s mostami, zelenými parkami, vežami a čistými bulvármi.',
    fullPrompt: `Breathtaking panoramic storybook metropolis of the future bathed in golden sunrise light: graceful suspension bridges, green riverside parks, gleaming towers, bustling tidy boulevards, and mountains on the horizon. ${WATERCOLOR_STYLE_ANCHOR}`,
  }),
});

function normalizePathKey(rawPath) {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  const withoutPublic = trimmed.replace(/^\/?public\//i, '/');
  return withoutPublic.startsWith('/') ? withoutPublic : `/${withoutPublic}`;
}

export function slugifyStudioId(rawText) {
  const base = String(rawText || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'novy-navrh';
}

export function getExpectedArtFolderForKind(kind) {
  if (kind === 'trophy') return 'trophies';
  if (kind === 'building') return 'buildings';
  return 'art';
}

export function buildDefaultPromptsForDraft(draft = {}) {
  const name = draft.name || 'Nová karta';
  const kind = draft.kind || 'crew';
  const desc = draft.description || '';
  const slotLabels = Array.isArray(draft.slots)
    ? draft.slots.map((s) => s.label).filter(Boolean).join(' a ')
    : '';

  if (kind === 'building') {
    const shortScene =
      desc || `Slnečná akvarelová stavba „${name}“ zasadená do krajiny Garáže strojov.`;
    return {
      shortScene,
      fullPrompt: `Storybook architectural scene of "${name}" (${shortScene}) with warm European details and lively surroundings. ${WATERCOLOR_STYLE_ANCHOR}`,
    };
  }
  if (kind === 'trophy') {
    const shortScene =
      desc || `Slávnostná zberateľská pečať „${name}“ so zlatým odleskom a strojmi v pozadí.`;
    return {
      shortScene,
      fullPrompt: `Celebratory collectible trophy emblem scene for "${name}" (${shortScene}), golden laurel accents and glowing warm highlights. ${WATERCOLOR_STYLE_ANCHOR}`,
    };
  }
  const shortScene =
    desc ||
    (slotLabels
      ? `${slotLabels} spolupracujú na slnečnom pracovisku v akvarelovom štýle.`
      : `Pracovná čata „${name}“ pri akcii na slnečnom stavenisku.`);
  return {
    shortScene,
    fullPrompt: `Working machinery crew scene for "${name}": ${shortScene} Clear silhouettes of the vehicles in harmonious action. ${WATERCOLOR_STYLE_ANCHOR}`,
  };
}

export function normalizeCustomDraft(raw, categories = []) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;

  const allowedKinds = new Set(['crew', 'trophy', 'building']);
  const draftKind = allowedKinds.has(raw.draftKind)
    ? raw.draftKind
    : allowedKinds.has(raw.kind) && raw.kind !== 'draft'
    ? raw.kind
    : 'crew';

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? slugifyStudioId(raw.id)
      : `draft-${slugifyStudioId(name)}`;

  const rarity = ['bronze', 'silver', 'gold', 'diamond'].includes(
    String(raw.rarity || '').toLowerCase()
  )
    ? String(raw.rarity).toLowerCase()
    : 'bronze';

  const folder = getExpectedArtFolderForKind(draftKind);
  const rawArt = normalizePathKey(raw.expectedArtPath || raw.art || '');
  const expectedArtPath =
    rawArt && rawArt.startsWith('/cards/')
      ? rawArt
      : `/cards/${folder}/${id.replace(/^draft-/, '').replace(/-/g, '_')}.webp`;

  const catById = new Map(
    (Array.isArray(categories) ? categories : []).map((c) => [c.icon, c])
  );

  const rawSlots = Array.isArray(raw.slots) ? raw.slots : [];
  const slots = rawSlots
    .map((slot, idx) => {
      if (typeof slot === 'string') {
        const subMeta = catById.get(slot);
        return {
          id: subMeta ? slugifyStudioId(subMeta.name) : `slot-${idx + 1}`,
          label: subMeta?.name || slot,
          subcategoryIds: [slot],
          medallion: `/cards/medallions/${slugifyStudioId(subMeta?.name || slot)}.png`,
        };
      }
      if (!slot || typeof slot !== 'object') return null;
      const subcategoryIds = Array.isArray(slot.subcategoryIds)
        ? slot.subcategoryIds.filter((s) => typeof s === 'string' && s.trim())
        : [];
      const firstMeta = subcategoryIds.length > 0 ? catById.get(subcategoryIds[0]) : null;
      const label =
        String(slot.label || '').trim() || firstMeta?.name || `Slot ${idx + 1}`;
      const medPath =
        normalizePathKey(slot.medallion || '') ||
        `/cards/medallions/${slugifyStudioId(label)}.png`;
      return {
        id: String(slot.id || '').trim() || slugifyStudioId(label),
        label,
        subcategoryIds,
        medallion: medPath,
      };
    })
    .filter(Boolean);

  return {
    id,
    name,
    draftKind,
    emoji: String(raw.emoji || '').trim() || (draftKind === 'building' ? '🏗️' : draftKind === 'trophy' ? '🏅' : '🃏'),
    rarity,
    description: String(raw.description || '').trim(),
    expectedArtPath,
    slots,
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function normalizeManifestFiles(fileManifest) {
  const rawList = Array.isArray(fileManifest)
    ? fileManifest
    : Array.isArray(fileManifest?.files)
    ? fileManifest.files
    : [];

  return rawList
    .filter((f) => f && typeof f === 'object' && typeof f.path === 'string')
    .map((f) => {
      const cleanPath = normalizePathKey(f.path);
      const sizeBytes = Math.max(0, Number(f.sizeBytes) || 0);
      const parts = cleanPath.split('/').filter(Boolean);
      const folder = f.folder || (parts[0] === 'cards' ? parts[1] || '' : '');
      const name = f.name || parts[parts.length - 1] || cleanPath;
      return {
        path: cleanPath,
        name,
        folder,
        sizeBytes,
        sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
        ext: f.ext || (name.includes('.') ? `.${name.split('.').pop().toLowerCase()}` : ''),
      };
    });
}

/**
 * Spojí existujúce karty čiat, trofeje, stavby a vlastné návrhy so živým manifestom
 * súborov v `public/cards/` a vyhodnotí:
 * - `inCode`, `artExists`, `artFileInfo`, `missingMedallions`,
 * - `orphanFiles` (súbory v `public/cards/`, ktoré nie sú namapované na žiadnu kartu ani rámik),
 * - súhrnné štatistiky pre horný panel Štúdia.
 */
export function buildStudioItems({
  crewCards = [],
  trophyCards = [],
  buildings = [],
  categories = [],
  fileManifest = { files: [] },
  customDrafts = [],
  promptOverrides = {},
} = {}) {
  const manifestFiles = normalizeManifestFiles(fileManifest);
  const fileByPath = new Map(manifestFiles.map((f) => [f.path, f]));
  const overrides =
    promptOverrides && typeof promptOverrides === 'object' ? promptOverrides : {};

  // Všetky cesty súborov skutočne referencované v kóde (karty, medailóny, rámiky)
  const referencedInCodePaths = new Set([
    ...Object.values(CARD_FRAME_BY_RARITY).map(normalizePathKey),
    normalizePathKey(MEDALLION_RING_PATH),
  ]);

  const items = [];
  const existingCodeIds = new Set();

  const resolvePrompts = (id, fallbackObj) => {
    const preset = DEFAULT_STUDIO_PROMPTS[id] || fallbackObj;
    const override = overrides[id] && typeof overrides[id] === 'object' ? overrides[id] : null;
    const shortScene =
      typeof override?.shortScene === 'string'
        ? override.shortScene
        : preset.shortScene || '';
    const fullPrompt =
      typeof override?.fullPrompt === 'string'
        ? override.fullPrompt
        : preset.fullPrompt || '';
    const hasCustomPromptOverride = Boolean(
      override &&
        ((typeof override.shortScene === 'string' &&
          override.shortScene !== (preset.shortScene || '')) ||
          (typeof override.fullPrompt === 'string' &&
            override.fullPrompt !== (preset.fullPrompt || '')))
    );
    return {
      shortScene,
      fullPrompt,
      defaultShortScene: preset.shortScene || '',
      defaultFullPrompt: preset.fullPrompt || '',
      hasCustomPromptOverride,
    };
  };

  // 1. Karty čiat z src/cards.js
  for (const card of Array.isArray(crewCards) ? crewCards : []) {
    if (!card?.id) continue;
    existingCodeIds.add(card.id);
    const expectedArtPath = normalizePathKey(
      card.art || `/cards/art/${card.id.replace(/-/g, '_')}.webp`
    );
    referencedInCodePaths.add(expectedArtPath);

    const artFileInfo = fileByPath.get(expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);

    const slots = (Array.isArray(card.slots) ? card.slots : []).map((slot) => {
      const medPath = normalizePathKey(slot.medallion || '');
      if (medPath) referencedInCodePaths.add(medPath);
      const medFile = medPath ? fileByPath.get(medPath) || null : null;
      return {
        id: slot.id,
        label: slot.label,
        subcategoryIds: Array.isArray(slot.subcategoryIds) ? [...slot.subcategoryIds] : [],
        medallionPath: medPath,
        medallionExists: Boolean(medFile),
        medallionFileInfo: medFile,
      };
    });
    const missingMedallions = slots
      .filter((s) => !s.medallionExists)
      .map((s) => s.medallionPath || s.label);

    const prompts = resolvePrompts(
      card.id,
      buildDefaultPromptsForDraft({ ...card, kind: 'crew' })
    );

    items.push({
      id: card.id,
      kind: 'crew',
      draftKind: 'crew',
      name: card.name,
      emoji: card.emoji || '🃏',
      rarity: card.rarity || 'bronze',
      description: card.description || '',
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots,
      missingMedallions,
      requiredCrews: [],
      requiredTrophies: [],
      status: artExists && missingMedallions.length === 0 ? 'ready' : 'missing_art',
      ...prompts,
    });
  }

  // 2. Trofejné pečate z src/cards.js
  for (const trophy of Array.isArray(trophyCards) ? trophyCards : []) {
    if (!trophy?.id) continue;
    existingCodeIds.add(trophy.id);
    const expectedArtPath = normalizePathKey(
      trophy.art || `/cards/trophies/${trophy.id.replace(/-/g, '_')}.webp`
    );
    referencedInCodePaths.add(expectedArtPath);

    const artFileInfo = fileByPath.get(expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);
    const prompts = resolvePrompts(
      trophy.id,
      buildDefaultPromptsForDraft({ ...trophy, kind: 'trophy' })
    );

    items.push({
      id: trophy.id,
      kind: 'trophy',
      draftKind: 'trophy',
      name: trophy.name,
      emoji: trophy.emoji || '🏅',
      rarity: trophy.rarity || 'diamond',
      description: trophy.description || '',
      target: trophy.target || null,
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots: [],
      missingMedallions: [],
      requiredCrews: [],
      requiredTrophies: [],
      status: artExists ? 'ready' : 'missing_art',
      ...prompts,
    });
  }

  // 3. Stavby z src/buildings.js
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (!building?.id) continue;
    existingCodeIds.add(building.id);
    const expectedArtPath = normalizePathKey(
      building.art || `/cards/buildings/${building.id.replace(/-/g, '_')}.webp`
    );
    referencedInCodePaths.add(expectedArtPath);

    const artFileInfo = fileByPath.get(expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);
    const prompts = resolvePrompts(
      building.id,
      buildDefaultPromptsForDraft({ ...building, kind: 'building' })
    );

    items.push({
      id: building.id,
      kind: 'building',
      draftKind: 'building',
      name: building.name,
      emoji: building.emoji || '🏗️',
      rarity: building.tier >= 7 ? 'gold' : building.tier >= 4 ? 'silver' : 'bronze',
      tier: building.tier || 1,
      freeSlotsBonus: building.freeSlotsBonus || 0,
      description: building.description || '',
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots: [],
      missingMedallions: [],
      requiredCrews: Array.isArray(building.requiredCrews) ? building.requiredCrews : [],
      requiredTrophies: Array.isArray(building.requiredTrophies)
        ? building.requiredTrophies
        : [],
      status: artExists ? 'ready' : 'missing_art',
      ...prompts,
    });
  }

  // 4. Vlastné nezaradené návrhy z localStorage (preskočíme len ak už rovnaké ID existuje v kóde)
  for (const rawDraft of Array.isArray(customDrafts) ? customDrafts : []) {
    const draft = normalizeCustomDraft(rawDraft, categories);
    if (!draft || existingCodeIds.has(draft.id)) continue;

    const artFileInfo = fileByPath.get(draft.expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);

    const slots = draft.slots.map((slot) => {
      const medPath = normalizePathKey(slot.medallion || '');
      const medFile = medPath ? fileByPath.get(medPath) || null : null;
      return {
        id: slot.id,
        label: slot.label,
        subcategoryIds: [...slot.subcategoryIds],
        medallionPath: medPath,
        medallionExists: Boolean(medFile),
        medallionFileInfo: medFile,
      };
    });
    const missingMedallions = slots
      .filter((s) => !s.medallionExists)
      .map((s) => s.medallionPath || s.label);

    const prompts = resolvePrompts(
      draft.id,
      buildDefaultPromptsForDraft({ ...draft, kind: draft.draftKind })
    );

    items.push({
      id: draft.id,
      kind: 'draft',
      draftKind: draft.draftKind,
      name: draft.name,
      emoji: draft.emoji,
      rarity: draft.rarity,
      description: draft.description,
      inCode: false,
      expectedArtPath: draft.expectedArtPath,
      artExists,
      artFileInfo,
      slots,
      missingMedallions,
      requiredCrews: [],
      requiredTrophies: [],
      status: 'draft',
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
      ...prompts,
    });
  }

  // Nepoužité (orphan) súbory v public/cards/, ktoré nie sú namapované na žiadnu kartu ani rámik v kóde
  const orphanFiles = manifestFiles.filter((f) => !referencedInCodePaths.has(f.path));

  // Prehľad rámikov
  const frames = [
    ...Object.entries(CARD_FRAME_BY_RARITY).map(([rarity, framePath]) => {
      const clean = normalizePathKey(framePath);
      const fileInfo = fileByPath.get(clean) || null;
      return {
        id: `frame-${rarity}`,
        label: `Rámik (${rarity})`,
        path: clean,
        exists: Boolean(fileInfo),
        fileInfo,
      };
    }),
    (() => {
      const clean = normalizePathKey(MEDALLION_RING_PATH);
      const fileInfo = fileByPath.get(clean) || null;
      return {
        id: 'medallion-ring',
        label: 'Kruh medailónu',
        path: clean,
        exists: Boolean(fileInfo),
        fileInfo,
      };
    })(),
  ];

  const inCodeItems = items.filter((item) => item.inCode);
  const readyInCodeCount = inCodeItems.filter(
    (item) => item.artExists && item.missingMedallions.length === 0
  ).length;
  const missingArtCount = inCodeItems.filter((item) => !item.artExists).length;
  const missingMedallionsSet = new Set();
  for (const item of inCodeItems) {
    for (const m of item.missingMedallions) missingMedallionsSet.add(m);
  }

  const summary = {
    totalItems: items.length,
    totalInCode: inCodeItems.length,
    totalDrafts: items.filter((item) => !item.inCode).length,
    readyCount: readyInCodeCount,
    missingArtCount,
    missingMedallionsCount: missingMedallionsSet.size,
    missingMedallionsList: [...missingMedallionsSet],
    orphanCount: orphanFiles.length,
    countsByKind: {
      crew: items.filter((i) => i.kind === 'crew').length,
      trophy: items.filter((i) => i.kind === 'trophy').length,
      building: items.filter((i) => i.kind === 'building').length,
      draft: items.filter((i) => i.kind === 'draft').length,
    },
  };

  return {
    items,
    orphanFiles,
    frames,
    summary,
  };
}

/**
 * Vygeneruje presný technický prompt pre Antigravity na základe vybraných kariet a typu akcie.
 * Vždy obsahuje záväznú poznámku o ochrane `api/identify.js` a povinnom spustení testov + buildu.
 */
export function generateAntigravityPrompt(
  selectedItems = [],
  actionType = 'add_drafts_to_code',
  context = {}
) {
  const list = Array.isArray(selectedItems) ? selectedItems.filter(Boolean) : [];
  const orphanFiles = Array.isArray(context?.orphanFiles) ? context.orphanFiles : [];

  const actionHeaders = {
    add_drafts_to_code:
      'Pridaj nasledujúce nové návrhy kariet do projektu Garáž strojov (`src/cards.js`, prípadne `src/buildings.js`) v modeli unikátnych kariet 1× bez duplikátov:',
    audit_missing_assets:
      'Skontroluj chýbajúce grafické podklady a nepoužité súbory v `public/cards/` pre projekt Garáž strojov a navrhni / vykonaj ich čisté zosúladenie s kódom:',
    prepare_phase_2b:
      'Priprav a implementuj Fázu 2B (zobrazenie trofejných pečatí a Staveniska / stavieb v akvarelovom UI) pre nasledujúce položky projektu Garáž strojov:',
    update_existing_cards:
      'Aktualizuj definície nasledujúcich existujúcich kariet/stavieb v kóde projektu Garáž strojov (`src/cards.js` / `src/buildings.js`):',
  };

  const intro = actionHeaders[actionType] || actionHeaders.add_drafts_to_code;
  const lines = [intro, ''];

  if (list.length === 0) {
    lines.push('- (Neboli vybrané žiadne konkrétne karty — spracuj celý aktuálny katalóg v `src/cards.js` a `src/buildings.js`.)');
  } else {
    list.forEach((item, idx) => {
      const kindLabel =
        item.kind === 'crew'
          ? 'Čata'
          : item.kind === 'trophy'
          ? 'Trofej'
          : item.kind === 'building'
          ? 'Stavba'
          : `Návrh (${item.draftKind || 'crew'})`;
      const diskStatus = item.artExists
        ? `Obrázok OK (${item.artFileInfo?.sizeKb || '?'} KB)`
        : `Chýba obrázok (${item.expectedArtPath})`;

      lines.push(`${idx + 1}. **${item.name}** (\`${item.id}\`, typ: ${kindLabel}, vzácnosť: \`${item.rarity || 'bronze'}\`)`);
      lines.push(`   - Stav: ${item.inCode ? 'V kóde' : 'Návrh'} | ${diskStatus}`);
      if (item.expectedArtPath) {
        lines.push(`   - Cesta grafiky: \`public${item.expectedArtPath}\``);
      }
      if (item.description) {
        lines.push(`   - Popis: ${item.description}`);
      }
      if (Array.isArray(item.slots) && item.slots.length > 0) {
        const slotDesc = item.slots
          .map(
            (s) =>
              `${s.label} [${(s.subcategoryIds || []).join(', ') || 'bez kategórie'}] → \`${
                s.medallionPath || 'chýba'
              }\` (${s.medallionExists ? 'OK' : 'CHÝBA'})`
          )
          .join('; ');
        lines.push(`   - Sloty: ${slotDesc}`);
      }
      if (Array.isArray(item.missingMedallions) && item.missingMedallions.length > 0) {
        lines.push(`   - Chýbajúce medailóny: ${item.missingMedallions.join(', ')}`);
      }
      if (item.shortScene) {
        lines.push(`   - Scéna (Google Flow): ${item.shortScene}`);
      }
    });
  }

  if (actionType === 'audit_missing_assets' && orphanFiles.length > 0) {
    lines.push('');
    lines.push('**Nepoužité súbory na disku (`public/cards/`):**');
    for (const file of orphanFiles) {
      lines.push(`- \`public${file.path}\` (${file.sizeKb} KB)`);
    }
  }

  lines.push('');
  lines.push('**Povinné pravidlá projektu (NIKDY neporušiť):**');
  lines.push('- Nijako neupravuj `api/identify.js` (zachovaj zákaz `firebase-admin`, iba REST API + `jose`, pri `gemini-4-neon` povinne `thinkingConfig: { thinkingLevel: \'low\' }` a `maxOutputTokens >= 4096`).');
  lines.push('- Zachovaj všetky texty v UI v slovenčine a model unikátnych kariet čiat (max. 1× na `cardId`, striktné zamykanie strojov 1:1).');
  lines.push('- Doplň/aktualizuj unit testy v `tests/garage.test.js`, spusti `npm test` a `npm run build` a oprav prípadné chyby.');

  return lines.join('\n');
}

export function readCardsStudioStorage(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    const raw = storage?.getItem?.(CARDS_STUDIO_STORAGE_KEY);
    if (!raw) {
      return { version: 1, customDrafts: [], promptOverrides: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      customDrafts: Array.isArray(parsed?.customDrafts) ? parsed.customDrafts : [],
      promptOverrides:
        parsed?.promptOverrides && typeof parsed.promptOverrides === 'object'
          ? parsed.promptOverrides
          : {},
    };
  } catch {
    return { version: 1, customDrafts: [], promptOverrides: {} };
  }
}

export function writeCardsStudioStorage(
  data,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const payload = {
    version: 1,
    customDrafts: Array.isArray(data?.customDrafts) ? data.customDrafts : [],
    promptOverrides:
      data?.promptOverrides && typeof data.promptOverrides === 'object'
        ? data.promptOverrides
        : {},
    updatedAt: Date.now(),
  };
  try {
    storage?.setItem?.(CARDS_STUDIO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Non-fatal in private browsing / storage quota errors
  }
  return payload;
}

export function exportStudioDataJson(data = {}) {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      customDrafts: Array.isArray(data.customDrafts) ? data.customDrafts : [],
      promptOverrides:
        data.promptOverrides && typeof data.promptOverrides === 'object'
          ? data.promptOverrides
          : {},
    },
    null,
    2
  );
}

export function parseStudioImportJson(rawText, categories = []) {
  try {
    const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Neplatný formát JSON (očakáva sa objekt).' };
    }
    const customDrafts = Array.isArray(parsed.customDrafts)
      ? parsed.customDrafts.map((d) => normalizeCustomDraft(d, categories)).filter(Boolean)
      : [];
    const promptOverrides = {};
    if (parsed.promptOverrides && typeof parsed.promptOverrides === 'object') {
      for (const [key, val] of Object.entries(parsed.promptOverrides)) {
        if (!key || !val || typeof val !== 'object') continue;
        promptOverrides[key] = {
          ...(typeof val.shortScene === 'string' ? { shortScene: val.shortScene } : {}),
          ...(typeof val.fullPrompt === 'string' ? { fullPrompt: val.fullPrompt } : {}),
        };
      }
    }
    return {
      ok: true,
      data: {
        version: 1,
        customDrafts,
        promptOverrides,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: `Nepodarilo sa načítať JSON: ${err?.message || 'neplatná syntax'}`,
    };
  }
}

export function exportStudioItemsMarkdown({ items = [], orphanFiles = [], summary = {} } = {}) {
  const lines = [
    '# Štúdio kariet a promptov – Garáž strojov',
    '',
    `- **Karty v kóde:** ${summary.totalInCode ?? 0}`,
    `- **Hotová grafika na disku:** ${summary.readyCount ?? 0} / ${summary.totalInCode ?? 0}`,
    `- **Chýbajúce obrázky:** ${summary.missingArtCount ?? 0}`,
    `- **Chýbajúce medailóny:** ${summary.missingMedallionsCount ?? 0}`,
    `- **Vlastné návrhy:** ${summary.totalDrafts ?? 0}`,
    `- **Nepoužité súbory v \`public/cards/\`:** ${orphanFiles.length}`,
    '',
  ];

  if (orphanFiles.length > 0) {
    lines.push('## Nepoužité súbory na disku');
    for (const file of orphanFiles) {
      lines.push(`- \`public${file.path}\` (${file.sizeKb} KB)`);
    }
    lines.push('');
  }

  lines.push('## Prehľad kariet a promptov');
  lines.push('');

  for (const item of items) {
    const statusLabel = item.artExists
      ? `Obrázok OK (${item.artFileInfo?.sizeKb || '?'} KB)`
      : 'Chýba súbor';
    lines.push(`### ${item.emoji || '🃏'} ${item.name} (\`${item.id}\`)`);
    lines.push(
      `- **Typ:** ${item.kind} | **Stav:** ${item.inCode ? 'V kóde' : 'Návrh'} | **Grafika:** ${statusLabel}`
    );
    lines.push(`- **Cesta:** \`public${item.expectedArtPath}\``);
    if (item.missingMedallions?.length > 0) {
      lines.push(`- **Chýbajúce medailóny:** ${item.missingMedallions.join(', ')}`);
    }
    lines.push(`- **Krátka scéna (Google Flow):** ${item.shortScene || '—'}`);
    lines.push(`- **Plný prompt (Nano Banana 3):** ${item.fullPrompt || '—'}`);
    lines.push('');
  }

  return lines.join('\n');
}
