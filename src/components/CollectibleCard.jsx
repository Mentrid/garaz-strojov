import React, { useEffect, useState } from 'react';
import { getCardFramePath, normalizeCardRarity } from '../cards.js';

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

const RANK_VISUALS = {
  1: {
    key: 'bronze',
    barClass: 'wf-bar--bronze',
    starColor: '#F1C29D',
    accentColor: '#E5A97E',
    starGlow: '0 0 6px rgba(241, 194, 157, 0.7)',
  },
  2: {
    key: 'silver',
    barClass: 'wf-bar--silver',
    starColor: '#EEF3F8',
    accentColor: '#DCE4EE',
    starGlow: '0 0 6px rgba(238, 243, 248, 0.78)',
  },
  3: {
    key: 'gold',
    barClass: 'wf-bar--gold',
    starColor: '#FBE6A2',
    accentColor: '#F7DC88',
    starGlow: '0 0 7px rgba(251, 230, 162, 0.85)',
  },
};

function resolveCardStars(card, rarity) {
  const raw = Number(card?.stars);
  if (raw === 1 || raw === 2 || raw === 3) return raw;
  if (rarity === 'gold' || rarity === 'diamond') return 3;
  if (rarity === 'silver') return 2;
  return 1;
}

/**
 * Zberateľská karta (pomer 2:3 + container-type: inline-size):
 * - Hladké zaoblené rohy (`rounded-2xl`) a voľné boky bez bočných rámikov
 * - Brúsená kovová horná lišta (`1★` bronz, `2★` oceľ, `3★` zlato) s tmavým gravírovaným
 *   názvom (`#151921`, `Saira Condensed`) a zapusteným puzdrom hviezdičiek vpravo
 * - Plnošírkový obrázok s automatickým fallbackom:
 *   `/cards/art/${categoryId}_${sizeTier}.webp` -> `/cards/art/first_${categoryId}.webp` -> placeholder
 * - Brúsená kovová spodná lišta s technickým parametrom (`#151921`, `Oxanium`)
 */
