import {
  CATEGORY_GROUPS,
  getSubcategoryMeta,
  getRankTitleForCategory,
  normalizeSlovakKey,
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
    const res = await fetch(photoUrl);
    const blob = await res.blob();
    const mimeType = blob.type || 'image/jpeg';
    const file = new File([blob], filename, { type: mimeType });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        files: [file],
        title: `Garáž strojov – ${label}`,
      });
      return;
    }

    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    onToast?.('Fotka uložená do zariadenia');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.warn('[gallery-save] Nepodarilo sa uložiť fotku do galérie:', err);
    onToast?.('Nepodarilo sa uložiť fotku do galérie');
  }
}
