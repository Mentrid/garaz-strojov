import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CATEGORY_GROUPS,
  TOYS_GROUP,
  PARKING_GROUP,
  getGroupById,
  getSubcategoryMeta,
  normalizeTaxonomyPair,
  normalizeMachineRecord,
  getMachineEntries,
  findMatchingExistingMachine,
  buildMergedMachineRecord,
  removeEntryFromMachine,
  normalizeMachineStats,
  normalizeAiDiagnostics,
  normalizeLegoMetadata,
  getIdentificationMatchStatus,
  isYellowParkedMachine,
  partitionGarageMachines,
  normalizeCaptureSource,
} from './categories.js';
import { getCategoryVisual } from './icons.js';
import {
  initAndLoadMachines,
  saveMachineToDB,
  updateMachineMetadata,
  replaceMachinePhotoInDB,
  deleteMachineFromDB,
  deleteMachineEntryFromDB,
  clearAllMachinesFromDB,
  flushPendingDeletes,
  isCloudSyncActive,
  clearLocalSessionCacheOnLogout,
  syncUserGarage,
  loadUserProfile,
  saveUserNickname,
  saveUserFullAlbumUnlocked,
  loadParkedPhotosFromDB,
  saveParkedPhotoToDB,
  deleteParkedPhotoFromDB,
  isNeverIdentifiedMachine,
  createDefaultProgressionState,
  normalizeProgressionState,
  readLocalProgressionState,
  loadProgressionStateFromDB,
  saveProgressionStateToDB,
  subscribeProgressionState,
} from './db.js';
import {
  useAutoIdentifyParking,
  canAutoIdentifyOnWifi,
} from './hooks/useAutoIdentifyParking.js';
import {
  analyzeMachineWithGemini,
  getGeminiApiKey,
  getDailyQuotaSnapshot,
  fetchServerDailyQuota,
} from './gemini.js';
import { checkImageQuality } from './image-quality.js';
import {
  compressImageFile,
  prepareMachineImagePair,
  prepareDualPhotoAiPayloads,
  imageUrlToAiBase64,
  resolvePhotoLocation,
  reverseGeocodeSlovak,
} from './exif-gps.js';
import { auth } from './firebase.js';
import {
  observeAuthState,
  signInWithGoogle,
  signOutFromGoogle,
  isMobileDevice,
} from './auth.js';
import {
  NICKNAME_STORAGE_PREFIX,
  PENDING_NICKNAME_STORAGE,
  triggerHaptic,
  isOnWifi,
  isToyRecord,
  sanitizeNickname,
  readStoredNickname,
  writeStoredNickname,
  writePendingNickname,
  formatParkedCountLabel,
  savePhotoToDeviceGallery,
  captureFullResCameraBlob,
} from './utils/garageHelpers.js';
import {
  computeDHashFromDataUrl,
  hammingDistance,
  findDuplicateMachineByHash,
  DUPLICATE_DHASH_THRESHOLD,
} from './utils/imageHash.js';
import {
  isTestFileUploadFeatureAvailable,
  readAllowFileUploadPreference,
  writeAllowFileUploadPreference,
  isCardsStudioAvailable,
  hasStoredFullAlbumUnlocked,
  readFullAlbumUnlocked,
  writeFullAlbumUnlocked,
} from './utils/featureFlags.js';

import Header from './components/Header.jsx';
import HomeGrid from './components/HomeGrid.jsx';
import SubcategoriesView from './components/SubcategoriesView.jsx';
import MachineGrid from './components/MachineGrid.jsx';
import ParkingView from './components/ParkingView.jsx';
import CardsView from './components/CardsView.jsx';
import {
  ALL_CARDS,
  autoPairFreeMachines,
  dissolveCrew,
  assignOrMoveMachineToCard,
  summarizeAllCardsForGarage,
} from './cards.js';
import MachineDetailModal, {
  PhotoLightboxModal,
} from './components/MachineDetailModal.jsx';
import AnalyzeModal from './components/AnalyzeModal.jsx';
import LiveCameraModal from './components/LiveCameraModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import NicknameModal from './components/NicknameModal.jsx';
import SplashScreen from './components/SplashScreen.jsx';
import SvgIcon from './components/SvgIcon.jsx';

const MapModal = lazy(() => import('./components/MapModal.jsx'));
const CardsStudioView = lazy(() => import('./components/CardsStudioView.jsx'));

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

