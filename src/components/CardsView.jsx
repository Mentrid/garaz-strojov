import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MEDALLION_RING_PATH,
  autoPairFreeMachines,
  isCrewLockedOnBuilding,
  summarizeAllCardsForGarage,
} from '../cards.js';
import { getBuildingById } from '../buildings.js';
import { getSubcategoryMeta } from '../categories.js';
import CollectibleCard from './CollectibleCard.jsx';
import CardDetailIcon from './CardCapabilityIcons.jsx';

const RARITY_LABELS = {
  bronze: '★ Bronzová',
  silver: '★★ Strieborná',
  gold: '★★★ Zlatá',
  diamond: '★★★★ Diamantová',
};

function ZoomInIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
      <path d="M11 8.5v5M8.5 11h5" />
    </svg>
  );
}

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
  const [isCardFullscreen, setIsCardFullscreen] = useState(false);
  const [lightboxTilt, setLightboxTilt] = useState({ rx: 0, ry: 0 });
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
    setIsCardFullscreen(false);
    setLightboxTilt({ rx: 0, ry: 0 });
    setModalNotice('');
  };

  const closeCardModal = () => {
    setIsCardFullscreen(false);
    setLightboxTilt({ rx: 0, ry: 0 });
    setSelectedCardId(null);
    setModalNotice('');
  };

  const openCardFullscreen = (e) => {
    if (e) e.stopPropagation();
    setLightboxTilt({ rx: 0, ry: 0 });
    setIsCardFullscreen(true);
  };

  const closeCardFullscreen = (e) => {
    if (e) e.stopPropagation();
    setIsCardFullscreen(false);
    setLightboxTilt({ rx: 0, ry: 0 });
  };

  const handleLightboxPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const maxTilt = 7.5;
    setLightboxTilt({
      rx: Math.max(-maxTilt, Math.min(maxTilt, -ny * maxTilt)),
      ry: Math.max(-maxTilt, Math.min(maxTilt, nx * maxTilt)),
    });
  };

  const resetLightboxTilt = () => {
    setLightboxTilt({ rx: 0, ry: 0 });
  };

  useEffect(() => {
    if (!selectedCardId) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isCardFullscreen) {
          e.stopPropagation();
          setIsCardFullscreen(false);
          setLightboxTilt({ rx: 0, ry: 0 });
          return;
        }
        closeCardModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCardId, isCardFullscreen]);

  useEffect(() => {
    if (!isCardFullscreen || typeof document === 'undefined') return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isCardFullscreen]);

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

  const selectedTier = selectedItem
    ? selectedItem.card.tier || selectedItem.card.rarity || 'bronze'
    : 'bronze';
  const isBronzeSelected = Boolean(
    selectedItem && (selectedTier === 'bronze' || selectedItem.kind === 'machine')
  );
  const matchedGarageCount = selectedItem?.matchedMachines?.length || 0;
  const selectedStatusPillClass = !selectedItem?.unlocked
    ? 'card-status-pill--locked'
    : selectedTier === 'gold'
      ? 'card-status-pill--gold-unlocked'
      : selectedTier === 'silver'
        ? 'card-status-pill--silver-unlocked'
        : 'card-status-pill--bronze-unlocked';
  const selectedPodiumGlowClass =
    selectedTier === 'gold'
      ? 'card-podium-glow--gold'
      : selectedTier === 'silver'
        ? 'card-podium-glow--silver'
        : 'card-podium-glow--bronze';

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
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-[4px] p-3 sm:p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[392px] max-h-[92dvh] rounded-[26px] bg-surface border border-highest/90 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* 1. Pevná hlavička modalu */}
            <div
              data-card-modal-header="true"
              className="shrink-0 px-4 pt-4 pb-3 border-b border-highest/50 flex items-start justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <h3 className="m-0 text-[1.12rem] font-black tracking-[-0.02em] text-heading leading-tight truncate">
                  {selectedItem.card.name}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    data-card-status-pill="true"
                    className={`${selectedStatusPillClass} px-2.5 py-0.5 rounded-full text-[0.68rem] font-extrabold tracking-[0.01em] inline-flex items-center shrink-0`}
                  >
                    {RARITY_LABELS[selectedTier] || '★ Bronzová'} •{' '}
                    {selectedItem.unlocked ? 'Odomknutá' : 'Zamknutá'}
                  </span>

                  {isBronzeSelected ? (
                    <span
                      data-bronze-garage-count="true"
                      className="bronze-garage-count-pill px-2.5 py-0.5 rounded-full text-[0.68rem] font-extrabold tabular-nums inline-flex items-center shrink-0"
                    >
                      {matchedGarageCount > 0
                        ? `V garáži: ${matchedGarageCount}×`
                        : 'Zatiaľ 0×'}
                    </span>
                  ) : (
                    <span className="bronze-garage-count-pill px-2.5 py-0.5 rounded-full text-[0.68rem] font-extrabold tabular-nums inline-flex items-center shrink-0">
                      {selectedItem.card.slots.length} stroje
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={closeCardModal}
                aria-label="Zavrieť detail karty"
                className="bento-header-btn w-8 h-8 rounded-full font-black text-[1.05rem] leading-none inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>

            {/* 2. Plynulo posúvateľný stred modalu */}
            <div
              data-card-modal-body="true"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-4 py-3 flex flex-col gap-3.5"
            >
              {/* Pódium pre zberateľskú kartu (Hero Showcase) — bez overflow-hidden na karte */}
              <div
                data-card-detail-podium="true"
                className="card-detail-podium shrink-0 py-4 px-4 sm:py-5 rounded-[20px]"
              >
                {/* Samostatná orezaná vrstva iba pre pozadie (radiálna žiara + lúče) */}
                <div
                  aria-hidden="true"
                  data-card-podium-bg="true"
                  className="absolute inset-0 overflow-hidden rounded-[20px] pointer-events-none flex items-center justify-center"
                >
                  <span
                    className={`card-podium-glow ${selectedPodiumGlowClass} ${
                      selectedItem.unlocked ? '' : 'card-podium-glow--locked'
                    }`}
                  />
                  <span
                    className={`card-podium-rays ${
                      selectedTier === 'silver' ? 'card-podium-rays--silver' : ''
                    } ${selectedItem.unlocked ? '' : 'card-podium-rays--locked'}`}
                  />
                </div>

                {/* Samotná karta v presnom pomere 2:3 — kliknutím otvorí celoobrazovkový náhľad */}
                <button
                  type="button"
                  onClick={openCardFullscreen}
                  aria-label="Zobraziť kartu na celý displej"
                  data-open-card-fullscreen="true"
                  data-card-detail-frame-wrap="true"
                  className="card-podium-tilt block p-0 border-0 bg-transparent cursor-zoom-in w-[min(56vw,210px)] sm:w-[230px] aspect-[2/3] h-auto shrink-0 mx-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-[14px]"
                >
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
                    className="w-full h-full"
                  />
                </button>

                {/* Nenápadná lupa v pravom dolnom rohu pódia */}
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  data-podium-zoom-hint="true"
                  onClick={openCardFullscreen}
                  className="card-podium-zoom-hint absolute bottom-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center cursor-zoom-in shadow-sm transition-transform active:scale-95"
                >
                  <ZoomInIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Podnadpis a kompaktný štítok nezamykania */}
              <div className="shrink-0 flex flex-col items-center gap-2 text-center">
                <p className="m-0 text-[0.82rem] font-semibold text-ink/90 leading-[1.38] max-w-[320px]">
                  {selectedItem.card.description}
                </p>

                {isBronzeSelected && (
                  <span
                    data-bronze-nonlocking-banner="true"
                    className="bronze-unlock-pill px-3 py-1 rounded-full text-[0.71rem] font-extrabold inline-flex items-center gap-1.5"
                  >
                    <CardDetailIcon name="unlock" className="w-3.5 h-3.5 shrink-0" />
                    <span>Voľný pre čaty • nezamyká sa</span>
                  </span>
                )}
              </div>

              {modalNotice && (
                <div
                  data-card-modal-notice="true"
                  className="shrink-0 px-3 py-2 rounded-[12px] bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[0.74rem] font-bold text-center leading-[1.3]"
                >
                  {modalNotice}
                </div>
              )}

              {selectedItem.hasBrandBonus && (
                <div className="shrink-0 px-3 py-1.5 rounded-[12px] bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[0.76rem] font-extrabold text-center">
                  ★ Bonus jednej značky
                  {selectedItem.brandName ? `: ${selectedItem.brandName}` : ''}
                </div>
              )}

              {/* Bronzová karta stroja (tier === 'bronze'): príbehová Bento karta + 3 farebné mini-karty ČO DOKÁŽE */}
              {isBronzeSelected ? (
                <div
                  data-bronze-edu-section="true"
                  className="shrink-0 flex flex-col gap-3"
                >
                  {selectedItem.card.howItHelps && (
                    <div
                      data-bronze-how-it-helps="true"
                      className="bronze-story-card rounded-2xl px-3.5 py-3 flex items-start gap-3"
                    >
                      <span
                        aria-hidden="true"
                        className="bronze-story-icon-badge w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                      >
                        <CardDetailIcon
                          name={selectedItem.card.storyIcon}
                          className="w-5 h-5"
                        />
                      </span>
                      <p className="m-0 text-[0.82rem] font-semibold leading-[1.48] flex-1">
                        {selectedItem.card.howItHelps}
                      </p>
                    </div>
                  )}

                  {Array.isArray(selectedItem.card.capabilities) &&
                    selectedItem.card.capabilities.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-[0.72rem] font-black uppercase tracking-[0.05em] text-muted px-0.5">
                          Čo dokáže
                        </span>
                        <ul
                          data-bronze-capabilities="true"
                          className="m-0 p-0 list-none flex flex-col gap-2"
                        >
                          {selectedItem.card.capabilities.map((capability, idx) => {
                            const colorIdx = idx % 3;
                            const iconName = selectedItem.card.capabilityIcons?.[idx];
                            return (
                              <li
                                key={`${selectedItem.card.id}-cap-${idx}`}
                                data-bronze-capability-card={idx}
                                className={`bronze-cap-card bronze-cap-card-${colorIdx} rounded-2xl px-3 py-2.5 flex items-center gap-3`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`bronze-cap-icon-${colorIdx} w-9 h-9 rounded-full flex items-center justify-center shrink-0`}
                                >
                                  <CardDetailIcon
                                    name={iconName}
                                    className="w-[18px] h-[18px]"
                                  />
                                </span>
                                <span className="text-[0.79rem] font-bold leading-[1.36] flex-1">
                                  {capability}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                </div>
              ) : activeCrew ? (
                /* Strieborná / zlatá aktívna čata so zamknutými strojmi */
                <div
                  data-locked-machines-section="true"
                  className="shrink-0 flex flex-col gap-2"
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
                <div className="shrink-0 flex flex-col gap-2">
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
            </div>

            {/* 3. Pevná spodná lišta s tlačidlom Zavrieť */}
            <div
              data-card-modal-footer="true"
              className="shrink-0 px-4 pt-2.5 pb-4 border-t border-highest/50"
            >
              <button
                type="button"
                onClick={closeCardModal}
                className="bento-modal-close-pill w-full py-2.5 rounded-full text-[0.88rem] font-black cursor-pointer"
              >
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Celoobrazovkový Lightbox karty (fixed inset-0 z-[100]) */}
      {selectedItem &&
        isCardFullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Celoobrazovkový náhľad karty ${selectedItem.card.name}`}
            data-card-fullscreen-lightbox="true"
            onClick={closeCardFullscreen}
            className="card-lightbox-overlay fixed inset-0 z-[100] w-screen h-[100dvh] bg-slate-950/95 backdrop-blur-md flex items-center justify-center px-3 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] overflow-hidden"
          >
            {/* Okrúhle tlačidlo × v pravom hornom rohu (rešpektuje top-safe) */}
            <button
              type="button"
              data-card-fullscreen-close="true"
              onClick={closeCardFullscreen}
              aria-label="Zavrieť celoobrazovkový náhľad"
              className="fixed top-[calc(14px+env(safe-area-inset-top,0px))] right-4 z-[110] w-11 h-11 rounded-full bg-white/12 hover:bg-white/22 border border-white/25 text-white text-[1.4rem] font-black leading-none inline-flex items-center justify-center cursor-pointer backdrop-blur-md shadow-lg transition-transform active:scale-95"
            >
              ×
            </button>

            {/* Vycentrovaná karta v presnom pomere 2:3 bez orezania + jemné 3D nakláňanie */}
            <div
              data-card-fullscreen-stage="true"
              className="card-lightbox-stage w-[min(94vw,calc(88dvh*2/3))] aspect-[2/3] h-auto shrink-0 flex items-center justify-center"
            >
              <div
                role="button"
                tabIndex={0}
                aria-label="Zavrieť celoobrazovkový náhľad karty"
                data-card-fullscreen-card="true"
                onClick={closeCardFullscreen}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    closeCardFullscreen(e);
                  }
                }}
                onPointerMove={handleLightboxPointerMove}
                onPointerLeave={resetLightboxTilt}
                onPointerCancel={resetLightboxTilt}
                style={{
                  transform: `rotateX(${lightboxTilt.rx.toFixed(2)}deg) rotateY(${lightboxTilt.ry.toFixed(2)}deg)`,
                }}
                className="card-lightbox-3d w-full h-full cursor-zoom-out select-none touch-none"
              >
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
                  className="w-full h-full shadow-[0_24px_64px_rgba(0,0,0,0.68)]"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
}
