import React from 'react';
import {
  MEDALLION_RING_PATH,
  getCardFramePath,
  normalizeCardRarity,
} from '../cards.js';

/**
 * Zberateľská akvarelová karta čaty s pomerom strán 2:3.
 *
 * Vrstvy (zdola nahor):
 * 1. Ilustrácia z `public/cards/art/*.webp`
 * 2. Priehľadný rámik podľa vzácnosti (`frame-bronze/silver/gold/diamond.png`)
 * 3. Horný slovenský názov centrovaný v hornej stuhe rámika (`#3A2E25`, responzívne `cqw`)
 * 4. Odznaky počtu čiat (`×1`, `×2`...) a zlatý odznak `brandBonus`
 * 5. Spodný riadok medailónov (`medallion-ring.png` + `public/cards/medallions/*.png`)
 */
export default function CollectibleCard({
  card,
  count = 0,
  brandBonus = false,
  brandName = null,
  slotStates = [],
  previewUnlocked = false,
  interactive = true,
  onClick = null,
  className = '',
}) {
  if (!card) return null;

  const isUnlocked = previewUnlocked || count > 0;
  const displayCount = count > 0 ? count : previewUnlocked ? 1 : 0;
  const showBrandBonus = Boolean(brandBonus);
  const rarity = normalizeCardRarity(card.rarity ?? card.tier);
  const frameSrc = getCardFramePath(rarity);
  const slotsCount = Array.isArray(card.slots) ? card.slots.length : 0;
  const isLongTitle = String(card.name || '').length >= 17;

  const resolvedSlots = (card.slots || []).map((slot, idx) => {
    const state = slotStates[idx] || null;
    const fulfilled = previewUnlocked || Boolean(state?.fulfilled) || count > 0;
    return {
      slot,
      fulfilled,
      matchedMachine: state?.matchedMachine || null,
    };
  });

  const WrapperTag = interactive && typeof onClick === 'function' ? 'button' : 'div';
  const wrapperProps =
    WrapperTag === 'button'
      ? {
          type: 'button',
          onClick: () => onClick(card),
          'aria-label': `Otvoriť detail karty ${card.name}${
            displayCount > 0 ? ` (×${displayCount})` : ''
          }`,
        }
      : {};

  return (
    <WrapperTag
      {...wrapperProps}
      data-collectible-card={card.id}
      data-card-rarity={rarity}
      data-card-frame={frameSrc}
      data-card-unlocked={isUnlocked ? 'true' : 'false'}
      className={`collectible-card-shell relative block w-full text-left rounded-[14px] overflow-hidden select-none bg-[#f5ecd9] ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer transition-transform duration-150 active:scale-[0.97] hover:brightness-[1.02]'
          : ''
      } ${className}`.trim()}
    >
      {/* 1. Spodná vrstva: ilustrácia z public/cards/art/ */}
      <img
        src={card.art}
        alt={card.name}
        loading="lazy"
        decoding="async"
        draggable={false}
        style={
          isUnlocked
            ? undefined
            : { filter: 'grayscale(0.8) brightness(0.84) contrast(0.92)' }
        }
        className="absolute inset-[3.4%] w-[93.2%] h-[93.2%] object-cover rounded-[6px] pointer-events-none transition-[filter] duration-200"
      />

      {/* 2. Stredná vrstva: priehľadný akvarelový rámik podľa vzácnosti */}
      <img
        src={frameSrc}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 w-full h-full object-fill pointer-events-none z-10"
      />

      {/* 3. Horný názov opticky vycentrovaný v strede pergamenovej stuhy pod hviezdičkami */}
      <div
        className="absolute z-20 flex items-center justify-center text-center pointer-events-none px-[1.5cqw]"
        style={{
          top: '13.2%',
          height: '5.8%',
          left: '18.5%',
          right: '18.5%',
        }}
      >
        <span
          className={`collectible-card-title font-black tracking-[-0.02em] leading-[1.02] break-words ${
            isLongTitle ? 'collectible-card-title--long' : ''
          }`}
          style={{ color: '#3A2E25' }}
        >
          {card.name}
        </span>
      </div>

      {/* 4a. Odznak počtu poskladaných čiat (×1, ×2...) */}
      {displayCount > 0 && (
        <span
          data-card-count={String(displayCount)}
          className="collectible-card-badge absolute z-30 inline-flex items-center justify-center rounded-full font-black leading-none pointer-events-none"
          style={{
            top: '3.6%',
            right: '4.6%',
            background: 'linear-gradient(180deg, #4b3a2c 0%, #2f231a 100%)',
            color: '#FFF6E0',
            border: '1.5px solid #E5C170',
            boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
          }}
        >
          ×{displayCount}
        </span>
      )}

      {/* 4b. Nenápadný zlatý odznak pri rovnakých značkách v čate (brandBonus) */}
      {showBrandBonus && (
        <span
          data-card-brand-bonus="true"
          title={
            brandName
              ? `Bonus jednej značky: ${brandName}`
              : 'Bonus jednej značky'
          }
          className="collectible-card-brand-badge absolute z-30 inline-flex items-center justify-center rounded-full font-black leading-none pointer-events-none"
          style={{
            top: '3.6%',
            left: '4.6%',
            background: 'linear-gradient(180deg, #FEF08A 0%, #EAB308 60%, #B45309 100%)',
            color: '#3A2E25',
            border: '1.5px solid #FFFBEB',
            boxShadow: '0 2px 6px rgba(180,83,9,0.45)',
          }}
        >
          ★
        </span>
      )}

      {/* 5. Spodný riadok medailónov vycentrovaný na spodnej pergamenovej lište */}
      <div
        data-card-medallions="true"
        className="absolute z-20 flex items-center justify-center pointer-events-none"
        style={{
          top: '86.4%',
          left: '11%',
          right: '11%',
          transform: 'translateY(-50%)',
          gap: slotsCount >= 3 ? '4.5%' : '8%',
        }}
      >
        {resolvedSlots.map(({ slot, fulfilled }) => (
          <div
            key={slot.id}
            data-slot-id={slot.id}
            data-slot-fulfilled={fulfilled ? 'true' : 'false'}
            title={slot.label}
            className="relative aspect-square flex items-center justify-center shrink-0"
            style={{
              width: slotsCount >= 3 ? '23.5%' : '26.5%',
              ...(fulfilled
                ? {}
                : { filter: 'grayscale(1) opacity(0.45)' }),
            }}
          >
            <img
              src={MEDALLION_RING_PATH}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.32)]"
            />
            <img
              src={slot.medallion}
              alt={slot.label}
              loading="lazy"
              decoding="async"
              draggable={false}
              className="relative z-[1] w-[74%] h-[74%] object-contain"
            />
          </div>
        ))}
      </div>
    </WrapperTag>
  );
}
