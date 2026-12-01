import './style.css';
import { ICONS, getGroupVisual, getCategoryVisual } from './icons.js';
import {
  CATEGORY_GROUPS,
  TOYS_GROUP,
  PARKING_GROUP,
  getGroupById,
  getSubcategoryMeta,
  normalizeTaxonomyPair,
  normalizeMachineRecord,
  getRankTitleForCategory,
  normalizeSlovakKey,
} from './categories.js';
import {
  initAndLoadMachines,
  saveMachineToDB,
  deleteMachineFromDB,
  clearAllMachinesFromDB,
  syncUserGarage,
  loadUserProfile,
  saveUserNickname,
  loadParkedPhotosFromDB,
  saveParkedPhotoToDB,
  deleteParkedPhotoFromDB,
} from './db.js';
import { auth } from './firebase.js';
import {
  signInWithGoogle,
  signOutFromGoogle,
  observeAuthState,
  isMobileDevice,
} from './auth.js';
import {
  resolvePhotoLocation,
  reverseGeocodeSlovak,
  compressImageFile,
} from './exif-gps.js';
import {
  analyzeMachineWithGemini,
  getGeminiApiKey,
  setGeminiApiKey,
  validateGeminiApiKey,
  discoverVisionModels,
  getPreferredGeminiModel,
  setPreferredGeminiModel,
  getCachedVisionModels,
  getDailyQuotaSnapshot,
  fetchServerDailyQuota,
} from './gemini.js';
import { mountDetailMap, destroyDetailMap } from './map.js';
import { checkImageQuality } from './image-quality.js';
import { precheckMachineLocally, warmupLocalDetector } from './local-detector.js';

const MAX_NICKNAME_LENGTH = 14;
const NICKNAME_STORAGE_PREFIX = 'garaz_user_nickname_';
const PENDING_NICKNAME_STORAGE = 'garaz_pending_nickname';
const LOCAL_NICKNAME_STORAGE = 'garaz_user_nickname_local';

const COLOR_PRESETS = [
  { hex: '#FFB800', name: 'Stavebná žltá' },
  { hex: '#FF6B00', name: 'Bezpečnostná oranžová' },
  { hex: '#22C55E', name: 'Traktorová zelená' },
  { hex: '#EF4444', name: 'Červená' },
  { hex: '#00B8D9', name: 'Tyrkysovo-modrá' },
  { hex: '#3B82F6', name: 'Kráľovská modrá' },
  { hex: '#E2E8F0', name: 'Bielo-strieborná' },
];

const state = {
  theme: localStorage.getItem('garaz_theme') || 'dark',
  screen: 'home', // 'home' | 'group' | 'subcategory' | 'toys' | 'parking' | 'detail' | 'analysis'
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  machines: [],
  parkedPhotos: [],
  parkingBatchRunning: false,
  parkingBatchProgress: null,
  parkingActiveId: null,
  activeGroup: '', // 'stavba' | 'nakladiaky' | 'pole-les' | 'mesto-zima' | 'hracky' | 'parkovisko'
  activeSubcategory: '', // presný názov jednej z 20 podkategórií
  activeMachineId: null,
  mapModalMachine: null,
  lightboxMachine: null,
  cameraModalOpen: false,
  cameraFacingMode: 'environment',
  cameraError: '',
  cameraInitializing: false,
  cameraCapturing: false,
  cameraHasMultiple: false,
  settingsModalOpen: false,
  settingsDraftKey: null,
  showSettingsApiKey: false,
  showInlineApiKey: false,
  inlineDraftKey: null,
  keyTestStatus: null,
  currentUser: null,
  userNickname: (localStorage.getItem(LOCAL_NICKNAME_STORAGE) || '')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH),
  pendingNickname: (localStorage.getItem(PENDING_NICKNAME_STORAGE) || '')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH),
  nicknameModalOpen: false,
  nicknameModalDraft: '',
  settingsNicknameDraft: null,
  dailyQuota: null,
  authBusy: false,
  authError: null,
  syncInfo: {
    state: 'local',
    message: 'Neprihlásený – stroje sú uložené lokálne v tomto zariadení.',
  },
  draft: null,
};

const appEl = document.getElementById('app');
const cameraCaptureInput = document.getElementById('camera-capture-input');
let activeCameraStream = null;
const chipRowScrollState = { group: 0, subcategory: 0 };

function triggerHaptic(ms = 18) {
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore on unsupported devices
    }
  }
}

function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  localStorage.setItem('garaz_theme', state.theme);
  document.documentElement.setAttribute('data-theme', state.theme);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', state.theme === 'dark' ? '#14171C' : '#F5F7FA');
  }
}

function showToast(msg) {
  const existing = document.querySelector('.toast-pill');
  if (existing) existing.remove();
  const pill = document.createElement('div');
  pill.className = 'toast-pill';
  pill.textContent = msg;
  document.body.appendChild(pill);
  setTimeout(() => {
    pill.remove();
  }, 2400);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isToyRecord(item) {
  if (!item) return false;
  if (item.isToyOrModel) return true;
  const norm = normalizeSlovakKey(item.category);
  return norm === 'moje hracky' || norm === 'hracky';
}

function sanitizeNickname(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH);
}

function readStoredNickname(uid) {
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

function writeStoredNickname(uid, nickname) {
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

function writePendingNickname(nickname) {
  const clean = sanitizeNickname(nickname);
  state.pendingNickname = clean;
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
function getTopCategoryRankTitle(machines = []) {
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

function computeTaxonomyCounts(machines = []) {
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

function getToyMachines() {
  return state.machines.filter((m) => isToyRecord(m));
}

function getMachinesInSubcategory(subcategoryName) {
  if (!subcategoryName) return [];
  return state.machines.filter(
    (m) => !isToyRecord(m) && getSubcategoryMeta(m.category).name === subcategoryName
  );
}

function buildSwatchStyle(m) {
  const c1 = m.colorHex || '#FFB800';
  const c2 = m.colorSecondaryHex;
  if (c2) {
    return `background: linear-gradient(135deg, ${escapeHtml(c1)} 55%, ${escapeHtml(c2)} 55%);`;
  }
  return `background-color: ${escapeHtml(c1)};`;
}

function renderHeader() {
  const kicker = state.theme === 'light' ? 'Ahojček!' : 'GARÁŽ';
  const u = auth.currentUser || state.currentUser;
  const nickname = sanitizeNickname(state.userNickname);
  const rankTitle = getTopCategoryRankTitle(state.machines);
  const userInitial = ((nickname || u?.displayName || u?.email || 'U')[0] || 'U').toUpperCase();
  const accountBtnInner = u
    ? `
      ${
        u.photoURL
          ? `<img class="account-avatar-img" src="${escapeHtml(u.photoURL)}" alt="" referrerpolicy="no-referrer" />`
          : `<span class="account-initial-badge">${escapeHtml(userInitial)}</span>`
      }
      <span class="account-sync-dot" aria-hidden="true"></span>
    `
    : ICONS.user;

  const brandTitlesHtml = nickname
    ? `
      <div class="brand-titles has-user-name">
        <h1 class="garage-title" id="header-user-name" title="${escapeHtml(nickname)}">${escapeHtml(nickname)}</h1>
        <span class="brand-rank-subtitle ${rankTitle ? 'is-rank' : ''}" id="header-rank-title">${escapeHtml(
          rankTitle || 'Garáž strojov'
        )}</span>
      </div>
    `
    : `
      <div class="brand-titles">
        <span class="brand-kicker">${kicker}</span>
        <h1 class="garage-title">Garáž strojov</h1>
      </div>
    `;

  return `
    <header class="garage-header">
      <div class="brand-group">
        <button id="btn-hardhat-home" class="hardhat-btn" type="button" title="Domov – hlavné kategórie">
          ${ICONS['ui-hardhat']}
        </button>
        ${brandTitlesHtml}
      </div>
      <div class="header-actions">
        <button id="btn-header-camera" class="header-icon-btn is-camera-action" type="button" aria-label="Pridať stroj" title="Pridať nový stroj">
          ${ICONS['ui-camera']}
        </button>
        <button id="btn-header-theme" class="header-icon-btn" type="button" aria-label="Prepnúť tému" title="${
          state.theme === 'dark' ? 'Prepnúť na hravú svetlú tému' : 'Prepnúť na tmavú industriálnu tému'
        }">
          ${ICONS['ui-theme-toggle']}
        </button>
        <button
          id="btn-account-quick"
          class="account-quick-btn"
          type="button"
          aria-label="${u ? `Prihlásený účet ${escapeHtml(nickname || u.email || u.displayName || '')}` : 'Prihlásiť sa cez Google účet'}"
          title="${u ? `Google účet: ${escapeHtml(nickname || u.email || u.displayName || '')}` : 'Prihlásiť sa cez Google účet'}"
        >
          ${accountBtnInner}
        </button>
        <button id="btn-open-settings" class="header-icon-btn" type="button" aria-label="Rodičovské nastavenia" title="Rodičovské nastavenia a Gemini API">
          ${ICONS['ui-settings']}
        </button>
      </div>
    </header>
  `;
}

function render() {
  if (!state.mapModalMachine) {
    destroyDetailMap();
  }

  let bodyHtml = '';
  if (state.screen === 'home') {
    bodyHtml = renderHomeGroupsScreen();
  } else if (state.screen === 'toys') {
    bodyHtml = renderToysMachinesScreen();
  } else if (state.screen === 'parking') {
    bodyHtml = renderParkingScreen();
  } else if (state.screen === 'group') {
    bodyHtml = renderGroupSubcategoriesScreen();
  } else if (state.screen === 'subcategory') {
    bodyHtml = renderSubcategoryMachinesScreen();
  } else if (state.screen === 'detail') {
    bodyHtml = renderMachineDetailScreen();
  } else if (state.screen === 'analysis') {
    bodyHtml = renderAnalysisScreen();
  } else {
    state.screen = 'home';
    bodyHtml = renderHomeGroupsScreen();
  }

  const modalsHtml = `
    ${state.mapModalMachine ? renderMapModal(state.mapModalMachine) : ''}
    ${state.lightboxMachine ? renderPhotoLightboxModal(state.lightboxMachine) : ''}
    ${state.cameraModalOpen ? renderCameraModal() : ''}
    ${state.settingsModalOpen ? renderSettingsModal() : ''}
    ${state.nicknameModalOpen ? renderNicknameModal() : ''}
  `;

  appEl.innerHTML = renderHeader() + bodyHtml + modalsHtml;
  bindEvents();
  setupHorizontalChipScrollers();

  if (state.cameraModalOpen && activeCameraStream) {
    const videoEl = document.getElementById('live-camera-video');
    if (videoEl && videoEl.srcObject !== activeCameraStream) {
      videoEl.srcObject = activeCameraStream;
      videoEl.play().catch(() => {});
    }
  }

  if (state.mapModalMachine) {
    const mapBox = document.getElementById('modal-map-container');
    if (mapBox) {
      mountDetailMap(mapBox, state.mapModalMachine);
    }
  }
}

function setupHorizontalChipScrollers() {
  document.querySelectorAll('.cat-selector-wrap').forEach((wrap) => {
    const row = wrap.querySelector('.cat-selector-row');
    const leftBtn = wrap.querySelector('.cat-scroll-arrow.is-left');
    const rightBtn = wrap.querySelector('.cat-scroll-arrow.is-right');
    if (!row) return;

    const scrollKey = row.getAttribute('data-scroll-key') || '';

    const updateArrows = () => {
      const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
      if (leftBtn) leftBtn.hidden = row.scrollLeft <= 4;
      if (rightBtn) rightBtn.hidden = maxScroll - row.scrollLeft <= 4;
    };

    // Obnov uloženú pozíciu a uisti sa, že vybraný čip zostane pekne v zábere (bez posunu stránky)
    if (scrollKey && typeof chipRowScrollState[scrollKey] === 'number') {
      row.scrollLeft = chipRowScrollState[scrollKey];
    }
    const selectedChip = row.querySelector('.cat-select-chip.is-selected');
    if (selectedChip) {
      const chipLeft = selectedChip.offsetLeft;
      const chipRight = chipLeft + selectedChip.offsetWidth;
      const pad = 34;
      if (chipLeft < row.scrollLeft + pad) {
        row.scrollLeft = Math.max(0, chipLeft - pad);
      } else if (chipRight > row.scrollLeft + row.clientWidth - pad) {
        row.scrollLeft = Math.max(0, chipRight - row.clientWidth + pad);
      }
      if (scrollKey) {
        chipRowScrollState[scrollKey] = row.scrollLeft;
      }
    }

    updateArrows();
    requestAnimationFrame(updateArrows);

    row.addEventListener(
      'scroll',
      () => {
        if (scrollKey) chipRowScrollState[scrollKey] = row.scrollLeft;
        updateArrows();
      },
      { passive: true }
    );

    // Koliesko myši posúva riadok horizontálne do strán
    row.addEventListener(
      'wheel',
      (e) => {
        if (row.scrollWidth <= row.clientWidth + 2) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          row.scrollLeft += e.deltaY;
          if (scrollKey) chipRowScrollState[scrollKey] = row.scrollLeft;
          updateArrows();
        }
      },
      { passive: false }
    );

    // Ťahanie myšou (click-and-drag) do strán na PC bez nechceného kliknutia na čip
    let isDragging = false;
    let didDrag = false;
    let dragStartX = 0;
    let dragStartScroll = 0;

    row.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      isDragging = true;
      didDrag = false;
      dragStartX = e.clientX;
      dragStartScroll = row.scrollLeft;
      row.classList.add('is-dragging');
    });

    const stopMouseDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      row.classList.remove('is-dragging');
    };

    row.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 6) {
        didDrag = true;
      }
      if (didDrag) {
        row.scrollLeft = dragStartScroll - dx;
        if (scrollKey) chipRowScrollState[scrollKey] = row.scrollLeft;
        updateArrows();
      }
    });

    row.addEventListener('pointerup', stopMouseDrag);
    row.addEventListener('pointercancel', stopMouseDrag);
    row.addEventListener('pointerleave', stopMouseDrag);

    row.addEventListener(
      'click',
      (e) => {
        if (didDrag) {
          e.preventDefault();
          e.stopPropagation();
          didDrag = false;
        }
      },
      true
    );

    // Bočné šípky ‹ / ›
    [leftBtn, rightBtn].forEach((btn) => {
      btn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = Number(btn.getAttribute('data-scroll-dir')) || 1;
        const step = Math.max(150, Math.round(row.clientWidth * 0.65));
        row.scrollBy({ left: dir * step, behavior: 'smooth' });
      });
    });
  });
}

/* =========================================================
   1. HLAVNÁ OBRAZOVKA: IKONY KATEGÓRIÍ (4 PRACOVNÉ + HRAČKY + PARKOVISKO)
   ========================================================= */
function formatParkedCountLabel(count) {
  if (count === 0) return '0 strojov';
  if (count === 1) return '1 stroj čaká na preparkovanie';
  if (count >= 2 && count <= 4) return `${count} stroje čakajú na preparkovanie`;
  return `${count} strojov čaká na preparkovanie`;
}

