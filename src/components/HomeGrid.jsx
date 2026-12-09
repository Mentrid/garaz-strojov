import React from 'react';
import { CATEGORY_GROUPS, TOYS_GROUP, PARKING_GROUP } from '../categories.js';
import { computeTaxonomyCounts } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function HomeGrid({
  machines,
  parkedCount,
  cardsCount = 0,
  cardsTotal = 11,
  isOnline,
  onOpenGroup,
  onOpenCards,
  onOpenToys,
  onOpenParking,
  onOpenCamera,
}) {
  const counts = computeTaxonomyCounts(machines);

  return (
    <>
      <main
        aria-label="Hlavné kategórie strojov"
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-2 pb-[106px] flex flex-col gap-3.5"
      >
        {/* Horná 2×2 mriežka hlavných kategórií s presahujúcimi kruhovými ikonami */}
        <section
          aria-label="Hlavné kategórie pracovných strojov"
          className="grid grid-cols-2 gap-x-3.5 gap-y-11 pt-8"
        >
          {CATEGORY_GROUPS.map((g) => {
            const groupCount = counts.byGroup.get(g.id) || 0;
            const gradient =
              g.gradient || `linear-gradient(180deg, ${g.bg} 0%, ${g.bg} 100%)`;
            const cardLedge = g.cardLedge || g.ledge;
            const badgeBg =
              g.badgeBg ||
              'radial-gradient(circle at 35% 28%, #ffffff 0%, #f1f5f9 100%)';

            return (
              <button
                key={g.id}
                id={`group-tile-${g.id}`}
                type="button"
                onClick={() => onOpenGroup(g.id)}
                aria-label={`Otvoriť kategóriu ${g.label} (${groupCount})`}
                style={{
                  background: gradient,
                  boxShadow: `inset 0 2px 2px rgba(255,255,255,0.55), 0 6px 0 ${cardLedge}, 0 12px 20px rgba(0,0,0,0.26)`,
                }}
                className="relative rounded-[26px] px-2.5 pt-11 pb-3.5 min-h-[126px] flex flex-col items-center justify-end gap-0.5 cursor-pointer text-center card-3d-glossy"
              >
                {/* Horný lesk orezaný dovnútra karty */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[24px] overflow-hidden pointer-events-none"
                >
                  <span className="block w-full h-1/2 card-gloss-sheen" />
                </span>

                {/* Kruhový odznak s ikonou presahujúci cez horný okraj karty */}
                <span
                  style={{ background: badgeBg }}
                  className="absolute left-1/2 -top-[34px] -translate-x-1/2 w-[70px] h-[70px] rounded-full border-[3px] border-white shadow-[0_6px_14px_rgba(0,0,0,0.22),inset_0_2px_4px_rgba(255,255,255,0.9)] p-2.5 flex items-center justify-center pointer-events-none z-10"
                >
                  <SvgIcon name={g.icon} className="w-full h-full" />
                </span>

                {/* Počítadlo strojov v skupine (ak > 0) */}
                {groupCount > 0 && (
                  <span className="absolute -top-2 -right-1.5 min-w-[28px] h-[28px] px-1.5 rounded-full bg-white text-[#18202c] border-2 border-black/15 shadow-md text-[0.78rem] font-black inline-flex items-center justify-center z-10">
                    {groupCount}
                  </span>
                )}

                <span className="relative z-[1] text-[1.16rem] font-black tracking-[-0.015em] leading-[1.15] text-white card-title-shadow break-words">
                  {g.label}
                </span>
                {g.subtitle && (
                  <span
                    className={`relative z-[1] text-[0.74rem] font-extrabold leading-[1.2] ${
                      g.subtitleClass || 'text-white/95'
                    }`}
                  >
                    {g.subtitle}
                  </span>
                )}
              </button>
            );
          })}
        </section>

        {/* Spodné široké 3D karty: Karty čiat, Hračky a Parkovisko */}
        <section
          aria-label="Karty, Hračky a Parkovisko"
          className="flex flex-col gap-3.5 mt-1"
        >
          {/* Akvarelová pergamenová karta: Zberateľské karty čiat */}
          {typeof onOpenCards === 'function' && (
            <button
              id="group-tile-karty"
              type="button"
              onClick={onOpenCards}
              aria-label={`Otvoriť zberateľské karty čiat (${cardsCount} z ${cardsTotal})`}
              className="relative w-full rounded-[24px] px-3.5 py-2.5 flex items-center gap-3.5 cursor-pointer text-left card-3d-glossy cards-entry-tile"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-[22px] overflow-hidden pointer-events-none"
              >
                <span className="block w-full h-1/2 card-gloss-sheen" />
              </span>

              <span className="absolute -top-2.5 -right-1.5 min-w-[36px] h-[30px] px-2 rounded-full bg-[#3A2E25] border-[2px] border-[#f8ecd2] text-[#FFF6E0] text-[0.76rem] font-black shadow-md inline-flex items-center justify-center z-10">
                {cardsCount}/{cardsTotal}
              </span>

              <span className="relative z-[1] w-[58px] h-[58px] shrink-0 flex items-center justify-center">
                <img
                  src="/cards/frames/medallion-ring.png"
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-contain drop-shadow-sm"
                />
                <img
                  src="/cards/medallions/bager.png"
                  alt=""
                  aria-hidden="true"
                  className="relative z-[1] w-[74%] h-[74%] object-contain"
                />
              </span>

              <span className="relative z-[1] flex flex-col min-w-0">
                <span className="text-[1.18rem] font-black tracking-[-0.015em] leading-[1.15] text-[#3A2E25]">
                  Karty
                </span>
                <span className="text-[0.76rem] font-extrabold leading-[1.25] text-[#5c4732] truncate">
                  Zberateľské karty čiat ({cardsTotal} čiat)
                </span>
              </span>
            </button>
          )}

          {/* Fialová široká karta: Hračky */}
          <button
            id={`group-tile-${TOYS_GROUP.id}`}
            type="button"
            onClick={onOpenToys}
            aria-label={`Otvoriť kategóriu ${TOYS_GROUP.label} (${counts.toysCount})`}
            style={{
              background: TOYS_GROUP.gradient,
              boxShadow: `inset 0 2px 2px rgba(255,255,255,0.52), 0 6px 0 ${TOYS_GROUP.cardLedge}, 0 12px 20px rgba(0,0,0,0.26)`,
            }}
            className="relative w-full rounded-[24px] px-3.5 py-2.5 flex items-center gap-3.5 cursor-pointer text-left card-3d-glossy"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-[22px] overflow-hidden pointer-events-none"
            >
              <span className="block w-full h-1/2 card-gloss-sheen" />
            </span>

            {counts.toysCount > 0 && (
              <span className="absolute -top-2.5 -right-1.5 min-w-[30px] h-[30px] px-2 rounded-full bg-gradient-to-b from-[#d8b4fe] to-[#7c3aed] border-[2.5px] border-white text-white text-[0.82rem] font-black shadow-md inline-flex items-center justify-center z-10">
                {counts.toysCount}
              </span>
            )}

            <span
              style={{ background: TOYS_GROUP.badgeBg }}
              className="relative z-[1] w-[58px] h-[58px] rounded-full border-[3px] border-white shadow-[0_5px_12px_rgba(0,0,0,0.22)] p-2 flex items-center justify-center shrink-0"
            >
              <SvgIcon name={TOYS_GROUP.icon} className="w-full h-full" />
            </span>

            <span className="relative z-[1] flex flex-col min-w-0">
              <span className="text-[1.18rem] font-black tracking-[-0.015em] leading-[1.15] text-white card-title-shadow">
                {TOYS_GROUP.label}
              </span>
              <span className="text-[0.76rem] font-bold leading-[1.25] text-white/90 truncate">
                Modely, makety a hračkárske stroje
              </span>
            </span>
          </button>

          {/* Modrá široká karta: Parkovisko */}
          <button
            id={`group-tile-${PARKING_GROUP.id}`}
            type="button"
            onClick={onOpenParking}
            aria-label={`Otvoriť priečinok ${PARKING_GROUP.label} (${parkedCount})`}
            style={{
              background: PARKING_GROUP.gradient,
              boxShadow: `inset 0 2px 2px rgba(255,255,255,0.52), 0 6px 0 ${PARKING_GROUP.cardLedge}, 0 12px 20px rgba(0,0,0,0.26)`,
            }}
            className="relative w-full rounded-[24px] px-3.5 py-2.5 flex items-center gap-3.5 cursor-pointer text-left card-3d-glossy"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-[22px] overflow-hidden pointer-events-none"
            >
              <span className="block w-full h-1/2 card-gloss-sheen" />
            </span>

            {/* Okrúhly odznak s počtom v pravom hornom rohu */}
            <span className="absolute -top-2.5 -right-1.5 min-w-[30px] h-[30px] px-2 rounded-full bg-gradient-to-b from-[#93c5fd] to-[#2563eb] border-[2.5px] border-white text-white text-[0.82rem] font-black shadow-md inline-flex items-center justify-center z-10">
              {parkedCount}
            </span>

            <span
              style={{ background: PARKING_GROUP.badgeBg }}
              className="relative z-[1] w-[58px] h-[58px] rounded-full border-[3px] border-white shadow-[0_5px_12px_rgba(0,0,0,0.22)] p-2 flex items-center justify-center shrink-0"
            >
              <SvgIcon name={PARKING_GROUP.icon} className="w-full h-full" />
            </span>

            <span className="relative z-[1] flex flex-col min-w-0">
              <span className="flex items-center gap-2">
                <span className="text-[1.18rem] font-black tracking-[-0.015em] leading-[1.15] text-white card-title-shadow">
                  {PARKING_GROUP.label}
                </span>
                {!isOnline && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#2b1b00] text-[0.65rem] font-black uppercase tracking-[0.02em]">
                    Offline
                  </span>
                )}
              </span>
              <span className="text-[0.76rem] font-bold leading-[1.25] text-white/90 truncate">
                Fotky čakajúce na rozpoznanie
              </span>
            </span>
          </button>
        </section>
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
