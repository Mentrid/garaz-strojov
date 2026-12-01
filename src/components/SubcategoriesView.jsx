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

  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-[18px] pt-1 pb-2.5 shrink-0">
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
            backgroundColor: group.bg,
            color: group.text,
            boxShadow: `0 3px 0 ${group.ledge}`,
          }}
          className="rounded-full py-1.5 pr-3.5 pl-2.5 text-[0.86rem] font-black inline-flex items-center gap-2 max-w-[60%] truncate"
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
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar grid grid-cols-2 auto-rows-[minmax(150px,auto)] content-start gap-3 px-[18px] pt-1.5 pb-[112px]"
      >
        {group.subcategories.map((sub) => {
          const subCount = counts.bySubcategory.get(sub.name) || 0;
          return (
            <button
              key={sub.name}
              id={`sub-tile-${sub.icon}`}
              type="button"
              onClick={() => onOpenSubcategory(sub.name)}
              aria-label={`Otvoriť podkategóriu ${sub.name} (${subCount})`}
              style={
                subCount > 0
                  ? {
                      borderColor: group.bg,
                      boxShadow: `0 5px 0 ${group.ledge}`,
                    }
                  : undefined
              }
              className={`relative rounded-[24px] px-2.5 pt-4 pb-3.5 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer bg-surface text-ink border-2 transition-[transform,filter] duration-150 active:translate-y-[3px] ${
                subCount > 0
                  ? ''
                  : 'border-elevated shadow-[0_5px_0_var(--pill-ledge)]'
              }`}
            >
              {subCount > 0 && (
                <span
                  style={{ backgroundColor: group.bg, color: group.text }}
                  className="absolute top-2.5 right-2.5 min-w-[26px] h-[26px] px-1.5 rounded-full text-[0.78rem] font-black inline-flex items-center justify-center"
                >
                  {subCount}
                </span>
              )}
              <span className="w-[74px] h-[74px] rounded-[20px] bg-elevated p-2 flex items-center justify-center shrink-0">
                <SvgIcon name={sub.icon} className="w-full h-full" />
              </span>
              <span className="text-[0.94rem] font-black leading-[1.18] break-words">
                {sub.name}
              </span>
            </button>
          );
        })}
      </main>

      <div className="absolute left-0 right-0 bottom-0 px-[18px] pt-3 pb-[calc(18px+env(safe-area-inset-bottom,0px))] bg-gradient-to-t from-app via-app/95 to-transparent pointer-events-none z-10">
        <button
          id="btn-open-camera"
          type="button"
          onClick={onOpenCamera}
          className="pointer-events-auto w-full min-h-[68px] border-0 rounded-[24px] px-5 text-[1.18rem] font-black inline-flex items-center justify-center gap-3 cursor-pointer btn-3d-orange"
        >
          <SvgIcon name="ui-camera" className="w-9 h-9" />
          <span>Pridať stroj</span>
        </button>
      </div>
    </>
  );
}