function formatShortTimestamp(ts) {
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

function renderHomeGroupsScreen() {
  const counts = computeTaxonomyCounts(state.machines);
  const parkedCount = state.parkedPhotos.length;

  const tilesHtml = CATEGORY_GROUPS.map((g) => {
    const groupCount = counts.byGroup.get(g.id) || 0;
    return `
      <button
        id="group-tile-${escapeHtml(g.id)}"
        class="cat-window-tile"
        data-open-group="${escapeHtml(g.id)}"
        type="button"
        aria-label="Otvoriť kategóriu ${escapeHtml(g.label)} (${groupCount})"
        style="background-color:${g.bg};color:${g.text};box-shadow:0 7px 0 ${g.ledge}, 0 12px 24px rgba(0,0,0,0.22);"
      >
        ${groupCount > 0 ? `<span class="cat-window-count">${groupCount}</span>` : ''}
        <span class="cat-window-icon">${ICONS[g.icon]}</span>
        <span class="cat-window-label">${escapeHtml(g.label)}</span>
      </button>
    `;
  }).join('');

  const toysTileHtml = `
    <button
      id="group-tile-${escapeHtml(TOYS_GROUP.id)}"
      class="cat-window-tile"
      data-open-toys="1"
      type="button"
      aria-label="Otvoriť kategóriu ${escapeHtml(TOYS_GROUP.label)} (${counts.toysCount})"
      style="background-color:${TOYS_GROUP.bg};color:${TOYS_GROUP.text};box-shadow:0 7px 0 ${TOYS_GROUP.ledge}, 0 12px 24px rgba(0,0,0,0.22);"
    >
      ${counts.toysCount > 0 ? `<span class="cat-window-count">${counts.toysCount}</span>` : ''}
      <span class="cat-window-icon">${ICONS[TOYS_GROUP.icon]}</span>
      <span class="cat-window-label">${escapeHtml(TOYS_GROUP.label)}</span>
    </button>
  `;

  const parkingSubText = !state.isOnline
    ? 'Offline'
    : parkedCount > 0
    ? 'Pripravené'
    : '';

  const parkingTileHtml = `
    <button
      id="group-tile-${escapeHtml(PARKING_GROUP.id)}"
      class="cat-window-tile"
      data-open-parking="1"
      type="button"
      aria-label="Otvoriť priečinok ${escapeHtml(PARKING_GROUP.label)} (${parkedCount})"
      style="background-color:${PARKING_GROUP.bg};color:${PARKING_GROUP.text};box-shadow:0 7px 0 ${PARKING_GROUP.ledge}, 0 12px 24px rgba(0,0,0,0.22);"
    >
      <span class="cat-window-count ${parkedCount === 0 ? 'is-muted-count' : ''}">${parkedCount}</span>
      <span class="cat-window-icon">${ICONS[PARKING_GROUP.icon]}</span>
      <span class="cat-window-label">${escapeHtml(PARKING_GROUP.label)}</span>
      ${
        parkingSubText
          ? `<span class="cat-window-subbadge ${!state.isOnline ? 'is-offline' : ''}">${escapeHtml(parkingSubText)}</span>`
          : ''
      }
    </button>
  `;

  return `
    <main class="category-windows-grid" aria-label="Hlavné kategórie strojov">
      ${tilesHtml}
      ${toysTileHtml}
      ${parkingTileHtml}
    </main>

    <div class="bottom-camera-dock">
      <button id="btn-open-camera" class="btn-orange-giant" type="button">
        ${ICONS['ui-camera']}
        <span>Pridať stroj</span>
      </button>
    </div>
  `;
}

/* =========================================================
   1C. PRIEČINOK PARKOVISKO: OFFLINE FOTKY ČAKAJÚCE NA AI A PREPARKOVANIE
   ========================================================= */
function renderParkingScreen() {
  const items = state.parkedPhotos;
  const actionableItems = items.filter(
    (item) => item.status === 'pending' || item.status === 'error'
  );
  const busy = state.parkingBatchRunning || Boolean(state.parkingActiveId);

  const topNavHtml = `
    <div class="category-top-nav">
      <button id="btn-back-to-groups" class="back-pill-3d" type="button">
        <span class="btn-inline-icon">${ICONS['ui-back']}</span>
        <span>Kategórie</span>
      </button>
      <span class="parking-net-pill ${state.isOnline ? 'is-online' : 'is-offline'}">
        <span class="parking-net-dot" aria-hidden="true"></span>
        <span>${state.isOnline ? 'Online' : 'Offline'}</span>
      </span>
    </div>
  `;

  let batchBarHtml = '';
  if (items.length > 0) {
    const batchDisabled =
      !state.isOnline || busy || actionableItems.length === 0;
    let batchBtnLabel = 'Rozpoznať a preparkovať všetky';
    if (state.parkingBatchRunning && state.parkingBatchProgress) {
      batchBtnLabel = `Rozpoznávam ${state.parkingBatchProgress.done} / ${state.parkingBatchProgress.total}...`;
    } else if (!state.isOnline) {
      batchBtnLabel = 'Čaká na internet (Offline)';
    } else if (actionableItems.length === 0) {
      batchBtnLabel = 'Všetky fotky sú skontrolované';
    }

    batchBarHtml = `
      <div class="parking-batch-card">
        <button
          id="btn-parking-identify-all"
          class="btn-yellow-giant parking-batch-btn"
          type="button"
          ${batchDisabled ? 'disabled' : ''}
        >
          <span class="btn-giant-icon">${ICONS['group-parkovisko']}</span>
          <span>${escapeHtml(batchBtnLabel)}</span>
        </button>
        ${
          !state.isOnline
            ? '<p class="parking-offline-note">Keď sa telefón pripojí na internet, budeš môcť všetky zaparkované stroje rozpoznať a preparkovať do garáže.</p>'
            : ''
        }
      </div>
    `;
  }

  let contentHtml = '';
  if (items.length === 0) {
    contentHtml = `
      <div class="empty-garage-state">
        <div class="empty-garage-icon">${ICONS['group-parkovisko']}</div>
        <h2 class="empty-garage-title">Parkovisko je prázdne</h2>
        <p class="empty-garage-desc">0 strojov. Keď odfotíš stroj bez internetu alebo pri slabom signále, bezpečne sa zaparkuje sem.</p>
        <button id="btn-add-first-machine" class="btn-yellow-giant" type="button" style="max-width:260px;">
          <span class="btn-inline-icon">${ICONS['ui-camera']}</span>
          <span>Odfotiť stroj</span>
        </button>
      </div>
    `;
  } else {
    const cardsHtml = items
      .map((item) => {
        const isCheckingNow = state.parkingActiveId === item.id;
        const tsLabel = formatShortTimestamp(item.createdAt);
        const locLabel = (item.location || '').trim();
        const isRejected = item.status === 'rejected';
        const isConfirm = item.status === 'confirm' && item.pendingConfirmDraft;
        const isError = item.status === 'error';

        let statusBodyHtml = '';
        let actionsHtml = '';

        if (isCheckingNow) {
          statusBodyHtml = `
            <div class="parking-status-banner is-checking">
              <span>AI práve kontroluje stroj...</span>
            </div>
          `;
          actionsHtml = `
            <div class="parking-card-actions">
              <button class="parking-action-btn is-primary" type="button" disabled>
                Kontrolujem...
              </button>
            </div>
          `;
        } else if (isConfirm) {
          const detectedName =
            item.pendingConfirmDraft?.exactName || 'pracovný stroj';
          const detectedCat = item.pendingConfirmDraft?.category || '';
          statusBodyHtml = `
            <div class="parking-status-banner is-confirm">
              <strong>Je toto ${escapeHtml(detectedName)}?</strong>
              ${
                detectedCat
                  ? `<span>Kategória: ${escapeHtml(detectedCat)}</span>`
                  : ''
              }
            </div>
          `;
          actionsHtml = `
            <div class="parking-card-actions">
              <button
                class="parking-action-btn is-confirm-yes"
                data-parking-confirm="${escapeHtml(item.id)}"
                type="button"
                ${busy ? 'disabled' : ''}
              >
                <span class="btn-inline-icon-sm">${ICONS['ui-confirm-yes']}</span>
                <span>Áno, preparkovať</span>
              </button>
              <button
                class="parking-action-btn is-gallery-save"
                data-parking-save-gallery="${escapeHtml(item.id)}"
                type="button"
                title="Uložiť fotku do galérie mobilu"
                aria-label="Uložiť fotku do galérie"
              >
                ${ICONS.saveGallery}
                <span>Galéria</span>
              </button>
              <button
                class="parking-action-btn is-danger"
                data-parking-delete="${escapeHtml(item.id)}"
                type="button"
                ${busy ? 'disabled' : ''}
              >
                <span class="btn-inline-icon-sm">${ICONS['ui-trash']}</span>
                <span>Vymazať</span>
              </button>
            </div>
          `;
        } else if (isRejected) {
          statusBodyHtml = `
            <div class="parking-status-banner is-rejected">
              <strong>Neprešlo AI kontrolou</strong>
              <span>${escapeHtml(
                item.rejectReason ||
                  'Na fotke sa nepodarilo rozpoznať pracovný stroj.'
              )}</span>
            </div>
          `;
          actionsHtml = `
            <div class="parking-card-actions">
              <button
                class="parking-action-btn is-gallery-save"
                data-parking-save-gallery="${escapeHtml(item.id)}"
                type="button"
                title="Uložiť fotku do galérie mobilu"
                aria-label="Uložiť fotku do galérie"
              >
                ${ICONS.saveGallery}
                <span>Uložiť do galérie</span>
              </button>
              <button
                class="parking-action-btn is-danger"
                data-parking-delete="${escapeHtml(item.id)}"
                type="button"
                ${busy ? 'disabled' : ''}
              >
                <span class="btn-inline-icon-sm">${ICONS['ui-trash']}</span>
                <span>Vymazať</span>
              </button>
            </div>
          `;
        } else {
          if (isError && item.errorMessage) {
            statusBodyHtml = `
              <div class="parking-status-banner is-error">
                <strong>Rozpoznanie sa nepodarilo</strong>
                <span>${escapeHtml(item.errorMessage)}</span>
              </div>
            `;
          } else {
            statusBodyHtml = `
              <div class="parking-status-banner is-pending">
                <span>${
                  state.isOnline
                    ? 'Pripravené na AI kontrolu a preparkovanie do garáže'
                    : 'Čaká na pripojenie na internet'
                }</span>
              </div>
            `;
          }
          actionsHtml = `
            <div class="parking-card-actions">
              <button
                class="parking-action-btn is-primary"
                data-parking-identify="${escapeHtml(item.id)}"
                type="button"
                ${!state.isOnline || busy ? 'disabled' : ''}
              >
                <span>${state.isOnline ? 'Rozpoznať' : 'Čaká na internet'}</span>
              </button>
              <button
                class="parking-action-btn is-gallery-save"
                data-parking-save-gallery="${escapeHtml(item.id)}"
                type="button"
                title="Uložiť fotku do galérie mobilu"
                aria-label="Uložiť fotku do galérie"
              >
                ${ICONS.saveGallery}
                <span>Galéria</span>
              </button>
              <button
                class="parking-action-btn is-danger"
                data-parking-delete="${escapeHtml(item.id)}"
                type="button"
                ${busy ? 'disabled' : ''}
              >
                <span class="btn-inline-icon-sm">${ICONS['ui-trash']}</span>
                <span>Vymazať</span>
              </button>
            </div>
          `;
        }

        return `
          <article class="parking-item-card ${isRejected ? 'is-rejected' : ''} ${
          isConfirm ? 'is-confirm' : ''
        }" data-parking-card="${escapeHtml(item.id)}">
            <div class="parking-card-top">
              <img
                class="parking-card-thumb"
                src="${escapeHtml(item.photoDataUrl)}"
                alt="Zaparkovaná fotka stroja"
                loading="lazy"
              />
              <div class="parking-card-meta">
                <div class="parking-card-time">${escapeHtml(
                  tsLabel || 'Zaparkovaná fotka'
                )}</div>
                ${
                  locLabel
                    ? `<div class="parking-card-loc"><span class="btn-inline-icon-sm">${ICONS['ui-map-pin']}</span><span>${escapeHtml(
                        locLabel
                      )}</span></div>`
                    : ''
                }
                ${statusBodyHtml}
              </div>
            </div>
            ${actionsHtml}
          </article>
        `;
      })
      .join('');

    contentHtml = `<div class="parking-list">${cardsHtml}</div>`;
  }

  return `
    <main class="category-view-screen" aria-label="Priečinok Parkovisko">
      ${topNavHtml}
      <div class="subcat-screen-head">
        <span class="subcat-head-icon">${ICONS[PARKING_GROUP.icon]}</span>
        <div class="subcat-head-texts">
          <h2 class="subcat-screen-title">Parkovisko</h2>
          <p class="subcat-screen-sub">${escapeHtml(formatParkedCountLabel(items.length))}</p>
        </div>
      </div>
      ${batchBarHtml}
      ${contentHtml}
    </main>

    <div class="bottom-camera-dock">
      <button id="btn-open-camera" class="btn-orange-giant" type="button">
        ${ICONS['ui-camera']}
        <span>Odfotiť stroj</span>
      </button>
    </div>
  `;
}

/* =========================================================
   1B. KATEGÓRIA HRAČKY: VŠETKY HRAČKY A MODELY ZO VŠETKÝCH KATEGÓRIÍ
   ========================================================= */
function renderToysMachinesScreen() {
  const toys = getToyMachines();

  const topNavHtml = `
    <div class="category-top-nav">
      <button id="btn-back-to-groups" class="back-pill-3d" type="button">
        <span class="btn-inline-icon">${ICONS['ui-back']}</span>
        <span>Kategórie</span>
      </button>
      <span
        class="category-header-badge"
        style="background:${TOYS_GROUP.bg};color:${TOYS_GROUP.text};box-shadow:0 3px 0 ${TOYS_GROUP.ledge};"
      >
        <span class="badge-subcat-icon">${ICONS[TOYS_GROUP.icon]}</span>
        <span>${escapeHtml(TOYS_GROUP.label)}${toys.length > 0 ? ` (${toys.length})` : ''}</span>
      </span>
    </div>
  `;

  if (toys.length === 0) {
    return `
      ${topNavHtml}
      <main class="empty-garage-screen" aria-label="Prázdna kategória Hračky">
        <div class="empty-garage-card">
          <div class="empty-garage-hero is-category-hero" aria-hidden="true">
            ${ICONS[TOYS_GROUP.icon]}
          </div>
          <h2 class="empty-garage-title">Hračky a modely</h2>
          <p class="empty-garage-desc">
            Odfoť akýkoľvek hračkársky bager, traktor, žeriav alebo model (napr. Bruder, SIKU, LEGO).
            AI ho automaticky rozpozná ako hračku a uloží sem!
          </p>
          <button id="btn-add-first-machine" class="btn-orange-giant empty-garage-cta" type="button">
            ${ICONS['ui-camera']}
            <span>Pridať hračku</span>
          </button>
        </div>
      </main>
    `;
  }

  const tilesHtml = toys
    .map((m) => {
      const exactName = m.exactName || m.name || 'Hračkársky stroj';
      const subVis = getCategoryVisual(m.category);
      return `
        <button
          class="cat-machine-tile"
          id="tile-${escapeHtml(m.id)}"
          data-open-machine="${escapeHtml(m.id)}"
          type="button"
          aria-label="Otvoriť kartu hračky ${escapeHtml(exactName)} (${escapeHtml(subVis.label)})"
        >
          <div class="cat-machine-thumb-wrap">
            <img class="cat-machine-thumb" src="${escapeHtml(m.photo)}" alt="${escapeHtml(exactName)}" loading="lazy" />
            <span class="tile-toy-corner" title="Hračka / maketa">🧸</span>
          </div>
          <div class="tile-subcat-row">
            <span class="tile-subcat-icon">${subVis.iconHtml}</span>
            <span class="tile-subcat-label">${escapeHtml(subVis.label)}</span>
          </div>
          <h2 class="cat-machine-name">${escapeHtml(exactName)}</h2>
        </button>
      `;
    })
    .join('');

  return `
    ${topNavHtml}
    <main class="category-machines-grid" aria-label="Hračky a modely strojov">
      ${tilesHtml}
    </main>

    <div class="bottom-camera-dock">
      <button id="btn-open-camera" class="btn-orange-giant" type="button">
        ${ICONS['ui-camera']}
        <span>Pridať stroj</span>
      </button>
    </div>
  `;
}

/* =========================================================
   2. OBRAZOVKA PODKATEGÓRIÍ PO KLIKNUTÍ NA HLAVNÚ KATEGÓRIU
   ========================================================= */
function renderGroupSubcategoriesScreen() {
  const group = getGroupById(state.activeGroup);
  if (!group) {
    state.screen = 'home';
    return renderHomeGroupsScreen();
  }

  const counts = computeTaxonomyCounts(state.machines);
  const groupCount = counts.byGroup.get(group.id) || 0;

  const subTilesHtml = group.subcategories
    .map((sub) => {
      const subCount = counts.bySubcategory.get(sub.name) || 0;
      return `
        <button
          id="sub-tile-${escapeHtml(sub.icon)}"
          class="subcat-window-tile ${subCount > 0 ? 'has-machines' : ''}"
          data-open-subcategory="${escapeHtml(sub.name)}"
          type="button"
          aria-label="Otvoriť podkategóriu ${escapeHtml(sub.name)} (${subCount})"
          style="--sub-accent:${group.bg};--sub-ledge:${group.ledge};"
        >
          ${subCount > 0 ? `<span class="subcat-window-count">${subCount}</span>` : ''}
          <span class="subcat-window-icon">${ICONS[sub.icon]}</span>
          <span class="subcat-window-label">${escapeHtml(sub.name)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="category-top-nav">
      <button id="btn-back-to-groups" class="back-pill-3d" type="button">
        <span class="btn-inline-icon">${ICONS['ui-back']}</span>
        <span>Kategórie</span>
      </button>
      <span
        class="category-header-badge"
        style="background:${group.bg};color:${group.text};box-shadow:0 3px 0 ${group.ledge};"
      >
        <span class="badge-subcat-icon">${ICONS[group.icon]}</span>
        <span>${escapeHtml(group.label)}${groupCount > 0 ? ` (${groupCount})` : ''}</span>
      </span>
    </div>

    <main class="subcategories-grid" aria-label="Podkategórie v skupine ${escapeHtml(group.label)}">
      ${subTilesHtml}
    </main>

    <div class="bottom-camera-dock">
      <button id="btn-open-camera" class="btn-orange-giant" type="button">
        ${ICONS['ui-camera']}
        <span>Pridať stroj</span>
      </button>
    </div>
  `;
}

/* =========================================================
   3. ZOZNAM STROJOV PATRIACICH DO VYBRANEJ PODKATEGÓRIE
   ========================================================= */
function renderSubcategoryMachinesScreen() {
  const subVis = getCategoryVisual(state.activeSubcategory);
  const group = getGroupById(state.activeGroup || subVis.groupId);
  if (!state.activeSubcategory || !group) {
    state.screen = group ? 'group' : 'home';
    return group ? renderGroupSubcategoriesScreen() : renderHomeGroupsScreen();
  }

  const list = getMachinesInSubcategory(subVis.label);

  const topNavHtml = `
    <div class="category-top-nav">
      <button id="btn-back-to-subcategories" class="back-pill-3d" type="button">
        <span class="btn-inline-icon">${ICONS['ui-back']}</span>
        <span>${escapeHtml(group.label)}</span>
      </button>
      <span
        class="category-header-badge"
        style="background:${subVis.bg};color:${subVis.text};box-shadow:0 3px 0 ${subVis.ledge};"
      >
        <span class="badge-subcat-icon">${subVis.iconHtml}</span>
        <span>${escapeHtml(subVis.label)}${list.length > 0 ? ` (${list.length})` : ''}</span>
      </span>
    </div>
  `;

  if (list.length === 0) {
    return `
      ${topNavHtml}
      <main class="empty-garage-screen" aria-label="Prázdna podkategória ${escapeHtml(subVis.label)}">
        <div class="empty-garage-card">
          <div class="empty-garage-hero is-category-hero" aria-hidden="true">
            ${subVis.iconHtml}
          </div>
          <h2 class="empty-garage-title">${escapeHtml(subVis.label)}</h2>
          <p class="empty-garage-desc">
            V tejto podkategórii zatiaľ nemáš žiadny stroj. Odfoť prvý a pridaj ho do zbierky!
          </p>
          <button id="btn-add-first-machine" class="btn-orange-giant empty-garage-cta" type="button">
            ${ICONS['ui-camera']}
            <span>Pridať stroj</span>
          </button>
        </div>
      </main>
    `;
  }

  const tilesHtml = list
    .map((m) => {
      const exactName = m.exactName || m.name || 'Pracovný stroj';
      const isToy = isToyRecord(m);
      return `
        <button
          class="cat-machine-tile"
          id="tile-${escapeHtml(m.id)}"
          data-open-machine="${escapeHtml(m.id)}"
          type="button"
          aria-label="Otvoriť kartu stroja ${escapeHtml(exactName)} (${escapeHtml(subVis.label)})"
        >
          <div class="cat-machine-thumb-wrap">
            <img class="cat-machine-thumb" src="${escapeHtml(m.photo)}" alt="${escapeHtml(exactName)}" loading="lazy" />
            ${isToy ? '<span class="tile-toy-corner" title="Hračka / maketa">🧸</span>' : ''}
          </div>
          <div class="tile-subcat-row">
            <span class="tile-subcat-icon">${subVis.iconHtml}</span>
            <span class="tile-subcat-label">${escapeHtml(subVis.label)}</span>
          </div>
          <h2 class="cat-machine-name">${escapeHtml(exactName)}</h2>
        </button>
      `;
    })
    .join('');

  return `
    ${topNavHtml}
    <main class="category-machines-grid" aria-label="Stroje v podkategórii ${escapeHtml(subVis.label)}">
      ${tilesHtml}
    </main>

    <div class="bottom-camera-dock">
      <button id="btn-open-camera" class="btn-orange-giant" type="button">
        ${ICONS['ui-camera']}
        <span>Pridať stroj</span>
      </button>
    </div>
  `;
}

/* =========================================================
   DETAIL STROJA: PODKATEGÓRIA (sub-*), ZVUK, ČÍTANIE A MAPA
   ========================================================= */
function renderMachineDetailScreen() {
  const m = state.machines.find((item) => item.id === state.activeMachineId);
  if (!m) {
    state.screen = 'home';
    return renderHomeGroupsScreen();
  }

  const isToy = isToyRecord(m);
  const meta = getCategoryVisual(m.category);
  const groupVis = getGroupVisual(m.group || meta.groupId);
  const exactName =
    m.exactName || m.name || (isToy ? 'Hračkársky stroj' : 'Pracovný stroj');
  const colorName = m.colorName || 'Stavebná žltá';
  const shortDesc =
    m.shortDescription ||
    m.subtitle ||
    (isToy ? 'Hračkársky pracovný stroj z mojej zbierky.' : 'Pracovný stroj v akcii.');
  const detailedDesc = (m.detailedDescription || m.funFact || '').trim();
  const isReplica = Boolean(isToy && (m.isExactReplica || m.originalMachineName));
  const originalMachineName = String(m.originalMachineName || '').trim();
  const toyManufacturer = String(m.toyManufacturer || '').trim();
  const toyDimensions = String(m.toyDimensions || '').trim();

  let detailPropsHtml = '';
  if (isToy) {
    const toyCells = [];
    if (isReplica && originalMachineName) {
      toyCells.push(`
        <div class="spec-cell">
          <span class="spec-cell-label">Názov originálu</span>
          <span class="spec-cell-val">${escapeHtml(originalMachineName)}</span>
        </div>
      `);
    }
    if (toyManufacturer) {
      toyCells.push(`
        <div class="spec-cell">
          <span class="spec-cell-label">Výrobca hračky</span>
          <span class="spec-cell-val">${escapeHtml(toyManufacturer)}</span>
        </div>
      `);
    }
    if (toyDimensions) {
      toyCells.push(`
        <div class="spec-cell">
          <span class="spec-cell-label">Rozmery hračky</span>
          <span class="spec-cell-val">${escapeHtml(toyDimensions)}</span>
        </div>
      `);
    }
    toyCells.push(`
      <div class="spec-cell">
        <span class="spec-cell-label">Podkategória</span>
        <span class="spec-cell-val spec-val-with-icon">
          <span class="spec-mini-icon">${meta.iconHtml}</span>
          <span>${escapeHtml(meta.label)}</span>
        </span>
      </div>
    `);

    detailPropsHtml = `
      <div class="detail-props-box">
        <div class="detail-sub-block">
          <span class="spec-cell-label">Stručný popis</span>
          <p class="short-desc-text">${escapeHtml(shortDesc)}</p>
        </div>

        ${
          isReplica && detailedDesc
            ? `
          <div class="detail-divider"></div>
          <div class="detail-sub-block">
            <span class="spec-cell-label">O skutočnom stroji</span>
            <p class="detailed-prose">${escapeHtml(detailedDesc)}</p>
          </div>
        `
            : ''
        }

        <div class="${toyCells.length === 1 ? 'specs-grid-single' : 'specs-grid-2x2'}">
          ${toyCells.join('')}
        </div>
      </div>
    `;
  } else {
    detailPropsHtml = `
      <div class="detail-props-box">
        <div class="detail-sub-block">
          <span class="spec-cell-label">Stručný popis</span>
          <p class="short-desc-text">${escapeHtml(shortDesc)}</p>
        </div>

        <div class="detail-divider"></div>

        <div class="detail-sub-block">
          <span class="spec-cell-label">Detailná charakteristika</span>
          <p class="detailed-prose">${escapeHtml(detailedDesc || shortDesc)}</p>
        </div>

        <div class="specs-grid-2x2">
          <div class="spec-cell">
            <span class="spec-cell-label">Podkategória</span>
            <span class="spec-cell-val spec-val-with-icon">
              <span class="spec-mini-icon">${meta.iconHtml}</span>
              <span>${escapeHtml(meta.label)}</span>
            </span>
          </div>
          <div class="spec-cell">
            <span class="spec-cell-label">Podvozok</span>
            <span class="spec-cell-val">${escapeHtml(m.chassis || 'Stavebný podvozok')}</span>
          </div>
          <div class="spec-cell">
            <span class="spec-cell-label">Hmotnosť</span>
            <span class="spec-cell-val">${escapeHtml(m.weight || 'Neuvedená')}</span>
          </div>
          <div class="spec-cell">
            <span class="spec-cell-label">Výkon / Dosah</span>
            <span class="spec-cell-val">${escapeHtml(m.capacityOrReach || m.powerStat || 'Štandardný')}</span>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="category-top-nav">
      <button id="btn-back-to-category" class="back-pill-3d" type="button">
        <span class="btn-inline-icon">${ICONS['ui-back']}</span>
        <span>${isToy ? escapeHtml(TOYS_GROUP.label) : 'Späť'}</span>
      </button>
      <span
        class="category-header-badge"
        style="background:${isToy ? TOYS_GROUP.bg : meta.bg};color:${isToy ? TOYS_GROUP.text : meta.text};box-shadow:0 3px 0 ${isToy ? TOYS_GROUP.ledge : meta.ledge};"
      >
        <span class="badge-subcat-icon">${meta.iconHtml}</span>
        <span>${escapeHtml(meta.label)}</span>
      </span>
    </div>

    <main class="detail-scroll-area">
      <article class="machine-card ${isToy ? 'is-toy-card' : ''}" id="detail-card-${escapeHtml(m.id)}">
        <div
          class="machine-photo-wrap"
          data-zoom-photo="${escapeHtml(m.id)}"
          role="button"
          tabindex="0"
          aria-label="Zväčšiť fotku ${escapeHtml(exactName)}"
        >
          <img class="machine-photo" src="${escapeHtml(m.photo)}" alt="${escapeHtml(exactName)}" />
          <span class="zoom-hint-chip">Zväčšiť fotku</span>
        </div>

        <div class="machine-title-block">
          <h2 class="machine-exact-name">${escapeHtml(exactName)}</h2>
          <div class="color-info-row">
            <span class="subcat-pill-badge">
              <span class="subcat-pill-icon">${groupVis.iconHtml}</span>
              <span>${escapeHtml(groupVis.label)}</span>
            </span>
            <span class="color-pill-badge">
              <span class="color-swatch-circle" style="${buildSwatchStyle(m)}"></span>
              <span>${escapeHtml(colorName)}</span>
            </span>
            ${
              isToy
                ? `<span class="toy-type-pill ${isReplica ? 'is-replica' : ''}">${
                    isReplica ? '🧸 Presná replika' : '🧸 Hračka'
                  }</span>`
                : ''
            }
          </div>
        </div>

        ${detailPropsHtml}

        ${
          !isToy
            ? `
          <button
            id="pos-btn-${escapeHtml(m.id)}"
            class="position-map-btn"
            data-open-map="${escapeHtml(m.id)}"
            type="button"
          >
            <div class="position-left">
              <span class="position-pin-icon">${ICONS['ui-map-pin']}</span>
              <span class="position-address">${escapeHtml(m.location || 'Poprad')}</span>
            </div>
            <span class="open-map-pill">Mapa →</span>
          </button>
        `
            : ''
        }

        <div class="card-manage-row">
          <button class="mini-action-btn" data-detail-save-gallery="${escapeHtml(m.id)}" type="button" title="Uložiť fotku do galérie mobilu">
            ${ICONS.saveGallery}
            <span>Uložiť do galérie</span>
          </button>
          <button class="mini-action-btn" data-edit-machine="${escapeHtml(m.id)}" type="button">
            <span>✎ Upraviť údaje</span>
          </button>
          <button class="mini-action-btn is-danger" data-delete-machine="${escapeHtml(m.id)}" type="button">
            <span class="btn-inline-icon-sm">${ICONS['ui-trash']}</span>
            <span>Vymazať</span>
          </button>
        </div>
      </article>
    </main>
  `;
}

/* =========================================================
   HRAVÉ KARTY PRE 3-ROČNÉ DIEŤA: POTVRDENIE A OPAKOVANIE FOTENIA
   ========================================================= */
function renderKidConfirmScreen(d) {
  const machineName = (d.exactName || 'pracovný stroj').trim();
  const catVisual = getCategoryVisual(d.category || 'Špeciálne stroje');

  return `
    <main class="kid-review-screen" aria-label="Potvrdenie rozpoznaného stroja">
      <div class="kid-review-card" id="kid-confirm-card">
        <div class="kid-review-photo-wrap">
          <img class="kid-review-photo" src="${escapeHtml(d.photoDataUrl)}" alt="${escapeHtml(machineName)}" />
          <span
            class="kid-review-cat-pill"
            style="background:${catVisual.bg};color:${catVisual.text};box-shadow:0 3px 0 ${catVisual.ledge};"
          >
            <span class="badge-subcat-icon">${catVisual.iconHtml}</span>
            <span>${escapeHtml(catVisual.label)}</span>
          </span>
        </div>

        <h2 class="kid-review-title">Je toto ${escapeHtml(machineName)}?</h2>

        ${
          d.retryHint
            ? `<p class="kid-review-hint">${escapeHtml(d.retryHint)}</p>`
            : '<p class="kid-review-hint">Ak je to správny stroj, uložme ho do tvojej garáže!</p>'
        }

        <div class="kid-review-actions">
          <button id="btn-kid-confirm-save" class="btn-yellow-giant kid-3d-btn" type="button">
            <span class="btn-giant-icon">${ICONS['ui-confirm-yes']}</span>
            <span>Áno, uložiť</span>
          </button>
          <button id="btn-kid-retake" class="btn-orange-giant kid-3d-btn" type="button">
            <span class="btn-giant-icon">${ICONS['ui-camera']}</span>
            <span>Odfotiť znova</span>
          </button>
          <button id="btn-kid-close" class="kid-review-close-btn" type="button">
            Zrušiť
          </button>
        </div>
      </div>
    </main>
  `;
}

function renderKidRetryScreen(d) {
  const isScreenOrPicture = d.status === 'screen_or_picture';
  const isNotMachine = d.status === 'not_a_machine';
  const reason = d.qualityReason || '';

  let title = 'Skúsime to ešte raz!';
  if (isScreenOrPicture) {
    title = 'Stroj z obrazovky alebo obrázka!';
  } else if (reason === 'too_dark') {
    title = 'Je tu trošku tma!';
  } else if (reason === 'too_bright') {
    title = 'Príliš veľa svetla!';
  } else if (isNotMachine) {
    title = 'Hľadáme pracovný stroj!';
  } else {
    title = 'Fotka sa nám trošku rozmazala!';
  }

  const badgeIconHtml =
    isNotMachine || isScreenOrPicture
      ? ICONS['ui-not-machine']
      : ICONS['ui-retry-blurry'];

  const hintText =
    (d.retryHint || '').trim() ||
    (isScreenOrPicture
      ? 'Aha, tento stroj je len v telke alebo v knižke! Poďme odfotiť ozajstný vonku alebo tvoju hračku.'
      : isNotMachine
      ? 'Hmm, tu nevidím žiadny pracovný stroj! Skúsme spolu nájsť bager, traktor, žeriav alebo nákladiak.'
      : 'Jejda, táto fotka sa rozmazala! Podrž telefón chvíľku nehybne a cvakni stroj znova.');

  return `
    <main class="kid-review-screen" aria-label="Skúsime odfotiť znova">
      <div class="kid-review-card is-retry" id="kid-retry-card" data-retry-status="${escapeHtml(d.status || 'blurry')}">
        <div class="kid-retry-visual">
          ${
            d.photoDataUrl
              ? `<img class="kid-retry-thumb" src="${escapeHtml(d.photoDataUrl)}" alt="" aria-hidden="true" />`
              : ''
          }
          <div class="kid-retry-badge" aria-hidden="true">${badgeIconHtml}</div>
        </div>

        <h2 class="kid-review-title">${escapeHtml(title)}</h2>
        <p class="kid-review-hint" id="kid-retry-hint-text">${escapeHtml(hintText)}</p>

        <div class="kid-review-actions">
          <button id="btn-kid-retake" class="btn-orange-giant kid-3d-btn" type="button">
            <span class="btn-giant-icon">${ICONS['ui-camera']}</span>
            <span>Odfotiť znova</span>
          </button>
          <button id="btn-kid-close" class="kid-review-close-btn" type="button">
            Zavrieť
          </button>
        </div>
      </div>
    </main>
  `;
}

/* =========================================================
   OBRAZOVKA 2: AI ANALÝZA PO ODFOTENÍ / ÚPRAVA STROJA
   ========================================================= */
function renderAnalysisScreen() {
  const d = state.draft;
  if (!d) return renderHomeGroupsScreen();

  if (!d.isEditingExisting && !d.analyzing) {
    if (d.reviewMode === 'confirm') {
      return renderKidConfirmScreen(d);
    }
    if (d.reviewMode === 'retry') {
      return renderKidRetryScreen(d);
    }
  }

  const resolvedTax = normalizeTaxonomyPair(d.group, d.category, d.exactName);
  const selectedGroupObj = getGroupById(resolvedTax.group) || CATEGORY_GROUPS[0];
  const selectedSubName = resolvedTax.category;

  const draftGroupChipsHtml = CATEGORY_GROUPS.map((g) => {
    const isSel = selectedGroupObj.id === g.id;
    return `
      <button
        type="button"
        class="cat-select-chip ${isSel ? 'is-selected' : ''}"
        data-draft-group="${escapeHtml(g.id)}"
      >
        <span class="chip-mini-icon">${ICONS[g.icon]}</span>
        <span>${escapeHtml(g.label)}</span>
      </button>
    `;
  }).join('');

  const draftSubChipsHtml = selectedGroupObj.subcategories
    .map((sub) => {
      const isSel = selectedSubName === sub.name;
      return `
        <button
          type="button"
          class="cat-select-chip ${isSel ? 'is-selected' : ''}"
          data-draft-cat="${escapeHtml(sub.name)}"
        >
          <span class="chip-mini-icon">${ICONS[sub.icon]}</span>
          <span>${escapeHtml(sub.name)}</span>
        </button>
      `;
    })
    .join('');

  const colorPresetsHtml = COLOR_PRESETS.map(
    (cp) => `
      <button
        type="button"
        class="color-preset-dot"
        data-color-preset-hex="${cp.hex}"
        data-color-preset-name="${escapeHtml(cp.name)}"
        style="background-color:${cp.hex};"
        title="${escapeHtml(cp.name)}"
      ></button>
    `
  ).join('');

  const activeUser = auth.currentUser || state.currentUser;
  const isSignedIn = Boolean(activeUser);
  const hasCustomKey = Boolean(getGeminiApiKey());
  const canAutoIdentify = isSignedIn || hasCustomKey;

  const shouldAutoKickoff =
    !d.isEditingExisting &&
    !d.analyzing &&
    d.mode === 'missing-key' &&
    canAutoIdentify &&
    Boolean(d.aiBase64);
  if (shouldAutoKickoff) {
    queueMicrotask(() => {
      if (state.draft === d && !d.analyzing && d.mode === 'missing-key') {
        retryDraftIdentification();
      }
    });
  }

  const isAnalyzingNow = Boolean(d.analyzing || shouldAutoKickoff);

  const cachedUserQuota =
    activeUser && state.dailyQuota?.uid === activeUser.uid
      ? state.dailyQuota
      : activeUser
      ? getDailyQuotaSnapshot(activeUser)
      : null;

  const activeQuota =
    typeof d.remaining === 'number' || d.unlimited
      ? { remaining: d.remaining, limit: d.limit || 10, unlimited: Boolean(d.unlimited) }
      : cachedUserQuota;

  let statusLabel = 'AI rozpoznáva stroj...';
  let statusClass = '';
  if (d.isEditingExisting) {
    statusLabel = '✎ Úprava údajov stroja';
  } else if (isAnalyzingNow) {
    statusLabel = 'AI rozpoznáva stroj...';
  } else if (d.mode === 'gemini' && d.isMachine !== false) {
    if (d.viaServer && activeQuota) {
      statusLabel = activeQuota.unlimited
        ? '✓ Rozpoznané • Neobmedzene (∞)'
        : `✓ Rozpoznané • ${activeQuota.remaining} / ${activeQuota.limit} dnes`;
    } else {
      statusLabel = `✓ Rozpoznané (${d.usedModel || 'Gemini AI'})`;
    }
    statusClass = 'is-ok';
  } else if (d.mode === 'gemini' && d.isMachine === false) {
    statusLabel = 'Nerozpoznaný stroj';
    statusClass = 'is-warning';
  } else if (d.mode === 'rate-limit') {
    statusLabel = `Denný limit vyčerpaný (0 / ${d.limit || 10})`;
    statusClass = 'is-error';
  } else if (d.mode === 'missing-key' && !canAutoIdentify) {
    statusLabel = 'Prihlás sa cez Google';
    statusClass = 'is-warning';
  } else if (d.mode === 'api-error') {
    statusLabel = 'Chyba AI identifikácie';
    statusClass = 'is-error';
  }

  const inlineKeyVal =
    state.inlineDraftKey !== null ? state.inlineDraftKey : getGeminiApiKey();

  let underPhotoQuotaHtml = '';
  if (!d.isEditingExisting) {
    if (hasCustomKey) {
      underPhotoQuotaHtml = `
        <div class="quota-pill-row" id="daily-quota-pill">
          <span>AI limit: Vlastný API kľúč (∞)</span>
          <span class="quota-pill-count">Neobmedzene</span>
        </div>
      `;
    } else if (isSignedIn && activeQuota) {
      const quotaLabel = activeQuota.unlimited
        ? 'AI limit: Neobmedzene (∞)'
        : `AI limit: ${activeQuota.remaining ?? 10} / ${activeQuota.limit ?? 10} dnes`;
      const pillBadge = activeQuota.unlimited
        ? 'Neobmedzene (∞)'
        : `${activeQuota.remaining ?? 10} / ${activeQuota.limit ?? 10}`;
      underPhotoQuotaHtml = `
        <div class="quota-pill-row" id="daily-quota-pill">
          <span>${escapeHtml(quotaLabel)}</span>
          <span class="quota-pill-count ${
            !activeQuota.unlimited && activeQuota.remaining === 0 ? 'is-exhausted' : ''
          }">
            ${escapeHtml(pillBadge)}
          </span>
        </div>
      `;
    }
  }

  let alertBannerHtml = '';
  if (!d.isEditingExisting && !isAnalyzingNow) {
    if (d.mode === 'missing-key' && !canAutoIdentify) {
      alertBannerHtml = `
        <div class="ai-alert-box" id="ai-missing-key-box">
          <div class="ai-alert-title">Prihlás sa pre automatické rozpoznanie stroja</div>
          <p class="ai-alert-desc">${escapeHtml(
            d.errorMessage ||
              'Prihlás sa cez Google účet (10 AI rozpoznaní denne zdarma) alebo zadaj vlastný Gemini API kľúč.'
          )}</p>
          <button id="btn-inline-google-login" class="google-signin-btn" type="button" ${
            state.authBusy ? 'disabled' : ''
          }>
            ${ICONS.google}
            <span>${
              state.authBusy
                ? 'Prihlasujem...'
                : 'Prihlásiť sa cez Google (10 rozpoznaní / deň)'
            }</span>
          </button>
          <div class="inline-key-row">
            <div class="password-field-wrap">
              <input
                id="input-inline-gemini-key"
                class="inline-key-input has-eye-btn"
                type="${state.showInlineApiKey ? 'text' : 'password'}"
                placeholder="Alebo vlastný kľúč (AIza... / AQ....)"
                value="${escapeHtml(inlineKeyVal)}"
                autocomplete="off"
                spellcheck="false"
              />
              <button
                id="btn-toggle-inline-key-visibility"
                class="eye-toggle-btn"
                type="button"
                aria-label="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
                title="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
              >
                ${state.showInlineApiKey ? ICONS.eyeOff : ICONS.eye}
              </button>
            </div>
            <button id="btn-inline-save-retry" class="inline-action-btn" type="button">
              Použiť kľúč
            </button>
          </div>
        </div>
      `;
    } else if (d.mode === 'rate-limit') {
      alertBannerHtml = `
        <div class="ai-alert-box is-error" id="ai-rate-limit-box">
          <div class="ai-alert-title">Denný limit AI rozpoznaní vyčerpaný (0 / ${
            d.limit || 10
          })</div>
          <p class="ai-alert-desc">${escapeHtml(
            d.errorMessage ||
              'Vyčerpal si denný limit 10 AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.'
          )}</p>
          <div class="inline-key-row">
            <div class="password-field-wrap">
              <input
                id="input-inline-gemini-key"
                class="inline-key-input has-eye-btn"
                type="${state.showInlineApiKey ? 'text' : 'password'}"
                placeholder="Voliteľný vlastný kľúč (AIza... / AQ....)"
                value="${escapeHtml(inlineKeyVal)}"
                autocomplete="off"
                spellcheck="false"
              />
              <button
                id="btn-toggle-inline-key-visibility"
                class="eye-toggle-btn"
                type="button"
                aria-label="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
                title="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
              >
                ${state.showInlineApiKey ? ICONS.eyeOff : ICONS.eye}
              </button>
            </div>
            <button id="btn-inline-save-retry" class="inline-action-btn" type="button">
              Použiť kľúč
            </button>
          </div>
        </div>
      `;
    } else if (d.mode === 'api-error') {
      if (isSignedIn && !hasCustomKey) {
        alertBannerHtml = `
          <div class="ai-alert-box is-error" id="ai-error-box">
            <div class="ai-alert-title">Nepodarilo sa dokončiť AI rozpoznanie</div>
            <p class="ai-alert-desc">${escapeHtml(
              d.errorMessage || 'Na serveri nastala chyba pri spracovaní fotky.'
            )}</p>
            <div>
              <button id="btn-retry-server-ai" class="inline-action-btn" type="button">
                Skúsiť znova
              </button>
            </div>
          </div>
        `;
      } else {
        alertBannerHtml = `
          <div class="ai-alert-box is-error" id="ai-error-box">
            <div class="ai-alert-title">Nepodarilo sa identifikovať stroj cez Gemini AI</div>
            <p class="ai-alert-desc">${escapeHtml(
              d.errorMessage ||
                'Skontroluj platnosť vlastného API kľúča (AIza... alebo AQ....) alebo pripojenie.'
            )}</p>
            <div class="inline-key-row">
              <div class="password-field-wrap">
                <input
                  id="input-inline-gemini-key"
                  class="inline-key-input has-eye-btn"
                  type="${state.showInlineApiKey ? 'text' : 'password'}"
                  placeholder="Vlastný kľúč (AIza... alebo AQ....)"
                  value="${escapeHtml(inlineKeyVal)}"
                  autocomplete="off"
                  spellcheck="false"
                />
                <button
                  id="btn-toggle-inline-key-visibility"
                  class="eye-toggle-btn"
                  type="button"
                  aria-label="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
                  title="${state.showInlineApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
                >
                  ${state.showInlineApiKey ? ICONS.eyeOff : ICONS.eye}
                </button>
              </div>
              <button id="btn-inline-save-retry" class="inline-action-btn" type="button">
                Skúsiť znova
              </button>
            </div>
          </div>
        `;
      }
    } else if (d.mode === 'gemini' && d.isMachine === false) {
      alertBannerHtml = `
        <div class="ai-alert-box is-warning" id="ai-not-machine-box">
          <div class="ai-alert-title">
            <span class="btn-inline-icon">${ICONS['ui-not-machine']}</span>
            <span>Na fotke sa nepodarilo rozoznať pracovný stroj</span>
          </div>
          <p class="ai-alert-desc">AI na zábere rozpoznala: „${escapeHtml(
            d.detectedObjectLabel || 'iný objekt'
          )}“. Tento objekt nepatrí medzi pracovné stroje. Odfoť stroj znova alebo fotku zruš.</p>
          <div>
            <button id="btn-retake-photo" class="inline-action-btn" type="button">
              <span class="btn-inline-icon-sm">${ICONS['ui-camera']}</span>
              <span>Odfotiť inú fotku</span>
            </button>
          </div>
        </div>
      `;
    }
  }

  return `
    <main class="analysis-screen">
      <div class="analysis-preview-top">
        <img class="analysis-preview-img" src="${escapeHtml(d.photoDataUrl)}" alt="Stroj" />
        <div class="ai-status-pill ${statusClass}" id="ai-status-pill">${escapeHtml(statusLabel)}</div>
        <button id="btn-analysis-back" class="close-circle-btn" type="button" aria-label="Späť">
          ${ICONS['ui-back']}
        </button>
        ${isAnalyzingNow ? '<div class="scan-beam"></div>' : ''}
      </div>

      ${underPhotoQuotaHtml}

      <section class="analysis-sheet" aria-label="Údaje o stroji">
        ${alertBannerHtml}

        ${(() => {
          const isToyDraft = isToyRecord(d);
          const showReplicaFields = Boolean(
            isToyDraft && (d.isExactReplica || d.originalMachineName || d.detailedDescription)
          );
          return `
        <div class="field-group">
          <label class="field-label">Zaradenie v garáži</label>
          <div class="toy-mode-toggle" role="radiogroup">
            <button
              type="button"
              class="toy-mode-btn ${!isToyDraft ? 'is-selected' : ''}"
              data-draft-toy-mode="real"
            >
              Skutočný stroj
            </button>
            <button
              type="button"
              class="toy-mode-btn is-toy ${isToyDraft ? 'is-selected' : ''}"
              data-draft-toy-mode="toy"
            >
              🧸 Hračka / model
            </button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">${
            isToyDraft ? 'Typ stroja (hlavná skupina)' : '1. Hlavná skupina stroja'
          }</label>
          <div class="cat-selector-wrap">
            <button class="cat-scroll-arrow is-left" type="button" data-scroll-dir="-1" aria-label="Posunúť skupiny doľava" hidden>‹</button>
            <div class="cat-selector-row" role="radiogroup" data-scroll-key="group">${draftGroupChipsHtml}</div>
            <button class="cat-scroll-arrow is-right" type="button" data-scroll-dir="1" aria-label="Posunúť skupiny doprava" hidden>›</button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">${
            isToyDraft
              ? `Podkategória hračky (${escapeHtml(selectedGroupObj.label)})`
              : `2. Podkategória (${escapeHtml(selectedGroupObj.label)})`
          }</label>
          <div class="cat-selector-wrap">
            <button class="cat-scroll-arrow is-left" type="button" data-scroll-dir="-1" aria-label="Posunúť podkategórie doľava" hidden>‹</button>
            <div class="cat-selector-row" role="radiogroup" data-scroll-key="subcategory">${draftSubChipsHtml}</div>
            <button class="cat-scroll-arrow is-right" type="button" data-scroll-dir="1" aria-label="Posunúť podkategórie doprava" hidden>›</button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="input-draft-exact-name">${
            isToyDraft ? 'Názov hračky / makety' : 'Presný názov stroja (značka a model)'
          }</label>
          <input
            id="input-draft-exact-name"
            class="field-input is-title"
            type="text"
            value="${escapeHtml(d.exactName)}"
            placeholder="${
              isAnalyzingNow
                ? 'AI rozpoznáva stroj...'
                : isToyDraft
                ? 'napr. Traktorbager JCB 3CX Eco alebo Plastový bager'
                : 'napr. Traktorbager JCB 3CX Eco'
            }"
            ${isAnalyzingNow ? 'disabled' : ''}
          />
        </div>

        ${
          isToyDraft
            ? `
          <div class="specs-grid-2x2">
            <div class="field-group">
              <label class="field-label" for="input-draft-toy-manufacturer">Výrobca hračky</label>
              <input
                id="input-draft-toy-manufacturer"
                class="field-input"
                type="text"
                value="${escapeHtml(d.toyManufacturer || '')}"
                placeholder="napr. Bruder, SIKU, LEGO"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="input-draft-toy-dimensions">Rozmery hračky</label>
              <input
                id="input-draft-toy-dimensions"
                class="field-input"
                type="text"
                value="${escapeHtml(d.toyDimensions || '')}"
                placeholder="napr. 1:16 • 41 × 17 × 25 cm"
              />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="input-draft-original-name">Názov originálu (pri presnej replike)</label>
            <input
              id="input-draft-original-name"
              class="field-input"
              type="text"
              value="${escapeHtml(d.originalMachineName || '')}"
              placeholder="napr. JCB 3CX Eco (nechaj prázdne pri bežnej hračke)"
            />
          </div>
        `
            : ''
        }

        <div class="field-group">
          <label class="field-label" for="input-draft-color-name">${
            isToyDraft ? 'Farba hračky' : 'Farba stroja'
          }</label>
          <div class="color-editor-row">
            <input
              id="input-draft-color-hex"
              class="color-picker-native"
              type="color"
              value="${escapeHtml(d.colorHex || '#FFB800')}"
              aria-label="Vzorka farby"
            />
            <input
              id="input-draft-color-name"
              class="field-input"
              type="text"
              value="${escapeHtml(d.colorName)}"
              placeholder="${isAnalyzingNow ? 'Zisťujem farbu...' : 'napr. Stavebná žltá s čiernou'}"
            />
          </div>
          <div class="color-presets-strip">
            ${colorPresetsHtml}
          </div>
        </div>

        ${
          !isToyDraft
            ? `
          <div class="field-group">
            <label class="field-label" for="input-draft-location">Pozícia nálezu</label>
            <div class="gps-edit-row">
              <div class="gps-left">
                <span class="gps-pin-icon">${ICONS['ui-map-pin']}</span>
                <input
                  id="input-draft-location"
                  class="gps-input"
                  type="text"
                  value="${escapeHtml(d.location)}"
                />
              </div>
              <span class="gps-source-tag">${escapeHtml(d.gpsSource || 'GPS')}</span>
              <button id="btn-preview-draft-map" class="api-hint-btn" type="button">Mapa</button>
            </div>
          </div>
        `
            : ''
        }

        <div class="field-group">
          <label class="field-label" for="input-draft-short-desc">Stručný popis</label>
          <textarea
            id="input-draft-short-desc"
            class="field-textarea"
            rows="2"
            placeholder="${
              isAnalyzingNow
                ? 'Generujem stručný popis...'
                : isToyDraft
                ? 'Krátky opis hračky...'
                : 'Krátky popis hlavného určenia stroja...'
            }"
          >${escapeHtml(d.shortDescription)}</textarea>
        </div>

        ${
          !isToyDraft || showReplicaFields
            ? `
          <div class="field-group">
            <label class="field-label" for="input-draft-detailed-desc">${
              isToyDraft ? 'O skutočnom stroji (pri replike)' : 'Detailnejšia charakteristika'
            }</label>
            <textarea
              id="input-draft-detailed-desc"
              class="field-textarea"
              rows="3"
              placeholder="${
                isAnalyzingNow
                  ? 'Generujem detailnú charakteristiku...'
                  : isToyDraft
                  ? 'Krátka zaujímavosť o skutočnej predlohe...'
                  : 'Podrobnejší opis častí stroja a práce na stavbe...'
              }"
            >${escapeHtml(d.detailedDescription)}</textarea>
          </div>
        `
            : ''
        }

        ${
          !isToyDraft
            ? `
          <div class="specs-grid-2x2">
            <div class="field-group">
              <label class="field-label" for="input-draft-chassis">Podvozok</label>
              <input
                id="input-draft-chassis"
                class="field-input"
                type="text"
                value="${escapeHtml(d.chassis)}"
                placeholder="napr. Kolesový 4x4 / Pásy"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="input-draft-weight">Hmotnosť</label>
              <input
                id="input-draft-weight"
                class="field-input"
                type="text"
                value="${escapeHtml(d.weight)}"
                placeholder="napr. 8 500 kg"
              />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="input-draft-capacity">Výkon / Nosnosť / Dosah</label>
            <input
              id="input-draft-capacity"
              class="field-input"
              type="text"
              value="${escapeHtml(d.capacityOrReach)}"
              placeholder="napr. Dosah 6 m / Objem 8 m³"
            />
          </div>
        `
            : ''
        }
          `;
        })()}

        ${(() => {
          if (isAnalyzingNow) {
            return `
              <button
                id="btn-save-machine"
                class="btn-orange-giant"
                type="button"
                disabled
                style="opacity:0.65;"
              >
                <span>AI rozpoznáva stroj...</span>
              </button>
            `;
          }
          const isValidMachineResult =
            d.mode === 'gemini' &&
            d.status !== 'not_a_machine' &&
            d.status !== 'screen_or_picture' &&
            d.status !== 'blurry' &&
            d.isMachine !== false;
          const canSaveDraft = Boolean(d.isEditingExisting || isValidMachineResult);

          if (!canSaveDraft) {
            return `
              <button id="btn-cancel-draft" class="btn-cancel-giant" type="button">
                <span>Zrušiť</span>
              </button>
            `;
          }

          return `
            <button id="btn-save-machine" class="btn-orange-giant" type="button">
              <span class="btn-giant-icon">${ICONS['ui-confirm-yes']}</span>
              <span>${d.isEditingExisting ? 'Uložiť zmeny' : 'Uložiť do garáže'}</span>
            </button>
          `;
        })()}
      </section>
    </main>
  `;
}

