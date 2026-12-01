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
import { normalizeMachineRecord } from './categories.js';

const DB_NAME = 'garaz_strojov_db';
const DB_VERSION = 6;
const STORE_NAME = 'machines';
const PARKING_STORE_NAME = 'parking_queue';
const CLEAN_START_FLAG = 'garaz_clean_start_v5';

/**
 * Ukážkové stroje namapované cez normalizačnú funkciu na novú 2-úrovňovú taxonómiu
 * (zachované pre spätnú kompatibilitu a referenčné ukážky bez automatického vkladania demo záznamov).
 */
export const SEED_MACHINES = [
  {
    id: 'seed-bager-poprad',
    exactName: 'Traktorbager JCB 3CX Eco',
    category: 'Bagre',
    colorName: 'Stavebná žltá',
    colorHex: '#FFB800',
    shortDescription: 'Silný žltý bager s prednou radlicou a zadným kopacím ramenom.',
    detailedDescription:
      'Na stavbe kope hlboké jamy pre potrubia a prednou lyžicou nakladá hlinu aj štrk.',
    chassis: 'Kolesový 4×4',
    weight: '8 100 kg',
    capacityOrReach: 'Hĺbka kopania 5,4 m',
    location: 'Poprad',
    lat: 49.0558,
    lng: 20.2986,
    gpsSource: 'GPS',
    photo: '/machines/bager-poprad.jpg',
    createdAt: 1700000001000,
  },
  {
    id: 'seed-domiesavac-poprad',
    exactName: 'Autodomiešavač Mercedes-Benz Arocs',
    category: 'Domiešavače',
    colorName: 'Bezpečnostná oranžová',
    colorHex: '#FF6B00',
    shortDescription: 'Veľký domiešavač s otáčajúcim sa bubnom plným čerstvého betónu.',
    detailedDescription:
      'Počas jazdy neustále točí veľkým pruhovaným bubnom, aby betón nestvrdol skôr, než dorazí na stavbu.',
    chassis: 'Kolesový 8×4',
    weight: '32 000 kg',
    capacityOrReach: 'Objem bubna 9 m³',
    location: 'Poprad',
    lat: 49.0594,
    lng: 20.2952,
    gpsSource: 'GPS',
    photo: '/machines/domiesavac-poprad.jpg',
    createdAt: 1700000002000,
  },
  {
    id: 'seed-zeriav-poprad',
    exactName: 'Mobilný autožeriav Liebherr LTM',
    category: 'Žeriavy',
    colorName: 'Stavebná žltá',
    colorHex: '#FFB800',
    shortDescription: 'Obrovský autožeriav s dlhým teleskopickým ramenom a pevným hákom.',
    detailedDescription:
      'Vysunie podpery do strán a vysoko k oblakom dvíha ťažké oceľové nosníky aj strechy budov.',
    chassis: 'Viacnápravový kolesový',
    weight: '48 000 kg',
    capacityOrReach: 'Nosnosť 90 t / výška 50 m',
    location: 'Poprad',
    lat: 49.0545,
    lng: 20.3012,
    gpsSource: 'GPS',
    photo: '/machines/zeriav-poprad.jpg',
    createdAt: 1700000003000,
  },
  {
    id: 'seed-traktor-tatry',
    exactName: 'Poľnohospodársky traktor John Deere',
    category: 'Traktory',
    colorName: 'Traktorová zelená',
    colorHex: '#22C55E',
    shortDescription: 'Zelený poľný traktor s obrovskými zadnými kolesami s hlbokým dezénom.',
    detailedDescription:
      'Na poliach pod Tatrami ťahá pluh, vlečku so senom a statočne prejde aj cez blato.',
    chassis: 'Kolesový 4×4',
    weight: '7 400 kg',
    capacityOrReach: 'Výkon 175 k',
    location: 'Vysoké Tatry',
    lat: 49.115,
    lng: 20.265,
    gpsSource: 'GPS',
    photo: '/machines/traktor-tatry.jpg',
    createdAt: 1700000004000,
  },
  {
    id: 'seed-nakladiak-poprad',
    exactName: 'Stavebný sklápač Tatra Phoenix',
    category: 'Nákladiaky',
    colorName: 'Červená',
    colorHex: '#EF4444',
    shortDescription: 'Ťažký nákladný sklápač s výklopnou korbou na piesok, skaly a štrk.',
    detailedDescription:
      'Hydraulický piest zdvihne celú korbu dohora a náklad sa vysype presne na určené miesto.',
    chassis: 'Kolesový 8×8',
    weight: '26 000 kg',
    capacityOrReach: 'Nosnosť korby 18 t',
    location: 'Poprad',
    lat: 49.0521,
    lng: 20.2899,
    gpsSource: 'GPS',
    photo: '/machines/nakladiak-poprad.jpg',
    createdAt: 1700000005000,
  },
  {
    id: 'seed-valec-poprad',
    exactName: 'Vibračný cestný valec Hamm',
    category: 'Valce',
    colorName: 'Bezpečnostná oranžová',
    colorHex: '#FF6B00',
    shortDescription: 'Ťažký cestný valec s hladkým oceľovým bubnom na žehlenie asfaltu.',
    detailedDescription:
      'Pomaly prechádza po horúcom asfalte a vibráciami utláča novú hladkú cestu pre autá.',
    chassis: 'Oceľový valec + kolesá',
    weight: '11 500 kg',
    capacityOrReach: 'Šírka valca 2,1 m',
    location: 'Poprad',
    lat: 49.061,
    lng: 20.297,
    gpsSource: 'GPS',
    photo: '/machines/valec-poprad.jpg',
    createdAt: 1700000006000,
  },
].map((item) => normalizeMachineRecord(item));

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

let activeUnsubscribe = null;
let syncRunCounter = 0;

async function uploadMachinesSafely(uid, items) {
  for (const rawItem of items) {
    if (!rawItem?.id || isLegacySeedId(rawItem.id)) continue;
    const item = normalizeMachineRecord(rawItem);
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

export async function saveMachineToDB(rawMachine, uid = null) {
  const machine = normalizeMachineRecord(rawMachine);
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

