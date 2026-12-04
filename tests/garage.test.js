import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CATEGORY_GROUPS,
  TOYS_GROUP,
  PARKING_GROUP,
  ALL_SUBCATEGORY_NAMES,
  getSubcategoryMeta,
  normalizeTaxonomyPair,
  normalizeMachineRecord,
  getRankTitleForCategory,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  getMachineEntries,
  findMatchingExistingMachine,
  buildMergedMachineRecord,
  removeEntryFromMachine,
  SUBCATEGORY_WORK_STAT_SPEC,
  getWorkStatSpecForCategory,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  formatVisualCluesText,
  normalizeAiDiagnostics,
} from '../src/categories.js';
import {
  AI_IMAGE_MAX_DIM,
  AI_IMAGE_MIN_DIM,
  AI_IMAGE_JPEG_QUALITY,
  FULL_IMAGE_MAX_DIM,
  FULL_IMAGE_JPEG_QUALITY,
  THUMB_IMAGE_MAX_DIM,
  THUMB_IMAGE_JPEG_QUALITY,
} from '../src/exif-gps.js';
import {
  prepareMachineForFirestore,
  uploadMachineMediaToStorage,
  isStorageMarkedUnavailable,
  resetStorageAvailabilityForTests,
  STORAGE_UPLOAD_TIMEOUT_MS,
} from '../src/db.js';
import { ICONS, renderIcon } from '../src/icons.js';
import { evaluateLocalDetections } from '../src/local-detector.js';
import {
  MAX_NICKNAME_LENGTH,
  sanitizeNickname,
  isToyRecord,
  getTopCategoryRankTitle,
  computeTaxonomyCounts,
  formatParkedCountLabel,
  buildSwatchStyleObj,
  dataUrlToBlob,
} from '../src/utils/garageHelpers.js';
import {
  computeDHashFromGrayscale,
  computeDHashFromRgba,
  hammingDistance,
  findDuplicateMachineByHash,
  DUPLICATE_DHASH_THRESHOLD,
} from '../src/utils/imageHash.js';
import {
  isTestFileUploadFeatureAvailable,
  readAllowFileUploadPreference,
  writeAllowFileUploadPreference,
} from '../src/utils/featureFlags.js';
import identifyHandler, {
  DAILY_LIMIT,
  ESCALATION_CONFIDENCE_THRESHOLD,
  normalizeConfidenceLevel,
  getEscalationReason,
  shouldEscalateToProModel,
} from '../api/identify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('taxonomy has 4 groups and 20 unique subcategories', () => {
  assert.equal(CATEGORY_GROUPS.length, 4);
  assert.equal(ALL_SUBCATEGORY_NAMES.length, 20);
  assert.equal(new Set(ALL_SUBCATEGORY_NAMES).size, 20);
});

test('legacy 1-level categories normalize cleanly to 2-level taxonomy', () => {
  const mixer = normalizeTaxonomyPair('', 'Domiešavače');
  assert.equal(mixer.group, 'stavba');
  assert.equal(mixer.category, 'Miešačky a betón');

  const crane = normalizeTaxonomyPair('', 'Žeriavy');
  assert.equal(crane.group, 'stavba');
  assert.equal(crane.category, 'Žeriavy a plošiny');

  const dumper = normalizeTaxonomyPair('', 'Nákladiaky');
  assert.equal(dumper.group, 'nakladiaky');
  assert.equal(dumper.category, 'Sklápače');

  const record = normalizeMachineRecord({
    id: 'm-1',
    exactName: 'Tatra Phoenix',
    category: 'Nákladiaky',
  });
  assert.equal(record.group, 'nakladiaky');
  assert.equal(record.category, 'Sklápače');
  assert.equal(record.subcategoryIcon, 'sub-sklapace');
});

test('all group, subcategory, and UI icons exist in ICONS and contain SVG markup', () => {
  const requiredNames = [
    ...CATEGORY_GROUPS.map((g) => g.icon),
    TOYS_GROUP.icon,
    PARKING_GROUP.icon,
    ...CATEGORY_GROUPS.flatMap((g) => g.subcategories.map((s) => s.icon)),
    'ui-hardhat',
    'ui-camera',
    'ui-theme-toggle',
    'ui-settings',
    'ui-back',
    'ui-map-pin',
    'ui-confirm-yes',
    'ui-not-machine',
    'ui-retry-blurry',
    'ui-trash',
    'google',
    'user',
    'eye',
    'eyeOff',
    'flipCamera',
    'saveGallery',
  ];

  for (const name of requiredNames) {
    assert.ok(ICONS[name], `Chýba ikona "${name}" v ICONS`);
    assert.ok(
      renderIcon(name).includes('<svg'),
      `Ikona "${name}" neobsahuje <svg>`
    );
  }
});

test('garageHelpers sanitizeNickname, rank title (ignoring toys), and counts', () => {
  assert.equal(sanitizeNickname('   Jakubko   Veľký   Staviteľ  ').length, MAX_NICKNAME_LENGTH);
  assert.equal(sanitizeNickname('  Kubko  '), 'Kubko');

  const machines = [
    { id: '1', group: 'stavba', category: 'Bagre', createdAt: 1000 },
    { id: '2', group: 'stavba', category: 'Bagre', createdAt: 2000 },
    { id: '3', group: 'pole-les', category: 'Traktory', createdAt: 3000 },
    { id: '4', group: 'stavba', category: 'Bagre', isToyOrModel: true, createdAt: 9000 },
    { id: '5', group: 'pole-les', category: 'Traktory', isToyOrModel: true, createdAt: 9500 },
    { id: '6', group: 'pole-les', category: 'Traktory', isToyOrModel: true, createdAt: 9600 },
  ];

  assert.equal(isToyRecord(machines[0]), false);
  assert.equal(isToyRecord(machines[3]), true);

  // Toys MUST NOT affect rank title — real Bagre (2) beats real Traktory (1)
  assert.equal(getTopCategoryRankTitle(machines), getRankTitleForCategory('Bagre'));
  assert.equal(getTopCategoryRankTitle([machines[3], machines[4]]), null);

  const counts = computeTaxonomyCounts(machines);
  assert.equal(counts.total, 6);
  assert.equal(counts.toysCount, 3);
  assert.equal(counts.byGroup.get('stavba'), 2);
  assert.equal(counts.byGroup.get('pole-les'), 1);
  assert.equal(counts.bySubcategory.get('Bagre'), 2);
  assert.equal(counts.bySubcategory.get('Traktory'), 1);

  assert.equal(formatParkedCountLabel(0), '0 strojov');
  assert.equal(formatParkedCountLabel(1), '1 stroj čaká na preparkovanie');
  assert.equal(formatParkedCountLabel(3), '3 stroje čakajú na preparkovanie');
  assert.equal(formatParkedCountLabel(5), '5 strojov čaká na preparkovanie');

  assert.deepEqual(buildSwatchStyleObj({ colorHex: '#FFB800' }), {
    backgroundColor: '#FFB800',
  });
  assert.ok(
    buildSwatchStyleObj({
      colorHex: '#FFB800',
      colorSecondaryHex: '#111111',
    }).background.includes('linear-gradient')
  );
});

