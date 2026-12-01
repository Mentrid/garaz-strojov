import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase.js';

const REDIRECT_PENDING_KEY = 'garaz_auth_redirect_pending';

googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export function isInAppWebView() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /FBAN|FBAV|Instagram|Messenger|Line\/|MicroMessenger|Snapchat|BytedanceWebview|Musical_ly/i.test(
      ua
    ) ||
    (/Android/i.test(ua) && /;\s*wv\)/i.test(ua))
  );
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
      window.navigator?.standalone === true
    );
  } catch {
    return false;
  }
}

export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function markRedirectPending() {
  try {
    sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

function consumeRedirectPending() {
  try {
    const val = sessionStorage.getItem(REDIRECT_PENDING_KEY);
    if (val) {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      return Date.now() - Number(val) < 5 * 60 * 1000;
    }
  } catch {
    // Ignore
  }
  return false;
}

function formatAuthErrorSlovak(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Prihlasovacie okno bolo zatvorené pred dokončením.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Prehliadač zablokoval vyskakovacie okno. Skús použiť prihlásenie presmerovaním nižšie.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = window.location.hostname || 'aktuálnu doménu';
    return `Doména „${host}“ zatiaľ nie je povolená vo Firebase. Pridaj ju vo Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Prihlasovanie cez Google nie je zapnuté vo Firebase Console (Authentication → Sign-in method → Google → Enable).';
  }
  if (code === 'auth/network-request-failed') {
    return 'Chyba siete pri pripájaní k službe Google prihlásenia. Skontroluj pripojenie na internet.';
  }
  if (code === 'auth/missing-initial-state' || code === 'auth/web-storage-unsupported') {
    return 'Prehliadač v mobile blokuje úložisko pre presmerovanie (súkromný režim alebo cookies tretích strán). Otvor aplikáciu v bežnom okne Chrome alebo Safari.';
  }
  if (code === 'auth/internal-error') {
    return 'Nastala vnútorná chyba pri otváraní Google prihlásenia. Skús to znova alebo použi prihlásenie presmerovaním.';
  }
  if (code === 'auth/user-disabled') {
    return 'Tento Google účet bol zakázaný správcom projektu.';
  }
  return err?.message || 'Prihlásenie cez Google sa nepodarilo.';
}

export async function signInWithGoogle({ preferRedirect = false } = {}) {
  if (isInAppWebView()) {
    throw new Error(
      'Prihlásenie cez Google nefunguje v náhľadovom prehliadači (Messenger, WhatsApp, Instagram). Otvor stránku cez ikonu ⋯ v prehliadači Chrome alebo Safari.'
    );
  }

  // Installed standalone PWAs on iOS/Android often crash or lose window.opener on popup OAuth
  if (preferRedirect || isStandalonePwa()) {
    markRedirectPending();
    try {
      await signInWithRedirect(auth, googleProvider);
      return { user: null, redirecting: true, error: null };
    } catch (redirectErr) {
      consumeRedirectPending();
      throw new Error(formatAuthErrorSlovak(redirectErr));
    }
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { user: cred.user, error: null };
  } catch (err) {
    const code = err?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/internal-error' ||
      code === 'auth/web-storage-unsupported'
    ) {
      markRedirectPending();
      try {
        await signInWithRedirect(auth, googleProvider);
        return { user: null, redirecting: true, error: null };
      } catch (redirectErr) {
        consumeRedirectPending();
        throw new Error(formatAuthErrorSlovak(redirectErr));
      }
    }
    throw new Error(formatAuthErrorSlovak(err));
  }
}

export async function signOutFromGoogle() {
  await signOut(auth);
}

export function observeAuthState(onUserChange, callbacks = {}) {
  const onRedirectError =
    typeof callbacks === 'function' ? callbacks : callbacks?.onRedirectError;
  const onRedirectSuccess =
    typeof callbacks === 'object' ? callbacks?.onRedirectSuccess : null;

  const hadPendingRedirect = consumeRedirectPending();

  getRedirectResult(auth)
    .then((result) => {
      if (result?.user) {
        onRedirectSuccess?.(result.user);
      } else if (hadPendingRedirect && !auth.currentUser && onRedirectError) {
        onRedirectError(
          'Prihlásenie presmerovaním sa nedokončilo (mobilný prehliadač mohol zablokovať cookies tretích strán). Skús prihlásenie znova v bežnom okne Chrome alebo Safari.'
        );
      }
    })
    .catch((err) => {
      if (err && onRedirectError) {
        onRedirectError(formatAuthErrorSlovak(err));
      }
    });

  return onAuthStateChanged(auth, (user) => {
    onUserChange(user || null);
  });
}
