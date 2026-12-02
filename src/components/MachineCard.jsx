import React from 'react';
import { getMachineEntries } from '../categories.js';
import { getCategoryVisual } from '../icons.js';
import { isToyRecord } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function MachineCard({ machine, onOpen }) {
  const isToy = isToyRecord(machine);
  const subVis = getCategoryVisual(machine.category);
  const entries = getMachineEntries(machine);
  const coverPhoto = entries[0]?.photo || machine.photo;
  const photoCount = entries.length;
  const exactName =
    machine.exactName ||
    machine.name ||
    (isToy ? 'Hračkársky stroj' : 'Pracovný stroj');

  return (
    <button
      id={`tile-${machine.id}`}
      type="button"
      onClick={() => onOpen(machine)}
      aria-label={`Otvoriť kartu ${isToy ? 'hračky' : 'stroja'} ${exactName} (${subVis.label}${
        photoCount > 1 ? `, ${photoCount} fotiek` : ''
      })`}
      className="bg-surface text-ink border-0 rounded-[22px] p-2.5 pb-3 flex flex-col gap-2 text-left cursor-pointer surface-card-shadow transition-transform duration-150 active:translate-y-0.5 overflow-hidden"
    >
      <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden bg-[#0e1116]">
        <img
          src={coverPhoto}
          alt={exactName}
          loading="lazy"
          className="w-full h-full object-cover block"
        />
        {photoCount > 1 && (
          <span
            data-photo-count={photoCount}
            title={`Počet fotografií tohto modelu: ${photoCount}`}
            className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white border border-white/25 backdrop-blur-sm inline-flex items-center gap-1 text-[0.72rem] font-black leading-none shadow-sm"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              className="w-3.5 h-3.5 shrink-0"
              aria-hidden="true"
            >
              <rect
                x="2.5"
                y="5"
                width="11"
                height="11"
                rx="2.2"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M6.5 5V4.2A1.7 1.7 0 0 1 8.2 2.5h7.6A1.7 1.7 0 0 1 17.5 4.2v7.6a1.7 1.7 0 0 1-1.7 1.7H15"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span>{photoCount}×</span>
          </span>
        )}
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
