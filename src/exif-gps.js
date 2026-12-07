import exifr from 'exifr';
import { computeDHash } from './utils/imageHash.js';

const DEFAULT_POPRAD = {
  lat: 49.0558,
  lng: 20.2986,
  location: 'Štefánikova, Poprad',
  gpsSource: 'predvolené',
};

/**
 * Extracts GPS coordinates from image EXIF metadata first,
 * falling back to browser Geolocation API and reverse geocoding in Slovak.
 */
export async function resolvePhotoLocation(fileOrBlob, { skipGeocode = false } = {}) {
  const isOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  const shouldGeocode = !skipGeocode && !isOffline;

  // 1. Try reading EXIF GPS coordinates from the raw photo file
  if (fileOrBlob) {
    try {
      const exifGps = await exifr.gps(fileOrBlob);
      if (
        exifGps &&
        typeof exifGps.latitude === 'number' &&
        typeof exifGps.longitude === 'number' &&
        !Number.isNaN(exifGps.latitude) &&
        !Number.isNaN(exifGps.longitude)
      ) {
        const lat = Number(exifGps.latitude.toFixed(5));
        const lng = Number(exifGps.longitude.toFixed(5));
        const label = shouldGeocode
          ? await reverseGeocodeSlovak(lat, lng)
          : `GPS ${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
        return {
          lat,
          lng,
          location: label,
          gpsSource: 'EXIF fotky',
          needsReverseGeocode: !shouldGeocode,
        };
      }
    } catch {
      // Continue to browser geolocation fallback
    }
  }

  // 2. Fallback to live browser GPS geolocation
  const browserPos = await getBrowserGeolocation();
  if (browserPos) {
    const lat = Number(browserPos.lat.toFixed(5));
    const lng = Number(browserPos.lng.toFixed(5));
    const label = shouldGeocode
      ? await reverseGeocodeSlovak(lat, lng)
      : `GPS ${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
    return {
      lat,
      lng,
      location: label,
      gpsSource: 'GPS telefónu',
      needsReverseGeocode: !shouldGeocode,
    };
  }

  // 3. Clean fallback to Poprad if permissions are blocked or desktop has no GPS
  return { ...DEFAULT_POPRAD, needsReverseGeocode: false };
}

function getBrowserGeolocation() {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve(null),
      {
        enableHighAccuracy: true,
        timeout: 4500,
        maximumAge: 60000,
      }
    );
  });
}

