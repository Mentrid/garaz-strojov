/**
 * Lokálne predtriedenie fotky pred volaním Gemini API.
 *
 * Poznámka: Štandardný on-device COCO-SSD model (efficientdet_lite0) nepozná stavebné
 * a pracovné stroje (pásové bagre, valce, žeriavy, buldozéry, nakladače), preto v praxi
 * spôsoboval falošné zamietanie skutočných strojov („Hľadáme pracovný stroj!“).
 * Všetky fotky sa preto posielajú priamo na spoľahlivé overenie do Gemini Vision API.
 */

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
  'dog',
  'cat',
  'bird',
  'horse',
  'sheep',
  'cow',
  'bear',
  'chair',
  'couch',
  'bed',
  'dining table',
  'toilet',
  'potted plant',
  'tv',
  'laptop',
  'cell phone',
  'keyboard',
  'mouse',
  'remote',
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

export function warmupLocalDetector() {
  // Zámerne prázdne: nezaťažujeme zariadenie sťahovaním COCO WASM modelu,
  // keďže spoľahlivé rozpoznávanie stavebných strojov zabezpečuje Gemini Vision API.
}

/**
 * Lokálny detektor nikdy nezamieta fotku ako „nie je stroj“, aby nedochádzalo
 * k falošnému blokovaniu pásových bagrov, valcov či žeriavov pred volaním Gemini API.
 */
export function evaluateLocalDetections(_detections, _imageWidth, _imageHeight) {
  return { decision: 'pass' };
}

/**
 * Vždy pustí fotku priamo na overenie do Gemini Vision API.
 */
export async function precheckMachineLocally() {
  return { decision: 'pass', bypassed: true };
}
