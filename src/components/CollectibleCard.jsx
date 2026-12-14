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
    starFill: '#FBBF24',
    starHighlight: '#FDE68A',
    starStroke: '#92400E',
    accentColor: '#DF9F76',
  },
  2: {
    key: 'silver',
    barClass: 'wf-bar--silver',
    starFill: '#F1F5F9',
    starHighlight: '#FFFFFF',
    starStroke: '#475569',
    accentColor: '#D6DFEB',
  },
  3: {
    key: 'gold',
    barClass: 'wf-bar--gold',
    starFill: '#FBBF24',
    starHighlight: '#FEF08A',
    starStroke: '#92400E',
    accentColor: '#F5D372',
  },
};

function PlasticRankStar({ unlocked, fill, highlight, stroke }) {
  return (
    <svg
      viewBox="0 0 24 24"
      data-rank-pip="true"
      aria-hidden="true"
      className="w-[2.6cqw] h-[2.6cqw] shrink-0 block"
      style={
        unlocked
          ? { filter: 'drop-shadow(0 0.5px 1px rgba(0,0,0,0.65))' }
          : undefined
      }
    >
      {unlocked ? (
        <>
          <polygon
            points="12,1.8 15.1,8.1 22.1,9.1 17,14 18.2,21 12,17.7 5.8,21 7,14 1.9,9.1 8.9,8.1"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="12,3.4 14.3,8.3 19.6,9 12,12.2 8.9,8.3"
            fill={highlight}
            opacity="0.55"
          />
        </>
      ) : (
        <polygon
          points="12,2.2 15,8.2 21.6,9.2 16.8,13.9 17.9,20.5 12,17.4 6.1,20.5 7.2,13.9 2.4,9.2 9,8.2"
          fill="none"
          stroke="rgba(148, 163, 184, 0.5)"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function resolveCardStars(card, rarity) {
  const raw = Number(card?.stars);
  if (raw === 1 || raw === 2 || raw === 3) return raw;
  if (rarity === 'gold' || rarity === 'diamond') return 3;
  if (rarity === 'silver') return 2;
  return 1;
}

/**
 * Zberateľská karta (pomer 2:3 + container-type: inline-size):
 * - Hladké zaoblené vonkajšie rohy (`rounded-2xl`), bez bočných rámikov (`border-0 p-0`)
 * - Horná brúsená kovová príchytná lišta (~12.5cqw) so stupňovitým profilom, priemyselnými zárezmi,
 *   jednotným gravírovaným názvom (`6cqw`, `Saira Condensed`) a pravým tmavým puzdrom pre 1–3 SVG hviezdičky
 * - Stredná bezrámiková ilustrácia od okraja po okraj s fallbackom `{categoryId}_{sizeTier}.webp` → `first_{categoryId}.webp`
 *   a kompaktnou pilulkou počtu (`2×`, `Oxanium`) v pravom dolnom rohu obrázka
 * - Spodná brúsená kovová lišta (~7.5cqw) so stredovým lichobežníkovým zobáčikom a parametrom (`3.4cqw`)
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
    ? 'text-engraved'
    : 'text-engraved--locked';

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
      className={`collectible-card-shell relative flex flex-col w-full aspect-[2/3] rounded-2xl overflow-hidden border-0 p-0 bg-[#151921] shrink-0 text-left select-none ${
        interactive && typeof onClick === 'function'
          ? 'cursor-pointer transition-transform duration-150 active:scale-[0.97] hover:brightness-[1.03]'
          : ''
      } ${className}`.trim()}
    >
      {/* 1. Horná brúsená kovová príchytná lišta (~12.5cqw) so stupňovitým profilom */}
      <div
        data-card-top-bar="true"
        className="wf-top-clamp relative z-20 shrink-0 w-full pointer-events-none"
      >
        {/* Tmavá vnútorná linka oddeľujúca skosenú kovovú lištu od obrázka */}
        <span
          aria-hidden="true"
          className="wf-top-clamp-outline absolute inset-0 pointer-events-none"
        />

        {/* Predná brúsená kovová plocha hornej lišty */}
        <div
          className={`wf-top-clamp-face ${barMetalClass} absolute inset-0 overflow-hidden`}
        >
          <span
            aria-hidden="true"
            className="wf-brushed-sheen absolute inset-0 pointer-events-none"
          />
          <span aria-hidden="true" className="wf-edge-notch-left" />
          <span aria-hidden="true" className="wf-edge-notch-right" />
        </div>

        {/* Obsah hornej lišty: vľavo jednotný gravírovaný názov (6cqw), vpravo skosené puzdro hviezdičiek */}
        <div className="relative z-10 w-full h-full flex items-center justify-between pl-[4.2cqw] pr-0 pb-[1cqw]">
          <span
            data-card-tech-title="true"
            className={`collectible-card-title font-tech-card ${engravedTextClass} text-[6cqw] leading-none whitespace-nowrap uppercase`}
          >
            {categoryTitle}
          </span>

          <div
            data-card-rank-pips="true"
            aria-label={`Úroveň ${stars} z 3`}
            className="wf-stars-housing shrink-0 self-start mt-[1.4cqw] pl-[3cqw] pr-[2.2cqw] py-[1.3cqw] inline-flex items-center gap-[0.3cqw]"
          >
            {Array.from({ length: stars }).map((_, idx) => (
              <PlasticRankStar
                key={`star-${idx}`}
                unlocked={isUnlocked}
                fill={visual.starFill}
                highlight={visual.starHighlight}
                stroke={visual.starStroke}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 2. Stredná časť — bezrámiková ilustrácia (od ľavého po pravý okraj karty) */}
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
            className="w-full h-full object-cover object-center block pointer-events-none transition-[filter] duration-200"
          />
        )}

        {/* Jemný zámok pre kartu čakajúcu v trezore (6.+ získaná karta pri fullAlbumUnlocked === false) */}
        {isPaywallLocked && (
          <div
            data-card-vault-badge="true"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[2.2cqw] bg-slate-950/38 backdrop-blur-[1.5px] px-[6cqw] pointer-events-none"
          >
            <span className="w-[22cqw] h-[22cqw] rounded-full bg-[#151921]/90 border border-[#F5D372]/75 text-[#F5D372] flex items-center justify-center shadow-lg">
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
              className="font-tech-card uppercase tracking-[0.04em] font-bold px-[3.5cqw] py-[1.2cqw] rounded-full bg-[#151921]/92 border border-[#F5D372]/65 text-[#F5D372] shadow-md whitespace-nowrap"
            >
              Čaká v trezore
            </span>
          </div>
        )}

        {/* Pravý dolný roh obrázka (nad spodnou lištou): kompaktná tmavá pilulka počtu (2×) */}
        {showMultiCount && (
          <span
            data-card-count-chip="true"
            className="wf-count-pill font-tech-num absolute bottom-[3.2cqw] right-[2.8cqw] z-20 rounded-full inline-flex items-center justify-center leading-none text-slate-100 pointer-events-none"
            style={{
              borderColor: `${visual.accentColor}99`,
              color: visual.accentColor,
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
            className="wf-count-pill font-tech-num absolute bottom-[3.2cqw] right-[2.8cqw] z-20 rounded-full inline-flex items-center justify-center leading-none text-[#F5D372] pointer-events-none"
            style={{ borderColor: '#F5D372' }}
          >
            ★
          </span>
        )}
      </div>

      {/* 3. Spodná brúsená kovová príchytná lišta (~7.5cqw) so stredovým lichobežníkovým zobáčikom */}
      <div
        data-card-bottom-bar="true"
        className="wf-bottom-clamp relative z-20 shrink-0 w-full pointer-events-none"
      >
        {/* Tmavá vnútorná linka oddeľujúca spodnú lištu od obrázka */}
        <span
          aria-hidden="true"
          className="wf-bottom-clamp-outline absolute inset-0 pointer-events-none"
        />

        {/* Predná brúsená kovová plocha spodnej lišty */}
        <div
          className={`wf-bottom-clamp-face ${barMetalClass} absolute inset-0 overflow-hidden`}
        >
          <span
            aria-hidden="true"
            className="wf-brushed-sheen absolute inset-0 pointer-events-none"
          />
          <span aria-hidden="true" className="wf-edge-notch-left" />
          <span aria-hidden="true" className="wf-edge-notch-right" />
        </div>

        {/* Technický parameter vycentrovaný v spodnej lište */}
        <div className="relative z-10 w-full h-full flex items-center justify-center pt-[2.2cqw] px-[4cqw]">
          <span
            data-card-spec-badge="true"
            className={`font-tech-card ${engravedTextClass} text-[3.4cqw] uppercase tracking-[0.06em] leading-none whitespace-nowrap`}
          >
            {specBadge || categoryTitle}
          </span>
        </div>
      </div>
    </WrapperTag>
  );
}