test('local detector prioritizes screen_or_picture even when truck is inside frame', () => {
  const tvWithTruck = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'tv', score: 0.55 }],
        boundingBox: { width: 500, height: 350 },
      },
      {
        categories: [{ categoryName: 'truck', score: 0.92 }],
        boundingBox: { width: 220, height: 150 },
      },
    ],
    640,
    480
  );
  assert.equal(tvWithTruck.decision, 'reject');
  assert.equal(tvWithTruck.reason, 'screen_or_picture');
  assert.ok(tvWithTruck.retryHint.length > 10);

  const bookWithExcavator = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'book', score: 0.48 }],
        boundingBox: { width: 400, height: 400 },
      },
      {
        categories: [{ categoryName: 'truck', score: 0.85 }],
        boundingBox: { width: 180, height: 120 },
      },
    ],
    640,
    480
  );
  assert.equal(bookWithExcavator.decision, 'reject');
  assert.equal(bookWithExcavator.reason, 'screen_or_picture');
});

test('local detector privacy, non-machine, and valid machine rules', () => {
  const personOnly = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'person', score: 0.78 }],
        boundingBox: { width: 150, height: 220 },
      },
    ],
    640,
    480
  );
  assert.equal(personOnly.decision, 'reject');
  assert.equal(personOnly.reason, 'person');

  // Dominant person (> 40% of image) next to truck -> reject
  const dominantPersonWithTruck = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'person', score: 0.82 }],
        boundingBox: { width: 450, height: 350 },
      },
      {
        categories: [{ categoryName: 'truck', score: 0.85 }],
        boundingBox: { width: 200, height: 150 },
      },
    ],
    640,
    480
  );
  assert.equal(dominantPersonWithTruck.decision, 'reject');
  assert.equal(dominantPersonWithTruck.reason, 'person');

  // Small operator/bystander (<= 40%) next to truck -> pass to Gemini
  const bystanderWithTruck = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'person', score: 0.72 }],
        boundingBox: { width: 80, height: 180 },
      },
      {
        categories: [{ categoryName: 'truck', score: 0.89 }],
        boundingBox: { width: 320, height: 240 },
      },
    ],
    640,
    480
  );
  assert.equal(bystanderWithTruck.decision, 'pass');

  const dogOnly = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'dog', score: 0.85 }],
        boundingBox: { width: 200, height: 200 },
      },
    ],
    640,
    480
  );
  assert.equal(dogOnly.decision, 'reject');
  assert.equal(dogOnly.reason, 'not_a_machine');

  const cleanTruck = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'truck', score: 0.88 }],
        boundingBox: { width: 420, height: 280 },
      },
    ],
    640,
    480
  );
  assert.equal(cleanTruck.decision, 'pass');
});

test('Gemini and API response schemas include screen_or_picture and have zero empty enum entries', () => {
  for (const relPath of ['src/gemini.js', 'api/identify.js']) {
    const content = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    assert.ok(
      content.includes("'screen_or_picture'"),
      `${relPath} musí obsahovať status 'screen_or_picture'`
    );
    // Ensure no empty string literal exists inside enum: [...] definitions
    const enumMatches = content.match(/enum:\s*\[[^\]]*\]/g) || [];
    assert.ok(enumMatches.length > 0, `${relPath} musí obsahovať enum definície`);
    for (const block of enumMatches) {
      assert.equal(
        /['"]\s*['"]/.test(block),
        false,
        `${relPath} obsahuje prázdnu položku v enum: ${block}`
      );
    }
  }
});

test('getSubcategoryMeta resolves fallback cleanly for unknown values', () => {
  const fallback = getSubcategoryMeta('neznama-kategoria-xyz');
  assert.equal(fallback.groupId, 'stavba');
  assert.equal(fallback.name, 'Špeciálne stroje');
});

test('fixTraktorBagerSpelling corrects traktorbagor variants and preserves brand+model names', () => {
  assert.equal(fixTraktorBagerSpelling('Traktorbagor'), 'Traktor bager');
  assert.equal(fixTraktorBagerSpelling('žltý traktorbagor na stavbe'), 'žltý traktor bager na stavbe');
  assert.equal(fixTraktorBagerSpelling('s traktorbagrom a traktorbagra'), 's traktor bagrom a traktor bagra');
  assert.equal(fixTraktorBagerSpelling('JCB 3CX'), 'JCB 3CX');
  assert.equal(fixTraktorBagerSpelling('Caterpillar 320 Next Gen'), 'Caterpillar 320 Next Gen');

  const normalized = normalizeMachineRecord({
    id: 'm-tb-1',
    exactName: 'Traktorbagor',
    shortDescription: 'Silný traktorbagor s lyžicou.',
  });
  assert.equal(normalized.exactName, 'Traktor bager');
  assert.equal(normalized.shortDescription, 'Silný traktor bager s lyžicou.');
  assert.equal(normalized.group, 'stavba');
  assert.equal(normalized.category, 'Bagre');
});

test('stripMachineTypePrefixFromName enforces Brand + Model only when brand is present', () => {
  assert.equal(stripMachineTypePrefixFromName('Traktor bager JCB 4CX'), 'JCB 4CX');
  assert.equal(stripMachineTypePrefixFromName('Traktorbagor JCB 3CX'), 'JCB 3CX');
  assert.equal(stripMachineTypePrefixFromName('Pásové rýpadlo Komatsu PC138US'), 'Komatsu PC138US');
  assert.equal(stripMachineTypePrefixFromName('Pásový minibager Wacker Neuson'), 'Wacker Neuson');
  assert.equal(stripMachineTypePrefixFromName('Nákladné auto Tatra 815'), 'Tatra 815');
  assert.equal(stripMachineTypePrefixFromName('Žltý stavebný bager Caterpillar 320'), 'Caterpillar 320');
  assert.equal(stripMachineTypePrefixFromName('Loxam'), 'Loxam');
  assert.equal(stripMachineTypePrefixFromName('Wacker Neuson'), 'Wacker Neuson');
  // Standalone generic type without brand stays untouched
  assert.equal(stripMachineTypePrefixFromName('Traktor bager'), 'Traktor bager');
  assert.equal(stripMachineTypePrefixFromName('Pásové rýpadlo'), 'Pásové rýpadlo');
  assert.equal(stripMachineTypePrefixFromName('Traktor bager na stavbe'), 'Traktor bager na stavbe');
});

