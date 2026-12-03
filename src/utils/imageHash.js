import { getMachineEntries } from '../categories.js';

export const DHASH_WIDTH = 9;
export const DHASH_HEIGHT = 8;
export const DUPLICATE_DHASH_THRESHOLD = 10;

const POPCOUNT_NIBBLE = [
  0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4,
];

const HEX_16_RE = /^[0-9a-f]{16}$/i;
const BIN_64_RE = /^[01]{64}$/;

/**
 * Computes a 64-bit difference hash (dHash) as a 16-char lowercase hex string
 * from an array of 72 grayscale luminance values representing a 9×8 image.
 */
export function computeDHashFromGrayscale(
  grayPixels,
  width = DHASH_WIDTH,
  height = DHASH_HEIGHT
) {
  if (!grayPixels || grayPixels.length < width * height) return '';

  let hex = '';
  let nibble = 0;
  let bitInNibble = 0;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width - 1; x += 1) {
      const bit = grayPixels[rowOffset + x] > grayPixels[rowOffset + x + 1] ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitInNibble += 1;
      if (bitInNibble === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitInNibble = 0;
      }
    }
  }

  return hex;
}

/**
 * Computes a 64-bit difference hash (dHash) as a 16-char lowercase hex string
 * from raw RGBA pixel bytes (9×8×4 = 288 bytes).
 */
export function computeDHashFromRgba(
  rgbaPixels,
  width = DHASH_WIDTH,
  height = DHASH_HEIGHT
) {
  const pixelCount = width * height;
  if (!rgbaPixels || rgbaPixels.length < pixelCount * 4) return '';

  const gray = new Float32Array(pixelCount);
  for (let i = 0; i < pixelCount; i += 1) {
    const base = i * 4;
    gray[i] =
      0.299 * rgbaPixels[base] +
      0.587 * rgbaPixels[base + 1] +
      0.114 * rgbaPixels[base + 2];
  }
  return computeDHashFromGrayscale(gray, width, height);
}

/**
 * Pure JS perceptual difference hash (dHash) from an HTMLImageElement,
 * HTMLCanvasElement, or ImageBitmap: resizes to 9×8 px grayscale, compares
 * adjacent horizontal pixels in each row, and returns a 64-bit hex string (16 chars).
 */
export function computeDHash(imageElementOrCanvas) {
  if (!imageElementOrCanvas || typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = DHASH_WIDTH;
    canvas.height = DHASH_HEIGHT;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';

    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.drawImage(imageElementOrCanvas, 0, 0, DHASH_WIDTH, DHASH_HEIGHT);
    const { data } = ctx.getImageData(0, 0, DHASH_WIDTH, DHASH_HEIGHT);
    return computeDHashFromRgba(data, DHASH_WIDTH, DHASH_HEIGHT);
  } catch {
    return '';
  }
}

/**
 * Loads a data URL into an Image element and computes its 64-bit dHash.
 */
export function computeDHashFromDataUrl(dataUrl) {
  if (
    typeof dataUrl !== 'string' ||
    !dataUrl.startsWith('data:image/') ||
    typeof Image === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return Promise.resolve('');
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (hash) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(hash);
    };
    const timer = setTimeout(() => finish(''), 3000);

    const img = new Image();
    img.onload = () => finish(computeDHash(img));
    img.onerror = () => finish('');
    img.src = dataUrl;
  });
}

function normalizeHashToHex16(rawHash) {
  if (typeof rawHash !== 'string') return '';
  const trimmed = rawHash.trim();
  if (HEX_16_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (BIN_64_RE.test(trimmed)) {
    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(trimmed.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  }
  return '';
}

/**
 * Returns the Hamming distance (number of differing bits, 0 to 64) between
 * two 64-bit dHash values (supports 16-char hex or 64-char binary strings).
 * Returns 64 if either hash is missing or malformed.
 */
export function hammingDistance(hash1, hash2) {
  const h1 = normalizeHashToHex16(hash1);
  const h2 = normalizeHashToHex16(hash2);
  if (!h1 || !h2) return 64;

  let distance = 0;
  for (let i = 0; i < 16; i += 1) {
    const n1 = parseInt(h1[i], 16);
    const n2 = parseInt(h2[i], 16);
    distance += POPCOUNT_NIBBLE[n1 ^ n2];
  }
  return distance;
}

/**
 * Finds the closest saved machine photo whose `imageHash` is within
 * `threshold` bits (default `<= 10`) of `candidateHash`.
 */
export function findDuplicateMachineByHash(
  machines = [],
  candidateHash = '',
  threshold = DUPLICATE_DHASH_THRESHOLD
) {
  const normalizedCandidate = normalizeHashToHex16(candidateHash);
  if (!normalizedCandidate || !Array.isArray(machines) || machines.length === 0) {
    return null;
  }

  let bestMatch = null;

  for (const machine of machines) {
    if (!machine || !machine.id) continue;
    const entries = getMachineEntries(machine);

    if (entries.length > 0) {
      for (let idx = 0; idx < entries.length; idx += 1) {
        const entry = entries[idx];
        const entryHash =
          entry?.imageHash || (idx === 0 ? machine.imageHash : '') || '';
        if (!entryHash) continue;
        const distance = hammingDistance(normalizedCandidate, entryHash);
        if (
          distance <= threshold &&
          (!bestMatch || distance < bestMatch.distance)
        ) {
          bestMatch = {
            machine,
            entry,
            entryIndex: idx,
            matchedHash: normalizeHashToHex16(entryHash),
            distance,
          };
        }
      }
    } else if (machine.imageHash) {
      const distance = hammingDistance(normalizedCandidate, machine.imageHash);
      if (
        distance <= threshold &&
        (!bestMatch || distance < bestMatch.distance)
      ) {
        bestMatch = {
          machine,
          entry: {
            id: `entry-${machine.id}-0`,
            photo: machine.imageUrl || machine.photo || '',
            imageUrl: machine.imageUrl || machine.photo || '',
            thumbUrl: machine.thumbUrl || '',
            imageHash: machine.imageHash,
          },
          entryIndex: 0,
          matchedHash: normalizeHashToHex16(machine.imageHash),
          distance,
        };
      }
    }
  }

  return bestMatch;
}
