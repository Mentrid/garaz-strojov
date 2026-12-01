import React, { useEffect, useRef } from 'react';
import { TOYS_GROUP } from '../categories.js';
import { getCategoryVisual, getGroupVisual } from '../icons.js';
import { mountDetailMap, destroyDetailMap } from '../map.js';
import { isToyRecord, buildSwatchStyleObj } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export function MapModal({ machine, onClose }) {
  const mapContainerRef = useRef(null);

  useEffect(() => {
    if (!machine || !mapContainerRef.current) return;
    mountDetailMap(mapContainerRef.current, machine);
    return () => {
      destroyDetailMap();
    };
  }, [machine]);

  if (!machine) return null;

  const lat = typeof machine.lat === 'number' ? machine.lat : 49.0594;
  const lng = typeof machine.lng === 'number' ? machine.lng : 20.2952;
  const exactName = machine.exactName || machine.name || 'Pracovný stroj';
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mapa pozície stroja"
      className="absolute inset-0 z-[60] bg-[#0a0c10]/92 backdrop-blur-md flex flex-col justify-between px-[18px] pt-[calc(16px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
    >
      <div className="bg-surface rounded-[28px] p-4 flex flex-col gap-3 h-full shadow-2xl">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={machine.photo || machine.photoDataUrl}
              alt={exactName}
              className="w-[46px] h-[46px] rounded-[13px] object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[0.72rem] font-extrabold text-brand-yellow uppercase">
                Miesto nálezu
              </div>
              <div className="text-[1rem] font-black text-ink truncate">
                {exactName}
              </div>
            </div>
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
          ref={mapContainerRef}
          id="modal-map-container"
          className="relative flex-1 min-h-[240px] w-full rounded-[20px] overflow-hidden bg-[#1b222c]"
        />

        <div className="bg-elevated rounded-[16px] px-3.5 py-2.5 flex flex-col gap-1">
          <div className="text-[0.95rem] font-black flex items-center gap-1.5 text-ink">
            <SvgIcon name="ui-map-pin" className="w-[18px] h-[18px]" />
            <span>{machine.location || 'Poprad'}</span>
          </div>
          <div className="text-[0.78rem] font-bold text-muted flex justify-between gap-2.5 flex-wrap">
            <span>
              GPS: {lat.toFixed(5)}° S, {lng.toFixed(5)}° V
            </span>
            <span>Zdroj: {machine.gpsSource || 'GPS'}</span>
          </div>
        </div>

        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[54px] rounded-[18px] text-[1rem] font-black no-underline inline-flex items-center justify-center gap-2 btn-3d-yellow"
        >
          <SvgIcon name="ui-map-pin" className="w-6 h-6" />
          <span>Otvoriť v Google Maps ↗</span>
        </a>
      </div>
    </div>
  );
}

export function PhotoLightboxModal({ machine, onClose }) {
  if (!machine) return null;
  const exactName = machine.exactName || machine.name || 'Stroj';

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
        <div className="text-[1.05rem] font-black text-white truncate">
          {exactName}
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

      <div className="flex-1 flex items-center justify-center py-3">
        <img
          src={machine.photo}
          alt={exactName}
          className="max-w-full max-h-[74dvh] rounded-[22px] object-contain shadow-2xl"
        />
      </div>

      <div className="text-center text-slate-400 text-[0.85rem] font-bold">
        {machine.location ? `${machine.location} • ` : ''}Farba:{' '}
        {machine.colorName || 'Stavebná žltá'}
      </div>
    </div>
  );
}

export default function MachineDetailModal({
  machine,
  onBack,
  onOpenLightbox,
  onOpenMap,
  onSaveToGallery,
  onEdit,
  onDelete,
}) {
  if (!machine) return null;

  const isToy = isToyRecord(machine);
  const meta = getCategoryVisual(machine.category);
  const groupVis = getGroupVisual(machine.group || meta.groupId);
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

  const toyCells = [];
  if (isToy) {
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
          <div
            role="button"
            tabIndex={0}
            aria-label={`Zväčšiť fotku ${exactName}`}
            onClick={() => onOpenLightbox(machine)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenLightbox(machine);
              }
            }}
            className="relative w-full aspect-[4/3] rounded-[22px] overflow-hidden bg-[#0c0f14] cursor-pointer"
          >
            <img
              src={machine.photo}
              alt={exactName}
              className="w-full h-full object-cover block"
            />
            <span className="absolute right-2.5 bottom-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[0.72rem] font-extrabold backdrop-blur-sm">
              Zväčšiť fotku
            </span>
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
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-400/40 text-[0.76rem] font-extrabold">
                  {isReplica ? '🧸 Presná replika' : '🧸 Hračka'}
                </span>
              )}
            </div>
          </div>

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
                </div>
              </>
            )}
          </div>

          {!isToy && (
            <button
              id={`pos-btn-${machine.id}`}
              type="button"
              onClick={() => onOpenMap(machine)}
              className="w-full border-0 rounded-[18px] bg-elevated text-ink px-3.5 py-3 flex items-center justify-between gap-2.5 cursor-pointer btn-3d-pill"
            >
              <div className="flex items-center gap-2 min-w-0">
                <SvgIcon name="ui-map-pin" className="w-6 h-6" />
                <span className="text-[0.88rem] font-extrabold truncate">
                  {machine.location || 'Poprad'}
                </span>
              </div>
              <span className="px-3 py-1 rounded-full bg-brand-yellow text-on-yellow text-[0.78rem] font-black shrink-0">
                Mapa →
              </span>
            </button>
          )}

          <div className="flex items-center justify-between flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onSaveToGallery(machine)}
              title="Uložiť fotku do galérie mobilu"
              className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SvgIcon name="saveGallery" className="w-4 h-4" />
              <span>Uložiť do galérie</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(machine)}
              className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>✎ Upraviť údaje</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(machine)}
              className="border-0 rounded-[14px] bg-red-500/15 text-red-400 px-3 py-2 text-[0.8rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SvgIcon name="ui-trash" className="w-4 h-4" />
              <span>Vymazať</span>
            </button>
          </div>
        </article>
      </main>
    </>
  );
}