test('duplicate machine matching, newest-first merging, legacy hydration, and per-entry removal', () => {
  const legacy = {
    id: 'm-jcb-1',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    photo: 'data:image/jpeg;base64,OLD',
    location: 'Poprad',
    lat: 49.055,
    lng: 20.298,
    gpsSource: 'GPS',
    createdAt: 1000,
  };

  // Legacy 1-photo record synthesizes 1-element entries array
  const legacyEntries = getMachineEntries(legacy);
  assert.equal(legacyEntries.length, 1);
  assert.equal(legacyEntries[0].photo, 'data:image/jpeg;base64,OLD');
  assert.equal(legacyEntries[0].location, 'Poprad');

  // Case/whitespace-insensitive match on same group+category+real/toy mode
  const matched = findMatchingExistingMachine([legacy], {
    exactName: '  jcb   4cx ',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
  });
  assert.equal(matched?.id, 'm-jcb-1');

  // Toy must NEVER merge with real machine
  const toyMismatch = findMatchingExistingMachine([legacy], {
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: true,
  });
  assert.equal(toyMismatch, null);

  // Merge puts newest photo + location at index 0 as cover while keeping old entry at index 1
  const merged = buildMergedMachineRecord(legacy, {
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    photo: 'data:image/jpeg;base64,NEW',
    location: 'Kežmarok',
    lat: 49.135,
    lng: 20.433,
    gpsSource: 'GPS telefónu',
    createdAt: 2000,
  });
  assert.equal(merged.id, 'm-jcb-1');
  assert.equal(merged.entries.length, 2);
  assert.equal(merged.photo, 'data:image/jpeg;base64,NEW');
  assert.equal(merged.location, 'Kežmarok');
  assert.equal(merged.entries[0].location, 'Kežmarok');
  assert.equal(merged.entries[1].location, 'Poprad');

  // Firestore deduplicated payload (entries[0] omits photo) hydrates cleanly
  const hydrated = normalizeMachineRecord({
    ...merged,
    entries: merged.entries.map((e, i) => (i === 0 ? { ...e, photo: undefined } : e)),
  });
  assert.equal(hydrated.entries[0].photo, 'data:image/jpeg;base64,NEW');
  assert.equal(hydrated.entries[1].photo, 'data:image/jpeg;base64,OLD');

  // Removing cover photo (index 0) promotes previous entry to cover & updates top-level location
  const afterRemoveCover = removeEntryFromMachine(merged, 0);
  assert.equal(afterRemoveCover.entries.length, 1);
  assert.equal(afterRemoveCover.photo, 'data:image/jpeg;base64,OLD');
  assert.equal(afterRemoveCover.location, 'Poprad');

  // Removing last photo returns null (signals whole machine deletion)
  assert.equal(removeEntryFromMachine(afterRemoveCover, 0), null);
});

test('temporary test file-upload feature flag defaults ON, toggles via storage, and respects master env kill switch', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  // Default state during test phase: feature available & enabled
  assert.equal(isTestFileUploadFeatureAvailable({}), true);
  assert.equal(readAllowFileUploadPreference(mockStorage, {}), true);

  // User turns toggle OFF in Settings -> persisted as false
  assert.equal(writeAllowFileUploadPreference(false, mockStorage), false);
  assert.equal(readAllowFileUploadPreference(mockStorage, {}), false);

  // User turns toggle back ON in Settings -> persisted as true
  assert.equal(writeAllowFileUploadPreference(true, mockStorage), true);
  assert.equal(readAllowFileUploadPreference(mockStorage, {}), true);

  // Master kill switch via env (VITE_ALLOW_FILE_UPLOAD=false) disables feature regardless of storage
  assert.equal(
    isTestFileUploadFeatureAvailable({ VITE_ALLOW_FILE_UPLOAD: 'false' }),
    false
  );
  assert.equal(
    readAllowFileUploadPreference(mockStorage, { VITE_ALLOW_FILE_UPLOAD: 'false' }),
    false
  );
});

test('3 comparative machine stats cover all 20 subcategories, clamp stars 1-5, exclude toys, and exist in AI schemas', () => {
  for (const subName of ALL_SUBCATEGORY_NAMES) {
    assert.ok(
      SUBCATEGORY_WORK_STAT_SPEC[subName]?.label,
      `Missing work stat spec for subcategory: ${subName}`
    );
    assert.ok(
      getWorkStatSpecForCategory(subName)?.shortLabel,
      `Missing shortLabel for subcategory: ${subName}`
    );
  }

  const normalized = normalizeMachineStats(
    [
      { label: 'Výkon motora', value: '110 HP', stars: 3 },
      { label: 'Hmotnosť', value: '8,5 t', stars: 9 },
      { label: 'Objem lyžice', value: '0,3 m³', stars: 0 },
    ],
    { isToy: false, category: 'Bagre' }
  );
  assert.equal(normalized.length, 3);
  assert.deepEqual(
    normalized.map((s) => [s.key, s.label, s.value, s.stars]),
    [
      ['power', 'Výkon motora', '110 HP', 3],
      ['weight', 'Hmotnosť', '8,5 t', 5],
      ['work', 'Objem lyžice', '0,3 m³', 1],
    ]
  );

  // Toys and legacy records without stats produce empty array
  assert.deepEqual(
    normalizeMachineStats(normalized, { isToy: true, category: 'Bagre' }),
    []
  );
  assert.deepEqual(
    normalizeMachineStats(undefined, { isToy: false, category: 'Bagre' }),
    []
  );

  // normalizeMachineRecord keeps stats on real machines and strips them on toys
  const realRec = normalizeMachineRecord({
    id: 'm-stat-1',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    photo: 'data:image/jpeg;base64,A',
    stats: normalized,
  });
  assert.equal(realRec.stats?.length, 3);

  const toyRec = normalizeMachineRecord({
    id: 'm-stat-toy',
    exactName: 'Bruder JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: true,
    photo: 'data:image/jpeg;base64,B',
    stats: normalized,
  });
  assert.equal(toyRec.stats, undefined);

  // Both API and client Gemini schemas include stats
  const apiSrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  const geminiSrc = fs.readFileSync(path.join(rootDir, 'src/gemini.js'), 'utf8');
  assert.ok(apiSrc.includes('stats: {') && apiSrc.includes('Objem lyžice'));
  assert.ok(geminiSrc.includes('stats: {') && geminiSrc.includes('Objem lyžice'));
});