export async function reverseGeocodeSlovak(lat, lng) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return `GPS ${Number(lat).toFixed(4)}°, ${Number(lng).toFixed(4)}°`;
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3800);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=17&accept-language=sk`;
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Geocoding HTTP error');
    const data = await res.json();
    const addr = data.address || {};
    const street =
      addr.road ||
      addr.pedestrian ||
      addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.hamlet ||
      '';
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.county ||
      '';
    if (street && city) return `${street}, ${city}`;
    if (city) return city;
    if (data.name) return data.name;
  } catch {
    // Offline or blocked network fallback
  }
  return `${lat.toFixed(4)}° S, ${lng.toFixed(4)}° V`;
}

export const AI_IMAGE_MAX_DIM = 1280;
export const AI_IMAGE_MIN_DIM = 1024;
export const AI_IMAGE_JPEG_QUALITY = 0.82;
export const AI_FOCUS_CROP_MAX_DIM = 1024;
export const AI_FOCUS_CROP_JPEG_QUALITY = 0.85;
export const AI_FOCUS_CROP_RATIO = 0.58;
export const AI_FOCUS_CROP_MIN_SOURCE_DIM = 800;
export const AI_MAX_JSON_PAYLOAD_BYTES = 3 * 1024 * 1024;
export const FULL_IMAGE_MAX_DIM = 1600;
export const FULL_IMAGE_JPEG_QUALITY = 0.85;
export const THUMB_IMAGE_MAX_DIM = 400;
export const THUMB_IMAGE_JPEG_QUALITY = 0.7;
const AI_JSON_OVERHEAD_RESERVE_BYTES = 24_000;
const AI_SAFE_COMBINED_BASE64_CHARS =
  AI_MAX_JSON_PAYLOAD_BYTES - AI_JSON_OVERHEAD_RESERVE_BYTES;

/**
 * Vypočíta súradnice automatického stredového výrezu (Focus Crop – stredných 55–60 % originálu)
 * z pôvodných rozmerov fotografie a cieľové rozmery zmenšené na max 1024 px.
 * Ak je originálna fotografia príliš malá (šírka AJ výška pod `minSourceDim`, predvolene 800 px),
 * vráti `null` a výrez sa nevytvára.
 */
export function computeFocusCropRect(
  origWidth,
  origHeight,
  {
    ratio = AI_FOCUS_CROP_RATIO,
    maxDim = AI_FOCUS_CROP_MAX_DIM,
    minSourceDim = AI_FOCUS_CROP_MIN_SOURCE_DIM,
  } = {}
) {
  const w = Math.round(Number(origWidth) || 0);
  const h = Math.round(Number(origHeight) || 0);
  if (w <= 0 || h <= 0) return null;
  if (w < minSourceDim && h < minSourceDim) return null;

  const clampedRatio = Math.max(0.55, Math.min(0.6, Number(ratio) || AI_FOCUS_CROP_RATIO));
  const sw = Math.max(16, Math.min(w, Math.round(w * clampedRatio)));
  const sh = Math.max(16, Math.min(h, Math.round(h * clampedRatio)));
  const sx = Math.max(0, Math.floor((w - sw) / 2));
  const sy = Math.max(0, Math.floor((h - sh) / 2));

  let outWidth = sw;
  let outHeight = sh;
  if (outWidth > maxDim || outHeight > maxDim) {
    const scale = Math.min(maxDim / outWidth, maxDim / outHeight);
    outWidth = Math.max(16, Math.round(outWidth * scale));
    outHeight = Math.max(16, Math.round(outHeight * scale));
  }

  return {
    sx,
    sy,
    sw,
    sh,
    outWidth,
    outHeight,
    ratio: clampedRatio,
  };
}

function renderScaledJpegDataUrl(img, maxDim, quality) {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(16, Math.round(width * ratio));
    height = Math.max(16, Math.round(height * ratio));
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
  }
  return canvas.toDataURL('image/jpeg', quality);
}

function renderCroppedJpegDataUrl(img, rect, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = rect.outWidth;
  canvas.height = rect.outHeight;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      0,
      0,
      rect.outWidth,
      rect.outHeight
    );
  }
  return canvas.toDataURL('image/jpeg', quality);
}

const AI_PAYLOAD_QUALITY_STEPS = [
  { mainMaxDim: AI_IMAGE_MAX_DIM, mainQ: AI_IMAGE_JPEG_QUALITY, cropQ: AI_FOCUS_CROP_JPEG_QUALITY, keepCrop: true },
  { mainMaxDim: AI_IMAGE_MAX_DIM, mainQ: 0.72, cropQ: 0.75, keepCrop: true },
  { mainMaxDim: AI_IMAGE_MAX_DIM, mainQ: 0.62, cropQ: 0.65, keepCrop: true },
  { mainMaxDim: AI_IMAGE_MIN_DIM, mainQ: 0.55, cropQ: 0.58, keepCrop: true },
  { mainMaxDim: AI_IMAGE_MIN_DIM, mainQ: 0.55, cropQ: 0, keepCrop: false },
];

function buildAiImagePairFromImage(img) {
  const origWidth = img.naturalWidth || img.width;
  const origHeight = img.naturalHeight || img.height;
  const cropRect = computeFocusCropRect(origWidth, origHeight);

  let aiBase64 = '';
  let cropImageBase64 = null;

  for (const step of AI_PAYLOAD_QUALITY_STEPS) {
    const mainDataUrl = renderScaledJpegDataUrl(img, step.mainMaxDim, step.mainQ);
    aiBase64 = mainDataUrl.split(',')[1] || '';

    if (cropRect && step.keepCrop) {
      const cropDataUrl = renderCroppedJpegDataUrl(img, cropRect, step.cropQ);
      cropImageBase64 = cropDataUrl.split(',')[1] || null;
    } else {
      cropImageBase64 = null;
    }

    const combinedChars = aiBase64.length + (cropImageBase64 ? cropImageBase64.length : 0);
    if (combinedChars <= AI_SAFE_COMBINED_BASE64_CHARS) {
      break;
    }
  }

  return {
    aiBase64,
    mimeType: 'image/jpeg',
    cropImageBase64: cropImageBase64 || null,
    cropMimeType: cropImageBase64 ? 'image/jpeg' : null,
  };
}

/**
 * Compresses an uploaded/captured image into:
 * - `photoDataUrl`: full-resolution JPEG (max 1600px longer side @ 0.85) for detail view & Storage
 * - `thumbDataUrl`: lightweight gallery thumbnail JPEG (max 400px longer side @ 0.70)
 * - `aiBase64`: full-context JPEG payload (max 1280px @ 0.82) for Gemini Vision
 * - `cropImageBase64`: optional high-detail center Focus Crop (58% center -> max 1024px @ 0.85) when source >= 800px
 */
export function compressImageFile(
  fileOrBlob,
  maxDim = FULL_IMAGE_MAX_DIM,
  quality = FULL_IMAGE_JPEG_QUALITY
) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const fullDataUrl = renderScaledJpegDataUrl(img, maxDim, quality);
      const thumbDataUrl = renderScaledJpegDataUrl(
        img,
        THUMB_IMAGE_MAX_DIM,
        THUMB_IMAGE_JPEG_QUALITY
      );
      const imageHash = computeDHash(img);
      const aiPair = buildAiImagePairFromImage(img);

      resolve({
        photoDataUrl: fullDataUrl,
        thumbDataUrl,
        imageHash,
        aiBase64: aiPair.aiBase64,
        mimeType: aiPair.mimeType,
        cropImageBase64: aiPair.cropImageBase64,
        cropMimeType: aiPair.cropMimeType,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Nepodarilo sa načítať obrázok.'));
    };
    img.src = url;
  });
}

/**
 * Generates a lightweight Canvas JPEG thumbnail (default max 400px, quality 0.70) from a data URL.
 */
export function generateThumbnailDataUrl(
  sourceDataUrl,
  maxDim = THUMB_IMAGE_MAX_DIM,
  quality = THUMB_IMAGE_JPEG_QUALITY
) {
  if (
    typeof sourceDataUrl !== 'string' ||
    !sourceDataUrl.startsWith('data:image/') ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return Promise.resolve('');
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        resolve(renderScaledJpegDataUrl(img, maxDim, quality));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = sourceDataUrl;
  });
}

/**
 * Prepares both the full-resolution main image (max 1600px, JPEG 0.85) and the gallery thumbnail
 * (max 400px, JPEG 0.70) via Canvas before saving to Firebase Storage / Firestore / IndexedDB.
 * Already-hosted remote URLs (e.g. when editing an existing saved record) are preserved as-is.
 */
export function prepareMachineImagePair(
  sourceImageUrl,
  existingThumbUrl = ''
) {
  if (typeof sourceImageUrl !== 'string' || !sourceImageUrl) {
    return Promise.resolve({
      imageDataUrl: '',
      thumbDataUrl: existingThumbUrl || '',
    });
  }
  if (
    !sourceImageUrl.startsWith('data:image/') ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return Promise.resolve({
      imageDataUrl: sourceImageUrl,
      thumbDataUrl: existingThumbUrl || '',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const fallbackResult = {
      imageDataUrl: sourceImageUrl,
      thumbDataUrl: existingThumbUrl || '',
    };
    const timer = setTimeout(() => finish(fallbackResult), 4000);

    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const imageDataUrl =
          w > FULL_IMAGE_MAX_DIM || h > FULL_IMAGE_MAX_DIM
            ? renderScaledJpegDataUrl(
                img,
                FULL_IMAGE_MAX_DIM,
                FULL_IMAGE_JPEG_QUALITY
              )
            : sourceImageUrl;
        const thumbDataUrl =
          existingThumbUrl && existingThumbUrl.startsWith('data:image/')
            ? existingThumbUrl
            : renderScaledJpegDataUrl(
                img,
                THUMB_IMAGE_MAX_DIM,
                THUMB_IMAGE_JPEG_QUALITY
              );
        finish({ imageDataUrl, thumbDataUrl });
      } catch {
        finish(fallbackResult);
      }
    };
    img.onerror = () => finish(fallbackResult);
    img.src = sourceImageUrl;
  });
}

/**
 * Recompresses an existing JPEG/PNG data URL to fit within target max dimensions and JPEG quality.
 * Used when merging multiple photos into a single machine record to stay safely under Firestore's 1 MiB limit.
 */
export function recompressDataUrl(dataUrl, maxDim = 850, quality = 0.72) {
  if (
    typeof dataUrl !== 'string' ||
    !dataUrl.startsWith('data:image/') ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return Promise.resolve(dataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(16, Math.round(width * ratio));
          height = Math.max(16, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Pripraví uloženú fotku stroja (`data:image/...` alebo vzdialenú HTTPS URL z Firebase Storage)
 * do podoby `{ aiBase64, mimeType, cropImageBase64, cropMimeType }` vhodnej pre opätovnú AI identifikáciu.
 */
export async function imageUrlToAiBase64(photoUrl) {
  if (typeof photoUrl !== 'string' || !photoUrl.trim()) {
    throw new Error('Karta stroja nemá uloženú fotografiu.');
  }
  const trimmed = photoUrl.trim();

  if (trimmed.startsWith('data:image/')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx < 0) {
      throw new Error('Fotografia má neplatný formát.');
    }
    const header = trimmed.slice(5, commaIdx);
    let base64 = trimmed.slice(commaIdx + 1).trim();
    const mimeMatch = header.match(/^([^;]+)/);
    let mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

    if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
      try {
        const pair = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            try {
              resolve(buildAiImagePairFromImage(img));
            } catch (err) {
              reject(err);
            }
          };
          img.onerror = () => reject(new Error('Image decode failed'));
          img.src = trimmed;
        });
        if (pair?.aiBase64) {
          return pair;
        }
      } catch {
        // Fallback na priame dekódovanie nižšie
      }
    }

    if (base64.length > AI_SAFE_COMBINED_BASE64_CHARS) {
      const shrunk = await recompressDataUrl(
        trimmed,
        AI_IMAGE_MIN_DIM,
        AI_IMAGE_JPEG_QUALITY
      );
      const shrunkIdx = shrunk.indexOf(',');
      if (shrunkIdx > 0) {
        base64 = shrunk.slice(shrunkIdx + 1).trim();
        mimeType = 'image/jpeg';
      }
    }

    if (!base64) {
      throw new Error('Fotografia je prázdna.');
    }
    return {
      aiBase64: base64,
      mimeType,
      cropImageBase64: null,
      cropMimeType: null,
    };
  }

  // Vzdialená URL (napr. Firebase Storage): najprv skús fetch -> blob -> compressImageFile
  if (typeof fetch === 'function') {
    try {
      const res = await fetch(trimmed, { mode: 'cors' });
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
            const compressed = await compressImageFile(blob);
            if (compressed?.aiBase64) {
              return {
                aiBase64: compressed.aiBase64,
                mimeType: compressed.mimeType || 'image/jpeg',
                cropImageBase64: compressed.cropImageBase64 || null,
                cropMimeType: compressed.cropMimeType || null,
              };
            }
          }
          // Fallback bez DOM Canvasu (napr. v testoch): FileReader / arrayBuffer
          const buf = await blob.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
          }
          return {
            aiBase64: btoa(binary),
            mimeType: blob.type || 'image/jpeg',
            cropImageBase64: null,
            cropMimeType: null,
          };
        }
      }
    } catch {
      // Pokračuj na fallback cez <img crossOrigin="anonymous">
    }
  }

  if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const pair = buildAiImagePairFromImage(img);
          if (!pair?.aiBase64) {
            reject(new Error('Nepodarilo sa pripraviť fotografiu na opätovnú analýzu.'));
            return;
          }
          resolve(pair);
        } catch {
          reject(
            new Error(
              'Nepodarilo sa načítať uloženú fotku pre opätovnú identifikáciu (skontroluj pripojenie).'
            )
          );
        }
      };
      img.onerror = () =>
        reject(
          new Error(
            'Nepodarilo sa načítať uloženú fotku pre opätovnú identifikáciu (skontroluj pripojenie).'
          )
        );
      img.src = trimmed;
    });
  }

  throw new Error('Nepodarilo sa načítať uloženú fotku pre opätovnú identifikáciu.');
}

const DUAL_PHOTO_RECOMPRESS_STEPS = [
  { maxDim: 1024, quality: 0.78 },
  { maxDim: 896, quality: 0.7 },
  { maxDim: 768, quality: 0.62 },
  { maxDim: 640, quality: 0.55 },
];

/**
 * Zabezpečí, že pri odosielaní 2 fotografií do `/api/identify` sa kombinovaná veľkosť Base64
 * bezpečne zmestí pod limit 3 MB (Vercel limit 4,5 MB). Ak prekračuje limit, postupne
 * zmenší rozlíšenie/kvalitu oboch obrázkov.
 */
export async function prepareDualPhotoAiPayloads({
  primaryDataUrl = '',
  primaryBase64 = '',
  primaryMimeType = 'image/jpeg',
  secondaryDataUrl = '',
  secondaryBase64 = '',
  secondaryMimeType = 'image/jpeg',
  maxBytes = AI_MAX_JSON_PAYLOAD_BYTES,
  recompressFn = recompressDataUrl,
} = {}) {
  const safeBudget = Math.max(256_000, Number(maxBytes) - AI_JSON_OVERHEAD_RESERVE_BYTES);
  let pB64 = String(primaryBase64 || '').trim();
  let pMime = primaryMimeType || 'image/jpeg';
  let sB64 = String(secondaryBase64 || '').trim();
  let sMime = secondaryMimeType || 'image/jpeg';

  if (!sB64 || pB64.length + sB64.length <= safeBudget) {
    return {
      aiBase64: pB64,
      mimeType: pMime,
      secondaryImageBase64: sB64 || null,
      secondaryMimeType: sB64 ? sMime : null,
      downscaled: false,
    };
  }

  const pSource =
    primaryDataUrl && primaryDataUrl.startsWith('data:image/')
      ? primaryDataUrl
      : pB64
      ? `data:${pMime};base64,${pB64}`
      : '';
  const sSource =
    secondaryDataUrl && secondaryDataUrl.startsWith('data:image/')
      ? secondaryDataUrl
      : sB64
      ? `data:${sMime};base64,${sB64}`
      : '';

  let downscaled = false;
  for (const step of DUAL_PHOTO_RECOMPRESS_STEPS) {
    if (pB64.length + sB64.length <= safeBudget) break;
    const [nextP, nextS] = await Promise.all([
      pSource ? recompressFn(pSource, step.maxDim, step.quality) : Promise.resolve(''),
      sSource ? recompressFn(sSource, step.maxDim, step.quality) : Promise.resolve(''),
    ]);
    const nextPB64 = typeof nextP === 'string' && nextP.includes(',') ? nextP.split(',')[1].trim() : '';
    const nextSB64 = typeof nextS === 'string' && nextS.includes(',') ? nextS.split(',')[1].trim() : '';
    if (nextPB64 && nextPB64.length < pB64.length) {
      pB64 = nextPB64;
      pMime = 'image/jpeg';
      downscaled = true;
    }
    if (nextSB64 && nextSB64.length < sB64.length) {
      sB64 = nextSB64;
      sMime = 'image/jpeg';
      downscaled = true;
    }
  }

  return {
    aiBase64: pB64,
    mimeType: pMime,
    secondaryImageBase64: sB64 || null,
    secondaryMimeType: sB64 ? sMime : null,
    downscaled,
  };
}

