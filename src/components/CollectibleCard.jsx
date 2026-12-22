import React, { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeCardRarity } from '../cards.js';

/**
 * Čisté inline SVG ikony pracovných domén pre pravý horný čip polarity (Warframe Mod štýl).
 */
export function DomainPolarityIcon({ domain, className = 'w-full h-full' }) {
  const renderGlyph = () => {
    switch (domain) {
      case 'earthworks':
        // Lyžica bagra
        return (
          <>
            <path d="M4.5 7.5 10 9l3.2 5" />
            <path d="M12.2 14.2 16.5 11.5l2.7 4.1a3.3 3.3 0 0 1-5 2.8l-2-4.2Z" />
            <path d="M18.6 15.2 20.5 16M17.5 17.2l1.7 1" />
            <path d="M4 19.5h15.5" />
          </>
        );
      case 'transport':
        // Vyklápacia korba
        return (
          <>
            <path d="M4.5 13.5 8 6.5l10 3.8-2.3 5.2" />
            <path d="M4 16.5h16" />
            <circle cx="8" cy="18.2" r="2" />
            <circle cx="16.5" cy="18.2" r="2" />
          </>
        );
      case 'concrete':
        // Rotujúci bubon domiešavača
        return (
          <>
            <ellipse cx="12" cy="12" rx="7.6" ry="5" transform="rotate(-24 12 12)" />
            <path d="M8.4 9.6c1.5 2 3.7 3.4 7.1 4.4" />
            <path d="M7.8 15.4c2 .4 4.2.2 6.2-.6" />
          </>
        );
      case 'road':
        // Cestný valec (bubon)
        return (
          <>
            <rect x="4" y="7" width="16" height="9.5" rx="3.8" />
            <path d="M8 7v9.5M16 7v9.5M3.5 19.5h17" />
          </>
        );
      case 'lifting':
        // Hák žeriavu
        return (
          <>
            <path d="M12 3v5" />
            <rect x="9.5" y="8" width="5" height="3.5" rx="1" />
            <path d="M12 11.5v2.3a3.1 3.1 0 1 0 3.1 3.1c0-.9-.4-1.7-1-2.2" />
          </>
        );
      case 'winter':
        // Zimná snehová vločka
        return (
          <>
            <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
            <path d="m9.5 5 2.5 2.2L14.5 5M9.5 19l2.5-2.2L14.5 19" />
          </>
        );
      case 'municipal':
        // Rotujúca kefa / čistota mesta
        return (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.2 2.2M15.8 15.8 18 18M18 6l-2.2 2.2M8.2 15.8 6 18" />
          </>
        );
      case 'agriculture':
        // Klas obilia
        return (
          <>
            <path d="M12 20.5V7" />
            <path d="M12 7c-2.2-1.8-2.2-3.9 0-4.7 2.2.8 2.2 2.9 0 4.7Z" />
            <path d="M12 11.2c-3.1-.4-4.7-2.2-4.4-4.2 2.2.1 3.9 1.5 4.4 4.2Z" />
            <path d="M12 11.2c3.1-.4 4.7-2.2 4.4-4.2-2.2.1-3.9 1.5-4.4 4.2Z" />
            <path d="M12 15.6c-3.1-.4-4.7-2.2-4.4-4.2 2.2.1 3.9 1.5 4.4 4.2Z" />
            <path d="M12 15.6c3.1-.4 4.7-2.2 4.4-4.2-2.2.1-3.9 1.5-4.4 4.2Z" />
          </>
        );
      case 'forestry':
        // Lesný ihličnan
        return (
          <>
            <path d="M12 3 7 10h3l-4 6h4l-3 3.5h10L14 16h4l-4-6h3L12 3Z" />
            <path d="M12 19.5V22" />
          </>
        );
      default:
        return (
          <path d="M12 3.5 14.4 8.6l5.6.8-4 3.9.9 5.5L12 16.2l-4.9 2.6.9-5.5-4-3.9 5.6-.8L12 3.5Z" />
        );
    }
  };

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-domain-icon={domain || 'default'}
    >
      {renderGlyph()}
    </svg>
  );
}

export const CLAMP_FRAME_BY_STARS = {
  1: '/cards/frames/clamp-bronze.png',
  2: '/cards/frames/clamp-silver.png',
  3: '/cards/frames/clamp-gold.png',
};

export const LOCKED_CARD_BACK_SRC = '/ui/card-locked-back.webp';

const RANK_ACCENT_BY_STARS = {
  1: '#DF9F76',
  2: '#D6DFEB',
  3: '#F5D372',
};

