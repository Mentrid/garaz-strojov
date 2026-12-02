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
          className="border-0 rounded-full bg-surface text-ink py-2 pr-3.5 pl-2.5 text-[0.9rem] font-black inline-flex items-center gap-1.5 cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-back" className="w-6 h-6" />
          <span>{backLabel}</span>
        </button>

        <span
          style={{
            backgroundColor: badgeBg,
            color: badgeText,
            boxShadow: `0 3px 0 ${badgeLedge}`,
          }}
          className="rounded-full py-1.5 pr-3.5 pl-2.5 text-[0.86rem] font-black inline-flex items-center gap-2 max-w-[60%] truncate"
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
          <div className="w-full bg-surface rounded-[28px] p-6 flex flex-col items-center text-center gap-3.5 surface-card-shadow">
            <div className="w-24 h-24 rounded-[26px] bg-elevated p-3 flex items-center justify-center">
              <SvgIcon
                name={badgeIconName}
                html={badgeIconHtml}
                className="w-full h-full"
              />
            </div>
            <h2 className="m-0 text-[1.32rem] font-black text-heading">
              {emptyTitle}
            </h2>
            <p className="m-0 text-[0.88rem] font-bold leading-[1.45] text-muted">
              {emptyDescription}
            </p>
            <button
              id="btn-add-first-machine"
              type="button"
              onClick={onOpenCamera}
              className="w-full min-h-[64px] border-0 rounded-[22px] px-5 text-[1.1rem] font-black inline-flex items-center justify-center gap-3 cursor-pointer btn-3d-orange mt-1"
            >
              <SvgIcon name="ui-camera" className="w-8 h-8" />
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
      )}
    </>
  );
}