/* =========================================================
   MODÁLNE OKNO S INTERAKTÍVNOU MAPOU PO KLIKNUTÍ NA POZÍCIU
   ========================================================= */
function renderMapModal(machine) {
  const lat = typeof machine.lat === 'number' ? machine.lat : 49.0594;
  const lng = typeof machine.lng === 'number' ? machine.lng : 20.2952;
  const exactName = machine.exactName || machine.name || 'Pracovný stroj';
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;

  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Mapa pozície stroja">
      <div class="map-modal-sheet">
        <div class="map-modal-head">
          <div class="map-modal-machine">
            <img class="map-modal-thumb" src="${escapeHtml(machine.photo || machine.photoDataUrl)}" alt="${escapeHtml(exactName)}" />
            <div style="min-width:0;">
              <div style="font-size:0.72rem;font-weight:800;color:var(--accent-yellow);text-transform:uppercase;">Miesto nálezu</div>
              <div style="font-size:1rem;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(exactName)}</div>
            </div>
          </div>
          <button id="btn-close-map-modal" class="secondary-pill-btn" type="button">
            <span class="btn-inline-icon-sm">${ICONS['ui-back']}</span>
            <span>Späť</span>
          </button>
        </div>

        <div id="modal-map-container" class="map-modal-canvas"></div>

        <div class="map-coords-card">
          <div style="font-size:0.95rem;font-weight:900;display:flex;align-items:center;gap:6px;">
            <span class="btn-inline-icon-sm">${ICONS['ui-map-pin']}</span>
            <span>${escapeHtml(machine.location || 'Poprad')}</span>
          </div>
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span>GPS: ${lat.toFixed(5)}° S, ${lng.toFixed(5)}° V</span>
            <span>Zdroj: ${escapeHtml(machine.gpsSource || 'GPS')}</span>
          </div>
        </div>

        <a class="gmaps-link-btn" href="${gmapsUrl}" target="_blank" rel="noopener noreferrer">
          <span class="btn-inline-icon">${ICONS['ui-map-pin']}</span>
          <span>Otvoriť v Google Maps ↗</span>
        </a>
      </div>
    </div>
  `;
}

function renderPhotoLightboxModal(machine) {
  const exactName = machine.exactName || machine.name || 'Stroj';
  return `
    <div class="modal-backdrop" id="lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Zväčšená fotka stroja">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div style="font-size:1.05rem;font-weight:900;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(exactName)}</div>
        <button id="btn-close-lightbox" class="secondary-pill-btn" type="button">
          <span class="btn-inline-icon-sm">${ICONS['ui-back']}</span>
          <span>Späť</span>
        </button>
      </div>
      <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:12px 0;">
        <img src="${escapeHtml(machine.photo)}" alt="${escapeHtml(exactName)}" style="max-width:100%;max-height:74dvh;border-radius:22px;object-fit:contain;box-shadow:0 18px 50px rgba(0,0,0,0.6);" />
      </div>
      <div style="text-align:center;color:#94a3b8;font-size:0.85rem;font-weight:700;">
        ${escapeHtml(machine.location ? `${machine.location} • ` : '')}Farba: ${escapeHtml(machine.colorName || 'Stavebná žltá')}
      </div>
    </div>
  `;
}

/* =========================================================
   VSTAVANÁ ŽIVÁ KAMERA V APLIKÁCII (BEZ NAHRÁVANIA Z DISKU / GALÉRIE)
   ========================================================= */
function renderCameraModal() {
  const offlineBannerHtml = !state.isOnline
    ? `<div class="live-camera-offline-pill">Offline • Zaparkuje sa na Parkovisko</div>`
    : '';

  if (state.cameraError) {
    return `
      <div class="live-camera-overlay" id="live-camera-overlay" role="dialog" aria-modal="true" aria-label="Fotoaparát">
        <div class="live-camera-topbar">
          <button id="btn-close-camera" class="live-camera-pill-btn" type="button">
            <span class="btn-inline-icon-sm">${ICONS['ui-back']}</span>
            <span>Späť</span>
          </button>
          ${offlineBannerHtml}
        </div>
        <div class="camera-error-wrap">
          <div class="camera-error-card">
            <div class="camera-error-icon">${ICONS['ui-camera']}</div>
            <h2 class="camera-error-title">Fotoaparát nie je dostupný</h2>
            <p class="camera-error-desc">${escapeHtml(state.cameraError)}</p>
            <p class="camera-error-sub">Na lov pracovných strojov v Garáži strojov je potrebný živý fotoaparát — nahrávanie fotiek z disku je vypnuté.</p>
            <div class="camera-error-actions">
              <button id="btn-retry-camera" class="btn-yellow-giant" type="button">
                Skúsiť znova
              </button>
              <button id="btn-cancel-camera" class="kid-review-close-btn" type="button">
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="live-camera-overlay" id="live-camera-overlay" role="dialog" aria-modal="true" aria-label="Odfotiť pracovný stroj">
      <div class="live-camera-topbar">
        <button id="btn-close-camera" class="live-camera-pill-btn" type="button">
          <span class="btn-inline-icon-sm">${ICONS['ui-back']}</span>
          <span>Späť</span>
        </button>
        ${offlineBannerHtml}
        ${
          state.cameraHasMultiple
            ? `<button id="btn-flip-camera" class="live-camera-icon-btn" type="button" aria-label="Prepnúť kameru" title="Prepnúť kameru">${ICONS.flipCamera}</button>`
            : '<span class="live-camera-spacer" aria-hidden="true"></span>'
        }
      </div>

      <div class="live-camera-stage">
        <video
          id="live-camera-video"
          class="live-camera-video ${state.cameraFacingMode === 'user' ? 'is-mirrored' : ''}"
          autoplay
          playsinline
          muted
        ></video>
        <div class="live-camera-frame-guide" aria-hidden="true"></div>
        ${
          state.cameraInitializing
            ? '<div class="live-camera-loading-badge">Spúšťam fotoaparát...</div>'
            : ''
        }
      </div>

      <div class="live-camera-controls">
        <button
          id="btn-shutter-capture"
          class="shutter-btn-3d"
          type="button"
          aria-label="Odfotiť stroj"
          ${state.cameraInitializing || state.cameraCapturing ? 'disabled' : ''}
        >
          <span class="shutter-btn-icon">${ICONS['ui-camera']}</span>
          <span>${state.cameraCapturing ? 'Fotím...' : 'Odfotiť stroj'}</span>
        </button>
      </div>
    </div>
  `;
}

function renderSettingsModal() {
  const currentKey =
    state.settingsDraftKey !== null ? state.settingsDraftKey : getGeminiApiKey();
  const cachedModels = getCachedVisionModels();
  const preferredModel = getPreferredGeminiModel();

  const defaultModelOptions =
    cachedModels.length > 0
      ? cachedModels
      : [
          { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash (Hlavný)' },
          { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash Lite (Záložný)' },
        ];

  const modelOptionsHtml = [
    `<option value="" ${!preferredModel ? 'selected' : ''}>Automaticky (najlepší dostupný model)</option>`,
    ...defaultModelOptions.map(
      (m) =>
        `<option value="${escapeHtml(m.id)}" ${
          preferredModel === m.id ? 'selected' : ''
        }>${escapeHtml(m.id)}${
          m.displayName && m.displayName !== m.id ? ` — ${escapeHtml(m.displayName)}` : ''
        }</option>`
    ),
  ].join('');

  const testFeedbackHtml = state.keyTestStatus
    ? `<div id="key-test-feedback" class="key-test-feedback ${
        state.keyTestStatus.type === 'ok'
          ? 'is-ok'
          : state.keyTestStatus.type === 'error'
          ? 'is-error'
          : ''
      }">${escapeHtml(state.keyTestStatus.message)}</div>`
    : '';

  const u = auth.currentUser || state.currentUser;
  const userInitial = ((u?.displayName || u?.email || 'U')[0] || 'U').toUpperCase();
  const hasCustomKey = Boolean(getGeminiApiKey());
  const settingsQuota = u
    ? state.dailyQuota?.uid === u.uid
      ? state.dailyQuota
      : getDailyQuotaSnapshot(u)
    : null;
  const syncStatusClass =
    state.syncInfo?.state === 'synced'
      ? 'is-synced'
      : state.syncInfo?.state === 'error'
      ? 'is-error'
      : '';

  const settingsQuotaHtml = u
    ? `
      <div class="quota-pill-row" id="settings-quota-pill">
        <span>Dnešné AI rozpoznania:</span>
        <span class="quota-pill-count ${
          !hasCustomKey && !settingsQuota?.unlimited && settingsQuota?.remaining === 0
            ? 'is-exhausted'
            : ''
        }">
          ${
            hasCustomKey
              ? 'Vlastný kľúč (∞)'
              : settingsQuota?.unlimited
              ? 'Neobmedzene (∞)'
              : `${settingsQuota?.remaining ?? 10} / ${settingsQuota?.limit ?? 10}`
          }
        </span>
      </div>
    `
    : '';

  const currentNicknameVal =
    state.settingsNicknameDraft !== null
      ? state.settingsNicknameDraft
      : state.userNickname || '';
  const loginNicknameVal =
    state.settingsNicknameDraft !== null
      ? state.settingsNicknameDraft
      : state.pendingNickname || state.userNickname || '';
  const activeRankTitle = getTopCategoryRankTitle(state.machines);

  const accountSectionHtml = u
    ? `
      <div class="account-card" id="google-account-card">
        <div style="font-size:0.78rem;font-weight:800;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em;">
          Google účet a cloudová garáž
        </div>
        <div class="account-profile-row">
          <div class="account-user-info">
            ${
              u.photoURL
                ? `<img class="account-avatar-lg" src="${escapeHtml(u.photoURL)}" alt="" referrerpolicy="no-referrer" />`
                : `<span class="account-avatar-lg">${escapeHtml(userInitial)}</span>`
            }
            <div style="min-width:0;">
              <div class="account-name">${escapeHtml(state.userNickname || u.displayName || 'Prihlásený používateľ')}</div>
              ${
                activeRankTitle
                  ? `<div class="account-rank-chip">⭐ ${escapeHtml(activeRankTitle)}</div>`
                  : ''
              }
              <div class="account-email">${escapeHtml(u.email || '')}</div>
            </div>
          </div>
          <button id="btn-google-logout" class="secondary-pill-btn" type="button">
            Odhlásiť sa
          </button>
        </div>

        <div class="nickname-field-box">
          <div class="nickname-label-row">
            <label for="input-settings-nickname" class="nickname-label">
              Meno v hlavičke garáže
            </label>
            <span id="settings-nickname-counter" class="nickname-char-counter">${currentNicknameVal.length} / ${MAX_NICKNAME_LENGTH}</span>
          </div>
          <div class="nickname-input-row">
            <input
              id="input-settings-nickname"
              class="settings-input"
              type="text"
              maxlength="${MAX_NICKNAME_LENGTH}"
              placeholder="napr. Jakubko"
              value="${escapeHtml(currentNicknameVal)}"
              autocomplete="nickname"
            />
            <button id="btn-save-nickname" class="inline-action-btn" type="button">
              Uložiť
            </button>
          </div>
        </div>

        ${settingsQuotaHtml}
        <div class="sync-status-line ${syncStatusClass}" id="account-sync-status">
          ${escapeHtml(state.syncInfo?.message || '')}
        </div>
        ${
          state.authError
            ? `<div class="key-test-feedback is-error">${escapeHtml(state.authError)}</div>`
            : ''
        }
      </div>
    `
    : `
      <div class="account-card" id="google-account-card">
        <div style="font-size:0.78rem;font-weight:800;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em;">
          Google účet a ukladanie dát (10 AI rozpoznaní / deň)
        </div>

        <div class="nickname-field-box">
          <div class="nickname-label-row">
            <label for="input-login-nickname" class="nickname-label">
              Zvoľ si svoje meno (max. ${MAX_NICKNAME_LENGTH} znakov)
            </label>
            <span id="login-nickname-counter" class="nickname-char-counter">${loginNicknameVal.length} / ${MAX_NICKNAME_LENGTH}</span>
          </div>
          <input
            id="input-login-nickname"
            class="settings-input"
            type="text"
            maxlength="${MAX_NICKNAME_LENGTH}"
            placeholder="napr. Jakubko, Kubko, Riško..."
            value="${escapeHtml(loginNicknameVal)}"
            autocomplete="nickname"
          />
        </div>

        <button id="btn-google-login" class="google-signin-btn" type="button" ${state.authBusy ? 'disabled' : ''}>
          ${ICONS.google}
          <span>${state.authBusy ? 'Prihlasujem cez Google...' : 'Prihlásiť sa cez Google účet'}</span>
        </button>
        ${
          isMobileDevice() || state.authError
            ? `<button id="btn-google-login-redirect" class="secondary-pill-btn" type="button" style="width:100%;" ${
                state.authBusy ? 'disabled' : ''
              }>Prihlásiť bez vyskakovacieho okna (presmerovaním)</button>`
            : ''
        }
        <div class="sync-status-line ${syncStatusClass}" id="account-sync-status">
          ${escapeHtml(
            state.syncInfo?.message ||
              'Po prihlásení získavaš ukladanie v cloude a 10 AI rozpoznaní strojov denne zdarma bez zadávania API kľúča.'
          )}
        </div>
        ${
          state.authError
            ? `<div class="key-test-feedback is-error" id="auth-error-feedback">${escapeHtml(state.authError)}</div>`
            : ''
        }
      </div>
    `;

  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Rodičovské nastavenia">
      <div class="settings-sheet">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <h2 style="margin:0;font-size:1.22rem;font-weight:900;display:flex;align-items:center;gap:8px;">
            <span class="btn-inline-icon">${ICONS['ui-settings']}</span>
            <span>Rodičovské nastavenia</span>
          </h2>
          <button id="btn-close-settings" class="secondary-pill-btn" type="button">Hotovo</button>
        </div>

        ${accountSectionHtml}

        <div>
          <label for="input-gemini-key" style="display:block;font-size:0.82rem;font-weight:800;margin-bottom:6px;color:var(--text-secondary);">
            Vlastný Gemini API kľúč (voliteľný – formát AIza... alebo AQ....)
          </label>
          <div class="password-field-wrap">
            <input
              id="input-gemini-key"
              class="settings-input has-eye-btn"
              type="${state.showSettingsApiKey ? 'text' : 'password'}"
              placeholder="AIza... alebo AQ...."
              value="${escapeHtml(currentKey)}"
              autocomplete="off"
              spellcheck="false"
            />
            <button
              id="btn-toggle-settings-key-visibility"
              class="eye-toggle-btn"
              type="button"
              aria-label="${state.showSettingsApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
              title="${state.showSettingsApiKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}"
            >
              ${state.showSettingsApiKey ? ICONS.eyeOff : ICONS.eye}
            </button>
          </div>
          <div class="settings-key-actions">
            <button id="btn-test-gemini-key" class="secondary-pill-btn" type="button">
              Otestovať kľúč a načítať modely
            </button>
            <a class="inline-ext-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
              Získať kľúč v AI Studiu ↗
            </a>
          </div>
          ${testFeedbackHtml}
          <p style="margin:8px 0 0;font-size:0.74rem;color:var(--text-secondary);font-weight:700;">
            Podporované sú kľúče z Google AI Studio vo formáte AIza... aj AQ.... (min. 20 znakov). Kľúč je uložený iba v tvojom prehliadači.
          </p>
        </div>

        <div>
          <label for="select-gemini-model" style="display:block;font-size:0.82rem;font-weight:800;margin-bottom:6px;color:var(--text-secondary);">
            Model pre rozpoznávanie fotiek
          </label>
          <select id="select-gemini-model" class="settings-select">
            ${modelOptionsHtml}
          </select>
        </div>

        <div>
          <div style="font-size:0.82rem;font-weight:800;margin-bottom:8px;color:var(--text-secondary);display:flex;align-items:center;gap:6px;">
            <span class="btn-inline-icon-sm">${ICONS['ui-theme-toggle']}</span>
            <span>Dizajnový variant</span>
          </div>
          <div class="theme-toggle-grid">
            <button id="btn-set-dark" type="button" class="theme-choice-btn ${state.theme === 'dark' ? 'is-active' : ''}">
              Tmavá industriálna (#14171C)
            </button>
            <button id="btn-set-light" type="button" class="theme-choice-btn ${state.theme === 'light' ? 'is-active' : ''}">
              Hravá svetlá (Ahojček!)
            </button>
          </div>
        </div>

        <div style="display:flex;gap:10px;flex-direction:column;">
          <button id="btn-save-settings" class="btn-yellow-giant" type="button" style="min-height:54px;font-size:1.03rem;">
            <span class="btn-inline-icon">${ICONS['ui-confirm-yes']}</span>
            <span>Uložiť nastavenia</span>
          </button>
          <button id="btn-clear-garage" class="secondary-pill-btn" type="button" style="width:100%;color:#f87171;">
            <span class="btn-inline-icon-sm">${ICONS['ui-trash']}</span>
            <span>Vymazať všetky stroje</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderNicknameModal() {
  const draftVal = String(state.nicknameModalDraft || '').slice(0, MAX_NICKNAME_LENGTH);
  const rankPreview = getTopCategoryRankTitle(state.machines) || 'Bagrista';
  return `
    <div class="modal-backdrop" id="nickname-modal-backdrop" role="dialog" aria-modal="true" aria-label="Zvoľ si svoje meno">
      <div class="nickname-modal-card" id="nickname-modal">
        <div class="nickname-modal-emoji" aria-hidden="true">${ICONS['ui-hardhat']}</div>
        <h2 class="nickname-modal-title">Ako sa voláš?</h2>
        <p class="nickname-modal-desc">
          Zvoľ si svoje meno (max. ${MAX_NICKNAME_LENGTH} znakov). Pod menom sa automaticky zobrazí tvoja hodnosť (napr. <strong>${escapeHtml(
            rankPreview
          )}</strong>) podľa strojov, ktorých máš najviac!
        </p>

        <div class="nickname-field-box" style="width:100%;text-align:left;">
          <div class="nickname-label-row">
            <label for="input-modal-nickname" class="nickname-label">Tvoje meno</label>
            <span id="modal-nickname-counter" class="nickname-char-counter">${draftVal.length} / ${MAX_NICKNAME_LENGTH}</span>
          </div>
          <input
            id="input-modal-nickname"
            class="settings-input"
            type="text"
            maxlength="${MAX_NICKNAME_LENGTH}"
            placeholder="napr. Jakubko"
            value="${escapeHtml(draftVal)}"
            autocomplete="nickname"
          />
        </div>

        <div class="kid-review-actions" style="margin-top:4px;">
          <button id="btn-confirm-nickname" class="btn-yellow-giant kid-3d-btn" type="button" style="min-height:56px;">
            <span class="btn-inline-icon">${ICONS['ui-confirm-yes']}</span>
            <span>Uložiť meno</span>
          </button>
          <button id="btn-skip-nickname" class="kid-review-close-btn" type="button">
            Neskôr
          </button>
        </div>
      </div>
    </div>
  `;
}

/* =========================================================
   HANDLERY UDALOSTÍ
   ========================================================= */
function bindEvents() {
  document.getElementById('btn-hardhat-home')?.addEventListener('click', () => {
    triggerHaptic(15);
    state.activeGroup = '';
    state.activeSubcategory = '';
    state.activeMachineId = null;
    state.screen = 'home';
    render();
  });

  document.getElementById('btn-header-camera')?.addEventListener('click', () => {
    triggerHaptic(22);
    openCameraExperience();
  });

  document.getElementById('btn-header-theme')?.addEventListener('click', () => {
    triggerHaptic(16);
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    render();
  });

  document.getElementById('btn-add-first-machine')?.addEventListener('click', () => {
    triggerHaptic(22);
    openCameraExperience();
  });

  const openSettingsSheet = () => {
    triggerHaptic(18);
    state.showSettingsApiKey = false;
    state.settingsDraftKey = null;
    state.keyTestStatus = null;
    state.authError = null;
    state.settingsModalOpen = true;
    render();
  };

  document.getElementById('btn-account-quick')?.addEventListener('click', openSettingsSheet);
  document.getElementById('btn-open-settings')?.addEventListener('click', openSettingsSheet);

  // 1. Hlavná obrazovka -> klik na hlavnú kategóriu otvorí obrazovku podkategórií
  document.querySelectorAll('[data-open-group]').forEach((tile) => {
    tile.addEventListener('click', () => {
      triggerHaptic(20);
      const groupId = tile.getAttribute('data-open-group') || '';
      if (!groupId) return;
      state.activeGroup = groupId;
      state.activeSubcategory = '';
      state.activeMachineId = null;
      state.screen = 'group';
      render();
    });
  });

  // 1B. Hlavná obrazovka -> klik na kategóriu Hračky otvorí všetky hračky a modely
  document.querySelectorAll('[data-open-toys]').forEach((tile) => {
    tile.addEventListener('click', () => {
      triggerHaptic(20);
      state.activeGroup = TOYS_GROUP.id;
      state.activeSubcategory = '';
      state.activeMachineId = null;
      state.screen = 'toys';
      render();
    });
  });

  // 1C. Hlavná obrazovka -> klik na priečinok Parkovisko otvorí offline front fotiek
  document.querySelectorAll('[data-open-parking]').forEach((tile) => {
    tile.addEventListener('click', () => {
      triggerHaptic(20);
      state.activeGroup = PARKING_GROUP.id;
      state.activeSubcategory = '';
      state.activeMachineId = null;
      state.screen = 'parking';
      render();
    });
  });

  // Akcie v priečinku Parkovisko
  document.getElementById('btn-parking-identify-all')?.addEventListener('click', () => {
    triggerHaptic(22);
    identifyAllParkedPhotos();
  });

  document.querySelectorAll('[data-parking-identify]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-parking-identify');
      if (!id) return;
      triggerHaptic(20);
      identifySingleParkedPhoto(id);
    });
  });

  document.querySelectorAll('[data-parking-confirm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-parking-confirm');
      if (!id) return;
      triggerHaptic(24);
      confirmParkedPhotoToGarage(id);
    });
  });

  document.querySelectorAll('[data-parking-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-parking-delete');
      if (!id) return;
      triggerHaptic(16);
      await removeParkedPhotoById(id);
      render();
      showToast('Fotka bola odstránená z Parkoviska');
    });
  });

  document.querySelectorAll('[data-parking-save-gallery]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-parking-save-gallery');
      const item = state.parkedPhotos.find((p) => p.id === id);
      if (!item?.photoDataUrl) return;
      triggerHaptic(16);
      const label =
        item.pendingConfirmDraft?.exactName || 'zaparkovany-stroj';
      await savePhotoToDeviceGallery(item.photoDataUrl, label);
    });
  });

  document.querySelectorAll('[data-detail-save-gallery]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-detail-save-gallery');
      const m = state.machines.find((item) => item.id === id);
      if (!m?.photo) return;
      triggerHaptic(16);
      await savePhotoToDeviceGallery(m.photo, m.exactName || m.name || 'stroj');
    });
  });

  // 2. Obrazovka podkategórií -> klik na podkategóriu otvorí zoznam strojov
  document.querySelectorAll('[data-open-subcategory]').forEach((tile) => {
    tile.addEventListener('click', () => {
      triggerHaptic(20);
      const subName = tile.getAttribute('data-open-subcategory') || '';
      if (!subName) return;
      const subMeta = getSubcategoryMeta(subName);
      state.activeGroup = subMeta.groupId;
      state.activeSubcategory = subMeta.name;
      state.activeMachineId = null;
      state.screen = 'subcategory';
      render();
    });
  });

  // Späť z podkategórií alebo z Hračiek -> hlavné kategórie
  document.getElementById('btn-back-to-groups')?.addEventListener('click', () => {
    triggerHaptic(15);
    state.activeGroup = '';
    state.activeSubcategory = '';
    state.activeMachineId = null;
    state.screen = 'home';
    render();
  });

  // Späť zo zoznamu strojov -> podkategórie vybranej skupiny
  document.getElementById('btn-back-to-subcategories')?.addEventListener('click', () => {
    triggerHaptic(15);
    state.activeSubcategory = '';
    state.activeMachineId = null;
    state.screen = state.activeGroup ? 'group' : 'home';
    render();
  });

  // 3. Klik na kartu stroja v mriežke -> detail stroja
  document.querySelectorAll('[data-open-machine]').forEach((tile) => {
    tile.addEventListener('click', () => {
      triggerHaptic(20);
      const id = tile.getAttribute('data-open-machine');
      if (!id) return;
      const m = state.machines.find((item) => item.id === id);
      if (m) {
        if (isToyRecord(m)) {
          state.activeGroup = TOYS_GROUP.id;
          state.activeSubcategory = '';
        } else {
          const subMeta = getSubcategoryMeta(m.category);
          state.activeGroup = m.group || subMeta.groupId;
          state.activeSubcategory = subMeta.name;
        }
      }
      state.activeMachineId = id;
      state.screen = 'detail';
      render();
    });
  });

  // Späť z detailu stroja -> Hračky (ak ide o hračku) alebo zoznam strojov danej podkategórie
  document.getElementById('btn-back-to-category')?.addEventListener('click', () => {
    triggerHaptic(15);
    const m = state.machines.find((item) => item.id === state.activeMachineId);
    if (m && isToyRecord(m)) {
      state.activeGroup = TOYS_GROUP.id;
      state.activeSubcategory = '';
      state.screen = 'toys';
      render();
      return;
    }
    if (m) {
      const subMeta = getSubcategoryMeta(m.category);
      state.activeGroup = m.group || subMeta.groupId;
      state.activeSubcategory = subMeta.name;
    }
    state.screen = state.activeSubcategory ? 'subcategory' : state.activeGroup ? 'group' : 'home';
    render();
  });

  // Open Interactive Map Modal on Position click
  document.querySelectorAll('[data-open-map]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic(20);
      const id = btn.getAttribute('data-open-map');
      const m = state.machines.find((item) => item.id === id);
      if (m) {
        state.mapModalMachine = m;
        render();
      }
    });
  });

  document.getElementById('btn-close-map-modal')?.addEventListener('click', () => {
    destroyDetailMap();
    state.mapModalMachine = null;
    render();
  });

  // Zoom photo lightbox
  document.querySelectorAll('[data-zoom-photo]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-zoom-photo');
      const m = state.machines.find((item) => item.id === id);
      if (m) {
        state.lightboxMachine = m;
        render();
      }
    });
  });

  document.getElementById('btn-close-lightbox')?.addEventListener('click', () => {
    state.lightboxMachine = null;
    render();
  });

  // Edit existing machine
  document.querySelectorAll('[data-edit-machine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-machine');
      const m = state.machines.find((item) => item.id === id);
      if (!m) return;
      const isToy = isToyRecord(m);
      const resolved = normalizeTaxonomyPair(m.group, m.category, m.exactName);
      state.activeMachineId = m.id;
      state.draft = {
        existingId: m.id,
        isEditingExisting: true,
        isToyOrModel: isToy,
        isExactReplica: Boolean(m.isExactReplica || m.originalMachineName),
        originalMachineName: m.originalMachineName || '',
        toyManufacturer: m.toyManufacturer || '',
        toyDimensions: m.toyDimensions || '',
        photoDataUrl: m.photo,
        aiBase64: '',
        mimeType: 'image/jpeg',
        analyzing: false,
        group: resolved.group,
        category: resolved.category,
        categoryEmoji: isToy ? '🧸' : m.categoryEmoji || '🚜',
        exactName: m.exactName || m.name || '',
        colorName: m.colorName || 'Stavebná žltá',
        colorHex: m.colorHex || '#FFB800',
        shortDescription: m.shortDescription || '',
        detailedDescription: m.detailedDescription || '',
        chassis: m.chassis || '',
        weight: m.weight || '',
        capacityOrReach: m.capacityOrReach || '',
        location: m.location || 'Poprad',
        lat: m.lat ?? 49.0558,
        lng: m.lng ?? 20.2986,
        gpsSource: m.gpsSource || 'GPS',
        createdAt: m.createdAt,
      };
      state.screen = 'analysis';
      render();
    });
  });

  // Delete machine
  document.querySelectorAll('[data-delete-machine]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-machine');
      const m = state.machines.find((item) => item.id === id);
      if (!m) return;
      const label = m.exactName || m.name;
      if (!window.confirm(`Naozaj chceš vymazať „${label}“ z garáže?`)) return;
      try {
        await deleteMachineFromDB(
          m.id,
          (auth.currentUser || state.currentUser)?.uid || null
        );
      } catch (err) {
        state.syncInfo = {
          state: 'error',
          message: err?.message || 'Nepodarilo sa vymazať záznam z cloudu.',
        };
      }
      state.machines = state.machines.filter((item) => item.id !== m.id);
      state.activeMachineId = null;
      if (isToyRecord(m)) {
        const remainingToys = getToyMachines().length > 0;
        state.activeGroup = remainingToys ? TOYS_GROUP.id : '';
        state.activeSubcategory = '';
        state.screen = remainingToys ? 'toys' : 'home';
      } else {
        const subMeta = getSubcategoryMeta(m.category);
        const remainingInSub = getMachinesInSubcategory(subMeta.name).length > 0;
        state.activeGroup = m.group || subMeta.groupId;
        state.activeSubcategory = remainingInSub ? subMeta.name : '';
        state.screen = remainingInSub ? 'subcategory' : 'group';
      }
      render();
      showToast('Stroj bol odstránený');
    });
  });

  document.getElementById('btn-open-camera')?.addEventListener('click', () => {
    triggerHaptic(22);
    openCameraExperience();
  });

  // Screen 2 (Analysis / Editor) handlers
  document.getElementById('btn-analysis-back')?.addEventListener('click', () => {
    const backScreen = state.draft?.isEditingExisting ? 'detail' : 'home';
    state.draft = null;
    state.screen = backScreen;
    render();
  });

  document.querySelectorAll('[data-draft-toy-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.draft || state.draft.analyzing) return;
      const mode = btn.getAttribute('data-draft-toy-mode');
      state.draft.isToyOrModel = mode === 'toy';
      if (!state.draft.isToyOrModel) {
        state.draft.isExactReplica = false;
      }
      render();
    });
  });

  document.querySelectorAll('[data-draft-group]').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!state.draft || state.draft.analyzing) return;
      const gId = chip.getAttribute('data-draft-group');
      const gObj = getGroupById(gId);
      if (!gObj) return;
      state.draft.group = gObj.id;
      state.draft.category = gObj.subcategories[0].name;
      chipRowScrollState.subcategory = 0;
      render();
    });
  });

  document.querySelectorAll('[data-draft-cat]').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!state.draft || state.draft.analyzing) return;
      const catName = chip.getAttribute('data-draft-cat');
      const subMeta = getSubcategoryMeta(catName);
      state.draft.group = subMeta.groupId;
      state.draft.category = subMeta.name;
      render();
    });
  });

  document.getElementById('input-draft-exact-name')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.exactName = e.target.value;
  });

  document.getElementById('input-draft-toy-manufacturer')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.toyManufacturer = e.target.value;
  });

  document.getElementById('input-draft-toy-dimensions')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.toyDimensions = e.target.value;
  });

  document.getElementById('input-draft-original-name')?.addEventListener('input', (e) => {
    if (state.draft) {
      state.draft.originalMachineName = e.target.value;
      state.draft.isExactReplica = Boolean(e.target.value.trim());
    }
  });

  document.getElementById('input-draft-color-hex')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.colorHex = e.target.value;
  });

  document.getElementById('input-draft-color-name')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.colorName = e.target.value;
  });

  document.querySelectorAll('[data-color-preset-hex]').forEach((dot) => {
    dot.addEventListener('click', () => {
      if (!state.draft) return;
      state.draft.colorHex = dot.getAttribute('data-color-preset-hex') || '#FFB800';
      state.draft.colorName = dot.getAttribute('data-color-preset-name') || 'Stavebná žltá';
      render();
    });
  });

  document.getElementById('input-draft-location')?.addEventListener('input', (e) => {
    if (state.draft) {
      state.draft.location = e.target.value;
      state.draft.gpsSource = 'Upravené';
    }
  });

  document.getElementById('btn-preview-draft-map')?.addEventListener('click', () => {
    if (!state.draft) return;
    state.mapModalMachine = {
      exactName: state.draft.exactName,
      photo: state.draft.photoDataUrl,
      location: state.draft.location,
      lat: state.draft.lat,
      lng: state.draft.lng,
      gpsSource: state.draft.gpsSource,
      colorHex: state.draft.colorHex,
    };
    render();
  });

  document.getElementById('input-draft-short-desc')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.shortDescription = e.target.value;
  });

  document.getElementById('input-draft-detailed-desc')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.detailedDescription = e.target.value;
  });

  document.getElementById('input-draft-chassis')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.chassis = e.target.value;
  });

  document.getElementById('input-draft-weight')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.weight = e.target.value;
  });

  document.getElementById('input-draft-capacity')?.addEventListener('input', (e) => {
    if (state.draft) state.draft.capacityOrReach = e.target.value;
  });

  document.getElementById('input-inline-gemini-key')?.addEventListener('input', (e) => {
    state.inlineDraftKey = e.target.value;
  });

  document
    .getElementById('btn-toggle-inline-key-visibility')
    ?.addEventListener('click', () => {
      const inlineInput = document.getElementById('input-inline-gemini-key');
      if (inlineInput) {
        state.inlineDraftKey = inlineInput.value;
      }
      state.showInlineApiKey = !state.showInlineApiKey;
      render();
    });

  const runInlineSaveAndRetry = async () => {
    const inlineInput = document.getElementById('input-inline-gemini-key');
    const typed = inlineInput ? inlineInput.value.trim() : getGeminiApiKey();
    const activeUser = auth.currentUser || state.currentUser;
    if (!typed && activeUser && state.draft?.mode !== 'rate-limit') {
      state.inlineDraftKey = null;
      state.showInlineApiKey = false;
      await retryDraftIdentification();
      return;
    }
    const check = validateGeminiApiKey(typed);
    if (!check.valid) {
      if (state.draft) {
        state.draft.mode =
          check.reason === 'empty' && !activeUser ? 'missing-key' : 'api-error';
        state.draft.errorMessage = check.message;
      }
      render();
      return;
    }
    setGeminiApiKey(check.key);
    state.inlineDraftKey = null;
    state.showInlineApiKey = false;
    await retryDraftIdentification();
  };

  document
    .getElementById('btn-inline-save-retry')
    ?.addEventListener('click', runInlineSaveAndRetry);

  document.getElementById('btn-retry-server-ai')?.addEventListener('click', () => {
    retryDraftIdentification();
  });

  document.getElementById('input-inline-gemini-key')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runInlineSaveAndRetry();
    }
  });

  document.getElementById('btn-retake-photo')?.addEventListener('click', () => {
    state.draft = null;
    state.screen = 'home';
    openCameraExperience();
  });

  document.getElementById('btn-kid-confirm-save')?.addEventListener('click', async () => {
    if (!state.draft || state.draft.analyzing) return;
    await persistDraftMachineAndOpenDetail(state.draft);
  });

  document.getElementById('btn-kid-retake')?.addEventListener('click', () => {
    triggerHaptic(22);
    const cameFromParking = Boolean(state.draft?.parkingId);
    state.draft = null;
    state.screen = cameFromParking ? 'parking' : 'home';
    openCameraExperience();
  });

  document.getElementById('btn-kid-close')?.addEventListener('click', () => {
    triggerHaptic(15);
    const cameFromParking = Boolean(state.draft?.parkingId);
    state.draft = null;
    state.screen = cameFromParking ? 'parking' : 'home';
    render();
  });

  document.getElementById('btn-cancel-draft')?.addEventListener('click', () => {
    triggerHaptic(15);
    const cameFromParking = Boolean(state.draft?.parkingId);
    state.draft = null;
    state.screen = cameFromParking ? 'parking' : 'home';
    render();
  });

  document.getElementById('btn-save-machine')?.addEventListener('click', async () => {
    if (!state.draft || state.draft.analyzing) return;
    await persistDraftMachineAndOpenDetail(state.draft);
  });

  // Live in-app camera handlers (getUserMedia, bez galérie/disku)
  document.getElementById('btn-close-camera')?.addEventListener('click', () => {
    triggerHaptic(14);
    closeCameraExperience();
  });
  document.getElementById('btn-cancel-camera')?.addEventListener('click', () => {
    triggerHaptic(14);
    closeCameraExperience();
  });
  document.getElementById('btn-retry-camera')?.addEventListener('click', () => {
    triggerHaptic(18);
    openCameraExperience();
  });
  document.getElementById('btn-flip-camera')?.addEventListener('click', () => {
    triggerHaptic(16);
    flipLiveCamera();
  });
  document.getElementById('btn-shutter-capture')?.addEventListener('click', () => {
    triggerHaptic(26);
    captureFrameFromLiveCamera();
  });

  // Settings & Google Account modal handlers
  document.getElementById('btn-close-settings')?.addEventListener('click', () => {
    state.settingsModalOpen = false;
    state.showSettingsApiKey = false;
    state.settingsDraftKey = null;
    state.settingsNicknameDraft = null;
    state.keyTestStatus = null;
    state.authError = null;
    render();
  });

  const persistUserNickname = async (rawValue) => {
    const clean = sanitizeNickname(rawValue);
    const activeUser = auth.currentUser || state.currentUser;
    state.userNickname = clean;
    state.settingsNicknameDraft = null;
    writeStoredNickname(activeUser?.uid || null, clean);
    writePendingNickname('');
    if (activeUser?.uid) {
      await saveUserNickname(activeUser.uid, clean);
    }
    return clean;
  };

  document.getElementById('input-login-nickname')?.addEventListener('input', (e) => {
    const val = String(e.target.value || '').slice(0, MAX_NICKNAME_LENGTH);
    if (e.target.value !== val) e.target.value = val;
    state.settingsNicknameDraft = val;
    writePendingNickname(val);
    const counter = document.getElementById('login-nickname-counter');
    if (counter) counter.textContent = `${val.length} / ${MAX_NICKNAME_LENGTH}`;
  });

  document.getElementById('input-settings-nickname')?.addEventListener('input', (e) => {
    const val = String(e.target.value || '').slice(0, MAX_NICKNAME_LENGTH);
    if (e.target.value !== val) e.target.value = val;
    state.settingsNicknameDraft = val;
    const counter = document.getElementById('settings-nickname-counter');
    if (counter) counter.textContent = `${val.length} / ${MAX_NICKNAME_LENGTH}`;
  });

  document.getElementById('input-settings-nickname')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-save-nickname')?.click();
    }
  });

  document.getElementById('btn-save-nickname')?.addEventListener('click', async () => {
    const input = document.getElementById('input-settings-nickname');
    const clean = await persistUserNickname(input ? input.value : state.settingsNicknameDraft);
    triggerHaptic(18);
    showToast(clean ? `Meno „${clean}“ uložené ✓` : 'Meno bolo vymazané');
    render();
  });

  document.getElementById('input-modal-nickname')?.addEventListener('input', (e) => {
    const val = String(e.target.value || '').slice(0, MAX_NICKNAME_LENGTH);
    if (e.target.value !== val) e.target.value = val;
    state.nicknameModalDraft = val;
    const counter = document.getElementById('modal-nickname-counter');
    if (counter) counter.textContent = `${val.length} / ${MAX_NICKNAME_LENGTH}`;
  });

  document.getElementById('input-modal-nickname')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-confirm-nickname')?.click();
    }
  });

  document.getElementById('btn-confirm-nickname')?.addEventListener('click', async () => {
    const input = document.getElementById('input-modal-nickname');
    const clean = await persistUserNickname(input ? input.value : state.nicknameModalDraft);
    triggerHaptic(22);
    state.nicknameModalOpen = false;
    state.nicknameModalDraft = '';
    showToast(clean ? `Vitaj, ${clean}! ⭐` : 'Vitaj v Garáži strojov!');
    render();
  });

  document.getElementById('btn-skip-nickname')?.addEventListener('click', () => {
    triggerHaptic(15);
    state.nicknameModalOpen = false;
    state.nicknameModalDraft = '';
    render();
  });

  const handleGoogleSignInClick = async (event, { preferRedirect = false } = {}) => {
    if (state.authBusy) return;
    const loginNickInput = document.getElementById('input-login-nickname');
    if (loginNickInput) {
      writePendingNickname(loginNickInput.value);
    }
    state.authBusy = true;
    state.authError = null;

    const authPromise = signInWithGoogle({ preferRedirect });

    const clickedBtn = event?.currentTarget;
    if (clickedBtn instanceof HTMLButtonElement) {
      clickedBtn.disabled = true;
      const labelSpan = clickedBtn.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = preferRedirect
          ? 'Presmerovávam na Google...'
          : 'Prihlasujem cez Google...';
      }
    }

    try {
      const res = await authPromise;
      state.authBusy = false;
      if (res?.redirecting) {
        return;
      }
      if (res?.user) {
        showToast('Prihlásený cez Google účet ✓');
        if (
          state.screen === 'analysis' &&
          state.draft &&
          !state.draft.isEditingExisting &&
          state.draft.aiBase64
        ) {
          await retryDraftIdentification();
          return;
        }
      }
    } catch (err) {
      state.authBusy = false;
      state.authError = err?.message || 'Prihlásenie cez Google zlyhalo.';
      if (state.screen === 'analysis' && state.draft && !state.settingsModalOpen) {
        state.draft.mode = 'api-error';
        state.draft.errorMessage = state.authError;
      }
    }
    render();
  };

  document
    .getElementById('btn-google-login')
    ?.addEventListener('click', (e) => handleGoogleSignInClick(e, { preferRedirect: false }));
  document
    .getElementById('btn-inline-google-login')
    ?.addEventListener('click', (e) => handleGoogleSignInClick(e, { preferRedirect: false }));
  document
    .getElementById('btn-google-login-redirect')
    ?.addEventListener('click', (e) => handleGoogleSignInClick(e, { preferRedirect: true }));

  document.getElementById('btn-google-logout')?.addEventListener('click', async () => {
    triggerHaptic(18);
    state.authError = null;
    try {
      await signOutFromGoogle();
      showToast('Odhlásený z Google účtu');
    } catch (err) {
      state.authError = err?.message || 'Odhlásenie sa nepodarilo.';
      render();
    }
  });

  document.getElementById('input-gemini-key')?.addEventListener('input', (e) => {
    state.settingsDraftKey = e.target.value;
  });

  document
    .getElementById('btn-toggle-settings-key-visibility')
    ?.addEventListener('click', () => {
      const keyInput = document.getElementById('input-gemini-key');
      if (keyInput) {
        state.settingsDraftKey = keyInput.value;
      }
      state.showSettingsApiKey = !state.showSettingsApiKey;
      render();
    });

  document.getElementById('select-gemini-model')?.addEventListener('change', (e) => {
    setPreferredGeminiModel(e.target.value);
  });

  document.getElementById('btn-test-gemini-key')?.addEventListener('click', async () => {
    const keyInput = document.getElementById('input-gemini-key');
    const candidateKey = (keyInput ? keyInput.value : getGeminiApiKey()).trim();
    state.settingsDraftKey = candidateKey;

    const check = validateGeminiApiKey(candidateKey);
    if (!check.valid) {
      state.keyTestStatus = {
        type: 'error',
        message: `✕ ${check.message}`,
      };
      render();
      return;
    }

    state.keyTestStatus = {
      type: 'loading',
      message: '⏳ Overujem kľúč a načítavam dostupné Gemini Vision modely...',
    };
    render();

    try {
      setGeminiApiKey(check.key);
      const discovered = await discoverVisionModels(check.key);
      state.keyTestStatus = {
        type: 'ok',
        message: `✓ Kľúč je platný! Aktívny model: ${discovered.selectedModel} (nájdených ${discovered.models.length} Vision modelov).`,
      };
    } catch (err) {
      state.keyTestStatus = {
        type: 'error',
        message: `✕ ${err.message || 'Nepodarilo sa overiť API kľúč.'}`,
      };
    }
    render();
  });

  document.getElementById('btn-set-dark')?.addEventListener('click', () => {
    applyTheme('dark');
    render();
  });

  document.getElementById('btn-set-light')?.addEventListener('click', () => {
    applyTheme('light');
    render();
  });

  document.getElementById('btn-save-settings')?.addEventListener('click', async () => {
    const keyInput = document.getElementById('input-gemini-key');
    const rawTyped = keyInput ? keyInput.value.trim() : getGeminiApiKey();

    if (rawTyped) {
      const check = validateGeminiApiKey(rawTyped);
      if (!check.valid) {
        state.settingsDraftKey = rawTyped;
        state.keyTestStatus = {
          type: 'error',
          message: `✕ ${check.message}`,
        };
        render();
        return;
      }
      setGeminiApiKey(check.key);
    } else {
      setGeminiApiKey('');
    }

    const modelSelect = document.getElementById('select-gemini-model');
    if (modelSelect) {
      setPreferredGeminiModel(modelSelect.value);
    }

    const nickInput =
      document.getElementById('input-settings-nickname') ||
      document.getElementById('input-login-nickname');
    if (nickInput) {
      await persistUserNickname(nickInput.value);
    }

    state.settingsModalOpen = false;
    state.showSettingsApiKey = false;
    state.settingsDraftKey = null;
    state.settingsNicknameDraft = null;
    state.keyTestStatus = null;
    showToast('Nastavenia uložené ✓');
    render();

    if (
      state.screen === 'analysis' &&
      state.draft &&
      !state.draft.isEditingExisting &&
      state.draft.aiBase64 &&
      (getGeminiApiKey() || auth.currentUser || state.currentUser)
    ) {
      await retryDraftIdentification();
    }
  });

  document.getElementById('btn-clear-garage')?.addEventListener('click', async () => {
    if (
      state.machines.length > 0 &&
      !window.confirm('Naozaj chceš vymazať všetky stroje z garáže?')
    ) {
      return;
    }
    try {
      state.machines = await clearAllMachinesFromDB(
        (auth.currentUser || state.currentUser)?.uid || null
      );
    } catch (err) {
      state.syncInfo = {
        state: 'error',
        message: err?.message || 'Vymazanie v cloude zlyhalo, vymazané lokálne.',
      };
    }
    state.activeGroup = '';
    state.activeSubcategory = '';
    state.activeMachineId = null;
    state.settingsModalOpen = false;
    state.showSettingsApiKey = false;
    state.settingsDraftKey = null;
    state.keyTestStatus = null;
    state.screen = 'home';
    render();
    showToast('Garáž bola vyprázdnená');
  });
}

