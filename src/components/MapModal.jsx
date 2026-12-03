import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { mountDetailMap, destroyDetailMap } from '../map.js';
import SvgIcon from './SvgIcon.jsx';

export default function MapModal({ machine, onClose }) {
  const mapContainerRef = useRef(null);

  useEffect(() => {
    if (!machine || !mapContainerRef.current) return;
    mountDetailMap(mapContainerRef.current, machine);
    return () => {
      destroyDetailMap();
    };
  }, [machine]);

  if (!machine) return null;

  const lat = typeof machine.lat === 'number' ? machine.lat : 49.0594;
  const lng = typeof machine.lng === 'number' ? machine.lng : 20.2952;
  const exactName = machine.exactName || machine.name || 'Pracovný stroj';
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mapa pozície stroja"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-[60] bg-[#0a0c10]/92 backdrop-blur-md flex flex-col justify-between px-[18px] pt-[calc(16px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
    >
      <div className="bg-surface rounded-[28px] p-4 flex flex-col gap-3 h-full shadow-2xl">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={
                machine.thumbUrl ||
                machine.imageUrl ||
                machine.photo ||
                machine.photoDataUrl
              }
              alt={exactName}
              className="w-[46px] h-[46px] rounded-[13px] object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[0.72rem] font-extrabold text-brand-yellow uppercase">
                Miesto nálezu
              </div>
              <div className="text-[1rem] font-black text-ink truncate">
                {exactName}
              </div>
            </div>
          </div>

          <button
            id="btn-close-map-modal"
            type="button"
            onClick={onClose}
            className="border-0 rounded-[16px] bg-elevated text-ink px-3.5 py-2.5 text-[0.86rem] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <SvgIcon name="ui-back" className="w-[18px] h-[18px]" />
            <span>Späť</span>
          </button>
        </div>

        <div
          ref={mapContainerRef}
          id="modal-map-container"
          className="relative flex-1 min-h-[240px] w-full rounded-[20px] overflow-hidden bg-[#1b222c]"
        />

        <div className="bg-elevated rounded-[16px] px-3.5 py-2.5 flex flex-col gap-1">
          <div className="text-[0.95rem] font-black flex items-center gap-1.5 text-ink">
            <SvgIcon name="ui-map-pin" className="w-[18px] h-[18px]" />
            <span>{machine.location || 'Poprad'}</span>
          </div>
          <div className="text-[0.78rem] font-bold text-muted flex justify-between gap-2.5 flex-wrap">
            <span>
              GPS: {lat.toFixed(5)}° S, {lng.toFixed(5)}° V
            </span>
            <span>Zdroj: {machine.gpsSource || 'GPS'}</span>
          </div>
        </div>

        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[54px] rounded-[18px] text-[1rem] font-black no-underline inline-flex items-center justify-center gap-2 btn-3d-yellow"
        >
          <SvgIcon name="ui-map-pin" className="w-6 h-6" />
          <span>Otvoriť v Google Maps ↗</span>
        </a>
      </div>
    </div>
  );
}
