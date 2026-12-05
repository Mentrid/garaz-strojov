import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ref as storageRef,
  uploadString,
  getDownloadURL,
} from 'firebase/storage';
import { db as firestoreDb, storage as firebaseStorage } from './firebase.js';
import {
  normalizeMachineRecord,
  getMachineEntries,
} from './categories.js';
import {
  recompressDataUrl,
  generateThumbnailDataUrl,
} from './exif-gps.js';

const DB_NAME = 'garaz_strojov_db';
const DB_VERSION = 6;
const STORE_NAME = 'machines';
const PARKING_STORE_NAME = 'parking_queue';
const CLEAN_START_FLAG = 'garaz_clean_start_v5';

function isLegacySeedId(id) {
  return typeof id === 'string' && id.startsWith('seed-');
}

function needsTaxonomyMigration(item) {
  if (!item) return false;
  const norm = normalizeMachineRecord(item);
  return (
    item.group !== norm.group ||
    item.category !== norm.category ||
    item.subcategoryIcon !== norm.subcategoryIcon
  );
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      let store;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      } else {
        store = event.target.transaction.objectStore(STORE_NAME);
      }
      if (store && !store.indexNames.contains('group')) {
        store.createIndex('group', 'group', { unique: false });
      }
      if (!db.objectStoreNames.contains(PARKING_STORE_NAME)) {
        const parkStore = db.createObjectStore(PARKING_STORE_NAME, { keyPath: 'id' });
        parkStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function sanitizeForFirestore(obj) {
  const clean = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

function formatFirestoreErrorSlovak(err) {
  const code = err?.code || '';
  if (code === 'permission-denied') {
    return 'Firestore nemá povolený prístup (skontroluj Firestore Database a pravidlá v súbore firestore.rules vo Firebase Console). Dáta ostávajú uložené v zariadení.';
  }
  if (code === 'unavailable') {
    return 'Offline režim – zmeny sa zosynchronizujú s účtom po obnovení pripojenia.';
  }
  return err?.message || 'Synchronizácia s cloudom zlyhala.';
}

function clearStore(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readAllFromDB(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function bulkInsert(db, items) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Loads user's local machines from IndexedDB, strips legacy `seed-*` demo records,
 * and seamlessly normalizes any legacy 1-level categories to the new 2-level group + category tree.
 */
export async function initAndLoadMachines() {
  try {
    const db = await openDB();
    const existing = await readAllFromDB(db);
    const hasSeedItems = existing.some((item) => isLegacySeedId(item?.id));
    let migrated = false;
    try {
      migrated = Boolean(localStorage.getItem(CLEAN_START_FLAG));
    } catch {
      migrated = true;
    }

    const userRaw = existing.filter((item) => item?.id && !isLegacySeedId(item.id));
    const hasTaxonomyUpdates = userRaw.some((item) => needsTaxonomyMigration(item));
    const normalizedMachines = userRaw.map((item) => normalizeMachineRecord(item));

    if (hasSeedItems || !migrated || hasTaxonomyUpdates) {
      await clearStore(db);
      if (normalizedMachines.length > 0) {
        await bulkInsert(db, normalizedMachines);
      }
      try {
        localStorage.setItem(CLEAN_START_FLAG, '1');
      } catch {
        // Ignore storage restrictions
      }
    }

    return normalizedMachines.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch {
    return [];
  }
}

async function replaceLocalCache(items) {
  try {
    const db = await openDB();
    await clearStore(db);
    if (items.length > 0) {
      await bulkInsert(db, items);
    }
    try {
      localStorage.setItem(CLEAN_START_FLAG, '1');
    } catch {
      // Ignore storage restrictions
    }
  } catch {
    // Non-fatal on mobile Safari/Chrome if IndexedDB is temporarily locked
  }
}

function userMachinesCol(uid) {
  return collection(firestoreDb, 'users', uid, 'machines');
}

async function upsertUserProfile(user) {
  if (!user?.uid) return;
  try {
    await setDoc(
      doc(firestoreDb, 'users', user.uid),
      {
        uid: user.uid,
        displayName: user.displayName || '',
        email: user.email || '',
        photoURL: user.photoURL || '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal if profile doc write is deferred
  }
}

export async function loadUserProfile(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    return {
      nickname: typeof data.nickname === 'string' ? data.nickname.trim() : '',
    };
  } catch {
    return null;
  }
}

export async function saveUserNickname(uid, nickname) {
  if (!uid) return;
  const clean = String(nickname || '').trim().slice(0, 14);
  try {
    await setDoc(
      doc(firestoreDb, 'users', uid),
      {
        uid,
        nickname: clean,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal; localStorage still persists the chosen name offline
  }
}

const FIRESTORE_SAFE_DOC_BYTES = 880_000;
export const STORAGE_UPLOAD_TIMEOUT_MS = 5000;
const FIRESTORE_WRITE_TIMEOUT_MS = 8000;
const RECOMPRESS_STEPS = [
  { maxDim: 850, quality: 0.72 },
  { maxDim: 720, quality: 0.64 },
  { maxDim: 600, quality: 0.56 },
  { maxDim: 480, quality: 0.48 },
  { maxDim: 380, quality: 0.42 },
];

let storageUnavailableForSession = false;

export function isStorageMarkedUnavailable() {
  return storageUnavailableForSession;
}

export function resetStorageAvailabilityForTests() {
  storageUnavailableForSession = false;
}

function withTimeout(promise, ms, errorCode = 'timeout') {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error(`Operácia vypršala (${errorCode})`);
      err.code = errorCode;
      reject(err);
    }, ms);
    Promise.resolve(promise).then(
      (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isDataImageUrl(val) {
  return typeof val === 'string' && val.startsWith('data:image/');
}

function hasInlineMediaEntries(machine) {
  if (!machine) return false;
  if (
    isDataImageUrl(machine.imageUrl) ||
    isDataImageUrl(machine.photo) ||
    isDataImageUrl(machine.thumbUrl)
  ) {
    return true;
  }
  const entries = getMachineEntries(machine);
  return entries.some(
    (entry) =>
      isDataImageUrl(entry?.imageUrl) ||
      isDataImageUrl(entry?.photo) ||
      isDataImageUrl(entry?.thumbUrl)
  );
}

function sanitizeStorageSegment(str, fallback = 'img') {
  const cleaned = String(str || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

async function uploadDataUrlToStorage(path, dataUrl) {
  const fileRef = storageRef(firebaseStorage, path);
  await uploadString(fileRef, dataUrl, 'data_url', {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=31536000',
  });
  return getDownloadURL(fileRef);
}

/**
 * Nahrá hlavný obrázok aj malý náhľad (`*_thumb.jpg`) do Firebase Storage
 * a nahradí Base64 data URL za rýchle HTTPS odkazy (`imageUrl` + `thumbUrl`).
 * Používa krátky timeout (5 s) a session circuit-breaker: ak Firebase Storage
 * nie je v projekte zapnutý alebo zlyhá, vypne sa pre zvyšok relácie,
 * aby ukladanie stroja nikdy nečakalo ani nezlyhalo.
 */
export async function uploadMachineMediaToStorage(
  rawMachine,
  uid,
  media = null,
  options = {}
) {
  const normalized = normalizeMachineRecord(rawMachine);
  const uploader = options.uploadFn || uploadDataUrlToStorage;
  const timeoutMs =
    typeof options.timeoutMs === 'number'
      ? options.timeoutMs
      : STORAGE_UPLOAD_TIMEOUT_MS;

  if (
    !uid ||
    storageUnavailableForSession ||
    (!options.uploadFn && !firebaseStorage) ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return normalized;
  }

  const entries = getMachineEntries(normalized);
  if (entries.length === 0) return normalized;

  const safeMachineId = sanitizeStorageSegment(normalized.id, 'machine');
  let changed = false;

  const nextEntries = [];
  for (let idx = 0; idx < entries.length; idx += 1) {
    const entry = entries[idx];
    let fullUrl =
      (idx === 0 && media?.imageDataUrl) || entry.imageUrl || entry.photo || '';
    let thumbUrl =
      (idx === 0 && media?.thumbDataUrl) || entry.thumbUrl || '';

    const needsFullUpload = isDataImageUrl(fullUrl);
    if (needsFullUpload && !thumbUrl) {
      thumbUrl = await generateThumbnailDataUrl(fullUrl);
    }
    const needsThumbUpload = isDataImageUrl(thumbUrl);

    if (needsFullUpload || needsThumbUpload) {
      const entryKey = sanitizeStorageSegment(entry.id, `photo_${idx}`);
      const basePath = `users/${uid}/machines/${safeMachineId}/${entryKey}`;
      try {
        const [uploadedFullUrl, uploadedThumbUrl] = await withTimeout(
          Promise.all([
            needsFullUpload
              ? uploader(`${basePath}.jpg`, fullUrl)
              : Promise.resolve(fullUrl),
            needsThumbUpload
              ? uploader(`${basePath}_thumb.jpg`, thumbUrl)
              : Promise.resolve(thumbUrl),
          ]),
          timeoutMs,
          'storage/timeout'
        );
        fullUrl = uploadedFullUrl || fullUrl;
        thumbUrl = uploadedThumbUrl || thumbUrl;
        changed = true;
      } catch (err) {
        storageUnavailableForSession = true;
        console.warn(
          '[storage] Firebase Storage nie je dostupný (prepínam na Firestore fallback pre túto reláciu):',
          err?.code || err?.message || err
        );
        return normalized;
      }
    }

    nextEntries.push({
      ...entry,
      photo: fullUrl,
      imageUrl: fullUrl,
      ...(thumbUrl ? { thumbUrl } : {}),
    });
  }

  if (!changed) return normalized;

  const cover = nextEntries[0];
  return normalizeMachineRecord({
    ...normalized,
    photo: cover?.imageUrl || normalized.photo || '',
    imageUrl: cover?.imageUrl || normalized.imageUrl || normalized.photo || '',
    ...(cover?.thumbUrl ? { thumbUrl: cover.thumbUrl } : {}),
    entries: nextEntries,
  });
}

/**
 * Pripraví záznam pre zápis do Firestore s oboma adresami `imageUrl` (veľký obrázok)
 * aj `thumbUrl` (malý náhľad), bez zbytočnej duplikácie veľkých Base64 reťazcov pri offline fallbacku.
 */
export function prepareMachineForFirestore(machine, uid = null) {
  const normalized = normalizeMachineRecord(machine);
  const entries = getMachineEntries(normalized);
  const coverImageUrl =
    entries[0]?.imageUrl || entries[0]?.photo || normalized.imageUrl || normalized.photo || '';
  const coverThumbUrl = entries[0]?.thumbUrl || normalized.thumbUrl || '';
  const coverImageHash = entries[0]?.imageHash || normalized.imageHash || '';
  const coverIsInlineDataUrl = isDataImageUrl(coverImageUrl);

  const compactEntries = entries.map((entry, idx) => {
    const entryImageUrl = entry.imageUrl || entry.photo || '';
    const entryThumbUrl = entry.thumbUrl || '';
    const entryImageHash = entry.imageHash || '';
    const skipDupCoverPhoto = idx === 0 && isDataImageUrl(entryImageUrl);
    const skipDupCoverThumb = idx === 0 && isDataImageUrl(entryThumbUrl);
    return sanitizeForFirestore({
      id: entry.id,
      ...(!skipDupCoverPhoto
        ? { imageUrl: entryImageUrl, photo: entryImageUrl }
        : {}),
      ...(entryThumbUrl && !skipDupCoverThumb ? { thumbUrl: entryThumbUrl } : {}),
      ...(entryImageHash ? { imageHash: entryImageHash } : {}),
      location: entry.location,
      lat: entry.lat,
      lng: entry.lng,
      gpsSource: entry.gpsSource,
      createdAt: entry.createdAt,
      ...(entry.aiDiagnostics ? { aiDiagnostics: entry.aiDiagnostics } : {}),
    });
  });

  const compactStats = Array.isArray(normalized.stats)
    ? normalized.stats.map((stat) =>
        sanitizeForFirestore({
          key: stat.key,
          label: stat.label,
          value: stat.value,
          stars: stat.stars,
        })
      )
    : undefined;

  return sanitizeForFirestore({
    ...normalized,
    legoSeries: normalized.legoSeries ?? null,
    legoSetNumber: normalized.legoSetNumber ?? null,
    legoReleaseYear: normalized.legoReleaseYear ?? null,
    legoInfo: normalized.legoInfo ?? null,
    imageUrl: coverImageUrl,
    // Keep `photo` synced for backwards compatibility; omit duplicate inline Base64 if already in `imageUrl`
    photo: coverIsInlineDataUrl ? undefined : coverImageUrl,
    ...(coverThumbUrl ? { thumbUrl: coverThumbUrl } : {}),
    ...(coverImageHash ? { imageHash: coverImageHash } : {}),
    entries: compactEntries,
    ...(compactStats && compactStats.length > 0 ? { stats: compactStats } : {}),
    ...(normalized.aiDiagnostics
      ? { aiDiagnostics: normalized.aiDiagnostics }
      : {}),
    ...(uid ? { uid } : {}),
    updatedAt: Date.now(),
  });
}

function estimatePayloadBytes(obj) {
  try {
    return JSON.stringify(obj).length;
  } catch {
    return 0;
  }
}

/**
 * Zabezpečí, aby záznam stroja (pri offline / fallback uložení s inline Base64) bezpečne zapadol
 * pod 1 MiB limit dokumentu vo Firestore (cieľ < 880 kB).
 */
export async function fitMachineEntriesForFirestore(
  rawMachine,
  maxBytes = FIRESTORE_SAFE_DOC_BYTES
) {
  let machine = normalizeMachineRecord(rawMachine);
  let entries = getMachineEntries(machine);
  if (entries.length === 0) return machine;

  if (estimatePayloadBytes(prepareMachineForFirestore(machine)) <= maxBytes) {
    return machine;
  }

  for (const step of RECOMPRESS_STEPS) {
    const nextEntries = await Promise.all(
      entries.map(async (entry) => {
        const recompressed = await recompressDataUrl(
          entry.imageUrl || entry.photo,
          step.maxDim,
          step.quality
        );
        return {
          ...entry,
          photo: recompressed,
          imageUrl: recompressed,
        };
      })
    );
    entries = nextEntries;
    machine = normalizeMachineRecord({
      ...machine,
      photo: entries[0]?.imageUrl || machine.photo,
      imageUrl: entries[0]?.imageUrl || machine.imageUrl || machine.photo,
      entries,
    });
    if (estimatePayloadBytes(prepareMachineForFirestore(machine)) <= maxBytes) {
      return machine;
    }
  }

  return machine;
}

let activeUnsubscribe = null;
let syncRunCounter = 0;

async function uploadMachinesSafely(uid, items) {
  for (const rawItem of items) {
    if (!rawItem?.id || isLegacySeedId(rawItem.id)) continue;
    const item = await fitMachineEntriesForFirestore(rawItem);
    try {
      const ref = doc(firestoreDb, 'users', uid, 'machines', item.id);
      await withTimeout(
        setDoc(ref, prepareMachineForFirestore(item, uid)),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
    } catch {
      // Skip individual oversized or failed doc instead of aborting entire login sync
    }
  }
}

async function deleteDocsSafely(docs) {
  for (const docSnap of docs) {
    try {
      await deleteDoc(docSnap.ref);
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Synchronizes machines under `users/{uid}/machines` in Cloud Firestore when a user
 * signs in with Google, migrating local machines and normalizing legacy categories
 * cleanly into `group` + `category` without data loss.
 */
export async function syncUserGarage(user, { onMachines, onSyncState } = {}) {
  const runId = ++syncRunCounter;

  if (activeUnsubscribe) {
    try {
      activeUnsubscribe();
    } catch {
      // Ignore unsubscribe errors
    }
    activeUnsubscribe = null;
  }

  if (!user || !user.uid) {
    const localMachines = await initAndLoadMachines();
    if (runId !== syncRunCounter) return () => {};
    onMachines?.(localMachines);
    onSyncState?.({
      state: 'local',
      message: 'Neprihlásený – stroje sú uložené lokálne v tomto zariadení.',
    });
    return () => {};
  }

  const uid = user.uid;
  onSyncState?.({
    state: 'syncing',
    message: '⏳ Synchronizujem stroje s tvojím Google účtom...',
  });

  upsertUserProfile(user);

  try {
    let localItems = [];
    try {
      const localDb = await openDB();
      localItems = (await readAllFromDB(localDb))
        .filter((item) => item?.id && !isLegacySeedId(item.id))
        .map((item) => normalizeMachineRecord(item));
    } catch {
      localItems = [];
    }

    if (runId !== syncRunCounter) return () => {};

    const colRef = userMachinesCol(uid);
    const snap = await getDocs(colRef);

    if (runId !== syncRunCounter) return () => {};

    const legacySeedDocs = snap.docs.filter((d) => isLegacySeedId(d.id));
    if (legacySeedDocs.length > 0) {
      await deleteDocsSafely(legacySeedDocs);
    }

    const nonSeedDocs = snap.docs.filter((d) => !isLegacySeedId(d.id));
    const cloudIds = new Set(nonSeedDocs.map((d) => d.id));
    const unsyncedUserMachines = localItems.filter((item) => !cloudIds.has(item.id));
    if (unsyncedUserMachines.length > 0) {
      await uploadMachinesSafely(uid, unsyncedUserMachines);
    }

    // Backfill normalized group + category in Firestore for legacy cloud records once per login
    const cloudDocsNeedingUpgrade = nonSeedDocs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((item) => needsTaxonomyMigration(item));
    if (cloudDocsNeedingUpgrade.length > 0) {
      await uploadMachinesSafely(uid, cloudDocsNeedingUpgrade);
    }

    if (runId !== syncRunCounter) return () => {};

    activeUnsubscribe = onSnapshot(
      colRef,
      async (querySnap) => {
        if (runId !== syncRunCounter) return;
        const cloudList = querySnap.docs
          .filter((d) => !isLegacySeedId(d.id))
          .map((d) => normalizeMachineRecord({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        await replaceLocalCache(cloudList);
        if (runId !== syncRunCounter) return;
        onMachines?.(cloudList);
        onSyncState?.({
          state: 'synced',
          message: `☁️ Uložené pod Google účtom (${cloudList.length} strojov)`,
        });
      },
      (err) => {
        if (runId !== syncRunCounter) return;
        onSyncState?.({
          state: 'error',
          message: formatFirestoreErrorSlovak(err),
        });
      }
    );

    return () => {
      if (activeUnsubscribe) {
        activeUnsubscribe();
        activeUnsubscribe = null;
      }
    };
  } catch (err) {
    if (runId !== syncRunCounter) return () => {};
    const fallbackLocal = await initAndLoadMachines();
    onMachines?.(fallbackLocal);
    onSyncState?.({
      state: 'error',
      message: formatFirestoreErrorSlovak(err),
    });
    return () => {};
  }
}

async function readMachineByIdFromDB(db, id) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function upgradeMachineMediaInBackground(fullQualityMachine, uid, media) {
  try {
    const upgraded = await uploadMachineMediaToStorage(
      fullQualityMachine,
      uid,
      media
    );
    if (!upgraded || upgraded === fullQualityMachine) return;
    if (
      upgraded.imageUrl === fullQualityMachine.imageUrl &&
      upgraded.thumbUrl === fullQualityMachine.thumbUrl
    ) {
      return;
    }

    // Over, že stroj medzitým nebol zmazaný ani upravený pridaním ďalšej fotky
    const expectedEntriesCount = getMachineEntries(fullQualityMachine).length;
    try {
      const db = await openDB();
      const currentLocal = await readMachineByIdFromDB(db, upgraded.id);
      if (
        !currentLocal ||
        getMachineEntries(currentLocal).length !== expectedEntriesCount
      ) {
        return;
      }
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(upgraded);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal if IndexedDB is busy
    }

    await withTimeout(
      setDoc(
        doc(firestoreDb, 'users', uid, 'machines', upgraded.id),
        prepareMachineForFirestore(upgraded, uid)
      ),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'firestore/timeout'
    );
  } catch {
    // Background Storage upgrade je čisto voliteľné zrýchlenie; záznam je už bezpečne uložený
  }
}

export async function saveMachineToDB(rawMachine, uid = null, media = null) {
  const fullQualityMachine = normalizeMachineRecord({
    ...rawMachine,
    ...(media?.imageDataUrl
      ? { imageUrl: media.imageDataUrl, photo: media.imageDataUrl }
      : {}),
    ...(media?.thumbDataUrl ? { thumbUrl: media.thumbDataUrl } : {}),
    ...(media?.imageHash ? { imageHash: media.imageHash } : {}),
  });

  // Okamžité prispôsobenie pre lokálne uloženie aj Firestore (bez čakania na Firebase Storage)
  const machine = await fitMachineEntriesForFirestore(fullQualityMachine);

  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(machine);
    tx.oncomplete = () => resolve(machine);
    tx.onerror = () => reject(tx.error);
  });

  if (uid) {
    try {
      await withTimeout(
        setDoc(
          doc(firestoreDb, 'users', uid, 'machines', machine.id),
          prepareMachineForFirestore(machine, uid)
        ),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
    } catch (err) {
      if (err?.code !== 'firestore/timeout') {
        throw err;
      }
      console.warn(
        '[firestore] Zápis trvá dlhšie – záznam je už uložený lokálne a dokončí sa na pozadí.'
      );
    }

    // Neblokujúci pokus o presun fotiek (1600px + 400px náhľad) do Firebase Storage na pozadí
    if (
      !storageUnavailableForSession &&
      hasInlineMediaEntries(fullQualityMachine)
    ) {
      void upgradeMachineMediaInBackground(fullQualityMachine, uid, media);
    }
  }
  return machine;
}

/**
 * Nahradí existujúcu fotku (na indexe `entryIndex`) v uloženom stroji novou fotkou,
 * náhľadom a `imageHash` a okamžite uloží zmenu do IndexedDB aj Firestore.
 */
export async function replaceMachinePhotoInDB(
  existingMachine,
  { entryIndex = 0, imageDataUrl = '', thumbDataUrl = '', imageHash = '' } = {},
  uid = null
) {
  const normalizedExisting = normalizeMachineRecord(existingMachine);
  const existingEntries = getMachineEntries(normalizedExisting);
  const safeIdx = Math.max(
    0,
    Math.min(Number(entryIndex) || 0, Math.max(0, existingEntries.length - 1))
  );

  const updatedEntries =
    existingEntries.length > 0
      ? existingEntries.map((entry, idx) =>
          idx === safeIdx
            ? {
                ...entry,
                photo: imageDataUrl || entry.photo,
                imageUrl: imageDataUrl || entry.imageUrl || entry.photo,
                ...(thumbDataUrl ? { thumbUrl: thumbDataUrl } : {}),
                ...(imageHash ? { imageHash } : {}),
              }
            : entry
        )
      : [
          {
            id: `entry-${normalizedExisting.id || Date.now()}-0`,
            photo: imageDataUrl,
            imageUrl: imageDataUrl,
            ...(thumbDataUrl ? { thumbUrl: thumbDataUrl } : {}),
            ...(imageHash ? { imageHash } : {}),
            location: normalizedExisting.location || '',
            lat: normalizedExisting.lat ?? null,
            lng: normalizedExisting.lng ?? null,
            gpsSource: normalizedExisting.gpsSource || '',
            createdAt: normalizedExisting.createdAt || Date.now(),
          },
        ];

  const cover = updatedEntries[0];
  const coverImageUrl =
    cover?.imageUrl || cover?.photo || imageDataUrl || normalizedExisting.imageUrl || '';
  const coverThumbUrl = cover?.thumbUrl || (safeIdx === 0 ? thumbDataUrl : '') || '';
  const coverImageHash = cover?.imageHash || (safeIdx === 0 ? imageHash : '') || '';

  const updatedRecord = normalizeMachineRecord({
    ...normalizedExisting,
    photo: coverImageUrl,
    imageUrl: coverImageUrl,
    ...(coverThumbUrl ? { thumbUrl: coverThumbUrl } : { thumbUrl: undefined }),
    ...(coverImageHash ? { imageHash: coverImageHash } : { imageHash: undefined }),
    entries: updatedEntries,
  });

  return saveMachineToDB(updatedRecord, uid, {
    imageDataUrl: coverImageUrl,
    thumbDataUrl: coverThumbUrl,
    imageHash: coverImageHash,
  });
}

export async function deleteMachineFromDB(id, uid = null) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (uid) {
    await deleteDoc(doc(firestoreDb, 'users', uid, 'machines', id));
  }
}

export async function clearAllMachinesFromDB(uid = null) {
  try {
    const db = await openDB();
    await clearStore(db);
    try {
      localStorage.setItem(CLEAN_START_FLAG, '1');
    } catch {
      // Ignore
    }
  } catch {
    // Non-fatal
  }

  if (uid) {
    const colRef = userMachinesCol(uid);
    const existingSnap = await getDocs(colRef);
    await deleteDocsSafely(existingSnap.docs);
  }

  return [];
}

/* =========================================================
   LOKÁLNE PARKOVISKO (OFFLINE FRONT FOTIEK V INDEXEDDB)
   ========================================================= */
export async function loadParkedPhotosFromDB() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PARKING_STORE_NAME, 'readonly');
      const req = tx.objectStore(PARKING_STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[db] Nepodarilo sa načítať Parkovisko z IndexedDB:', err);
    return [];
  }
}

export async function saveParkedPhotoToDB(item) {
  if (!item?.id) return item;
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PARKING_STORE_NAME, 'readwrite');
    tx.objectStore(PARKING_STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return item;
}

export async function deleteParkedPhotoFromDB(id) {
  if (!id) return;
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PARKING_STORE_NAME, 'readwrite');
    tx.objectStore(PARKING_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearParkedPhotosFromDB() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PARKING_STORE_NAME, 'readwrite');
    tx.objectStore(PARKING_STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