function applyQuotaFromAiResult(aiResult) {
  const activeUser = auth.currentUser || state.currentUser;
  if (aiResult && (typeof aiResult.remaining === 'number' || aiResult.unlimited)) {
    state.dailyQuota = {
      uid: activeUser?.uid || null,
      remaining: aiResult.remaining,
      limit: aiResult.limit || 10,
      unlimited: Boolean(aiResult.unlimited),
    };
  }
}

async function removeParkedPhotoById(id) {
  if (!id) return;
  try {
    await deleteParkedPhotoFromDB(id);
  } catch (err) {
    console.warn('[parking] Nepodarilo sa vymazať fotku z IndexedDB:', err);
  }
  state.parkedPhotos = state.parkedPhotos.filter((item) => item.id !== id);
}

async function persistDraftMachineAndOpenDetail(
  draft,
  { silentNavigation = false } = {}
) {
  if (!draft) return null;
  const isValidMachineResult =
    draft.mode === 'gemini' &&
    draft.status !== 'not_a_machine' &&
    draft.status !== 'screen_or_picture' &&
    draft.status !== 'blurry' &&
    draft.isMachine !== false;
  if (!draft.isEditingExisting && !isValidMachineResult) {
    if (!silentNavigation) {
      state.draft = null;
      state.screen = draft.parkingId ? 'parking' : 'home';
      render();
    }
    return null;
  }
  if (!silentNavigation) {
    triggerHaptic(30);
  }

  const isToy = isToyRecord(draft);
  const recordId = draft.existingId || `machine-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const cleanOriginalName = isToy ? String(draft.originalMachineName || '').trim() : '';
  const isReplica = Boolean(isToy && (draft.isExactReplica || cleanOriginalName));
  const cleanToyManufacturer = isToy ? String(draft.toyManufacturer || '').trim() : '';
  const cleanToyDimensions = isToy ? String(draft.toyDimensions || '').trim() : '';
  const cleanShortDesc = (
    draft.shortDescription ||
    (isToy ? 'Hračkársky pracovný stroj z mojej zbierky.' : 'Pracovný stroj zo stavby.')
  ).trim();
  const cleanDetailedDesc = isToy
    ? isReplica
      ? String(draft.detailedDescription || '').trim()
      : ''
    : (
        draft.detailedDescription ||
        draft.shortDescription ||
        'Pracovný stroj zo stavby.'
      ).trim();

  const resolvedTaxonomy = normalizeTaxonomyPair(
    draft.group,
    draft.category,
    `${draft.exactName || ''} ${cleanOriginalName} ${cleanShortDesc}`
  );
  const subMeta = getSubcategoryMeta(resolvedTaxonomy.category);

  const machineRecord = normalizeMachineRecord({
    id: recordId,
    exactName: (
      draft.exactName ||
      cleanOriginalName ||
      (isToy ? 'Hračkársky stroj' : 'Pracovný stroj')
    ).trim(),
    group: resolvedTaxonomy.group,
    category: resolvedTaxonomy.category,
    subcategoryIcon: resolvedTaxonomy.subcategoryIcon,
    categoryEmoji: isToy ? '🧸' : (draft.categoryEmoji || '').trim() || subMeta.emoji || '🚜',
    isToyOrModel: isToy,
    isExactReplica: isReplica,
    originalMachineName: cleanOriginalName,
    toyManufacturer: cleanToyManufacturer,
    toyDimensions: cleanToyDimensions,
    colorName: (draft.colorName || 'Stavebná žltá').trim(),
    colorHex: draft.colorHex || '#FFB800',
    shortDescription: cleanShortDesc,
    detailedDescription: cleanDetailedDesc,
    chassis: isToy ? '' : (draft.chassis || 'Stavebný podvozok').trim(),
    weight: isToy ? '' : (draft.weight || 'Neuvedená').trim(),
    capacityOrReach: isToy ? '' : (draft.capacityOrReach || 'Štandardný výkon').trim(),
    location: isToy ? '' : (draft.location || 'Poprad').trim(),
    lat: isToy ? null : draft.lat ?? 49.0558,
    lng: isToy ? null : draft.lng ?? 20.2986,
    gpsSource: isToy ? '' : draft.gpsSource || 'GPS',
    photo: draft.photoDataUrl,
    createdAt: draft.createdAt || Date.now(),
  });

  const activeUser = auth.currentUser || state.currentUser;
  try {
    await saveMachineToDB(machineRecord, activeUser?.uid || null);
  } catch (err) {
    state.syncInfo = {
      state: 'error',
      message: err?.message || 'Záznam uložený lokálne (synchronizácia s cloudom zlyhala).',
    };
  }

  const existingIdx = state.machines.findIndex((item) => item.id === recordId);
  if (existingIdx >= 0) {
    state.machines[existingIdx] = machineRecord;
  } else {
    state.machines.unshift(machineRecord);
  }

  if (draft.parkingId) {
    await removeParkedPhotoById(draft.parkingId);
  }

  if (silentNavigation) {
    return machineRecord;
  }

  if (isToy) {
    state.activeGroup = TOYS_GROUP.id;
    state.activeSubcategory = '';
  } else {
    state.activeGroup = machineRecord.group;
    state.activeSubcategory = machineRecord.category;
  }
  state.activeMachineId = recordId;
  state.draft = null;
  state.screen = 'detail';
  render();
  showToast(
    draft.parkingId
      ? isToy
        ? 'Preparkované do Hračiek! 🧸'
        : `Preparkované do ${machineRecord.category}! ⭐`
      : isToy
      ? activeUser
        ? 'Uložené do Hračiek! 🧸☁️'
        : 'Uložené do Hračiek! 🧸'
      : activeUser
      ? `Uložené do ${machineRecord.category}! ☁️⭐`
      : `Uložené do ${machineRecord.category}! ⭐`
  );
  return machineRecord;
}

async function applyIdentificationOutcome(draft, aiResult) {
  if (!draft || state.draft !== draft) return;

  if (aiResult.mode !== 'gemini') {
    draft.reviewMode = null;
    render();
    return;
  }

  const status = aiResult.status || (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
  const confidence =
    typeof aiResult.confidence === 'number'
      ? aiResult.confidence
      : status === 'ok'
      ? 0.7
      : 0.2;

  if (status === 'ok' && confidence >= 0.65) {
    await persistDraftMachineAndOpenDetail(draft);
    return;
  }

  if (status === 'ok' && confidence >= 0.45) {
    draft.reviewMode = 'confirm';
    render();
    return;
  }

  draft.reviewMode = 'retry';
  draft.status = status === 'ok' ? 'blurry' : status;
  render();
}

async function retryDraftIdentification() {
  if (!state.draft || !state.draft.aiBase64) return;
  state.draft.analyzing = true;
  state.draft.reviewMode = null;
  state.draft.errorMessage = '';
  render();

  const currentDraft = state.draft;
  const aiResult = await analyzeMachineWithGemini(
    currentDraft.aiBase64,
    currentDraft.mimeType,
    auth.currentUser || state.currentUser
  );
  applyQuotaFromAiResult(aiResult);
  if (state.draft === currentDraft) {
    if (aiResult.isNetworkError) {
      await parkPhotoForLater({
        photoDataUrl: currentDraft.photoDataUrl,
        aiBase64: currentDraft.aiBase64,
        mimeType: currentDraft.mimeType,
        locInfo: {
          lat: currentDraft.lat,
          lng: currentDraft.lng,
          location: currentDraft.location,
          gpsSource: currentDraft.gpsSource,
          needsReverseGeocode: Boolean(currentDraft.needsReverseGeocode),
        },
        toastMessage: 'Stratil sa signál — stroj zaparkoval na Parkovisku! 🅿️',
      });
      return;
    }
    Object.assign(currentDraft, aiResult, { analyzing: false });
    await applyIdentificationOutcome(currentDraft, aiResult);
  }
}

/* =========================================================
   VSTAVANÁ ŽIVÁ KAMERA (getUserMedia, BEZ DISKU / GALÉRIE)
   ========================================================= */
function stopCameraStream() {
  if (activeCameraStream) {
    try {
      activeCameraStream.getTracks().forEach((track) => track.stop());
    } catch {
      // Ignore track stop errors
    }
    activeCameraStream = null;
  }
}

function closeCameraExperience() {
  stopCameraStream();
  state.cameraModalOpen = false;
  state.cameraError = '';
  state.cameraInitializing = false;
  state.cameraCapturing = false;
  render();
}

function formatCameraAccessError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Prístup ku kamere bol zamietnutý. Povoľ prosím fotoaparát v nastaveniach prehliadača a skús znova.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'V tomto zariadení sa nenašiel žiadny fotoaparát.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Fotoaparát momentálne používa iná aplikácia. Zavri ju a skús znova.';
  }
  if (name === 'SecurityError') {
    return 'Fotoaparát vyžaduje zabezpečené pripojenie (HTTPS).';
  }
  return err?.message || 'Nepodarilo sa spustiť fotoaparát zariadenia.';
}

async function startCameraStream(facingMode = 'environment') {
  stopCameraStream();

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    state.cameraInitializing = false;
    state.cameraError = 'Tento prehliadač nepodporuje živý fotoaparát (getUserMedia).';
    render();
    return;
  }

  let stream = null;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
    } catch (primaryErr) {
      if (
        primaryErr?.name === 'NotAllowedError' ||
        primaryErr?.name === 'PermissionDeniedError' ||
        primaryErr?.name === 'NotFoundError' ||
        primaryErr?.name === 'DevicesNotFoundError'
      ) {
        throw primaryErr;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }

    if (!state.cameraModalOpen) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    activeCameraStream = stream;
    state.cameraError = '';
    state.cameraInitializing = false;

    if (navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        state.cameraHasMultiple = videoInputs.length > 1;
      } catch {
        // Ignore device count detection errors
      }
    }

    render();
  } catch (err) {
    stopCameraStream();
    if (!state.cameraModalOpen) return;
    state.cameraInitializing = false;
    state.cameraError = formatCameraAccessError(err);
    render();
  }
}

function openCameraExperience() {
  state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

  // Na mobile / tablete spusti priamo natívny fotoaparát (capture="environment") bez výberu galérie
  if (isMobileDevice() && cameraCaptureInput) {
    cameraCaptureInput.value = '';
    cameraCaptureInput.click();
    return;
  }

  // Na počítači použi vstavanú živú webkameru (getUserMedia), aby sa nedali nahrávať fotky z disku
  state.cameraModalOpen = true;
  state.cameraError = '';
  state.cameraInitializing = true;
  state.cameraCapturing = false;
  render();
  startCameraStream(state.cameraFacingMode || 'environment');
}

async function savePhotoToDeviceGallery(photoUrl, label = 'stroj') {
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

    // Na mobile otvorí natívne zdieľacie menu ("Uložiť obrázok" priamo do Fotogalérie)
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

    // Fallback: stiahnutie súboru priamo do zariadenia
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    showToast('Fotka uložená do zariadenia');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.warn('[gallery-save] Nepodarilo sa uložiť fotku do galérie:', err);
    showToast('Nepodarilo sa uložiť fotku do galérie');
  }
}

cameraCaptureInput?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  await handleCapturedFileOrBlob(file);
});

function flipLiveCamera() {
  if (state.cameraInitializing || state.cameraCapturing) return;
  state.cameraFacingMode =
    state.cameraFacingMode === 'environment' ? 'user' : 'environment';
  state.cameraInitializing = true;
  state.cameraError = '';
  render();
  startCameraStream(state.cameraFacingMode);
}

async function captureFrameFromLiveCamera() {
  if (state.cameraCapturing || !activeCameraStream) return;
  const videoEl = document.getElementById('live-camera-video');
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    showToast('Fotoaparát sa ešte pripravuje, skús o sekundu.');
    return;
  }

  state.cameraCapturing = true;
  render();

  try {
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Nepodarilo sa zachytiť záber z kamery.');

    if (state.cameraFacingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) throw new Error('Nepodarilo sa uložiť záber z kamery.');

    closeCameraExperience();
    await handleCapturedFileOrBlob(blob);
  } catch (err) {
    state.cameraCapturing = false;
    render();
    showToast(err?.message || 'Nepodarilo sa odfotiť záber.');
  }
}

/* =========================================================
   OFFLINE PARKOVISKO: ZAPARKOVANIE A PREPARKOVANIE DO GARÁŽE
   ========================================================= */
async function parkPhotoForLater({
  photoDataUrl,
  aiBase64,
  mimeType,
  locInfo,
  toastMessage = 'Bez internetu — stroj zaparkoval na Parkovisku! 🅿️',
}) {
  const parkedItem = {
    id: `park-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    photoDataUrl,
    aiBase64,
    mimeType: mimeType || 'image/jpeg',
    createdAt: Date.now(),
    lat: locInfo?.lat ?? 49.0558,
    lng: locInfo?.lng ?? 20.2986,
    location: locInfo?.location || 'Poprad',
    gpsSource: locInfo?.gpsSource || 'GPS',
    needsReverseGeocode: Boolean(locInfo?.needsReverseGeocode),
    status: 'pending', // 'pending' | 'confirm' | 'rejected' | 'error'
    errorMessage: '',
    rejectReason: '',
    pendingConfirmDraft: null,
  };

  try {
    await saveParkedPhotoToDB(parkedItem);
  } catch (err) {
    console.warn('[parking] Nepodarilo sa uložiť fotku na Parkovisko:', err);
  }

  state.parkedPhotos = [
    parkedItem,
    ...state.parkedPhotos.filter((p) => p.id !== parkedItem.id),
  ];
  state.draft = null;
  state.activeGroup = PARKING_GROUP.id;
  state.activeSubcategory = '';
  state.screen = 'parking';
  render();
  showToast(toastMessage);
  return parkedItem;
}

