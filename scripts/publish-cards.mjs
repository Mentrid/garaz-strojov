#!/usr/bin/env node
/**
 * Produkčný lokálny konverzný a publikovací skript pre `.webp` karty v `public/cards/art/`.
 * Čisté Node.js riešenie so `sharp` (bez závislosti na externom Pythone).
 *
 * Použitie:
 *   npm run cards:check                           (`--check-only`: offline kontrola WebP kariet + detekcia duplicít + prehľad 19×3)
 *   npm run assets:art                            (`--convert-only`: konverzia z raw_assets/art/ + kontrola)
 *   npm run cards:publish                         (plný tok: git pull -> sharp konverzia -> validácia + duplicity -> testy/build -> potvrdenie -> push)
 *   node scripts/publish-cards.mjs --check-only   (offline kontrola WebP kariet bez konverzie a bez git)
 *
 * Architektúra:
 *   - Exportované čisté/testovateľné funkcie bez volania git alebo siete:
 *       `parseWebpDimensions(buffer)`
 *       `validateCardFilename(filename, validCategoryIds)`
 *       `evaluateCardsDirectory(filesWithBuffers, validCategoryIds)`
 *       `detectVisualDuplicates(filesWithSources, options)`
 *       `convertImageBufferToCardWebp(inputBuffer, options)`
 *       `processRawArtDirectory(rawDir, outputDir, validCategoryIds)`
 *   - CLI tok (spúšťa sa len pri priamom spustení skriptu):
 *       1. `git pull --rebase --autostash origin main`
 *       2. Interná Node.js konverzia nových/zmenených obrázkov z `raw_assets/art/` cez `sharp` (1400×2100 px, lanczos3, sharpen, WebP q=90)
 *       3. Validácia všetkých `.webp` kariet v `public/cards/art/` (`1400 × 2100 px`, platný názov, kontrola vizuálnych duplicít)
 *       4. Overenie aplikácie cez `npm test` a `npm run build`
 *       5. Výpis `git status --short public/cards/art` + interaktívne potvrdenie `[a/N]`
 *          pred `git add public/cards/art`, `git commit -m "Update machine card illustrations"` a `git push origin main`
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { ALL_SUBCATEGORY_IDS } from '../src/categories.js';
import { MACHINE_TYPE_SPECS, SIZE_CLASS_ORDER } from '../src/cards.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..');
export const RAW_ART_DIR = path.join(REPO_ROOT, 'raw_assets', 'art');
export const CARDS_ART_DIR = path.join(REPO_ROOT, 'public', 'cards', 'art');

export const EXPECTED_WIDTH = 1400;
export const EXPECTED_HEIGHT = 2100;
export const WEBP_QUALITY = 90;
export const DEFAULT_DUPLICATE_DIFF_THRESHOLD = 2.0;
export const COMMIT_MESSAGE = 'Update machine card illustrations';

const CARD_BG_RGB = Object.freeze({ r: 0x15, g: 0x19, b: 0x21 });
const SUPPORTED_RAW_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const VALID_SIZE_TIERS = [...SIZE_CLASS_ORDER]; // ['small', 'medium', 'large']
const VALID_SIZE_SET = new Set(VALID_SIZE_TIERS);

const TIER_LABELS = Object.freeze({
  small: '1★ Bronz (small) ',
  medium: '2★ Oceľ  (medium)',
  large: '3★ Zlato (large) ',
});

/**
 * Dynamicky vráti zoznam platných ID kategórií kariet overených voči `src/categories.js`.
 */
export function getValidCardCategoryIds() {
  const validSubIds = new Set(ALL_SUBCATEGORY_IDS);
  return MACHINE_TYPE_SPECS.filter((spec) => {
    const id = typeof spec?.archetypeKey === 'string' ? spec.archetypeKey.trim() : '';
    return Boolean(id) && validSubIds.size > 0;
  }).map((spec) => spec.archetypeKey);
}

/**
 * Prečíta šírku a výšku priamo z binárnej hlavičky WebP (`VP8 `, `VP8L`, `VP8X`)
 * bez externých knižníc. Pri neplatnom alebo poškodenom súbore vráti `null`.
 */