export default function App() {
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem('splashShown') !== '1';
    } catch {
      return true;
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('garaz_theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [screen, setScreen] = useState('home'); // 'home' | 'group' | 'subcategory' | 'toys' | 'parking' | 'detail' | 'analysis'
  const [activeGroup, setActiveGroup] = useState('');
  const [activeSubcategory, setActiveSubcategory] = useState('');
  const [activeMachineId, setActiveMachineId] = useState(null);

  const [machines, setMachines] = useState([]);
  const [parkedPhotos, setParkedPhotos] = useState([]);
  const [progressionState, setProgressionState] = useState(() =>
    readLocalProgressionState(null)
  );
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [wifiStatus, setWifiStatus] = useState(() => isOnWifi());
  const [parkingBatchRunning, setParkingBatchRunning] = useState(false);
  const [parkingBatchProgress, setParkingBatchProgress] = useState(null);
  const [parkingActiveId, setParkingActiveId] = useState(null);

  const [draft, setDraft] = useState(null);
  const [reidentifyingMachineId, setReidentifyingMachineId] = useState(null);
  const [mapModalMachine, setMapModalMachine] = useState(null);
  const [lightboxMachine, setLightboxMachine] = useState(null);
  const [lightboxInitialIndex, setLightboxInitialIndex] = useState(0);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [syncInfo, setSyncInfo] = useState({ state: 'local', message: '' });
  const [dailyQuota, setDailyQuota] = useState(null);

  const [userNickname, setUserNickname] = useState(() => readStoredNickname(null));
  const [pendingNickname, setPendingNickname] = useState(() => {
    try {
      return sanitizeNickname(localStorage.getItem(PENDING_NICKNAME_STORAGE) || '');
    } catch {
      return '';
    }
  });
  const [nicknameModalOpen, setNicknameModalOpen] = useState(false);
  const [nicknameModalInitial, setNicknameModalInitial] = useState('');

  // Live in-app camera state (desktop webcam; mobile uses native capture="environment")
  const testFileUploadFeatureEnabled = isTestFileUploadFeatureAvailable();
  const [allowFileUpload, setAllowFileUpload] = useState(() =>
    readAllowFileUploadPreference()
  );
  const [fullAlbumUnlocked, setFullAlbumUnlocked] = useState(() =>
    readFullAlbumUnlocked()
  );
  const [captureSourceModalOpen, setCaptureSourceModalOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [cameraFacingMode, setCameraFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [cameraInitializing, setCameraInitializing] = useState(false);
  const [cameraCapturing, setCameraCapturing] = useState(false);
  const [cameraHasMultiple, setCameraHasMultiple] = useState(false);

  const [toastMessage, setToastMessage] = useState('');

  // Refs for fresh state access inside async operations and event listeners
  const machinesRef = useRef(machines);
  const draftRef = useRef(draft);
  const screenRef = useRef(screen);
  const currentUserRef = useRef(currentUser);
  const parkedPhotosRef = useRef(parkedPhotos);
  const isOnlineRef = useRef(isOnline);
  const authBusyRef = useRef(authBusy);
  const pendingNicknameRef = useRef(pendingNickname);
  const settingsModalOpenRef = useRef(settingsModalOpen);
  const allowFileUploadRef = useRef(allowFileUpload);
  const cameraModalOpenRef = useRef(cameraModalOpen);
  const cameraCaptureTargetRef = useRef('primary');
  const cameraFacingModeRef = useRef(cameraFacingMode);
  const cameraCapturingRef = useRef(cameraCapturing);
  const activeCameraStreamRef = useRef(null);
  const toastTimerRef = useRef(null);
  const parkingBatchRunningRef = useRef(parkingBatchRunning);
  const parkingActiveIdRef = useRef(parkingActiveId);
  const autoIdentifyingRef = useRef(false);
  const hasSyncedOrMutatedRef = useRef(false);

  useEffect(() => {
    machinesRef.current = machines;
  }, [machines]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  useEffect(() => {
    parkedPhotosRef.current = parkedPhotos;
  }, [parkedPhotos]);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);
  useEffect(() => {
    authBusyRef.current = authBusy;
  }, [authBusy]);
  useEffect(() => {
    pendingNicknameRef.current = pendingNickname;
  }, [pendingNickname]);
  useEffect(() => {
    settingsModalOpenRef.current = settingsModalOpen;
  }, [settingsModalOpen]);
  useEffect(() => {
    allowFileUploadRef.current = allowFileUpload;
    const galleryInput = document.getElementById('gallery-upload-input');
    if (galleryInput) {
      galleryInput.disabled = !allowFileUpload;
    }
  }, [allowFileUpload]);
  useEffect(() => {
    cameraModalOpenRef.current = cameraModalOpen;
  }, [cameraModalOpen]);
  useEffect(() => {
    cameraFacingModeRef.current = cameraFacingMode;
  }, [cameraFacingMode]);
  useEffect(() => {
    cameraCapturingRef.current = cameraCapturing;
  }, [cameraCapturing]);
  useEffect(() => {
    parkingBatchRunningRef.current = parkingBatchRunning;
  }, [parkingBatchRunning]);
  useEffect(() => {
    parkingActiveIdRef.current = parkingActiveId;
  }, [parkingActiveId]);

  const showToast = useCallback((msg) => {
    if (!msg) return;
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 3200);
  }, []);

  // Apply theme to <html> and meta theme-color
  useEffect(() => {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    try {
      localStorage.setItem('garaz_theme', resolved);
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        resolved === 'light' ? '#F5F7FA' : '#14171C'
      );
    }
  }, [theme]);

  const applyQuotaFromAiResult = useCallback((aiResult) => {
    const activeUser = auth.currentUser || currentUserRef.current;
    if (
      aiResult &&
      (typeof aiResult.remaining === 'number' || aiResult.unlimited)
    ) {
      setDailyQuota({
        uid: activeUser?.uid || null,
        remaining: aiResult.remaining,
        limit: aiResult.limit || 10,
        unlimited: Boolean(aiResult.unlimited),
      });
    }
  }, []);

  const removeParkedPhotoById = useCallback(async (id) => {
    if (!id) return;
    try {
      await deleteParkedPhotoFromDB(id);
    } catch (err) {
      console.warn('[parking] Nepodarilo sa vymazať fotku z IndexedDB:', err);
    }
    setParkedPhotos((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const updateParkedItemInStateAndDB = useCallback(async (updatedItem) => {
    try {
      await saveParkedPhotoToDB(updatedItem);
    } catch (err) {
      console.warn(
        '[parking] Nepodarilo sa aktualizovať záznam na Parkovisku:',
        err
      );
    }
    setParkedPhotos((prev) =>
      prev.map((p) => (p.id === updatedItem.id ? updatedItem : p))
    );
  }, []);

  const parkPhotoForLater = useCallback(
    async ({
      photoDataUrl,
      aiBase64,
      mimeType,
      cropImageBase64 = null,
      cropMimeType = null,
      locInfo,
      captureSource = 'camera',
      originalFile = null,
      originalFileSize = null,
      toastMessage: parkToast = 'Bez internetu — stroj zaparkoval na Parkovisku! 🅿️',
    }) => {
      const normalizedSource = normalizeCaptureSource(captureSource) || 'camera';
      const resolvedOrigBlob =
        originalFile && typeof Blob !== 'undefined' && originalFile instanceof Blob
          ? originalFile
          : null;
      const resolvedOrigSize =
        Number(originalFileSize) || Number(resolvedOrigBlob?.size) || null;
      const parkedItem = {
        id: `park-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        photoDataUrl,
        aiBase64,
        mimeType: mimeType || 'image/jpeg',
        ...(cropImageBase64
          ? { cropImageBase64, cropMimeType: cropMimeType || 'image/jpeg' }
          : {}),
        captureSource: normalizedSource,
        ...(resolvedOrigBlob ? { originalBlob: resolvedOrigBlob } : {}),
        ...(resolvedOrigSize ? { originalFileSize: resolvedOrigSize } : {}),
        createdAt: Date.now(),
        lat: locInfo?.lat ?? 49.0558,
        lng: locInfo?.lng ?? 20.2986,
        location: locInfo?.location || 'Poprad',
        gpsSource: locInfo?.gpsSource || 'GPS',
        needsReverseGeocode: Boolean(locInfo?.needsReverseGeocode),
        status: 'pending',
        aiAttempted: false,
        aiStatus: 'pending',
        errorMessage: '',
        rejectReason: '',
        pendingConfirmDraft: null,
      };

      try {
        await saveParkedPhotoToDB(parkedItem);
      } catch (err) {
        console.warn('[parking] Nepodarilo sa uložiť fotku na Parkovisko:', err);
      }

      setParkedPhotos((prev) => [
        parkedItem,
        ...prev.filter((p) => p.id !== parkedItem.id),
      ]);
      setDraft(null);
      draftRef.current = null;
      setActiveGroup(PARKING_GROUP.id);
      setActiveSubcategory('');
      setScreen('parking');
      showToast(parkToast);
      return parkedItem;
    },
    [showToast]
  );

  const handleParkDraftWithoutAi = useCallback(
    async (targetDraft) => {
      const source = targetDraft || draftRef.current;
      if (!source || !source.photoDataUrl) return null;
      const onlineNow =
        typeof navigator !== 'undefined' ? navigator.onLine !== false : isOnlineRef.current;
      return parkPhotoForLater({
        photoDataUrl: source.photoDataUrl,
        aiBase64: source.aiBase64,
        mimeType: source.mimeType || 'image/jpeg',
        cropImageBase64: source.cropImageBase64 || null,
        cropMimeType: source.cropMimeType || null,
        captureSource: source.captureSource || 'camera',
        originalFile: source.originalFile || null,
        originalFileSize:
          source.originalFileSize || source.originalFile?.size || null,
        locInfo: {
          lat: source.lat,
          lng: source.lng,
          location: source.location,
          gpsSource: source.gpsSource,
          needsReverseGeocode: Boolean(source.needsReverseGeocode),
        },
        toastMessage: onlineNow
          ? 'Fotka odložená na Parkovisko (bez AI)! 🅿️'
          : 'Bez internetu — stroj zaparkoval na Parkovisku! 🅿️',
      });
    },
    [parkPhotoForLater]
  );

  const persistDraftMachineAndOpenDetail = useCallback(
    async (
      targetDraft,
      {
        silentNavigation = false,
        imageDataUrl = '',
        thumbDataUrl = '',
        imageHash = '',
        originalFile = null,
        originalFileSize = null,
        captureSource = null,
        secondaryImageDataUrl = '',
        secondaryThumbDataUrl = '',
        secondaryImageHash = '',
        secondaryOriginalFile = null,
        secondaryOriginalFileSize = null,
        secondaryCaptureSource = null,
      } = {}
    ) => {
      if (!targetDraft) return null;
      const isValidMachineResult =
        targetDraft.mode === 'gemini' &&
        targetDraft.status !== 'not_a_machine' &&
        targetDraft.status !== 'screen_or_picture' &&
        targetDraft.status !== 'blurry' &&
        targetDraft.isMachine !== false;

      if (!targetDraft.isEditingExisting && !isValidMachineResult) {
        if (!silentNavigation) {
          setDraft(null);
          draftRef.current = null;
          setScreen(targetDraft.parkingId ? 'parking' : 'home');
        }
        return null;
      }

      if (!silentNavigation) {
        triggerHaptic(30);
      }

      const preparedMedia = await prepareMachineImagePair(
        imageDataUrl || targetDraft.photoDataUrl || '',
        thumbDataUrl || targetDraft.thumbDataUrl || ''
      );
      const resolvedImageUrl =
        preparedMedia.imageDataUrl || targetDraft.photoDataUrl || '';
      const resolvedThumbUrl =
        preparedMedia.thumbDataUrl || targetDraft.thumbDataUrl || '';
      const resolvedImageHash =
        imageHash ||
        targetDraft.imageHash ||
        (await computeDHashFromDataUrl(resolvedImageUrl)) ||
        '';

      // Priprav 2. fotografiu (iný uhol / detail), iba ak je k dispozícii a prešla AI aj lokálnou kontrolou
      const canAttachSecondary = Boolean(
        (secondaryImageDataUrl || targetDraft.secondaryPhotoDataUrl) &&
          targetDraft.bothPhotosValidMachine !== false &&
          !targetDraft.isEditingExisting
      );
      let resolvedSecondaryImageUrl = '';
      let resolvedSecondaryThumbUrl = '';
      let resolvedSecondaryImageHash = '';
      if (canAttachSecondary) {
        const preparedSec = await prepareMachineImagePair(
          secondaryImageDataUrl || targetDraft.secondaryPhotoDataUrl || '',
          secondaryThumbDataUrl || targetDraft.secondaryThumbDataUrl || ''
        );
        resolvedSecondaryImageUrl =
          preparedSec.imageDataUrl ||
          secondaryImageDataUrl ||
          targetDraft.secondaryPhotoDataUrl ||
          '';
        resolvedSecondaryThumbUrl =
          preparedSec.thumbDataUrl ||
          secondaryThumbDataUrl ||
          targetDraft.secondaryThumbDataUrl ||
          '';
        resolvedSecondaryImageHash =
          secondaryImageHash ||
          targetDraft.secondaryImageHash ||
          (resolvedSecondaryImageUrl
            ? await computeDHashFromDataUrl(resolvedSecondaryImageUrl)
            : '') ||
          '';
      }

      const isToy = isToyRecord(targetDraft);
      const recordId =
        targetDraft.existingId ||
        `machine-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const cleanOriginalName = isToy
        ? String(targetDraft.originalMachineName || '').trim()
        : '';
      const isReplica = Boolean(
        isToy && (targetDraft.isExactReplica || cleanOriginalName)
      );
      const cleanToyManufacturer = isToy
        ? String(targetDraft.toyManufacturer || '').trim()
        : '';
      const cleanToyDimensions = isToy
        ? String(targetDraft.toyDimensions || '').trim()
        : '';
      const cleanShortDesc = (
        targetDraft.shortDescription ||
        (isToy
          ? 'Hračkársky pracovný stroj z mojej zbierky.'
          : 'Pracovný stroj zo stavby.')
      ).trim();
      const cleanDetailedDesc = isToy
        ? isReplica
          ? String(targetDraft.detailedDescription || '').trim()
          : ''
        : (
            targetDraft.detailedDescription ||
            targetDraft.shortDescription ||
            'Pracovný stroj zo stavby.'
          ).trim();

      const resolvedTaxonomy = normalizeTaxonomyPair(
        targetDraft.group,
        targetDraft.category,
        `${targetDraft.exactName || ''} ${cleanOriginalName} ${cleanShortDesc}`
      );
      const subMeta = getSubcategoryMeta(resolvedTaxonomy.category);

      const cleanStats = isToy
        ? []
        : normalizeMachineStats(targetDraft.stats, {
            isToy: false,
            category: resolvedTaxonomy.category,
          });
      const cleanAiDiagnostics = normalizeAiDiagnostics(targetDraft);

      const cleanLego = normalizeLegoMetadata(
        {
          ...targetDraft,
          toyManufacturer: cleanToyManufacturer,
        },
        { isToyOrModel: isToy }
      );

      const resolvedOriginalFile = originalFile || targetDraft.originalFile || null;
      const resolvedOriginalSize =
        Number(originalFileSize) ||
        Number(targetDraft.originalFileSize) ||
        Number(resolvedOriginalFile?.size) ||
        null;
      const resolvedCaptureSource =
        normalizeCaptureSource(captureSource || targetDraft.captureSource) || null;

      const resolvedSecondaryOriginalFile = canAttachSecondary
        ? secondaryOriginalFile || targetDraft.secondaryOriginalFile || null
        : null;
      const resolvedSecondaryOriginalSize = canAttachSecondary
        ? Number(secondaryOriginalFileSize) ||
          Number(targetDraft.secondaryOriginalFileSize) ||
          Number(resolvedSecondaryOriginalFile?.size) ||
          null
        : null;
      const resolvedSecondaryCaptureSource = canAttachSecondary
        ? normalizeCaptureSource(
            secondaryCaptureSource ||
              targetDraft.secondaryCaptureSource ||
              resolvedCaptureSource
          ) || null
        : null;

      const createdAtTs = targetDraft.createdAt || Date.now();
      const locStr = isToy ? '' : (targetDraft.location || 'Poprad').trim();
      const latVal = isToy ? null : targetDraft.lat ?? 49.0558;
      const lngVal = isToy ? null : targetDraft.lng ?? 20.2986;
      const gpsSrcVal = isToy ? '' : targetDraft.gpsSource || 'GPS';

      const dualEntries =
        canAttachSecondary && resolvedSecondaryImageUrl
          ? [
              {
                id: `entry-${recordId}-1`,
                photo: resolvedImageUrl,
                imageUrl: resolvedImageUrl,
                ...(resolvedThumbUrl ? { thumbUrl: resolvedThumbUrl } : {}),
                ...(resolvedImageHash ? { imageHash: resolvedImageHash } : {}),
                ...(targetDraft.originalPhotoUrl
                  ? { originalPhotoUrl: targetDraft.originalPhotoUrl }
                  : {}),
                ...(targetDraft.originalStoragePath
                  ? { originalStoragePath: targetDraft.originalStoragePath }
                  : {}),
                ...(resolvedOriginalSize
                  ? { originalFileSize: resolvedOriginalSize }
                  : {}),
                ...(resolvedCaptureSource
                  ? { captureSource: resolvedCaptureSource }
                  : {}),
                location: locStr,
                lat: latVal,
                lng: lngVal,
                gpsSource: gpsSrcVal,
                createdAt: createdAtTs,
                ...(cleanAiDiagnostics ? { aiDiagnostics: cleanAiDiagnostics } : {}),
              },
              {
                id: `entry-${recordId}-2`,
                photo: resolvedSecondaryImageUrl,
                imageUrl: resolvedSecondaryImageUrl,
                ...(resolvedSecondaryThumbUrl
                  ? { thumbUrl: resolvedSecondaryThumbUrl }
                  : {}),
                ...(resolvedSecondaryImageHash
                  ? { imageHash: resolvedSecondaryImageHash }
                  : {}),
                ...(resolvedSecondaryOriginalSize
                  ? { originalFileSize: resolvedSecondaryOriginalSize }
                  : {}),
                ...(resolvedSecondaryCaptureSource
                  ? { captureSource: resolvedSecondaryCaptureSource }
                  : {}),
                location: locStr,
                lat: latVal,
                lng: lngVal,
                gpsSource: gpsSrcVal,
                createdAt: createdAtTs + 1,
                ...(cleanAiDiagnostics ? { aiDiagnostics: cleanAiDiagnostics } : {}),
              },
            ]
          : null;

      const isCandidateConfirmedSave = Boolean(
        targetDraft.manuallyVerified === true
      );
      const isManualEditSave = Boolean(
        targetDraft.isEditingExisting && !targetDraft.isReidentifying
      );
      const isReidentifySave = Boolean(
        targetDraft.isEditingExisting && targetDraft.isReidentifying
      );

      let finalRecord = normalizeMachineRecord({
        id: recordId,
        ...(targetDraft.brand
          ? { brand: String(targetDraft.brand).trim() }
          : {}),
        ...(targetDraft.model
          ? { model: String(targetDraft.model).trim() }
          : {}),
        exactName: (
          targetDraft.exactName ||
          cleanOriginalName ||
          (isToy ? 'Hračkársky stroj' : 'Pracovný stroj')
        ).trim(),
        group: resolvedTaxonomy.group,
        category: resolvedTaxonomy.category,
        subcategoryIcon: resolvedTaxonomy.subcategoryIcon,
        categoryEmoji: isToy
          ? '🧸'
          : (targetDraft.categoryEmoji || '').trim() || subMeta.emoji || '🚜',
        isToyOrModel: isToy,
        isExactReplica: isReplica,
        originalMachineName: cleanOriginalName,
        toyManufacturer: cleanToyManufacturer,
        toyDimensions: cleanToyDimensions,
        legoSeries: cleanLego.legoSeries,
        legoSetNumber: cleanLego.legoSetNumber,
        legoReleaseYear: cleanLego.legoReleaseYear,
        legoInfo: cleanLego.legoInfo,
        colorName: (targetDraft.colorName || 'Stavebná žltá').trim(),
        colorHex: targetDraft.colorHex || '#FFB800',
        shortDescription: cleanShortDesc,
        detailedDescription: cleanDetailedDesc,
        chassis: isToy
          ? ''
          : (targetDraft.chassis || 'Stavebný podvozok').trim(),
        weight: isToy ? '' : (targetDraft.weight || 'Neuvedená').trim(),
        capacityOrReach: isToy
          ? ''
          : (targetDraft.capacityOrReach || 'Štandardný výkon').trim(),
        ...(cleanStats.length > 0 ? { stats: cleanStats } : {}),
        ...(cleanAiDiagnostics ? { aiDiagnostics: cleanAiDiagnostics } : {}),
        ...(isManualEditSave || isCandidateConfirmedSave
          ? { manuallyVerified: true }
          : {}),
        ...(!isManualEditSave &&
        !isCandidateConfirmedSave &&
        Array.isArray(targetDraft.candidateModels) &&
        targetDraft.candidateModels.length >= 2
          ? { candidateModels: targetDraft.candidateModels }
          : {}),
        location: locStr,
        lat: latVal,
        lng: lngVal,
        gpsSource: gpsSrcVal,
        photo: resolvedImageUrl,
        imageUrl: resolvedImageUrl,
        ...(resolvedThumbUrl ? { thumbUrl: resolvedThumbUrl } : {}),
        ...(resolvedImageHash ? { imageHash: resolvedImageHash } : {}),
        ...(targetDraft.originalPhotoUrl
          ? { originalPhotoUrl: targetDraft.originalPhotoUrl }
          : {}),
        ...(targetDraft.originalStoragePath
          ? { originalStoragePath: targetDraft.originalStoragePath }
          : {}),
        ...(resolvedOriginalSize ? { originalFileSize: resolvedOriginalSize } : {}),
        ...(resolvedCaptureSource ? { captureSource: resolvedCaptureSource } : {}),
        ...(canAttachSecondary && resolvedSecondaryImageUrl
          ? {
              secondaryPhotoUrl: resolvedSecondaryImageUrl,
              ...(resolvedSecondaryThumbUrl
                ? { secondaryThumbUrl: resolvedSecondaryThumbUrl }
                : {}),
              ...(resolvedSecondaryImageHash
                ? { secondaryImageHash: resolvedSecondaryImageHash }
                : {}),
              ...(resolvedSecondaryOriginalSize
                ? { secondaryOriginalFileSize: resolvedSecondaryOriginalSize }
                : {}),
              entries: dualEntries,
            }
          : {}),
        createdAt: createdAtTs,
      });

      let mergedIntoExisting = false;
      let wasExistingYellow = false;
      if (targetDraft.isEditingExisting) {
        const existingEdited = machinesRef.current.find(
          (item) => item.id === recordId
        );
        if (existingEdited) {
          wasExistingYellow = isYellowParkedMachine(existingEdited);
          const existingEntries = getMachineEntries(existingEdited);
          const editIdx = Math.max(
            0,
            Math.min(
              Number(targetDraft.editingEntryIndex) || 0,
              Math.max(0, existingEntries.length - 1)
            )
          );
          const dualSecondaryIdx =
            isReidentifySave &&
            targetDraft.reidentifyUsedDualPhotos &&
            typeof targetDraft.reidentifySecondaryIndex === 'number'
              ? targetDraft.reidentifySecondaryIndex
              : -1;
          const updatedEntries = existingEntries.map((entry, idx) => {
            if (idx !== editIdx) {
              const isJointReidentified = idx === dualSecondaryIdx;
              const nextOtherDiag = isJointReidentified
                ? cleanAiDiagnostics || undefined
                : entry.aiDiagnostics;
              const nextOther = {
                ...entry,
                location: isToy ? '' : entry.location,
                lat: isToy ? null : entry.lat,
                lng: isToy ? null : entry.lng,
                gpsSource: isToy ? '' : entry.gpsSource,
                ...(nextOtherDiag ? { aiDiagnostics: nextOtherDiag } : {}),
                ...(isManualEditSave || isCandidateConfirmedSave
                  ? { manuallyVerified: true }
                  : isJointReidentified
                  ? { manuallyVerified: false }
                  : {}),
              };
              if (!nextOtherDiag) {
                delete nextOther.aiDiagnostics;
              }
              return nextOther;
            }
            const nextEntryDiag = isReidentifySave
              ? cleanAiDiagnostics || undefined
              : cleanAiDiagnostics || entry.aiDiagnostics || undefined;
            const nextEntry = {
              ...entry,
              photo: resolvedImageUrl || entry.photo,
              imageUrl: resolvedImageUrl || entry.imageUrl || entry.photo,
              ...(resolvedThumbUrl || entry.thumbUrl
                ? { thumbUrl: resolvedThumbUrl || entry.thumbUrl }
                : {}),
              ...(resolvedImageHash || entry.imageHash
                ? { imageHash: resolvedImageHash || entry.imageHash }
                : {}),
              location: isToy ? '' : finalRecord.location,
              lat: isToy ? null : finalRecord.lat,
              lng: isToy ? null : finalRecord.lng,
              gpsSource: isToy ? '' : finalRecord.gpsSource,
              ...(nextEntryDiag ? { aiDiagnostics: nextEntryDiag } : {}),
              manuallyVerified: isManualEditSave ? true : false,
            };
            if (isCandidateConfirmedSave) {
              nextEntry.manuallyVerified = true;
            }
            if (!nextEntryDiag) {
              delete nextEntry.aiDiagnostics;
            }
            return nextEntry;
          });
          const cover = updatedEntries[0];
          const coverImageUrl =
            cover?.imageUrl || cover?.photo || finalRecord.imageUrl || finalRecord.photo;
          finalRecord = normalizeMachineRecord({
            ...finalRecord,
            photo: coverImageUrl,
            imageUrl: coverImageUrl,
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
            ...(cover?.captureSource
              ? { captureSource: cover.captureSource }
              : {}),
            ...(cover?.imageHash ? { imageHash: cover.imageHash } : {}),
            location: isToy ? '' : cover?.location || finalRecord.location,
            lat: isToy ? null : cover?.lat ?? finalRecord.lat,
            lng: isToy ? null : cover?.lng ?? finalRecord.lng,
            gpsSource: isToy ? '' : cover?.gpsSource || finalRecord.gpsSource,
            createdAt: cover?.createdAt || finalRecord.createdAt,
            aiDiagnostics: cover?.aiDiagnostics || undefined,
            manuallyVerified: Boolean(
              isManualEditSave || isCandidateConfirmedSave || cover?.manuallyVerified
            ),
            entries: updatedEntries,
          });
        }
      } else {
        const existingMatch = findMatchingExistingMachine(
          machinesRef.current,
          finalRecord
        );
        if (existingMatch) {
          let merged = buildMergedMachineRecord(existingMatch, finalRecord);
          if (canAttachSecondary && resolvedSecondaryImageUrl && dualEntries?.[1]) {
            const mergedEntries = getMachineEntries(merged);
            const [firstEntry, ...restEntries] = mergedEntries;
            const secondEntry = {
              ...dualEntries[1],
              id: `entry-${merged.id}-${Date.now()}-2`,
            };
            merged = normalizeMachineRecord({
              ...merged,
              secondaryPhotoUrl: resolvedSecondaryImageUrl,
              ...(resolvedSecondaryThumbUrl
                ? { secondaryThumbUrl: resolvedSecondaryThumbUrl }
                : {}),
              ...(resolvedSecondaryImageHash
                ? { secondaryImageHash: resolvedSecondaryImageHash }
                : {}),
              ...(resolvedSecondaryOriginalSize
                ? { secondaryOriginalFileSize: resolvedSecondaryOriginalSize }
                : {}),
              entries: firstEntry ? [firstEntry, secondEntry, ...restEntries] : [secondEntry],
            });
          }
          finalRecord = merged;
          mergedIntoExisting = true;
        }
      }

      const finalOriginalSize =
        resolvedOriginalSize || finalRecord.originalFileSize || null;
      const finalCaptureSource =
        resolvedCaptureSource || finalRecord.captureSource || null;

      const activeUser = auth.currentUser || currentUserRef.current;
      let savedRecord = finalRecord;
      try {
        savedRecord = await saveMachineToDB(
          finalRecord,
          activeUser?.uid || null,
          {
            imageDataUrl: finalRecord.imageUrl || resolvedImageUrl,
            thumbDataUrl: finalRecord.thumbUrl || resolvedThumbUrl,
            imageHash: finalRecord.imageHash || resolvedImageHash,
            originalFile: resolvedOriginalFile,
            originalFileSize: finalOriginalSize,
            captureSource: finalCaptureSource,
            ...(canAttachSecondary && resolvedSecondaryImageUrl
              ? {
                  secondaryImageDataUrl: resolvedSecondaryImageUrl,
                  secondaryThumbDataUrl: resolvedSecondaryThumbUrl,
                  secondaryImageHash: resolvedSecondaryImageHash,
                  secondaryOriginalFile: resolvedSecondaryOriginalFile,
                  secondaryOriginalFileSize: resolvedSecondaryOriginalSize,
                  secondaryCaptureSource: resolvedSecondaryCaptureSource,
                }
              : {}),
          }
        );
      } catch (err) {
        setSyncInfo({
          state: 'error',
          message:
            err?.message ||
            'Záznam uložený lokálne (synchronizácia s cloudom zlyhala).',
        });
      }

      const nextMachines = (() => {
        const prev = machinesRef.current;
        const idx = prev.findIndex((item) => item.id === savedRecord.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = savedRecord;
          return next;
        }
        return [savedRecord, ...prev];
      })();
      hasSyncedOrMutatedRef.current = true;
      machinesRef.current = nextMachines;
      setMachines(nextMachines);

      if (targetDraft.parkingId) {
        await removeParkedPhotoById(targetDraft.parkingId);
      }

      if (silentNavigation) {
        return savedRecord;
      }

      const savedIsYellow = isYellowParkedMachine(savedRecord);
      if (savedIsYellow) {
        setActiveGroup(PARKING_GROUP.id);
        setActiveSubcategory('');
      } else if (isToy) {
        setActiveGroup(TOYS_GROUP.id);
        setActiveSubcategory('');
      } else {
        setActiveGroup(savedRecord.group);
        setActiveSubcategory(savedRecord.category);
      }
      setActiveMachineId(savedRecord.id);
      setDraft(null);
      draftRef.current = null;
      setScreen('detail');
      const totalPhotos = getMachineEntries(savedRecord).length;
      showToast(
        savedIsYellow
          ? isReidentifySave
            ? 'Stroj zostáva na Parkovisku (neistá zhoda) 🅿️'
            : 'Uložené na Parkovisko (neistá zhoda) 🅿️'
          : isReidentifySave
          ? wasExistingYellow
            ? isToy
              ? 'Hračka bola overená a presunutá do Hračiek! 🧸'
              : `Stroj bol znova identifikovaný a presunutý do ${savedRecord.category}! ⭐`
            : isToy
            ? 'Hračka bola znova identifikovaná ✓'
            : 'Stroj bol znova identifikovaný ✓'
          : isManualEditSave
          ? wasExistingYellow
            ? 'Údaje overené — stroj presunutý do Garáže! ⭐'
            : 'Údaje uložené a overené ✓'
          : mergedIntoExisting
          ? `Pridaná ${totalPhotos}. fotka k „${savedRecord.exactName}“! 📸`
          : targetDraft.parkingId
          ? isToy
            ? 'Preparkované do Hračiek! 🧸'
            : `Preparkované do ${savedRecord.category}! ⭐`
          : isToy
          ? activeUser
            ? 'Uložené do Hračiek! 🧸☁️'
            : 'Uložené do Hračiek! 🧸'
          : activeUser
          ? `Uložené do ${savedRecord.category}! ☁️⭐`
          : `Uložené do ${savedRecord.category}! ⭐`
      );
      return savedRecord;
    },
    [removeParkedPhotoById, showToast]
  );

  const handleReplaceDuplicatePhoto = useCallback(
    async (duplicateMatch, preparedMedia = {}) => {
      const targetMachine = duplicateMatch?.machine;
      if (!targetMachine) return null;

      const activeUser = auth.currentUser || currentUserRef.current;
      let savedRecord = targetMachine;
      try {
        savedRecord = await replaceMachinePhotoInDB(
          targetMachine,
          {
            entryIndex: duplicateMatch.entryIndex || 0,
            imageDataUrl: preparedMedia.imageDataUrl || '',
            thumbDataUrl: preparedMedia.thumbDataUrl || '',
            imageHash: preparedMedia.imageHash || '',
            originalFile:
              preparedMedia.originalFile || draftRef.current?.originalFile || null,
            originalFileSize:
              preparedMedia.originalFileSize ||
              draftRef.current?.originalFileSize ||
              null,
            captureSource:
              preparedMedia.captureSource ||
              draftRef.current?.captureSource ||
              null,
          },
          activeUser?.uid || null
        );
      } catch (err) {
        setSyncInfo({
          state: 'error',
          message:
            err?.message ||
            'Fotka bola nahradená lokálne (synchronizácia s cloudom zlyhala).',
        });
      }

      const nextMachines = machinesRef.current.map((item) =>
        item.id === savedRecord.id ? savedRecord : item
      );
      hasSyncedOrMutatedRef.current = true;
      machinesRef.current = nextMachines;
      setMachines(nextMachines);

      if (isToyRecord(savedRecord)) {
        setActiveGroup(TOYS_GROUP.id);
        setActiveSubcategory('');
      } else {
        setActiveGroup(savedRecord.group);
        setActiveSubcategory(savedRecord.category);
      }
      setActiveMachineId(savedRecord.id);
      setDraft(null);
      draftRef.current = null;
      setScreen('detail');
      showToast(
        `Fotka stroja „${savedRecord.exactName || savedRecord.name || 'stroj'}“ bola nahradená! 📸`
      );
      return savedRecord;
    },
    [showToast]
  );

  const applyIdentificationOutcome = useCallback(
    async (mergedDraft, aiResult, sessionToken) => {
      if (!mergedDraft || draftRef.current?._sessionToken !== sessionToken) {
        return;
      }

      if (aiResult.mode !== 'gemini') {
        const nextDraft = { ...mergedDraft, reviewMode: null };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        return;
      }

      const status =
        aiResult.status ||
        (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
      const confidence =
        typeof aiResult.confidence === 'number'
          ? aiResult.confidence
          : status === 'ok'
          ? 0.7
          : 0.2;

      const hasCandidateModels = Boolean(
        Array.isArray(aiResult?.candidateModels) &&
          aiResult.candidateModels.length >= 2
      );

      if (mergedDraft.isReidentifying) {
        if (status === 'ok') {
          const freshMatch = getIdentificationMatchStatus(mergedDraft);
          if (freshMatch.status === 'matched' && !hasCandidateModels) {
            await persistDraftMachineAndOpenDetail(mergedDraft);
            return;
          }
          const nextDraft = { ...mergedDraft, reviewMode: 'confirm' };
          draftRef.current = nextDraft;
          setDraft(nextDraft);
          return;
        }
        const nextDraft = {
          ...mergedDraft,
          reviewMode: 'retry',
          status: status === 'ok' ? 'blurry' : status,
        };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        return;
      }

      const typeConf =
        aiResult?.confidenceBreakdown?.typeConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
        null;
      const brandConf =
        aiResult?.confidenceBreakdown?.brandConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
        null;
      const freshMatch = getIdentificationMatchStatus(mergedDraft);
      const needsCategoryOrAngleConfirm = Boolean(
        (typeConf && typeConf !== 'high') ||
          brandConf === 'low' ||
          hasCandidateModels ||
          aiResult?.bothPhotosValidMachine === false ||
          freshMatch.color !== 'green' ||
          (Array.isArray(aiResult?.alternativeSubcategories) &&
            aiResult.alternativeSubcategories.length > 0)
      );

      if (status === 'ok' && confidence >= 0.85 && !needsCategoryOrAngleConfirm) {
        await persistDraftMachineAndOpenDetail(mergedDraft);
        return;
      }

      if (status === 'ok' && (confidence >= 0.45 || needsCategoryOrAngleConfirm)) {
        const nextDraft = { ...mergedDraft, reviewMode: 'confirm' };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        return;
      }

      const nextDraft = {
        ...mergedDraft,
        reviewMode: 'retry',
        status: status === 'ok' ? 'blurry' : status,
      };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
    },
    [persistDraftMachineAndOpenDetail]
  );

  const retryDraftIdentification = useCallback(async () => {
    const current = draftRef.current;
    if (!current || !current.aiBase64) return;
    const sessionToken = current._sessionToken || Date.now();

    const analyzingDraft = {
      ...current,
      _sessionToken: sessionToken,
      analyzing: true,
      reviewMode: null,
      errorMessage: '',
    };
    draftRef.current = analyzingDraft;
    setDraft(analyzingDraft);

    const retryOptions = analyzingDraft.secondaryAiBase64
      ? {
          primaryPhotoDataUrl: analyzingDraft.photoDataUrl,
          secondaryPhotoDataUrl: analyzingDraft.secondaryPhotoDataUrl || '',
          secondaryImageBase64: analyzingDraft.secondaryAiBase64,
          secondaryMimeType: analyzingDraft.secondaryMimeType || 'image/jpeg',
        }
      : analyzingDraft.cropImageBase64
      ? {
          cropImageBase64: analyzingDraft.cropImageBase64,
          cropMimeType: analyzingDraft.cropMimeType || 'image/jpeg',
        }
      : null;

    const aiResult = await analyzeMachineWithGemini(
      analyzingDraft.aiBase64,
      analyzingDraft.mimeType,
      auth.currentUser || currentUserRef.current,
      retryOptions
    );
    applyQuotaFromAiResult(aiResult);

    if (draftRef.current?._sessionToken !== sessionToken) return;

    if (aiResult.isNetworkError) {
      if (analyzingDraft.isReidentifying) {
        draftRef.current = null;
        setDraft(null);
        setScreen(analyzingDraft.fromParking ? 'parking' : 'detail');
        showToast('Stratil sa signál — pôvodná karta stroja ostala nezmenená.');
        return;
      }
      await parkPhotoForLater({
        photoDataUrl: analyzingDraft.photoDataUrl,
        aiBase64: analyzingDraft.aiBase64,
        mimeType: analyzingDraft.mimeType,
        cropImageBase64: analyzingDraft.cropImageBase64 || null,
        cropMimeType: analyzingDraft.cropMimeType || null,
        captureSource: analyzingDraft.captureSource || 'camera',
        originalFile: analyzingDraft.originalFile || null,
        originalFileSize:
          analyzingDraft.originalFileSize ||
          analyzingDraft.originalFile?.size ||
          null,
        locInfo: {
          lat: analyzingDraft.lat,
          lng: analyzingDraft.lng,
          location: analyzingDraft.location,
          gpsSource: analyzingDraft.gpsSource,
          needsReverseGeocode: Boolean(analyzingDraft.needsReverseGeocode),
        },
        toastMessage:
          'Stratil sa signál — stroj zaparkoval na Parkovisku! 🅿️',
      });
      return;
    }

    const mergedDraft = {
      ...analyzingDraft,
      ...aiResult,
      ...(analyzingDraft.isReidentifying
        ? {
            existingId: analyzingDraft.existingId,
            editingEntryIndex: analyzingDraft.editingEntryIndex,
            isEditingExisting: true,
            isReidentifying: true,
            reidentifyUsedDualPhotos: Boolean(analyzingDraft.reidentifyUsedDualPhotos),
            reidentifySecondaryIndex: analyzingDraft.reidentifySecondaryIndex,
            fromParking: Boolean(analyzingDraft.fromParking),
            photoDataUrl: analyzingDraft.photoDataUrl,
            thumbDataUrl: analyzingDraft.thumbDataUrl,
            imageHash: analyzingDraft.imageHash,
            location: analyzingDraft.location,
            lat: analyzingDraft.lat,
            lng: analyzingDraft.lng,
            gpsSource: analyzingDraft.gpsSource,
            createdAt: analyzingDraft.createdAt,
            manuallyVerified: false,
          }
        : {}),
      analyzing: false,
    };
    draftRef.current = mergedDraft;
    setDraft(mergedDraft);
    await applyIdentificationOutcome(mergedDraft, aiResult, sessionToken);
  }, [
    applyQuotaFromAiResult,
    parkPhotoForLater,
    applyIdentificationOutcome,
    showToast,
  ]);

  const handleReidentifyMachine = useCallback(
    async (m, entryIndex = 0, { fromParking = false } = {}) => {
      if (!m?.id) return;
      const onlineNow =
        typeof navigator !== 'undefined'
          ? navigator.onLine !== false
          : isOnlineRef.current;
      setIsOnline(onlineNow);
      if (!onlineNow) {
        showToast('Pre opätovnú identifikáciu sa najprv pripoj na internet.');
        return;
      }
      if (reidentifyingMachineId) return;

      triggerHaptic(20);
      const entries = getMachineEntries(m);
      const safeIdx = Math.max(
        0,
        Math.min(Number(entryIndex) || 0, Math.max(0, entries.length - 1))
      );
      const activeEntry = entries[safeIdx] || {
        photo: m.imageUrl || m.photo,
        imageUrl: m.imageUrl || m.photo,
        thumbUrl: m.thumbUrl || '',
        imageHash: m.imageHash || '',
        location: m.location,
        lat: m.lat,
        lng: m.lng,
        gpsSource: m.gpsSource,
        createdAt: m.createdAt,
      };
      const sourcePhotoUrl =
        activeEntry.imageUrl || activeEntry.photo || m.imageUrl || m.photo || '';
      if (!sourcePhotoUrl) {
        showToast('Tento stroj nemá uloženú fotografiu na identifikáciu.');
        return;
      }

      const secondaryIdx =
        entries.length >= 2 ? (safeIdx === 0 ? 1 : 0) : -1;
      const secondaryEntry = secondaryIdx >= 0 ? entries[secondaryIdx] : null;
      const secondaryPhotoUrl =
        secondaryEntry?.imageUrl || secondaryEntry?.photo || '';

      setReidentifyingMachineId(m.id);
      let preparedPayload;
      let secondaryPayload = null;
      try {
        preparedPayload = await imageUrlToAiBase64(sourcePhotoUrl);
        if (secondaryPhotoUrl && secondaryPhotoUrl !== sourcePhotoUrl) {
          try {
            secondaryPayload = await imageUrlToAiBase64(secondaryPhotoUrl);
          } catch {
            // Best-effort: if loading 2nd stored photo fails, proceed with primary photo
            secondaryPayload = null;
          }
        }
      } catch (err) {
        setReidentifyingMachineId(null);
        showToast(
          err?.message ||
            'Nepodarilo sa načítať fotografiu pre opätovnú identifikáciu.'
        );
        return;
      }

      let finalPrimaryB64 = preparedPayload.aiBase64;
      let finalPrimaryMime = preparedPayload.mimeType || 'image/jpeg';
      let finalSecondaryB64 = '';
      let finalSecondaryMime = 'image/jpeg';
      let finalCropB64 = preparedPayload.cropImageBase64 || null;
      let finalCropMime = preparedPayload.cropMimeType || null;

      if (secondaryPayload?.aiBase64) {
        const dualPayloads = await prepareDualPhotoAiPayloads({
          primaryDataUrl: sourcePhotoUrl,
          primaryBase64: preparedPayload.aiBase64,
          primaryMimeType: preparedPayload.mimeType || 'image/jpeg',
          secondaryDataUrl: secondaryPhotoUrl,
          secondaryBase64: secondaryPayload.aiBase64,
          secondaryMimeType: secondaryPayload.mimeType || 'image/jpeg',
        });
        finalPrimaryB64 = dualPayloads.aiBase64 || preparedPayload.aiBase64;
        finalPrimaryMime = dualPayloads.mimeType || finalPrimaryMime;
        finalSecondaryB64 = dualPayloads.secondaryImageBase64 || '';
        finalSecondaryMime = dualPayloads.secondaryMimeType || 'image/jpeg';
        if (finalSecondaryB64) {
          finalCropB64 = null;
          finalCropMime = null;
        }
      }

      setReidentifyingMachineId(null);

      const hasDualReidentify = Boolean(finalSecondaryB64);
      const sessionToken = `${Date.now()}-${Math.random()}`;
      const reidentifyDraft = {
        _sessionToken: sessionToken,
        existingId: m.id,
        editingEntryIndex: safeIdx,
        isEditingExisting: true,
        isReidentifying: true,
        reidentifyUsedDualPhotos: hasDualReidentify,
        reidentifySecondaryIndex: hasDualReidentify ? secondaryIdx : -1,
        fromParking: Boolean(fromParking),
        manuallyVerified: false,
        photoDataUrl: sourcePhotoUrl,
        thumbDataUrl: activeEntry.thumbUrl || m.thumbUrl || '',
        imageHash: activeEntry.imageHash || m.imageHash || '',
        aiBase64: finalPrimaryB64,
        mimeType: finalPrimaryMime,
        cropImageBase64: finalCropB64,
        cropMimeType: finalCropMime,
        ...(hasDualReidentify
          ? {
              secondaryPhotoDataUrl: secondaryPhotoUrl,
              secondaryAiBase64: finalSecondaryB64,
              secondaryMimeType: finalSecondaryMime,
            }
          : {}),
        analyzing: true,
        reviewMode: null,
        status: 'ok',
        confidence: 0,
        retryHint: '',
        isMachine: true,
        group: m.group || 'stavba',
        category: m.category || 'Bagre',
        isToyOrModel: isToyRecord(m),
        isExactReplica: Boolean(m.isExactReplica || m.originalMachineName),
        originalMachineName: m.originalMachineName || '',
        toyManufacturer: m.toyManufacturer || '',
        toyDimensions: m.toyDimensions || '',
        legoSeries: m.legoSeries ?? null,
        legoSetNumber: m.legoSetNumber ?? null,
        legoReleaseYear: m.legoReleaseYear ?? null,
        legoInfo: m.legoInfo ?? null,
        detectedObjectLabel: '',
        categoryEmoji: isToyRecord(m) ? '🧸' : m.categoryEmoji || '🚜',
        exactName: m.exactName || m.name || '',
        colorName: m.colorName || 'Stavebná žltá',
        colorHex: m.colorHex || '#FFB800',
        shortDescription: m.shortDescription || '',
        detailedDescription: m.detailedDescription || '',
        chassis: m.chassis || '',
        weight: m.weight || '',
        capacityOrReach: m.capacityOrReach || '',
        stats: Array.isArray(m.stats) ? m.stats : [],
        location: activeEntry.location || m.location || 'Poprad',
        lat: activeEntry.lat ?? m.lat ?? 49.0558,
        lng: activeEntry.lng ?? m.lng ?? 20.2986,
        gpsSource: activeEntry.gpsSource || m.gpsSource || 'GPS',
        createdAt: activeEntry.createdAt || m.createdAt || Date.now(),
        mode: 'pending',
        errorMessage: '',
      };

      setActiveMachineId(m.id);
      draftRef.current = reidentifyDraft;
      setDraft(reidentifyDraft);
      setScreen('analysis');

      const aiResult = await analyzeMachineWithGemini(
        reidentifyDraft.aiBase64,
        reidentifyDraft.mimeType,
        auth.currentUser || currentUserRef.current,
        hasDualReidentify
          ? {
              primaryPhotoDataUrl: sourcePhotoUrl,
              secondaryPhotoDataUrl: secondaryPhotoUrl,
              secondaryImageBase64: finalSecondaryB64,
              secondaryMimeType: finalSecondaryMime,
            }
          : reidentifyDraft.cropImageBase64
          ? {
              cropImageBase64: reidentifyDraft.cropImageBase64,
              cropMimeType: reidentifyDraft.cropMimeType || 'image/jpeg',
            }
          : null
      );
      applyQuotaFromAiResult(aiResult);

      if (draftRef.current?._sessionToken !== sessionToken) return;

      if (aiResult.isNetworkError) {
        setIsOnline(
          typeof navigator !== 'undefined' ? navigator.onLine !== false : false
        );
        draftRef.current = null;
        setDraft(null);
        setScreen(fromParking ? 'parking' : 'detail');
        showToast('Stratil sa signál — pôvodná karta stroja ostala nezmenená.');
        return;
      }

      const mergedDraft = {
        ...reidentifyDraft,
        ...aiResult,
        existingId: m.id,
        editingEntryIndex: safeIdx,
        isEditingExisting: true,
        isReidentifying: true,
        reidentifyUsedDualPhotos: hasDualReidentify,
        reidentifySecondaryIndex: hasDualReidentify ? secondaryIdx : -1,
        fromParking: Boolean(fromParking),
        manuallyVerified: false,
        photoDataUrl: reidentifyDraft.photoDataUrl,
        thumbDataUrl: reidentifyDraft.thumbDataUrl,
        imageHash: reidentifyDraft.imageHash,
        location: reidentifyDraft.location,
        lat: reidentifyDraft.lat,
        lng: reidentifyDraft.lng,
        gpsSource: reidentifyDraft.gpsSource,
        createdAt: reidentifyDraft.createdAt,
        analyzing: false,
      };
      draftRef.current = mergedDraft;
      setDraft(mergedDraft);
      await applyIdentificationOutcome(mergedDraft, aiResult, sessionToken);
    },
    [
      applyIdentificationOutcome,
      applyQuotaFromAiResult,
      reidentifyingMachineId,
      showToast,
    ]
  );

  const handleSecondaryCapturedFileOrBlob = useCallback(
    async (fileOrBlob, { captureSource = 'camera' } = {}) => {
      const currentDraft = draftRef.current;
      if (!currentDraft || !currentDraft.photoDataUrl) return;

      const normalizedSource = normalizeCaptureSource(captureSource) || 'camera';
      const secondaryOriginalFile =
        fileOrBlob && typeof Blob !== 'undefined' && fileOrBlob instanceof Blob
          ? fileOrBlob
          : null;
      const secondaryOriginalFileSize =
        Number(secondaryOriginalFile?.size) || null;

      // 1. Lokálna kontrola kvality 2. fotky (ostrosť/jas) + kompresia
      const [qualityCheck, compressed] = await Promise.all([
        checkImageQuality(fileOrBlob),
        compressImageFile(fileOrBlob),
      ]);

      if (!qualityCheck.ok) {
        const warnMsg =
          qualityCheck.retryHint ||
          'Druhá fotka je príliš rozmazaná alebo tmavá — skús ju odfotiť ešte raz.';
        const updatedDraft = {
          ...currentDraft,
          secondaryPhotoWarning: warnMsg,
        };
        draftRef.current = updatedDraft;
        setDraft(updatedDraft);
        showToast(warnMsg);
        return;
      }

      const secondaryImageHash =
        compressed.imageHash ||
        (await computeDHashFromDataUrl(compressed.photoDataUrl)) ||
        '';
      const primaryImageHash =
        currentDraft.imageHash ||
        (await computeDHashFromDataUrl(currentDraft.photoDataUrl)) ||
        '';

      // 2. Kontrola podobnosti (dHash) voči 1. fotke — neposielať identický záber
      if (primaryImageHash && secondaryImageHash) {
        const dist = hammingDistance(primaryImageHash, secondaryImageHash);
        if (dist <= DUPLICATE_DHASH_THRESHOLD) {
          const dupMsg =
            'Táto 2. fotka je takmer totožná s prvou — skús iný uhol alebo bližší záber na logo!';
          const updatedDraft = {
            ...currentDraft,
            secondaryPhotoWarning: dupMsg,
          };
          draftRef.current = updatedDraft;
          setDraft(updatedDraft);
          showToast(dupMsg);
          return;
        }
      }

      const onlineNow =
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
      setIsOnline(onlineNow);
      if (!onlineNow) {
        const offlineMsg =
          'Pre spoločnú AI analýzu oboch fotiek sa najprv pripoj na internet.';
        const updatedDraft = {
          ...currentDraft,
          secondaryPhotoWarning: offlineMsg,
        };
        draftRef.current = updatedDraft;
        setDraft(updatedDraft);
        showToast(offlineMsg);
        return;
      }

      const sessionToken = `${Date.now()}-${Math.random()}`;
      const typeConf =
        currentDraft?.confidenceBreakdown?.typeConfidence ||
        currentDraft?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
        null;
      const brandConf =
        currentDraft?.confidenceBreakdown?.brandConfidence ||
        currentDraft?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
        null;
      const wasAmbiguous = Boolean(
        (typeConf && typeConf !== 'high') ||
          brandConf === 'low' ||
          (Array.isArray(currentDraft.candidateModels) &&
            currentDraft.candidateModels.length >= 2) ||
          Boolean(currentDraft.ambiguityRetryToken) ||
          Boolean(currentDraft.photoTip)
      );
      // Max 1× bezplatný opravný pokus na 1 rozpracovanú analýzu
      const useFreeAmbiguityRetry = Boolean(
        wasAmbiguous && !currentDraft.ambiguityRetryUsed
      );

      // 3. Zmenšenie kombinovaného payloadu oboch fotiek pod 3 MB (Focus Crop sa pri 2 fotkách vynechá)
      let primaryBase64 = currentDraft.aiBase64 || '';
      let primaryMime = currentDraft.mimeType || 'image/jpeg';
      if (!primaryBase64 && currentDraft.photoDataUrl) {
        try {
          const fallbackPayload = await imageUrlToAiBase64(
            currentDraft.photoDataUrl
          );
          primaryBase64 = fallbackPayload.aiBase64 || '';
          primaryMime = fallbackPayload.mimeType || 'image/jpeg';
        } catch {
          // Keep empty fallback
        }
      }

      const dualPayloads = await prepareDualPhotoAiPayloads({
        primaryDataUrl: currentDraft.photoDataUrl || '',
        primaryBase64,
        primaryMimeType: primaryMime,
        secondaryDataUrl: compressed.photoDataUrl,
        secondaryBase64: compressed.aiBase64,
        secondaryMimeType: compressed.mimeType || 'image/jpeg',
      });

      const analyzingDraft = {
        ...currentDraft,
        _sessionToken: sessionToken,
        imageHash: primaryImageHash || currentDraft.imageHash || '',
        aiBase64: dualPayloads.aiBase64 || primaryBase64,
        mimeType: dualPayloads.mimeType || primaryMime,
        secondaryPhotoDataUrl: compressed.photoDataUrl,
        secondaryThumbDataUrl: compressed.thumbDataUrl || '',
        secondaryImageHash,
        secondaryOriginalFile,
        secondaryOriginalFileSize,
        secondaryCaptureSource: normalizedSource,
        secondaryAiBase64:
          dualPayloads.secondaryImageBase64 || compressed.aiBase64,
        secondaryMimeType:
          dualPayloads.secondaryMimeType || compressed.mimeType || 'image/jpeg',
        secondaryPhotoWarning: '',
        analyzing: true,
        reviewMode: null,
        errorMessage: '',
      };
      draftRef.current = analyzingDraft;
      setDraft(analyzingDraft);
      setScreen('analysis');

      const aiResult = await analyzeMachineWithGemini(
        analyzingDraft.aiBase64,
        analyzingDraft.mimeType,
        auth.currentUser || currentUserRef.current,
        {
          primaryPhotoDataUrl: analyzingDraft.photoDataUrl,
          secondaryPhotoDataUrl: analyzingDraft.secondaryPhotoDataUrl,
          secondaryImageBase64: analyzingDraft.secondaryAiBase64,
          secondaryMimeType: analyzingDraft.secondaryMimeType,
          isAmbiguityRetry: useFreeAmbiguityRetry,
          ambiguityRetryToken: useFreeAmbiguityRetry
            ? currentDraft.ambiguityRetryToken || ''
            : '',
        }
      );
      applyQuotaFromAiResult(aiResult);

      if (draftRef.current?._sessionToken !== sessionToken) return;

      if (aiResult.isNetworkError) {
        const netMsg =
          'Stratil sa signál — spoločná AI analýza oboch fotiek zlyhala, 1. fotka ostala zachovaná.';
        const restoredDraft = {
          ...currentDraft,
          _sessionToken: sessionToken,
          secondaryPhotoWarning: netMsg,
          analyzing: false,
        };
        draftRef.current = restoredDraft;
        setDraft(restoredDraft);
        showToast(netMsg);
        return;
      }

      const secondaryRejected = aiResult.bothPhotosValidMachine === false;
      const mergedDraft = {
        ...analyzingDraft,
        ...aiResult,
        ambiguityRetryUsed: Boolean(
          currentDraft.ambiguityRetryUsed || useFreeAmbiguityRetry
        ),
        ambiguityRetryToken: '',
        secondaryPhotoWarning: secondaryRejected
          ? 'AI vyhodnotila, že 2. fotka nezobrazuje pracovný stroj — do garáže sa uloží iba 1. fotka.'
          : '',
        analyzing: false,
      };
      draftRef.current = mergedDraft;
      setDraft(mergedDraft);
      await applyIdentificationOutcome(mergedDraft, aiResult, sessionToken);
    },
    [applyIdentificationOutcome, applyQuotaFromAiResult, showToast]
  );

  const handleCapturedFileOrBlob = useCallback(
    async (fileOrBlob, { captureSource = 'camera' } = {}) => {
      const captureTarget = cameraCaptureTargetRef.current;
      cameraCaptureTargetRef.current = 'primary';
      if (captureTarget === 'secondary' && draftRef.current) {
        await handleSecondaryCapturedFileOrBlob(fileOrBlob, { captureSource });
        return;
      }

      const normalizedSource = normalizeCaptureSource(captureSource) || 'camera';
      const originalFile =
        fileOrBlob && typeof Blob !== 'undefined' && fileOrBlob instanceof Blob
          ? fileOrBlob
          : null;
      const originalFileSize = Number(originalFile?.size) || null;

      // 1. Lokálna kontrola ostrosti a jasu (src/image-quality.js) + príprava celého záberu aj Focus Crop výrezu
      const [qualityCheck, compressed] = await Promise.all([
        checkImageQuality(fileOrBlob),
        compressImageFile(fileOrBlob),
      ]);
      const {
        photoDataUrl,
        thumbDataUrl,
        imageHash,
        aiBase64,
        mimeType,
        cropImageBase64 = null,
        cropMimeType = null,
      } = compressed;
      const resolvedImageHash =
        imageHash || (await computeDHashFromDataUrl(photoDataUrl)) || '';
      const sessionToken = `${Date.now()}-${Math.random()}`;

      if (!qualityCheck.ok) {
        const rejectedDraft = {
          _sessionToken: sessionToken,
          photoDataUrl,
          thumbDataUrl: thumbDataUrl || '',
          imageHash: resolvedImageHash,
          originalFile,
          originalFileSize,
          captureSource: normalizedSource,
          aiBase64: '',
          mimeType,
          cropImageBase64: null,
          cropMimeType: null,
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
        draftRef.current = rejectedDraft;
        setDraft(rejectedDraft);
        setScreen('analysis');
        return;
      }

      // 1b. Percepčná kontrola duplicitného záberu (dHash, Hammingova vzdialenosť <= 10) ešte pred volaním Gemini API
      const duplicateMatch = findDuplicateMachineByHash(
        machinesRef.current,
        resolvedImageHash,
        DUPLICATE_DHASH_THRESHOLD
      );
      if (duplicateMatch) {
        const duplicateDraft = {
          _sessionToken: sessionToken,
          photoDataUrl,
          thumbDataUrl: thumbDataUrl || '',
          imageHash: resolvedImageHash,
          originalFile,
          originalFileSize,
          captureSource: normalizedSource,
          aiBase64,
          mimeType,
          cropImageBase64,
          cropMimeType,
          analyzing: false,
          mode: 'duplicate-check',
          reviewMode: 'duplicate',
          duplicateMatch,
          status: 'ok',
          confidence: 0,
          retryHint: '',
          isMachine: true,
          errorMessage: '',
        };
        draftRef.current = duplicateDraft;
        setDraft(duplicateDraft);
        setScreen('analysis');
        return;
      }

      const initialDraft = {
        _sessionToken: sessionToken,
        photoDataUrl,
        thumbDataUrl: thumbDataUrl || '',
        imageHash: resolvedImageHash,
        originalFile,
        originalFileSize,
        captureSource: normalizedSource,
        aiBase64,
        mimeType,
        cropImageBase64,
        cropMimeType,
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
        legoSeries: null,
        legoSetNumber: null,
        legoReleaseYear: null,
        legoInfo: null,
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
        stats: [],
        location: 'Zisťujem polohu...',
        lat: 49.0512,
        lng: 20.2967,
        gpsSource: 'GPS',
        mode: 'pending',
        errorMessage: '',
      };
      draftRef.current = initialDraft;
      setDraft(initialDraft);
      setScreen('analysis');

      // 2. Kontrola pripojenia (offline alebo mobilné dáta bez Wi-Fi) -> ponúknuť odloženie na Parkovisko bez AI
      // (Ak `navigator.connection?.type` nie je podporované, napr. iOS Safari, `isOnWifi()` vráti `null` a používateľa neblokuje.)
      const currentlyOnline =
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
      const wifiState = isOnWifi();
      setIsOnline(currentlyOnline);
      setWifiStatus(wifiState);
      if (wifiState === false) {
        const locInfo = await resolvePhotoLocation(fileOrBlob, {
          skipGeocode: !currentlyOnline,
        });
        if (draftRef.current?._sessionToken !== sessionToken) return;
        const noWifiDraft = {
          ...initialDraft,
          ...locInfo,
          analyzing: false,
          reviewMode: 'no-wifi',
          mode: 'no-wifi',
        };
        draftRef.current = noWifiDraft;
        setDraft(noWifiDraft);
        setScreen('analysis');
        return;
      }

      // 4. Online režim -> Gemini API (celý záber + Focus Crop); pri výpadku signálu automaticky zaparkovať
      const pendingDraft = { ...initialDraft, mode: 'pending' };
      draftRef.current = pendingDraft;
      setDraft(pendingDraft);

      const [locInfo, aiResult] = await Promise.all([
        resolvePhotoLocation(fileOrBlob),
        analyzeMachineWithGemini(
          aiBase64,
          mimeType,
          auth.currentUser || currentUserRef.current,
          cropImageBase64
            ? { cropImageBase64, cropMimeType: cropMimeType || 'image/jpeg' }
            : null
        ),
      ]);
      applyQuotaFromAiResult(aiResult);

      if (draftRef.current?._sessionToken !== sessionToken) return;

      if (aiResult.isNetworkError) {
        setIsOnline(
          typeof navigator !== 'undefined' ? navigator.onLine !== false : false
        );
        await parkPhotoForLater({
          photoDataUrl,
          aiBase64,
          mimeType,
          cropImageBase64,
          cropMimeType,
          captureSource: normalizedSource,
          originalFile,
          originalFileSize,
          locInfo,
          toastMessage:
            'Stratil sa signál — stroj zaparkoval na Parkovisku! 🅿️',
        });
        return;
      }

      const mergedDraft = {
        ...pendingDraft,
        ...locInfo,
        ...aiResult,
        analyzing: false,
      };
      draftRef.current = mergedDraft;
      setDraft(mergedDraft);
      await applyIdentificationOutcome(mergedDraft, aiResult, sessionToken);
    },
    [
      applyQuotaFromAiResult,
      parkPhotoForLater,
      applyIdentificationOutcome,
      handleSecondaryCapturedFileOrBlob,
    ]
  );

  // =========================================================
  // ŽIVÁ KAMERA (DESKTOP getUserMedia) & NATÍVNY FOTOAPARÁT (MOBIL)
  // =========================================================
  const stopCameraStream = useCallback(() => {
    if (activeCameraStreamRef.current) {
      try {
        activeCameraStreamRef.current
          .getTracks()
          .forEach((track) => track.stop());
      } catch {
        // Ignore stop errors
      }
      activeCameraStreamRef.current = null;
    }
    setCameraStream(null);
  }, []);

  const closeCameraExperience = useCallback(
    ({ preserveTarget = false } = {}) => {
      stopCameraStream();
      cameraModalOpenRef.current = false;
      if (!preserveTarget) {
        cameraCaptureTargetRef.current = 'primary';
      }
      setCameraModalOpen(false);
      setCameraError('');
      setCameraInitializing(false);
      setCameraCapturing(false);
    },
    [stopCameraStream]
  );

  const startCameraStream = useCallback(
    async (facing = 'environment') => {
      stopCameraStream();

      if (
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraInitializing(false);
        setCameraError(
          'Tento prehliadač nepodporuje živý fotoaparát (getUserMedia).'
        );
        return;
      }

      let stream = null;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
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

        if (!cameraModalOpenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        activeCameraStreamRef.current = stream;
        setCameraStream(stream);
        setCameraError('');
        setCameraInitializing(false);

        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoInputs = devices.filter((d) => d.kind === 'videoinput');
            setCameraHasMultiple(videoInputs.length > 1);
          } catch {
            // Ignore enumeration errors
          }
        }
      } catch (err) {
        stopCameraStream();
        if (!cameraModalOpenRef.current) return;
        setCameraInitializing(false);
        setCameraError(formatCameraAccessError(err));
      }
    },
    [stopCameraStream]
  );

  const handleToggleAllowFileUpload = useCallback(
    (nextEnabled) => {
      if (!testFileUploadFeatureEnabled) {
        setAllowFileUpload(false);
        allowFileUploadRef.current = false;
        return;
      }
      const saved = writeAllowFileUploadPreference(nextEnabled);
      setAllowFileUpload(saved);
      allowFileUploadRef.current = saved;
      if (!saved) {
        setCaptureSourceModalOpen(false);
      }
      showToast(
        saved
          ? 'Testovací režim zapnutý: môžeš nahrávať fotky z PC / telefónu 🧪'
          : 'Nahrávanie fotiek zo súboru vypnuté — aktívny je iba fotoaparát 📷'
      );
    },
    [showToast, testFileUploadFeatureEnabled]
  );

  const openCameraDirect = useCallback(() => {
    setCaptureSourceModalOpen(false);
    setIsOnline(
      typeof navigator !== 'undefined' ? navigator.onLine !== false : true
    );

    const nativeInput = document.getElementById('camera-capture-input');
    if (isMobileDevice() && nativeInput) {
      nativeInput.value = '';
      nativeInput.click();
      return;
    }

    cameraModalOpenRef.current = true;
    setCameraModalOpen(true);
    setCameraError('');
    setCameraInitializing(true);
    setCameraCapturing(false);
    startCameraStream(cameraFacingModeRef.current || 'environment');
  }, [startCameraStream]);

  const openFilePickerUpload = useCallback(() => {
    if (!allowFileUploadRef.current) return;
    setCaptureSourceModalOpen(false);
    if (cameraModalOpenRef.current) {
      closeCameraExperience({ preserveTarget: true });
    }
    setIsOnline(
      typeof navigator !== 'undefined' ? navigator.onLine !== false : true
    );
    const galleryInput = document.getElementById('gallery-upload-input');
    if (!galleryInput) {
      cameraCaptureTargetRef.current = 'primary';
      showToast('Výber fotky zo súboru nie je v tomto prehliadači dostupný.');
      return;
    }
    galleryInput.value = '';
    galleryInput.click();
  }, [closeCameraExperience, showToast]);

  const openCameraExperience = useCallback(() => {
    cameraCaptureTargetRef.current = 'primary';
    if (allowFileUploadRef.current) {
      setIsOnline(
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true
      );
      setCaptureSourceModalOpen(true);
      return;
    }
    openCameraDirect();
  }, [openCameraDirect]);

  const openSecondaryPhotoCamera = useCallback(() => {
    if (!draftRef.current) return;
    triggerHaptic(18);
    cameraCaptureTargetRef.current = 'secondary';
    // Pri vypnutom testovacom režime VŽDY iba priame fotenie z fotoaparátu (captureSource: 'camera'), nikdy výber z galérie!
    if (allowFileUploadRef.current) {
      setIsOnline(
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true
      );
      setCaptureSourceModalOpen(true);
      return;
    }
    openCameraDirect();
  }, [openCameraDirect]);

  const flipLiveCamera = useCallback(() => {
    if (cameraCapturingRef.current) return;
    const nextFacing =
      cameraFacingModeRef.current === 'environment' ? 'user' : 'environment';
    cameraFacingModeRef.current = nextFacing;
    setCameraFacingMode(nextFacing);
    setCameraInitializing(true);
    setCameraError('');
    startCameraStream(nextFacing);
  }, [startCameraStream]);

  const captureFrameFromLiveCamera = useCallback(
    async (videoEl, streamArg = null) => {
      const activeStream = streamArg || activeCameraStreamRef.current;
      if (cameraCapturingRef.current || !activeStream) return;

      setCameraCapturing(true);
      try {
        const blob = await captureFullResCameraBlob({
          stream: activeStream,
          videoEl,
          facingMode: cameraFacingModeRef.current || 'environment',
        });

        closeCameraExperience({ preserveTarget: true });
        await handleCapturedFileOrBlob(blob, { captureSource: 'camera' });
      } catch (err) {
        setCameraCapturing(false);
        showToast(err?.message || 'Nepodarilo sa odfotiť záber.');
      }
    },
    [closeCameraExperience, handleCapturedFileOrBlob, showToast]
  );

  // =========================================================
  // PARKOVISKO: ONLINE REVERSE GEOCODE + SINGLE / BATCH AI
  // =========================================================
  const resolveParkedAiPayload = useCallback(async (item) => {
    if (item?.aiBase64) {
      return {
        aiBase64: item.aiBase64,
        mimeType: item.mimeType || 'image/jpeg',
        cropImageBase64: item.cropImageBase64 || null,
        cropMimeType: item.cropMimeType || null,
      };
    }
    if (item?.photoDataUrl) {
      return imageUrlToAiBase64(item.photoDataUrl);
    }
    throw new Error('Zaparkovaná fotka neobsahuje obrazové dáta pre AI analýzu.');
  }, []);

  const resolveParkedLocationOnline = useCallback(async (item) => {
    if (
      item?.needsReverseGeocode &&
      typeof item.lat === 'number' &&
      typeof item.lng === 'number' &&
      isOnlineRef.current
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
        // Keep raw coordinates
      }
    }
    return {
      lat: item?.lat ?? 49.0558,
      lng: item?.lng ?? 20.2986,
      location: item?.location || 'Poprad',
      gpsSource: item?.gpsSource || 'GPS',
    };
  }, []);

  const buildDraftFromParkedItem = useCallback((item, aiResult, locInfo) => {
    return {
      _sessionToken: `${Date.now()}-${Math.random()}`,
      parkingId: item.id,
      photoDataUrl: item.photoDataUrl,
      aiBase64: item.aiBase64,
      mimeType: item.mimeType || 'image/jpeg',
      cropImageBase64: item.cropImageBase64 || null,
      cropMimeType: item.cropMimeType || null,
      captureSource: normalizeCaptureSource(item.captureSource) || 'camera',
      originalFile: item.originalBlob || null,
      originalFileSize:
        Number(item.originalFileSize) || Number(item.originalBlob?.size) || null,
      analyzing: false,
      reviewMode: null,
      createdAt: item.createdAt || Date.now(),
      ...locInfo,
      ...aiResult,
    };
  }, []);

  const identifySingleParkedPhoto = useCallback(
    async (id) => {
      const online =
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
      setIsOnline(online);
      if (!online) {
        showToast('Pre AI rozpoznanie sa najprv pripoj na internet.');
        return;
      }
      if (
        parkingBatchRunningRef.current ||
        parkingActiveIdRef.current ||
        autoIdentifyingRef.current
      ) {
        return;
      }

      const item = parkedPhotosRef.current.find((p) => p.id === id);
      if (!item) return;

      setParkingActiveId(id);

      let payload;
      try {
        payload = await resolveParkedAiPayload(item);
      } catch (err) {
        setParkingActiveId(null);
        showToast(err?.message || 'Nepodarilo sa načítať zaparkovanú fotku.');
        return;
      }

      const [locInfo, aiResult] = await Promise.all([
        resolveParkedLocationOnline(item),
        analyzeMachineWithGemini(
          payload.aiBase64,
          payload.mimeType || 'image/jpeg',
          auth.currentUser || currentUserRef.current,
          payload.cropImageBase64
            ? {
                cropImageBase64: payload.cropImageBase64,
                cropMimeType: payload.cropMimeType || 'image/jpeg',
              }
            : null
        ),
      ]);
      applyQuotaFromAiResult(aiResult);
      setParkingActiveId(null);

      if (aiResult.isNetworkError) {
        setIsOnline(
          typeof navigator !== 'undefined' ? navigator.onLine !== false : false
        );
        await updateParkedItemInStateAndDB({
          ...item,
          status: 'error',
          aiAttempted: Boolean(item.aiAttempted),
          errorMessage:
            'Stratilo sa pripojenie na internet. Skús to znova, keď budeš online.',
          rejectReason: '',
        });
        showToast('Pripojenie vypadlo — fotka zostala na Parkovisku.');
        return;
      }

      if (aiResult.mode !== 'gemini') {
        await updateParkedItemInStateAndDB({
          ...item,
          status: 'error',
          aiAttempted: Boolean(item.aiAttempted),
          errorMessage:
            aiResult.errorMessage || 'Nepodarilo sa dokončiť AI rozpoznanie.',
          rejectReason: '',
        });
        showToast(aiResult.errorMessage || 'Rozpoznanie sa nepodarilo.');
        return;
      }

      const status =
        aiResult.status ||
        (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
      const confidence =
        typeof aiResult.confidence === 'number'
          ? aiResult.confidence
          : status === 'ok'
          ? 0.7
          : 0.2;

      const nextDraft = buildDraftFromParkedItem(
        {
          ...item,
          aiBase64: payload.aiBase64,
          mimeType: payload.mimeType || item.mimeType || 'image/jpeg',
        },
        aiResult,
        locInfo
      );
      const typeConf =
        aiResult?.confidenceBreakdown?.typeConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
        null;
      const brandConf =
        aiResult?.confidenceBreakdown?.brandConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
        null;
      const parkedMatch = getIdentificationMatchStatus(nextDraft);
      const needsCategoryConfirm =
        (typeConf && typeConf !== 'high') ||
        brandConf === 'low' ||
        parkedMatch.color !== 'green' ||
        (Array.isArray(aiResult?.alternativeSubcategories) &&
          aiResult.alternativeSubcategories.length > 0) ||
        (Array.isArray(aiResult?.candidateModels) &&
          aiResult.candidateModels.length >= 2);

      if (status === 'ok' && confidence >= 0.85 && !needsCategoryConfirm) {
        await persistDraftMachineAndOpenDetail(nextDraft);
        return;
      }

      if (status === 'ok' && (confidence >= 0.45 || needsCategoryConfirm)) {
        await updateParkedItemInStateAndDB({
          ...item,
          ...locInfo,
          needsReverseGeocode: false,
          status: 'confirm',
          aiAttempted: true,
          aiStatus: 'uncertain',
          matchStatus: 'review',
          yellowWarning: true,
          aiDiagnostics: aiResult.aiDiagnostics || null,
          errorMessage: '',
          rejectReason: '',
          pendingConfirmDraft: nextDraft,
        });
        const confirmDraft = { ...nextDraft, reviewMode: 'confirm' };
        draftRef.current = confirmDraft;
        setDraft(confirmDraft);
        setScreen('analysis');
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
        aiAttempted: true,
        aiStatus: 'rejected',
        aiDiagnostics: aiResult.aiDiagnostics || null,
        errorMessage: '',
        rejectReason,
        pendingConfirmDraft: null,
      });
      showToast('Fotka neprešla AI kontrolou — môžeš ju vymazať.');
    },
    [
      applyQuotaFromAiResult,
      buildDraftFromParkedItem,
      persistDraftMachineAndOpenDetail,
      resolveParkedAiPayload,
      resolveParkedLocationOnline,
      showToast,
      updateParkedItemInStateAndDB,
    ]
  );

  const confirmParkedPhotoToGarage = useCallback(
    async (id) => {
      if (
        parkingBatchRunningRef.current ||
        parkingActiveIdRef.current ||
        autoIdentifyingRef.current
      ) {
        return;
      }
      const item = parkedPhotosRef.current.find((p) => p.id === id);
      if (!item?.pendingConfirmDraft) return;
      const pendingDraft = item.pendingConfirmDraft;
      if (
        Array.isArray(pendingDraft.candidateModels) &&
        pendingDraft.candidateModels.length >= 2
      ) {
        const confirmDraft = {
          ...pendingDraft,
          parkingId: item.id,
          reviewMode: 'confirm',
        };
        draftRef.current = confirmDraft;
        setDraft(confirmDraft);
        setScreen('analysis');
        return;
      }
      await persistDraftMachineAndOpenDetail({
        ...pendingDraft,
        parkingId: item.id,
        manuallyVerified: true,
      });
    },
    [persistDraftMachineAndOpenDetail]
  );

  const identifyAllParkedPhotos = useCallback(async () => {
    const online =
      typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    setIsOnline(online);
    if (!online) {
      showToast('Pre preparkovanie sa najprv pripoj na internet.');
      return;
    }
    if (
      parkingBatchRunningRef.current ||
      parkingActiveIdRef.current ||
      autoIdentifyingRef.current
    ) {
      return;
    }

    const queue = parkedPhotosRef.current.filter((item) =>
      isNeverIdentifiedMachine(item)
    );
    if (queue.length === 0) return;

    setParkingBatchRunning(true);
    setParkingBatchProgress({ done: 0, total: queue.length });

    let movedCount = 0;
    let confirmCount = 0;
    let rejectedCount = 0;
    let stoppedMsg = '';

    for (let i = 0; i < queue.length; i++) {
      const current = parkedPhotosRef.current.find((p) => p.id === queue[i].id);
      if (!current) continue;

      setParkingActiveId(current.id);
      setParkingBatchProgress({ done: i + 1, total: queue.length });

      let payload;
      try {
        payload = await resolveParkedAiPayload(current);
      } catch {
        continue;
      }

      const [locInfo, aiResult] = await Promise.all([
        resolveParkedLocationOnline(current),
        analyzeMachineWithGemini(
          payload.aiBase64,
          payload.mimeType || 'image/jpeg',
          auth.currentUser || currentUserRef.current,
          payload.cropImageBase64
            ? {
                cropImageBase64: payload.cropImageBase64,
                cropMimeType: payload.cropMimeType || 'image/jpeg',
              }
            : null
        ),
      ]);
      applyQuotaFromAiResult(aiResult);

      if (aiResult.isNetworkError) {
        setIsOnline(
          typeof navigator !== 'undefined' ? navigator.onLine !== false : false
        );
        await updateParkedItemInStateAndDB({
          ...current,
          status: 'error',
          aiAttempted: Boolean(current.aiAttempted),
          errorMessage: 'Stratilo sa pripojenie na internet.',
        });
        stoppedMsg =
          'Pripojenie vypadlo — zvyšné fotky ostali na Parkovisku.';
        break;
      }

      if (aiResult.mode !== 'gemini') {
        await updateParkedItemInStateAndDB({
          ...current,
          status: 'error',
          aiAttempted: Boolean(current.aiAttempted),
          errorMessage:
            aiResult.errorMessage || 'Nepodarilo sa dokončiť AI rozpoznanie.',
        });
        if (aiResult.mode === 'rate-limit' || aiResult.mode === 'missing-key') {
          stoppedMsg =
            aiResult.errorMessage || 'Preparkovanie bolo pozastavené.';
          break;
        }
        continue;
      }

      const status =
        aiResult.status ||
        (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
      const confidence =
        typeof aiResult.confidence === 'number'
          ? aiResult.confidence
          : status === 'ok'
          ? 0.7
          : 0.2;
      const nextDraft = buildDraftFromParkedItem(
        {
          ...current,
          aiBase64: payload.aiBase64,
          mimeType: payload.mimeType || current.mimeType || 'image/jpeg',
        },
        aiResult,
        locInfo
      );
      const batchTypeConf =
        aiResult?.confidenceBreakdown?.typeConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
        null;
      const batchBrandConf =
        aiResult?.confidenceBreakdown?.brandConfidence ||
        aiResult?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
        null;
      const batchMatch = getIdentificationMatchStatus(nextDraft);
      const batchNeedsCategoryConfirm =
        (batchTypeConf && batchTypeConf !== 'high') ||
        batchBrandConf === 'low' ||
        batchMatch.color !== 'green' ||
        (Array.isArray(aiResult?.alternativeSubcategories) &&
          aiResult.alternativeSubcategories.length > 0) ||
        (Array.isArray(aiResult?.candidateModels) &&
          aiResult.candidateModels.length >= 2);

      if (status === 'ok' && confidence >= 0.85 && !batchNeedsCategoryConfirm) {
        await persistDraftMachineAndOpenDetail(nextDraft, {
          silentNavigation: true,
        });
        movedCount++;
      } else if (status === 'ok' && (confidence >= 0.45 || batchNeedsCategoryConfirm)) {
        await updateParkedItemInStateAndDB({
          ...current,
          ...locInfo,
          needsReverseGeocode: false,
          status: 'confirm',
          aiAttempted: true,
          aiStatus: 'uncertain',
          matchStatus: 'review',
          yellowWarning: true,
          aiDiagnostics: aiResult.aiDiagnostics || null,
          errorMessage: '',
          rejectReason: '',
          pendingConfirmDraft: nextDraft,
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
          aiAttempted: true,
          aiStatus: 'rejected',
          aiDiagnostics: aiResult.aiDiagnostics || null,
          errorMessage: '',
          rejectReason,
          pendingConfirmDraft: null,
        });
        rejectedCount++;
      }
    }

    setParkingActiveId(null);
    setParkingBatchRunning(false);
    setParkingBatchProgress(null);

    if (stoppedMsg) {
      showToast(stoppedMsg);
      return;
    }

    const parts = [];
    if (movedCount > 0) parts.push(`Preparkované: ${movedCount}`);
    if (confirmCount > 0) parts.push(`Na potvrdenie: ${confirmCount}`);
    if (rejectedCount > 0) parts.push(`Neprešlo: ${rejectedCount}`);
    showToast(
      parts.length > 0
        ? parts.join(' • ')
        : 'Kontrola Parkoviska dokončená'
    );
  }, [
    applyQuotaFromAiResult,
    buildDraftFromParkedItem,
    persistDraftMachineAndOpenDetail,
    resolveParkedAiPayload,
    resolveParkedLocationOnline,
    showToast,
    updateParkedItemInStateAndDB,
  ]);

  // =========================================================
  // AUTOMATICKÁ IDENTIFIKÁCIA PARKOVISKA NA POZADÍ NA WI-FI
  // =========================================================
  const customGeminiKeyNow = getGeminiApiKey();
  const canRunBackgroundParkingAi = Boolean(
    currentUser || auth.currentUser || customGeminiKeyNow
  );
  const autoIdentifyAuthKey = `${currentUser?.uid || ''}:${
    customGeminiKeyNow ? 'key' : ''
  }`;

  const {
    currentlyIdentifyingId: autoIdentifyingId,
    autoIdentifying,
  } = useAutoIdentifyParking({
    parkedPhotos,
    parkedPhotosRef,
    canRunAi: canRunBackgroundParkingAi,
    manualBusy: parkingBatchRunning || Boolean(parkingActiveId),
    authKey: autoIdentifyAuthKey,
    identifyItem: async (item) => {
      const payload = await resolveParkedAiPayload(item);
      const [locInfo, aiResult] = await Promise.all([
        resolveParkedLocationOnline(item),
        analyzeMachineWithGemini(
          payload.aiBase64,
          payload.mimeType || 'image/jpeg',
          auth.currentUser || currentUserRef.current,
          payload.cropImageBase64
            ? {
                cropImageBase64: payload.cropImageBase64,
                cropMimeType: payload.cropMimeType || 'image/jpeg',
              }
            : null
        ),
      ]);
      applyQuotaFromAiResult(aiResult);
      return { aiResult, locInfo };
    },
    onMoveToGarage: async (item, aiResult, locInfo) => {
      const nextDraft = buildDraftFromParkedItem(item, aiResult, locInfo);
      await persistDraftMachineAndOpenDetail(nextDraft, {
        silentNavigation: true,
      });
    },
    onMarkUncertain: async (item, aiResult, locInfo) => {
      const nextDraft = buildDraftFromParkedItem(item, aiResult, locInfo);
      await updateParkedItemInStateAndDB({
        ...item,
        ...(locInfo || {}),
        needsReverseGeocode: false,
        status: 'confirm',
        aiAttempted: true,
        aiStatus: 'uncertain',
        matchStatus: 'review',
        yellowWarning: true,
        aiDiagnostics: aiResult.aiDiagnostics || null,
        errorMessage: '',
        rejectReason: '',
        pendingConfirmDraft: nextDraft,
      });
    },
    onMarkRejected: async (item, aiResult) => {
      const status =
        aiResult.status ||
        (aiResult.isMachine === false ? 'not_a_machine' : 'blurry');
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
        aiAttempted: true,
        aiStatus: 'rejected',
        aiDiagnostics: aiResult.aiDiagnostics || null,
        errorMessage: '',
        rejectReason,
        pendingConfirmDraft: null,
      });
    },
    onNetworkError: async () => {
      // Neoznačujeme stroj ako žltý ani ako aiAttempted — skúsi sa znova pri ďalšom Wi-Fi
      setIsOnline(
        typeof navigator !== 'undefined' ? navigator.onLine !== false : false
      );
      setWifiStatus(isOnWifi());
    },
    onRateLimit: async (_item, aiResult) => {
      if (aiResult?.mode === 'rate-limit') {
        showToast(
          aiResult.errorMessage ||
            'Denný AI limit bol vyčerpaný — automatická identifikácia Parkoviska pozastavená.'
        );
      }
    },
    onQueueCompleted: (summary) => {
      if (!summary) return;
      const movedCount = summary.movedIds?.length || 0;
      const uncertainCount = summary.uncertainIds?.length || 0;
      if (movedCount > 0 && uncertainCount > 0) {
        showToast(
          `Parkovisko (Wi-Fi): preparkované ${movedCount} • na potvrdenie ${uncertainCount} ☁️`
        );
      } else if (movedCount > 0) {
        showToast(
          `Automaticky rozpoznané a preparkované do Garáže: ${movedCount} ☁️⭐`
        );
      } else if (uncertainCount > 0) {
        showToast(
          `Parkovisko (Wi-Fi): ${uncertainCount} na ručné potvrdenie (neistá zhoda)`
        );
      }
    },
  });

  autoIdentifyingRef.current = autoIdentifying;
  const currentlyIdentifyingId = autoIdentifyingId || parkingActiveId || null;

  // =========================================================
  // NICKNAME & GOOGLE AUTH HANDLERS
  // =========================================================
  const persistUserNickname = useCallback(async (rawValue) => {
    const clean = sanitizeNickname(rawValue);
    const activeUser = auth.currentUser || currentUserRef.current;
    setUserNickname(clean);
    writeStoredNickname(activeUser?.uid || null, clean);
    writePendingNickname('');
    setPendingNickname('');
    if (activeUser?.uid) {
      await saveUserNickname(activeUser.uid, clean);
    }
    return clean;
  }, []);

  const handleGoogleSignIn = useCallback(
    async (opts = {}) => {
      const preferRedirect =
        typeof opts === 'boolean' ? opts : Boolean(opts?.preferRedirect);
      if (authBusyRef.current) return;
      setAuthBusy(true);
      setAuthError(null);
      try {
        const res = await signInWithGoogle({ preferRedirect });
        setAuthBusy(false);
        if (res?.redirecting) return;
        if (res?.user) {
          showToast('Prihlásený cez Google účet ✓');
          const curDraft = draftRef.current;
          if (
            screenRef.current === 'analysis' &&
            curDraft &&
            (!curDraft.isEditingExisting || curDraft.isReidentifying) &&
            curDraft.aiBase64
          ) {
            await retryDraftIdentification();
          }
        }
      } catch (err) {
        setAuthBusy(false);
        const msg = err?.message || 'Prihlásenie cez Google zlyhalo.';
        setAuthError(msg);
        if (
          screenRef.current === 'analysis' &&
          draftRef.current &&
          !settingsModalOpenRef.current
        ) {
          setDraft((prev) =>
            prev ? { ...prev, mode: 'api-error', errorMessage: msg } : prev
          );
        }
      }
    },
    [retryDraftIdentification, showToast]
  );

  const handleGoogleLogout = useCallback(async () => {
    triggerHaptic(18);
    setAuthError(null);
    const activeUid = (auth.currentUser || currentUserRef.current)?.uid || null;
    try {
      await clearLocalSessionCacheOnLogout(activeUid);
      hasSyncedOrMutatedRef.current = true;
      machinesRef.current = [];
      setMachines([]);
      setActiveGroup('');
      setActiveSubcategory('');
      setActiveMachineId(null);
      if (screenRef.current !== 'parking') {
        setScreen('home');
      }
      await signOutFromGoogle();
      showToast('Odhlásený z Google účtu');
    } catch (err) {
      setAuthError(err?.message || 'Odhlásenie sa nepodarilo.');
    }
  }, [showToast]);

  // =========================================================
  // BOOTSTRAP: DB LOAD, AUTH OBSERVER, EVENTS, CAMERA INPUT, MEDIAPIPE WARMUP
  // =========================================================
  useEffect(() => {
    let mounted = true;

    Promise.all([initAndLoadMachines(), loadParkedPhotosFromDB()])
      .then(([loadedMachines, loadedParked]) => {
        if (!mounted) return;
        if (!hasSyncedOrMutatedRef.current) {
          machinesRef.current = loadedMachines || [];
          setMachines(loadedMachines || []);
        }
        setParkedPhotos(loadedParked || []);
      })
      .catch(() => {
        if (!mounted) return;
        if (!hasSyncedOrMutatedRef.current) {
          machinesRef.current = [];
          setMachines([]);
        }
        setParkedPhotos([]);
      });

    const handleOnline = () => {
      setIsOnline(true);
      setWifiStatus(isOnWifi());
      const activeUser = auth.currentUser || currentUserRef.current;
      if (activeUser?.uid) {
        if (!isCloudSyncActive()) {
          syncUserGarage(activeUser, {
            onMachines: (syncedMachines) => {
              if (!mounted) return;
              hasSyncedOrMutatedRef.current = true;
              machinesRef.current = syncedMachines || [];
              setMachines(syncedMachines || []);
            },
            onSyncState: (info) => {
              if (!mounted) return;
              setSyncInfo(info);
            },
          }).catch(() => {});
        } else {
          flushPendingDeletes(activeUser.uid)
            .then((res) => {
              if (!mounted) return;
              if (res?.status === 'error') {
                setSyncInfo({
                  state: 'error',
                  message:
                    res.message || 'Nepodarilo sa zosynchronizovať zmazanie s cloudom.',
                });
                showToast(`Chyba cloudu: ${res.message || 'Zmazanie sa nepodarilo zosynchronizovať.'}`);
              } else if (res?.status === 'synced') {
                setSyncInfo({
                  state: 'synced',
                  message: `☁️ Uložené pod Google účtom (${machinesRef.current.length} strojov)`,
                });
              }
            })
            .catch(() => {});
        }
      }
      if (parkedPhotosRef.current.length > 0) {
        const neverIdentifiedCount = parkedPhotosRef.current.filter((item) =>
          isNeverIdentifiedMachine(item)
        ).length;
        if (neverIdentifiedCount > 0 && canAutoIdentifyOnWifi()) {
          showToast(
            `Pripojené na Wi-Fi — automaticky identifikujem ${formatParkedCountLabel(
              neverIdentifiedCount
            )} na Parkovisku...`
          );
        } else {
          showToast(
            `Si opäť online! Na Parkovisku čaká ${formatParkedCountLabel(
              parkedPhotosRef.current.length
            )}.`
          );
        }
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setWifiStatus(false);
    };

    const handleConnectionChange = () => {
      setIsOnline(
        typeof navigator !== 'undefined' ? navigator.onLine !== false : true
      );
      setWifiStatus(isOnWifi());
    };
    const netConnection =
      typeof navigator !== 'undefined'
        ? navigator.connection ||
          navigator.mozConnection ||
          navigator.webkitConnection
        : null;

    const handleUnhandledRejection = (event) => {
      if (authBusyRef.current) {
        setAuthBusy(false);
        setAuthError(
          event?.reason?.message || 'Nastala neočakávaná chyba pri prihlasovaní.'
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && cameraModalOpenRef.current) {
        closeCameraExperience();
        return;
      }
      if (document.visibilityState === 'visible' && authBusyRef.current) {
        setTimeout(() => {
          if (authBusyRef.current && auth.currentUser) {
            setAuthBusy(false);
          }
        }, 1500);
      }
    };

    const nativeCameraInput = document.getElementById('camera-capture-input');
    const galleryUploadInput = document.getElementById('gallery-upload-input');
    if (galleryUploadInput) {
      galleryUploadInput.disabled = !allowFileUploadRef.current;
    }
    const handleNativeCameraChange = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await handleCapturedFileOrBlob(file, { captureSource: 'camera' });
    };
    const handleGalleryUploadChange = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !allowFileUploadRef.current) return;
      await handleCapturedFileOrBlob(file, { captureSource: 'gallery-test' });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    netConnection?.addEventListener?.('change', handleConnectionChange);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    nativeCameraInput?.addEventListener('change', handleNativeCameraChange);
    galleryUploadInput?.addEventListener('change', handleGalleryUploadChange);

    const unsubscribeAuth = observeAuthState(
      (user) => {
        if (!mounted) return;
        setCurrentUser(user);
        if (user) {
          setAuthBusy(false);
          setAuthError(null);
          const cachedUidNick = readStoredNickname(user.uid);
          if (cachedUidNick) {
            setUserNickname(cachedUidNick);
          }
        } else {
          setNicknameModalOpen(false);
          setUserNickname(readStoredNickname(null));
        }
        setDailyQuota(
          user ? { uid: user.uid, ...getDailyQuotaSnapshot(user) } : null
        );

        if (user) {
          const uid = user.uid;
          let storedPending = '';
          try {
            storedPending = localStorage.getItem(PENDING_NICKNAME_STORAGE) || '';
          } catch {
            storedPending = '';
          }
          const pendingNick = sanitizeNickname(
            pendingNicknameRef.current || storedPending
          );

          loadUserProfile(uid)
            .then(async (profile) => {
              if (
                !mounted ||
                (auth.currentUser || currentUserRef.current)?.uid !== uid
              ) {
                return;
              }

              if (typeof profile?.fullAlbumUnlocked === 'boolean') {
                writeFullAlbumUnlocked(profile.fullAlbumUnlocked);
                setFullAlbumUnlocked(profile.fullAlbumUnlocked);
              } else if (hasStoredFullAlbumUnlocked()) {
                const cachedAlbum = readFullAlbumUnlocked();
                if (cachedAlbum) {
                  await saveUserFullAlbumUnlocked(uid, cachedAlbum);
                }
              }

              if (pendingNick) {
                setUserNickname(pendingNick);
                writeStoredNickname(uid, pendingNick);
                writePendingNickname('');
                setPendingNickname('');
                await saveUserNickname(uid, pendingNick);
                return;
              }

              const cloudNick = sanitizeNickname(profile?.nickname || '');
              if (cloudNick) {
                setUserNickname(cloudNick);
                writeStoredNickname(uid, cloudNick);
                return;
              }

              let localForUid = '';
              try {
                localForUid = sanitizeNickname(
                  localStorage.getItem(`${NICKNAME_STORAGE_PREFIX}${uid}`) || ''
                );
              } catch {
                localForUid = '';
              }
              if (localForUid) {
                setUserNickname(localForUid);
                await saveUserNickname(uid, localForUid);
                return;
              }

              const firstWord =
                String(user.displayName || '').trim().split(/\s+/)[0] || '';
              setNicknameModalInitial(sanitizeNickname(firstWord));
              setNicknameModalOpen(true);
            })
            .catch(() => {});

          const curDraft = draftRef.current;
          if (
            screenRef.current === 'analysis' &&
            curDraft &&
            (!curDraft.isEditingExisting || curDraft.isReidentifying) &&
            !curDraft.analyzing &&
            curDraft.mode === 'missing-key' &&
            curDraft.aiBase64
          ) {
            retryDraftIdentification();
          }

          fetchServerDailyQuota(user)
            .then((q) => {
              if (
                mounted &&
                q &&
                (auth.currentUser || currentUserRef.current)?.uid === user.uid
              ) {
                setDailyQuota({ uid: user.uid, ...q });
              }
            })
            .catch(() => {});
        }

        syncUserGarage(user, {
          onMachines: (syncedMachines) => {
            if (!mounted) return;
            hasSyncedOrMutatedRef.current = true;
            machinesRef.current = syncedMachines || [];
            setMachines(syncedMachines || []);
          },
          onSyncState: (info) => {
            if (!mounted) return;
            setSyncInfo(info);
          },
        }).catch(() => {});
      },
      {
        onRedirectSuccess: () => {
          if (!mounted) return;
          setAuthBusy(false);
          setAuthError(null);
          showToast('Prihlásený cez Google účet ✓');
        },
        onRedirectError: (redirectErrMsg) => {
          if (!mounted) return;
          setAuthBusy(false);
          setAuthError(redirectErrMsg);
          setSettingsModalOpen(true);
        },
      }
    );

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      netConnection?.removeEventListener?.('change', handleConnectionChange);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      nativeCameraInput?.removeEventListener('change', handleNativeCameraChange);
      galleryUploadInput?.removeEventListener('change', handleGalleryUploadChange);
      if (typeof unsubscribeAuth === 'function') unsubscribeAuth();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      stopCameraStream();
    };
  }, [
    closeCameraExperience,
    handleCapturedFileOrBlob,
    retryDraftIdentification,
    showToast,
    stopCameraStream,
  ]);

  // Zatváranie otvorených modálov klávesou Escape (zhora nadol podľa z-indexu)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (cameraModalOpen) {
        closeCameraExperience();
      } else if (captureSourceModalOpen) {
        cameraCaptureTargetRef.current = 'primary';
        setCaptureSourceModalOpen(false);
      } else if (nicknameModalOpen) {
        setNicknameModalOpen(false);
      } else if (lightboxMachine) {
        setLightboxMachine(null);
      } else if (mapModalMachine) {
        setMapModalMachine(null);
      } else if (settingsModalOpen) {
        setSettingsModalOpen(false);
        setAuthError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    cameraModalOpen,
    captureSourceModalOpen,
    closeCameraExperience,
    lightboxMachine,
    mapModalMachine,
    nicknameModalOpen,
    settingsModalOpen,
  ]);

  // =========================================================
  // NAVIGATION & CRUD HANDLERS
  // =========================================================
  const handleGoHome = useCallback(() => {
    triggerHaptic(15);
    setDraft(null);
    draftRef.current = null;
    setActiveGroup('');
    setActiveSubcategory('');
    setActiveMachineId(null);
    setScreen('home');
  }, []);

  const handleOpenGroup = useCallback((groupId) => {
    triggerHaptic(20);
    setActiveGroup(groupId);
    setActiveSubcategory('');
    setActiveMachineId(null);
    setScreen('group');
  }, []);

  const handleOpenToys = useCallback(() => {
    triggerHaptic(20);
    setActiveGroup(TOYS_GROUP.id);
    setActiveSubcategory('');
    setActiveMachineId(null);
    setScreen('toys');
  }, []);

  const handleOpenParking = useCallback(() => {
    triggerHaptic(20);
    setActiveGroup(PARKING_GROUP.id);
    setActiveSubcategory('');
    setActiveMachineId(null);
    setScreen('parking');
  }, []);

  const handleOpenCards = useCallback(() => {
    triggerHaptic(20);
    setActiveGroup('');
    setActiveSubcategory('');
    setActiveMachineId(null);
    setScreen('cards');
  }, []);

  const handleOpenSubcategory = useCallback((subName) => {
    triggerHaptic(20);
    const subMeta = getSubcategoryMeta(subName);
    setActiveGroup(subMeta.groupId);
    setActiveSubcategory(subMeta.name);
    setActiveMachineId(null);
    setScreen('subcategory');
  }, []);

  const handleOpenMachine = useCallback(
    (machineOrId) => {
      const machine =
        typeof machineOrId === 'string'
          ? machines.find((item) => item.id === machineOrId)
          : machineOrId;
      if (!machine) return;
      triggerHaptic(20);
      if (isToyRecord(machine)) {
        setActiveGroup(TOYS_GROUP.id);
        setActiveSubcategory('');
      } else {
        const subMeta = getSubcategoryMeta(machine.category);
        setActiveGroup(machine.group || subMeta.groupId);
        setActiveSubcategory(subMeta.name);
      }
      setActiveMachineId(machine.id);
      setScreen('detail');
    },
    [machines]
  );

  const handleOpenYellowMachine = useCallback(
    (machineOrId) => {
      const machine =
        typeof machineOrId === 'string'
          ? machines.find((item) => item.id === machineOrId)
          : machineOrId;
      if (!machine) return;
      triggerHaptic(20);
      setActiveGroup(PARKING_GROUP.id);
      setActiveSubcategory('');
      setActiveMachineId(machine.id);
      setScreen('detail');
    },
    [machines]
  );

  const handleBackFromDetail = useCallback(() => {
    triggerHaptic(15);
    const current = machines.find((item) => item.id === activeMachineId);
    if (current && isYellowParkedMachine(current)) {
      setActiveGroup(PARKING_GROUP.id);
      setActiveSubcategory('');
      setScreen('parking');
      return;
    }
    if (!current && activeGroup === PARKING_GROUP.id) {
      setActiveGroup(PARKING_GROUP.id);
      setActiveSubcategory('');
      setScreen('parking');
      return;
    }
    if (current && isToyRecord(current)) {
      setActiveGroup(TOYS_GROUP.id);
      setActiveSubcategory('');
      setScreen('toys');
      return;
    }
    if (current) {
      const subMeta = getSubcategoryMeta(current.category);
      setActiveGroup(current.group || subMeta.groupId);
      setActiveSubcategory(subMeta.name);
      setScreen('subcategory');
      return;
    }
    setScreen(activeSubcategory ? 'subcategory' : activeGroup ? 'group' : 'home');
  }, [activeGroup, activeMachineId, activeSubcategory, machines]);

  const handleQuickUpdateMachineMetadata = useCallback(
    async (targetMachine, updates) => {
      if (!targetMachine?.id) return;
      const wasYellow = isYellowParkedMachine(targetMachine);
      const uid =
        auth.currentUser?.uid || currentUserRef.current?.uid || null;
      const { machine: updated } = await updateMachineMetadata(
        targetMachine.id,
        updates,
        uid,
        { existingMachine: targetMachine }
      );
      hasSyncedOrMutatedRef.current = true;
      const nextMachines = machinesRef.current.map((item) =>
        item.id === updated.id ? updated : item
      );
      machinesRef.current = nextMachines;
      setMachines(nextMachines);
      if (isToyRecord(updated)) {
        setActiveGroup(TOYS_GROUP.id);
        setActiveSubcategory('');
      } else {
        const subMeta = getSubcategoryMeta(updated.category);
        setActiveGroup(updated.group || subMeta.groupId);
        setActiveSubcategory(subMeta.name);
      }
      triggerHaptic(20);
      const isSizeTierOnlyUpdate =
        updates?.sizeTierOverride !== undefined &&
        updates?.subcategoryId === undefined &&
        updates?.brand === undefined;
      showToast(
        wasYellow && !isYellowParkedMachine(updated)
          ? 'Stroj bol upravený a presunutý do Garáže ✓'
          : isSizeTierOnlyUpdate
            ? 'Veľkostná trieda stroja bola uložená ✓'
            : 'Kategória a značka boli upravené ✓'
      );
      return updated;
    },
    [showToast]
  );

  const handleEditMachine = useCallback((m, entryIndex = 0) => {
    if (!m) return;
    const isToy = isToyRecord(m);
    const resolved = normalizeTaxonomyPair(m.group, m.category, m.exactName);
    const entries = getMachineEntries(m);
    const safeIdx = Math.max(
      0,
      Math.min(Number(entryIndex) || 0, Math.max(0, entries.length - 1))
    );
    const activeEntry = entries[safeIdx] || {
      photo: m.imageUrl || m.photo,
      imageUrl: m.imageUrl || m.photo,
      thumbUrl: m.thumbUrl || '',
      imageHash: m.imageHash || '',
      location: m.location,
      lat: m.lat,
      lng: m.lng,
      gpsSource: m.gpsSource,
      createdAt: m.createdAt,
    };
    const editDraft = {
      _sessionToken: `${Date.now()}-${Math.random()}`,
      existingId: m.id,
      editingEntryIndex: safeIdx,
      isEditingExisting: true,
      isToyOrModel: isToy,
      isExactReplica: Boolean(m.isExactReplica || m.originalMachineName),
      originalMachineName: m.originalMachineName || '',
      toyManufacturer: m.toyManufacturer || '',
      toyDimensions: m.toyDimensions || '',
      legoSeries: m.legoSeries ?? null,
      legoSetNumber: m.legoSetNumber ?? null,
      legoReleaseYear: m.legoReleaseYear ?? null,
      legoInfo: m.legoInfo ?? null,
      photoDataUrl: activeEntry.imageUrl || activeEntry.photo || m.imageUrl || m.photo,
      thumbDataUrl: activeEntry.thumbUrl || m.thumbUrl || '',
      originalPhotoUrl: activeEntry.originalPhotoUrl || m.originalPhotoUrl || '',
      originalFileSize: activeEntry.originalFileSize || m.originalFileSize || null,
      originalStoragePath:
        activeEntry.originalStoragePath || m.originalStoragePath || '',
      captureSource: activeEntry.captureSource || m.captureSource || null,
      imageHash: activeEntry.imageHash || m.imageHash || '',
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
      stats: isToy
        ? []
        : normalizeMachineStats(m.stats, {
            isToy: false,
            category: resolved.category,
          }),
      aiDiagnostics:
        normalizeAiDiagnostics(activeEntry.aiDiagnostics) ||
        normalizeAiDiagnostics(m.aiDiagnostics) ||
        null,
      location: activeEntry.location || m.location || 'Poprad',
      lat: activeEntry.lat ?? m.lat ?? 49.0558,
      lng: activeEntry.lng ?? m.lng ?? 20.2986,
      gpsSource: activeEntry.gpsSource || m.gpsSource || 'GPS',
      createdAt: activeEntry.createdAt || m.createdAt,
    };
    setActiveMachineId(m.id);
    draftRef.current = editDraft;
    setDraft(editDraft);
    setScreen('analysis');
  }, []);

  const handleDeleteMachine = useCallback(
    async (m, { skipConfirm = false, fromParking = false } = {}) => {
      if (!m) return;
      const label = m.exactName || m.name || 'stroj';
      const deletingFromParking =
        fromParking ||
        isYellowParkedMachine(m) ||
        screenRef.current === 'parking' ||
        activeGroup === PARKING_GROUP.id;
      if (
        !skipConfirm &&
        !window.confirm(
          deletingFromParking
            ? `Naozaj chceš vymazať „${label}“ z Parkoviska?`
            : `Naozaj chceš vymazať „${label}“ z garáže?`
        )
      ) {
        return;
      }

      hasSyncedOrMutatedRef.current = true;
      const nextMachines = machinesRef.current.filter((item) => item.id !== m.id);
      machinesRef.current = nextMachines;
      setMachines(nextMachines);
      setActiveMachineId(null);

      if (deletingFromParking) {
        setActiveGroup(PARKING_GROUP.id);
        setActiveSubcategory('');
        setScreen('parking');
      } else {
        const { garageMachines: nextGarageMachines } =
          partitionGarageMachines(nextMachines);
        if (isToyRecord(m)) {
          const remainingToys = nextGarageMachines.some((item) =>
            isToyRecord(item)
          );
          setActiveGroup(remainingToys ? TOYS_GROUP.id : '');
          setActiveSubcategory('');
          setScreen(remainingToys ? 'toys' : 'home');
        } else {
          const subMeta = getSubcategoryMeta(m.category);
          const remainingInSub = nextGarageMachines.some(
            (item) =>
              !isToyRecord(item) &&
              getSubcategoryMeta(item.category).name === subMeta.name
          );
          setActiveGroup(m.group || subMeta.groupId);
          setActiveSubcategory(remainingInSub ? subMeta.name : '');
          setScreen(remainingInSub ? 'subcategory' : 'group');
        }
      }

      let deleteResult = null;
      try {
        deleteResult = await deleteMachineFromDB(
          m,
          (auth.currentUser || currentUserRef.current)?.uid || null
        );
      } catch (err) {
        deleteResult = {
          status: 'error',
          message: err?.message || 'Nepodarilo sa vymazať záznam z cloudu.',
        };
      }

      if (deleteResult?.status === 'error') {
        const errMsg =
          deleteResult.message || 'Nepodarilo sa vymazať záznam z cloudu.';
        setSyncInfo({ state: 'error', message: errMsg });
        showToast(`Chyba cloudu: ${errMsg}`);
      } else if (deleteResult?.status === 'queued') {
        setSyncInfo({
          state: 'syncing',
          message:
            deleteResult.message ||
            '⏳ Zmazanie sa zosynchronizuje s účtom po obnovení pripojenia.',
        });
        showToast('Stroj odstránený (zosynchronizuje sa po pripojení)');
      } else {
        showToast('Stroj bol odstránený');
      }
    },
    [activeGroup, showToast]
  );

  const handleDeleteMachineEntry = useCallback(
    async (m, entryIndex) => {
      if (!m) return;
      const updated = removeEntryFromMachine(m, entryIndex);
      if (!updated) {
        await handleDeleteMachine(m, { skipConfirm: true });
        return;
      }

      hasSyncedOrMutatedRef.current = true;
      const optimisticMachines = machinesRef.current.map((item) =>
        item.id === updated.id ? updated : item
      );
      machinesRef.current = optimisticMachines;
      setMachines(optimisticMachines);

      const activeUser = auth.currentUser || currentUserRef.current;
      let entryResult = null;
      try {
        entryResult = await deleteMachineEntryFromDB(
          m,
          entryIndex,
          activeUser?.uid || null
        );
      } catch (err) {
        entryResult = {
          deletedWholeMachine: false,
          machine: updated,
          status: 'error',
          message:
            err?.message ||
            'Fotka bola odstránená lokálne (synchronizácia s cloudom zlyhala).',
        };
      }

      if (entryResult?.machine) {
        const syncedMachines = machinesRef.current.map((item) =>
          item.id === entryResult.machine.id ? entryResult.machine : item
        );
        machinesRef.current = syncedMachines;
        setMachines(syncedMachines);
      }

      if (entryResult?.status === 'error') {
        const errMsg =
          entryResult.message || 'Nepodarilo sa zosynchronizovať zmazanie fotky.';
        setSyncInfo({ state: 'error', message: errMsg });
        showToast(`Chyba cloudu: ${errMsg}`);
      } else if (entryResult?.status === 'queued') {
        setSyncInfo({
          state: 'syncing',
          message:
            entryResult.message ||
            '⏳ Zmazanie fotky sa zosynchronizuje po obnovení pripojenia.',
        });
        showToast('Fotka odstránená (zosynchronizuje sa po pripojení)');
      } else {
        showToast('Fotka bola odstránená z galérie');
      }
    },
    [handleDeleteMachine, showToast]
  );

  const handleClearGarage = useCallback(async () => {
    const currentSnapshot = machinesRef.current;
    if (
      currentSnapshot.length > 0 &&
      !window.confirm('Naozaj chceš vymazať všetky stroje z garáže?')
    ) {
      return;
    }

    hasSyncedOrMutatedRef.current = true;
    machinesRef.current = [];
    setMachines([]);
    setActiveGroup('');
    setActiveSubcategory('');
    setActiveMachineId(null);
    setSettingsModalOpen(false);
    setScreen('home');

    let clearResult = null;
    try {
      clearResult = await clearAllMachinesFromDB(
        (auth.currentUser || currentUserRef.current)?.uid || null,
        currentSnapshot
      );
    } catch (err) {
      clearResult = {
        status: 'error',
        message: err?.message || 'Vymazanie v cloude zlyhalo, vymazané lokálne.',
      };
    }

    if (clearResult?.status === 'error') {
      const errMsg =
        clearResult.message || 'Vymazanie garáže v cloude zlyhalo.';
      setSyncInfo({ state: 'error', message: errMsg });
      showToast(`Chyba cloudu: ${errMsg}`);
    } else if (clearResult?.status === 'queued') {
      setSyncInfo({
        state: 'syncing',
        message:
          clearResult.message ||
          '⏳ Vyprázdnenie garáže sa zosynchronizuje po obnovení pripojenia.',
      });
      showToast('Garáž vyprázdnená (zosynchronizuje sa po pripojení)');
    } else {
      showToast('Garáž bola vyprázdnená');
    }
  }, [showToast]);

  const handleSettingsClose = useCallback(
    async (saved = false) => {
      setSettingsModalOpen(false);
      setAuthError(null);
      if (saved === true) {
        const curDraft = draftRef.current;
        if (
          screenRef.current === 'analysis' &&
          curDraft &&
          (!curDraft.isEditingExisting || curDraft.isReidentifying) &&
          curDraft.aiBase64 &&
          (getGeminiApiKey() || auth.currentUser || currentUserRef.current)
        ) {
          await retryDraftIdentification();
        }
      }
    },
    [retryDraftIdentification]
  );

  // =========================================================
  // DERIVED VIEW DATA
  // =========================================================
  const activeUser = auth.currentUser || currentUser;
  const activeUid = activeUser?.uid || null;
  const cardsStudioAvailable = isCardsStudioAvailable({ user: activeUser });

  const handleOpenCardsStudio = useCallback(() => {
    if (!cardsStudioAvailable) return;
    triggerHaptic(18);
    setSettingsModalOpen(false);
    setDraft(null);
    draftRef.current = null;
    setScreen('cards-studio');
  }, [cardsStudioAvailable]);

  const { garageMachines, yellowMachines } = useMemo(
    () => partitionGarageMachines(machines),
    [machines]
  );

  const progressionStateRef = useRef(progressionState);
  useEffect(() => {
    progressionStateRef.current = progressionState;
  }, [progressionState]);

  useEffect(() => {
    let cancelled = false;
    const localInitial = readLocalProgressionState(activeUid);
    setProgressionState(localInitial);
    progressionStateRef.current = localInitial;

    loadProgressionStateFromDB(activeUid).then((loaded) => {
      if (cancelled || !loaded) return;
      setProgressionState(loaded);
      progressionStateRef.current = loaded;
    });

    const unsubscribe = activeUid
      ? subscribeProgressionState(activeUid, (cloudState) => {
          if (cancelled || !cloudState) return;
          setProgressionState(cloudState);
          progressionStateRef.current = cloudState;
        })
      : () => {};

    return () => {
      cancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [activeUid]);

  const effectiveCrews = useMemo(
    () =>
      autoPairFreeMachines(garageMachines, progressionState.crews, [], {
        excludedMachineIds: progressionState.heldFreeMachineIds,
      }),
    [garageMachines, progressionState.crews, progressionState.heldFreeMachineIds]
  );

  const persistProgressionUpdate = useCallback(
    (nextCrews, nextHeldFreeIds) => {
      const prev = progressionStateRef.current || createDefaultProgressionState();
      const nextState = normalizeProgressionState(
        {
          ...prev,
          crews: nextCrews,
          heldFreeMachineIds: nextHeldFreeIds,
          updatedAt: Date.now(),
        },
        garageMachines
      );
      progressionStateRef.current = nextState;
      setProgressionState(nextState);
      const uid = (auth.currentUser || currentUserRef.current)?.uid || null;
      saveProgressionStateToDB(nextState, uid, {
        activeMachines: garageMachines,
      }).catch(() => {});
      return nextState;
    },
    [garageMachines]
  );

  const handleDissolveCrew = useCallback(
    (crewId) => {
      const res = dissolveCrew(effectiveCrews, crewId);
      if (!res.ok) {
        if (res.reason === 'locked_on_building') {
          showToast('Čata je nasadená na stavbe a nedá sa rozpustiť.');
        }
        return res;
      }
      const prevHeld = progressionStateRef.current?.heldFreeMachineIds || [];
      const nextHeld = [...new Set([...prevHeld, ...res.freedMachineIds])];
      persistProgressionUpdate(res.crews, nextHeld);
      triggerHaptic(18);
      showToast('Čata bola rozpustená, stroje sú teraz voľné.');
      return res;
    },
    [effectiveCrews, persistProgressionUpdate, showToast]
  );

  const handleAssignOrMoveMachine = useCallback(
    ({ cardId, slotIndex, machineId, draftSlotMachineIds = [] }) => {
      const res = assignOrMoveMachineToCard(effectiveCrews, garageMachines, {
        cardId,
        slotIndex,
        machineId,
        draftSlotMachineIds,
      });
      if (!res.ok) {
        if (res.reason === 'locked_on_building') {
          showToast('Stroj je zamknutý v čate na stavbe.');
        }
        return res;
      }

      const prevHeld = progressionStateRef.current?.heldFreeMachineIds || [];
      const usedInNewCrew = new Set(res.createdCrew?.machineIds || []);
      const nextHeld = [
        ...new Set([
          ...prevHeld.filter((id) => !usedInNewCrew.has(id)),
          ...(res.freedMachineIds || []).filter((id) => !usedInNewCrew.has(id)),
        ]),
      ];

      persistProgressionUpdate(res.crews, nextHeld);
      triggerHaptic(22);
      if (res.completed) {
        showToast(
          res.movedFromCrew
            ? 'Stroj bol presunutý a nová čata je poskladaná! ✓'
            : 'Nová čata bola poskladaná! ✓'
        );
      } else if (res.movedFromCrew) {
        showToast('Stroj bol uvoľnený z pôvodnej čaty do slotu.');
      }
      return res;
    },
    [effectiveCrews, garageMachines, persistProgressionUpdate, showToast]
  );

  const handleAutoPairFreeCrews = useCallback(() => {
    const repaired = autoPairFreeMachines(garageMachines, effectiveCrews, []);
    persistProgressionUpdate(repaired, []);
    triggerHaptic(18);
    showToast('Voľné stroje boli automaticky dopárované ✓');
  }, [effectiveCrews, garageMachines, persistProgressionUpdate, showToast]);

  const handleToggleFullAlbumUnlocked = useCallback(
    async (nextUnlocked) => {
      const saved = writeFullAlbumUnlocked(nextUnlocked);
      setFullAlbumUnlocked(saved);
      const uid =
        auth.currentUser?.uid || currentUserRef.current?.uid || null;
      if (uid) {
        await saveUserFullAlbumUnlocked(uid, saved);
      }
      triggerHaptic(16);
      showToast(
        saved
          ? `Plný album (${ALL_CARDS.length} kariet) je odomknutý ✓`
          : 'Režim 5 kariet zadarmo + Trezor zapnutý'
      );
    },
    [showToast]
  );

  const unlockedCrewCardsCount = useMemo(
    () =>
      summarizeAllCardsForGarage(garageMachines, effectiveCrews, [], {
        autoPair: false,
        fullAlbumUnlocked,
      }).unlockedTotalCount,
    [garageMachines, effectiveCrews, fullAlbumUnlocked]
  );

  const activeGroupObj = useMemo(
    () => getGroupById(activeGroup) || CATEGORY_GROUPS[0],
    [activeGroup]
  );

  const subcategoryMachines = useMemo(() => {
    if (!activeSubcategory) return [];
    const targetName = getSubcategoryMeta(activeSubcategory).name;
    return garageMachines.filter(
      (m) => !isToyRecord(m) && getSubcategoryMeta(m.category).name === targetName
    );
  }, [activeSubcategory, garageMachines]);

  const toyMachines = useMemo(
    () => garageMachines.filter((m) => isToyRecord(m)),
    [garageMachines]
  );

  const activeMachine = useMemo(
    () => machines.find((m) => m.id === activeMachineId) || null,
    [activeMachineId, machines]
  );

  const activeSubMeta = useMemo(
    () => (activeSubcategory ? getCategoryVisual(activeSubcategory) : null),
    [activeSubcategory]
  );

  const draftExistingMatch = useMemo(() => {
    if (!draft || draft.isEditingExisting || draft.analyzing) return null;
    return findMatchingExistingMachine(machines, draft);
  }, [draft, machines]);

  const renderMainScreen = () => {
    if (screen === 'analysis' && draft) {
      const resolveDraftExitScreen = () =>
        draft.fromParking
          ? 'parking'
          : draft.isEditingExisting
          ? 'detail'
          : draft.parkingId
          ? 'parking'
          : 'home';
      return (
        <AnalyzeModal
          draft={draft}
          existingMatch={draftExistingMatch}
          activeUser={activeUser}
          dailyQuota={dailyQuota}
          authBusy={authBusy}
          isOnline={isOnline}
          onUpdateDraft={(patch) => {
            setDraft((prev) => {
              if (!prev) return prev;
              const next = { ...prev, ...patch };
              draftRef.current = next;
              return next;
            });
          }}
          onBack={() => {
            cameraCaptureTargetRef.current = 'primary';
            const backScreen = resolveDraftExitScreen();
            draftRef.current = null;
            setDraft(null);
            setScreen(backScreen);
          }}
          onSave={(preparedMedia, draftPatch) => {
            const baseDraft = draftRef.current || draft;
            const merged =
              draftPatch && typeof draftPatch === 'object'
                ? { ...baseDraft, ...draftPatch }
                : baseDraft;
            return persistDraftMachineAndOpenDetail(merged, preparedMedia || {});
          }}
          onParkWithoutAi={handleParkDraftWithoutAi}
          onReplaceDuplicate={handleReplaceDuplicatePhoto}
          onAddSecondaryPhoto={openSecondaryPhotoCamera}
          onCancel={() => {
            triggerHaptic(15);
            cameraCaptureTargetRef.current = 'primary';
            const nextScreen = resolveDraftExitScreen();
            draftRef.current = null;
            setDraft(null);
            setScreen(nextScreen);
          }}
          onRetake={() => {
            triggerHaptic(22);
            const nextScreen = resolveDraftExitScreen();
            draftRef.current = null;
            setDraft(null);
            setScreen(nextScreen);
            openCameraExperience();
          }}
          onRetryAi={retryDraftIdentification}
          onGoogleLogin={() => handleGoogleSignIn({ preferRedirect: false })}
          onPreviewMap={() => {
            setMapModalMachine({
              exactName: draft.exactName,
              photo: draft.photoDataUrl,
              imageUrl: draft.photoDataUrl,
              thumbUrl: draft.thumbDataUrl || '',
              location: draft.location,
              lat: draft.lat,
              lng: draft.lng,
              gpsSource: draft.gpsSource,
              colorHex: draft.colorHex,
            });
          }}
        />
      );
    }

    if (screen === 'detail' && activeMachine) {
      return (
        <MachineDetailModal
          machine={activeMachine}
          isOnline={isOnline}
          reidentifying={reidentifyingMachineId === activeMachine.id}
          onOpenCardsStudio={cardsStudioAvailable ? handleOpenCardsStudio : null}
          onBack={handleBackFromDetail}
          onOpenLightbox={(m, idx = 0) => {
            setLightboxInitialIndex(idx);
            setLightboxMachine(m || activeMachine);
          }}
          onOpenMap={(m, activeEntry) => {
            triggerHaptic(20);
            const target = m || activeMachine;
            setMapModalMachine(
              activeEntry
                ? {
                    ...target,
                    photo: activeEntry.imageUrl || activeEntry.photo || target.imageUrl || target.photo,
                    imageUrl: activeEntry.imageUrl || activeEntry.photo || target.imageUrl || target.photo,
                    thumbUrl: activeEntry.thumbUrl || target.thumbUrl || '',
                    location: activeEntry.location || target.location,
                    lat: activeEntry.lat ?? target.lat,
                    lng: activeEntry.lng ?? target.lng,
                    gpsSource: activeEntry.gpsSource || target.gpsSource,
                  }
                : target
            );
          }}
          onSaveToGallery={(m, activeEntry) => {
            triggerHaptic(16);
            const target = m || activeMachine;
            const downloadTarget =
              activeEntry?.originalPhotoUrl ||
              target.originalPhotoUrl ||
              activeEntry?.imageUrl ||
              activeEntry?.photo ||
              target.imageUrl ||
              target.photo;
            const suffix =
              activeEntry?.originalPhotoUrl || target.originalPhotoUrl
                ? `${target.exactName || target.name || 'stroj'}-original`
                : target.exactName || target.name || 'stroj';
            savePhotoToDeviceGallery(downloadTarget, suffix, showToast);
          }}
          onEdit={(m, entryIdx = 0) =>
            handleEditMachine(m || activeMachine, entryIdx)
          }
          onUpdateMetadata={(m, updates) =>
            handleQuickUpdateMachineMetadata(m || activeMachine, updates)
          }
          onReidentify={(m, entryIdx = 0) =>
            handleReidentifyMachine(m || activeMachine, entryIdx)
          }
          onDelete={(m, opts) =>
            handleDeleteMachine(m || activeMachine, opts)
          }
          onDeleteEntry={(m, entryIdx) =>
            handleDeleteMachineEntry(m || activeMachine, entryIdx)
          }
        />
      );
    }

    if (screen === 'group' && activeGroupObj) {
      return (
        <SubcategoriesView
          group={activeGroupObj}
          machines={garageMachines}
          onBack={handleGoHome}
          onOpenSubcategory={handleOpenSubcategory}
          onOpenCamera={() => {
            triggerHaptic(22);
            openCameraExperience();
          }}
        />
      );
    }

    if (screen === 'subcategory' && activeSubMeta) {
      return (
        <MachineGrid
          backLabel={activeGroupObj?.label || 'Kategórie'}
          onBack={() => {
            triggerHaptic(15);
            setActiveSubcategory('');
            setActiveMachineId(null);
            setScreen(activeGroup ? 'group' : 'home');
          }}
          badgeLabel={activeSubMeta.label}
          badgeIconHtml={activeSubMeta.iconHtml}
          badgeBg={activeSubMeta.bg}
          badgeText={activeSubMeta.text}
          badgeLedge={activeSubMeta.ledge}
          machines={subcategoryMachines}
          emptyTitle={`Zatiaľ žiadny stroj v „${activeSubMeta.label}“`}
          emptyDescription="Odfoť skutočný stroj vonku alebo svoju hračku a pribudne priamo sem!"
          ariaLabel={`Stroje v kategórii ${activeSubMeta.label}`}
          onOpenMachine={handleOpenMachine}
          onOpenCamera={() => {
            triggerHaptic(22);
            openCameraExperience();
          }}
        />
      );
    }

    if (screen === 'toys') {
      return (
        <MachineGrid
          backLabel="Kategórie"
          onBack={handleGoHome}
          badgeLabel={TOYS_GROUP.label}
          badgeIconName={TOYS_GROUP.icon}
          badgeBg={TOYS_GROUP.bg}
          badgeText={TOYS_GROUP.text}
          badgeLedge={TOYS_GROUP.ledge}
          machines={toyMachines}
          emptyTitle="Zatiaľ žiadne hračky"
          emptyDescription="Odfoť svoje obľúbené modely bagrov, nákladiakov alebo traktorov — pribudnú priamo sem!"
          emptyCtaLabel="Pridať hračku"
          ariaLabel="Moje hračky a modely"
          onOpenMachine={handleOpenMachine}
          onOpenCamera={() => {
            triggerHaptic(22);
            openCameraExperience();
          }}
        />
      );
    }

    if (screen === 'parking') {
      return (
        <ParkingView
          items={parkedPhotos}
          yellowMachines={yellowMachines}
          isOnline={isOnline}
          wifiStatus={wifiStatus}
          batchRunning={parkingBatchRunning}
          batchProgress={parkingBatchProgress}
          activeItemId={currentlyIdentifyingId}
          currentlyIdentifyingId={currentlyIdentifyingId}
          reidentifyingMachineId={reidentifyingMachineId}
          autoIdentifying={autoIdentifying}
          onBack={handleGoHome}
          onIdentifyAll={() => {
            triggerHaptic(22);
            identifyAllParkedPhotos();
          }}
          onIdentifySingle={(id) => {
            triggerHaptic(20);
            identifySingleParkedPhoto(id);
          }}
          onConfirmToGarage={(id) => {
            triggerHaptic(24);
            confirmParkedPhotoToGarage(id);
          }}
          onSaveToGallery={(item) => {
            const targetPhoto = item?.originalBlob || item?.photoDataUrl;
            if (!targetPhoto) return;
            triggerHaptic(16);
            savePhotoToDeviceGallery(
              targetPhoto,
              item.pendingConfirmDraft?.exactName || 'zaparkovany-stroj',
              showToast
            );
          }}
          onDeleteItem={async (id) => {
            triggerHaptic(16);
            await removeParkedPhotoById(id);
            showToast('Fotka bola odstránená z Parkoviska');
          }}
          onOpenYellowMachine={handleOpenYellowMachine}
          onReidentifyYellowMachine={(machine) =>
            handleReidentifyMachine(machine, 0, { fromParking: true })
          }
          onDeleteYellowMachine={(machine) =>
            handleDeleteMachine(machine, { fromParking: true })
          }
          onOpenCamera={() => {
            triggerHaptic(22);
            openCameraExperience();
          }}
        />
      );
    }

    if (screen === 'cards-studio' && cardsStudioAvailable) {
      return (
        <Suspense
          fallback={
            <main className="flex-1 flex items-center justify-center text-sm font-extrabold text-muted">
              Načítavam Štúdio kariet...
            </main>
          }
        >
          <CardsStudioView onBack={handleGoHome} onToast={showToast} />
        </Suspense>
      );
    }

    if (screen === 'cards') {
      return (
        <CardsView
          machines={garageMachines}
          crews={effectiveCrews}
          fullAlbumUnlocked={fullAlbumUnlocked}
          heldFreeMachineIds={progressionState.heldFreeMachineIds}
          onDissolveCrew={handleDissolveCrew}
          onAssignOrMoveMachine={handleAssignOrMoveMachine}
          onAutoPairFree={handleAutoPairFreeCrews}
          onBack={handleGoHome}
        />
      );
    }

    return (
      <HomeGrid
        machines={garageMachines}
        parkedCount={parkedPhotos.length + yellowMachines.length}
        cardsCount={unlockedCrewCardsCount}
        cardsTotal={ALL_CARDS.length}
        isOnline={isOnline}
        onOpenGroup={handleOpenGroup}
        onOpenCards={handleOpenCards}
        onOpenToys={handleOpenToys}
        onOpenParking={handleOpenParking}
        onOpenCamera={() => {
          triggerHaptic(22);
          openCameraExperience();
        }}
      />
    );
  };

  const handleSplashFinish = useCallback(() => {
    try {
      sessionStorage.setItem('splashShown', '1');
    } catch {
      // Ignore storage restrictions
    }
    setShowSplash(false);
  }, []);

  return (
    <>
      {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
      <div className="app-shell">
      <Header
        theme={theme}
        user={activeUser}
        userNickname={userNickname}
        machines={garageMachines}
        onGoHome={handleGoHome}
        onOpenCamera={() => {
          triggerHaptic(22);
          openCameraExperience();
        }}
        onToggleTheme={() => {
          triggerHaptic(16);
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        }}
        onOpenSettings={() => {
          triggerHaptic(18);
          setAuthError(null);
          setSettingsModalOpen(true);
        }}
      />

      {renderMainScreen()}

      {mapModalMachine && (
        <Suspense
          fallback={
            <div className="absolute inset-0 z-[60] bg-[#0a0c10]/92 backdrop-blur-md flex items-center justify-center text-brand-yellow font-black text-[0.95rem]">
              Načítavam mapu...
            </div>
          }
        >
          <MapModal
            machine={mapModalMachine}
            onClose={() => setMapModalMachine(null)}
          />
        </Suspense>
      )}

      {lightboxMachine && (
        <PhotoLightboxModal
          machine={lightboxMachine}
          initialIndex={lightboxInitialIndex}
          onClose={() => setLightboxMachine(null)}
          onDownloadOriginal={(url, label) => {
            triggerHaptic(16);
            savePhotoToDeviceGallery(
              url,
              `${label || 'stroj'}-original`,
              showToast
            );
          }}
        />
      )}

      {settingsModalOpen && (
        <SettingsModal
          theme={theme}
          user={activeUser}
          userNickname={userNickname}
          pendingNickname={pendingNickname}
          machines={garageMachines}
          dailyQuota={dailyQuota}
          syncInfo={syncInfo}
          authBusy={authBusy}
          authError={authError}
          testFileUploadFeatureEnabled={testFileUploadFeatureEnabled}
          allowFileUpload={allowFileUpload}
          onToggleAllowFileUpload={handleToggleAllowFileUpload}
          fullAlbumUnlocked={fullAlbumUnlocked}
          onToggleFullAlbumUnlocked={handleToggleFullAlbumUnlocked}
          cardsStudioAvailable={cardsStudioAvailable}
          onOpenCardsStudio={cardsStudioAvailable ? handleOpenCardsStudio : null}
          onClose={handleSettingsClose}
          onSetTheme={(nextTheme) => setTheme(nextTheme)}
          onGoogleLogin={handleGoogleSignIn}
          onGoogleLogout={handleGoogleLogout}
          onSaveNickname={persistUserNickname}
          onChangePendingNickname={(val) => {
            const clean = writePendingNickname(val);
            setPendingNickname(clean);
          }}
          onClearGarage={handleClearGarage}
          onToast={showToast}
        />
      )}

      {nicknameModalOpen && (
        <NicknameModal
          initialValue={nicknameModalInitial}
          machines={garageMachines}
          onSave={async (val) => {
            const clean = await persistUserNickname(val);
            triggerHaptic(22);
            setNicknameModalOpen(false);
            showToast(
              clean ? `Vitaj, ${clean}! ⭐` : 'Vitaj v Garáži strojov!'
            );
          }}
          onSkip={() => {
            triggerHaptic(15);
            setNicknameModalOpen(false);
          }}
        />
      )}

      {captureSourceModalOpen && allowFileUpload && (
        <div
          id="capture-source-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Vybrať spôsob pridania fotky"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              cameraCaptureTargetRef.current = 'primary';
              setCaptureSourceModalOpen(false);
            }
          }}
          className="absolute inset-0 z-[72] bg-[#0a0c10]/85 backdrop-blur-sm flex items-end justify-center px-[18px] pb-[calc(22px+env(safe-area-inset-bottom,0px))]"
        >
          <div className="w-full max-w-[420px] bg-surface rounded-[26px] p-5 flex flex-col gap-3 shadow-2xl border border-elevated">
            <div className="flex items-center justify-center gap-2">
              <h3 className="m-0 text-[1.1rem] font-black text-heading text-center">
                Ako chceš pridať fotku stroja?
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-brand-yellow border border-amber-400/45 text-[0.68rem] font-black shrink-0">
                TEST
              </span>
            </div>
            <p className="m-0 text-[0.8rem] font-bold text-muted text-center">
              Nahrávanie zo súboru je dočasne zapnuté na testovanie (dá sa
              vypnúť v Nastaveniach).
            </p>
            <button
              id="btn-source-camera"
              type="button"
              onClick={() => {
                triggerHaptic(20);
                openCameraDirect();
              }}
              className="w-full min-h-[54px] border-0 rounded-[18px] px-4 text-[0.98rem] font-black cursor-pointer btn-3d-orange inline-flex items-center justify-center gap-2"
            >
              <SvgIcon name="ui-camera" className="w-6 h-6" />
              <span>Odfotiť kamerou</span>
            </button>
            <button
              id="btn-source-file"
              type="button"
              onClick={() => {
                triggerHaptic(18);
                openFilePickerUpload();
              }}
              className="w-full min-h-[54px] border-0 rounded-[18px] px-4 text-[0.98rem] font-black cursor-pointer btn-3d-yellow inline-flex items-center justify-center gap-2"
            >
              <SvgIcon name="ui-photo-library" className="w-6 h-6" />
              <span>Vybrať fotku z PC / telefónu</span>
            </button>
            <button
              id="btn-source-cancel"
              type="button"
              onClick={() => {
                cameraCaptureTargetRef.current = 'primary';
                setCaptureSourceModalOpen(false);
              }}
              className="w-full min-h-[44px] border-0 rounded-[16px] bg-elevated text-muted text-[0.88rem] font-extrabold cursor-pointer"
            >
              Zrušiť
            </button>
          </div>
        </div>
      )}

      {cameraModalOpen && (
        <LiveCameraModal
          stream={cameraStream}
          isOnline={isOnline}
          facingMode={cameraFacingMode}
          error={cameraError}
          initializing={cameraInitializing}
          capturing={cameraCapturing}
          hasMultiple={cameraHasMultiple}
          allowFileUpload={allowFileUpload}
          onClose={() => {
            triggerHaptic(14);
            closeCameraExperience();
          }}
          onRetry={() => {
            triggerHaptic(18);
            openCameraDirect();
          }}
          onFlip={() => {
            triggerHaptic(16);
            flipLiveCamera();
          }}
          onCapture={(videoEl, streamArg) => {
            triggerHaptic(26);
            captureFrameFromLiveCamera(videoEl, streamArg);
          }}
          onPickFromFile={() => {
            triggerHaptic(18);
            openFilePickerUpload();
          }}
        />
      )}

      {toastMessage && (
        <div
          id="app-toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-full bg-[#11151d]/95 text-brand-yellow text-[0.86rem] font-extrabold shadow-2xl border border-brand-yellow/35 max-w-[90vw] text-center pointer-events-none animate-toast-in"
        >
          {toastMessage}
        </div>
      )}
      </div>
    </>
  );
}
