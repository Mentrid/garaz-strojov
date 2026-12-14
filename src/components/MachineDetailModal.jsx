import React, { useEffect, useRef, useState } from 'react';
import {
  CATEGORY_GROUPS,
  TOYS_GROUP,
  resolveSubcategoryById,
  getMachineEntries,
  normalizeMachineStats,
  normalizeLegoMetadata,
  getIdentificationMatchStatus,
  sanitizeCandidateModelList,
  buildCandidateSelectionUpdate,
} from '../categories.js';
import { getCategoryVisual, getGroupVisual } from '../icons.js';
import { getMachineSizeTierInfo } from '../cards.js';
import {
  isToyRecord,
  buildSwatchStyleObj,
  formatShortTimestamp,
  formatFileSizeMb,
  resolveMachinePhotoForLightbox,
} from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';
import AiDiagnosticsPanel from './AiDiagnosticsPanel.jsx';

function clampZoom(val) {
  return Math.max(1, Math.min(5, val));
}

function touchDistance(t1, t2) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function PhotoLightboxModal({
  machine,
  initialIndex = 0,
  onClose,
  onDownloadOriginal,
}) {
  const entries = getMachineEntries(machine);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [naturalDims, setNaturalDims] = useState({ width: 0, height: 0 });
  const [originalLoadedUrl, setOriginalLoadedUrl] = useState('');
  const [originalErrorUrl, setOriginalErrorUrl] = useState('');

  const imgRef = useRef(null);
  const stageRef = useRef(null);
  const gestureRef = useRef({
    mode: 'idle',
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    pinchStartDist: 0,
    pinchStartScale: 1,
    moved: false,
    lastTapAt: 0,
  });

  useEffect(() => {
    setActiveIndex(
      Math.max(0, Math.min(initialIndex, Math.max(0, entries.length - 1)))
    );
  }, [machine?.id, initialIndex, entries.length]);

  // Reset zoom/pan when changing photo or machine
  useEffect(() => {
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
    setNaturalDims({ width: 0, height: 0 });
  }, [machine?.id, activeIndex]);

  useEffect(() => {
    if (!machine) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (entries.length <= 1 || zoomScale > 1.05) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : entries.length - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveIndex((prev) => (prev < entries.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [machine, entries.length, onClose, zoomScale]);

  if (!machine) return null;

  const safeIdx = Math.max(0, Math.min(activeIndex, Math.max(0, entries.length - 1)));
  const photoSource = resolveMachinePhotoForLightbox(machine, safeIdx);
  const activeEntry = photoSource.activeEntry || {
    photo: machine.photo,
    imageUrl: machine.imageUrl,
    location: machine.location,
    createdAt: machine.createdAt,
  };

  const exactName = machine.exactName || machine.name || 'Stroj';
  const tsLabel = formatShortTimestamp(activeEntry.createdAt);
  const hasOriginal = Boolean(
    photoSource.originalPhotoUrl &&
      originalErrorUrl !== photoSource.originalPhotoUrl
  );
  const activeFullSrc = hasOriginal
    ? photoSource.originalPhotoUrl
    : photoSource.fallbackPhotoUrl;
  const isDownloadingOriginal = Boolean(
    hasOriginal &&
      photoSource.originalPhotoUrl !== photoSource.fallbackPhotoUrl &&
      originalLoadedUrl !== photoSource.originalPhotoUrl
  );
  const sizeLabel = formatFileSizeMb(photoSource.originalFileSize);

  const goPrev = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : entries.length - 1));
  };
  const goNext = () => {
    setActiveIndex((prev) => (prev < entries.length - 1 ? prev + 1 : 0));
  };

  const compute100PercentScale = () => {
    const imgEl = imgRef.current;
    if (imgEl && imgEl.naturalWidth > 0 && imgEl.clientWidth > 0) {
      const ratio = imgEl.naturalWidth / imgEl.clientWidth;
      return clampZoom(ratio > 1.25 ? ratio : 2.2);
    }
    return 2.2;
  };

  const toggleZoom100 = () => {
    if (zoomScale > 1.05) {
      setZoomScale(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoomScale(compute100PercentScale());
      setPan({ x: 0, y: 0 });
    }
  };

  const handleStageTouchStart = (e) => {
    const touches = e.touches;
    if (!touches || touches.length === 0) return;

    if (touches.length >= 2) {
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'pinch',
        pinchStartDist: Math.max(10, touchDistance(touches[0], touches[1])),
        pinchStartScale: zoomScale,
        moved: true,
      };
      return;
    }

    const t = touches[0];
    gestureRef.current = {
      ...gestureRef.current,
      mode: zoomScale > 1.05 ? 'pan' : 'swipe',
      startX: t.clientX,
      startY: t.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
  };

  const handleStageTouchMove = (e) => {
    const touches = e.touches;
    if (!touches || touches.length === 0) return;
    const g = gestureRef.current;

    if (g.mode === 'pinch' && touches.length >= 2) {
      const dist = touchDistance(touches[0], touches[1]);
      const nextScale = clampZoom((dist / g.pinchStartDist) * g.pinchStartScale);
      setZoomScale(nextScale);
      if (nextScale <= 1.02) {
        setPan({ x: 0, y: 0 });
      }
      g.moved = true;
      return;
    }

    if (g.mode === 'pan' && touches.length === 1) {
      const dx = touches[0].clientX - g.startX;
      const dy = touches[0].clientY - g.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        g.moved = true;
      }
      setPan({ x: g.startPanX + dx, y: g.startPanY + dy });
    }
  };

  const handleStageTouchEnd = (e) => {
    const g = gestureRef.current;
    if (g.mode === 'pinch') {
      if ((e.touches?.length || 0) < 2) {
        g.mode = 'idle';
        if (zoomScale <= 1.05) {
          setZoomScale(1);
          setPan({ x: 0, y: 0 });
        }
      }
      return;
    }

    const endTouch = e.changedTouches?.[0];
    if (g.mode === 'swipe' && endTouch && entries.length > 1) {
      const dx = endTouch.clientX - g.startX;
      const dy = endTouch.clientY - g.startY;
      if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
        g.moved = true;
        g.mode = 'idle';
        if (dx < 0) goNext();
        else goPrev();
        return;
      }
    }

    if (!g.moved && e.target === imgRef.current) {
      const now = Date.now();
      if (now - g.lastTapAt < 300) {
        g.lastTapAt = 0;
        toggleZoom100();
      } else {
        g.lastTapAt = now;
      }
    }
    g.mode = 'idle';
  };

  const handleStageMouseDown = (e) => {
    if (zoomScale <= 1.05 || e.button !== 0) return;
    e.preventDefault();
    gestureRef.current = {
      ...gestureRef.current,
      mode: 'mouse-pan',
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
  };

  const handleStageMouseMove = (e) => {
    const g = gestureRef.current;
    if (g.mode !== 'mouse-pan') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      g.moved = true;
    }
    setPan({ x: g.startPanX + dx, y: g.startPanY + dy });
  };

  const handleStageMouseUp = () => {
    if (gestureRef.current.mode === 'mouse-pan') {
      gestureRef.current.mode = 'idle';
    }
  };

  const handleStageWheel = (e) => {
    if (!e.ctrlKey && zoomScale <= 1.05 && e.deltaY > 0) return;
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    setZoomScale((prev) => {
      const next = clampZoom(prev * factor);
      if (next <= 1.02) {
        setPan({ x: 0, y: 0 });
        return 1;
      }
      return next;
    });
  };

  const handleBackdropClick = (e) => {
    if (gestureRef.current.moved) {
      gestureRef.current.moved = false;
      return;
    }
    if (e.target === e.currentTarget || e.target === stageRef.current) {
      onClose();
    }
  };

  const isZoomed = zoomScale > 1.05;
  const zoomPctLabel = `${Math.round(zoomScale * 100)} %`;

  return (
    <div
      id="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Celoobrazovkový náhľad fotografie stroja"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-[85] bg-[#05070b]/96 backdrop-blur-md flex flex-col justify-between px-4 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
    >
      {/* Horná lišta */}
      <div className="flex items-center justify-between gap-2.5 z-[3]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="text-[1rem] font-black text-white truncate">
            {exactName}
          </div>
          {entries.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[0.74rem] font-black shrink-0">
              {safeIdx + 1} / {entries.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            id="btn-lightbox-zoom"
            type="button"
            onClick={toggleZoom100}
            aria-label={isZoomed ? 'Prispôsobiť obrazovke' : 'Zobraziť v 100 % rozlíšení'}
            title={isZoomed ? 'Prispôsobiť obrazovke' : 'Priblížiť na 100 %'}
            className="border border-white/20 rounded-full bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 text-[0.78rem] font-extrabold inline-flex items-center gap-1 cursor-pointer backdrop-blur-sm"
          >
            <span>{isZoomed ? `Prispôsobiť (${zoomPctLabel})` : '🔍 100 %'}</span>
          </button>

          <button
            id="btn-lightbox-close"
            type="button"
            onClick={onClose}
            aria-label="Zavrieť náhľad"
            title="Zavrieť (Escape)"
            className="w-10 h-10 border border-white/25 rounded-full bg-white/12 hover:bg-white/25 text-white text-[1.45rem] font-black leading-none inline-flex items-center justify-center cursor-pointer shrink-0 backdrop-blur-sm"
          >
            ×
          </button>
        </div>
      </div>

      {/* Hlavná plocha obrázka s podporou priblíženia / pinch-to-zoom */}
      <div
        ref={stageRef}
        onClick={handleBackdropClick}
        onTouchStart={handleStageTouchStart}
        onTouchMove={handleStageTouchMove}
        onTouchEnd={handleStageTouchEnd}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
        onWheel={handleStageWheel}
        className={`relative flex-1 min-h-0 flex items-center justify-center py-3 select-none overflow-hidden touch-none ${
          isZoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
      >
        {entries.length > 1 && !isZoomed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Predchádzajúca fotka"
            className="absolute left-1 top-1/2 -translate-y-1/2 z-[3] w-10 h-10 rounded-full border border-white/25 bg-black/65 text-white text-[1.45rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5"
          >
            ‹
          </button>
        )}

        {/* Jemný náhľad pod originálom kým sa sťahuje veľký súbor */}
        {isDownloadingOriginal && photoSource.fallbackPhotoUrl && (
          <img
            src={photoSource.fallbackPhotoUrl}
            alt=""
            aria-hidden="true"
            className="absolute max-w-full max-h-[78dvh] rounded-[18px] object-contain opacity-65 pointer-events-none"
          />
        )}

        <img
          ref={imgRef}
          src={activeFullSrc}
          alt={exactName}
          draggable={false}
          onDoubleClick={(e) => {
            e.stopPropagation();
            toggleZoom100();
          }}
          onLoad={(e) => {
            const imgEl = e.currentTarget;
            setNaturalDims({
              width: imgEl.naturalWidth || 0,
              height: imgEl.naturalHeight || 0,
            });
            if (hasOriginal && activeFullSrc === photoSource.originalPhotoUrl) {
              setOriginalLoadedUrl(photoSource.originalPhotoUrl);
            }
          }}
          onError={() => {
            if (hasOriginal && activeFullSrc === photoSource.originalPhotoUrl) {
              setOriginalErrorUrl(photoSource.originalPhotoUrl);
            }
          }}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomScale})`,
            transition:
              gestureRef.current.mode === 'idle'
                ? 'transform 160ms ease-out, opacity 200ms ease-out'
                : 'none',
          }}
          className={`relative z-[1] max-w-full max-h-[78dvh] rounded-[18px] object-contain shadow-2xl will-change-transform ${
            isDownloadingOriginal ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {isDownloadingOriginal && (
          <div
            id="lightbox-loading-indicator"
            role="status"
            aria-live="polite"
            className="absolute z-[4] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-2 rounded-full bg-black/80 border border-white/20 text-white text-[0.8rem] font-extrabold inline-flex items-center gap-2 backdrop-blur-md pointer-events-none"
          >
            <span
              className="w-4 h-4 rounded-full border-2 border-white/30 border-t-brand-yellow animate-spin shrink-0"
              aria-hidden="true"
            />
            <span>
              Načítavam originál{sizeLabel ? ` (${sizeLabel})` : '...'}
            </span>
          </div>
        )}

        {entries.length > 1 && !isZoomed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Ďalšia fotka"
            className="absolute right-1 top-1/2 -translate-y-1/2 z-[3] w-10 h-10 rounded-full border border-white/25 bg-black/65 text-white text-[1.45rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5"
          >
            ›
          </button>
        )}
      </div>

      {/* Spodná lišta s metadátami a nenápadným tlačidlom „Stiahnuť originál“ */}
      <div className="z-[3] flex flex-col items-center gap-2 text-center">
        <div className="text-slate-300 text-[0.8rem] font-bold flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          {activeEntry.location && <span>{activeEntry.location}</span>}
          {activeEntry.location && tsLabel && <span aria-hidden="true">•</span>}
          {tsLabel && <span>{tsLabel}</span>}
          {naturalDims.width > 0 && naturalDims.height > 0 && (
            <>
              <span aria-hidden="true">•</span>
              <span className="text-slate-400">
                {naturalDims.width} × {naturalDims.height} px
              </span>
            </>
          )}
        </div>

        <div className="flex items-center justify-center flex-wrap gap-2">
          {hasOriginal && (
            <button
              id="btn-lightbox-download-original"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownloadOriginal?.(
                  photoSource.originalPhotoUrl,
                  exactName,
                  activeEntry
                );
              }}
              className="border border-white/20 rounded-full bg-white/10 hover:bg-white/20 text-slate-100 px-3.5 py-1.5 text-[0.78rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-sm"
            >
              <SvgIcon name="saveGallery" className="w-4 h-4" />
              <span>
                Stiahnuť originál{sizeLabel ? ` (${sizeLabel})` : ''}
              </span>
            </button>
          )}
          <span className="text-[0.7rem] font-bold text-slate-400">
            Dvojklik alebo 2 prsty na priblíženie
          </span>
        </div>
      </div>
    </div>
  );
}

export default function MachineDetailModal({
  machine,
  isOnline = true,
  reidentifying = false,
  onBack,
  onOpenLightbox,
  onOpenMap,
  onSaveToGallery,
  onEdit,
  onUpdateMetadata,
  onReidentify,
  onDelete,
  onDeleteEntry,
  onOpenCardsStudio = null,
}) {
  const entries = getMachineEntries(machine);
  const [activeIndex, setActiveIndex] = useState(0);
  const [deleteChoiceOpen, setDeleteChoiceOpen] = useState(false);
  const [inlineEditOpen, setInlineEditOpen] = useState(false);
  const [editSubcategoryId, setEditSubcategoryId] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [savingMetadata, setSavingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState('');
  const touchRef = useRef({ x: 0, y: 0, swiped: false });

  useEffect(() => {
    setActiveIndex(0);
    setDeleteChoiceOpen(false);
    setInlineEditOpen(false);
    setSavingMetadata(false);
    setMetadataError('');
  }, [machine?.id]);

  useEffect(() => {
    if (activeIndex >= entries.length && entries.length > 0) {
      setActiveIndex(entries.length - 1);
    }
  }, [activeIndex, entries.length]);

  useEffect(() => {
    if (!deleteChoiceOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDeleteChoiceOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [deleteChoiceOpen]);

  if (!machine) return null;

  const isToy = isToyRecord(machine);
  const meta = getCategoryVisual(machine.category);
  const groupVis = getGroupVisual(machine.group || meta.groupId);
  const currentResolvedSub =
    resolveSubcategoryById(
      machine.subcategoryId || machine.subcategoryIcon || machine.category
    ) || resolveSubcategoryById('Špeciálne stroje');

  const openInlineMetadataEditor = () => {
    setEditSubcategoryId(
      currentResolvedSub?.subcategoryId || 'sub-specialne-stroje'
    );
    setEditBrand(String(machine.brand || '').trim());
    setMetadataError('');
    setInlineEditOpen(true);
  };

  const handleSaveInlineMetadata = async (e) => {
    e?.preventDefault?.();
    if (!onUpdateMetadata || savingMetadata) return;
    const targetSub = resolveSubcategoryById(editSubcategoryId);
    if (!targetSub) {
      setMetadataError('Vyber platnú podkategóriu.');
      return;
    }
    setSavingMetadata(true);
    setMetadataError('');
    try {
      await onUpdateMetadata(machine, {
        groupId: targetSub.groupId,
        subcategoryId: targetSub.subcategoryId,
        brand: editBrand.trim(),
      });
      setInlineEditOpen(false);
    } catch (err) {
      setMetadataError(
        err?.message || 'Nepodarilo sa uložiť zmenu kategórie a značky.'
      );
    } finally {
      setSavingMetadata(false);
    }
  };
  const savedCandidateModels = sanitizeCandidateModelList(
    machine.candidateModels,
    4
  );

  const handlePickSavedCandidate = async (candidate) => {
    if (!onUpdateMetadata || savingMetadata || !candidate) return;
    setSavingMetadata(true);
    setMetadataError('');
    try {
      const patch = buildCandidateSelectionUpdate(machine, candidate);
      await onUpdateMetadata(machine, patch);
    } catch (err) {
      setMetadataError(
        err?.message || 'Nepodarilo sa potvrdiť vybraný model.'
      );
    } finally {
      setSavingMetadata(false);
    }
  };

  const sizeTierInfo = !isToy ? getMachineSizeTierInfo(machine) : null;

  const handleSelectSizeTierOverride = async (nextTier) => {
    if (!onUpdateMetadata || savingMetadata) return;
    if (nextTier !== null && nextTier !== 'small' && nextTier !== 'medium' && nextTier !== 'large') {
      return;
    }
    if (
      nextTier === null &&
      (!sizeTierInfo || sizeTierInfo.override === null)
    ) {
      return;
    }
    if (
      nextTier !== null &&
      sizeTierInfo &&
      sizeTierInfo.sizeTier === nextTier &&
      sizeTierInfo.override === nextTier
    ) {
      return;
    }
    setSavingMetadata(true);
    setMetadataError('');
    try {
      await onUpdateMetadata(machine, { sizeTierOverride: nextTier });
    } catch (err) {
      setMetadataError(
        err?.message || 'Nepodarilo sa uložiť veľkostnú triedu stroja.'
      );
    } finally {
      setSavingMetadata(false);
    }
  };

  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, entries.length - 1)));
  const activeEntry = entries[safeIndex] || {
    id: `entry-${machine.id}-0`,
    photo: machine.photo,
    location: machine.location || 'Poprad',
    lat: machine.lat,
    lng: machine.lng,
    gpsSource: machine.gpsSource || 'GPS',
    createdAt: machine.createdAt,
  };
  const matchStatus = getIdentificationMatchStatus(machine, activeEntry);
  const hasMultiplePhotos = entries.length > 1;
  const activeTimestamp = formatShortTimestamp(activeEntry.createdAt);
  const activePhotoSource = resolveMachinePhotoForLightbox(machine, safeIndex);
  const activeOriginalSizeLabel = formatFileSizeMb(
    activePhotoSource.originalFileSize
  );

  const exactName =
    machine.exactName ||
    machine.name ||
    (isToy ? 'Hračkársky stroj' : 'Pracovný stroj');
  const colorName = machine.colorName || 'Stavebná žltá';
  const shortDesc =
    machine.shortDescription ||
    machine.subtitle ||
    (isToy
      ? 'Hračkársky pracovný stroj z mojej zbierky.'
      : 'Pracovný stroj v akcii.');
  const detailedDesc = (machine.detailedDescription || machine.funFact || '').trim();
  const isReplica = Boolean(
    isToy && (machine.isExactReplica || machine.originalMachineName)
  );
  const originalMachineName = String(machine.originalMachineName || '').trim();
  const toyManufacturer = String(machine.toyManufacturer || '').trim();
  const toyDimensions = String(machine.toyDimensions || '').trim();
  const legoMeta = isToy
    ? normalizeLegoMetadata(machine, { isToyOrModel: true })
    : { legoSeries: null, legoSetNumber: null, legoReleaseYear: null, legoInfo: null };
  const machineStats = normalizeMachineStats(machine.stats, {
    isToy,
    category: machine.category,
  });

  const toyCells = [];
  if (isToy) {
    if (legoMeta.legoInfo) {
      toyCells.push({ label: 'LEGO sada', value: legoMeta.legoInfo });
    }
    if (isReplica && originalMachineName) {
      toyCells.push({ label: 'Názov originálu', value: originalMachineName });
    }
    if (toyManufacturer) {
      toyCells.push({ label: 'Výrobca hračky', value: toyManufacturer });
    }
    if (toyDimensions) {
      toyCells.push({ label: 'Rozmery hračky', value: toyDimensions });
    }
    toyCells.push({
      label: 'Podkategória',
      value: meta.label,
      iconHtml: meta.iconHtml,
    });
  }

  const goPrev = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : entries.length - 1));
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev < entries.length - 1 ? prev + 1 : 0));
  };

  const handleTouchStart = (e) => {
    if (!hasMultiplePhotos || !e.touches?.[0]) return;
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      swiped: false,
    };
  };

  const handleTouchEnd = (e) => {
    if (!hasMultiplePhotos || !e.changedTouches?.[0]) return;
    const dx = e.changedTouches[0].clientX - touchRef.current.x;
    const dy = e.changedTouches[0].clientY - touchRef.current.y;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
      touchRef.current.swiped = true;
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-[18px] pt-1 pb-2.5 shrink-0">
        <button
          id="btn-back-to-category"
          type="button"
          onClick={onBack}
          className="border-0 rounded-full bg-surface text-ink py-2 pr-3.5 pl-2.5 text-[0.9rem] font-black inline-flex items-center gap-1.5 cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-back" className="w-6 h-6" />
          <span>{isToy ? TOYS_GROUP.label : 'Späť'}</span>
        </button>

        <span
          style={{
            backgroundColor: isToy ? TOYS_GROUP.bg : meta.bg,
            color: isToy ? TOYS_GROUP.text : meta.text,
            boxShadow: `0 3px 0 ${isToy ? TOYS_GROUP.ledge : meta.ledge}`,
          }}
          className="rounded-full py-1.5 pr-3.5 pl-2.5 text-[0.86rem] font-black inline-flex items-center gap-2 max-w-[60%] truncate"
        >
          <SvgIcon html={meta.iconHtml} className="w-6 h-6" />
          <span className="truncate">{meta.label}</span>
        </span>
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] pt-1 pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
        <article
          id={`detail-card-${machine.id}`}
          className="bg-surface rounded-[28px] p-4 flex flex-col gap-3.5 surface-card-shadow"
        >
          {/* Swipe galéria fotografií stroja */}
          <div className="flex flex-col gap-2">
            <div
              role="button"
              tabIndex={0}
              aria-label={`Zväčšiť fotku ${exactName}${
                hasMultiplePhotos ? ` (${safeIndex + 1} z ${entries.length})` : ''
              }`}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onClick={() => {
                if (touchRef.current.swiped) {
                  touchRef.current.swiped = false;
                  return;
                }
                onOpenLightbox(machine, safeIndex);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenLightbox(machine, safeIndex);
                } else if (hasMultiplePhotos && e.key === 'ArrowLeft') {
                  e.preventDefault();
                  goPrev();
                } else if (hasMultiplePhotos && e.key === 'ArrowRight') {
                  e.preventDefault();
                  goNext();
                }
              }}
              className="relative w-full aspect-[4/3] rounded-[22px] overflow-hidden bg-[#0c0f14] cursor-pointer touch-pan-y select-none"
            >
              <img
                src={
                  activeEntry.imageUrl ||
                  activeEntry.photo ||
                  machine.imageUrl ||
                  machine.photo
                }
                alt={exactName}
                className="w-full h-full object-cover block"
              />

              <span
                data-detail-match-status={matchStatus.status}
                data-detail-match-dot={matchStatus.color}
                title={matchStatus.label}
                aria-label={matchStatus.label}
                className={`absolute top-2.5 right-2.5 z-[2] w-3.5 h-3.5 rounded-full ring-2 ring-black/75 shadow-[0_1px_5px_rgba(0,0,0,0.65)] ${
                  matchStatus.color === 'green' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />

              {hasMultiplePhotos && (
                <>
                  <button
                    id="btn-gallery-prev"
                    type="button"
                    aria-label="Predchádzajúca fotka"
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrev();
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 z-[2] w-9 h-9 rounded-full border border-white/30 bg-black/60 text-white text-[1.35rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5 backdrop-blur-sm active:scale-90 transition"
                  >
                    ‹
                  </button>
                  <button
                    id="btn-gallery-next"
                    type="button"
                    aria-label="Ďalšia fotka"
                    onClick={(e) => {
                      e.stopPropagation();
                      goNext();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-[2] w-9 h-9 rounded-full border border-white/30 bg-black/60 text-white text-[1.35rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5 backdrop-blur-sm active:scale-90 transition"
                  >
                    ›
                  </button>
                  <span
                    id="gallery-counter-pill"
                    className="absolute left-2.5 bottom-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[0.74rem] font-black backdrop-blur-sm"
                  >
                    {safeIndex + 1} / {entries.length}
                  </span>
                </>
              )}

              <span className="absolute right-2.5 bottom-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[0.72rem] font-extrabold backdrop-blur-sm">
                Zväčšiť fotku
              </span>
            </div>

            {/* Miniatúry a prepínanie medzi fotkami stroja */}
            {hasMultiplePhotos && (
              <div
                data-photo-switcher="true"
                aria-label="Prepínanie fotiek stroja"
                className="flex flex-col gap-2 pt-0.5"
              >
                <div className="flex items-center justify-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                  {entries.map((entry, idx) => {
                    const previewSrc = entry.imageUrl || entry.photo || '';
                    const isSelected = idx === safeIndex;
                    return (
                      <button
                        key={entry.id || idx}
                        type="button"
                        data-photo-thumb-index={idx}
                        aria-label={`Zobraziť fotku ${idx + 1} z ${entries.length}`}
                        aria-current={isSelected ? 'true' : 'false'}
                        onClick={() => setActiveIndex(idx)}
                        className={`relative w-16 h-12 rounded-[12px] overflow-hidden shrink-0 border-2 p-0 bg-[#0c0f14] cursor-pointer transition-all ${
                          isSelected
                            ? 'border-brand-yellow scale-[1.03] shadow-[0_0_0_2px_rgba(255,184,0,0.3)]'
                            : 'border-highest/80 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {previewSrc && (
                          <img
                            src={previewSrc}
                            alt={`Fotka ${idx + 1}`}
                            className="w-full h-full object-cover block"
                          />
                        )}
                        <span className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-full bg-black/75 text-white text-[0.62rem] font-black leading-none">
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-center gap-2">
                  <div className="flex items-center gap-1.5">
                    {entries.map((entry, idx) => (
                      <button
                        key={`dot-${entry.id || idx}`}
                        type="button"
                        aria-label={`Prejsť na fotku ${idx + 1}`}
                        aria-current={idx === safeIndex ? 'true' : 'false'}
                        onClick={() => setActiveIndex(idx)}
                        className={`h-2 rounded-full border-0 p-0 cursor-pointer transition-all ${
                          idx === safeIndex
                            ? 'w-5 bg-brand-yellow'
                            : 'w-2 bg-muted/45 hover:bg-muted/75'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[0.72rem] font-extrabold text-muted">
                    Klikni alebo potiahni ({safeIndex + 1}/{entries.length})
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <h2 className="m-0 text-[1.35rem] font-black leading-[1.16] tracking-[-0.02em] text-heading break-words min-w-0 flex-1">
                {exactName}
              </h2>
              {onUpdateMetadata && (
                <button
                  id="btn-inline-edit-metadata"
                  type="button"
                  onClick={() =>
                    inlineEditOpen
                      ? setInlineEditOpen(false)
                      : openInlineMetadataEditor()
                  }
                  aria-expanded={inlineEditOpen}
                  aria-label="Upraviť kategóriu a značku"
                  title="Upraviť kategóriu a značku"
                  className="shrink-0 inline-flex items-center gap-1 rounded-full bg-elevated border border-highest/90 px-2.5 py-1 text-[0.74rem] font-extrabold text-muted hover:text-ink hover:border-brand-yellow cursor-pointer transition-colors"
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d="M13.6 3.4a2.1 2.1 0 0 1 3 3L7.1 15.9l-4.1 1.1 1.1-4.1L13.6 3.4Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Upraviť</span>
                </button>
              )}
            </div>

            {inlineEditOpen && onUpdateMetadata && (
              <form
                id="inline-metadata-editor"
                data-inline-metadata-editor="true"
                onSubmit={handleSaveInlineMetadata}
                className="rounded-[18px] bg-elevated/90 border border-brand-yellow/45 p-3 flex flex-col gap-2.5"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="select-inline-subcategory"
                      className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                    >
                      Podkategória
                    </label>
                    {(() => {
                      const previewSub = resolveSubcategoryById(editSubcategoryId);
                      return previewSub ? (
                        <span className="text-[0.68rem] font-extrabold text-muted">
                          Skupina: <strong className="text-ink">{previewSub.groupLabel}</strong>
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <select
                    id="select-inline-subcategory"
                    value={editSubcategoryId}
                    onChange={(e) => setEditSubcategoryId(e.target.value)}
                    disabled={savingMetadata}
                    className="w-full rounded-[12px] border border-highest bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow"
                  >
                    {CATEGORY_GROUPS.map((grp) => (
                      <optgroup key={grp.id} label={grp.label}>
                        {grp.subcategories.map((sub) => (
                          <option key={sub.icon} value={sub.icon}>
                            {sub.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="input-inline-brand"
                    className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                  >
                    Značka
                  </label>
                  <input
                    id="input-inline-brand"
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    disabled={savingMetadata}
                    placeholder="napr. JCB, Zetor, Tatra, Wacker Neuson..."
                    className="w-full rounded-[12px] border border-highest bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                  />
                </div>

                {metadataError && (
                  <p className="m-0 text-[0.76rem] font-bold text-badge-danger">
                    {metadataError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    id="btn-inline-metadata-cancel"
                    type="button"
                    disabled={savingMetadata}
                    onClick={() => setInlineEditOpen(false)}
                    className="border-0 rounded-[12px] bg-surface text-muted px-3 py-2 text-[0.78rem] font-extrabold cursor-pointer disabled:opacity-55"
                  >
                    Zrušiť
                  </button>
                  <button
                    id="btn-inline-metadata-save"
                    type="submit"
                    disabled={savingMetadata}
                    className="border-0 rounded-[12px] px-3.5 py-2 text-[0.78rem] font-black cursor-pointer btn-3d-yellow disabled:opacity-55 disabled:cursor-wait"
                  >
                    {savingMetadata ? 'Ukladám...' : 'Uložiť zmeny'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated text-ink text-[0.78rem] font-extrabold">
                <SvgIcon html={groupVis.iconHtml} className="w-[18px] h-[18px]" />
                <span>{groupVis.label}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated text-ink text-[0.78rem] font-extrabold">
                <span
                  style={buildSwatchStyleObj(machine)}
                  className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white/35"
                />
                <span>{colorName}</span>
              </span>

              {isToy && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/18 text-badge-toy border border-violet-500/40 text-[0.76rem] font-extrabold">
                  {isReplica ? '🧸 Presná replika' : '🧸 Hračka'}
                </span>
              )}

              {isToy && legoMeta.legoInfo && (
                <span
                  data-detail-lego-badge="true"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 text-heading border border-amber-500/50 text-[0.76rem] font-black"
                >
                  <span>LEGO • {legoMeta.legoInfo}</span>
                </span>
              )}

              {sizeTierInfo && (
                <span
                  data-machine-size-tier-badge="true"
                  data-size-tier={sizeTierInfo.sizeTier}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/18 text-heading border border-amber-500/45 text-[0.76rem] font-black"
                >
                  <span>{sizeTierInfo.badgeLabel}</span>
                </span>
              )}

              {activeTimestamp && isToy && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-elevated text-muted text-[0.74rem] font-extrabold">
                  {activeTimestamp}
                </span>
              )}
            </div>

            {sizeTierInfo && onUpdateMetadata && (
              <div
                data-size-tier-switcher="true"
                className="rounded-[16px] bg-elevated/80 border border-highest/75 px-3 py-2 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                    Veľkostná trieda pre kartu
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[0.66rem] font-bold text-muted">
                      {sizeTierInfo.override ? 'Upravené ručne' : 'Určené automaticky'}
                    </span>
                    {sizeTierInfo.override && (
                      <button
                        type="button"
                        disabled={savingMetadata}
                        data-size-tier-reset="true"
                        onClick={() => handleSelectSizeTierOverride(null)}
                        className="border-0 bg-transparent p-0 text-[0.66rem] font-extrabold text-brand-yellow hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Obnoviť auto
                      </button>
                    )}
                  </div>
                </div>
                <div
                  role="group"
                  aria-label="Prepínač veľkostnej triedy stroja"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {sizeTierInfo.options.map((opt) => {
                    const isActive = sizeTierInfo.sizeTier === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={savingMetadata}
                        aria-pressed={isActive}
                        data-size-tier-option={opt.id}
                        onClick={() => handleSelectSizeTierOverride(opt.id)}
                        className={`px-2 py-1.5 rounded-[11px] text-[0.72rem] font-black border transition-colors cursor-pointer disabled:opacity-55 ${
                          isActive
                            ? 'bg-brand-yellow text-[#151921] border-amber-500 shadow-sm'
                            : 'bg-surface/90 text-ink border-highest/80 hover:border-brand-yellow/60'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {matchStatus.status === 'review' &&
            (onReidentify ||
              (savedCandidateModels.length >= 2 && onUpdateMetadata)) && (
              <div
                data-reidentify-banner="true"
                className="rounded-[18px] bg-amber-400/12 border border-amber-400/45 px-3.5 py-3 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      aria-hidden="true"
                      className="mt-1 w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                    />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="text-[0.82rem] font-black text-heading leading-tight">
                        {matchStatus.label}
                      </span>
                      <span className="text-[0.72rem] font-bold text-muted leading-snug">
                        {savedCandidateModels.length >= 2
                          ? 'Vyber správny model nižšie alebo skús fotku rozpoznať znova.'
                          : 'Skús fotku znova rozpoznať cez AI alebo údaje potvrď v úprave.'}
                      </span>
                    </div>
                  </div>
                  {onReidentify && (
                    <button
                      id="btn-reidentify-machine"
                      type="button"
                      disabled={reidentifying || savingMetadata || !isOnline}
                      onClick={() => onReidentify(machine, safeIndex)}
                      className="shrink-0 border-0 rounded-[14px] px-3.5 py-2 text-[0.8rem] font-black cursor-pointer btn-3d-yellow inline-flex items-center gap-1.5 disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <span aria-hidden="true">{reidentifying ? '⏳' : '🔄'}</span>
                      <span>
                        {reidentifying
                          ? 'Pripravujem...'
                          : !isOnline
                          ? 'Offline'
                          : 'Identifikovať znova'}
                      </span>
                    </button>
                  )}
                </div>

                {savedCandidateModels.length >= 2 && onUpdateMetadata && (
                  <div
                    data-detail-candidate-picker="true"
                    className="pt-2.5 border-t border-amber-400/30 flex flex-col gap-2"
                  >
                    <span className="text-[0.72rem] font-extrabold uppercase tracking-[0.04em] text-amber-500">
                      Možné modely — ťukni pre potvrdenie do Garáže
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {savedCandidateModels.map((cand) => (
                        <button
                          key={cand.name}
                          type="button"
                          disabled={savingMetadata || reidentifying}
                          data-detail-candidate-option={cand.name}
                          onClick={() => handlePickSavedCandidate(cand)}
                          className="w-full min-h-[46px] rounded-[14px] px-3 py-2 text-left flex flex-col items-start justify-center gap-0.5 cursor-pointer border border-amber-400/45 bg-surface hover:border-brand-yellow active:scale-[0.99] transition-all disabled:opacity-55 disabled:cursor-wait"
                        >
                          <span className="text-[0.88rem] font-black text-heading leading-tight">
                            {cand.name}
                          </span>
                          {cand.hint && (
                            <span className="text-[0.72rem] font-bold text-muted leading-snug">
                              {cand.hint}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    {metadataError && !inlineEditOpen && (
                      <p className="m-0 text-[0.75rem] font-bold text-badge-danger">
                        {metadataError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

          <div className="bg-elevated rounded-[20px] p-3.5 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                Stručný popis
              </span>
              <p className="m-0 text-[0.94rem] font-extrabold leading-[1.38] text-ink">
                {shortDesc}
              </p>
            </div>

            {isToy ? (
              <>
                {isReplica && detailedDesc && (
                  <>
                    <div className="h-px bg-white/10" />
                    <div className="flex flex-col gap-1">
                      <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                        O skutočnom stroji
                      </span>
                      <p className="m-0 text-[0.86rem] font-semibold leading-[1.45] text-ink/90">
                        {detailedDesc}
                      </p>
                    </div>
                  </>
                )}
                <div
                  className={
                    toyCells.length === 1
                      ? 'grid grid-cols-1 gap-2.5'
                      : 'grid grid-cols-2 gap-2.5'
                  }
                >
                  {toyCells.map((cell) => (
                    <div
                      key={cell.label}
                      className="bg-surface rounded-[14px] px-3 py-2.5 flex flex-col gap-0.5"
                    >
                      <span className="text-[0.66rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                        {cell.label}
                      </span>
                      <span className="text-[0.84rem] font-black text-ink inline-flex items-center gap-1.5 break-words">
                        {cell.iconHtml && (
                          <SvgIcon html={cell.iconHtml} className="w-[18px] h-[18px]" />
                        )}
                        <span>{cell.value}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="h-px bg-white/10" />
                <div className="flex flex-col gap-1">
                  <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                    Detailná charakteristika
                  </span>
                  <p className="m-0 text-[0.86rem] font-semibold leading-[1.45] text-ink/90">
                    {detailedDesc || shortDesc}
                  </p>
                </div>

                {machineStats.length > 0 && (
                  <div
                    data-detail-stats="true"
                    className="flex flex-col gap-1.5"
                  >
                    <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                      Technické parametre
                    </span>
                    <div className="bg-surface rounded-[16px] px-3.5 py-2.5 flex flex-col divide-y divide-elevated/80">
                      {machineStats.map((stat, idx) => (
                        <div
                          key={`${stat.key || idx}-${stat.label}`}
                          className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0"
                        >
                          <span className="text-[0.82rem] font-bold text-muted">
                            {stat.label}:
                          </span>
                          <span className="text-[0.86rem] font-black text-heading text-right">
                            {stat.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-surface rounded-[14px] px-3 py-2.5 flex flex-col gap-0.5">
                    <span className="text-[0.66rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                      Podkategória
                    </span>
                    <span className="text-[0.84rem] font-black text-ink inline-flex items-center gap-1.5">
                      <SvgIcon html={meta.iconHtml} className="w-[18px] h-[18px]" />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                  <div className="bg-surface rounded-[14px] px-3 py-2.5 flex flex-col gap-0.5">
                    <span className="text-[0.66rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                      Podvozok
                    </span>
                    <span className="text-[0.84rem] font-black text-ink break-words">
                      {machine.chassis || 'Stavebný podvozok'}
                    </span>
                  </div>
                  {machineStats.length === 0 && (
                    <>
                      <div className="bg-surface rounded-[14px] px-3 py-2.5 flex flex-col gap-0.5">
                        <span className="text-[0.66rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                          Hmotnosť
                        </span>
                        <span className="text-[0.84rem] font-black text-ink break-words">
                          {machine.weight || 'Neuvedená'}
                        </span>
                      </div>
                      <div className="bg-surface rounded-[14px] px-3 py-2.5 flex flex-col gap-0.5">
                        <span className="text-[0.66rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                          Výkon / Dosah
                        </span>
                        <span className="text-[0.84rem] font-black text-ink break-words">
                          {machine.capacityOrReach || machine.powerStat || 'Štandardný'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Dynamická poloha a čas aktuálne zobrazenej fotografie */}
          {!isToy && (
            <button
              id={`pos-btn-${machine.id}`}
              type="button"
              onClick={() => onOpenMap(machine, activeEntry)}
              className="w-full border-0 rounded-[18px] bg-elevated text-ink px-3.5 py-3 flex items-center justify-between gap-2.5 cursor-pointer btn-3d-pill text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <SvgIcon name="ui-map-pin" className="w-6 h-6" />
                <div className="flex flex-col min-w-0">
                  <span
                    id="detail-active-location"
                    className="text-[0.88rem] font-extrabold truncate"
                  >
                    {activeEntry.location || machine.location || 'Poprad'}
                  </span>
                  {activeTimestamp && (
                    <span
                      id="detail-active-timestamp"
                      className="text-[0.72rem] font-bold text-muted truncate"
                    >
                      Odfotené: {activeTimestamp}
                    </span>
                  )}
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-brand-yellow text-on-yellow text-[0.78rem] font-black shrink-0">
                Mapa →
              </span>
            </button>
          )}

          <AiDiagnosticsPanel
            source={activeEntry?.aiDiagnostics || machine?.aiDiagnostics}
            resetKey={`${machine.id}-${activeEntry?.id || safeIndex}`}
            onOpenCardsStudio={onOpenCardsStudio}
          />

          <div className="flex items-center justify-between flex-wrap gap-2 pt-0.5">
            <button
              id="btn-detail-save-photo"
              type="button"
              onClick={() => onSaveToGallery(machine, activeEntry)}
              title={
                activePhotoSource.hasOriginal
                  ? 'Stiahnuť originálnu fotografiu v plnom rozlíšení'
                  : 'Uložiť aktuálnu fotku do galérie mobilu'
              }
              className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SvgIcon name="saveGallery" className="w-4 h-4" />
              <span>
                {activePhotoSource.hasOriginal
                  ? `Stiahnuť originál${
                      activeOriginalSizeLabel ? ` (${activeOriginalSizeLabel})` : ''
                    }`
                  : 'Uložiť do galérie'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(machine, safeIndex)}
              className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>✎ Upraviť údaje</span>
            </button>
            <button
              id="btn-detail-delete"
              type="button"
              onClick={() => {
                if (hasMultiplePhotos) {
                  setDeleteChoiceOpen(true);
                } else {
                  onDelete(machine);
                }
              }}
              className="border-0 rounded-[14px] bg-red-500/15 text-badge-danger px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SvgIcon name="ui-trash" className="w-4 h-4" />
              <span>Vymazať</span>
            </button>
          </div>
        </article>
      </main>

      {/* Modál výberu mazania pri stroji s viacerými fotkami */}
      {deleteChoiceOpen && hasMultiplePhotos && (
        <div
          id="delete-choice-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Možnosti vymazania stroja"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteChoiceOpen(false);
          }}
          className="absolute inset-0 z-[72] bg-[#0a0c10]/85 backdrop-blur-sm flex items-end justify-center px-[18px] pb-[calc(22px+env(safe-area-inset-bottom,0px))]"
        >
          <div className="w-full bg-surface rounded-[26px] p-5 flex flex-col gap-3 shadow-2xl border border-elevated">
            <h3 className="m-0 text-[1.1rem] font-black text-heading text-center">
              Čo chceš vymazať z „{exactName}“?
            </h3>
            <p className="m-0 text-[0.82rem] font-bold text-muted text-center">
              Tento model má uložených {entries.length} fotografií.
            </p>
            <button
              id="btn-delete-single-photo"
              type="button"
              onClick={async () => {
                setDeleteChoiceOpen(false);
                await onDeleteEntry?.(machine, safeIndex);
              }}
              className="w-full min-h-[52px] border-0 rounded-[18px] bg-brand-yellow text-on-yellow px-4 text-[0.94rem] font-black cursor-pointer btn-3d-yellow"
            >
              Vymazať len túto fotku ({safeIndex + 1} / {entries.length})
            </button>
            <button
              id="btn-delete-whole-machine"
              type="button"
              onClick={async () => {
                setDeleteChoiceOpen(false);
                await onDelete(machine, { skipConfirm: true });
              }}
              className="w-full min-h-[48px] border-0 rounded-[16px] bg-red-500/15 text-badge-danger px-4 text-[0.9rem] font-black cursor-pointer"
            >
              Vymazať celý stroj (všetkých {entries.length} fotiek)
            </button>
            <button
              type="button"
              onClick={() => setDeleteChoiceOpen(false)}
              className="w-full min-h-[44px] border-0 rounded-[16px] bg-elevated text-muted text-[0.88rem] font-extrabold cursor-pointer"
            >
              Zrušiť
            </button>
          </div>
        </div>
      )}
    </>
  );
}
