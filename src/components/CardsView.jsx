import React, { useEffect, useMemo, useState } from 'react';
import {
  MEDALLION_RING_PATH,
  autoPairFreeMachines,
  isCrewLockedOnBuilding,
  summarizeAllCardsForGarage,
} from '../cards.js';
import { getBuildingById } from '../buildings.js';
import { getSubcategoryMeta } from '../categories.js';
import CollectibleCard from './CollectibleCard.jsx';

const RARITY_LABELS = {
  bronze: 'Bronzová karta stroja ★',
  silver: 'Strieborná čata ★★',
  gold: 'Zlatá čata ★★★',
  diamond: 'Diamantová karta',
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
  onAutoPairFree = null,
  onBack,
}) {
  const [activeTab, setActiveTab] = useState('machines'); // 'machines' | 'crews'
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [modalNotice, setModalNotice] = useState('');

  const resolvedCrews = useMemo(() => {
    if (Array.isArray(crews)) return crews;
    return autoPairFreeMachines(machines, existingCrews, [], {
      excludedMachineIds: heldFreeMachineIds,
    });
  }, [crews, machines, existingCrews, heldFreeMachineIds]);

  const summary = useMemo(
    () =>
      summarizeAllCardsForGarage(machines, resolvedCrews, [], {
        autoPair: false,
      }),
    [machines, resolvedCrews]
  );

  const tabItems = useMemo(
    () =>
      activeTab === 'machines' ? summary.machineSummaries : summary.crewSummaries,
    [activeTab, summary]
  );

  const visibleCards = useMemo(
    () =>
      previewAllUnlocked
        ? tabItems
        : tabItems.filter((item) => item.unlocked),
    [previewAllUnlocked, tabItems]
  );

  const selectedItem = useMemo(
    () =>
      summary.allSummaries.find((item) => item.card.id === selectedCardId) || null,
    [summary.allSummaries, selectedCardId]
  );

  const openCardModal = (cardId) => {
    setSelectedCardId(cardId);
    setModalNotice('');
  };

  const closeCardModal = () => {
    setSelectedCardId(null);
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
    closeCardModal();
  };

  const hasHeldFreeMachines =
    !previewAllUnlocked &&
    activeTab === 'crews' &&
    Array.isArray(heldFreeMachineIds) &&
    heldFreeMachineIds.length > 0 &&
    typeof onAutoPairFree === 'function';

  const activeCrew = selectedItem?.crew || selectedItem?.crews?.[0] || null;
  const activeCrewLockedOnBuilding = activeCrew
    ? isCrewLockedOnBuilding(activeCrew)
    : false;
  const activeCrewBuildingLabel = activeCrewLockedOnBuilding
    ? formatBuildingLockLabel(activeCrew.assignedBuildingId)
    : null;

  return (
    <main
      aria-label="Zberateľské karty strojov a čiat"
      data-cards-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta s tlačidlom Späť, celkovým počítadlom (58 kariet) a záložkami */}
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
              Karty
            </h2>
            <span
              data-cards-unlocked-counter="true"
              className="px-2.5 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[0.75rem] font-black text-[#FFF6E0] shadow-sm shrink-0"
            >
              {previewAllUnlocked
                ? summary.totalCount
                : summary.unlockedTotalCount}{' '}
              / {summary.totalCount}
            </span>
          </div>
        </div>

        {/* Sekcie: Karty strojov (Bronz ★) vs. Karty čiat (Striebro ★★ / Zlato ★★★) */}
        <div
          role="tablist"
          aria-label="Kategórie kariet"
          data-cards-section-tabs="true"
          className="grid grid-cols-2 gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'machines'}
            data-cards-tab="machines"
            onClick={() => setActiveTab('machines')}
            className={`px-2.5 py-2 rounded-[14px] text-left border transition-colors cursor-pointer ${
              activeTab === 'machines'
                ? 'bg-[#3A2E25] text-[#FFF6E0] border-[#E5C170] shadow-sm'
                : 'bg-surface/85 text-ink border-highest/80'
            }`}
          >
            <div className="text-[0.75rem] font-black leading-tight">
              Karty strojov ★
            </div>
            <div
              className={`text-[0.64rem] font-bold mt-0.5 ${
                activeTab === 'machines' ? 'text-[#f3d89b]' : 'text-muted'
              }`}
            >
              Prvé úlovky •{' '}
              {previewAllUnlocked
                ? summary.machineSummaries.length
                : summary.unlockedMachineCount}
              /{summary.machineSummaries.length}
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'crews'}
            data-cards-tab="crews"
            onClick={() => setActiveTab('crews')}
            className={`px-2.5 py-2 rounded-[14px] text-left border transition-colors cursor-pointer ${
              activeTab === 'crews'
                ? 'bg-[#3A2E25] text-[#FFF6E0] border-[#E5C170] shadow-sm'
                : 'bg-surface/85 text-ink border-highest/80'
            }`}
          >
            <div className="text-[0.75rem] font-black leading-tight">
              Karty čiat ★★/★★★
            </div>
            <div
              className={`text-[0.64rem] font-bold mt-0.5 ${
                activeTab === 'crews' ? 'text-[#f3d89b]' : 'text-muted'
              }`}
            >
              Striebro &amp; Zlato •{' '}
              {previewAllUnlocked
                ? summary.crewSummaries.length
                : summary.unlockedCrewCount}
              /{summary.crewSummaries.length}
            </div>
          </button>
        </div>

        {/* Prepínač: Moja garáž (iba odomknuté) vs. Náhľad všetkých odomknutých */}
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
            className={`px-2.5 py-1.5 rounded-[12px] text-[0.74rem] font-black transition-colors cursor-pointer ${
              !previewAllUnlocked
                ? 'bg-[#f5ecd9] text-[#3A2E25] shadow-sm border border-[#d6b779]'
                : 'text-muted hover:text-ink'
            }`}
          >
            Moja garáž ({summary.unlockedTotalCount})
          </button>
          <button
            type="button"
            aria-pressed={previewAllUnlocked}
            onClick={() => setPreviewAllUnlocked(true)}
            className={`px-2.5 py-1.5 rounded-[12px] text-[0.74rem] font-black transition-colors cursor-pointer ${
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

      {/* Mriežka kariet v aktívnej záložke */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-1 pb-6">
        {visibleCards.length === 0 ? (
          <div
            data-cards-empty-state="true"
            className="mt-4 rounded-[22px] bg-[#f8ecd2]/95 border-2 border-[#d6b779] px-5 py-7 text-center shadow-lg flex flex-col items-center gap-3"
          >
            <div className="w-14 h-14 rounded-full bg-[#3A2E25] border-2 border-[#E5C170] flex items-center justify-center text-[1.6rem] shadow-md">
              {activeTab === 'machines' ? '🚜' : '🃏'}
            </div>
            <h3 className="m-0 text-[1.02rem] font-black text-[#3A2E25]">
              {activeTab === 'machines'
                ? 'Zatiaľ nemáš žiadnu kartu stroja'
                : 'Zatiaľ nemáš žiadnu kartu čaty'}
            </h3>
            <p className="m-0 text-[0.8rem] font-semibold text-[#574536] leading-[1.45] max-w-[290px]">
              {activeTab === 'machines'
                ? 'Bronzová karta stroja (Prvý úlovok) sa odomkne hneď pri prvom odfotenom skutočnom stroji v danej kategórii a stroj ostáva voľný aj pre čaty.'
                : 'Strieborné (2 stroje) a zlaté (3 stroje) karty čiat sa odomknú automaticky po nafotení potrebných strojov do garáže. Zlaté čaty majú vždy prednosť.'}
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-1 px-4 py-2 rounded-full bg-[#3A2E25] border border-[#E5C170] text-[#FFF6E0] text-[0.78rem] font-black shadow-sm cursor-pointer active:translate-y-[1px]"
            >
              Späť do Garáže
            </button>
          </div>
        ) : (
          <div data-cards-grid="true" className="grid grid-cols-2 gap-3">
            {visibleCards.map((item) => {
              const isPreviewBonus =
                previewAllUnlocked &&
                !item.hasBrandBonus &&
                item.card.id === 'heavy_trio';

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
        )}
      </div>

      {/* Detail zväčšenej karty */}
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
                  {RARITY_LABELS[selectedItem.card.rarity] || 'Karta'}
                  {selectedItem.unlocked ? ' • Odomknutá' : ' • Náhľad'}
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
                  (previewAllUnlocked && selectedItem.card.id === 'heavy_trio')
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

            {/* Bronzová karta stroja (Prvý úlovok — NEZAMYKÁ stroj) */}
            {selectedItem.kind === 'machine' ? (
              <div className="flex flex-col gap-2">
                <div className="px-3 py-1.5 rounded-[12px] bg-emerald-500/12 border border-emerald-500/35 text-emerald-300 text-[0.72rem] font-bold text-center">
                  ★ Prvý úlovok — tento stroj sa nezamyká a ostáva voľný pre strieborné aj zlaté čaty.
                </div>

                {selectedItem.matchedMachines?.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                      Tvoje stroje v tejto karte ({selectedItem.matchedMachines.length})
                    </span>
                    {selectedItem.matchedMachines.slice(0, 3).map((m) => {
                      const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                      return (
                        <div
                          key={m.id}
                          className="rounded-[14px] bg-app/90 border border-highest/75 p-2 flex items-center gap-2.5"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={m.exactName || m.name || 'Stroj'}
                              className="w-11 h-11 rounded-[9px] object-cover shrink-0 bg-elevated"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-[9px] bg-elevated flex items-center justify-center text-[1.1rem] shrink-0">
                              🚜
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[0.8rem] font-black text-ink truncate">
                              {m.exactName || m.name || 'Stroj'}
                            </div>
                            <div className="text-[0.68rem] font-semibold text-muted truncate">
                              {m.category}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[0.64rem] font-black shrink-0">
                            Voľný pre čaty
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[14px] bg-elevated/85 border border-highest/70 px-2.5 py-2 flex items-center gap-2.5">
                    <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                      <img
                        src={MEDALLION_RING_PATH}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-contain"
                      />
                      <img
                        src={selectedItem.card.slots[0]?.medallion}
                        alt={selectedItem.card.slots[0]?.label}
                        className="relative z-[1] w-[74%] h-[74%] object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.82rem] font-black text-ink truncate">
                        {selectedItem.card.slots[0]?.label}
                      </div>
                      <div className="text-[0.7rem] font-semibold text-muted truncate">
                        Kategória:{' '}
                        {(selectedItem.card.slots[0]?.subcategoryIds || [])
                          .map((id) => getSubcategoryMeta(id)?.name || id)
                          .join(' alebo ')}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[0.68rem] font-black shrink-0">
                      Náhľad
                    </span>
                  </div>
                )}
              </div>
            ) : activeCrew ? (
              /* Strieborná / zlatá aktívna čata so zamknutými strojmi */
              <div
                data-locked-machines-section="true"
                className="flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                    Zamknuté stroje v tejto karte ({activeCrew.machines.length})
                  </span>
                  {!previewAllUnlocked &&
                    typeof onDissolveCrew === 'function' &&
                    (activeCrewLockedOnBuilding ? (
                      <span
                        data-crew-locked-badge={activeCrew.id}
                        className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[0.66rem] font-black shrink-0"
                      >
                        🔒 Na stavbe
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-dissolve-crew={activeCrew.id}
                        onClick={() => handleDissolveClick(activeCrew.id)}
                        className="px-2.5 py-0.5 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-red-300 text-[0.66rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
                      >
                        Uvoľniť stroje
                      </button>
                    ))}
                </div>

                {activeCrewLockedOnBuilding && (
                  <div className="text-[0.7rem] font-semibold text-amber-300/90 leading-[1.35]">
                    Karta je nasadená na stavbe: <strong>{activeCrewBuildingLabel}</strong>.
                    Stroje zostávajú zamknuté, kým sa čata neuvoľní zo stavby.
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  {selectedItem.card.slots.map((slot, idx) => {
                    const m = activeCrew.machines[idx] || null;
                    if (!m) return null;
                    const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                    return (
                      <div
                        key={m.id}
                        data-locked-card-machine={m.id}
                        className="rounded-[14px] bg-app/90 border border-highest/75 p-2 flex items-center gap-2.5"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={m.exactName || m.name || 'Stroj'}
                            className="w-12 h-12 rounded-[10px] object-cover shrink-0 bg-elevated border border-highest/60"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-[10px] bg-elevated flex items-center justify-center text-[1.15rem] shrink-0">
                            🚜
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[0.82rem] font-black text-ink truncate">
                            {m.exactName || m.name || 'Stroj'}
                          </div>
                          <div className="text-[0.68rem] font-semibold text-muted truncate">
                            {slot.label} • {m.category}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/75 text-[#FFF6E0] text-[0.64rem] font-black shrink-0">
                          🔒 Zamknuté v karte
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Vývojársky náhľad neodomknutej karty čaty */
              <div className="flex flex-col gap-2">
                <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                  Potrebné stroje pre odomknutie ({selectedItem.card.slots.length})
                </span>
                <div className="flex flex-col gap-1.5">
                  {selectedItem.card.slots.map((slot) => {
                    const subNames = (slot.subcategoryIds || [])
                      .map((id) => getSubcategoryMeta(id)?.name || id)
                      .join(' alebo ');
                    return (
                      <div
                        key={slot.id}
                        className="rounded-[14px] bg-elevated/85 border border-highest/70 px-2.5 py-2 flex items-center gap-2.5"
                      >
                        <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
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
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[0.68rem] font-black shrink-0">
                          Náhľad
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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