async function resolveParkedLocationOnline(item) {
  if (
    item?.needsReverseGeocode &&
    typeof item.lat === 'number' &&
    typeof item.lng === 'number' &&
    state.isOnline
  ) {
    try {
      const label = await reverseGeocodeSlovak(item.lat, item.lng);
      return {
        lat: item.lat,
        lng: item.lng,
        location: label,
        gpsSource: item.gpsSource || 'GPS telefónu',
      };
    } catch {
      // Keep raw GPS coordinates label
    }
  }
  return {
    lat: item?.lat ?? 49.0558,
    lng: item?.lng ?? 20.2986,
    location: item?.location || 'Poprad',
    gpsSource: item?.gpsSource || 'GPS',
  };
}

function buildDraftFromParkedItem(item, aiResult, locInfo) {
  return {
    parkingId: item.id,
    photoDataUrl: item.photoDataUrl,
    aiBase64: item.aiBase64,
    mimeType: item.mimeType || 'image/jpeg',
    analyzing: false,
    reviewMode: null,
    createdAt: item.createdAt || Date.now(),
    ...locInfo,
    ...aiResult,
  };
}

async function updateParkedItemInStateAndDB(updatedItem) {
  try {
    await saveParkedPhotoToDB(updatedItem);
  } catch (err) {
    console.warn('[parking] Nepodarilo sa aktualizovať záznam na Parkovisku:', err);
  }
  state.parkedPhotos = state.parkedPhotos.map((p) =>
    p.id === updatedItem.id ? updatedItem : p
  );
}

