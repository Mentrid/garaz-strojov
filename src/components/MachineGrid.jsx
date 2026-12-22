import React from 'react';
import SvgIcon from './SvgIcon.jsx';
import MachineCard from './MachineCard.jsx';

export default function MachineGrid({
  backLabel,
  onBack,
  badgeLabel,
  badgeIconName,
  badgeIconHtml,
  badgeBg,
  badgeText,
  badgeLedge,
  machines,
  emptyTitle,
  emptyDescription,
  emptyCtaLabel = 'Pridať stroj',
  ariaLabel,
  onOpenMachine,
  onOpenCamera,
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-[18px] pt-1 pb-2.5 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="bento-back-pill font-hangar-heading rounded-full py-2 pr-3.5 pl-2.5 text-[0.88rem] font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <SvgIcon name="ui-back" className="w-5 h-5" />
          <span>{backLabel}</span>
        </button>

        <span
          style={{
            backgroundColor: badgeBg,
            color: badgeText,
            boxShadow: `0 3px 0 ${badgeLedge}`,
          }}
          className="font-hangar-heading tabular-nums rounded-full py-1.5 pr-3.5 pl-2.5 text-[0.86rem] font-bold inline-flex items-center gap-2 max-w-[60%] truncate"
        >
          <SvgIcon name={badgeIconName} html={badgeIconHtml} className="w-6 h-6" />
          <span className="truncate">
            {badgeLabel}
            {machines.length > 0 ? ` (${machines.length})` : ''}
          </span>
        </span>
      </div>

      {machines.length === 0 ? (
        <main
          aria-label={`Prázdna kategória ${badgeLabel}`}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] py-4 flex items-center justify-center"
        >
          <div className="glass-vault-panel w-full rounded-[28px] p-6 flex flex-col items-center text-center gap-3.5">
            <div className="w-24 h-24 rounded-[26px] bento-medallion p-3 flex items-center justify-center">
              <SvgIcon
                name={badgeIconName}
                html={badgeIconHtml}
                className="w-full h-full"
              />
            </div>
            <h2 className="m-0 font-hangar-heading text-[1.32rem] font-bold text-heading">
              {emptyTitle}
            </h2>
            <p className="m-0 text-[0.88rem] font-medium leading-[1.45] text-muted">
              {emptyDescription}
            </p>
            <button
              id="btn-add-first-machine"
              type="button"
              onClick={onOpenCamera}
              className="bento-cta-pill btn-amber-primary font-hangar-heading w-full min-h-[58px] rounded-full px-5 text-[1.06rem] font-bold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-3 cursor-pointer mt-1"
            >
              <SvgIcon name="ui-camera" className="w-7 h-7" />
              <span>{emptyCtaLabel}</span>
            </button>
          </div>
        </main>
      ) : (
        <>
          <main
            aria-label={ariaLabel}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y no-scrollbar px-[18px] pt-1.5"
          >
            <div className="grid grid-cols-2 auto-rows-max items-stretch gap-3 pb-[112px]">
              {machines.map((m) => (
                <MachineCard key={m.id} machine={m} onOpen={onOpenMachine} />
              ))}
            </div>
          </main>

          <div className="absolute left-0 right-0 bottom-[calc(14px+env(safe-area-inset-bottom,0px))] px-[18px] flex justify-center pointer-events-none z-10">
            <div className="floating-dock pointer-events-auto p-1.5 w-full max-w-[292px] flex items-center justify-center">
              <button
                id="btn-open-camera"
                type="button"
                onClick={onOpenCamera}
                className="bento-cta-pill btn-amber-primary font-hangar-heading w-full min-h-[54px] rounded-full px-6 text-[1.04rem] font-bold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <SvgIcon name="ui-camera" className="w-7 h-7" />
                <span>Pridať stroj</span>
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
