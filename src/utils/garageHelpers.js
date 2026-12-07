import {
  CATEGORY_GROUPS,
  getSubcategoryMeta,
  getRankTitleForCategory,
  normalizeSlovakKey,
  getMachineEntries,
} from '../categories.js';

export const MAX_NICKNAME_LENGTH = 14;
export const NICKNAME_STORAGE_PREFIX = 'garaz_user_nickname_';
export const PENDING_NICKNAME_STORAGE = 'garaz_pending_nickname';
export const LOCAL_NICKNAME_STORAGE = 'garaz_user_nickname_local';

export const COLOR_PRESETS = [
  { hex: '#FFB800', name: 'Stavebná žltá' },
  { hex: '#FF6B00', name: 'Bezpečnostná oranžová' },
  { hex: '#22C55E', name: 'Traktorová zelená' },
  { hex: '#EF4444', name: 'Červená' },
  { hex: '#00B8D9', name: 'Tyrkysovo-modrá' },
  { hex: '#3B82F6', name: 'Kráľovská modrá' },
  { hex: '#E2E8F0', name: 'Bielo-strieborná' },
];

export function triggerHaptic(ms = 18) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore on unsupported devices
    }
  }
}

/**
 * Zistí, či je zariadenie pripojené na Wi-Fi alebo Ethernet:
 * - `false` pri offline (`navigator.onLine === false`) alebo na mobilných dátach (`cellular`, `none`, atď.),
 * - `true` iba pre `'wifi'` alebo `'ethernet'`,
 * - `null` ak prehliadač nepodporuje `navigator.connection?.type` (napr. iOS Safari) – používateľa neblokuje.
 */
export function isOnWifi(
  nav = typeof navigator !== 'undefined' ? navigator : undefined
) {
  if (!nav || typeof nav !== 'object') return null;
  if (nav.onLine === false) return false;

  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  const rawType =
    typeof conn?.type === 'string' ? conn.type.trim().toLowerCase() : '';
  if (!rawType || rawType === 'unknown') {
    return null;
  }
  if (rawType === 'wifi' || rawType === 'ethernet') {
    return true;
  }
  return false;
}

export function isToyRecord(item) {
  if (!item) return false;
  if (item.isToyOrModel) return true;
  const norm = normalizeSlovakKey(item.category);
  return norm === 'moje hracky' || norm === 'hracky';
}

export function sanitizeNickname(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH);
}

export function readStoredNickname(uid) {
  try {
    if (uid) {
      const val = localStorage.getItem(`${NICKNAME_STORAGE_PREFIX}${uid}`);
      if (val) return sanitizeNickname(val);
    }
    return sanitizeNickname(localStorage.getItem(LOCAL_NICKNAME_STORAGE) || '');
  } catch {
    return '';
  }
}

