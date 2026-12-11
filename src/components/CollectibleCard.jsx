import React, { useEffect, useState } from 'react';
import {
  MEDALLION_RING_PATH,
  getCardFramePath,
  normalizeCardRarity,
} from '../cards.js';

/**
 * Zberateľská akvarelová unikátna karta s pomerom strán 2:3 (bez duplikátov).
 *
 * Vrstvy (zdola nahor):
 * 1. Ilustrácia z `public/cards/art/*.webp` (s čistým akvarelovým `onError` fallbackom „Pripravuje sa grafika“)
 * 2. Priehľadný rámik podľa vzácnosti (`frame-bronze/silver/gold/diamond.png`)
 * 3. Horný slovenský názov centrovaný v hornej stuhe rámika (`#3A2E25`, responzívne `cqw`)
 * 4. Zlatý odznak `brandBonus` (ak majú zamknuté stroje v čate rovnakú značku)
 * 5. Spodný riadok farebných medailónov (`medallion-ring.png` + `public/cards/medallions/*.png`)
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
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [card?.art]);

  if (!card) return null;

  const isUnlocked = previewUnlocked || count > 0;
  const showBrandBonus = Boolean(brandBonus);
  const rarity = normalizeCardRarity(card.rarity ?? card.tier);
  const frameSrc = getCardFramePath(rarity);
  const slotsCount = Array.isArray(card.slots) ? card.slots.length : 0;
  const isLongTitle = String(card.name || '').length >= 17;
  const showArtPlaceholder = !card.art || artFailed;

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
          'aria-label': `Otvoriť detail karty ${card.name}`,
        }
      : {};

  return (
    <WrapperTag
      {...wrapperProps}
      data-collectible-card={card.id}
      data-card-rarity={rarity}
      data-card-frame={frameSrc}
      data-card-unlocked={isUnlocked ? 'true' : 'false'}
      className={`collectible-card-shell relative block w-full aspect-[2/3] shrink-0 text-left overflow-hidden select-none bg-[#f5ecd9] ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer transition-transform duration-150 active:scale-[0.97] hover:brightness-[1.02]'
          : ''
      } ${className}`.trim()}
    >
      {/* 1. Spodná vrstva: ilustrácia z public/cards/art/ alebo akvarelový fallback pri chýbajúcej grafike */}
      {showArtPlaceholder ? (
        <div
          data-card-art-fallback="true"
          className="absolute inset-[3.4%] w-[93.2%] h-[93.2%] pointer-events-none flex flex-col items-center justify-center text-center px-[8cqw] py-[22cqw]"
          style={{
            borderRadius: '3cqw',
            background:
              rarity === 'gold'
                ? 'radial-gradient(circle at 50% 38%, #fff8dc 0%, #f5dfb0 58%, #dfc07b 100%)'
                : rarity === 'silver'
                ? 'radial-gradient(circle at 50% 38%, #f8fafc 0%, #e2e8f0 58%, #cbd5e1 100%)'
                : 'radial-gradient(circle at 50% 38%, #fdf6e7 0%, #f2dfc0 58%, #dfc198 100%)',
            ...(isUnlocked
              ? {}
              : { filter: 'grayscale(0.75) brightness(0.88)' }),
          }}
        >
          <span
            aria-hidden="true"
            style={{ fontSize: 'clamp(22px, 22cqw, 140px)' }}
            className="leading-none drop-shadow-[0_2px_4px_rgba(58,46,37,0.18)]"
          >
            {card.emoji || '🚜'}
          </span>
          <span
            style={{
              color: '#3A2E25',
              fontSize: 'clamp(9px, 6.4cqw, 44px)',
            }}
            className="mt-[4cqw] font-black leading-[1.15] tracking-[-0.01em]"
          >
            {card.name}
          </span>
          <span
            style={{
              color: '#6b5642',
              fontSize: 'clamp(7.5px, 4.8cqw, 30px)',
            }}
            className="mt-[2.5cqw] px-[4cqw] py-[1.2cqw] rounded-full bg-white/70 border border-[#cbb287]/70 font-extrabold leading-tight"
          >
            Pripravuje sa grafika
          </span>
        </div>
      ) : (
        <img
          src={card.art}
          alt={card.name}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setArtFailed(true)}
          style={{
            borderRadius: '3cqw',
            ...(isUnlocked
              ? {}
              : { filter: 'grayscale(0.8) brightness(0.84) contrast(0.92)' }),
          }}
          className="absolute inset-[3.4%] w-[93.2%] h-[93.2%] object-cover pointer-events-none transition-[filter] duration-200"
        />
      )}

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

      {/* 4. Nenápadný zlatý odznak pri rovnakých značkách zamknutých strojov (brandBonus) */}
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
            borderStyle: 'solid',
            borderColor: '#FFFBEB',
            boxShadow: '0 2px 6px rgba(180,83,9,0.45)',
          }}
        >
          ★
        </span>
      )}

      {/* 5. Spodný riadok medailónov vycentrovaný na spodnej pergamenovej lište (1, 2 alebo 3 sloty) */}
      <div
        data-card-medallions="true"
        className="absolute z-20 flex items-center justify-center pointer-events-none"
        style={{
          top: '86.4%',
          left: '11%',
          right: '11%',
          transform: 'translateY(-50%)',
          gap: slotsCount >= 3 ? '4.5%' : slotsCount === 2 ? '8%' : '0%',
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
              width:
                slotsCount === 1
                  ? '25.5%'
                  : slotsCount >= 3
                  ? '23.5%'
                  : '26.5%',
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
