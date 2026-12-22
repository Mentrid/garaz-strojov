import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CATEGORY_GROUPS,
  TOYS_GROUP,
  PARKING_GROUP,
  ALL_SUBCATEGORIES,
  ALL_SUBCATEGORY_NAMES,
  ALL_SUBCATEGORY_IDS,
  getSubcategoryMeta,
  resolveSubcategoryById,
  getGroupIdForSubcategory,
  normalizeAlternativeSubcategories,
  normalizeTaxonomyPair,
  normalizeMachineRecord,
  getRankTitleForCategory,
  fixTraktorBagerSpelling,
  stripMachineTypePrefixFromName,
  getMachineEntries,
  findMatchingExistingMachine,
  buildMergedMachineRecord,
  removeEntryFromMachine,
  removeEntriesByIdFromMachine,
  SUBCATEGORY_WORK_STAT_SPEC,
  getWorkStatSpecForCategory,
  normalizeMachineStats,
  applyEdgeCaseMachineGuards,
  applyDeterministicCategoryRules,
  formatVisualCluesText,
  normalizeAiDiagnostics,
  formatLegoInfo,
  normalizeLegoMetadata,
  getIdentificationMatchStatus,
  isYellowParkedMachine,
  isCapacityParkedMachine,
  partitionGarageMachines,
  normalizeCandidateModels,
  extractModelFromCandidateName,
  buildCandidateSelectionUpdate,
  normalizeCaptureSource,
} from '../src/categories.js';
import { generateKeyPairSync } from 'node:crypto';
import {
  AI_IMAGE_MAX_DIM,
  AI_IMAGE_MIN_DIM,
  AI_IMAGE_JPEG_QUALITY,
  AI_FOCUS_CROP_MAX_DIM,
  AI_FOCUS_CROP_JPEG_QUALITY,
  AI_FOCUS_CROP_RATIO,
  AI_FOCUS_CROP_MIN_SOURCE_DIM,
  AI_MAX_JSON_PAYLOAD_BYTES,
  FULL_IMAGE_MAX_DIM,
  FULL_IMAGE_JPEG_QUALITY,
  THUMB_IMAGE_MAX_DIM,
  THUMB_IMAGE_JPEG_QUALITY,
  computeFocusCropRect,
  imageUrlToAiBase64,
  prepareDualPhotoAiPayloads,
} from '../src/exif-gps.js';
import {
  MAX_IDENTIFY_REQUEST_BYTES,
  buildServerIdentifyJsonBody,
} from '../src/gemini.js';
import {
  prepareMachineForFirestore,
  updateMachineMetadata,
  uploadMachineMediaToStorage,
  upgradeMachineMediaInBackground,
  deleteMachineFromDB,
  deleteMachineOriginalsFromStorage,
  buildOriginalStoragePath,
  collectOriginalStorageTargets,
  isStorageMarkedUnavailable,
  resetStorageAvailabilityForTests,
  STORAGE_UPLOAD_TIMEOUT_MS,
  MAX_ORIGINAL_FILE_BYTES,
  setPendingStorageForTests,
  getLastSyncedUid,
  setLastSyncedUid,
  readPendingSyncOps,
  queuePendingMachineDelete,
  queuePendingEntryDelete,
  queuePendingClearAll,
  applyPendingDeletesToList,
  flushPendingDeletes,
  extractStoragePathFromUrl,
  extractStoragePathsFromMachine,
  deleteStoragePathsBestEffort,
  isNeverIdentifiedMachine,
  DEFAULT_GARAGE_CAPACITY,
  normalizeGarageCapacity,
  getEffectiveGarageCapacity,
  countActiveGarageMachines,
  isGarageFull,
  applyGarageCapacityGuard,
  createDefaultProgressionState,
  normalizeProgressionState,
  loadProgressionStateFromDB,
  saveProgressionStateToDB,
  loadUserProfile,
  saveUserFullAlbumUnlocked,
} from '../src/db.js';
import {
  ALL_CARDS,
  MACHINE_CARDS,
  MACHINE_TYPE_SPECS,
  CARD_DOMAINS,
  CARD_SETS,
  SIZE_CLASS_META,
  SIZE_CLASS_ORDER,
  SILVER_CREW_CARDS,
  GOLD_CREW_CARDS,
  CREW_CARDS,
  TROPHY_CARDS,
  CARD_FRAME_BY_RARITY,
  CARD_RARITY_BY_TIER,
  MEDALLION_RING_PATH,
  normalizeCardRarity,
  getCardFramePath,
  isEligibleForCrew,
  isCrewLockedOnBuilding,
  classifyMachineSizeTier,
  classifyMachineSizeClass,
  getMachineSizeTierInfo,
  evaluateMachineCards,
  evaluateCardSets,
  evaluateSetBonuses,
  validateStrictCrews,
  autoPairFreeMachines,
  dissolveCrew,
  getSlotCandidatesForCard,
  assignOrMoveMachineToCard,
  evaluateTrophyCards,
  summarizeCrewCardsForGarage,
  summarizeAllCardsForGarage,
  normalizeMachineBrand,
} from '../src/cards.js';
import {
  BUILDINGS,
  getBuildingById,
  canAssignCrewToBuilding,
  assignCrewToBuilding,
  unassignCrewFromBuilding,
  getBuildingProgress,
  canCompleteBuilding,
  completeBuilding,
  assignMaintenanceCrewToBuilding,
  unassignMaintenanceCrewFromBuilding,
} from '../src/buildings.js';
import {
  canAutoIdentifyOnWifi,
  classifyAutoIdentifyOutcome,
  processAutoIdentifyParkingQueue,
} from '../src/hooks/useAutoIdentifyParking.js';
import { ICONS, renderIcon } from '../src/icons.js';
import {
  evaluateLocalDetections,
  precheckMachineLocally,
} from '../src/local-detector.js';
import {
  MAX_NICKNAME_LENGTH,
  sanitizeNickname,
  isOnWifi,
  isToyRecord,
  getTopCategoryRankTitle,
  computeTaxonomyCounts,
  formatParkedCountLabel,
  buildUnifiedParkingEntries,
  buildSwatchStyleObj,
  dataUrlToBlob,
  formatFileSizeMb,
  resolveMachinePhotoForLightbox,
  captureFullResCameraBlob,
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
  GARAGE_CAPACITY_SIMULATION_OPTIONS,
  readCapacitySimulationMode,
  writeCapacitySimulationMode,
  resolveSimulatedCapacityState,
  isCardsStudioAvailable,
  FREE_MACHINE_CARDS_LIMIT,
  hasStoredFullAlbumUnlocked,
  readFullAlbumUnlocked,
  writeFullAlbumUnlocked,
} from '../src/utils/featureFlags.js';
import {
  CARDS_STUDIO_STORAGE_KEY,
  DEFAULT_STUDIO_PROMPTS,
  buildStudioItems,
  generateAntigravityPrompt,
  readCardsStudioStorage,
  writeCardsStudioStorage,
  exportStudioDataJson,
  parseStudioImportJson,
  exportStudioItemsMarkdown,
} from '../src/utils/cardsStudio.js';
import identifyHandler, {
  DAILY_LIMIT,
  STEP1_MODEL,
  STEP2_MODEL,
  ESCALATION_CONFIDENCE_THRESHOLD,
  STEP1_MAX_OUTPUT_TOKENS,
  STEP2_MAX_OUTPUT_TOKENS,
  extractUsageMetadata,
  REQUEST_BUDGET_MS,
  REBRICKABLE_MIN_INTERVAL_MS,
  REBRICKABLE_MAX_SEARCH_REQUESTS,
  LEGO_CATALOG_CACHE_COLLECTION,
  LEGO_WEB_SEARCH_FALLBACK_MODEL,
  LEGO_WEB_SEARCH_MIN_TIMEOUT_MS,
  LEGO_WEB_SEARCH_MAX_TIMEOUT_MS,
  LEGO_WEB_SEARCH_MIN_REMAINING_MS,
  STEP2_BUDGET_RESERVE_MS,
  computeLegoWebSearchBudget,
  isTransientCapacityError,
  createRebrickableContext,
  fetchRebrickableJson,
  extractCandidateLegoSetNumbers,
  deriveEnglishLegoSearchQuery,
  resolveRebrickableLookupSource,
  buildRebrickableSetsSearchUrl,
  buildRebrickablePartDetailsUrl,
  buildRebrickableSetPartsUrl,
  buildLegoWebSearchPrompt,
  lookupRebrickableSetsByElementOrPart,
  lookupRebrickableCatalog,
  verifyLegoWebSearchWithRebrickable,
  loadLocalLegoCatalog,
  findInLocalLegoCatalog,
  setLocalLegoCatalogForTests,
  resetLocalLegoCatalogForTests,
  readRebrickableSetCache,
  writeRebrickableSetCache,
  readLegoCatalogCache,
  writeLegoCatalogCache,
  normalizeConfidenceLevel,
  normalizeStep1Confidence,
  normalizeStep1Output,
  getEscalationReason,
  shouldEscalateToProModel,
  parseJsonSafely,
  resetRebrickableThemeCacheForTests,
  resetAmbiguityRetryGuardForTests,
  sanitizeRebrickableApiKey,
  estimateBase64Kb,
  buildStep1VisionPrompt,
  buildStep2EnrichmentPrompt,
  buildStep2ResponseSchema,
  STEP1_VISION_SCHEMA,
} from '../api/identify.js';
import { buildCatalogSetsFromCsv } from '../scripts/sync-lego-catalog.mjs';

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

test('local detector never falsely rejects tracked excavators/cranes/rollers and always passes to Gemini API', async () => {
  // Even if COCO only detects a person (operator in cab) or a misclassified object without 'truck',
  // local detector MUST pass the photo through to Gemini Vision API instead of showing "Hľadáme pracovný stroj!".
  const excavatorWithOperator = evaluateLocalDetections(
    [
      {
        categories: [{ categoryName: 'person', score: 0.78 }],
        boundingBox: { width: 150, height: 220 },
      },
      {
        categories: [{ categoryName: 'chair', score: 0.65 }],
        boundingBox: { width: 200, height: 200 },
      },
    ],
    640,
    480
  );
  assert.equal(excavatorWithOperator.decision, 'pass');

  const precheckRes = await precheckMachineLocally('data:image/jpeg;base64,FAKE');
  assert.equal(precheckRes.decision, 'pass');
});

test('parseJsonSafely extracts JSON from Markdown fences and thinking preambles cleanly', () => {
  const withThinkingAndFence = `<thought>Checking excavator tracks and boom...</thought>
Here is the machine identification:
\`\`\`json
{"status":"ok","isMachine":true,"exactName":"CAT 320","group":"stavba","category":"Bagre"}
\`\`\`
Hope this helps!`;
  const parsed = parseJsonSafely(withThinkingAndFence);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.isMachine, true);
  assert.equal(parsed.exactName, 'CAT 320');

  assert.throws(
    () => parseJsonSafely('Model returned plain error text without JSON'),
    /JSON/
  );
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

test('AI image payload resolution (1280px @ 0.82 + 1024px @ 0.85 Focus Crop), temperature 0.1, forced visualClues->brand->model->name order, Shape-over-Color rule, and edge-case guards', () => {
  assert.equal(AI_IMAGE_MAX_DIM, 1280);
  assert.ok(AI_IMAGE_MIN_DIM >= 1024);
  assert.equal(AI_IMAGE_JPEG_QUALITY, 0.82);
  assert.equal(AI_FOCUS_CROP_MAX_DIM, 1024);
  assert.equal(AI_FOCUS_CROP_JPEG_QUALITY, 0.85);
  assert.ok(AI_FOCUS_CROP_RATIO >= 0.55 && AI_FOCUS_CROP_RATIO <= 0.6);
  assert.equal(AI_FOCUS_CROP_MIN_SOURCE_DIM, 800);
  assert.equal(AI_MAX_JSON_PAYLOAD_BYTES, 3 * 1024 * 1024);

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
    assert.match(src, /temperature:\s*0\.15?\b/, `Missing low temperature (0.1/0.15) in ${label}`);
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
  assert.ok(apiSrc.includes('temperature: 0.1'), 'Expected temperature: 0.1 in api/identify.js');
  assert.ok(
    apiSrc.includes('GEMINI_REQUEST_TIMEOUT_MS = 50000'),
    'Expected GEMINI_REQUEST_TIMEOUT_MS = 50000 in api/identify.js'
  );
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
  assert.equal(DAILY_LIMIT, 10);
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

test('api/identify.js uses gemini-4-neon exclusively without gemini-3.5-flash-lite fallback, retries transient errors, and preserves JSON structure & Tier 1 limit 100', async () => {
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

  const step1HighJson = {
    visualNotes:
      'Takeuchi TB216 čitateľne na ramene, fabrická sivo-červená kabína, gumové pásy a podkopové rameno, vonku na stavbe.',
    isMachine: true,
    isToyOrModel: false,
    brand: 'Takeuchi',
    model: 'TB216',
    exactName: 'Takeuchi TB216',
    machineType: 'pásový minibager',
    confidence: 'high',
  };

  const step1NotMachineJson = {
    visualNotes: 'Osobné auto na parkovisku, nie je pracovný stroj.',
    isMachine: false,
    isToyOrModel: false,
    brand: '',
    model: '',
    exactName: '',
    machineType: '',
    confidence: 'low',
  };

  const cleanHighJson = {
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
    status: 'ok',
    confidence: 'high',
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

  const hasImagePart = (reqBody) =>
    (reqBody?.contents?.[0]?.parts || []).some((p) => Boolean(p?.inlineData));

  try {
    // Source verification: hybrid gemini-4-neon + gemini-4-hydrogen without legacy gemini-3.5-flash-lite
    const apiSrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
    assert.match(apiSrc, /gemini-4-neon/);
    assert.match(apiSrc, /gemini-4-hydrogen/);
    assert.doesNotMatch(apiSrc, /gemini-3\.5-flash-lite/);

    const isHybridGeminiUrl = (u) =>
      u.includes('gemini-4-neon:generateContent') ||
      u.includes('gemini-4-hydrogen:generateContent');

    // Case A: standard hybrid two-step identification:
    // Step 1 WITH image on gemini-4-neon (temperature 0.1, thinkingLevel 'low', STEP1_VISION_SCHEMA)
    // Step 2 WITHOUT image on gemini-4-hydrogen (temperature 0.1, no thinkingConfig, slim Step 2 schema)
    const callsA = [];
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
      if (isHybridGeminiUrl(u)) {
        const parsedBody = JSON.parse(init.body);
        const withImg = hasImagePart(parsedBody);
        callsA.push({
          url: u,
          withImg,
          temperature: parsedBody.generationConfig.temperature,
          thinkingConfig: parsedBody.generationConfig.thinkingConfig,
          responseMimeType: parsedBody.generationConfig.responseMimeType,
          schemaProps: Object.keys(parsedBody.generationConfig.responseSchema?.properties || {}),
        });
        const payload = withImg ? step1HighJson : cleanHighJson;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resA = makeRes();
    await identifyHandler(makeReq(), resA);
    assert.equal(resA.out.statusCode, 200);
    assert.equal(callsA.length, 2);
    assert.match(callsA[0].url, /gemini-4-neon:generateContent/);
    assert.match(callsA[1].url, /gemini-4-hydrogen:generateContent/);
    assert.equal(callsA[0].withImg, true);
    assert.equal(callsA[1].withImg, false);
    assert.equal(callsA[0].temperature, 0.1);
    assert.equal(callsA[1].temperature, 0.1);
    assert.equal(callsA[0].responseMimeType, 'application/json');
    assert.equal(callsA[1].responseMimeType, 'application/json');
    assert.deepEqual(callsA[0].thinkingConfig, { thinkingLevel: 'low' });
    assert.equal(callsA[1].thinkingConfig, undefined);
    assert.ok(callsA[0].schemaProps.includes('visualNotes'));
    assert.ok(callsA[0].schemaProps.includes('machineType'));
    assert.ok(!callsA[0].schemaProps.includes('stats'));
    assert.ok(callsA[1].schemaProps.includes('stats'));
    assert.equal(resA.out.body.modelUsed, 'gemini-4-neon');
    assert.equal(resA.out.body.usedModel, 'gemini-4-neon');
    assert.equal(resA.out.body.step1Model, 'gemini-4-neon');
    assert.equal(resA.out.body.step2Model, 'gemini-4-hydrogen');
    assert.equal(resA.out.body.escalated, false);
    assert.equal(resA.out.body.limit, 10);
    assert.equal(resA.out.body.confidence, 'high');
    assert.match(resA.out.body.visualClues, /Nápisy a logá: Takeuchi TB216/);
    assert.equal(resA.out.body.result.exactName, 'Takeuchi TB216');
    assert.equal(resA.out.body.pipeline.twoStep, true);
    assert.equal(resA.out.body.pipeline.step1Model, 'gemini-4-neon');
    assert.equal(resA.out.body.pipeline.step2Model, 'gemini-4-hydrogen');
    assert.equal(typeof resA.out.body.pipeline.step1Ms, 'number');
    assert.equal(typeof resA.out.body.pipeline.step2Ms, 'number');
    assert.ok(
      (resA.out.body.diagnosticNotes || []).some((n) => /Krok 1.*Krok 2/.test(n)),
      'Expected diagnosticNotes to log Step 1 and Step 2 timings'
    );

    // Case A2: when Step 1 returns isMachine: false, return not_a_machine immediately and skip Step 2
    let notMachineCalls = 0;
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
      if (u.includes('gemini-4-neon:generateContent')) {
        notMachineCalls += 1;
        assert.equal(hasImagePart(JSON.parse(init.body)), true);
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(step1NotMachineJson) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resA2 = makeRes();
    await identifyHandler(makeReq(), resA2);
    assert.equal(resA2.out.statusCode, 200);
    assert.equal(notMachineCalls, 1);
    assert.equal(resA2.out.body.result.isMachine, false);
    assert.equal(resA2.out.body.result.status, 'not_a_machine');
    assert.equal(resA2.out.body.step2Model, null);
    assert.equal(resA2.out.body.pipeline.step2Ms, 0);

    // Case B: transient HTTP 503 on Step 1 retries on gemini-4-neon and succeeds into Step 2 (gemini-4-hydrogen)
    let attemptsB = 0;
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
      if (isHybridGeminiUrl(u)) {
        attemptsB += 1;
        if (attemptsB === 1) {
          return new Response(JSON.stringify({ error: { message: 'Temporary overload' } }), {
            status: 503,
          });
        }
        const withImg = hasImagePart(JSON.parse(init.body));
        const payload = withImg ? step1HighJson : cleanHighJson;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fallback URL: ${u}`);
    };

    const resB = makeRes();
    await identifyHandler(makeReq(), resB);
    assert.equal(resB.out.statusCode, 200);
    assert.equal(attemptsB, 3);
    assert.equal(resB.out.body.modelUsed, 'gemini-4-neon');
    assert.equal(resB.out.body.step2Model, 'gemini-4-hydrogen');
    assert.equal(resB.out.body.escalated, false);

    // Case C: HTTP 429 on gemini-4-neon returns HTTP 503 cleanly without calling gemini-3.5-flash-lite
    const calledUrlsC = [];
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
      calledUrlsC.push(u);
      if (u.includes('gemini-4-neon:generateContent')) {
        return new Response(
          JSON.stringify({ error: { message: 'Quota exceeded for gemini-4-neon' } }),
          { status: 429 }
        );
      }
      throw new Error(`Must not call fallback model: ${u}`);
    };

    const resC = makeRes();
    await identifyHandler(makeReq(), resC);
    assert.equal(resC.out.statusCode, 503);
    assert.equal(calledUrlsC.length, 1);
    assert.ok(calledUrlsC[0].includes('gemini-4-neon:generateContent'));

    // Case D: HTTP 400 rejecting temperature retries cleanly without temperature on both hybrid steps
    let temp400Calls = 0;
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
      if (isHybridGeminiUrl(u)) {
        temp400Calls += 1;
        const parsedBody = JSON.parse(init.body);
        const cfg = parsedBody.generationConfig;
        if (cfg.temperature !== undefined) {
          return new Response(
            JSON.stringify({ error: { message: 'Unsupported field temperature' } }),
            { status: 400 }
          );
        }
        const payload = hasImagePart(parsedBody) ? step1HighJson : cleanHighJson;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Should not fall back when HTTP 400 retry succeeds: ${u}`);
    };

    const resD = makeRes();
    await identifyHandler(makeReq(), resD);
    assert.equal(resD.out.statusCode, 200);
    assert.equal(temp400Calls, 4);
    assert.equal(resD.out.body.modelUsed, 'gemini-4-neon');
    assert.equal(resD.out.body.step2Model, 'gemini-4-hydrogen');
    assert.equal(resD.out.body.escalated, false);

    // Case E: HTTP 400 rejecting responseSchema retries without responseSchema
    // and parses multi-part response containing a thought part + Markdown fenced JSON
    let schema400Calls = 0;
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
      if (isHybridGeminiUrl(u)) {
        schema400Calls += 1;
        const parsedBody = JSON.parse(init.body);
        const cfg = parsedBody.generationConfig;
        if (cfg.responseSchema) {
          return new Response(
            JSON.stringify({ error: { message: 'Invalid response_schema: nullable not supported' } }),
            { status: 400 }
          );
        }
        const payload = hasImagePart(parsedBody) ? step1HighJson : cleanHighJson;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: 'Analyzing tracked excavator...' },
                    {
                      text: `Tu je výsledok:\n\`\`\`json\n${JSON.stringify(payload)}\n\`\`\``,
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resE = makeRes();
    await identifyHandler(makeReq(), resE);
    assert.equal(resE.out.statusCode, 200);
    assert.equal(schema400Calls, 4);
    assert.equal(resE.out.body.result.exactName, 'Takeuchi TB216');
    assert.equal(resE.out.body.modelUsed, 'gemini-4-neon');
    assert.equal(resE.out.body.step2Model, 'gemini-4-hydrogen');

    // Case F: gemini-4-neon returns HTTP 404 -> returns HTTP 502 with real error message (never not_a_machine)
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
      if (u.includes('gemini-4-neon:generateContent')) {
        return new Response(
          JSON.stringify({ error: { message: 'models/gemini-4-neon is not found' } }),
          { status: 404 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resF = makeRes();
    await identifyHandler(makeReq(), resF);
    assert.equal(resF.out.statusCode, 502);
    assert.match(resF.out.body.error, /HTTP 404/);
    assert.equal(resF.out.body.result, undefined);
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

test('normalizeLegoMetadata and formatLegoInfo handle City 2026, set number, unknown year, non-LEGO machines, and Firestore persistence', () => {
  // 1. LEGO toy with series + release year ("City 2026")
  const city2026 = normalizeLegoMetadata({
    isToyOrModel: true,
    brand: 'LEGO',
    exactName: 'LEGO Žltý stavebný bager',
    legoSeries: 'LEGO City',
    legoSetNumber: null,
    legoReleaseYear: 2026,
  });
  assert.deepEqual(city2026, {
    legoSeries: 'City',
    legoSetNumber: null,
    legoReleaseYear: 2026,
    legoInfo: 'City 2026',
  });

  // 2. LEGO toy with series + set number + release year ("City 60420 (2026)")
  const citySet2026 = normalizeLegoMetadata({
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    exactName: 'LEGO City Bager',
    legoSeries: 'City',
    legoSetNumber: '#60420',
    legoReleaseYear: '2026',
  });
  assert.deepEqual(citySet2026, {
    legoSeries: 'City',
    legoSetNumber: '60420',
    legoReleaseYear: 2026,
    legoInfo: 'City 60420 (2026)',
  });
  assert.equal(formatLegoInfo('City', '60420', 2026), 'City 60420 (2026)');

  // 3. LEGO toy with unknown release year and unknown set number -> only series ("Technic")
  const unknownYear = normalizeLegoMetadata({
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    exactName: 'LEGO Technic Volvo L350F',
    legoSeries: 'Technic',
    legoSetNumber: 'unknown',
    legoReleaseYear: null,
  });
  assert.deepEqual(unknownYear, {
    legoSeries: 'Technic',
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: 'Technic',
  });

  // 4. Regular non-LEGO real machine -> all LEGO fields strictly null
  const realMachine = normalizeLegoMetadata({
    isToyOrModel: false,
    brand: 'Caterpillar',
    exactName: 'Caterpillar 320',
    legoSeries: 'City',
    legoSetNumber: '60420',
    legoReleaseYear: 2026,
  });
  assert.deepEqual(realMachine, {
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: null,
  });

  // 5. Non-LEGO toy (Bruder) -> all LEGO fields strictly null
  const bruderToy = normalizeLegoMetadata({
    isToyOrModel: true,
    toyManufacturer: 'Bruder',
    exactName: 'Bruder JCB 4CX',
    legoSeries: 'City',
    legoReleaseYear: 2026,
  });
  assert.deepEqual(bruderToy, {
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: null,
  });

  // 6. Firestore persistence preserves LEGO fields & stays backwards-compatible with legacy records
  const fsLegoDoc = prepareMachineForFirestore(
    {
      id: 'm-lego-1',
      exactName: 'LEGO City Bager',
      group: 'stavba',
      category: 'Bagre',
      isToyOrModel: true,
      toyManufacturer: 'LEGO',
      legoSeries: 'City',
      legoSetNumber: null,
      legoReleaseYear: 2026,
      imageUrl: 'https://example.com/lego.jpg',
      createdAt: 5000,
    },
    'uid-lego'
  );
  assert.equal(fsLegoDoc.legoSeries, 'City');
  assert.equal(fsLegoDoc.legoSetNumber, null);
  assert.equal(fsLegoDoc.legoReleaseYear, 2026);
  assert.equal(fsLegoDoc.legoInfo, 'City 2026');

  const restoredLegacy = normalizeMachineRecord({
    id: 'm-legacy-non-lego',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,ABC',
    createdAt: 1000,
  });
  assert.equal(restoredLegacy.legoSeries, null);
  assert.equal(restoredLegacy.legoSetNumber, null);
  assert.equal(restoredLegacy.legoReleaseYear, null);
  assert.equal(restoredLegacy.legoInfo, null);

  // 7. UI components wire LEGO display badges
  const analyzeSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  const cardSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineCard.jsx'),
    'utf8'
  );
  assert.match(analyzeSrc, /LEGO • \{legoMeta\.legoInfo\}/);
  assert.match(detailSrc, /LEGO • \{legoMeta\.legoInfo\}/);
  assert.match(cardSrc, /data-lego-badge="true"/);
});

test('api/identify.js two-step pipeline propagates LEGO series/year without hallucinating missing years and sets null for non-LEGO machines', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;
  const prevLocalDisabled = process.env.LEGO_LOCAL_CATALOG_DISABLED;

  process.env.GEMINI_API_KEY = 'test-gemini-key-1234567890';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  const hasImagePart = (reqBody) =>
    (reqBody?.contents?.[0]?.parts || []).some((p) => Boolean(p?.inlineData));

  const mockTwoStep = (step1Payload, step2Payload) => {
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
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        const payload = hasImagePart(parsedBody) ? step1Payload : step2Payload;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };
  };

  try {
    // Case 1: LEGO City 2026 toy with known series & release year
    mockTwoStep(
      {
        visualNotes: 'Žltý LEGO City bager na stole, plastové dieliky LEGO.',
        isMachine: true,
        isToyOrModel: true,
        brand: 'LEGO',
        model: '60420',
        exactName: 'LEGO City Bager',
        machineType: 'pásové rýpadlo',
        confidence: 'high',
        legoSeries: 'City',
        legoSetNumber: '60420',
        legoReleaseYear: 2026,
      },
      {
        visualClues: {
          markingsAndLogos: 'Logo LEGO na kockách',
          colorSchemeAndDesign: 'Žltá stavebnica LEGO City',
          chassisAndWorkPart: 'Pásový podvozok a rýpadlové rameno z kociek',
          environmentAndScale: 'Hračka na stole v interiéri',
        },
        brand: 'LEGO',
        model: '60420',
        name: 'LEGO City Bager',
        exactName: 'LEGO City Bager',
        status: 'ok',
        confidence: 'high',
        retryHint: '',
        isMachine: true,
        group: 'stavba',
        category: 'Bagre',
        isToyOrModel: true,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: 'LEGO',
        toyDimensions: '',
        legoSeries: 'City',
        legoSetNumber: '60420',
        legoReleaseYear: 2026,
        legoInfo: 'City 60420 (2026)',
        detectedObjectLabel: 'pásové rýpadlo',
        categoryEmoji: '🧸',
        colorName: 'Žltá',
        colorHex: '#FFB800',
        shortDescription: 'Žltý LEGO bager pripravený na stavbu v detskej izbe.',
        detailedDescription: '',
        chassis: '',
        weight: '',
        capacityOrReach: '',
        stats: [],
      }
    );

    const resLegoFull = makeRes();
    await identifyHandler(makeReq(), resLegoFull);
    assert.equal(resLegoFull.out.statusCode, 200);
    assert.equal(resLegoFull.out.body.result.legoSeries, 'City');
    assert.equal(resLegoFull.out.body.result.legoSetNumber, '60420');
    assert.equal(resLegoFull.out.body.result.legoReleaseYear, 2026);
    assert.equal(resLegoFull.out.body.result.legoInfo, 'City 60420 (2026)');

    // Case 2: LEGO toy where Step 1 leaves releaseYear & setNumber null -> Step 2 must not hallucinate them
    mockTwoStep(
      {
        visualNotes: 'Stavebnica LEGO City nákladiak na koberci, rok neuvedený.',
        isMachine: true,
        isToyOrModel: true,
        brand: 'LEGO',
        model: '',
        exactName: 'LEGO City Sklápač',
        machineType: 'sklápač',
        confidence: 'medium',
        legoSeries: 'City',
        legoSetNumber: null,
        legoReleaseYear: null,
      },
      {
        visualClues: {
          markingsAndLogos: 'LEGO kocky',
          colorSchemeAndDesign: 'Žlto-čierny LEGO City sklápač',
          chassisAndWorkPart: 'Sklápacia korba z kociek',
          environmentAndScale: 'Koberec v detskej izbe',
        },
        brand: 'LEGO',
        model: '',
        name: 'LEGO City Sklápač',
        exactName: 'LEGO City Sklápač',
        status: 'ok',
        confidence: 'medium',
        retryHint: '',
        isMachine: true,
        group: 'nakladiaky',
        category: 'Sklápače',
        isToyOrModel: true,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: 'LEGO',
        toyDimensions: '',
        legoSeries: 'City',
        legoSetNumber: '99999',
        legoReleaseYear: 2025,
        legoInfo: 'City 2025',
        detectedObjectLabel: 'sklápač',
        categoryEmoji: '🧸',
        colorName: 'Žltá',
        colorHex: '#FFB800',
        shortDescription: 'Malý LEGO sklápač na prevoz kociek.',
        detailedDescription: '',
        chassis: '',
        weight: '',
        capacityOrReach: '',
        stats: [],
      }
    );

    const resLegoNoYear = makeRes();
    await identifyHandler(makeReq(), resLegoNoYear);
    assert.equal(resLegoNoYear.out.statusCode, 200);
    assert.equal(resLegoNoYear.out.body.result.legoSeries, 'City');
    assert.equal(resLegoNoYear.out.body.result.legoSetNumber, null);
    assert.equal(resLegoNoYear.out.body.result.legoReleaseYear, null);
    assert.equal(resLegoNoYear.out.body.result.legoInfo, 'City');

    // Case 3: Regular non-LEGO real machine -> all LEGO fields are null
    mockTwoStep(
      {
        visualNotes: 'Skutočný pásový bager Caterpillar 320 na stavbe.',
        isMachine: true,
        isToyOrModel: false,
        brand: 'Caterpillar',
        model: '320',
        exactName: 'Caterpillar 320',
        machineType: 'pásové rýpadlo',
        confidence: 'high',
        legoSeries: null,
        legoSetNumber: null,
        legoReleaseYear: null,
      },
      {
        visualClues: {
          markingsAndLogos: 'CAT 320 na ramene',
          colorSchemeAndDesign: 'Žltá kabína Caterpillar',
          chassisAndWorkPart: 'Oceľové pásy a rýpadlové rameno',
          environmentAndScale: 'Vonku na stavbe',
        },
        brand: 'Caterpillar',
        model: '320',
        name: 'Caterpillar 320',
        exactName: 'Caterpillar 320',
        status: 'ok',
        confidence: 'high',
        retryHint: '',
        isMachine: true,
        group: 'stavba',
        category: 'Bagre',
        isToyOrModel: false,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: '',
        toyDimensions: '',
        legoSeries: null,
        legoSetNumber: null,
        legoReleaseYear: null,
        legoInfo: null,
        detectedObjectLabel: 'pásové rýpadlo',
        categoryEmoji: '🚜',
        colorName: 'Žltá',
        colorHex: '#FFB800',
        shortDescription: 'Silné pásové rýpadlo CAT na stavbe.',
        detailedDescription: 'Veľký stavebný bager na oceľových pásoch.',
        chassis: 'Oceľové pásy',
        weight: '22 t',
        capacityOrReach: '1,2 m³',
        stats: [
          { label: 'Výkon motora', value: '162 HP', stars: 3 },
          { label: 'Hmotnosť', value: '22 t', stars: 3 },
          { label: 'Objem lyžice', value: '1,2 m³', stars: 3 },
        ],
      }
    );

    const resReal = makeRes();
    await identifyHandler(makeReq(), resReal);
    assert.equal(resReal.out.statusCode, 200);
    assert.equal(resReal.out.body.result.legoSeries, null);
    assert.equal(resReal.out.body.result.legoSetNumber, null);
    assert.equal(resReal.out.body.result.legoReleaseYear, null);
    assert.equal(resReal.out.body.result.legoInfo, null);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
    if (prevWebKey === undefined) delete process.env.FIREBASE_WEB_API_KEY;
    else process.env.FIREBASE_WEB_API_KEY = prevWebKey;
    if (prevDelay === undefined) delete process.env.GEMINI_RETRY_DELAY_MS;
    else process.env.GEMINI_RETRY_DELAY_MS = prevDelay;
    if (prevLocalDisabled === undefined) delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
    else process.env.LEGO_LOCAL_CATALOG_DISABLED = prevLocalDisabled;
  }
});

test('api/identify.js Step 1b Rebrickable catalog lookup resolves direct set + parent_id root theme, keyword search, graceful fallbacks, and skips non-LEGO machines', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;
  const prevRebrickableKey = process.env.REBRICKABLE_API_KEY;
  const prevLocalDisabled = process.env.LEGO_LOCAL_CATALOG_DISABLED;

  process.env.GEMINI_API_KEY = 'test-gemini-key-1234567890';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  const hasImagePart = (reqBody) =>
    (reqBody?.contents?.[0]?.parts || []).some((p) => Boolean(p?.inlineData));

  const baseStep2Lego = {
    visualClues: {
      markingsAndLogos: 'Logo LEGO na kockách',
      colorSchemeAndDesign: 'Žltý LEGO bager',
      chassisAndWorkPart: 'Pásový podvozok a rýpadlové rameno z kociek',
      environmentAndScale: 'Hračka na stole v interiéri',
    },
    brand: 'LEGO',
    model: '',
    name: 'LEGO Žltý bager',
    exactName: 'LEGO Žltý bager',
    status: 'ok',
    confidence: 'high',
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: true,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: 'LEGO',
    toyDimensions: '',
    legoSeries: 'City',
    legoSetNumber: '60420',
    legoReleaseYear: 2024,
    legoInfo: 'City 60420 (2024)',
    detectedObjectLabel: 'pásové rýpadlo',
    categoryEmoji: '🧸',
    colorName: 'Žltá',
    colorHex: '#FFB800',
    shortDescription: 'Žltý LEGO bager z kociek.',
    detailedDescription: '',
    chassis: '',
    weight: '',
    capacityOrReach: '',
    stats: [],
  };

  try {
    // 1. Direct lookup by legoSetNumber + parent_id root theme resolution (Construction -> City) + warm cache
    resetRebrickableThemeCacheForTests();
    process.env.REBRICKABLE_API_KEY = 'test-rebrickable-key';
    const rebrickableCalls1 = [];
    let step2Prompt1 = '';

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
      if (u.includes('rebrickable.com/api/v3/lego/sets/60420-1/')) {
        assert.equal(init.headers.Authorization, 'key test-rebrickable-key');
        rebrickableCalls1.push(u);
        return new Response(
          JSON.stringify({
            set_num: '60420-1',
            name: 'Yellow Construction Excavator',
            year: 2024,
            theme_id: 56,
            num_parts: 633,
          }),
          { status: 200 }
        );
      }
      if (u.includes('rebrickable.com/api/v3/lego/themes/56/')) {
        rebrickableCalls1.push(u);
        return new Response(
          JSON.stringify({ id: 56, name: 'Construction', parent_id: 52 }),
          { status: 200 }
        );
      }
      if (u.includes('rebrickable.com/api/v3/lego/themes/52/')) {
        rebrickableCalls1.push(u);
        return new Response(
          JSON.stringify({ id: 52, name: 'City', parent_id: null }),
          { status: 200 }
        );
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        if (hasImagePart(parsedBody)) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          visualNotes: 'Žltý LEGO pásový bager 60420 na stole.',
                          isMachine: true,
                          isToyOrModel: true,
                          brand: 'LEGO',
                          model: '60420',
                          exactName: 'LEGO 60420',
                          machineType: 'pásové rýpadlo',
                          confidence: 'high',
                          legoSeries: null,
                          legoSetNumber: '60420',
                          legoReleaseYear: null,
                          legoSearchQuery: 'yellow construction excavator',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        step2Prompt1 = parsedBody.contents[0].parts[0].text;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(baseStep2Lego) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res1 = makeRes();
    await identifyHandler(makeReq(), res1);
    assert.equal(res1.out.statusCode, 200);
    assert.equal(rebrickableCalls1.length, 3);
    assert.match(step2Prompt1, /Yellow Construction Excavator/);
    assert.equal(res1.out.body.result.legoSeries, 'City');
    assert.equal(res1.out.body.result.legoSetNumber, '60420');
    assert.equal(res1.out.body.result.legoReleaseYear, 2024);
    assert.equal(res1.out.body.result.legoInfo, 'City 60420 (2024)');
    assert.equal(res1.out.body.pipeline.rebrickable.status, 'matched');
    assert.equal(res1.out.body.pipeline.rebrickable.method, 'direct_set');
    assert.ok(
      (res1.out.body.diagnosticNotes || []).some((n) =>
        /Rebrickable katalóg: zhoda 60420-1/.test(n)
      )
    );

    // Second call with same theme_id should reuse warm in-memory theme cache (1 call instead of 3)
    rebrickableCalls1.length = 0;
    const res1Cached = makeRes();
    await identifyHandler(makeReq(), res1Cached);
    assert.equal(res1Cached.out.statusCode, 200);
    assert.equal(rebrickableCalls1.length, 1);
    assert.equal(res1Cached.out.body.result.legoSeries, 'City');

    // 2. Keyword search via legoSearchQuery when Step 1 has legoSetNumber: null
    resetRebrickableThemeCacheForTests();
    const searchUrls2 = [];
    let step2Prompt2 = '';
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
      if (u.includes('rebrickable.com/api/v3/lego/sets/?')) {
        searchUrls2.push(u);
        return new Response(
          JSON.stringify({
            results: [
              {
                set_num: '60420-1',
                name: 'Yellow Construction Excavator',
                year: 2024,
                theme_id: 56,
                num_parts: 633,
              },
              {
                set_num: '60385-1',
                name: 'Construction Digger',
                year: 2023,
                theme_id: 56,
                num_parts: 148,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (u.includes('rebrickable.com/api/v3/lego/themes/56/')) {
        return new Response(
          JSON.stringify({ id: 56, name: 'Construction', parent_id: 52 }),
          { status: 200 }
        );
      }
      if (u.includes('rebrickable.com/api/v3/lego/themes/52/')) {
        return new Response(
          JSON.stringify({ id: 52, name: 'City', parent_id: null }),
          { status: 200 }
        );
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        if (hasImagePart(parsedBody)) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          visualNotes: 'Žltý LEGO City pásový bager s čiernymi pásmi na stole.',
                          isMachine: true,
                          isToyOrModel: true,
                          brand: 'LEGO',
                          model: '',
                          exactName: 'LEGO City Bager',
                          machineType: 'pásové rýpadlo',
                          confidence: 'medium',
                          legoSeries: 'City',
                          legoSetNumber: null,
                          legoReleaseYear: null,
                          legoSearchQuery: 'yellow construction excavator',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        step2Prompt2 = parsedBody.contents[0].parts[0].text;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        ...baseStep2Lego,
                        legoSeries: 'City',
                        legoSetNumber: '60420',
                        legoReleaseYear: 2024,
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res2 = makeRes();
    await identifyHandler(makeReq(), res2);
    assert.equal(res2.out.statusCode, 200);
    assert.equal(searchUrls2.length, 1);
    assert.match(searchUrls2[0], /search=yellow\+construction\+excavator/);
    assert.match(searchUrls2[0], /theme_id=52/);
    assert.match(step2Prompt2, /60420-1/);
    assert.equal(res2.out.body.result.legoSeries, 'City');
    assert.equal(res2.out.body.result.legoSetNumber, '60420');
    assert.equal(res2.out.body.result.legoReleaseYear, 2024);
    assert.equal(res2.out.body.result.legoInfo, 'City 60420 (2024)');
    assert.equal(res2.out.body.pipeline.rebrickable.method, 'search');

    // 3. Graceful fallback when REBRICKABLE_API_KEY is missing (no Rebrickable fetch, keeps Step 1 data)
    delete process.env.REBRICKABLE_API_KEY;
    let calledRebrickable3 = false;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('rebrickable.com')) {
        calledRebrickable3 = true;
        throw new Error('Must not call Rebrickable when API key is missing');
      }
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        const payload = hasImagePart(parsedBody)
          ? {
              visualNotes: 'LEGO City bager 2026 na koberci.',
              isMachine: true,
              isToyOrModel: true,
              brand: 'LEGO',
              model: '',
              exactName: 'LEGO City Bager',
              machineType: 'pásové rýpadlo',
              confidence: 'medium',
              legoSeries: 'City',
              legoSetNumber: null,
              legoReleaseYear: 2026,
              legoSearchQuery: 'construction excavator',
            }
          : {
              ...baseStep2Lego,
              legoSeries: 'City',
              legoSetNumber: null,
              legoReleaseYear: 2026,
              legoInfo: 'City 2026',
            };
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res3 = makeRes();
    await identifyHandler(makeReq(), res3);
    assert.equal(res3.out.statusCode, 200);
    assert.equal(calledRebrickable3, false);
    assert.equal(res3.out.body.result.legoInfo, 'City 2026');
    assert.equal(res3.out.body.pipeline.rebrickable.status, 'skipped_no_key');

    // 4. Graceful fallback when Rebrickable returns HTTP 500 or throws timeout error
    process.env.REBRICKABLE_API_KEY = 'test-rebrickable-key';
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('rebrickable.com')) {
        return new Response(JSON.stringify({ detail: 'Server error' }), { status: 500 });
      }
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        const payload = hasImagePart(parsedBody)
          ? {
              visualNotes: 'LEGO Technic bager na stole.',
              isMachine: true,
              isToyOrModel: true,
              brand: 'LEGO',
              model: '',
              exactName: 'LEGO Technic Bager',
              machineType: 'pásové rýpadlo',
              confidence: 'medium',
              legoSeries: 'Technic',
              legoSetNumber: null,
              legoReleaseYear: null,
              legoSearchQuery: 'excavator',
            }
          : {
              ...baseStep2Lego,
              legoSeries: 'Technic',
              legoSetNumber: null,
              legoReleaseYear: null,
              legoInfo: 'Technic',
            };
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res4 = makeRes();
    await identifyHandler(makeReq(), res4);
    assert.equal(res4.out.statusCode, 200);
    assert.equal(res4.out.body.result.legoSeries, 'Technic');
    assert.equal(res4.out.body.result.legoInfo, 'Technic');
    assert.equal(res4.out.body.pipeline.rebrickable.status, 'error');
    assert.match(res4.out.body.pipeline.rebrickable.error, /HTTP 500/);

    // 5. Non-LEGO real machine NEVER calls Rebrickable
    let calledRebrickable5 = false;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('rebrickable.com')) {
        calledRebrickable5 = true;
        throw new Error('Rebrickable must NEVER be called for non-LEGO machines');
      }
      if (u.includes('accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'uid-admin', email: 'ipistej@gmail.com' }],
          }),
          { status: 200 }
        );
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const parsedBody = JSON.parse(init.body);
        const payload = hasImagePart(parsedBody)
          ? {
              visualNotes: 'Skutočný žltý pásový bager Caterpillar 320 na stavbe.',
              isMachine: true,
              isToyOrModel: false,
              brand: 'Caterpillar',
              model: '320',
              exactName: 'Caterpillar 320',
              machineType: 'pásové rýpadlo',
              confidence: 'high',
              legoSeries: null,
              legoSetNumber: null,
              legoReleaseYear: null,
              legoSearchQuery: null,
            }
          : {
              ...baseStep2Lego,
              brand: 'Caterpillar',
              model: '320',
              name: 'Caterpillar 320',
              exactName: 'Caterpillar 320',
              isToyOrModel: false,
              toyManufacturer: '',
              legoSeries: null,
              legoSetNumber: null,
              legoReleaseYear: null,
              legoInfo: null,
              categoryEmoji: '🚜',
              chassis: 'Oceľové pásy',
              weight: '22 t',
              capacityOrReach: '1,2 m³',
              stats: [
                { label: 'Výkon motora', value: '162 HP', stars: 3 },
                { label: 'Hmotnosť', value: '22 t', stars: 3 },
                { label: 'Objem lyžice', value: '1,2 m³', stars: 3 },
              ],
            };
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res5 = makeRes();
    await identifyHandler(makeReq(), res5);
    assert.equal(res5.out.statusCode, 200);
    assert.equal(calledRebrickable5, false);
    assert.equal(res5.out.body.pipeline.rebrickable, null);
    assert.equal(res5.out.body.result.legoSeries, null);
    assert.equal(res5.out.body.result.legoSetNumber, null);
    assert.equal(res5.out.body.result.legoReleaseYear, null);
    assert.equal(res5.out.body.result.legoInfo, null);
  } finally {
    resetRebrickableThemeCacheForTests();
    globalThis.fetch = prevFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
    if (prevWebKey === undefined) delete process.env.FIREBASE_WEB_API_KEY;
    else process.env.FIREBASE_WEB_API_KEY = prevWebKey;
    if (prevDelay === undefined) delete process.env.GEMINI_RETRY_DELAY_MS;
    else process.env.GEMINI_RETRY_DELAY_MS = prevDelay;
    if (prevRebrickableKey === undefined) delete process.env.REBRICKABLE_API_KEY;
    else process.env.REBRICKABLE_API_KEY = prevRebrickableKey;
    if (prevLocalDisabled === undefined) delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
    else process.env.LEGO_LOCAL_CATALOG_DISABLED = prevLocalDisabled;
  }
});

test('sanitizeRebrickableApiKey cleans quotes/whitespace/key prefixes and api/identify.js logs safe HTTP 401 diagnostics without leaking the key', async () => {
  assert.equal(sanitizeRebrickableApiKey('  abcdef1234567890  '), 'abcdef1234567890');
  assert.equal(sanitizeRebrickableApiKey('"abcdef1234567890"'), 'abcdef1234567890');
  assert.equal(sanitizeRebrickableApiKey("'key abcdef1234567890'"), 'abcdef1234567890');
  assert.equal(
    sanitizeRebrickableApiKey('  REBRICKABLE_API_KEY="key key abcdef1234567890"  '),
    'abcdef1234567890'
  );
  assert.equal(
    sanitizeRebrickableApiKey('Authorization: key abcdef1234567890'),
    'abcdef1234567890'
  );
  assert.equal(sanitizeRebrickableApiKey('  ""  '), '');

  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;
  const prevRebrickableKey = process.env.REBRICKABLE_API_KEY;
  const prevLocalDisabled = process.env.LEGO_LOCAL_CATALOG_DISABLED;

  process.env.GEMINI_API_KEY = 'test-gemini-key-1234567890';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  const hasImagePart = (reqBody) =>
    (reqBody?.contents?.[0]?.parts || []).some((p) => Boolean(p?.inlineData));

  const step1LegoPayload = {
    visualNotes: 'Žltý LEGO City bager 60420 na stole.',
    isMachine: true,
    isToyOrModel: true,
    brand: 'LEGO',
    model: '60420',
    exactName: 'LEGO 60420',
    machineType: 'pásové rýpadlo',
    confidence: 'high',
    legoSeries: 'City',
    legoSetNumber: '60420',
    legoReleaseYear: null,
    legoSearchQuery: 'yellow construction excavator',
  };

  const step2LegoPayload = {
    visualClues: {
      markingsAndLogos: 'Logo LEGO',
      colorSchemeAndDesign: 'Žltý LEGO bager',
      chassisAndWorkPart: 'Pásy a rýpadlové rameno z kociek',
      environmentAndScale: 'Hračka na stole',
    },
    brand: 'LEGO',
    model: '60420',
    name: 'LEGO 60420',
    exactName: 'LEGO 60420',
    status: 'ok',
    confidence: 'high',
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: true,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: 'LEGO',
    toyDimensions: '',
    legoSeries: 'City',
    legoSetNumber: '60420',
    legoReleaseYear: 2024,
    legoInfo: 'City 60420 (2024)',
    detectedObjectLabel: 'pásové rýpadlo',
    categoryEmoji: '🧸',
    colorName: 'Žltá',
    colorHex: '#FFB800',
    shortDescription: 'Žltý LEGO bager.',
    detailedDescription: '',
    chassis: '',
    weight: '',
    capacityOrReach: '',
    stats: [],
  };

  try {
    // Case 1: Dirty env var (spaces + quotes + REBRICKABLE_API_KEY= + "key ") sends exact "Authorization: key <clean>" and trailing "/" URLs
    resetRebrickableThemeCacheForTests();
    const secretToken = '0123456789abcdef0123456789abcdef';
    process.env.REBRICKABLE_API_KEY = `  "REBRICKABLE_API_KEY=key ${secretToken}"  `;
    const seenAuthHeaders = [];
    const seenUrls = [];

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
      if (u.includes('rebrickable.com/api/v3/lego/')) {
        seenAuthHeaders.push(init?.headers?.Authorization);
        seenUrls.push(u);
        if (u.includes('/sets/60420-1/')) {
          return new Response(
            JSON.stringify({
              set_num: '60420-1',
              name: 'Yellow Construction Excavator',
              year: 2024,
              theme_id: 52,
              num_parts: 633,
            }),
            { status: 200 }
          );
        }
        if (u.includes('/themes/52/')) {
          return new Response(
            JSON.stringify({ id: 52, name: 'City', parent_id: null }),
            { status: 200 }
          );
        }
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const payload = hasImagePart(JSON.parse(init.body))
          ? step1LegoPayload
          : step2LegoPayload;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const resOk = makeRes();
    await identifyHandler(makeReq(), resOk);
    assert.equal(resOk.out.statusCode, 200);
    assert.equal(seenAuthHeaders.length, 2);
    for (const h of seenAuthHeaders) {
      assert.equal(h, `key ${secretToken}`);
    }
    for (const u of seenUrls) {
      const pathPart = u.split('?')[0];
      assert.ok(pathPart.endsWith('/'), `Expected trailing slash on Rebrickable URL: ${u}`);
    }
    assert.equal(resOk.out.body.result.legoInfo, 'City 60420 (2024)');

    // Case 2: Rebrickable HTTP 401 records key length & detail safely in diagnosticNotes without leaking the key
    resetRebrickableThemeCacheForTests();
    process.env.REBRICKABLE_API_KEY = `key ${secretToken}`;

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
      if (u.includes('rebrickable.com/api/v3/lego/')) {
        return new Response(JSON.stringify({ detail: 'Invalid key' }), { status: 401 });
      }
      if (
        u.includes('gemini-4-neon:generateContent') ||
        u.includes('gemini-4-hydrogen:generateContent')
      ) {
        const payload = hasImagePart(JSON.parse(init.body))
          ? step1LegoPayload
          : step2LegoPayload;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${u}`);
    };

    const res401 = makeRes();
    await identifyHandler(makeReq(), res401);
    assert.equal(res401.out.statusCode, 200);
    assert.equal(res401.out.body.pipeline.rebrickable.status, 'error');
    const diagText = (res401.out.body.diagnosticNotes || []).join('\n');
    assert.match(diagText, /HTTP 401, len=32, detail="Invalid key"/);
    assert.ok(!diagText.includes(secretToken), 'Diagnostic notes must NEVER leak the Rebrickable key');
    assert.equal(res401.out.body.result.legoSeries, 'City');
    assert.equal(res401.out.body.result.legoSetNumber, '60420');
    assert.equal(res401.out.body.result.legoReleaseYear, null);
  } finally {
    resetRebrickableThemeCacheForTests();
    globalThis.fetch = prevFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
    if (prevWebKey === undefined) delete process.env.FIREBASE_WEB_API_KEY;
    else process.env.FIREBASE_WEB_API_KEY = prevWebKey;
    if (prevDelay === undefined) delete process.env.GEMINI_RETRY_DELAY_MS;
    else process.env.GEMINI_RETRY_DELAY_MS = prevDelay;
    if (prevRebrickableKey === undefined) delete process.env.REBRICKABLE_API_KEY;
    else process.env.REBRICKABLE_API_KEY = prevRebrickableKey;
    if (prevLocalDisabled === undefined) delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
    else process.env.LEGO_LOCAL_CATALOG_DISABLED = prevLocalDisabled;
  }
});

test('isOnWifi() detects offline, cellular, wifi/ethernet, and unsupported Network Information API', () => {
  // 1. Offline always returns false, even if connection.type still reports wifi
  assert.equal(isOnWifi({ onLine: false }), false);
  assert.equal(
    isOnWifi({ onLine: false, connection: { type: 'wifi' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: false, connection: { type: 'ethernet' } }),
    false
  );

  // 2. Online on cellular or other non-Wi-Fi connections returns false
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'cellular' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'CELLULAR' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'none' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'bluetooth' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'wimax' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, webkitConnection: { type: 'cellular' } }),
    false
  );
  assert.equal(
    isOnWifi({ onLine: true, mozConnection: { type: 'cellular' } }),
    false
  );

  // 3. Online on Wi-Fi or Ethernet returns true
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'wifi' } }),
    true
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'WIFI' } }),
    true
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'ethernet' } }),
    true
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: ' Ethernet ' } }),
    true
  );

  // 4. Unsupported API (e.g. iOS Safari, desktop browsers without connection.type) returns null (never blocks)
  assert.equal(isOnWifi({ onLine: true }), null);
  assert.equal(isOnWifi({ onLine: true, connection: {} }), null);
  assert.equal(
    isOnWifi({ onLine: true, connection: { effectiveType: '4g' } }),
    null
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: 'unknown' } }),
    null
  );
  assert.equal(
    isOnWifi({ onLine: true, connection: { type: '' } }),
    null
  );
  assert.equal(isOnWifi(null), null);

  // 5. Integration check: App.jsx checks isOnWifi() and opens AnalyzeModal no-wifi choice before calling AI
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /const wifiState = isOnWifi\(\)/);
  assert.match(appSrc, /if \(wifiState === false\)/);
  assert.match(appSrc, /reviewMode: 'no-wifi'/);
  assert.match(appSrc, /onParkWithoutAi=\{handleParkDraftWithoutAi\}/);

  const modalSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(modalSrc, /draft\.reviewMode === 'no-wifi'/);
  assert.match(modalSrc, /const canUseMobileData = Boolean\(isOnline\)/);
  assert.match(modalSrc, /id="btn-nowifi-park"/);
  assert.match(modalSrc, /\{canUseMobileData && \(/);
  assert.match(modalSrc, /id="btn-nowifi-continue-ai"/);
});

function createMockLocalStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
}

test('removeEntriesByIdFromMachine strips deleted entries, promotes cover, and returns null when empty', () => {
  const multi = normalizeMachineRecord({
    id: 'm-multi-1',
    exactName: 'CAT 320',
    group: 'stavba',
    category: 'Bagre',
    createdAt: 2000,
    photo: 'https://example.com/e1.jpg',
    imageUrl: 'https://example.com/e1.jpg',
    location: 'Poprad',
    entries: [
      {
        id: 'e-1',
        imageUrl: 'https://example.com/e1.jpg',
        photo: 'https://example.com/e1.jpg',
        location: 'Poprad',
        createdAt: 2000,
      },
      {
        id: 'e-2',
        imageUrl: 'https://example.com/e2.jpg',
        photo: 'https://example.com/e2.jpg',
        location: 'Kežmarok',
        createdAt: 1000,
      },
    ],
  });

  const afterRemoveCover = removeEntriesByIdFromMachine(multi, new Set(['e-1']));
  assert.equal(afterRemoveCover.entries.length, 1);
  assert.equal(afterRemoveCover.entries[0].id, 'e-2');
  assert.equal(afterRemoveCover.imageUrl, 'https://example.com/e2.jpg');
  assert.equal(afterRemoveCover.location, 'Kežmarok');

  // Unmatched ID leaves record untouched
  const unchanged = removeEntriesByIdFromMachine(multi, new Set(['e-unknown']));
  assert.equal(unchanged, multi);

  // Removing all entries signals whole-machine deletion (null)
  assert.equal(removeEntriesByIdFromMachine(multi, new Set(['e-1', 'e-2'])), null);
});

test('pending delete queue masks deleted machines, single deleted entries, and clearAllBefore per uid without cross-account leakage', () => {
  const mockStorage = createMockLocalStorage();
  setPendingStorageForTests(mockStorage);

  try {
    setLastSyncedUid('uid-a', mockStorage);
    assert.equal(getLastSyncedUid(mockStorage), 'uid-a');

    const m1 = normalizeMachineRecord({
      id: 'm-1',
      exactName: 'JCB 3CX',
      group: 'stavba',
      category: 'Bagre',
      photo: 'data:image/jpeg;base64,AAA',
      createdAt: 1000,
    });
    const m2 = normalizeMachineRecord({
      id: 'm-2',
      exactName: 'CAT 320',
      group: 'stavba',
      category: 'Bagre',
      photo: 'https://example.com/a.jpg',
      createdAt: 2000,
      entries: [
        { id: 'e-a', imageUrl: 'https://example.com/a.jpg', photo: 'https://example.com/a.jpg', createdAt: 2000 },
        { id: 'e-b', imageUrl: 'https://example.com/b.jpg', photo: 'https://example.com/b.jpg', createdAt: 1500 },
      ],
    });
    const m3 = normalizeMachineRecord({
      id: 'm-3',
      exactName: 'Tatra Phoenix',
      group: 'nakladiaky',
      category: 'Sklápače',
      photo: 'data:image/jpeg;base64,CCC',
      createdAt: 5000,
    });

    queuePendingMachineDelete('uid-a', 'm-1', {
      storagePaths: ['users/uid-a/machines/m-1/e-1.jpg'],
    }, mockStorage);
    queuePendingEntryDelete('uid-a', 'm-2', 'e-a', {
      storagePaths: ['users/uid-a/machines/m-2/e-a.jpg'],
    }, mockStorage);

    // Account A sees m-1 hidden and e-a removed from m-2
    const filteredA = applyPendingDeletesToList('uid-a', [m1, m2, m3], mockStorage);
    assert.deepEqual(
      filteredA.map((m) => m.id),
      ['m-3', 'm-2']
    );
    const filteredM2 = filteredA.find((m) => m.id === 'm-2');
    assert.equal(filteredM2.entries.length, 1);
    assert.equal(filteredM2.entries[0].id, 'e-b');

    // Account B is completely unaffected by Account A's tombstones
    const filteredB = applyPendingDeletesToList('uid-b', [m1, m2, m3], mockStorage);
    assert.equal(filteredB.length, 3);
    assert.equal(filteredB.find((m) => m.id === 'm-2').entries.length, 2);

    // clearAllBefore hides machines created <= cutoff while preserving newer machines
    queuePendingClearAll('uid-a', { machineIds: ['m-2'], clearedAt: 3000 }, mockStorage);
    const afterClear = applyPendingDeletesToList('uid-a', [m1, m2, m3], mockStorage);
    assert.deepEqual(
      afterClear.map((m) => m.id),
      ['m-3']
    );
  } finally {
    setPendingStorageForTests(null);
  }
});

test('flushPendingDeletes handles offline queuing, online Firestore sync, multi-device entry merge, clearAllBefore, Storage cleanup, and error classification', async () => {
  const mockStorage = createMockLocalStorage();
  setPendingStorageForTests(mockStorage);

  try {
    const uid = 'uid-flush-test';

    // 1. Queue whole-machine delete + single-entry delete + clearAllBefore
    queuePendingMachineDelete(
      uid,
      'm-del',
      {
        storagePaths: [
          `users/${uid}/machines/m-del/e1.jpg`,
          `users/${uid}/machines/m-del/e1_thumb.jpg`,
        ],
      },
      mockStorage
    );
    queuePendingEntryDelete(
      uid,
      'm-multi',
      'entry-old',
      {
        storagePaths: [`users/${uid}/machines/m-multi/entry-old.jpg`],
      },
      mockStorage
    );

    // Offline -> does not call Firestore, stays queued
    let deleteCalls = [];
    const offlineRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: false,
      deleteDocFn: async (id) => deleteCalls.push(id),
    });
    assert.equal(offlineRes.status, 'queued');
    assert.equal(offlineRes.remainingCount, 2);
    assert.equal(deleteCalls.length, 0);

    // Online -> deletes m-del, merges entry-old removal onto latest cloud doc (preserving entry-new added on another device!), cleans Storage
    deleteCalls = [];
    const setCalls = [];
    const deletedStoragePaths = [];

    const onlineRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: true,
      deleteDocFn: async (id) => {
        deleteCalls.push(id);
      },
      getDocFn: async (id) => ({
        exists: () => id === 'm-multi',
        data: () => ({
          exactName: 'Liebherr R920',
          group: 'stavba',
          category: 'Bagre',
          createdAt: 4000,
          imageUrl: `https://firebasestorage.googleapis.com/v0/b/demo/o/users%2F${uid}%2Fmachines%2Fm-multi%2Fentry-new.jpg?alt=media`,
          entries: [
            {
              id: 'entry-new',
              imageUrl: `https://firebasestorage.googleapis.com/v0/b/demo/o/users%2F${uid}%2Fmachines%2Fm-multi%2Fentry-new.jpg?alt=media`,
              createdAt: 4500,
            },
            {
              id: 'entry-old',
              imageUrl: `https://firebasestorage.googleapis.com/v0/b/demo/o/users%2F${uid}%2Fmachines%2Fm-multi%2Fentry-old.jpg?alt=media`,
              createdAt: 4000,
            },
          ],
        }),
      }),
      setDocFn: async (id, payload) => {
        setCalls.push({ id, payload });
      },
      deleteStorageFn: async (storagePath) => {
        deletedStoragePaths.push(storagePath);
      },
    });

    assert.equal(onlineRes.status, 'synced');
    assert.equal(onlineRes.remainingCount, 0);
    assert.deepEqual(deleteCalls, ['m-del']);
    assert.equal(setCalls.length, 1);
    assert.equal(setCalls[0].id, 'm-multi');
    assert.deepEqual(
      setCalls[0].payload.entries.map((e) => e.id),
      ['entry-new']
    );
    // Allow best-effort microtask to finish
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(
      deletedStoragePaths.sort(),
      [
        `users/${uid}/machines/m-del/e1.jpg`,
        `users/${uid}/machines/m-del/e1_thumb.jpg`,
        `users/${uid}/machines/m-multi/entry-old.jpg`,
      ].sort()
    );

    // 2. clearAllBefore deletes only docs with createdAt <= cutoff and leaves newer docs intact
    queuePendingClearAll(uid, { machineIds: ['m-old'], clearedAt: 5000 }, mockStorage);
    const clearDeleteCalls = [];
    const clearRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: true,
      getDocsFn: async () => ({
        docs: [
          { id: 'm-old', data: () => ({ createdAt: 2000 }) },
          { id: 'm-other-device', data: () => ({ createdAt: 4999 }) },
          { id: 'm-brand-new', data: () => ({ createdAt: 6000 }) },
        ],
      }),
      deleteDocFn: async (id) => {
        clearDeleteCalls.push(id);
      },
    });
    assert.equal(clearRes.status, 'synced');
    assert.deepEqual(clearDeleteCalls.sort(), ['m-old', 'm-other-device']);
    assert.equal(readPendingSyncOps(uid, mockStorage).clearAllBefore, null);

    // 3. Permanent error (permission-denied) surfaces error while keeping tombstone queued
    queuePendingMachineDelete(uid, 'm-denied', {}, mockStorage);
    const deniedRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: true,
      deleteDocFn: async () => {
        const err = new Error('Missing permissions');
        err.code = 'permission-denied';
        throw err;
      },
    });
    assert.equal(deniedRes.status, 'error');
    assert.match(deniedRes.message, /Firestore nemá povolený prístup/);
    assert.ok(readPendingSyncOps(uid, mockStorage).deletedMachines['m-denied']);

    // 4. Transient error (unavailable) returns queued for automatic retry
    queuePendingMachineDelete(uid, 'm-transient', {}, mockStorage);
    const transientRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: true,
      deleteDocFn: async (id) => {
        const err = new Error('Network error');
        err.code = id === 'm-denied' ? 'permission-denied' : 'unavailable';
        throw err;
      },
    });
    assert.equal(transientRes.status, 'error'); // because m-denied is permanent
    // Clear m-denied and verify m-transient alone returns queued
    const ops = readPendingSyncOps(uid, mockStorage);
    delete ops.deletedMachines['m-denied'];
    mockStorage.setItem(
      'garaz_pending_sync_ops_v1',
      JSON.stringify({ [uid]: ops })
    );
    const onlyTransientRes = await flushPendingDeletes(uid, {
      storage: mockStorage,
      online: true,
      deleteDocFn: async () => {
        const err = new Error('Offline');
        err.code = 'unavailable';
        throw err;
      },
    });
    assert.equal(onlyTransientRes.status, 'queued');
    assert.equal(onlyTransientRes.remainingCount, 1);
  } finally {
    setPendingStorageForTests(null);
  }
});

test('extractStoragePathFromUrl and deleteStoragePathsBestEffort scope safely to user machine paths and ignore errors', async () => {
  const uid = 'user-42';
  const encodedUrl =
    'https://firebasestorage.googleapis.com/v0/b/garaz-strojov.appspot.com/o/users%2Fuser-42%2Fmachines%2Fm-1%2Fentry_1.jpg?alt=media&token=abc';
  assert.equal(
    extractStoragePathFromUrl(encodedUrl, uid),
    'users/user-42/machines/m-1/entry_1.jpg'
  );
  // Rejects data URLs, other UIDs, and non-machine paths
  assert.equal(extractStoragePathFromUrl('data:image/jpeg;base64,AAAA', uid), null);
  assert.equal(extractStoragePathFromUrl(encodedUrl, 'other-uid'), null);
  assert.equal(extractStoragePathFromUrl('https://example.com/cat.jpg', uid), null);

  const paths = extractStoragePathsFromMachine(
    {
      id: 'm-1',
      imageUrl: encodedUrl,
      thumbUrl:
        'https://firebasestorage.googleapis.com/v0/b/garaz-strojov.appspot.com/o/users%2Fuser-42%2Fmachines%2Fm-1%2Fentry_1_thumb.jpg?alt=media',
      entries: [
        {
          id: 'e1',
          imageUrl: encodedUrl,
          thumbUrl:
            'https://firebasestorage.googleapis.com/v0/b/garaz-strojov.appspot.com/o/users%2Fuser-42%2Fmachines%2Fm-1%2Fentry_1_thumb.jpg?alt=media',
        },
      ],
    },
    uid
  );
  assert.deepEqual(paths.sort(), [
    'users/user-42/machines/m-1/entry_1.jpg',
    'users/user-42/machines/m-1/entry_1_thumb.jpg',
  ]);

  // Best-effort deletion never throws even if Storage rejects with object-not-found
  const attempted = [];
  await deleteStoragePathsBestEffort(paths, {
    online: true,
    deleteFn: async (p) => {
      attempted.push(p);
      throw Object.assign(new Error('Not found'), { code: 'storage/object-not-found' });
    },
  });
  assert.equal(attempted.length, 2);
});

test('upgradeMachineMediaInBackground aborts if deleted during upload, uses updateDoc (never setDoc), and prevents resurrection', async () => {
  resetStorageAvailabilityForTests();
  const mockStorage = createMockLocalStorage();
  setPendingStorageForTests(mockStorage);

  try {
    const uid = 'uid-bg-race';
    const machine = normalizeMachineRecord({
      id: 'm-race-1',
      exactName: 'Komatsu PC210',
      group: 'stavba',
      category: 'Bagre',
      createdAt: 1000,
      imageUrl: 'data:image/jpeg;base64,FULL',
      photo: 'data:image/jpeg;base64,FULL',
      thumbUrl: 'data:image/jpeg;base64,THUMB',
      entries: [
        {
          id: 'e-race-1',
          imageUrl: 'data:image/jpeg;base64,FULL',
          photo: 'data:image/jpeg;base64,FULL',
          thumbUrl: 'data:image/jpeg;base64,THUMB',
          createdAt: 1000,
        },
      ],
    });

    // Scenario 1: Machine is deleted WHILE Storage upload is in flight -> MUST NOT write to Firestore and MUST clean up uploaded Storage files
    let updateCalled = false;
    const cleanedPaths = [];
    const res1 = await upgradeMachineMediaInBackground(
      machine,
      uid,
      { imageDataUrl: 'data:image/jpeg;base64,FULL', thumbDataUrl: 'data:image/jpeg;base64,THUMB' },
      {
        storage: mockStorage,
        uploadFn: async (storagePath) => {
          // Simulate user deleting the machine mid-upload
          queuePendingMachineDelete(uid, machine.id, {}, mockStorage);
          return `https://firebasestorage.googleapis.com/v0/b/demo/o/${encodeURIComponent(storagePath)}?alt=media`;
        },
        readLocalFn: async () => null,
        updateDocFn: async () => {
          updateCalled = true;
        },
        deleteStorageFn: async (p) => {
          cleanedPaths.push(p);
        },
      }
    );
    assert.equal(res1, false);
    assert.equal(updateCalled, false);
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(cleanedPaths.length > 0, 'Orphaned Storage upload should be cleaned up');

    // Scenario 2: Machine still exists -> updates Firestore via updateDocFn cleanly
    setPendingStorageForTests(createMockLocalStorage());
    const activeStorage = createMockLocalStorage();
    setPendingStorageForTests(activeStorage);
    let updatedPatch = null;
    const res2 = await upgradeMachineMediaInBackground(
      machine,
      uid,
      { imageDataUrl: 'data:image/jpeg;base64,FULL', thumbDataUrl: 'data:image/jpeg;base64,THUMB' },
      {
        storage: activeStorage,
        uploadFn: async (storagePath) =>
          `https://firebasestorage.googleapis.com/v0/b/demo/o/${encodeURIComponent(storagePath)}?alt=media`,
        readLocalFn: async () => machine,
        writeLocalFn: async () => {},
        updateDocFn: async (_id, patch) => {
          updatedPatch = patch;
        },
      }
    );
    assert.equal(res2, true);
    assert.ok(updatedPatch?.imageUrl?.startsWith('https://firebasestorage.googleapis.com/'));
    assert.ok(updatedPatch?.thumbUrl?.startsWith('https://firebasestorage.googleapis.com/'));

    // Source-level regression guards:
    // - syncUserGarage must NEVER re-upload local cache items back to cloud
    // - upgradeMachineMediaInBackground must use updateDoc (not setDoc)
    // - App.jsx must clear local cache on logout, guard bootstrap, and flush pending deletes on online
    const dbSrc = fs.readFileSync(path.join(rootDir, 'src/db.js'), 'utf8');
    assert.doesNotMatch(dbSrc, /unsyncedUserMachines/);
    assert.doesNotMatch(dbSrc, /uploadMachinesSafely/);
    assert.match(dbSrc, /updateDoc\(doc\(firestoreDb, 'users', uid, 'machines', id\), patch\)/);

    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
    assert.match(appSrc, /clearLocalSessionCacheOnLogout/);
    assert.match(appSrc, /deleteMachineEntryFromDB/);
    assert.match(appSrc, /flushPendingDeletes/);
    assert.match(appSrc, /hasSyncedOrMutatedRef/);
  } finally {
    setPendingStorageForTests(null);
    resetStorageAvailabilityForTests();
  }
});

test('getIdentificationMatchStatus returns green/yellow dot accurately for AI confidence, LEGO Rebrickable verification, legacy records, manual edits, and multi-photo entries', () => {
  // 1. High confidence real machine -> green
  const highReal = normalizeMachineRecord({
    id: 'm-high',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,A',
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'JCB 4CX',
    },
  });
  assert.equal(getIdentificationMatchStatus(highReal).color, 'green');
  assert.equal(getIdentificationMatchStatus(highReal).status, 'matched');

  // 2. Medium / low confidence -> yellow
  const medReal = normalizeMachineRecord({
    id: 'm-med',
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,A',
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'medium',
      visualClues: 'Bager bez štítku',
    },
  });
  assert.equal(getIdentificationMatchStatus(medReal).color, 'yellow');
  assert.equal(getIdentificationMatchStatus(medReal).status, 'review');

  // 3. Legacy machine without aiDiagnostics -> yellow
  const legacyNoDiag = normalizeMachineRecord({
    id: 'm-legacy',
    exactName: 'Tatra 815',
    group: 'nakladiaky',
    category: 'Sklápače',
    photo: 'data:image/jpeg;base64,B',
  });
  assert.equal(getIdentificationMatchStatus(legacyNoDiag).color, 'yellow');
  assert.equal(getIdentificationMatchStatus(legacyNoDiag).reason, 'missing_diagnostics');

  // 4. LEGO toy: high confidence + Rebrickable matched (explicit or via diagnosticNotes) -> green
  const legoMatched = normalizeMachineRecord({
    id: 'm-lego-ok',
    exactName: 'LEGO City Yellow Construction Excavator',
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,C',
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'LEGO City 60420',
      diagnosticNotes: ['Rebrickable katalóg: zhoda 60420-1 (City 2024) (120 ms)'],
    },
  });
  assert.equal(legoMatched.aiDiagnostics.rebrickableStatus, 'matched');
  assert.equal(getIdentificationMatchStatus(legoMatched).color, 'green');
  assert.equal(getIdentificationMatchStatus(legoMatched).reason, 'lego_matched');

  // 5. LEGO toy: high confidence + Rebrickable no_match / error -> yellow
  const legoNoMatch = normalizeMachineRecord({
    id: 'm-lego-miss',
    exactName: 'LEGO City Yellow Construction Excavator',
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,C',
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'LEGO bager',
      diagnosticNotes: ['Rebrickable katalóg: bez jednoznačnej zhody (150 ms)'],
    },
  });
  assert.equal(legoNoMatch.aiDiagnostics.rebrickableStatus, 'no_match');
  assert.equal(getIdentificationMatchStatus(legoNoMatch).color, 'yellow');
  assert.equal(getIdentificationMatchStatus(legoNoMatch).reason, 'lego_unverified');

  // 6. LEGO toy: high confidence + Rebrickable skipped (no key) -> green
  const legoSkipped = normalizeMachineRecord({
    id: 'm-lego-skip',
    exactName: 'LEGO Technic Crane',
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    group: 'stavba',
    category: 'Žeriavy a plošiny',
    photo: 'data:image/jpeg;base64,C',
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'LEGO Technic 42146',
      rebrickableStatus: 'skipped_no_key',
    },
  });
  assert.equal(getIdentificationMatchStatus(legoSkipped).color, 'green');

  // 7. Manually verified overrides yellow -> green and persists through prepareMachineForFirestore
  const manualOk = normalizeMachineRecord({
    id: 'm-manual',
    exactName: 'Tatra 815',
    group: 'nakladiaky',
    category: 'Sklápače',
    photo: 'data:image/jpeg;base64,B',
    manuallyVerified: true,
  });
  assert.equal(getIdentificationMatchStatus(manualOk).color, 'green');
  assert.equal(getIdentificationMatchStatus(manualOk).reason, 'manual');
  const prepared = prepareMachineForFirestore(manualOk, 'uid-1');
  assert.equal(prepared.manuallyVerified, true);
  assert.equal(prepared.entries[0].manuallyVerified, true);

  // 8. Multi-photo machine evaluates cover on MachineCard and each activeEntry independently in detail
  const multi = normalizeMachineRecord({
    id: 'm-multi-match',
    exactName: 'Komatsu PC138US',
    group: 'stavba',
    category: 'Bagre',
    photo: 'https://example.com/1.jpg',
    imageUrl: 'https://example.com/1.jpg',
    entries: [
      {
        id: 'e-green',
        imageUrl: 'https://example.com/1.jpg',
        photo: 'https://example.com/1.jpg',
        aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'high', visualClues: 'PC138US' },
      },
      {
        id: 'e-yellow',
        imageUrl: 'https://example.com/2.jpg',
        photo: 'https://example.com/2.jpg',
        aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low', visualClues: 'Z diaľky' },
      },
    ],
  });
  assert.equal(getIdentificationMatchStatus(multi).color, 'green');
  assert.equal(getIdentificationMatchStatus(multi, multi.entries[0]).color, 'green');
  assert.equal(getIdentificationMatchStatus(multi, multi.entries[1]).color, 'yellow');
});

test('imageUrlToAiBase64 decodes inline data URLs and fetched remote blobs, and match dot / re-identify UI is wired across components', async () => {
  // 1. Inline data URL
  const inlineRes = await imageUrlToAiBase64('data:image/jpeg;base64,SGVsbG8=');
  assert.equal(inlineRes.aiBase64, 'SGVsbG8=');
  assert.equal(inlineRes.mimeType, 'image/jpeg');

  // 2. Remote URL via fetch fallback (no DOM canvas in Node)
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    blob: async () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' }),
  });
  try {
    const remoteRes = await imageUrlToAiBase64(
      'https://firebasestorage.googleapis.com/v0/b/demo/o/users%2Fu1%2Fmachines%2Fm1%2Fe1.jpg?alt=media'
    );
    assert.equal(remoteRes.aiBase64, 'AQIDBA==');
    assert.equal(remoteRes.mimeType, 'image/jpeg');
  } finally {
    globalThis.fetch = prevFetch;
  }

  // 3. UI & wiring assertions
  const cardSrc = fs.readFileSync(path.join(rootDir, 'src/components/MachineCard.jsx'), 'utf8');
  assert.match(cardSrc, /getIdentificationMatchStatus/);
  assert.match(cardSrc, /data-match-dot=\{matchStatus\.color\}/);
  assert.match(cardSrc, /top-2 right-2/);
  assert.match(cardSrc, /bottom-1\.5 right-1\.5/);

  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /getIdentificationMatchStatus/);
  assert.match(detailSrc, /data-detail-match-dot=\{matchStatus\.color\}/);
  assert.match(detailSrc, /data-reidentify-banner="true"/);
  assert.match(detailSrc, /id="btn-reidentify-machine"/);
  assert.match(detailSrc, /Identifikovať znova/);

  const analyzeSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(analyzeSrc, /draft\.isReidentifying/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /const handleReidentifyMachine = useCallback/);
  assert.match(appSrc, /onReidentify=\{\(m, entryIdx = 0\) =>/);
  assert.match(appSrc, /manuallyVerified: isManualEditSave \? true : false/);
});

test('originalPhotoUrl upload, Firestore persistence, and deletion on machine removal (plus 20 MB storage.rules)', async () => {
  assert.equal(MAX_ORIGINAL_FILE_BYTES, 20 * 1024 * 1024);
  resetStorageAvailabilityForTests();

  // 1. Canonical path & collision-safe path for merged photos
  assert.equal(
    buildOriginalStoragePath('uid-9', 'machine-42'),
    'users/uid-9/originals/machine-42.jpg'
  );
  assert.equal(
    buildOriginalStoragePath('uid-9', 'machine-42', {
      entryId: 'entry-2',
      existingPaths: ['users/uid-9/originals/machine-42.jpg'],
    }),
    'users/uid-9/originals/machine-42/entry-2.jpg'
  );

  // 2. uploadMachineMediaToStorage uploads optimized image + thumb AND uncompressed original blob
  const rawOriginalBlob = new Blob([new Uint8Array(4096)], { type: 'image/jpeg' });
  const uploadedOptimizedPaths = [];
  const uploadedOriginalCalls = [];
  const sampleMachine = {
    id: 'machine-orig-1',
    exactName: 'Liebherr R 926',
    group: 'stavba',
    category: 'Bagre',
    imageUrl: 'data:image/jpeg;base64,OPTJPG',
    thumbUrl: 'data:image/jpeg;base64,THUMBJPG',
    captureSource: 'camera',
    createdAt: 9000,
  };

  const upgraded = await uploadMachineMediaToStorage(
    sampleMachine,
    'uid-orig',
    { originalFile: rawOriginalBlob, captureSource: 'camera' },
    {
      timeoutMs: 1000,
      originalTimeoutMs: 1000,
      uploadFn: async (storagePath) => {
        uploadedOptimizedPaths.push(storagePath);
        return `https://storage.example/${storagePath}`;
      },
      uploadOriginalFn: async (storagePath, blob, contentType) => {
        uploadedOriginalCalls.push({ storagePath, size: blob.size, contentType });
        return `https://storage.example/${storagePath}`;
      },
    }
  );

  assert.equal(uploadedOptimizedPaths.length, 2);
  assert.equal(uploadedOriginalCalls.length, 1);
  assert.equal(
    uploadedOriginalCalls[0].storagePath,
    'users/uid-orig/originals/machine-orig-1.jpg'
  );
  assert.equal(uploadedOriginalCalls[0].size, 4096);
  assert.equal(uploadedOriginalCalls[0].contentType, 'image/jpeg');
  assert.equal(
    upgraded.originalPhotoUrl,
    'https://storage.example/users/uid-orig/originals/machine-orig-1.jpg'
  );
  assert.equal(upgraded.originalFileSize, 4096);
  assert.equal(
    upgraded.originalStoragePath,
    'users/uid-orig/originals/machine-orig-1.jpg'
  );
  assert.equal(upgraded.captureSource, 'camera');
  assert.equal(
    upgraded.entries[0].originalPhotoUrl,
    'https://storage.example/users/uid-orig/originals/machine-orig-1.jpg'
  );

  // 3. prepareMachineForFirestore persists originalPhotoUrl, originalFileSize, captureSource and omits raw Blobs
  const fsDoc = prepareMachineForFirestore(
    { ...upgraded, originalFile: rawOriginalBlob },
    'uid-orig'
  );
  assert.equal(
    fsDoc.originalPhotoUrl,
    'https://storage.example/users/uid-orig/originals/machine-orig-1.jpg'
  );
  assert.equal(fsDoc.originalFileSize, 4096);
  assert.equal(fsDoc.captureSource, 'camera');
  assert.equal(fsDoc.originalFile, undefined);
  assert.equal(fsDoc.entries[0].originalPhotoUrl, upgraded.originalPhotoUrl);
  assert.equal(fsDoc.entries[0].originalFileSize, 4096);
  assert.equal(fsDoc.entries[0].captureSource, 'camera');

  // 4. Merging & removing entries preserve originalPhotoUrl and captureSource per entry
  const merged = buildMergedMachineRecord(upgraded, {
    imageUrl: 'https://storage.example/users/uid-orig/machines/machine-orig-1/e2.jpg',
    originalPhotoUrl:
      'https://storage.example/users/uid-orig/originals/machine-orig-1/e2.jpg',
    originalStoragePath: 'users/uid-orig/originals/machine-orig-1/e2.jpg',
    originalFileSize: 6_200_000,
    captureSource: 'gallery-test',
    createdAt: 10000,
  });
  assert.equal(merged.entries.length, 2);
  assert.equal(merged.captureSource, 'gallery-test');
  assert.equal(merged.originalFileSize, 6_200_000);
  const targets = collectOriginalStorageTargets(merged, 'uid-orig');
  assert.deepEqual(targets.sort(), [
    'users/uid-orig/originals/machine-orig-1.jpg',
    'users/uid-orig/originals/machine-orig-1/e2.jpg',
  ]);
  const afterRemoveCover = removeEntryFromMachine(merged, 0);
  assert.equal(afterRemoveCover.captureSource, 'camera');
  assert.equal(afterRemoveCover.originalFileSize, 4096);

  // 5. deleteMachineFromDB deletes Firestore doc AND corresponding original(s) from Firebase Storage
  const deletedDocs = [];
  const deletedOriginals = [];
  await deleteMachineFromDB(merged.id, 'uid-orig', {
    machine: merged,
    skipIndexedDB: true,
    skipTombstone: true,
    deleteDocFn: async (uid, id) => {
      deletedDocs.push({ uid, id });
    },
    deleteFn: async (target) => {
      deletedOriginals.push(target);
    },
  });
  assert.deepEqual(deletedDocs, [{ uid: 'uid-orig', id: 'machine-orig-1' }]);
  assert.deepEqual(deletedOriginals.sort(), [
    'users/uid-orig/originals/machine-orig-1.jpg',
    'users/uid-orig/originals/machine-orig-1/e2.jpg',
  ]);

  // 6. deleteMachineOriginalsFromStorage ignores storage/object-not-found gracefully
  const deletedFallback = await deleteMachineOriginalsFromStorage(
    'nonexistent-machine',
    'uid-orig',
    {
      deleteFn: async () => {
        const err = new Error('Not found');
        err.code = 'storage/object-not-found';
        throw err;
      },
    }
  );
  assert.deepEqual(deletedFallback, []);

  // 7. storage.rules allows up to 20 MB image/* under users/{userId}/originals/
  const rules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
  assert.match(rules, /users\/\{userId\}\/originals\/\{allPaths=\*\*\}/);
  assert.match(rules, /20 \* 1024 \* 1024/);
  assert.match(rules, /request\.resource\.contentType\.matches\('image\/\.\*'\)/);
  resetStorageAvailabilityForTests();
});

test('captureSource assignment, test-mode gallery blocking, ImageCapture.takePhoto(), and lightbox originalPhotoUrl || photoUrl fallback', async () => {
  // 1. normalizeCaptureSource strictly distinguishes 'camera' vs 'gallery-test'
  assert.equal(normalizeCaptureSource('camera'), 'camera');
  assert.equal(normalizeCaptureSource('CAMERA'), 'camera');
  assert.equal(normalizeCaptureSource('gallery-test'), 'gallery-test');
  assert.equal(normalizeCaptureSource('gallery'), null);
  assert.equal(normalizeCaptureSource('file'), null);
  assert.equal(normalizeCaptureSource(null), null);

  // 2. captureFullResCameraBlob uses ImageCapture.takePhoto() when available for full sensor resolution
  const sensorBlob = new Blob([new Uint8Array(8192)], { type: 'image/jpeg' });
  let takePhotoCalls = 0;
  class FakeImageCapture {
    constructor(track) {
      this.track = track;
    }
    async takePhoto() {
      takePhotoCalls += 1;
      return sensorBlob;
    }
  }
  const fakeStream = {
    getVideoTracks: () => [{ id: 'video-track-1' }],
  };
  const captured = await captureFullResCameraBlob({
    stream: fakeStream,
    videoEl: null,
    ImageCaptureCtor: FakeImageCapture,
  });
  assert.equal(takePhotoCalls, 1);
  assert.equal(captured, sensorBlob);

  // 3. Lightbox photo resolver prefers originalPhotoUrl and cleanly falls back to photoUrl / imageUrl / photo
  const withOriginal = resolveMachinePhotoForLightbox({
    id: 'm-lb-1',
    imageUrl: 'https://cdn.example/optimized.jpg',
    originalPhotoUrl: 'https://cdn.example/original-full.jpg',
    originalFileSize: 4_404_019,
  });
  assert.equal(withOriginal.displayUrl, 'https://cdn.example/original-full.jpg');
  assert.equal(withOriginal.fallbackPhotoUrl, 'https://cdn.example/optimized.jpg');
  assert.equal(withOriginal.hasOriginal, true);
  assert.equal(formatFileSizeMb(withOriginal.originalFileSize), '4,2 MB');

  const withoutOriginalPhotoUrl = resolveMachinePhotoForLightbox({
    id: 'm-lb-2',
    photoUrl: 'https://cdn.example/fallback-photo-url.jpg',
  });
  assert.equal(
    withoutOriginalPhotoUrl.displayUrl,
    'https://cdn.example/fallback-photo-url.jpg'
  );
  assert.equal(withoutOriginalPhotoUrl.hasOriginal, false);

  const withoutOriginalImageUrl = resolveMachinePhotoForLightbox({
    id: 'm-lb-3',
    imageUrl: 'https://cdn.example/optimized-only.jpg',
  });
  assert.equal(
    withoutOriginalImageUrl.displayUrl,
    'https://cdn.example/optimized-only.jpg'
  );
  assert.equal(withoutOriginalImageUrl.hasOriginal, false);
  assert.equal(formatFileSizeMb(512_000), '500 KB');
  assert.equal(formatFileSizeMb(0), '');

  // 4. Source checks: captureSource tagging, ui-photo-library gating, and lightbox UI controls
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /captureSource: 'camera'/);
  assert.match(appSrc, /captureSource: 'gallery-test'/);
  assert.match(appSrc, /captureSourceModalOpen && allowFileUpload/);
  assert.match(appSrc, /galleryInput\.disabled = !allowFileUpload/);
  assert.match(appSrc, /name="ui-photo-library"/);

  const camSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/LiveCameraModal.jsx'),
    'utf8'
  );
  assert.match(camSrc, /captureFullResCameraBlob/);
  assert.match(camSrc, /allowFileUpload && onPickFromFile/);
  assert.match(camSrc, /name="ui-photo-library"/);

  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /resolveMachinePhotoForLightbox/);
  assert.match(detailSrc, /id="lightbox-loading-indicator"/);
  assert.match(detailSrc, /id="btn-lightbox-close"/);
  assert.match(detailSrc, /id="btn-lightbox-zoom"/);
  assert.match(detailSrc, /id="btn-lightbox-download-original"/);
  assert.match(detailSrc, /e\.key === 'Escape'/);
  assert.match(detailSrc, /Stiahnuť originál/);
});

test('computeFocusCropRect computes centered 55-60% crop scaled to max 1024px and skips small photos (< 800px)', () => {
  // 1. Landscape 4032x3024 -> 58% center crop (2339x1754) scaled down to 1024x768
  const landscape = computeFocusCropRect(4032, 3024);
  assert.ok(landscape);
  assert.equal(landscape.sw, Math.round(4032 * AI_FOCUS_CROP_RATIO));
  assert.equal(landscape.sh, Math.round(3024 * AI_FOCUS_CROP_RATIO));
  assert.equal(landscape.sx, Math.floor((4032 - landscape.sw) / 2));
  assert.equal(landscape.sy, Math.floor((3024 - landscape.sh) / 2));
  assert.equal(landscape.outWidth, 1024);
  assert.ok(landscape.outHeight <= 1024 && landscape.outHeight >= 760);

  // 2. Portrait 3000x4000 -> height constrained to 1024px
  const portrait = computeFocusCropRect(3000, 4000);
  assert.ok(portrait);
  assert.equal(portrait.outHeight, 1024);
  assert.ok(portrait.outWidth <= 1024 && portrait.outWidth >= 760);
  assert.equal(portrait.sx, Math.floor((3000 - portrait.sw) / 2));
  assert.equal(portrait.sy, Math.floor((4000 - portrait.sh) / 2));

  // 3. Medium photo 1200x900 -> 58% crop is 696x522 (< 1024), must NOT upscale
  const medium = computeFocusCropRect(1200, 900);
  assert.ok(medium);
  assert.equal(medium.sw, 696);
  assert.equal(medium.sh, 522);
  assert.equal(medium.outWidth, 696);
  assert.equal(medium.outHeight, 522);

  // 4. Boundary: one side == 800 px -> still eligible for Focus Crop
  const edgeLandscape = computeFocusCropRect(800, 600);
  assert.ok(edgeLandscape);
  assert.equal(edgeLandscape.outWidth, edgeLandscape.sw);

  const edgePortrait = computeFocusCropRect(600, 800);
  assert.ok(edgePortrait);
  assert.equal(edgePortrait.outHeight, edgePortrait.sh);

  // 5. Small photos (both width and height < 800 px) or invalid dimensions -> null (skip crop)
  assert.equal(computeFocusCropRect(799, 799), null);
  assert.equal(computeFocusCropRect(640, 480), null);
  assert.equal(computeFocusCropRect(320, 240), null);
  assert.equal(computeFocusCropRect(0, 1200), null);
  assert.equal(computeFocusCropRect(1200, -10), null);

  // 6. Ratio clamping to [0.55, 0.60]
  const clampedLow = computeFocusCropRect(2000, 2000, { ratio: 0.2 });
  assert.equal(clampedLow.sw, 1100); // 55%
  const clampedHigh = computeFocusCropRect(2000, 2000, { ratio: 0.9 });
  assert.equal(clampedHigh.sw, 1200); // 60%
});

test('api/identify.js handles optional cropImageBase64 in Step 1, stays 100% backwards-compatible without it, and reports Focus Crop diagnostics', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-focus-crop-key-123456';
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

  // ~6 KB main image base64, ~4.5 KB crop image base64
  const mainB64 = Buffer.alloc(6144, 0x61).toString('base64');
  const cropB64 = Buffer.alloc(4608, 0x62).toString('base64');
  assert.equal(estimateBase64Kb(mainB64), 6);
  assert.equal(estimateBase64Kb(cropB64), 4.5);

  const step1Json = {
    visualNotes: 'Na detailnom výreze je jasne čitateľný štítok Yanmar ViO57-6 na ramene.',
    isMachine: true,
    isToyOrModel: false,
    brand: 'Yanmar',
    model: 'ViO57-6',
    exactName: 'Yanmar ViO57-6',
    machineType: 'pásové rýpadlo',
    confidence: 'high',
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoSearchQuery: null,
  };

  const step2Json = {
    visualClues: {
      markingsAndLogos: 'Yanmar ViO57-6 na ramene',
      colorSchemeAndDesign: 'Žltá kabína Yanmar',
      chassisAndWorkPart: 'Gumené pásy a podkopové rameno',
      environmentAndScale: 'Vonku na stavenisku',
    },
    brand: 'Yanmar',
    model: 'ViO57-6',
    name: 'Yanmar ViO57-6',
    exactName: 'Yanmar ViO57-6',
    status: 'ok',
    confidence: 'high',
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    legoSeries: null,
    legoSetNumber: null,
    legoReleaseYear: null,
    legoInfo: null,
    detectedObjectLabel: 'pásové rýpadlo',
    categoryEmoji: '🚜',
    colorName: 'žltá',
    colorHex: '#FFB800',
    shortDescription: 'Obratný pásový minibager Yanmar ViO57-6 na presné výkopy.',
    detailedDescription: 'Otočí sa takmer na mieste bez presahu zadnej časti!',
    chassis: 'Pásový',
    weight: '5,5 t',
    capacityOrReach: '3,8 m',
    stats: [
      { label: 'Hmotnosť', value: '5,5 t' },
      { label: 'Výkon motora', value: '35 kW' },
      { label: 'Hĺbka výkopu', value: '3,8 m' },
    ],
  };

  const recordedGeminiPayloads = [];
  let geminiCallIdx = 0;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'focus-crop-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const parsedBody = JSON.parse(init?.body || '{}');
      recordedGeminiPayloads.push({ url: u, body: parsedBody });
      const payload = geminiCallIdx % 2 === 0 ? step1Json : step2Json;
      geminiCallIdx += 1;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(payload) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // Case A: Dual-image request WITH Focus Crop
    const resWithCrop = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: {
          imageBase64: mainB64,
          mimeType: 'image/jpeg',
          cropImageBase64: cropB64,
          cropMimeType: 'image/jpeg',
        },
      },
      resWithCrop
    );

    assert.equal(resWithCrop.out.statusCode, 200);
    assert.equal(recordedGeminiPayloads.length, 2);

    // Step 1 uses gemini-4-neon with thinkingLevel: 'low', temperature: 0.1, and 2 inlineData parts
    const step1Call = recordedGeminiPayloads[0];
    assert.match(step1Call.url, /gemini-4-neon/);
    assert.equal(step1Call.body.generationConfig?.thinkingConfig?.thinkingLevel, 'low');
    assert.equal(step1Call.body.generationConfig?.temperature, 0.1);
    const step1Parts = step1Call.body.contents?.[0]?.parts || [];
    const step1Images = step1Parts.filter((p) => Boolean(p.inlineData));
    assert.equal(step1Images.length, 2);
    assert.equal(step1Images[0].inlineData.data, mainB64);
    assert.equal(step1Images[1].inlineData.data, cropB64);
    assert.match(step1Parts[0].text, /Obrázok 1 \(celý záber\)/);
    assert.match(step1Parts[0].text, /Obrázok 2 \(Focus Crop/);

    // Step 2 stays purely text-only (0 images)
    const step2Parts = recordedGeminiPayloads[1].body.contents?.[0]?.parts || [];
    assert.equal(step2Parts.filter((p) => Boolean(p.inlineData)).length, 0);

    // Response exposes Focus Crop diagnostics & KB sizes
    assert.deepEqual(resWithCrop.out.body.inputImages, {
      focusCropUsed: true,
      mainImageKb: 6,
      cropImageKb: 4.5,
      totalImageKb: 10.5,
    });
    assert.deepEqual(resWithCrop.out.body.pipeline.inputImages, resWithCrop.out.body.inputImages);
    assert.ok(
      (resWithCrop.out.body.diagnosticNotes || []).some((n) =>
        /Focus Crop: áno \(hlavný: 6 KB, výrez: 4\.5 KB, spolu: 10\.5 KB\)/.test(n)
      )
    );

    // Case B: Backwards-compatible request WITHOUT cropImageBase64
    recordedGeminiPayloads.length = 0;
    const resWithoutCrop = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: {
          imageBase64: mainB64,
          mimeType: 'image/jpeg',
        },
      },
      resWithoutCrop
    );

    assert.equal(resWithoutCrop.out.statusCode, 200);
    assert.equal(recordedGeminiPayloads.length, 2);
    const singleStep1Parts = recordedGeminiPayloads[0].body.contents?.[0]?.parts || [];
    const singleStep1Images = singleStep1Parts.filter((p) => Boolean(p.inlineData));
    assert.equal(singleStep1Images.length, 1);
    assert.equal(singleStep1Images[0].inlineData.data, mainB64);
    assert.doesNotMatch(singleStep1Parts[0].text, /Obrázok 2 \(Focus Crop/);
    assert.deepEqual(resWithoutCrop.out.body.inputImages, {
      focusCropUsed: false,
      mainImageKb: 6,
      cropImageKb: null,
      totalImageKb: 6,
    });
    assert.ok(
      (resWithoutCrop.out.body.diagnosticNotes || []).some((n) =>
        /Focus Crop: nie \(hlavný: 6 KB\)/.test(n)
      )
    );

    // Diagnostics normalization & UI rendering checks
    const normDiag = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      inputImages: resWithCrop.out.body.inputImages,
    });
    assert.deepEqual(normDiag.inputImages, {
      focusCropUsed: true,
      mainImageKb: 6,
      cropImageKb: 4.5,
      totalImageKb: 10.5,
    });

    const promptNoCrop = buildStep1VisionPrompt({ hasFocusCrop: false });
    const promptWithCrop = buildStep1VisionPrompt({ hasFocusCrop: true });
    assert.doesNotMatch(promptNoCrop, /Obrázok 2 \(Focus Crop/);
    assert.match(promptWithCrop, /Obrázok 2 \(Focus Crop/);

    const diagPanelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagPanelSrc, /data-ai-focus-crop/);
    assert.match(diagPanelSrc, /Focus Crop/);

    const geminiSrc = fs.readFileSync(path.join(rootDir, 'src/gemini.js'), 'utf8');
    assert.match(geminiSrc, /cropImageBase64/);
    assert.match(geminiSrc, /MAX_IDENTIFY_REQUEST_BYTES/);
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

test('Step 1 Evidence-First schema ordering, Central European regional context, split confidence anti-hallucination suppression, and backwards compatibility', () => {
  // 1. Strict Evidence-First property order in STEP1_VISION_SCHEMA
  const topKeys = Object.keys(STEP1_VISION_SCHEMA.properties);
  assert.deepEqual(topKeys.slice(0, 4), [
    'visibleText',
    'visualCues',
    'scaleAssessment',
    'confidence',
  ]);
  assert.equal(STEP1_VISION_SCHEMA.properties.visibleText.type, 'ARRAY');
  assert.deepEqual(
    Object.keys(STEP1_VISION_SCHEMA.properties.visualCues.properties),
    ['chassis', 'workTool', 'dominantColor', 'environment']
  );
  assert.deepEqual(
    Object.keys(STEP1_VISION_SCHEMA.properties.confidence.properties),
    ['typeConfidence', 'brandConfidence', 'modelConfidence']
  );

  // 2. Prompt includes Evidence-First guidance, anti-hallucination rule, and SK/Central Europe brands
  const prompt = buildStep1VisionPrompt({ hasFocusCrop: true });
  for (const expectedToken of [
    'visibleText',
    'visualCues',
    'scaleAssessment',
    'typeConfidence',
    'brandConfidence',
    'modelConfidence',
    'Tatra',
    'Locust (UNC)',
    'Wacker Neuson',
    'Kramer',
    'Multicar',
    'Bucher',
    'Aebi',
    'Zetor',
    'LKT',
    'PistenBully',
    'Prinoth',
    'Bruder',
    'Siku',
    'Lena',
  ]) {
    assert.ok(
      prompt.includes(expectedToken),
      `Expected Step 1 prompt to contain "${expectedToken}"`
    );
  }

  // 3. Split confidence normalization
  assert.deepEqual(
    normalizeStep1Confidence(
      { typeConfidence: 'high', brandConfidence: 'high', modelConfidence: 'high' },
      true
    ),
    {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'high',
      overall: 'high',
    }
  );
  assert.deepEqual(
    normalizeStep1Confidence(
      { typeConfidence: 'high', brandConfidence: 'high', modelConfidence: 'low' },
      true
    ),
    {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'low',
      overall: 'medium',
    }
  );
  assert.deepEqual(
    normalizeStep1Confidence(
      { typeConfidence: 'high', brandConfidence: 'low', modelConfidence: 'low' },
      true
    ),
    {
      typeConfidence: 'high',
      brandConfidence: 'low',
      modelConfidence: 'low',
      overall: 'low',
    }
  );

  // Backwards compatibility with legacy scalar string or missing confidence
  assert.deepEqual(normalizeStep1Confidence('high', true), {
    typeConfidence: 'high',
    brandConfidence: 'high',
    modelConfidence: 'high',
    overall: 'high',
  });
  assert.deepEqual(normalizeStep1Confidence(undefined, true), {
    typeConfidence: 'medium',
    brandConfidence: 'medium',
    modelConfidence: 'medium',
    overall: 'medium',
  });
  assert.deepEqual(normalizeStep1Confidence('high', false), {
    typeConfidence: 'low',
    brandConfidence: 'low',
    modelConfidence: 'low',
    overall: 'low',
  });

  // 4. Anti-hallucination: brandConfidence === 'low' clears guessed brand, model & exactName
  const lowBrandOut = normalizeStep1Output({
    visibleText: [],
    visualCues: {
      chassis: 'gumené pásy',
      workTool: 'podkopová lyžica',
      dominantColor: 'žltá',
      environment: 'stavenisko',
    },
    scaleAssessment: 'Skutočný stroj – hrubá hlina, kovové hydraulické hadice.',
    confidence: {
      typeConfidence: 'high',
      brandConfidence: 'low',
      modelConfidence: 'low',
    },
    isMachine: true,
    isToyOrModel: false,
    machineType: 'pásové rýpadlo',
    brand: 'CAT',
    model: '320',
    exactName: 'CAT 320',
  });
  assert.equal(lowBrandOut.brand, '');
  assert.equal(lowBrandOut.model, '');
  assert.equal(lowBrandOut.exactName, '');
  assert.equal(lowBrandOut.confidence, 'low');
  assert.equal(lowBrandOut._suppressedBrand, true);

  // 5. Anti-hallucination: modelConfidence === 'low' keeps brand but clears guessed model
  const lowModelOut = normalizeStep1Output({
    visibleText: ['WACKER NEUSON', 'wacker neuson'],
    visualCues: {
      chassis: 'gumené pásy',
      workTool: 'lyžica',
      dominantColor: 'žltá',
      environment: 'asfalt',
    },
    scaleAssessment: 'Skutočný minibager na stavbe.',
    confidence: {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'low',
    },
    isMachine: true,
    isToyOrModel: false,
    machineType: 'pásový minibager',
    brand: 'Wacker Neuson',
    model: 'EZ50',
    exactName: 'Wacker Neuson EZ50',
  });
  assert.deepEqual(lowModelOut.visibleText, ['WACKER NEUSON']);
  assert.equal(lowModelOut.brand, 'Wacker Neuson');
  assert.equal(lowModelOut.model, '');
  assert.equal(lowModelOut.exactName, 'Wacker Neuson');
  assert.equal(lowModelOut.confidence, 'medium');
  assert.equal(lowModelOut._suppressedModel, true);

  // 6. Legacy Step 1 object without visibleText / visualCues / scaleAssessment stays compatible
  const legacyStep1 = normalizeStep1Output({
    isMachine: true,
    isToyOrModel: false,
    brand: 'JCB',
    model: '4CX',
    exactName: 'JCB 4CX',
    machineType: 'traktor bager',
    confidence: 'high',
    visualNotes: 'JCB 4CX s prednou lopatou a podkopom.',
  });
  assert.deepEqual(legacyStep1.visibleText, []);
  assert.equal(legacyStep1.brand, 'JCB');
  assert.equal(legacyStep1.model, '4CX');
  assert.equal(legacyStep1.exactName, 'JCB 4CX');
  assert.equal(legacyStep1.confidence, 'high');
  assert.deepEqual(legacyStep1.confidenceBreakdown, {
    typeConfidence: 'high',
    brandConfidence: 'high',
    modelConfidence: 'high',
  });
});

test('api/identify.js enforces Step 2 anti-hallucination when brandConfidence/modelConfidence is low and exposes visibleText + confidenceBreakdown to diagnostics UI', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-evidence-first-key-123';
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

  let scenarioResponses = [];
  const recordedStep2Prompts = [];
  let callIndex = 0;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'evidence-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const parsedBody = JSON.parse(init?.body || '{}');
      const parts = parsedBody?.contents?.[0]?.parts || [];
      if (!parts.some((p) => Boolean(p?.inlineData))) {
        recordedStep2Prompts.push(parts[0]?.text || '');
      }
      const nextPayload = scenarioResponses[callIndex++];
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(nextPayload) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // Scenario 1: brandConfidence === 'low' -> even if BOTH Step 1 and Step 2 try to guess CAT,
    // backend deterministically strips brand & model and keeps generic Slovak type name.
    callIndex = 0;
    scenarioResponses = [
      {
        visibleText: [],
        visualCues: {
          chassis: 'oceľové pásy',
          workTool: 'podkopová lyžica',
          dominantColor: 'žltá',
          environment: 'hlina na stavbe',
        },
        scaleAssessment: 'Skutočný bager podľa veľkosti hliny a budov v pozadí.',
        confidence: {
          typeConfidence: 'high',
          brandConfidence: 'low',
          modelConfidence: 'low',
        },
        isMachine: true,
        isToyOrModel: false,
        machineType: 'pásové rýpadlo',
        brand: 'CAT',
        model: '320',
        exactName: 'CAT 320',
        visualNotes: 'Žltý pásový bager z diaľky bez čitateľného loga.',
      },
      {
        visualClues: {
          markingsAndLogos: 'Bez čitateľných nápisov',
          colorSchemeAndDesign: 'Žltá karoséria',
          chassisAndWorkPart: 'Oceľové pásy a podkopová lyžica',
          environmentAndScale: 'Skutočný bager na stavenisku',
        },
        brand: 'Caterpillar',
        model: '320',
        name: 'Caterpillar 320',
        exactName: 'Caterpillar 320',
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
        legoSeries: null,
        legoSetNumber: null,
        legoReleaseYear: null,
        legoInfo: null,
        detectedObjectLabel: 'pásové rýpadlo',
        categoryEmoji: '🚜',
        colorName: 'žltá',
        colorHex: '#FFB800',
        shortDescription: 'Silný pásový bager kope veľkú jamu na stavbe!',
        detailedDescription: 'Na oceľových pásoch sa ľahko pohybuje po hline.',
        chassis: 'Pásový',
        weight: '20 t',
        capacityOrReach: '1,0 m³',
        stats: [
          { label: 'Výkon motora', value: '160 HP', stars: 3 },
          { label: 'Hmotnosť', value: '20 t', stars: 3 },
          { label: 'Objem lyžice', value: '1,0 m³', stars: 3 },
        ],
      },
    ];

    const resLowBrand = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resLowBrand
    );

    assert.equal(resLowBrand.out.statusCode, 200);
    assert.equal(resLowBrand.out.body.result.brand, '');
    assert.equal(resLowBrand.out.body.result.model, '');
    assert.equal(resLowBrand.out.body.result.exactName, 'Pásové rýpadlo');
    assert.equal(resLowBrand.out.body.result.name, 'Pásové rýpadlo');
    assert.equal(resLowBrand.out.body.confidence, 'low');
    assert.deepEqual(resLowBrand.out.body.confidenceBreakdown, {
      typeConfidence: 'high',
      brandConfidence: 'low',
      modelConfidence: 'low',
    });
    assert.deepEqual(resLowBrand.out.body.visibleText, []);
    assert.match(recordedStep2Prompts[0], /ZÁKAZ VYMÝŠĽANIA ZNAČKY/);

    // Scenario 2: brandConfidence === 'high', modelConfidence === 'low' -> keeps Zetor, suppresses guessed 7745
    callIndex = 0;
    scenarioResponses = [
      {
        visibleText: ['ZETOR'],
        visualCues: {
          chassis: 'kolesá (2 nápravy, zadné veľké)',
          workTool: 'trojbodový záves',
          dominantColor: 'červená',
          environment: 'pole',
        },
        scaleAssessment: 'Skutočný poľnohospodársky traktor na poli.',
        confidence: {
          typeConfidence: 'high',
          brandConfidence: 'high',
          modelConfidence: 'low',
        },
        isMachine: true,
        isToyOrModel: false,
        machineType: 'poľnohospodársky traktor',
        brand: 'Zetor',
        model: '7745',
        exactName: 'Zetor 7745',
        visualNotes: 'Červený traktor Zetor s čitateľným logom na kapote.',
      },
      {
        visualClues: {
          markingsAndLogos: 'ZETOR',
          colorSchemeAndDesign: 'Červený traktor Zetor',
          chassisAndWorkPart: 'Kolesový traktor s veľkými zadnými kolesami',
          environmentAndScale: 'Skutočný traktor na poli',
        },
        brand: 'Zetor',
        model: '7745',
        name: 'Zetor 7745',
        exactName: 'Zetor 7745',
        status: 'ok',
        confidence: 'medium',
        retryHint: '',
        isMachine: true,
        group: 'pole-les',
        category: 'Traktory',
        isToyOrModel: false,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: '',
        toyDimensions: '',
        legoSeries: null,
        legoSetNumber: null,
        legoReleaseYear: null,
        legoInfo: null,
        detectedObjectLabel: 'poľnohospodársky traktor',
        categoryEmoji: '🚜',
        colorName: 'červená',
        colorHex: '#DC2626',
        shortDescription: 'Červený traktor Zetor pomáha na poli!',
        detailedDescription: 'Má veľké zadné kolesá, aby neuviazol v blate.',
        chassis: 'Kolesový 4×4',
        weight: '4 t',
        capacityOrReach: '4 t',
        stats: [
          { label: 'Výkon motora', value: '80 HP', stars: 3 },
          { label: 'Hmotnosť', value: '4 t', stars: 2 },
          { label: 'Ťažná sila', value: '4 t', stars: 3 },
        ],
      },
    ];

    const resLowModel = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resLowModel
    );

    assert.equal(resLowModel.out.statusCode, 200);
    assert.equal(resLowModel.out.body.result.brand, 'Zetor');
    assert.equal(resLowModel.out.body.result.model, '');
    assert.equal(resLowModel.out.body.result.exactName, 'Zetor');
    assert.equal(resLowModel.out.body.confidence, 'medium');
    assert.deepEqual(resLowModel.out.body.visibleText, ['ZETOR']);
    assert.deepEqual(resLowModel.out.body.confidenceBreakdown, {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'low',
    });

    // Diagnostics normalization preserves visibleText & confidenceBreakdown AND stays backwards-compatible
    const diagNew = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'medium',
      confidenceBreakdown: resLowModel.out.body.confidenceBreakdown,
      visibleText: resLowModel.out.body.visibleText,
      visualClues: 'Nápisy a logá: ZETOR',
    });
    assert.deepEqual(diagNew.confidenceBreakdown, {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'low',
    });
    assert.deepEqual(diagNew.visibleText, ['ZETOR']);

    const diagLegacy = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'Legacy záznam bez rozdelenej istoty',
    });
    assert.equal(diagLegacy.confidence, 'high');
    assert.equal(diagLegacy.confidenceBreakdown, undefined);
    assert.equal(diagLegacy.visibleText, undefined);

    // UI source checks for AiDiagnosticsPanel.jsx
    const diagPanelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagPanelSrc, /data-ai-confidence-breakdown/);
    assert.match(diagPanelSrc, /data-ai-type-confidence/);
    assert.match(diagPanelSrc, /data-ai-brand-confidence/);
    assert.match(diagPanelSrc, /data-ai-model-confidence/);
    assert.match(diagPanelSrc, /data-ai-visible-text/);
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

test('applyDeterministicCategoryRules enforces unambiguous model dictionary, hybrid priorities, and never overwrites toys in group-hracky', () => {
  // 1. PistenBully / Prinoth / Kässbohrer -> sub-ratraky
  const pisten = applyDeterministicCategoryRules(
    {
      isToyOrModel: false,
      visibleText: ['PistenBully', '600'],
      brand: 'PistenBully',
      scaleAssessment: 'Skutočný ratrak na zjazdovke.',
    },
    { group: 'stavba', category: 'Buldozéry', isToyOrModel: false, exactName: 'PistenBully 600' }
  );
  assert.equal(pisten.group, 'mesto-zima');
  assert.equal(pisten.category, 'Ratraky a horské stroje');
  assert.equal(pisten.subcategoryId, 'sub-ratraky');
  assert.equal(pisten.isToyOrModel, false);
  assert.ok(pisten.appliedRule);
  assert.match(pisten.diagnosticNote, /Deterministická oprava kategórie/);

  const prinoth = applyDeterministicCategoryRules(
    { isToyOrModel: false, visibleText: ['PRINOTH'], brand: 'Prinoth' },
    { group: 'mesto-zima', category: 'Snežné pluhy a sypače', isToyOrModel: false }
  );
  assert.equal(prinoth.subcategoryId, 'sub-ratraky');
  assert.ok(prinoth.appliedRule);

  const kassbohrer = applyDeterministicCategoryRules(
    { isToyOrModel: false, visibleText: ['Kässbohrer'], brand: 'Kässbohrer' },
    { group: 'stavba', category: 'Špeciálne stroje', isToyOrModel: false }
  );
  assert.equal(kassbohrer.subcategoryId, 'sub-ratraky');

  // 2. LKT -> sub-lesne-stroje
  const lkt = applyDeterministicCategoryRules(
    {
      isToyOrModel: false,
      visibleText: ['LKT', '81'],
      brand: 'LKT',
      scaleAssessment: 'Skutočný stroj v lese.',
    },
    { group: 'pole-les', category: 'Traktory', isToyOrModel: false, exactName: 'LKT 81' }
  );
  assert.equal(lkt.group, 'pole-les');
  assert.equal(lkt.category, 'Lesné stroje');
  assert.equal(lkt.subcategoryId, 'sub-lesne-stroje');
  assert.ok(lkt.appliedRule);

  // 3. Locust / UNC -> sub-nakladace
  const locust = applyDeterministicCategoryRules(
    { isToyOrModel: false, visibleText: ['LOCUST 752'], brand: 'Locust' },
    { group: 'stavba', category: 'Bagre', isToyOrModel: false }
  );
  assert.equal(locust.group, 'stavba');
  assert.equal(locust.category, 'Nakladače');
  assert.equal(locust.subcategoryId, 'sub-nakladace');
  assert.ok(locust.appliedRule);

  const unc = applyDeterministicCategoryRules(
    { isToyOrModel: false, visibleText: ['UNC 060'], brand: 'UNC' },
    { group: 'stavba', category: 'Špeciálne stroje', isToyOrModel: false }
  );
  assert.equal(unc.subcategoryId, 'sub-nakladace');

  // 4. Hybrid priority: tractor / Multicar with snow plow -> sub-snezne-pluhy
  const multicarPlow = applyDeterministicCategoryRules(
    {
      isToyOrModel: false,
      visibleText: ['MULTICAR'],
      brand: 'Multicar',
      visualCues: {
        chassis: 'kolesá (2 nápravy)',
        workTool: 'predná snežná radlica a zadný posýpač soli',
        environment: 'zasnežená cesta',
      },
      scaleAssessment: 'Skutočné komunálne vozidlo na ceste.',
    },
    { group: 'pole-les', category: 'Traktory', isToyOrModel: false }
  );
  assert.equal(multicarPlow.group, 'mesto-zima');
  assert.equal(multicarPlow.category, 'Snežné pluhy a sypače');
  assert.equal(multicarPlow.subcategoryId, 'sub-snezne-pluhy');
  assert.ok(multicarPlow.appliedRule);

  // 5. Hybrid priority: street sweeper with brushes -> sub-zametacie
  const sweeper = applyDeterministicCategoryRules(
    {
      isToyOrModel: false,
      visualCues: { workTool: 'predné zametacie kefy' },
    },
    { group: 'nakladiaky', category: 'Kamióny a valníky', isToyOrModel: false }
  );
  assert.equal(sweeper.subcategoryId, 'sub-zametacie');

  // 6. Toy MUST stay in group-hracky and NEVER get overwritten to real machine (even Bruder PistenBully or LEGO LKT!)
  const toyPisten = applyDeterministicCategoryRules(
    {
      isToyOrModel: true,
      visibleText: ['BRUDER', 'PistenBully'],
      brand: 'Bruder',
      scaleAssessment: 'Plastová hračka na koberci v detskej izbe.',
    },
    { group: 'stavba', category: 'Buldozéry', isToyOrModel: true, exactName: 'Bruder PistenBully' }
  );
  assert.equal(toyPisten.isToyOrModel, true);
  assert.equal(toyPisten.groupIcon, 'group-hracky');
  assert.equal(toyPisten.effectiveGroup, 'group-hracky');
  assert.equal(toyPisten.appliedRule, null);

  // Even if Step 2 forgot isToyOrModel=true while Step 1 scaleAssessment indicates a toy -> guarded to group-hracky
  const scaleToyGuard = applyDeterministicCategoryRules(
    {
      isToyOrModel: false,
      visibleText: ['LKT'],
      scaleAssessment: 'Plastová hračka na pieskovisku, viditeľné hrubé plastové spoje.',
    },
    { group: 'pole-les', category: 'Traktory', isToyOrModel: false }
  );
  assert.equal(scaleToyGuard.isToyOrModel, true);
  assert.equal(scaleToyGuard.effectiveGroup, 'group-hracky');
  assert.ok(scaleToyGuard.appliedRule);
  assert.equal(scaleToyGuard.appliedRule.targetGroup, 'group-hracky');
});

test('Step 2 prompt includes compact hybrid priority table, caps maxOutputTokens with thinkingLevel low, and api/identify.js records deterministic override in diagnostics', async () => {
  // 1. Prompt verification (compact, includes subcategoryId priority table)
  const step2Prompt = buildStep2EnrichmentPrompt({
    isToyOrModel: false,
    machineType: 'lesný kolesový traktor',
    brand: 'LKT',
    model: '81',
    exactName: 'LKT 81',
    confidence: 'high',
    confidenceBreakdown: {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'high',
    },
    visibleText: ['LKT', '81'],
    visualCues: {
      chassis: 'kolesá',
      workTool: 'navijak a lesný štít',
      dominantColor: 'oranžová',
      environment: 'les',
    },
    scaleAssessment: 'Skutočný stroj v lese.',
  });
  for (const token of [
    'sub-snezne-pluhy',
    'sub-ratraky',
    'sub-bagre',
    'sub-miesacky-beton',
    'sub-zametacie',
    'group-hracky',
    'sub-lesne-stroje',
    'sub-nakladace',
  ]) {
    assert.ok(step2Prompt.includes(token), `Expected Step 2 prompt to contain "${token}"`);
  }

  // 2. End-to-end api/identify.js call: Step 1 identifies LKT 81, Step 2 misclassifies as Traktory ->
  // deterministic post-processing corrects to Lesné stroje (sub-lesne-stroje) and logs diagnostics.
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-step2-opt-key-123';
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

  const responses = [
    {
      visibleText: ['LKT', '81'],
      visualCues: {
        chassis: 'kolesá (kĺbový 4×4)',
        workTool: 'lesný navijak a radlica',
        dominantColor: 'oranžová',
        environment: 'lesná cesta',
      },
      scaleAssessment: 'Skutočný stroj na lesnej ceste.',
      confidence: {
        typeConfidence: 'high',
        brandConfidence: 'high',
        modelConfidence: 'high',
      },
      isMachine: true,
      isToyOrModel: false,
      machineType: 'lesný kolesový traktor',
      brand: 'LKT',
      model: '81',
      exactName: 'LKT 81',
      visualNotes: 'Oranžový lesný traktor LKT 81 s navijakom.',
    },
    {
      visualClues: {
        markingsAndLogos: 'LKT, 81',
        colorSchemeAndDesign: 'Oranžová kabína LKT',
        chassisAndWorkPart: 'Kĺbové kolesá 4×4 a lesný navijak',
        environmentAndScale: 'Skutočný stroj v lese',
      },
      brand: 'LKT',
      model: '81',
      name: 'LKT 81',
      exactName: 'LKT 81',
      status: 'ok',
      confidence: 'high',
      retryHint: '',
      isMachine: true,
      group: 'pole-les',
      category: 'Traktory',
      isToyOrModel: false,
      isExactReplica: false,
      originalMachineName: '',
      toyManufacturer: '',
      toyDimensions: '',
      legoSeries: null,
      legoSetNumber: null,
      legoReleaseYear: null,
      legoInfo: null,
      detectedObjectLabel: 'lesný kolesový traktor',
      categoryEmoji: '🚜',
      colorName: 'oranžová',
      colorHex: '#EA580C',
      shortDescription: 'Silný lesný traktor LKT 81 ťahá kmene stromov z lesa!',
      detailedDescription: 'Má silný navijak a prejde aj cez hlboké blato.',
      chassis: 'Kolesový 4×4',
      weight: '7,2 t',
      capacityOrReach: '80 m',
      stats: [
        { label: 'Výkon motora', value: '98 HP', stars: 3 },
        { label: 'Hmotnosť', value: '7,2 t', stars: 3 },
        { label: 'Ťažná sila', value: '8 t', stars: 4 },
      ],
    },
  ];

  let idx = 0;
  let capturedStep2Request = null;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'step2-opt-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(init?.body || '{}');
      if (idx === 1) {
        capturedStep2Request = reqBody;
      }
      const next = responses[idx++];
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(next) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    const res = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      res
    );

    assert.equal(res.out.statusCode, 200);
    // Step 2 speed & purity checks
    assert.ok(capturedStep2Request);
    const step2Parts = capturedStep2Request.contents?.[0]?.parts || [];
    assert.equal(step2Parts.filter((p) => Boolean(p?.inlineData)).length, 0);
    assert.equal(
      capturedStep2Request.generationConfig?.thinkingConfig,
      undefined
    );
    assert.equal(
      capturedStep2Request.generationConfig?.responseMimeType,
      'application/json'
    );
    assert.equal(
      capturedStep2Request.generationConfig?.maxOutputTokens,
      STEP2_MAX_OUTPUT_TOKENS
    );

    // Deterministic override corrected Traktory -> Lesné stroje and updated category emoji
    assert.equal(res.out.body.result.group, 'pole-les');
    assert.equal(res.out.body.result.category, 'Lesné stroje');
    assert.equal(res.out.body.result.categoryEmoji, '🌲');
    assert.equal(res.out.body.result.stats.length, 3);
    assert.equal(res.out.body.result.stats[2].key, 'work');
    assert.equal(res.out.body.deterministicOverride?.toSubcategoryId, 'sub-lesne-stroje');
    assert.equal(res.out.body.deterministicOverride?.fromSubcategoryId, 'sub-traktory');
    assert.ok(
      (res.out.body.diagnosticNotes || []).some((n) =>
        /Deterministická oprava kategórie/.test(n)
      )
    );

    // Diagnostics normalization & AiDiagnosticsPanel rendering check
    const diag = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      deterministicOverride: res.out.body.deterministicOverride,
      visualClues: 'Nápisy a logá: LKT, 81',
    });
    assert.equal(diag.deterministicOverride?.toSubcategoryId, 'sub-lesne-stroje');

    const diagPanelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagPanelSrc, /data-ai-deterministic-override/);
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

test('subcategoryId -> groupId mapping and updateMachineMetadata update Firestore & local cache safely without overwriting photos', async () => {
  // 1. All 20 subcategoryIds resolve cleanly to their parent groupId
  assert.equal(ALL_SUBCATEGORY_IDS.length, 20);
  for (const grp of CATEGORY_GROUPS) {
    for (const sub of grp.subcategories) {
      assert.equal(getGroupIdForSubcategory(sub.icon), grp.id);
      const resolved = resolveSubcategoryById(sub.icon);
      assert.ok(resolved);
      assert.equal(resolved.groupId, grp.id);
      assert.equal(resolved.name, sub.name);
      assert.equal(resolved.subcategoryId, sub.icon);
    }
  }
  assert.equal(getGroupIdForSubcategory('sub-ratraky'), 'mesto-zima');
  assert.equal(getGroupIdForSubcategory('sub-lesne-stroje'), 'pole-les');
  assert.equal(getGroupIdForSubcategory('sub-nakladace'), 'stavba');
  assert.equal(getGroupIdForSubcategory('sub-cisterny'), 'nakladiaky');
  assert.equal(getGroupIdForSubcategory('sub-nonexistent'), null);
  assert.equal(resolveSubcategoryById(''), null);

  // 2. normalizeAlternativeSubcategories filters invalid, dedupes, excludes primary, caps to 3
  assert.deepEqual(
    normalizeAlternativeSubcategories(
      ['sub-bagre', 'sub-nakladace', 'sub-invalid', 'sub-traktory', 'sub-nakladace', 'sub-buldozery'],
      'sub-bagre',
      3
    ),
    ['sub-nakladace', 'sub-traktory', 'sub-buldozery']
  );
  assert.deepEqual(normalizeAlternativeSubcategories(null, 'sub-bagre'), []);

  // 3. updateMachineMetadata updates groupId, subcategoryId, brand in local cache + Firestore updateDoc
  //    WITHOUT touching photos, originalPhotoUrl, entries, or GPS coordinates.
  const localStore = new Map();
  const originalMachine = {
    id: 'm-edit-meta-1',
    brand: 'CAT',
    model: '81',
    exactName: 'CAT 81',
    name: 'CAT 81',
    group: 'stavba',
    groupId: 'stavba',
    category: 'Bagre',
    subcategoryId: 'sub-bagre',
    subcategoryIcon: 'sub-bagre',
    photo: 'https://cdn.example/m1-photo.jpg',
    imageUrl: 'https://cdn.example/m1-photo.jpg',
    thumbUrl: 'https://cdn.example/m1-thumb.jpg',
    originalPhotoUrl: 'https://cdn.example/m1-original.jpg',
    lat: 49.0558,
    lng: 20.2986,
    location: 'Poprad',
    createdAt: 1700000000000,
    entries: [
      {
        id: 'e-1',
        photo: 'https://cdn.example/m1-photo.jpg',
        imageUrl: 'https://cdn.example/m1-photo.jpg',
        thumbUrl: 'https://cdn.example/m1-thumb.jpg',
        originalPhotoUrl: 'https://cdn.example/m1-original.jpg',
        lat: 49.0558,
        lng: 20.2986,
        location: 'Poprad',
        createdAt: 1700000000000,
      },
    ],
  };
  localStore.set(originalMachine.id, originalMachine);

  const firestoreUpdates = [];
  const res = await updateMachineMetadata(
    originalMachine.id,
    {
      // Intentionally pass stale groupId to verify subcategoryId -> groupId auto-sync!
      groupId: 'stavba',
      subcategoryId: 'sub-lesne-stroje',
      brand: 'LKT',
    },
    'uid-meta-tester',
    {
      localGetFn: async (id) => localStore.get(id) || null,
      localPutFn: async (rec) => {
        localStore.set(rec.id, rec);
      },
      updateDocFn: async (id, patch, uid) => {
        firestoreUpdates.push({ id, patch, uid });
      },
    }
  );

  assert.equal(res.synced, true);
  assert.equal(firestoreUpdates.length, 1);
  const fsPatch = firestoreUpdates[0].patch;

  // Firestore patch updated metadata ONLY and synchronized groupId from subcategoryId
  assert.equal(fsPatch.groupId, 'pole-les');
  assert.equal(fsPatch.group, 'pole-les');
  assert.equal(fsPatch.subcategoryId, 'sub-lesne-stroje');
  assert.equal(fsPatch.category, 'Lesné stroje');
  assert.equal(fsPatch.brand, 'LKT');
  assert.equal(fsPatch.exactName, 'LKT 81');
  assert.equal(fsPatch.manuallyVerified, true);

  // Photos, entries, and GPS MUST NOT be present in the Firestore metadata patch
  assert.equal('photo' in fsPatch, false);
  assert.equal('imageUrl' in fsPatch, false);
  assert.equal('thumbUrl' in fsPatch, false);
  assert.equal('originalPhotoUrl' in fsPatch, false);
  assert.equal('entries' in fsPatch, false);
  assert.equal('lat' in fsPatch, false);

  // Local cache record has updated metadata AND preserved all photos/entries/GPS intact
  const cached = localStore.get(originalMachine.id);
  assert.equal(cached.groupId, 'pole-les');
  assert.equal(cached.group, 'pole-les');
  assert.equal(cached.subcategoryId, 'sub-lesne-stroje');
  assert.equal(cached.category, 'Lesné stroje');
  assert.equal(cached.brand, 'LKT');
  assert.equal(cached.exactName, 'LKT 81');
  assert.equal(cached.imageUrl, 'https://cdn.example/m1-photo.jpg');
  assert.equal(cached.thumbUrl, 'https://cdn.example/m1-thumb.jpg');
  assert.equal(cached.originalPhotoUrl, 'https://cdn.example/m1-original.jpg');
  assert.equal(cached.entries.length, 1);
  assert.equal(cached.entries[0].originalPhotoUrl, 'https://cdn.example/m1-original.jpg');
  assert.equal(cached.lat, 49.0558);

  // Invalid subcategoryId throws a clear validation error
  await assert.rejects(
    () =>
      updateMachineMetadata(
        originalMachine.id,
        { subcategoryId: 'sub-neexistuje' },
        'uid-meta-tester',
        {
          localGetFn: async (id) => localStore.get(id) || null,
          localPutFn: async () => {},
          updateDocFn: async () => {},
        }
      ),
    /Neplatná podkategória/
  );
});

test('api/identify.js returns alternativeSubcategories only when typeConfidence !== high and UI wires quick category picker + inline metadata edit', async () => {
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-alts-key-12345';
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

  let scenario = [];
  let callIdx = 0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'alts-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const next = scenario[callIdx++];
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(next) }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // Case A: typeConfidence === 'low' -> returns normalized alternativeSubcategories (excluding primary)
    callIdx = 0;
    scenario = [
      {
        visibleText: [],
        visualCues: {
          chassis: 'kolesá',
          workTool: 'predná radlica z diaľky',
          dominantColor: 'žltá',
          environment: 'stavba',
        },
        scaleAssessment: 'Skutočný stroj z veľkej diaľky.',
        confidence: {
          typeConfidence: 'low',
          brandConfidence: 'low',
          modelConfidence: 'low',
        },
        isMachine: true,
        isToyOrModel: false,
        machineType: 'nakladač',
        brand: '',
        model: '',
        exactName: '',
        visualNotes: 'Nejasný uhol z diaľky.',
      },
      {
        visualClues: {
          markingsAndLogos: 'Bez čitateľných nápisov',
          colorSchemeAndDesign: 'Žltý stroj z diaľky',
          chassisAndWorkPart: 'Kolesový podvozok s radlicou',
          environmentAndScale: 'Skutočný stroj na stavbe',
        },
        brand: '',
        model: '',
        name: 'Nakladač',
        exactName: 'Nakladač',
        status: 'ok',
        confidence: 'low',
        retryHint: '',
        isMachine: true,
        group: 'stavba',
        category: 'Nakladače',
        alternativeSubcategories: ['sub-nakladace', 'sub-bagre', 'sub-traktory', 'invalid-id'],
        isToyOrModel: false,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: '',
        toyDimensions: '',
        detectedObjectLabel: 'nakladač',
        categoryEmoji: '🚜',
        colorName: 'žltá',
        colorHex: '#FFB800',
        shortDescription: 'Žltý pracovný nakladač na stavbe!',
        detailedDescription: 'Previezť hlinu zvládne raz-dva.',
        chassis: 'Kolesový',
        weight: '8 t',
        capacityOrReach: '3 t',
        stats: [
          { label: 'Výkon motora', value: '90 HP', stars: 3 },
          { label: 'Hmotnosť', value: '8 t', stars: 3 },
          { label: 'Nosnosť nakladača', value: '3 t', stars: 3 },
        ],
      },
    ];

    const resLow = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resLow
    );
    assert.equal(resLow.out.statusCode, 200);
    assert.deepEqual(resLow.out.body.alternativeSubcategories, [
      'sub-bagre',
      'sub-traktory',
    ]);
    assert.deepEqual(resLow.out.body.result.alternativeSubcategories, [
      'sub-bagre',
      'sub-traktory',
    ]);

    // Case B: typeConfidence === 'high' -> omits alternativeSubcategories even if model sent them
    callIdx = 0;
    scenario = [
      {
        visibleText: ['TATRA', '815'],
        visualCues: {
          chassis: 'kolesá 6×6',
          workTool: 'sklápacia korba',
          dominantColor: 'červená',
          environment: 'stavba',
        },
        scaleAssessment: 'Skutočný nákladiak.',
        confidence: {
          typeConfidence: 'high',
          brandConfidence: 'high',
          modelConfidence: 'high',
        },
        isMachine: true,
        isToyOrModel: false,
        machineType: 'sklápač',
        brand: 'Tatra',
        model: '815',
        exactName: 'Tatra 815',
        visualNotes: 'Červená Tatra 815.',
      },
      {
        visualClues: {
          markingsAndLogos: 'TATRA, 815',
          colorSchemeAndDesign: 'Červená kabína',
          chassisAndWorkPart: '6×6 sklápač',
          environmentAndScale: 'Skutočný stroj',
        },
        brand: 'Tatra',
        model: '815',
        name: 'Tatra 815',
        exactName: 'Tatra 815',
        status: 'ok',
        confidence: 'high',
        retryHint: '',
        isMachine: true,
        group: 'nakladiaky',
        category: 'Sklápače',
        alternativeSubcategories: ['sub-kamiony-valniky'],
        isToyOrModel: false,
        isExactReplica: false,
        originalMachineName: '',
        toyManufacturer: '',
        toyDimensions: '',
        detectedObjectLabel: 'sklápač',
        categoryEmoji: '🚛',
        colorName: 'červená',
        colorHex: '#DC2626',
        shortDescription: 'Silná Tatra 815 vezie piesok!',
        detailedDescription: 'Má pohon všetkých kolies.',
        chassis: '6×6',
        weight: '12 t',
        capacityOrReach: '15 t',
        stats: [
          { label: 'Výkon motora', value: '300 HP', stars: 4 },
          { label: 'Hmotnosť', value: '12 t', stars: 4 },
          { label: 'Nosnosť korby', value: '15 t', stars: 4 },
        ],
      },
    ];

    const resHigh = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resHigh
    );
    assert.equal(resHigh.out.statusCode, 200);
    assert.equal(resHigh.out.body.alternativeSubcategories, undefined);
    assert.equal(resHigh.out.body.result.alternativeSubcategories, undefined);

    // UI source verification
    const analyzeSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
      'utf8'
    );
    assert.match(analyzeSrc, /data-quick-category-picker="true"/);
    assert.match(analyzeSrc, /data-quick-category-option/);

    const detailSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
      'utf8'
    );
    assert.match(detailSrc, /id="btn-inline-edit-metadata"/);
    assert.match(detailSrc, /id="inline-metadata-editor"/);
    assert.match(detailSrc, /id="select-inline-subcategory"/);
    assert.match(detailSrc, /id="input-inline-brand"/);

    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
    assert.match(appSrc, /handleQuickUpdateMachineMetadata/);
    assert.match(appSrc, /updateMachineMetadata/);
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

test('api/identify.js sets maxOutputTokens >= 4096 for both Step 1 and Step 2 with thinkingLevel low and logs step-attributed MAX_TOKENS diagnostics', async () => {
  assert.ok(STEP1_MAX_OUTPUT_TOKENS >= 4096);
  assert.ok(STEP2_MAX_OUTPUT_TOKENS >= 4096);

  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-max-tokens-key-123';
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

  const step1Ok = {
    visibleText: ['JCB', '4CX'],
    visualCues: {
      chassis: 'kolesá 4×4',
      workTool: 'predná lopata + zadný podkop',
      dominantColor: 'žltá',
      environment: 'stavenisko',
    },
    scaleAssessment: 'Skutočný stroj na stavbe.',
    confidence: {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'high',
    },
    isMachine: true,
    isToyOrModel: false,
    machineType: 'traktor bager',
    brand: 'JCB',
    model: '4CX',
    exactName: 'JCB 4CX',
    visualNotes: 'JCB 4CX.',
  };

  const step2Ok = {
    visualClues: {
      markingsAndLogos: 'JCB, 4CX',
      colorSchemeAndDesign: 'Žltý JCB 4CX',
      chassisAndWorkPart: 'Predná lopata + zadný podkop',
      environmentAndScale: 'Skutočný stroj na stavbe',
    },
    brand: 'JCB',
    model: '4CX',
    name: 'JCB 4CX',
    exactName: 'JCB 4CX',
    status: 'ok',
    confidence: 'high',
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    detectedObjectLabel: 'traktor bager',
    categoryEmoji: '🚜',
    colorName: 'žltá',
    colorHex: '#FFB800',
    shortDescription: 'Silný traktor bager JCB 4CX kope aj nakladá!',
    detailedDescription: 'Má vpredu veľkú lopatu a vzadu podkop.',
    chassis: 'Kolesový 4×4',
    weight: '8,6 t',
    capacityOrReach: '1,1 m³',
    stats: [
      { label: 'Výkon motora', value: '109 HP', stars: 3 },
      { label: 'Hmotnosť', value: '8,6 t', stars: 3 },
      { label: 'Objem lyžice', value: '1,1 m³', stars: 3 },
    ],
  };

  const recordedBodies = [];
  let queue = [];
  let idx = 0;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'max-tokens-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      recordedBodies.push(JSON.parse(init?.body || '{}'));
      const next = queue[idx++];
      return new Response(JSON.stringify(next), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // Case A: Step 2 hits MAX_TOKENS on attempt 1 -> retries with higher budget and succeeds,
    // recording "MAX_TOKENS v Krok 2" in diagnosticNotes.
    recordedBodies.length = 0;
    idx = 0;
    queue = [
      {
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: JSON.stringify(step1Ok) }] },
          },
        ],
      },
      {
        candidates: [
          {
            finishReason: 'MAX_TOKENS',
            content: { parts: [{ text: 'internal thoughts only', thought: true }] },
          },
        ],
      },
      {
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: JSON.stringify(step2Ok) }] },
          },
        ],
      },
    ];

    const resRecovered = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resRecovered
    );

    assert.equal(resRecovered.out.statusCode, 200);
    assert.equal(recordedBodies.length, 3);
    // Step 1 config
    assert.equal(recordedBodies[0].generationConfig?.maxOutputTokens, STEP1_MAX_OUTPUT_TOKENS);
    assert.equal(recordedBodies[0].generationConfig?.thinkingConfig?.thinkingLevel, 'low');
    // Step 2 attempt 1 config (gemini-4-hydrogen: no thinking tokens)
    assert.equal(recordedBodies[1].generationConfig?.maxOutputTokens, STEP2_MAX_OUTPUT_TOKENS);
    assert.equal(recordedBodies[1].generationConfig?.thinkingConfig, undefined);
    // Step 2 retry bumped maxOutputTokens
    assert.ok(recordedBodies[2].generationConfig?.maxOutputTokens >= STEP2_MAX_OUTPUT_TOKENS);
    // Diagnostic note clearly indicates Krok 2 hit MAX_TOKENS
    assert.ok(
      (resRecovered.out.body.diagnosticNotes || []).some((n) =>
        /MAX_TOKENS v Krok 2/.test(n)
      )
    );

    // Case B: Persistent MAX_TOKENS in Step 1 returns 502 with step-attributed error & diagnostics
    recordedBodies.length = 0;
    idx = 0;
    queue = [
      {
        candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [] } }],
      },
      {
        candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [] } }],
      },
    ];

    const resStep1Max = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resStep1Max
    );

    assert.equal(resStep1Max.out.statusCode, 502);
    assert.match(resStep1Max.out.body.error, /Krok 1.*MAX_TOKENS/);
    assert.equal(resStep1Max.out.body.maxTokensStep, 'Krok 1 (vízia)');
    assert.ok(
      (resStep1Max.out.body.diagnosticNotes || []).some((n) =>
        /MAX_TOKENS v Krok 1/.test(n)
      )
    );

    // AiDiagnosticsPanel renders MAX_TOKENS warning highlight
    const diagSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagSrc, /data-ai-max-tokens-warning="true"/);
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

test('api/identify.js supports 2nd angle photo + photoTip, grants 1x free ambiguity retry without incrementing daily_limits, and blocks replayed abuse', async () => {
  resetAmbiguityRetryGuardForTests();

  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevSa = process.env.FIREBASE_SERVICE_ACCOUNT;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-gemini-dual-photo-key';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
    project_id: 'garaz-strojov',
    client_email: 'test-sa@garaz-strojov.iam.gserviceaccount.com',
    private_key: privateKey,
    token_uri: 'https://oauth2.googleapis.com/token',
  });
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

  let dailyLimitCount = 5;
  let dailyLimitPatchCalls = 0;
  let geminiCalls = [];
  let scenario = 'ambiguous_first';

  globalThis.fetch = async (url, init = {}) => {
    const urlStr = String(url);
    if (urlStr.includes('identitytoolkit.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'user-dual-1', email: 'driver@example.com' }],
        }),
      };
    }
    if (urlStr.includes('oauth2.googleapis.com/token')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'mock-oauth-token', expires_in: 3600 }),
      };
    }
    if (urlStr.includes('firestore.googleapis.com') && urlStr.includes('daily_limits')) {
      if ((init.method || 'GET').toUpperCase() === 'PATCH') {
        dailyLimitPatchCalls += 1;
        const parsedPatch = JSON.parse(init.body || '{}');
        dailyLimitCount = Number(parsedPatch?.fields?.count?.integerValue ?? dailyLimitCount);
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fields: { count: { integerValue: String(dailyLimitCount) } },
        }),
      };
    }
    if (urlStr.includes(':generateContent')) {
      const parsedBody = JSON.parse(init.body || '{}');
      const parts = parsedBody?.contents?.[0]?.parts || [];
      const inlineImages = parts.filter((p) => p?.inlineData);
      geminiCalls.push({
        inlineImageCount: inlineImages.length,
        thinkingLevel: parsedBody?.generationConfig?.thinkingConfig?.thinkingLevel,
        maxOutputTokens: parsedBody?.generationConfig?.maxOutputTokens,
        promptText: parts[0]?.text || '',
      });

      const isStep1 = inlineImages.length > 0;
      if (isStep1) {
        if (scenario === 'ambiguous_first') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          visibleText: [],
                          visualCues: {
                            chassis: 'gumené pásy',
                            workTool: 'podkopová lyžica',
                            dominantColor: 'žltá',
                            environment: 'stavenisko',
                          },
                          scaleAssessment: 'Skutočný stroj na stavbe.',
                          confidence: {
                            typeConfidence: 'medium',
                            brandConfidence: 'low',
                            modelConfidence: 'low',
                          },
                          isMachine: true,
                          isToyOrModel: false,
                          machineType: 'pásové rýpadlo',
                          brand: '',
                          model: '',
                          exactName: '',
                          visualNotes: 'Z diaľky bez čitateľného loga.',
                          photoTip: 'Skús odfotiť stroj viac z boku alebo bližšie k logu na ramene.',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        visibleText: ['JCB', 'JS145'],
                        visualCues: {
                          chassis: 'oceľové pásy',
                          workTool: 'podkopová lyžica',
                          dominantColor: 'žltá',
                          environment: 'stavenisko',
                        },
                        scaleAssessment: 'Skutočný stroj na stavbe.',
                        confidence: {
                          typeConfidence: 'high',
                          brandConfidence: 'high',
                          modelConfidence: 'high',
                        },
                        isMachine: true,
                        isToyOrModel: false,
                        machineType: 'pásové rýpadlo',
                        brand: 'JCB',
                        model: 'JS145',
                        exactName: 'JCB JS145',
                        visualNotes: 'Na 2. fotke jasne vidieť nápis JCB JS145 na ramene.',
                        photoTip: null,
                        bothPhotosValidMachine: scenario !== 'invalid_secondary',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Step 2 response
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      visualClues: {
                        markingsAndLogos: scenario === 'ambiguous_first' ? '' : 'JCB JS145',
                        colorSchemeAndDesign: 'Žltý bager',
                        chassisAndWorkPart: 'Pásy + lyžica',
                        environmentAndScale: 'Stavenisko',
                      },
                      brand: scenario === 'ambiguous_first' ? '' : 'JCB',
                      model: scenario === 'ambiguous_first' ? '' : 'JS145',
                      name: scenario === 'ambiguous_first' ? 'Pásové rýpadlo' : 'JCB JS145',
                      exactName: scenario === 'ambiguous_first' ? 'Pásové rýpadlo' : 'JCB JS145',
                      status: 'ok',
                      confidence: scenario === 'ambiguous_first' ? 'low' : 'high',
                      retryHint: '',
                      photoTip:
                        scenario === 'ambiguous_first'
                          ? 'Skús odfotiť stroj viac z boku alebo bližšie k logu na ramene.'
                          : null,
                      isMachine: true,
                      group: 'stavba',
                      category: 'Bagre',
                      alternativeSubcategories:
                        scenario === 'ambiguous_first' ? ['sub-nakladace'] : [],
                      isToyOrModel: false,
                      isExactReplica: false,
                      originalMachineName: '',
                      toyManufacturer: '',
                      toyDimensions: '',
                      detectedObjectLabel: 'pásové rýpadlo',
                      categoryEmoji: '🏗️',
                      colorName: 'Žltá',
                      colorHex: '#FFB800',
                      shortDescription: 'Silný bager s pásmi na stavbe.',
                      detailedDescription: 'Pásové rýpadlo kope hlboké základy.',
                      chassis: 'Pásový',
                      weight: '14,5 t',
                      capacityOrReach: '0,6 m³',
                      stats: [
                        { label: 'Výkon motora', value: '109 HP', stars: 3 },
                        { label: 'Hmotnosť', value: '14,5 t', stars: 3 },
                        { label: 'Objem lyžice', value: '0,6 m³', stars: 3 },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL: ${urlStr}`);
  };

  try {
    // Prompt & schema checks
    assert.ok(STEP1_VISION_SCHEMA.properties.photoTip);
    assert.ok(STEP1_VISION_SCHEMA.properties.bothPhotosValidMachine);
    const dualPrompt = buildStep1VisionPrompt({ hasSecondaryImage: true });
    assert.match(dualPrompt, /bothPhotosValidMachine/);
    assert.match(dualPrompt, /photoTip/);

    // 1. First ambiguous identification -> charges +1 credit, returns photoTip + signed ambiguityRetryToken
    scenario = 'ambiguous_first';
    const res1 = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZTE=', mimeType: 'image/jpeg' },
      },
      res1
    );
    assert.equal(res1.out.statusCode, 200);
    assert.equal(dailyLimitPatchCalls, 1);
    assert.equal(dailyLimitCount, 6);
    assert.equal(res1.out.body.remaining, DAILY_LIMIT - 6);
    assert.equal(
      res1.out.body.photoTip,
      'Skús odfotiť stroj viac z boku alebo bližšie k logu na ramene.'
    );
    const retryToken = res1.out.body.ambiguityRetryToken;
    assert.ok(typeof retryToken === 'string' && retryToken.includes('.'));

    // 2. Ambiguity retry with 2nd photo -> sends BOTH images to Step 1 (0 to Step 2), thinkingLevel='low', maxOutputTokens>=4096,
    //    and DOES NOT increment daily_limits!
    scenario = 'dual_resolved';
    geminiCalls = [];
    const res2 = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: {
          imageBase64: 'ZmFrZTE=',
          mimeType: 'image/jpeg',
          secondaryImageBase64: 'ZmFrZTI=',
          secondaryMimeType: 'image/jpeg',
          isAmbiguityRetry: true,
          ambiguityRetryToken: retryToken,
        },
      },
      res2
    );
    assert.equal(res2.out.statusCode, 200);
    assert.equal(geminiCalls.length, 2);
    assert.equal(geminiCalls[0].inlineImageCount, 2);
    assert.equal(geminiCalls[0].thinkingLevel, 'low');
    assert.ok(geminiCalls[0].maxOutputTokens >= 4096);
    assert.equal(geminiCalls[1].inlineImageCount, 0);
    assert.equal(geminiCalls[1].thinkingLevel, undefined);
    assert.ok(geminiCalls[1].maxOutputTokens >= 4096);
    assert.equal(res2.out.body.isAmbiguityRetry, true);
    assert.equal(res2.out.body.freeRetryGranted, true);
    assert.equal(res2.out.body.bothPhotosValidMachine, true);
    assert.equal(res2.out.body.inputImages.hasSecondaryPhoto, true);
    assert.equal(res2.out.body.result.exactName, 'JCB JS145');
    // Crucial: daily_limits was NOT incremented on the 1st free ambiguity retry!
    assert.equal(dailyLimitPatchCalls, 1);
    assert.equal(dailyLimitCount, 6);
    assert.equal(res2.out.body.remaining, DAILY_LIMIT - 6);

    // 3. Replaying the same token (abuse attempt) -> freeRetryGranted=false AND increments daily_limits (+1)
    const res3 = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: {
          imageBase64: 'ZmFrZTE=',
          mimeType: 'image/jpeg',
          secondaryImageBase64: 'ZmFrZTI=',
          secondaryMimeType: 'image/jpeg',
          isAmbiguityRetry: true,
          ambiguityRetryToken: retryToken,
        },
      },
      res3
    );
    assert.equal(res3.out.statusCode, 200);
    assert.equal(res3.out.body.freeRetryGranted, false);
    assert.equal(dailyLimitPatchCalls, 2);
    assert.equal(dailyLimitCount, 7);

    // 4. When Step 1 reports bothPhotosValidMachine=false -> returned clearly & logged in diagnostics
    scenario = 'invalid_secondary';
    const res4 = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: {
          imageBase64: 'ZmFrZTE=',
          mimeType: 'image/jpeg',
          secondaryImageBase64: 'ZmFrZTM=',
          secondaryMimeType: 'image/jpeg',
        },
      },
      res4
    );
    assert.equal(res4.out.statusCode, 200);
    assert.equal(res4.out.body.bothPhotosValidMachine, false);
    assert.ok(
      (res4.out.body.diagnosticNotes || []).some((n) =>
        /bothPhotosValidMachine=false/.test(n)
      )
    );
  } finally {
    resetAmbiguityRetryGuardForTests();
    globalThis.fetch = prevFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
    if (prevWebKey === undefined) delete process.env.FIREBASE_WEB_API_KEY;
    else process.env.FIREBASE_WEB_API_KEY = prevWebKey;
    if (prevSa === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT;
    else process.env.FIREBASE_SERVICE_ACCOUNT = prevSa;
    if (prevDelay === undefined) delete process.env.GEMINI_RETRY_DELAY_MS;
    else process.env.GEMINI_RETRY_DELAY_MS = prevDelay;
  }
});

test('buildServerIdentifyJsonBody & prepareDualPhotoAiPayloads skip Focus Crop for 2 photos and strictly enforce < 3 MB JSON payload cap', async () => {
  assert.equal(MAX_IDENTIFY_REQUEST_BYTES, 3 * 1024 * 1024);

  const primaryB64 = 'A'.repeat(1_000_000);
  const secondaryB64 = 'B'.repeat(1_000_000);
  const cropB64 = 'C'.repeat(800_000);

  // 1. When 2nd photo is attached, Focus Crop is automatically omitted and total JSON stays < 3 MB
  const dualJson = buildServerIdentifyJsonBody(primaryB64, 'image/jpeg', {
    cropImageBase64: cropB64,
    cropMimeType: 'image/jpeg',
    secondaryImageBase64: secondaryB64,
    secondaryMimeType: 'image/jpeg',
    isAmbiguityRetry: true,
    ambiguityRetryToken: 'tok.sig',
  });
  assert.ok(dualJson.length <= MAX_IDENTIFY_REQUEST_BYTES);
  const parsedDual = JSON.parse(dualJson);
  assert.equal(parsedDual.imageBase64, primaryB64);
  assert.equal(parsedDual.secondaryImageBase64, secondaryB64);
  assert.equal(parsedDual.cropImageBase64, undefined);
  assert.equal(parsedDual.isAmbiguityRetry, true);
  assert.equal(parsedDual.ambiguityRetryToken, 'tok.sig');

  // 2. If unshrunk 2nd photo would exceed 3 MB, buildServerIdentifyJsonBody safely falls back under 3 MB
  const hugeSecondary = 'D'.repeat(2_500_000);
  const cappedJson = buildServerIdentifyJsonBody(primaryB64, 'image/jpeg', {
    secondaryImageBase64: hugeSecondary,
    secondaryMimeType: 'image/jpeg',
  });
  assert.ok(cappedJson.length <= MAX_IDENTIFY_REQUEST_BYTES);
  const parsedCapped = JSON.parse(cappedJson);
  assert.equal(parsedCapped.imageBase64, primaryB64);
  assert.equal(parsedCapped.secondaryImageBase64, undefined);

  // 3. prepareDualPhotoAiPayloads progressively downscales oversized 2-photo pair until combined base64 fits < 3 MB
  const oversized1 = 'X'.repeat(1_900_000);
  const oversized2 = 'Y'.repeat(1_900_000);
  const stepsSeen = [];
  const shrunk = await prepareDualPhotoAiPayloads({
    primaryBase64: oversized1,
    secondaryBase64: oversized2,
    maxBytes: MAX_IDENTIFY_REQUEST_BYTES,
    recompressFn: async (src, maxDim, quality) => {
      stepsSeen.push({ maxDim, quality });
      const reducedLen = Math.round(1_200_000 * quality);
      return `data:image/jpeg;base64,${'Z'.repeat(reducedLen)}`;
    },
  });
  assert.equal(shrunk.downscaled, true);
  assert.ok(stepsSeen.length >= 2);
  const finalJson = buildServerIdentifyJsonBody(shrunk.aiBase64, shrunk.mimeType, {
    secondaryImageBase64: shrunk.secondaryImageBase64,
    secondaryMimeType: shrunk.secondaryMimeType,
  });
  assert.ok(finalJson.length <= MAX_IDENTIFY_REQUEST_BYTES);
  assert.ok(JSON.parse(finalJson).secondaryImageBase64);
});

test('dual-photo machine saves both optimized photos and both originals ({id}.jpg and {id}_2.jpg), resolves lightbox originals, and deletes all 4 files cleanly', async () => {
  resetStorageAvailabilityForTests();

  const uid = 'uid-dual-storage';
  const machineId = 'machine-dual-77';

  // 1. Canonical path builder supports both primary and _2 secondary original
  assert.equal(
    buildOriginalStoragePath(uid, machineId, { ext: 'jpg', isSecondary: false }),
    `users/${uid}/originals/${machineId}.jpg`
  );
  assert.equal(
    buildOriginalStoragePath(uid, machineId, { ext: 'jpg', isSecondary: true }),
    `users/${uid}/originals/${machineId}_2.jpg`
  );

  // 2. Upload both optimized photos + both full-res originals under ONE machine record
  const uploadedPaths = [];
  const mockUploadFn = async (storagePath) => {
    uploadedPaths.push(storagePath);
    return `https://firebasestorage.googleapis.com/v0/b/garaz-strojov/o/${encodeURIComponent(
      storagePath
    )}?alt=media`;
  };

  const orig1 = new Blob([new Uint8Array(4096)], { type: 'image/jpeg' });
  const orig2 = new Blob([new Uint8Array(6144)], { type: 'image/jpeg' });

  const rawDualMachine = normalizeMachineRecord({
    id: machineId,
    exactName: 'JCB 4CX',
    group: 'stavba',
    category: 'Bagre',
    photo: 'data:image/jpeg;base64,/9j/PRIMARY_IMG',
    imageUrl: 'data:image/jpeg;base64,/9j/PRIMARY_IMG',
    thumbUrl: 'data:image/jpeg;base64,/9j/PRIMARY_THUMB',
    secondaryPhotoUrl: 'data:image/jpeg;base64,/9j/SECOND_IMG',
    secondaryThumbUrl: 'data:image/jpeg;base64,/9j/SECOND_THUMB',
    captureSource: 'camera',
    entries: [
      {
        id: 'entry-dual-1',
        photo: 'data:image/jpeg;base64,/9j/PRIMARY_IMG',
        imageUrl: 'data:image/jpeg;base64,/9j/PRIMARY_IMG',
        thumbUrl: 'data:image/jpeg;base64,/9j/PRIMARY_THUMB',
        captureSource: 'camera',
        createdAt: 1700000000000,
      },
      {
        id: 'entry-dual-2',
        photo: 'data:image/jpeg;base64,/9j/SECOND_IMG',
        imageUrl: 'data:image/jpeg;base64,/9j/SECOND_IMG',
        thumbUrl: 'data:image/jpeg;base64,/9j/SECOND_THUMB',
        captureSource: 'camera',
        createdAt: 1700000000001,
      },
    ],
    createdAt: 1700000000000,
  });

  const uploaded = await uploadMachineMediaToStorage(
    rawDualMachine,
    uid,
    {
      originalFile: orig1,
      secondaryOriginalFile: orig2,
      captureSource: 'camera',
    },
    {
      uploadFn: mockUploadFn,
      uploadOriginalFn: mockUploadFn,
    }
  );

  assert.ok(uploadedPaths.includes(`users/${uid}/originals/${machineId}.jpg`));
  assert.ok(uploadedPaths.includes(`users/${uid}/originals/${machineId}_2.jpg`));
  assert.ok(uploadedPaths.includes(`users/${uid}/machines/${machineId}/entry-dual-1.jpg`));
  assert.ok(uploadedPaths.includes(`users/${uid}/machines/${machineId}/entry-dual-2.jpg`));

  assert.equal(getMachineEntries(uploaded).length, 2);
  assert.match(uploaded.originalPhotoUrl, /machine-dual-77\.jpg/);
  assert.match(uploaded.secondaryPhotoUrl, /entry-dual-2\.jpg/);
  assert.match(uploaded.secondaryOriginalPhotoUrl, /machine-dual-77_2\.jpg/);
  assert.equal(uploaded.originalFileSize, 4096);
  assert.equal(uploaded.secondaryOriginalFileSize, 6144);

  // 3. Firestore payload preserves secondary fields cleanly without raw Blob objects
  const firestorePayload = prepareMachineForFirestore(uploaded, uid);
  assert.equal(firestorePayload.secondaryPhotoUrl, uploaded.secondaryPhotoUrl);
  assert.equal(
    firestorePayload.secondaryOriginalPhotoUrl,
    uploaded.secondaryOriginalPhotoUrl
  );
  assert.equal(firestorePayload.secondaryOriginalFileSize, 6144);
  assert.equal(firestorePayload.originalFile, undefined);
  assert.equal(firestorePayload.secondaryOriginalFile, undefined);

  // 4. Lightbox resolves photo 1 original on index 0 and photo 2 original on index 1 (even on flat record without entries[1])
  const lb0 = resolveMachinePhotoForLightbox(uploaded, 0);
  const lb1 = resolveMachinePhotoForLightbox(uploaded, 1);
  assert.equal(lb0.displayUrl, uploaded.originalPhotoUrl);
  assert.equal(lb0.originalFileSize, 4096);
  assert.equal(lb1.displayUrl, uploaded.secondaryOriginalPhotoUrl);
  assert.equal(lb1.originalFileSize, 6144);

  const flatDualMachine = {
    id: 'flat-dual',
    photoUrl: 'https://example.com/1.jpg',
    originalPhotoUrl: 'https://example.com/1_orig.jpg',
    secondaryPhotoUrl: 'https://example.com/2.jpg',
    secondaryOriginalPhotoUrl: 'https://example.com/2_orig.jpg',
    secondaryOriginalFileSize: 8192,
  };
  assert.equal(getMachineEntries(flatDualMachine).length, 2);
  assert.equal(
    resolveMachinePhotoForLightbox(flatDualMachine, 1).displayUrl,
    'https://example.com/2_orig.jpg'
  );
  assert.equal(
    resolveMachinePhotoForLightbox(flatDualMachine, 1).originalFileSize,
    8192
  );

  // 5. Deleting the machine deletes BOTH optimized photos AND BOTH originals, silently ignoring object-not-found
  const deletedTargets = [];
  const delRes = await deleteMachineFromDB(uploaded, uid, {
    skipIndexedDB: true,
    skipTombstone: true,
    deleteDocFn: async () => {},
    deleteStorageFn: async (target) => {
      deletedTargets.push(target);
      if (target.endsWith('_thumb.jpg')) {
        const err = new Error('not found');
        err.code = 'storage/object-not-found';
        throw err;
      }
    },
  });
  assert.equal(delRes.status, 'synced');
  assert.ok(
    deletedTargets.includes(`users/${uid}/machines/${machineId}/entry-dual-1.jpg`),
    'Primary optimized photo must be deleted'
  );
  assert.ok(
    deletedTargets.includes(`users/${uid}/machines/${machineId}/entry-dual-2.jpg`),
    'Secondary optimized photo must be deleted'
  );
  assert.ok(
    deletedTargets.includes(`users/${uid}/originals/${machineId}.jpg`),
    'Primary original photo must be deleted'
  );
  assert.ok(
    deletedTargets.includes(`users/${uid}/originals/${machineId}_2.jpg`),
    'Secondary original photo (_2.jpg) must be deleted'
  );

  // 6. UI wiring checks
  const analyzeSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(analyzeSrc, /id="btn-add-secondary-photo"/);
  assert.match(analyzeSrc, /Pridať iný uhol \/ bližšie/);
  assert.match(analyzeSrc, /data-ai-photo-tip="true"/);

  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /data-photo-switcher="true"/);
  assert.match(detailSrc, /data-photo-thumb-index=/);

  const diagSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
    'utf8'
  );
  assert.match(diagSrc, /data-ai-secondary-photo=/);
});

test('isNeverIdentifiedMachine selects only never-identified Parking items and skips attempted, yellow/uncertain, rejected, and categorized machines', () => {
  // Never-identified Parking items -> true
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-1',
      status: 'pending',
      aiBase64: 'ZmFrZQ==',
    }),
    true
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-2',
      status: 'pending',
      aiAttempted: false,
      aiStatus: 'pending',
      photoDataUrl: 'data:image/jpeg;base64,ZmFrZQ==',
    }),
    true
  );
  // Offline network-error retry without prior AI evaluation -> still eligible on next Wi-Fi
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-net-err',
      status: 'error',
      aiAttempted: false,
      errorMessage: 'Stratilo sa pripojenie na internet.',
    }),
    true
  );

  // Already attempted / yellow / uncertain / rejected / categorized -> false (prevents infinite loops!)
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-attempted',
      status: 'pending',
      aiAttempted: true,
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-yellow-confirm',
      status: 'confirm',
      aiAttempted: true,
      aiStatus: 'uncertain',
      yellowWarning: true,
      pendingConfirmDraft: { exactName: 'Pásové rýpadlo', category: 'Bagre' },
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-yellow-legacy',
      status: 'confirm',
      pendingConfirmDraft: { exactName: 'Bager' },
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-rejected',
      status: 'rejected',
      rejectReason: 'Na fotke nie je pracovný stroj.',
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-with-diag',
      status: 'pending',
      aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low' },
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'park-with-meta',
      status: 'pending',
      aiMetadata: { modelUsed: 'gemini-4-neon', attempted: true },
    }),
    false
  );
  assert.equal(
    isNeverIdentifiedMachine({
      id: 'machine-in-garage',
      group: 'stavba',
      category: 'Bagre',
      exactName: 'JCB 4CX',
    }),
    false
  );
  assert.equal(isNeverIdentifiedMachine(null), false);
});

test('canAutoIdentifyOnWifi enforces connection.type === wifi when supported and safely falls back to navigator.onLine when unsupported', () => {
  // Offline always returns false (even if connection.type claims wifi)
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: false, connection: { type: 'wifi' } }),
    false
  );
  assert.equal(canAutoIdentifyOnWifi({ onLine: false }), false);

  // Android Chrome / browsers supporting navigator.connection.type: require strictly 'wifi'
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { type: 'wifi' } }),
    true
  );
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { type: 'cellular' } }),
    false
  );
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { type: 'none' } }),
    false
  );
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { type: 'bluetooth' } }),
    false
  );

  // Desktop / Safari where navigator.connection.type is missing or 'unknown': fallback to onLine === true
  assert.equal(canAutoIdentifyOnWifi({ onLine: true }), true);
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { effectiveType: '4g' } }),
    true
  );
  assert.equal(
    canAutoIdentifyOnWifi({ onLine: true, connection: { type: 'unknown' } }),
    true
  );
});

test('processAutoIdentifyParkingQueue runs sequentially, moves confident machines to Garage, keeps yellow/uncertain on Parking without looping, and pauses on Wi-Fi loss / network error / rate limit', async () => {
  // 1. Confident move vs yellow/uncertain stay on Parking + already-attempted skipped
  let parkedState = [
    {
      id: 'park-confident',
      status: 'pending',
      aiAttempted: false,
      aiBase64: 'AAA=',
      photoDataUrl: 'data:image/jpeg;base64,AAA=',
    },
    {
      id: 'park-yellow',
      status: 'pending',
      aiAttempted: false,
      aiBase64: 'BBB=',
      photoDataUrl: 'data:image/jpeg;base64,BBB=',
    },
    {
      id: 'park-already-yellow',
      status: 'confirm',
      aiAttempted: true,
      aiStatus: 'uncertain',
      yellowWarning: true,
      aiBase64: 'CCC=',
      pendingConfirmDraft: { exactName: 'Starý bager' },
    },
  ];
  const garageMachines = [];
  const activeTimeline = [];
  let inFlightCount = 0;
  let maxConcurrent = 0;

  const firstRun = await processAutoIdentifyParkingQueue({
    items: parkedState,
    getLatestItem: (id) => parkedState.find((p) => p.id === id) || null,
    isWifiReady: () => true,
    onStartItem: (id) => activeTimeline.push(`start:${id}`),
    onFinishItem: (id) => activeTimeline.push(`finish:${id}`),
    identifyItem: async (item) => {
      inFlightCount += 1;
      maxConcurrent = Math.max(maxConcurrent, inFlightCount);
      await new Promise((r) => setTimeout(r, 5));
      inFlightCount -= 1;

      if (item.id === 'park-confident') {
        return {
          aiResult: {
            mode: 'gemini',
            status: 'ok',
            isMachine: true,
            confidence: 0.9,
            confidenceBreakdown: {
              typeConfidence: 'high',
              brandConfidence: 'high',
              modelConfidence: 'high',
            },
            exactName: 'JCB 4CX',
            group: 'stavba',
            category: 'Bagre',
          },
          locInfo: { location: 'Poprad' },
        };
      }
      return {
        aiResult: {
          mode: 'gemini',
          status: 'ok',
          isMachine: true,
          confidence: 0.55,
          confidenceBreakdown: {
            typeConfidence: 'medium',
            brandConfidence: 'low',
            modelConfidence: 'low',
          },
          exactName: 'Pásové rýpadlo',
          group: 'stavba',
          category: 'Bagre',
          aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low' },
        },
        locInfo: { location: 'Poprad' },
      };
    },
    onMoveToGarage: async (item, aiResult) => {
      garageMachines.push({
        id: `machine-from-${item.id}`,
        exactName: aiResult.exactName,
        group: aiResult.group,
        category: aiResult.category,
      });
      parkedState = parkedState.filter((p) => p.id !== item.id);
    },
    onMarkUncertain: async (item, aiResult) => {
      parkedState = parkedState.map((p) =>
        p.id === item.id
          ? {
              ...p,
              status: 'confirm',
              aiAttempted: true,
              aiStatus: 'uncertain',
              yellowWarning: true,
              matchStatus: 'review',
              aiDiagnostics: aiResult.aiDiagnostics || null,
              pendingConfirmDraft: { exactName: aiResult.exactName, category: aiResult.category },
            }
          : p
      );
    },
  });

  // Strictly sequential (never > 1 concurrent)
  assert.equal(maxConcurrent, 1);
  assert.deepEqual(activeTimeline, [
    'start:park-confident',
    'finish:park-confident',
    'start:park-yellow',
    'finish:park-yellow',
  ]);
  assert.deepEqual(firstRun.movedIds, ['park-confident']);
  assert.deepEqual(firstRun.uncertainIds, ['park-yellow']);
  // Confident machine moved to Garage category & removed from Parking
  assert.equal(garageMachines.length, 1);
  assert.equal(garageMachines[0].exactName, 'JCB 4CX');
  assert.equal(garageMachines[0].category, 'Bagre');
  assert.equal(
    parkedState.some((p) => p.id === 'park-confident'),
    false
  );
  // Uncertain/yellow machine stays on Parking marked aiAttempted=true so it will NEVER auto-loop
  const yellowAfter = parkedState.find((p) => p.id === 'park-yellow');
  assert.ok(yellowAfter);
  assert.equal(yellowAfter.status, 'confirm');
  assert.equal(yellowAfter.aiAttempted, true);
  assert.equal(yellowAfter.yellowWarning, true);
  assert.equal(isNeverIdentifiedMachine(yellowAfter), false);

  // Second run on updated Parking state MUST do 0 API calls (no infinite loop!)
  let secondRunCalls = 0;
  const secondRun = await processAutoIdentifyParkingQueue({
    items: parkedState,
    isWifiReady: () => true,
    identifyItem: async () => {
      secondRunCalls += 1;
      return { mode: 'gemini', status: 'ok', confidence: 0.9 };
    },
  });
  assert.equal(secondRunCalls, 0);
  assert.deepEqual(secondRun.processedIds, []);

  // 2. Network error leaves item unmarked (still eligible for next Wi-Fi) & pauses queue immediately
  const netQueue = [
    { id: 'park-net-1', status: 'pending', aiAttempted: false, aiBase64: 'AAA=' },
    { id: 'park-net-2', status: 'pending', aiAttempted: false, aiBase64: 'BBB=' },
  ];
  let netCalls = 0;
  const netRun = await processAutoIdentifyParkingQueue({
    items: netQueue,
    isWifiReady: () => true,
    identifyItem: async () => {
      netCalls += 1;
      return { mode: 'api-error', isNetworkError: true };
    },
  });
  assert.equal(netCalls, 1);
  assert.equal(netRun.stoppedReason, 'network_error');
  assert.equal(isNeverIdentifiedMachine(netQueue[0]), true);

  // 3. Switching off Wi-Fi mid-queue immediately stops before next item
  let wifiAvailable = true;
  let wifiCalls = 0;
  const wifiRun = await processAutoIdentifyParkingQueue({
    items: [
      { id: 'park-w1', status: 'pending', aiBase64: 'AAA=' },
      { id: 'park-w2', status: 'pending', aiBase64: 'BBB=' },
    ],
    isWifiReady: () => wifiAvailable,
    identifyItem: async () => {
      wifiCalls += 1;
      wifiAvailable = false; // switched to cellular after 1st photo
      return {
        mode: 'gemini',
        status: 'ok',
        confidence: 0.9,
        confidenceBreakdown: {
          typeConfidence: 'high',
          brandConfidence: 'high',
          modelConfidence: 'high',
        },
      };
    },
  });
  assert.equal(wifiCalls, 1);
  assert.equal(wifiRun.stoppedReason, 'wifi_lost');
  assert.deepEqual(wifiRun.movedIds, ['park-w1']);

  // 4. Daily AI rate limit pauses queue immediately without marking as yellow
  let limitCalls = 0;
  const limitRun = await processAutoIdentifyParkingQueue({
    items: [
      { id: 'park-rl1', status: 'pending', aiBase64: 'AAA=' },
      { id: 'park-rl2', status: 'pending', aiBase64: 'BBB=' },
    ],
    isWifiReady: () => true,
    identifyItem: async () => {
      limitCalls += 1;
      return { mode: 'rate-limit', errorMessage: 'Denný limit vyčerpaný' };
    },
  });
  assert.equal(limitCalls, 1);
  assert.equal(limitRun.stoppedReason, 'rate-limit');
  assert.deepEqual(limitRun.uncertainIds, []);

  // 5. Verify classifyAutoIdentifyOutcome & UI wiring in ParkingView.jsx and App.jsx
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      confidence: 0.9,
      confidenceBreakdown: { typeConfidence: 'high', brandConfidence: 'high' },
    }).action,
    'move_to_garage'
  );
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      confidence: 0.72,
      confidenceBreakdown: { typeConfidence: 'medium', brandConfidence: 'high' },
    }).action,
    'mark_uncertain'
  );

  const parkingViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/ParkingView.jsx'),
    'utf8'
  );
  assert.match(parkingViewSrc, /currentlyIdentifyingId/);
  assert.match(parkingViewSrc, /data-identifying-now=/);
  assert.match(parkingViewSrc, /Identifikujem\.\.\./);
  assert.match(parkingViewSrc, /animate-pulse/);
  assert.match(parkingViewSrc, /animate-spin/);
  assert.match(parkingViewSrc, /Identifikovať znova/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /useAutoIdentifyParking/);
  assert.match(appSrc, /currentlyIdentifyingId=\{currentlyIdentifyingId\}/);
});

test('all yellow machines (low_confidence, lego_unverified, missing_diagnostics) move to Parking while Garage & Header keep 100% green machines only', async () => {
  const greenReal = normalizeMachineRecord({
    id: 'm-green-real',
    exactName: 'CAT 320',
    group: 'stavba',
    category: 'Bagre',
    photo: 'https://example.com/cat.jpg',
    createdAt: 1000,
    aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'high', visualClues: 'CAT 320' },
  });
  const greenManual = normalizeMachineRecord({
    id: 'm-green-manual',
    exactName: 'Tatra 815',
    group: 'nakladiaky',
    category: 'Sklápače',
    photo: 'https://example.com/tatra.jpg',
    createdAt: 2000,
    manuallyVerified: true,
    aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low', visualClues: 'Z diaľky' },
  });
  const yellowLowConf = normalizeMachineRecord({
    id: 'm-yellow-low',
    exactName: 'Neistý bager',
    group: 'stavba',
    category: 'Bagre',
    photo: 'https://example.com/low.jpg',
    createdAt: 3000,
    aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'medium', visualClues: 'Bez loga' },
  });
  const yellowLego = normalizeMachineRecord({
    id: 'm-yellow-lego',
    exactName: 'LEGO Technic 42199',
    group: 'hracky',
    category: 'Moje hračky',
    isToyOrModel: true,
    toyManufacturer: 'LEGO',
    photo: 'https://example.com/lego.jpg',
    createdAt: 5000,
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'LEGO dieliky',
      rebrickableStatus: 'no_match',
    },
  });
  const yellowLegacy = normalizeMachineRecord({
    id: 'm-yellow-legacy',
    exactName: 'Starší traktor',
    group: 'pole-les',
    category: 'Traktory',
    photo: 'https://example.com/old.jpg',
    createdAt: 4000,
  });

  // 1. All 3 yellow reasons classify as yellow parked machines
  assert.equal(isYellowParkedMachine(greenReal), false);
  assert.equal(isYellowParkedMachine(greenManual), false);
  assert.equal(isYellowParkedMachine(yellowLowConf), true);
  assert.equal(isYellowParkedMachine(yellowLego), true);
  assert.equal(isYellowParkedMachine(yellowLegacy), true);

  // 2. Partition keeps only green machines in Garage and moves all 3 yellow machines to Parking
  const allMachines = [greenReal, greenManual, yellowLowConf, yellowLego, yellowLegacy];
  const { garageMachines, yellowMachines } = partitionGarageMachines(allMachines);
  assert.deepEqual(
    garageMachines.map((m) => m.id),
    ['m-green-real', 'm-green-manual']
  );
  assert.deepEqual(
    yellowMachines.map((m) => m.id),
    ['m-yellow-low', 'm-yellow-lego', 'm-yellow-legacy']
  );

  // 3. Garage counters & Header rank ignore yellow machines; Parking count includes offline + yellow
  const garageCounts = computeTaxonomyCounts(garageMachines);
  assert.equal(garageCounts.total, 2);
  assert.equal(garageCounts.toysCount, 0);
  assert.equal(garageCounts.byGroup.get('stavba'), 1);
  assert.equal(garageCounts.byGroup.get('nakladiaky'), 1);
  assert.equal(garageCounts.byGroup.get('pole-les'), 0);
  assert.equal(getTopCategoryRankTitle(garageMachines), getRankTitleForCategory('Sklápače'));
  assert.notEqual(getTopCategoryRankTitle(garageMachines), getTopCategoryRankTitle(allMachines));

  // 4. Unified Parking list merges offline photos and yellow machines newest-first by createdAt
  const offlineItems = [
    { id: 'off-1', createdAt: 2500, status: 'pending', photoDataUrl: 'data:image/jpeg;base64,A' },
    { id: 'off-2', createdAt: 6000, status: 'pending', photoDataUrl: 'data:image/jpeg;base64,B' },
  ];
  const unified = buildUnifiedParkingEntries(offlineItems, yellowMachines);
  assert.deepEqual(
    unified.map((entry) => `${entry.kind}:${entry.id}`),
    [
      'offline:off-2',
      'yellow:m-yellow-lego',
      'yellow:m-yellow-legacy',
      'yellow:m-yellow-low',
      'offline:off-1',
    ]
  );

  // 5. Editing a yellow machine via updateMachineMetadata turns it green and survives Firestore reload
  // even when entries[0].manuallyVerified was previously explicitly false (e.g. after uncertain re-identify)
  const yellowWithExplicitFalseEntry = normalizeMachineRecord({
    id: 'm-yellow-reid',
    exactName: 'Neistý nakladač',
    group: 'stavba',
    category: 'Nakladače',
    photo: 'https://example.com/loader.jpg',
    imageUrl: 'https://example.com/loader.jpg',
    manuallyVerified: false,
    aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low', visualClues: 'Z diaľky' },
    entries: [
      {
        id: 'e-1',
        photo: 'https://example.com/loader.jpg',
        imageUrl: 'https://example.com/loader.jpg',
        manuallyVerified: false,
        aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low', visualClues: 'Z diaľky' },
      },
    ],
  });
  assert.equal(isYellowParkedMachine(yellowWithExplicitFalseEntry), true);

  let capturedFsPatch = null;
  const { machine: editedLocal } = await updateMachineMetadata(
    yellowWithExplicitFalseEntry.id,
    { subcategoryId: 'sub-bagre', brand: 'JCB' },
    'uid-test',
    {
      existingMachine: yellowWithExplicitFalseEntry,
      localPutFn: async () => {},
      updateDocFn: async (_id, patch) => {
        capturedFsPatch = patch;
      },
    }
  );
  assert.equal(isYellowParkedMachine(editedLocal), false);
  assert.equal(capturedFsPatch?.manuallyVerified, true);

  // Simulate Firestore reload on another device where entries[0].manuallyVerified is still false
  // because updateDoc only patched top-level metadata fields
  const reloadedFromFirestore = normalizeMachineRecord({
    ...yellowWithExplicitFalseEntry,
    ...capturedFsPatch,
    entries: yellowWithExplicitFalseEntry.entries,
  });
  assert.equal(reloadedFromFirestore.manuallyVerified, true);
  assert.equal(reloadedFromFirestore.entries[0].manuallyVerified, true);
  assert.equal(getIdentificationMatchStatus(reloadedFromFirestore).color, 'green');
  assert.equal(isYellowParkedMachine(reloadedFromFirestore), false);

  // 6. Yellow saved machines are never picked up by automatic Wi-Fi identification
  assert.equal(isNeverIdentifiedMachine(yellowLowConf), false);
  assert.equal(isNeverIdentifiedMachine(yellowLego), false);
  assert.equal(isNeverIdentifiedMachine(yellowLegacy), false);

  // 7. Verify ParkingView.jsx & App.jsx wiring:
  // - Yellow card shows ONLY "Identifikovať znova" and "Vymazať" inside data-yellow-card-actions
  // - Main Garage views & Header receive green-only garageMachines
  const parkingViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/ParkingView.jsx'),
    'utf8'
  );
  const actionsMatch = parkingViewSrc.match(
    /data-yellow-card-actions="true"[\s\S]*?<\/div>\s*<\/article>/
  );
  assert.ok(actionsMatch, 'Yellow card actions container should exist in ParkingView.jsx');
  const yellowActionsBlock = actionsMatch[0];
  const yellowButtonMatches = yellowActionsBlock.match(/<button\b/g) || [];
  assert.equal(
    yellowButtonMatches.length,
    2,
    'Yellow card on Parking must render strictly 2 action buttons'
  );
  assert.match(yellowActionsBlock, /Identifikovať znova/);
  assert.match(yellowActionsBlock, /Vymazať/);
  assert.doesNotMatch(yellowActionsBlock, /Potvrdiť|preparkovať|Galéria/i);
  assert.match(parkingViewSrc, /onOpenYellowMachine/);
  assert.match(parkingViewSrc, /buildUnifiedParkingEntries/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /partitionGarageMachines\(machines\)/);
  assert.match(appSrc, /parkedCount=\{parkedPhotos\.length \+ yellowMachines\.length\}/);
  assert.match(appSrc, /<Header[\s\S]*?machines=\{garageMachines\}/);
  assert.match(appSrc, /<HomeGrid[\s\S]*?machines=\{garageMachines\}/);
  assert.match(appSrc, /<SubcategoriesView[\s\S]*?machines=\{garageMachines\}/);
  assert.match(appSrc, /<ParkingView[\s\S]*?yellowMachines=\{yellowMachines\}/);
});

test('normalizeCandidateModels and api/identify.js validate same-brand candidateModels, reject cross-brand or unknown-brand lists, and enable photoTip + 1x free retry during model dilemmas', async () => {
  // 1. Valid same-brand dilemma (2-4 models, aliases CAT/Caterpillar + bare model code)
  const validCat = normalizeCandidateModels(
    [
      { name: 'CAT 308 CR', hint: '8-tonový pásový bager, kompaktná zadná časť' },
      { name: 'Caterpillar 309 CR', hint: '9-tonová verzia s dlhším ramenom' },
      { name: '310', hint: '10-tonový model s pevným ramenom' },
      { name: 'CAT 308 CR', hint: 'duplikát' },
      { name: 'CAT 307.5', hint: 'kompaktnejšia verzia' },
      { name: 'CAT 306 CR', hint: '5. položka má byť odrezaná na max 4' },
    ],
    'CAT',
    { brandConfidence: 'high', modelConfidence: 'low' }
  );
  assert.equal(validCat.length, 4);
  assert.deepEqual(
    validCat.map((c) => c.name),
    ['CAT 308 CR', 'Caterpillar 309 CR', 'CAT 310', 'CAT 307.5']
  );
  assert.equal(validCat[0].hint, '8-tonový pásový bager, kompaktná zadná časť');

  // 2. Rejects when modelConfidence === 'high' (no dilemma)
  assert.deepEqual(
    normalizeCandidateModels(
      [
        { name: 'CAT 308 CR', hint: '8 t' },
        { name: 'CAT 309 CR', hint: '9 t' },
      ],
      'CAT',
      { brandConfidence: 'high', modelConfidence: 'high' }
    ),
    []
  );

  // 3. Rejects when brandConfidence === 'low' or brand is empty
  assert.deepEqual(
    normalizeCandidateModels(
      [
        { name: 'CAT 308 CR', hint: '8 t' },
        { name: 'CAT 309 CR', hint: '9 t' },
      ],
      'CAT',
      { brandConfidence: 'low', modelConfidence: 'low' }
    ),
    []
  );
  assert.deepEqual(
    normalizeCandidateModels(
      [
        { name: 'CAT 308 CR', hint: '8 t' },
        { name: 'CAT 309 CR', hint: '9 t' },
      ],
      '',
      { brandConfidence: 'medium', modelConfidence: 'low' }
    ),
    []
  );

  // 4. Rejects cross-brand candidates (different brands -> empty [])
  assert.deepEqual(
    normalizeCandidateModels(
      [
        { name: 'CAT 308 CR', hint: 'žltý bager' },
        { name: 'Volvo EC80', hint: 'švédsky bager' },
        { name: 'Komatsu PC88', hint: 'japonský bager' },
      ],
      'CAT',
      { brandConfidence: 'medium', modelConfidence: 'low' }
    ),
    []
  );

  // 5. Works for toys / LEGO sets of the same brand
  const validLego = normalizeCandidateModels(
    [
      { name: 'LEGO City 60420', hint: 'Žltý bager (2024)' },
      { name: 'LEGO City 60385', hint: 'Stavebný bager (2023)' },
    ],
    'LEGO',
    { brandConfidence: 'high', modelConfidence: 'medium' }
  );
  assert.equal(validLego.length, 2);
  assert.equal(extractModelFromCandidateName('CAT 308 CR', 'CAT'), '308 CR');

  // 6. End-to-end backend api/identify.js check (same-brand dilemma vs cross-brand rejection)
  const {
    default: identifyHandler,
    STEP1_VISION_SCHEMA,
    buildStep1VisionPrompt,
  } = await import('../api/identify.js');
  const identifySrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  assert.doesNotMatch(identifySrc, /firebase-admin/);
  assert.ok(STEP1_VISION_SCHEMA.properties.candidateModels);
  assert.match(buildStep1VisionPrompt(), /candidateModels/);

  const prevFetch = globalThis.fetch;
  const prevEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    FIREBASE_SERVICE_ACCOUNT: process.env.FIREBASE_SERVICE_ACCOUNT,
    FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY,
    GEMINI_RETRY_DELAY_MS: process.env.GEMINI_RETRY_DELAY_MS,
  };
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  process.env.GEMINI_API_KEY = 'test-gemini-key-1234567890';
  process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
    project_id: 'garaz-strojov',
    client_email: 'test-sa@garaz-strojov.iam.gserviceaccount.com',
    private_key: testPem,
  });
  process.env.FIREBASE_WEB_API_KEY = 'test-web-api-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';

  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      out,
      setHeader() {},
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

  let scenario = 'same_brand_dilemma';
  const geminiConfigs = [];

  globalThis.fetch = async (url, init = {}) => {
    const urlStr = String(url);
    if (urlStr.includes('identitytoolkit.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'uid-cand-1', email: 'tester@example.com' }],
        }),
      };
    }
    if (urlStr.includes('oauth2.googleapis.com/token')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'mock-access-token', expires_in: 3600 }),
      };
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      if ((init.method || 'GET').toUpperCase() === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ fields: { count: { integerValue: '1' } } }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }
    if (urlStr.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(init.body || '{}');
      const parts = reqBody?.contents?.[0]?.parts || [];
      const hasInlineImg = parts.some((p) => Boolean(p?.inlineData?.data));
      geminiConfigs.push({
        hasInlineImg,
        thinkingLevel: reqBody?.generationConfig?.thinkingConfig?.thinkingLevel,
        maxOutputTokens: reqBody?.generationConfig?.maxOutputTokens,
      });

      if (hasInlineImg) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        visibleText: ['CAT'],
                        visualCues: {
                          chassis: 'gumené pásy',
                          workTool: 'podkopová lyžica',
                          dominantColor: 'žltá',
                          environment: 'stavenisko',
                        },
                        scaleAssessment: 'Skutočný stavebný stroj na hline.',
                        confidence: {
                          typeConfidence: 'high',
                          brandConfidence: 'high',
                          modelConfidence: 'low',
                        },
                        isMachine: true,
                        isToyOrModel: false,
                        machineType: 'pásové rýpadlo',
                        brand: 'CAT',
                        model: '',
                        exactName: 'CAT',
                        visualNotes: 'Čitateľné logo CAT, číselný štítok v tieni.',
                        photoTip: 'Skús odfotiť bližšie číslo modelu na ramene.',
                        candidateModels:
                          scenario === 'same_brand_dilemma'
                            ? [
                                { name: 'CAT 308 CR', hint: '8-tonový bager, kompaktná zadná časť' },
                                { name: 'CAT 309 CR', hint: '9-tonová verzia s dlhším ramenom' },
                              ]
                            : [
                                { name: 'CAT 308 CR', hint: 'žltý bager' },
                                { name: 'Volvo EC80', hint: 'iný výrobca' },
                              ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      visualClues: {
                        markingsAndLogos: 'CAT',
                        colorSchemeAndDesign: 'Žltý CAT bager',
                        chassisAndWorkPart: 'Pásy + lyžica',
                        environmentAndScale: 'Stavenisko',
                      },
                      brand: 'CAT',
                      model: '',
                      name: 'CAT',
                      exactName: 'CAT',
                      status: 'ok',
                      confidence: 'medium',
                      retryHint: '',
                      photoTip: 'Skús odfotiť bližšie číslo modelu na ramene.',
                      isMachine: true,
                      group: 'stavba',
                      category: 'Bagre',
                      alternativeSubcategories: [],
                      candidateModels:
                        scenario === 'same_brand_dilemma'
                          ? [
                              { name: 'CAT 308 CR', hint: '8-tonový bager, kompaktná zadná časť' },
                              { name: 'CAT 309 CR', hint: '9-tonová verzia s dlhším ramenom' },
                            ]
                          : [
                              { name: 'CAT 308 CR', hint: 'žltý bager' },
                              { name: 'Volvo EC80', hint: 'iný výrobca' },
                            ],
                      isToyOrModel: false,
                      isExactReplica: false,
                      originalMachineName: '',
                      toyManufacturer: '',
                      toyDimensions: '',
                      detectedObjectLabel: 'pásové rýpadlo',
                      categoryEmoji: '🏗️',
                      colorName: 'Žltá',
                      colorHex: '#FFB800',
                      shortDescription: 'Silný pásový bager CAT kope hlboké jamy.',
                      detailedDescription: 'Pásové rýpadlo značky CAT pracuje na stavbe.',
                      chassis: 'Pásový',
                      weight: '8,5 t',
                      capacityOrReach: '0,3 m³',
                      stats: [
                        { label: 'Výkon motora', value: '70 HP', stars: 2 },
                        { label: 'Hmotnosť', value: '8,5 t', stars: 2 },
                        { label: 'Objem lyžice', value: '0,3 m³', stars: 2 },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL: ${urlStr}`);
  };

  try {
    // Same-brand dilemma returns 2 candidateModels + photoTip + free retry token
    scenario = 'same_brand_dilemma';
    const resSame = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resSame
    );
    assert.equal(resSame.out.statusCode, 200);
    assert.equal(resSame.out.body.candidateModels.length, 2);
    assert.deepEqual(
      resSame.out.body.candidateModels.map((c) => c.name),
      ['CAT 308 CR', 'CAT 309 CR']
    );
    assert.ok(resSame.out.body.photoTip);
    assert.ok(resSame.out.body.ambiguityRetryToken);
    assert.equal(geminiConfigs[0].thinkingLevel, 'low');
    assert.ok(geminiConfigs[0].maxOutputTokens >= 4096);
    assert.equal(geminiConfigs[1].thinkingLevel, undefined);
    assert.ok(geminiConfigs[1].maxOutputTokens >= 4096);

    // Cross-brand candidates are rejected to empty []
    scenario = 'cross_brand';
    const resCross = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resCross
    );
    assert.equal(resCross.out.statusCode, 200);
    assert.deepEqual(resCross.out.body.candidateModels, []);
    assert.deepEqual(resCross.out.body.result.candidateModels, []);
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('candidate model 1-tap selection confirms straight to Garage while Nie som si istý keeps brand-only yellow machine on Parking with saved candidateModels for later confirmation', async () => {
  const candidates = [
    { name: 'CAT 308 CR', hint: '8-tonový pásový bager, kompaktná zadná časť' },
    { name: 'CAT 309 CR', hint: '9-tonová verzia s dlhším ramenom' },
  ];

  const baseDraft = {
    id: 'm-cat-dilemma',
    brand: 'CAT',
    model: '308?',
    name: 'CAT 308?',
    exactName: 'CAT 308?',
    group: 'stavba',
    category: 'Bagre',
    photo: 'https://example.com/cat-dilemma.jpg',
    imageUrl: 'https://example.com/cat-dilemma.jpg',
    candidateModels: candidates,
    aiDiagnostics: {
      modelUsed: 'gemini-4-neon',
      confidence: 'medium',
      confidenceBreakdown: {
        typeConfidence: 'high',
        brandConfidence: 'high',
        modelConfidence: 'low',
      },
      visualClues: 'Logo CAT na ramene',
      candidateModels: candidates,
    },
  };

  // 1. Selecting a concrete candidate confirms directly to Garage (green, manuallyVerified=true, active candidates cleared)
  const pickedPatch = buildCandidateSelectionUpdate(baseDraft, candidates[0]);
  assert.equal(pickedPatch.exactName, 'CAT 308 CR');
  assert.equal(pickedPatch.model, '308 CR');
  assert.equal(pickedPatch.brand, 'CAT');
  assert.equal(pickedPatch.manuallyVerified, true);
  assert.deepEqual(pickedPatch.candidateModels, []);

  const confirmedMachine = normalizeMachineRecord({
    ...baseDraft,
    ...pickedPatch,
  });
  assert.equal(isYellowParkedMachine(confirmedMachine), false);
  assert.equal(getIdentificationMatchStatus(confirmedMachine).color, 'green');
  assert.equal(confirmedMachine.candidateModels, undefined);
  assert.equal(confirmedMachine.aiDiagnostics.candidateModels.length, 2);

  // 2. Selecting "Nie som si istý" strips guessed model, keeps brand-only + candidateModels, stays yellow -> Parking
  const unsurePatch = buildCandidateSelectionUpdate(baseDraft, 'unsure');
  assert.equal(unsurePatch.brand, 'CAT');
  assert.equal(unsurePatch.model, '');
  assert.equal(unsurePatch.exactName, 'CAT');
  assert.equal(unsurePatch.manuallyVerified, false);
  assert.equal(unsurePatch.candidateModels.length, 2);

  const parkedYellowMachine = normalizeMachineRecord({
    ...baseDraft,
    ...unsurePatch,
  });
  assert.equal(isYellowParkedMachine(parkedYellowMachine), true);
  assert.equal(getIdentificationMatchStatus(parkedYellowMachine).color, 'yellow');
  assert.equal(parkedYellowMachine.exactName, 'CAT');
  assert.equal(parkedYellowMachine.candidateModels.length, 2);

  // Firestore payload persists candidateModels while machine is yellow/unverified
  const fsDoc = prepareMachineForFirestore(parkedYellowMachine, 'uid-cand-2');
  assert.equal(Array.isArray(fsDoc.candidateModels), true);
  assert.equal(fsDoc.candidateModels.length, 2);
  assert.equal(fsDoc.candidateModels[0].name, 'CAT 308 CR');

  // 3. Later confirmation in MachineDetailModal via updateMachineMetadata moves machine from Parking -> Garage
  let capturedPatch = null;
  const laterPatch = buildCandidateSelectionUpdate(parkedYellowMachine, candidates[1]);
  const { machine: confirmedLater } = await updateMachineMetadata(
    parkedYellowMachine.id,
    laterPatch,
    'uid-cand-2',
    {
      existingMachine: parkedYellowMachine,
      localPutFn: async () => {},
      updateDocFn: async (_id, patch) => {
        capturedPatch = patch;
      },
    }
  );
  assert.equal(confirmedLater.exactName, 'CAT 309 CR');
  assert.equal(confirmedLater.model, '309 CR');
  assert.equal(confirmedLater.manuallyVerified, true);
  assert.equal(confirmedLater.candidateModels, undefined);
  assert.equal(confirmedLater.aiDiagnostics.candidateModels.length, 2);
  assert.equal(isYellowParkedMachine(confirmedLater), false);
  assert.equal(capturedPatch.manuallyVerified, true);
  assert.deepEqual(capturedPatch.candidateModels, []);
  assert.equal('photo' in capturedPatch, false);

  // 4. Wi-Fi auto-identify keeps candidateModels dilemmas uncertain/yellow on Parking
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      confidence: 0.72,
      confidenceBreakdown: {
        typeConfidence: 'high',
        brandConfidence: 'high',
        modelConfidence: 'low',
      },
      candidateModels: candidates,
    }).action,
    'mark_uncertain'
  );

  // 5. Verify UI wiring across AnalyzeModal, MachineDetailModal, AiDiagnosticsPanel, and App
  const analyzeSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(analyzeSrc, /data-candidate-model-picker="true"/);
  assert.match(analyzeSrc, /data-candidate-model-option=/);
  assert.match(analyzeSrc, /Nie som si istý/);
  assert.match(analyzeSrc, /buildCandidateSelectionUpdate/);

  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /data-detail-candidate-picker="true"/);
  assert.match(detailSrc, /data-detail-candidate-option=/);
  assert.match(detailSrc, /handlePickSavedCandidate/);

  const diagSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
    'utf8'
  );
  assert.match(diagSrc, /data-ai-candidate-models="true"/);
  assert.match(diagSrc, /diag\.candidateModels/);
});

test('LEGO Google Search grounding extracts XXXXX-1 set numbers, double-verifies 60498-1 (LEGO City Tractor 2026) against Rebrickable API, blocks hallucinations, and handles empty/timeout fallbacks safely', async () => {
  const {
    default: identifyHandler,
    normalizeLegoSetNumFormat,
    extractLegoSetCandidatesFromWebSearch,
    buildLegoWebSearchPrompt,
    shouldRunLegoWebSearchFallback,
    LEGO_WEB_SEARCH_TIMEOUT_MS,
  } = await import('../api/identify.js');

  // 1. Set number format normalization (XXXXX-1) and rejection of standalone years
  assert.equal(normalizeLegoSetNumFormat('60498-1'), '60498-1');
  assert.equal(normalizeLegoSetNumFormat('60498'), '60498-1');
  assert.equal(
    normalizeLegoSetNumFormat('https://rebrickable.com/sets/60498-1/tractor/'),
    '60498-1'
  );
  assert.equal(normalizeLegoSetNumFormat('LEGO 60420'), '60420-1');
  assert.equal(normalizeLegoSetNumFormat('2026'), null);
  assert.equal(normalizeLegoSetNumFormat('2025'), null);
  assert.equal(normalizeLegoSetNumFormat(''), null);

  // 2. Extraction from JSON + groundingMetadata.groundingChunks + plain text
  const extractedJson = extractLegoSetCandidatesFromWebSearch({
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({
                bestSetNumber: '60498-1',
                candidateSetNumbers: ['60498-1', '60287'],
                reasoning: 'Tyrkysovo-čierny LEGO City traktor s bielymi diskami (2026).',
              }),
            },
          ],
        },
        groundingMetadata: {
          groundingChunks: [
            {
              web: {
                uri: 'https://rebrickable.com/sets/60498-1/tractor/',
                title: 'LEGO Set 60498-1 Tractor (2026 City) | Rebrickable',
              },
            },
          ],
        },
      },
    ],
  });
  assert.equal(extractedJson.bestSetNum, '60498-1');
  assert.deepEqual(extractedJson.candidateSetNums, ['60498-1', '60287-1']);
  assert.deepEqual(extractedJson.sources, [
    'https://rebrickable.com/sets/60498-1/tractor/',
  ]);

  const extractedFromPlainText = extractLegoSetCandidatesFromWebSearch({
    candidates: [
      {
        content: {
          parts: [
            {
              text: 'Podľa https://rebrickable.com/sets/60498-1/tractor/ ide o novinku z roku 2026 (LEGO City 60498).',
            },
          ],
        },
      },
    ],
  });
  assert.equal(extractedFromPlainText.bestSetNum, '60498-1');
  assert.deepEqual(extractedFromPlainText.candidateSetNums, ['60498-1']);

  // 3. Trigger policy: ONLY for LEGO sets with uncertain model OR missing Rebrickable exact match
  assert.ok(LEGO_WEB_SEARCH_TIMEOUT_MS >= 8000 && LEGO_WEB_SEARCH_TIMEOUT_MS <= 16000);
  assert.equal(
    shouldRunLegoWebSearchFallback(
      {
        isMachine: true,
        isToyOrModel: false,
        brand: 'CAT',
        confidenceBreakdown: { modelConfidence: 'low' },
      },
      null
    ),
    false
  );
  assert.equal(
    shouldRunLegoWebSearchFallback(
      {
        isMachine: true,
        isToyOrModel: true,
        brand: 'LEGO',
        confidenceBreakdown: { modelConfidence: 'high' },
      },
      { exactMatch: { set_num: '60420-1' } }
    ),
    false
  );
  assert.equal(
    shouldRunLegoWebSearchFallback(
      {
        isMachine: true,
        isToyOrModel: true,
        brand: 'LEGO',
        confidenceBreakdown: { modelConfidence: 'low' },
      },
      { exactMatch: null, status: 'no_match' }
    ),
    true
  );

  const webPrompt = buildLegoWebSearchPrompt({
    legoSeries: 'City',
    machineType: 'traktor',
    visualCues: {
      dominantColor: 'tyrkysová a čierna',
      chassis: 'veľké kolesá s bielymi diskami',
    },
    visualNotes: 'moderný traktor',
  });
  assert.match(webPrompt, /rebrickable\.com\/sets\//);
  assert.match(webPrompt, /tyrkysová a čierna/);

  // 4. End-to-end api/identify.js tests:
  //    (a) 60498-1 Tractor 2026 discovered via Google Search grounding + double-verified in Rebrickable API
  //    (b) Hallucinated set number 99999-1 rejected by Rebrickable 404
  //    (c) Timeout / empty web search falls back safely without throwing
  const prevFetch = globalThis.fetch;
  const prevEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    REBRICKABLE_API_KEY: process.env.REBRICKABLE_API_KEY,
    LEGO_WEB_SEARCH_TIMEOUT_MS: process.env.LEGO_WEB_SEARCH_TIMEOUT_MS,
    GEMINI_RETRY_DELAY_MS: process.env.GEMINI_RETRY_DELAY_MS,
    LEGO_LOCAL_CATALOG_DISABLED: process.env.LEGO_LOCAL_CATALOG_DISABLED,
  };
  process.env.GEMINI_API_KEY = 'test-gemini-key-lego-web';
  process.env.REBRICKABLE_API_KEY = 'test-rebrickable-key-lego-web';
  process.env.LEGO_WEB_SEARCH_TIMEOUT_MS = '2500';
  process.env.GEMINI_RETRY_DELAY_MS = '0';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';

  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      out,
      setHeader() {},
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

  let mode = 'verify_60498';
  let webSearchCallOpts = null;
  let rebrickableDirectCalls = [];

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'uid-admin-lego', email: 'ipistej@gmail.com' }],
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/?')) {
      // Simulates Rebrickable keyword search returning 0 results for color-based query
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/60498-1/')) {
      rebrickableDirectCalls.push(u);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          set_num: '60498-1',
          name: 'Tractor',
          year: 2026,
          theme_id: 52,
          num_parts: 204,
          set_img_url: 'https://cdn.rebrickable.com/media/sets/60498-1.jpg',
          set_url: 'https://rebrickable.com/sets/60498-1/tractor/',
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/99999-1/')) {
      rebrickableDirectCalls.push(u);
      return { ok: false, status: 404, json: async () => ({ detail: 'Not found.' }) };
    }
    if (u.includes('rebrickable.com/api/v3/lego/themes/52/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 52, name: 'City', parent_id: null }),
      };
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(init.body || '{}');
      const hasGoogleSearch =
        Array.isArray(reqBody?.tools) &&
        reqBody.tools.some((t) => Boolean(t?.googleSearch));
      const hasInlineImg = (reqBody?.contents?.[0]?.parts || []).some((p) =>
        Boolean(p?.inlineData?.data)
      );

      if (hasGoogleSearch) {
        webSearchCallOpts = {
          tools: reqBody.tools,
          thinkingLevel: reqBody?.generationConfig?.thinkingConfig?.thinkingLevel,
          maxOutputTokens: reqBody?.generationConfig?.maxOutputTokens,
          hasSignal: Boolean(init.signal),
        };
        if (mode === 'timeout') {
          const abortErr = new Error('The operation was aborted.');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (mode === 'empty') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [{ text: '{"bestSetNumber": null, "candidateSetNumbers": []}' }],
                  },
                },
              ],
            }),
          };
        }
        if (mode === 'hallucinated') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          bestSetNumber: '99999-1',
                          candidateSetNumbers: ['99999-1'],
                          reasoning: 'Neexistujúci set.',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        // mode === 'verify_60498'
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        bestSetNumber: '60498-1',
                        candidateSetNumbers: ['60498-1'],
                        reasoning: 'Tyrkysovo-čierny LEGO City traktor s bielymi diskami (2026).',
                      }),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    {
                      web: {
                        uri: 'https://rebrickable.com/sets/60498-1/tractor/',
                        title: 'LEGO Set 60498-1 Tractor (2026 City) | Rebrickable',
                      },
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      if (hasInlineImg) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        visibleText: ['LEGO'],
                        visualCues: {
                          chassis: 'veľké gumené kolesá s bielymi diskami',
                          workTool: 'poľnohospodársky traktor',
                          dominantColor: 'tyrkysová a čierna',
                          environment: 'koberec',
                        },
                        scaleAssessment: 'Fyzická stavebnica LEGO.',
                        confidence: {
                          typeConfidence: 'high',
                          brandConfidence: 'high',
                          modelConfidence: 'low',
                        },
                        isMachine: true,
                        isToyOrModel: true,
                        machineType: 'poľnohospodársky traktor',
                        brand: 'LEGO',
                        model: '',
                        exactName: 'LEGO',
                        visualNotes: 'Tyrkysovo-čierny LEGO City traktor s bielymi diskami.',
                        legoSeries: 'City',
                        legoSetNumber: null,
                        legoReleaseYear: null,
                        legoSearchQuery: 'turquoise black tractor white rims',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Step 2 response
      const isVerified60498 = mode === 'verify_60498';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      visualClues: {
                        markingsAndLogos: 'LEGO',
                        colorSchemeAndDesign: 'Tyrkysovo-čierny LEGO City traktor',
                        chassisAndWorkPart: 'Veľké kolesá s bielymi diskami',
                        environmentAndScale: 'LEGO hračka',
                      },
                      brand: 'LEGO',
                      model: isVerified60498 ? 'City 60498' : '',
                      name: isVerified60498 ? 'LEGO City 60498' : 'LEGO',
                      exactName: isVerified60498 ? 'LEGO City 60498' : 'LEGO',
                      status: 'ok',
                      confidence: isVerified60498 ? 'high' : 'medium',
                      retryHint: '',
                      isMachine: true,
                      group: 'pole-les',
                      category: 'Traktory',
                      isToyOrModel: true,
                      isExactReplica: false,
                      originalMachineName: '',
                      toyManufacturer: 'LEGO',
                      toyDimensions: '',
                      legoSeries: 'City',
                      legoSetNumber: isVerified60498 ? '60498' : null,
                      legoReleaseYear: isVerified60498 ? 2026 : null,
                      legoInfo: isVerified60498 ? 'City 60498 (2026)' : 'City',
                      detectedObjectLabel: 'traktor',
                      categoryEmoji: '🧸',
                      colorName: 'Tyrkysovo-čierna',
                      colorHex: '#00B8D9',
                      shortDescription: 'Tyrkysový LEGO City traktor s veľkými kolesami.',
                      detailedDescription: '',
                      chassis: '',
                      weight: '',
                      capacityOrReach: '',
                      stats: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // Case A: 60498-1 Tractor (2026) resolved via Google Search grounding + verified in Rebrickable API
    mode = 'verify_60498';
    webSearchCallOpts = null;
    rebrickableDirectCalls = [];
    const res60498 = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      res60498
    );
    assert.equal(res60498.out.statusCode, 200);
    assert.deepEqual(webSearchCallOpts?.tools, [{ googleSearch: {} }]);
    assert.equal(webSearchCallOpts?.thinkingLevel, 'low');
    assert.ok(webSearchCallOpts?.maxOutputTokens >= 4096);
    assert.equal(webSearchCallOpts?.hasSignal, true);
    assert.equal(rebrickableDirectCalls.length, 1);
    assert.match(rebrickableDirectCalls[0], /\/sets\/60498-1\//);
    assert.equal(res60498.out.body.legoWebSearchUsed, true);
    assert.equal(res60498.out.body.legoWebSearch.status, 'verified');
    assert.equal(res60498.out.body.legoWebSearch.verifiedSetNum, '60498-1');
    assert.equal(res60498.out.body.legoWebSearch.verifiedSetYear, 2026);
    assert.equal(
      res60498.out.body.legoWebSearch.verifiedSetUrl,
      'https://rebrickable.com/sets/60498-1/tractor/'
    );
    assert.equal(res60498.out.body.pipeline.rebrickable.status, 'matched');
    assert.equal(res60498.out.body.pipeline.rebrickable.method, 'web_search_rebrickable');
    assert.equal(res60498.out.body.pipeline.rebrickable.matchedSet.set_num, '60498-1');
    assert.equal(
      res60498.out.body.pipeline.rebrickable.matchedSet.set_img_url,
      'https://cdn.rebrickable.com/media/sets/60498-1.jpg'
    );
    assert.equal(res60498.out.body.result.legoSetNumber, '60498');
    assert.equal(res60498.out.body.result.legoReleaseYear, 2026);
    assert.equal(res60498.out.body.result.legoInfo, 'City 60498 (2026)');
    assert.equal(res60498.out.body.result.exactName, 'LEGO City 60498');

    // Case B: Hallucinated set number 99999-1 is blocked by Rebrickable 404 double-verification
    mode = 'hallucinated';
    rebrickableDirectCalls = [];
    const resHallucinated = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resHallucinated
    );
    assert.equal(resHallucinated.out.statusCode, 200);
    assert.equal(resHallucinated.out.body.legoWebSearchUsed, true);
    assert.equal(resHallucinated.out.body.legoWebSearch.status, 'unverified');
    assert.equal(resHallucinated.out.body.legoWebSearch.verifiedSetNum, null);
    assert.equal(resHallucinated.out.body.result.legoSetNumber, null);

    // Case C: Empty web search result falls back safely
    mode = 'empty';
    const resEmpty = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resEmpty
    );
    assert.equal(resEmpty.out.statusCode, 200);
    assert.equal(resEmpty.out.body.legoWebSearchUsed, true);
    assert.equal(resEmpty.out.body.legoWebSearch.status, 'no_candidates');

    // Case D: AbortController timeout falls back safely without crashing identifyHandler
    mode = 'timeout';
    const resTimeout = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resTimeout
    );
    assert.equal(resTimeout.out.statusCode, 200);
    assert.equal(resTimeout.out.body.legoWebSearchUsed, true);
    assert.equal(resTimeout.out.body.legoWebSearch.status, 'timeout');

    // 5. Diagnostics normalization and AiDiagnosticsPanel UI wiring
    const normalizedDiag = normalizeAiDiagnostics(res60498.out.body);
    assert.equal(normalizedDiag.legoWebSearchUsed, true);
    assert.equal(normalizedDiag.legoWebSearch.verifiedSetNum, '60498-1');
    assert.deepEqual(normalizedDiag.legoWebSearch.candidateSetNums, ['60498-1']);

    const diagSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagSrc, /data-ai-lego-web-search="true"/);
    assert.match(diagSrc, /LEGO Web Search \(Google Grounding\)/);
    assert.match(diagSrc, /verifiedSetNum/);
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('60. Audit fixes: Rebrickable LEGO green promotion, 60s budget guard, 100% green Garage vs yellow Parking, multi-photo verification & storage paths', async () => {
  // 1. Vercel 60s request deadline constant check
  assert.ok(REQUEST_BUDGET_MS > 0 && REQUEST_BUDGET_MS <= 55000);

  // 2. Rebrickable double-verified LEGO set promotes confidence to high (green -> Hračky, NOT Parking)
  //    + tight IDENTIFY_REQUEST_BUDGET_MS skips optional LEGO Web Search with status='skipped_budget'
  const prevFetch = globalThis.fetch;
  const prevEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY,
    REBRICKABLE_API_KEY: process.env.REBRICKABLE_API_KEY,
    FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    IDENTIFY_REQUEST_BUDGET_MS: process.env.IDENTIFY_REQUEST_BUDGET_MS,
    LEGO_LOCAL_CATALOG_DISABLED: process.env.LEGO_LOCAL_CATALOG_DISABLED,
  };
  process.env.GEMINI_API_KEY = 'fake-gemini-key';
  process.env.FIREBASE_WEB_API_KEY = 'fake-firebase-key';
  process.env.REBRICKABLE_API_KEY = 'fake-rebrickable-key';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  resetRebrickableThemeCacheForTests();
  resetAmbiguityRetryGuardForTests();

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  let webSearchCalls = 0;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'u-audit-60', email: 'ipistej@gmail.com' }],
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/60498-1/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          set_num: '60498-1',
          name: 'Tractor',
          year: 2026,
          theme_id: 52,
          num_parts: 204,
          set_img_url: 'https://cdn.rebrickable.com/media/sets/60498-1.jpg',
          set_url: 'https://rebrickable.com/sets/60498-1/tractor/',
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/?')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ count: 0, results: [] }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/themes/52/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 52, name: 'City', parent_id: null }),
      };
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(opts.body || '{}');
      const isWebSearch =
        Array.isArray(reqBody.tools) &&
        reqBody.tools.some((t) => t && Object.prototype.hasOwnProperty.call(t, 'googleSearch'));
      if (isWebSearch) {
        webSearchCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        candidateSetNums: ['60498-1'],
                        bestSetNum: '60498-1',
                        reason: 'LEGO City 60498 Tractor (2026)',
                      }),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    {
                      web: {
                        uri: 'https://rebrickable.com/sets/60498-1/tractor/',
                        title: 'LEGO Set 60498-1 Tractor',
                      },
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      const parts = reqBody?.contents?.[0]?.parts || [];
      const hasInlineImage = parts.some((p) => p && p.inlineData);
      if (hasInlineImage) {
        // Step 1: identifies LEGO tractor with medium confidence (no set number from memory)
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isMachine: true,
                        isToyOrModel: true,
                        machineType: 'traktor',
                        brand: 'LEGO',
                        model: '',
                        exactName: 'LEGO City Traktor',
                        legoSeries: 'City',
                        legoSetNumber: null,
                        legoReleaseYear: null,
                        primaryColor: 'tyrkysovo-čierna',
                        confidence: {
                          typeConfidence: 'high',
                          brandConfidence: 'high',
                          modelConfidence: 'low',
                        },
                        photoTip: 'Skús odfotiť krabicu alebo číslo setu.',
                        candidateModels: [
                          { name: 'LEGO City 60287', hint: 'Červený traktor' },
                          { name: 'LEGO City 60498', hint: 'Tyrkysový traktor' },
                        ],
                        scaleAssessment: 'Stavebnica LEGO z plastových kociek.',
                        visibleText: ['LEGO'],
                        visualCues: {
                          markings: 'LEGO logo',
                          colors: 'tyrkysová, čierna, biele disky',
                          chassis: 'veľké gumové kolesá',
                          environment: 'stôl',
                        },
                        visualNotes: 'Tyrkysový LEGO City traktor s bielymi diskami.',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Step 2: text enrichment
      const promptText = String(parts[0]?.text || '');
      const has60498 = promptText.includes('60498');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      visualClues: {
                        markingsAndLogos: 'LEGO logo',
                        colorSchemeAndDesign: 'tyrkysová a čierna',
                        chassisAndWorkPart: 'kolesá traktora',
                        environmentAndScale: 'stavebnica LEGO',
                      },
                      brand: 'LEGO',
                      model: has60498 ? 'City 60498' : 'City Traktor',
                      name: has60498 ? 'LEGO City 60498' : 'LEGO City Traktor',
                      exactName: has60498 ? 'LEGO City 60498' : 'LEGO City Traktor',
                      status: 'ok',
                      confidence: 'medium',
                      retryHint: '',
                      isMachine: true,
                      group: 'hracky',
                      category: 'Hračky',
                      isToyOrModel: true,
                      isExactReplica: false,
                      originalMachineName: 'Traktor',
                      toyManufacturer: 'LEGO',
                      toyDimensions: 'cca 17 cm',
                      legoSeries: 'City',
                      legoSetNumber: has60498 ? '60498' : null,
                      legoReleaseYear: has60498 ? 2026 : null,
                      legoInfo: has60498 ? 'City 60498 (2026)' : 'City',
                      detectedObjectLabel: 'traktor',
                      categoryEmoji: '🧸',
                      colorName: 'Tyrkysovo-čierna',
                      colorHex: '#00B8D9',
                      shortDescription: 'Tyrkysový LEGO City traktor.',
                      detailedDescription: '',
                      chassis: '',
                      weight: '',
                      capacityOrReach: '',
                      stats: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL in Test 60: ${u}`);
  };

  try {
    // A) Full budget: Rebrickable verifies 60498-1 -> promotes confidence to 'high' (green), clears candidateModels & photoTip
    delete process.env.IDENTIFY_REQUEST_BUDGET_MS;
    webSearchCalls = 0;
    const resPromoted = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resPromoted
    );
    assert.equal(resPromoted.out.statusCode, 200);
    assert.equal(webSearchCalls, 1);
    assert.equal(resPromoted.out.body.result.confidence, 'high');
    assert.equal(resPromoted.out.body.confidenceBreakdown?.modelConfidence, 'high');
    assert.equal(resPromoted.out.body.confidenceBreakdown?.brandConfidence, 'high');
    assert.deepEqual(resPromoted.out.body.result.candidateModels || [], []);
    assert.equal(resPromoted.out.body.result.photoTip || '', '');

    const promotedMachine = {
      ...resPromoted.out.body.result,
      aiDiagnostics: normalizeAiDiagnostics(resPromoted.out.body),
      confidence: 0.92,
    };
    const matchStatus = getIdentificationMatchStatus(promotedMachine);
    assert.equal(matchStatus.color, 'green');
    assert.equal(isYellowParkedMachine(promotedMachine), false);

    // B) Tight request budget (11s total, 10s Step 2 reserve -> < 3s left): optional LEGO Web Search skipped gracefully
    process.env.IDENTIFY_REQUEST_BUDGET_MS = '11000';
    webSearchCalls = 0;
    const resBudget = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resBudget
    );
    assert.equal(resBudget.out.statusCode, 200);
    assert.equal(webSearchCalls, 0);
    assert.equal(resBudget.out.body.legoWebSearchUsed, false);
    assert.equal(resBudget.out.body.legoWebSearch?.status, 'skipped_budget');
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // 3. Auto-identify Parking classification aligns strictly with 100% green rule
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      isMachine: true,
      confidence: 0.72,
      confidenceLevel: 'medium',
      group: 'stavba',
      category: 'Bágre a rýpadlá',
      aiDiagnostics: { confidence: 'medium', escalated: false },
    }).action,
    'mark_uncertain'
  );
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      isMachine: true,
      confidence: 0.92,
      confidenceLevel: 'high',
      group: 'hracky',
      category: 'Hračky',
      isToyOrModel: true,
      brand: 'LEGO',
      legoSetNumber: null,
      aiDiagnostics: {
        confidence: 'high',
        rebrickableStatus: 'no_match',
      },
    }).action,
    'mark_uncertain'
  );
  assert.equal(
    classifyAutoIdentifyOutcome({
      mode: 'gemini',
      status: 'ok',
      isMachine: true,
      confidence: 0.92,
      confidenceLevel: 'high',
      group: 'hracky',
      category: 'Hračky',
      isToyOrModel: true,
      brand: 'LEGO',
      legoSetNumber: '60498',
      aiDiagnostics: {
        confidence: 'high',
        rebrickableStatus: 'matched',
      },
    }).action,
    'move_to_garage'
  );

  // 4. buildMergedMachineRecord never demotes an already-green machine back to yellow/Parking
  const greenExisting = {
    id: 'm-green-cat',
    name: 'CAT 320',
    brand: 'Caterpillar',
    model: '320',
    group: 'stavba',
    category: 'Bágre a rýpadlá',
    confidence: 0.94,
    manuallyVerified: true,
    aiDiagnostics: {
      confidenceLevel: 'high',
      confidenceBreakdown: {
        typeConfidence: 'high',
        brandConfidence: 'high',
        modelConfidence: 'high',
      },
    },
    entries: [
      {
        id: 'e-1',
        photo: 'data:image/jpeg;base64,AAA',
        confidence: 0.94,
        manuallyVerified: true,
        aiDiagnostics: { confidence: 'high' },
      },
    ],
  };
  const yellowIncoming = {
    name: 'CAT 320',
    brand: 'Caterpillar',
    model: '320',
    group: 'stavba',
    category: 'Bágre a rýpadlá',
    photo: 'data:image/jpeg;base64,BBB',
    confidence: 0.65,
    aiDiagnostics: {
      confidence: 'medium',
      confidenceBreakdown: {
        typeConfidence: 'high',
        brandConfidence: 'high',
        modelConfidence: 'low',
      },
    },
  };
  const merged = buildMergedMachineRecord(greenExisting, yellowIncoming);
  assert.equal(merged.manuallyVerified, true);
  assert.equal(getIdentificationMatchStatus(merged).color, 'green');
  assert.equal(isYellowParkedMachine(merged), false);

  // 5. Multi-photo machine.manuallyVerified === true applies to all entries (incl. 2nd photo after Firestore reload),
  //    while non-verified multi-photo machines still evaluate each entry independently
  const reloadedVerifiedDual = {
    id: 'm-dual-verified',
    name: 'JCB 3CX',
    brand: 'JCB',
    group: 'stavba',
    category: 'Traktorbágre',
    confidence: 0.72,
    manuallyVerified: true,
    entries: [
      { id: 'e-a', photo: 'data:image/jpeg;base64,AAA', confidence: 0.72 },
      { id: 'e-b', photo: 'data:image/jpeg;base64,BBB', confidence: 0.72 },
    ],
  };
  const verifiedEntries = getMachineEntries(reloadedVerifiedDual);
  assert.equal(verifiedEntries.length, 2);
  assert.equal(getIdentificationMatchStatus(reloadedVerifiedDual, verifiedEntries[0]).color, 'green');
  assert.equal(getIdentificationMatchStatus(reloadedVerifiedDual, verifiedEntries[1]).color, 'green');

  const unverifiedDual = {
    id: 'm-dual-unverified',
    name: 'JCB 3CX',
    brand: 'JCB',
    group: 'stavba',
    category: 'Traktorbágre',
    confidence: 0.92,
    manuallyVerified: false,
    entries: [
      {
        id: 'e-g',
        photo: 'data:image/jpeg;base64,AAA',
        confidence: 0.92,
        aiDiagnostics: {
          usedModel: 'gemini-4-neon',
          confidence: 'high',
          confidenceBreakdown: {
            typeConfidence: 'high',
            brandConfidence: 'high',
            modelConfidence: 'high',
          },
        },
      },
      {
        id: 'e-y',
        photo: 'data:image/jpeg;base64,BBB',
        confidence: 0.65,
        aiDiagnostics: {
          usedModel: 'gemini-4-neon',
          confidence: 'medium',
          confidenceBreakdown: {
            typeConfidence: 'high',
            brandConfidence: 'high',
            modelConfidence: 'low',
          },
        },
      },
    ],
  };
  assert.equal(getIdentificationMatchStatus(unverifiedDual, unverifiedDual.entries[0]).color, 'green');
  assert.equal(getIdentificationMatchStatus(unverifiedDual, unverifiedDual.entries[1]).color, 'yellow');

  // 6. uploadMachineMediaToStorage with targetEntryIndex: 1 uploads 2nd original to *_2.jpg
  resetStorageAvailabilityForTests();
  const uploadedPaths = [];
  const fakeBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' });
  const uploadResult = await uploadMachineMediaToStorage(
    {
      id: 'mach-60',
      name: 'CAT 320',
      group: 'stavba',
      category: 'Bágre a rýpadlá',
      photo: 'https://storage.example/e0.jpg',
      entries: [
        { id: 'e0', photo: 'https://storage.example/e0.jpg' },
        { id: 'e1', photo: 'data:image/jpeg;base64,/9j/4AAQ' },
      ],
    },
    'uid-60',
    {
      imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      thumbDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      originalFile: fakeBlob,
    },
    {
      targetEntryIndex: 1,
      uploadFn: async (storagePath) => {
        uploadedPaths.push(storagePath);
        return `https://storage.example/${storagePath}`;
      },
      uploadOriginalFn: async (storagePath) => {
        uploadedPaths.push(storagePath);
        return `https://storage.example/${storagePath}`;
      },
    }
  );
  assert.ok(
    uploadedPaths.includes('users/uid-60/originals/mach-60_2.jpg'),
    `Expected 2nd photo original path users/uid-60/originals/mach-60_2.jpg, got: ${uploadedPaths.join(', ')}`
  );
  assert.equal(
    uploadResult.entries[1].originalStoragePath,
    'users/uid-60/originals/mach-60_2.jpg'
  );

  // 7. Source wiring & repo hygiene assertions
  const geminiSrc = fs.readFileSync(path.join(rootDir, 'src/gemini.js'), 'utf8');
  assert.match(geminiSrc, /thinkingConfig:\s*\{\s*thinkingLevel:\s*'low'\s*\}/);
  assert.match(geminiSrc, /maxOutputTokens:\s*8192/);

  const analyzeModalSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  assert.match(analyzeModalSrc, /onConfirmSave\(\{\s*manuallyVerified:\s*true\s*\}\)/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /resolveParkedAiPayload/);
  assert.match(appSrc, /prepareDualPhotoAiPayloads/);
  assert.match(appSrc, /cameraCaptureTargetRef\.current = 'primary'/);

  const pkgJson = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')
  );
  assert.equal(pkgJson.dependencies?.['@mediapipe/tasks-vision'], undefined);

  const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.doesNotMatch(rulesSrc, /firebase-admin/i);
});

test('61. LEGO Web Search high-demand retry/fallback, 55s time budget (<18s skip & timeout clamping), slim Step 2 schema, and diagnostics UI', async () => {
  // 1. Transient capacity error detector
  assert.equal(isTransientCapacityError(503, ''), true);
  assert.equal(isTransientCapacityError(429, ''), true);
  assert.equal(
    isTransientCapacityError(200, 'This model is currently experiencing high demand.'),
    true
  );
  assert.equal(isTransientCapacityError(500, 'Service overloaded, please retry'), true);
  assert.equal(isTransientCapacityError(500, 'Backend temporarily unavailable'), true);
  assert.equal(isTransientCapacityError(400, 'Invalid JSON schema'), false);
  assert.equal(isTransientCapacityError(404, 'Not found'), false);

  assert.equal(REQUEST_BUDGET_MS, 55000);
  assert.equal(LEGO_WEB_SEARCH_MIN_TIMEOUT_MS, 8000);
  assert.equal(LEGO_WEB_SEARCH_MAX_TIMEOUT_MS, 16000);
  assert.equal(LEGO_WEB_SEARCH_MIN_REMAINING_MS, 22000);
  assert.equal(STEP2_BUDGET_RESERVE_MS, 14000);

  // 2. Slim Step 2 schema & prompt checks
  const realStep2Schema = buildStep2ResponseSchema({
    isToyOrModel: false,
    brand: 'Caterpillar',
    confidence: 'high',
    confidenceBreakdown: {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'high',
    },
  });
  assert.ok(realStep2Schema.properties.stats);
  assert.equal(realStep2Schema.properties.legoSeries, undefined);
  assert.equal(realStep2Schema.properties.toyManufacturer, undefined);
  assert.equal(realStep2Schema.properties.visualClues, undefined);

  const toyStep2Schema = buildStep2ResponseSchema({
    isMachine: true,
    isToyOrModel: true,
    brand: 'LEGO',
    confidence: 'high',
    confidenceBreakdown: {
      typeConfidence: 'high',
      brandConfidence: 'high',
      modelConfidence: 'high',
    },
  });
  assert.equal(toyStep2Schema.properties.stats, undefined);
  assert.equal(toyStep2Schema.properties.chassis, undefined);
  assert.ok(toyStep2Schema.properties.isExactReplica);
  assert.ok(toyStep2Schema.properties.legoSetNumber);

  const slimPrompt = buildStep2EnrichmentPrompt({
    isToyOrModel: true,
    machineType: 'traktor',
    brand: 'LEGO',
    visualNotes: 'A'.repeat(400),
    scaleAssessment: 'B'.repeat(200),
    focusCropUsed: true,
    cropImageKb: 999,
  });
  assert.ok(!slimPrompt.includes('focusCropUsed'));
  assert.ok(!slimPrompt.includes('A'.repeat(200)));

  // 3. End-to-end identifyHandler:
  //    Case A: "high demand" (503) on primary gemini-4-neon -> 1 fast retry on fallback model (gemini-2.5-flash)
  //            -> double-verified in Rebrickable API -> HTTP 200, high confidence, retried+fallback telemetry
  //    Case B: remainingMs < 18000 -> skips LEGO Web Search cleanly (status='skipped_budget')
  //    Case C: remainingMs between 18000 and 22000 (19500) -> runs LEGO Web Search with shortened timeout <= remainingMs - 14000
  const prevFetch = globalThis.fetch;
  const prevEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY,
    REBRICKABLE_API_KEY: process.env.REBRICKABLE_API_KEY,
    FIREBASE_SERVICE_ACCOUNT: process.env.FIREBASE_SERVICE_ACCOUNT,
    IDENTIFY_REQUEST_BUDGET_MS: process.env.IDENTIFY_REQUEST_BUDGET_MS,
    LEGO_WEB_SEARCH_RETRY_DELAY_MS: process.env.LEGO_WEB_SEARCH_RETRY_DELAY_MS,
    LEGO_WEB_SEARCH_TIMEOUT_MS: process.env.LEGO_WEB_SEARCH_TIMEOUT_MS,
    LEGO_LOCAL_CATALOG_DISABLED: process.env.LEGO_LOCAL_CATALOG_DISABLED,
  };
  process.env.GEMINI_API_KEY = 'fake-gemini-key-61';
  process.env.FIREBASE_WEB_API_KEY = 'fake-firebase-key-61';
  process.env.REBRICKABLE_API_KEY = 'fake-rebrickable-key-61';
  process.env.LEGO_WEB_SEARCH_RETRY_DELAY_MS = '0';
  process.env.LEGO_LOCAL_CATALOG_DISABLED = '1';
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  delete process.env.LEGO_WEB_SEARCH_TIMEOUT_MS;
  resetRebrickableThemeCacheForTests();
  resetAmbiguityRetryGuardForTests();

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  let scenario = 'high_demand_fallback';
  let webSearchAttempts = [];

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('identitytoolkit.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'u-budget-61', email: 'ipistej@gmail.com' }],
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/60498-1/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          set_num: '60498-1',
          name: 'Tractor',
          year: 2026,
          theme_id: 52,
          num_parts: 204,
          set_img_url: 'https://cdn.rebrickable.com/media/sets/60498-1.jpg',
          set_url: 'https://rebrickable.com/sets/60498-1/tractor/',
        }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/sets/?')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ count: 0, results: [] }),
      };
    }
    if (u.includes('rebrickable.com/api/v3/lego/themes/52/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 52, name: 'City', parent_id: null }),
      };
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(opts.body || '{}');
      const isWebSearch =
        Array.isArray(reqBody.tools) &&
        reqBody.tools.some((t) => t && Object.prototype.hasOwnProperty.call(t, 'googleSearch'));
      if (isWebSearch) {
        const modelMatch = u.match(/\/models\/([^:]+):generateContent/);
        const calledModel = modelMatch ? decodeURIComponent(modelMatch[1]) : '';
        webSearchAttempts.push({
          model: calledModel,
          thinkingLevel: reqBody?.generationConfig?.thinkingConfig?.thinkingLevel || null,
          maxOutputTokens: reqBody?.generationConfig?.maxOutputTokens || 0,
          hasSignal: Boolean(opts.signal),
        });

        if (scenario === 'high_demand_fallback' && webSearchAttempts.length === 1) {
          return {
            ok: false,
            status: 503,
            json: async () => ({
              error: {
                code: 503,
                message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary.',
                status: 'UNAVAILABLE',
              },
            }),
          };
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        bestSetNumber: '60498-1',
                        candidateSetNumbers: ['60498-1'],
                        reasoning: 'LEGO City 60498-1 Tractor (2026)',
                      }),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    {
                      web: {
                        uri: 'https://rebrickable.com/sets/60498-1/tractor/',
                        title: 'LEGO Set 60498-1 Tractor',
                      },
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      const parts = reqBody?.contents?.[0]?.parts || [];
      const hasInlineImage = parts.some((p) => p && p.inlineData);
      if (hasInlineImage) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isMachine: true,
                        isToyOrModel: true,
                        machineType: 'traktor',
                        brand: 'LEGO',
                        model: '',
                        exactName: 'LEGO City Traktor',
                        legoSeries: 'City',
                        legoSetNumber: null,
                        legoReleaseYear: null,
                        primaryColor: 'tyrkysovo-čierna',
                        confidence: {
                          typeConfidence: 'high',
                          brandConfidence: 'high',
                          modelConfidence: 'low',
                        },
                        scaleAssessment: 'Stavebnica LEGO.',
                        visibleText: ['LEGO'],
                        visualCues: {
                          dominantColor: 'tyrkysová, čierna',
                          chassis: 'veľké kolesá s bielymi diskami',
                          workTool: 'predný nárazník',
                          environment: 'stôl',
                        },
                        visualNotes: 'Tyrkysový LEGO City traktor.',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Step 2: slim JSON output (without redundant visualClues/status/brand fields)
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      group: 'hracky',
                      category: 'Hračky',
                      detectedObjectLabel: 'traktor',
                      categoryEmoji: '🧸',
                      colorName: 'Tyrkysovo-čierna',
                      colorHex: '#00B8D9',
                      shortDescription: 'Tyrkysový LEGO City traktor pripravený na prácu!',
                      detailedDescription: '',
                      isExactReplica: false,
                      originalMachineName: 'Traktor',
                      toyManufacturer: 'LEGO',
                      toyDimensions: 'cca 17 cm',
                      legoSeries: 'City',
                      legoSetNumber: '60498',
                      legoReleaseYear: 2026,
                      legoInfo: 'City 60498 (2026)',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL in Test 61: ${u}`);
  };

  try {
    // Case A: "high demand" on primary gemini-4-neon -> 1 fast retry on fallback gemini-2.5-flash -> Rebrickable verified
    scenario = 'high_demand_fallback';
    webSearchAttempts = [];
    delete process.env.IDENTIFY_REQUEST_BUDGET_MS;
    const resFallback = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resFallback
    );
    assert.equal(resFallback.out.statusCode, 200);
    assert.equal(webSearchAttempts.length, 2);
    assert.equal(webSearchAttempts[0].model, 'gemini-4-neon');
    assert.equal(webSearchAttempts[0].thinkingLevel, 'low');
    assert.ok(webSearchAttempts[0].maxOutputTokens >= 4096);
    assert.equal(webSearchAttempts[0].hasSignal, true);
    assert.equal(webSearchAttempts[1].model, LEGO_WEB_SEARCH_FALLBACK_MODEL);
    assert.ok(webSearchAttempts[1].maxOutputTokens >= 4096);
    assert.equal(webSearchAttempts[1].hasSignal, true);

    assert.equal(resFallback.out.body.legoWebSearchUsed, true);
    assert.equal(resFallback.out.body.legoWebSearch.retried, true);
    assert.equal(resFallback.out.body.legoWebSearch.retryCount, 1);
    assert.equal(resFallback.out.body.legoWebSearch.fallbackModelUsed, true);
    assert.equal(resFallback.out.body.legoWebSearch.modelUsed, LEGO_WEB_SEARCH_FALLBACK_MODEL);
    assert.equal(resFallback.out.body.legoWebSearch.verifiedSetNum, '60498-1');
    assert.equal(resFallback.out.body.result.confidence, 'high');
    assert.equal(typeof resFallback.out.body.step2BudgetRemainingMs, 'number');
    assert.ok(resFallback.out.body.step2BudgetRemainingMs > 0);
    assert.equal(resFallback.out.body.pipeline.requestBudgetMs, 55000);
    assert.ok(
      resFallback.out.body.diagnosticNotes.some((n) =>
        n.includes(`fallback ${LEGO_WEB_SEARCH_FALLBACK_MODEL}`)
      )
    );

    const normFallbackDiag = normalizeAiDiagnostics(resFallback.out.body);
    assert.equal(normFallbackDiag.legoWebSearch.retried, true);
    assert.equal(normFallbackDiag.legoWebSearch.fallbackModelUsed, true);
    assert.equal(normFallbackDiag.legoWebSearch.modelUsed, LEGO_WEB_SEARCH_FALLBACK_MODEL);
    assert.equal(typeof normFallbackDiag.step2BudgetRemainingMs, 'number');

    // Case B: remainingMs < 18000 -> skips LEGO Web Search cleanly (status='skipped_budget')
    scenario = 'normal';
    webSearchAttempts = [];
    process.env.IDENTIFY_REQUEST_BUDGET_MS = '17500';
    const resSkip = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resSkip
    );
    assert.equal(resSkip.out.statusCode, 200);
    assert.equal(webSearchAttempts.length, 0);
    assert.equal(resSkip.out.body.legoWebSearchUsed, false);
    assert.equal(resSkip.out.body.legoWebSearch.status, 'skipped_budget');
    assert.equal(typeof resSkip.out.body.step2BudgetRemainingMs, 'number');

    const normSkipDiag = normalizeAiDiagnostics(resSkip.out.body);
    assert.equal(normSkipDiag.legoWebSearch.status, 'skipped_budget');
    assert.equal(typeof normSkipDiag.step2BudgetRemainingMs, 'number');

    // Case C: remainingMs = 26000 (between 22000 and 30000) -> dynamic Web Search timeout clamped to remainingMs - 14000 (<= 12000ms, >= 8000ms)
    scenario = 'normal';
    webSearchAttempts = [];
    process.env.IDENTIFY_REQUEST_BUDGET_MS = '26000';
    const resClamped = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resClamped
    );
    assert.equal(resClamped.out.statusCode, 200);
    assert.equal(webSearchAttempts.length, 1);
    assert.ok(
      resClamped.out.body.legoWebSearch.timeoutAppliedMs <= 12000,
      `Expected shortened dynamic timeout <= 12000ms, got ${resClamped.out.body.legoWebSearch.timeoutAppliedMs}`
    );
    assert.ok(resClamped.out.body.legoWebSearch.timeoutAppliedMs >= 8000);
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // 4. Diagnostics UI panel wiring check
  const diagPanelSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
    'utf8'
  );
  assert.match(diagPanelSrc, /data-ai-lego-web-search-retry="true"/);
  assert.match(diagPanelSrc, /Fallback model:/);
  assert.match(diagPanelSrc, /data-ai-step2-budget="true"/);
  assert.match(diagPanelSrc, /Rozpočet pred Krokom 2/);
});

test('62. Rebrickable API v3 upgrade: Authorization header only, smart search filters, element/part reverse lookup, 1 req/s rate limit, HTTP 429 stop, Firestore REST cache, and diagnostics UI', async () => {
  // 1. Constants & Step 1 schema checks
  assert.equal(REBRICKABLE_MIN_INTERVAL_MS, 1000);
  assert.ok(REBRICKABLE_MAX_SEARCH_REQUESTS <= 2);
  assert.ok(STEP1_VISION_SCHEMA.properties.minPartsEstimate);
  assert.ok(STEP1_VISION_SCHEMA.properties.maxPartsEstimate);
  assert.ok(STEP1_VISION_SCHEMA.properties.minYearEstimate);
  assert.ok(STEP1_VISION_SCHEMA.properties.legoElementId);
  assert.ok(STEP1_VISION_SCHEMA.properties.legoPartNum);

  // 2. Smart URL builder for GET /api/v3/lego/sets/
  const built = buildRebrickableSetsSearchUrl({
    legoSeries: 'City',
    legoSearchQuery: 'turquoise tractor',
    minYearEstimate: 2020,
    maxYearEstimate: 2026,
    minPartsEstimate: 100,
    maxPartsEstimate: 300,
  });
  const parsedUrl = new URL(built.url);
  assert.equal(parsedUrl.pathname, '/api/v3/lego/sets/');
  assert.equal(parsedUrl.searchParams.get('search'), 'turquoise tractor');
  assert.equal(parsedUrl.searchParams.get('theme_id'), '52');
  assert.equal(parsedUrl.searchParams.get('min_year'), '2020');
  assert.equal(parsedUrl.searchParams.get('max_year'), '2026');
  assert.equal(parsedUrl.searchParams.get('min_parts'), '100');
  assert.equal(parsedUrl.searchParams.get('max_parts'), '300');
  assert.equal(parsedUrl.searchParams.get('ordering'), '-year');
  assert.equal(parsedUrl.searchParams.get('page_size'), '20');
  assert.equal(parsedUrl.searchParams.get('key'), null);

  // 3. Batch part details URL (part_nums=... + inc_color_details=0) & set parts URL
  const batchPartsUrl = buildRebrickablePartDetailsUrl(['3001', '4599b', '6141']);
  assert.ok(batchPartsUrl);
  const parsedPartsUrl = new URL(batchPartsUrl);
  assert.equal(parsedPartsUrl.pathname, '/api/v3/lego/parts/');
  assert.equal(parsedPartsUrl.searchParams.get('part_nums'), '3001,4599b,6141');
  assert.equal(parsedPartsUrl.searchParams.get('inc_color_details'), '0');
  assert.equal(parsedPartsUrl.searchParams.get('key'), null);

  const setPartsUrl = buildRebrickableSetPartsUrl('60498-1');
  assert.ok(setPartsUrl);
  const parsedSetPartsUrl = new URL(setPartsUrl);
  assert.equal(parsedSetPartsUrl.pathname, '/api/v3/lego/sets/60498-1/parts/');
  assert.equal(parsedSetPartsUrl.searchParams.get('inc_color_details'), '0');

  const prevFetch = globalThis.fetch;
  const prevEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY,
    REBRICKABLE_API_KEY: process.env.REBRICKABLE_API_KEY,
    REBRICKABLE_MIN_INTERVAL_MS: process.env.REBRICKABLE_MIN_INTERVAL_MS,
    FIREBASE_SERVICE_ACCOUNT: process.env.FIREBASE_SERVICE_ACCOUNT,
    IDENTIFY_REQUEST_BUDGET_MS: process.env.IDENTIFY_REQUEST_BUDGET_MS,
  };

  try {
    // 4. Secure Authorization header + stripping accidental ?key= + 1 req/s spacing enforcement
    const seenHeadersAndUrls = [];
    const callTimestamps = [];
    globalThis.fetch = async (url, opts = {}) => {
      seenHeadersAndUrls.push({
        url: String(url),
        auth: opts?.headers?.Authorization || '',
        hasSignal: Boolean(opts?.signal),
      });
      callTimestamps.push(Date.now());
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [] }),
      };
    };

    const spacedCtx = createRebrickableContext({ minIntervalMs: 80 });
    await fetchRebrickableJson(
      'https://rebrickable.com/api/v3/lego/sets/?search=tractor&key=LEAKED_SECRET',
      'rb-secret-key-62',
      3000,
      spacedCtx
    );
    await fetchRebrickableJson(
      'https://rebrickable.com/api/v3/lego/sets/?search=excavator',
      'rb-secret-key-62',
      3000,
      spacedCtx
    );
    assert.equal(seenHeadersAndUrls.length, 2);
    assert.equal(seenHeadersAndUrls[0].auth, 'key rb-secret-key-62');
    assert.equal(seenHeadersAndUrls[0].hasSignal, true);
    assert.ok(!seenHeadersAndUrls[0].url.includes('key='));
    assert.ok(!seenHeadersAndUrls[0].url.includes('LEAKED_SECRET'));
    assert.ok(
      callTimestamps[1] - callTimestamps[0] >= 60,
      `Expected rate-limit spacing >= 60ms, got ${callTimestamps[1] - callTimestamps[0]}ms`
    );

    // 5. Reverse lookup via /elements/{element_id}/ -> /parts/{part_num}/colors/{color_id}/sets/
    const reverseCalls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      reverseCalls.push({ url: u, auth: opts?.headers?.Authorization || '' });
      if (u.includes('/elements/6428123/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            element_id: '6428123',
            part: { part_num: '4599b' },
            color: { id: 323 },
          }),
        };
      }
      if (u.includes('/parts/4599b/colors/323/sets/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              { set_num: '60498-1', name: 'Tractor', year: 2026, num_parts: 204, theme_id: 52 },
              { set_num: '60100-1', name: 'Old Set', year: 2016, num_parts: 80, theme_id: 52 },
            ],
          }),
        };
      }
      throw new Error(`Unexpected reverse lookup URL: ${u}`);
    };
    const fastCtx = createRebrickableContext({ minIntervalMs: 0 });
    const revRes = await lookupRebrickableSetsByElementOrPart({
      elementId: '6428123',
      step1: { minYearEstimate: 2020, minPartsEstimate: 100, maxPartsEstimate: 300 },
      apiKey: 'rb-secret-key-62',
      timeoutMs: 3000,
      ctx: fastCtx,
    });
    assert.equal(revRes.status, 'found');
    assert.equal(revRes.partNum, '4599b');
    assert.equal(revRes.colorId, 323);
    assert.equal(revRes.sets.length, 1);
    assert.equal(revRes.sets[0].set_num, '60498-1');
    assert.equal(reverseCalls[0].auth, 'key rb-secret-key-62');
    assert.equal(reverseCalls[1].auth, 'key rb-secret-key-62');

    // 6. HTTP 429 stops ALL subsequent Rebrickable requests in the same request & logs diagnostics
    process.env.GEMINI_API_KEY = 'fake-gemini-key-62';
    process.env.FIREBASE_WEB_API_KEY = 'fake-firebase-key-62';
    process.env.REBRICKABLE_API_KEY = 'rb-secret-key-62';
    process.env.REBRICKABLE_MIN_INTERVAL_MS = '0';
    delete process.env.FIREBASE_SERVICE_ACCOUNT;
    delete process.env.IDENTIFY_REQUEST_BUDGET_MS;
    resetRebrickableThemeCacheForTests();
    resetAmbiguityRetryGuardForTests();

    const rb429Calls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('identitytoolkit.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            users: [{ localId: 'u-rb-429', email: 'ipistej@gmail.com' }],
          }),
        };
      }
      if (u.includes('rebrickable.com/api/v3/lego/')) {
        rb429Calls.push({ url: u, auth: opts?.headers?.Authorization || '' });
        return {
          ok: false,
          status: 429,
          json: async () => ({ detail: 'Request was throttled. Expected available in 2 seconds.' }),
        };
      }
      if (u.includes('generativelanguage.googleapis.com')) {
        const reqBody = JSON.parse(opts.body || '{}');
        const hasImg = (reqBody?.contents?.[0]?.parts || []).some((p) => Boolean(p?.inlineData));
        if (hasImg) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          isMachine: true,
                          isToyOrModel: true,
                          machineType: 'traktor',
                          brand: 'LEGO',
                          model: '',
                          exactName: 'LEGO City Traktor',
                          legoSeries: 'City',
                          legoSetNumber: null,
                          legoReleaseYear: null,
                          legoSearchQuery: 'tractor',
                          minPartsEstimate: 120,
                          maxPartsEstimate: 280,
                          minYearEstimate: 2022,
                          confidence: {
                            typeConfidence: 'high',
                            brandConfidence: 'high',
                            modelConfidence: 'low',
                          },
                          scaleAssessment: 'LEGO stavebnica.',
                          visibleText: ['LEGO'],
                          visualCues: {
                            dominantColor: 'tyrkysová',
                            chassis: 'kolesá',
                            workTool: 'predná časť',
                            environment: 'stôl',
                          },
                          visualNotes: 'Tyrkysový LEGO City traktor.',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        group: 'hracky',
                        category: 'Hračky',
                        detectedObjectLabel: 'traktor',
                        categoryEmoji: '🧸',
                        colorName: 'Tyrkysová',
                        colorHex: '#00B8D9',
                        shortDescription: 'LEGO City traktor.',
                        detailedDescription: '',
                        isExactReplica: false,
                        originalMachineName: 'Traktor',
                        toyManufacturer: 'LEGO',
                        toyDimensions: '17 cm',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected URL in Test 62 (429): ${u}`);
    };

    const out429 = { statusCode: 200, headers: {}, body: null };
    const res429 = {
      setHeader(k, v) {
        out429.headers[k] = v;
      },
      status(code) {
        out429.statusCode = code;
        return this;
      },
      json(payload) {
        out429.body = payload;
        return this;
      },
      end() {
        return this;
      },
    };
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      res429
    );
    assert.equal(out429.statusCode, 200);
    // Strictly ONLY 1 Rebrickable API call — no retry, no broad fallback, no post-web-search call!
    assert.equal(rb429Calls.length, 1);
    assert.equal(rb429Calls[0].auth, 'key rb-secret-key-62');
    assert.ok(!rb429Calls[0].url.includes('key='));
    assert.match(rb429Calls[0].url, /min_year=2022/);
    assert.match(rb429Calls[0].url, /min_parts=120/);
    assert.match(rb429Calls[0].url, /max_parts=280/);
    assert.match(rb429Calls[0].url, /ordering=-year/);
    assert.match(rb429Calls[0].url, /page_size=20/);
    assert.equal(out429.body.pipeline.rebrickable.status, 'rate_limited');
    assert.equal(out429.body.pipeline.rebrickable.rateLimited, true);
    assert.ok(
      out429.body.diagnosticNotes.some((n) => /HTTP 429 rate limit/.test(n))
    );

    const norm429Diag = normalizeAiDiagnostics(out429.body);
    assert.equal(norm429Diag.rebrickableStatus, 'rate_limited');
    assert.equal(norm429Diag.rebrickableRateLimited, true);

    // 7. Firestore REST API cache write + read (no firebase-admin)
    const firestoreDocs = new Map();
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      assert.equal(opts?.headers?.Authorization, 'Bearer fake-oauth-token');
      const docKey = u.split('/documents/')[1]?.split('?')[0] || '';
      if (opts.method === 'PATCH') {
        firestoreDocs.set(docKey, JSON.parse(opts.body));
        return { ok: true, status: 200, json: async () => ({ name: docKey }) };
      }
      if (opts.method === 'GET') {
        if (!firestoreDocs.has(docKey)) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => firestoreDocs.get(docKey) };
      }
      throw new Error(`Unexpected Firestore REST call: ${opts.method} ${u}`);
    };
    const fakeFsAuth = { accessToken: 'fake-oauth-token', projectId: 'garaz-strojov' };
    const saved = await writeRebrickableSetCache(fakeFsAuth, {
      set_num: '60498-1',
      setNumber: '60498',
      name: 'Tractor',
      year: 2026,
      theme_id: 52,
      theme_name: 'City',
      num_parts: 204,
      set_img_url: 'https://cdn.rebrickable.com/media/sets/60498-1.jpg',
      set_url: 'https://rebrickable.com/sets/60498-1/tractor/',
    });
    assert.equal(saved, true);
    const loaded = await readRebrickableSetCache(fakeFsAuth, '60498-1');
    assert.equal(loaded?.set_num, '60498-1');
    assert.equal(loaded?.theme_name, 'City');
    assert.equal(loaded?.year, 2026);
    assert.equal(loaded?.num_parts, 204);
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // 8. Diagnostics UI & firestore.rules verification
  const diagPanelSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
    'utf8'
  );
  assert.match(diagPanelSrc, /data-ai-rebrickable="true"/);
  assert.match(diagPanelSrc, /data-ai-rebrickable-rate-limited/);
  assert.match(diagPanelSrc, /HTTP 429 – Rate limit \(zastavené\)/);
  assert.match(diagPanelSrc, /Firestore cache ✓/);

  const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.match(rulesSrc, /match \/lego_catalog_cache\/\{setDocId\}/);
});

test('63. 3-tier LEGO catalog lookup (local JSON -> Firestore lego_catalog_cache -> live Rebrickable API), sync script & GitHub Actions workflow', async () => {
  assert.equal(LEGO_CATALOG_CACHE_COLLECTION, 'lego_catalog_cache');

  const prevFetch = globalThis.fetch;
  const prevLocalDisabled = process.env.LEGO_LOCAL_CATALOG_DISABLED;
  const prevMinInterval = process.env.REBRICKABLE_MIN_INTERVAL_MS;
  delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
  process.env.REBRICKABLE_MIN_INTERVAL_MS = '0';
  resetLocalLegoCatalogForTests();
  resetRebrickableThemeCacheForTests();

  try {
    // 1. Verify bundled api/_data/lego-catalog.json loads cleanly and contains curated machine sets
    const catalog = loadLocalLegoCatalog();
    assert.ok(
      catalog.bySetNum.size >= 20,
      `Expected >= 20 local LEGO sets, got ${catalog.bySetNum.size}`
    );
    const local60498 = findInLocalLegoCatalog('60498-1');
    assert.equal(local60498?.set_num, '60498-1');
    assert.equal(local60498?.name, 'Tractor');
    assert.equal(local60498?.year, 2026);
    assert.equal(local60498?.theme, 'City');
    // Lookup without -1 suffix must also resolve cleanly
    assert.equal(findInLocalLegoCatalog('60498')?.set_num, '60498-1');

    // Shared mock Firestore store + chronological call trace to prove exact 3-tier order
    const callTrace = [];
    const firestoreDocs = new Map();
    firestoreDocs.set('lego_catalog_cache/60999-1', {
      fields: {
        set_num: { stringValue: '60999-1' },
        name: { stringValue: 'Test Crawler Crane' },
        year: { integerValue: '2026' },
        theme: { stringValue: 'Technic' },
        theme_id: { integerValue: '1' },
        num_parts: { integerValue: '412' },
        img_url: { stringValue: 'https://cdn.rebrickable.com/media/sets/60999-1.jpg' },
        updatedAt: { timestampValue: new Date().toISOString() },
      },
    });

    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();

      if (u.includes('firestore.googleapis.com')) {
        assert.equal(opts?.headers?.Authorization, 'Bearer fake-oauth-63');
        const docKey = u.split('/documents/')[1]?.split('?')[0] || '';
        callTrace.push(`firestore:${method}:${docKey}`);
        if (method === 'GET') {
          if (!firestoreDocs.has(docKey)) {
            return { ok: false, status: 404, json: async () => ({}) };
          }
          return { ok: true, status: 200, json: async () => firestoreDocs.get(docKey) };
        }
        if (method === 'PATCH') {
          const parsedBody = JSON.parse(opts.body);
          firestoreDocs.set(docKey, parsedBody);
          return { ok: true, status: 200, json: async () => ({ name: docKey }) };
        }
        throw new Error(`Unexpected Firestore method in Test 63: ${method} ${u}`);
      }

      if (u.startsWith('https://rebrickable.com/api/v3/lego/')) {
        assert.equal(opts?.headers?.Authorization, 'key rb-test-63');
        assert.ok(!u.includes('key='), 'Rebrickable key must never be in query string');
        const rel = u.replace('https://rebrickable.com/api/v3/lego', '');
        callTrace.push(`rebrickable:${rel}`);
        if (u.includes('/sets/60998-1/')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              set_num: '60998-1',
              name: 'Forestry Harvester',
              year: 2026,
              theme_id: 52,
              num_parts: 318,
              set_img_url: 'https://cdn.rebrickable.com/media/sets/60998-1.jpg',
              set_url: 'https://rebrickable.com/sets/60998-1/forestry-harvester/',
            }),
          };
        }
        if (u.includes('/sets/60997-1/')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              set_num: '60997-1',
              name: 'Compact Skid Steer Loader',
              year: 2026,
              theme_id: 52,
              num_parts: 196,
              set_img_url: 'https://cdn.rebrickable.com/media/sets/60997-1.jpg',
              set_url: 'https://rebrickable.com/sets/60997-1/compact-skid-steer-loader/',
            }),
          };
        }
        if (u.includes('/themes/52/')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: 52, parent_id: null, name: 'City' }),
          };
        }
        return { ok: false, status: 404, json: async () => ({ detail: 'Not found' }) };
      }

      throw new Error(`Unexpected fetch URL in Test 63: ${u}`);
    };

    const fakeFsAuth = { accessToken: 'fake-oauth-63', projectId: 'garaz-strojov' };

    // 2. Tier 1: Local JSON hit (`60498-1`) -> 0 Firestore calls, 0 live Rebrickable calls
    callTrace.length = 0;
    const ctxTier1 = createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 });
    const resTier1 = await lookupRebrickableCatalog(
      { isLego: true, legoSetNumber: '60498-1', legoSeries: 'City' },
      'rb-test-63',
      5000,
      ctxTier1
    );
    assert.equal(resTier1.status, 'exact_match');
    assert.equal(resTier1.method, 'local_catalog');
    assert.equal(resTier1.localCatalogHit, true);
    assert.equal(resTier1.cacheHit, false);
    assert.equal(resTier1.exactMatch?.set_num, '60498-1');
    assert.equal(resTier1.exactMatch?.name, 'Tractor');
    assert.equal(resTier1.requestCount, 0);
    assert.deepEqual(callTrace, []);

    // 3. Tier 2: Miss in local JSON, hit in Firestore `lego_catalog_cache` (`60999-1`) -> 0 live Rebrickable calls
    callTrace.length = 0;
    const ctxTier2 = createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 });
    const resTier2 = await lookupRebrickableCatalog(
      { isLego: true, legoSetNumber: '60999-1', legoSeries: 'Technic' },
      'rb-test-63',
      5000,
      ctxTier2
    );
    assert.equal(resTier2.status, 'exact_match');
    assert.equal(resTier2.method, 'firestore_cache');
    assert.equal(resTier2.localCatalogHit, false);
    assert.equal(resTier2.cacheHit, true);
    assert.equal(resTier2.exactMatch?.set_num, '60999-1');
    assert.equal(resTier2.exactMatch?.name, 'Test Crawler Crane');
    assert.equal(resTier2.exactMatch?.theme, 'Technic');
    assert.equal(resTier2.exactMatch?.num_parts, 412);
    assert.equal(resTier2.requestCount, 0);
    assert.deepEqual(callTrace, ['firestore:GET:lego_catalog_cache/60999-1']);

    // 4. Tier 3: Miss in local JSON & miss in Firestore -> live Rebrickable API -> saved to `lego_catalog_cache`
    callTrace.length = 0;
    const ctxTier3 = createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 });
    const resTier3 = await lookupRebrickableCatalog(
      { isLego: true, legoSetNumber: '60998-1', legoSeries: 'City' },
      'rb-test-63',
      5000,
      ctxTier3
    );
    assert.equal(resTier3.status, 'exact_match');
    assert.equal(resTier3.method, 'direct_set');
    assert.equal(resTier3.localCatalogHit, false);
    assert.equal(resTier3.cacheHit, false);
    assert.equal(resTier3.exactMatch?.set_num, '60998-1');
    assert.equal(resTier3.exactMatch?.name, 'Forestry Harvester');
    assert.equal(ctxTier3.cacheSaved, true);
    assert.equal(callTrace[0], 'firestore:GET:lego_catalog_cache/60998-1');
    assert.equal(callTrace[1], 'rebrickable:/sets/60998-1/');
    assert.equal(
      callTrace[callTrace.length - 1],
      'firestore:PATCH:lego_catalog_cache/60998-1'
    );

    // Verify all required Firestore cache fields on saved document (`set_num`, `name`, `year`, `theme`, `num_parts`, `img_url`, `updatedAt`)
    const savedDocFields = firestoreDocs.get('lego_catalog_cache/60998-1')?.fields;
    assert.equal(savedDocFields?.set_num?.stringValue, '60998-1');
    assert.equal(savedDocFields?.name?.stringValue, 'Forestry Harvester');
    assert.equal(savedDocFields?.year?.integerValue, '2026');
    assert.equal(savedDocFields?.theme?.stringValue, 'City');
    assert.equal(savedDocFields?.num_parts?.integerValue, '318');
    assert.equal(
      savedDocFields?.img_url?.stringValue,
      'https://cdn.rebrickable.com/media/sets/60998-1.jpg'
    );
    assert.match(savedDocFields?.updatedAt?.timestampValue || '', /^\d{4}-\d{2}-\d{2}T/);

    // Subsequent read for `60998-1` must now hit Firestore cache with 0 live Rebrickable calls
    callTrace.length = 0;
    const ctxTier3Repeat = createRebrickableContext({
      firestoreAuth: fakeFsAuth,
      minIntervalMs: 0,
    });
    const resTier3Repeat = await lookupRebrickableCatalog(
      { isLego: true, legoSetNumber: '60998-1', legoSeries: 'City' },
      'rb-test-63',
      5000,
      ctxTier3Repeat
    );
    assert.equal(resTier3Repeat.method, 'firestore_cache');
    assert.equal(resTier3Repeat.cacheHit, true);
    assert.deepEqual(callTrace, ['firestore:GET:lego_catalog_cache/60998-1']);

    // 5. Same 3-tier order in `verifyLegoWebSearchWithRebrickable` (local -> Firestore -> live + save)
    callTrace.length = 0;
    const webLocal = await verifyLegoWebSearchWithRebrickable({
      webSearchResult: { bestSetNum: '60498-1', candidateSetNums: ['60498-1'] },
      step1: { isLego: true, legoSeries: 'City' },
      apiKey: 'rb-test-63',
      timeoutMs: 5000,
      ctx: createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 }),
    });
    assert.equal(webLocal.status, 'verified');
    assert.equal(webLocal.localCatalogHit, true);
    assert.equal(webLocal.exactMatch?.set_num, '60498-1');
    assert.deepEqual(callTrace, []);

    callTrace.length = 0;
    const webFs = await verifyLegoWebSearchWithRebrickable({
      webSearchResult: { bestSetNum: '60999-1', candidateSetNums: ['60999-1'] },
      step1: { isLego: true, legoSeries: 'Technic' },
      apiKey: 'rb-test-63',
      timeoutMs: 5000,
      ctx: createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 }),
    });
    assert.equal(webFs.status, 'verified');
    assert.equal(webFs.cacheHit, true);
    assert.equal(webFs.exactMatch?.set_num, '60999-1');
    assert.deepEqual(callTrace, ['firestore:GET:lego_catalog_cache/60999-1']);

    callTrace.length = 0;
    const webLiveCtx = createRebrickableContext({ firestoreAuth: fakeFsAuth, minIntervalMs: 0 });
    const webLive = await verifyLegoWebSearchWithRebrickable({
      webSearchResult: { bestSetNum: '60997-1', candidateSetNums: ['60997-1'] },
      step1: { isLego: true, legoSeries: 'City' },
      apiKey: 'rb-test-63',
      timeoutMs: 5000,
      ctx: webLiveCtx,
    });
    assert.equal(webLive.status, 'verified');
    assert.equal(webLive.exactMatch?.set_num, '60997-1');
    assert.equal(webLive.exactMatch?.name, 'Compact Skid Steer Loader');
    assert.equal(webLiveCtx.cacheSaved, true);
    assert.equal(callTrace[0], 'firestore:GET:lego_catalog_cache/60997-1');
    assert.equal(callTrace[1], 'rebrickable:/sets/60997-1/');
    assert.equal(
      callTrace[callTrace.length - 1],
      'firestore:PATCH:lego_catalog_cache/60997-1'
    );
    assert.equal(
      firestoreDocs.get('lego_catalog_cache/60997-1')?.fields?.name?.stringValue,
      'Compact Skid Steer Loader'
    );

    // 6. Verify direct cache helper exports (`writeLegoCatalogCache` / `readLegoCatalogCache`)
    const directSaved = await writeLegoCatalogCache(fakeFsAuth, {
      set_num: '60996-1',
      name: 'Direct Cache Dump Truck',
      year: 2026,
      theme: 'City',
      num_parts: 250,
      img_url: 'https://cdn.rebrickable.com/media/sets/60996-1.jpg',
    });
    assert.equal(directSaved, true);
    const directLoaded = await readLegoCatalogCache(fakeFsAuth, '60996-1');
    assert.equal(directLoaded?.set_num, '60996-1');
    assert.equal(directLoaded?.theme, 'City');
    assert.equal(directLoaded?.img_url, 'https://cdn.rebrickable.com/media/sets/60996-1.jpg');

    // 7. Verify `scripts/sync-lego-catalog.mjs` CSV parser & machine-set filter
    const sampleThemesCsv = [
      'id,name,parent_id',
      '52,City,',
      '55,Construction,52',
      '1,Technic,',
      '504,DUPLO,',
      '158,Star Wars,',
    ].join('\n');
    const sampleSetsCsv = [
      'set_num,name,year,theme_id,num_parts,img_url',
      '60498-1,Tractor,2026,52,204,https://cdn.rebrickable.com/media/sets/60498-1.jpg',
      '60420-1,Yellow Construction Excavator,2024,55,633,https://cdn.rebrickable.com/media/sets/60420-1.jpg',
      '42168-1,John Deere 9700 Forage Harvester,2024,1,559,https://cdn.rebrickable.com/media/sets/42168-1.jpg',
      '75192-1,Millennium Falcon,2017,158,7541,https://cdn.rebrickable.com/media/sets/75192-1.jpg',
      '60900-1,City Donut Shop,2025,52,190,https://cdn.rebrickable.com/media/sets/60900-1.jpg',
    ].join('\n');
    const syncedSets = buildCatalogSetsFromCsv(sampleThemesCsv, sampleSetsCsv);
    const syncedIds = syncedSets.map((s) => s.set_num);
    assert.ok(syncedIds.includes('60498-1'), 'City Tractor must be included');
    assert.ok(syncedIds.includes('60420-1'), 'City Construction Excavator must be included');
    assert.ok(syncedIds.includes('42168-1'), 'Technic Forage Harvester must be included');
    assert.ok(!syncedIds.includes('75192-1'), 'Star Wars set must be excluded');
    assert.ok(!syncedIds.includes('60900-1'), 'Non-machine Donut Shop must be excluded');
    const parsedExcavator = syncedSets.find((s) => s.set_num === '60420-1');
    assert.equal(parsedExcavator?.theme, 'City');

    // 8. Verify GitHub Actions workflow, package.json, vercel.json, firestore.rules & diagnostics UI
    const workflowSrc = fs.readFileSync(
      path.join(rootDir, '.github/workflows/sync-lego.yml'),
      'utf8'
    );
    assert.match(workflowSrc, /schedule:/);
    assert.match(workflowSrc, /cron:/);
    assert.match(workflowSrc, /workflow_dispatch:/);
    assert.match(workflowSrc, /npm run sync:lego/);
    assert.match(workflowSrc, /api\/_data\/lego-catalog\.json/);
    assert.match(workflowSrc, /git commit/);
    assert.match(workflowSrc, /git push/);

    const pkgJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')
    );
    assert.equal(pkgJson.scripts?.['sync:lego'], 'node scripts/sync-lego-catalog.mjs');

    const vercelJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8')
    );
    assert.equal(
      vercelJson.functions?.['api/identify.js']?.includeFiles,
      'api/_data/lego-catalog.json'
    );

    const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
    assert.match(
      rulesSrc,
      /match \/lego_catalog_cache\/\{setDocId\}\s*\{\s*allow read, write: if false;\s*\}/
    );

    const identifySrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
    assert.ok(!identifySrc.includes('firebase-admin'), 'Must never use firebase-admin');
    assert.match(identifySrc, /thinkingLevel:\s*'low'/);

    const diagSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagSrc, /data-ai-rebrickable-local-hit/);
    assert.match(diagSrc, /Lokálny katalóg ✓/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevLocalDisabled === undefined) delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
    else process.env.LEGO_LOCAL_CATALOG_DISABLED = prevLocalDisabled;
    if (prevMinInterval === undefined) delete process.env.REBRICKABLE_MIN_INTERVAL_MS;
    else process.env.REBRICKABLE_MIN_INTERVAL_MS = prevMinInterval;
    resetLocalLegoCatalogForTests();
    resetRebrickableThemeCacheForTests();
  }
});

test('64. Step 1b fixes: dynamic 8-16s Web Search timeout from 55s budget, ban /sets/ without search, candidateModels set extraction & direct verification, visualClues Grounding prompt & diagnostics UI', async () => {
  // 1. Dynamic Web Search timeout calculation from 55 s budget with 14 000 ms Step 2 reserve:
  //    Math.min(16000, Math.max(8000, remainingMs - 14000))
  const highBudget = computeLegoWebSearchBudget(45000);
  assert.equal(highBudget.allowed, true);
  assert.equal(highBudget.timeoutMs, 16000);
  assert.equal(highBudget.reserveMs, 14000);

  const midBudget = computeLegoWebSearchBudget(26000);
  assert.equal(midBudget.allowed, true);
  assert.equal(midBudget.timeoutMs, 12000);

  const exactMinBudget = computeLegoWebSearchBudget(22000);
  assert.equal(exactMinBudget.allowed, true);
  assert.equal(exactMinBudget.timeoutMs, 8000);

  const lowBudget = computeLegoWebSearchBudget(21000);
  assert.equal(lowBudget.allowed, false);
  assert.equal(lowBudget.timeoutMs, 0);
  assert.match(lowBudget.reason || '', /14000 ms/);

  const criticalBudget = computeLegoWebSearchBudget(12000);
  assert.equal(criticalBudget.allowed, false);
  assert.equal(criticalBudget.timeoutMs, 0);
  assert.ok(criticalBudget.reason && criticalBudget.reason.length > 10);

  // 2. Ban calling /api/v3/lego/sets/ without `search` parameter + English query derivation & theme_id
  const emptyBuilt = buildRebrickableSetsSearchUrl({
    isLego: true,
    legoSeries: 'City',
    exactName: 'LEGO City',
    model: '',
    legoSearchQuery: '',
    machineType: '',
  });
  assert.equal(emptyBuilt.url, null);
  assert.equal(emptyBuilt.query, '');
  assert.equal(emptyBuilt.filters, null);

  // Slovak machineType translates automatically to English search term + preserves City theme_id=52
  assert.equal(
    deriveEnglishLegoSearchQuery({ isLego: true, machineType: 'recyklačné auto' }),
    'recycling truck'
  );
  assert.equal(
    deriveEnglishLegoSearchQuery({ isLego: true, machineType: 'smetiarske auto' }),
    'garbage truck'
  );
  const translatedBuilt = buildRebrickableSetsSearchUrl({
    isLego: true,
    legoSeries: 'City',
    exactName: 'LEGO City',
    machineType: 'smetiarske auto',
  });
  assert.ok(translatedBuilt.url);
  assert.match(translatedBuilt.url, /search=garbage\+truck/);
  assert.match(translatedBuilt.url, /theme_id=52/);
  assert.equal(translatedBuilt.filters?.search, 'garbage truck');
  assert.equal(translatedBuilt.filters?.theme_id, 52);

  // 3. Extract 4-5 digit LEGO set numbers from candidateModels while ignoring release years (2016, 2023)
  const extractedCandidates = extractCandidateLegoSetNumbers({
    candidateModels: [
      { name: 'LEGO City 60386', hint: 'Recyklačné auto z roku 2023 s bielym ťahačom' },
      { name: 'LEGO City 60118', hint: 'Zelené smetiarske auto (2016)' },
      { name: 'LEGO City 60386-1', hint: 'Duplikát na odfiltrovanie' },
    ],
  });
  assert.deepEqual(extractedCandidates, ['60386-1', '60118-1']);

  const prevFetch = globalThis.fetch;
  const prevLocalDisabled = process.env.LEGO_LOCAL_CATALOG_DISABLED;
  const prevMinInterval = process.env.REBRICKABLE_MIN_INTERVAL_MS;
  delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
  process.env.REBRICKABLE_MIN_INTERVAL_MS = '0';
  resetLocalLegoCatalogForTests();
  resetRebrickableThemeCacheForTests();

  try {
    // 3a. Defense-in-depth: fetchRebrickableJson refuses /sets/?ordering=-year&page_size=20 without search (0 fetch calls)
    let fetchCalls = [];
    globalThis.fetch = async (url, opts = {}) => {
      fetchCalls.push({ url: String(url), auth: opts?.headers?.Authorization || '' });
      if (String(url).includes('/sets/60118-1/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            set_num: '60118-1',
            name: 'Garbage Truck',
            year: 2016,
            theme_id: 52,
            num_parts: 248,
            set_img_url: 'https://cdn.rebrickable.com/media/sets/60118-1.jpg',
            set_url: 'https://rebrickable.com/sets/60118-1/garbage-truck/',
          }),
        };
      }
      if (String(url).includes('/themes/52/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 52, parent_id: null, name: 'City' }),
        };
      }
      throw new Error(`Unexpected fetch URL in Test 64: ${url}`);
    };

    const blockedRes = await fetchRebrickableJson(
      'https://rebrickable.com/api/v3/lego/sets/?ordering=-year&page_size=20',
      'rb-key-64',
      3000,
      createRebrickableContext({ minIntervalMs: 0 })
    );
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.blockedEmptySearch, true);
    assert.equal(fetchCalls.length, 0);

    // 3b. lookupRebrickableCatalog with no set_num, no candidates, and no search query makes 0 fetch calls
    const noQueryRes = await lookupRebrickableCatalog(
      { isLego: true, legoSeries: 'City', exactName: 'LEGO City', machineType: '' },
      'rb-key-64',
      3000,
      createRebrickableContext({ minIntervalMs: 0 })
    );
    assert.equal(noQueryRes.status, 'no_query');
    assert.equal(noQueryRes.requestCount, 0);
    assert.equal(fetchCalls.length, 0);

    // 3c. CandidateModels direct verification:
    //     60386-1 resolves instantly from local api/_data/lego-catalog.json (0 network calls),
    //     60118-1 verifies directly via GET /api/v3/lego/sets/60118-1/ with Authorization: key ... header,
    //     and NEVER calls /api/v3/lego/sets/?... list endpoint!
    fetchCalls = [];
    const candCtx = createRebrickableContext({ minIntervalMs: 0 });
    const candRes = await lookupRebrickableCatalog(
      {
        isLego: true,
        legoSeries: 'City',
        machineType: 'recyklačné auto',
        candidateModels: [
          { name: 'LEGO City 60386', hint: 'Recyklačné auto (2023)' },
          { name: 'LEGO City 60118', hint: 'Smetiarske auto (2016)' },
        ],
      },
      'rb-key-64',
      5000,
      candCtx
    );
    assert.equal(candRes.status, 'candidates');
    assert.equal(candRes.method, 'candidate_direct_set');
    assert.deepEqual(candRes.checkedSetNums, ['60386-1', '60118-1']);
    assert.equal(candRes.localCatalogHit, true);
    assert.equal(candRes.lookupSource, 'mixed');
    assert.equal(candRes.candidates.length, 2);
    assert.equal(candRes.candidates[0].set_num, '60386-1');
    assert.equal(candRes.candidates[1].set_num, '60118-1');
    // Only 60118-1 hit the live API (60386-1 came from local JSON); zero /sets/?... list calls
    assert.ok(fetchCalls.some((c) => c.url.includes('/sets/60118-1/')));
    assert.ok(!fetchCalls.some((c) => c.url.includes('/sets/60386-1/')));
    assert.ok(!fetchCalls.some((c) => /\/sets\/\?/.test(c.url)));
    for (const c of fetchCalls) {
      assert.equal(c.auth, 'key rb-key-64');
      assert.ok(!c.url.includes('key='));
    }

    // 4. Enriched LEGO Web Search prompt includes visualClues distinguishing elements
    const enrichedPrompt = buildLegoWebSearchPrompt(
      {
        legoSeries: 'City',
        machineType: 'recyklačné auto',
        visualCues: {
          dominantColor: 'biela kabína, svetlozelená nadstavba',
          chassis: '2 nápravy, malé čierne kolesá so sivými diskami',
          workTool: 'bočný výklopný zdvihák kontajnerov',
          environment: '3 minifigúrky a mačka pri troch smetných kontajneroch',
        },
        visualClues: {
          colorSchemeAndDesign: 'biela kabína so zeleným logom recyklácie',
          distinctiveFeatures: 'minifigúrky pracovníkov a triediace koše',
        },
        candidateModels: [
          { name: 'LEGO City 60386', hint: 'Recyklačné auto' },
          { name: 'LEGO City 60118', hint: 'Smetiarske auto' },
        ],
      },
      { verifiedCandidates: candRes.candidates }
    );
    assert.match(enrichedPrompt, /počet náprav/i);
    assert.match(enrichedPrompt, /mechanizmu|ramena/i);
    assert.match(enrichedPrompt, /farby kabíny a nadstavby/i);
    assert.match(enrichedPrompt, /minifigúrok/i);
    assert.match(enrichedPrompt, /recycling truck/i);
    assert.match(enrichedPrompt, /60386-1/);
    assert.match(enrichedPrompt, /60118-1/);

    // 5. Diagnostics normalization & AiDiagnosticsPanel.jsx checks
    assert.equal(resolveRebrickableLookupSource({ localCatalogHit: true, requestCount: 0 }), 'local');
    assert.equal(resolveRebrickableLookupSource({ localCatalogHit: false, requestCount: 2 }), 'live_api');
    assert.equal(resolveRebrickableLookupSource({ localCatalogHit: true, requestCount: 1 }), 'mixed');

    const normalizedDiag = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'medium',
      pipeline: {
        rebrickable: {
          status: 'candidates',
          method: 'candidate_direct_set',
          query: 'recycling truck',
          checkedSetNums: ['60386-1', '60118-1'],
          lookupSource: 'mixed',
          localCatalogHit: true,
          requestCount: 1,
          appliedFilters: { search: 'recycling truck', theme_id: 52, ordering: '-year', page_size: 20 },
          webSearch: {
            used: true,
            status: 'verified',
            durationMs: 9240,
            timeoutAppliedMs: 16000,
            candidateSetNums: ['60386-1'],
            verifiedSetNum: '60386-1',
          },
        },
      },
    });
    assert.equal(normalizedDiag.rebrickableQuery, 'recycling truck');
    assert.equal(normalizedDiag.rebrickableFilters?.search, 'recycling truck');
    assert.deepEqual(normalizedDiag.rebrickableCheckedSetNums, ['60386-1', '60118-1']);
    assert.equal(normalizedDiag.rebrickableLookupSource, 'mixed');
    assert.equal(normalizedDiag.legoWebSearch?.timeoutAppliedMs, 16000);
    assert.equal(normalizedDiag.legoWebSearch?.durationMs, 9240);

    const diagPanelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagPanelSrc, /data-ai-rebrickable-search="true"/);
    assert.match(diagPanelSrc, /data-ai-rebrickable-checked-sets="true"/);
    assert.match(diagPanelSrc, /data-ai-rebrickable-lookup-source=/);
    assert.match(diagPanelSrc, /data-ai-lego-web-search-timeout=/);
    assert.match(diagPanelSrc, /Hľadanie \(search\):/);
    assert.match(diagPanelSrc, /Priamo overované sety:/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevLocalDisabled === undefined) delete process.env.LEGO_LOCAL_CATALOG_DISABLED;
    else process.env.LEGO_LOCAL_CATALOG_DISABLED = prevLocalDisabled;
    if (prevMinInterval === undefined) delete process.env.REBRICKABLE_MIN_INTERVAL_MS;
    else process.env.REBRICKABLE_MIN_INTERVAL_MS = prevMinInterval;
    resetLocalLegoCatalogForTests();
    resetRebrickableThemeCacheForTests();
  }
});

test('65. 57-card Warframe Mod system (19 machine types × 3 size classes) + stars/specBadge/domain/setId validation, crew 1:1 pairing, toy/LEGO & parking exclusion, dissolution on delete, and trophy evaluation', () => {
  // 1. Validate exact 57-card counts and Warframe Mod metadata (19 types × 3 size classes)
  assert.equal(MACHINE_TYPE_SPECS.length, 19);
  assert.equal(ALL_CARDS.length, 57);
  assert.equal(MACHINE_CARDS.length, 57);
  assert.equal(new Set(ALL_CARDS.map((c) => c.id)).size, 57);
  assert.equal(SILVER_CREW_CARDS.length, 25);
  assert.equal(GOLD_CREW_CARDS.length, 15);
  assert.equal(CREW_CARDS.length, 40);
  assert.equal(TROPHY_CARDS.length, 5);

  const expectedCategoryTitles = [
    'Bager',
    'Sklápač',
    'Čelný nakladač',
    'Buldozér',
    'Domiešavač',
    'Kamión s rukou',
    'Vysokozdvižný vozík',
    'Cestný valec',
    'Finišer',
    'Žeriav',
    'Vysokozdvižná plošina',
    'Snežný pluh',
    'Ratrak',
    'Smetiarske auto',
    'Zametacie auto',
    'Traktor',
    'Kombajn',
    'Lesný traktor',
    'Auto na zvoz dreva',
  ];
  assert.deepEqual(
    MACHINE_TYPE_SPECS.map((s) => s.categoryTitle),
    expectedCategoryTitles
  );

  const validDomains = new Set([
    'earthworks',
    'transport',
    'concrete',
    'road',
    'lifting',
    'winter',
    'municipal',
    'agriculture',
    'forestry',
  ]);
  const validSets = new Set([
    'excavation_set',
    'heavy_lift_set',
    'road_set',
    'winter_set',
    'city_set',
    'harvest_set',
    'forest_set',
  ]);
  assert.deepEqual(new Set(Object.keys(CARD_DOMAINS)), validDomains);
  assert.deepEqual(new Set(Object.keys(CARD_SETS)), validSets);
  assert.deepEqual([...SIZE_CLASS_ORDER], ['small', 'medium', 'large']);
  assert.equal(SIZE_CLASS_META.small.stars, 1);
  assert.equal(SIZE_CLASS_META.medium.stars, 2);
  assert.equal(SIZE_CLASS_META.large.stars, 3);

  const validSubIds = new Set(ALL_SUBCATEGORIES.map((s) => s.icon));
  let smallCount = 0;
  let mediumCount = 0;
  let largeCount = 0;

  for (const card of ALL_CARDS) {
    assert.equal(card.kind, 'machine');
    assert.equal(card.locksMachines, false);
    assert.equal(card.slots.length, 1);
    assert.ok(typeof card.categoryTitle === 'string' && card.categoryTitle.trim().length > 0);
    assert.ok(typeof card.specBadge === 'string' && card.specBadge.trim().length > 3, `${card.id} missing specBadge`);
    assert.ok(validDomains.has(card.domain), `${card.id} has invalid domain: ${card.domain}`);
    assert.ok(validSets.has(card.setId), `${card.id} has invalid setId: ${card.setId}`);
    assert.equal(card.setName, CARD_SETS[card.setId].name);

    if (card.sizeClass === 'small') {
      smallCount += 1;
      assert.equal(card.stars, 1);
      assert.equal(card.rarity, 'bronze');
      assert.equal(card.tier, 'bronze');
    } else if (card.sizeClass === 'medium') {
      mediumCount += 1;
      assert.equal(card.stars, 2);
      assert.equal(card.rarity, 'silver');
      assert.equal(card.tier, 'silver');
    } else if (card.sizeClass === 'large') {
      largeCount += 1;
      assert.equal(card.stars, 3);
      assert.equal(card.rarity, 'gold');
      assert.equal(card.tier, 'gold');
    } else {
      assert.fail(`Unexpected sizeClass ${card.sizeClass} on ${card.id}`);
    }

    for (const slot of card.slots) {
      assert.ok(slot.subcategoryIds.length >= 1);
      for (const subId of slot.subcategoryIds) {
        assert.ok(
          validSubIds.has(subId),
          `ALL_CARDS[${card.id}] references unknown subcategoryId: ${subId}`
        );
      }
    }
  }
  assert.equal(smallCount, 19);
  assert.equal(mediumCount, 19);
  assert.equal(largeCount, 19);

  // Spot-check excavator 3 size tiers
  const bagerS = ALL_CARDS.find((c) => c.id === 'bager_small');
  const bagerM = ALL_CARDS.find((c) => c.id === 'bager_medium');
  const bagerL = ALL_CARDS.find((c) => c.id === 'bager_large');
  assert.equal(bagerS?.specBadge, 'Do 6 t • Minibager');
  assert.equal(bagerM?.specBadge, '6 – 20 t • Stavbársky');
  assert.equal(bagerL?.specBadge, 'Nad 20 t • Lomový');
  assert.equal(bagerS?.stars, 1);
  assert.equal(bagerM?.stars, 2);
  assert.equal(bagerL?.stars, 3);
  assert.equal(bagerS?.domain, 'earthworks');
  assert.equal(bagerS?.setId, 'excavation_set');
  assert.equal(bagerS?.setName, 'Súprava: Výkop');

  // Spot-check bulldozer (buldozer) 3 size tiers
  const buldozerS = ALL_CARDS.find((c) => c.id === 'buldozer_small');
  const buldozerM = ALL_CARDS.find((c) => c.id === 'buldozer_medium');
  const buldozerL = ALL_CARDS.find((c) => c.id === 'buldozer_large');
  assert.equal(buldozerS?.categoryTitle, 'Buldozér');
  assert.equal(buldozerS?.art, '/cards/art/buldozer_small.webp');
  assert.equal(buldozerM?.art, '/cards/art/buldozer_medium.webp');
  assert.equal(buldozerL?.art, '/cards/art/buldozer_large.webp');
  assert.equal(buldozerS?.stars, 1);
  assert.equal(buldozerM?.stars, 2);
  assert.equal(buldozerL?.stars, 3);
  assert.equal(buldozerS?.domain, 'earthworks');
  assert.equal(buldozerS?.setId, 'excavation_set');
  assert.equal(buldozerS?.setName, 'Súprava: Výkop');

  // Legacy crew cards remain valid for src/buildings.js compatibility
  for (const crewCard of CREW_CARDS) {
    assert.equal(crewCard.kind, 'crew');
    assert.equal(crewCard.locksMachines, true);
    assert.ok(crewCard.slots.length === 2 || crewCard.slots.length === 3);
  }

  const trophyNames = TROPHY_CARDS.map((t) => t.name);
  assert.deepEqual(trophyNames, [
    'Prvý úlovok',
    'Flotila značky',
    'Kráľ jednej značky',
    'Prieskumník okolia',
    'Veľký šéf garáže',
  ]);
  for (const t of TROPHY_CARDS) {
    assert.equal(t.repeatable, false);
  }

  // 2. Eligibility checks: real active machine = true; toys/LEGO & parked (garage_full / yellow) = false
  const mkMachine = (id, category, overrides = {}) =>
    normalizeMachineRecord({
      id,
      category,
      brand: overrides.brand ?? 'CAT',
      exactName: overrides.exactName ?? `${overrides.brand ?? 'CAT'} ${id}`,
      manuallyVerified: overrides.manuallyVerified ?? true,
      createdAt: overrides.createdAt ?? 1000,
      ...overrides,
    });

  const realExcavator = mkMachine('m-bager-1', 'Bagre', { brand: 'CAT' });
  const realDumpTruck = mkMachine('m-sklapac-1', 'Sklápače', { brand: 'Caterpillar' });
  const realMixer = mkMachine('m-miesacka-1', 'Miešačky a betón', { brand: 'MAN' });
  const toyExcavator = mkMachine('m-toy-1', 'Bagre', {
    isToyOrModel: true,
    brand: 'Bruder',
  });
  const legoTractor = mkMachine('m-lego-1', 'Traktory', {
    isToyOrModel: true,
    brand: 'LEGO',
    legoSeries: 'City',
    legoSetNumber: '60498',
  });
  const parkedFullDump = mkMachine('m-full-1', 'Sklápače', {
    brand: 'Tatra',
    parkingReason: 'garage_full',
  });
  const parkedYellowExcavator = {
    id: 'm-yellow-1',
    group: 'stavba',
    category: 'Bagre',
    brand: 'Volvo',
    manuallyVerified: false,
    aiDiagnostics: { modelUsed: 'gemini-4-neon', confidence: 'low' },
  };

  assert.equal(isEligibleForCrew(realExcavator), true);
  assert.equal(isEligibleForCrew(realDumpTruck), true);
  assert.equal(isEligibleForCrew(toyExcavator), false);
  assert.equal(isEligibleForCrew(legoTractor), false);
  assert.equal(isEligibleForCrew(parkedFullDump), false);
  assert.equal(isEligibleForCrew(parkedYellowExcavator), false);

  // 3. Strict 1:1 pairing: with 1 Bager + 1 Sklápač + 1 Domiešavač -> GOLD foundation_team locks all 3 (priority gold -> silver)!
  const singleDumpPool = [
    realExcavator,
    realDumpTruck,
    realMixer,
    toyExcavator,
    legoTractor,
    parkedFullDump,
    parkedYellowExcavator,
  ];
  const goldFirst = autoPairFreeMachines(singleDumpPool, []);
  assert.equal(goldFirst.length, 1);
  assert.equal(goldFirst[0].cardId, 'foundation_team');

  // With explicit priority on excavation_duo (or legacy alias vykopova-dvojka), only that 1 silver crew locks the dump truck
  const pairedVykopFirst = autoPairFreeMachines(singleDumpPool, [], [
    'excavation_duo',
    'concrete_crew',
  ]);
  assert.equal(pairedVykopFirst.length, 1);
  assert.equal(pairedVykopFirst[0].cardId, 'excavation_duo');
  assert.deepEqual(pairedVykopFirst[0].machineIds, ['m-bager-1', 'm-sklapac-1']);
  assert.equal(pairedVykopFirst[0].brandBonus, true);
  assert.equal(pairedVykopFirst[0].brandName, 'CAT');

  // With explicit priority on concrete_crew, the same single dump truck pairs into concrete_crew instead
  const pairedBetonFirst = autoPairFreeMachines(singleDumpPool, [], [
    'concrete_crew',
    'excavation_duo',
  ]);
  assert.equal(pairedBetonFirst.length, 1);
  assert.equal(pairedBetonFirst[0].cardId, 'concrete_crew');
  assert.deepEqual(pairedBetonFirst[0].machineIds, ['m-miesacka-1', 'm-sklapac-1']);
  assert.equal(pairedBetonFirst[0].brandBonus, false);
  assert.equal(pairedBetonFirst[0].brandName, null);

  // 4. validateStrictCrews rejects duplicate machine usage across crews (and migrates legacy alias IDs)
  const duplicateCrewsInput = [
    {
      id: 'crew-vykop-1',
      cardId: 'vykopova-dvojka', // legacy alias -> excavation_duo
      machineIds: ['m-bager-1', 'm-sklapac-1'],
      assignedBuildingId: 'detske-ihrisko',
    },
    {
      id: 'crew-beton-dup',
      cardId: 'concrete_crew',
      machineIds: ['m-miesacka-1', 'm-sklapac-1'], // duplicate m-sklapac-1!
      assignedBuildingId: null,
    },
  ];
  const validated = validateStrictCrews(duplicateCrewsInput, singleDumpPool);
  assert.equal(validated.length, 1);
  assert.equal(validated[0].id, 'crew-vykop-1');
  assert.equal(validated[0].cardId, 'excavation_duo');
  assert.equal(validated[0].brandBonus, true);
  assert.equal(validated[0].assignedBuildingId, 'detske-ihrisko');

  // 5. Dissolution of crew when one machine is deleted OR moved to Parking (garage_full)
  const afterDeletePool = [realExcavator, realMixer]; // m-sklapac-1 deleted
  assert.deepEqual(validateStrictCrews(validated, afterDeletePool), []);

  const movedToParkingPool = [
    realExcavator,
    { ...realDumpTruck, parkingReason: 'garage_full' },
  ];
  assert.deepEqual(validateStrictCrews(validated, movedToParkingPool), []);

  // 6. Trophy evaluation for all 5 seals (excluding toys/LEGO & parked machines)
  const emptyTrophies = evaluateTrophyCards([toyExcavator, legoTractor, parkedFullDump]);
  assert.equal(emptyTrophies.length, 5);
  assert.equal(emptyTrophies.every((t) => t.unlocked === false && t.current === 0), true);

  const fourCats = ['Bagre', 'Sklápače', 'Traktory', 'Žeriavy a plošiny'];
  const trophyFleet = [];
  for (let i = 0; i < 25; i += 1) {
    const brand = i < 8 ? (i % 2 === 0 ? 'CAT' : 'Caterpillar') : 'Volvo';
    const lat = i < 15 ? 48.1 + i * 0.01 : 48.1;
    const lng = i < 15 ? 17.1 + i * 0.01 : 17.1;
    trophyFleet.push(
      mkMachine(`m-fleet-${i + 1}`, fourCats[i % fourCats.length], {
        brand,
        lat,
        lng,
        createdAt: 1000 + i,
      })
    );
  }
  const trophies4Cats = evaluateTrophyCards([...trophyFleet, toyExcavator, legoTractor]);
  const byId4 = new Map(trophies4Cats.map((t) => [t.id, t]));
  assert.equal(byId4.get('prvy-ulovok').unlocked, true);
  assert.equal(byId4.get('prvy-ulovok').current, 25);
  assert.equal(byId4.get('flotila-znacky').unlocked, true);
  assert.equal(byId4.get('flotila-znacky').current, 17);
  assert.equal(byId4.get('kral-jednej-znacky').unlocked, true);
  assert.equal(byId4.get('kral-jednej-znacky').current, 17);
  assert.equal(byId4.get('prieskumnik-okolia').unlocked, true);
  assert.equal(byId4.get('prieskumnik-okolia').current, 15);
  assert.equal(byId4.get('velky-sef-garaze').unlocked, false);
  assert.equal(byId4.get('velky-sef-garaze').categoriesCurrent, 4);

  trophyFleet[24] = mkMachine('m-fleet-25', 'Smetiari', {
    brand: 'MAN',
    lat: 48.5,
    lng: 17.5,
  });
  const trophies5Cats = evaluateTrophyCards(trophyFleet);
  const bigBoss = trophies5Cats.find((t) => t.id === 'velky-sef-garaze');
  assert.equal(bigBoss.unlocked, true);
  assert.equal(bigBoss.current, 25);
  assert.equal(bigBoss.categoriesCurrent, 5);
  assert.equal(normalizeMachineBrand({ brand: 'Caterpillar' }).label, 'CAT');
});

test('66. Phase 1 buildings, Detské ihrisko +2 bonus, garage capacity (10/12/22/unlimited), garage_full parking safety net, and progression persistence', async () => {
  assert.equal(BUILDINGS.length, 9);
  const crewCardIdSet = new Set(CREW_CARDS.map((c) => c.id));
  const trophyCardIdSet = new Set(TROPHY_CARDS.map((t) => t.id));
  for (const b of BUILDINGS) {
    assert.ok(b.requiredCrews.length >= 1);
    for (const req of b.requiredCrews) {
      assert.ok(crewCardIdSet.has(req.cardId), `Unknown crew card ${req.cardId} in ${b.id}`);
      assert.ok(req.count >= 1);
    }
    for (const tId of b.requiredTrophies || []) {
      assert.ok(trophyCardIdSet.has(tId), `Unknown trophy ${tId} in ${b.id}`);
    }
  }
  assert.deepEqual(
    BUILDINGS.map((b) => b.name),
    [
      'Detské ihrisko',
      'Rodinný dom',
      'Dedinská farma',
      'Mestská ulica',
      'Nová diaľnica',
      'Horské stredisko',
      'Mrakodrap',
      'Horský tunel a priehrada',
      'Veľká metropola',
    ]
  );
  assert.equal(getBuildingById('detske-ihrisko')?.freeSlotsBonus, 2);

  const mkVerified = (id, category, brand = 'CAT') =>
    normalizeMachineRecord({
      id,
      category,
      brand,
      exactName: `${brand} ${id}`,
      manuallyVerified: true,
      createdAt: 2000,
    });

  const fleet = [
    mkVerified('b1', 'Bagre', 'CAT'),
    mkVerified('s1', 'Sklápače', 'CAT'),
    mkVerified('m1', 'Miešačky a betón', 'MAN'),
    mkVerified('s2', 'Sklápače', 'MAN'),
  ];
  let crews = autoPairFreeMachines(fleet, [], ['excavation_duo', 'concrete_crew']);
  assert.equal(crews.length, 2);
  const vykopCrew = crews.find((c) => c.cardId === 'excavation_duo');
  const betonCrew = crews.find((c) => c.cardId === 'concrete_crew');
  const trophies = evaluateTrophyCards(fleet);

  // Before assignment, Detské ihrisko cannot be completed
  assert.equal(canCompleteBuilding('detske-ihrisko', crews, trophies), false);

  // Assign Výkopová dvojka to Detské ihrisko
  crews = assignCrewToBuilding(crews, vykopCrew.id, 'detske-ihrisko');
  assert.equal(
    crews.find((c) => c.id === vykopCrew.id)?.assignedBuildingId,
    'detske-ihrisko'
  );
  // Busy crew cannot be assigned to Rodinný dom simultaneously
  assert.equal(canAssignCrewToBuilding(crews, vykopCrew.id, 'rodinny-dom').ok, false);
  const crewsAfterBlockedAssign = assignCrewToBuilding(crews, vykopCrew.id, 'rodinny-dom');
  assert.equal(
    crewsAfterBlockedAssign.find((c) => c.id === vykopCrew.id)?.assignedBuildingId,
    'detske-ihrisko'
  );
  // Unassign & re-assign works cleanly
  crews = unassignCrewFromBuilding(crews, vykopCrew.id);
  assert.equal(crews.find((c) => c.id === vykopCrew.id)?.assignedBuildingId, null);
  crews = assignCrewToBuilding(crews, vykopCrew.id, 'detske-ihrisko');

  assert.equal(canCompleteBuilding('detske-ihrisko', crews, trophies), true);
  assert.equal(getBuildingProgress('detske-ihrisko', crews, trophies).canComplete, true);

  // Complete Detské ihrisko -> +2 earnedBonusSlots, crews released, maintenanceCrewId slot ready
  const initialState = {
    ...createDefaultProgressionState(),
    crews,
  };
  assert.equal(getEffectiveGarageCapacity(initialState.capacity), 10);

  const afterPlayground = completeBuilding(initialState, 'detske-ihrisko', {
    trophies,
    completedAt: 1700000100000,
  });
  assert.equal(afterPlayground.completed, true);
  assert.equal(afterPlayground.bonusSlotsAwarded, 2);
  assert.equal(afterPlayground.capacity.earnedBonusSlots, 2);
  assert.equal(getEffectiveGarageCapacity(afterPlayground.capacity), 12);
  assert.equal(
    afterPlayground.completedBuildings['detske-ihrisko']?.maintenanceCrewId,
    null
  );
  assert.equal(
    afterPlayground.completedBuildings['detske-ihrisko']?.isGoldFrame,
    false
  );
  // Released crew is now free (`assignedBuildingId === null`) and immediately usable for Rodinný dom!
  assert.equal(
    afterPlayground.crews.find((c) => c.id === vykopCrew.id)?.assignedBuildingId,
    null
  );

  // Second completion of Detské ihrisko must NOT award +2 bonus again (one-time only!)
  const reAssignedPlayground = assignCrewToBuilding(
    afterPlayground.crews,
    vykopCrew.id,
    'detske-ihrisko'
  );
  const afterSecondPlayground = completeBuilding(
    { ...afterPlayground, crews: reAssignedPlayground },
    'detske-ihrisko',
    { trophies, completedAt: 1700000200000 }
  );
  assert.equal(afterSecondPlayground.completed, true);
  assert.equal(afterSecondPlayground.bonusSlotsAwarded, 0);
  assert.equal(afterSecondPlayground.capacity.earnedBonusSlots, 2);
  assert.equal(afterSecondPlayground.completedBuildings['detske-ihrisko']?.completionCount, 2);

  // Reuse released Výkopová dvojka + Betonári to complete Rodinný dom
  let houseCrews = assignCrewToBuilding(afterSecondPlayground.crews, vykopCrew.id, 'rodinny-dom');
  houseCrews = assignCrewToBuilding(houseCrews, betonCrew.id, 'rodinny-dom');
  assert.equal(canCompleteBuilding('rodinny-dom', houseCrews, trophies), true);
  const afterHouse = completeBuilding(
    { ...afterSecondPlayground, crews: houseCrews },
    'rodinny-dom',
    { trophies }
  );
  assert.equal(afterHouse.completed, true);
  assert.equal(afterHouse.bonusSlotsAwarded, 0);
  assert.equal(
    afterHouse.crews.every((c) => c.assignedBuildingId === null),
    true
  );

  // Maintenance crew slot (Gold Frame preparation)
  const withGold = assignMaintenanceCrewToBuilding(afterHouse, 'detske-ihrisko', vykopCrew.id);
  assert.equal(withGold.completedBuildings['detske-ihrisko']?.maintenanceCrewId, vykopCrew.id);
  assert.equal(withGold.completedBuildings['detske-ihrisko']?.isGoldFrame, true);
  assert.equal(
    withGold.crews.find((c) => c.id === vykopCrew.id)?.assignedBuildingId,
    'maintenance:detske-ihrisko'
  );
  const withoutGold = unassignMaintenanceCrewFromBuilding(withGold, 'detske-ihrisko');
  assert.equal(withoutGold.completedBuildings['detske-ihrisko']?.maintenanceCrewId, null);
  assert.equal(withoutGold.completedBuildings['detske-ihrisko']?.isGoldFrame, false);
  assert.equal(
    withoutGold.crews.find((c) => c.id === vykopCrew.id)?.assignedBuildingId,
    null
  );

  // 3. Garage capacity calculation & Parking safety net at 10/10 and 12/12
  assert.deepEqual(DEFAULT_GARAGE_CAPACITY, {
    baseSlots: 10,
    earnedBonusSlots: 0,
    purchasedSlots: 0,
    isUnlimited: false,
  });
  assert.equal(getEffectiveGarageCapacity(DEFAULT_GARAGE_CAPACITY), 10);
  assert.equal(isGarageFull(9, DEFAULT_GARAGE_CAPACITY), false);
  assert.equal(isGarageFull(10, DEFAULT_GARAGE_CAPACITY), true);
  assert.equal(
    getEffectiveGarageCapacity({ ...DEFAULT_GARAGE_CAPACITY, earnedBonusSlots: 2 }),
    12
  );
  assert.equal(
    isGarageFull(10, { ...DEFAULT_GARAGE_CAPACITY, earnedBonusSlots: 2 }),
    false
  );
  assert.equal(
    isGarageFull(12, { ...DEFAULT_GARAGE_CAPACITY, earnedBonusSlots: 2 }),
    true
  );
  assert.equal(
    getEffectiveGarageCapacity({ ...DEFAULT_GARAGE_CAPACITY, isUnlimited: true }),
    Infinity
  );
  assert.equal(
    isGarageFull(999, { ...DEFAULT_GARAGE_CAPACITY, isUnlimited: true }),
    false
  );

  // 10 active verified machines -> 11th verified machine redirects to Parking with parkingReason='garage_full'
  const tenActive = Array.from({ length: 10 }, (_, idx) =>
    mkVerified(`active-${idx + 1}`, 'Bagre', 'CAT')
  );
  assert.equal(countActiveGarageMachines(tenActive), 10);
  const eleventhMachine = mkVerified('active-11', 'Traktory', 'Zetor');
  const guardedAt10 = applyGarageCapacityGuard(
    eleventhMachine,
    tenActive,
    DEFAULT_GARAGE_CAPACITY
  );
  assert.equal(guardedAt10.parkingReason, 'garage_full');
  assert.equal(isCapacityParkedMachine(guardedAt10), true);
  assert.equal(isEligibleForCrew(guardedAt10), false);

  // Partitioning keeps garage_full machine out of active garageMachines and puts it into Parking
  const partitioned = partitionGarageMachines([...tenActive, guardedAt10]);
  assert.equal(partitioned.garageMachines.length, 10);
  assert.equal(partitioned.capacityParkedMachines.length, 1);
  assert.equal(partitioned.capacityParkedMachines[0].id, 'active-11');
  assert.equal(partitioned.yellowMachines.some((m) => m.id === 'active-11'), true);

  // Editing an already-active machine inside a full 10/10 garage does NOT park it
  const editedExisting = applyGarageCapacityGuard(
    { ...tenActive[0], exactName: 'CAT 320 Next Gen' },
    tenActive,
    DEFAULT_GARAGE_CAPACITY
  );
  assert.equal(editedExisting.parkingReason, undefined);

  // After Detské ihrisko (+2 -> 12 slots), 11th and 12th fit into Garage; 13th parks at 12/12
  const cap12 = normalizeGarageCapacity({ ...DEFAULT_GARAGE_CAPACITY, earnedBonusSlots: 2 });
  const saved11thAt12 = applyGarageCapacityGuard(eleventhMachine, tenActive, cap12);
  assert.equal(saved11thAt12.parkingReason, undefined);
  const twelveActive = [
    ...tenActive,
    saved11thAt12,
    mkVerified('active-12', 'Sklápače', 'Tatra'),
  ];
  const thirteenthMachine = mkVerified('active-13', 'Nakladače', 'Volvo');
  const guardedAt12 = applyGarageCapacityGuard(thirteenthMachine, twelveActive, cap12);
  assert.equal(guardedAt12.parkingReason, 'garage_full');

  // Firestore serializer preserves parkingReason='garage_full'
  const fsPayload = prepareMachineForFirestore(guardedAt12, 'uid-cap-test');
  assert.equal(fsPayload.parkingReason, 'garage_full');

  // 4. Local test/admin capacity simulation toggle (10, 12, 22, unlimited)
  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v)),
    removeItem: (k) => memMap.delete(k),
  };
  assert.ok(
    ['default', '10', '12', '22', 'unlimited'].every((id) =>
      GARAGE_CAPACITY_SIMULATION_OPTIONS.some((o) => o.id === id)
    )
  );
  assert.equal(readCapacitySimulationMode(mockStorage), 'default');
  writeCapacitySimulationMode('22', mockStorage);
  assert.equal(readCapacitySimulationMode(mockStorage), '22');
  assert.equal(
    getEffectiveGarageCapacity(DEFAULT_GARAGE_CAPACITY, { storage: mockStorage }),
    22
  );
  writeCapacitySimulationMode('unlimited', mockStorage);
  assert.equal(
    getEffectiveGarageCapacity(DEFAULT_GARAGE_CAPACITY, { storage: mockStorage }),
    Infinity
  );
  assert.equal(resolveSimulatedCapacityState(DEFAULT_GARAGE_CAPACITY, '12').earnedBonusSlots, 2);
  writeCapacitySimulationMode('default', mockStorage);
  assert.equal(readCapacitySimulationMode(mockStorage), 'default');

  // 5. Progression state persistence (localStorage + mocked Firestore users/{uid}/progression/main)
  setPendingStorageForTests(mockStorage);
  try {
    let cloudSavedPayload = null;
    const saveRes = await saveProgressionStateToDB(afterHouse, 'uid-prog-1', {
      storageOverride: mockStorage,
      activeMachines: fleet,
      setDocFn: async (uid, payload) => {
        assert.equal(uid, 'uid-prog-1');
        cloudSavedPayload = payload;
      },
    });
    assert.equal(saveRes.status, 'synced');
    assert.equal(cloudSavedPayload?.capacity?.earnedBonusSlots, 2);
    assert.equal(cloudSavedPayload?.completedBuildings?.['detske-ihrisko']?.bonusAwarded, true);

    const loadedCloud = await loadProgressionStateFromDB('uid-prog-1', {
      storageOverride: mockStorage,
      activeMachines: fleet,
      getDocFn: async () => ({
        exists: () => true,
        data: () => ({
          ...cloudSavedPayload,
          capacity: { ...cloudSavedPayload.capacity, purchasedSlots: 10 },
          updatedAt: Date.now() + 5000,
        }),
      }),
    });
    assert.equal(getEffectiveGarageCapacity(loadedCloud.capacity), 22);
    assert.equal(loadedCloud.crews.length, 2);

    // normalizeProgressionState strips invalid crews when activeMachines shrinks
    const pruned = normalizeProgressionState(loadedCloud, [fleet[0]]);
    assert.deepEqual(pruned.crews, []);
  } finally {
    setPendingStorageForTests(null);
  }

  // 6. Verify firestore.rules permits own user progression read/write and api/identify.js stays clean
  const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.match(
    rulesSrc,
    /match \/progression\/\{docId\}\s*\{\s*allow read, write: if request\.auth != null && request\.auth\.uid == userId;\s*\}/
  );
  const identifySrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  assert.ok(!identifySrc.includes('firebase-admin'));
  assert.match(identifySrc, /thinkingLevel:\s*'low'/);
});

test('67. 57-card Warframe Mod assets & UI wiring: all 57 tier art paths mapped directly on disk, medallions, zero rescue references, Saira Condensed/Oxanium fonts, CollectibleCard & CardsView wiring', () => {
  // 1. All 57 MACHINE_CARDS map to valid primaryArt/art files on disk and medallions (buldozer medallion pending)
  assert.equal(MACHINE_CARDS.length, 57);
  const PENDING_MEDALLION_ARCHETYPES = new Set(['buldozer']);
  for (const card of MACHINE_CARDS) {
    const expectedArt = `/cards/art/${card.archetypeId}_${card.sizeClass}.webp`;
    assert.equal(card.primaryArt, expectedArt);
    assert.equal(card.art, expectedArt);
    assert.equal(card.fallbackArt, undefined);
    assert.ok(
      fs.existsSync(path.join(rootDir, 'public', card.primaryArt)),
      `Missing machine primaryArt file on disk: ${card.primaryArt}`
    );
    for (const slot of card.slots) {
      assert.ok(slot.medallion && slot.medallion.startsWith('/cards/medallions/'));
      if (!PENDING_MEDALLION_ARCHETYPES.has(card.archetypeId)) {
        assert.ok(
          fs.existsSync(path.join(rootDir, 'public', slot.medallion)),
          `Missing medallion file on disk: ${slot.medallion}`
        );
      }
      assert.ok(!/hasici|sanitka|policia/i.test(slot.medallion));
    }
  }
  assert.ok(fs.existsSync(path.join(rootDir, 'public', MEDALLION_RING_PATH)));

  // 2. Zero rescue/emergency card references across cards.js, buildings.js, CollectibleCard.jsx, CardsView.jsx
  for (const relPath of [
    'src/cards.js',
    'src/buildings.js',
    'src/components/CollectibleCard.jsx',
    'src/components/CardsView.jsx',
  ]) {
    const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    assert.ok(!/zachranny-vyjazd|Záchranný výjazd/i.test(src), `Unexpected rescue card in ${relPath}`);
    assert.ok(!/hasici\.png|sanitka\.png|policia\.png/i.test(src), `Unexpected rescue medallion in ${relPath}`);
  }

  // 3. Verify frame-silver.png matches frame-bronze.png dimensions (600x900) and is optimized (< 600 KB)
  const readPngDims = (filePath) => {
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.toString('ascii', 1, 4), 'PNG');
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
      colorType: buf[25],
      sizeBytes: buf.length,
    };
  };
  const bronzePng = readPngDims(path.join(rootDir, 'public/cards/frames/frame-bronze.png'));
  const silverPng = readPngDims(path.join(rootDir, 'public/cards/frames/frame-silver.png'));
  assert.equal(silverPng.width, bronzePng.width);
  assert.equal(silverPng.height, bronzePng.height);
  assert.equal(silverPng.colorType, 6, 'frame-silver.png must retain RGBA transparency');
  assert.ok(
    silverPng.sizeBytes < 600 * 1024,
    `Expected optimized frame-silver.png < 600 KB, got ${Math.round(silverPng.sizeBytes / 1024)} KB`
  );

  // 4. summarizeAllCardsForGarage: 57-card size-class evaluation + setSummaries
  const miniBager = normalizeMachineRecord({
    id: 'ui-bager-small',
    category: 'Bagre',
    brand: 'Kubota',
    exactName: 'Kubota KX019-4 Minibager',
    weight: '1.9 t',
    manuallyVerified: true,
    thumbUrl: 'https://example.com/mini.jpg',
  });
  const medBager = normalizeMachineRecord({
    id: 'ui-bager-med',
    category: 'Bagre',
    brand: 'CAT',
    exactName: 'CAT 315',
    weight: '15 t',
    manuallyVerified: true,
    thumbUrl: 'https://example.com/med.jpg',
  });
  const bigBager = normalizeMachineRecord({
    id: 'ui-bager-large',
    category: 'Bagre',
    brand: 'CAT',
    exactName: 'CAT 336',
    weight: '36 t',
    manuallyVerified: true,
  });
  const bigSklapac = normalizeMachineRecord({
    id: 'ui-sklapac-large',
    category: 'Sklápače',
    brand: 'Caterpillar',
    exactName: 'CAT 745',
    weight: '38 t',
    manuallyVerified: true,
    thumbUrl: 'https://example.com/sklapac.jpg',
  });
  const traktor = normalizeMachineRecord({
    id: 'ui-traktor-med',
    category: 'Traktory',
    brand: 'Zetor',
    exactName: 'Zetor 120',
    stats: [{ label: 'Výkon motora', value: '120 HP', stars: 2 }],
    manuallyVerified: true,
  });

  const allSummary = summarizeAllCardsForGarage([
    miniBager,
    medBager,
    bigBager,
    bigSklapac,
    traktor,
  ]);
  assert.equal(allSummary.totalCount, 57);
  assert.equal(allSummary.unlockedTotalCount, 5);
  assert.equal(allSummary.unlockedMachineCount, 5);
  const unlockedIds = allSummary.machineSummaries
    .filter((s) => s.unlocked)
    .map((s) => s.card.id)
    .sort();
  assert.deepEqual(unlockedIds, [
    'bager_large',
    'bager_medium',
    'bager_small',
    'sklapac_large',
    'traktor_medium',
  ]);
  const excSet = allSummary.setSummaries.find((s) => s.id === 'excavation_set');
  assert.ok(excSet);
  assert.equal(excSet.name, 'Súprava: Výkop');
  assert.equal(excSet.unlockedCount, 4);

  // 5. Verify Saira Condensed & Oxanium fonts, CollectibleCard.jsx, CardsView.jsx, HomeGrid.jsx, App.jsx, and index.css wiring
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(htmlSrc, /Saira\+Condensed/);
  assert.match(htmlSrc, /Oxanium/);

  const cardCompSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  assert.match(cardCompSrc, /export function DomainPolarityIcon/);
  assert.match(cardCompSrc, /data-card-top-bar="true"/);
  assert.match(cardCompSrc, /data-card-bottom-bar="true"/);
  assert.match(cardCompSrc, /data-card-tech-title="true"/);
  assert.match(cardCompSrc, /data-card-spec-badge="true"/);
  assert.match(cardCompSrc, /data-card-clamp-frame="true"/);
  assert.match(cardCompSrc, /data-card-count-chip="true"/);
  assert.match(cardCompSrc, /Pripravuje sa grafika/);
  assert.match(cardCompSrc, /onError=/);

  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.match(cardsViewSrc, /Karty strojov/);
  assert.match(cardsViewSrc, /★ Malé/);
  assert.match(cardsViewSrc, /★★ Stredné/);
  assert.match(cardsViewSrc, /★★★ Veľké/);
  assert.match(cardsViewSrc, /Náhľad všetkých odomknutých/);
  assert.match(cardsViewSrc, /Moja garáž/);
  assert.match(cardsViewSrc, /data-card-detail-modal="true"/);

  const homeGridSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/HomeGrid.jsx'),
    'utf8'
  );
  assert.match(homeGridSrc, /id="group-tile-karty"/);
  assert.match(homeGridSrc, /cardsTotal = ALL_CARDS\.length/);
  assert.match(homeGridSrc, /\{safeCardsCount\} \/ \{safeCardsTotal\} kariet/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /screen === 'cards'/);
  assert.match(appSrc, /<CardsView/);

  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.match(cssSrc, /aspect-ratio:\s*2\s*\/\s*3/);
  assert.match(cssSrc, /container-type:\s*inline-size/);
  assert.match(cssSrc, /cqw/);
});

test('68. Brushed metallic card styling: rounded-2xl borderless sides, brushed bronze/silver/gold/locked top & bottom bars, #151921 Saira Condensed / Oxanium typography, 9 domain polarity SVGs, high-contrast counter pill', () => {
  assert.equal(CARD_RARITY_BY_TIER[1], 'bronze');
  assert.equal(CARD_RARITY_BY_TIER[2], 'silver');
  assert.equal(CARD_RARITY_BY_TIER[3], 'gold');
  assert.equal(CARD_RARITY_BY_TIER[4], 'diamond');

  assert.equal(normalizeCardRarity('bronze'), 'bronze');
  assert.equal(normalizeCardRarity('SILVER'), 'silver');
  assert.equal(normalizeCardRarity(' gold '), 'gold');
  assert.equal(normalizeCardRarity('Diamond'), 'diamond');
  assert.equal(normalizeCardRarity(1), 'bronze');
  assert.equal(normalizeCardRarity(2), 'silver');
  assert.equal(normalizeCardRarity(3), 'gold');
  assert.equal(normalizeCardRarity(4), 'diamond');
  assert.equal(normalizeCardRarity('3'), 'gold');
  assert.equal(normalizeCardRarity({ tier: 4 }), 'diamond');
  assert.equal(normalizeCardRarity({ rarity: 'silver' }), 'silver');

  assert.equal(getCardFramePath('bronze'), '/cards/frames/frame-bronze.png');
  assert.equal(getCardFramePath('silver'), '/cards/frames/frame-silver.png');
  assert.equal(getCardFramePath('gold'), '/cards/frames/frame-gold.png');
  assert.equal(getCardFramePath('diamond'), '/cards/frames/frame-diamond.png');

  // Verify 18 small (bronze, 1★), 18 medium (silver, 2★), 18 large (gold, 3★)
  for (const card of MACHINE_CARDS) {
    if (card.stars === 1) {
      assert.equal(card.sizeClass, 'small');
      assert.equal(card.rarity, 'bronze');
    } else if (card.stars === 2) {
      assert.equal(card.sizeClass, 'medium');
      assert.equal(card.rarity, 'silver');
    } else {
      assert.equal(card.stars, 3);
      assert.equal(card.sizeClass, 'large');
      assert.equal(card.rarity, 'gold');
    }
  }

  const cardCompSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  // Every one of the 9 domains has an explicit case in DomainPolarityIcon
  for (const domainKey of Object.keys(CARD_DOMAINS)) {
    assert.ok(
      cardCompSrc.includes(`case '${domainKey}':`),
      `CollectibleCard.jsx DomainPolarityIcon missing SVG case for domain "${domainKey}"`
    );
  }
  assert.match(cardCompSrc, /\/cards\/frames\/clamp-bronze\.png/);
  assert.match(cardCompSrc, /\/cards\/frames\/clamp-silver\.png/);
  assert.match(cardCompSrc, /\/cards\/frames\/clamp-gold\.png/);
  assert.match(cardCompSrc, /absolute inset-0 z-0 w-full h-full object-cover/);
  assert.match(cardCompSrc, /absolute inset-0 z-10 w-full h-full object-fill/);
  assert.match(cardCompSrc, /font-tech-card/);
  assert.match(cardCompSrc, /font-tech-num/);
  assert.match(cardCompSrc, /text-engraved/);
  assert.match(cardCompSrc, /text-\[5\.8cqw\]/);
  assert.match(cardCompSrc, /text-\[3\.2cqw\]/);
  assert.match(cardCompSrc, /bottom-\[11cqw\] right-\[3cqw\]/);
  assert.match(cardCompSrc, /grayscale brightness-75/);

  for (const clampFile of ['clamp-bronze.png', 'clamp-silver.png', 'clamp-gold.png']) {
    const fullPath = path.join(rootDir, 'public/cards/frames', clampFile);
    assert.ok(fs.existsSync(fullPath), `Missing clamp frame asset: ${clampFile}`);
    const stat = fs.statSync(fullPath);
    assert.ok(
      stat.size > 10 * 1024 && stat.size < 1500 * 1024,
      `${clampFile} should be optimized 2K RGBA PNG (< 1500 KB), got ${Math.round(stat.size / 1024)} KB`
    );
  }

  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.match(cssSrc, /\.font-tech-card\s*\{[\s\S]*?'Saira Condensed'/);
  assert.match(cssSrc, /\.font-tech-num\s*\{[\s\S]*?'Oxanium'/);
  assert.match(cssSrc, /\.text-engraved\s*\{[\s\S]*?#151921[\s\S]*?rgba\(255,\s*255,\s*255,\s*0\.44\)/);
  assert.match(cssSrc, /\.wf-count-pill\s*\{/);

  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.match(cardsViewSrc, /data-cards-unlocked-counter="true"[\s\S]{0,160}bg-\[#3A2E25\]/);
  assert.match(cardsViewSrc, /data-cards-unlocked-counter="true"[\s\S]{0,160}text-\[#FFF6E0\]/);
  const gridSection =
    cardsViewSrc.split('data-cards-grid="true"')[1]?.split('data-card-detail-modal="true"')[0] ||
    '';
  assert.ok(!gridSection.includes('RARITY_LABELS['), 'Grid must not show floating rarity captions below cards');
  const modalSection = cardsViewSrc.split('data-card-detail-modal="true"')[1] || '';
  assert.ok(modalSection.includes('RARITY_LABELS['), 'Detail modal should display rarity label');
});

test('69. 54-card size-class classification (small/medium/large), multi-count stacking, non-locking evaluation, legacy crew 1:1 locking & DB dedupe', () => {
  const mkReal = (id, category, brand = 'CAT', extra = {}) =>
    normalizeMachineRecord({
      id,
      category,
      brand,
      exactName: extra.exactName || `${brand} ${id}`,
      manuallyVerified: true,
      createdAt: extra.createdAt ?? 1000,
      ...extra,
    });

  // 1. Size-class classification by weight, metric units, keywords, explicit override, and stats
  assert.equal(
    classifyMachineSizeClass(mkReal('b-s', 'Bagre', 'Kubota', { weight: '3,5 t' }), 'bager'),
    'small'
  );
  assert.equal(
    classifyMachineSizeClass(mkReal('b-s2', 'Bagre', 'Bobcat', { weight: '2800 kg' }), 'bager'),
    'small'
  );
  assert.equal(
    classifyMachineSizeClass(mkReal('b-m', 'Bagre', 'CAT', { weight: '14 t' }), 'bager'),
    'medium'
  );
  assert.equal(
    classifyMachineSizeClass(mkReal('b-l', 'Bagre', 'Liebherr', { weight: '32 t' }), 'bager'),
    'large'
  );
  assert.equal(
    classifyMachineSizeClass(
      mkReal('b-kw', 'Bagre', 'JCB', { exactName: 'JCB 18Z-1 Minibager' }),
      'bager'
    ),
    'small'
  );
  assert.equal(
    classifyMachineSizeClass(
      mkReal('b-exp', 'Bagre', 'CAT', { sizeClass: 'large' }),
      'bager'
    ),
    'large'
  );
  assert.equal(
    classifyMachineSizeClass(
      mkReal('tr-s', 'Traktory', 'Kubota', {
        stats: [{ label: 'Výkon motora', value: '65 HP', stars: 1 }],
      }),
      'traktor'
    ),
    'small'
  );
  assert.equal(
    classifyMachineSizeClass(
      mkReal('tr-l', 'Traktory', 'John Deere', {
        stats: [{ label: 'Výkon motora', value: '310 HP', stars: 3 }],
      }),
      'traktor'
    ),
    'large'
  );
  assert.equal(
    classifyMachineSizeClass(
      mkReal('mix-l', 'Miešačky a betón', 'Liebherr', { capacityOrReach: '10 m³' }),
      'domiesavac'
    ),
    'large'
  );

  // 2. Multi-machine stacking on same card (count === 2 -> triggers 2× chip in CollectibleCard)
  const fleetMulti = [
    mkReal('b1', 'Bagre', 'CAT', { weight: '14 t', createdAt: 1001 }),
    mkReal('b2', 'Bagre', 'JCB', { weight: '18 t', createdAt: 1002 }),
    mkReal('b3', 'Bagre', 'Kubota', { weight: '2.5 t', createdAt: 1003 }),
    mkReal('toy1', 'Bagre', 'Bruder', { weight: '14 t', isToyOrModel: true }),
    mkReal('park1', 'Bagre', 'Volvo', { weight: '14 t', parkingReason: 'garage_full' }),
  ];
  const machineEval = evaluateMachineCards(fleetMulti);
  const bagerMed = machineEval.find((s) => s.card.id === 'bager_medium');
  const bagerSmall = machineEval.find((s) => s.card.id === 'bager_small');
  const bagerLarge = machineEval.find((s) => s.card.id === 'bager_large');
  assert.equal(bagerMed.unlocked, true);
  assert.equal(bagerMed.count, 2);
  assert.deepEqual(
    bagerMed.matchedMachines.map((m) => m.id).sort(),
    ['b1', 'b2']
  );
  assert.equal(bagerSmall.unlocked, true);
  assert.equal(bagerSmall.count, 1);
  assert.equal(bagerLarge.unlocked, false);
  assert.equal(bagerLarge.count, 0);

  // 3. Legacy crew pairing priority (gold -> silver), strict 1:1 locking, dissolution & DB dedupe stay intact
  const trioGarage = [
    mkReal('b1', 'Bagre', 'CAT', { createdAt: 1001 }),
    mkReal('n1', 'Nakladače', 'CAT', { createdAt: 1002 }),
    mkReal('s1', 'Sklápače', 'CAT', { createdAt: 1003 }),
  ];
  const expandedFleet = [
    ...trioGarage,
    mkReal('b2', 'Bagre', 'JCB', { createdAt: 1004 }),
    mkReal('s2', 'Sklápače', 'Tatra', { createdAt: 1005 }),
    mkReal('b3', 'Bagre', 'Volvo', { createdAt: 1006 }),
    mkReal('s3', 'Sklápače', 'MAN', { createdAt: 1007 }),
  ];
  const expandedCrews = autoPairFreeMachines(expandedFleet, []);
  assert.equal(expandedCrews.filter((c) => c.cardId === 'heavy_trio').length, 1);
  assert.equal(expandedCrews.filter((c) => c.cardId === 'excavation_duo').length, 1);
  const usedIds = expandedCrews.flatMap((c) => c.machineIds);
  assert.equal(new Set(usedIds).size, usedIds.length);

  const legacyDuplicateCrews = [
    {
      id: 'crew-excavation_duo-1',
      cardId: 'excavation_duo',
      machineIds: ['b1', 's1'],
      assignedBuildingId: null,
    },
    {
      id: 'crew-excavation_duo-2',
      cardId: 'vykopova-dvojka',
      machineIds: ['b2', 's2'],
      assignedBuildingId: null,
    },
  ];
  assert.equal(validateStrictCrews(legacyDuplicateCrews, expandedFleet).length, 1);
  assert.equal(normalizeProgressionState({ crews: legacyDuplicateCrews }).crews.length, 1);
  assert.equal(
    normalizeProgressionState({ crews: legacyDuplicateCrews }, expandedFleet).crews.length,
    1
  );

  const dupAssignRes = assignOrMoveMachineToCard(expandedCrews, expandedFleet, {
    cardId: 'excavation_duo',
    slotIndex: 0,
    machineId: 'b3',
  });
  assert.equal(dupAssignRes.ok, false);
  assert.equal(dupAssignRes.reason, 'card_already_active');

  const lockedInitial = autoPairFreeMachines([trioGarage[0], trioGarage[2]], []);
  assert.equal(lockedInitial.length, 1);
  assert.equal(lockedInitial[0].cardId, 'excavation_duo');

  const afterDelete = [trioGarage[2], trioGarage[1]];
  assert.deepEqual(validateStrictCrews(lockedInitial, afterDelete), []);
  const rePairedAfterDelete = autoPairFreeMachines(afterDelete, lockedInitial);
  assert.equal(rePairedAfterDelete.length, 1);
  assert.equal(rePairedAfterDelete[0].cardId, 'loading_crew');

  const buildingLocked = assignCrewToBuilding(
    lockedInitial,
    lockedInitial[0].id,
    'detske-ihrisko'
  );
  assert.equal(isCrewLockedOnBuilding(buildingLocked[0]), true);
  assert.equal(dissolveCrew(buildingLocked, buildingLocked[0].id).reason, 'locked_on_building');
  assert.equal(dissolveCrew(lockedInitial, lockedInitial[0].id).ok, true);

  // 4. CollectibleCard renders multi-count chip (count > 1) and api/identify.js remains untouched
  const cardCompSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  assert.match(cardCompSrc, /const showMultiCount = isUnlocked && count > 1/);
  assert.match(cardCompSrc, /data-card-count-chip="true"/);

  const identifySrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  assert.ok(!identifySrc.includes('firebase-admin'));
  assert.match(identifySrc, /thinkingLevel:\s*'low'/);
});

test('70. Admin/Dev Cards Studio: virtual:cards-manifest plugin, 54-card live disk sync, missing art/medallions & orphan detection, Antigravity prompt generator, JSON/MD export-import, and admin-only access', () => {
  const cardsRoot = path.join(rootDir, 'public/cards');
  const folders = ['art', 'trophies', 'buildings', 'frames', 'medallions'];
  const liveFiles = [];
  for (const folder of folders) {
    const dir = path.join(cardsRoot, folder);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const stat = fs.statSync(path.join(dir, entry.name));
      liveFiles.push({
        path: `/cards/${folder}/${entry.name}`,
        name: entry.name,
        folder,
        sizeBytes: stat.size,
      });
    }
  }

  // 1. All 19 machine archetypes + crew/trophy/building code items resolve default Flow & Nano Banana 3 prompts
  for (const spec of MACHINE_TYPE_SPECS) {
    const key = `first_${spec.archetypeKey}`;
    assert.ok(
      DEFAULT_STUDIO_PROMPTS[key]?.shortScene?.length > 15,
      `Missing default shortScene for ${key}`
    );
    assert.ok(
      DEFAULT_STUDIO_PROMPTS[key]?.fullPrompt?.length > 40,
      `Missing default fullPrompt for ${key}`
    );
  }
  for (const item of [...CREW_CARDS, ...TROPHY_CARDS, ...BUILDINGS]) {
    assert.ok(
      DEFAULT_STUDIO_PROMPTS[item.id]?.shortScene?.length > 15,
      `Missing default shortScene for ${item.id}`
    );
    assert.ok(
      DEFAULT_STUDIO_PROMPTS[item.id]?.fullPrompt?.length > 40,
      `Missing default fullPrompt for ${item.id}`
    );
  }

  // 2. buildStudioItems against live disk manifest + custom draft + prompt override
  const customDrafts = [
    {
      id: 'draft_mostna_cata',
      name: 'Mostná čata',
      draftKind: 'crew',
      rarity: 'gold',
      description: 'Žeriav a domiešavač stavajú most.',
      expectedArtPath: '/cards/art/bridge_crew.webp',
      slots: [
        {
          id: 'zeriav',
          label: 'Žeriav',
          subcategoryIds: ['sub-zeriavy-plosiny'],
          medallion: '/cards/medallions/zeriav.png',
        },
        {
          id: 'mostny_special',
          label: 'Mostný špeciál',
          subcategoryIds: ['sub-specialne-stroje'],
          medallion: '/cards/medallions/neexistujuci-medailon.png',
        },
      ],
    },
  ];
  const promptOverrides = {
    bager_small: {
      shortScene: 'Vlastná upravená scéna pre Malý bager.',
    },
  };

  const liveStudio = buildStudioItems({
    machineCards: MACHINE_CARDS,
    crewCards: CREW_CARDS,
    trophyCards: TROPHY_CARDS,
    buildings: BUILDINGS,
    categories: ALL_SUBCATEGORIES,
    fileManifest: { files: liveFiles },
    customDrafts,
    promptOverrides,
  });

  // 57 machine cards + 40 crews + 5 trophies + 9 buildings = 111 inCode + 1 custom draft = 112 total
  assert.equal(liveStudio.summary.totalInCode, 111);
  assert.equal(liveStudio.summary.totalDrafts, 1);
  assert.equal(liveStudio.items.length, 112);

  // All 57 machine cards are inCode and inherit archetype prompts; 54 existing cards have art & medallions on disk
  const studioMachines = liveStudio.items.filter((i) => i.kind === 'machine');
  assert.equal(studioMachines.length, 57);
  assert.equal(
    studioMachines.every(
      (m) => m.inCode && m.shortScene.length > 15 && m.fullPrompt.length > 40
    ),
    true,
    'All 57 machine cards must report V kóde + inherited prompts'
  );
  const stagedExistingMachines = studioMachines.filter(
    (m) => !m.id.startsWith('buldozer_')
  );
  assert.equal(stagedExistingMachines.length, 54);
  assert.equal(
    stagedExistingMachines.every(
      (m) => m.artExists && m.missingMedallions.length === 0
    ),
    true,
    'All 54 staged machine cards must report Obrázok OK + medallion OK'
  );
  assert.ok(liveStudio.summary.readyCount >= 54);

  const bagerSmallItem = liveStudio.items.find((i) => i.id === 'bager_small');
  assert.equal(bagerSmallItem.shortScene, 'Vlastná upravená scéna pre Malý bager.');
  assert.equal(bagerSmallItem.hasCustomPromptOverride, true);
  assert.ok(bagerSmallItem.artFileInfo.sizeBytes > 0);
  assert.equal(bagerSmallItem.stars, 1);
  assert.equal(bagerSmallItem.domain, 'earthworks');
  assert.equal(bagerSmallItem.setId, 'excavation_set');

  const draftItem = liveStudio.items.find((i) => i.id === 'draft_mostna_cata');
  assert.ok(draftItem);
  assert.equal(draftItem.inCode, false);
  assert.equal(draftItem.artExists, false);
  assert.deepEqual(draftItem.missingMedallions, [
    '/cards/medallions/neexistujuci-medailon.png',
  ]);

  // Unused rescue medallions are automatically flagged in orphanFiles
  const orphanPaths = liveStudio.orphanFiles.map((f) => f.path);
  assert.ok(orphanPaths.includes('/cards/medallions/hasici.png'));
  assert.ok(orphanPaths.includes('/cards/medallions/sanitka.png'));

  // 3. Synthetic missing art + missing medallion + synthetic orphan detection
  const syntheticManifest = liveFiles.filter(
    (f) =>
      f.path !== '/cards/art/bager_small.webp' &&
      f.path !== '/cards/art/first_bager.webp' &&
      f.path !== '/cards/medallions/bager.png'
  );
  syntheticManifest.push({
    path: '/cards/art/unused_test_card.webp',
    name: 'unused_test_card.webp',
    folder: 'art',
    sizeBytes: 123456,
  });

  const synthStudio = buildStudioItems({
    machineCards: MACHINE_CARDS,
    crewCards: CREW_CARDS,
    trophyCards: TROPHY_CARDS,
    buildings: BUILDINGS,
    categories: ALL_SUBCATEGORIES,
    fileManifest: { files: syntheticManifest },
  });
  const synthBager = synthStudio.items.find((i) => i.id === 'bager_small');
  assert.equal(synthBager.artExists, false);
  assert.deepEqual(synthBager.missingMedallions, ['/cards/medallions/bager.png']);
  assert.ok(
    synthStudio.orphanFiles.some((f) => f.path === '/cards/art/unused_test_card.webp')
  );

  // 4. generateAntigravityPrompt includes selected items, orphan files, and mandatory api/identify.js rules
  const draftPrompt = generateAntigravityPrompt([draftItem], 'add_drafts_to_code');
  assert.match(draftPrompt, /Mostná čata/);
  assert.match(draftPrompt, /draft_mostna_cata/);
  assert.match(draftPrompt, /api\/identify\.js/);
  assert.match(draftPrompt, /firebase-admin/);
  assert.match(draftPrompt, /thinkingLevel:\s*'low'/);

  const auditPrompt = generateAntigravityPrompt(
    [synthBager],
    'audit_missing_assets',
    { orphanFiles: synthStudio.orphanFiles }
  );
  assert.match(auditPrompt, /unused_test_card\.webp/);
  assert.match(auditPrompt, /bager\.png/);

  // 5. Storage + JSON export/import + Markdown export round-trip
  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v)),
  };
  writeCardsStudioStorage({ customDrafts, promptOverrides }, mockStorage);
  assert.ok(memMap.has(CARDS_STUDIO_STORAGE_KEY));
  const readBack = readCardsStudioStorage(mockStorage);
  assert.equal(readBack.customDrafts.length, 1);

  const exportedJson = exportStudioDataJson({ customDrafts, promptOverrides });
  const imported = parseStudioImportJson(exportedJson, ALL_SUBCATEGORIES);
  assert.equal(imported.ok, true);
  assert.equal(imported.data.customDrafts.length, 1);

  const exportedMd = exportStudioItemsMarkdown(liveStudio);
  assert.match(exportedMd, /# Štúdio kariet a promptov/);
  assert.match(exportedMd, /Bager/);
  assert.match(exportedMd, /hasici\.png/);

  // 6. Admin/Dev gating via isCardsStudioAvailable
  assert.equal(isCardsStudioAvailable({ user: null, env: { DEV: false } }), false);
  assert.equal(isCardsStudioAvailable({ user: { email: 'dieta@example.com' }, env: { DEV: false } }), false);
  assert.equal(isCardsStudioAvailable({ user: { email: 'ipistej@gmail.com' }, env: { DEV: false } }), true);
  assert.equal(isCardsStudioAvailable({ user: null, env: { DEV: true } }), true);
  assert.equal(
    isCardsStudioAvailable({
      user: { email: 'ipistej@gmail.com' },
      env: { DEV: true, VITE_ENABLE_CARDS_STUDIO: 'false' },
    }),
    false
  );

  // 7. Verify vite.config.js virtual:cards-manifest plugin & UI wiring
  const viteCfgSrc = fs.readFileSync(path.join(rootDir, 'vite.config.js'), 'utf8');
  assert.match(viteCfgSrc, /virtual:cards-manifest/);
  assert.match(viteCfgSrc, /node:fs/);
  assert.ok(!viteCfgSrc.includes('import.meta.glob'));

  const studioViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsStudioView.jsx'),
    'utf8'
  );
  assert.match(studioViewSrc, /from 'virtual:cards-manifest'/);
  assert.match(studioViewSrc, /MACHINE_CARDS/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /screen === 'cards-studio' && cardsStudioAvailable/);
  assert.match(appSrc, /<CardsStudioView/);
});

test('71. Card detail Bento showcase: all 57 MACHINE_CARDS have howItHelps, 3 capabilities, storyIcon & 3 capabilityIcons backed by CardCapabilityIcons.jsx, and CardsView renders educational block + caught machines list', () => {
  assert.equal(MACHINE_CARDS.length, 57);

  // Extract all icon keys defined in src/components/CardCapabilityIcons.jsx
  const iconsCompSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardCapabilityIcons.jsx'),
    'utf8'
  );
  const definedIconKeys = new Set();
  for (const match of iconsCompSrc.matchAll(
    /^\s*(?:'([a-z0-9-]+)'|([a-z0-9]+)):\s*\(\)\s*=>/gm
  )) {
    definedIconKeys.add(match[1] || match[2]);
  }
  assert.ok(definedIconKeys.has('unlock'), 'CardCapabilityIcons.jsx must define unlock icon');

  for (const card of MACHINE_CARDS) {
    assert.ok(['bronze', 'silver', 'gold'].includes(card.tier), `${card.id} tier must be bronze/silver/gold`);
    assert.equal(card.rarity, card.tier, `${card.id} rarity must match tier`);
    assert.equal(typeof card.howItHelps, 'string', `${card.id} must have string howItHelps`);
    assert.ok(card.howItHelps.trim().length > 20, `${card.id} must have non-empty howItHelps`);
    assert.ok(Array.isArray(card.capabilities) && card.capabilities.length === 3, `${card.id} must have 3 capabilities`);

    const uniqueCaps = new Set();
    for (const cap of card.capabilities) {
      assert.equal(typeof cap, 'string', `${card.id} capability must be string`);
      assert.ok(cap.trim().length > 10, `${card.id} capability must be non-empty`);
      uniqueCaps.add(cap.trim());
    }
    assert.equal(uniqueCaps.size, 3, `${card.id} capabilities must be distinct`);

    assert.ok(
      typeof card.storyIcon === 'string' && definedIconKeys.has(card.storyIcon),
      `${card.id} storyIcon "${card.storyIcon}" must exist in CardCapabilityIcons.jsx`
    );
    assert.ok(
      Array.isArray(card.capabilityIcons) && card.capabilityIcons.length === 3,
      `${card.id} must have 3 capabilityIcons`
    );
    for (const iconKey of card.capabilityIcons) {
      assert.ok(
        definedIconKeys.has(iconKey),
        `${card.id} capabilityIcon "${iconKey}" must exist in CardCapabilityIcons.jsx`
      );
    }
  }

  // Spot-check verbatim texts & icon mappings across small/medium/large
  const bagerCard = MACHINE_CARDS.find((c) => c.id === 'bager_medium');
  assert.ok(bagerCard.howItHelps.includes('prvým pomocníkom pri každom výkope'));
  assert.ok(bagerCard.capabilities[1].includes('360°'));
  assert.equal(bagerCard.storyIcon, 'hardhat');
  assert.deepEqual([...bagerCard.capabilityIcons], ['bucket-dig', 'rotate-360', 'breaker-tool']);

  const ratrakCard = MACHINE_CARDS.find((c) => c.id === 'ratrak_large');
  assert.ok(ratrakCard.capabilities[2].includes('„menčester“'));
  assert.equal(ratrakCard.storyIcon, 'snowflake');
  assert.deepEqual([...ratrakCard.capabilityIcons], ['steep-tracks', 'snow-blade', 'corduroy-lines']);

  const zvozCard = MACHINE_CARDS.find((c) => c.id === 'zvoz_dreva_small');
  assert.ok(zvozCard.capabilities[1].includes('klanicami v tvare U'));
  assert.equal(zvozCard.storyIcon, 'pine-tree');
  assert.deepEqual([...zvozCard.capabilityIcons], ['crane-arm', 'u-stakes', 'forest-bridge']);

  // Verify CardsView.jsx renders 3-part Bento modal with educational block + caught machines + Warframe set badge
  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.match(cardsViewSrc, /import CardDetailIcon from '\.\/CardCapabilityIcons\.jsx'/);
  assert.match(cardsViewSrc, /data-card-status-pill="true"/);
  assert.match(cardsViewSrc, /data-card-set-pill="true"/);
  assert.match(cardsViewSrc, /data-card-detail-podium="true"/);
  assert.match(cardsViewSrc, /card-podium-tilt/);
  assert.match(cardsViewSrc, /V garáži:\s*\$\{matchedGarageCount\}×/);
  assert.match(cardsViewSrc, /Zatiaľ 0×/);
  assert.match(cardsViewSrc, /Ako pomáha a čo dokáže/);
  assert.match(cardsViewSrc, /bronze-story-card/);
  assert.match(cardsViewSrc, /selectedItem\.card\.storyIcon/);
  assert.match(cardsViewSrc, /selectedItem\.card\.howItHelps/);
  assert.match(cardsViewSrc, /Čo dokáže/);
  assert.match(cardsViewSrc, /bronze-cap-card-\$\{colorIdx\}/);
  assert.match(cardsViewSrc, /selectedItem\.card\.capabilityIcons/);
  assert.match(cardsViewSrc, /data-caught-machines-section="true"/);
  assert.match(cardsViewSrc, /Ulovené stroje v garáži/);
  assert.match(cardsViewSrc, /bento-modal-close-pill/);
  assert.match(cardsViewSrc, /max-h-\[92dvh\]/);
  assert.match(cardsViewSrc, /data-card-modal-header="true"[\s\S]{0,120}shrink-0/);
  assert.match(cardsViewSrc, /data-card-modal-body="true"[\s\S]{0,140}flex-1 min-h-0 overflow-y-auto/);
  assert.match(cardsViewSrc, /data-card-modal-footer="true"[\s\S]{0,120}shrink-0/);
  assert.match(cardsViewSrc, /data-card-podium-bg="true"[\s\S]{0,140}absolute inset-0 overflow-hidden/);
  assert.match(cardsViewSrc, /data-card-detail-frame-wrap="true"[\s\S]{0,140}aspect-\[2\/3\]/);
  const podiumLineMatch = cardsViewSrc.match(/data-card-detail-podium="true"[\s\S]{0,120}>/);
  assert.ok(podiumLineMatch, 'CardsView.jsx must render data-card-detail-podium');
  assert.ok(
    !podiumLineMatch[0].includes('overflow-hidden'),
    'Podium wrapper around CollectibleCard must NOT have overflow-hidden'
  );
});

test('72. Card Detail Podium (no secondary Fullscreen Lightbox or zoom button) & Warframe Mod shell integrity: complete 3-layer card with 3D tilt, cursor-default, rectangular rounded-2xl shell (no cqw/oval border-radius), and proportional inner cqw scaling', () => {
  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  const collectibleCardSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');

  // 1. Detail modal podium displays non-clickable full 3-layer card (cursor-default) without zoom button
  assert.match(cardsViewSrc, /data-card-detail-frame-wrap="true"[\s\S]{0,160}cursor-default/);
  assert.doesNotMatch(cardsViewSrc, /aria-label="Zobraziť kartu na celé okno"/);
  assert.doesNotMatch(cardsViewSrc, /data-open-card-fullscreen/);
  assert.doesNotMatch(cardsViewSrc, /cursor-zoom-in/);
  assert.doesNotMatch(cardsViewSrc, /data-podium-zoom-hint/);

  // 2. Secondary Fullscreen Card Lightbox is completely removed from CardsView
  assert.doesNotMatch(cardsViewSrc, /createPortal/);
  assert.doesNotMatch(cardsViewSrc, /data-card-fullscreen-lightbox/);
  assert.doesNotMatch(cardsViewSrc, /data-card-fullscreen-close/);
  assert.doesNotMatch(cardsViewSrc, /data-card-fullscreen-card/);
  assert.doesNotMatch(cardsViewSrc, /cursor-zoom-out/);
  assert.doesNotMatch(cardsViewSrc, /isCardFullscreen/);

  // 3. Card shell MUST stay rectangular rounded-2xl (NEVER cqw or rounded-full on shell) while inner bar elements scale with cqw
  const shellRuleMatch = cssSrc.match(/\.collectible-card-shell\s*\{[\s\S]*?\}/);
  assert.ok(shellRuleMatch, '.collectible-card-shell rule must exist');
  assert.ok(
    !/border-radius:\s*[^;]*cqw/i.test(shellRuleMatch[0]),
    '.collectible-card-shell must NEVER set border-radius in cqw (cqw on query container itself resolves to viewport vw and turns cards oval!)'
  );
  assert.match(collectibleCardSrc, /collectible-card-shell[^`]*rounded-2xl/);
  assert.ok(
    !/collectible-card-shell[^`]*rounded-full/.test(collectibleCardSrc),
    'CollectibleCard shell must never use rounded-full'
  );
  assert.match(collectibleCardSrc, /text-\[5\.8cqw\]/);
  assert.match(collectibleCardSrc, /text-\[3\.2cqw\]/);
  assert.match(collectibleCardSrc, /bottom-\[11cqw\] right-\[3cqw\]/);
  assert.match(collectibleCardSrc, /data-card-clamp-frame="true"/);
  assert.match(cssSrc, /\.wf-count-pill\s*\{[\s\S]*?cqw/);
});

test('73. Manual sizeTierOverride in MachineDetailModal/db.js and 5-free-cards + Vault paywall mode (FREE_MACHINE_CARDS_LIMIT = 5, fullAlbumUnlocked)', async () => {
  // 1. Manual sizeTierOverride takes precedence over measured weight/keywords and persists via updateMachineMetadata
  const legacyExcavator = normalizeMachineRecord({
    id: 'm-legacy-bager',
    category: 'Bagre',
    brand: 'JCB',
    exactName: 'JCB Rýpadlo',
    weight: '14 t', // automatic -> medium (2★)
    manuallyVerified: true,
    createdAt: 1000,
  });
  assert.equal(classifyMachineSizeClass(legacyExcavator, 'bager'), 'medium');
  const autoInfo = getMachineSizeTierInfo(legacyExcavator);
  assert.equal(autoInfo.sizeTier, 'medium');
  assert.equal(autoInfo.override, null);
  assert.equal(autoInfo.shortLabel, '2★ Stredný');

  let savedLocal = null;
  let patchedFirestore = null;
  const updateRes = await updateMachineMetadata(
    legacyExcavator.id,
    { sizeTierOverride: 'large' },
    'uid-tier-test',
    {
      existingMachine: legacyExcavator,
      localPutFn: async (rec) => {
        savedLocal = rec;
      },
      updateDocFn: async (_id, patch) => {
        patchedFirestore = patch;
      },
    }
  );
  assert.equal(updateRes.machine.sizeTierOverride, 'large');
  assert.equal(savedLocal.sizeTierOverride, 'large');
  assert.equal(patchedFirestore.sizeTierOverride, 'large');
  assert.equal(classifyMachineSizeClass(updateRes.machine, 'bager'), 'large');
  const overrideInfo = getMachineSizeTierInfo(updateRes.machine);
  assert.equal(overrideInfo.sizeTier, 'large');
  assert.equal(overrideInfo.override, 'large');
  assert.equal(overrideInfo.shortLabel, '3★ Veľký');
  assert.equal(overrideInfo.cardId, 'bager_large');

  // Toys return null from getMachineSizeTierInfo
  assert.equal(
    getMachineSizeTierInfo(
      normalizeMachineRecord({ id: 'm-toy', category: 'Bagre', isToyOrModel: true })
    ),
    null
  );

  // 2. FREE_MACHINE_CARDS_LIMIT = 5 & fullAlbumUnlocked localStorage toggle
  assert.equal(FREE_MACHINE_CARDS_LIMIT, 5);
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  assert.equal(readFullAlbumUnlocked(mockStorage), false);
  writeFullAlbumUnlocked(true, mockStorage);
  assert.equal(readFullAlbumUnlocked(mockStorage), true);
  writeFullAlbumUnlocked(false, mockStorage);
  assert.equal(readFullAlbumUnlocked(mockStorage), false);

  // 3. 7 distinct earned cards with fullAlbumUnlocked: false -> first 5 unlocked free, 6th & 7th lockedByPaywall: true
  const mkVerified = (id, category, weight, createdAt) =>
    normalizeMachineRecord({
      id,
      category,
      brand: 'CAT',
      exactName: `CAT ${id}`,
      weight,
      manuallyVerified: true,
      createdAt,
    });
  const sevenMachines = [
    mkVerified('m1', 'Bagre', '3 t', 1001),       // bager_small (1st -> free)
    mkVerified('m2', 'Bagre', '14 t', 1002),      // bager_medium (2nd -> free)
    mkVerified('m3', 'Bagre', '32 t', 1003),      // bager_large (3rd -> free)
    mkVerified('m4', 'Sklápače', '8 t', 1004),    // sklapac_small (4th -> free)
    mkVerified('m5', 'Sklápače', '34 t', 1005),   // sklapac_large (5th -> free)
    mkVerified('m6', 'Nakladače', '12 t', 1006),  // nakladac_medium (6th -> VAULT)
    mkVerified('m7', 'Traktory', '120 HP', 1007), // traktor_medium (7th -> VAULT)
  ];

  const limitedSummary = summarizeAllCardsForGarage(sevenMachines, [], [], {
    autoPair: false,
    fullAlbumUnlocked: false,
  });
  assert.equal(limitedSummary.unlockedTotalCount, 5);
  assert.equal(limitedSummary.earnedTotalCount, 7);
  assert.equal(limitedSummary.vaultLockedCount, 2);

  const vaultCardIds = limitedSummary.machineSummaries
    .filter((s) => s.lockedByPaywall)
    .map((s) => s.card.id)
    .sort();
  assert.deepEqual(vaultCardIds, ['nakladac_medium', 'traktor_medium']);

  const freeCardIds = limitedSummary.machineSummaries
    .filter((s) => s.unlocked)
    .map((s) => s.card.id)
    .sort();
  assert.deepEqual(freeCardIds, [
    'bager_large',
    'bager_medium',
    'bager_small',
    'sklapac_large',
    'sklapac_small',
  ]);

  // With fullAlbumUnlocked: true -> all 7 earned cards are unlocked with 0 in vault
  const fullSummary = summarizeAllCardsForGarage(sevenMachines, [], [], {
    autoPair: false,
    fullAlbumUnlocked: true,
  });
  assert.equal(fullSummary.unlockedTotalCount, 7);
  assert.equal(fullSummary.vaultLockedCount, 0);
  assert.equal(
    fullSummary.machineSummaries.every((s) => s.lockedByPaywall === false),
    true
  );

  // 4. UI wiring checks for MachineDetailModal, SettingsModal, CardsView, and CollectibleCard
  const detailSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/MachineDetailModal.jsx'),
    'utf8'
  );
  assert.match(detailSrc, /data-machine-size-tier-badge="true"/);
  assert.match(detailSrc, /data-size-tier-switcher="true"/);
  assert.match(detailSrc, /sizeTierOverride:\s*nextTier/);

  const settingsSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/SettingsModal.jsx'),
    'utf8'
  );
  assert.match(settingsSrc, /id="toggle-full-album-unlocked"/);
  assert.match(settingsSrc, /5 ZADARMO \+ TREZOR/);

  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.match(cardsViewSrc, /data-cards-vault-banner="true"/);
  assert.match(cardsViewSrc, /data-card-vault-modal="true"/);
  assert.match(cardsViewSrc, /Čaká v trezore/);
});

test('74. Production 54-card system: classifyMachineSizeTier + sizeTierOverride Firestore sync, 5-free-cards limit + fullAlbumUnlocked Firestore sync, Warframe Set Bonuses (1★+2★+3★ trios & domains), and 3D metallic sheen shader', async () => {
  // 1. classifyMachineSizeTier prioritizes sizeTierOverride ('small' | 'medium' | 'large' | null)
  assert.equal(classifyMachineSizeTier, classifyMachineSizeClass);
  const autoSmallExcavator = normalizeMachineRecord({
    id: 'm-bager-override',
    category: 'Bagre',
    brand: 'Kubota',
    exactName: 'Kubota U27',
    weight: '2.7 t',
    manuallyVerified: true,
    createdAt: 1000,
  });
  assert.equal(classifyMachineSizeTier(autoSmallExcavator, 'bager'), 'small');

  const forcedLarge = { ...autoSmallExcavator, sizeTierOverride: 'large' };
  assert.equal(classifyMachineSizeTier(forcedLarge, 'bager'), 'large');
  const firestoreDocLarge = prepareMachineForFirestore(forcedLarge, 'uid-sync-1');
  assert.equal(firestoreDocLarge.sizeTierOverride, 'large');

  // Resetting sizeTierOverride back to null restores automatic classification and patches Firestore with null
  let resetPatch = null;
  const resetRes = await updateMachineMetadata(
    forcedLarge.id,
    { sizeTierOverride: null },
    'uid-sync-1',
    {
      existingMachine: forcedLarge,
      localPutFn: async () => {},
      updateDocFn: async (_id, patch) => {
        resetPatch = patch;
      },
    }
  );
  assert.equal(resetPatch.sizeTierOverride, null);
  assert.equal(resetRes.machine.sizeTierOverride, null);
  assert.equal(classifyMachineSizeTier(resetRes.machine, 'bager'), 'small');

  // 2. fullAlbumUnlocked Firestore synchronization + localStorage cache
  assert.equal(FREE_MACHINE_CARDS_LIMIT, 5);
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  assert.equal(hasStoredFullAlbumUnlocked(mockStorage), false);
  assert.equal(readFullAlbumUnlocked(mockStorage), false);
  writeFullAlbumUnlocked(true, mockStorage);
  assert.equal(hasStoredFullAlbumUnlocked(mockStorage), true);
  assert.equal(readFullAlbumUnlocked(mockStorage), true);

  let savedProfilePayload = null;
  const saveAlbumRes = await saveUserFullAlbumUnlocked('uid-sync-1', true, {
    setDocFn: async (_uid, payload, opts) => {
      savedProfilePayload = { payload, opts };
    },
  });
  assert.equal(saveAlbumRes.saved, true);
  assert.equal(saveAlbumRes.fullAlbumUnlocked, true);
  assert.equal(savedProfilePayload.payload.fullAlbumUnlocked, true);
  assert.equal(savedProfilePayload.payload.settings.fullAlbumUnlocked, true);
  assert.deepEqual(savedProfilePayload.opts, { merge: true });

  const loadedTrue = await loadUserProfile('uid-sync-1', {
    getDocFn: async () => ({
      nickname: 'Jakubko',
      fullAlbumUnlocked: true,
    }),
  });
  assert.equal(loadedTrue.nickname, 'Jakubko');
  assert.equal(loadedTrue.fullAlbumUnlocked, true);

  const loadedNestedFalse = await loadUserProfile('uid-sync-1', {
    getDocFn: async () => ({
      nickname: 'Kubko',
      settings: { fullAlbumUnlocked: false },
    }),
  });
  assert.equal(loadedNestedFalse.fullAlbumUnlocked, false);

  const loadedUnset = await loadUserProfile('uid-sync-1', {
    getDocFn: async () => ({ nickname: 'Riško' }),
  });
  assert.equal(loadedUnset.fullAlbumUnlocked, null);

  // 3. Warframe Set Bonuses: 1★+2★+3★ machine trios & full working domains + 5-free-cards vault gating
  const mkVerified = (id, category, extra = {}) =>
    normalizeMachineRecord({
      id,
      category,
      brand: extra.brand || 'CAT',
      exactName: extra.exactName || `CAT ${id}`,
      manuallyVerified: true,
      createdAt: extra.createdAt ?? 1000,
      ...extra,
    });

  // 3 domiešavače (1★, 2★, 3★) complete BOTH the 'domiesavac' trio AND the entire 'concrete' domain (3/3 cards)
  // Plus 3 bagre (1★, 2★, 3★) -> 6 earned cards total!
  const sixSetMachines = [
    mkVerified('d1', 'Miešačky a betón', { capacityOrReach: '4 m3', createdAt: 1001 }),  // domiesavac_small (1st -> free)
    mkVerified('d2', 'Miešačky a betón', { capacityOrReach: '8 m3', createdAt: 1002 }),  // domiesavac_medium (2nd -> free)
    mkVerified('d3', 'Miešačky a betón', { capacityOrReach: '12 m3', createdAt: 1003 }), // domiesavac_large (3rd -> free)
    mkVerified('b1', 'Bagre', { weight: '3 t', createdAt: 1004 }),                        // bager_small (4th -> free)
    mkVerified('b2', 'Bagre', { weight: '14 t', createdAt: 1005 }),                       // bager_medium (5th -> free)
    mkVerified('b3', 'Bagre', { weight: '32 t', createdAt: 1006 }),                       // bager_large (6th -> VAULT when fullAlbumUnlocked: false)
  ];

  // With fullAlbumUnlocked: false -> bager_large is in Vault (6th card), so only domiesavac trio + concrete domain unlock
  const vaultLimited = summarizeAllCardsForGarage(sixSetMachines, [], [], {
    autoPair: false,
    fullAlbumUnlocked: false,
  });
  assert.equal(vaultLimited.unlockedTotalCount, 5);
  assert.equal(vaultLimited.vaultLockedCount, 1);
  assert.equal(vaultLimited.setBonuses.totalTriosCount, 19);
  assert.equal(vaultLimited.setBonuses.totalDomainsCount, 9);
  assert.equal(vaultLimited.setBonuses.totalBonusesCount, 28);
  assert.equal(vaultLimited.setBonuses.unlockedTriosCount, 1);
  assert.equal(vaultLimited.setBonuses.unlockedDomainsCount, 1);
  assert.equal(vaultLimited.setBonuses.unlockedBonusesCount, 2);

  const domTrioLimited = vaultLimited.setBonuses.machineTrios.find((b) => b.archetypeKey === 'domiesavac');
  assert.equal(domTrioLimited.unlocked, true);
  assert.equal(domTrioLimited.unlockedCount, 3);
  const bagerTrioLimited = vaultLimited.setBonuses.machineTrios.find((b) => b.archetypeKey === 'bager');
  assert.equal(bagerTrioLimited.unlocked, false);
  assert.equal(bagerTrioLimited.unlockedCount, 2);
  assert.equal(bagerTrioLimited.earnedCount, 3);
  const concreteDomainLimited = vaultLimited.setBonuses.domainSets.find((d) => d.domain === 'concrete');
  assert.equal(concreteDomainLimited.unlocked, true);
  assert.equal(concreteDomainLimited.unlockedCount, 3);
  assert.equal(concreteDomainLimited.totalCount, 3);

  // With fullAlbumUnlocked: true -> bager_large unlocks -> domiesavac, bager, nakladac, and buldozer trios unlock!
  // Adding 3 nakladače + 3 buldozéry (earthworks domain = bager 3 + nakladac 3 + buldozer 3 = 9 cards) unlocks the earthworks domain too!
  const twelveMachines = [
    ...sixSetMachines,
    mkVerified('n1', 'Nakladače', { sizeTierOverride: 'small', createdAt: 1007 }),
    mkVerified('n2', 'Nakladače', { sizeTierOverride: 'medium', createdAt: 1008 }),
    mkVerified('n3', 'Nakladače', { sizeTierOverride: 'large', createdAt: 1009 }),
    mkVerified('bz1', 'Buldozéry', { weight: '9 t', createdAt: 1010 }),
    mkVerified('bz2', 'Buldozéry', { weight: '21 t', createdAt: 1011 }),
    mkVerified('bz3', 'Buldozéry', { weight: '48 t', createdAt: 1012 }),
  ];
  const fullSetSummary = summarizeAllCardsForGarage(twelveMachines, [], [], {
    autoPair: false,
    fullAlbumUnlocked: true,
  });
  const directBonuses = evaluateSetBonuses(fullSetSummary.machineSummaries);
  assert.equal(directBonuses.unlockedTriosCount, 4);
  assert.equal(directBonuses.unlockedDomainsCount, 2);
  assert.equal(directBonuses.unlockedBonusesCount, 6);
  const earthworksDomain = directBonuses.domainSets.find((d) => d.domain === 'earthworks');
  assert.equal(earthworksDomain.totalCount, 9);
  assert.equal(earthworksDomain.unlockedCount, 9);
  assert.equal(earthworksDomain.unlocked, true);

  // 4. Verify 3D metallic sheen shader, latin-ext Google Fonts, CardsView Set Bonuses UI, and App.jsx Firestore sync wiring
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(htmlSrc, /Saira\+Condensed:wght@600;700/);
  assert.match(htmlSrc, /Oxanium:wght@600;700/);
  assert.match(htmlSrc, /latin-ext/);

  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.match(cssSrc, /\.card-metallic-sheen\s*\{/);
  assert.match(cssSrc, /--pointer-x/);
  assert.match(cssSrc, /--pointer-y/);
  assert.match(cssSrc, /perspective\(900px\)\s*rotateX\(/);
  assert.match(cssSrc, /\.text-engraved\s*\{[\s\S]*?rgba\(255,\s*255,\s*255,\s*0\.44\)/);

  const collectibleSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  assert.match(collectibleSrc, /card-metallic-sheen/);
  assert.match(collectibleSrc, /--pointer-x/);
  assert.match(collectibleSrc, /--pointer-y/);
  assert.match(collectibleSrc, /data-card-tilt-enabled/);

  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.match(cardsViewSrc, /data-cards-set-bonuses="true"/);
  assert.match(cardsViewSrc, /Súpravy strojov \(Set Bonusy\)/);
  assert.match(cardsViewSrc, /data-set-bonuses-trios="true"/);
  assert.match(cardsViewSrc, /data-set-bonuses-domains="true"/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /saveUserFullAlbumUnlocked/);
  assert.match(appSrc, /profile\?\.fullAlbumUnlocked/);
});

test('CollectibleCard always renders complete 3-layer metallic card and CardsView detail omits fullscreen lightbox and zoom button', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');

  const viteServer = await createServer({
    root: rootDir,
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });

  try {
    const { default: CollectibleCard } = await viteServer.ssrLoadModule(
      '/src/components/CollectibleCard.jsx'
    );

    const sampleCards = [
      {
        id: 'bager_small',
        categoryId: 'bager',
        sizeTier: 'small',
        categoryTitle: 'Bager',
        specBadge: 'Do 5 t • Mini rýpadlo',
        rarity: 'bronze',
        stars: 1,
        domain: 'earthworks',
        emoji: '🚜',
        expectedFrame: '/cards/frames/clamp-bronze.png',
      },
      {
        id: 'bager_medium',
        categoryId: 'bager',
        sizeTier: 'medium',
        categoryTitle: 'Bager',
        specBadge: '5–25 t • Stredný bager',
        rarity: 'silver',
        stars: 2,
        domain: 'earthworks',
        emoji: '🚜',
        expectedFrame: '/cards/frames/clamp-silver.png',
      },
      {
        id: 'bager_large',
        categoryId: 'bager',
        sizeTier: 'large',
        categoryTitle: 'Bager',
        specBadge: '25+ t • Ťažký pásový',
        rarity: 'gold',
        stars: 3,
        domain: 'earthworks',
        emoji: '🚜',
        expectedFrame: '/cards/frames/clamp-gold.png',
      },
    ];

    // 1. Unlocked cards across bronze/silver/gold always render full 3-layer metallic card + 3D tilt
    for (const sampleCard of sampleCards) {
      const html = renderToStaticMarkup(
        React.createElement(CollectibleCard, {
          card: sampleCard,
          count: 5,
          interactive: false,
          enableTilt: true,
        })
      );
      assert.doesNotMatch(html, /data-card-frameless/);
      assert.match(html, /collectible-card-shell/);
      assert.match(html, /aspect-\[2\/3\]/);
      assert.match(html, /data-card-clamp-frame="true"/);
      assert.match(
        html,
        new RegExp(sampleCard.expectedFrame.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      );
      assert.match(html, /data-card-metallic-sheen="true"/);
      assert.match(html, /data-card-top-bar="true"/);
      assert.match(html, /data-card-bottom-bar="true"/);
      assert.match(html, /data-card-tilt-enabled="true"/);
      assert.match(html, /data-card-count-chip="true"/);
      assert.match(html, /5×/);
      assert.match(html, new RegExp(sampleCard.categoryTitle));
    }

    // 2. Locked & vault-locked cards preserve 3-layer metallic clamp frame with grayscale filter
    const lockedHtml = renderToStaticMarkup(
      React.createElement(CollectibleCard, {
        card: sampleCards[2],
        count: 0,
        interactive: false,
      })
    );
    assert.match(lockedHtml, /grayscale brightness-75/);
    assert.match(lockedHtml, /data-card-clamp-frame="true"/);
    assert.match(lockedHtml, /\/cards\/frames\/clamp-gold\.png/);
    assert.doesNotMatch(lockedHtml, /data-card-metallic-sheen/);
    assert.doesNotMatch(lockedHtml, /data-card-locked-overlay/);

    const vaultHtml = renderToStaticMarkup(
      React.createElement(CollectibleCard, {
        card: sampleCards[2],
        count: 2,
        lockedByPaywall: true,
        interactive: false,
      })
    );
    assert.match(vaultHtml, /grayscale brightness-75/);
    assert.match(vaultHtml, /data-card-clamp-frame="true"/);
    assert.match(vaultHtml, /data-card-vault-badge="true"/);
    assert.doesNotMatch(vaultHtml, /data-card-count-chip/);
  } finally {
    await viteServer.close();
  }

  // 3. CardsView renders full CollectibleCard in detail modal with 3D tilt, cursor-default, and no zoom/lightbox
  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );
  assert.doesNotMatch(cardsViewSrc, /frameless/);
  assert.doesNotMatch(cardsViewSrc, /isCardFullscreen/);
  assert.doesNotMatch(cardsViewSrc, /data-card-fullscreen-lightbox/);
  assert.doesNotMatch(cardsViewSrc, /data-open-card-fullscreen/);
  assert.doesNotMatch(cardsViewSrc, /data-podium-zoom-hint/);
  assert.doesNotMatch(cardsViewSrc, /ZoomInIcon/);
  assert.match(
    cardsViewSrc,
    /data-card-detail-frame-wrap="true"[\s\S]*?cursor-default[\s\S]*?<CollectibleCard[\s\S]*?interactive=\{false\}[\s\S]*?enableTilt=\{true\}/
  );

  const collectibleCardSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  assert.doesNotMatch(collectibleCardSrc, /frameless/i);
});

test('76. Buldozér (buldozer) expansion: 19 categories / 57 cards, all 3 size variants with technical specs & Slovak copy, Set Bonuses, asset pipeline, dynamic UI counts, and AI disambiguation preserving REST/jose & low thinkingLevel', () => {
  // 1. Exact 19 categories × 3 size classes = 57 cards
  assert.equal(MACHINE_TYPE_SPECS.length, 19);
  assert.equal(MACHINE_CARDS.length, 57);
  assert.equal(ALL_CARDS.length, 57);

  // 2. Buldozér spec & placement in earthworks / excavation_set next to bager and nakladac
  const buldozerSpec = MACHINE_TYPE_SPECS.find((s) => s.archetypeKey === 'buldozer');
  assert.ok(buldozerSpec, 'MACHINE_TYPE_SPECS must contain buldozer');
  assert.equal(buldozerSpec.categoryTitle, 'Buldozér');
  assert.equal(buldozerSpec.domain, 'earthworks');
  assert.equal(buldozerSpec.setId, 'excavation_set');
  assert.ok(buldozerSpec.howItHelps.length > 40);
  assert.equal(buldozerSpec.capabilities.length, 3);

  const nakladacIdx = MACHINE_TYPE_SPECS.findIndex((s) => s.archetypeKey === 'nakladac');
  const buldozerIdx = MACHINE_TYPE_SPECS.findIndex((s) => s.archetypeKey === 'buldozer');
  assert.equal(buldozerIdx, nakladacIdx + 1, 'buldozer must sit right next to nakladac in earthworks');

  // 3. All 3 size variants (small=1★ bronze, medium=2★ silver, large=3★ gold) + art mapping + realistic specs
  const expectedTiers = [
    { id: 'buldozer_small', sizeClass: 'small', stars: 1, rarity: 'bronze', art: '/cards/art/buldozer_small.webp' },
    { id: 'buldozer_medium', sizeClass: 'medium', stars: 2, rarity: 'silver', art: '/cards/art/buldozer_medium.webp' },
    { id: 'buldozer_large', sizeClass: 'large', stars: 3, rarity: 'gold', art: '/cards/art/buldozer_large.webp' },
  ];
  for (const exp of expectedTiers) {
    const card = MACHINE_CARDS.find((c) => c.id === exp.id);
    assert.ok(card, `Missing card ${exp.id}`);
    assert.equal(card.categoryId, 'buldozer');
    assert.equal(card.categoryTitle, 'Buldozér');
    assert.equal(card.sizeClass, exp.sizeClass);
    assert.equal(card.stars, exp.stars);
    assert.equal(card.rarity, exp.rarity);
    assert.equal(card.art, exp.art);
    assert.equal(card.primaryArt, exp.art);
    assert.equal(card.fallbackArt, undefined);
    assert.ok(typeof card.specBadge === 'string' && card.specBadge.length > 6);
    assert.ok(typeof card.power === 'string' && card.power.length > 3);
    assert.ok(typeof card.bladeType === 'string' && card.bladeType.length > 6);
    assert.ok(typeof card.description === 'string' && card.description.length > 30);
    assert.ok(typeof card.howItHelps === 'string' && card.howItHelps.length > 30);
    assert.equal(card.capabilities.length, 3);
    assert.equal(card.domain, 'earthworks');
    assert.equal(card.setId, 'excavation_set');
    assert.deepEqual([...card.slots[0].subcategoryIds], ['sub-buldozery']);
  }

  // 4. Size-tier classification & Set Bonus evaluation for Buldozér
  const smallDozer = normalizeMachineRecord({
    id: 'm-bz-s',
    category: 'Buldozéry',
    brand: 'CAT',
    exactName: 'CAT D3',
    weight: '9,5 t',
    manuallyVerified: true,
    createdAt: 2001,
  });
  const medDozer = normalizeMachineRecord({
    id: 'm-bz-m',
    category: 'Buldozéry',
    brand: 'CAT',
    exactName: 'CAT D6',
    weight: '21 t',
    manuallyVerified: true,
    createdAt: 2002,
  });
  const largeDozer = normalizeMachineRecord({
    id: 'm-bz-l',
    category: 'Buldozéry',
    brand: 'CAT',
    exactName: 'CAT D9',
    weight: '50 t',
    manuallyVerified: true,
    createdAt: 2003,
  });
  assert.equal(classifyMachineSizeTier(smallDozer, 'buldozer'), 'small');
  assert.equal(classifyMachineSizeTier(medDozer, 'buldozer'), 'medium');
  assert.equal(classifyMachineSizeTier(largeDozer, 'buldozer'), 'large');

  const dozerSummary = summarizeAllCardsForGarage(
    [smallDozer, medDozer, largeDozer],
    [],
    [],
    { autoPair: false, fullAlbumUnlocked: true }
  );
  assert.equal(dozerSummary.totalCount, 57);
  const buldozerTrio = dozerSummary.setBonuses.machineTrios.find(
    (b) => b.archetypeKey === 'buldozer'
  );
  assert.ok(buldozerTrio);
  assert.equal(buldozerTrio.unlocked, true);
  assert.equal(buldozerTrio.unlockedCount, 3);
  const excSet = dozerSummary.setSummaries.find((s) => s.id === 'excavation_set');
  assert.equal(excSet.totalCount, 15, 'excavation_set = 5 categories (bager, sklapac, nakladac, buldozer, domiesavac) × 3 = 15 cards');
  assert.equal(excSet.unlockedCount, 3);

  // 5. Asset pipeline script has 19 categories including "buldozer"
  const pyScript = fs.readFileSync(
    path.join(rootDir, 'scripts/process_card_assets.py'),
    'utf8'
  );
  const pyCatsMatch = pyScript.match(/CARD_CATEGORIES:\s*tuple\[str,\s*\.\.\.\]\s*=\s*\(([\s\S]*?)\)/);
  assert.ok(pyCatsMatch, 'CARD_CATEGORIES tuple must exist in scripts/process_card_assets.py');
  const pyCats = [...pyCatsMatch[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.equal(pyCats.length, 19);
  assert.ok(pyCats.includes('buldozer'));

  // 6. UI dynamic counters (no stale hardcoded 54 in App, HomeGrid, SettingsModal, CardsView)
  const settingsSrc = fs.readFileSync(path.join(rootDir, 'src/components/SettingsModal.jsx'), 'utf8');
  assert.match(settingsSrc, /ALL_CARDS\.length/);
  assert.match(settingsSrc, /Odomknúť plný album \(\{totalAlbumCards\} kariet\)/);
  assert.doesNotMatch(settingsSrc, /plný album \(54 kariet\)/i);

  const cardsViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/CardsView.jsx'), 'utf8');
  assert.match(cardsViewSrc, /MACHINE_TYPE_SPECS\.length/);
  assert.doesNotMatch(cardsViewSrc, /54 zberateľským kartám/);
  assert.doesNotMatch(cardsViewSrc, /Všetkých 18 druhov strojov/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /Plný album \(\$\{ALL_CARDS\.length\} kariet\)/);

  // 7. AI prompts include buldozer disambiguation while preserving REST/jose (no firebase-admin) & thinkingLevel: 'low'
  const geminiSrc = fs.readFileSync(path.join(rootDir, 'src/gemini.js'), 'utf8');
  assert.match(geminiSrc, /BULDOZÉR \(buldozer\)/i);

  const identifySrc = fs.readFileSync(path.join(rootDir, 'api/identify.js'), 'utf8');
  assert.match(identifySrc, /buldozer/);
  assert.match(identifySrc, /sub-buldozery/);
  assert.match(identifySrc, /from 'jose'/);
  assert.doesNotMatch(identifySrc, /firebase-admin/);
  assert.match(identifySrc, /thinkingLevel:\s*'low'/);
});

test('77. Offline unit tests for scripts/publish-cards.mjs: parseWebpDimensions (VP8X/VP8/VP8L), validateCardFilename (valid/invalid/first_*), evaluateCardsDirectory, and package.json cards:publish', async () => {
  const {
    parseWebpDimensions,
    validateCardFilename,
    evaluateCardsDirectory,
    getValidCardCategoryIds,
    isApprovalConfirmed,
  } = await import('../scripts/publish-cards.mjs');

  const validCategoryIds = getValidCardCategoryIds();
  assert.equal(validCategoryIds.length, 19);
  assert.ok(validCategoryIds.includes('bager'));
  assert.ok(validCategoryIds.includes('buldozer'));
  assert.ok(validCategoryIds.includes('lesny_traktor'));

  // Synthetic binary RIFF/WEBP headers (pure in-memory, zero git or network)
  const makeVp8xBuffer = (w, h) => {
    const buf = Buffer.alloc(30);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(22, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8X', 12, 'ascii');
    buf.writeUInt32LE(10, 16);
    const wm1 = w - 1;
    const hm1 = h - 1;
    buf[24] = wm1 & 0xff;
    buf[25] = (wm1 >>> 8) & 0xff;
    buf[26] = (wm1 >>> 16) & 0xff;
    buf[27] = hm1 & 0xff;
    buf[28] = (hm1 >>> 8) & 0xff;
    buf[29] = (hm1 >>> 16) & 0xff;
    return buf;
  };
  const makeVp8Buffer = (w, h) => {
    const buf = Buffer.alloc(30);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(22, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8 ', 12, 'ascii');
    buf.writeUInt32LE(10, 16);
    buf[23] = 0x9d;
    buf[24] = 0x01;
    buf[25] = 0x2a;
    buf.writeUInt16LE(w & 0x3fff, 26);
    buf.writeUInt16LE(h & 0x3fff, 28);
    return buf;
  };
  const makeVp8lBuffer = (w, h) => {
    const buf = Buffer.alloc(26);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(18, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8L', 12, 'ascii');
    buf.writeUInt32LE(5, 16);
    buf[20] = 0x2f;
    const packed = (((h - 1) & 0x3fff) << 14) | ((w - 1) & 0x3fff);
    buf.writeUInt32LE(packed >>> 0, 21);
    return buf;
  };

  // 1. parseWebpDimensions recognizes 1400 × 2100 px from VP8X, VP8, and VP8L, and returns null on invalid data
  assert.deepEqual(parseWebpDimensions(makeVp8xBuffer(1400, 2100)), {
    width: 1400,
    height: 2100,
  });
  assert.deepEqual(parseWebpDimensions(makeVp8Buffer(1400, 2100)), {
    width: 1400,
    height: 2100,
  });
  assert.deepEqual(parseWebpDimensions(makeVp8lBuffer(1400, 2100)), {
    width: 1400,
    height: 2100,
  });
  assert.equal(parseWebpDimensions(Buffer.from('not-a-webp-header-buffer')), null);
  assert.equal(parseWebpDimensions(Buffer.alloc(8)), null);

  // 2. validateCardFilename: valid card names, ignored first_*.webp fallbacks, and invalid names
  const okSmall = validateCardFilename('buldozer_small.webp', validCategoryIds);
  assert.equal(okSmall.valid, true);
  assert.equal(okSmall.ignored, false);
  assert.equal(okSmall.kind, 'card');
  assert.equal(okSmall.categoryId, 'buldozer');
  assert.equal(okSmall.sizeTier, 'small');

  const okUnderscore = validateCardFilename('lesny_traktor_large.webp', validCategoryIds);
  assert.equal(okUnderscore.valid, true);
  assert.equal(okUnderscore.ignored, false);
  assert.equal(okUnderscore.categoryId, 'lesny_traktor');
  assert.equal(okUnderscore.sizeTier, 'large');

  const ignoredFallback = validateCardFilename('first_bager.webp', validCategoryIds);
  assert.equal(ignoredFallback.valid, true);
  assert.equal(ignoredFallback.ignored, true);
  assert.equal(ignoredFallback.kind, 'fallback');

  const badCategory = validateCardFilename('lietadlo_small.webp', validCategoryIds);
  assert.equal(badCategory.valid, false);
  assert.equal(badCategory.ignored, false);

  const badTier = validateCardFilename('bager_xl.webp', validCategoryIds);
  assert.equal(badTier.valid, false);
  assert.equal(badTier.ignored, false);

  const badExt = validateCardFilename('bager_small.png', validCategoryIds);
  assert.equal(badExt.valid, false);
  assert.equal(badExt.ignored, false);

  const badCase = validateCardFilename('Bager_small.webp', validCategoryIds);
  assert.equal(badCase.valid, false);
  assert.equal(badCase.ignored, false);

  // 3. evaluateCardsDirectory: exact 1400x2100 validation, score calculation, fallback exclusion, and error reporting
  const cleanEval = evaluateCardsDirectory(
    [
      { filename: 'first_buldozer.webp', buffer: makeVp8Buffer(600, 900) },
      { filename: 'buldozer_small.webp', buffer: makeVp8xBuffer(1400, 2100) },
      { filename: 'buldozer_medium.webp', buffer: makeVp8Buffer(1400, 2100) },
      { filename: 'buldozer_large.webp', buffer: makeVp8lBuffer(1400, 2100) },
    ],
    validCategoryIds
  );
  assert.equal(cleanEval.ok, true);
  assert.equal(cleanEval.totalExpected, 57);
  assert.equal(cleanEval.readyCount, 3);
  assert.equal(cleanEval.missingCount, 54);
  assert.deepEqual(cleanEval.fallbackFiles, ['first_buldozer.webp']);
  assert.equal(cleanEval.byTier.small.ready, 1);
  assert.equal(cleanEval.byTier.medium.ready, 1);
  assert.equal(cleanEval.byTier.large.ready, 1);
  assert.ok(!cleanEval.missingSlots.includes('buldozer_small.webp'));
  assert.ok(cleanEval.missingSlots.includes('bager_small.webp'));

  const faultyEval = evaluateCardsDirectory(
    [
      { filename: 'buldozer_small.webp', buffer: makeVp8xBuffer(1024, 1536) },
      { filename: 'neznama_kategoria_large.webp', buffer: makeVp8xBuffer(1400, 2100) },
    ],
    validCategoryIds
  );
  assert.equal(faultyEval.ok, false);
  assert.equal(faultyEval.readyCount, 0);
  assert.equal(faultyEval.errors.length, 2);
  assert.ok(faultyEval.errors.some((e) => e.filename === 'buldozer_small.webp' && /1024 × 1536/.test(e.reason)));
  assert.ok(faultyEval.errors.some((e) => e.filename === 'neznama_kategoria_large.webp'));

  // 4. Approval confirmation & package.json + CLI wiring checks (pure Node.js + sharp, no Python in assets:art/cards:publish)
  assert.equal(isApprovalConfirmed('a'), true);
  assert.equal(isApprovalConfirmed('ano'), true);
  assert.equal(isApprovalConfirmed('ÁNO'), true);
  assert.equal(isApprovalConfirmed(''), false);
  assert.equal(isApprovalConfirmed('n'), false);

  const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.equal(pkgJson.scripts['cards:publish'], 'node scripts/publish-cards.mjs');
  assert.equal(
    pkgJson.scripts['cards:check'],
    'node scripts/publish-cards.mjs --check-only'
  );
  assert.equal(
    pkgJson.scripts['assets:art'],
    'node scripts/publish-cards.mjs --convert-only'
  );
  assert.ok(pkgJson.devDependencies?.sharp, 'sharp must be listed in devDependencies');

  const pubSrc = fs.readFileSync(path.join(rootDir, 'scripts/publish-cards.mjs'), 'utf8');
  assert.match(pubSrc, /'pull',\s*'--rebase',\s*'--autostash',\s*'origin',\s*'main'/);
  assert.match(pubSrc, /processRawArtDirectory\(/);
  assert.match(pubSrc, /detectVisualDuplicates\(/);
  assert.match(pubSrc, /--convert-only/);
  assert.doesNotMatch(pubSrc, /'run',\s*'assets:art'/);
  assert.match(pubSrc, /'status',\s*'--short',\s*'public\/cards\/art'/);
  assert.match(pubSrc, /Potvrdzuješ nahratie týchto kariet na GitHub a Vercel\? \[a\/N\]/);
  assert.match(pubSrc, /'add',\s*'public\/cards\/art'/);
  assert.match(pubSrc, /Update machine card illustrations/);
  assert.match(pubSrc, /'push',\s*'origin',\s*'main'/);

  // 5. Offline sharp conversion test: synthetic PNG buffer -> 1400 × 2100 px WebP verified via parseWebpDimensions
  const os = await import('node:os');
  const { default: sharp } = await import('sharp');
  const {
    convertImageBufferToCardWebp,
    processRawArtDirectory,
    detectVisualDuplicates,
  } = await import('../scripts/publish-cards.mjs');

  // Create a synthetic square 240×240 RGBA PNG buffer (non-2:3 ratio to verify center-crop to 2:3 + resize to 1400×2100)
  const syntheticPngBuffer = await sharp({
    create: {
      width: 240,
      height: 240,
      channels: 4,
      background: { r: 235, g: 185, b: 35, alpha: 0.9 },
    },
  })
    .png()
    .toBuffer();

  const convertedWebpBuffer = await convertImageBufferToCardWebp(syntheticPngBuffer);
  assert.ok(Buffer.isBuffer(convertedWebpBuffer) && convertedWebpBuffer.length > 100);
  assert.deepEqual(parseWebpDimensions(convertedWebpBuffer), {
    width: 1400,
    height: 2100,
  });

  // 6. processRawArtDirectory: converts valid PNG, ignores _preview.png, skips up-to-date target on 2nd run, rejects invalid filename
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'garaz-sharp-art-'));
  const tmpRaw = path.join(tmpRoot, 'raw');
  const tmpOut = path.join(tmpRoot, 'out');
  fs.mkdirSync(tmpRaw, { recursive: true });
  fs.mkdirSync(tmpOut, { recursive: true });
  try {
    fs.writeFileSync(path.join(tmpRaw, 'buldozer_small.png'), syntheticPngBuffer);
    fs.writeFileSync(path.join(tmpRaw, '_ignored_preview.png'), syntheticPngBuffer);

    const firstRun = await processRawArtDirectory(tmpRaw, tmpOut, validCategoryIds);
    assert.equal(firstRun.ok, true);
    assert.equal(firstRun.totalFound, 1);
    assert.equal(firstRun.converted.length, 1);
    assert.equal(firstRun.converted[0].targetFile, 'buldozer_small.webp');
    assert.equal(firstRun.skippedUpToDate.length, 0);

    const outWebpPath = path.join(tmpOut, 'buldozer_small.webp');
    assert.equal(fs.existsSync(outWebpPath), true);
    assert.deepEqual(parseWebpDimensions(fs.readFileSync(outWebpPath)), {
      width: 1400,
      height: 2100,
    });

    // 2nd run without modifying source must skip already up-to-date target
    const secondRun = await processRawArtDirectory(tmpRaw, tmpOut, validCategoryIds);
    assert.equal(secondRun.ok, true);
    assert.equal(secondRun.converted.length, 0);
    assert.equal(secondRun.skippedUpToDate.length, 1);
    assert.equal(secondRun.skippedUpToDate[0].targetFile, 'buldozer_small.webp');

    // Invalid category name in raw_assets/art/ must be rejected cleanly
    fs.writeFileSync(path.join(tmpRaw, 'raketa_large.png'), syntheticPngBuffer);
    const badRun = await processRawArtDirectory(tmpRaw, tmpOut, validCategoryIds);
    assert.equal(badRun.ok, false);
    assert.equal(badRun.errors.length, 1);
    assert.equal(badRun.errors[0].filename, 'raketa_large.png');
    assert.equal(fs.existsSync(path.join(tmpOut, 'raketa_large.webp')), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  // 7. detectVisualDuplicates: flags identical images, passes distinct images, and verifies 0 duplicates across all 57 repo cards
  const distinctDarkPng = await sharp({
    create: {
      width: 240,
      height: 360,
      channels: 4,
      background: { r: 22, g: 38, b: 64, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  const dupSynthetic = await detectVisualDuplicates([
    { filename: 'pluh_small.webp', buffer: syntheticPngBuffer },
    { filename: 'ratrak_small.webp', buffer: syntheticPngBuffer },
    { filename: 'zametacie_small.webp', buffer: distinctDarkPng },
  ]);
  assert.equal(dupSynthetic.ok, false);
  assert.equal(dupSynthetic.checkedCount, 3);
  assert.equal(dupSynthetic.duplicates.length, 1);
  assert.equal(dupSynthetic.duplicates[0].fileA, 'pluh_small.webp');
  assert.equal(dupSynthetic.duplicates[0].fileB, 'ratrak_small.webp');

  const liveArtDir = path.join(rootDir, 'public', 'cards', 'art');
  const liveCardSources = MACHINE_CARDS.map((card) => ({
    filename: path.basename(card.primaryArt),
    filePath: path.join(liveArtDir, path.basename(card.primaryArt)),
  }));
  const liveDupCheck = await detectVisualDuplicates(liveCardSources);
  assert.equal(liveDupCheck.checkedCount, 57);
  assert.equal(
    liveDupCheck.ok,
    true,
    `Unexpected visual duplicates in public/cards/art/: ${JSON.stringify(liveDupCheck.duplicates)}`
  );
});

test('78. Phase 1 unified dark Trezor / Collector\'s Hangar redesign: WebP UI textures, Chakra Petch & Inter fonts, tier/amber CSS tokens, glass-vault-panel & floating-dock & telemetry-bar utilities, no theme toggle, metallic pill filters, locked card back, and detail spotlight', async () => {
  const { default: sharp } = await import('sharp');
  // 1. Optimized WebP UI textures in public/ui/ (no leftover .png/.jpg sources, max 1600px)
  const uiDir = path.join(rootDir, 'public/ui');
  const uiFiles = fs.readdirSync(uiDir).sort();
  assert.deepEqual(uiFiles, [
    'bg-vault.webp',
    'card-locked-back.webp',
    'detail-spotlight.webp',
    'panel-steel.webp',
  ]);
  for (const uiFile of uiFiles) {
    const meta = await sharp(path.join(uiDir, uiFile)).metadata();
    assert.equal(meta.format, 'webp', `${uiFile} must be WebP`);
    assert.ok(
      meta.width <= 1600 && meta.height <= 1600,
      `${uiFile} dimensions (${meta.width}x${meta.height}) must be <= 1600px`
    );
  }

  // 2. index.html fonts with Slovak diacritics (latin-ext)
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(htmlSrc, /Chakra\+Petch:wght@600;700/);
  assert.match(htmlSrc, /Inter:wght@400;500;600/);
  assert.match(htmlSrc, /latin-ext/);

  // 3. src/index.css unified dark vault tokens, /ui/bg-vault.webp, .glass-vault-panel, .floating-dock, .telemetry-bar, tabular-nums, and zero light theme rules
  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.match(cssSrc, /--tier-bronze:\s*#C87D55/i);
  assert.match(cssSrc, /--tier-silver:\s*#9FB0C2/i);
  assert.match(cssSrc, /--tier-gold:\s*#F5C451/i);
  assert.match(cssSrc, /--tier-diamond:\s*#67E8F9/i);
  assert.match(cssSrc, /--accent-amber:\s*#F2B644/i);
  assert.match(cssSrc, /url\(['"]?\/ui\/bg-vault\.webp['"]?\)/);
  assert.match(cssSrc, /background-size:\s*cover/);
  assert.match(cssSrc, /background-attachment:\s*fixed/);
  assert.match(cssSrc, /background-color:\s*#0E131A/i);
  assert.doesNotMatch(cssSrc, /bg-watercolor\.jpg/);
  assert.doesNotMatch(cssSrc, /\[data-theme='light'\]/);
  assert.match(cssSrc, /\.glass-vault-panel\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(cssSrc, /\.glass-vault-panel\s*\{[\s\S]*?border:\s*1px solid rgba\(255,\s*255,\s*255,\s*0\.09\)/);
  assert.match(cssSrc, /\.glass-vault-panel::before\s*\{[\s\S]*?\/ui\/panel-steel\.webp/);
  assert.match(cssSrc, /\.floating-dock\s*\{[\s\S]*?border-radius:\s*9999px/);
  assert.match(cssSrc, /\.floating-dock\s*\{[\s\S]*?env\(safe-area-inset-bottom/);
  assert.match(cssSrc, /\.glass-panel\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(cssSrc, /\.pill-filter\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(cssSrc, /\.pill-filter-active\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(cssSrc, /\.telemetry-bar\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)[\s\S]*?font-variant-numeric:\s*tabular-nums/);
  assert.match(cssSrc, /\.card-foil-sheen\s*\{/);
  assert.match(cssSrc, /\.card-podium-spotlight\s*\{[\s\S]*?mix-blend-mode:\s*screen/);
  assert.match(cssSrc, /\[data-card-rarity='bronze'\]/);
  assert.match(cssSrc, /\[data-card-rarity='silver'\]/);
  assert.match(cssSrc, /\[data-card-rarity='gold'\]/);
  assert.match(cssSrc, /\[data-card-rarity='diamond'\]/);
  assert.match(cssSrc, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.card-foil-sheen/);

  // 4. Header & SettingsModal: theme toggle removed, dark glass-vault header with gold underline & Chakra Petch title
  const headerSrc = fs.readFileSync(path.join(rootDir, 'src/components/Header.jsx'), 'utf8');
  assert.match(headerSrc, /hangar-header-bar/);
  assert.match(headerSrc, /glass-vault-panel/);
  assert.match(headerSrc, /font-hangar-heading/);
  assert.match(headerSrc, /tabular-nums/);
  assert.doesNotMatch(headerSrc, /btn-header-theme|ui-theme-toggle|onToggleTheme/);

  const settingsSrc = fs.readFileSync(path.join(rootDir, 'src/components/SettingsModal.jsx'), 'utf8');
  assert.doesNotMatch(settingsSrc, /ui-theme-toggle|btn-set-dark|btn-set-light|onSetTheme/);

  // 5. FilterBar metallic pills & Floating Pill Dock bottom bars with safe-area-inset-bottom
  const filterBarSrc = fs.readFileSync(path.join(rootDir, 'src/components/FilterBar.jsx'), 'utf8');
  assert.match(filterBarSrc, /pill-filter-active/);
  assert.match(filterBarSrc, /pill-filter/);

  const homeGridSrc = fs.readFileSync(path.join(rootDir, 'src/components/HomeGrid.jsx'), 'utf8');
  assert.match(homeGridSrc, /font-hangar-heading/);
  assert.match(homeGridSrc, /telemetry-bar/);
  assert.match(homeGridSrc, /floating-dock/);
  assert.match(homeGridSrc, /env\(safe-area-inset-bottom/);
  assert.match(homeGridSrc, /\/cards\/art\/bager_large\.webp/);

  const subcategoriesSrc = fs.readFileSync(path.join(rootDir, 'src/components/SubcategoriesView.jsx'), 'utf8');
  assert.match(subcategoriesSrc, /floating-dock/);
  assert.match(subcategoriesSrc, /env\(safe-area-inset-bottom/);

  const machineGridSrc = fs.readFileSync(path.join(rootDir, 'src/components/MachineGrid.jsx'), 'utf8');
  assert.match(machineGridSrc, /floating-dock/);
  assert.match(machineGridSrc, /env\(safe-area-inset-bottom/);

  // 6. CollectibleCard locked back (/ui/card-locked-back.webp) & CardsView detail spotlight (/ui/detail-spotlight.webp)
  const collectibleSrc = fs.readFileSync(path.join(rootDir, 'src/components/CollectibleCard.jsx'), 'utf8');
  assert.match(collectibleSrc, /\/ui\/card-locked-back\.webp/);
  assert.match(collectibleSrc, /data-card-locked-back="true"/);
  assert.match(collectibleSrc, /data-card-foil-sheen="true"/);
  assert.match(collectibleSrc, /prefers-reduced-motion: reduce/);

  const cardsViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/CardsView.jsx'), 'utf8');
  assert.match(cardsViewSrc, /\/ui\/detail-spotlight\.webp/);
  assert.match(cardsViewSrc, /data-card-podium-spotlight="true"/);
  assert.match(cardsViewSrc, /mix-blend-screen/);
  assert.match(cardsViewSrc, /data-card-tech-reticle="true"/);
  assert.match(cardsViewSrc, /data-card-telemetry-panel="true"/);
  assert.match(cardsViewSrc, /btn-amber-primary/);
  assert.match(cardsViewSrc, /pill-filter-active/);

  const machineCardSrc = fs.readFileSync(path.join(rootDir, 'src/components/MachineCard.jsx'), 'utf8');
  assert.match(machineCardSrc, /hangar-machine-card/);
  assert.match(machineCardSrc, /glass-panel/);
  assert.match(machineCardSrc, /telemetry-bar/);
  assert.match(machineCardSrc, /font-hangar-heading/);
});

test('79. Card inspection podium animated backdrop: GPU-only keyframes (vault-aura-pulse, vault-ring-spin, vault-radar-sweep, vault-spark-float), --card-aura-rgb tier palette, reduced-motion fallback, and pointer-events-none z-0/z-10 layering', () => {
  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );

  // 1. All 4 GPU keyframes exist and animate ONLY transform/opacity (no filter or box-shadow inside keyframes)
  for (const kfName of [
    'vault-aura-pulse',
    'vault-ring-spin',
    'vault-radar-sweep',
    'vault-spark-float',
  ]) {
    const kfMatch = cssSrc.match(
      new RegExp(`@keyframes\\s+${kfName}\\s*\\{([\\s\\S]*?\\n)\\}`)
    );
    assert.ok(kfMatch, `Missing @keyframes ${kfName} in src/index.css`);
    assert.doesNotMatch(
      kfMatch[1],
      /\b(filter|box-shadow)\s*:/i,
      `@keyframes ${kfName} must only animate GPU properties (transform/opacity), never filter or box-shadow`
    );
  }

  // 2. Exact --card-aura-rgb tier tokens for bronze, silver, gold, diamond
  assert.match(cssSrc, /--card-aura-rgb:\s*200,\s*125,\s*85\s*;/);
  assert.match(cssSrc, /--card-aura-rgb:\s*159,\s*176,\s*194\s*;/);
  assert.match(cssSrc, /--card-aura-rgb:\s*245,\s*196,\s*81\s*;/);
  assert.match(cssSrc, /--card-aura-rgb:\s*103,\s*232,\s*249\s*;/);

  // 3. Timings: 4.5s aura pulse, 8s radar sweep with conic-gradient + radial mask, 28s CW / 42s CCW reticle rings
  assert.match(cssSrc, /vault-aura-pulse\s+4\.5s/);
  assert.match(cssSrc, /vault-radar-sweep\s+8s\s+linear\s+infinite/);
  assert.match(cssSrc, /conic-gradient\([\s\S]*?var\(--card-aura-rgb\)/);
  assert.match(cssSrc, /mask-image:\s*radial-gradient\(/);
  assert.match(cssSrc, /vault-ring-spin\s+28s\s+linear\s+infinite\s*;/);
  assert.match(cssSrc, /vault-ring-spin\s+42s\s+linear\s+infinite\s+reverse\s*;/);

  // 4. Reduced motion stops all vault podium animations cleanly
  assert.match(
    cssSrc,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.card-podium-glow[\s\S]*?\.card-podium-radar-beam[\s\S]*?\.card-tech-reticle-ring[\s\S]*?\.card-podium-spark/
  );

  // 5. CardsView podium layering: pointer-events-none z-0 backdrop, z-10 card, radar, reticle, gold/diamond sparks
  assert.match(
    cardsViewSrc,
    /data-card-podium-bg="true"[\s\S]{0,160}pointer-events-none\s+z-0/
  );
  assert.match(cardsViewSrc, /data-card-podium-aura="true"/);
  assert.match(cardsViewSrc, /data-card-podium-radar="true"/);
  assert.match(cardsViewSrc, /data-card-tech-reticle="true"/);
  assert.match(cardsViewSrc, /data-card-podium-sparks="true"/);
  assert.match(
    cardsViewSrc,
    /selectedTier === 'gold'\s*\|\|\s*selectedTier === 'diamond'/
  );
  assert.match(
    cardsViewSrc,
    /data-card-detail-frame-wrap="true"[\s\S]{0,120}z-10/
  );

  // 6. Fullscreen mobile modal (no black border/margin on small screens) & frameless transparent card podium
  assert.match(
    cardsViewSrc,
    /data-card-detail-modal="true"[\s\S]{0,140}fixed inset-0 sm:absolute[\s\S]{0,60}m-0 p-0 sm:p-4/
  );
  assert.match(
    cardsViewSrc,
    /data-card-detail-sheet="true"[\s\S]{0,180}w-full h-full min-h-\[100dvh\][\s\S]{0,120}rounded-none[\s\S]{0,80}border-0/
  );
  const stageRuleMatch = cssSrc.match(/\.card-podium-stage\s*\{[\s\S]*?\}/);
  assert.ok(stageRuleMatch, '.card-podium-stage rule must exist');
  assert.match(stageRuleMatch[0], /background:\s*transparent\s*;/);
  assert.match(stageRuleMatch[0], /border:\s*none\s*;/);
  assert.match(stageRuleMatch[0], /box-shadow:\s*none\s*;/);
  assert.match(stageRuleMatch[0], /mask-image:\s*radial-gradient\(/);
  const podiumRuleMatch = cssSrc.match(/\.card-detail-podium\s*\{[\s\S]*?\}/);
  assert.ok(podiumRuleMatch, '.card-detail-podium rule must exist');
  assert.match(podiumRuleMatch[0], /background:\s*transparent\s*;/);
  assert.match(podiumRuleMatch[0], /border:\s*none\s*;/);
  assert.match(podiumRuleMatch[0], /box-shadow:\s*none\s*;/);

  // 7. Full DOMÉNA label without ellipsis, safe-area scroll padding-bottom, and boosted reticle readability
  const domainLabelMatch = cardsViewSrc.match(/data-card-domain-label="true"[\s\S]{0,120}>/);
  assert.ok(domainLabelMatch, 'CardsView.jsx must render data-card-domain-label');
  assert.doesNotMatch(
    domainLabelMatch[0],
    /\b(truncate|text-ellipsis)\b/,
    'DOMÉNA label must not truncate domain names'
  );
  assert.match(cardsViewSrc, /data-card-modal-body="true"[\s\S]{0,180}card-modal-scroll-body/);
  assert.match(
    cssSrc,
    /\.card-modal-scroll-body\s*\{[\s\S]*?padding-bottom:\s*calc\(96px\s*\+\s*env\(safe-area-inset-bottom\)\)/
  );
  assert.match(cardsViewSrc, /opacity-\[0\.70\]/);
});

test('80. Phase 2/1 visual telemetry & interactive card effect: 3D tilt ±7°, tier foil sheen opacities & tier shadows, GPU scaleX telemetry bars, and real-only numeric specs', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');

  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  const collectibleSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CollectibleCard.jsx'),
    'utf8'
  );
  const cardsViewSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/CardsView.jsx'),
    'utf8'
  );

  // 1. CollectibleCard: max ±7° tilt, mouse & touch pointer events, --pointer-x/--pointer-y/--sheen-angle/--sheen-opacity
  assert.match(collectibleSrc, /const maxTilt = 7\s*;/);
  assert.match(collectibleSrc, /onPointerMove=/);
  assert.match(collectibleSrc, /onPointerLeave=/);
  assert.match(collectibleSrc, /onPointerDown=/);
  assert.match(collectibleSrc, /onPointerUp=/);
  assert.match(collectibleSrc, /onPointerCancel=/);
  assert.match(collectibleSrc, /--pointer-x/);
  assert.match(collectibleSrc, /--pointer-y/);
  assert.match(collectibleSrc, /--sheen-angle/);
  assert.match(collectibleSrc, /--sheen-opacity/);
  assert.match(collectibleSrc, /--card-rotate-x/);
  assert.match(collectibleSrc, /--card-rotate-y/);

  // 2. CSS: tier-specific foil opacities (bronze 0.18, silver 0.25, gold 0.35, diamond 0.42) & --tier-* shadows
  assert.match(
    cssSrc,
    /\[data-card-rarity='bronze'\]\s+\.card-foil-sheen\s*\{[\s\S]*?--foil-max-opacity:\s*0\.18\s*;/
  );
  assert.match(
    cssSrc,
    /\[data-card-rarity='silver'\]\s+\.card-foil-sheen\s*\{[\s\S]*?--foil-max-opacity:\s*0\.25\s*;/
  );
  assert.match(
    cssSrc,
    /\[data-card-rarity='gold'\]\s+\.card-foil-sheen\s*\{[\s\S]*?--foil-max-opacity:\s*0\.35\s*;/
  );
  assert.match(
    cssSrc,
    /\[data-card-rarity='diamond'\]\s+\.card-foil-sheen\s*\{[\s\S]*?--foil-max-opacity:\s*0\.42\s*;/
  );
  for (const tier of ['bronze', 'silver', 'gold', 'diamond']) {
    assert.match(
      cssSrc,
      new RegExp(
        `\\.collectible-card-shell\\[data-card-unlocked='true'\\]\\[data-card-rarity='${tier}'\\]\\s*\\{[\\s\\S]*?var\\(--tier-${tier}\\)`
      ),
      `Unlocked ${tier} card must use var(--tier-${tier}) in box-shadow`
    );
    assert.match(
      cssSrc,
      new RegExp(`\\.card-telemetry-fill--${tier}\\s*\\{[\\s\\S]*?var\\(--tier-${tier}\\)`),
      `Telemetry bar fill for ${tier} must use var(--tier-${tier})`
    );
  }

  // 3. CSS: GPU-only @keyframes telemetry-bar-fill (scaleX + opacity, no width/filter/box-shadow) & reduced-motion fallback
  const barKfMatch = cssSrc.match(/@keyframes\s+telemetry-bar-fill\s*\{([\s\S]*?\n)\}/);
  assert.ok(barKfMatch, 'Missing @keyframes telemetry-bar-fill in src/index.css');
  assert.match(barKfMatch[1], /scaleX\(0\)/);
  assert.match(barKfMatch[1], /scaleX\(var\(--telemetry-scale,\s*1\)\)/);
  assert.doesNotMatch(
    barKfMatch[1],
    /\b(width|filter|box-shadow)\s*:/i,
    '@keyframes telemetry-bar-fill must animate only GPU properties (transform/opacity)'
  );
  assert.match(
    cssSrc,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.card-telemetry-fill\s*\{[\s\S]*?animation:\s*none\s*;/
  );

  // 4. CardsView markup: conditional rendering of telemetry bars inside data-card-telemetry-panel with .telemetry-bar & tabular-nums
  assert.match(cardsViewSrc, /selectedTelemetryBars\.length\s*>\s*0/);
  assert.match(cardsViewSrc, /data-card-telemetry-bars="true"/);
  assert.match(cardsViewSrc, /telemetry-bar\s+card-telemetry-track/);
  assert.match(cardsViewSrc, /card-telemetry-fill--\$\{selectedTier\}/);
  assert.match(cardsViewSrc, /'--telemetry-scale':\s*bar\.ratio/);
  assert.match(cardsViewSrc, /data-card-telemetry-value=\{bar\.id\}[\s\S]{0,100}tabular-nums/);

  // 5. Runtime behavior via Vite SSR loader: buildCardTelemetryBars + CollectibleCard foil sheen across all 4 tiers
  const viteServer = await createServer({
    root: rootDir,
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });
  try {
    const [{ buildCardTelemetryBars }, { default: CollectibleCard }] = await Promise.all([
      viteServer.ssrLoadModule('/src/components/CardsView.jsx'),
      viteServer.ssrLoadModule('/src/components/CollectibleCard.jsx'),
    ]);

    // Every one of the 57 machine cards produces real numeric bars with monotonic small < medium < large ratio
    for (const spec of MACHINE_TYPE_SPECS) {
      const smallCard = MACHINE_CARDS.find((c) => c.id === `${spec.archetypeKey}_small`);
      const mediumCard = MACHINE_CARDS.find((c) => c.id === `${spec.archetypeKey}_medium`);
      const largeCard = MACHINE_CARDS.find((c) => c.id === `${spec.archetypeKey}_large`);
      const smallBars = buildCardTelemetryBars(smallCard);
      const mediumBars = buildCardTelemetryBars(mediumCard);
      const largeBars = buildCardTelemetryBars(largeCard);

      assert.ok(smallBars.length >= 1, `${smallCard.id} must produce at least 1 telemetry bar`);
      assert.ok(mediumBars.length >= 1, `${mediumCard.id} must produce at least 1 telemetry bar`);
      assert.ok(largeBars.length >= 1, `${largeCard.id} must produce at least 1 telemetry bar`);
      assert.ok(
        smallBars[0].ratio < mediumBars[0].ratio && mediumBars[0].ratio < largeBars[0].ratio,
        `${spec.archetypeKey} primary telemetry ratio must increase small < medium < large`
      );
      for (const bar of [...smallBars, ...mediumBars, ...largeBars]) {
        assert.ok(bar.label.length > 0 && bar.value.length > 0);
        assert.ok(bar.ratio > 0 && bar.ratio <= 1);
      }
    }

    // Specific labels & multi-bar buldozer (Hmotnosť + Výkon motora)
    const buldozerSmall = buildCardTelemetryBars(
      MACHINE_CARDS.find((c) => c.id === 'buldozer_small')
    );
    const buldozerLarge = buildCardTelemetryBars(
      MACHINE_CARDS.find((c) => c.id === 'buldozer_large')
    );
    assert.equal(buldozerSmall.length, 2);
    assert.equal(buldozerLarge.length, 2);
    assert.equal(buldozerSmall[0].label, 'Hmotnosť');
    assert.equal(buldozerSmall[1].label, 'Výkon motora');
    assert.equal(buldozerSmall[1].value, '80 – 110 k');
    assert.ok(buldozerSmall[1].ratio < buldozerLarge[1].ratio);

    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'zeriav_large'))[0].label,
      'Nosnosť'
    );
    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'plosina_medium'))[0].label,
      'Pracovný dosah'
    );
    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'domiesavac_small'))[0].label,
      'Objem bubna'
    );
    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'finiser_medium'))[0].label,
      'Šírka pokládky'
    );
    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'kombajn_large'))[0].label,
      'Šírka lišty'
    );
    assert.equal(
      buildCardTelemetryBars(MACHINE_CARDS.find((c) => c.id === 'ratrak_medium'))[0].label,
      'Výkon motora'
    );

    // Non-numeric cards (e.g. CREW_CARDS, cards without physical units, null) MUST return [] (no invented bars)
    for (const crewCard of CREW_CARDS) {
      assert.deepEqual(
        buildCardTelemetryBars(crewCard),
        [],
        `Non-numeric card ${crewCard.id} must not generate telemetry bars`
      );
    }
    assert.deepEqual(buildCardTelemetryBars({ id: 'empty_card', description: 'Bez parametrov' }), []);
    assert.deepEqual(buildCardTelemetryBars(null), []);

    // CollectibleCard renders pointer-events-none foil sheen on unlocked diamond/gold/silver/bronze cards
    for (const rarity of ['bronze', 'silver', 'gold', 'diamond']) {
      const html = renderToStaticMarkup(
        React.createElement(CollectibleCard, {
          card: {
            id: `test_${rarity}`,
            categoryId: 'bager',
            sizeTier: 'large',
            categoryTitle: 'Bager',
            specBadge: 'Nad 20 t • Lomový',
            rarity,
            stars: rarity === 'bronze' ? 1 : rarity === 'silver' ? 2 : 3,
            domain: 'earthworks',
          },
          count: 1,
          interactive: false,
          enableTilt: true,
        })
      );
      assert.match(html, new RegExp(`data-card-rarity="${rarity}"`));
      assert.match(html, /data-card-foil-sheen="true"/);
      assert.match(html, /card-foil-sheen/);
    }
  } finally {
    await viteServer.close();
  }
});

test('81. Phase 2/2 3D Card Reveal Flip in AnalyzeModal: GPU-only flip/sweep/aura keyframes, /ui/card-locked-back.webp back face, NEW CARD golden badge vs subtle duplicate reveal, reduced-motion fallback, and optional haptics', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');

  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  const analyzeSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/AnalyzeModal.jsx'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');

  // 1. GPU-only reveal keyframes (no filter, box-shadow, or width animated) & 650–800ms cubic-bezier(0.22, 1, 0.36, 1)
  for (const kfName of [
    'card-reveal-flip',
    'card-reveal-flip-subtle',
    'card-reveal-light-sweep',
    'card-reveal-aura-burst',
    'card-reveal-badge-in',
  ]) {
    const kfMatch = cssSrc.match(
      new RegExp(`@keyframes\\s+${kfName}\\s*\\{([\\s\\S]*?\\n)\\}`)
    );
    assert.ok(kfMatch, `Missing @keyframes ${kfName} in src/index.css`);
    assert.doesNotMatch(
      kfMatch[1],
      /\b(width|filter|box-shadow)\s*:/i,
      `@keyframes ${kfName} must animate only GPU properties (transform/opacity)`
    );
  }
  assert.match(
    cssSrc,
    /\.card-reveal-flipper--new\s*\{[\s\S]*?760ms\s+cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/
  );
  assert.match(
    cssSrc,
    /\.card-reveal-flipper--duplicate\s*\{[\s\S]*?640ms\s+cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/
  );
  assert.match(
    cssSrc,
    /\.card-reveal-face\s*\{[\s\S]*?-webkit-backface-visibility:\s*hidden;[\s\S]*?backface-visibility:\s*hidden;/
  );
  assert.match(
    cssSrc,
    /\.card-reveal-face--back\s*\{[\s\S]*?\/ui\/card-locked-back\.webp/
  );
  for (const tier of ['bronze', 'silver', 'gold', 'diamond']) {
    assert.match(
      cssSrc,
      new RegExp(`\\.card-reveal-stage--${tier}\\s*\\{[\\s\\S]*?--card-aura-rgb:`),
      `Missing tier aura color for .card-reveal-stage--${tier}`
    );
  }
  assert.match(
    cssSrc,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.card-reveal-flipper[\s\S]*?\.card-reveal-face--back[\s\S]*?display:\s*none;[\s\S]*?\.card-reveal-sweep-beam/
  );

  // 2. App.jsx passes machines prop to AnalyzeModal; AnalyzeModal guards one-shot reveal history & navigator.vibrate
  assert.match(appSrc, /<AnalyzeModal[\s\S]{0,120}machines=\{machines\}/);
  assert.match(analyzeSrc, /completedRevealKeys/);
  assert.match(analyzeSrc, /vibratedRevealKeys/);
  assert.match(analyzeSrc, /nav\.vibrate\?\./);

  // 3. Runtime & SSR verification via Vite SSR loader
  const viteServer = await createServer({
    root: rootDir,
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });
  try {
    const {
      default: AnalyzeModal,
      resolveRecognizedCardReveal,
      getRevealHapticPattern,
      triggerCardRevealHaptic,
      resetCardRevealHistoryForTests,
    } = await viteServer.ssrLoadModule('/src/components/AnalyzeModal.jsx');

    resetCardRevealHistoryForTests();

    // Haptics: [30, 40, 60] for new card, 35 for duplicate, safe no-op without navigator.vibrate
    assert.deepEqual(getRevealHapticPattern(true), [30, 40, 60]);
    assert.equal(getRevealHapticPattern(false), 35);
    const vibCalls = [];
    const mockNav = { vibrate: (pattern) => vibCalls.push(pattern) };
    assert.equal(triggerCardRevealHaptic(true, mockNav), true);
    assert.equal(triggerCardRevealHaptic(false, mockNav), true);
    assert.deepEqual(vibCalls, [[30, 40, 60], 35]);
    assert.equal(triggerCardRevealHaptic(true, {}), false);
    assert.equal(triggerCardRevealHaptic(true, null), false);

    // Card reveal resolver: new card vs duplicate vs toy/edit/error
    const heavyExcavatorDraft = {
      _sessionToken: 'sess-new-1',
      mode: 'gemini',
      reviewMode: 'confirm',
      status: 'ok',
      isMachine: true,
      confidence: 0.78,
      group: 'stavba',
      category: 'Bagre a rýpadlá',
      subcategoryId: 'sub-bagre',
      exactName: 'CAT 330',
      weight: '30 t',
      photoDataUrl: 'data:image/jpeg;base64,AA==',
    };
    const newReveal = resolveRecognizedCardReveal(heavyExcavatorDraft, [], null);
    assert.ok(newReveal, 'Heavy excavator draft must resolve a collectible card');
    assert.equal(newReveal.card.id, 'bager_large');
    assert.equal(newReveal.tier, 'gold');
    assert.equal(newReveal.isNewCard, true);
    assert.equal(newReveal.existingCardCount, 0);
    assert.equal(newReveal.previewCount, 1);

    // Existing heavy excavator already in garage -> duplicate catch even when existingMatch is null
    const existingHeavyMachine = normalizeMachineRecord({
      id: 'm-existing-cat336',
      category: 'Bagre',
      brand: 'CAT',
      exactName: 'CAT 336',
      weight: '36 t',
      manuallyVerified: true,
      createdAt: 1000,
    });
    const dupViaGarage = resolveRecognizedCardReveal(
      heavyExcavatorDraft,
      [existingHeavyMachine],
      null
    );
    assert.equal(dupViaGarage.card.id, 'bager_large');
    assert.equal(dupViaGarage.isNewCard, false);
    assert.equal(dupViaGarage.existingCardCount, 1);
    assert.equal(dupViaGarage.previewCount, 2);

    // Duplicate via existingMatch even when machines array is omitted
    const dupViaMatch = resolveRecognizedCardReveal(
      heavyExcavatorDraft,
      [],
      existingHeavyMachine
    );
    assert.equal(dupViaMatch.isNewCard, false);
    assert.ok(dupViaMatch.previewCount >= 2);

    // Non-card states strictly return null (toy/LEGO, analyzing, edit existing, api-error)
    assert.equal(
      resolveRecognizedCardReveal({ ...heavyExcavatorDraft, isToyOrModel: true }, []),
      null
    );
    assert.equal(
      resolveRecognizedCardReveal({ ...heavyExcavatorDraft, analyzing: true }, []),
      null
    );
    assert.equal(
      resolveRecognizedCardReveal({ ...heavyExcavatorDraft, isEditingExisting: true }, []),
      null
    );
    assert.equal(
      resolveRecognizedCardReveal({ ...heavyExcavatorDraft, mode: 'api-error', reviewMode: null }, []),
      null
    );

    // SSR: brand-new card renders 3D reveal flip + /ui/card-locked-back.webp + golden NOVÁ KARTA badge
    const prevLocalStorage = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
    try {
      const newCardHtml = renderToStaticMarkup(
        React.createElement(AnalyzeModal, {
          draft: heavyExcavatorDraft,
          machines: [],
          existingMatch: null,
          onUpdateDraft: () => {},
          onBack: () => {},
          onSave: () => {},
          onCancel: () => {},
          onRetake: () => {},
          onRetryAi: () => {},
        })
      );
      assert.match(newCardHtml, /data-card-reveal-showcase="true"/);
      assert.match(newCardHtml, /data-reveal-card-id="bager_large"/);
      assert.match(newCardHtml, /data-reveal-tier="gold"/);
      assert.match(newCardHtml, /data-reveal-new="true"/);
      assert.match(newCardHtml, /card-reveal-flipper--new/);
      assert.match(newCardHtml, /card-reveal-sweep-beam--new/);
      assert.match(newCardHtml, /card-reveal-aura--active/);
      assert.match(newCardHtml, /\/ui\/card-locked-back\.webp/);
      assert.match(newCardHtml, /data-card-reveal-new-badge="true"/);
      assert.match(newCardHtml, /NOVÁ KARTA/);

      // SSR: duplicate catch renders faster subtle reveal & duplicate badge without NOVÁ KARTA
      const dupCardHtml = renderToStaticMarkup(
        React.createElement(AnalyzeModal, {
          draft: { ...heavyExcavatorDraft, _sessionToken: 'sess-dup-1' },
          machines: [existingHeavyMachine],
          existingMatch: existingHeavyMachine,
          onUpdateDraft: () => {},
          onBack: () => {},
          onSave: () => {},
          onCancel: () => {},
          onRetake: () => {},
          onRetryAi: () => {},
        })
      );
      assert.match(dupCardHtml, /data-card-reveal-showcase="true"/);
      assert.match(dupCardHtml, /data-reveal-new="false"/);
      assert.match(dupCardHtml, /card-reveal-flipper--duplicate/);
      assert.match(dupCardHtml, /card-reveal-sweep-beam--duplicate/);
      assert.match(dupCardHtml, /card-reveal-aura--duplicate/);
      assert.match(dupCardHtml, /data-card-reveal-duplicate-badge="true"/);
      assert.doesNotMatch(dupCardHtml, /data-card-reveal-new-badge="true"/);

      // SSR: toy machine omits card reveal showcase completely
      const toyHtml = renderToStaticMarkup(
        React.createElement(AnalyzeModal, {
          draft: { ...heavyExcavatorDraft, isToyOrModel: true, _sessionToken: 'sess-toy-1' },
          machines: [],
          existingMatch: null,
          onUpdateDraft: () => {},
          onBack: () => {},
          onSave: () => {},
          onCancel: () => {},
          onRetake: () => {},
          onRetryAi: () => {},
        })
      );
      assert.doesNotMatch(toyHtml, /data-card-reveal-showcase="true"/);
    } finally {
      if (prevLocalStorage === undefined) {
        delete globalThis.localStorage;
      } else {
        globalThis.localStorage = prevLocalStorage;
      }
    }
  } finally {
    await viteServer.close();
  }
});

test('82. Hybrid two-step identification pipeline: gemini-4-neon Step 1 (thinkingLevel: low) + gemini-4-hydrogen Step 2 (no thinking tokens), per-step token usage telemetry, backwards-compatible AiDiagnosticsPanel, and CLI sync', async () => {
  assert.equal(STEP1_MODEL, 'gemini-4-neon');
  assert.equal(STEP2_MODEL, 'gemini-4-hydrogen');

  // 1. extractUsageMetadata unit checks
  assert.equal(extractUsageMetadata(null), null);
  assert.equal(extractUsageMetadata({}), null);
  assert.deepEqual(
    extractUsageMetadata({
      usageMetadata: {
        promptTokenCount: 1250,
        candidatesTokenCount: 140,
        thoughtsTokenCount: 85,
        totalTokenCount: 1475,
      },
    }),
    {
      promptTokenCount: 1250,
      candidatesTokenCount: 140,
      thoughtsTokenCount: 85,
      totalTokenCount: 1475,
    }
  );
  assert.deepEqual(
    extractUsageMetadata({
      usageMetadata: {
        promptTokenCount: 380,
        candidatesTokenCount: 95,
      },
    }),
    {
      promptTokenCount: 380,
      candidatesTokenCount: 95,
      totalTokenCount: 475,
    }
  );

  // 2. End-to-end identifyHandler hybrid pipeline & token telemetry
  const prevFetch = globalThis.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevWebKey = process.env.FIREBASE_WEB_API_KEY;
  const prevDelay = process.env.GEMINI_RETRY_DELAY_MS;

  process.env.GEMINI_API_KEY = 'test-hybrid-token-key-123';
  process.env.FIREBASE_WEB_API_KEY = 'test-firebase-web-key';
  process.env.GEMINI_RETRY_DELAY_MS = '0';

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      out,
      setHeader(k, v) {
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

  const capturedCalls = [];
  let mode = 'machine';

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'hybrid-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      const reqBody = JSON.parse(init?.body || '{}');
      const parts = reqBody?.contents?.[0]?.parts || [];
      const inlineImages = parts.filter((p) => Boolean(p?.inlineData)).length;
      capturedCalls.push({
        url: u,
        inlineImages,
        generationConfig: reqBody.generationConfig,
      });

      if (inlineImages > 0) {
        const step1Payload =
          mode === 'machine'
            ? {
                visibleText: ['JCB', '4CX'],
                visualCues: {
                  chassis: 'kolesá 4×4',
                  workTool: 'predná lopata + zadný podkop',
                  dominantColor: 'žltá',
                  environment: 'stavba',
                },
                scaleAssessment: 'reálny stroj na stavbe',
                confidence: {
                  typeConfidence: 'high',
                  brandConfidence: 'high',
                  modelConfidence: 'high',
                },
                isMachine: true,
                isToyOrModel: false,
                machineType: 'traktor bager',
                brand: 'JCB',
                model: '4CX',
                exactName: 'JCB 4CX',
                visualNotes: 'žltá kabína, rovnaké veľké kolesá',
              }
            : {
                visibleText: [],
                visualCues: {
                  chassis: '',
                  workTool: '',
                  dominantColor: 'sivá',
                  environment: 'interiér',
                },
                scaleAssessment: 'bežný predmet',
                confidence: {
                  typeConfidence: 'low',
                  brandConfidence: 'low',
                  modelConfidence: 'low',
                },
                isMachine: false,
                isToyOrModel: false,
                machineType: '',
                brand: '',
                model: '',
                exactName: '',
                visualNotes: 'nie je pracovný stroj',
              };
        return new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ text: JSON.stringify(step1Payload) }] },
              },
            ],
            usageMetadata: {
              promptTokenCount: 1180,
              candidatesTokenCount: 132,
              thoughtsTokenCount: 84,
              totalTokenCount: 1396,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      group: 'stavba',
                      category: 'Bagre',
                      detectedObjectLabel: 'traktor bager',
                      categoryEmoji: '🚜',
                      colorName: 'žltá',
                      colorHex: '#FFB800',
                      shortDescription: 'Žltý traktor bager JCB 4CX kope aj nakladá!',
                      detailedDescription: 'Má vpredu veľkú lopatu a vzadu kopacie rameno.',
                      chassis: 'Kolesový 4×4',
                      weight: '8,6 t',
                      capacityOrReach: '1,1 m³',
                      stats: [
                        { label: 'Výkon motora', value: '109 HP', stars: 3 },
                        { label: 'Hmotnosť', value: '8,6 t', stars: 3 },
                        { label: 'Objem lyžice', value: '1,1 m³', stars: 3 },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 410,
            candidatesTokenCount: 94,
            totalTokenCount: 504,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // 2a. Valid machine -> Step 1 (gemini-4-neon, thinkingLevel: low) + Step 2 (gemini-4-hydrogen, no thinking)
    const resMachine = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resMachine
    );

    assert.equal(resMachine.out.statusCode, 200);
    assert.equal(capturedCalls.length, 2);
    assert.match(capturedCalls[0].url, /gemini-4-neon:generateContent/);
    assert.equal(capturedCalls[0].inlineImages, 1);
    assert.deepEqual(capturedCalls[0].generationConfig.thinkingConfig, {
      thinkingLevel: 'low',
    });
    assert.equal(capturedCalls[0].generationConfig.responseMimeType, 'application/json');

    assert.match(capturedCalls[1].url, /gemini-4-hydrogen:generateContent/);
    assert.equal(capturedCalls[1].inlineImages, 0);
    assert.equal(capturedCalls[1].generationConfig.thinkingConfig, undefined);
    assert.equal(capturedCalls[1].generationConfig.responseMimeType, 'application/json');

    const body = resMachine.out.body;
    assert.equal(body.step1Model, 'gemini-4-neon');
    assert.equal(body.step2Model, 'gemini-4-hydrogen');
    assert.equal(body.pipeline.step1Model, 'gemini-4-neon');
    assert.equal(body.pipeline.step2Model, 'gemini-4-hydrogen');
    assert.deepEqual(body.tokenUsage, {
      step1: {
        model: 'gemini-4-neon',
        thinkingLevel: 'low',
        promptTokenCount: 1180,
        candidatesTokenCount: 132,
        thoughtsTokenCount: 84,
        totalTokenCount: 1396,
      },
      step2: {
        model: 'gemini-4-hydrogen',
        promptTokenCount: 410,
        candidatesTokenCount: 94,
        totalTokenCount: 504,
      },
      total: {
        promptTokenCount: 1590,
        candidatesTokenCount: 226,
        thoughtsTokenCount: 84,
        totalTokenCount: 1900,
      },
    });
    assert.deepEqual(body.pipeline.tokenUsage, body.tokenUsage);

    // 2b. Non-machine early exit -> Step 2 skipped cleanly, Step 1 tokens preserved
    capturedCalls.length = 0;
    mode = 'not_machine';
    const resNotMachine = makeRes();
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer fake-token' },
        body: { imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' },
      },
      resNotMachine
    );
    assert.equal(resNotMachine.out.statusCode, 200);
    assert.equal(capturedCalls.length, 1);
    assert.equal(resNotMachine.out.body.step1Model, 'gemini-4-neon');
    assert.equal(resNotMachine.out.body.step2Model, null);
    assert.equal(resNotMachine.out.body.tokenUsage.step2.skipped, true);
    assert.equal(resNotMachine.out.body.tokenUsage.total.totalTokenCount, 1396);

    // 3. normalizeAiDiagnostics backwards compatibility & persistence through normalizeMachineRecord
    const legacyDiag = normalizeAiDiagnostics({
      modelUsed: 'gemini-4-neon',
      confidence: 'high',
      visualClues: 'CAT 320 na ramene',
    });
    assert.equal(legacyDiag.modelUsed, 'gemini-4-neon');
    assert.equal('step1Model' in legacyDiag, false);
    assert.equal('step2Model' in legacyDiag, false);
    assert.equal('tokenUsage' in legacyDiag, false);

    const hybridDiag = normalizeAiDiagnostics(body);
    assert.equal(hybridDiag.step1Model, 'gemini-4-neon');
    assert.equal(hybridDiag.step2Model, 'gemini-4-hydrogen');
    assert.equal(hybridDiag.tokenUsage.step1.thoughtsTokenCount, 84);
    assert.equal(hybridDiag.tokenUsage.step2.candidatesTokenCount, 94);
    assert.equal(hybridDiag.tokenUsage.total.totalTokenCount, 1900);

    const normalizedRec = normalizeMachineRecord({
      id: 'm-hybrid-diag-1',
      exactName: 'JCB 4CX',
      group: 'stavba',
      category: 'Bagre',
      aiDiagnostics: hybridDiag,
    });
    assert.equal(normalizedRec.aiDiagnostics.step1Model, 'gemini-4-neon');
    assert.equal(normalizedRec.aiDiagnostics.step2Model, 'gemini-4-hydrogen');
    assert.equal(normalizedRec.aiDiagnostics.tokenUsage.total.totalTokenCount, 1900);

    // 4. Static checks on AiDiagnosticsPanel.jsx, scripts/test-identify.mjs, api/identify.js, vercel.json
    const diagPanelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/AiDiagnosticsPanel.jsx'),
      'utf8'
    );
    assert.match(diagPanelSrc, /data-ai-pipeline-models="true"/);
    assert.match(diagPanelSrc, /Model Krok 1/);
    assert.match(diagPanelSrc, /Model Krok 2/);
    assert.match(diagPanelSrc, /data-ai-token-usage="true"/);
    assert.match(diagPanelSrc, /Spotreba tokenov/);
    assert.match(diagPanelSrc, /data-ai-step1-tokens/);
    assert.match(diagPanelSrc, /data-ai-step2-tokens/);
    assert.match(diagPanelSrc, /data-ai-total-tokens/);

    const cliSrc = fs.readFileSync(
      path.join(rootDir, 'scripts/test-identify.mjs'),
      'utf8'
    );
    assert.match(cliSrc, /STEP1_MODEL/);
    assert.match(cliSrc, /STEP2_MODEL/);
    assert.match(cliSrc, /formatTokenUsage/);

    const vercelJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8')
    );
    assert.equal(vercelJson.functions['api/identify.js'].maxDuration, 60);

    const identifySrc = fs.readFileSync(
      path.join(rootDir, 'api/identify.js'),
      'utf8'
    );
    assert.match(identifySrc, /from 'jose'/);
    assert.doesNotMatch(identifySrc, /firebase-admin/);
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




