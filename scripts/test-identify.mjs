#!/usr/bin/env node
/**
 * Lokálny CLI testovací skript pre kompletný pipeline identifikácie stroja:
 *   1. Kontrola kvality a príprava obrázka (podľa pravidiel src/image-quality.js a src/exif-gps.js)
 *   2. Percepčný hash dHash (src/utils/imageHash.js) + voliteľné porovnanie s druhou fotkou
 *   3. AI identifikácia cez reálny api/identify.js (rovnaký prompt, model, JSON schéma a post-processing;
 *      lokálne obídené iba overenie Firebase tokenu a zápis do Firestore daily_limits)
 *   4. Overenie kategorizácie oproti 2-úrovňovej taxonómii v src/categories.js
 *
 * Použitie:
 *   node scripts/test-identify.mjs <cesta-k-fotke> [druha-fotka-na-porovnanie-dHash] [--no-crop]
 *   GEMINI_API_KEY=... node scripts/test-identify.mjs ./test-foto.jpg
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import identifyHandler, { PRIMARY_MODEL } from '../api/identify.js';
import {
  CATEGORY_GROUPS,
  GROUP_IDS,
  ALL_SUBCATEGORY_NAMES,
  getGroupById,
  getSubcategoryMeta,
} from '../src/categories.js';
import {
  AI_IMAGE_MAX_DIM,
  AI_IMAGE_JPEG_QUALITY,
  AI_FOCUS_CROP_MAX_DIM,
  AI_FOCUS_CROP_JPEG_QUALITY,
  AI_FOCUS_CROP_RATIO,
  AI_FOCUS_CROP_MIN_SOURCE_DIM,
  AI_MAX_JSON_PAYLOAD_BYTES,
} from '../src/exif-gps.js';
import {
  DHASH_WIDTH,
  DHASH_HEIGHT,
  DUPLICATE_DHASH_THRESHOLD,
  computeDHashFromRgba,
  hammingDistance,
} from '../src/utils/imageHash.js';
import { LOCAL_RETRY_HINTS } from '../src/image-quality.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Prahové hodnoty identické so src/image-quality.js
const MAX_ANALYSIS_DIM = 256;
const DARK_MEAN_HARD = 18;
const DARK_MEAN_FLAT = 26;
const BRIGHT_MEAN_HARD = 244;
const BRIGHT_MEAN_FLAT = 236;
const FLAT_STDDEV_THRESHOLD = 12;
const EXTREME_FLAT_STDDEV = 7;
const LAPLACIAN_BLUR_THRESHOLD = 14;

function loadProjectEnv() {
  const preExistingKeys = new Set(Object.keys(process.env));
  const loaded = [];
  for (const name of ['.env', '.env.local']) {
    const fullPath = path.join(ROOT_DIR, name);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (preExistingKeys.has(key)) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
    loaded.push(name);
  }
  return loaded;
}

function detectMimeType(filePath, buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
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

function evaluateImageQualityFromRgba(rgba, width, height) {
  const totalPixels = width * height;
  if (width < 16 || height < 16 || rgba.length < totalPixels * 4) {
    return {
      ok: false,
      reason: 'too_blurry',
      status: 'blurry',
      retryHint: LOCAL_RETRY_HINTS.too_blurry,
      metrics: { meanBrightness: 0, brightnessStdDev: 0, sharpness: 0 },
    };
  }

  const gray = new Float32Array(totalPixels);
  let sumLuma = 0;
  let sumLumaSq = 0;
  for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
    const luma = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    gray[i] = luma;
    sumLuma += luma;
    sumLumaSq += luma * luma;
  }

  const meanBrightness = sumLuma / totalPixels;
  const brightnessStdDev = Math.sqrt(
    Math.max(0, sumLumaSq / totalPixels - meanBrightness * meanBrightness)
  );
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
}

/**
 * Node ekvivalent browser Canvas operácií cez Python3 + Pillow (ak je dostupný):
 * - zistí originálne rozmery,
 * - vygeneruje 256px RGBA pre presnú kontrolu kvality podľa src/image-quality.js,
 * - vygeneruje 9×8 RGBA pre presný dHash podľa src/utils/imageHash.js,
 * - pripraví max 1280px JPEG @ 0.82 + stredový Focus Crop (58 %, max 1024px @ 0.85) podľa src/exif-gps.js.
 */
