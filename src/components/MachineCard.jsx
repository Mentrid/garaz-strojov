import React from 'react';
import { getCategoryVisual } from '../icons.js';
import { isToyRecord } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function MachineCard({ machine, onOpen }) {
  const isToy = isToyRecord(machine);
  const subVis = getCategoryVisual(machine.category);
  const exactName =
    machine.exactName ||
    machine.name ||
    (isToy ? 'Hračkársky stroj' : 'Pracovný stroj');

  return (
    <button
      id={`tile-${machine.id}`}
      type="button"
      onClick={() => onOpen(machine)}
      aria-label={`Otvoriť kartu ${isToy ? 'hračky' : 'stroja'} ${exactName} (${subVis.label})`}
      className="bg-surface text-ink border-0 rounded-[22px] p-2.5 pb-3 flex flex-col gap-2 text-left cursor-pointer surface-card-shadow transition-transform duration-150 active:translate-y-0.5 overflow-hidden"
    >
      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden bg-[#0e1116]">
        <img
          src={machine.photo}
          alt={exactName}
          loading="lazy"
          className="w-full h-full object-cover block"
        />
        {isToy && (
          <span
            title="Hračka / maketa"
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 backdrop-blur-sm flex items-center justify-center text-[0.9rem]"
          >
            🧸
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        <SvgIcon html={subVis.iconHtml} className="w-[18px] h-[18px]" />
        <span className="text-[0.72rem] font-extrabold text-muted truncate">
          {subVis.label}
        </span>
      </div>

      <h2
        title={exactName}
        className="m-0 w-full text-[0.94rem] font-black leading-[1.2] text-heading truncate"
      >
        {exactName}
      </h2>
    </button>
  );
}
