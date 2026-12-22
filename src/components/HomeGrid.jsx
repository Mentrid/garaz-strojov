import React, { useState } from 'react';
import { CATEGORY_GROUPS, TOYS_GROUP, PARKING_GROUP } from '../categories.js';
import { ALL_CARDS } from '../cards.js';
import { computeTaxonomyCounts } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

const CATEGORY_BENTO_STYLE = {
  stavba: {
    tileClass: 'bento-cat-stavba',
    badgeBg: 'var(--bento-stavba-badge-bg)',
    badgeInk: 'var(--bento-stavba-badge-ink)',
  },
  nakladiaky: {
    tileClass: 'bento-cat-nakladiaky',
    badgeBg: 'var(--bento-nakladiaky-badge-bg)',
    badgeInk: 'var(--bento-nakladiaky-badge-ink)',
  },
  'pole-les': {
    tileClass: 'bento-cat-pole-les',
    badgeBg: 'var(--bento-pole-badge-bg)',
    badgeInk: 'var(--bento-pole-badge-ink)',
  },
  'mesto-zima': {
    tileClass: 'bento-cat-mesto-zima',
    badgeBg: 'var(--bento-mesto-badge-bg)',
    badgeInk: 'var(--bento-mesto-badge-ink)',
  },
};

const FAN_PREVIEW_CARDS = [
  {
    id: 'traktor_medium',
    src: '/cards/art/traktor_medium.webp',
    fallbackBg: 'linear-gradient(155deg, #274435 0%, #15261e 100%)',
    transform: 'translateX(-14px) translateY(3px) rotate(-13deg)',
    zIndex: 1,
  },
  {
    id: 'sklapac_medium',
    src: '/cards/art/sklapac_medium.webp',
    fallbackBg: 'linear-gradient(155deg, #4a3124 0%, #241712 100%)',
    transform: 'translateX(14px) translateY(3px) rotate(13deg)',
    zIndex: 2,
  },
  {
    id: 'bager_large',
    src: '/cards/art/bager_large.webp',
    fallbackBg: 'linear-gradient(155deg, #4d3c1c 0%, #221a0d 100%)',
    transform: 'translateX(0px) translateY(-1px) rotate(-1.5deg)',
    zIndex: 3,
  },
];

function MiniCardFan() {
  const [brokenIds, setBrokenIds] = useState(() => ({}));

  return (
    <span
      aria-hidden="true"
      className="relative w-[68px] h-[60px] shrink-0 flex items-center justify-center"
    >
      {FAN_PREVIEW_CARDS.map((card) => {
        const isBroken = Boolean(brokenIds[card.id]);
        return (
          <span
            key={card.id}
            style={{
              transform: card.transform,
              zIndex: card.zIndex,
              background: isBroken ? card.fallbackBg : '#0E131A',
            }}
            className="absolute w-[34px] h-[50px] rounded-[7px] overflow-hidden border-[1.5px] border-[#F2B644]/70 shadow-[0_6px_14px_rgba(4,8,14,0.52)] flex items-center justify-center"
          >
            {isBroken ? (
              <span className="text-[11px] font-black text-[#F5C451]">★</span>
            ) : (
              <img
                src={card.src}
                alt=""
                loading="lazy"
                onError={() =>
                  setBrokenIds((prev) =>
                    prev[card.id] ? prev : { ...prev, [card.id]: true }
                  )
                }
                className="w-full h-full object-cover"
              />
            )}
          </span>
        );
      })}
    </span>
  );
}

function CameraActionIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 text-[#141820] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.4-2h4.2l1.4 2h2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z" />
      <circle cx="12" cy="12.5" r="3.3" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-4 h-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export default function HomeGrid({
  machines,
  parkedCount,
  cardsCount = 0,
  cardsTotal = ALL_CARDS.length,
  isOnline,
  onOpenGroup,
  onOpenCards,
  onOpenToys,
  onOpenParking,
  onOpenCamera,
}) {
  const counts = computeTaxonomyCounts(machines);
  const safeCardsTotal = Math.max(1, Number(cardsTotal) || ALL_CARDS.length);
  const safeCardsCount = Math.max(0, Number(cardsCount) || 0);
  const progressPct = Math.min(
    100,
    Math.round((safeCardsCount / safeCardsTotal) * 100)
  );
  const hasParked = Number(parkedCount) > 0;

  return (
    <main
      aria-label="Hlavné kategórie strojov"
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] flex flex-col gap-3"
    >
      {/* 1. Horná 2×2 sklenená hangárová mriežka hlavných kategórií */}
      <section
        aria-label="Hlavné kategórie pracovných strojov"
        className="grid grid-cols-2 gap-3"
      >
        {CATEGORY_GROUPS.map((g, index) => {
          const groupCount = counts.byGroup.get(g.id) || 0;
          const styleSpec =
            CATEGORY_BENTO_STYLE[g.id] || CATEGORY_BENTO_STYLE.stavba;
          const staggerClass = `bento-stagger-${Math.min(index + 1, 4)}`;

          return (
            <button
              key={g.id}
              id={`group-tile-${g.id}`}
              type="button"
              onClick={() => onOpenGroup(g.id)}
              aria-label={`Otvoriť kategóriu ${g.label} (${groupCount})`}
              className={`bento-tile bento-enter ${staggerClass} ${styleSpec.tileClass} relative rounded-[20px] p-3.5 min-h-[116px] flex flex-col justify-between cursor-pointer text-left`}
            >
              {/* Horný riadok vnútri karty: medailón ikony vľavo + kontrastný odznak počtu vpravo */}
              <div className="flex items-start justify-between gap-2 w-full">
                <span className="w-11 h-11 rounded-xl bento-medallion p-2 flex items-center justify-center shrink-0">
                  <SvgIcon name={g.icon} className="w-full h-full" />
                </span>

                <span
                  style={
                    groupCount > 0
                      ? {
                          backgroundColor: styleSpec.badgeBg,
                          color: styleSpec.badgeInk,
                        }
                      : {
                          backgroundColor: 'var(--bento-count-zero-bg)',
                          color: 'var(--bento-count-zero-ink)',
                        }
                  }
                  className="font-hangar-num min-w-[28px] h-[26px] px-2 rounded-full text-[0.76rem] font-bold tabular-nums inline-flex items-center justify-center shrink-0 border border-white/10"
                >
                  {groupCount}
                </span>
              </div>

              {/* Spodný textový blok s kontrastnou technickou typografiou */}
              <div className="mt-2.5 flex flex-col min-w-0 w-full">
                <span
                  style={{ color: 'var(--bento-ink)' }}
                  className="font-hangar-heading text-[1.06rem] font-bold tracking-[0.015em] leading-[1.15] truncate"
                >
                  {g.label}
                </span>
                {g.subtitle && (
                  <span
                    style={{ color: 'var(--bento-muted)' }}
                    className="text-[0.72rem] font-medium leading-[1.28] mt-0.5 truncate"
                  >
                    {g.subtitle}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* 2. Hero banner „Album kariet“ (stredná trezorová dominanta) */}
      {typeof onOpenCards === 'function' && (
        <section aria-label="Album zberateľských kariet">
          <button
            id="group-tile-karty"
            type="button"
            onClick={onOpenCards}
            aria-label={`Otvoriť zberateľské karty strojov (${safeCardsCount} z ${safeCardsTotal} kariet)`}
            className="bento-album-banner bento-enter bento-stagger-5 group relative w-full rounded-[20px] px-3.5 py-3 flex items-center gap-3 cursor-pointer text-left"
          >
            {/* Vľavo: miniatúrny vejár 3 reálnych kariet */}
            <MiniCardFan />

            {/* V strede: názov, popis a telemetrický progres bar */}
            <div className="flex flex-col min-w-0 flex-1">
              <span
                style={{ color: 'var(--bento-album-title)' }}
                className="font-hangar-heading text-[1.04rem] font-bold tracking-[0.02em] leading-[1.15] truncate"
              >
                Karty strojov
              </span>
              <span
                style={{ color: 'var(--bento-album-sub)' }}
                className="text-[0.72rem] font-medium leading-[1.25] mt-0.5 truncate"
              >
                Zberateľský trezor tvojej garáže
              </span>

              <div className="mt-2 flex items-center gap-2">
                <div
                  style={{ backgroundColor: 'var(--bento-album-track)' }}
                  className="telemetry-bar flex-1 h-2.5 rounded-full p-[2px] overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    style={{
                      width: `${safeCardsCount > 0 ? Math.max(progressPct, 6) : 0}%`,
                      background: 'var(--bento-album-fill)',
                    }}
                    className="h-full rounded-full transition-[width] duration-300 ease-out shadow-[0_0_10px_rgba(245,196,81,0.45)]"
                  />
                </div>
                <span
                  data-home-cards-counter="true"
                  style={{ color: 'var(--bento-album-title)' }}
                  className="font-hangar-num font-tech-num text-[0.74rem] font-bold tabular-nums shrink-0"
                >
                  {safeCardsCount} / {safeCardsTotal} kariet
                </span>
              </div>
            </div>

            {/* Vpravo: kovová šípka */}
            <span
              style={{
                backgroundColor: 'var(--bento-album-arrow-bg)',
                color: 'var(--bento-album-arrow-ink)',
              }}
              className="w-8 h-8 rounded-full border border-[#F2B644]/35 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            >
              <ChevronRightIcon />
            </span>
          </button>
        </section>
      )}

      {/* 3. Kompaktná 2-stĺpcová sekcia: Hračky + Parkovisko (50 % / 50 %) */}
      <section
        aria-label="Hračky a Parkovisko"
        className="grid grid-cols-2 gap-3"
      >
        {/* Hračky — sklenená hangárová dlaždica */}
        <button
          id={`group-tile-${TOYS_GROUP.id}`}
          type="button"
          onClick={onOpenToys}
          aria-label={`Otvoriť kategóriu ${TOYS_GROUP.label} (${counts.toysCount})`}
          className="bento-tile bento-enter bento-stagger-6 bento-cat-hracky relative rounded-[20px] p-3 min-h-[100px] flex flex-col justify-between cursor-pointer text-left"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="w-10 h-10 rounded-xl bento-medallion p-1.5 flex items-center justify-center shrink-0">
              <SvgIcon name={TOYS_GROUP.icon} className="w-full h-full" />
            </span>

            <span
              style={
                counts.toysCount > 0
                  ? {
                      backgroundColor: 'var(--bento-hracky-badge-bg)',
                      color: 'var(--bento-hracky-badge-ink)',
                    }
                  : {
                      backgroundColor: 'var(--bento-count-zero-bg)',
                      color: 'var(--bento-count-zero-ink)',
                    }
              }
              className="font-hangar-num min-w-[26px] h-[24px] px-2 rounded-full text-[0.74rem] font-bold tabular-nums inline-flex items-center justify-center shrink-0 border border-white/10"
            >
              {counts.toysCount}
            </span>
          </div>

          <div className="mt-2 flex flex-col min-w-0 w-full">
            <span
              style={{ color: 'var(--bento-ink)' }}
              className="font-hangar-heading text-[0.98rem] font-bold tracking-[0.015em] leading-[1.15] truncate"
            >
              {TOYS_GROUP.label}
            </span>
            <span
              style={{ color: 'var(--bento-muted)' }}
              className="text-[0.7rem] font-medium leading-[1.2] mt-0.5 truncate"
            >
              Modely a LEGO
            </span>
          </div>
        </button>

        {/* Parkovisko — neutrálne pri 0, jantárové upozornenie pri > 0 */}
        <button
          id={`group-tile-${PARKING_GROUP.id}`}
          type="button"
          onClick={onOpenParking}
          aria-label={`Otvoriť priečinok ${PARKING_GROUP.label} (${parkedCount})`}
          className={`bento-tile bento-enter bento-stagger-7 ${
            hasParked ? 'bento-cat-parkovisko-active' : 'bento-cat-parkovisko-idle'
          } relative rounded-[20px] p-3 min-h-[100px] flex flex-col justify-between cursor-pointer text-left`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="w-10 h-10 rounded-xl bento-medallion p-1.5 flex items-center justify-center shrink-0">
              <SvgIcon name={PARKING_GROUP.icon} className="w-full h-full" />
            </span>

            <span
              style={
                hasParked
                  ? {
                      backgroundColor: 'var(--bento-parking-active-badge-bg)',
                      color: 'var(--bento-parking-active-badge-ink)',
                    }
                  : {
                      backgroundColor: 'var(--bento-count-zero-bg)',
                      color: 'var(--bento-count-zero-ink)',
                    }
              }
              className="font-hangar-num min-w-[26px] h-[24px] px-2 rounded-full text-[0.74rem] font-bold tabular-nums inline-flex items-center justify-center gap-1 shrink-0 border border-white/10"
            >
              {hasParked && (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#141820] animate-pulse"
                />
              )}
              <span>{parkedCount}</span>
            </span>
          </div>

          <div className="mt-2 flex flex-col min-w-0 w-full">
            <span className="flex items-center gap-1.5 min-w-0">
              <span
                style={{ color: 'var(--bento-ink)' }}
                className="font-hangar-heading text-[0.98rem] font-bold tracking-[0.015em] leading-[1.15] truncate"
              >
                {PARKING_GROUP.label}
              </span>
              {!isOnline && (
                <span className="font-hangar-heading px-1.5 py-[1px] rounded-full bg-[#F2B644] text-[#141820] text-[0.58rem] font-bold uppercase tracking-[0.04em] shrink-0">
                  Offline
                </span>
              )}
            </span>
            <span
              style={{
                color: hasParked
                  ? 'var(--bento-parking-active-sub)'
                  : 'var(--bento-muted)',
              }}
              className="text-[0.7rem] font-medium leading-[1.2] mt-0.5 truncate"
            >
              {hasParked ? 'Čakajú na rozpoznanie' : 'Žiadne čakajúce'}
            </span>
          </div>
        </button>
      </section>

      {/* 4. Spodná plávajúca akčná lišta („Pridať stroj“) — Floating Pill Dock */}
      <div className="sticky bottom-[calc(12px+env(safe-area-inset-bottom,0px))] mt-auto pt-2 flex justify-center pointer-events-none z-10">
        <div className="floating-dock pointer-events-auto p-1.5 w-full max-w-[292px] flex items-center justify-center">
          <button
            id="btn-open-camera"
            type="button"
            onClick={onOpenCamera}
            aria-label="Pridať stroj"
            className="bento-cta-pill btn-amber-primary w-full min-h-[52px] px-6 rounded-full inline-flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <CameraActionIcon />
            <span className="font-hangar-heading text-[1.04rem] font-bold uppercase tracking-[0.04em] text-[#141820]">
              Pridať stroj
            </span>
          </button>
        </div>
      </div>
    </main>
  );
}
