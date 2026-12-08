#!/usr/bin/env node
/**
 * Synchronizuje lokálny LEGO katalóg (`api/_data/lego-catalog.json`) z verejných
 * Rebrickable CSV dumpov (`themes.csv.gz`, `sets.csv.gz`) bez spotreby API kvóty.
 *
 * Spustenie:
 *   npm run sync:lego
 *   node scripts/sync-lego-catalog.mjs --min-year=2010 --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'api', '_data', 'lego-catalog.json');

const THEMES_CSV_URL = 'https://cdn.rebrickable.com/media/downloads/themes.csv.gz';
const SETS_CSV_URL = 'https://cdn.rebrickable.com/media/downloads/sets.csv.gz';
const FETCH_TIMEOUT_MS = 25000;

const ALLOWED_ROOT_THEMES = new Set([
  'city',
  'technic',
  'duplo',
  'creator',
  'creator 3-in-1',
  'speed champions',
  'friends',
]);

const MACHINE_KEYWORD_REGEX =
  /\b(excavator|digger|tractor|bulldozer|dozer|crane|loader|backhoe|dumper|dump\s+truck|tipper|cement|concrete|mixer|roller|roadwork|construction|wrecking|demolition|grader|harvester|skidder|forestry|logging|plow|plough|snow\s+groomer|groomer|sweeper|garbage|recycling|waste|trash|forklift|telehandler|tow\s+truck|transporter|hauler|tanker|truck|trailer|crawler|cat\s+d\d+|volvo|liebherr|john\s+deere|claas|mack|mercedes|unimog|farm|barn|mower|fire\s+engine|fire\s+truck)\b/i;

export function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

export function parseCsvRecords(csvText) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const records = [];
  for (let i = 1; i < lines.length; i += 1) {
    const vals = parseCsvLine(lines[i]);
    const row = {};
    for (let j = 0; j < headers.length; j += 1) {
      row[headers[j]] = vals[j] !== undefined ? vals[j].trim() : '';
    }
    records.push(row);
  }
  return records;
}

export function buildRootThemeResolver(themeRows) {
  const byId = new Map();
  for (const row of themeRows) {
    const id = Number(row.id);
    if (!Number.isFinite(id) || id <= 0) continue;
    const parentRaw = row.parent_id !== undefined && row.parent_id !== '' ? Number(row.parent_id) : null;
    byId.set(id, {
      id,
      name: String(row.name || '').trim(),
      parentId: Number.isFinite(parentRaw) && parentRaw > 0 ? parentRaw : null,
    });
  }

  const cache = new Map();
  return function resolveRootTheme(themeId) {
    const startId = Number(themeId);
    if (!Number.isFinite(startId) || startId <= 0) return null;
    if (cache.has(startId)) return cache.get(startId);

    const visited = new Set();
    let current = byId.get(startId) || null;
    let lastValid = current;
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      lastValid = current;
      if (!current.parentId) break;
      current = byId.get(current.parentId) || null;
    }

    const result = lastValid
      ? { id: lastValid.id, name: lastValid.name.replace(/^lego\s+/i, '').trim() }
      : null;
    cache.set(startId, result);
    return result;
  };
}

export function buildCatalogSetsFromCsv(themesCsvText, setsCsvText, { minYear = 2010, minParts = 15 } = {}) {
  const themeRows = parseCsvRecords(themesCsvText);
  const setRows = parseCsvRecords(setsCsvText);
  const resolveRootTheme = buildRootThemeResolver(themeRows);

  const bySetNum = new Map();
  for (const row of setRows) {
    const setNum = String(row.set_num || '').trim();
    const name = String(row.name || '').trim();
    const year = Number(row.year);
    const numParts = Number(row.num_parts);
    const themeId = Number(row.theme_id);
    if (!setNum || !name || !Number.isFinite(year) || year < minYear) continue;
    if (!Number.isFinite(numParts) || numParts < minParts) continue;
    if (!/^\d{4,6}-\d{1,2}$/.test(setNum)) continue;

    const rootTheme = resolveRootTheme(themeId);
    if (!rootTheme?.name) continue;
    const rootKey = rootTheme.name.toLowerCase();
    if (!ALLOWED_ROOT_THEMES.has(rootKey)) continue;

    if (!MACHINE_KEYWORD_REGEX.test(name)) continue;

    const imgUrl =
      typeof row.img_url === 'string' && row.img_url.trim().startsWith('http')
        ? row.img_url.trim()
        : `https://cdn.rebrickable.com/media/sets/${encodeURIComponent(setNum)}.jpg`;

    const normalizedTheme =
      rootKey === 'duplo'
        ? 'Duplo'
        : rootKey === 'city'
        ? 'City'
        : rootKey === 'technic'
        ? 'Technic'
        : rootTheme.name;

    bySetNum.set(setNum, {
      set_num: setNum,
      name,
      year: Math.trunc(year),
      theme: normalizedTheme,
      theme_id: rootTheme.id,
      num_parts: Math.trunc(numParts),
      img_url: imgUrl,
      set_url: `https://rebrickable.com/sets/${encodeURIComponent(setNum)}/`,
    });
  }

  return Array.from(bySetNum.values()).sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return a.set_num.localeCompare(b.set_num);
  });
}

async function downloadGzipCsv(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/gzip, application/octet-stream, */*' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} pri sťahovaní ${url}`);
    }
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    // Support both gzipped and plain CSV responses
    const text =
      buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b
        ? zlib.gunzipSync(buf).toString('utf8')
        : buf.toString('utf8');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function syncLegoCatalog({
  outputPath = OUTPUT_PATH,
  minYear = 2010,
  minParts = 15,
  dryRun = false,
} = {}) {
  const [themesCsv, setsCsv] = await Promise.all([
    downloadGzipCsv(THEMES_CSV_URL),
    downloadGzipCsv(SETS_CSV_URL),
  ]);

  const syncedSets = buildCatalogSetsFromCsv(themesCsv, setsCsv, { minYear, minParts });
  if (syncedSets.length === 0) {
    throw new Error('Synchronizácia vrátila 0 LEGO setov – lokálny katalóg nebol prepísaný.');
  }

  let existingJson = null;
  if (fs.existsSync(outputPath)) {
    try {
      existingJson = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    } catch {
      existingJson = null;
    }
  }

  // Porovnaj obsah `sets`, aby sa nevytvárali zbytočné commity iba pre zmenu časovej pečiatky `updatedAt`
  const prevSetsSerialized = JSON.stringify(existingJson?.sets || []);
  const nextSetsSerialized = JSON.stringify(syncedSets);
  const changed = prevSetsSerialized !== nextSetsSerialized;

  const payload = {
    version: 1,
    updatedAt: changed
      ? new Date().toISOString()
      : existingJson?.updatedAt || new Date().toISOString(),
    source: 'rebrickable',
    sets: syncedSets,
  };

  if (!dryRun && changed) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }

  return {
    count: syncedSets.length,
    changed,
    outputPath,
    updatedAt: payload.updatedAt,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const minYearArg = args.find((a) => a.startsWith('--min-year='));
  const minYear = minYearArg ? Number(minYearArg.split('=')[1]) || 2010 : 2010;

  syncLegoCatalog({ minYear, dryRun })
    .then((res) => {
      console.log(
        `[sync-lego] Hotovo: ${res.count} LEGO setov (${
          res.changed ? (dryRun ? 'zistené zmeny [dry-run]' : 'uložené zmeny') : 'bez zmien'
        }) -> ${path.relative(ROOT_DIR, res.outputPath)}`
      );
    })
    .catch((err) => {
      console.error(`[sync-lego] Chyba synchronizácie: ${err?.message || err}`);
      process.exitCode = 1;
    });
}
