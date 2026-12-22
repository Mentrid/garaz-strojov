import React from 'react';
import { computeTaxonomyCounts } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

const GROUP_BENTO_THEME = {
  stavba: {
    tileClass: 'bento-cat-stavba',
    pillBg: 'var(--bento-stavba-bg)',
    pillBorder: 'var(--bento-stavba-border)',
    badgeBg: 'var(--bento-stavba-badge-bg)',
    badgeInk: 'var(--bento-stavba-badge-ink)',
  },
  nakladiaky: {
    tileClass: 'bento-cat-nakladiaky',
    pillBg: 'var(--bento-nakladiaky-bg)',
    pillBorder: 'var(--bento-nakladiaky-border)',
    badgeBg: 'var(--bento-nakladiaky-badge-bg)',
    badgeInk: 'var(--bento-nakladiaky-badge-ink)',
  },
  'pole-les': {
    tileClass: 'bento-cat-pole-les',
    pillBg: 'var(--bento-pole-bg)',
    pillBorder: 'var(--bento-pole-border)',
    badgeBg: 'var(--bento-pole-badge-bg)',
    badgeInk: 'var(--bento-pole-badge-ink)',
  },
  'mesto-zima': {
    tileClass: 'bento-cat-mesto-zima',
    pillBg: 'var(--bento-mesto-bg)',
    pillBorder: 'var(--bento-mesto-border)',
    badgeBg: 'var(--bento-mesto-badge-bg)',
    badgeInk: 'var(--bento-mesto-badge-ink)',
  },
};

function ArrowLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-4 h-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </svg>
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

export default function SubcategoriesView({
  group,
  machines,
  onBack,
  onOpenSubcategory,
  onOpenCamera,
}) {
  if (!group) return null;

  const counts = computeTaxonomyCounts(machines);
  const groupCount = counts.byGroup.get(group.id) || 0;
  const themeSpec = GROUP_BENTO_THEME[group.id] || GROUP_BENTO_THEME.stavba;

  return (
    <>
      {/* 1. Horná navigačná lišta podkategórie */}
      <div className="flex items-center justify-between gap-2.5 px-3.5 pt-1 pb-2.5 shrink-0">
        <button
          id="btn-back-to-groups"
          type="button"
          onClick={onBack}
          aria-label="Späť na hlavné kategórie"
          className="bento-back-pill font-hangar-heading rounded-full py-2 pr-3.5 pl-3 text-[0.86rem] font-bold tracking-[0.015em] inline-flex items-center gap-1.5 cursor-pointer shrink-0 active:translate-y-[1px]"
        >
          <ArrowLeftIcon />
          <span>Kategórie</span>
        </button>

        <span
          style={{
            background: themeSpec.pillBg,
            borderColor: themeSpec.pillBorder,
            color: 'var(--bento-ink)',
          }}
          aria-label={`Kategória ${group.label}, počet strojov: ${groupCount}`}
          className="bento-group-pill font-hangar-heading rounded-full py-1.5 pr-3 pl-2 text-[0.84rem] font-bold tracking-[0.015em] inline-flex items-center gap-2 max-w-[62%] min-w-0"
        >
          <span className="w-6 h-6 rounded-lg bento-medallion p-1 flex items-center justify-center shrink-0">
            <SvgIcon name={group.icon} className="w-full h-full" />
          </span>
          <span className="truncate">{group.label}</span>
          <span
            className="opacity-45 shrink-0"
            aria-hidden="true"
          >
            ·
          </span>
          <span className="font-hangar-num tabular-nums font-bold shrink-0">{groupCount}</span>
        </span>
      </div>

      {/* 2. Bento mriežka podkategórií (2 stĺpce) + plávajúce tlačidlo Pridať stroj */}
      <main
        aria-label={`Podkategórie v skupine ${group.label}`}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y no-scrollbar px-3.5 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] flex flex-col gap-3.5"
      >
        <section
          aria-label={`Zoznam podkategórií v skupine ${group.label}`}
          className="grid grid-cols-2 auto-rows-max gap-3.5"
        >
          {group.subcategories.map((sub, index) => {
            const subCount = counts.bySubcategory.get(sub.name) || 0;
            const isActive = subCount > 0;
            const staggerDelayMs = Math.min(index * 35, 280);

            return (
              <button
                key={sub.name}
                id={`sub-tile-${sub.icon}`}
                type="button"
                onClick={() => onOpenSubcategory(sub.name)}
                aria-label={`Otvoriť podkategóriu ${sub.name} (${subCount})`}
                style={{ animationDelay: `${staggerDelayMs}ms` }}
                className={`bento-enter relative rounded-[20px] p-3.5 min-h-[114px] flex flex-col justify-between cursor-pointer text-left ${
                  isActive
                    ? `bento-tile ${themeSpec.tileClass}`
                    : 'bento-tile-empty'
                }`}
              >
                {/* Horný riadok vnútri karty: medailón ikony vľavo + odznak počtu vpravo */}
                <div className="flex items-start justify-between gap-2 w-full">
                  <span
                    className={`w-11 h-11 rounded-xl bento-medallion p-2 flex items-center justify-center shrink-0 ${
                      isActive ? '' : 'opacity-75'
                    }`}
                  >
                    <SvgIcon name={sub.icon} className="w-full h-full" />
                  </span>

                  <span
                    style={
                      isActive
                        ? {
                            backgroundColor: themeSpec.badgeBg,
                            color: themeSpec.badgeInk,
                          }
                        : {
                            backgroundColor: 'var(--bento-count-zero-bg)',
                            color: 'var(--bento-count-zero-ink)',
                          }
                    }
                    className={`font-hangar-num min-w-[28px] h-[26px] px-2 rounded-full text-[0.76rem] font-bold tabular-nums inline-flex items-center justify-center shrink-0 border border-white/10 ${
                      isActive ? '' : 'opacity-80'
                    }`}
                  >
                    {subCount}
                  </span>
                </div>

                {/* Spodný názov podkategórie */}
                <div className="mt-2.5 min-w-0 w-full">
                  <span
                    style={{ color: 'var(--bento-ink)' }}
                    className={`font-hangar-heading block text-[0.98rem] font-bold leading-[1.18] tracking-[0.015em] break-words ${
                      isActive ? '' : 'opacity-90'
                    }`}
                  >
                    {sub.name}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* 3. Spodná plávajúca akčná lišta („Pridať stroj“) — Floating Pill Dock */}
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
    </>
  );
}