export default function CollectibleCard({
  card,
  count = 0,
  brandBonus = false,
  brandName = null,
  lockedByPaywall = false,
  previewUnlocked = false,
  interactive = true,
  onClick = null,
  className = '',
}) {
  const categoryId = String(card?.categoryId || card?.archetypeId || '').trim();
  const sizeTier = String(card?.sizeTier || card?.sizeClass || '').trim();
  const primaryArtSrc =
    categoryId && sizeTier
      ? `/cards/art/${categoryId}_${sizeTier}.webp`
      : String(card?.art || '').trim();
  const fallbackArtSrc = categoryId
    ? `/cards/art/first_${categoryId}.webp`
    : String(card?.art || '').trim();
  const hasDistinctFallback = Boolean(
    fallbackArtSrc && fallbackArtSrc !== primaryArtSrc
  );

  // 0 = primary ({categoryId}_{sizeTier}.webp), 1 = fallback (first_{categoryId}.webp), 2 = placeholder
  const [artStage, setArtStage] = useState(0);

  useEffect(() => {
    setArtStage(0);
  }, [card?.id, primaryArtSrc, fallbackArtSrc]);

  if (!card) return null;

  const isPaywallLocked = Boolean(lockedByPaywall) && !previewUnlocked;
  const isUnlocked = previewUnlocked || (count > 0 && !isPaywallLocked);
  const rarity = normalizeCardRarity(card.rarity ?? card.tier);
  const frameSrc = getCardFramePath(rarity);
  const stars = resolveCardStars(card, rarity);
  const visual = RANK_VISUALS[stars] || RANK_VISUALS[1];

  const categoryTitle = String(card.categoryTitle || card.name || '').trim();
  const specBadge = String(card.specBadge || card.description || '').trim();
  const domain = card.domain || 'earthworks';

  const titleLen = categoryTitle.length;
  const titleSizeClass =
    titleLen >= 20
      ? 'wf-bar-title--xxl'
      : titleLen >= 17
        ? 'wf-bar-title--xl'
        : titleLen >= 13
          ? 'wf-bar-title--lg'
          : 'wf-bar-title--md';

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
  const barMetalClass = isUnlocked ? visual.barClass : 'wf-bar--locked';
  const engravedTextClass = isUnlocked
    ? 'wf-engraved-text'
    : 'wf-engraved-text--locked';
  const accentColor = isUnlocked ? visual.accentColor : '#94A3B8';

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

  return (
    <WrapperTag
      {...wrapperProps}
      data-collectible-card={card.id}
      data-card-rarity={rarity}
      data-card-stars={stars}
      data-card-domain={domain}
      data-card-frame={frameSrc}
      data-card-unlocked={isUnlocked ? 'true' : 'false'}
      data-card-paywall-locked={isPaywallLocked ? 'true' : 'false'}
      className={`collectible-card-shell relative flex flex-col w-full aspect-[2/3] rounded-2xl overflow-hidden bg-[#151921] shrink-0 text-left select-none ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer transition-transform duration-150 active:scale-[0.97] hover:brightness-[1.03]'
          : ''
      } ${className}`.trim()}
    >
      {/* 1. Horná brúsená kovová lišta: gravírovaný názov vľavo + puzdro s hviezdičkami vpravo */}
      <div
        data-card-top-bar="true"
        className={`wf-top-bar ${barMetalClass} relative shrink-0 w-full flex items-center justify-between gap-[1.4cqw] overflow-hidden pointer-events-none`}
      >
        <span
          aria-hidden="true"
          className="wf-brushed-sheen absolute inset-0 pointer-events-none"
        />

        <span
          data-card-tech-title="true"
          className={`collectible-card-title font-card-condensed ${titleSizeClass} ${engravedTextClass} relative z-10 min-w-0 flex-1 font-extrabold uppercase whitespace-nowrap leading-none`}
        >
          {categoryTitle}
        </span>

        <div
          data-card-rank-pips="true"
          aria-label={`Úroveň ${stars} z 3`}
          className="wf-stars-capsule relative z-10 shrink-0 rounded-full inline-flex items-center justify-center"
        >
          {Array.from({ length: stars }).map((_, idx) => (
            <span
              key={`star-${idx}`}
              data-rank-pip="true"
              className="wf-rank-star leading-none"
              style={
                isUnlocked
                  ? {
                      color: visual.starColor,
                      textShadow: visual.starGlow,
                    }
                  : {
                      color: 'rgba(203, 213, 225, 0.5)',
                    }
              }
            >
              {isUnlocked ? '★' : '☆'}
            </span>
          ))}
        </div>
      </div>

      {/* 2. Stredná vrstva obrázka stroja — voľné boky od okraja po okraj (bez bočných rámikov) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#1a202c]">
        {showArtPlaceholder ? (
          <div
            data-card-art-fallback="true"
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-[7cqw]"
            style={{
              background: isUnlocked
                ? 'radial-gradient(circle at 50% 42%, #2a3140 0%, #191e28 65%, #11151d 100%)'
                : 'radial-gradient(circle at 50% 42%, #222834 0%, #161a23 70%, #0f1219 100%)',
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
            style={
              isUnlocked
                ? undefined
                : isPaywallLocked
                  ? {
                      filter:
                        'grayscale(0.55) brightness(0.62) contrast(1.06) saturate(0.55)',
                    }
                  : {
                      filter:
                        'grayscale(0.95) brightness(0.58) contrast(1.1) saturate(0.22)',
                    }
            }
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-[filter] duration-200"
          />
        )}

        {/* Jemný zámok pre kartu čakajúcu v trezore (6.+ získaná karta pri fullAlbumUnlocked === false) */}
        {isPaywallLocked && (
          <div
            data-card-vault-badge="true"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[2.2cqw] bg-slate-950/38 backdrop-blur-[1.5px] px-[6cqw] pointer-events-none"
          >
            <span className="w-[22cqw] h-[22cqw] rounded-full bg-[#151921]/90 border border-[#F7DC88]/75 text-[#F7DC88] flex items-center justify-center shadow-lg">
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
            </span>
            <span
              style={{ fontSize: 'clamp(7.5px, 5.2cqw, 24px)' }}
              className="font-card-condensed uppercase tracking-[0.04em] font-extrabold px-[3.5cqw] py-[1.2cqw] rounded-full bg-[#151921]/92 border border-[#F7DC88]/65 text-[#FBE6A2] shadow-md whitespace-nowrap"
            >
              Čaká v trezore
            </span>
          </div>
        )}

        {/* Ľavý horný odznak počtu kusov (count > 1) */}
        {showMultiCount && (
          <span
            data-card-count-chip="true"
            className="wf-count-chip font-tech-num absolute top-[3cqw] left-[3cqw] z-20 rounded-lg inline-flex items-center justify-center font-extrabold leading-none pointer-events-none"
            style={{
              color: accentColor,
              borderColor: accentColor,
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
            className="wf-count-chip font-tech-num absolute top-[3cqw] left-[3cqw] z-20 rounded-lg inline-flex items-center justify-center font-extrabold leading-none pointer-events-none"
            style={{
              color: '#F7DC88',
              borderColor: '#F7DC88',
            }}
          >
            ★
          </span>
        )}

        {/* Pravý horný čip domény polarity */}
        <span
          data-card-polarity-chip="true"
          className="wf-polarity-chip absolute top-[3cqw] right-[3cqw] z-20 rounded-lg inline-flex items-center justify-center pointer-events-none"
          style={{
            color: accentColor,
            borderColor: isUnlocked
              ? `${accentColor}99`
              : 'rgba(148, 163, 184, 0.35)',
          }}
        >
          <DomainPolarityIcon domain={domain} className="w-[62%] h-[62%]" />
        </span>
      </div>

      {/* 3. Spodná brúsená kovová lišta s gravírovaným technickým parametrom */}
      <div
        data-card-bottom-bar="true"
        className={`wf-bottom-bar ${barMetalClass} relative shrink-0 w-full flex items-center justify-center text-center overflow-hidden pointer-events-none`}
      >
        <span
          aria-hidden="true"
          className="wf-brushed-sheen absolute inset-0 pointer-events-none"
        />

        <span
          data-card-spec-badge="true"
          className={`wf-spec-badge font-tech-num ${engravedTextClass} relative z-10 font-bold uppercase tracking-[0.03em] leading-none whitespace-nowrap truncate max-w-full`}
        >
          {specBadge || categoryTitle}
        </span>
      </div>
    </WrapperTag>
  );
}
