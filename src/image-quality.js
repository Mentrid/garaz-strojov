const MAX_ANALYSIS_DIM = 256;

// Conservative thresholds so normal photos (including shallow depth-of-field / bokeh)
// are never falsely rejected; only clearly dark/white/unreadable frames fail locally.
const DARK_MEAN_HARD = 18;
const DARK_MEAN_FLAT = 26;
const BRIGHT_MEAN_HARD = 244;
const BRIGHT_MEAN_FLAT = 236;
const FLAT_STDDEV_THRESHOLD = 12;
const EXTREME_FLAT_STDDEV = 7;
const LAPLACIAN_BLUR_THRESHOLD = 14;

export const LOCAL_RETRY_HINTS = {
  too_dark:
    'Ups! Na fotke je tma ako v noci. Daj prštek preč z objektívu a skús stroj odfotiť na svetle!',
  too_bright:
    'Jejda, fotka je príliš presvetlená! Skús odfotiť stroj trošku z iného uhla.',
  too_blurry:
    'Jejda, táto fotka sa nám rozmazala! Skús držať telefón chvíľku nehybne a cvakni stroj ešte raz.',
};

function loadImageElement(fileOrBlobOrUrl) {
  return new Promise((resolve, reject) => {
    const isString = typeof fileOrBlobOrUrl === 'string';
    const src = isString ? fileOrBlobOrUrl : URL.createObjectURL(fileOrBlobOrUrl);
    const img = new Image();
    img.onload = () => {
      if (!isString) URL.revokeObjectURL(src);
      resolve(img);
    };
    img.onerror = () => {
      if (!isString) URL.revokeObjectURL(src);
      reject(new Error('Nepodarilo sa načítať obrázok na kontrolu kvality.'));
    };
    img.src = src;
  });
}

function computeLaplacianVariance(gray, width, height, x0, y0, x1, y1) {
  let count = 0;
  let sum = 0;
  let sumSq = 0;

  const startX = Math.max(1, x0);
  const startY = Math.max(1, y0);
  const endX = Math.min(width - 2, x1);
  const endY = Math.min(height - 2, y1);

  for (let y = startY; y <= endY; y++) {
    const row = y * width;
    const prevRow = (y - 1) * width;
    const nextRow = (y + 1) * width;
    for (let x = startX; x <= endX; x++) {
      const lap =
        gray[prevRow + x] +
        gray[nextRow + x] +
        gray[row + x - 1] +
        gray[row + x + 1] -
        4 * gray[row + x];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.max(0, sumSq / count - mean * mean);
}

/**
 * Performs a fast local `<canvas>` quality check on a downscaled copy (max 256px)
 * before calling Gemini Vision API:
 * - Detects extremely dark (covered lens) or blown-out overexposed frames.
 * - Detects extreme blur using Laplacian variance (checking both full frame and central
 *   subject region so normal photos with blurred backgrounds / bokeh pass cleanly).
 */
export async function checkImageQuality(fileOrBlobOrUrl) {
  try {
    const img = await loadImageElement(fileOrBlobOrUrl);
    let width = img.naturalWidth || img.width || 0;
    let height = img.naturalHeight || img.height || 0;

    if (width < 16 || height < 16) {
      return {
        ok: false,
        reason: 'too_blurry',
        status: 'blurry',
        retryHint: LOCAL_RETRY_HINTS.too_blurry,
        metrics: { meanBrightness: 0, brightnessStdDev: 0, sharpness: 0 },
      };
    }

    if (width > MAX_ANALYSIS_DIM || height > MAX_ANALYSIS_DIM) {
      const ratio = Math.min(MAX_ANALYSIS_DIM / width, MAX_ANALYSIS_DIM / height);
      width = Math.max(16, Math.round(width * ratio));
      height = Math.max(16, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { ok: true, metrics: null };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const totalPixels = width * height;
    const gray = new Float32Array(totalPixels);

    let sumLuma = 0;
    let sumLumaSq = 0;

    for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
      const luma = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      gray[i] = luma;
      sumLuma += luma;
      sumLumaSq += luma * luma;
    }

    const meanBrightness = sumLuma / totalPixels;
    const brightnessVariance = Math.max(
      0,
      sumLumaSq / totalPixels - meanBrightness * meanBrightness
    );
    const brightnessStdDev = Math.sqrt(brightnessVariance);

    // Compute full-frame and center-subject Laplacian variance (protects bokeh shots)
    const fullSharpness = computeLaplacianVariance(
      gray,
      width,
      height,
      1,
      1,
      width - 2,
      height - 2
    );
    const padX = Math.floor(width * 0.2);
    const padY = Math.floor(height * 0.2);
    const centerSharpness = computeLaplacianVariance(
      gray,
      width,
      height,
      padX,
      padY,
      width - 1 - padX,
      height - 1 - padY
    );
    const sharpness = Math.max(fullSharpness, centerSharpness);

    const metrics = {
      meanBrightness: Number(meanBrightness.toFixed(1)),
      brightnessStdDev: Number(brightnessStdDev.toFixed(1)),
      sharpness: Number(sharpness.toFixed(1)),
    };

    // 1. Extreme darkness (e.g. finger over lens / night black frame)
    if (
      meanBrightness < DARK_MEAN_HARD ||
      (meanBrightness < DARK_MEAN_FLAT && brightnessStdDev < FLAT_STDDEV_THRESHOLD)
    ) {
      return {
        ok: false,
        reason: 'too_dark',
        status: 'blurry',
        retryHint: LOCAL_RETRY_HINTS.too_dark,
        metrics,
      };
    }

    // 2. Extreme overexposure (pure white / blown-out glare)
    if (
      meanBrightness > BRIGHT_MEAN_HARD ||
      (meanBrightness > BRIGHT_MEAN_FLAT && brightnessStdDev < FLAT_STDDEV_THRESHOLD)
    ) {
      return {
        ok: false,
        reason: 'too_bright',
        status: 'blurry',
        retryHint: LOCAL_RETRY_HINTS.too_bright,
        metrics,
      };
    }

    // 3. Extreme blur or uniform flat surface (Laplacian variance)
    if (
      sharpness < LAPLACIAN_BLUR_THRESHOLD ||
      (brightnessStdDev < EXTREME_FLAT_STDDEV && sharpness < 20)
    ) {
      return {
        ok: false,
        reason: 'too_blurry',
        status: 'blurry',
        retryHint: LOCAL_RETRY_HINTS.too_blurry,
        metrics,
      };
    }

    return { ok: true, metrics };
  } catch {
    // If canvas inspection cannot run, fail open and let Gemini inspect the photo
    return { ok: true, metrics: null };
  }
}
