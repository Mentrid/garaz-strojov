import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CARD_DOMAINS,
  summarizeAllCardsForGarage,
} from '../cards.js';
import { readFullAlbumUnlocked } from '../utils/featureFlags.js';
import CollectibleCard, { DomainPolarityIcon } from './CollectibleCard.jsx';
import CardDetailIcon from './CardCapabilityIcons.jsx';

const RARITY_LABELS = {
  bronze: '★ Bronzová',
  silver: '★★ Strieborná',
  gold: '★★★ Zlatá',
  diamond: '★★★★ Diamantová',
};

const TIER_TABS = [
  { id: 'all', label: 'Všetky', shortLabel: 'Všetky' },
  { id: 'small', label: '★ Malé', shortLabel: '★ Malé' },
  { id: 'medium', label: '★★ Stredné', shortLabel: '★★ Stredné' },
  { id: 'large', label: '★★★ Veľké', shortLabel: '★★★ Veľké' },
];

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

export default function CardsView({
  machines = [],
  fullAlbumUnlocked = undefined,
  onBack,
}) {
  const [activeTierTab, setActiveTierTab] = useState('all'); // 'all' | 'small' | 'medium' | 'large'
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState(false);
  const [showAllTrioBonuses, setShowAllTrioBonuses] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [isCardFullscreen, setIsCardFullscreen] = useState(false);
  const [lightboxTilt, setLightboxTilt] = useState({ rx: 0, ry: 0 });

  const resolvedFullAlbum =
    fullAlbumUnlocked !== undefined
      ? Boolean(fullAlbumUnlocked)
      : readFullAlbumUnlocked();

  const summary = useMemo(
    () =>
      summarizeAllCardsForGarage(machines, [], [], {
        autoPair: false,
        fullAlbumUnlocked: resolvedFullAlbum,
      }),
    [machines, resolvedFullAlbum]
  );

  const tabCounts = useMemo(() => {
    const bySize = { small: { unlocked: 0, total: 0 }, medium: { unlocked: 0, total: 0 }, large: { unlocked: 0, total: 0 } };
    for (const item of summary.machineSummaries) {
      const sc = item.card.sizeClass || 'small';
      if (!bySize[sc]) continue;
      bySize[sc].total += 1;
      if (item.unlocked) bySize[sc].unlocked += 1;
    }
    return {
      all: { unlocked: summary.unlockedTotalCount, total: summary.totalCount },
      ...bySize,
    };
  }, [summary]);

  const tabItems = useMemo(() => {
    if (activeTierTab === 'all') return summary.machineSummaries;
    return summary.machineSummaries.filter(
      (item) => item.card.sizeClass === activeTierTab
    );
  }, [activeTierTab, summary.machineSummaries]);

  const visibleCards = useMemo(
    () =>
      previewAllUnlocked
        ? tabItems
        : tabItems.filter((item) => item.unlocked || item.lockedByPaywall),
    [previewAllUnlocked, tabItems]
  );

  const selectedItem = useMemo(
    () =>
      summary.allSummaries.find((item) => item.card.id === selectedCardId) || null,
    [summary.allSummaries, selectedCardId]
  );

  const selectedSetInfo = useMemo(() => {
    if (!selectedItem?.card?.setId) return null;
    return (
      (summary.setSummaries || []).find(
        (s) => s.id === selectedItem.card.setId
      ) || null
    );
  }, [selectedItem, summary.setSummaries]);

  const openCardModal = (cardId) => {
    setSelectedCardId(cardId);
    setIsCardFullscreen(false);
    setLightboxTilt({ rx: 0, ry: 0 });
  };

  const closeCardModal = () => {
    setIsCardFullscreen(false);
    setLightboxTilt({ rx: 0, ry: 0 });
    setSelectedCardId(null);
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

  const selectedTier = selectedItem
    ? selectedItem.card.tier || selectedItem.card.rarity || 'bronze'
    : 'bronze';
  const isSelectedVaultLocked = Boolean(
    selectedItem?.lockedByPaywall && !previewAllUnlocked
  );
  const matchedGarageCount = selectedItem?.matchedMachines?.length || 0;
  const selectedStatusPillClass =
    !selectedItem?.unlocked || isSelectedVaultLocked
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
  const selectedDomainMeta = selectedItem?.card?.domain
    ? CARD_DOMAINS[selectedItem.card.domain] || null
    : null;

  return (
    <main
      aria-label="Zberateľské karty strojov"
      data-cards-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta s tlačidlom Späť, celkovým počítadlom (54 kariet) a filtrami */}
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
              Karty strojov
            </h2>
            <span
              data-cards-unlocked-counter="true"
              className="font-tech-num px-2.5 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[0.75rem] font-black text-[#FFF6E0] shadow-sm shrink-0"
            >
              {previewAllUnlocked
                ? summary.totalCount
                : summary.unlockedTotalCount}{' '}
              / {summary.totalCount}
            </span>
          </div>
        </div>

        {/* Filtre veľkostných tried: Všetky / ★ Malé / ★★ Stredné / ★★★ Veľké */}
        <div
          role="tablist"
          aria-label="Veľkostné triedy kariet"
          data-cards-section-tabs="true"
          className="grid grid-cols-4 gap-1.5"
        >
          {TIER_TABS.map((tab) => {
            const active = activeTierTab === tab.id;
            const c = tabCounts[tab.id] || { unlocked: 0, total: 0 };
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-cards-tab={tab.id}
                onClick={() => setActiveTierTab(tab.id)}
                className={`px-1.5 py-1.5 rounded-[12px] text-center border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3A2E25] text-[#FFF6E0] border-[#E5C170] shadow-sm'
                    : 'bg-surface/85 text-ink border-highest/80'
                }`}
              >
                <div className="text-[0.68rem] font-black leading-tight truncate">
                  {tab.shortLabel}
                </div>
                <div
                  className={`font-tech-num text-[0.62rem] font-bold mt-0.5 ${
                    active ? 'text-[#f3d89b]' : 'text-muted'
                  }`}
                >
                  {previewAllUnlocked ? c.total : c.unlocked}/{c.total}
                </div>
              </button>
            );
          })}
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
      </div>

      {/* Mriežka kariet v aktívnom filtri */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-1 pb-6">
        {!previewAllUnlocked && !resolvedFullAlbum && summary.vaultLockedCount > 0 && (
          <div
            data-cards-vault-banner="true"
            className="mb-3 rounded-[16px] bg-[#3A2E25]/92 border border-[#E5C170]/75 px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span aria-hidden="true" className="text-[1rem] shrink-0">
                🔒
              </span>
              <div className="min-w-0">
                <div className="text-[0.78rem] font-black text-[#FFF6E0] leading-tight">
                  V trezore čaká {summary.vaultLockedCount}{' '}
                  {summary.vaultLockedCount === 1
                    ? 'karta'
                    : summary.vaultLockedCount < 5
                      ? 'karty'
                      : 'kariet'}
                </div>
                <div className="text-[0.68rem] font-semibold text-[#f3d89b]/90 leading-snug">
                  Prvých {summary.freeCardsLimit} získaných kariet máš zadarmo. Ťukni na kartu v trezore pre viac info.
                </div>
              </div>
            </div>
          </div>
        )}

        {visibleCards.length === 0 ? (
          <div
            data-cards-empty-state="true"
            className="mt-4 rounded-[22px] bg-[#f8ecd2]/95 border-2 border-[#d6b779] px-5 py-7 text-center shadow-lg flex flex-col items-center gap-3"
          >
            <div className="w-14 h-14 rounded-full bg-[#3A2E25] border-2 border-[#E5C170] flex items-center justify-center text-[1.6rem] shadow-md">
              🚜
            </div>
            <h3 className="m-0 text-[1.02rem] font-black text-[#3A2E25]">
              Zatiaľ nemáš žiadnu kartu v tejto triede
            </h3>
            <p className="m-0 text-[0.8rem] font-semibold text-[#574536] leading-[1.45] max-w-[290px]">
              Odfoť skutočné stroje do garáže — každá kategória má 3 úrovne kariet podľa veľkosti: bronzovú ★, striebornú ★★ a zlatú ★★★.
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
          <div data-cards-grid="true" className="grid grid-cols-2 gap-3.5">
            {visibleCards.map((item) => (
              <CollectibleCard
                key={item.card.id}
                card={item.card}
                count={item.count}
                lockedByPaywall={item.lockedByPaywall}
                previewUnlocked={previewAllUnlocked}
                frameless={false}
                onClick={() => openCardModal(item.card.id)}
              />
            ))}
          </div>
        )}

        {/* Sekcia Súpravy strojov (Warframe Set Bonusy) — 1★+2★+3★ trojice & pracovné domény */}
        {summary.setBonuses && (() => {
          const bonuses = summary.setBonuses;
          const activeTrios = bonuses.machineTrios.filter(
            (b) => previewAllUnlocked || b.unlocked || b.unlockedCount > 0
          );
          const displayedTrios =
            showAllTrioBonuses || previewAllUnlocked
              ? bonuses.machineTrios
              : activeTrios.length > 0
                ? activeTrios
                : bonuses.machineTrios.slice(0, 4);
          const unlockedTotalBadges = previewAllUnlocked
            ? bonuses.totalBonusesCount
            : bonuses.unlockedBonusesCount;

          return (
            <section
              aria-label="Súpravy strojov (Set Bonusy)"
              data-cards-set-bonuses="true"
              className="mt-5 rounded-[22px] bg-surface/88 border border-highest/80 p-3.5 flex flex-col gap-3 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="m-0 font-tech-card text-[0.98rem] font-bold uppercase tracking-[0.03em] text-heading leading-tight">
                    Súpravy strojov (Set Bonusy)
                  </h3>
                  <p className="m-0 mt-0.5 text-[0.7rem] font-semibold text-muted leading-snug">
                    Skompletizuj trojicu veľkostí (1★ + 2★ + 3★) alebo celú pracovnú doménu a odomkni kovový odznak.
                  </p>
                </div>
                <span
                  data-set-bonuses-counter="true"
                  className="font-tech-num px-2.5 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[0.72rem] font-black text-[#FFF6E0] shrink-0"
                >
                  {unlockedTotalBadges} / {bonuses.totalBonusesCount}
                </span>
              </div>

              {/* 1. Trojice veľkostí rovnakého stroja (1★ + 2★ + 3★) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] font-black uppercase tracking-[0.05em] text-muted">
                    Trojice strojov (1★ + 2★ + 3★)
                  </span>
                  <span className="font-tech-num text-[0.68rem] font-bold text-muted">
                    {previewAllUnlocked
                      ? bonuses.totalTriosCount
                      : bonuses.unlockedTriosCount}
                    /{bonuses.totalTriosCount}
                  </span>
                </div>

                <div
                  data-set-bonuses-trios="true"
                  className="grid grid-cols-2 gap-2"
                >
                  {displayedTrios.map((trio) => {
                    const isBadgeUnlocked = previewAllUnlocked || trio.unlocked;
                    const countShown = previewAllUnlocked
                      ? trio.totalCount
                      : trio.unlockedCount;
                    return (
                      <div
                        key={trio.id}
                        data-set-bonus-badge={trio.id}
                        data-set-bonus-unlocked={isBadgeUnlocked ? 'true' : 'false'}
                        className={`set-bonus-badge rounded-[14px] px-2.5 py-2 flex items-center gap-2 ${
                          isBadgeUnlocked
                            ? 'set-bonus-badge--gold'
                            : 'set-bonus-badge--locked'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-[0.95rem] shrink-0 border ${
                            isBadgeUnlocked
                              ? 'bg-[#F5D372]/25 border-[#F5D372]/80 shadow-sm'
                              : 'bg-app/60 border-highest/70 grayscale opacity-75'
                          }`}
                        >
                          {trio.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-tech-card text-[0.78rem] font-bold uppercase tracking-[0.02em] leading-tight truncate">
                            {trio.categoryTitle}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1">
                            <span className="text-[0.62rem] font-extrabold tracking-[0.03em] opacity-90">
                              <span className={previewAllUnlocked || trio.tiers.small ? 'text-[#DF9F76]' : 'opacity-35'}>
                                1★
                              </span>{' '}
                              <span className={previewAllUnlocked || trio.tiers.medium ? 'text-[#D6DFEB]' : 'opacity-35'}>
                                2★
                              </span>{' '}
                              <span className={previewAllUnlocked || trio.tiers.large ? 'text-[#F5D372]' : 'opacity-35'}>
                                3★
                              </span>
                            </span>
                            <span className="font-tech-num text-[0.64rem] font-black opacity-90">
                              {isBadgeUnlocked ? '✓' : `${countShown}/3`}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!previewAllUnlocked && displayedTrios.length < bonuses.totalTriosCount && (
                  <button
                    type="button"
                    data-toggle-all-trios="true"
                    onClick={() => setShowAllTrioBonuses(true)}
                    className="self-start text-[0.7rem] font-extrabold text-brand-yellow hover:underline cursor-pointer bg-transparent border-0 p-0"
                  >
                    Zobraziť všetkých {bonuses.totalTriosCount} trojíc strojov →
                  </button>
                )}
                {!previewAllUnlocked && showAllTrioBonuses && (
                  <button
                    type="button"
                    data-toggle-all-trios="true"
                    onClick={() => setShowAllTrioBonuses(false)}
                    className="self-start text-[0.7rem] font-extrabold text-muted hover:text-ink cursor-pointer bg-transparent border-0 p-0"
                  >
                    Zbaliť nezačaté trojice ↑
                  </button>
                )}
              </div>

              {/* 2. Celé pracovné domény (9 domén) */}
              <div className="flex flex-col gap-2 pt-1 border-t border-highest/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] font-black uppercase tracking-[0.05em] text-muted">
                    Pracovné domény
                  </span>
                  <span className="font-tech-num text-[0.68rem] font-bold text-muted">
                    {previewAllUnlocked
                      ? bonuses.totalDomainsCount
                      : bonuses.unlockedDomainsCount}
                    /{bonuses.totalDomainsCount}
                  </span>
                </div>

                <div
                  data-set-bonuses-domains="true"
                  className="grid grid-cols-2 gap-2"
                >
                  {bonuses.domainSets.map((dom) => {
                    const isBadgeUnlocked = previewAllUnlocked || dom.unlocked;
                    const countShown = previewAllUnlocked
                      ? dom.totalCount
                      : dom.unlockedCount;
                    return (
                      <div
                        key={dom.id}
                        data-set-bonus-badge={dom.id}
                        data-set-bonus-unlocked={isBadgeUnlocked ? 'true' : 'false'}
                        className={`set-bonus-badge rounded-[14px] px-2.5 py-2 flex items-center gap-2 ${
                          isBadgeUnlocked
                            ? 'set-bonus-badge--domain'
                            : 'set-bonus-badge--locked'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-8 h-8 rounded-full p-1.5 flex items-center justify-center shrink-0 border ${
                            isBadgeUnlocked
                              ? 'bg-[#D6DFEB]/20 border-[#D6DFEB]/80 text-[#F5D372] shadow-sm'
                              : 'bg-app/60 border-highest/70 text-muted opacity-75'
                          }`}
                        >
                          <DomainPolarityIcon
                            domain={dom.domain}
                            className="w-full h-full"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-tech-card text-[0.76rem] font-bold uppercase tracking-[0.02em] leading-tight truncate">
                            {dom.name}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1">
                            <span className="text-[0.62rem] font-bold opacity-80 truncate">
                              {isBadgeUnlocked ? 'Kovový odznak' : 'Doména'}
                            </span>
                            <span className="font-tech-num text-[0.64rem] font-black shrink-0">
                              {countShown}/{dom.totalCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}
      </div>

      {/* Detail zväčšenej karty */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karty ${selectedItem.card.categoryTitle || selectedItem.card.name}`}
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
                <h3 className="m-0 font-tech-card text-[1.16rem] font-bold uppercase tracking-[0.02em] text-heading leading-tight truncate">
                  {selectedItem.card.categoryTitle || selectedItem.card.name}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    data-card-status-pill="true"
                    className={`${selectedStatusPillClass} px-2.5 py-0.5 rounded-full text-[0.68rem] font-extrabold tracking-[0.01em] inline-flex items-center shrink-0`}
                  >
                    {RARITY_LABELS[selectedTier] || '★ Bronzová'} •{' '}
                    {isSelectedVaultLocked
                      ? '🔒 Čaká v trezore'
                      : selectedItem.unlocked
                        ? 'Odomknutá'
                        : 'Zamknutá'}
                  </span>

                  <span
                    data-bronze-garage-count="true"
                    className="bronze-garage-count-pill font-tech-num px-2.5 py-0.5 rounded-full text-[0.68rem] font-extrabold inline-flex items-center shrink-0"
                  >
                    {matchedGarageCount > 0
                      ? `V garáži: ${matchedGarageCount}×`
                      : 'Zatiaľ 0×'}
                  </span>

                  {selectedItem.card.setName && (
                    <span
                      data-card-set-pill="true"
                      className="bronze-garage-count-pill px-2.5 py-0.5 rounded-full text-[0.66rem] font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{selectedItem.card.setName}</span>
                      {selectedSetInfo && (
                        <span className="font-tech-num opacity-80">
                          {selectedSetInfo.unlockedCount}/{selectedSetInfo.totalCount}
                        </span>
                      )}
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
                <div
                  aria-hidden="true"
                  data-card-podium-bg="true"
                  className="absolute inset-0 overflow-hidden rounded-[20px] pointer-events-none flex items-center justify-center"
                >
                  <span
                    className={`card-podium-glow ${selectedPodiumGlowClass} ${
                      selectedItem.unlocked || previewAllUnlocked
                        ? ''
                        : 'card-podium-glow--locked'
                    }`}
                  />
                  <span
                    className={`card-podium-rays ${
                      selectedTier === 'silver' ? 'card-podium-rays--silver' : ''
                    } ${
                      selectedItem.unlocked || previewAllUnlocked
                        ? ''
                        : 'card-podium-rays--locked'
                    }`}
                  />
                </div>

                {/* Klikateľná karta v pomere 2:3 — otvorí celoobrazovkový náhľad */}
                <button
                  type="button"
                  onClick={openCardFullscreen}
                  aria-label="Zobraziť kartu na celé okno"
                  data-open-card-fullscreen="true"
                  data-card-detail-frame-wrap="true"
                  className="card-podium-tilt block p-0 border-0 bg-transparent cursor-zoom-in w-[min(56vw,210px)] sm:w-[230px] aspect-[2/3] h-auto shrink-0 mx-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <CollectibleCard
                    card={selectedItem.card}
                    count={selectedItem.count}
                    lockedByPaywall={selectedItem.lockedByPaywall}
                    previewUnlocked={previewAllUnlocked}
                    interactive={false}
                    frameless={true}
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

              {/* Informačný náhľad Trezoru pri 6.+ splnenej karte (fullAlbumUnlocked === false) */}
              {isSelectedVaultLocked && (
                <div
                  data-card-vault-modal="true"
                  className="shrink-0 rounded-[20px] bg-amber-400/12 border-2 border-amber-400/50 p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="text-[1.15rem]">
                      🔒
                    </span>
                    <div className="text-[0.88rem] font-black text-heading leading-tight">
                      Karta je ulovená a čaká v trezore!
                    </div>
                  </div>
                  <p className="m-0 text-[0.78rem] font-semibold text-ink/90 leading-[1.42]">
                    Prvých <strong>{summary.freeCardsLimit} získaných kariet</strong> máš zadarmo. Odomknutím plného albumu získaš okamžitý prístup ku všetkým <strong>54 zberateľským kartám</strong> bez limitu:
                  </p>
                  <ul className="m-0 pl-4 flex flex-col gap-1 text-[0.74rem] font-bold text-ink/90 leading-[1.35]">
                    <li>Všetkých 18 druhov strojov v 3 veľkostných triedach (1★, 2★, 3★)</li>
                    <li>Všetky karty z tvojho trezoru ({summary.vaultLockedCount}×) sa hneď odomknú</li>
                    <li>Kompletných 7 pracovných súprav a neobmedzený zberateľský postup</li>
                  </ul>
                  <p className="m-0 text-[0.7rem] font-bold text-muted">
                    Tip pre testovanie: plný album vieš prepnúť v Rodičovských nastaveniach.
                  </p>
                </div>
              )}

              {/* Podnadpis, technický parameter a doména */}
              <div className="shrink-0 flex flex-col items-center gap-2 text-center">
                <p className="m-0 text-[0.82rem] font-semibold text-ink/90 leading-[1.38] max-w-[320px]">
                  {selectedItem.card.description}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {selectedItem.card.specBadge && (
                    <span className="bronze-unlock-pill font-tech-card uppercase px-3 py-1 rounded-full text-[0.7rem] font-bold tracking-[0.03em] inline-flex items-center gap-1.5">
                      <span>{selectedItem.card.specBadge}</span>
                    </span>
                  )}
                  {selectedDomainMeta && (
                    <span className="bronze-garage-count-pill px-2.5 py-1 rounded-full text-[0.68rem] font-bold inline-flex items-center gap-1.5">
                      <DomainPolarityIcon
                        domain={selectedDomainMeta.id}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span>{selectedDomainMeta.label}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Náučný Bento blok: Ako pomáha a čo dokáže */}
              <div
                data-bronze-edu-section="true"
                className="shrink-0 flex flex-col gap-3"
              >
                {selectedItem.card.howItHelps && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[0.72rem] font-black uppercase tracking-[0.05em] text-muted px-0.5">
                      Ako pomáha a čo dokáže
                    </span>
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

              {/* Zoznam konkrétnych ulovených strojov v tejto karte */}
              <div
                data-caught-machines-section="true"
                className="shrink-0 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[0.72rem] font-black uppercase tracking-[0.05em] text-muted">
                    Ulovené stroje v garáži ({matchedGarageCount})
                  </span>
                </div>

                {matchedGarageCount > 0 ? (
                  <div className="flex flex-col gap-2">
                    {selectedItem.matchedMachines.map((m) => {
                      const thumb = m.thumbUrl || m.imageUrl || m.photo || '';
                      return (
                        <div
                          key={m.id}
                          data-caught-card-machine={m.id}
                          className="rounded-[14px] bg-app/90 border border-highest/75 p-2 flex items-center gap-2.5"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={m.exactName || m.name || 'Stroj'}
                              className="w-11 h-11 rounded-[10px] object-cover shrink-0 bg-elevated border border-highest/60"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-[10px] bg-elevated flex items-center justify-center text-[1.1rem] shrink-0">
                              {selectedItem.card.emoji || '🚜'}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[0.82rem] font-black text-ink truncate">
                              {m.exactName || m.name || 'Stroj'}
                            </div>
                            <div className="text-[0.68rem] font-semibold text-muted truncate">
                              {m.weight ? `${m.weight} • ` : ''}
                              {m.category}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[14px] bg-elevated/70 border border-dashed border-highest/80 px-3 py-2.5 text-[0.74rem] font-semibold text-muted text-center leading-[1.4]">
                    Odfoť stroj kategórie{' '}
                    <strong className="text-ink">
                      {selectedItem.card.categoryTitle}
                    </strong>{' '}
                    ({selectedItem.card.specBadge}) a odomkni túto kartu do svojej zbierky.
                  </div>
                )}
              </div>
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
            aria-label={`Celoobrazovkový náhľad karty ${selectedItem.card.categoryTitle || selectedItem.card.name}`}
            data-card-fullscreen-lightbox="true"
            onClick={closeCardFullscreen}
            className="card-lightbox-overlay fixed inset-0 z-[100] h-[100dvh] w-screen bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] overflow-hidden"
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
              className="card-lightbox-stage w-[min(92vw,calc(88dvh*2/3))] aspect-[2/3] h-auto shrink-0 flex items-center justify-center"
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
                  lockedByPaywall={selectedItem.lockedByPaywall}
                  previewUnlocked={previewAllUnlocked}
                  interactive={false}
                  enableTilt={false}
                  frameless={true}
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
}
