import React, { useEffect, useMemo, useState } from 'react';
import {
  CARD_DOMAINS,
  MACHINE_TYPE_SPEC_BY_KEY,
  MACHINE_TYPE_SPECS,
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

const METRIC_LABEL_BY_ARCHETYPE = Object.freeze({
  zeriav: 'Nosnosť',
  vozik: 'Nosnosť',
  plosina: 'Pracovný dosah',
  finiser: 'Šírka pokládky',
  kombajn: 'Šírka lišty',
  domiesavac: 'Objem bubna',
});

function parseNumericBounds(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return [];
  const matches = rawText.match(/\d+(?:[.,]\d+)?/g);
  if (!matches) return [];
  return matches
    .map((m) => Number.parseFloat(m.replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function clampTelemetryRatio(value, min = 0.18, max = 0.96) {
  if (!Number.isFinite(value)) return min;
  return Number(Math.max(min, Math.min(max, value)).toFixed(3));
}

/**
 * Odvodí zoznam reálnych číselných parametrov karty pre kovové telemetrické progress bary.
 * Ak karta nemá číselné špecifikácie (bez rozpoznanej jednotky a bez `card.power`), vráti `[]`.
 */
export function buildCardTelemetryBars(card) {
  if (!card || typeof card !== 'object') return [];
  const archetypeKey = String(card.categoryId || card.archetypeId || '').trim();
  const sizeClass = String(card.sizeTier || card.sizeClass || '')
    .trim()
    .toLowerCase();
  const spec = archetypeKey ? MACHINE_TYPE_SPEC_BY_KEY.get(archetypeKey) || null : null;
  const bars = [];

  // 1. Primárny číselný parameter zo `specBadge` (hmotnosť, nosnosť, výkon, dosah, šírka alebo objem)
  const rawRange = String(card.specBadge || '').split('•')[0]?.trim() || '';
  const rangeNums = parseNumericBounds(rawRange);
  const hasRecognizedUnit =
    /\d\s*(?:t|kg|m3|m³|k|hp|kw|m)(?![a-z0-9áäčďéíĺľňóôŕšťúýž])/i.test(rawRange);
  if (rangeNums.length > 0 && hasRecognizedUnit) {
    const unit =
      spec?.metricUnit ||
      (rawRange.includes('m³') || /\bm3\b/i.test(rawRange)
        ? 'm3'
        : /\b(k|hp|kw)\b/i.test(rawRange)
          ? 'hp'
          : /\bm\b/i.test(rawRange)
            ? 'm'
            : 't');
    const label =
      METRIC_LABEL_BY_ARCHETYPE[archetypeKey] ||
      (unit === 'hp'
        ? 'Výkon motora'
        : unit === 'm3'
          ? 'Objem'
          : unit === 'm'
            ? 'Dosah / šírka'
            : 'Hmotnosť');

    let ratio;
    if (Array.isArray(spec?.thresholds) && spec.thresholds.length >= 2) {
      const [smallMax, largeMin] = spec.thresholds;
      const scaleMax = largeMin * 1.25;
      if (sizeClass === 'small') {
        ratio = clampTelemetryRatio(smallMax / scaleMax, 0.24, 0.44);
      } else if (sizeClass === 'large') {
        ratio = 0.95;
      } else {
        ratio = clampTelemetryRatio(((smallMax + largeMin) / 2) / scaleMax, 0.52, 0.74);
      }
    } else {
      ratio = sizeClass === 'small' ? 0.34 : sizeClass === 'large' ? 0.95 : 0.64;
    }

    bars.push({
      id: 'primary-metric',
      label,
      value: rawRange,
      ratio,
    });
  }

  // 2. Doplnkový číselný výkon motora (`card.power`), ak ho má karta reálne definovaný (napr. Buldozér)
  const rawPower = typeof card.power === 'string' ? card.power.trim() : '';
  const powerNums = parseNumericBounds(rawPower);
  const alreadyHasPower = bars.some((b) => /výkon/i.test(b.label));
  if (rawPower && powerNums.length > 0 && !alreadyHasPower) {
    const currentMid =
      powerNums.length >= 2 ? (powerNums[0] + powerNums[1]) / 2 : powerNums[0];
    let maxTierMid = currentMid;
    if (spec?.tiers) {
      for (const tierSpec of Object.values(spec.tiers)) {
        const nums = parseNumericBounds(tierSpec?.power || '');
        if (nums.length > 0) {
          const mid = nums.length >= 2 ? (nums[0] + nums[1]) / 2 : nums[0];
          if (mid > maxTierMid) maxTierMid = mid;
        }
      }
    }
    const ratio =
      maxTierMid > 0
        ? clampTelemetryRatio((currentMid / maxTierMid) * 0.95, 0.2, 0.95)
        : sizeClass === 'small'
          ? 0.32
          : sizeClass === 'large'
            ? 0.95
            : 0.62;

    bars.push({
      id: 'power',
      label: 'Výkon motora',
      value: rawPower,
      ratio,
    });
  }

  return bars;
}

const OUTER_RETICLE_TICKS = Array.from({ length: 24 }, (_, idx) => {
  const angleDeg = idx * 15;
  const rad = (angleDeg * Math.PI) / 180;
  const isCardinal = idx % 6 === 0;
  const isMajor = idx % 3 === 0;
  const rInner = isCardinal ? 140 : isMajor ? 145 : 149;
  const rOuter = isCardinal ? 160 : 156;
  return {
    key: angleDeg,
    x1: (180 + Math.cos(rad) * rInner).toFixed(1),
    y1: (180 + Math.sin(rad) * rInner).toFixed(1),
    x2: (180 + Math.cos(rad) * rOuter).toFixed(1),
    y2: (180 + Math.sin(rad) * rOuter).toFixed(1),
    isCardinal,
    isMajor,
  };
});

const INNER_RETICLE_TICKS = Array.from({ length: 12 }, (_, idx) => {
  const angleDeg = idx * 30;
  const rad = (angleDeg * Math.PI) / 180;
  return {
    key: angleDeg,
    x1: (180 + Math.cos(rad) * 111).toFixed(1),
    y1: (180 + Math.sin(rad) * 111).toFixed(1),
    x2: (180 + Math.cos(rad) * 119).toFixed(1),
    y2: (180 + Math.sin(rad) * 119).toFixed(1),
  };
});

const PODIUM_SPARKS = Object.freeze([
  { left: '16%', bottom: '10%', size: 4, duration: '5.4s', delay: '-1.2s', driftX: '10px' },
  { left: '25%', bottom: '18%', size: 3, duration: '6.8s', delay: '-3.6s', driftX: '-12px' },
  { left: '35%', bottom: '8%', size: 4.5, duration: '5.9s', delay: '-0.5s', driftX: '14px' },
  { left: '47%', bottom: '14%', size: 3, duration: '7.4s', delay: '-4.8s', driftX: '-8px' },
  { left: '58%', bottom: '10%', size: 4, duration: '6.2s', delay: '-2.3s', driftX: '11px' },
  { left: '68%', bottom: '16%', size: 3.5, duration: '7.8s', delay: '-5.5s', driftX: '-14px' },
  { left: '77%', bottom: '12%', size: 4.5, duration: '5.2s', delay: '-2.9s', driftX: '8px' },
  { left: '84%', bottom: '20%', size: 3, duration: '6.6s', delay: '-4.1s', driftX: '-10px' },
]);

function TechnicalReticleBg({ tier = 'bronze', unlocked = true }) {
  const strokeColor =
    tier === 'diamond'
      ? 'var(--tier-diamond)'
      : tier === 'gold'
        ? 'var(--tier-gold)'
        : tier === 'silver'
          ? 'var(--tier-silver)'
          : 'var(--tier-bronze)';

  return (
    <svg
      viewBox="0 0 360 360"
      data-card-tech-reticle="true"
      aria-hidden="true"
      className={`relative w-[min(86vw,312px)] h-[min(86vw,312px)] sm:w-[340px] sm:h-[340px] pointer-events-none select-none ${
        unlocked ? 'opacity-[0.70]' : 'opacity-[0.36]'
      }`}
      fill="none"
    >
      {/* Vonkajší kalibračný prstenec s dielikmi stupnice (42s CCW) */}
      <g className="card-tech-reticle-ring">
        <circle
          cx="180"
          cy="180"
          r="156"
          stroke={strokeColor}
          strokeWidth="1.4"
          strokeDasharray="10 8 2 8"
          opacity="0.94"
        />
        <circle
          cx="180"
          cy="180"
          r="166"
          stroke={strokeColor}
          strokeWidth="2.1"
          strokeDasharray="34 226"
          strokeLinecap="round"
          opacity="0.82"
        />
        {OUTER_RETICLE_TICKS.map((t) => (
          <line
            key={t.key}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={strokeColor}
            strokeWidth={t.isCardinal ? '1.85' : t.isMajor ? '1.3' : '1'}
            strokeLinecap="round"
            opacity={t.isCardinal ? '0.98' : t.isMajor ? '0.84' : '0.68'}
          />
        ))}
      </g>

      {/* Vnútorný presný technický okruh (28s CW) */}
      <g className="card-tech-reticle-ring--reverse">
        <circle
          cx="180"
          cy="180"
          r="122"
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeDasharray="24 10 4 10"
          opacity="0.92"
        />
        {INNER_RETICLE_TICKS.map((t) => (
          <line
            key={t.key}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={strokeColor}
            strokeWidth="1.05"
            strokeLinecap="round"
            opacity="0.72"
          />
        ))}
        <circle
          cx="180"
          cy="180"
          r="92"
          stroke={strokeColor}
          strokeWidth="0.95"
          strokeDasharray="3 7"
          opacity="0.65"
        />
      </g>

      {/* Statické osi zameriavača, rohové zarážky a rohové krížiky (+) */}
      <path
        d="M18 180h46M296 180h46M180 18v40M180 302v40"
        stroke={strokeColor}
        strokeWidth="1.05"
        strokeLinecap="round"
        opacity="0.74"
      />
      <path
        d="M66 56h18M66 56v18M294 56h-18M294 56v18M66 304h18M66 304v-18M294 304h-18M294 304v-18"
        stroke={strokeColor}
        strokeWidth="1.65"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M38 44h12M44 38v12M310 44h12M316 38v12M38 316h12M44 310v12M310 316h12M316 310v12"
        stroke={strokeColor}
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.82"
      />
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

  const selectedTelemetryBars = useMemo(
    () => buildCardTelemetryBars(selectedItem?.card),
    [selectedItem?.card]
  );

  const openCardModal = (cardId) => {
    setSelectedCardId(cardId);
  };

  const closeCardModal = () => {
    setSelectedCardId(null);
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
      : selectedTier === 'diamond'
        ? 'card-status-pill--diamond-unlocked'
        : selectedTier === 'gold'
          ? 'card-status-pill--gold-unlocked'
          : selectedTier === 'silver'
            ? 'card-status-pill--silver-unlocked'
            : 'card-status-pill--bronze-unlocked';
  const selectedPodiumGlowClass =
    selectedTier === 'diamond'
      ? 'card-podium-glow--diamond'
      : selectedTier === 'gold'
        ? 'card-podium-glow--gold'
        : selectedTier === 'silver'
          ? 'card-podium-glow--silver'
          : 'card-podium-glow--bronze';
  const selectedPodiumStageClass =
    selectedTier === 'diamond'
      ? 'card-podium-stage--diamond'
      : selectedTier === 'gold'
        ? 'card-podium-stage--gold'
        : selectedTier === 'silver'
          ? 'card-podium-stage--silver'
          : 'card-podium-stage--bronze';
  const isSelectedPodiumUnlocked = Boolean(
    selectedItem?.unlocked || previewAllUnlocked
  );
  const showSelectedPodiumSparks =
    selectedTier === 'gold' || selectedTier === 'diamond';
  const selectedDomainMeta = selectedItem?.card?.domain
    ? CARD_DOMAINS[selectedItem.card.domain] || null
    : null;

  return (
    <main
      aria-label="Zberateľské karty strojov"
      data-cards-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta s tlačidlom Späť, celkovým počítadlom (57 kariet) a kovovými filtrami */}
      <div className="px-4 pt-2.5 pb-2 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            id="btn-cards-back"
            type="button"
            onClick={onBack}
            className="pill-filter font-hangar-heading inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.82rem] font-bold cursor-pointer active:translate-y-[1px]"
          >
            <span aria-hidden="true">←</span>
            <span>Garáž</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h2 className="m-0 font-hangar-heading text-[1.06rem] font-bold tracking-[0.02em] text-heading truncate">
              Karty strojov
            </h2>
            <span
              data-cards-unlocked-counter="true"
              className="bg-[#3A2E25] text-[#FFF6E0] border border-[#F2B644]/85 font-hangar-num font-tech-num tabular-nums px-2.5 py-0.5 rounded-full text-[0.75rem] font-bold shadow-sm shrink-0"
            >
              {previewAllUnlocked
                ? summary.totalCount
                : summary.unlockedTotalCount}{' '}
              / {summary.totalCount}
            </span>
          </div>
        </div>

        {/* Filtre veľkostných tried: kovové pill tlačidlá */}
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
                className={`px-1.5 py-1.5 rounded-[14px] text-center cursor-pointer ${
                  active ? 'pill-filter-active' : 'pill-filter'
                }`}
              >
                <div className="font-hangar-heading text-[0.68rem] font-bold leading-tight truncate">
                  {tab.shortLabel}
                </div>
                <div
                  className={`font-hangar-num font-tech-num tabular-nums text-[0.62rem] font-bold mt-0.5 ${
                    active ? 'text-[#F5C451]' : 'text-muted'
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
          className="glass-vault-panel grid grid-cols-2 gap-1 p-1 rounded-[16px]"
        >
          <button
            type="button"
            aria-pressed={!previewAllUnlocked}
            onClick={() => setPreviewAllUnlocked(false)}
            className={`font-hangar-heading tabular-nums px-2.5 py-1.5 rounded-[12px] text-[0.74rem] font-bold transition-colors cursor-pointer ${
              !previewAllUnlocked
                ? 'pill-filter-active'
                : 'text-muted hover:text-ink bg-transparent border border-transparent'
            }`}
          >
            Moja garáž ({summary.unlockedTotalCount})
          </button>
          <button
            type="button"
            aria-pressed={previewAllUnlocked}
            onClick={() => setPreviewAllUnlocked(true)}
            className={`font-hangar-heading px-2.5 py-1.5 rounded-[12px] text-[0.74rem] font-bold transition-colors cursor-pointer ${
              previewAllUnlocked
                ? 'pill-filter-active'
                : 'text-muted hover:text-ink bg-transparent border border-transparent'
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
            className="glass-vault-panel mb-3 rounded-[16px] border-[#F2B644]/55 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span aria-hidden="true" className="text-[1rem] shrink-0">
                🔒
              </span>
              <div className="min-w-0">
                <div className="font-hangar-heading tabular-nums text-[0.8rem] font-bold text-[#F5C451] leading-tight">
                  V trezore čaká {summary.vaultLockedCount}{' '}
                  {summary.vaultLockedCount === 1
                    ? 'karta'
                    : summary.vaultLockedCount < 5
                      ? 'karty'
                      : 'kariet'}
                </div>
                <div className="text-[0.68rem] font-medium text-muted leading-snug">
                  Prvých {summary.freeCardsLimit} získaných kariet máš zadarmo. Ťukni na kartu v trezore pre viac info.
                </div>
              </div>
            </div>
          </div>
        )}

        {visibleCards.length === 0 ? (
          <div
            data-cards-empty-state="true"
            className="glass-vault-panel mt-4 rounded-[22px] border-[#F2B644]/35 px-5 py-7 text-center flex flex-col items-center gap-3"
          >
            <div className="w-14 h-14 rounded-full telemetry-bar border-[#F2B644]/60 flex items-center justify-center text-[1.6rem] shadow-md">
              🚜
            </div>
            <h3 className="m-0 font-hangar-heading text-[1.06rem] font-bold text-heading">
              Zatiaľ nemáš žiadnu kartu v tejto triede
            </h3>
            <p className="m-0 text-[0.8rem] font-medium text-muted leading-[1.48] max-w-[290px]">
              Odfoť skutočné stroje do garáže — každá kategória má 3 úrovne kariet podľa veľkosti: bronzovú ★, striebornú ★★ a zlatú ★★★.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="btn-amber-primary font-hangar-heading mt-1 px-5 py-2 rounded-full text-[0.8rem] font-bold uppercase tracking-[0.04em] cursor-pointer"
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
              className="glass-vault-panel mt-5 rounded-[22px] p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="m-0 font-hangar-heading font-tech-card text-[0.98rem] font-bold uppercase tracking-[0.03em] text-heading leading-tight">
                    Súpravy strojov (Set Bonusy)
                  </h3>
                  <p className="m-0 mt-0.5 text-[0.7rem] font-medium text-muted leading-snug">
                    Skompletizuj trojicu veľkostí (1★ + 2★ + 3★) alebo celú pracovnú doménu a odomkni kovový odznak.
                  </p>
                </div>
                <span
                  data-set-bonuses-counter="true"
                  className="telemetry-bar font-hangar-num font-tech-num tabular-nums px-2.5 py-0.5 rounded-full border-[#F2B644]/55 text-[0.72rem] font-bold text-[#F5C451] shrink-0"
                >
                  {unlockedTotalBadges} / {bonuses.totalBonusesCount}
                </span>
              </div>

              {/* 1. Trojice veľkostí rovnakého stroja (1★ + 2★ + 3★) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-hangar-heading text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-muted">
                    Trojice strojov (1★ + 2★ + 3★)
                  </span>
                  <span className="font-hangar-num font-tech-num tabular-nums text-[0.68rem] font-bold text-muted">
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
                              ? 'bg-[#F5C451]/20 border-[#F5C451]/75 shadow-sm'
                              : 'bg-app/60 border-highest/70 grayscale opacity-75'
                          }`}
                        >
                          {trio.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-hangar-heading text-[0.76rem] font-bold uppercase tracking-[0.02em] leading-tight truncate">
                            {trio.categoryTitle}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1">
                            <span className="text-[0.62rem] font-bold tracking-[0.03em] opacity-90">
                              <span className={previewAllUnlocked || trio.tiers.small ? 'text-[#C87D55]' : 'opacity-35'}>
                                1★
                              </span>{' '}
                              <span className={previewAllUnlocked || trio.tiers.medium ? 'text-[#9FB0C2]' : 'opacity-35'}>
                                2★
                              </span>{' '}
                              <span className={previewAllUnlocked || trio.tiers.large ? 'text-[#F5C451]' : 'opacity-35'}>
                                3★
                              </span>
                            </span>
                            <span className="font-hangar-num font-tech-num tabular-nums text-[0.64rem] font-bold opacity-90">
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
                    className="self-start font-hangar-heading text-[0.72rem] font-bold text-[#F2B644] hover:underline cursor-pointer bg-transparent border-0 p-0"
                  >
                    Zobraziť všetkých {bonuses.totalTriosCount} trojíc strojov →
                  </button>
                )}
                {!previewAllUnlocked && showAllTrioBonuses && (
                  <button
                    type="button"
                    data-toggle-all-trios="true"
                    onClick={() => setShowAllTrioBonuses(false)}
                    className="self-start font-hangar-heading text-[0.72rem] font-bold text-muted hover:text-ink cursor-pointer bg-transparent border-0 p-0"
                  >
                    Zbaliť nezačaté trojice ↑
                  </button>
                )}
              </div>

              {/* 2. Celé pracovné domény (9 domén) */}
              <div className="flex flex-col gap-2 pt-2 border-t border-highest/45">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-hangar-heading text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-muted">
                    Pracovné domény
                  </span>
                  <span className="font-hangar-num font-tech-num tabular-nums text-[0.68rem] font-bold text-muted">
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
                              ? 'bg-[#9FB0C2]/20 border-[#9FB0C2]/75 text-[#F5C451] shadow-sm'
                              : 'bg-app/60 border-highest/70 text-muted opacity-75'
                          }`}
                        >
                          <DomainPolarityIcon
                            domain={dom.domain}
                            className="w-full h-full"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-hangar-heading text-[0.74rem] font-bold uppercase tracking-[0.02em] leading-tight truncate">
                            {dom.name}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1">
                            <span className="text-[0.62rem] font-medium opacity-80 truncate">
                              {isBadgeUnlocked ? 'Kovový odznak' : 'Doména'}
                            </span>
                            <span className="font-hangar-num font-tech-num tabular-nums text-[0.64rem] font-bold shrink-0">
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

      {/* Detail zväčšenej karty — Fullscreen na mobile bez čiernych okrajov, Trezorový modal na desktope */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karty ${selectedItem.card.categoryTitle || selectedItem.card.name}`}
          data-card-detail-modal="true"
          onClick={closeCardModal}
          className="fixed inset-0 sm:absolute z-50 m-0 p-0 sm:p-4 bg-[#0E131A] sm:bg-[#070B11]/82 sm:backdrop-blur-[8px] flex items-stretch sm:items-center justify-center"
        >
          <div
            data-card-detail-sheet="true"
            onClick={(e) => e.stopPropagation()}
            className="card-detail-sheet w-full h-full min-h-[100dvh] sm:min-h-0 sm:h-auto sm:max-w-[392px] sm:max-h-[92dvh] m-0 p-0 rounded-none sm:rounded-[26px] border-0 sm:border sm:border-[#F2B644]/25 shadow-none sm:shadow-2xl flex flex-col overflow-hidden"
          >
            {/* 1. Pevná hlavička modalu */}
            <div
              data-card-modal-header="true"
              className="shrink-0 px-4 pt-[max(0.625rem,env(safe-area-inset-top))] sm:pt-3 pb-2 border-b border-highest/45 flex items-start justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <h3 className="m-0 font-hangar-heading font-tech-card text-[1.12rem] font-bold uppercase tracking-[0.03em] text-heading leading-tight truncate">
                  {selectedItem.card.categoryTitle || selectedItem.card.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    data-card-status-pill="true"
                    className={`${selectedStatusPillClass} px-2.5 py-0.5 rounded-full text-[0.68rem] font-bold tracking-[0.02em] inline-flex items-center shrink-0`}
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
                    className="bronze-garage-count-pill font-hangar-num font-tech-num tabular-nums px-2.5 py-0.5 rounded-full text-[0.68rem] font-bold inline-flex items-center shrink-0"
                  >
                    {matchedGarageCount > 0
                      ? `V garáži: ${matchedGarageCount}×`
                      : 'Zatiaľ 0×'}
                  </span>

                  {selectedItem.card.setName && (
                    <span
                      data-card-set-pill="true"
                      className="bronze-garage-count-pill px-2.5 py-0.5 rounded-full text-[0.66rem] font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{selectedItem.card.setName}</span>
                      {selectedSetInfo && (
                        <span className="font-hangar-num tabular-nums opacity-85">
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
                className="bento-header-btn w-8 h-8 rounded-full font-bold text-[1.05rem] leading-none inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>

            {/* 2. Plynulo posúvateľný stred modalu */}
            <div
              data-card-modal-body="true"
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar px-4 pt-1.5 card-modal-scroll-body flex flex-col gap-2.5"
            >
              {/* Pódium pre zberateľskú kartu (Hero Showcase) — bez vnútorného obdĺžnikového rámiku */}
              <div
                data-card-detail-podium="true"
                className="card-detail-podium shrink-0 -mx-4 px-4 py-1 sm:py-2"
              >
                <div
                  aria-hidden="true"
                  data-card-podium-bg="true"
                  data-card-podium-tier={selectedTier}
                  className={`absolute inset-0 overflow-hidden pointer-events-none z-0 flex items-center justify-center card-podium-stage ${selectedPodiumStageClass} ${
                    isSelectedPodiumUnlocked ? '' : 'card-podium-stage--locked'
                  }`.trim()}
                >
                  {/* Vrstva 0: Optický spotlight kužeľ (/ui/detail-spotlight.webp) s mix-blend-mode: screen */}
                  <img
                    src="/ui/detail-spotlight.webp"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    data-card-podium-spotlight="true"
                    className={`card-podium-spotlight absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none mix-blend-screen ${
                      isSelectedPodiumUnlocked ? 'opacity-95' : 'opacity-45'
                    }`}
                  />

                  {/* Technická mriežka Hangáru presvetľovaná radarovým lúčom */}
                  <div className="card-podium-grid" />

                  {/* Vrstva A: Dýchajúca radiálna aura podľa triedy karty */}
                  <span
                    data-card-podium-aura="true"
                    className={`card-podium-glow ${selectedPodiumGlowClass} ${
                      isSelectedPodiumUnlocked ? '' : 'card-podium-glow--locked'
                    }`.trim()}
                  />

                  {/* Vrstva B: Rotujúci radarový kužeľ svetla orezaný kruhovou maskou */}
                  <div
                    data-card-podium-radar="true"
                    className={`card-podium-radar ${
                      isSelectedPodiumUnlocked ? '' : 'card-podium-radar--locked'
                    }`.trim()}
                  >
                    <div className="card-podium-radar-beam" />
                  </div>

                  {/* Vrstva C: Technické SVG prstence, dieliky stupnice a rohové krížiky */}
                  <TechnicalReticleBg
                    tier={selectedTier}
                    unlocked={isSelectedPodiumUnlocked}
                  />

                  {/* Iskry stúpajúce za kartou (gold & diamond) */}
                  {showSelectedPodiumSparks && (
                    <div
                      data-card-podium-sparks="true"
                      className={`card-podium-sparks ${
                        isSelectedPodiumUnlocked ? '' : 'card-podium-sparks--locked'
                      }`.trim()}
                    >
                      {PODIUM_SPARKS.map((spark, idx) => (
                        <span
                          key={idx}
                          className="card-podium-spark"
                          style={{
                            left: spark.left,
                            bottom: spark.bottom,
                            width: `${spark.size}px`,
                            height: `${spark.size}px`,
                            '--spark-duration': spark.duration,
                            '--spark-delay': spark.delay,
                            '--spark-drift-x': spark.driftX,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Kompletná 3-vrstvová karta s kovovými lištami v pomere 2:3 a 3D náklonom */}
                <div
                  data-card-detail-frame-wrap="true"
                  className="card-podium-tilt relative z-10 cursor-default w-[min(52vw,194px)] sm:w-[216px] aspect-[2/3] h-auto shrink-0 mx-auto"
                >
                  <CollectibleCard
                    card={selectedItem.card}
                    count={selectedItem.count}
                    lockedByPaywall={selectedItem.lockedByPaywall}
                    previewUnlocked={previewAllUnlocked}
                    interactive={false}
                    enableTilt={true}
                    className="w-full h-full cursor-default"
                  />
                </div>
              </div>

              {/* Informačný náhľad Trezoru pri 6.+ splnenej karte (fullAlbumUnlocked === false) */}
              {isSelectedVaultLocked && (
                <div
                  data-card-vault-modal="true"
                  className="glass-vault-panel shrink-0 rounded-[20px] border-[#F2B644]/55 p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="text-[1.15rem]">
                      🔒
                    </span>
                    <div className="font-hangar-heading text-[0.9rem] font-bold text-[#F5C451] leading-tight">
                      Karta je ulovená a čaká v trezore!
                    </div>
                  </div>
                  <p className="m-0 text-[0.78rem] font-medium text-ink/90 leading-[1.45]">
                    Prvých <strong>{summary.freeCardsLimit} získaných kariet</strong> máš zadarmo. Odomknutím plného albumu získaš okamžitý prístup ku všetkým <strong>{summary.totalCount} zberateľským kartám</strong> bez limitu:
                  </p>
                  <ul className="m-0 pl-4 flex flex-col gap-1 text-[0.74rem] font-semibold text-ink/90 leading-[1.38]">
                    <li>Všetkých {MACHINE_TYPE_SPECS.length} druhov strojov v 3 veľkostných triedach (1★, 2★, 3★)</li>
                    <li>Všetky karty z tvojho trezoru ({summary.vaultLockedCount}×) sa hneď odomknú</li>
                    <li>Kompletných 7 pracovných súprav a neobmedzený zberateľský postup</li>
                  </ul>
                  <p className="m-0 text-[0.7rem] font-medium text-muted">
                    Tip pre testovanie: plný album vieš prepnúť v Rodičovských nastaveniach.
                  </p>
                </div>
              )}

              {/* Sklenený panel telemetrie a vlastností pod kartou */}
              <div
                data-card-telemetry-panel="true"
                className="telemetry-bar shrink-0 rounded-[18px] px-3 py-2.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-hangar-heading text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-muted">
                    Telemetria & špecifikácia
                  </span>
                  {selectedItem.card.specBadge && (
                    <span className="bronze-unlock-pill font-hangar-heading uppercase px-2.5 py-0.5 rounded-full text-[0.66rem] font-bold tracking-[0.04em] inline-flex items-center">
                      {selectedItem.card.specBadge}
                    </span>
                  )}
                </div>

                {selectedItem.card.description && (
                  <p className="m-0 text-[0.79rem] font-medium text-ink/92 leading-[1.4]">
                    {selectedItem.card.description}
                  </p>
                )}

                {selectedTelemetryBars.length > 0 && (
                  <div
                    data-card-telemetry-bars="true"
                    className="flex flex-col gap-2 pt-0.5"
                  >
                    {selectedTelemetryBars.map((bar) => (
                      <div
                        key={`${selectedItem.card.id}-${bar.id}`}
                        data-card-telemetry-bar={bar.id}
                        className="flex flex-col gap-1"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[0.66rem] font-semibold uppercase tracking-[0.06em] text-muted">
                            {bar.label}
                          </span>
                          <span
                            data-card-telemetry-value={bar.id}
                            className="font-hangar-num tabular-nums text-[0.74rem] font-bold text-heading"
                          >
                            {bar.value}
                          </span>
                        </div>
                        <div className="telemetry-bar card-telemetry-track">
                          <span
                            data-card-telemetry-fill={selectedTier}
                            className={`card-telemetry-fill card-telemetry-fill--${selectedTier}`}
                            style={{ '--telemetry-scale': bar.ratio }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-[minmax(0,0.92fr)_minmax(0,1.22fr)_minmax(0,0.86fr)] gap-1.5 pt-1 border-t border-highest/40">
                  <div className="rounded-[12px] bg-app/50 border border-highest/35 px-2 py-1.5 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[0.6rem] font-semibold uppercase tracking-[0.05em] text-muted">
                      Trieda
                    </span>
                    <span className="font-hangar-heading text-[11px] leading-tight font-bold text-heading">
                      {RARITY_LABELS[selectedTier] || '★ Bronzová'}
                    </span>
                  </div>

                  <div
                    data-card-domain-box="true"
                    className="rounded-[12px] bg-app/50 border border-highest/35 px-2 py-1.5 flex flex-col gap-0.5 min-w-0"
                  >
                    <span className="text-[0.6rem] font-semibold uppercase tracking-[0.05em] text-muted">
                      Doména
                    </span>
                    <span className="font-hangar-heading text-[11px] leading-tight font-bold text-heading inline-flex items-start gap-1 min-w-0">
                      {selectedDomainMeta && (
                        <DomainPolarityIcon
                          domain={selectedDomainMeta.id}
                          className="w-3.5 h-3.5 shrink-0 mt-[1px] text-[#F2B644]"
                        />
                      )}
                      <span
                        data-card-domain-label="true"
                        className="whitespace-normal break-words"
                      >
                        {selectedDomainMeta ? selectedDomainMeta.label : 'Stroj'}
                      </span>
                    </span>
                  </div>

                  <div className="rounded-[12px] bg-app/50 border border-highest/35 px-2 py-1.5 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[0.6rem] font-semibold uppercase tracking-[0.05em] text-muted">
                      Úlovky
                    </span>
                    <span className="font-hangar-num tabular-nums text-[11px] leading-tight font-bold text-[#F5C451]">
                      {matchedGarageCount}× v garáži
                    </span>
                  </div>
                </div>
              </div>

              {/* Náučný Bento blok: Ako pomáha a čo dokáže */}
              <div
                data-bronze-edu-section="true"
                className="shrink-0 flex flex-col gap-3"
              >
                {selectedItem.card.howItHelps && (
                  <div className="flex flex-col gap-1.5">
                    <span className="font-hangar-heading text-[0.72rem] font-bold uppercase tracking-[0.06em] text-muted px-0.5">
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
                      <p className="m-0 text-[0.82rem] font-medium leading-[1.48] flex-1">
                        {selectedItem.card.howItHelps}
                      </p>
                    </div>
                  </div>
                )}

                {Array.isArray(selectedItem.card.capabilities) &&
                  selectedItem.card.capabilities.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <span className="font-hangar-heading text-[0.72rem] font-bold uppercase tracking-[0.06em] text-muted px-0.5">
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
                              <span className="text-[0.79rem] font-semibold leading-[1.38] flex-1">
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
                  <span className="font-hangar-heading text-[0.72rem] font-bold uppercase tracking-[0.06em] text-muted">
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
                          className="telemetry-bar rounded-[14px] p-2 flex items-center gap-2.5"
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
                            <div className="font-hangar-heading text-[0.84rem] font-bold text-ink truncate">
                              {m.exactName || m.name || 'Stroj'}
                            </div>
                            <div className="text-[0.68rem] font-medium text-muted truncate">
                              {m.weight ? `${m.weight} • ` : ''}
                              {m.category}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="telemetry-bar rounded-[14px] border-dashed px-3 py-2.5 text-[0.74rem] font-medium text-muted text-center leading-[1.42]">
                    Odfoť stroj kategórie{' '}
                    <strong className="text-ink">
                      {selectedItem.card.categoryTitle}
                    </strong>{' '}
                    ({selectedItem.card.specBadge}) a odomkni túto kartu do svojej zbierky.
                  </div>
                )}
              </div>
            </div>

            {/* 3. Pevná spodná lišta so zaobleným jantárovým primárnym tlačidlom */}
            <div
              data-card-modal-footer="true"
              className="shrink-0 px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-highest/45"
            >
              <button
                type="button"
                onClick={closeCardModal}
                className="bento-modal-close-pill btn-amber-primary font-hangar-heading w-full py-2.5 rounded-full text-[0.9rem] font-bold uppercase tracking-[0.04em] cursor-pointer"
              >
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