test('AI image payload resolution (1600px @ 0.85), temperature 0.15, forced visualClues->brand->model->name order, Shape-over-Color rule, and edge-case guards', () => {
  assert.equal(AI_IMAGE_MAX_DIM, 1600);
  assert.ok(AI_IMAGE_MIN_DIM >= 1280);
  assert.equal(AI_IMAGE_JPEG_QUALITY, 0.85);

  // 1. Traktor bager (JCB 4CX / CAT 428) misclassified as Traktory or Nakladače -> Bagre
  const jcbGuarded = applyEdgeCaseMachineGuards({
    group: 'pole-les',
    category: 'Traktory',
    exactName: 'JCB 4CX',
    shortDescription: 'Traktor bager s prednou lopatou a zadným podkopovým ramenom.',
    isToyOrModel: false,
  });
  assert.equal(jcbGuarded.group, 'stavba');
  assert.equal(jcbGuarded.category, 'Bagre');
  assert.equal(jcbGuarded.isToyOrModel, false);

  const catGuarded = applyEdgeCaseMachineGuards({
    group: 'stavba',
    category: 'Nakladače',
    exactName: 'CAT 428',
    visualClues: {
      chassisAndWorkPart: 'Kolesový podvozok, predná nakladacia lopata a zadné podkopové rameno',
    },
    isToyOrModel: false,
  });
  assert.equal(catGuarded.group, 'stavba');
  assert.equal(catGuarded.category, 'Bagre');

  // 2. Trucks classified by superstructure
  const mixer = applyEdgeCaseMachineGuards({
    group: 'nakladiaky',
    category: 'Sklápače',
    exactName: 'Mercedes Arocs',
    visualClues: { chassisAndWorkPart: 'Podvozok nákladiaku s veľkým miešacím bubnom na betón' },
  });
  assert.equal(mixer.group, 'stavba');
  assert.equal(mixer.category, 'Miešačky a betón');

  const cistern = applyEdgeCaseMachineGuards({
    group: 'nakladiaky',
    category: 'Kamióny a valníky',
    exactName: 'Volvo FH',
    visualClues: { chassisAndWorkPart: 'Nákladné auto s nerezovou valcovou cisternou' },
  });
  assert.equal(cistern.category, 'Cisterny');

  const garbage = applyEdgeCaseMachineGuards({
    group: 'nakladiaky',
    category: 'Sklápače',
    exactName: 'MAN TGS',
    visualClues: { chassisAndWorkPart: 'Podvozok s lisovacou nadstavbou na odpad' },
  });
  assert.equal(garbage.group, 'mesto-zima');
  assert.equal(garbage.category, 'Smetiari');

  const snowPlow = applyEdgeCaseMachineGuards({
    group: 'nakladiaky',
    category: 'Sklápače',
    exactName: 'Tatra Phoenix',
    visualClues: { chassisAndWorkPart: 'Nákladiak s prednou snežnou radlicou a posýpačom' },
  });
  assert.equal(snowPlow.group, 'mesto-zima');
  assert.equal(snowPlow.category, 'Snežné pluhy a sypače');

  // 3. Realistic Bruder toy -> always isToyOrModel = true
  const bruderToy = applyEdgeCaseMachineGuards({
    group: 'stavba',
    category: 'Bagre',
    exactName: 'Bruder JCB 4CX',
    visualClues: {
      markingsAndLogos: 'Bruder, JCB 4CX',
      environmentAndScale: 'Plastový model na koberci vedľa detskej ruky',
    },
    isToyOrModel: false,
  });
  assert.equal(bruderToy.isToyOrModel, true);

  // 4. Both api/identify.js and src/gemini.js enforce visualClues -> brand -> model -> name order,
  // Shape-over-Color rental rule, JSON mode, temperature 0.15, and no firebase-admin
  const apiSrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  const geminiSrc = fs.readFileSync(path.join(rootDir, 'src/gemini.js'), 'utf8');
  for (const [label, src] of [
    ['api/identify.js', apiSrc],
    ['src/gemini.js', geminiSrc],
  ]) {
    const schemaStart = src.indexOf('RESPONSE_SCHEMA = {');
    assert.ok(schemaStart > 0, `Missing RESPONSE_SCHEMA in ${label}`);
    const schemaSlice = src.slice(schemaStart, schemaStart + 3500);
    const idxVisual = schemaSlice.indexOf('visualClues:');
    const idxBrand = schemaSlice.indexOf('brand:');
    const idxModel = schemaSlice.indexOf('model:');
    const idxName = schemaSlice.indexOf('name:');
    assert.ok(
      idxVisual > 0 && idxVisual < idxBrand && idxBrand < idxModel && idxModel < idxName,
      `Expected visualClues -> brand -> model -> name ordering in ${label}`
    );
    assert.ok(src.includes('temperature: 0.15'), `Missing temperature 0.15 in ${label}`);
    assert.ok(src.includes("responseMimeType: 'application/json'"), `Missing JSON mimeType in ${label}`);
    assert.ok(
      src.includes('Loxam') && src.includes('Boels') && src.includes('Ramirent'),
      `Missing Shape-over-Color rental company rule in ${label}`
    );
    assert.ok(
      src.includes("enum: ['high', 'medium', 'low']"),
      `Missing confidence enum ['high', 'medium', 'low'] in ${label}`
    );
  }
  assert.ok(!apiSrc.includes('firebase-admin'));
});

test('shouldEscalateToProModel triggers on low confidence or missing/rental brand-model, and never on non-machines', () => {
  assert.equal(normalizeConfidenceLevel('high'), 'high');
  assert.equal(normalizeConfidenceLevel('LOW'), 'low');
  assert.equal(normalizeConfidenceLevel(0.2), 'low');
  assert.equal(normalizeConfidenceLevel(0.9), 'high');

  // High confidence + concrete OEM brand & model -> NO escalation
  // High confidence (>= 0.85) with clean factory visualClues and concrete brand+model -> do NOT escalate
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 'high',
      brand: 'JCB',
      model: '4CX',
      name: 'JCB 4CX',
      visualClues: {
        markingsAndLogos: 'JCB 4CX na ramene',
        colorSchemeAndDesign: 'Žltá kabína JCB',
      },
    }),
    false
  );
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 0.88,
      brand: 'JCB',
      model: '4CX',
      name: 'JCB 4CX',
    }),
    false
  );

  // Confidence < 0.85 (numeric 0.84 or "medium" or "low") -> ESCALATE
  assert.equal(ESCALATION_CONFIDENCE_THRESHOLD, 0.85);
  assert.equal(DAILY_LIMIT, 100);
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 0.84,
      brand: 'Kubota',
      model: 'KX019',
      name: 'Kubota KX019',
    }),
    true
  );
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 'medium',
      brand: 'Kubota',
      model: 'KX019',
      name: 'Kubota KX019',
    }),
    true
  );
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 'low',
      brand: 'Kubota',
      model: 'KX019',
      name: 'Kubota KX019',
    }),
    true
  );

  // Ambiguity clues in visualClues / description even with high confidence -> ESCALATE
  for (const clue of ['rental', 'repainted', 'weathered', 'toy', 'uncertain', 'generic']) {
    const reason = getEscalationReason({
      status: 'ok',
      isMachine: true,
      confidence: 'high',
      brand: 'Takeuchi',
      model: 'TB216',
      name: 'Takeuchi TB216',
      visualClues: {
        markingsAndLogos: `Machine appears ${clue} with faded decal`,
      },
    });
    assert.ok(reason.startsWith('ambiguity:'), `Expected ambiguity escalation for "${clue}", got "${reason}"`);
  }

  // Toy record -> ESCALATE to verify replica / toy vs real
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      isToyOrModel: true,
      confidence: 'high',
      brand: 'Bruder',
      model: 'JCB 3CX',
      name: 'JCB 3CX',
    }),
    true
  );

  // Missing concrete brand/model (generic name only) -> ESCALATE
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 'high',
      brand: '',
      model: '',
      name: 'Pásový minibager',
    }),
    true
  );

  // Rental brand only -> ESCALATE
  assert.equal(
    shouldEscalateToProModel({
      status: 'ok',
      isMachine: true,
      confidence: 'high',
      brand: 'Loxam',
      model: '',
      name: 'Loxam',
    }),
    true
  );

  // Non-machine / blurry -> NEVER escalate
  assert.equal(
    shouldEscalateToProModel({
      status: 'not_a_machine',
      isMachine: false,
      confidence: 'low',
    }),
    false
  );
  assert.equal(
    shouldEscalateToProModel({
      status: 'blurry',
      isMachine: false,
      confidence: 'low',
    }),
    false
  );
});

