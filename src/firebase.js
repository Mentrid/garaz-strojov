import { initializeApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export { firebaseConfig };

let authInstance;
try {
  authInstance = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  // Fallback if auth was already initialized (e.g. Vite HMR)
  authInstance = getAuth(app);
}

try {
  authInstance.useDeviceLanguage();
} catch {
  // Ignore if unsupported in test environment
}

export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);
export const storage = getStorage(app);

try {
  // Keep Storage retries short so an uninitialized/blocked bucket never stalls saves for minutes
  storage.maxUploadRetryTime = 5000;
  storage.maxOperationRetryTime = 5000;
} catch {
  // Ignore if read-only in test environment
}