export function writeStoredNickname(uid, nickname) {
  const clean = sanitizeNickname(nickname);
  try {
    if (uid) {
      if (clean) {
        localStorage.setItem(`${NICKNAME_STORAGE_PREFIX}${uid}`, clean);
      } else {
        localStorage.removeItem(`${NICKNAME_STORAGE_PREFIX}${uid}`);
      }
    }
    if (clean) {
      localStorage.setItem(LOCAL_NICKNAME_STORAGE, clean);
    } else if (!uid) {
      localStorage.removeItem(LOCAL_NICKNAME_STORAGE);
    }
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function writePendingNickname(nickname) {
  const clean = sanitizeNickname(nickname);
  try {
    if (clean) {
      localStorage.setItem(PENDING_NICKNAME_STORAGE, clean);
    } else {
      localStorage.removeItem(PENDING_NICKNAME_STORAGE);
    }
  } catch {
    // Ignore storage errors
  }
  return clean;
}

/**
 * Computes the user's dynamic Slovak rank title based on the subcategory with the highest
 * number of real machines. Strictly ignores toys ("isToyOrModel").
 */
export function getTopCategoryRankTitle(machines = []) {
  const counts = new Map();
  for (const m of machines) {
    if (!m || isToyRecord(m)) continue;
    const subMeta = getSubcategoryMeta(m.category);
    const label = subMeta.name;
    const ts = Number(m.createdAt) || 0;
    const prev = counts.get(label);
    if (prev) {
      prev.count += 1;
      if (ts > prev.latest) {
        prev.latest = ts;
      }
    } else {
      counts.set(label, { label, count: 1, latest: ts });
    }
  }

  if (counts.size === 0) return null;

  let winner = null;
  for (const entry of counts.values()) {
    if (
      !winner ||
      entry.count > winner.count ||
      (entry.count === winner.count && entry.latest > winner.latest)
    ) {
      winner = entry;
    }
  }

  return winner ? getRankTitleForCategory(winner.label) : null;
}

export function computeTaxonomyCounts(machines = []) {
  const byGroup = new Map(CATEGORY_GROUPS.map((g) => [g.id, 0]));
  const bySubcategory = new Map();
  let toysCount = 0;

  for (const raw of machines) {
    if (!raw) continue;
    if (isToyRecord(raw)) {
      toysCount += 1;
      continue;
    }
    const subMeta = getSubcategoryMeta(raw.category);
    const groupId = raw.group && byGroup.has(raw.group) ? raw.group : subMeta.groupId;
    byGroup.set(groupId, (byGroup.get(groupId) || 0) + 1);
    bySubcategory.set(subMeta.name, (bySubcategory.get(subMeta.name) || 0) + 1);
  }

  return {
    total: machines.length,
    toysCount,
    byGroup,
    bySubcategory,
  };
}

export function buildSwatchStyleObj(m) {
  const c1 = m?.colorHex || '#FFB800';
  const c2 = m?.colorSecondaryHex;
  if (c2) {
    return { background: `linear-gradient(135deg, ${c1} 55%, ${c2} 55%)` };
  }
  return { backgroundColor: c1 };
}

export function formatParkedCountLabel(count) {
  if (count === 0) return '0 strojov';
  if (count === 1) return '1 stroj čaká na preparkovanie';
  if (count >= 2 && count <= 4) return `${count} stroje čakajú na preparkovanie`;
  return `${count} strojov čaká na preparkovanie`;
}

/**
 * Spojí offline zaparkované fotky a uložené žlté stroje do jedného zoznamu
 * zoradeného podľa času odfotenia od najnovšieho (`createdAt` zostupne).
 */
export function buildUnifiedParkingEntries(
  parkedItems = [],
  yellowMachines = []
) {
  const combined = [];
  if (Array.isArray(parkedItems)) {
    for (const item of parkedItems) {
      if (!item || typeof item !== 'object') continue;
      combined.push({
        kind: 'offline',
        key: `offline-${item.id}`,
        id: item.id,
        createdAt: Number(item.createdAt) || 0,
        item,
      });
    }
  }
  if (Array.isArray(yellowMachines)) {
    for (const machine of yellowMachines) {
      if (!machine || typeof machine !== 'object') continue;
      combined.push({
        kind: 'yellow',
        key: `yellow-${machine.id}`,
        id: machine.id,
        createdAt: Number(machine.createdAt) || 0,
        machine,
      });
    }
  }
  combined.sort((a, b) => {
    if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
    return String(a.key).localeCompare(String(b.key));
  });
  return combined;
}

export function formatShortTimestamp(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return d.toLocaleString('sk-SK', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return null;
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^([^;]+)/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const isBase64 = /;base64$/i.test(header) || header.includes(';base64;');
  try {
    const binary = isBase64 ? atob(payload) : decodeURIComponent(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export async function savePhotoToDeviceGallery(photoUrl, label = 'stroj', onToast) {
  if (!photoUrl) return;
  const safeBase =
    String(label || 'stroj')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 32) || 'stroj';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const filename = `garaz-${safeBase}-${stamp}.jpg`;

  try {
    // Synchronous conversion for data: URLs (or raw Blobs) preserves mobile user-gesture activation for navigator.share
    let blob =
      typeof Blob !== 'undefined' && photoUrl instanceof Blob
        ? photoUrl
        : dataUrlToBlob(photoUrl);
    if (!blob && typeof photoUrl === 'string') {
      try {
        const res = await fetch(photoUrl, { mode: 'cors' });
        if (res.ok) {
          blob = await res.blob();
        }
      } catch {
        blob = null;
      }
    }

    if (blob) {
      const mimeType = blob.type || 'image/jpeg';
      let shared = false;
      if (
        typeof File === 'function' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function'
      ) {
        try {
          const file = new File([blob], filename, { type: mimeType });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: `Garáž strojov – ${label}`,
            });
            shared = true;
          }
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
          // Fall back cleanly to direct download if share gesture expired or failed
        }
      }
      if (shared) return;

      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
      onToast?.('Fotka uložená do zariadenia');
      return;
    }

    if (typeof photoUrl !== 'string') return;

    // Fallback for remote HTTPS URLs when CORS blocks fetch() (e.g. Firebase Storage without GCS CORS)
    const link = document.createElement('a');
    link.href = photoUrl;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    onToast?.('Fotka otvorená na uloženie do zariadenia');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.warn('[gallery-save] Nepodarilo sa uložiť fotku do galérie:', err);
    onToast?.('Nepodarilo sa uložiť fotku do galérie');
  }
}

/**
 * Naformátuje veľkosť súboru v bajtoch na čitateľný text (napr. „4,2 MB“ alebo „820 KB“).
 */
export function formatFileSizeMb(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num >= 1024 * 1024) {
    const mb = num / (1024 * 1024);
    return `${mb.toFixed(1).replace('.', ',')} MB`;
  }
  const kb = Math.max(1, Math.round(num / 1024));
  return `${kb} KB`;
}

/**
 * Určí zdroj fotografie pre celoobrazovkový lightbox s bezpečným fallbackom:
 * `originalPhotoUrl || photoUrl` (t. j. `imageUrl || photoUrl || photo`).
 */
export function resolveMachinePhotoForLightbox(machine, entryIndex = 0) {
  if (!machine || typeof machine !== 'object') {
    return {
      activeEntry: null,
      originalPhotoUrl: '',
      fallbackPhotoUrl: '',
      displayUrl: '',
      hasOriginal: false,
      originalFileSize: null,
    };
  }
  const entries = getMachineEntries(machine);
  const safeIdx = Math.max(
    0,
    Math.min(Number(entryIndex) || 0, Math.max(0, entries.length - 1))
  );
  const activeEntry = entries[safeIdx] || {
    photo: machine.photo || machine.photoUrl || machine.imageUrl || '',
    imageUrl: machine.imageUrl || machine.photoUrl || machine.photo || '',
    originalPhotoUrl: machine.originalPhotoUrl || '',
    originalFileSize: machine.originalFileSize || null,
    location: machine.location,
    createdAt: machine.createdAt,
  };

  const originalPhotoUrl =
    (typeof activeEntry.originalPhotoUrl === 'string' &&
      activeEntry.originalPhotoUrl.trim()) ||
    (safeIdx === 0 && typeof machine.originalPhotoUrl === 'string'
      ? machine.originalPhotoUrl.trim()
      : safeIdx === 1 && typeof machine.secondaryOriginalPhotoUrl === 'string'
      ? machine.secondaryOriginalPhotoUrl.trim()
      : '') ||
    '';
  const fallbackPhotoUrl =
    activeEntry.imageUrl ||
    activeEntry.photoUrl ||
    activeEntry.photo ||
    (safeIdx === 1 && typeof machine.secondaryPhotoUrl === 'string'
      ? machine.secondaryPhotoUrl.trim()
      : '') ||
    machine.imageUrl ||
    machine.photoUrl ||
    machine.photo ||
    '';
  const parsedSize =
    Number(activeEntry.originalFileSize) ||
    (safeIdx === 0
      ? Number(machine.originalFileSize)
      : safeIdx === 1
      ? Number(machine.secondaryOriginalFileSize)
      : 0) ||
    0;

  return {
    activeEntry,
    originalPhotoUrl,
    fallbackPhotoUrl,
    displayUrl: originalPhotoUrl || fallbackPhotoUrl,
    hasOriginal: Boolean(originalPhotoUrl),
    originalFileSize:
      Number.isFinite(parsedSize) && parsedSize > 0 ? Math.round(parsedSize) : null,
  };
}

/**
 * Zachytí fotografiu zo živého fotoaparátu v plnom rozlíšení snímača cez `ImageCapture.takePhoto()`,
 * ak ho prehliadač podporuje; inak použije bezpečný fallback cez `<canvas>`.
 */
export async function captureFullResCameraBlob({
  stream = null,
  videoEl = null,
  facingMode = 'environment',
  ImageCaptureCtor = typeof window !== 'undefined'
    ? window.ImageCapture
    : typeof globalThis !== 'undefined'
    ? globalThis.ImageCapture
    : undefined,
} = {}) {
  const track = stream?.getVideoTracks?.()?.[0] || null;
  if (track && typeof ImageCaptureCtor === 'function') {
    try {
      const imageCapture = new ImageCaptureCtor(track);
      if (typeof imageCapture?.takePhoto === 'function') {
        const photoBlob = await imageCapture.takePhoto();
        if (photoBlob && photoBlob.size > 0) {
          return photoBlob;
        }
      }
    } catch {
      // Fallback na canvas zachytenie z video elementu nižšie
    }
  }

  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    throw new Error('Fotoaparát sa ešte pripravuje, skús o sekundu.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Nepodarilo sa zachytiť záber z kamery.');
  }

  if (facingMode === 'user') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
  );
  if (!blob) {
    throw new Error('Nepodarilo sa uložiť záber z kamery.');
  }
  return blob;
}

