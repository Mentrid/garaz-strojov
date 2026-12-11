import React from 'react';

/**
 * Čisté inline SVG ikony (24×24, stroke="currentColor") pre príbehovú kartu
 * a schopnosti všetkých 18 bronzových kariet v detaile karty.
 */
const ICON_RENDERERS = {
  // === Story ikony ===
  hardhat: () => (
    <>
      <path d="M4 15a8 8 0 0 1 16 0" />
      <path d="M10 7.2V5.5a2 2 0 0 1 4 0v1.7" />
      <path d="M10 15V7.5M14 15V7.5" />
      <rect x="2.5" y="15" width="19" height="3" rx="1.5" />
    </>
  ),
  'cargo-box': () => (
    <>
      <path d="M3.5 8.5 12 4l8.5 4.5v7L12 20l-8.5-4.5v-7Z" />
      <path d="M3.5 8.5 12 13l8.5-4.5M12 13v7" />
      <path d="M7.8 6.3 16.2 10.8" />
    </>
  ),
  warehouse: () => (
    <>
      <path d="M3 10.5 12 4l9 6.5V20H3v-9.5Z" />
      <path d="M7 20v-7h10v7" />
      <path d="M7 16.5h10M12 13v7" />
    </>
  ),
  'road-cone': () => (
    <>
      <path d="M9.5 4.5h5L18.5 19H5.5l4-14.5Z" />
      <path d="M3.5 19h17" />
      <path d="M8.1 10h7.8M6.9 14.5h10.2" />
    </>
  ),
  snowflake: () => (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
      <path d="m9.5 5 2.5 2.2L14.5 5M9.5 19l2.5-2.2L14.5 19" />
      <path d="m5.5 10.5 2.4-.5-.4-2.5M18.5 13.5l-2.4.5.4 2.5" />
    </>
  ),
  recycle: () => (
    <>
      <path d="m7 19-2.8-4.8a2 2 0 0 1 0-2L6.6 8" />
      <path d="M4.2 8.8 7 8l.8 2.8" />
      <path d="M10.2 5h5.2a2 2 0 0 1 1.7 1l2.4 4.2" />
      <path d="m17.5 10.4 2.4.3.7-2.4" />
      <path d="M19.5 15.5 17 19.2a2 2 0 0 1-1.7.8H10.5" />
      <path d="m12.3 18-2.2 2 2.2 2" />
    </>
  ),
  sparkles: () => (
    <>
      <path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z" />
      <path d="M18.5 15.5 19.3 17.7 21.5 18.5l-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
      <path d="M5.5 15.5 6.1 17 7.6 17.6 6.1 18.2 5.5 19.7 4.9 18.2 3.4 17.6 4.9 17 5.5 15.5Z" />
    </>
  ),
  wheat: () => (
    <>
      <path d="M12 21V7" />
      <path d="M12 7c-2.2-1.8-2.2-4 0-4.8 2.2.8 2.2 3 0 4.8Z" />
      <path d="M12 11c-3.2-.4-4.8-2.2-4.5-4.3 2.3.1 4 1.6 4.5 4.3Z" />
      <path d="M12 11c3.2-.4 4.8-2.2 4.5-4.3-2.3.1-4 1.6-4.5 4.3Z" />
      <path d="M12 15.5c-3.2-.4-4.8-2.2-4.5-4.3 2.3.1 4 1.6 4.5 4.3Z" />
      <path d="M12 15.5c3.2-.4 4.8-2.2 4.5-4.3-2.3.1-4 1.6-4.5 4.3Z" />
    </>
  ),
  'pine-tree': () => (
    <>
      <path d="M12 3 7 10h3l-4 6h4l-3 4h10l-3-4h4l-4-6h3L12 3Z" />
      <path d="M12 20v2" />
    </>
  ),

  // === Capability ikony ===
  'bucket-dig': () => (
    <>
      <path d="M4 19h16" />
      <path d="M5 7l5.5 1.5 3.5 5.5" />
      <path d="M13 14.5 17 12l2.5 3.8a3.2 3.2 0 0 1-4.8 2.8L13 14.5Z" />
      <path d="M19 15.5l1.5.5M18 17.2l1.4.8" />
    </>
  ),
  'rotate-360': () => (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4.5v4h-4" />
      <circle cx="12" cy="12" r="2.2" />
    </>
  ),
  'breaker-tool': () => (
    <>
      <rect x="8.5" y="3.5" width="7" height="9" rx="1.5" />
      <path d="M10.5 12.5v3.5l1.5 4.5 1.5-4.5v-3.5" />
      <path d="M5 17.5l2 1M19 17.5l-2 1M6.5 20.5l1.5-.8M17.5 20.5l-1.5-.8" />
    </>
  ),
  'tilt-dump': () => (
    <>
      <path d="M4 16.5h15.5" />
      <path d="M5.5 14 9 6.5l9.5 3.8-2.4 5.2" />
      <circle cx="8" cy="18" r="2" />
      <circle cx="16.5" cy="18" r="2" />
      <path d="M4.5 9.5 3 12M6 12l-1.5 2" />
    </>
  ),
  'mountain-slope': () => (
    <>
      <path d="M3 19 10 7l4.5 6.5L17 10l4 9H3Z" />
      <path d="m7.8 10.8 2.2 1.4 2-1.5" />
    </>
  ),
  'gravel-haul': () => (
    <>
      <path d="M3.5 18.5 8.5 11l4 4.5L16 10l4.5 8.5H3.5Z" />
      <circle cx="9.5" cy="7" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="13.5" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="8.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  'wide-scoop': () => (
    <>
      <path d="M4 11h11.5a4.5 4.5 0 0 1 4.5 4.5V17H7.5A3.5 3.5 0 0 1 4 13.5V11Z" />
      <path d="M6.5 11C8 8 11 7 14 8.5c1.6.8 2.5 1.6 3 2.5" />
      <path d="M4 17h16.5" />
    </>
  ),
  'articulated-turn': () => (
    <>
      <rect x="3" y="9" width="7" height="6" rx="1.5" />
      <rect x="13.5" y="7.5" width="7.5" height="6" rx="1.5" transform="rotate(14 17 10.5)" />
      <circle cx="11.7" cy="12" r="1.6" />
      <path d="M9.5 18.5c1.6 1 3.4 1 5 0" />
    </>
  ),
  'level-ground': () => (
    <>
      <path d="M3 17h18" />
      <path d="M7 6v7.5h10V6" />
      <path d="M12 3.5V13.5M9.5 11l2.5 2.5 2.5-2.5" />
    </>
  ),
  'mixer-spin': () => (
    <>
      <ellipse cx="12" cy="12" rx="7.5" ry="5" transform="rotate(-22 12 12)" />
      <path d="M8.5 9.5c1.5 2 3.5 3.5 7 4.5" />
      <path d="M7.5 15.5c2 .5 4.5.3 6.5-.5" />
      <path d="M18.5 6.5c1.2 1 2 2.4 2 4" />
    </>
  ),
  'pour-chute': () => (
    <>
      <path d="M4 7.5 15.5 12v3L4 10.5v-3Z" />
      <path d="M15.5 14c1.6.5 2.5 1.8 2.5 3.5V20" />
      <path d="M14 20h7" />
    </>
  ),
  'water-drop': () => (
    <>
      <path d="M12 3.5c-3.8 5.2-6 8.1-6 11a6 6 0 0 0 12 0c0-2.9-2.2-5.8-6-11Z" />
      <path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5" />
    </>
  ),
  'stabilizer-legs': () => (
    <>
      <rect x="6" y="7" width="12" height="5" rx="1.5" />
      <path d="M7.5 12 4.5 18.5M16.5 12l3 6.5" />
      <path d="M2.5 19h5M16.5 19h5" />
    </>
  ),
  'crane-arm': () => (
    <>
      <path d="M4 19h7" />
      <path d="M7 19v-7l6.5-6.5 5 3.5" />
      <path d="M18.5 9v4.5" />
      <path d="M17 13.5a1.5 1.5 0 1 0 3 0" />
    </>
  ),
  'pallet-cargo': () => (
    <>
      <rect x="5" y="5" width="6.5" height="6" rx="1" />
      <rect x="12.5" y="5" width="6.5" height="6" rx="1" />
      <rect x="8.5" y="11" width="7" height="4.5" rx="1" />
      <path d="M3.5 16.5h17M3.5 19.5h17M6 16.5v3M12 16.5v3M18 16.5v3" />
    </>
  ),
  'fork-lift-up': () => (
    <>
      <path d="M7 4v16M7 15h11.5M7 18.5h10" />
      <path d="M15.5 10.5V5m0 0-2.5 2.5M15.5 5 18 7.5" />
    </>
  ),
  'tight-turn': () => (
    <>
      <path d="M7 19V9.5a4.5 4.5 0 0 1 9 0V16" />
      <path d="m13 13 3 3 3-3" />
    </>
  ),
  'balance-weight': () => (
    <>
      <path d="M4 11h16" />
      <path d="M12 6v13M8.5 19h7" />
      <rect x="4" y="11" width="4.5" height="4.5" rx="1" />
      <rect x="15.5" y="11" width="4.5" height="4.5" rx="1" />
    </>
  ),
  'roller-drum': () => (
    <>
      <rect x="4" y="7" width="16" height="10" rx="4" />
      <path d="M8 7v10M16 7v10" />
      <path d="M3 20h18" />
    </>
  ),
  'vibration-wave': () => (
    <>
      <path d="M3 12c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0 3 4 4.5 0" />
      <path d="M6 17.5h12M8.5 6.5h7" />
    </>
  ),
  'water-spray': () => (
    <>
      <path d="M4 9h6l3-2.5v7L10 11H4V9Z" />
      <path d="M16 8l3-1.5M16.5 11h3.5M16 14l3 1.5" />
      <path d="M15.5 17.5c.8 1 1.6 1.5 2.5 1.5" />
    </>
  ),
  'heat-steam': () => (
    <>
      <path d="M7.5 14c-1.2-1.8 1.2-3.4 0-5.2-.8-1.1-.4-2.3.5-3.3" />
      <path d="M12 14c-1.2-1.8 1.2-3.4 0-5.2-.8-1.1-.4-2.3.5-3.3" />
      <path d="M16.5 14c-1.2-1.8 1.2-3.4 0-5.2-.8-1.1-.4-2.3.5-3.3" />
      <path d="M4 18.5h16" />
    </>
  ),
  'asphalt-layer': () => (
    <>
      <path d="M3 10.5 12 6l9 4.5-9 4.5-9-4.5Z" />
      <path d="M3 14.8 12 19.3l9-4.5" />
    </>
  ),
  'road-slope': () => (
    <>
      <path d="M3 17 21 9" />
      <path d="M3 19.5h18" />
      <path d="M13 12.6a4 4 0 0 1 1.5 3.1" />
    </>
  ),
  'boom-extend': () => (
    <>
      <path d="M5 19 18.5 5.5" />
      <path d="M13.5 5.5h5v5" />
      <path d="M4 14l5 5M8.5 9.5l5 5" />
    </>
  ),
  'crane-hook': () => (
    <>
      <path d="M12 3v5" />
      <rect x="9.5" y="8" width="5" height="3.5" rx="1" />
      <path d="M12 11.5v2.3a3 3 0 1 0 3 3c0-.9-.4-1.7-1-2.2" />
    </>
  ),
  'safety-basket': () => (
    <>
      <path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7Z" />
      <path d="M9 11v9M15 11v9M5 15h14" />
      <circle cx="12" cy="6.5" r="2.2" />
    </>
  ),
  'knuckle-reach': () => (
    <>
      <path d="M4 19h5" />
      <path d="M6.5 19v-5.5L13 9l6-3" />
      <circle cx="13" cy="9" r="1.5" />
      <rect x="17.5" y="4" width="3.5" height="3.5" rx="0.8" />
    </>
  ),
  'joystick-control': () => (
    <>
      <rect x="4" y="14.5" width="16" height="5" rx="2" />
      <path d="M12 14.5V8.5" />
      <circle cx="12" cy="6.5" r="2.5" />
      <path d="M7.5 17h1M15.5 17h1" />
    </>
  ),
  'plow-angle': () => (
    <>
      <path d="M6 6.5c4.5 1 9 4.2 12 9.5" />
      <path d="M6 6.5 4.5 12c3.8 1.1 7.2 3.4 9.8 6.8l3.7-2.8" />
      <path d="M15 5.5h4.5V10" />
    </>
  ),
  'snow-drift': () => (
    <>
      <path d="M3 17.5c2.2-5 5.5-7 9-7s5.8 2 9 7H3Z" />
      <path d="M5 7h8.5a2 2 0 1 0-1.8-2.8" />
      <path d="M14.5 9.5h5" />
    </>
  ),
  'salt-spread': () => (
    <>
      <path d="M8 5h8l-1.5 6h-5L8 5Z" />
      <path d="M9.5 13.5 7 18.5M12 14v5.5M14.5 13.5 17 18.5" />
      <circle cx="5.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  'steep-tracks': () => (
    <>
      <path d="M4 18.5 19.5 8" />
      <rect x="5" y="9.5" width="13.5" height="5.2" rx="2.6" transform="rotate(-24 11.7 12)" />
      <circle cx="8.5" cy="13.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="11.8" cy="11.9" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  'snow-blade': () => (
    <>
      <path d="M4.5 8h15l-1.5 8.5h-12L4.5 8Z" />
      <path d="M9 8v8.5M15 8v8.5M3.5 19.5h17" />
    </>
  ),
  'corduroy-lines': () => (
    <>
      <path d="M4 6.5h16M4 10.2h16M4 13.8h16M4 17.5h16" />
      <path d="M7 6.5v11M12 6.5v11M17 6.5v11" strokeDasharray="1.5 2.5" />
    </>
  ),
  'bin-lift': () => (
    <>
      <path d="M6.5 7h11l-1 11.5a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5L6.5 7Z" />
      <path d="M5 7h14M9.5 4.5h5" />
      <path d="M12 15v-4.5m0 0-2 2m2-2 2 2" />
    </>
  ),
  'compress-press': () => (
    <>
      <path d="M4 5.5h16M4 18.5h16" />
      <path d="M12 7.5v4m0 0-2.5-2.2M12 11.5l2.5-2.2" />
      <path d="M12 16.5v-2.2m0 0-2.5 1.6M12 14.3l2.5 1.6" />
    </>
  ),
  'rotary-brush': () => (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.2 2.2M15.8 15.8 18 18M18 6l-2.2 2.2M8.2 15.8 6 18" />
    </>
  ),
  'vacuum-suction': () => (
    <>
      <path d="M8.5 5h7l2.5 9.5H6L8.5 5Z" />
      <path d="M8 19.5c.8-1.4 1.2-2.2 1.2-3.2M12 20v-3.5M16 19.5c-.8-1.4-1.2-2.2-1.2-3.2" />
    </>
  ),
  'tow-trailer': () => (
    <>
      <rect x="4" y="7" width="13" height="8" rx="1.5" />
      <path d="M17 13h4" />
      <circle cx="8" cy="17.5" r="2.2" />
      <circle cx="14" cy="17.5" r="2.2" />
    </>
  ),
  'three-point-hitch': () => (
    <>
      <circle cx="12" cy="5.5" r="2" />
      <circle cx="6" cy="17.5" r="2" />
      <circle cx="18" cy="17.5" r="2" />
      <path d="M11 7.3 7 15.7M13 7.3l4 8.4M8 17.5h8" />
    </>
  ),
  'pto-gear': () => (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 4v2.2M12 17.8V20M4 12h2.2M17.8 12H20M6.3 6.3l1.6 1.6M16.1 16.1l1.6 1.6M17.7 6.3l-1.6 1.6M7.9 16.1l-1.6 1.6" />
    </>
  ),
  'cutter-reel': () => (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 5.5v13M5.5 12h13M7.4 7.4l9.2 9.2M16.6 7.4l-9.2 9.2" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  'grain-separate': () => (
    <>
      <path d="M4 6h16l-5.5 6.5v5L9.5 20v-7.5L4 6Z" />
      <circle cx="12" cy="18.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  'unload-spout': () => (
    <>
      <path d="M4 16 14.5 6.5l4.5 2.5" />
      <path d="M18.5 12v2.5M16.5 15.5v2.5M20 15.5v2.5" />
      <path d="M4 19.5h10" />
    </>
  ),
  'log-grapple': () => (
    <>
      <path d="M12 3.5v4" />
      <path d="M12 7.5c-4 1-6.5 4.2-5 8l2 1.5" />
      <path d="M12 7.5c4 1 6.5 4.2 5 8l-2 1.5" />
      <circle cx="12" cy="15.5" r="3" />
    </>
  ),
  'chain-wheel': () => (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2M6.7 6.7l1.5 1.5M15.8 15.8l1.5 1.5M17.3 6.7l-1.5 1.5M8.2 15.8l-1.5 1.5" />
    </>
  ),
  'front-blade': () => (
    <>
      <path d="M5 18.5c2.5-1 4.5-3.2 5.5-6.5l1.2-5.5h5.8l-1.5 7.5c-.8 3.2-2.6 5-5.5 5.5H5Z" />
      <path d="M4 18.5h16.5" />
    </>
  ),
  'u-stakes': () => (
    <>
      <path d="M5.5 6v10a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V6" />
      <circle cx="9.5" cy="14" r="2.2" />
      <circle cx="14.5" cy="14" r="2.2" />
      <circle cx="12" cy="9.8" r="2.2" />
    </>
  ),
  'forest-bridge': () => (
    <>
      <path d="M3 13.5h18" />
      <path d="M4 18c2-3 4.8-4.5 8-4.5s6 1.5 8 4.5" />
      <path d="M6.5 13.5v-4M12 13.5v-4M17.5 13.5v-4M4.5 9.5h15" />
    </>
  ),

  // === Pomocná ikona otvoreného zámku (pre pilulku „Voľný pre čaty“) ===
  unlock: () => (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.2" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 6.7-1.4" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
};

export const CARD_DETAIL_ICON_KEYS = Object.freeze(Object.keys(ICON_RENDERERS));

export default function CardDetailIcon({ name, className = 'w-5 h-5' }) {
  const renderGlyph = ICON_RENDERERS[name];

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-card-detail-icon={name || 'fallback'}
    >
      {renderGlyph ? (
        renderGlyph()
      ) : (
        <path d="M12 3.5 14.4 8.6l5.6.8-4 3.9.9 5.5L12 16.2l-4.9 2.6.9-5.5-4-3.9 5.6-.8L12 3.5Z" />
      )}
    </svg>
  );
}
