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
    frameClass: 'wf-frame--bronze',
    accentColor: '#E5A97E',
    specColor: '#E8B38B',
    starGlow: '0 0 6px rgba(224, 163, 123, 0.85)',
  },
  2: {
    key: 'silver',
    frameClass: 'wf-frame--silver',
    accentColor: '#DCE4EE',
    specColor: '#CBD5E1',
    starGlow: '0 0 6px rgba(220, 228, 238, 0.9)',
  },
  3: {
    key: 'gold',
    frameClass: 'wf-frame--gold',
    accentColor: '#F7DC88',
    specColor: '#F6D776',
    starGlow: '0 0 7px rgba(247, 220, 136, 0.95)',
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
 * Zberateľská karta v štýle Warframe Mod (pomer 2:3 + container-type: inline-size).
 *
 * Geometria a vrstvy:
 * 1. Vonkajší brúsený kovový rám so skosenými 45° rohmi (bronz 1★, striebro 2★, zlato 3★, bridlica zamknuté)
 * 2. Vnútorný skosený výrez ilustrácie stroja (`public/cards/art/*.webp` + čistý fallback)
 * 3. Ľavý horný skosený odznak počtu (`2×`, `3×` v `Oxanium` pri `count > 1`)
 * 4. Pravý horný čip domény stroja (Polarity Badge s inline SVG ikonou domény)
 * 5. Spodný tmavý kovový technický štítok s názvom (`Chakra Petch`) a parametrom (`specBadge`)
 * 6. Spodná kovová lišta so svietiacimi hviezdičkami úrovne (`★`, `★★`, `★★★`)
 */
export default function CollectibleCard({
  card,
  count = 0,
  brandBonus = false,
  brandName = null,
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
  const rarity = normalizeCardRarity(card.rarity ?? card.tier);
  const frameSrc = getCardFramePath(rarity);
  const stars = resolveCardStars(card, rarity);
  const visual = RANK_VISUALS[stars] || RANK_VISUALS[1];

  const categoryTitle = String(card.categoryTitle || card.name || '').trim();
  const specBadge = String(card.specBadge || card.description || '').trim();
  const domain = card.domain || 'earthworks';
  const titleLen = categoryTitle.length;
  const titleSizeClass =
    titleLen >= 18
      ? 'wf-title--xl'
      : titleLen >= 13
        ? 'wf-title--lg'
        : 'wf-title--md';

  const showArtPlaceholder = !card.art || artFailed;
  const showMultiCount = isUnlocked && count > 1;
  const showBrandBonus = Boolean(brandBonus);

  const accentColor = isUnlocked ? visual.accentColor : '#94A3B8';
  const specColor = isUnlocked ? visual.specColor : '#94A3B8';

  const WrapperTag =
    interactive && typeof onClick === 'function' ? 'button' : 'div';
  const wrapperProps =
    WrapperTag === 'button'
      ? {
          type: 'button',
          onClick: () => onClick(card),
          'aria-label': `Otvoriť detail karty ${categoryTitle}`,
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
      className={`collectible-card-shell wf-mod-card ${
        isUnlocked ? visual.frameClass : 'wf-frame--locked'
      } relative block w-full aspect-[2/3] shrink-0 text-left select-none ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer transition-transform duration-150 active:scale-[0.97] hover:brightness-[1.04]'
          : ''
      } ${className}`.trim()}
    >
      {/* Brúsený kovový lesk vonkajšieho rámu */}
      <span
        aria-hidden="true"
        className="wf-brushed-sheen absolute inset-0 pointer-events-none"
      />

      {/* Vnútorný skosený korpus karty */}
      <div className="wf-mod-inner absolute inset-[3.2%] overflow-hidden bg-[#151921] flex flex-col">
        {/* 1. Vrstva obrázka stroja */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#1a202c]">
          {showArtPlaceholder ? (
            <div
              data-card-art-fallback="true"
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-[7cqw] pb-[14cqw]"
              style={{
                background: isUnlocked
                  ? 'radial-gradient(circle at 50% 38%, #2a3140 0%, #191e28 65%, #11151d 100%)'
                  : 'radial-gradient(circle at 50% 38%, #222834 0%, #161a23 70%, #0f1219 100%)',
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
                className="mt-[3cqw] px-[4cqw] py-[1.2cqw] rounded-sm bg-black/45 border border-white/15 text-slate-300 font-bold"
              >
                Pripravuje sa grafika
              </span>
            </div>
          ) : (
            <img
              src={card.art}
              alt={categoryTitle}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setArtFailed(true)}
              style={
                isUnlocked
                  ? undefined
                  : {
                      filter:
                        'grayscale(0.95) brightness(0.56) contrast(1.12) saturate(0.25)',
                    }
              }
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-[filter] duration-200"
            />
          )}

          {/* Jemný tmavý prechod pri spodku obrázka pre hladké napojenie na technický štítok */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[36%] pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(18, 22, 29, 0) 0%, rgba(18, 22, 29, 0.72) 100%)',
            }}
          />

          {/* 2. Ľavý horný skosený odznak počtu (ak je v garáži viac kusov: count > 1) */}
          {showMultiCount && (
            <span
              data-card-count-chip="true"
              className="wf-count-chip font-tech-num absolute top-[3.4cqw] left-[3.4cqw] z-20 inline-flex items-center justify-center font-extrabold leading-none pointer-events-none"
              style={{
                color: accentColor,
                borderColor: accentColor,
              }}
            >
              {count}×
            </span>
          )}

          {/* Voliteľný odznak jednej značky (ak je nastavený) */}
          {showBrandBonus && !showMultiCount && (
            <span
              data-card-brand-bonus="true"
              title={
                brandName
                  ? `Bonus jednej značky: ${brandName}`
                  : 'Bonus jednej značky'
              }
              className="wf-count-chip font-tech-num absolute top-[3.4cqw] left-[3.4cqw] z-20 inline-flex items-center justify-center font-extrabold leading-none pointer-events-none"
              style={{
                color: '#F7DC88',
                borderColor: '#F7DC88',
              }}
            >
              ★
            </span>
          )}

          {/* 3. Pravý horný čip domény (Polarity Badge) */}
          <span
            data-card-polarity-chip="true"
            className="wf-polarity-chip absolute top-[3.4cqw] right-[3.4cqw] z-20 inline-flex items-center justify-center pointer-events-none"
            style={{
              color: accentColor,
              borderColor: isUnlocked
                ? `${accentColor}88`
                : 'rgba(148, 163, 184, 0.35)',
            }}
          >
            <DomainPolarityIcon domain={domain} className="w-[62%] h-[62%]" />
          </span>
        </div>

        {/* 4. Spodný tmavý kovový technický štítok (Lower Tech Plate) */}
        <div
          data-card-tech-plate="true"
          className="wf-tech-plate relative z-20 shrink-0 flex flex-col items-center justify-center text-center pointer-events-none"
        >
          {/* Tenká kovová linka na hornej hrane štítku */}
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-[10%] h-[max(1.5px,0.7cqw)]"
            style={{
              background: isUnlocked
                ? `linear-gradient(90deg, transparent 0%, ${accentColor} 50%, transparent 100%)`
                : 'linear-gradient(90deg, transparent 0%, rgba(148,163,184,0.45) 50%, transparent 100%)',
            }}
          />

          <span
            data-card-tech-title="true"
            className={`collectible-card-title font-tech-card ${titleSizeClass} font-bold uppercase tracking-[0.04em] leading-[1.06] text-slate-50 w-full px-[3.5cqw]`}
          >
            {categoryTitle}
          </span>

          {specBadge && (
            <span
              data-card-spec-badge="true"
              className="wf-spec-badge font-tech-card font-semibold uppercase tracking-[0.04em] leading-[1.12] w-full px-[3cqw] truncate"
              style={{ color: specColor }}
            >
              {specBadge}
            </span>
          )}
        </div>

        {/* 5. Spodná kovová lišta s hviezdičkami úrovne (Rank Pips) */}
        <div
          data-card-rank-pips="true"
          aria-label={`Úroveň ${stars} z 3`}
          className="wf-rank-bar relative z-20 shrink-0 flex items-center justify-center pointer-events-none"
        >
          <div className="inline-flex items-center gap-[3.2cqw]">
            {Array.from({ length: stars }).map((_, idx) => (
              <span
                key={`star-${idx}`}
                data-rank-pip="true"
                className="wf-rank-star leading-none"
                style={
                  isUnlocked
                    ? {
                        color: accentColor,
                        textShadow: visual.starGlow,
                      }
                    : {
                        color: 'rgba(148, 163, 184, 0.42)',
                      }
                }
              >
                {isUnlocked ? '★' : '☆'}
              </span>
            ))}
          </div>
        </div>
      </div>
    </WrapperTag>
  );
}
