import React, { useEffect, useMemo, useState } from 'react';
import {
  MEDALLION_RING_PATH,
  autoPairFreeMachines,
  getSlotCandidatesForCard,
  isCrewLockedOnBuilding,
  summarizeCrewCardsForGarage,
} from '../cards.js';
import { getBuildingById } from '../buildings.js';
import { getSubcategoryMeta } from '../categories.js';
import CollectibleCard from './CollectibleCard.jsx';

const RARITY_LABELS = {
  bronze: 'Bronzová čata',
  silver: 'Strieborná čata',
  gold: 'Zlatá čata',
  diamond: 'Diamantová čata',
};

function formatBuildingLockLabel(assignedBuildingId) {
  if (!assignedBuildingId || typeof assignedBuildingId !== 'string') return 'Stavba';
  const isMaintenance = assignedBuildingId.startsWith('maintenance:');
  const rawId = isMaintenance
    ? assignedBuildingId.slice('maintenance:'.length)
    : assignedBuildingId;
  const building = getBuildingById(rawId);
  const name = building?.name || rawId;
  return isMaintenance ? `${name} (údržba)` : name;
}

export default function CardsView({
  machines = [],
  crews = null,
  existingCrews = [],
  heldFreeMachineIds = [],
  onDissolveCrew = null,
  onAssignOrMoveMachine = null,
  onAutoPairFree = null,
  onBack,
}) {
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [activeSlotIndex, setActiveSlotIndex] = useState(null);
  const [draftSlotMachineIds, setDraftSlotMachineIds] = useState([]);
  const [composeExtraCrew, setComposeExtraCrew] = useState(false);
  const [modalNotice, setModalNotice] = useState('');

  const resolvedCrews = useMemo(() => {
    if (Array.isArray(crews)) return crews;
    return autoPairFreeMachines(machines, existingCrews, [], {
      excludedMachineIds: heldFreeMachineIds,
    });
  }, [crews, machines, existingCrews, heldFreeMachineIds]);

  const cardSummaries = useMemo(
    () =>
      summarizeCrewCardsForGarage(machines, resolvedCrews, [], {
        autoPair: false,
      }),
    [machines, resolvedCrews]
  );

  const unlockedCardsCount = useMemo(
    () => cardSummaries.filter((item) => item.count > 0).length,
    [cardSummaries]
  );

  const totalCrewsCount = useMemo(
    () => cardSummaries.reduce((sum, item) => sum + item.count, 0),
    [cardSummaries]
  );

  const selectedItem = useMemo(
    () => cardSummaries.find((item) => item.card.id === selectedCardId) || null,
    [cardSummaries, selectedCardId]
  );

  const machinesById = useMemo(
    () => new Map((Array.isArray(machines) ? machines : []).map((m) => [m.id, m])),
    [machines]
  );

  const openCardModal = (cardId) => {
    const item = cardSummaries.find((entry) => entry.card.id === cardId) || null;
    setSelectedCardId(cardId);
    setDraftSlotMachineIds([]);
    setComposeExtraCrew(false);
    setModalNotice('');
    if (item && item.count === 0) {
      const firstMissingIdx = item.slotStates.findIndex((s) => !s.fulfilled);
      setActiveSlotIndex(firstMissingIdx >= 0 ? firstMissingIdx : 0);
    } else {
      setActiveSlotIndex(null);
    }
  };

  const closeCardModal = () => {
    setSelectedCardId(null);
    setActiveSlotIndex(null);
    setDraftSlotMachineIds([]);
    setComposeExtraCrew(false);
    setModalNotice('');
  };

  useEffect(() => {
    if (!selectedCardId) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeCardModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCardId]);

  const showInteractiveSlotPicker = Boolean(
    selectedItem &&
      !previewAllUnlocked &&
      typeof onAssignOrMoveMachine === 'function' &&
      (selectedItem.count === 0 || composeExtraCrew)
  );

  const activeSlotCandidates = useMemo(() => {
    if (!selectedItem || activeSlotIndex === null || !showInteractiveSlotPicker) {
      return null;
    }
    return getSlotCandidatesForCard(
      selectedItem.card.id,
      activeSlotIndex,
      machines,
      resolvedCrews,
      draftSlotMachineIds
    );
  }, [
    selectedItem,
    activeSlotIndex,
    showInteractiveSlotPicker,
    machines,
    resolvedCrews,
    draftSlotMachineIds,
  ]);

  const handleDissolveClick = (crewId) => {
    if (typeof onDissolveCrew !== 'function') return;
    const res = onDissolveCrew(crewId);
    if (res && !res.ok && res.reason === 'locked_on_building') {
      setModalNotice(
        `Čata je nasadená na stavbe (${formatBuildingLockLabel(
          res.buildingId
        )}) a nedá sa rozpustiť, kým ju neuvoľníš zo stavby.`
      );
      return;
    }
    setDraftSlotMachineIds([]);
    setModalNotice('Čata bola rozpustená a jej stroje sú teraz voľné.');
  };

  const handleAssignOrMoveClick = (slotIndex, machineId) => {
    if (!selectedItem || typeof onAssignOrMoveMachine !== 'function') return;
    const res = onAssignOrMoveMachine({
      cardId: selectedItem.card.id,
      slotIndex,
      machineId,
      draftSlotMachineIds,
    });
    if (!res) return;
    if (!res.ok) {
      if (res.reason === 'locked_on_building') {
        setModalNotice(
          `Tento stroj je zamknutý na stavbe (${formatBuildingLockLabel(
            res.buildingId
          )}). Najprv uvoľni jeho čatu zo stavby.`
        );
      } else {
        setModalNotice('Stroj sa nepodarilo priradiť do tohto slotu.');
      }
      return;
    }
    if (res.completed) {
      setDraftSlotMachineIds([]);
      setComposeExtraCrew(false);
      setActiveSlotIndex(null);
      setModalNotice(
        res.movedFromCrew
          ? `Stroj bol presunutý a čata „${selectedItem.card.name}“ je poskladaná! ✓`
          : `Čata „${selectedItem.card.name}“ bola poskladaná! ✓`
      );
      return;
    }

    const nextDraft = Array.isArray(res.draftSlotMachineIds)
      ? res.draftSlotMachineIds
      : [];
    setDraftSlotMachineIds(nextDraft);
    const nextMissingIdx = selectedItem.card.slots.findIndex((_, idx) => !nextDraft[idx]);
    setActiveSlotIndex(nextMissingIdx >= 0 ? nextMissingIdx : null);
    setModalNotice(
      res.movedFromCrew
        ? 'Stroj bol uvoľnený z pôvodnej čaty a pripravený v slote. Doplň ešte zostávajúci slot.'
        : 'Stroj pripravený v slote. Doplň ešte zostávajúci slot.'
    );
  };

  const hasHeldFreeMachines =
    !previewAllUnlocked &&
    Array.isArray(heldFreeMachineIds) &&
    heldFreeMachineIds.length > 0 &&
    typeof onAutoPairFree === 'function';

  return (
    <main
      aria-label="Zberateľské karty čiat"
      data-cards-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta s tlačidlom Späť a prepínačom režimu */}
      <div className="px-4 pt-2.5 pb-2 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            id="btn-cards-back"
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/90 border border-highest/80 text-[0.82rem] font-extrabold text-ink shadow-sm cursor-pointer active:translate-y-[1px]"
          >
            <span aria-hidden="true">←</span>
            <span>Garáž</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h2 className="m-0 text-[1.02rem] font-black text-heading truncate">
              Karty čiat
            </h2>
            <span
              data-cards-unlocked-counter="true"
              className="px-2.5 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[0.75rem] font-black text-[#FFF6E0] shadow-sm shrink-0"
            >
              {previewAllUnlocked ? cardSummaries.length : unlockedCardsCount} /{' '}
              {cardSummaries.length}
            </span>
          </div>
        </div>

        {/* Prepínač: Moja garáž vs. Náhľad všetkých odomknutých */}
        <div
          role="group"
          aria-label="Režim zobrazenia kariet"
          data-cards-preview-toggle="true"
          className="grid grid-cols-2 gap-1 p-1 rounded-[16px] bg-surface/85 border border-highest/80 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={!previewAllUnlocked}
            onClick={() => setPreviewAllUnlocked(false)}
            className={`px-2.5 py-1.5 rounded-[12px] text-[0.75rem] font-black transition-colors cursor-pointer ${
              !previewAllUnlocked
                ? 'bg-[#f5ecd9] text-[#3A2E25] shadow-sm border border-[#d6b779]'
                : 'text-muted hover:text-ink'
            }`}
          >
            Moja garáž ({totalCrewsCount})
          </button>
          <button
            type="button"
            aria-pressed={previewAllUnlocked}
            onClick={() => setPreviewAllUnlocked(true)}
            className={`px-2.5 py-1.5 rounded-[12px] text-[0.75rem] font-black transition-colors cursor-pointer ${
              previewAllUnlocked
                ? 'bg-[#f5ecd9] text-[#3A2E25] shadow-sm border border-[#d6b779]'
                : 'text-muted hover:text-ink'
            }`}
          >
            Náhľad všetkých odomknutých
          </button>
        </div>

        {hasHeldFreeMachines && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[14px] bg-surface/90 border border-highest/80 shadow-sm">
            <span className="text-[0.72rem] font-bold text-ink truncate">
              Máš uvoľnené stroje ({heldFreeMachineIds.length})
            </span>
            <button
              type="button"
              data-auto-pair-free="true"
              onClick={onAutoPairFree}
              className="px-2.5 py-1 rounded-full bg-[#3A2E25] border border-[#E5C170]/80 text-[#FFF6E0] text-[0.7rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
            >
              Dopárovať voľné
            </button>
          </div>
        )}
      </div>

      {/* Mriežka všetkých 11 základných kariet čiat */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-1 pb-6">
        <div data-cards-grid="true" className="grid grid-cols-2 gap-3">
          {cardSummaries.map((item) => {
            const isPreviewBonus =
              previewAllUnlocked &&
              !item.hasBrandBonus &&
              (item.card.id === 'tazka-stavbarska-trojka' ||
                item.card.rarity === 'diamond');

            return (
              <CollectibleCard
                key={item.card.id}
                card={item.card}
                count={item.count}
                brandBonus={item.hasBrandBonus || isPreviewBonus}
                brandName={
                  item.brandName || (isPreviewBonus ? 'Rovnaká značka' : null)
                }
                slotStates={item.slotStates}
                previewUnlocked={previewAllUnlocked}
                onClick={() => openCardModal(item.card.id)}
              />
            );
          })}
        </div>
      </div>

      {/* Detail / správa čiat a presun strojov po kliknutí na kartu */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karty ${selectedItem.card.name}`}
          data-card-detail-modal="true"
          onClick={closeCardModal}
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-[3px] p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] max-h-[90dvh] overflow-y-auto no-scrollbar rounded-[24px] bg-surface border border-highest/90 p-4 shadow-2xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="m-0 text-[1.05rem] font-black text-heading truncate">
                  {selectedItem.card.name}
                </h3>
                <p className="m-0 text-[0.74rem] font-bold text-muted">
                  {RARITY_LABELS[selectedItem.card.rarity] || 'Karta čaty'}
                  {selectedItem.count > 0 ? ` • Poskladané: ×${selectedItem.count}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCardModal}
                aria-label="Zavrieť detail karty"
                className="w-8 h-8 rounded-full bg-elevated border border-highest text-ink font-black text-[0.95rem] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Zväčšená karta */}
            <div className="w-full max-w-[228px] mx-auto">
              <CollectibleCard
                card={selectedItem.card}
                count={selectedItem.count}
                brandBonus={
                  selectedItem.hasBrandBonus ||
                  (previewAllUnlocked &&
                    (selectedItem.card.id === 'tazka-stavbarska-trojka' ||
                      selectedItem.card.rarity === 'diamond'))
                }
                brandName={selectedItem.brandName}
                slotStates={selectedItem.slotStates}
                previewUnlocked={previewAllUnlocked}
                interactive={false}
              />
            </div>

            <p className="m-0 text-[0.8rem] font-semibold text-ink/90 text-center leading-[1.35]">
              {selectedItem.card.description}
            </p>

            {modalNotice && (
              <div
                data-card-modal-notice="true"
                className="px-3 py-2 rounded-[12px] bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[0.74rem] font-bold text-center leading-[1.3]"
              >
                {modalNotice}
              </div>
            )}

            {selectedItem.hasBrandBonus && (
              <div className="px-3 py-1.5 rounded-[12px] bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[0.76rem] font-extrabold text-center">
                ★ Bonus jednej značky
                {selectedItem.brandName ? `: ${selectedItem.brandName}` : ''}
              </div>
            )}

            {/* Tvoje poskladané čaty s tlačidlom Rozpustiť čatu (ak nie je zamknutá na stavbe) */}
            {selectedItem.crews.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                    Tvoje poskladané čaty ({selectedItem.crews.length})
                  </span>
                  {!previewAllUnlocked && typeof onAssignOrMoveMachine === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        setComposeExtraCrew((prev) => {
                          const next = !prev;
                          setDraftSlotMachineIds([]);
                          setActiveSlotIndex(next ? 0 : null);
                          setModalNotice('');
                          return next;
                        });
                      }}
                      className="text-[0.7rem] font-black text-amber-400 hover:underline cursor-pointer"
                    >
                      {composeExtraCrew ? 'Skryť skladanie' : '+ Poskladať ďalšiu'}
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  {selectedItem.crews.map((crew, idx) => {
                    const locked = isCrewLockedOnBuilding(crew);
                    const buildingLabel = locked
                      ? formatBuildingLockLabel(crew.assignedBuildingId)
                      : null;

                    return (
                      <div
                        key={crew.id}
                        data-crew-instance={crew.id}
                        className="rounded-[14px] bg-app/90 border border-highest/70 p-2.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[0.74rem] font-extrabold">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-ink">Čata #{idx + 1}</span>
                            {crew.brandBonus && (
                              <span className="text-amber-400 truncate">
                                ★ {crew.brandName || 'Jedna značka'}
                              </span>
                            )}
                          </div>

                          {!previewAllUnlocked &&
                            typeof onDissolveCrew === 'function' &&
                            (locked ? (
                              <span
                                data-crew-locked-badge={crew.id}
                                className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[0.66rem] font-black shrink-0"
                              >
                                🔒 Na stavbe
                              </span>
                            ) : (
                              <button
                                type="button"
                                data-dissolve-crew={crew.id}
                                onClick={() => handleDissolveClick(crew.id)}
                                className="px-2.5 py-1 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-red-300 text-[0.68rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
                              >
                                Rozpustiť čatu
                              </button>
                            ))}
                        </div>

                        {locked && (
                          <div className="text-[0.68rem] font-semibold text-amber-300/90 leading-[1.3]">
                            Zamknutá na stavbe: <strong>{buildingLabel}</strong>. Kým ju
                            neuvoľníš zo stavby, čatu nemožno rozpustiť ani odobrať jej
                            stroj.
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          {crew.machines.map((m) => {
                            const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                            return (
                              <div
                                key={m.id}
                                className="rounded-[11px] bg-surface border border-highest/60 overflow-hidden flex items-center gap-2 p-1.5"
                              >
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={m.exactName || m.name || 'Stroj'}
                                    className="w-10 h-10 rounded-[8px] object-cover shrink-0 bg-elevated"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-[8px] bg-elevated flex items-center justify-center text-[1rem] shrink-0">
                                    🚜
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="text-[0.72rem] font-black text-ink truncate">
                                    {m.exactName || m.name || 'Stroj'}
                                  </div>
                                  <div className="text-[0.65rem] font-semibold text-muted truncate">
                                    {m.category}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Požadované stroje (sloty karty) + výber / presun stroja pri chýbajúcom slote */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                  {composeExtraCrew
                    ? `Poskladať ďalšiu čatu (${selectedItem.card.slots.length} sloty)`
                    : `Požadované stroje (${selectedItem.card.slots.length})`}
                </span>
                {showInteractiveSlotPicker && (
                  <span className="text-[0.66rem] font-bold text-muted">
                    Ťukni na slot
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {selectedItem.slotStates.map(({ slot, fulfilled, matchedMachine }, idx) => {
                  const subNames = (slot.subcategoryIds || [])
                    .map((id) => getSubcategoryMeta(id)?.name || id)
                    .join(' alebo ');

                  const draftMachineId = draftSlotMachineIds[idx] || null;
                  const draftMachine = draftMachineId
                    ? machinesById.get(draftMachineId) || null
                    : null;
                  const effectiveMachine = composeExtraCrew
                    ? draftMachine
                    : draftMachine || matchedMachine;
                  const effectiveFulfilled = composeExtraCrew
                    ? Boolean(draftMachine)
                    : Boolean(draftMachine) || fulfilled;
                  const isVisuallyFulfilled = previewAllUnlocked || effectiveFulfilled;
                  const isSelectedSlot =
                    showInteractiveSlotPicker && activeSlotIndex === idx;

                  const SlotWrapper = showInteractiveSlotPicker ? 'button' : 'div';
                  const slotWrapperProps = showInteractiveSlotPicker
                    ? {
                        type: 'button',
                        onClick: () => {
                          setActiveSlotIndex((prev) => (prev === idx ? null : idx));
                          setModalNotice('');
                        },
                      }
                    : {};

                  return (
                    <div key={slot.id} className="flex flex-col gap-1.5">
                      <SlotWrapper
                        {...slotWrapperProps}
                        data-card-slot-row={slot.id}
                        className={`w-full text-left rounded-[14px] bg-elevated/85 border px-2.5 py-2 flex items-center gap-2.5 transition-colors ${
                          isSelectedSlot
                            ? 'border-amber-400/80 ring-1 ring-amber-400/40'
                            : 'border-highest/70'
                        } ${showInteractiveSlotPicker ? 'cursor-pointer' : ''}`}
                      >
                        <div
                          className="relative w-11 h-11 shrink-0 flex items-center justify-center"
                          style={
                            isVisuallyFulfilled
                              ? undefined
                              : { filter: 'grayscale(1) opacity(0.45)' }
                          }
                        >
                          <img
                            src={MEDALLION_RING_PATH}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-contain"
                          />
                          <img
                            src={slot.medallion}
                            alt={slot.label}
                            className="relative z-[1] w-[74%] h-[74%] object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[0.82rem] font-black text-ink truncate">
                            {slot.label}
                          </div>
                          <div className="text-[0.7rem] font-semibold text-muted truncate">
                            Kategória: {subNames}
                          </div>
                          {effectiveMachine && (
                            <div className="text-[0.7rem] font-extrabold text-emerald-400 truncate">
                              {draftMachine ? 'Vybrané: ' : 'Spárované: '}
                              {effectiveMachine.exactName || effectiveMachine.name}
                            </div>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[0.68rem] font-black shrink-0 ${
                            effectiveFulfilled
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                              : previewAllUnlocked
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                              : showInteractiveSlotPicker
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/45'
                              : 'bg-surface text-muted border border-highest'
                          }`}
                        >
                          {draftMachine
                            ? 'Vybrané ✓'
                            : effectiveFulfilled
                            ? 'Máš ✓'
                            : previewAllUnlocked
                            ? 'Náhľad'
                            : showInteractiveSlotPicker
                            ? isSelectedSlot
                              ? 'Vyber ▴'
                              : 'Doplniť ▾'
                            : 'Chýba'}
                        </span>
                      </SlotWrapper>

                      {/* Rozbalený zoznam vhodných strojov pre zvolený slot */}
                      {isSelectedSlot && activeSlotCandidates && (
                        <div
                          data-slot-picker={slot.id}
                          className="rounded-[14px] bg-app/95 border border-highest/80 p-2.5 flex flex-col gap-2.5"
                        >
                          {/* 1. Voľné stroje -> Priradiť */}
                          {activeSlotCandidates.freeMachines.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                              <span className="text-[0.66rem] font-black uppercase tracking-[0.04em] text-emerald-400">
                                Voľné stroje ({activeSlotCandidates.freeMachines.length})
                              </span>
                              {activeSlotCandidates.freeMachines.map((m) => {
                                const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                                return (
                                  <div
                                    key={m.id}
                                    className="rounded-[11px] bg-surface border border-highest/70 p-1.5 flex items-center gap-2"
                                  >
                                    {thumb ? (
                                      <img
                                        src={thumb}
                                        alt={m.exactName || m.name || 'Stroj'}
                                        className="w-9 h-9 rounded-[8px] object-cover shrink-0 bg-elevated"
                                      />
                                    ) : (
                                      <div className="w-9 h-9 rounded-[8px] bg-elevated flex items-center justify-center text-[0.95rem] shrink-0">
                                        🚜
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[0.74rem] font-black text-ink truncate">
                                        {m.exactName || m.name || 'Stroj'}
                                      </div>
                                      <div className="text-[0.64rem] font-semibold text-muted truncate">
                                        Voľný v garáži • {m.category}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      data-assign-machine={m.id}
                                      onClick={() => handleAssignOrMoveClick(idx, m.id)}
                                      className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[0.68rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
                                    >
                                      Priradiť
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* 2. Stroje v inej voľnej čate -> Presunúť sem */}
                          {activeSlotCandidates.movableFromFreeCrews.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                              <span className="text-[0.66rem] font-black uppercase tracking-[0.04em] text-amber-300">
                                Stroje v inej voľnej čate (
                                {activeSlotCandidates.movableFromFreeCrews.length})
                              </span>
                              {activeSlotCandidates.movableFromFreeCrews.map(
                                ({ machine: m, sourceCard }) => {
                                  const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                                  return (
                                    <div
                                      key={m.id}
                                      className="rounded-[11px] bg-surface border border-highest/70 p-1.5 flex items-center gap-2"
                                    >
                                      {thumb ? (
                                        <img
                                          src={thumb}
                                          alt={m.exactName || m.name || 'Stroj'}
                                          className="w-9 h-9 rounded-[8px] object-cover shrink-0 bg-elevated"
                                        />
                                      ) : (
                                        <div className="w-9 h-9 rounded-[8px] bg-elevated flex items-center justify-center text-[0.95rem] shrink-0">
                                          🚜
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[0.74rem] font-black text-ink truncate">
                                          {m.exactName || m.name || 'Stroj'}
                                        </div>
                                        <div className="text-[0.64rem] font-semibold text-amber-300/90 truncate">
                                          Použité v: {sourceCard?.name || 'iná čata'}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        data-move-machine={m.id}
                                        onClick={() => handleAssignOrMoveClick(idx, m.id)}
                                        className="px-2.5 py-1 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[#FFF6E0] text-[0.68rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
                                      >
                                        Presunúť sem
                                      </button>
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          )}

                          {/* 3. Stroje zamknuté v čate na stavbe */}
                          {activeSlotCandidates.lockedOnBuilding.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                              <span className="text-[0.66rem] font-black uppercase tracking-[0.04em] text-muted">
                                Zamknuté na stavbe (
                                {activeSlotCandidates.lockedOnBuilding.length})
                              </span>
                              {activeSlotCandidates.lockedOnBuilding.map(
                                ({ machine: m, sourceCard, assignedBuildingId }) => {
                                  const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                                  return (
                                    <div
                                      key={m.id}
                                      data-locked-machine={m.id}
                                      className="rounded-[11px] bg-surface/65 border border-highest/60 p-1.5 flex items-center gap-2 opacity-80"
                                    >
                                      {thumb ? (
                                        <img
                                          src={thumb}
                                          alt={m.exactName || m.name || 'Stroj'}
                                          className="w-9 h-9 rounded-[8px] object-cover shrink-0 bg-elevated grayscale-[0.4]"
                                        />
                                      ) : (
                                        <div className="w-9 h-9 rounded-[8px] bg-elevated flex items-center justify-center text-[0.95rem] shrink-0">
                                          🔒
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[0.74rem] font-black text-ink truncate">
                                          {m.exactName || m.name || 'Stroj'}
                                        </div>
                                        <div className="text-[0.63rem] font-semibold text-muted leading-[1.25]">
                                          Použité v: {sourceCard?.name || 'čata'} • Stavba:{' '}
                                          {formatBuildingLockLabel(assignedBuildingId)} (najprv
                                          uvoľni čatu zo stavby)
                                        </div>
                                      </div>
                                      <span className="px-2 py-0.5 rounded-full bg-elevated border border-highest text-[0.64rem] font-black text-muted shrink-0">
                                        🔒 Zamknuté
                                      </span>
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          )}

                          {/* Prázdny stav */}
                          {activeSlotCandidates.freeMachines.length === 0 &&
                            activeSlotCandidates.movableFromFreeCrews.length === 0 &&
                            activeSlotCandidates.lockedOnBuilding.length === 0 && (
                              <p className="m-0 text-[0.72rem] font-semibold text-muted text-center py-1">
                                V garáži zatiaľ nemáš žiadny overený stroj pre tento slot.
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={closeCardModal}
              className="w-full py-2.5 rounded-[14px] bg-elevated border border-highest text-[0.85rem] font-black text-ink cursor-pointer"
            >
              Zavrieť
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
