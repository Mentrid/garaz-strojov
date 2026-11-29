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
import { db as firestoreDb } from './firebase.js';

const DB_NAME = 'garaz_strojov_db';
const DB_VERSION = 4;
const STORE_NAME = 'machines';
const CLEAN_START_FLAG = 'garaz_clean_start_v5';

function isLegacySeedId(id) {
  return typeof id === 'string' && id.startsWith('seed-');
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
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
 * Loads user's local machines from IndexedDB. Starts completely empty (0 machines)
 * and strips any legacy `seed-*` demo records so users begin with a clean garage.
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

    if (hasSeedItems || !migrated) {
      const userMachines = existing.filter((item) => item?.id && !isLegacySeedId(item.id));
      await clearStore(db);
      if (userMachines.length > 0) {
        await bulkInsert(db, userMachines);
      }
      try {
        localStorage.setItem(CLEAN_START_FLAG, '1');
      } catch {
        // Ignore storage restrictions
      }
      return userMachines.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    return existing.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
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

let activeUnsubscribe = null;
let syncRunCounter = 0;

async function uploadMachinesSafely(uid, items) {
  for (const item of items) {
    if (!item?.id || isLegacySeedId(item.id)) continue;
    try {
      const ref = doc(firestoreDb, 'users', uid, 'machines', item.id);
      await setDoc(
        ref,
        sanitizeForFirestore({
          ...item,
          uid,
          updatedAt: Date.now(),
        }),
        { merge: true }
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
 * signs in with Google, migrating only real user-photographed local machines and
 * cleaning any legacy `seed-*` demo records. Falls back cleanly to IndexedDB when signed out.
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
      localItems = (await readAllFromDB(localDb)).filter(
        (item) => item?.id && !isLegacySeedId(item.id)
      );
    } catch {
      localItems = [];
    }

    if (runId !== syncRunCounter) return () => {};

    const colRef = userMachinesCol(uid);
    const snap = await getDocs(colRef);

    if (runId !== syncRunCounter) return () => {};

    // Remove any legacy demo seed-* documents previously seeded into cloud
    const legacySeedDocs = snap.docs.filter((d) => isLegacySeedId(d.id));
    if (legacySeedDocs.length > 0) {
      await deleteDocsSafely(legacySeedDocs);
    }

    const cloudIds = new Set(
      snap.docs.filter((d) => !isLegacySeedId(d.id)).map((d) => d.id)
    );
    const unsyncedUserMachines = localItems.filter((item) => !cloudIds.has(item.id));
    if (unsyncedUserMachines.length > 0) {
      await uploadMachinesSafely(uid, unsyncedUserMachines);
    }

    if (runId !== syncRunCounter) return () => {};

    activeUnsubscribe = onSnapshot(
      colRef,
      async (querySnap) => {
        if (runId !== syncRunCounter) return;
        const cloudList = querySnap.docs
          .filter((d) => !isLegacySeedId(d.id))
          .map((d) => ({ id: d.id, ...d.data() }))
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

export async function saveMachineToDB(machine, uid = null) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(machine);
    tx.oncomplete = () => resolve(machine);
    tx.onerror = () => reject(tx.error);
  });

  if (uid) {
    await setDoc(
      doc(firestoreDb, 'users', uid, 'machines', machine.id),
      sanitizeForFirestore({
        ...machine,
        uid,
        updatedAt: Date.now(),
      }),
      { merge: true }
    );
  }
  return machine;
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