async function identifySingleParkedPhoto(id) {
  state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!state.isOnline) {
    showToast('Pre AI rozpoznanie sa najprv pripoj na internet.');
    render();
    return;
  }
  if (state.parkingBatchRunning || state.parkingActiveId) return;

  const item = state.parkedPhotos.find((p) => p.id === id);
  if (!item) return;

  state.parkingActiveId = id;
  render();

  const [locInfo, aiResult] = await Promise.all([
    resolveParkedLocationOnline(item),
    analyzeMachineWithGemini(
      item.aiBase64,
      item.mimeType || 'image/jpeg',
      auth.currentUser || state.currentUser
    ),
  ]);
  applyQuotaFromAiResult(aiResult);
  state.parkingActiveId = null;

  if (aiResult.isNetworkError) {
    state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : false;
    await updateParkedItemInStateAndDB({
      ...item,
      status: 'error',
      errorMessage: 'Stratilo sa pripojenie na internet. Skús to znova, keď budeš online.',
      rejectReason: '',
    });
    render();
    showToast('Pripojenie vypadlo — fotka zostala na Parkovisku.');
    return;
  }

  if (aiResult.mode !== 'gemini') {
    await updateParkedItemInStateAndDB({
      ...item,
      status: 'error',
      errorMessage:
        aiResult.errorMessage || 'Nepodarilo sa dokončiť AI rozpoznanie.',
      rejectReason: '',
    });
    render();
    showToast(aiResult.errorMessage || 'Rozpoznanie sa nepodarilo.');
    return;
  }

  const status = aiResult.status || (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
  const confidence =
    typeof aiResult.confidence === 'number'
      ? aiResult.confidence
      : status === 'ok'
      ? 0.7
      : 0.2;

  const draft = buildDraftFromParkedItem(item, aiResult, locInfo);

  if (status === 'ok' && confidence >= 0.65) {
    await persistDraftMachineAndOpenDetail(draft);
    return;
  }

  if (status === 'ok' && confidence >= 0.45) {
    await updateParkedItemInStateAndDB({
      ...item,
      ...locInfo,
      needsReverseGeocode: false,
      status: 'confirm',
      errorMessage: '',
      rejectReason: '',
      pendingConfirmDraft: draft,
    });
    draft.reviewMode = 'confirm';
    state.draft = draft;
    state.screen = 'analysis';
    render();
    return;
  }

  const rejectReason =
    (aiResult.retryHint || '').trim() ||
    (status === 'screen_or_picture'
      ? 'Aha, tento stroj je len na obrazovke alebo na obrázku! Poďme odfotiť ozajstný stroj vonku alebo tvoju hračku.'
      : status === 'not_a_machine'
      ? 'Na fotke sa nepodarilo rozpoznať pracovný stroj.'
      : 'Fotka je rozmazaná alebo stroj nie je dobre viditeľný.');

  await updateParkedItemInStateAndDB({
    ...item,
    status: 'rejected',
    errorMessage: '',
    rejectReason,
    pendingConfirmDraft: null,
  });
  render();
  showToast('Fotka neprešla AI kontrolou — môžeš ju vymazať.');
}

