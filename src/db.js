import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ref as storageRef,
  uploadString,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { db as firestoreDb, storage as firebaseStorage } from './firebase.js';
import {
  normalizeMachineRecord,
  getMachineEntries,
  removeEntryFromMachine,
  removeEntriesByIdFromMachine,
  normalizeCaptureSource,
  resolveSubcategoryById,
  fixTraktorBagerSpelling,
  isCapacityParkedMachine,
  isYellowParkedMachine,
} from './categories.js';
import {
  recompressDataUrl,
  generateThumbnailDataUrl,
} from './exif-gps.js';
import {
  CREW_CARD_BY_ID,
  isToyOrLegoMachine,
  resolveCrewCardId,
  validateStrictCrews,
} from './cards.js';
import { BUILDING_BY_ID } from './buildings.js';
import {
  readCapacitySimulationMode,
  resolveSimulatedCapacityState,
} from './utils/featureFlags.js';

const DB_NAME = 'garaz_strojov_db';
const DB_VERSION = 6;
const STORE_NAME = 'machines';
const PARKING_STORE_NAME = 'parking_queue';
const CLEAN_START_FLAG = 'garaz_clean_start_v5';
const PENDING_SYNC_OPS_KEY = 'garaz_pending_sync_ops_v1';
const LAST_SYNCED_UID_KEY = 'garaz_last_synced_uid_v1';
const PROGRESSION_STORAGE_KEY = 'garaz_progression_state_v1';

let pendingStorageOverride = null;
let memoryPendingStore = {};
let memoryLastSyncedUid = null;
let memoryProgressionStore = {};

function getPendingStorage(storageOverride = null) {
  if (storageOverride) return storageOverride;
  if (pendingStorageOverride) return pendingStorageOverride;
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      return localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function setPendingStorageForTests(storageObj = null) {
  pendingStorageOverride = storageObj;
  memoryPendingStore = {};
  memoryLastSyncedUid = null;
  memoryProgressionStore = {};
}

export function getLastSyncedUid(storageOverride = null) {
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      const val = storage.getItem(LAST_SYNCED_UID_KEY);
      if (val && typeof val === 'string' && val.trim()) {
        memoryLastSyncedUid = val.trim();
        return memoryLastSyncedUid;
      }
      return null;
    } catch {
      // Fallback to memory
    }
  }
  return memoryLastSyncedUid;
}

export function setLastSyncedUid(uid, storageOverride = null) {
  const clean = typeof uid === 'string' && uid.trim() ? uid.trim() : null;
  memoryLastSyncedUid = clean;
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      if (clean) {
        storage.setItem(LAST_SYNCED_UID_KEY, clean);
      } else {
        storage.removeItem(LAST_SYNCED_UID_KEY);
      }
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }
  return clean;
}

function emptyPendingOps() {
  return {
    deletedMachines: {},
    deletedEntries: {},
    clearAllBefore: null,
  };
}

function readAllPendingStore(storageOverride = null) {
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      const raw = storage.getItem(PENDING_SYNC_OPS_KEY);
      if (!raw) {
        memoryPendingStore = {};
        return {};
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        memoryPendingStore = parsed;
        return parsed;
      }
    } catch {
      // Fallback to in-memory mirror
    }
  }
  return memoryPendingStore && typeof memoryPendingStore === 'object'
    ? memoryPendingStore
    : {};
}

function writeAllPendingStore(allOps, storageOverride = null) {
  memoryPendingStore = allOps || {};
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      const keys = Object.keys(memoryPendingStore);
      if (keys.length === 0) {
        storage.removeItem(PENDING_SYNC_OPS_KEY);
      } else {
        storage.setItem(PENDING_SYNC_OPS_KEY, JSON.stringify(memoryPendingStore));
      }
    } catch {
      // Non-fatal; in-memory mirror still protects active session
    }
  }
}

export function readPendingSyncOps(uid, storageOverride = null) {
  if (!uid) return emptyPendingOps();
  const all = readAllPendingStore(storageOverride);
  const raw = all[uid];
  if (!raw || typeof raw !== 'object') return emptyPendingOps();
  return {
    deletedMachines:
      raw.deletedMachines && typeof raw.deletedMachines === 'object'
        ? { ...raw.deletedMachines }
        : {},
    deletedEntries:
      raw.deletedEntries && typeof raw.deletedEntries === 'object'
        ? { ...raw.deletedEntries }
        : {},
    clearAllBefore:
      typeof raw.clearAllBefore === 'number' && Number.isFinite(raw.clearAllBefore)
        ? raw.clearAllBefore
        : null,
  };
}

export function writePendingSyncOps(uid, ops, storageOverride = null) {
  if (!uid) return emptyPendingOps();
  const normalized = {
    deletedMachines:
      ops?.deletedMachines && typeof ops.deletedMachines === 'object'
        ? ops.deletedMachines
        : {},
    deletedEntries:
      ops?.deletedEntries && typeof ops.deletedEntries === 'object'
        ? ops.deletedEntries
        : {},
    clearAllBefore:
      typeof ops?.clearAllBefore === 'number' && Number.isFinite(ops.clearAllBefore)
        ? ops.clearAllBefore
        : null,
  };
  const all = { ...readAllPendingStore(storageOverride) };
  const isEmpty =
    Object.keys(normalized.deletedMachines).length === 0 &&
    Object.keys(normalized.deletedEntries).length === 0 &&
    normalized.clearAllBefore === null;
  if (isEmpty) {
    delete all[uid];
  } else {
    all[uid] = normalized;
  }
  writeAllPendingStore(all, storageOverride);
  return normalized;
}

export function countPendingSyncOps(uid, storageOverride = null) {
  if (!uid) return 0;
  const ops = readPendingSyncOps(uid, storageOverride);
  return (
    Object.keys(ops.deletedMachines).length +
    Object.keys(ops.deletedEntries).length +
    (ops.clearAllBefore !== null ? 1 : 0)
  );
}

export function hasPendingSyncOps(uid, storageOverride = null) {
  return countPendingSyncOps(uid, storageOverride) > 0;
}

function dedupeStrings(arr) {
  if (!Array.isArray(arr)) return [];
  return Array.from(
    new Set(arr.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))
  );
}