test('api/identify.js uses gemini-3.8-flash primary, escalates via gemini-4-hydrogen -> gemini-4-argon cascade, falls back safely, and enforces Tier 1 limit 100', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-key-1234567890';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader: (k, v) => {
        out.headers[k] = v;
      },
      status(code) {
        out.statusCode = code;
        return this;
      },
      json(payload) {
        out.body = payload;
        return this;
      },
      end() {
        return this;
      },
    };
  };

  const makeReq = () => ({
    method: 'POST',
    headers: { authorization: 'Bearer fake-firebase-id-token' },
    body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
  });

  const flashLowJson = {
    visualClues: {
      markingsAndLogos: 'Loxam logo na červenom stroji',
      colorSchemeAndDesign: 'Červený prelakovaný minibager',
      chassisAndWorkPart: 'Gumové pásy a podkopové rameno',
      environmentAndScale: 'Vonku na stavbe',
    },
    brand: '',
    model: '',
    name: 'Pásový minibager',
    exactName: 'Pásový minibager',
    status: 'ok',
    confidence: 'low',
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    detectedObjectLabel: 'minibager',
    categoryEmoji: '🚜',
    colorName: 'Červená',
    colorHex: '#DC2626',
    shortDescription: 'Pásový minibager na stavbe.',
    detailedDescription: 'Kompaktný pásový minibager.',
    chassis: 'Gumové pásy',
    weight: '2 t',
    capacityOrReach: '0,06 m³',
    stats: [
      { label: 'Výkon motora', value: '16 HP', stars: 1 },
      { label: 'Hmotnosť', value: '1,8 t', stars: 1 },
      { label: 'Objem lyžice', value: '0,05 m³', stars: 1 },
    ],
  };

  const cleanHighJson = {
    ...flashLowJson,
    visualClues: {
      markingsAndLogos: 'Takeuchi TB216 čitateľne na ramene',
      colorSchemeAndDesign: 'Fabrická sivo-červená kabína Takeuchi',
      chassisAndWorkPart: 'Gumové pásy a podkopové rameno',
      environmentAndScale: 'Vonku na stavbe',
    },
    brand: 'Takeuchi',
    model: 'TB216',
    name: 'Takeuchi TB216',
    exactName: 'Takeuchi TB216',
    confidence: 'high',
  };

  try {
    // Case A: gemini-3.8-flash returns confidence="low" -> escalates to gemini-4-hydrogen with temperature 0.15
    const calledModelsA = [];
    const seenTempsA = [];
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsA.push('gemini-3.8-flash');
        seenTempsA.push(JSON.parse(init.body).generationConfig.temperature);
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(flashLowJson) }] } }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-4-hydrogen:generateContent')) {
        calledModelsA.push('gemini-4-hydrogen');
        seenTempsA.push(JSON.parse(init.body).generationConfig.temperature);
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(cleanHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resA = makeRes();
    await identifyHandler(makeReq(), resA);
    assert.equal(resA.out.statusCode, 200);
    assert.deepEqual(calledModelsA, ['gemini-3.8-flash', 'gemini-4-hydrogen']);
    assert.deepEqual(seenTempsA, [0.15, 0.15]);
    assert.equal(resA.out.body.modelUsed, 'gemini-4-hydrogen');
    assert.equal(resA.out.body.usedModel, 'gemini-4-hydrogen');
    assert.equal(resA.out.body.escalated, true);
    assert.equal(resA.out.body.limit, 100);
    assert.equal(resA.out.body.confidence, 'high');
    assert.match(resA.out.body.visualClues, /Nápisy a logá: Takeuchi TB216/);
    assert.equal(resA.out.body.result.exactName, 'Takeuchi TB216');

    // Case B: gemini-4-hydrogen fails (HTTP 503) -> automatically cascades to backup gemini-4-argon and succeeds!
    const calledModelsB = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsB.push('gemini-3.8-flash');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(flashLowJson) }] } }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-4-hydrogen:generateContent')) {
        calledModelsB.push('gemini-4-hydrogen');
        return new Response(JSON.stringify({ error: { message: 'Overloaded' } }), {
          status: 503,
        });
      }
      if (u.includes('gemini-4-argon:generateContent')) {
        calledModelsB.push('gemini-4-argon');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(cleanHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resB = makeRes();
    await identifyHandler(makeReq(), resB);
    assert.equal(resB.out.statusCode, 200);
    assert.deepEqual(calledModelsB, [
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
      'gemini-4-argon',
    ]);
    assert.equal(resB.out.body.modelUsed, 'gemini-4-argon');
    assert.equal(resB.out.body.escalated, true);
    assert.equal(resB.out.body.result.exactName, 'Takeuchi TB216');

    // Case B2: BOTH gemini-4-hydrogen and gemini-4-argon fail (HTTP 503) -> safely falls back to original gemini-3.8-flash result
    const calledModelsB2 = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsB2.push('gemini-3.8-flash');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(flashLowJson) }] } }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-4-hydrogen:generateContent')) {
        calledModelsB2.push('gemini-4-hydrogen');
        return new Response(JSON.stringify({ error: { message: 'Overloaded' } }), {
          status: 503,
        });
      }
      if (u.includes('gemini-4-argon:generateContent')) {
        calledModelsB2.push('gemini-4-argon');
        return new Response(JSON.stringify({ error: { message: 'Overloaded' } }), {
          status: 503,
        });
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resB2 = makeRes();
    await identifyHandler(makeReq(), resB2);
    assert.equal(resB2.out.statusCode, 200);
    assert.deepEqual(calledModelsB2, [
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
      'gemini-4-argon',
    ]);
    assert.equal(resB2.out.body.modelUsed, 'gemini-3.8-flash');
    assert.equal(resB2.out.body.escalated, false);
    assert.equal(resB2.out.body.result.exactName, 'Pásový minibager');
    assert.equal(resB2.out.body.result.confidence, 'low');

    // Case C: gemini-3.8-flash returns high confidence + clean factory clues + concrete brand & model -> NO escalation
    const calledModelsC = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsC.push('gemini-3.8-flash');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(cleanHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Should not escalate when gemini-3.8-flash is confident and unambiguous: ${u}`);
    };

    const resC = makeRes();
    await identifyHandler(makeReq(), resC);
    assert.equal(resC.out.statusCode, 200);
    assert.deepEqual(calledModelsC, ['gemini-3.8-flash']);
    assert.equal(resC.out.body.modelUsed, 'gemini-3.8-flash');
    assert.equal(resC.out.body.usedModel, 'gemini-3.8-flash');
    assert.equal(resC.out.body.escalated, false);
    assert.equal(resC.out.body.confidence, 'high');

    // Case D: gemini-3.8-flash fails with network outage -> falls back to gemini-3.5-flash-lite
    const calledModelsD = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsD.push('gemini-3.8-flash');
        throw new Error('ECONNRESET temporary outage');
      }
      if (u.includes('gemini-3.5-flash-lite:generateContent')) {
        calledModelsD.push('gemini-3.5-flash-lite');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(cleanHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resD = makeRes();
    await identifyHandler(makeReq(), resD);
    assert.equal(resD.out.statusCode, 200);
    assert.equal(calledModelsD.includes('gemini-3.8-flash'), true);
    assert.equal(calledModelsD.at(-1), 'gemini-3.5-flash-lite');
    assert.equal(resD.out.body.modelUsed, 'gemini-3.5-flash-lite');
    assert.equal(resD.out.body.usedModel, 'gemini-3.5-flash-lite');
    assert.equal(resD.out.body.escalated, false);
    assert.ok(Array.isArray(resD.out.body.diagnosticNotes));
    assert.equal(resD.out.body.diagnosticNotes.length > 0, true);

    // Case E: gemini-3.8-flash fails -> falls back to gemini-3.5-flash-lite returning generic "Pásové rýpadlo"
    // -> MUST still escalate to gemini-4-hydrogen and return modelUsed="gemini-4-hydrogen", escalated=true
    const genericExcavatorJson = {
      ...flashLowJson,
      brand: '',
      model: '',
      name: 'Pásové rýpadlo',
      exactName: 'Pásové rýpadlo',
      confidence: 'medium',
    };
    const yanmarHighJson = {
      ...cleanHighJson,
      brand: 'Yanmar',
      model: 'ViO80',
      name: 'Yanmar ViO80',
      exactName: 'Yanmar ViO80',
      confidence: 'high',
    };
    const calledModelsE = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        calledModelsE.push('gemini-3.8-flash');
        return new Response(
          JSON.stringify({ error: { message: 'Quota exceeded for gemini-3.8-flash' } }),
          { status: 429 }
        );
      }
      if (u.includes('gemini-3.5-flash-lite:generateContent')) {
        calledModelsE.push('gemini-3.5-flash-lite');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(genericExcavatorJson) }] } }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-4-hydrogen:generateContent')) {
        calledModelsE.push('gemini-4-hydrogen');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(yanmarHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resE = makeRes();
    await identifyHandler(makeReq(), resE);
    assert.equal(resE.out.statusCode, 200);
    assert.deepEqual(calledModelsE, [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
    ]);
    assert.equal(resE.out.body.modelUsed, 'gemini-4-hydrogen');
    assert.equal(resE.out.body.escalated, true);
    assert.equal(resE.out.body.result.exactName, 'Yanmar ViO80');
    assert.ok(
      resE.out.body.diagnosticNotes.some((n) => n.includes('gemini-3.8-flash'))
    );

    // Case F: gemini-3.8-flash rejects thinkingConfig with HTTP 400 -> retries cleanly on gemini-3.8-flash without falling back
    let flash400Calls = 0;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (u.includes('gemini-3.8-flash:generateContent')) {
        flash400Calls += 1;
        const cfg = JSON.parse(init.body).generationConfig;
        if (cfg.thinkingConfig) {
          return new Response(
            JSON.stringify({ error: { message: 'Unsupported field thinkingConfig' } }),
            { status: 400 }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(cleanHighJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Should not fall back when HTTP 400 retry succeeds: ${u}`);
    };

    const resF = makeRes();
    await identifyHandler(makeReq(), resF);
    assert.equal(resF.out.statusCode, 200);
    assert.equal(flash400Calls, 2);
    assert.equal(resF.out.body.modelUsed, 'gemini-3.8-flash');
    assert.equal(resF.out.body.escalated, false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
    if (prevWebKey === undefined) delete process.env.FIREBASE_WEB_API_KEY;
    else process.env.FIREBASE_WEB_API_KEY = prevWebKey;
    if (prevDelay === undefined) delete process.env.GEMINI_RETRY_DELAY_MS;
    else process.env.GEMINI_RETRY_DELAY_MS = prevDelay;
  }
});

