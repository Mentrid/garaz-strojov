import React, { useEffect, useRef, useState } from 'react';
import SvgIcon from './SvgIcon.jsx';

/**
 * Horizontálne posúvateľný riadok čipov (hlavné skupiny / podkategórie)
 * s plynulým swipe na mobile, ťahaním myšou, kolieskom myši a bočnými šípkami ‹ / ›.
 */
export function HorizontalChipRow({
  items = [],
  selectedValue,
  onSelect,
  resetScrollKey,
  ariaLabel = 'Výber kategórie',
}) {
  const rowRef = useRef(null);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });
  const [dragging, setDragging] = useState(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = () => {
    const row = rowRef.current;
    if (!row) return;
    const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
    setCanLeft(row.scrollLeft > 4);
    setCanRight(maxScroll - row.scrollLeft > 4);
  };

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    row.scrollLeft = 0;
    const raf = requestAnimationFrame(updateArrows);
    return () => cancelAnimationFrame(raf);
  }, [resetScrollKey]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const selectedEl = row.querySelector('[data-selected="true"]');
    if (selectedEl) {
      const chipLeft = selectedEl.offsetLeft;
      const chipRight = chipLeft + selectedEl.offsetWidth;
      const pad = 34;
      if (chipLeft < row.scrollLeft + pad) {
        row.scrollLeft = Math.max(0, chipLeft - pad);
      } else if (chipRight > row.scrollLeft + row.clientWidth - pad) {
        row.scrollLeft = Math.max(0, chipRight - row.clientWidth + pad);
      }
    }
    updateArrows();
    const raf = requestAnimationFrame(updateArrows);
    return () => cancelAnimationFrame(raf);
  }, [selectedValue, items.length]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const onWheel = (e) => {
      if (row.scrollWidth <= row.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        row.scrollLeft += e.deltaY;
        updateArrows();
      }
    };
    row.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', updateArrows);
    return () => {
      row.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', updateArrows);
    };
  }, []);

  const handlePointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const row = rowRef.current;
    if (!row) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startScroll: row.scrollLeft,
    };
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    const row = rowRef.current;
    if (!row) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) d.moved = true;
    if (d.moved) {
      row.scrollLeft = d.startScroll - dx;
      updateArrows();
    }
  };

  const stopDrag = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setDragging(false);
  };

  const scrollByDir = (dir) => {
    const row = rowRef.current;
    if (!row) return;
    const step = Math.max(150, Math.round(row.clientWidth * 0.65));
    row.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className="relative flex items-center min-w-0 max-w-full">
      {canLeft && (
        <button
          type="button"
          onClick={() => scrollByDir(-1)}
          aria-label="Posunúť doľava"
          className="absolute -left-1 top-1/2 -translate-y-[54%] z-[3] w-[30px] h-[30px] rounded-full border border-slate-400/35 bg-surface text-heading shadow-lg text-[1.15rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5 hover:bg-brand-yellow hover:text-on-yellow hover:border-transparent active:scale-90 transition"
        >
          ‹
        </button>
      )}

      <div
        ref={rowRef}
        role="radiogroup"
        aria-label={ariaLabel}
        onScroll={updateArrows}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onPointerLeave={stopDrag}
        className={`flex gap-[7px] overflow-x-auto overflow-y-hidden no-scrollbar touch-pan-x overscroll-x-contain py-0.5 px-1 pb-1.5 min-w-0 w-full ${
          dragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        {items.map((item) => {
          const isSelected = item.value === selectedValue;
          return (
            <button
              key={item.value}
              type="button"
              data-selected={isSelected ? 'true' : 'false'}
              onClick={(e) => {
                if (dragRef.current.moved) {
                  e.preventDefault();
                  dragRef.current.moved = false;
                  return;
                }
                onSelect(item.value);
              }}
              className={`border-0 rounded-full py-1.5 pr-3 pl-2 text-[0.78rem] font-black cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                isSelected
                  ? 'bg-brand-yellow text-on-yellow shadow-[0_3px_0_var(--ledge-yellow)]'
                  : 'bg-elevated text-ink shadow-[0_3px_0_var(--pill-ledge)]'
              }`}
            >
              {item.icon && <SvgIcon name={item.icon} className="w-[22px] h-[22px]" />}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {canRight && (
        <button
          type="button"
          onClick={() => scrollByDir(1)}
          aria-label="Posunúť doprava"
          className="absolute -right-1 top-1/2 -translate-y-[54%] z-[3] w-[30px] h-[30px] rounded-full border border-slate-400/35 bg-surface text-heading shadow-lg text-[1.15rem] font-black leading-none flex items-center justify-center cursor-pointer pb-0.5 hover:bg-brand-yellow hover:text-on-yellow hover:border-transparent active:scale-90 transition"
        >
          ›
        </button>
      )}
    </div>
  );
}

/**
 * Dvojúrovňový výberový pás (hlavná skupina -> podkategórie) s plynulým horizontálnym posúvaním.
 */
export default function FilterBar({
  groups,
  selectedGroupId,
  selectedSubcategory,
  onSelectGroup,
  onSelectSubcategory,
  groupLabel = '1. Hlavná skupina stroja',
  subcategoryLabel = '2. Podkategória',
}) {
  const selectedGroupObj =
    groups.find((g) => g.id === selectedGroupId) || groups[0];

  const groupItems = groups.map((g) => ({
    value: g.id,
    label: g.label,
    icon: g.icon,
  }));

  const subItems = (selectedGroupObj?.subcategories || []).map((sub) => ({
    value: sub.name,
    label: sub.name,
    icon: sub.icon,
  }));

  return (
    <>
      <div className="flex flex-col gap-[5px] min-w-0">
        <label className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted">
          {groupLabel}
        </label>
        <HorizontalChipRow
          items={groupItems}
          selectedValue={selectedGroupObj?.id}
          onSelect={onSelectGroup}
          ariaLabel={groupLabel}
        />
      </div>

      <div className="flex flex-col gap-[5px] min-w-0">
        <label className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted">
          {subcategoryLabel}
        </label>
        <HorizontalChipRow
          items={subItems}
          selectedValue={selectedSubcategory}
          onSelect={onSelectSubcategory}
          resetScrollKey={selectedGroupObj?.id}
          ariaLabel={subcategoryLabel}
        />
      </div>
    </>
  );
}
