import React from 'react';
import {
  PARKING_GROUP,
  getIdentificationMatchStatus,
  getMachineEntries,
} from '../categories.js';
import { isNeverIdentifiedMachine } from '../db.js';
import {
  buildUnifiedParkingEntries,
  formatParkedCountLabel,
  formatShortTimestamp,
  isToyRecord,
} from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function ParkingView({
  items = [],
  yellowMachines = [],
  isOnline,
  wifiStatus = null,
  batchRunning,
  batchProgress,
  activeItemId,
  currentlyIdentifyingId = null,
  reidentifyingMachineId = null,
  autoIdentifying = false,
  onBack,
  onIdentifyAll,
  onIdentifySingle,
  onConfirmToGarage,
  onSaveToGallery,
  onDeleteItem,
  onOpenYellowMachine,
  onReidentifyYellowMachine,
  onDeleteYellowMachine,
  onOpenCamera,
}) {
  const effectiveActiveId = currentlyIdentifyingId || activeItemId || null;
  const actionableItems = items.filter((item) =>
    isNeverIdentifiedMachine(item)
  );
  const totalParkedCount = items.length + yellowMachines.length;
  const unifiedEntries = buildUnifiedParkingEntries(items, yellowMachines);
  const busy =
    batchRunning ||
    autoIdentifying ||
    Boolean(effectiveActiveId) ||
    Boolean(reidentifyingMachineId);
  const batchDisabled = !isOnline || busy || actionableItems.length === 0;
  const onMobileData = Boolean(isOnline && wifiStatus === false);

  let batchBtnLabel = 'Rozpoznať a preparkovať všetky';
  if (autoIdentifying && !batchRunning) {
    batchBtnLabel = 'Automatická identifikácia na Wi-Fi...';
  } else if (batchRunning && batchProgress) {
    batchBtnLabel = `Rozpoznávam ${batchProgress.done} / ${batchProgress.total}...`;
  } else if (!isOnline) {
    batchBtnLabel = 'Čaká na internet (Offline)';
  } else if (actionableItems.length === 0) {
    batchBtnLabel = 'Všetky fotky sú skontrolované';
  }

  return (
    <>
      <main
        aria-label="Priečinok Parkovisko"
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] pt-1 pb-[112px] flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2.5">
          <button
            id="btn-back-to-groups"
            type="button"
            onClick={onBack}
            className="border-0 rounded-full bg-surface text-ink py-2 pr-3.5 pl-2.5 text-[0.9rem] font-black inline-flex items-center gap-1.5 cursor-pointer btn-3d-pill"
          >
            <SvgIcon name="ui-back" className="w-6 h-6" />
            <span>Kategórie</span>
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.8rem] font-black bg-surface border-2 ${
              !isOnline
                ? 'border-amber-500/55 text-amber-500'
                : onMobileData
                ? 'border-sky-500/50 text-sky-400'
                : 'border-green-500/45 text-green-500'
            }`}
          >
            <span
              className={`w-[9px] h-[9px] rounded-full ${
                !isOnline
                  ? 'bg-amber-500'
                  : onMobileData
                  ? 'bg-sky-400'
                  : 'bg-green-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {!isOnline
                ? 'Offline'
                : onMobileData
                ? 'Mobilné dáta'
                : 'Online'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-3 px-1">
          <span className="w-14 h-14 rounded-[18px] bg-surface p-1.5 flex items-center justify-center shrink-0 surface-card-shadow">
            <SvgIcon name={PARKING_GROUP.icon} className="w-full h-full" />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 text-[1.35rem] font-black text-heading leading-tight">
              Parkovisko
            </h2>
            <p className="m-0 text-[0.84rem] font-bold text-muted">
              {formatParkedCountLabel(totalParkedCount)}
            </p>
          </div>
        </div>

        {autoIdentifying && (
          <div
            data-parking-auto-identify-banner="true"
            role="status"
            aria-live="polite"
            className="rounded-[18px] px-3.5 py-2.5 bg-sky-500/12 border border-sky-400/45 text-[0.8rem] font-extrabold text-sky-300 flex items-center gap-2.5"
          >
            <span
              className="w-4 h-4 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin shrink-0"
              aria-hidden="true"
            />
            <span>Na Wi-Fi prebieha automatická identifikácia na pozadí...</span>
          </div>
        )}

        {items.length > 0 && (
          <div className="flex flex-col gap-2">
            <button
              id="btn-parking-identify-all"
              type="button"
              disabled={batchDisabled}
              onClick={onIdentifyAll}
              className="w-full min-h-[60px] border-0 rounded-[22px] px-4 text-[1rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-yellow disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <SvgIcon name="group-parkovisko" className="w-8 h-8" />
              <span>{batchBtnLabel}</span>
            </button>
            {!isOnline && (
              <p className="m-0 text-[0.8rem] font-bold leading-[1.38] text-muted text-center px-1.5">
                Keď sa telefón pripojí na Wi-Fi, zaparkované stroje sa automaticky
                rozpoznajú a preparkujú do garáže.
              </p>
            )}
          </div>
        )}

        {totalParkedCount === 0 ? (
          <div className="bg-surface rounded-[28px] p-6 flex flex-col items-center text-center gap-3 surface-card-shadow mt-2">
            <div className="w-24 h-24 rounded-[26px] bg-elevated p-3 flex items-center justify-center">
              <SvgIcon name="group-parkovisko" className="w-full h-full" />
            </div>
            <h2 className="m-0 text-[1.25rem] font-black text-heading">
              Parkovisko je prázdne
            </h2>
            <p className="m-0 text-[0.86rem] font-bold leading-[1.45] text-muted">
              0 strojov. Sem patria fotky bez internetu aj stroje označené žltou,
              ktoré ešte čakajú na overenie alebo presnejšiu identifikáciu.
            </p>
            <button
              type="button"
              onClick={onOpenCamera}
              className="w-full max-w-[260px] min-h-[58px] border-0 rounded-[20px] px-5 text-[1.02rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-yellow mt-1"
            >
              <SvgIcon name="ui-camera" className="w-7 h-7" />
              <span>Odfotiť stroj</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {unifiedEntries.map((entry) => {
              if (entry.kind === 'yellow') {
                const machine = entry.machine;
                const isReidentifyingNow = reidentifyingMachineId === machine.id;
                const matchStatus = getIdentificationMatchStatus(machine);
                const photoEntries = getMachineEntries(machine);
                const photoCount = photoEntries.length;
                const thumbSrc =
                  machine.thumbUrl || machine.imageUrl || machine.photo || '';
                const tsLabel = formatShortTimestamp(machine.createdAt);
                const isToy = isToyRecord(machine);
                const locLabel = isToy ? '' : (machine.location || '').trim();
                const categoryLabel = isToy
                  ? 'Moje hračky'
                  : machine.category || 'Pracovný stroj';
                const title =
                  machine.exactName || machine.name || 'Pracovný stroj';

                return (
                  <article
                    key={entry.key}
                    data-yellow-parked-machine={machine.id}
                    data-capture-source={machine.captureSource || 'camera'}
                    data-identifying-now={isReidentifyingNow ? 'true' : 'false'}
                    aria-busy={isReidentifyingNow ? 'true' : undefined}
                    className={`rounded-[24px] p-3.5 flex flex-col gap-2.5 border-2 surface-card-shadow min-w-0 max-w-full transition-all ${
                      isReidentifyingNow
                        ? 'border-sky-400 bg-surface ring-2 ring-sky-400/35 animate-pulse'
                        : 'border-amber-400/80 bg-surface'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenYellowMachine?.(machine)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenYellowMachine?.(machine);
                        }
                      }}
                      aria-label={`Otvoriť detail stroja ${title}`}
                      className="flex gap-3 items-start min-w-0 cursor-pointer rounded-[16px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={thumbSrc}
                          alt={title}
                          loading="lazy"
                          className="w-[88px] h-[88px] rounded-[18px] object-cover block bg-[#0d1016]"
                        />
                        {isReidentifyingNow ? (
                          <div className="absolute inset-0 rounded-[18px] bg-black/45 flex items-center justify-center">
                            <span
                              className="w-6 h-6 rounded-full border-[3px] border-white/30 border-t-sky-400 animate-spin"
                              aria-hidden="true"
                            />
                          </div>
                        ) : (
                          <span
                            title={matchStatus.label}
                            aria-label={matchStatus.label}
                            className="absolute top-1.5 right-1.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-black/75"
                          />
                        )}
                        {photoCount > 1 && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/75 text-white text-[0.65rem] font-black leading-none">
                            {photoCount}×
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-center flex-wrap gap-1.5 text-[0.76rem] font-extrabold text-muted">
                          {tsLabel && <span>{tsLabel}</span>}
                          <span className="px-2 py-0.5 rounded-full bg-elevated text-ink text-[0.68rem] font-black">
                            {categoryLabel}
                          </span>
                          {isReidentifyingNow && (
                            <span
                              data-identifying-badge="true"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 border border-sky-400/45 text-[0.68rem] font-black"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin"
                                aria-hidden="true"
                              />
                              <span>Identifikujem...</span>
                            </span>
                          )}
                          {machine.captureSource === 'gallery-test' && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-brand-yellow border border-amber-400/40 text-[0.65rem] font-black">
                              🧪 Test
                            </span>
                          )}
                        </div>

                        <h3 className="m-0 text-[0.98rem] font-black text-heading leading-snug break-words">
                          {title}
                        </h3>

                        {locLabel && (
                          <div className="inline-flex items-center gap-1 text-[0.76rem] font-extrabold text-ink min-w-0 break-words">
                            <SvgIcon name="ui-map-pin" className="w-4 h-4 shrink-0" />
                            <span className="break-words">{locLabel}</span>
                          </div>
                        )}

                        {isReidentifyingNow ? (
                          <div className="rounded-[14px] px-2.5 py-1.5 text-[0.77rem] font-extrabold bg-sky-500/15 text-sky-400 border border-sky-400/35 inline-flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin shrink-0"
                              aria-hidden="true"
                            />
                            <span>Identifikujem...</span>
                          </div>
                        ) : (
                          <div className="rounded-[14px] px-2.5 py-1.5 text-[0.77rem] font-bold bg-amber-500/15 text-heading border border-amber-400/45 flex flex-col gap-0.5 break-words">
                            <strong className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{matchStatus.label}</span>
                            </strong>
                            <span className="text-[0.72rem] text-muted font-bold">
                              Ťukni pre detail alebo úpravu
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      data-yellow-card-actions="true"
                      className="flex flex-wrap gap-2"
                    >
                      <button
                        type="button"
                        disabled={!isOnline || busy}
                        onClick={() => onReidentifyYellowMachine?.(machine)}
                        className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-yellow disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isReidentifyingNow ? (
                          <>
                            <span
                              className="w-4 h-4 rounded-full border-2 border-black/25 border-t-black animate-spin"
                              aria-hidden="true"
                            />
                            <span>Identifikujem...</span>
                          </>
                        ) : (
                          <span>Identifikovať znova</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onDeleteYellowMachine?.(machine)}
                        className="flex-[0.75] min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-badge-danger inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill disabled:opacity-50"
                      >
                        <SvgIcon name="ui-trash" className="w-[18px] h-[18px]" />
                        <span>Vymazať</span>
                      </button>
                    </div>
                  </article>
                );
              }

              const item = entry.item;
              const isCheckingNow = effectiveActiveId === item.id;
              const tsLabel = formatShortTimestamp(item.createdAt);
              const locLabel = (item.location || '').trim();
              const isRejected = item.status === 'rejected';
              const isConfirm =
                item.status === 'confirm' && Boolean(item.pendingConfirmDraft);
              const isError = item.status === 'error';

              return (
                <article
                  key={entry.key}
                  data-capture-source={item.captureSource || 'camera'}
                  data-identifying-now={isCheckingNow ? 'true' : 'false'}
                  aria-busy={isCheckingNow ? 'true' : undefined}
                  className={`rounded-[24px] p-3.5 flex flex-col gap-2.5 border-2 surface-card-shadow min-w-0 max-w-full transition-all ${
                    isCheckingNow
                      ? 'border-sky-400 bg-surface ring-2 ring-sky-400/35 animate-pulse'
                      : isRejected
                      ? 'border-red-400/70 bg-red-500/10'
                      : isConfirm
                      ? 'border-amber-400/80 bg-surface'
                      : 'border-elevated bg-surface'
                  }`}
                >
                  <div className="flex gap-3 items-start min-w-0">
                    <div className="relative shrink-0">
                      <img
                        src={item.photoDataUrl}
                        alt="Zaparkovaná fotka stroja"
                        loading="lazy"
                        className="w-[88px] h-[88px] rounded-[18px] object-cover block bg-[#0d1016]"
                      />
                      {isCheckingNow && (
                        <div className="absolute inset-0 rounded-[18px] bg-black/45 flex items-center justify-center">
                          <span
                            className="w-6 h-6 rounded-full border-[3px] border-white/30 border-t-sky-400 animate-spin"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                      {!isCheckingNow && isConfirm && (
                        <span
                          title="Neistá zhoda pri identifikácii"
                          aria-label="Neistá zhoda pri identifikácii"
                          className="absolute top-1.5 right-1.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-black/75"
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <div className="flex items-center flex-wrap gap-1.5 text-[0.78rem] font-extrabold text-muted">
                        <span>{tsLabel || 'Zaparkovaná fotka'}</span>
                        {isCheckingNow && (
                          <span
                            data-identifying-badge="true"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 border border-sky-400/45 text-[0.68rem] font-black"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Identifikujem...</span>
                          </span>
                        )}
                        {item.captureSource === 'gallery-test' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-brand-yellow border border-amber-400/40 text-[0.65rem] font-black">
                            🧪 Test
                          </span>
                        )}
                      </div>
                      {locLabel && (
                        <div className="inline-flex items-center gap-1 text-[0.78rem] font-extrabold text-ink min-w-0 break-words">
                          <SvgIcon name="ui-map-pin" className="w-4 h-4" />
                          <span className="break-words">{locLabel}</span>
                        </div>
                      )}

                      {isCheckingNow ? (
                        <div className="rounded-[14px] px-2.5 py-2 text-[0.79rem] font-extrabold bg-sky-500/15 text-sky-400 border border-sky-400/35 inline-flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin shrink-0"
                            aria-hidden="true"
                          />
                          <span>Identifikujem...</span>
                        </div>
                      ) : isConfirm ? (
                        <div className="rounded-[14px] px-2.5 py-2 text-[0.79rem] font-bold bg-amber-500/15 text-heading border border-amber-400/45 flex flex-col gap-0.5 break-words">
                          <strong className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Je toto{' '}
                              {item.pendingConfirmDraft?.exactName || 'pracovný stroj'}?
                            </span>
                          </strong>
                          {item.pendingConfirmDraft?.category && (
                            <span>
                              Neistá zhoda • Kategória: {item.pendingConfirmDraft.category}
                            </span>
                          )}
                        </div>
                      ) : isRejected ? (
                        <div className="rounded-[14px] px-2.5 py-2 text-[0.79rem] font-bold bg-red-500/15 text-badge-danger border border-red-400/45 flex flex-col gap-0.5 break-words">
                          <strong>Neprešlo AI kontrolou</strong>
                          <span>
                            {item.rejectReason ||
                              'Na fotke sa nepodarilo rozpoznať pracovný stroj.'}
                          </span>
                        </div>
                      ) : isError && item.errorMessage ? (
                        <div className="rounded-[14px] px-2.5 py-2 text-[0.79rem] font-bold bg-red-500/15 text-badge-danger border border-red-400/45 flex flex-col gap-0.5 break-words">
                          <strong>Rozpoznanie sa nepodarilo</strong>
                          <span>{item.errorMessage}</span>
                        </div>
                      ) : (
                        <div className="rounded-[14px] px-2.5 py-2 text-[0.79rem] font-bold bg-elevated text-muted">
                          {isOnline
                            ? onMobileData
                              ? 'Čaká na Wi-Fi pre automatickú identifikáciu (alebo spusti ručne)'
                              : 'Pripravené na AI kontrolu a preparkovanie do garáže'
                            : 'Čaká na pripojenie na Wi-Fi'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {isCheckingNow ? (
                      <button
                        type="button"
                        disabled
                        className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-sky-500/20 text-sky-300 border border-sky-400/40 inline-flex items-center justify-center gap-2 cursor-not-allowed"
                      >
                        <span
                          className="w-4 h-4 rounded-full border-2 border-sky-400/35 border-t-sky-400 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Identifikujem...</span>
                      </button>
                    ) : isConfirm ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onConfirmToGarage(item.id)}
                          className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-green-500 text-[#052e16] shadow-[0_4px_0_#15803d] inline-flex items-center justify-center gap-1.5 cursor-pointer active:translate-y-0.5 disabled:opacity-50"
                        >
                          <SvgIcon name="ui-confirm-yes" className="w-[18px] h-[18px]" />
                          <span>Áno, preparkovať</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline || busy}
                          onClick={() => onIdentifySingle(item.id)}
                          className="min-h-[44px] border-0 rounded-[15px] px-3 text-[0.82rem] font-black bg-elevated text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill disabled:opacity-50"
                        >
                          <span>Identifikovať znova</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveToGallery(item)}
                          title="Uložiť fotku do galérie mobilu"
                          className="min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill"
                        >
                          <SvgIcon name="saveGallery" className="w-[18px] h-[18px]" />
                          <span>Galéria</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteItem(item.id)}
                          className="flex-[0.7] min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-badge-danger inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill disabled:opacity-50"
                        >
                          <SvgIcon name="ui-trash" className="w-[18px] h-[18px]" />
                          <span>Vymazať</span>
                        </button>
                      </>
                    ) : isRejected ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onSaveToGallery(item)}
                          title="Uložiť fotku do galérie mobilu"
                          className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill"
                        >
                          <SvgIcon name="saveGallery" className="w-[18px] h-[18px]" />
                          <span>Uložiť do galérie</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteItem(item.id)}
                          className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-badge-danger inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill disabled:opacity-50"
                        >
                          <SvgIcon name="ui-trash" className="w-[18px] h-[18px]" />
                          <span>Vymazať</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!isOnline || busy}
                          onClick={() => onIdentifySingle(item.id)}
                          className="flex-1 min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-yellow disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span>{isOnline ? 'Rozpoznať' : 'Čaká na internet'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveToGallery(item)}
                          title="Uložiť fotku do galérie mobilu"
                          className="min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill"
                        >
                          <SvgIcon name="saveGallery" className="w-[18px] h-[18px]" />
                          <span>Galéria</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteItem(item.id)}
                          className="flex-[0.7] min-h-[44px] border-0 rounded-[15px] px-3 text-[0.85rem] font-black bg-elevated text-badge-danger inline-flex items-center justify-center gap-1.5 cursor-pointer btn-3d-pill disabled:opacity-50"
                        >
                          <SvgIcon name="ui-trash" className="w-[18px] h-[18px]" />
                          <span>Vymazať</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <div className="absolute left-0 right-0 bottom-0 px-[18px] pt-3 pb-[calc(18px+env(safe-area-inset-bottom,0px))] bg-gradient-to-t from-app via-app/95 to-transparent pointer-events-none z-10">
        <button
          id="btn-open-camera"
          type="button"
          onClick={onOpenCamera}
          className="pointer-events-auto w-full min-h-[68px] border-0 rounded-[24px] px-5 text-[1.18rem] font-black inline-flex items-center justify-center gap-3 cursor-pointer btn-3d-orange"
        >
          <SvgIcon name="ui-camera" className="w-9 h-9" />
          <span>Odfotiť stroj</span>
        </button>
      </div>
    </>
  );
}