export function queuePendingMachineDelete(
  uid,
  machineId,
  { storagePaths = [], deletedAt = Date.now() } = {},
  storageOverride = null
) {
  if (!uid || !machineId) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  const existing = ops.deletedMachines[machineId];
  ops.deletedMachines[machineId] = {
    deletedAt: Math.max(Number(existing?.deletedAt) || 0, Number(deletedAt) || Date.now()),
    storagePaths: dedupeStrings([
      ...(existing?.storagePaths || []),
      ...storagePaths,
    ]),
  };
  if (ops.deletedEntries[machineId]) {
    ops.deletedMachines[machineId].storagePaths = dedupeStrings([
      ...ops.deletedMachines[machineId].storagePaths,
      ...(ops.deletedEntries[machineId].storagePaths || []),
    ]);
    delete ops.deletedEntries[machineId];
  }
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function clearPendingMachineDelete(uid, machineId, storageOverride = null) {
  if (!uid || !machineId) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  if (!ops.deletedMachines[machineId]) return ops;
  delete ops.deletedMachines[machineId];
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function queuePendingEntryDelete(
  uid,
  machineId,
  entryId,
  { storagePaths = [], updatedAt = Date.now() } = {},
  storageOverride = null
) {
  if (!uid || !machineId || !entryId) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  if (ops.deletedMachines[machineId]) {
    return ops;
  }
  const existing = ops.deletedEntries[machineId];
  ops.deletedEntries[machineId] = {
    entryIds: dedupeStrings([...(existing?.entryIds || []), entryId]),
    storagePaths: dedupeStrings([
      ...(existing?.storagePaths || []),
      ...storagePaths,
    ]),
    updatedAt: Math.max(Number(existing?.updatedAt) || 0, Number(updatedAt) || Date.now()),
  };
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function clearPendingEntryIds(
  uid,
  machineId,
  entryIdsToClear = null,
  storageOverride = null
) {
  if (!uid || !machineId) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  const existing = ops.deletedEntries[machineId];
  if (!existing) return ops;

  if (!entryIdsToClear) {
    delete ops.deletedEntries[machineId];
    return writePendingSyncOps(uid, ops, storageOverride);
  }

  const clearSet = new Set(Array.isArray(entryIdsToClear) ? entryIdsToClear : [entryIdsToClear]);
  const remainingIds = (existing.entryIds || []).filter((id) => !clearSet.has(id));
  if (remainingIds.length === 0) {
    delete ops.deletedEntries[machineId];
  } else {
    ops.deletedEntries[machineId] = {
      ...existing,
      entryIds: remainingIds,
    };
  }
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function queuePendingClearAll(
  uid,
  { machineIds = [], storagePathsById = {}, clearedAt = Date.now() } = {},
  storageOverride = null
) {
  if (!uid) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  const ts = Number(clearedAt) || Date.now();
  ops.clearAllBefore = Math.max(ops.clearAllBefore || 0, ts);
  for (const id of machineIds) {
    if (!id || isLegacySeedId(id)) continue;
    const existing = ops.deletedMachines[id];
    ops.deletedMachines[id] = {
      deletedAt: Math.max(Number(existing?.deletedAt) || 0, ts),
      storagePaths: dedupeStrings([
        ...(existing?.storagePaths || []),
        ...(storagePathsById[id] || []),
      ]),
    };
  }
  ops.deletedEntries = {};
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function clearPendingClearAll(uid, storageOverride = null) {
  if (!uid) return emptyPendingOps();
  const ops = readPendingSyncOps(uid, storageOverride);
  if (ops.clearAllBefore === null) return ops;
  ops.clearAllBefore = null;
  return writePendingSyncOps(uid, ops, storageOverride);
}

export function isMachinePendingDelete(
  uid,
  machineId,
  createdAt = null,
  storageOverride = null
) {
  if (!uid || !machineId) return false;
  const ops = readPendingSyncOps(uid, storageOverride);
  if (ops.deletedMachines[machineId]) return true;
  if (
    ops.clearAllBefore !== null &&
    typeof createdAt === 'number' &&
    Number.isFinite(createdAt) &&
    createdAt <= ops.clearAllBefore
  ) {
    return true;
  }
  return false;
}

export function hasPendingEntryDeletes(uid, machineId, storageOverride = null) {
  if (!uid || !machineId) return false;
  const ops = readPendingSyncOps(uid, storageOverride);
  return Boolean(ops.deletedEntries[machineId]?.entryIds?.length);
}

/**
 * Odfiltruje z načítaného zoznamu strojov všetky lokálne zmazané stroje,
 * stroje staršie ako `clearAllBefore` a jednotlivo zmazané fotografie (`entries`),
 * ktoré ešte čakajú na potvrdenie vo Firestore.
 */
export function applyPendingDeletesToList(uid, machines = [], storageOverride = null) {
  const list = Array.isArray(machines) ? machines : [];
  if (!uid) {
    return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  const ops = readPendingSyncOps(uid, storageOverride);
  const hasDeletedMachines = Object.keys(ops.deletedMachines).length > 0;
  const hasDeletedEntries = Object.keys(ops.deletedEntries).length > 0;
  const hasClearAll = ops.clearAllBefore !== null;

  if (!hasDeletedMachines && !hasDeletedEntries && !hasClearAll) {
    return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  const out = [];
  for (const machine of list) {
    if (!machine?.id) continue;
    if (ops.deletedMachines[machine.id]) continue;
    if (hasClearAll && (Number(machine.createdAt) || 0) <= ops.clearAllBefore) {
      continue;
    }

    const pendingEntryMeta = ops.deletedEntries[machine.id];
    if (pendingEntryMeta?.entryIds?.length > 0) {
      const pruned = removeEntriesByIdFromMachine(
        machine,
        new Set(pendingEntryMeta.entryIds)
      );
      if (!pruned) continue;
      out.push(pruned);
    } else {
      out.push(machine);
    }
  }

  return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function extractStoragePathFromUrl(url, uid = null) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;

  let candidatePath = null;
  if (trimmed.startsWith('users/')) {
    candidatePath = trimmed;
  } else {
    try {
      const parsed = new URL(trimmed);
      const firestorageMatch = parsed.pathname.match(/\/o\/(.+)$/);
      if (firestorageMatch && firestorageMatch[1]) {
        candidatePath = decodeURIComponent(firestorageMatch[1]);
      } else if (parsed.protocol === 'gs:') {
        candidatePath = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
      }
    } catch {
      return null;
    }
  }

  if (!candidatePath || !/^users\/[^/]+\/(?:machines|originals)\/.+/.test(candidatePath)) {
    return null;
  }
  if (
    uid &&
    !candidatePath.startsWith(`users/${uid}/machines/`) &&
    !candidatePath.startsWith(`users/${uid}/originals/`)
  ) {
    return null;
  }
  return candidatePath;
}

export function extractStoragePathsFromEntry(entry, uid = null) {
  if (!entry || typeof entry !== 'object') return [];
  const raw = [
    entry.imageUrl,
    entry.photo,
    entry.thumbUrl,
    entry.originalStoragePath,
    entry.originalPhotoUrl,
  ];
  return dedupeStrings(raw.map((u) => extractStoragePathFromUrl(u, uid)).filter(Boolean));
}

export function extractStoragePathsFromMachine(machine, uid = null) {
  if (!machine || typeof machine !== 'object') return [];
  const paths = [
    extractStoragePathFromUrl(machine.imageUrl, uid),
    extractStoragePathFromUrl(machine.photo, uid),
    extractStoragePathFromUrl(machine.thumbUrl, uid),
    extractStoragePathFromUrl(machine.originalStoragePath, uid),
    extractStoragePathFromUrl(machine.originalPhotoUrl, uid),
    extractStoragePathFromUrl(machine.secondaryPhotoUrl, uid),
    extractStoragePathFromUrl(machine.secondaryThumbUrl, uid),
    extractStoragePathFromUrl(machine.secondaryOriginalStoragePath, uid),
    extractStoragePathFromUrl(machine.secondaryOriginalPhotoUrl, uid),
  ].filter(Boolean);

  for (const entry of getMachineEntries(machine)) {
    paths.push(...extractStoragePathsFromEntry(entry, uid));
  }
  return dedupeStrings(paths);
}

function isDeviceOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export function isPermanentFirestoreError(err) {
  const code = String(err?.code || '').toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'invalid-argument' ||
    code === 'failed-precondition'
  );
}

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
  if (code === 'unauthenticated') {
    return 'Relácia Google prihlásenia vypršala. Prihlás sa prosím znova v Nastaveniach.';
  }
  if (code === 'unavailable' || code === 'firestore/timeout') {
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
 * normalizes any legacy 1-level categories, and filters out pending deletes so
 * deleted items never flash on startup before auth/sync finishes.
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

    const lastUid = getLastSyncedUid();
    const visibleMachines = lastUid
      ? applyPendingDeletesToList(lastUid, normalizedMachines)
      : normalizedMachines.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (hasSeedItems || !migrated || hasTaxonomyUpdates) {
      await clearStore(db);
      if (visibleMachines.length > 0) {
        await bulkInsert(db, visibleMachines);
      }
      try {
        localStorage.setItem(CLEAN_START_FLAG, '1');
      } catch {
        // Ignore storage restrictions
      }
    }

    return visibleMachines;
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

export async function loadUserProfile(uid, options = {}) {
  if (!uid) return null;
  try {
    let data = null;
    if (typeof options.getDocFn === 'function') {
      const res = await options.getDocFn(uid);
      if (!res) return null;
      data = typeof res.data === 'function' ? res.data() || {} : res;
    } else {
      const snap = await getDoc(doc(firestoreDb, 'users', uid));
      if (!snap.exists()) return null;
      data = snap.data() || {};
    }
    const rawFullAlbum =
      typeof data.fullAlbumUnlocked === 'boolean'
        ? data.fullAlbumUnlocked
        : typeof data.settings?.fullAlbumUnlocked === 'boolean'
          ? data.settings.fullAlbumUnlocked
          : null;
    return {
      nickname: typeof data.nickname === 'string' ? data.nickname.trim() : '',
      fullAlbumUnlocked: rawFullAlbum,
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

export async function saveUserFullAlbumUnlocked(uid, unlocked, options = {}) {
  const nextValue = Boolean(unlocked);
  if (!uid) return { saved: false, fullAlbumUnlocked: nextValue };
  const payload = {
    uid,
    fullAlbumUnlocked: nextValue,
    settings: {
      fullAlbumUnlocked: nextValue,
    },
    updatedAt: serverTimestamp(),
  };
  try {
    if (typeof options.setDocFn === 'function') {
      await options.setDocFn(uid, payload, { merge: true });
    } else {
      await setDoc(doc(firestoreDb, 'users', uid), payload, { merge: true });
    }
    return { saved: true, fullAlbumUnlocked: nextValue };
  } catch {
    // Non-fatal; localStorage still persists the preference offline
    return { saved: false, fullAlbumUnlocked: nextValue };
  }
}

const FIRESTORE_SAFE_DOC_BYTES = 880_000;
export const STORAGE_UPLOAD_TIMEOUT_MS = 5000;
export const ORIGINAL_UPLOAD_TIMEOUT_MS = 30000;
export const MAX_ORIGINAL_FILE_BYTES = 20 * 1024 * 1024;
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

function isUploadableOriginalBlob(val) {
  if (!val || typeof val !== 'object') return false;
  const isBlobLike =
    (typeof Blob !== 'undefined' && val instanceof Blob) ||
    val instanceof Uint8Array ||
    typeof val.arrayBuffer === 'function';
  if (!isBlobLike) return false;
  const size = Number(val.size ?? val.byteLength ?? 0);
  return Number.isFinite(size) && size > 0 && size <= MAX_ORIGINAL_FILE_BYTES;
}

function resolveOriginalExtension(blobOrFile) {
  const mime = String(blobOrFile?.type || '').trim().toLowerCase();
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/heic' || mime === 'image/heif') return 'heic';
  return 'jpg';
}

export function buildOriginalStoragePath(
  uid,
  machineId,
  { entryId = null, existingPaths = [], ext = 'jpg', isSecondary = false } = {}
) {
  const safeMachineId = sanitizeStorageSegment(machineId, 'machine');
  const cleanExt = sanitizeStorageSegment(ext, 'jpg').toLowerCase();
  const preferredPath = isSecondary
    ? `users/${uid}/originals/${safeMachineId}_2.${cleanExt}`
    : `users/${uid}/originals/${safeMachineId}.${cleanExt}`;
  const used = new Set(
    (Array.isArray(existingPaths) ? existingPaths : []).filter(
      (p) => typeof p === 'string' && p.trim()
    )
  );
  if (!used.has(preferredPath)) {
    return preferredPath;
  }
  const entryKey = sanitizeStorageSegment(entryId, `photo_${Date.now()}`);
  return `users/${uid}/originals/${safeMachineId}/${entryKey}.${cleanExt}`;
}

async function uploadDataUrlToStorage(path, dataUrl) {
  const fileRef = storageRef(firebaseStorage, path);
  await uploadString(fileRef, dataUrl, 'data_url', {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=31536000',
  });
  return getDownloadURL(fileRef);
}

async function uploadBlobToStorage(path, blobOrFile, contentType = 'image/jpeg') {
  const fileRef = storageRef(firebaseStorage, path);
  const resolvedType =
    (typeof blobOrFile?.type === 'string' && blobOrFile.type.startsWith('image/')
      ? blobOrFile.type
      : contentType) || 'image/jpeg';
  await uploadBytes(fileRef, blobOrFile, {
    contentType: resolvedType,
    cacheControl: 'public, max-age=31536000',
  });
  return getDownloadURL(fileRef);
}

async function deleteStorageObjectByPathOrUrl(pathOrUrl) {
  if (!firebaseStorage || !pathOrUrl) return;
  const fileRef = storageRef(firebaseStorage, pathOrUrl);
  await deleteObject(fileRef);
}

/**
 * Zozbiera všetky cesty/URL originálnych fotografií stroja v Firebase Storage na vymazanie
 * (vrátane primárneho `{machineId}.jpg` aj sekundárneho `{machineId}_2.jpg`).
 */
export function collectOriginalStorageTargets(machine, uid, machineId = null) {
  const targets = new Set();
  const resolvedId = machineId || machine?.id || '';
  const safeMachineId = resolvedId ? sanitizeStorageSegment(resolvedId, 'machine') : '';
  const canonicalPrimaryPath =
    uid && safeMachineId ? `users/${uid}/originals/${safeMachineId}.jpg` : '';
  const canonicalSecondaryPath =
    uid && safeMachineId ? `users/${uid}/originals/${safeMachineId}_2.jpg` : '';

  const addIfPresent = (pathVal, urlVal) => {
    const cleanPath = typeof pathVal === 'string' ? pathVal.trim() : '';
    const cleanUrl = typeof urlVal === 'string' ? urlVal.trim() : '';
    if (cleanPath) {
      targets.add(cleanPath);
      return true;
    }
    if (cleanUrl && (cleanUrl.startsWith('https://') || cleanUrl.startsWith('gs://'))) {
      targets.add(cleanUrl);
      return true;
    }
    return false;
  };

  let hasSecondaryPhoto = false;
  let hasExplicitSecondaryOriginal = false;

  if (machine && typeof machine === 'object') {
    addIfPresent(machine.originalStoragePath, machine.originalPhotoUrl);
    if (
      addIfPresent(
        machine.secondaryOriginalStoragePath,
        machine.secondaryOriginalPhotoUrl
      )
    ) {
      hasExplicitSecondaryOriginal = true;
    }
    const entries = getMachineEntries(machine);
    if (
      entries.length >= 2 ||
      Boolean(machine.secondaryPhotoUrl) ||
      Boolean(machine.secondaryOriginalPhotoUrl) ||
      Boolean(machine.secondaryOriginalStoragePath)
    ) {
      hasSecondaryPhoto = true;
    }
    entries.forEach((entry, idx) => {
      const added = addIfPresent(entry?.originalStoragePath, entry?.originalPhotoUrl);
      if (added && idx >= 1) {
        hasExplicitSecondaryOriginal = true;
      }
    });
  }

  if (targets.size === 0 && canonicalPrimaryPath) {
    targets.add(canonicalPrimaryPath);
  }
  if (hasSecondaryPhoto && !hasExplicitSecondaryOriginal && canonicalSecondaryPath) {
    targets.add(canonicalSecondaryPath);
  }

  return Array.from(targets);
}

/**
 * Zmaže originálne fotografie stroja (alebo jednej položky) z Firebase Storage, ak existujú.
 * Chýbajúci objekt (`storage/object-not-found`) sa ticho ignoruje.
 */
export async function deleteMachineOriginalsFromStorage(
  machineOrId,
  uid,
  options = {}
) {
  if (!uid) return [];
  const deleter = options.deleteFn || deleteStorageObjectByPathOrUrl;
  if (!options.deleteFn && !firebaseStorage) return [];
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const machineObj =
    typeof machineOrId === 'string' ? { id: machineOrId } : machineOrId;
  const machineId =
    typeof machineOrId === 'string' ? machineOrId : machineOrId?.id || options.machineId;
  const targets = collectOriginalStorageTargets(machineObj, uid, machineId);
  if (targets.length === 0) return [];

  const deleted = [];
  for (const target of targets) {
    try {
      await deleter(target);
      deleted.push(target);
    } catch (err) {
      if (err?.code === 'storage/object-not-found') continue;
      console.warn(
        '[storage] Nepodarilo sa zmazať originálnu fotku zo Storage:',
        target,
        err?.code || err?.message || err
      );
    }
  }
  return deleted;
}

/**
 * Nahrá hlavný obrázok aj malý náhľad (`*_thumb.jpg`) do Firebase Storage
 * a nahradí Base64 data URL za rýchle HTTPS odkazy (`imageUrl` + `thumbUrl`).
 * Ak je k dispozícii aj nekomprimovaný originál (`media.originalFile` / `media.originalBlob`),
 * nahrá ho do `users/{uid}/originals/{machineId}.jpg` a uloží jeho URL do `originalPhotoUrl`.
 * Pri 2. fotografii stroja nahrá aj jej optimalizovanú verziu (`secondaryPhotoUrl`) a nekomprimovaný
 * originál (`media.secondaryOriginalFile` -> `users/{uid}/originals/{machineId}_2.jpg` -> `secondaryOriginalPhotoUrl`).
 * Používa krátky timeout (5 s) a session circuit-breaker pre optimalizované médiá,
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
  const originalUploader =
    options.uploadOriginalFn || options.uploadFn || uploadBlobToStorage;
  const timeoutMs =
    typeof options.timeoutMs === 'number'
      ? options.timeoutMs
      : STORAGE_UPLOAD_TIMEOUT_MS;
  const originalTimeoutMs =
    typeof options.originalTimeoutMs === 'number'
      ? options.originalTimeoutMs
      : ORIGINAL_UPLOAD_TIMEOUT_MS;

  if (
    !uid ||
    storageUnavailableForSession ||
    (!options.uploadFn && !options.uploadOriginalFn && !firebaseStorage) ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return normalized;
  }

  const entries = getMachineEntries(normalized);
  if (entries.length === 0) return normalized;

  const safeMachineId = sanitizeStorageSegment(normalized.id, 'machine');
  const rawOriginalBlob = media?.originalFile || media?.originalBlob || null;
  const hasOriginalBlob = isUploadableOriginalBlob(rawOriginalBlob);
  const rawSecondaryOriginalBlob =
    media?.secondaryOriginalFile || media?.secondaryOriginalBlob || null;
  const hasSecondaryOriginalBlob = isUploadableOriginalBlob(rawSecondaryOriginalBlob);

  const targetEntryIdx = Math.max(
    0,
    Math.min(
      typeof options.targetEntryIndex === 'number' ? options.targetEntryIndex : 0,
      entries.length - 1
    )
  );
  const secondaryEntryIdx =
    typeof options.secondaryEntryIndex === 'number'
      ? options.secondaryEntryIndex
      : targetEntryIdx === 0 && entries.length >= 2
      ? 1
      : -1;

  const usedOriginalPaths = entries
    .map((e, i) =>
      i === targetEntryIdx || i === secondaryEntryIdx ? '' : e?.originalStoragePath || ''
    )
    .filter(Boolean);

  let changed = false;

  const nextEntries = [];
  for (let idx = 0; idx < entries.length; idx += 1) {
    const entry = entries[idx];
    const isPrimaryTarget = idx === targetEntryIdx;
    const isSecondaryTarget = idx === secondaryEntryIdx;

    let fullUrl =
      (isPrimaryTarget && media?.imageDataUrl) ||
      (isSecondaryTarget && media?.secondaryImageDataUrl) ||
      entry.imageUrl ||
      entry.photo ||
      '';
    let thumbUrl =
      (isPrimaryTarget && media?.thumbDataUrl) ||
      (isSecondaryTarget && media?.secondaryThumbDataUrl) ||
      entry.thumbUrl ||
      '';
    let originalPhotoUrl = entry.originalPhotoUrl || '';
    let originalFileSize = Number(entry.originalFileSize) || null;
    let originalStoragePath = entry.originalStoragePath || '';
    const captureSource =
      normalizeCaptureSource(
        (isPrimaryTarget && media?.captureSource) ||
          (isSecondaryTarget && (media?.secondaryCaptureSource || media?.captureSource)) ||
          entry.captureSource ||
          (idx === 0 || idx === 1 ? normalized.captureSource : null)
      ) || null;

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

    const blobToUpload = isPrimaryTarget
      ? hasOriginalBlob
        ? rawOriginalBlob
        : null
      : isSecondaryTarget && hasSecondaryOriginalBlob
      ? rawSecondaryOriginalBlob
      : null;

    if (blobToUpload && !originalPhotoUrl) {
      const ext = resolveOriginalExtension(blobToUpload);
      const originalPath = buildOriginalStoragePath(uid, normalized.id, {
        entryId: entry.id,
        existingPaths: usedOriginalPaths,
        ext,
        isSecondary: isSecondaryTarget || idx === 1,
      });
      const contentType =
        (typeof blobToUpload.type === 'string' &&
          blobToUpload.type.startsWith('image/') &&
          blobToUpload.type) ||
        'image/jpeg';
      try {
        const uploadedOriginalUrl = await withTimeout(
          originalUploader(originalPath, blobToUpload, contentType),
          originalTimeoutMs,
          'storage/original-timeout'
        );
        if (uploadedOriginalUrl) {
          originalPhotoUrl = uploadedOriginalUrl;
          originalStoragePath = originalPath;
          usedOriginalPaths.push(originalPath);
          originalFileSize =
            Number(blobToUpload.size ?? blobToUpload.byteLength) || originalFileSize;
          changed = true;
        }
      } catch (origErr) {
        console.warn(
          '[storage] Nahrávanie originálnej fotky v plnom rozlíšení zlyhalo (optimalizovaná fotka ostáva uložená):',
          origErr?.code || origErr?.message || origErr
        );
      }
    }

    nextEntries.push({
      ...entry,
      photo: fullUrl,
      imageUrl: fullUrl,
      ...(thumbUrl ? { thumbUrl } : {}),
      ...(originalPhotoUrl ? { originalPhotoUrl } : {}),
      ...(originalFileSize ? { originalFileSize } : {}),
      ...(originalStoragePath ? { originalStoragePath } : {}),
      ...(captureSource ? { captureSource } : {}),
    });
  }

  if (!changed) return normalized;

  const cover = nextEntries[0];
  const secondary = nextEntries[1] || null;
  return normalizeMachineRecord({
    ...normalized,
    photo: cover?.imageUrl || normalized.photo || '',
    imageUrl: cover?.imageUrl || normalized.imageUrl || normalized.photo || '',
    ...(cover?.thumbUrl ? { thumbUrl: cover.thumbUrl } : {}),
    ...(cover?.originalPhotoUrl
      ? { originalPhotoUrl: cover.originalPhotoUrl }
      : {}),
    ...(cover?.originalFileSize
      ? { originalFileSize: cover.originalFileSize }
      : {}),
    ...(cover?.originalStoragePath
      ? { originalStoragePath: cover.originalStoragePath }
      : {}),
    ...(cover?.captureSource ? { captureSource: cover.captureSource } : {}),
    ...(secondary?.imageUrl ? { secondaryPhotoUrl: secondary.imageUrl } : {}),
    ...(secondary?.thumbUrl ? { secondaryThumbUrl: secondary.thumbUrl } : {}),
    ...(secondary?.originalPhotoUrl
      ? { secondaryOriginalPhotoUrl: secondary.originalPhotoUrl }
      : {}),
    ...(secondary?.originalFileSize
      ? { secondaryOriginalFileSize: secondary.originalFileSize }
      : {}),
    ...(secondary?.originalStoragePath
      ? { secondaryOriginalStoragePath: secondary.originalStoragePath }
      : {}),
    entries: nextEntries,
  });
}

/**
 * Pripraví záznam pre zápis do Firestore s oboma adresami `imageUrl` (veľký obrázok)
 * aj `thumbUrl` (malý náhľad), bez zbytočnej duplikácie veľkých Base64 reťazcov pri offline fallbacku.
 * Zároveň bezpečne ukladá `originalPhotoUrl`, `originalFileSize`, `originalStoragePath`, `captureSource`
 * a polia 2. fotografie (`secondaryPhotoUrl`, `secondaryOriginalPhotoUrl`, `secondaryOriginalFileSize`).
 */
export function prepareMachineForFirestore(machine, uid = null) {
  const normalized = normalizeMachineRecord(machine);
  const entries = getMachineEntries(normalized);
  const coverImageUrl =
    entries[0]?.imageUrl || entries[0]?.photo || normalized.imageUrl || normalized.photo || '';
  const coverThumbUrl = entries[0]?.thumbUrl || normalized.thumbUrl || '';
  const coverOriginalPhotoUrl =
    entries[0]?.originalPhotoUrl || normalized.originalPhotoUrl || '';
  const coverOriginalFileSize =
    Number(entries[0]?.originalFileSize) || Number(normalized.originalFileSize) || null;
  const coverOriginalStoragePath =
    entries[0]?.originalStoragePath || normalized.originalStoragePath || '';
  const coverCaptureSource =
    normalizeCaptureSource(entries[0]?.captureSource) ||
    normalizeCaptureSource(normalized.captureSource);
  const coverImageHash = entries[0]?.imageHash || normalized.imageHash || '';
  const coverIsInlineDataUrl = isDataImageUrl(coverImageUrl);

  const secondaryPhotoUrl =
    entries[1]?.imageUrl || entries[1]?.photo || normalized.secondaryPhotoUrl || '';
  const secondaryThumbUrl = entries[1]?.thumbUrl || normalized.secondaryThumbUrl || '';
  const secondaryOriginalPhotoUrl =
    entries[1]?.originalPhotoUrl || normalized.secondaryOriginalPhotoUrl || '';
  const secondaryOriginalFileSize =
    Number(entries[1]?.originalFileSize) ||
    Number(normalized.secondaryOriginalFileSize) ||
    null;
  const secondaryOriginalStoragePath =
    entries[1]?.originalStoragePath || normalized.secondaryOriginalStoragePath || '';
  const secondaryImageHash = entries[1]?.imageHash || normalized.secondaryImageHash || '';
  const secondaryIsInlineDataUrl = isDataImageUrl(secondaryPhotoUrl);

  const compactEntries = entries.map((entry, idx) => {
    const entryImageUrl = entry.imageUrl || entry.photo || '';
    const entryThumbUrl = entry.thumbUrl || '';
    const entryOriginalPhotoUrl = entry.originalPhotoUrl || '';
    const entryOriginalFileSize = Number(entry.originalFileSize) || null;
    const entryOriginalStoragePath = entry.originalStoragePath || '';
    const entryCaptureSource = normalizeCaptureSource(entry.captureSource);
    const entryImageHash = entry.imageHash || '';
    const skipDupCoverPhoto = idx === 0 && isDataImageUrl(entryImageUrl);
    const skipDupCoverThumb = idx === 0 && isDataImageUrl(entryThumbUrl);
    return sanitizeForFirestore({
      id: entry.id,
      ...(!skipDupCoverPhoto
        ? { imageUrl: entryImageUrl, photo: entryImageUrl }
        : {}),
      ...(entryThumbUrl && !skipDupCoverThumb ? { thumbUrl: entryThumbUrl } : {}),
      ...(entryOriginalPhotoUrl ? { originalPhotoUrl: entryOriginalPhotoUrl } : {}),
      ...(entryOriginalFileSize ? { originalFileSize: entryOriginalFileSize } : {}),
      ...(entryOriginalStoragePath
        ? { originalStoragePath: entryOriginalStoragePath }
        : {}),
      ...(entryCaptureSource ? { captureSource: entryCaptureSource } : {}),
      ...(entryImageHash ? { imageHash: entryImageHash } : {}),
      location: entry.location,
      lat: entry.lat,
      lng: entry.lng,
      gpsSource: entry.gpsSource,
      createdAt: entry.createdAt,
      ...(entry.aiDiagnostics ? { aiDiagnostics: entry.aiDiagnostics } : {}),
      ...(entry.manuallyVerified ? { manuallyVerified: true } : {}),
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

  const {
    originalFile: _omitOrigFile,
    originalBlob: _omitOrigBlob,
    secondaryOriginalFile: _omitSecOrigFile,
    secondaryOriginalBlob: _omitSecOrigBlob,
    ...safeNormalized
  } = normalized;

  const rawSizeTierOverride =
    typeof normalized.sizeTierOverride === 'string'
      ? normalized.sizeTierOverride.trim().toLowerCase()
      : '';
  const normalizedSizeTierOverride =
    rawSizeTierOverride === 'small' ||
    rawSizeTierOverride === 'medium' ||
    rawSizeTierOverride === 'large'
      ? rawSizeTierOverride
      : normalized.sizeTierOverride === null
        ? null
        : undefined;

  return sanitizeForFirestore({
    ...safeNormalized,
    ...(normalizedSizeTierOverride !== undefined
      ? { sizeTierOverride: normalizedSizeTierOverride }
      : {}),
    legoSeries: normalized.legoSeries ?? null,
    legoSetNumber: normalized.legoSetNumber ?? null,
    legoReleaseYear: normalized.legoReleaseYear ?? null,
    legoInfo: normalized.legoInfo ?? null,
    imageUrl: coverImageUrl,
    // Keep `photo` synced for backwards compatibility; omit duplicate inline Base64 if already in `imageUrl`
    photo: coverIsInlineDataUrl ? undefined : coverImageUrl,
    ...(coverThumbUrl ? { thumbUrl: coverThumbUrl } : {}),
    ...(coverOriginalPhotoUrl ? { originalPhotoUrl: coverOriginalPhotoUrl } : {}),
    ...(coverOriginalFileSize ? { originalFileSize: coverOriginalFileSize } : {}),
    ...(coverOriginalStoragePath
      ? { originalStoragePath: coverOriginalStoragePath }
      : {}),
    ...(coverCaptureSource ? { captureSource: coverCaptureSource } : {}),
    ...(coverImageHash ? { imageHash: coverImageHash } : {}),
    // Keep secondaryPhotoUrl at top-level when hosted in Storage; omit duplicate inline Base64 already in entries[1]
    secondaryPhotoUrl:
      secondaryPhotoUrl && !secondaryIsInlineDataUrl ? secondaryPhotoUrl : undefined,
    secondaryThumbUrl:
      secondaryThumbUrl && !isDataImageUrl(secondaryThumbUrl)
        ? secondaryThumbUrl
        : undefined,
    ...(secondaryOriginalPhotoUrl
      ? { secondaryOriginalPhotoUrl }
      : { secondaryOriginalPhotoUrl: undefined }),
    ...(secondaryOriginalFileSize
      ? { secondaryOriginalFileSize }
      : { secondaryOriginalFileSize: undefined }),
    ...(secondaryOriginalStoragePath
      ? { secondaryOriginalStoragePath }
      : { secondaryOriginalStoragePath: undefined }),
    ...(secondaryImageHash
      ? { secondaryImageHash }
      : { secondaryImageHash: undefined }),
    entries: compactEntries,
    ...(compactStats && compactStats.length > 0 ? { stats: compactStats } : {}),
    ...(normalized.aiDiagnostics
      ? { aiDiagnostics: normalized.aiDiagnostics }
      : {}),
    ...(Array.isArray(normalized.candidateModels) &&
    normalized.candidateModels.length >= 2 &&
    !normalized.manuallyVerified
      ? {
          candidateModels: normalized.candidateModels.map((c) =>
            sanitizeForFirestore({
              name: c.name,
              ...(c.hint ? { hint: c.hint } : {}),
            })
          ),
        }
      : { candidateModels: undefined }),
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
let localCacheWriteChain = Promise.resolve();
const activeFlushPromises = new Map();

export function isCloudSyncActive() {
  return Boolean(activeUnsubscribe);
}

function enqueueLocalCacheWrite(task) {
  localCacheWriteChain = localCacheWriteChain
    .then(() => task())
    .catch(() => {});
  return localCacheWriteChain;
}

export async function deleteStoragePathsBestEffort(paths = [], options = {}) {
  const uniquePaths = dedupeStrings(paths);
  if (uniquePaths.length === 0) return;
  const online =
    typeof options.online === 'boolean' ? options.online : isDeviceOnline();
  const deleteFn =
    options.deleteFn ||
    ((path) => deleteObject(storageRef(firebaseStorage, path)));
  if (
    !online ||
    (!options.deleteFn && (storageUnavailableForSession || !firebaseStorage))
  ) {
    return;
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number'
      ? options.timeoutMs
      : STORAGE_UPLOAD_TIMEOUT_MS;

  try {
    await withTimeout(
      Promise.allSettled(
        uniquePaths.map(async (path) => {
          try {
            await deleteFn(path);
          } catch {
            // Ignore object-not-found / storage errors on best-effort cleanup
          }
        })
      ),
      timeoutMs,
      'storage/delete-timeout'
    );
  } catch {
    // Non-fatal: Storage cleanup must never block or fail machine deletion
  }
}

async function deleteDocsSafely(docs) {
  for (const docSnap of docs) {
    try {
      await withTimeout(
        deleteDoc(docSnap.ref),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
    } catch {
      // Non-fatal for legacy seed cleanup
    }
  }
}

async function backfillCloudTaxonomySafely(uid, items) {
  for (const rawItem of items) {
    if (!rawItem?.id || isLegacySeedId(rawItem.id)) continue;
    if (
      isMachinePendingDelete(uid, rawItem.id, rawItem.createdAt) ||
      hasPendingEntryDeletes(uid, rawItem.id)
    ) {
      continue;
    }
    const norm = normalizeMachineRecord(rawItem);
    try {
      const ref = doc(firestoreDb, 'users', uid, 'machines', norm.id);
      await withTimeout(
        updateDoc(ref, {
          group: norm.group,
          category: norm.category,
          subcategoryIcon: norm.subcategoryIcon,
          updatedAt: Date.now(),
        }),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
    } catch {
      // Skip if doc was deleted concurrently (not-found) or failed transiently
    }
  }
}

async function runFlushPendingDeletesPass(uid, options = {}) {
  const storageOverride = options.storage || null;
  const initialOps = readPendingSyncOps(uid, storageOverride);
  const initialCount = countPendingSyncOps(uid, storageOverride);
  if (initialCount === 0) {
    return { status: 'synced', remainingCount: 0, message: '' };
  }

  const online =
    typeof options.online === 'boolean' ? options.online : isDeviceOnline();
  if (!online) {
    return {
      status: 'queued',
      remainingCount: initialCount,
      message: 'Offline režim – zmeny sa zosynchronizujú s účtom po obnovení pripojenia.',
    };
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number'
      ? options.timeoutMs
      : FIRESTORE_WRITE_TIMEOUT_MS;
  const getDocsFn =
    options.getDocsFn || (() => getDocs(userMachinesCol(uid)));
  const getDocFn =
    options.getDocFn ||
    ((machineId) => getDoc(doc(firestoreDb, 'users', uid, 'machines', machineId)));
  const deleteDocFn =
    options.deleteDocFn ||
    ((machineId) => deleteDoc(doc(firestoreDb, 'users', uid, 'machines', machineId)));
  const setDocFn =
    options.setDocFn ||
    ((machineId, payload) =>
      setDoc(doc(firestoreDb, 'users', uid, 'machines', machineId), payload));

  let permanentError = null;
  const storagePathsToClean = [];

  // 1. Vymazanie celej garáže (`clearAllBefore`)
  const opsForClear = readPendingSyncOps(uid, storageOverride);
  if (opsForClear.clearAllBefore !== null) {
    const clearCutoff = opsForClear.clearAllBefore;
    try {
      const snap = await withTimeout(getDocsFn(), timeoutMs, 'firestore/timeout');
      const docs = Array.isArray(snap?.docs) ? snap.docs : [];
      let allCleared = true;

      for (const docSnap of docs) {
        const docId = docSnap?.id;
        if (!docId || isLegacySeedId(docId)) continue;
        const data = typeof docSnap.data === 'function' ? docSnap.data() : docSnap.data || {};
        const docCreatedAt = Number(data?.createdAt) || 0;
        if (docCreatedAt > clearCutoff) continue;

        try {
          await withTimeout(deleteDocFn(docId), timeoutMs, 'firestore/timeout');
          const queuedMeta = readPendingSyncOps(uid, storageOverride).deletedMachines[docId];
          if (queuedMeta?.storagePaths?.length) {
            storagePathsToClean.push(...queuedMeta.storagePaths);
          }
          storagePathsToClean.push(
            ...extractStoragePathsFromMachine({ id: docId, ...data }, uid)
          );
          clearPendingMachineDelete(uid, docId, storageOverride);
        } catch (err) {
          allCleared = false;
          queuePendingMachineDelete(
            uid,
            docId,
            {
              storagePaths: extractStoragePathsFromMachine({ id: docId, ...data }, uid),
              deletedAt: clearCutoff,
            },
            storageOverride
          );
          if (isPermanentFirestoreError(err) && !permanentError) {
            permanentError = err;
          }
        }
      }

      if (allCleared) {
        clearPendingClearAll(uid, storageOverride);
      }
    } catch (err) {
      if (isPermanentFirestoreError(err) && !permanentError) {
        permanentError = err;
      }
    }
  }

  // 2. Jednotlivo zmazané celé stroje (`deletedMachines`)
  const opsForMachines = readPendingSyncOps(uid, storageOverride);
  for (const [machineId, meta] of Object.entries(opsForMachines.deletedMachines)) {
    try {
      await withTimeout(deleteDocFn(machineId), timeoutMs, 'firestore/timeout');
      clearPendingMachineDelete(uid, machineId, storageOverride);
      if (Array.isArray(meta?.storagePaths) && meta.storagePaths.length > 0) {
        storagePathsToClean.push(...meta.storagePaths);
      }
    } catch (err) {
      if (isPermanentFirestoreError(err) && !permanentError) {
        permanentError = err;
      }
    }
  }

  // 3. Jednotlivo zmazané fotky zo strojov s viacerými fotkami (`deletedEntries`)
  const opsForEntries = readPendingSyncOps(uid, storageOverride);
  for (const [machineId, meta] of Object.entries(opsForEntries.deletedEntries)) {
    if (readPendingSyncOps(uid, storageOverride).deletedMachines[machineId]) {
      continue;
    }
    const entryIds = Array.isArray(meta?.entryIds) ? meta.entryIds : [];
    if (entryIds.length === 0) {
      clearPendingEntryIds(uid, machineId, null, storageOverride);
      continue;
    }

    try {
      const docSnap = await withTimeout(getDocFn(machineId), timeoutMs, 'firestore/timeout');
      const exists =
        typeof docSnap?.exists === 'function' ? docSnap.exists() : Boolean(docSnap?.exists);

      if (!exists) {
        clearPendingEntryIds(uid, machineId, entryIds, storageOverride);
        if (Array.isArray(meta?.storagePaths)) {
          storagePathsToClean.push(...meta.storagePaths);
        }
        continue;
      }

      const rawCloudData =
        typeof docSnap.data === 'function' ? docSnap.data() : docSnap.data || {};
      const cloudMachine = normalizeMachineRecord({ id: machineId, ...rawCloudData });
      const beforeEntries = getMachineEntries(cloudMachine);
      const pruned = removeEntriesByIdFromMachine(cloudMachine, new Set(entryIds));

      if (!pruned) {
        await withTimeout(deleteDocFn(machineId), timeoutMs, 'firestore/timeout');
        clearPendingEntryIds(uid, machineId, entryIds, storageOverride);
        storagePathsToClean.push(
          ...(meta?.storagePaths || []),
          ...extractStoragePathsFromMachine(cloudMachine, uid)
        );
      } else if (getMachineEntries(pruned).length !== beforeEntries.length) {
        const fitted = await fitMachineEntriesForFirestore(pruned);
        await withTimeout(
          setDocFn(machineId, prepareMachineForFirestore(fitted, uid)),
          timeoutMs,
          'firestore/timeout'
        );
        clearPendingEntryIds(uid, machineId, entryIds, storageOverride);
        if (Array.isArray(meta?.storagePaths)) {
          storagePathsToClean.push(...meta.storagePaths);
        }
      } else {
        // Cloud už tieto fotky neobsahuje
        clearPendingEntryIds(uid, machineId, entryIds, storageOverride);
        if (Array.isArray(meta?.storagePaths)) {
          storagePathsToClean.push(...meta.storagePaths);
        }
      }
    } catch (err) {
      if (isPermanentFirestoreError(err) && !permanentError) {
        permanentError = err;
      }
    }
  }

  if (storagePathsToClean.length > 0) {
    void deleteStoragePathsBestEffort(storagePathsToClean, {
      deleteFn: options.deleteStorageFn,
      online,
      timeoutMs: options.storageTimeoutMs,
    });
  }

  const remainingCount = countPendingSyncOps(uid, storageOverride);
  if (permanentError) {
    return {
      status: 'error',
      remainingCount,
      error: permanentError,
      message: formatFirestoreErrorSlovak(permanentError),
    };
  }
  if (remainingCount > 0) {
    return {
      status: 'queued',
      remainingCount,
      message: 'Offline režim – zmeny sa zosynchronizujú s účtom po obnovení pripojenia.',
    };
  }
  return { status: 'synced', remainingCount: 0, message: '' };
}

/**
 * Odošle do Cloud Firestore všetky lokálne zaevidované zmazania (celé stroje,
 * jednotlivé fotky aj „Vymazať všetky stroje“), ktoré čakali na pripojenie/prihlásenie.
 */
export async function flushPendingDeletes(uid, options = {}) {
  if (!uid) return { status: 'synced', remainingCount: 0, message: '' };

  // V testoch s vlastnými mockmi bežíme priamo bez zdieľaného zámku
  if (
    options.getDocsFn ||
    options.getDocFn ||
    options.deleteDocFn ||
    options.setDocFn ||
    options.storage
  ) {
    return runFlushPendingDeletesPass(uid, options);
  }

  if (activeFlushPromises.has(uid)) {
    return activeFlushPromises.get(uid);
  }

  const promise = (async () => {
    try {
      return await runFlushPendingDeletesPass(uid, options);
    } finally {
      activeFlushPromises.delete(uid);
    }
  })();

  activeFlushPromises.set(uid, promise);
  return promise;
}

/**
 * Synchronizes machines under `users/{uid}/machines` in Cloud Firestore when a user
 * signs in with Google. Cloud Firestore is the single source of truth: local cached
 * records are NEVER re-uploaded on login/refresh so deleted machines cannot resurrect.
 * Pending deletes queued locally (offline / pre-auth) are flushed first and masked
 * from incoming snapshots until confirmed in Firestore.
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
  setLastSyncedUid(uid);
  onSyncState?.({
    state: 'syncing',
    message: '⏳ Synchronizujem stroje s tvojím Google účtom...',
  });

  upsertUserProfile(user);

  try {
    // 1. Najprv dotiahni prípadné čakajúce zmazania z offline / pre-auth režimu
    const initialFlush = await flushPendingDeletes(uid);
    if (runId !== syncRunCounter) return () => {};

    const colRef = userMachinesCol(uid);
    const snap = await withTimeout(
      getDocs(colRef),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'firestore/timeout'
    );

    if (runId !== syncRunCounter) return () => {};

    const legacySeedDocs = snap.docs.filter((d) => isLegacySeedId(d.id));
    if (legacySeedDocs.length > 0) {
      await deleteDocsSafely(legacySeedDocs);
    }

    const nonSeedDocs = snap.docs.filter((d) => !isLegacySeedId(d.id));

    // Backfill normalized group + category in Firestore for legacy cloud records once per login
    // (only for docs that are NOT pending deletion, using updateDoc so deleted docs never resurrect)
    const cloudDocsNeedingUpgrade = nonSeedDocs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(
        (item) =>
          !isMachinePendingDelete(uid, item.id, item.createdAt) &&
          !hasPendingEntryDeletes(uid, item.id) &&
          needsTaxonomyMigration(item)
      );
    if (cloudDocsNeedingUpgrade.length > 0) {
      await backfillCloudTaxonomySafely(uid, cloudDocsNeedingUpgrade);
    }

    if (runId !== syncRunCounter) return () => {};

    let snapshotSeq = 0;
    let hadPermanentFlushError = initialFlush?.status === 'error';
    activeUnsubscribe = onSnapshot(
      colRef,
      (querySnap) => {
        if (runId !== syncRunCounter) return;
        const seq = ++snapshotSeq;
        const rawCloudList = querySnap.docs
          .filter((d) => !isLegacySeedId(d.id))
          .map((d) => normalizeMachineRecord({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const filteredList = applyPendingDeletesToList(uid, rawCloudList);
        onMachines?.(filteredList);

        const pendingNow = hasPendingSyncOps(uid);
        if (!pendingNow) {
          hadPermanentFlushError = false;
        }
        if (hadPermanentFlushError && pendingNow) {
          onSyncState?.({
            state: 'error',
            message:
              initialFlush?.message ||
              'Nepodarilo sa zosynchronizovať zmazanie s cloudom.',
          });
        } else if (pendingNow) {
          onSyncState?.({
            state: 'syncing',
            message: `⏳ Čaká na dosynchronizovanie zmazaní (${filteredList.length} strojov)`,
          });
        } else {
          onSyncState?.({
            state: 'synced',
            message: `☁️ Uložené pod Google účtom (${filteredList.length} strojov)`,
          });
        }

        if (pendingNow && isDeviceOnline() && !hadPermanentFlushError) {
          void flushPendingDeletes(uid).then((res) => {
            if (runId !== syncRunCounter) return;
            if (res?.status === 'error') {
              hadPermanentFlushError = true;
              onSyncState?.({
                state: 'error',
                message:
                  res.message || 'Nepodarilo sa zosynchronizovať zmazanie s cloudom.',
              });
            }
          });
        }

        enqueueLocalCacheWrite(async () => {
          if (runId !== syncRunCounter || seq !== snapshotSeq) return;
          const latestFiltered = applyPendingDeletesToList(uid, rawCloudList);
          await replaceLocalCache(latestFiltered);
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

export async function upgradeMachineMediaInBackground(
  fullQualityMachine,
  uid,
  media,
  options = {}
) {
  const storageOverride = options.storage || null;
  try {
    if (
      !fullQualityMachine?.id ||
      !uid ||
      isMachinePendingDelete(
        uid,
        fullQualityMachine.id,
        fullQualityMachine.createdAt,
        storageOverride
      ) ||
      hasPendingEntryDeletes(uid, fullQualityMachine.id, storageOverride)
    ) {
      return false;
    }

    const uploadOpts = {
      ...(options.uploadFn ? { uploadFn: options.uploadFn } : {}),
      ...(options.uploadOriginalFn
        ? { uploadOriginalFn: options.uploadOriginalFn }
        : {}),
      ...(typeof options.timeoutMs === 'number'
        ? { timeoutMs: options.timeoutMs }
        : {}),
      ...(typeof options.originalTimeoutMs === 'number'
        ? { originalTimeoutMs: options.originalTimeoutMs }
        : {}),
      ...(typeof options.targetEntryIndex === 'number'
        ? { targetEntryIndex: options.targetEntryIndex }
        : {}),
    };

    const upgraded = await uploadMachineMediaToStorage(
      fullQualityMachine,
      uid,
      media,
      uploadOpts
    );
    if (!upgraded || upgraded === fullQualityMachine) return false;
    if (
      upgraded.imageUrl === fullQualityMachine.imageUrl &&
      upgraded.thumbUrl === fullQualityMachine.thumbUrl &&
      upgraded.originalPhotoUrl === fullQualityMachine.originalPhotoUrl &&
      upgraded.secondaryPhotoUrl === fullQualityMachine.secondaryPhotoUrl &&
      upgraded.secondaryOriginalPhotoUrl ===
        fullQualityMachine.secondaryOriginalPhotoUrl
    ) {
      return false;
    }

    // Znova over po dokončení uploadu, že stroj medzitým nebol zmazaný ani upravený
    if (
      isMachinePendingDelete(
        uid,
        upgraded.id,
        upgraded.createdAt,
        storageOverride
      ) ||
      hasPendingEntryDeletes(uid, upgraded.id, storageOverride)
    ) {
      void deleteStoragePathsBestEffort(
        extractStoragePathsFromMachine(upgraded, uid),
        { deleteFn: options.deleteStorageFn }
      );
      return false;
    }

    const expectedEntryIds = getMachineEntries(fullQualityMachine)
      .map((e) => e?.id)
      .filter(Boolean);

    if (options.readLocalFn) {
      const currentLocal = await options.readLocalFn(upgraded.id);
      if (!currentLocal) return false;
      const currentEntryIds = getMachineEntries(currentLocal)
        .map((e) => e?.id)
        .filter(Boolean);
      if (
        currentEntryIds.length !== expectedEntryIds.length ||
        currentEntryIds.some((id, idx) => id !== expectedEntryIds[idx])
      ) {
        return false;
      }
      if (options.writeLocalFn) {
        await options.writeLocalFn(upgraded);
      }
    } else {
      let currentLocal = null;
      try {
        const db = await openDB();
        currentLocal = await readMachineByIdFromDB(db, upgraded.id);
        if (!currentLocal) return false;
        const currentEntryIds = getMachineEntries(currentLocal)
          .map((e) => e?.id)
          .filter(Boolean);
        if (
          currentEntryIds.length !== expectedEntryIds.length ||
          currentEntryIds.some((id, idx) => id !== expectedEntryIds[idx])
        ) {
          return false;
        }
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(upgraded);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // Ak sa nepodarilo overiť lokálny stav, radšej nezapisuj do cloudu (predíde vzkrieseniu zmazaného stroja)
        return false;
      }
    }

    // Použi `updateDoc` namiesto `setDoc`: ak bol dokument medzitým zmazaný na ktoromkoľvek zariadení,
    // Firestore vráti `not-found` a zmazaný stroj nikdy nevzkriesi.
    const prepared = prepareMachineForFirestore(upgraded, uid);
    const mediaPatch = sanitizeForFirestore({
      imageUrl: prepared.imageUrl,
      photo: prepared.photo,
      ...(prepared.thumbUrl ? { thumbUrl: prepared.thumbUrl } : {}),
      ...(prepared.originalPhotoUrl
        ? { originalPhotoUrl: prepared.originalPhotoUrl }
        : {}),
      ...(prepared.originalFileSize
        ? { originalFileSize: prepared.originalFileSize }
        : {}),
      ...(prepared.originalStoragePath
        ? { originalStoragePath: prepared.originalStoragePath }
        : {}),
      ...(prepared.captureSource
        ? { captureSource: prepared.captureSource }
        : {}),
      ...(prepared.secondaryPhotoUrl
        ? { secondaryPhotoUrl: prepared.secondaryPhotoUrl }
        : {}),
      ...(prepared.secondaryThumbUrl
        ? { secondaryThumbUrl: prepared.secondaryThumbUrl }
        : {}),
      ...(prepared.secondaryOriginalPhotoUrl
        ? { secondaryOriginalPhotoUrl: prepared.secondaryOriginalPhotoUrl }
        : {}),
      ...(prepared.secondaryOriginalFileSize
        ? { secondaryOriginalFileSize: prepared.secondaryOriginalFileSize }
        : {}),
      ...(prepared.secondaryOriginalStoragePath
        ? { secondaryOriginalStoragePath: prepared.secondaryOriginalStoragePath }
        : {}),
      entries: prepared.entries,
      updatedAt: Date.now(),
    });

    const updateDocFn =
      options.updateDocFn ||
      ((id, patch) => updateDoc(doc(firestoreDb, 'users', uid, 'machines', id), patch));

    await withTimeout(
      updateDocFn(upgraded.id, mediaPatch),
      typeof options.firestoreTimeoutMs === 'number'
        ? options.firestoreTimeoutMs
        : FIRESTORE_WRITE_TIMEOUT_MS,
      'firestore/timeout'
    );
    return true;
  } catch {
    // Background Storage upgrade je čisto voliteľné zrýchlenie; záznam je už bezpečne uložený
    return false;
  }
}

export async function saveMachineToDB(
  rawMachine,
  uid = null,
  media = null,
  options = null
) {
  const effectiveUid = uid || getLastSyncedUid();
  let safeCreatedAt = Number(rawMachine?.createdAt) || Date.now();
  if (effectiveUid) {
    const ops = readPendingSyncOps(effectiveUid);
    if (ops.clearAllBefore !== null && safeCreatedAt <= ops.clearAllBefore) {
      safeCreatedAt = ops.clearAllBefore + 1;
    }
  }

  const rawOriginalBlob = media?.originalFile || media?.originalBlob || null;
  const rawSecondaryOriginalBlob =
    media?.secondaryOriginalFile || media?.secondaryOriginalBlob || null;
  const originalFileSize =
    Number(media?.originalFileSize) ||
    Number(rawOriginalBlob?.size) ||
    Number(rawMachine?.originalFileSize) ||
    null;
  const secondaryOriginalFileSize =
    Number(media?.secondaryOriginalFileSize) ||
    Number(rawSecondaryOriginalBlob?.size) ||
    Number(rawMachine?.secondaryOriginalFileSize) ||
    null;
  const captureSource =
    normalizeCaptureSource(media?.captureSource) ||
    normalizeCaptureSource(rawMachine?.captureSource) ||
    null;

  const isTargetingCoverEntry =
    typeof media?.targetEntryIndex !== 'number' || media.targetEntryIndex === 0;

  let fullQualityMachine = normalizeMachineRecord({
    ...rawMachine,
    createdAt: safeCreatedAt,
    ...(isTargetingCoverEntry && media?.imageDataUrl
      ? { imageUrl: media.imageDataUrl, photo: media.imageDataUrl }
      : {}),
    ...(isTargetingCoverEntry && media?.thumbDataUrl
      ? { thumbUrl: media.thumbDataUrl }
      : {}),
    ...(isTargetingCoverEntry && media?.imageHash
      ? { imageHash: media.imageHash }
      : {}),
    ...(isTargetingCoverEntry && originalFileSize ? { originalFileSize } : {}),
    ...(media?.secondaryImageDataUrl
      ? { secondaryPhotoUrl: media.secondaryImageDataUrl }
      : {}),
    ...(media?.secondaryThumbDataUrl
      ? { secondaryThumbUrl: media.secondaryThumbDataUrl }
      : {}),
    ...(media?.secondaryImageHash
      ? { secondaryImageHash: media.secondaryImageHash }
      : {}),
    ...(secondaryOriginalFileSize ? { secondaryOriginalFileSize } : {}),
    ...(isTargetingCoverEntry && captureSource ? { captureSource } : {}),
  });

  if (options && (options.enforceCapacity || options.capacityState)) {
    let existingList = Array.isArray(options.existingMachines)
      ? options.existingMachines
      : null;
    if (!existingList) {
      try {
        const dbForCount = await openDB();
        existingList = await readAllFromDB(dbForCount);
      } catch {
        existingList = [];
      }
    }
    const capacityToUse =
      options.capacityState ||
      (await loadProgressionStateFromDB(effectiveUid))?.capacity ||
      DEFAULT_GARAGE_CAPACITY;
    fullQualityMachine = applyGarageCapacityGuard(
      fullQualityMachine,
      existingList,
      capacityToUse,
      { simulationMode: options.simulationMode }
    );
  }

  if (effectiveUid && fullQualityMachine?.id) {
    clearPendingMachineDelete(effectiveUid, fullQualityMachine.id);
  }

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

    // Neblokujúci pokus o presun fotiek (optimalizované 1600px + 400px náhľad + originály v plnom rozlíšení) do Firebase Storage na pozadí
    const hasOriginalToUpload =
      isUploadableOriginalBlob(rawOriginalBlob) ||
      isUploadableOriginalBlob(rawSecondaryOriginalBlob);
    if (
      !storageUnavailableForSession &&
      (hasInlineMediaEntries(fullQualityMachine) || hasOriginalToUpload)
    ) {
      const targetEntryIndex =
        typeof media?.targetEntryIndex === 'number' ? media.targetEntryIndex : 0;
      void upgradeMachineMediaInBackground(fullQualityMachine, uid, media, {
        targetEntryIndex,
      });
    }
  }
  return machine;
}

function buildUpdatedDisplayNameForBrand(existing, nextBrand, fallbackCategory) {
  const prevExact = String(existing?.exactName || existing?.name || '').trim();
  const prevBrand = String(existing?.brand || '').trim();
  const prevModel = String(existing?.model || '').trim();

  if (prevBrand && prevExact.toLowerCase().startsWith(prevBrand.toLowerCase())) {
    const suffix = prevExact.slice(prevBrand.length).trim();
    if (nextBrand) {
      return suffix ? `${nextBrand} ${suffix}` : nextBrand;
    }
    return suffix || prevModel || fallbackCategory || prevExact;
  }

  if (nextBrand) {
    if (prevModel && !nextBrand.toLowerCase().includes(prevModel.toLowerCase())) {
      return `${nextBrand} ${prevModel}`;
    }
    return nextBrand;
  }

  return prevExact || fallbackCategory || '';
}

/**
 * Bezpečne aktualizuje iba metadáta uloženého stroja (`groupId`, `subcategoryId`, `brand`,
 * a odvodené polia `group`, `category`, `subcategoryIcon`, `exactName`, `name`) vo Firestore
 * (cez `updateDoc`) aj v lokálnej IndexedDB cache — bez prepisovania fotiek, `entries` či GPS.
 */
export async function updateMachineMetadata(
  machineId,
  updates = {},
  uid = null,
  options = {}
) {
  const cleanId = String(machineId || '').trim();
  if (!cleanId) {
    throw new Error('Chýba ID stroja (machineId) pre úpravu metadát.');
  }

  const effectiveUid =
    uid !== undefined && uid !== null
      ? uid
      : options.uid !== undefined
      ? options.uid
      : getLastSyncedUid();

  // 1. Load existing local record (never overwrite photos or untouched fields)
  let existingRecord = options.existingMachine || null;
  if (!existingRecord) {
    if (typeof options.localGetFn === 'function') {
      existingRecord = await options.localGetFn(cleanId);
    } else if (typeof indexedDB !== 'undefined') {
      const db = await openDB();
      existingRecord = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(cleanId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }
  }

  const baseRecord = existingRecord ? normalizeMachineRecord(existingRecord) : null;
  const now = Date.now();
  const firestorePatch = {
    manuallyVerified: true,
    updatedAt: now,
  };

  // 2. Resolve subcategoryId -> groupId authoritatively from src/categories.js
  const rawSubInput = updates.subcategoryId ?? updates.category ?? null;
  let resolvedSub = null;
  if (typeof rawSubInput === 'string' && rawSubInput.trim()) {
    resolvedSub = resolveSubcategoryById(rawSubInput);
    if (!resolvedSub) {
      throw new Error(`Neplatná podkategória: "${rawSubInput}".`);
    }
  }

  const nextIsToy =
    typeof updates.isToyOrModel === 'boolean'
      ? updates.isToyOrModel
      : updates.groupId === 'group-hracky' || updates.groupId === 'hracky'
      ? true
      : Boolean(baseRecord?.isToyOrModel);

  if (resolvedSub) {
    firestorePatch.group = resolvedSub.groupId;
    firestorePatch.groupId = resolvedSub.groupId;
    firestorePatch.category = resolvedSub.name;
    firestorePatch.subcategoryId = resolvedSub.subcategoryId;
    firestorePatch.subcategoryIcon = resolvedSub.icon;
    firestorePatch.categoryEmoji = nextIsToy
      ? '🧸'
      : resolvedSub.emoji || baseRecord?.categoryEmoji || '🚜';
  } else if (
    typeof updates.groupId === 'string' &&
    updates.groupId.trim() &&
    updates.groupId !== 'group-hracky' &&
    updates.groupId !== 'hracky'
  ) {
    firestorePatch.group = updates.groupId.trim();
    firestorePatch.groupId = updates.groupId.trim();
  }

  if (
    typeof updates.isToyOrModel === 'boolean' ||
    updates.groupId === 'group-hracky' ||
    updates.groupId === 'hracky'
  ) {
    firestorePatch.isToyOrModel = nextIsToy;
    if (nextIsToy) {
      firestorePatch.categoryEmoji = '🧸';
    }
  }

  // 3. Brand (and derived display name if needed)
  if (updates.brand !== undefined) {
    const cleanBrand = fixTraktorBagerSpelling(String(updates.brand ?? '').trim());
    firestorePatch.brand = cleanBrand;
    const explicitExact =
      typeof updates.exactName === 'string'
        ? fixTraktorBagerSpelling(updates.exactName.trim())
        : null;
    const nextDisplayName =
      explicitExact !== null && explicitExact !== ''
        ? explicitExact
        : buildUpdatedDisplayNameForBrand(
            baseRecord,
            cleanBrand,
            resolvedSub?.name || baseRecord?.category || ''
          );
    if (nextDisplayName) {
      firestorePatch.exactName = nextDisplayName;
      firestorePatch.name = nextDisplayName;
    }
  } else if (typeof updates.exactName === 'string' && updates.exactName.trim()) {
    const cleanExact = fixTraktorBagerSpelling(updates.exactName.trim());
    firestorePatch.exactName = cleanExact;
    firestorePatch.name = cleanExact;
  }

  if (updates.model !== undefined) {
    firestorePatch.model = fixTraktorBagerSpelling(String(updates.model ?? '').trim());
  }

  for (const legoField of ['legoSeries', 'legoSetNumber', 'legoReleaseYear', 'legoInfo']) {
    if (updates[legoField] !== undefined) {
      firestorePatch[legoField] = updates[legoField];
    }
  }

  if (updates.sizeTierOverride !== undefined) {
    const cleanTier =
      typeof updates.sizeTierOverride === 'string'
        ? updates.sizeTierOverride.trim().toLowerCase()
        : '';
    if (cleanTier === 'small' || cleanTier === 'medium' || cleanTier === 'large') {
      firestorePatch.sizeTierOverride = cleanTier;
    } else if (updates.sizeTierOverride === null || cleanTier === '') {
      firestorePatch.sizeTierOverride = null;
    } else {
      throw new Error(`Neplatná veľkostná trieda: "${updates.sizeTierOverride}".`);
    }
  }

  if (
    updates.candidateModels !== undefined ||
    (Array.isArray(baseRecord?.candidateModels) &&
      baseRecord.candidateModels.length > 0)
  ) {
    firestorePatch.candidateModels = [];
  }

  // 4. Merge into local record & persist to IndexedDB cache (preserving all photos/entries)
  const updatedMachine = baseRecord
    ? normalizeMachineRecord({
        ...baseRecord,
        ...firestorePatch,
        entries: getMachineEntries(baseRecord).map((entry) => ({
          ...entry,
          manuallyVerified: true,
        })),
      })
    : normalizeMachineRecord({
        id: cleanId,
        ...firestorePatch,
      });

  if (typeof options.localPutFn === 'function') {
    await options.localPutFn(updatedMachine);
  } else if (typeof indexedDB !== 'undefined') {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(updatedMachine);
      tx.oncomplete = () => resolve(updatedMachine);
      tx.onerror = () => reject(tx.error);
    });
  }

  // 5. Patch Firestore document via updateDoc (never setDoc -> photos & untouched fields stay safe)
  let synced = false;
  if (effectiveUid) {
    const runUpdateDoc =
      typeof options.updateDocFn === 'function'
        ? () => options.updateDocFn(cleanId, firestorePatch, effectiveUid)
        : () =>
            updateDoc(
              doc(firestoreDb, 'users', effectiveUid, 'machines', cleanId),
              firestorePatch
            );

    try {
      await withTimeout(
        runUpdateDoc(),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
      synced = true;
    } catch (err) {
      if (err?.code !== 'firestore/timeout') {
        throw err;
      }
      console.warn(
        '[firestore] Aktualizácia metadát trvá dlhšie – zmena je už uložená lokálne.'
      );
    }
  }

  return {
    machine: updatedMachine,
    patch: firestorePatch,
    synced,
  };
}

/**
 * Nahradí existujúcu fotku (na indexe `entryIndex`) v uloženom stroji novou fotkou,
 * náhľadom, `imageHash` aj originálnym súborom a okamžite uloží zmenu do IndexedDB aj Firestore.
 */
export async function replaceMachinePhotoInDB(
  existingMachine,
  {
    entryIndex = 0,
    imageDataUrl = '',
    thumbDataUrl = '',
    imageHash = '',
    originalFile = null,
    originalFileSize = null,
    captureSource = null,
  } = {},
  uid = null
) {
  const normalizedExisting = normalizeMachineRecord(existingMachine);
  const existingEntries = getMachineEntries(normalizedExisting);
  const safeIdx = Math.max(
    0,
    Math.min(Number(entryIndex) || 0, Math.max(0, existingEntries.length - 1))
  );
  const resolvedOrigSize =
    Number(originalFileSize) || Number(originalFile?.size) || null;
  const resolvedCaptureSource = normalizeCaptureSource(captureSource);

  const replacedOldEntry = existingEntries[safeIdx] || null;
  if (uid && replacedOldEntry && originalFile) {
    void deleteMachineOriginalsFromStorage(replacedOldEntry, uid, {
      machineId: normalizedExisting.id,
    });
  }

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
                originalPhotoUrl: undefined,
                originalStoragePath: undefined,
                ...(resolvedOrigSize ? { originalFileSize: resolvedOrigSize } : {}),
                ...(resolvedCaptureSource
                  ? { captureSource: resolvedCaptureSource }
                  : {}),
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
            ...(resolvedOrigSize ? { originalFileSize: resolvedOrigSize } : {}),
            ...(resolvedCaptureSource
              ? { captureSource: resolvedCaptureSource }
              : {}),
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
    originalPhotoUrl: cover?.originalPhotoUrl || undefined,
    originalStoragePath: cover?.originalStoragePath || undefined,
    originalFileSize: cover?.originalFileSize || undefined,
    captureSource: cover?.captureSource || normalizedExisting.captureSource || undefined,
    entries: updatedEntries,
  });

  return saveMachineToDB(updatedRecord, uid, {
    imageDataUrl: imageDataUrl || coverImageUrl,
    thumbDataUrl: thumbDataUrl || coverThumbUrl,
    imageHash: imageHash || coverImageHash,
    originalFile,
    originalFileSize: resolvedOrigSize,
    captureSource: resolvedCaptureSource,
    targetEntryIndex: safeIdx,
  });
}

export async function deleteMachineFromDB(machineOrId, uid = null, options = {}) {
  const id = typeof machineOrId === 'string' ? machineOrId : machineOrId?.id;
  if (!id) return { status: 'local', message: '' };

  let existingMachine =
    typeof machineOrId === 'object' && machineOrId
      ? machineOrId
      : options.machine || null;

  const effectiveUid = uid || getLastSyncedUid();
  let storagePaths = existingMachine
    ? extractStoragePathsFromMachine(existingMachine, effectiveUid)
    : [];

  // Synchrónne zapíš tombstone ešte pred prvým `await`, aby žiadny súbežný snapshot stroj nevzkriesil
  if (effectiveUid && !options.skipTombstone) {
    queuePendingMachineDelete(effectiveUid, id, { storagePaths });
  }

  if (!options.skipIndexedDB) {
    try {
      const db = await openDB();
      if (!existingMachine) {
        existingMachine = await readMachineByIdFromDB(db, id);
      }
      if (storagePaths.length === 0 && effectiveUid && existingMachine) {
        storagePaths = extractStoragePathsFromMachine(existingMachine, effectiveUid);
        if (storagePaths.length > 0 && !options.skipTombstone) {
          queuePendingMachineDelete(effectiveUid, id, { storagePaths });
        }
      }
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal if IndexedDB is temporarily locked; pending tombstone still masks the machine
    }
  }

  if (!uid) {
    if (effectiveUid) {
      return {
        status: 'queued',
        message: 'Zmazanie čaká na dokončenie prihlásenia a potom sa odošle do cloudu.',
      };
    }
    return { status: 'local', message: '' };
  }

  if (!isDeviceOnline()) {
    return {
      status: 'queued',
      message: 'Offline režim – zmazanie sa zosynchronizuje po obnovení pripojenia.',
    };
  }

  try {
    if (typeof options.deleteDocFn === 'function') {
      await options.deleteDocFn(uid, id);
    } else {
      await withTimeout(
        deleteDoc(doc(firestoreDb, 'users', uid, 'machines', id)),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'firestore/timeout'
      );
    }
    if (!options.skipTombstone) {
      clearPendingMachineDelete(uid, id);
    }
    const nonOriginalPaths = storagePaths.filter(
      (p) => !/^users\/[^/]+\/originals\//.test(p)
    );
    const storageDeleteFn = options.deleteStorageFn || options.deleteFn;
    if (nonOriginalPaths.length > 0) {
      await deleteStoragePathsBestEffort(nonOriginalPaths, {
        deleteFn: storageDeleteFn,
      });
    }
    await deleteMachineOriginalsFromStorage(existingMachine || { id }, uid, {
      ...options,
      ...(storageDeleteFn ? { deleteFn: storageDeleteFn } : {}),
    });
    return { status: 'synced', message: '' };
  } catch (err) {
    const message = formatFirestoreErrorSlovak(err);
    if (isPermanentFirestoreError(err)) {
      return { status: 'error', error: err, message };
    }
    return { status: 'queued', error: err, message };
  }
}

export async function deleteMachineEntryFromDB(machine, entryIndex, uid = null) {
  if (!machine?.id) {
    return { deletedWholeMachine: false, machine: null, status: 'local', message: '' };
  }

  const entries = getMachineEntries(machine);
  const safeIdx = Math.max(
    0,
    Math.min(Number(entryIndex) || 0, Math.max(0, entries.length - 1))
  );
  const removedEntry = entries[safeIdx] || null;
  const updated = removeEntryFromMachine(machine, safeIdx);

  if (!updated) {
    const deleteRes = await deleteMachineFromDB(machine, uid);
    return {
      deletedWholeMachine: true,
      machine: null,
      ...deleteRes,
    };
  }

  const effectiveUid = uid || getLastSyncedUid();
  const removedStoragePaths = extractStoragePathsFromEntry(removedEntry, effectiveUid);

  // Synchrónne zapíš odstránenie konkrétnej fotky pred prvým `await`
  if (effectiveUid && removedEntry?.id) {
    queuePendingEntryDelete(effectiveUid, machine.id, removedEntry.id, {
      storagePaths: removedStoragePaths,
    });
  }

  const fitted = await fitMachineEntriesForFirestore(updated);

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(fitted);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal; pending entry tombstone still hides removed entry
  }

  if (!uid) {
    if (effectiveUid) {
      return {
        deletedWholeMachine: false,
        machine: fitted,
        status: 'queued',
        message: 'Zmena čaká na dokončenie prihlásenia a potom sa odošle do cloudu.',
      };
    }
    return {
      deletedWholeMachine: false,
      machine: fitted,
      status: 'local',
      message: '',
    };
  }

  if (!isDeviceOnline()) {
    return {
      deletedWholeMachine: false,
      machine: fitted,
      status: 'queued',
      message: 'Offline režim – zmena sa zosynchronizuje po obnovení pripojenia.',
    };
  }

  try {
    await withTimeout(
      setDoc(
        doc(firestoreDb, 'users', uid, 'machines', fitted.id),
        prepareMachineForFirestore(fitted, uid)
      ),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'firestore/timeout'
    );
    if (removedEntry?.id) {
      clearPendingEntryIds(uid, machine.id, [removedEntry.id]);
    }
    if (removedStoragePaths.length > 0) {
      void deleteStoragePathsBestEffort(removedStoragePaths);
    }
    return {
      deletedWholeMachine: false,
      machine: fitted,
      status: 'synced',
      message: '',
    };
  } catch (err) {
    const message = formatFirestoreErrorSlovak(err);
    if (isPermanentFirestoreError(err)) {
      return {
        deletedWholeMachine: false,
        machine: fitted,
        status: 'error',
        error: err,
        message,
      };
    }
    return {
      deletedWholeMachine: false,
      machine: fitted,
      status: 'queued',
      error: err,
      message,
    };
  }
}

export async function clearAllMachinesFromDB(uid = null, knownMachines = []) {
  const effectiveUid = uid || getLastSyncedUid();
  const clearedAt = Date.now();
  const machineIds = [];
  const storagePathsById = {};

  for (const m of Array.isArray(knownMachines) ? knownMachines : []) {
    if (!m?.id || isLegacySeedId(m.id)) continue;
    machineIds.push(m.id);
    storagePathsById[m.id] = extractStoragePathsFromMachine(m, effectiveUid);
  }

  // Synchrónne zapíš tombstone pre celú garáž ešte pred prvým `await`
  if (effectiveUid) {
    queuePendingClearAll(effectiveUid, {
      machineIds,
      storagePathsById,
      clearedAt,
    });
  }

  try {
    const db = await openDB();
    if (effectiveUid) {
      const cached = await readAllFromDB(db);
      const extraIds = [];
      const extraPathsById = {};
      for (const m of cached) {
        if (!m?.id || isLegacySeedId(m.id)) continue;
        extraIds.push(m.id);
        extraPathsById[m.id] = extractStoragePathsFromMachine(m, effectiveUid);
      }
      if (extraIds.length > 0) {
        queuePendingClearAll(effectiveUid, {
          machineIds: extraIds,
          storagePathsById: extraPathsById,
          clearedAt,
        });
      }
    }
    await clearStore(db);
    try {
      localStorage.setItem(CLEAN_START_FLAG, '1');
    } catch {
      // Ignore
    }
  } catch {
    // Non-fatal
  }

  if (!uid) {
    return {
      machines: [],
      status: effectiveUid ? 'queued' : 'local',
      message: effectiveUid
        ? 'Vymazanie čaká na dokončenie prihlásenia a potom sa odošle do cloudu.'
        : '',
    };
  }

  const flushRes = await flushPendingDeletes(uid);
  return {
    machines: [],
    ...flushRes,
  };
}

/**
 * Vyčistí lokálnu cloudovú cache strojov v IndexedDB pri explicitnom odhlásení z Google účtu.
 * Parkovisko (`parking_queue`) ostáva nedotknuté. Prípadné neodoslané zmazania ostávajú
 * uložené pod pôvodným `uid`, takže iný účet neovplyvnia a pri opätovnom prihlásení sa dokončia.
 */
export async function clearLocalSessionCacheOnLogout(uid = null) {
  if (uid && isDeviceOnline() && hasPendingSyncOps(uid)) {
    try {
      await flushPendingDeletes(uid);
    } catch {
      // Non-fatal: logout must always proceed even if cloud flush fails
    }
  }

  ++syncRunCounter;
  if (activeUnsubscribe) {
    try {
      activeUnsubscribe();
    } catch {
      // Ignore unsubscribe errors
    }
    activeUnsubscribe = null;
  }

  setLastSyncedUid(null);

  await enqueueLocalCacheWrite(async () => {
    try {
      const db = await openDB();
      await clearStore(db);
    } catch {
      // Non-fatal if IndexedDB is busy
    }
  });
}

/* =========================================================
   LOKÁLNE PARKOVISKO (OFFLINE FRONT FOTIEK V INDEXEDDB)
   ========================================================= */

const ATTEMPTED_PARKING_STATUSES = new Set([
  'confirm',
  'rejected',
  'identified',
  'uncertain',
  'yellow',
  'review',
  'matched',
  'done',
  'completed',
]);

/**
 * Vyberie iba stroje na Parkovisku, ktoré ešte NIKDY neprešli AI identifikáciou
 * (napr. uložené v offline režime alebo bez predchádzajúceho AI pokusu).
 * Stroje, ktoré už AI raz vyhodnotila (vrátane žltých / neistých alebo zamietnutých),
 * vracia ako `false`, aby nevznikla nekonečná slučka.
 */
export function isNeverIdentifiedMachine(machine) {
  if (!machine || typeof machine !== 'object') return false;

  if (machine.aiAttempted === true) return false;
  if (machine.yellowWarning === true) return false;

  const rawAiStatus = String(machine.aiStatus || '').trim().toLowerCase();
  if (rawAiStatus && ATTEMPTED_PARKING_STATUSES.has(rawAiStatus)) {
    return false;
  }

  const rawStatus = String(machine.status || '').trim().toLowerCase();
  if (rawStatus && ATTEMPTED_PARKING_STATUSES.has(rawStatus)) {
    return false;
  }

  const rawMatchStatus = String(machine.matchStatus || '').trim().toLowerCase();
  if (rawMatchStatus === 'review' || rawMatchStatus === 'matched') {
    return false;
  }

  if (machine.pendingConfirmDraft && typeof machine.pendingConfirmDraft === 'object') {
    return false;
  }

  if (machine.aiDiagnostics && typeof machine.aiDiagnostics === 'object') {
    return false;
  }

  if (machine.aiMetadata && typeof machine.aiMetadata === 'object') {
    if (
      machine.aiMetadata.attempted === true ||
      Boolean(machine.aiMetadata.modelUsed) ||
      Boolean(machine.aiMetadata.confidence) ||
      Boolean(machine.aiMetadata.status)
    ) {
      return false;
    }
  }

  // Ak je to už riadne identifikovaný záznam zaradený do kategórie mimo Parkoviska
  const groupStr = String(machine.group || machine.groupId || '').trim().toLowerCase();
  const isAlreadyCategorizedOutsideParking =
    Boolean(groupStr) &&
    groupStr !== 'parkovisko' &&
    groupStr !== 'group-parkovisko' &&
    Boolean(machine.category) &&
    Boolean(machine.exactName || machine.name);
  if (isAlreadyCategorizedOutsideParking) {
    return false;
  }

  return true;
}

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

/* =========================================================
   KAPACITA GARÁŽE A PROGRES (KARTY, STAVBY, PARKOVISKO)
   ========================================================= */

export const DEFAULT_GARAGE_CAPACITY = Object.freeze({
  baseSlots: 10,
  earnedBonusSlots: 0,
  purchasedSlots: 0,
  isUnlimited: false,
});

export function normalizeGarageCapacity(rawCapacity) {
  const src = rawCapacity && typeof rawCapacity === 'object' ? rawCapacity : {};
  const toNonNegInt = (val, fallback) => {
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : fallback;
  };
  return {
    baseSlots: toNonNegInt(src.baseSlots, DEFAULT_GARAGE_CAPACITY.baseSlots),
    earnedBonusSlots: toNonNegInt(
      src.earnedBonusSlots,
      DEFAULT_GARAGE_CAPACITY.earnedBonusSlots
    ),
    purchasedSlots: toNonNegInt(
      src.purchasedSlots,
      DEFAULT_GARAGE_CAPACITY.purchasedSlots
    ),
    isUnlimited: Boolean(src.isUnlimited),
  };
}

/**
 * Vypočíta efektívnu kapacitu garáže (`baseSlots + earnedBonusSlots + purchasedSlots` alebo `Infinity`).
 * Voliteľne podporuje lokálnu testovaciu/admin simuláciu balíkov kapacity (`10`, `12`, `22`, `unlimited`).
 */
export function getEffectiveGarageCapacity(
  capacityState = DEFAULT_GARAGE_CAPACITY,
  { simulationMode = null, storage = null } = {}
) {
  const effectiveSimMode =
    simulationMode !== null && simulationMode !== undefined
      ? simulationMode
      : storage
      ? readCapacitySimulationMode(storage)
      : 'default';
  const resolved = normalizeGarageCapacity(
    resolveSimulatedCapacityState(capacityState, effectiveSimMode)
  );
  if (resolved.isUnlimited) {
    return Infinity;
  }
  return resolved.baseSlots + resolved.earnedBonusSlots + resolved.purchasedSlots;
}

/**
 * Spočíta aktívne overené reálne stroje v Garáži (vylúči Parkovisko, `garage_full` aj hračky/LEGO).
 */
export function countActiveGarageMachines(
  machines = [],
  { excludeMachineId = null, includeToys = false } = {}
) {
  if (!Array.isArray(machines)) return 0;
  let count = 0;
  for (const m of machines) {
    if (!m || typeof m !== 'object') continue;
    if (excludeMachineId && m.id === excludeMachineId) continue;
    if (isCapacityParkedMachine(m)) continue;
    if (typeof m.parkingReason === 'string' && m.parkingReason.trim() !== '') continue;
    if (!includeToys && isToyOrLegoMachine(m)) continue;
    const hasExplicitCheck =
      Boolean(m.aiDiagnostics) ||
      m.manuallyVerified === false ||
      (Array.isArray(m.entries) &&
        m.entries.some((e) => Boolean(e?.aiDiagnostics) || e?.manuallyVerified === false));
    if (hasExplicitCheck && isYellowParkedMachine(m)) continue;
    count += 1;
  }
  return count;
}

/**
 * Overí, či je garáž plná (`activeMachinesCount >= getEffectiveGarageCapacity(capacityState)`).
 * Prijíma buď číslo (`activeMachinesCount`) alebo pole strojov.
 */
export function isGarageFull(
  activeMachinesCount,
  capacityState = DEFAULT_GARAGE_CAPACITY,
  options = {}
) {
  const effectiveCapacity = getEffectiveGarageCapacity(capacityState, options);
  if (effectiveCapacity === Infinity) return false;
  const count = Array.isArray(activeMachinesCount)
    ? countActiveGarageMachines(activeMachinesCount, options)
    : Math.max(0, Math.trunc(Number(activeMachinesCount) || 0));
  return count >= effectiveCapacity;
}

/**
 * Ochrana kapacity pri ukladaní stroja (Parkovisko ako záchranná sieť):
 * ak sa ukladá nový overený skutočný stroj do plnej garáže (10/10, 12/12, ...),
 * namiesto blokovania uloženia ho označí príznakom `parkingReason: 'garage_full'`.
 * Existujúce aktívne stroje v garáži (editácia/zlúčenie fotky) ani hračky/LEGO neparkuje.
 */
export function applyGarageCapacityGuard(
  machine,
  existingMachines = [],
  capacityState = DEFAULT_GARAGE_CAPACITY,
  options = {}
) {
  if (!machine || typeof machine !== 'object') return machine;
  if (isToyOrLegoMachine(machine)) return machine;
  if (typeof machine.parkingReason === 'string' && machine.parkingReason.trim() !== '') {
    return machine;
  }

  // Ak stroj už existuje ako aktívny stroj v garáži (úprava / pridanie fotky), nezaberá nové miesto
  const existingList = Array.isArray(existingMachines) ? existingMachines : [];
  const alreadyActiveInGarage = existingList.some(
    (item) =>
      item &&
      item.id &&
      machine.id &&
      item.id === machine.id &&
      !isCapacityParkedMachine(item) &&
      !(typeof item.parkingReason === 'string' && item.parkingReason.trim() !== '')
  );
  if (alreadyActiveInGarage) {
    return machine;
  }

  const activeCount = countActiveGarageMachines(existingList, {
    excludeMachineId: machine.id || null,
  });
  if (!isGarageFull(activeCount, capacityState, options)) {
    return machine;
  }

  return normalizeMachineRecord({
    ...machine,
    parkingReason: 'garage_full',
  });
}

export function createDefaultProgressionState() {
  return {
    version: 1,
    capacity: { ...DEFAULT_GARAGE_CAPACITY },
    crews: [],
    heldFreeMachineIds: [],
    completedBuildings: {},
    updatedAt: 0,
  };
}

function normalizeCompletedBuildingsMap(rawMap, validCrewIds = null) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return out;
  }
  for (const [key, val] of Object.entries(rawMap)) {
    if (!BUILDING_BY_ID.has(key) || !val || typeof val !== 'object') continue;
    const rawMaintId =
      typeof val.maintenanceCrewId === 'string' && val.maintenanceCrewId.trim()
        ? val.maintenanceCrewId.trim()
        : null;
    const maintenanceCrewId =
      rawMaintId && (!validCrewIds || validCrewIds.has(rawMaintId))
        ? rawMaintId
        : null;
    out[key] = {
      buildingId: key,
      completedAt: Number(val.completedAt) || 0,
      firstCompletedAt: Number(val.firstCompletedAt) || Number(val.completedAt) || 0,
      completionCount: Math.max(1, Math.trunc(Number(val.completionCount) || 1)),
      bonusAwarded: Boolean(val.bonusAwarded),
      maintenanceCrewId,
      isGoldFrame: Boolean(maintenanceCrewId),
    };
  }
  return out;
}

function sanitizeStoredCrewsWithoutMachines(rawCrews) {
  if (!Array.isArray(rawCrews)) return [];
  const out = [];
  const seenIds = new Set();
  const seenCardIds = new Set();
  const claimedMachines = new Set();
  for (let i = 0; i < rawCrews.length; i += 1) {
    const c = rawCrews[i];
    if (!c || typeof c !== 'object') continue;
    const resolvedCardId = resolveCrewCardId(c.cardId);
    const card = CREW_CARD_BY_ID.get(resolvedCardId);
    if (!card) continue;
    if (seenCardIds.has(card.id)) continue;
    const machineIds = Array.isArray(c.machineIds)
      ? c.machineIds.filter((id) => typeof id === 'string' && id.trim())
      : [];
    if (machineIds.length !== card.slots.length) continue;
    if (new Set(machineIds).size !== card.slots.length) continue;
    if (machineIds.some((id) => claimedMachines.has(id))) continue;

    const crewId =
      typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `crew-${card.id}-1`;
    if (seenIds.has(crewId)) continue;

    seenCardIds.add(card.id);
    seenIds.add(crewId);
    for (const id of machineIds) claimedMachines.add(id);

    out.push({
      id: crewId,
      cardId: card.id,
      machineIds,
      brandBonus: Boolean(c.brandBonus),
      brandName:
        typeof c.brandName === 'string' && c.brandName.trim() ? c.brandName.trim() : null,
      assignedBuildingId:
        typeof c.assignedBuildingId === 'string' && c.assignedBuildingId.trim()
          ? c.assignedBuildingId.trim()
          : null,
      manual: Boolean(c.manual),
      createdAt: Number(c.createdAt) || 0,
    });
  }
  return out;
}

/**
 * Normalizuje stav kariet, stavieb a kapacity garáže.
 * Ak sú odovzdané `activeMachines`, zároveň vykoná prísnu 1:1 validáciu čiat (`validateStrictCrews`).
 */
export function normalizeProgressionState(raw, activeMachines = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const capacity = normalizeGarageCapacity(src.capacity);
  const crews = Array.isArray(activeMachines)
    ? validateStrictCrews(src.crews || [], activeMachines)
    : sanitizeStoredCrewsWithoutMachines(src.crews || []);
  const validCrewIds = new Set(crews.map((c) => c.id));
  const usedMachineIds = new Set();
  for (const c of crews) {
    for (const mId of c.machineIds || []) usedMachineIds.add(mId);
  }
  const activeMachineIdSet = Array.isArray(activeMachines)
    ? new Set(activeMachines.map((m) => m?.id).filter(Boolean))
    : null;
  const heldFreeMachineIds = Array.isArray(src.heldFreeMachineIds)
    ? [
        ...new Set(
          src.heldFreeMachineIds
            .filter((id) => typeof id === 'string' && id.trim())
            .map((id) => id.trim())
            .filter(
              (id) =>
                !usedMachineIds.has(id) &&
                (!activeMachineIdSet || activeMachineIdSet.has(id))
            )
        ),
      ]
    : [];
  const completedBuildings = normalizeCompletedBuildingsMap(
    src.completedBuildings,
    Array.isArray(activeMachines) ? validCrewIds : null
  );

  return {
    version: 1,
    capacity,
    crews,
    heldFreeMachineIds,
    completedBuildings,
    updatedAt: Number(src.updatedAt) || 0,
  };
}

function getProgressionScopeKey(uid) {
  return typeof uid === 'string' && uid.trim() ? uid.trim() : 'local';
}

function readAllProgressionLocalStore(storageOverride = null) {
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      const raw = storage.getItem(PROGRESSION_STORAGE_KEY);
      if (!raw) {
        memoryProgressionStore = {};
        return {};
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        memoryProgressionStore = parsed;
        return parsed;
      }
    } catch {
      // Fallback to in-memory mirror
    }
  }
  return memoryProgressionStore && typeof memoryProgressionStore === 'object'
    ? memoryProgressionStore
    : {};
}

function writeAllProgressionLocalStore(allStore, storageOverride = null) {
  memoryProgressionStore = allStore || {};
  const storage = getPendingStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(memoryProgressionStore));
    } catch {
      // Non-fatal in private browsing / quota limits
    }
  }
}

export function readLocalProgressionState(
  uid = null,
  { storageOverride = null, activeMachines = null } = {}
) {
  const scopeKey = getProgressionScopeKey(uid);
  const all = readAllProgressionLocalStore(storageOverride);
  return normalizeProgressionState(all[scopeKey] || createDefaultProgressionState(), activeMachines);
}

export function writeLocalProgressionState(
  rawState,
  uid = null,
  { storageOverride = null, activeMachines = null } = {}
) {
  const scopeKey = getProgressionScopeKey(uid);
  const normalized = normalizeProgressionState(
    {
      ...rawState,
      updatedAt: Number(rawState?.updatedAt) || Date.now(),
    },
    activeMachines
  );
  const all = { ...readAllProgressionLocalStore(storageOverride) };
  all[scopeKey] = normalized;
  writeAllProgressionLocalStore(all, storageOverride);
  return normalized;
}

/**
 * Načíta stav kariet, stavieb a kapacity z lokálnej cache a pri prihlásenom `uid` aj z Firestore
 * (`users/{uid}/progression/main`). Pri konflikte uprednostní novší `updatedAt`.
 */
export async function loadProgressionStateFromDB(
  uid = null,
  { storageOverride = null, activeMachines = null, getDocFn = null } = {}
) {
  const localState = readLocalProgressionState(uid, {
    storageOverride,
    activeMachines,
  });
  if (!uid) {
    return localState;
  }

  try {
    const reader =
      typeof getDocFn === 'function'
        ? () => getDocFn(uid)
        : () => getDoc(doc(firestoreDb, 'users', uid, 'progression', 'main'));
    const snap = await withTimeout(
      reader(),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'firestore/timeout'
    );
    const exists = typeof snap?.exists === 'function' ? snap.exists() : Boolean(snap?.data);
    if (!exists) {
      return localState;
    }
    const cloudRaw = typeof snap?.data === 'function' ? snap.data() : snap?.data || snap;
    const cloudState = normalizeProgressionState(cloudRaw, activeMachines);

    const chosen =
      (cloudState.updatedAt || 0) >= (localState.updatedAt || 0)
        ? cloudState
        : localState;
    writeLocalProgressionState(chosen, uid, { storageOverride, activeMachines });
    return chosen;
  } catch (err) {
    console.warn('[db] Nepodarilo sa načítať progres kariet/stavieb z Firestore:', err);
    return localState;
  }
}

/**
 * Uloží stav kariet, stavieb a kapacity okamžite lokálne a pri prihlásenom `uid`
 * ho zosynchronizuje do Firestore (`users/{uid}/progression/main`).
 */
export async function saveProgressionStateToDB(
  rawState,
  uid = null,
  { storageOverride = null, activeMachines = null, setDocFn = null } = {}
) {
  const savedLocal = writeLocalProgressionState(
    {
      ...rawState,
      updatedAt: Date.now(),
    },
    uid,
    { storageOverride, activeMachines }
  );

  if (!uid) {
    return {
      state: savedLocal,
      status: 'local',
    };
  }

  const payload = sanitizeForFirestore({
    ...savedLocal,
    uid,
  });

  try {
    const writer =
      typeof setDocFn === 'function'
        ? () => setDocFn(uid, payload)
        : () =>
            setDoc(doc(firestoreDb, 'users', uid, 'progression', 'main'), payload);
    await withTimeout(writer(), FIRESTORE_WRITE_TIMEOUT_MS, 'firestore/timeout');
    return {
      state: savedLocal,
      status: 'synced',
    };
  } catch (err) {
    console.warn('[db] Progres uložený lokálne (Firestore zápis zlyhal alebo vypršal):', err);
    return {
      state: savedLocal,
      status: err?.code === 'firestore/timeout' ? 'timeout' : 'local_fallback',
      error: err,
    };
  }
}

/**
 * Real-time odber zmien progresu kariet, stavieb a kapacity z Firestore (`users/{uid}/progression/main`).
 */
export function subscribeProgressionState(
  uid,
  onUpdate,
  { storageOverride = null } = {}
) {
  if (!uid || typeof onUpdate !== 'function') {
    return () => {};
  }
  const ref = doc(firestoreDb, 'users', uid, 'progression', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const normalized = normalizeProgressionState(snap.data());
      writeLocalProgressionState(normalized, uid, { storageOverride });
      onUpdate(normalized);
    },
    (err) => {
      console.warn('[db] Chyba real-time odberu progresu z Firestore:', err);
    }
  );
}


