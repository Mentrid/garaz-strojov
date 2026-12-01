/**
 * Lokálne on-device predtriedenie fotky pomocou MediaPipe Object Detector
 * (@mediapipe/tasks-vision + efficientdet_lite0 float16) ešte pred volaním Gemini API.
 *
 * Účel:
 * - Zablokovať fotky osôb (ochrana súkromia) a jasných ne-strojov (zvieratá, nábytok,
 *   elektronika, jedlo, bežné predmety) priamo v zariadení za ~0,2 s bez odoslania na server.
 * - Pri akomkoľvek zlyhaní (offline CDN, nepodporovaný WASM, timeout 3 s) bezpečne
 *   vrátiť `{ decision: 'pass' }`, aby aplikácia vždy fungovala ďalej cez Gemini.
 */

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MEDIAPIPE_WASM_FALLBACK_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
const EFFICIENTDET_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

const MIN_DETECTION_SCORE = 0.45;
const PERSON_SCORE_THRESHOLD = 0.5;
const PERSON_DOMINANT_AREA_RATIO = 0.4;
const BLOCKED_OBJECT_SCORE_THRESHOLD = 0.55;
const DEFAULT_TIMEOUT_MS = 3000;
const MAX_INFERENCE_DIM = 640;

export const VEHICLE_LABELS = new Set([
  'truck',
  'bus',
  'train',
  'car',
  'motorcycle',
  'boat',
  'airplane',
  'bicycle',
]);

export const SCREEN_OR_PICTURE_LABELS = new Set([
  'tv',
  'laptop',
  'cell phone',
  'book',
]);

export const ANIMAL_LABELS = new Set([
  'dog',
  'cat',
  'bird',
  'horse',
  'sheep',
  'cow',
  'bear',
]);

export const BLOCKED_NON_MACHINE_LABELS = new Set([
  // Zvieratá
  'dog',
  'cat',
  'bird',
  'horse',
  'sheep',
  'cow',
  'bear',
  // Nábytok a interiér
  'chair',
  'couch',
  'bed',
  'dining table',
  'toilet',
  'potted plant',
  // Elektronika
  'tv',
  'laptop',
  'cell phone',
  'keyboard',
  'mouse',
  'remote',
  // Jedlo a riad
  'bottle',
  'cup',
  'bowl',
  'fork',
  'knife',
  'spoon',
  'banana',
  'apple',
  'sandwich',
  'pizza',
  'cake',
  // Bežné predmety
  'book',
  'backpack',
  'handbag',
  'umbrella',
  'teddy bear',
]);

export const LOCAL_PRECHECK_HINTS = {
  screen_or_picture:
    'Aha, tento stroj je len v telke alebo v knižke! Poďme odfotiť ozajstný vonku alebo tvoju hračku.',
  person:
    'Jéj, na fotke nevidím pracovný stroj! Poďme radšej odfotiť bager, traktor alebo nákladiak.',
  animal:
    'Haha, to vyzerá skôr ako zvieratko než bager! Skúsme nájsť nejaký veľký stroj.',
  not_a_machine:
    'Hmm, toto nevyzerá ako pracovný stroj! Skúsme spolu nájsť bager, traktor, žeriav alebo nákladiak.',
};

let cachedDetector = null;
let detectorInitPromise = null;
let detectorInitFailedAt = 0;
const RETRY_INIT_AFTER_MS = 60_000;