function resolveCardStars(card, rarity) {
  const raw = Number(card?.stars);
  if (raw === 1 || raw === 2 || raw === 3) return raw;
  if (rarity === 'gold' || rarity === 'diamond') return 3;
  if (rarity === 'silver') return 2;
  return 1;
}

/**
 * Zberateľská karta (pomer 2:3 + rounded-2xl + container-type: inline-size):
 * - Vrstva 1 (z-0): Celoplošný obrázok stroja (`/cards/art/{categoryId}_{sizeTier}.webp`), pre zamknuté karty `/ui/card-locked-back.webp`
 * - Vrstva 2 (z-10): Priehľadný PNG rámik s brúsenou hornou a spodnou kovovou lištou (`/cards/frames/clamp-bronze|silver|gold.png`)
 * - Vrstva 3 (z-20): Ostrý gravírovaný slovenský text (`Saira Condensed`, `#151921`) nad hornou a dolnou kovovou lištou
 *   + kompaktná tmavá pilulka počtu (`2×`, `Oxanium`) v pravom dolnom rohu nad spodnou lištou
 */
export default function CollectibleCard({
  card,
  count = 0,
  brandBonus = false,
  brandName = null,
  lockedByPaywall = false,
  previewUnlocked = false,
  interactive = true,
  enableTilt = true,
  onClick = null,
  className = '',
}) {
  const cardRef = useRef(null);
  const categoryId = String(card?.categoryId || card?.archetypeId || '').trim();
  const sizeTier = String(card?.sizeTier || card?.sizeClass || '').trim();
  const primaryArtSrc =
    categoryId && sizeTier
      ? `/cards/art/${categoryId}_${sizeTier}.webp`
      : String(card?.art || '').trim();
  const fallbackArtSrc = String(card?.fallbackArt || '').trim();
  const hasDistinctFallback = Boolean(
    fallbackArtSrc && fallbackArtSrc !== primaryArtSrc
  );

  // 0 = primary ({categoryId}_{sizeTier}.webp), 1 = explicit card.fallbackArt (ak existuje), 2 = placeholder
  const [artStage, setArtStage] = useState(0);

  const isPaywallLocked = Boolean(lockedByPaywall) && !previewUnlocked;
  const isUnlocked = Boolean(card) && (previewUnlocked || (count > 0 && !isPaywallLocked));
  const tiltEnabled = Boolean(enableTilt) && isUnlocked;
  const pointerEffectsEnabled = isUnlocked;

  const resetPointerEffect = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    delete el.dataset.cardTilting;
    el.style.setProperty('--pointer-x', '50%');
    el.style.setProperty('--pointer-y', '50%');
    el.style.setProperty('--card-rotate-x', '0deg');
    el.style.setProperty('--card-rotate-y', '0deg');
    el.style.setProperty('--sheen-angle', '125deg');
    el.style.setProperty('--sheen-opacity', '0');
  }, []);

  const updatePointerEffect = useCallback(
    (e) => {
      if (!pointerEffectsEnabled) return;
      if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY;
      if (typeof clientX !== 'number' || typeof clientY !== 'number') return;
      const px = Math.max(
        0,
        Math.min(100, ((clientX - rect.left) / rect.width) * 100)
      );
      const py = Math.max(
        0,
        Math.min(100, ((clientY - rect.top) / rect.height) * 100)
      );
      const nx = (px - 50) / 50;
      const ny = (py - 50) / 50;
      const tiltIntensity = Math.min(1, Math.hypot(nx, ny));
      const sheenOpacity = 0.62 + 0.38 * tiltIntensity;
      const sheenAngle = 125 + nx * 18 - ny * 8;
      el.style.setProperty('--pointer-x', `${px.toFixed(1)}%`);
      el.style.setProperty('--pointer-y', `${py.toFixed(1)}%`);
      el.style.setProperty('--sheen-angle', `${sheenAngle.toFixed(1)}deg`);
      el.style.setProperty('--sheen-opacity', sheenOpacity.toFixed(2));
      if (tiltEnabled) {
        const maxTilt = 7;
        el.dataset.cardTilting = 'true';
        el.style.setProperty('--card-rotate-x', `${(-ny * maxTilt).toFixed(2)}deg`);
        el.style.setProperty('--card-rotate-y', `${(nx * maxTilt).toFixed(2)}deg`);
      }
    },
    [pointerEffectsEnabled, tiltEnabled]
  );

  const handlePointerUp = useCallback(
    (e) => {
      if (e?.pointerType === 'touch') {
        resetPointerEffect();
      }
    },
    [resetPointerEffect]
  );

  useEffect(() => {
    setArtStage(0);
  }, [card?.id, primaryArtSrc, fallbackArtSrc]);

  useEffect(() => {
    if (!pointerEffectsEnabled) {
      resetPointerEffect();
    }
  }, [pointerEffectsEnabled, resetPointerEffect]);

  if (!card) return null;

  const rarity = normalizeCardRarity(card.rarity ?? card.tier);
  const stars = resolveCardStars(card, rarity);
  const clampFrameSrc = CLAMP_FRAME_BY_STARS[stars] || CLAMP_FRAME_BY_STARS[1];
  const accentColor = RANK_ACCENT_BY_STARS[stars] || RANK_ACCENT_BY_STARS[1];

  const categoryTitle = String(card.categoryTitle || card.name || '').trim();
  const specBadge = String(card.specBadge || card.description || '').trim();
  const domain = card.domain || 'earthworks';

  const activeArtSrc =
    artStage === 0
      ? primaryArtSrc || fallbackArtSrc
      : artStage === 1 && hasDistinctFallback
        ? fallbackArtSrc
        : '';
  const showArtPlaceholder = !activeArtSrc || artStage >= 2;

  const handleArtError = () => {
    if (artStage === 0 && hasDistinctFallback) {
      setArtStage(1);
    } else {
      setArtStage(2);
    }
  };

  const showMultiCount = isUnlocked && count > 1;
  const showBrandBonus = Boolean(brandBonus);
  const lockedFilterClass = !isUnlocked ? 'grayscale brightness-75' : '';
  const engravedTextClass = isUnlocked
    ? 'text-engraved'
    : 'text-engraved text-engraved--locked';

  const WrapperTag =
    interactive && typeof onClick === 'function' ? 'button' : 'div';
  const wrapperProps =
    WrapperTag === 'button'
      ? {
          type: 'button',
          onClick: () => onClick(card),
          'aria-label': isPaywallLocked
            ? `Otvoriť trezor pre kartu ${categoryTitle}`
            : `Otvoriť detail karty ${categoryTitle}`,
        }
      : {};

  const lockIconSvg = (
    <svg
      viewBox="0 0 24 24"
      className="w-[54%] h-[54%]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );

  return (
    <WrapperTag
      ref={cardRef}
      {...wrapperProps}
      onPointerEnter={pointerEffectsEnabled ? updatePointerEffect : undefined}
      onPointerDown={pointerEffectsEnabled ? updatePointerEffect : undefined}
      onPointerMove={pointerEffectsEnabled ? updatePointerEffect : undefined}
      onPointerUp={pointerEffectsEnabled ? handlePointerUp : undefined}
      onPointerLeave={pointerEffectsEnabled ? resetPointerEffect : undefined}
      onPointerCancel={pointerEffectsEnabled ? resetPointerEffect : undefined}
      data-collectible-card={card.id}
      data-card-rarity={rarity}
      data-card-stars={stars}
      data-card-domain={domain}
      data-card-frame={clampFrameSrc}
      data-card-unlocked={isUnlocked ? 'true' : 'false'}
      data-card-tilt-enabled={tiltEnabled ? 'true' : 'false'}
      data-card-paywall-locked={isPaywallLocked ? 'true' : 'false'}
      className={`collectible-card-shell relative w-full aspect-[2/3] rounded-2xl overflow-hidden border-0 p-0 bg-[#151921] shrink-0 text-left select-none ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer active:scale-[0.97] hover:brightness-[1.03]'
          : ''
      } ${className}`.trim()}
    >
      {/* Vrstva 1 (z-0): Pre zamknuté/neodomknuté karty trezorový rub (/ui/card-locked-back.webp), inak obrázok stroja */}
      {!isUnlocked ? (
        <img
          src={LOCKED_CARD_BACK_SRC}
          alt={categoryTitle}
          loading="lazy"
          decoding="async"
          draggable={false}
          data-card-locked-back="true"
          className="absolute inset-0 z-0 w-full h-full object-cover object-center block pointer-events-none brightness-90"
        />
      ) : showArtPlaceholder ? (
        <div
          data-card-art-fallback="true"
          className="absolute inset-0 z-0 flex flex-col items-center justify-center text-center px-[7cqw]"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, #2a3140 0%, #191e28 65%, #11151d 100%)',
          }}
        >
          <span
            aria-hidden="true"
            style={{ fontSize: 'clamp(22px, 24cqw, 140px)' }}
            className="leading-none opacity-90"
          >
            {card.emoji || '🚜'}
          </span>
          <span
            style={{ fontSize: 'clamp(7.5px, 4.8cqw, 26px)' }}
            className="mt-[3cqw] px-[4cqw] py-[1.2cqw] rounded-md bg-black/45 border border-white/15 text-slate-300 font-bold"
          >
            Pripravuje sa grafika
          </span>
        </div>
      ) : (
        <img
          src={activeArtSrc}
          alt={categoryTitle}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={handleArtError}
          className="absolute inset-0 z-0 w-full h-full object-cover object-center block pointer-events-none transition-[filter] duration-200"
        />
      )}

      {/* Vrstva 2 (z-10): Priehľadný PNG rámik s hornou a spodnou brúsenou kovovou lištou */}
      <img
        src={clampFrameSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        data-card-clamp-frame="true"
        className={`absolute inset-0 z-10 w-full h-full object-fill block pointer-events-none select-none transition-[filter] duration-200 ${lockedFilterClass}`.trim()}
      />

      {/* Interaktívny kovový odlesk na horných a spodných lištách + jemný diagonálny foil sheen (len pre odomknuté karty) */}
      {isUnlocked && (
        <>
          <div
            aria-hidden="true"
            data-card-metallic-sheen="true"
            className="card-metallic-sheen z-[15]"
            style={{ '--card-frame-mask': `url("${clampFrameSrc}")` }}
          />
          <div
            aria-hidden="true"
            data-card-foil-sheen="true"
            className="card-foil-sheen z-[16]"
          />
        </>
      )}

      {/* Jemný zámok pre kartu čakajúcu v trezore (6.+ získaná karta pri fullAlbumUnlocked === false) */}
      {isPaywallLocked && (
        <div
          data-card-vault-badge="true"
          className="absolute inset-x-0 top-[15%] bottom-[10%] z-20 flex flex-col items-center justify-center gap-[2.2cqw] bg-slate-950/38 backdrop-blur-[1.5px] px-[6cqw] pointer-events-none"
        >
          <span className="w-[22cqw] h-[22cqw] rounded-full bg-[#151921]/90 border border-[#F5D372]/75 text-[#F5D372] flex items-center justify-center shadow-lg">
            {lockIconSvg}
          </span>
          <span
            style={{ fontSize: 'clamp(7.5px, 5.2cqw, 24px)' }}
            className="font-tech-card uppercase tracking-[0.04em] font-bold px-[3.5cqw] py-[1.2cqw] rounded-full bg-[#151921]/92 border border-[#F5D372]/65 text-[#F5D372] shadow-md whitespace-nowrap"
          >
            Čaká v trezore
          </span>
        </div>
      )}

      {/* Vrstva 3 (z-20): Gravírovaný názov stroja v ľavej časti hornej kovovej lišty (pravých ~26 % voľných pre hviezdičky) */}
      <div
        data-card-top-bar="true"
        className="absolute top-[2.6%] left-[4.8%] right-[26.5%] h-[8.6%] z-20 flex items-center pointer-events-none"
      >
        <span
          data-card-tech-title="true"
          className={`collectible-card-title font-tech-card ${engravedTextClass} text-[5.8cqw] leading-none whitespace-nowrap`}
        >
          {categoryTitle}
        </span>
      </div>

      {/* Pravý dolný roh nad spodnou lištou: kompaktná tmavá pilulka počtu (2×) */}
      {showMultiCount && (
        <span
          data-card-count-chip="true"
          className="wf-count-pill font-tech-num tabular-nums absolute bottom-[11cqw] right-[3cqw] z-20 rounded-full inline-flex items-center justify-center leading-none pointer-events-none"
          style={{
            borderColor: `${accentColor}99`,
            color: accentColor,
          }}
        >
          {count}×
        </span>
      )}

      {/* Voliteľný odznak jednej značky */}
      {showBrandBonus && !showMultiCount && (
        <span
          data-card-brand-bonus="true"
          title={
            brandName
              ? `Bonus jednej značky: ${brandName}`
              : 'Bonus jednej značky'
          }
          className="wf-count-pill font-tech-num absolute bottom-[11cqw] right-[3cqw] z-20 rounded-full inline-flex items-center justify-center leading-none text-[#F5D372] pointer-events-none"
          style={{ borderColor: '#F5D372' }}
        >
          ★
        </span>
      )}

      {/* Vrstva 3 (z-20): Gravírovaný technický popis vycentrovaný v spodnej kovovej lište */}
      <div
        data-card-bottom-bar="true"
        className="absolute bottom-[2.2%] inset-x-[6%] h-[5.6%] z-20 flex items-center justify-center pointer-events-none"
      >
        <span
          data-card-spec-badge="true"
          className={`font-tech-card ${engravedTextClass} text-[3.2cqw] uppercase tracking-[0.06em] leading-none whitespace-nowrap`}
        >
          {specBadge || categoryTitle}
        </span>
      </div>
    </WrapperTag>
  );
}