test('formatVisualCluesText and normalizeAiDiagnostics format clues cleanly and preserve per-entry diagnostics on merge', () => {
  const formatted = formatVisualCluesText({
    markingsAndLogos: 'JCB 4CX na ramene',
    colorSchemeAndDesign: 'Žltá kabína s čiernou kapotou',
    chassisAndWorkPart: 'Predná lopata a zadné podkopové rameno',
    environmentAndScale: 'Vonku na stavbe',
  });
  assert.match(formatted, /Nápisy a logá: JCB 4CX na ramene/);
  assert.match(formatted, /Farba a dizajn: Žltá kabína s čiernou kapotou/);

  // Legacy machine without diagnostics returns null cleanly
  assert.equal(normalizeAiDiagnostics({ id: 'm1', exactName: 'JCB 3CX' }), null);

  const first = normalizeMachineRecord({
    id: 'm-diag-1',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,AAA',
    createdAt: 1000,
    aiDiagnostics: {
      modelUsed: 'gemini-3.8-flash',
      escalated: false,
      confidence: 'high',
      visualClues: formatted,
    },
  });
  assert.equal(first.aiDiagnostics.modelUsed, 'gemini-3.8-flash');
  assert.equal(first.aiDiagnostics.escalated, false);
  assert.equal(first.aiDiagnostics.confidence, 'high');

  const merged = buildMergedMachineRecord(first, {
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,BBB',
    createdAt: 2000,
    aiDiagnostics: {
      modelUsed: 'gemini-4-hydrogen',
      escalated: true,
      confidence: 'medium',
      visualClues: 'Nápisy a logá: Boels prelakovaný stroj',
    },
  });
  const entries = getMachineEntries(merged);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].aiDiagnostics.modelUsed, 'gemini-4-hydrogen');
  assert.equal(entries[0].aiDiagnostics.escalated, true);
  assert.equal(entries[0].aiDiagnostics.confidence, 'medium');
  assert.equal(entries[1].aiDiagnostics.modelUsed, 'gemini-3.8-flash');
  assert.equal(entries[1].aiDiagnostics.escalated, false);
});

test('thumbnail and full-image constants match gallery/detail specs', () => {
  assert.equal(FULL_IMAGE_MAX_DIM, 1600);
  assert.equal(FULL_IMAGE_JPEG_QUALITY, 0.85);
  assert.equal(THUMB_IMAGE_MAX_DIM, 400);
  assert.equal(THUMB_IMAGE_JPEG_QUALITY, 0.7);
});

test('imageUrl and thumbUrl are preserved through normalize, merge, remove, and legacy photo fallback', () => {
  // Legacy record with only `photo` (no `imageUrl`, no `thumbUrl`)
  const legacy = normalizeMachineRecord({
    id: 'm-legacy-1',
    exactName: 'CAT 320',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,LEGACY',
    createdAt: 1000,
  });
  assert.equal(legacy.imageUrl, 'data:image/jpeg;base64,LEGACY');
  assert.equal(legacy.photo, 'data:image/jpeg;base64,LEGACY');
  assert.equal(legacy.thumbUrl, undefined);

  // Record with Firebase Storage full imageUrl and thumbUrl
  const cloud = normalizeMachineRecord({
    id: 'm-cloud-1',
    exactName: 'CAT 320',
    group: 'stavba',
    category: 'Bagre',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/photo_0.jpg?alt=media',
    thumbUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/photo_0_thumb.jpg?alt=media',
    createdAt: 2000,
  });
  assert.equal(
    cloud.imageUrl,
    'https://firebasestorage.googleapis.com/v0/b/x/o/photo_0.jpg?alt=media'
  );
  assert.equal(
    cloud.thumbUrl,
    'https://firebasestorage.googleapis.com/v0/b/x/o/photo_0_thumb.jpg?alt=media'
  );
  assert.equal(cloud.photo, cloud.imageUrl);

  // Merge new cloud photo into legacy record -> newest entry becomes cover with thumbUrl
  const merged = buildMergedMachineRecord(legacy, cloud);
  const entries = getMachineEntries(merged);
  assert.equal(entries.length, 2);
  assert.equal(merged.imageUrl, cloud.imageUrl);
  assert.equal(merged.thumbUrl, cloud.thumbUrl);
  assert.equal(entries[0].thumbUrl, cloud.thumbUrl);
  assert.equal(entries[1].imageUrl, 'data:image/jpeg;base64,LEGACY');
  assert.equal(entries[1].thumbUrl, undefined);

  // Removing newest entry falls back cleanly to legacy entry without stale thumbUrl
  const afterRemove = removeEntryFromMachine(merged, 0);
  assert.equal(afterRemove.imageUrl, 'data:image/jpeg;base64,LEGACY');
  assert.equal(afterRemove.thumbUrl, undefined);
});