export function parseWebpDimensions(input) {
  if (!input || !(Buffer.isBuffer(input) || input instanceof Uint8Array)) {
    return null;
  }
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buffer.length < 20) {
    return null;
  }

  const riff = buffer.toString('ascii', 0, 4);
  const webp = buffer.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || webp !== 'WEBP') {
    return null;
  }

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkType = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const payloadOffset = offset + 8;

    if (chunkType === 'VP8X') {
      if (chunkSize < 10 || payloadOffset + 10 > buffer.length) {
        return null;
      }
      const width =
        1 +
        (buffer[payloadOffset + 4] |
          (buffer[payloadOffset + 5] << 8) |
          (buffer[payloadOffset + 6] << 16));
      const height =
        1 +
        (buffer[payloadOffset + 7] |
          (buffer[payloadOffset + 8] << 8) |
          (buffer[payloadOffset + 9] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (chunkType === 'VP8 ') {
      if (chunkSize < 10 || payloadOffset + 10 > buffer.length) {
        return null;
      }
      if (
        buffer[payloadOffset + 3] !== 0x9d ||
        buffer[payloadOffset + 4] !== 0x01 ||
        buffer[payloadOffset + 5] !== 0x2a
      ) {
        return null;
      }
      const width = buffer.readUInt16LE(payloadOffset + 6) & 0x3fff;
      const height = buffer.readUInt16LE(payloadOffset + 8) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (chunkType === 'VP8L') {
      if (chunkSize < 5 || payloadOffset + 5 > buffer.length) {
        return null;
      }
      if (buffer[payloadOffset] !== 0x2f) {
        return null;
      }
      const bits = buffer.readUInt32LE(payloadOffset + 1);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }

    // RIFF chunky sú zarovnané na párny počet bajtov
    const paddedSize = chunkSize + (chunkSize % 2);
    if (paddedSize < 0 || payloadOffset + paddedSize <= offset) {
      break;
    }
    offset = payloadOffset + paddedSize;
  }

  return null;
}

/**
 * Overí názov súboru proti vzoru `<categoryId>_<small|medium|large>.webp` a platným ID kategóriám.
 * Záložné súbory `first_*.webp` označí ako ignorované fallbacky (`ignored: true, kind: 'fallback'`).
 */
export function validateCardFilename(
  filename,
  validCategoryIds = getValidCardCategoryIds()
) {
  const name = typeof filename === 'string' ? path.basename(filename.trim()) : '';
  if (!name || !name.toLowerCase().endsWith('.webp')) {
    return {
      valid: false,
      ignored: false,
      kind: 'invalid',
      filename: name,
      categoryId: null,
      sizeTier: null,
      reason: 'Súbor musí mať príponu .webp.',
    };
  }

  if (name.startsWith('first_')) {
    return {
      valid: true,
      ignored: true,
      kind: 'fallback',
      filename: name,
      categoryId: null,
      sizeTier: null,
      reason: 'Záložný súbor first_*.webp (ignorovaný v skóre).',
    };
  }

  const match = /^([a-z0-9_]+)_(small|medium|large)\.webp$/.exec(name);
  if (!match) {
    return {
      valid: false,
      ignored: false,
      kind: 'invalid',
      filename: name,
      categoryId: null,
      sizeTier: null,
      reason:
        'Neplatný názov súboru — očakávaný formát je `<categoryId>_<small|medium|large>.webp` (malé písmená).',
    };
  }

  const [, categoryId, sizeTier] = match;
  const validSet =
    validCategoryIds instanceof Set ? validCategoryIds : new Set(validCategoryIds || []);

  if (!validSet.has(categoryId) || !VALID_SIZE_SET.has(sizeTier)) {
    return {
      valid: false,
      ignored: false,
      kind: 'invalid',
      filename: name,
      categoryId,
      sizeTier,
      reason: `Neznáme ID kategórie "${categoryId}" alebo trieda "${sizeTier}".`,
    };
  }

  return {
    valid: true,
    ignored: false,
    kind: 'card',
    filename: name,
    categoryId,
    sizeTier,
    reason: null,
  };
}

/**
 * Skonvertuje obrázkový buffer (PNG/JPG/WebP) cez `sharp` na finálnu WebP kartu:
 * - rešpektuje EXIF orientáciu,
 * - zlúči prípadný alfa kanál na tmavé pozadie karty `#151921`,
 * - stredový orez na pomer 2:3 + resize na presne `1400 × 2100 px` (jadro `lanczos3`),
 * - jemné doostrenie (`sharpen`) a uloženie ako WebP (`quality: 90`).
 */
export async function convertImageBufferToCardWebp(
  inputBuffer,
  {
    width = EXPECTED_WIDTH,
    height = EXPECTED_HEIGHT,
    quality = WEBP_QUALITY,
  } = {}
) {
  return sharp(inputBuffer)
    .rotate()
    .flatten({ background: CARD_BG_RGB })
    .resize(width, height, {
      fit: 'cover',
      position: 'centre',
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: 1.0 })
    .webp({ quality, effort: 6 })
    .toBuffer();
}

/**
 * Spracuje všetky zdrojové obrázky (`.png`, `.jpg`, `.jpeg`, `.webp`) z `rawDir`
 * do `outputDir` pomocou čistého Node.js + `sharp`:
 * - ignoruje skryté súbory (`.`) a súbory začínajúce na `_`,
 * - overí názov `<categoryId>_<small|medium|large>.*` proti platným ID kategóriám,
 * - konvertuje iba chýbajúce alebo novšie súbory (podľa `mtimeMs`),
 * - nevolá žiadne externé Python ani git procesy.
 */
export async function processRawArtDirectory(
  rawDir = RAW_ART_DIR,
  outputDir = CARDS_ART_DIR,
  validCategoryIds = getValidCardCategoryIds(),
  {
    width = EXPECTED_WIDTH,
    height = EXPECTED_HEIGHT,
    quality = WEBP_QUALITY,
  } = {}
) {
  const validSet =
    validCategoryIds instanceof Set ? validCategoryIds : new Set(validCategoryIds || []);

  const converted = [];
  const skippedUpToDate = [];
  const errors = [];

  if (!fs.existsSync(rawDir)) {
    return {
      ok: true,
      rawDirExists: false,
      totalFound: 0,
      converted,
      skippedUpToDate,
      errors,
    };
  }

  const rawFiles = fs
    .readdirSync(rawDir, { withFileTypes: true })
    .filter((entry) => {
      if (!entry.isFile()) return false;
      if (entry.name.startsWith('.') || entry.name.startsWith('_')) return false;
      return SUPPORTED_RAW_EXTENSIONS.has(path.extname(entry.name).toLowerCase());
    })
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  if (rawFiles.length === 0) {
    return {
      ok: true,
      rawDirExists: true,
      totalFound: 0,
      converted,
      skippedUpToDate,
      errors,
    };
  }

  fs.mkdirSync(outputDir, { recursive: true });

  for (const sourceFile of rawFiles) {
    const ext = path.extname(sourceFile);
    const stem = sourceFile.slice(0, sourceFile.length - ext.length);
    const virtualWebpName = `${stem}.webp`;
    const nameCheck = validateCardFilename(virtualWebpName, validSet);

    if (!nameCheck.valid || nameCheck.ignored) {
      errors.push({
        filename: sourceFile,
        reason: nameCheck.ignored
          ? 'Záložný názov `first_*` nepatrí do `raw_assets/art/` — použi `<categoryId>_<small|medium|large>.<ext>`.'
          : nameCheck.reason,
      });
      continue;
    }

    const srcPath = path.join(rawDir, sourceFile);
    const targetFile = `${nameCheck.categoryId}_${nameCheck.sizeTier}.webp`;
    const targetPath = path.join(outputDir, targetFile);

    const srcStat = fs.statSync(srcPath);
    if (fs.existsSync(targetPath)) {
      const outStat = fs.statSync(targetPath);
      if (outStat.mtimeMs >= srcStat.mtimeMs) {
        skippedUpToDate.push({
          sourceFile,
          targetFile,
          categoryId: nameCheck.categoryId,
          sizeTier: nameCheck.sizeTier,
        });
        continue;
      }
    }

    try {
      const inputBuffer = fs.readFileSync(srcPath);
      const webpBuffer = await convertImageBufferToCardWebp(inputBuffer, {
        width,
        height,
        quality,
      });
      fs.writeFileSync(targetPath, webpBuffer);
      converted.push({
        sourceFile,
        targetFile,
        categoryId: nameCheck.categoryId,
        sizeTier: nameCheck.sizeTier,
        width,
        height,
        sizeBytes: webpBuffer.length,
      });
    } catch (err) {
      errors.push({
        filename: sourceFile,
        reason: `Konverzia cez sharp zlyhala: ${err?.message || err}`,
      });
    }
  }

  return {
    ok: errors.length === 0,
    rawDirExists: true,
    totalFound: rawFiles.length,
    converted,
    skippedUpToDate,
    errors,
  };
}

/**
 * Čistá vyhodnocovacia funkcia (bez I/O, git ani siete):
 * skontroluje všetky poskytnuté `.webp` súbory s ich buffermi, overí presné rozlíšenie
 * 1400 × 2100 px, vypočíta skóre kompletizácie a zoznam chýbajúcich slotov.
 */
export function evaluateCardsDirectory(
  filesWithBuffers = [],
  validCategoryIds = getValidCardCategoryIds(),
  { expectedWidth = EXPECTED_WIDTH, expectedHeight = EXPECTED_HEIGHT } = {}
) {
  const categories = Array.from(validCategoryIds || []);
  const validSet = new Set(categories);

  const expectedSlots = [];
  for (const cat of categories) {
    for (const size of VALID_SIZE_TIERS) {
      expectedSlots.push(`${cat}_${size}.webp`);
    }
  }

  const validFiles = [];
  const fallbackFiles = [];
  const errors = [];
  const validByName = new Map();

  for (const entry of Array.isArray(filesWithBuffers) ? filesWithBuffers : []) {
    const filename = entry?.filename ?? entry?.name ?? '';
    const buffer = entry?.buffer ?? null;
    const sizeBytes = Number.isFinite(entry?.sizeBytes)
      ? entry.sizeBytes
      : Buffer.isBuffer(buffer)
        ? buffer.length
        : 0;

    if (typeof filename === 'string' && !filename.toLowerCase().endsWith('.webp')) {
      continue;
    }

    const nameCheck = validateCardFilename(filename, validSet);
    if (nameCheck.ignored) {
      fallbackFiles.push(nameCheck.filename);
      continue;
    }

    if (!nameCheck.valid) {
      errors.push({
        filename: nameCheck.filename || String(filename),
        reason: nameCheck.reason,
      });
      continue;
    }

    const dims = parseWebpDimensions(buffer);
    if (!dims) {
      errors.push({
        filename: nameCheck.filename,
        reason: 'Nepodarilo sa prečítať platnú binárnu hlavičku WebP (VP8 / VP8L / VP8X).',
      });
      continue;
    }

    if (dims.width !== expectedWidth || dims.height !== expectedHeight) {
      errors.push({
        filename: nameCheck.filename,
        reason: `Nesprávne rozlíšenie ${dims.width} × ${dims.height} px — vyžaduje sa presne ${expectedWidth} × ${expectedHeight} px.`,
      });
      continue;
    }

    const record = {
      filename: nameCheck.filename,
      categoryId: nameCheck.categoryId,
      sizeTier: nameCheck.sizeTier,
      width: dims.width,
      height: dims.height,
      sizeBytes,
    };
    validFiles.push(record);
    validByName.set(record.filename, record);
  }

  const byTier = {};
  for (const size of VALID_SIZE_TIERS) {
    byTier[size] = {
      ready: validFiles.filter((f) => f.sizeTier === size).length,
      total: categories.length,
    };
  }

  const missingSlots = expectedSlots.filter((slot) => !validByName.has(slot));
  const missingByCategory = [];
  for (const cat of categories) {
    const missingForCat = VALID_SIZE_TIERS.map((size) => `${cat}_${size}.webp`).filter(
      (slot) => !validByName.has(slot)
    );
    if (missingForCat.length > 0) {
      missingByCategory.push({ categoryId: cat, files: missingForCat });
    }
  }

  const totalExpected = expectedSlots.length;
  const readyCount = validFiles.length;

  return {
    ok: errors.length === 0,
    categoriesCount: categories.length,
    totalExpected,
    readyCount,
    missingCount: missingSlots.length,
    completionPct: totalExpected > 0 ? (readyCount / totalExpected) * 100 : 0,
    byTier,
    validFiles,
    fallbackFiles,
    missingSlots,
    missingByCategory,
    errors,
  };
}

/**
 * Perceptuálne porovná všetky poskytnuté obrázky cez `sharp` (16 × 24 grayscale odtlačok)
 * a nájde vizuálne identické alebo takmer zhodné páry (napr. omylom skopírované karty medzi kategóriami).
 * Akceptuje záznamy `{ filename, buffer }` alebo `{ filename, filePath }`.
 */
export async function detectVisualDuplicates(
  filesWithSources = [],
  {
    threshold = DEFAULT_DUPLICATE_DIFF_THRESHOLD,
    sampleWidth = 16,
    sampleHeight = 24,
  } = {}
) {
  const entries = Array.isArray(filesWithSources) ? filesWithSources : [];
  const signatures = [];

  for (const entry of entries) {
    const filename = entry?.filename ?? entry?.name ?? '';
    const source = entry?.buffer || entry?.filePath || null;
    if (!filename || !source) continue;
    const raw = await sharp(source)
      .resize(sampleWidth, sampleHeight, { fit: 'fill' })
      .greyscale()
      .raw()
      .toBuffer();
    signatures.push({ filename, raw });
  }

  const duplicates = [];
  for (let i = 0; i < signatures.length; i += 1) {
    const a = signatures[i];
    for (let j = i + 1; j < signatures.length; j += 1) {
      const b = signatures[j];
      const len = Math.min(a.raw.length, b.raw.length);
      if (len === 0) continue;
      let diffSum = 0;
      for (let k = 0; k < len; k += 1) {
        diffSum += Math.abs(a.raw[k] - b.raw[k]);
      }
      const avgDiff = diffSum / len;
      if (avgDiff <= threshold) {
        duplicates.push({
          fileA: a.filename,
          fileB: b.filename,
          avgDiff: Number(avgDiff.toFixed(3)),
        });
      }
    }
  }

  duplicates.sort((x, y) => x.avgDiff - y.avgDiff || x.fileA.localeCompare(y.fileA));

  return {
    ok: duplicates.length === 0,
    checkedCount: signatures.length,
    threshold,
    duplicates,
  };
}

export function isApprovalConfirmed(rawInput) {
  const normalized = String(rawInput || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return normalized === 'a' || normalized === 'ano';
}

function readCardWebpHeaders(artDir = CARDS_ART_DIR) {
  if (!fs.existsSync(artDir)) {
    throw new Error(`Priečinok neexistuje: ${artDir}`);
  }
  const entries = fs
    .readdirSync(artDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.webp'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  return entries.map((filename) => {
    const fullPath = path.join(artDir, filename);
    const fd = fs.openSync(fullPath, 'r');
    try {
      const stat = fs.fstatSync(fd);
      const bytesToRead = Math.min(stat.size, 4096);
      const buffer = Buffer.alloc(bytesToRead);
      fs.readSync(fd, buffer, 0, bytesToRead, 0);
      return { filename, buffer, sizeBytes: stat.size };
    } finally {
      fs.closeSync(fd);
    }
  });
}

function runCommand(command, args, { capture = false, useShellOnWin = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: useShellOnWin && process.platform === 'win32',
  });
  if (result.error) {
    throw new Error(
      `Nepodarilo sa spustiť "${command} ${args.join(' ')}": ${result.error.message}`
    );
  }
  return result;
}

function printRawConversionReport(conv) {
  console.log('\n=== 2. KONVERZIA OBRÁZKOV Z raw_assets/art/ (Node.js + sharp) ===');
  if (!conv.rawDirExists) {
    console.log('Priečinok `raw_assets/art/` zatiaľ neexistuje — nič na konverziu.');
    return;
  }
  if (conv.totalFound === 0) {
    console.log('V `raw_assets/art/` sa nenašli žiadne zdrojové obrázky.');
    return;
  }

  for (const item of conv.converted) {
    const kb = (item.sizeBytes / 1024).toFixed(1);
    console.log(
      `  [OK] ${item.sourceFile} -> public/cards/art/${item.targetFile} (${item.width}×${item.height} px, ${kb} KB)`
    );
  }
  if (conv.skippedUpToDate.length > 0) {
    console.log(
      `  [SKIP] Aktuálne bez zmeny (${conv.skippedUpToDate.length}): ${conv.skippedUpToDate
        .map((s) => s.targetFile)
        .join(', ')}`
    );
  }
  if (conv.errors.length > 0) {
    console.error(`\n[CHYBA] Problémy pri konverzii (${conv.errors.length}):`);
    for (const err of conv.errors) {
      console.error(`  [ERR] ${err.filename}: ${err.reason}`);
    }
  }
  console.log(
    `Súhrn konverzie: skonvertovaných ${conv.converted.length}, preskočených (aktuálnych) ${conv.skippedUpToDate.length}, chýb ${conv.errors.length}.`
  );
}

function printEvaluationReport(report, duplicateReport = null) {
  console.log('\n=== 3. KONTROLA KARIET V public/cards/art/ ===');
  console.log(
    `Kompletizácia: ${report.readyCount} / ${report.totalExpected} kariet (${report.completionPct.toFixed(1)} %) — ${report.categoriesCount} kategórií × 3 triedy`
  );
  console.log(
    `Záložné súbory first_*.webp (ponechané bez zmeny, mimo skóre): ${report.fallbackFiles.length}`
  );

  console.log('\nRozpis po triedach:');
  for (const size of VALID_SIZE_TIERS) {
    const stats = report.byTier[size] || { ready: 0, total: report.categoriesCount };
    console.log(`  - ${TIER_LABELS[size] || size}: ${stats.ready} / ${stats.total}`);
  }

  const validByName = new Map(report.validFiles.map((f) => [f.filename, f]));
  const dupFileSet = new Set();
  for (const d of duplicateReport?.duplicates || []) {
    dupFileSet.add(d.fileA);
    dupFileSet.add(d.fileB);
  }

  console.log('\nPrehľad funkčných kariet podľa kategórií (1★ small | 2★ medium | 3★ large):');
  for (const spec of MACHINE_TYPE_SPECS) {
    const cells = VALID_SIZE_TIERS.map((size) => {
      const fname = `${spec.archetypeKey}_${size}.webp`;
      const rec = validByName.get(fname);
      if (!rec) return 'CHÝBA     ';
      const kb = `${Math.round(rec.sizeBytes / 1024)}KB`;
      const tag = dupFileSet.has(fname) ? 'DUP' : 'OK ';
      return `${tag} ${kb.padStart(5)} `;
    });
    console.log(
      `  ${spec.archetypeKey.padEnd(15)} (${spec.categoryTitle.padEnd(21)}) | ${cells.join('| ')}`
    );
  }

  if (report.missingSlots.length > 0) {
    console.log(`\nChýbajúce sloty (${report.missingSlots.length}):`);
    for (const group of report.missingByCategory) {
      console.log(`  - ${group.categoryId.padEnd(15)} ${group.files.join(', ')}`);
    }
  } else {
    console.log(`\nVšetkých ${report.totalExpected} kariet je kompletne pripravených!`);
  }

  if (duplicateReport) {
    if (duplicateReport.duplicates.length === 0) {
      console.log(
        `Kontrola vizuálnych duplicít: 0 duplicít (overených ${duplicateReport.checkedCount} ilustrácií, prah diff <= ${duplicateReport.threshold}).`
      );
    } else {
      console.error(
        `\n[CHYBA] Nájdené vizuálne duplicitné ilustrácie (${duplicateReport.duplicates.length}):`
      );
      for (const dup of duplicateReport.duplicates) {
        console.error(
          `  [DUP] ${dup.fileA} <-> ${dup.fileB} (avgDiff=${dup.avgDiff.toFixed(2)})`
        );
      }
    }
  }

  if (report.errors.length > 0) {
    console.error(`\n[CHYBA] Nájdené chyby (${report.errors.length}):`);
    for (const err of report.errors) {
      console.error(`  [ERR] ${err.filename}: ${err.reason}`);
    }
  }
}

async function runCli() {
  const cliArgs = new Set(process.argv.slice(2));
  const checkOnly = cliArgs.has('--check-only');
  const convertOnly = cliArgs.has('--convert-only');
  const validCategoryIds = getValidCardCategoryIds();

  console.log('==============================================================');
  console.log(' Garáž strojov — Lokálna konverzia a publikovanie kariet');
  console.log('==============================================================');

  if (!checkOnly && !convertOnly) {
    // 1. Synchronizácia z GitHubu (s --autostash pre bezpečné prepisovanie existujúcich kariet v public/cards/art/)
    console.log('\n=== 1. SYNCHRONIZÁCIA Z GITHUBU (git pull --rebase --autostash origin main) ===');
    const pullRes = runCommand('git', [
      'pull',
      '--rebase',
      '--autostash',
      'origin',
      'main',
    ]);
    if (pullRes.status !== 0) {
      console.error(
        '\n[STOP] `git pull --rebase --autostash origin main` zlyhal. Vyrieš stav repozitára a skús znova.'
      );
      process.exit(pullRes.status || 1);
    }
  }

  if (!checkOnly) {
    // 2. Interná Node.js konverzia nových/zmenených obrázkov z raw_assets/art/ cez sharp
    const convReport = await processRawArtDirectory(
      RAW_ART_DIR,
      CARDS_ART_DIR,
      validCategoryIds
    );
    printRawConversionReport(convReport);
    if (!convReport.ok) {
      console.error(
        '\n[STOP] Spracovanie obrázkov v `raw_assets/art/` našlo chyby. Končím bez commitu.'
      );
      process.exit(1);
    }
  }

  // 3. Validácia všetkých .webp kariet v public/cards/art/ vrátane kontroly vizuálnych duplicít
  const filesWithBuffers = readCardWebpHeaders(CARDS_ART_DIR);
  const report = evaluateCardsDirectory(filesWithBuffers, validCategoryIds);
  const duplicateReport = await detectVisualDuplicates(
    report.validFiles.map((item) => ({
      filename: item.filename,
      filePath: path.join(CARDS_ART_DIR, item.filename),
    }))
  );
  printEvaluationReport(report, duplicateReport);

  if (!report.ok) {
    console.error(
      '\n[STOP] Validácia kariet zlyhala (neplatný názov alebo rozlíšenie != 1400 × 2100 px). Končím bez commitu.'
    );
    process.exit(1);
  }

  if (!duplicateReport.ok) {
    console.error(
      '\n[STOP] Validácia kariet zlyhala (nájdené vizuálne duplicitné ilustrácie medzi kartami). Končím bez commitu.'
    );
    process.exit(1);
  }

  if (checkOnly || convertOnly) {
    console.log(
      `\n[OK] Režim ${convertOnly ? '--convert-only' : '--check-only'} dokončený bez chýb.`
    );
    return;
  }

  // 4. Overenie aplikácie: npm test & npm run build
  console.log('\n=== 4. OVERENIE APLIKÁCIE (npm test & npm run build) ===');
  const testRes = runCommand('npm', ['test'], { useShellOnWin: true });
  if (testRes.status !== 0) {
    console.error('\n[STOP] `npm test` zlyhal. Končím bez commitu.');
    process.exit(testRes.status || 1);
  }

  const buildRes = runCommand('npm', ['run', 'build'], { useShellOnWin: true });
  if (buildRes.status !== 0) {
    console.error('\n[STOP] `npm run build` zlyhal. Končím bez commitu.');
    process.exit(buildRes.status || 1);
  }

  // 5. Explicit Approval Gate
  console.log('\n=== 5. STAV ZMIEN (git status --short public/cards/art) ===');
  const statusRes = runCommand('git', ['status', '--short', 'public/cards/art'], {
    capture: true,
  });
  if (statusRes.status !== 0) {
    console.error(statusRes.stderr || '\n[STOP] `git status` zlyhal.');
    process.exit(statusRes.status || 1);
  }

  const statusOutput = (statusRes.stdout || '').trim();
  if (!statusOutput) {
    console.log('V `public/cards/art/` nie sú žiadne nové ani zmenené karty na nahratie.');
    return;
  }

  console.log(statusOutput);
  console.log('');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let answer = '';
  try {
    answer = await rl.question(
      'Potvrdzuješ nahratie týchto kariet na GitHub a Vercel? [a/N] '
    );
  } finally {
    rl.close();
  }

  if (!isApprovalConfirmed(answer)) {
    console.log('\n[ZRUŠENÉ] Nahratie zrušené používateľom. Žiadny commit ani push neprebehol.');
    return;
  }

  console.log('\n=== 6. COMMIT A PUSH NA GITHUB (origin main) ===');
  const addRes = runCommand('git', ['add', 'public/cards/art']);
  if (addRes.status !== 0) {
    console.error('\n[STOP] `git add public/cards/art` zlyhal.');
    process.exit(addRes.status || 1);
  }

  const commitRes = runCommand('git', ['commit', '-m', COMMIT_MESSAGE]);
  if (commitRes.status !== 0) {
    console.error('\n[STOP] `git commit` zlyhal.');
    process.exit(commitRes.status || 1);
  }

  const pushRes = runCommand('git', ['push', 'origin', 'main']);
  if (pushRes.status !== 0) {
    console.error('\n[STOP] `git push origin main` zlyhal.');
    process.exit(pushRes.status || 1);
  }

  console.log('\n[HOTOVO] Karty boli úspešne nahraté na GitHub (`main`) a spustilo sa nasadenie na Vercel.');
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error(`\n[CHYBA] ${err?.message || err}`);
    process.exit(1);
  });
}
