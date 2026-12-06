import React, { useEffect, useRef, useState } from 'react';
import {
  TOYS_GROUP,
  getMachineEntries,
  normalizeMachineStats,
  normalizeLegoMetadata,
  getIdentificationMatchStatus,
} from '../categories.js';
import { getCategoryVisual, getGroupVisual } from '../icons.js';
import {
  isToyRecord,
  buildSwatchStyleObj,
  formatShortTimestamp,
} from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';
import AiDiagnosticsPanel from './AiDiagnosticsPanel.jsx';

export function PhotoLightboxModal({ machine, initialIndex = 0, onClose }) {
  const entries = getMachineEntries(machine);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const touchStartRef = useRef(null);

  useEffect(() => {
    setActiveIndex(
      Math.max(0, Math.min(initialIndex, Math.max(0, entries.length - 1)))
    );
  }, [machine?.id, initialIndex, entries.length]);

  useEffect(() => {
    if (!machine || entries.length <= 1) return;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : entries.length - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveIndex((prev) => (prev < entries.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [machine, entries.length]);

  if (!machine) return null;

  const safeIdx = Math.max(0, Math.min(activeIndex, Math.max(0, entries.length - 1)));
  const activeEntry = entries[safeIdx] || {
    photo: machine.photo,
    location: machine.location,
    createdAt: machine.createdAt,
  };
  const exactName = machine.exactName || machine.name || 'Stroj';
  const tsLabel = formatShortTimestamp(activeEntry.createdAt);

  const goPrev = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : entries.length - 1));
  };
  const goNext = () => {
    setActiveIndex((prev) => (prev < entries.length - 1 ? prev + 1 : 0));
  };

  return (
    <div
      id="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Zväčšená fotka stroja"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-[65] bg-[#0a0c10]/94 backdrop-blur-md flex flex-col justify-between px-[18px] pt-[calc(16px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="text-[1.05rem] font-black text-white truncate">
            {exactName}
          </div>
          {entries.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[0.76rem] font-black shrink-0">
              {safeIdx + 1} / {entries.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border-0 rounded-[16px] bg-elevated text-ink px-3.5 py-2.5 text-[0.86rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <SvgIcon name="ui-back" className="w-[18px] h-[18px]" />
          <span>Späť</span>
        </button>
      </div>

      <div
        className="relative flex-1 flex items-center justify-center py-3 select-none"
        onTouchStart={(e) => {
          if (entries.length <= 1 || !e.touches?.[0]) return;
          touchStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current || entries.length <= 1) return;
          const endTouch = e.changedTouches?.[0];
          if (!endTouch) {
            touchStartRef.current = null;
            return;
          }
          const dx = endTouch.clientX - touchStartRef.current.x;
          const dy = endTouch.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0) goNext();
            else goPrev();
          }
        }}
      >
        {entries.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Predchádzajúca fotka"
            className="absolute left-1 top-1/2 -translate-y-1/2 z-[2] w-10 h-10 rounded-full border border-white/25 bg-black/65 text-white text-[1.45rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5"
          >
            ‹
          </button>
        )}

        <img
          src={
            activeEntry.imageUrl ||
            activeEntry.photo ||
            machine.imageUrl ||
            machine.photo
          }
          alt={exactName}
          className="max-w-full max-h-[74dvh] rounded-[22px] object-contain shadow-2xl"
        />

        {entries.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Ďalšia fotka"
            className="absolute right-1 top-1/2 -translate-y-1/2 z-[2] w-10 h-10 rounded-full border border-white/25 bg-black/65 text-white text-[1.45rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5"
          >
            ›
          </button>
        )}
      </div>

      <div className="text-center text-slate-300 text-[0.84rem] font-bold flex flex-col gap-0.5">
        <div>
          {activeEntry.location ? `${activeEntry.location} • ` : ''}
          {tsLabel ? `${tsLabel} • ` : ''}Farba:{' '}
          {machine.colorName || 'Stavebná žltá'}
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
  onReidentify,
  onDelete,
  onDeleteEntry,
}) {
  const entries = getMachineEntries(machine);
  const [activeIndex, setActiveIndex] = useState(0);
  const [deleteChoiceOpen, setDeleteChoiceOpen] = useState(false);
  const touchRef = useRef({ x: 0, y: 0, swiped: false });

  useEffect(() => {
    setActiveIndex(0);
    setDeleteChoiceOpen(false);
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

            {/* Bodkový indikátor pod obrázkom pri viacerých fotkách */}
            {hasMultiplePhotos && (
              <div
                aria-label="Prepínanie fotiek stroja"
                className="flex items-center justify-center gap-2 pt-0.5"
              >
                <div className="flex items-center gap-1.5">
                  {entries.map((entry, idx) => (
                    <button
                      key={entry.id || idx}
                      type="button"
                      aria-label={`Zobraziť fotku ${idx + 1} z ${entries.length}`}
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
                  Potiahni do strany ({safeIndex + 1}/{entries.length})
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="m-0 text-[1.35rem] font-black leading-[1.16] tracking-[-0.02em] text-heading break-words">
              {exactName}
            </h2>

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

              {activeTimestamp && isToy && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-elevated text-muted text-[0.74rem] font-extrabold">
                  {activeTimestamp}
                </span>
              )}
            </div>
          </div>

          {matchStatus.status === 'review' && onReidentify && (
            <div
              data-reidentify-banner="true"
              className="rounded-[18px] bg-amber-400/12 border border-amber-400/45 px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap"
            >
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
                    Skús fotku znova rozpoznať cez AI alebo údaje potvrď v úprave.
                  </span>
                </div>
              </div>
              <button
                id="btn-reidentify-machine"
                type="button"
                disabled={reidentifying || !isOnline}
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
          />

          <div className="flex items-center justify-between flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onSaveToGallery(machine, activeEntry)}
              title="Uložiť aktuálnu fotku do galérie mobilu"
              className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SvgIcon name="saveGallery" className="w-4 h-4" />
              <span>Uložiť do galérie</span>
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