test('prepareMachineForFirestore persists imageUrl and thumbUrl cleanly for both Storage URLs and inline fallback', () => {
  const cloudDoc = prepareMachineForFirestore(
    {
      id: 'm-fs-cloud',
      exactName: 'Liebherr LTM 1090',
      group: 'stavba',
      category: 'Žeriavy a plošiny',
      imageUrl: 'https://example.com/machines/m1/e1.jpg',
      thumbUrl: 'https://example.com/machines/m1/e1_thumb.jpg',
      createdAt: 3000,
    },
    'uid-123'
  );
  assert.equal(cloudDoc.imageUrl, 'https://example.com/machines/m1/e1.jpg');
  assert.equal(cloudDoc.thumbUrl, 'https://example.com/machines/m1/e1_thumb.jpg');
  assert.equal(cloudDoc.photo, 'https://example.com/machines/m1/e1.jpg');
  assert.equal(cloudDoc.entries[0].imageUrl, 'https://example.com/machines/m1/e1.jpg');
  assert.equal(cloudDoc.entries[0].thumbUrl, 'https://example.com/machines/m1/e1_thumb.jpg');

  // Offline / Storage-fallback record with inline Data URLs does not duplicate Base64 in `photo` or `entries[0]`
  const inlineDoc = prepareMachineForFirestore(
    {
      id: 'm-fs-inline',
      exactName: 'JCB 3CX',
      group: 'stavba',
      category: 'Bagre',
      imageUrl: 'data:image/jpeg;base64,FULLDATA',
      thumbUrl: 'data:image/jpeg;base64,THUMBDATA',
      createdAt: 4000,
    },
    'uid-123'
  );
  assert.equal(inlineDoc.imageUrl, 'data:image/jpeg;base64,FULLDATA');
  assert.equal(inlineDoc.thumbUrl, 'data:image/jpeg;base64,THUMBDATA');
  assert.equal(inlineDoc.photo, undefined);
  assert.equal(inlineDoc.entries[0].imageUrl, undefined);
  assert.equal(inlineDoc.entries[0].thumbUrl, undefined);

  // Reading back the inline Firestore doc restores full imageUrl & thumbUrl cleanly
  const restored = normalizeMachineRecord(inlineDoc);
  assert.equal(restored.imageUrl, 'data:image/jpeg;base64,FULLDATA');
  assert.equal(restored.photo, 'data:image/jpeg;base64,FULLDATA');
  assert.equal(restored.thumbUrl, 'data:image/jpeg;base64,THUMBDATA');
  assert.equal(restored.entries[0].imageUrl, 'data:image/jpeg;base64,FULLDATA');
  assert.equal(restored.entries[0].thumbUrl, 'data:image/jpeg;base64,THUMBDATA');
});

test('MachineCard lazy-loads thumbUrl with fallback and MachineDetailModal loads full imageUrl', () => {
  const cardSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineCard.jsx'),
    'utf8'
  );
  assert.match(cardSrc, /machine\.thumbUrl/);
  assert.match(cardSrc, /machine\.imageUrl/);
  assert.match(cardSrc, /loading="lazy"/);

  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /activeEntry\.imageUrl/);
  assert.match(detailSrc, /machine\.imageUrl/);
  assert.doesNotMatch(detailSrc, /thumbUrl/);
});

test('uploadMachineMediaToStorage enforces short timeout, trips session circuit-breaker on failure, and upgrades URLs on success', async () => {
  assert.equal(STORAGE_UPLOAD_TIMEOUT_MS, 5000);
  resetStorageAvailabilityForTests();
  assert.equal(isStorageMarkedUnavailable(), false);

  const sampleMachine = {
    id: 'm-storage-test',
    exactName: 'CAT 320',
    group: 'stavba',
    category: 'Bagre',
    imageUrl: 'data:image/jpeg;base64,FULLIMG',
    thumbUrl: 'data:image/jpeg;base64,THUMBIMG',
    createdAt: 5000,
  };

  // 1. Hanging upload times out quickly and trips circuit-breaker
  let hangingCalls = 0;
  const timedOut = await uploadMachineMediaToStorage(
    sampleMachine,
    'uid-123',
    null,
    {
      timeoutMs: 30,
      uploadFn: () => {
        hangingCalls += 1;
        return new Promise(() => {});
      },
    }
  );
  assert.ok(hangingCalls >= 1);
  assert.equal(isStorageMarkedUnavailable(), true);
  assert.equal(timedOut.imageUrl, 'data:image/jpeg;base64,FULLIMG');
  assert.equal(timedOut.thumbUrl, 'data:image/jpeg;base64,THUMBIMG');

  // 2. Subsequent call skips Storage immediately without invoking uploadFn
  let skippedCalls = 0;
  const skipped = await uploadMachineMediaToStorage(
    sampleMachine,
    'uid-123',
    null,
    {
      timeoutMs: 30,
      uploadFn: async () => {
        skippedCalls += 1;
        return 'https://should-not-run.example/x.jpg';
      },
    }
  );
  assert.equal(skippedCalls, 0);
  assert.equal(skipped.imageUrl, 'data:image/jpeg;base64,FULLIMG');

  // 3. When Storage is available, uploads both *.jpg and *_thumb.jpg and returns HTTPS URLs
  resetStorageAvailabilityForTests();
  const uploadedPaths = [];
  const upgraded = await uploadMachineMediaToStorage(
    sampleMachine,
    'uid-123',
    null,
    {
      timeoutMs: 1000,
      uploadFn: async (storagePath) => {
        uploadedPaths.push(storagePath);
        return `https://storage.example/${storagePath}`;
      },
    }
  );
  assert.equal(isStorageMarkedUnavailable(), false);
  assert.equal(uploadedPaths.length, 2);
  assert.ok(uploadedPaths.some((p) => p.endsWith('.jpg') && !p.endsWith('_thumb.jpg')));
  assert.ok(uploadedPaths.some((p) => p.endsWith('_thumb.jpg')));
  assert.match(upgraded.imageUrl, /^https:\/\/storage\.example\/users\/uid-123\/machines\/m-storage-test\/.*\.jpg$/);
  assert.match(upgraded.thumbUrl, /^https:\/\/storage\.example\/users\/uid-123\/machines\/m-storage-test\/.*_thumb\.jpg$/);
  resetStorageAvailabilityForTests();
});

