/**
 * Centrálny prepínač dočasných testovacích funkcií pre Garáž strojov.
 *
 * Ak chceš neskôr úplne odstrániť možnosť nahrávania fotiek z PC / NB / telefónu
 * (vrátane skrytia prepínača z Nastavení), stačí:
 *  1) zmeniť TEST_FILE_UPLOAD_FEATURE_DEFAULT na `false`, ALEBO
 *  2) nastaviť vo Verceli env premennú `VITE_ALLOW_FILE_UPLOAD=false`.
 */
export const TEST_FILE_UPLOAD_FEATURE_DEFAULT = true;
export const TEST_FILE_UPLOAD_STORAGE_KEY = 'garaz_test_allow_file_upload_v1';

export function isTestFileUploadFeatureAvailable(env = import.meta?.env) {
  const raw = env?.VITE_ALLOW_FILE_UPLOAD;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'off') {
      return false;
    }
    if (normalized === 'true' || normalized === '1' || normalized === 'on') {
      return true;
    }
  }
  return TEST_FILE_UPLOAD_FEATURE_DEFAULT;
}

export function readAllowFileUploadPreference(
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  env = import.meta?.env
) {
  if (!isTestFileUploadFeatureAvailable(env)) {
    return false;
  }
  try {
    const saved = storage?.getItem?.(TEST_FILE_UPLOAD_STORAGE_KEY);
    if (saved === 'false' || saved === '0') return false;
    if (saved === 'true' || saved === '1') return true;
  } catch {
    // Ignore storage read errors in private mode
  }
  return true;
}

export function writeAllowFileUploadPreference(
  enabled,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const nextValue = Boolean(enabled);
  try {
    storage?.setItem?.(TEST_FILE_UPLOAD_STORAGE_KEY, nextValue ? 'true' : 'false');
  } catch {
    // Ignore storage write errors
  }
  return nextValue;
}

/**
 * Testovací / admin prepínač na lokálnu simuláciu balíkov kapacity garáže (10, 12, 22, neobmedzená)
 * bez platobnej brány. Predvolený režim `'default'` používa skutočný stav kapacity používateľa.
 */
export const CAPACITY_SIMULATION_STORAGE_KEY = 'garaz_test_capacity_sim_v1';

export const GARAGE_CAPACITY_SIMULATION_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'default',
    label: 'Skutočný stav (bez simulácie)',
    capacity: null,
  }),
  Object.freeze({
    id: '10',
    label: 'Simulácia: 10 miest (základ)',
    capacity: Object.freeze({
      baseSlots: 10,
      earnedBonusSlots: 0,
      purchasedSlots: 0,
      isUnlimited: false,
    }),
  }),
  Object.freeze({
    id: '12',
    label: 'Simulácia: 12 miest (+2 za Detské ihrisko)',
    capacity: Object.freeze({
      baseSlots: 10,
      earnedBonusSlots: 2,
      purchasedSlots: 0,
      isUnlimited: false,
    }),
  }),
  Object.freeze({
    id: '22',
    label: 'Simulácia: 22 miest (+2 bonus +10 balík)',
    capacity: Object.freeze({
      baseSlots: 10,
      earnedBonusSlots: 2,
      purchasedSlots: 10,
      isUnlimited: false,
    }),
  }),
  Object.freeze({
    id: 'unlimited',
    label: 'Simulácia: Neobmedzená garáž',
    capacity: Object.freeze({
      baseSlots: 10,
      earnedBonusSlots: 2,
      purchasedSlots: 0,
      isUnlimited: true,
    }),
  }),
]);

const CAPACITY_SIM_BY_ID = new Map(
  GARAGE_CAPACITY_SIMULATION_OPTIONS.map((opt) => [opt.id, opt])
);

export function normalizeCapacitySimulationMode(raw) {
  if (raw === null || raw === undefined) return 'default';
  const clean = String(raw).trim().toLowerCase();
  if (clean === 'neobmedzena' || clean === 'neobmedzená' || clean === 'infinity' || clean === 'inf') {
    return 'unlimited';
  }
  return CAPACITY_SIM_BY_ID.has(clean) ? clean : 'default';
}

