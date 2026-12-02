import React from 'react';
import { computeTaxonomyCounts } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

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

  const groupGradient =
    group.gradient || `linear-gradient(180deg, ${group.bg} 0%, ${group.bg} 100%)`;
  const groupCardLedge = group.cardLedge || group.ledge;
  const groupBadgeBg =
    group.badgeBg ||
    'radial-gradient(circle at 35% 28%, #ffffff 0%, #f1f5f9 100%)';

  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-4 pt-1 pb-2 shrink-0">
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
          style={{
            background: groupGradient,
            boxShadow: `inset 0 2px 1px rgba(255,255,255,0.45), 0 4px 0 ${groupCardLedge}, 0 6px 12px rgba(0,0,0,0.2)`,
          }}
          className="rounded-full py-1.5 pr-3.5 pl-2.5 text-[0.88rem] font-black text-white card-title-shadow border border-white/45 inline-flex items-center gap-2 max-w-[60%] truncate"
        >
          <SvgIcon name={group.icon} className="w-6 h-6" />
          <span className="truncate">
            {group.label}
            {groupCount > 0 ? ` (${groupCount})` : ''}
          </span>
        </span>
      </div>

      <main
        aria-label={`Podkategórie v skupine ${group.label}`}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y no-scrollbar px-4 pt-9"
      >
        <div className="grid grid-cols-2 auto-rows-max gap-x-3.5 gap-y-11 pb-[108px]">
          {group.subcategories.map((sub) => {
            const subCount = counts.bySubcategory.get(sub.name) || 0;
            return (
              <button
                key={sub.name}
                id={`sub-tile-${sub.icon}`}
                type="button"
                onClick={() => onOpenSubcategory(sub.name)}
                aria-label={`Otvoriť podkategóriu ${sub.name} (${subCount})`}
                style={{
                  background: groupGradient,
                  boxShadow: `inset 0 2px 2px rgba(255,255,255,0.55), 0 6px 0 ${groupCardLedge}, 0 12px 20px rgba(0,0,0,0.26)`,
                }}
                className="relative rounded-[26px] px-2.5 pt-11 pb-3.5 min-h-[122px] flex flex-col items-center justify-end gap-1 text-center cursor-pointer card-3d-glossy"
              >
                {/* Horný vnútorný lesk orezaný dovnútra karty */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[24px] overflow-hidden pointer-events-none"
                >
                  <span className="block w-full h-1/2 card-gloss-sheen" />
                </span>

                {/* Kruhový odznak s ikonou podkategórie presahujúci cez horný okraj */}
                <span
                  style={{ background: groupBadgeBg }}
                  className="absolute left-1/2 -top-[33px] -translate-x-1/2 w-[68px] h-[68px] rounded-full border-[3px] border-white shadow-[0_6px_14px_rgba(0,0,0,0.22),inset_0_2px_4px_rgba(255,255,255,0.9)] p-2.5 flex items-center justify-center pointer-events-none z-10"
                >
                  <SvgIcon name={sub.icon} className="w-full h-full" />
                </span>

                {/* Počet uložených strojov v podkategórii */}
                {subCount > 0 && (
                  <span className="absolute -top-2 -right-1.5 min-w-[28px] h-[28px] px-1.5 rounded-full bg-white text-[#18202c] border-2 border-black/15 shadow-md text-[0.78rem] font-black inline-flex items-center justify-center z-10">
                    {subCount}
                  </span>
                )}

                <span className="relative z-[1] text-[0.98rem] font-black leading-[1.18] tracking-[-0.01em] text-white card-title-shadow break-words">
                  {sub.name}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* Spodné plne zaoblené 3D tlačidlo Pridať stroj */}
      <div className="absolute left-0 right-0 bottom-0 px-4 pt-2 pb-[calc(14px+env(safe-area-inset-bottom,0px))] pointer-events-none z-10">
        <button
          id="btn-open-camera"
          type="button"
          onClick={onOpenCamera}
          className="pointer-events-auto relative w-full min-h-[64px] px-5 text-[1.28rem] font-black inline-flex items-center justify-center gap-3 cursor-pointer btn-3d-cta-pill overflow-hidden"
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-3 top-0 h-1/2 rounded-full card-gloss-sheen pointer-events-none"
          />
          <span className="relative z-[1] w-11 h-11 rounded-[13px] bg-white shadow-[0_3px_8px_rgba(0,0,0,0.2)] p-1.5 flex items-center justify-center -rotate-3 shrink-0">
            <SvgIcon name="ui-camera" className="w-full h-full" />
          </span>
          <span className="relative z-[1] card-title-shadow tracking-[-0.015em]">
            Pridať stroj
          </span>
        </button>
      </div>
    </>
  );
}