test('dataUrlToBlob decodes data URLs synchronously and storage.rules secures user machine paths', () => {
  const blob = dataUrlToBlob('data:image/jpeg;base64,SGVsbG8=');
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'image/jpeg');
  assert.equal(blob.size, 5);
  assert.equal(dataUrlToBlob('https://example.com/a.jpg'), null);

  const rules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
  assert.match(rules, /service firebase\.storage/);
  assert.match(rules, /users\/\{userId\}\/machines\/\{allPaths=\*\*\}/);
  assert.match(rules, /request\.auth != null && request\.auth\.uid == userId/);
});

test('computeDHashFromGrayscale, computeDHashFromRgba, and hammingDistance compute exact 64-bit hashes and bit distances', () => {
  assert.equal(DUPLICATE_DHASH_THRESHOLD, 10);

  // Strictly decreasing row gradient -> every left > right comparison is 1 -> ffffffffffffffff
  const decreasing = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      decreasing.push(250 - x * 25);
    }
  }
  const allOnesHex = computeDHashFromGrayscale(decreasing);
  assert.equal(allOnesHex, 'ffffffffffffffff');

  // Strictly increasing row gradient -> every left > right comparison is 0 -> 0000000000000000
  const increasing = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      increasing.push(10 + x * 25);
    }
  }
  const allZerosHex = computeDHashFromGrayscale(increasing);
  assert.equal(allZerosHex, '0000000000000000');

  // RGBA conversion matches grayscale luminance formula
  const rgba = new Uint8ClampedArray(9 * 8 * 4);
  for (let i = 0; i < 72; i += 1) {
    const val = decreasing[i];
    rgba[i * 4] = val;
    rgba[i * 4 + 1] = val;
    rgba[i * 4 + 2] = val;
    rgba[i * 4 + 3] = 255;
  }
  assert.equal(computeDHashFromRgba(rgba), 'ffffffffffffffff');

  // Exact Hamming distances (hex and 64-bit binary)
  assert.equal(hammingDistance(allOnesHex, allOnesHex), 0);
  assert.equal(hammingDistance(allOnesHex, allZerosHex), 64);
  assert.equal(hammingDistance('0000000000000000', '0000000000000001'), 1);
  assert.equal(hammingDistance('0000000000000000', '000000000000001f'), 5);
  assert.equal(hammingDistance('0000000000000000', '00000000000003ff'), 10);
  assert.equal(hammingDistance('0000000000000000', '00000000000007ff'), 11);
  assert.equal(hammingDistance('0'.repeat(64), '0'.repeat(60) + '1111'), 4);
  assert.equal(hammingDistance('', allOnesHex), 64);
  assert.equal(hammingDistance('not-a-hash', allOnesHex), 64);
});

test('findDuplicateMachineByHash detects near-duplicate angles (<= 10 bits), ignores distinct angles (> 10 bits), and Firestore persists imageHash', () => {
  const machines = [
    normalizeMachineRecord({
      id: 'm-legacy-no-hash',
      exactName: 'Tatra 815',
      group: 'nakladiaky',
      category: 'Sklápače',
      photo: 'data:image/jpeg;base64,OLD',
      createdAt: 1000,
    }),
    normalizeMachineRecord({
      id: 'm-cat-320',
      exactName: 'CAT 320',
      group: 'stavba',
      category: 'Bagre',
      imageUrl: 'https://example.com/cat1.jpg',
      imageHash: '0000000000000000',
      entries: [
        {
          id: 'e-front',
          imageUrl: 'https://example.com/cat1.jpg',
          imageHash: '0000000000000000',
          createdAt: 2000,
        },
        {
          id: 'e-side',
          imageUrl: 'https://example.com/cat2.jpg',
          imageHash: 'ffffffff00000000',
          createdAt: 1500,
        },
      ],
      createdAt: 2000,
    }),
  ];

  // Distance 4 bits against secondary entry -> detected cleanly with entryIndex 1
  const sideMatch = findDuplicateMachineByHash(machines, 'fffffff000000000');
  assert.ok(sideMatch);
  assert.equal(sideMatch.machine.id, 'm-cat-320');
  assert.equal(sideMatch.entryIndex, 1);
  assert.equal(sideMatch.distance, 4);

  // Distance exactly 10 bits against cover entry -> detected
  const thresholdMatch = findDuplicateMachineByHash(machines, '00000000000003ff');
  assert.ok(thresholdMatch);
  assert.equal(thresholdMatch.entryIndex, 0);
  assert.equal(thresholdMatch.distance, 10);

  // Distance 11 bits -> different angle, allowed through to Gemini API
  assert.equal(findDuplicateMachineByHash(machines, '00000000000007ff'), null);

  // Firestore payload persists imageHash at top-level and per entry
  const fsDoc = prepareMachineForFirestore(machines[1], 'uid-123');
  assert.equal(fsDoc.imageHash, '0000000000000000');
  assert.equal(fsDoc.entries[0].imageHash, '0000000000000000');
  assert.equal(fsDoc.entries[1].imageHash, 'ffffffff00000000');

  // Verify duplicate check runs before Gemini API call in App.jsx and dialog exists in AnalyzeModal.jsx
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  const dupCheckIdx = appSrc.indexOf('findDuplicateMachineByHash(');
  const geminiCallIdx = appSrc.indexOf('analyzeMachineWithGemini(', dupCheckIdx);
  assert.ok(dupCheckIdx > 0, 'App.jsx must run findDuplicateMachineByHash');
  assert.ok(
    geminiCallIdx > dupCheckIdx,
    'findDuplicateMachineByHash must run before analyzeMachineWithGemini'
  );

  const modalSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(modalSrc, /Zahodiť novú/);
  assert.match(modalSrc, /Nahradiť pôvodnú/);
});

test('Instant inline #boot-splash in index.html paints on frame 1 with matching manifest colors, fast SW caching, and zero-flicker React bridge', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(indexHtml, /id="boot-splash"/);
  assert.match(indexHtml, /id="btn-skip-splash"/);
  assert.match(indexHtml, /Preskočiť/);
  assert.match(indexHtml, /Garáž strojov/);
  assert.match(indexHtml, /<svg class="boot-svg"/);
  assert.match(indexHtml, /sessionStorage\.getItem\('splashShown'\)/);
  assert.match(indexHtml, /sessionStorage\.setItem\('splashShown', '1'\)/);
  assert.match(indexHtml, /content="#020617"/);

  const manifest = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'public/manifest.webmanifest'), 'utf8')
  );
  assert.equal(manifest.background_color, '#020617');
  assert.equal(manifest.theme_color, '#020617');

  const swSrc = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  assert.match(swSrc, /url\.pathname\.startsWith\('\/assets\/'\)/);
  assert.match(swSrc, /caches\.match\('\/index\.html'\)/);

  const splashSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/SplashScreen.jsx'),
    'utf8'
  );
  assert.doesNotMatch(splashSrc, /lottie-react/);
  assert.match(splashSrc, /__garazBootSplash/);
  assert.match(splashSrc, /SPLASH_FALLBACK_MS = 2500/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /<SplashScreen\s+onFinish=/);
});