export function readCapacitySimulationMode(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    const saved = storage?.getItem?.(CAPACITY_SIMULATION_STORAGE_KEY);
    return normalizeCapacitySimulationMode(saved);
  } catch {
    return 'default';
  }
}

export function writeCapacitySimulationMode(
  mode,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalized = normalizeCapacitySimulationMode(mode);
  try {
    if (normalized === 'default') {
      storage?.removeItem?.(CAPACITY_SIMULATION_STORAGE_KEY);
    } else {
      storage?.setItem?.(CAPACITY_SIMULATION_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage write errors
  }
  return normalized;
}

export function resolveSimulatedCapacityState(baseCapacityState, mode = 'default') {
  const normalizedMode = normalizeCapacitySimulationMode(mode);
  const preset = CAPACITY_SIM_BY_ID.get(normalizedMode);
  if (preset?.capacity) {
    return { ...preset.capacity };
  }
  if (baseCapacityState && typeof baseCapacityState === 'object') {
    return { ...baseCapacityState };
  }
  return {
    baseSlots: 10,
    earnedBonusSlots: 0,
    purchasedSlots: 0,
    isUnlimited: false,
  };
}

/**
 * Skrytý admin/dev prístup do „Štúdia kariet a promptov“ (`CardsStudioView`).
 * Bežný používateľ ani dieťa ho nikde neuvidia — zobrazí sa iba:
 * - v lokálnom vývojovom režime (`import.meta.env.DEV === true`),
 * - pre admin účet (`ipistej@gmail.com`),
 * - alebo pri explicitnej env premennej `VITE_ENABLE_CARDS_STUDIO=true`.
 */
export const CARDS_STUDIO_ADMIN_EMAILS = Object.freeze(['ipistej@gmail.com']);

export function isCardsStudioAvailable({
  user = null,
  env = import.meta?.env,
} = {}) {
  const rawFlag = env?.VITE_ENABLE_CARDS_STUDIO;
  if (typeof rawFlag === 'string') {
    const clean = rawFlag.trim().toLowerCase();
    if (clean === 'false' || clean === '0' || clean === 'off') {
      return false;
    }
    if (clean === 'true' || clean === '1' || clean === 'on') {
      return true;
    }
  }
  if (env?.DEV === true) {
    return true;
  }
  const email =
    typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  return Boolean(email && CARDS_STUDIO_ADMIN_EMAILS.includes(email));
}

/**
 * Režim „5 kariet zadarmo + Trezor“ pre 54-kartový album strojov.
 * - `FREE_MACHINE_CARDS_LIMIT = 5`: prvých 5 získaných kariet je odomknutých zadarmo.
 * - `fullAlbumUnlocked` (predvolene `false`): synchronizované do používateľských nastavení
 *   vo Firestore (`users/{uid}`) s lokálnou cache v `localStorage`.
 */
export const FREE_MACHINE_CARDS_LIMIT = 5;
export const FULL_ALBUM_UNLOCKED_STORAGE_KEY = 'garaz_full_album_unlocked_v1';

export function hasStoredFullAlbumUnlocked(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    const saved = storage?.getItem?.(FULL_ALBUM_UNLOCKED_STORAGE_KEY);
    return saved === 'true' || saved === '1' || saved === 'false' || saved === '0';
  } catch {
    return false;
  }
}

export function readFullAlbumUnlocked(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    const saved = storage?.getItem?.(FULL_ALBUM_UNLOCKED_STORAGE_KEY);
    if (saved === 'true' || saved === '1') return true;
    if (saved === 'false' || saved === '0') return false;
  } catch {
    // Ignore storage read errors in private mode
  }
  return false;
}

export function writeFullAlbumUnlocked(
  unlocked,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const nextValue = Boolean(unlocked);
  try {
    storage?.setItem?.(
      FULL_ALBUM_UNLOCKED_STORAGE_KEY,
      nextValue ? 'true' : 'false'
    );
  } catch {
    // Ignore storage write errors
  }
  return nextValue;
}