function withTimeout(promise, timeoutMs, label) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`${label} vypršal po ${timeoutMs} ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

async function createDetectorInstance() {
  const { FilesetResolver, ObjectDetector } = await import('@mediapipe/tasks-vision');

  let vision;
  try {
    vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
  } catch (primaryWasmErr) {
    console.warn(
      '[local-detector] Primárne WASM CDN zlyhalo, skúšam záložnú adresu:',
      primaryWasmErr
    );
    vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_FALLBACK_URL);
  }

  const buildOptions = (delegate) => ({
    baseOptions: {
      modelAssetPath: EFFICIENTDET_MODEL_URL,
      delegate,
    },
    scoreThreshold: MIN_DETECTION_SCORE,
    runningMode: 'IMAGE',
  });

  try {
    return await ObjectDetector.createFromOptions(vision, buildOptions('GPU'));
  } catch {
    return await ObjectDetector.createFromOptions(vision, buildOptions('CPU'));
  }
}

function getOrInitDetector() {
  if (cachedDetector) {
    return Promise.resolve(cachedDetector);
  }

  if (
    !detectorInitPromise &&
    detectorInitFailedAt > 0 &&
    Date.now() - detectorInitFailedAt < RETRY_INIT_AFTER_MS
  ) {
    return Promise.reject(new Error('Lokálny detektor nedávno zlyhal pri inicializácii.'));
  }

  if (!detectorInitPromise) {
    detectorInitPromise = createDetectorInstance()
      .then((detector) => {
        cachedDetector = detector;
        detectorInitFailedAt = 0;
        return detector;
      })
      .catch((err) => {
        detectorInitPromise = null;
        detectorInitFailedAt = Date.now();
        throw err;
      });
  }

  return detectorInitPromise;
}

/**
 * Potichu načíta WASM + efficientdet_lite0 na pozadí po štarte aplikácie,
 * aby prvé fotenie prebehlo okamžite (~0,2 s) bez blokovania prvého vykreslenia.
 */
export function warmupLocalDetector() {
  if (typeof window === 'undefined' || cachedDetector || detectorInitPromise) return;

  const startWarmup = () => {
    getOrInitDetector().catch((err) => {
      console.warn('[local-detector] Prednačítanie modelu na pozadí zlyhalo:', err);
    });
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(startWarmup, { timeout: 2500 });
  } else {
    setTimeout(startWarmup, 1500);
  }
}

function loadImageElement(source) {
  return new Promise((resolve, reject) => {
    const isString = typeof source === 'string';
    const src = isString ? source : URL.createObjectURL(source);
    const img = new Image();
    if (isString && /^https?:/i.test(source)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!isString) URL.revokeObjectURL(src);
      resolve(img);
    };
    img.onerror = () => {
      if (!isString) URL.revokeObjectURL(src);
      reject(new Error('Nepodarilo sa načítať obrázok pre lokálne predtriedenie.'));
    };
    img.src = src;
  });
}

async function prepareInferenceCanvas(imageSource) {
  if (!imageSource) {
    throw new Error('Chýba vstupný obrázok pre lokálne predtriedenie.');
  }

  let drawable = imageSource;
  if (typeof imageSource === 'string' || (typeof Blob !== 'undefined' && imageSource instanceof Blob)) {
    drawable = await loadImageElement(imageSource);
  }

  const rawWidth =
    drawable.naturalWidth || drawable.videoWidth || drawable.width || 0;
  const rawHeight =
    drawable.naturalHeight || drawable.videoHeight || drawable.height || 0;

  if (rawWidth < 8 || rawHeight < 8) {
    throw new Error('Obrázok má neplatné rozmery.');
  }

  let width = rawWidth;
  let height = rawHeight;
  if (width > MAX_INFERENCE_DIM || height > MAX_INFERENCE_DIM) {
    const scale = Math.min(MAX_INFERENCE_DIM / width, MAX_INFERENCE_DIM / height);
    width = Math.max(16, Math.round(width * scale));
    height = Math.max(16, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { element: drawable, width: rawWidth, height: rawHeight };
  }
  ctx.drawImage(drawable, 0, 0, width, height);
  return { element: canvas, width, height };
}

/**
 * Čistá vyhodnocovacia funkcia nad detekciami MediaPipe ObjectDetector (čierna listina).
 * Umožňuje spoľahlivé rozhodovanie aj jednoduché jednotkové testovanie.
 */
export function evaluateLocalDetections(detections, imageWidth, imageHeight) {
  if (!Array.isArray(detections) || detections.length === 0) {
    return { decision: 'pass' };
  }

  const imageArea =
    imageWidth > 0 && imageHeight > 0 ? imageWidth * imageHeight : 0;

  let hasVehicle = false;
  let hasScreenOrPicture = false;
  let hasPerson = false;
  let maxPersonAreaRatio = 0;
  let topBlockedMatch = null;

  for (const det of detections) {
    const categories = Array.isArray(det?.categories) ? det.categories : [];
    const bbox = det?.boundingBox || null;
    const boxAreaRatio =
      imageArea > 0 && bbox
        ? (Math.max(0, Number(bbox.width) || 0) *
            Math.max(0, Number(bbox.height) || 0)) /
          imageArea
        : 0;

    for (const cat of categories) {
      const score = Number(cat?.score) || 0;
      if (score < MIN_DETECTION_SCORE) continue;

      const label = String(cat?.categoryName || cat?.displayName || '')
        .trim()
        .toLowerCase();
      if (!label) continue;

      if (SCREEN_OR_PICTURE_LABELS.has(label)) {
        hasScreenOrPicture = true;
      }

      if (VEHICLE_LABELS.has(label)) {
        hasVehicle = true;
      }

      if (label === 'person' && score >= PERSON_SCORE_THRESHOLD) {
        hasPerson = true;
        if (boxAreaRatio > maxPersonAreaRatio) {
          maxPersonAreaRatio = boxAreaRatio;
        }
      }

      if (
        BLOCKED_NON_MACHINE_LABELS.has(label) &&
        score >= BLOCKED_OBJECT_SCORE_THRESHOLD
      ) {
        if (!topBlockedMatch || score > topBlockedMatch.score) {
          topBlockedMatch = { label, score };
        }
      }
    }
  }

  // 0. Prioritné pravidlo: obrazovka (TV, laptop, mobil) alebo kniha — zamietnuť VŽDY aj keď je v zábere vozidlo
  if (hasScreenOrPicture) {
    return {
      decision: 'reject',
      reason: 'screen_or_picture',
      retryHint: LOCAL_PRECHECK_HINTS.screen_or_picture,
    };
  }

  // 1. Ochrana súkromia (osoba bez vozidla, alebo osoba zaberajúca > 40 % plochy)
  if (hasPerson && (!hasVehicle || maxPersonAreaRatio > PERSON_DOMINANT_AREA_RATIO)) {
    return {
      decision: 'reject',
      reason: 'person',
      retryHint: LOCAL_PRECHECK_HINTS.person,
    };
  }

  // 2. Jasný ne-stroj (ak na zábere nie je žiadne vozidlo z VEHICLE_LABELS)
  if (!hasVehicle && topBlockedMatch) {
    const isAnimal = ANIMAL_LABELS.has(topBlockedMatch.label);
    return {
      decision: 'reject',
      reason: 'not_a_machine',
      retryHint: isAnimal
        ? LOCAL_PRECHECK_HINTS.animal
        : LOCAL_PRECHECK_HINTS.not_a_machine,
    };
  }

  // 3. Všetko ostatné (vozidlá, hračkárske stroje, neznáme pracovné tvary) -> Gemini API
  return { decision: 'pass' };
}

/**
 * Vykoná rýchle lokálne predtriedenie fotky pred volaním Gemini API.
 * Pri zlyhaní načítania WASM/modelu alebo vypršaní timeoutu (3 s) vráti `{ decision: 'pass' }`.
 */
export async function precheckMachineLocally(
  imageSource,
  { timeoutMs = DEFAULT_TIMEOUT_MS } = {}
) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { decision: 'pass' };
  }

  // Ak sme offline a model ešte nie je načítaný v pamäti, nečakaj zbytočne na 3 s CDN timeout
  if (
    !cachedDetector &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    return { decision: 'pass' };
  }

  try {
    const [detector, prepared] = await withTimeout(
      Promise.all([getOrInitDetector(), prepareInferenceCanvas(imageSource)]),
      timeoutMs,
      'Načítanie lokálneho MediaPipe detektora'
    );

    const result = detector.detect(prepared.element);
    return evaluateLocalDetections(
      result?.detections || [],
      prepared.width,
      prepared.height
    );
  } catch (err) {
    console.warn(
      '[local-detector] Lokálne predtriedenie zlyhalo alebo vypršalo, pokračujem cez Gemini:',
      err
    );
    return { decision: 'pass' };
  }
}