function inspectAndPrepareImageWithPillow(imagePath, { enableCrop = true } = {}) {
  const pyCode = `
import base64, io, json, sys
from PIL import Image, ImageOps

path = sys.argv[1]
max_q = int(sys.argv[2])
dhash_w = int(sys.argv[3])
dhash_h = int(sys.argv[4])
main_max = int(sys.argv[5])
main_q_init = int(sys.argv[6])
crop_max = int(sys.argv[7])
crop_q_init = int(sys.argv[8])
crop_ratio = float(sys.argv[9])
crop_min_dim = int(sys.argv[10])
max_payload_bytes = int(sys.argv[11])
enable_crop = sys.argv[12] == "1"

img = ImageOps.exif_transpose(Image.open(path))
orig_w, orig_h = img.size
rgb = img.convert("RGB")

# 1. Quality 256px RGBA
qw, qh = orig_w, orig_h
if qw > max_q or qh > max_q:
    ratio = min(max_q / qw, max_q / qh)
    qw = max(16, round(qw * ratio))
    qh = max(16, round(qh * ratio))
q_rgba = rgb.resize((qw, qh), Image.Resampling.BILINEAR).convert("RGBA").tobytes()

# 2. dHash 9x8 RGBA
d_rgba = rgb.resize((dhash_w, dhash_h), Image.Resampling.LANCZOS).convert("RGBA").tobytes()

# 3. AI payload: main (max 1280px @ 82) + optional center Focus Crop (58%, max 1024px @ 85)
def encode_resized(pil_img, target_max, quality):
    w, h = pil_img.size
    if w > target_max or h > target_max:
        ratio = min(target_max / w, target_max / h)
        w = max(16, round(w * ratio))
        h = max(16, round(h * ratio))
    resized = pil_img.resize((w, h), Image.Resampling.LANCZOS) if (w != pil_img.size[0] or h != pil_img.size[1]) else pil_img
    buf = io.BytesIO()
    resized.save(buf, format="JPEG", quality=quality, optimize=True)
    return w, h, base64.b64encode(buf.getvalue()).decode("ascii")

should_crop = enable_crop and (orig_w >= crop_min_dim or orig_h >= crop_min_dim)
cropped_pil = None
if should_crop:
    sw = max(1, min(orig_w, round(orig_w * crop_ratio)))
    sh = max(1, min(orig_h, round(orig_h * crop_ratio)))
    sx = max(0, (orig_w - sw) // 2)
    sy = max(0, (orig_h - sh) // 2)
    cropped_pil = rgb.crop((sx, sy, sx + sw, sy + sh))

safe_b64_limit = max_payload_bytes - 65536
quality_steps = [
    (main_q_init, crop_q_init),
    (76, 78),
    (70, 72),
    (64, 66),
    (56, 58),
]

ai_w = ai_h = 0
ai_b64 = ""
crop_w = crop_h = None
crop_b64 = None

for mq, cq in quality_steps:
    ai_w, ai_h, ai_b64 = encode_resized(rgb, main_max, mq)
    if cropped_pil is not None:
        crop_w, crop_h, crop_b64 = encode_resized(cropped_pil, crop_max, cq)
    else:
        crop_w = crop_h = None
        crop_b64 = None
    total_len = len(ai_b64) + (len(crop_b64) if crop_b64 else 0)
    if total_len <= safe_b64_limit:
        break

if crop_b64 and (len(ai_b64) + len(crop_b64) > safe_b64_limit):
    crop_w = crop_h = None
    crop_b64 = None

print(json.dumps({
    "origWidth": orig_w,
    "origHeight": orig_h,
    "qualityWidth": qw,
    "qualityHeight": qh,
    "qualityRgbaB64": base64.b64encode(q_rgba).decode("ascii"),
    "dhashRgbaB64": base64.b64encode(d_rgba).decode("ascii"),
    "aiWidth": ai_w,
    "aiHeight": ai_h,
    "aiBase64": ai_b64,
    "aiMimeType": "image/jpeg",
    "cropWidth": crop_w,
    "cropHeight": crop_h,
    "cropImageBase64": crop_b64,
    "cropMimeType": "image/jpeg" if crop_b64 else None,
}))
`;

  try {
    const out = execFileSync(
      'python3',
      [
        '-c',
        pyCode,
        imagePath,
        String(MAX_ANALYSIS_DIM),
        String(DHASH_WIDTH),
        String(DHASH_HEIGHT),
        String(AI_IMAGE_MAX_DIM),
        String(Math.round(AI_IMAGE_JPEG_QUALITY * 100)),
        String(AI_FOCUS_CROP_MAX_DIM),
        String(Math.round(AI_FOCUS_CROP_JPEG_QUALITY * 100)),
        String(AI_FOCUS_CROP_RATIO),
        String(AI_FOCUS_CROP_MIN_SOURCE_DIM),
        String(AI_MAX_JSON_PAYLOAD_BYTES),
        enableCrop ? '1' : '0',
      ],
      { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const data = JSON.parse(out);
    return {
      usedPillow: true,
      origWidth: data.origWidth,
      origHeight: data.origHeight,
      qualityWidth: data.qualityWidth,
      qualityHeight: data.qualityHeight,
      qualityRgba: Buffer.from(data.qualityRgbaB64, 'base64'),
      dhashRgba: Buffer.from(data.dhashRgbaB64, 'base64'),
      aiWidth: data.aiWidth,
      aiHeight: data.aiHeight,
      aiBase64: data.aiBase64,
      aiMimeType: data.aiMimeType,
      cropWidth: data.cropWidth,
      cropHeight: data.cropHeight,
      cropImageBase64: data.cropImageBase64 || null,
      cropMimeType: data.cropMimeType || null,
    };
  } catch {
    return null;
  }
}

function validateTaxonomy(result) {
  if (!result || typeof result !== 'object') {
    return { valid: false, details: 'Chýba objekt result.' };
  }
  if (result.status !== 'ok' || result.isMachine === false) {
    return {
      valid: true,
      skipped: true,
      details: `Stav je "${result.status || 'not_a_machine'}" (ne-stroj / rozmazaná fotka) – kategorizácia sa nevyžaduje.`,
    };
  }

  const groupValid = GROUP_IDS.includes(result.group);
  const categoryValid = ALL_SUBCATEGORY_NAMES.includes(result.category);
  const groupObj = getGroupById(result.group);
  const pairMatches = Boolean(
    groupObj && groupObj.subcategories.some((sub) => sub.name === result.category)
  );
  const subMeta = getSubcategoryMeta(result.category);

  return {
    valid: groupValid && categoryValid && pairMatches,
    skipped: false,
    group: result.group,
    groupTitle: groupObj?.label || groupObj?.title || '(neznáma skupina)',
    category: result.category,
    subcategoryIcon: subMeta?.icon || '',
    groupValid,
    categoryValid,
    pairMatches,
  };
}

function printDivider(title) {
  console.log(`\n══════════════════════════════════════════════════════════════`);
  console.log(` ${title}`);
  console.log(`══════════════════════════════════════════════════════════════`);
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const disableCrop = rawArgs.includes('--no-crop');
  const args = rawArgs.filter((a) => !a.startsWith('--'));
  const photoArg = args[0];
  const comparePhotoArg = args[1] || '';

  if (!photoArg) {
    console.error(
      'Použitie: node scripts/test-identify.mjs <cesta-k-fotke> [druha-fotka-pre-dHash] [--no-crop]'
    );
    process.exit(1);
  }

  const imagePath = path.resolve(process.cwd(), photoArg);
  if (!fs.existsSync(imagePath)) {
    console.error(`Súbor neexistuje: ${imagePath}`);
    process.exit(1);
  }

  const loadedEnvFiles = loadProjectEnv();
  const rawBuffer = fs.readFileSync(imagePath);
  const rawMimeType = detectMimeType(imagePath, rawBuffer);

  printDivider('0. KONFIGURÁCIA A VSTUP');
  console.log(`Fotografia:       ${imagePath}`);
  console.log(`Veľkosť súboru:   ${(rawBuffer.length / 1024).toFixed(1)} kB (${rawMimeType})`);
  console.log(
    `Načítané .env:    ${loadedEnvFiles.length > 0 ? loadedEnvFiles.join(', ') : '(žiadne .env / .env.local v repozitári)'}`
  );
  console.log(
    `GEMINI_API_KEY:   ${process.env.GEMINI_API_KEY ? 'nastavený ✓' : 'CHÝBA ✗ (nastav v .env.local alebo ako env premennú)'}`
  );
  console.log(
    `REBRICKABLE_KEY:  ${process.env.REBRICKABLE_API_KEY ? 'nastavený ✓ (overovanie LEGO katalógu aktívne)' : 'nenastavený (voliteľný pre LEGO katalóg)'}`
  );
  console.log(`AI model:         ${PRIMARY_MODEL} (z api/identify.js)`);
  console.log(
    `Focus Crop režim: ${disableCrop ? 'vypnutý (--no-crop, spätná kompatibilita 1 obrázok)' : `aktívny (stredových ${Math.round(AI_FOCUS_CROP_RATIO * 100)} %, max ${AI_FOCUS_CROP_MAX_DIM} px)`}`
  );

  // -------------------------------------------------------------------------
  // KROK 1: Kontrola kvality a príprava obrázka
  // -------------------------------------------------------------------------
  printDivider('1. KONTROLA KVALITY A PRÍPRAVA OBRÁZKA (src/image-quality.js)');
  const prepared = inspectAndPrepareImageWithPillow(imagePath, {
    enableCrop: !disableCrop,
  });

  let aiBase64 = rawBuffer.toString('base64');
  let aiMimeType = rawMimeType;
  let cropImageBase64 = null;
  let cropMimeType = null;
  let primaryHash = '';

  if (prepared) {
    aiBase64 = prepared.aiBase64;
    aiMimeType = prepared.aiMimeType;
    cropImageBase64 = prepared.cropImageBase64 || null;
    cropMimeType = prepared.cropMimeType || null;
    const quality = evaluateImageQualityFromRgba(
      prepared.qualityRgba,
      prepared.qualityWidth,
      prepared.qualityHeight
    );
    const mainKb = ((aiBase64.length * 3) / 4 / 1024).toFixed(1);
    const cropKb = cropImageBase64
      ? ((cropImageBase64.length * 3) / 4 / 1024).toFixed(1)
      : null;
    console.log(`Originálne rozmery: ${prepared.origWidth} × ${prepared.origHeight} px`);
    console.log(
      `AI hlavný (JPEG):   ${prepared.aiWidth} × ${prepared.aiHeight} px (${mainKb} kB)`
    );
    if (cropImageBase64) {
      console.log(
        `AI Focus Crop:      ${prepared.cropWidth} × ${prepared.cropHeight} px (${cropKb} kB)`
      );
    } else {
      console.log(
        `AI Focus Crop:      nevytvorený (${
          disableCrop
            ? 'vypnuté prepínačom --no-crop'
            : `obrázok menší ako ${AI_FOCUS_CROP_MIN_SOURCE_DIM} px alebo prekročený limit`
        })`
      );
    }
    console.log(
      `Metriky kvality:    jas=${quality.metrics.meanBrightness}, stddev=${quality.metrics.brightnessStdDev}, ostrosť(Laplacian)=${quality.metrics.sharpness}`
    );
    console.log(
      `Výsledok kvality:   ${
        quality.ok
          ? 'OK ✓ (prešlo lokálnou kontrolou)'
          : `ZAMIETNUTÉ ✗ (${quality.reason} – ${quality.retryHint})`
      }`
    );
  } else {
    console.log(
      'Poznámka:           Kontrola kvality cez Canvas/Pillow preskočená (v Node bez Pillow); odosielam originálny obrázok.'
    );
  }

  // -------------------------------------------------------------------------
  // KROK 2: Percepčný hash (dHash)
  // -------------------------------------------------------------------------
  printDivider('2. PERCEPČNÝ HASH dHash (src/utils/imageHash.js)');
  if (prepared?.dhashRgba) {
    primaryHash = computeDHashFromRgba(
      prepared.dhashRgba,
      DHASH_WIDTH,
      DHASH_HEIGHT
    );
    console.log(`dHash (9×8, 64-bit): ${primaryHash}`);

    if (comparePhotoArg) {
      const comparePath = path.resolve(process.cwd(), comparePhotoArg);
      if (!fs.existsSync(comparePath)) {
        console.log(`Druhá fotka neexistuje: ${comparePath}`);
      } else {
        const prepared2 = inspectAndPrepareImageWithPillow(comparePath, {
          enableCrop: false,
        });
        if (prepared2?.dhashRgba) {
          const secondHash = computeDHashFromRgba(
            prepared2.dhashRgba,
            DHASH_WIDTH,
            DHASH_HEIGHT
          );
          const dist = hammingDistance(primaryHash, secondHash);
          const simPct = Math.round(((64 - dist) / 64) * 100);
          const isDup = dist <= DUPLICATE_DHASH_THRESHOLD;
          console.log(`Porovnanie s:        ${comparePath}`);
          console.log(`Druhý dHash:         ${secondHash}`);
          console.log(
            `Hammingova vzdial.:  ${dist}/64 bitov (zhoda ${simPct} %, prah <= ${DUPLICATE_DHASH_THRESHOLD}) -> ${
              isDup
                ? 'DUPLIKÁT (AI by sa v aplikácii nezavolala)'
                : 'INÝ ZÁBER (pokračuje na Gemini API)'
            }`
          );
        }
      }
    }
  } else {
    console.log(
      'Poznámka:            Výpočet dHash preskočený (v Node bez Canvas/Pillow).'
    );
  }

  // -------------------------------------------------------------------------
  // KROK 3: AI identifikácia (reálny api/identify.js – dvojkrokový pipeline)
  // -------------------------------------------------------------------------
  printDivider(`3. AI IDENTIFIKÁCIA (api/identify.js -> ${PRIMARY_MODEL}, 2-step)`);

  if (!(process.env.GEMINI_API_KEY || '').trim()) {
    console.log('✗ Chýba GEMINI_API_KEY – AI volanie sa nemohlo spustiť.');
    console.log(
      '  Doplň GEMINI_API_KEY do .env.local alebo spusti: GEMINI_API_KEY="tvoj-kluc" node scripts/test-identify.mjs ' +
        photoArg
    );
    process.exit(2);
  }

  const origFetch = globalThis.fetch;
  const geminiCalls = [];
  const rebrickableCalls = [];

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    // Lokálne obídenie Firebase ID tokenu (vráti unlimited admin účet, takže api/identify.js
    // automaticky obíde Firestore daily_limits bez potreby FIREBASE_SERVICE_ACCOUNT).
    if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [{ localId: 'local-cli-tester', email: 'ipistej@gmail.com' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (u.includes('rebrickable.com/api/v3/lego')) {
      const t0 = performance.now();
      const res = await origFetch(url, init);
      const bodyText = await res.text();
      const latencyMs = Math.round(performance.now() - t0);
      rebrickableCalls.push({
        url: u,
        status: res.status,
        latencyMs,
      });
      return new Response(bodyText, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    }

    if (u.includes('generativelanguage.googleapis.com')) {
      let imageCount = 0;
      try {
        const reqJson = JSON.parse(init?.body || '{}');
        imageCount = (reqJson?.contents?.[0]?.parts || []).filter((p) =>
          Boolean(p?.inlineData)
        ).length;
      } catch {
        imageCount = 0;
      }
      const hasImage = imageCount > 0;
      const t0 = performance.now();
      const res = await origFetch(url, init);
      const bodyText = await res.text();
      const latencyMs = Math.round(performance.now() - t0);

      let candidateText = '';
      try {
        const parsedRaw = JSON.parse(bodyText);
        const parts = parsedRaw?.candidates?.[0]?.content?.parts || [];
        candidateText = parts
          .filter((p) => typeof p?.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('\n');
      } catch {
        candidateText = '';
      }

      geminiCalls.push({
        index: geminiCalls.length + 1,
        hasImage,
        imageCount,
        status: res.status,
        latencyMs,
        candidateText,
        bodyText,
      });

      return new Response(bodyText, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    }

    return origFetch(url, init);
  };

  const mockResState = { statusCode: 200, headers: {}, body: null };
  const mockRes = {
    setHeader(k, v) {
      mockResState.headers[k] = v;
    },
    status(code) {
      mockResState.statusCode = code;
      return this;
    },
    json(payload) {
      mockResState.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };

  const requestBody = {
    imageBase64: aiBase64,
    mimeType: aiMimeType,
    ...(cropImageBase64
      ? {
          cropImageBase64,
          cropMimeType: cropMimeType || 'image/jpeg',
        }
      : {}),
  };

  const totalStart = performance.now();
  try {
    await identifyHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer local-cli-bypass-token' },
        body: requestBody,
      },
      mockRes
    );
  } finally {
    globalThis.fetch = origFetch;
  }
  const totalElapsedMs = Math.round(performance.now() - totalStart);

  const apiPayload = mockResState.body;
  const usedModel = apiPayload?.modelUsed || apiPayload?.usedModel || PRIMARY_MODEL;
  const pipe = apiPayload?.pipeline || null;
  const inputImagesDiag = apiPayload?.inputImages || pipe?.inputImages || null;

  console.log(`Použitý model:       ${usedModel}`);
  if (inputImagesDiag) {
    console.log(
      `Vstupné obrázky:     ${
        inputImagesDiag.focusCropUsed
          ? `Focus Crop ✓ (hlavný ${inputImagesDiag.mainImageKb} KB + výrez ${inputImagesDiag.cropImageKb} KB = ${inputImagesDiag.totalImageKb} KB)`
          : `Bez výrezu (hlavný ${inputImagesDiag.mainImageKb} KB)`
      }`
    );
  }
  console.log(`Počet Gemini volaní: ${geminiCalls.length}`);
  for (const call of geminiCalls) {
    const imgLabel = call.hasImage
      ? `Krok 1 – ${call.imageCount} ${call.imageCount === 1 ? 'obrázok' : 'obrázky (celý + Focus Crop)'}`
      : 'Krok 2 – iba text';
    console.log(
      `  • Volanie #${call.index} (${imgLabel}): ${call.latencyMs} ms, HTTP ${call.status}`
    );
  }
  if (pipe?.rebrickable) {
    const rb = pipe.rebrickable;
    console.log(
      `Krok 1b (Rebrickable): status=${rb.status}, metóda=${rb.method || '-'}, čas=${rb.durationMs ?? 0} ms, HTTP volaní=${rebrickableCalls.length}`
    );
    if (rb.matchedSet) {
      console.log(
        `  • Katalógová zhoda: ${rb.matchedSet.set_num} – ${rb.matchedSet.name} (séria: ${rb.matchedSet.theme_name || '-'}, rok: ${rb.matchedSet.year ?? '-'}, dielikov: ${rb.matchedSet.num_parts ?? '-'})`
      );
    } else if (rb.error) {
      console.log(`  • Chyba/fallback:  ${rb.error}`);
    }
  } else {
    console.log('Krok 1b (Rebrickable): nevolané (nie je LEGO hračka)');
  }
  if (pipe) {
    console.log(
      `Pipeline časy:       Krok 1 = ${pipe.step1Ms} ms, Krok 1b = ${pipe.rebrickableMs ?? 0} ms, Krok 2 = ${pipe.step2Ms} ms, Celkom = ${pipe.totalMs} ms (/api/identify HTTP ${mockResState.statusCode})`
    );
  } else {
    console.log(`Celkový čas:         ${totalElapsedMs} ms (/api/identify HTTP ${mockResState.statusCode})`);
  }

  // -------------------------------------------------------------------------
  // KROK 4: Kategorizácia (src/categories.js)
  // -------------------------------------------------------------------------
  printDivider('4. OVERENIE KATEGORIZÁCIE (src/categories.js)');
  const taxCheck = validateTaxonomy(apiPayload?.result);
  if (mockResState.statusCode !== 200) {
    console.log(`Preskočené – endpoint vrátil chybu HTTP ${mockResState.statusCode}.`);
  } else if (taxCheck.skipped) {
    console.log(taxCheck.details);
  } else {
    console.log(
      `Skupina (group):     ${taxCheck.group} (${taxCheck.groupTitle}) – ${taxCheck.groupValid ? 'platná ✓' : 'NEPLATNÁ ✗'}`
    );
    console.log(
      `Podkategória:        ${taxCheck.category} [${taxCheck.subcategoryIcon}] – ${taxCheck.categoryValid ? 'platná ✓' : 'NEPLATNÁ ✗'}`
    );
    console.log(
      `Zhoda stromu:        ${taxCheck.pairMatches ? 'OK ✓ (patrí do skupiny)' : 'NESEDÍ ✗'}`
    );
    console.log(
      `Definovaná taxonómia: ${CATEGORY_GROUPS.length} skupiny, ${ALL_SUBCATEGORY_NAMES.length} podkategórií`
    );
  }

  // -------------------------------------------------------------------------
  // KROK 5: Surové odpovede z Gemini (Krok 1 & Krok 2)
  // -------------------------------------------------------------------------
  printDivider('5. SUROVÉ ODPOVEDE Z GEMINI (KROK 1 & KROK 2)');
  if (geminiCalls.length === 0) {
    console.log('(žiadne volanie)');
  } else {
    for (const call of geminiCalls) {
      console.log(
        `--- Volanie #${call.index}: ${call.hasImage ? 'KROK 1 (Vízia s obrázkom)' : 'KROK 2 (Kategorizácia a texty bez obrázka)'} [${call.latencyMs} ms, HTTP ${call.status}] ---`
      );
      console.log(call.candidateText || call.bodyText || '(prázdna odpoveď)');
    }
  }

  printDivider('6. NAPARSOVANÁ JSON ODPOVEĎ (/api/identify)');
  console.log(JSON.stringify(apiPayload, null, 2));

  printDivider('7. FINÁLNY VERDIKT');
  if (mockResState.statusCode !== 200) {
    console.log(`✗ CHYBA API (HTTP ${mockResState.statusCode}): ${apiPayload?.error || 'Neznáma chyba'}`);
    process.exit(1);
  }

  const r = apiPayload?.result || {};
  if (r.status === 'ok' && r.isMachine !== false) {
    const toyTag = r.isToyOrModel ? ' [HRAČKA / MODEL 🧸]' : ' [SKUTOČNÝ STROJ]';
    console.log(`✓ ROZPOZNANÝ STROJ: ${r.exactName || r.name || '(bez názvu)'}${toyTag}`);
    console.log(`  Kategória:        ${r.group} -> ${r.category}`);
    console.log(`  Istota:           ${apiPayload.confidence || r.confidence}`);
    if (r.legoInfo || r.legoSeries || r.legoSetNumber || r.legoReleaseYear) {
      console.log(
        `  LEGO katalóg:     ${r.legoInfo || '-'} (séria=${r.legoSeries ?? 'null'}, set=${r.legoSetNumber ?? 'null'}, rok=${r.legoReleaseYear ?? 'null'})`
      );
    }
    console.log(
      `  Model / čas:      ${usedModel} (Krok 1: ${pipe?.step1Ms ?? '-'} ms, Krok 1b: ${pipe?.rebrickableMs ?? 0} ms, Krok 2: ${pipe?.step2Ms ?? '-'} ms, celkom: ${totalElapsedMs} ms)`
    );
    if (r.shortDescription) {
      console.log(`  Popis:            ${r.shortDescription}`);
    }
  } else {
    console.log(
      `✗ ZAMIETNUTÉ (${r.status || 'not_a_machine'}): ${r.retryHint || 'Na fotke nebol rozpoznaný pracovný stroj.'}`
    );
    console.log(
      `  Model / čas:      ${usedModel} (Krok 1: ${pipe?.step1Ms ?? '-'} ms, Krok 2: ${pipe?.step2Ms ?? 0} ms, celkom: ${totalElapsedMs} ms)`
    );
  }
}

main().catch((err) => {
  console.error('Neočakávaná chyba testovacieho skriptu:', err);
  process.exit(1);
});