async function confirmParkedPhotoToGarage(id) {
  if (state.parkingBatchRunning || state.parkingActiveId) return;
  const item = state.parkedPhotos.find((p) => p.id === id);
  if (!item?.pendingConfirmDraft) return;
  await persistDraftMachineAndOpenDetail({
    ...item.pendingConfirmDraft,
    parkingId: item.id,
  });
}

async function identifyAllParkedPhotos() {
  state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!state.isOnline) {
    showToast('Pre preparkovanie sa najprv pripoj na internet.');
    render();
    return;
  }
  if (state.parkingBatchRunning || state.parkingActiveId) return;

  const queue = state.parkedPhotos.filter(
    (item) => item.status === 'pending' || item.status === 'error'
  );
  if (queue.length === 0) return;

  state.parkingBatchRunning = true;
  state.parkingBatchProgress = { done: 0, total: queue.length };
  render();

  let movedCount = 0;
  let confirmCount = 0;
  let rejectedCount = 0;
  let stoppedMsg = '';

  for (let i = 0; i < queue.length; i++) {
    const current = state.parkedPhotos.find((p) => p.id === queue[i].id);
    if (!current) continue;

    state.parkingActiveId = current.id;
    state.parkingBatchProgress = { done: i + 1, total: queue.length };
    render();

    const [locInfo, aiResult] = await Promise.all([
      resolveParkedLocationOnline(current),
      analyzeMachineWithGemini(
        current.aiBase64,
        current.mimeType || 'image/jpeg',
        auth.currentUser || state.currentUser
      ),
    ]);
    applyQuotaFromAiResult(aiResult);

    if (aiResult.isNetworkError) {
      state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : false;
      await updateParkedItemInStateAndDB({
        ...current,
        status: 'error',
        errorMessage: 'Stratilo sa pripojenie na internet.',
      });
      stoppedMsg = 'Pripojenie vypadlo — zvyšné fotky ostali na Parkovisku.';
      break;
    }

    if (aiResult.mode !== 'gemini') {
      await updateParkedItemInStateAndDB({
        ...current,
        status: 'error',
        errorMessage:
          aiResult.errorMessage || 'Nepodarilo sa dokončiť AI rozpoznanie.',
      });
      if (aiResult.mode === 'rate-limit' || aiResult.mode === 'missing-key') {
        stoppedMsg = aiResult.errorMessage || 'Preparkovanie bolo pozastavené.';
        break;
      }
      continue;
    }

    const status = aiResult.status || (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
    const confidence =
      typeof aiResult.confidence === 'number'
        ? aiResult.confidence
        : status === 'ok'
        ? 0.7
        : 0.2;
    const draft = buildDraftFromParkedItem(current, aiResult, locInfo);

    if (status === 'ok' && confidence >= 0.65) {
      await persistDraftMachineAndOpenDetail(draft, { silentNavigation: true });
      movedCount++;
    } else if (status === 'ok' && confidence >= 0.45) {
      await updateParkedItemInStateAndDB({
        ...current,
        ...locInfo,
        needsReverseGeocode: false,
        status: 'confirm',
        errorMessage: '',
        rejectReason: '',
        pendingConfirmDraft: draft,
      });
      confirmCount++;
    } else {
      const rejectReason =
        (aiResult.retryHint || '').trim() ||
        (status === 'screen_or_picture'
          ? 'Aha, tento stroj je len na obrazovke alebo na obrázku! Poďme odfotiť ozajstný stroj vonku alebo tvoju hračku.'
          : status === 'not_a_machine'
          ? 'Na fotke sa nepodarilo rozpoznať pracovný stroj.'
          : 'Fotka je rozmazaná alebo stroj nie je dobre viditeľný.');
      await updateParkedItemInStateAndDB({
        ...current,
        status: 'rejected',
        errorMessage: '',
        rejectReason,
        pendingConfirmDraft: null,
      });
      rejectedCount++;
    }
  }

  state.parkingActiveId = null;
  state.parkingBatchRunning = false;
  state.parkingBatchProgress = null;
  render();

  if (stoppedMsg) {
    showToast(stoppedMsg);
    return;
  }

  const parts = [];
  if (movedCount > 0) parts.push(`Preparkované: ${movedCount}`);
  if (confirmCount > 0) parts.push(`Na potvrdenie: ${confirmCount}`);
  if (rejectedCount > 0) parts.push(`Neprešlo: ${rejectedCount}`);
  showToast(parts.length > 0 ? parts.join(' • ') : 'Kontrola Parkoviska dokončená');
}

