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
