import React from 'react';
import { CATEGORY_GROUPS, TOYS_GROUP, PARKING_GROUP } from '../categories.js';
import { computeTaxonomyCounts } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function HomeGrid({
  machines,
  parkedCount,
  isOnline,
  onOpenGroup,
  onOpenToys,
  onOpenParking,
  onOpenCamera,
}) {
  const counts = computeTaxonomyCounts(machines);
  const parkingSubText = !isOnline
    ? 'Offline'
    : parkedCount > 0
    ? 'Pripravené'
    : '';

  return (
    <>
      <main
        aria-label="Hlavné kategórie strojov"
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar grid grid-cols-2 auto-rows-[minmax(168px,1fr)] content-start gap-3.5 px-[18px] pt-4 pb-[108px]"
      >
        {CATEGORY_GROUPS.map((g) => {
          const groupCount = counts.byGroup.get(g.id) || 0;
          return (
            <button
              key={g.id}
              id={`group-tile-${g.id}`}
              type="button"
              onClick={() => onOpenGroup(g.id)}
              aria-label={`Otvoriť kategóriu ${g.label} (${groupCount})`}
              style={{
                backgroundColor: g.bg,
                color: g.text,
                boxShadow: `0 7px 0 ${g.ledge}, 0 12px 24px rgba(0,0,0,0.22)`,
              }}
              className="relative border-0 rounded-[28px] px-3 pt-[18px] pb-4 flex flex-col items-center justify-center gap-2.5 cursor-pointer text-center overflow-hidden transition-[transform,filter] duration-150 hover:brightness-105 active:translate-y-[5px]"
            >
              {groupCount > 0 && (
                <span className="absolute top-3 right-3 min-w-7 h-7 px-2 rounded-full bg-[#0b0e13]/25 text-current text-[0.84rem] font-black inline-flex items-center justify-center">
                  {groupCount}
                </span>
              )}
              <span className="w-[82px] h-[82px] rounded-[24px] bg-white/25 p-[9px] flex items-center justify-center shrink-0">
                <SvgIcon name={g.icon} className="w-full h-full" />
              </span>
              <span className="text-[1.12rem] font-black tracking-[-0.015em] leading-[1.15] break-words">
                {g.label}
              </span>
            </button>
          );
        })}

        {/* 5. dlaždica: Hračky */}
        <button
          id={`group-tile-${TOYS_GROUP.id}`}
          type="button"
          onClick={onOpenToys}
          aria-label={`Otvoriť kategóriu ${TOYS_GROUP.label} (${counts.toysCount})`}
          style={{
            backgroundColor: TOYS_GROUP.bg,
            color: TOYS_GROUP.text,
            boxShadow: `0 7px 0 ${TOYS_GROUP.ledge}, 0 12px 24px rgba(0,0,0,0.22)`,
          }}
          className="relative border-0 rounded-[28px] px-3 pt-[18px] pb-4 flex flex-col items-center justify-center gap-2.5 cursor-pointer text-center overflow-hidden transition-[transform,filter] duration-150 hover:brightness-105 active:translate-y-[5px]"
        >
          {counts.toysCount > 0 && (
            <span className="absolute top-3 right-3 min-w-7 h-7 px-2 rounded-full bg-[#0b0e13]/25 text-current text-[0.84rem] font-black inline-flex items-center justify-center">
              {counts.toysCount}
            </span>
          )}
          <span className="w-[82px] h-[82px] rounded-[24px] bg-white/25 p-[9px] flex items-center justify-center shrink-0">
            <SvgIcon name={TOYS_GROUP.icon} className="w-full h-full" />
          </span>
          <span className="text-[1.12rem] font-black tracking-[-0.015em] leading-[1.15] break-words">
            {TOYS_GROUP.label}
          </span>
        </button>

        {/* 6. dlaždica: Parkovisko (vždy viditeľné) */}
        <button
          id={`group-tile-${PARKING_GROUP.id}`}
          type="button"
          onClick={onOpenParking}
          aria-label={`Otvoriť priečinok ${PARKING_GROUP.label} (${parkedCount})`}
          style={{
            backgroundColor: PARKING_GROUP.bg,
            color: PARKING_GROUP.text,
            boxShadow: `0 7px 0 ${PARKING_GROUP.ledge}, 0 12px 24px rgba(0,0,0,0.22)`,
          }}
          className="relative border-0 rounded-[28px] px-3 pt-[18px] pb-4 flex flex-col items-center justify-center gap-2.5 cursor-pointer text-center overflow-hidden transition-[transform,filter] duration-150 hover:brightness-105 active:translate-y-[5px]"
        >
          {parkingSubText && (
            <span
              className={`absolute top-3 left-3 px-2 py-1 rounded-full text-[0.68rem] font-black tracking-[0.01em] ${
                !isOnline
                  ? 'bg-amber-500/90 text-[#1f1600]'
                  : 'bg-[#0b0e13]/25 text-white'
              }`}
            >
              {parkingSubText}
            </span>
          )}
          <span
            className={`absolute top-3 right-3 min-w-7 h-7 px-2 rounded-full bg-[#0b0e13]/25 text-current text-[0.84rem] font-black inline-flex items-center justify-center ${
              parkedCount === 0 ? 'opacity-70' : ''
            }`}
          >
            {parkedCount}
          </span>
          <span className="w-[82px] h-[82px] rounded-[24px] bg-white/25 p-[9px] flex items-center justify-center shrink-0">
            <SvgIcon name={PARKING_GROUP.icon} className="w-full h-full" />
          </span>
          <span className="text-[1.12rem] font-black tracking-[-0.015em] leading-[1.15] break-words">
            {PARKING_GROUP.label}
          </span>
        </button>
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
