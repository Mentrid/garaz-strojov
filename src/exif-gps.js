import exifr from 'exifr';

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

/**
 * Compresses an uploaded/captured image into a crisp JPEG data URL for IndexedDB
 * and returns a smaller base64 payload for fast Gemini Vision API calls.
 */
export function compressImageFile(fileOrBlob, maxDim = 1150, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      // Guarantee photoDataUrl stays safely below Cloud Firestore 1 MiB document limit
      if (dataUrl.length > 750000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.66);
      }

      // High-clarity payload for accurate Gemini Vision brand & model identification
      const aiMax = 1280;
      let aw = img.width;
      let ah = img.height;
      if (aw > aiMax || ah > aiMax) {
        const r2 = Math.min(aiMax / aw, aiMax / ah);
        aw = Math.round(aw * r2);
        ah = Math.round(ah * r2);
      }
      const aiCanvas = document.createElement('canvas');
      aiCanvas.width = aw;
      aiCanvas.height = ah;
      aiCanvas.getContext('2d').drawImage(img, 0, 0, aw, ah);
      const aiDataUrl = aiCanvas.toDataURL('image/jpeg', 0.86);
      const base64 = aiDataUrl.split(',')[1];

      resolve({
        photoDataUrl: dataUrl,
        aiBase64: base64,
        mimeType: 'image/jpeg',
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
