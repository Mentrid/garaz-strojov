import React, { useEffect, useMemo, useState } from 'react';
import {
  MEDALLION_RING_PATH,
  summarizeCrewCardsForGarage,
} from '../cards.js';
import { getSubcategoryMeta } from '../categories.js';
import CollectibleCard from './CollectibleCard.jsx';

const RARITY_LABELS = {
  bronze: 'Bronzová čata',
  silver: 'Strieborná čata',
  gold: 'Zlatá čata',
  diamond: 'Diamantová čata',
};

export default function CardsView({
  machines = [],
  existingCrews = [],
  onBack,
}) {
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);

  const cardSummaries = useMemo(
    () => summarizeCrewCardsForGarage(machines, existingCrews),
    [machines, existingCrews]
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

  useEffect(() => {
    if (!selectedCardId) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedCardId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCardId]);

  return (
    <main
      aria-label="Zberateľské karty čiat"
      data-cards-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta s tlačidlom Späť a testovacím prepínačom režimu */}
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
              className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[0.74rem] font-black text-amber-300 shrink-0"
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
      </div>

      {/* Mriežka všetkých 11 základných kariet čiat */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-1 pb-6">
        <div
          data-cards-grid="true"
          className="grid grid-cols-2 gap-3"
        >
          {cardSummaries.map((item) => {
            const fulfilledCount = item.slotStates.filter((s) => s.fulfilled).length;
            const totalSlots = item.card.slots.length;
            const isPreviewBonus =
              previewAllUnlocked && !item.hasBrandBonus && item.card.rarity === 'diamond';

            return (
              <div key={item.card.id} className="flex flex-col gap-1.5">
                <CollectibleCard
                  card={item.card}
                  count={item.count}
                  brandBonus={item.hasBrandBonus || isPreviewBonus}
                  brandName={
                    item.brandName || (isPreviewBonus ? 'Rovnaká značka' : null)
                  }
                  slotStates={item.slotStates}
                  previewUnlocked={previewAllUnlocked}
                  onClick={() => setSelectedCardId(item.card.id)}
                />
                <div className="px-1 flex items-center justify-between gap-1 text-[0.68rem] font-extrabold">
                  {previewAllUnlocked ? (
                    <span className="text-amber-300/95 truncate">
                      {RARITY_LABELS[item.card.rarity] || 'Karta čaty'}
                    </span>
                  ) : item.count > 0 ? (
                    <span className="text-emerald-400 truncate">
                      Poskladaná • ×{item.count}
                    </span>
                  ) : (
                    <span className="text-muted truncate">
                      Sloty: {fulfilledCount}/{totalSlots}
                    </span>
                  )}
                  {!previewAllUnlocked && item.hasBrandBonus && (
                    <span className="text-amber-400 shrink-0" title="Bonus rovnakej značky">
                      ★ Bonus
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detail / náhľad zväčšenej karty po kliknutí */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karty ${selectedItem.card.name}`}
          data-card-detail-modal="true"
          onClick={() => setSelectedCardId(null)}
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
                onClick={() => setSelectedCardId(null)}
                aria-label="Zavrieť detail karty"
                className="w-8 h-8 rounded-full bg-elevated border border-highest text-ink font-black text-[0.95rem] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Zväčšená karta */}
            <div className="w-full max-w-[238px] mx-auto">
              <CollectibleCard
                card={selectedItem.card}
                count={selectedItem.count}
                brandBonus={
                  selectedItem.hasBrandBonus ||
                  (previewAllUnlocked && selectedItem.card.rarity === 'diamond')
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

            {selectedItem.hasBrandBonus && (
              <div className="px-3 py-1.5 rounded-[12px] bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[0.76rem] font-extrabold text-center">
                ★ Bonus jednej značky
                {selectedItem.brandName ? `: ${selectedItem.brandName}` : ''}
              </div>
            )}

            {/* Požadované stroje (sloty karty) */}
            <div className="flex flex-col gap-2">
              <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                Požadované stroje ({selectedItem.card.slots.length})
              </span>
              <div className="flex flex-col gap-1.5">
                {selectedItem.slotStates.map(({ slot, fulfilled, matchedMachine }) => {
                  const subNames = (slot.subcategoryIds || [])
                    .map((id) => getSubcategoryMeta(id)?.name || id)
                    .join(' alebo ');
                  const isVisuallyFulfilled = previewAllUnlocked || fulfilled;

                  return (
                    <div
                      key={slot.id}
                      className="rounded-[14px] bg-elevated/85 border border-highest/70 px-2.5 py-2 flex items-center gap-2.5"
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
                        {matchedMachine && (
                          <div className="text-[0.7rem] font-extrabold text-emerald-400 truncate">
                            Spárované: {matchedMachine.exactName || matchedMachine.name}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[0.68rem] font-black shrink-0 ${
                          fulfilled
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : previewAllUnlocked
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                            : 'bg-surface text-muted border border-highest'
                        }`}
                      >
                        {fulfilled
                          ? 'Máš ✓'
                          : previewAllUnlocked
                          ? 'Náhľad'
                          : 'Chýba'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Spárované fotky z garáže, ak už čata existuje */}
            {selectedItem.crews.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[0.72rem] font-black uppercase tracking-[0.04em] text-muted">
                  Tvoje poskladané čaty ({selectedItem.crews.length})
                </span>
                <div className="flex flex-col gap-2">
                  {selectedItem.crews.map((crew, idx) => (
                    <div
                      key={crew.id}
                      className="rounded-[14px] bg-app/90 border border-highest/70 p-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[0.74rem] font-extrabold">
                        <span className="text-ink">Čata #{idx + 1}</span>
                        {crew.brandBonus && (
                          <span className="text-amber-400">
                            ★ {crew.brandName || 'Jedna značka'}
                          </span>
                        )}
                      </div>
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
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedCardId(null)}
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