async function handleCapturedFileOrBlob(fileOrBlob) {
  // 1. Lokálna kontrola ostrosti a jasu (src/image-quality.js)
  const [qualityCheck, compressed] = await Promise.all([
    checkImageQuality(fileOrBlob),
    compressImageFile(fileOrBlob),
  ]);
  const { photoDataUrl, aiBase64, mimeType } = compressed;

  if (!qualityCheck.ok) {
    state.draft = {
      photoDataUrl,
      aiBase64: '',
      mimeType,
      analyzing: false,
      mode: 'local-quality',
      reviewMode: 'retry',
      status: 'blurry',
      qualityReason: qualityCheck.reason,
      confidence: 0,
      retryHint: qualityCheck.retryHint,
      isMachine: false,
      errorMessage: '',
    };
    state.screen = 'analysis';
    render();
    return;
  }

  const draft = {
    photoDataUrl,
    aiBase64,
    mimeType,
    analyzing: true,
    reviewMode: null,
    status: 'ok',
    confidence: 0,
    retryHint: '',
    isMachine: true,
    group: 'stavba',
    category: 'Bagre',
    isToyOrModel: false,
    isExactReplica: false,
    originalMachineName: '',
    toyManufacturer: '',
    toyDimensions: '',
    detectedObjectLabel: '',
    categoryEmoji: '🚜',
    exactName: '',
    colorName: '',
    colorHex: '#FFB800',
    shortDescription: '',
    detailedDescription: '',
    chassis: '',
    weight: '',
    capacityOrReach: '',
    location: 'Zisťujem polohu...',
    lat: 49.0512,
    lng: 20.2967,
    gpsSource: 'GPS',
    mode: 'local-precheck',
    errorMessage: '',
  };
  state.draft = draft;
  state.screen = 'analysis';
  render();

  // 2. Lokálne on-device predtriedenie cez MediaPipe ObjectDetector (ak je v cache, funguje aj offline)
  const localPrecheck = await precheckMachineLocally(photoDataUrl);
  if (state.draft !== draft) return;

  if (localPrecheck.decision === 'reject') {
    Object.assign(draft, {
      aiBase64: '',
      analyzing: false,
      mode: 'local-precheck',
      reviewMode: 'retry',
      status:
        localPrecheck.reason === 'screen_or_picture'
          ? 'screen_or_picture'
          : 'not_a_machine',
      localRejectReason: localPrecheck.reason || 'not_a_machine',
      confidence: 0,
      retryHint: localPrecheck.retryHint || '',
      isMachine: false,
      errorMessage: '',
    });
    render();
    return;
  }

  // 3. Offline režim -> zaparkovať fotku aj s aktuálnou GPS polohou do priečinka Parkovisko
  state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!state.isOnline) {
    const offlineLoc = await resolvePhotoLocation(fileOrBlob, { skipGeocode: true });
    if (state.draft !== draft) return;
    await parkPhotoForLater({
      photoDataUrl,
      aiBase64,
      mimeType,
      locInfo: offlineLoc,
    });
    return;
  }

  // 4. Online režim -> odošli fotku na Gemini API; pri výpadku siete automaticky zaparkuj na Parkovisko
  draft.mode = 'pending';
  const [locInfo, aiResult] = await Promise.all([
    resolvePhotoLocation(fileOrBlob),
    analyzeMachineWithGemini(
      aiBase64,
      mimeType,
      auth.currentUser || state.currentUser
    ),
  ]);
  applyQuotaFromAiResult(aiResult);

  if (state.draft !== draft) return;

  if (aiResult.isNetworkError) {
    state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : false;
    await parkPhotoForLater({
      photoDataUrl,
      aiBase64,
      mimeType,
      locInfo,
      toastMessage: 'Stratil sa signál — stroj zaparkoval na Parkovisku! 🅿️',
    });
    return;
  }

  Object.assign(draft, locInfo, aiResult, { analyzing: false });
  await applyIdentificationOutcome(draft, aiResult);
}

async function bootstrap() {
  applyTheme(state.theme);
  state.isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

  window.addEventListener('online', () => {
    state.isOnline = true;
    render();
    if (state.parkedPhotos.length > 0) {
      showToast(
        `Si opäť online! Na Parkovisku čaká ${formatParkedCountLabel(
          state.parkedPhotos.length
        )}.`
      );
    }
  });

  window.addEventListener('offline', () => {
    state.isOnline = false;
    render();
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (state.authBusy) {
      state.authBusy = false;
      state.authError =
        event?.reason?.message || 'Nastala neočakávaná chyba pri prihlasovaní.';
      render();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state.cameraModalOpen) {
      closeCameraExperience();
      return;
    }
    if (document.visibilityState === 'visible' && state.authBusy) {
      setTimeout(() => {
        if (state.authBusy && auth.currentUser) {
          state.authBusy = false;
          render();
        }
      }, 1500);
    }
  });

  try {
    const [loadedMachines, loadedParked] = await Promise.all([
      initAndLoadMachines(),
      loadParkedPhotosFromDB(),
    ]);
    state.machines = loadedMachines;
    state.parkedPhotos = loadedParked;
  } catch {
    state.machines = [];
    state.parkedPhotos = [];
  }
  render();

  observeAuthState(
    (user) => {
      state.currentUser = user;
      if (user) {
        state.authBusy = false;
        state.authError = null;
        const cachedUidNick = readStoredNickname(user.uid);
        if (cachedUidNick) {
          state.userNickname = cachedUidNick;
        }
      } else {
        state.nicknameModalOpen = false;
        state.userNickname = readStoredNickname(null);
      }
      state.dailyQuota = user ? { uid: user.uid, ...getDailyQuotaSnapshot(user) } : null;
      render();

      if (user) {
        const uid = user.uid;
        const pendingNick = sanitizeNickname(
          state.pendingNickname || localStorage.getItem(PENDING_NICKNAME_STORAGE) || ''
        );

        loadUserProfile(uid)
          .then(async (profile) => {
            if ((auth.currentUser || state.currentUser)?.uid !== uid) return;

            if (pendingNick) {
              state.userNickname = pendingNick;
              writeStoredNickname(uid, pendingNick);
              writePendingNickname('');
              await saveUserNickname(uid, pendingNick);
              render();
              return;
            }

            const cloudNick = sanitizeNickname(profile?.nickname || '');
            if (cloudNick) {
              state.userNickname = cloudNick;
              writeStoredNickname(uid, cloudNick);
              render();
              return;
            }

            const localForUid = sanitizeNickname(
              localStorage.getItem(`${NICKNAME_STORAGE_PREFIX}${uid}`) || ''
            );
            if (localForUid) {
              state.userNickname = localForUid;
              await saveUserNickname(uid, localForUid);
              render();
              return;
            }

            const firstWord = String(user.displayName || '').trim().split(/\s+/)[0] || '';
            state.nicknameModalDraft = sanitizeNickname(firstWord);
            state.nicknameModalOpen = true;
            render();
          })
          .catch(() => {});

        if (
          state.screen === 'analysis' &&
          state.draft &&
          !state.draft.isEditingExisting &&
          !state.draft.analyzing &&
          state.draft.mode === 'missing-key' &&
          state.draft.aiBase64
        ) {
          retryDraftIdentification();
        }

        fetchServerDailyQuota(user)
          .then((q) => {
            if (q && (auth.currentUser || state.currentUser)?.uid === user.uid) {
              state.dailyQuota = { uid: user.uid, ...q };
              render();
            }
          })
          .catch(() => {});
      }

      syncUserGarage(user, {
        onMachines: (machines) => {
          state.machines = machines;
          render();
        },
        onSyncState: (info) => {
          state.syncInfo = info;
          render();
        },
      }).catch(() => {});
    },
    {
      onRedirectSuccess: () => {
        state.authBusy = false;
        state.authError = null;
        showToast('Prihlásený cez Google účet ✓');
        render();
      },
      onRedirectError: (redirectErrMsg) => {
        state.authBusy = false;
        state.authError = redirectErrMsg;
        state.settingsModalOpen = true;
        render();
      },
    }
  );

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    let swRefreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !swRefreshing) {
        swRefreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }

  // Potichu prednačítaj lokálny MediaPipe detektor na pozadí bez blokovania prvého vykreslenia
  warmupLocalDetector();
}

bootstrap();
