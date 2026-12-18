import React from 'react';
import {
  getMachineEntries,
  normalizeMachineStats,
  getShortStatLabel,
  normalizeLegoMetadata,
  getIdentificationMatchStatus,
} from '../categories.js';
import { getCategoryVisual } from '../icons.js';
import { isToyRecord } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

function StatMiniIcon({ statKey }) {
  if (statKey === 'power') {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="currentColor"
        className="w-3 h-3 shrink-0 text-amber-400"
        aria-hidden="true"
      >
        <path d="M9.3 1.5L3.2 8.7h4.1l-.7 5.8 6.2-7.3H8.7l.6-5.7z" />
      </svg>
    );
  }
  if (statKey === 'weight') {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="currentColor"
        className="w-3 h-3 shrink-0 text-sky-400"
        aria-hidden="true"
      >
        <path d="M8 2.2a2.1 2.1 0 0 0-1.7 3.3H4.1L2.5 13.5h11l-1.6-8H9.7A2.1 2.1 0 0 0 8 2.2zm0 1.4a.7.7 0 1 1 0 1.4.7.7 0 0 1 0-1.4z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className="w-3 h-3 shrink-0 text-emerald-400"
      aria-hidden="true"
    >
      <path d="M10.8 2.1a3.2 3.2 0 0 0-3.8 4.4L2.6 10.9a1.4 1.4 0 1 0 2 2l4.4-4.4a3.2 3.2 0 0 0 4.4-3.8l-1.8 1.8-1.5-.4-.4-1.5 1.1-2.5z" />
    </svg>
  );
}

export default function MachineCard({ machine, onOpen }) {
  const isToy = isToyRecord(machine);
  const subVis = getCategoryVisual(machine.category);
  const entries = getMachineEntries(machine);
  const matchStatus = getIdentificationMatchStatus(machine, entries[0] || null);
  const coverPhoto =
    machine.thumbUrl ||
    entries[0]?.thumbUrl ||
    machine.imageUrl ||
    entries[0]?.imageUrl ||
    entries[0]?.photo ||
    machine.photo;
  const photoCount = entries.length;
  const exactName =
    machine.exactName ||
    machine.name ||
    (isToy ? 'Hračkársky stroj' : 'Pracovný stroj');
  const legoInfo = isToy
    ? normalizeLegoMetadata(machine, { isToyOrModel: true }).legoInfo
    : null;
  const stats = normalizeMachineStats(machine.stats, {
    isToy,
    category: machine.category,
  });

  return (
    <button
      id={`tile-${machine.id}`}
      type="button"
      onClick={() => onOpen(machine)}
      aria-label={`Otvoriť kartu ${isToy ? 'hračky' : 'stroja'} ${exactName}${
        legoInfo ? ` (LEGO ${legoInfo})` : ''
      } (${subVis.label}${photoCount > 1 ? `, ${photoCount} fotiek` : ''}) – ${
        matchStatus.label
      }`}
      className="hangar-machine-card glass-panel w-full min-w-0 text-ink rounded-[20px] p-2.5 pb-3 flex flex-col gap-2 text-left cursor-pointer overflow-hidden"
    >
      <div className="relative w-full aspect-[4/3] shrink-0 rounded-[14px] overflow-hidden bg-[#0A0E14] ring-1 ring-white/10">
        <img
          src={coverPhoto}
          alt={exactName}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover block"
        />
        {photoCount > 1 && (
          <span
            data-photo-count={photoCount}
            title={`Počet fotografií tohto modelu: ${photoCount}`}
            className="font-hangar-num tabular-nums absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#0E131A]/85 text-[#F5C451] border border-[#F2B644]/40 backdrop-blur-md inline-flex items-center gap-1 text-[0.7rem] font-bold leading-none shadow-sm"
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
        <span
          data-match-status={matchStatus.status}
          data-match-dot={matchStatus.color}
          title={matchStatus.label}
          aria-label={matchStatus.label}
          className={`absolute top-2 right-2 z-[2] w-3 h-3 rounded-full ring-2 ring-[#0E131A]/85 shadow-[0_1px_4px_rgba(0,0,0,0.65)] ${
            matchStatus.color === 'green' ? 'bg-emerald-400' : 'bg-[#F2B644]'
          }`}
        />
        {isToy && (
          <span
            title="Hračka / maketa"
            className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-[#0E131A]/75 border border-white/15 backdrop-blur-md flex items-center justify-center text-[0.88rem]"
          >
            🧸
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        <SvgIcon html={subVis.iconHtml} className="w-[17px] h-[17px] shrink-0" />
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.04em] text-muted truncate">
          {subVis.label}
        </span>
      </div>

      <h2
        title={exactName}
        className="m-0 w-full font-hangar-heading text-[0.98rem] font-bold leading-[1.18] tracking-[0.01em] text-heading truncate"
      >
        {exactName}
      </h2>

      {isToy && legoInfo && (
        <span
          data-lego-badge="true"
          title={`LEGO • ${legoInfo}`}
          className="font-hangar-num inline-flex items-center gap-1 self-start max-w-full px-2 py-0.5 rounded-full bg-[#F2B644]/15 text-heading border border-[#F2B644]/45 text-[0.68rem] font-bold leading-tight truncate"
        >
          <span className="truncate">{legoInfo}</span>
        </span>
      )}

      {!isToy && stats.length > 0 && (
        <div
          data-card-stats="true"
          className="machine-card-stats telemetry-bar w-full rounded-[12px] px-2 py-1.5 flex flex-col gap-1"
        >
          {stats.map((stat, idx) => {
            const shortLabel = getShortStatLabel(stat, idx, machine.category);
            return (
              <div
                key={`${stat.key || idx}-${stat.label}`}
                title={`${stat.label}: ${stat.value}`}
                className="flex items-center justify-between gap-1.5 min-w-0 leading-none"
              >
                <span className="inline-flex items-center gap-1 min-w-0 text-[0.66rem] font-semibold text-muted">
                  <StatMiniIcon statKey={stat.key} />
                  <span className="truncate">{shortLabel}</span>
                </span>
                <span
                  aria-label={`${stat.label}: ${stat.stars} z 5 hviezdičiek`}
                  className="inline-flex items-center gap-[1px] shrink-0 text-[0.7rem] tracking-[-0.04em]"
                >
                  {[1, 2, 3, 4, 5].map((starIndex) => (
                    <span
                      key={starIndex}
                      className={
                        starIndex <= stat.stars
                          ? 'stat-star-filled'
                          : 'stat-star-empty'
                      }
                      aria-hidden="true"
                    >
                      ★
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </button>
  );
}
