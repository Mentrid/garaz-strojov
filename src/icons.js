import { getGroupById, getSubcategoryMeta } from './categories.js';

/**
 * Kompletná sada 38 farebných vektorových ikon (64×64 px) z Figmy:
 * - 4 hlavné skupiny (group-*)
 * - 20 podkategórií strojov (sub-*)
 * - 14 herných a systémových UI ikon (ui-*)
 * Originálne farby z Figmy sú plne zachované a škálovateľné cez viewBox="0 0 64 64".
 */
export const FIGMA_ICONS = {
  'group-stavba': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="group-stavba">
  <path d="M29 31.9L36 10.9C36.6667 8.9 38 8.567 40 9.9L53 21.9L54 37.9H48L47 24.9L40 18.9L35 36.9L29 31.9Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46 35.9H53L57 40.9V46.9H48C45.3333 46.233 44 44.9 44 42.9L46 35.9Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 24.9C13 22.9 14 21.9 16 21.9H29L33 36.9H37C39 36.9 40 37.9 40 39.9V45.9H9V36.9H13V24.9Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 25.9H26L29 34.9H18V25.9Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36.5 43.9H12.5C9.4624 43.9 7 46.362 7 49.4C7 52.438 9.4624 54.9 12.5 54.9H36.5C39.5376 54.9 42 52.438 42 49.4C42 46.362 39.5376 43.9 36.5 43.9Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15 49.4H34" stroke="#FFB800" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'group-nakladiaky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="group-nakladiaky">
  <path d="M7 14H34L31 33H14L7 14Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 20L19 27M26 20L25 27" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M9 34H35V20H46L52 30H57V41H9V34Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39 24H44L48 31H39V24Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M35 34V40" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 50C22.866 50 26 46.866 26 43C26 39.134 22.866 36 19 36C15.134 36 12 39.134 12 43C12 46.866 15.134 50 19 50Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M47 50C50.866 50 54 46.866 54 43C54 39.134 50.866 36 47 36C43.134 36 40 39.134 40 43C40 46.866 43.134 50 47 50Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 45.5C20.381 45.5 21.5 44.381 21.5 43C21.5 41.619 20.381 40.5 19 40.5C17.619 40.5 16.5 41.619 16.5 43C16.5 44.381 17.619 45.5 19 45.5Z" fill="#FFB800"/>
  <path d="M47 45.5C48.381 45.5 49.5 44.381 49.5 43C49.5 41.619 48.381 40.5 47 40.5C45.619 40.5 44.5 41.619 44.5 43C44.5 44.381 45.619 45.5 47 45.5Z" fill="#FFB800"/>
  </svg>`,

  'group-pole-les': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="group-pole-les">
  <path d="M15 23V40" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15 7L8 18H11L8 27H22L19 18H22L15 7Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 23H40V36H53C55 36 56 37 56 39V47H30L23 40L24 23Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M28 25H36V36H28V25Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M23 22H41M48 35V28" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 41C19.667 35 26.667 35 34 41Z" fill="#2ECC71"/>
  <path d="M13 41C19.667 35 26.667 35 34 41" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 57C29.523 57 34 52.523 34 47C34 41.477 29.523 37 24 37C18.477 37 14 41.477 14 47C14 52.523 18.477 57 24 57Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 51C26.209 51 28 49.209 28 47C28 44.791 26.209 43 24 43C21.791 43 20 44.791 20 47C20 49.209 21.791 51 24 51Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M50 57C53.314 57 56 54.314 56 51C56 47.686 53.314 45 50 45C46.686 45 44 47.686 44 51C44 54.314 46.686 57 50 57Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M50 53C51.105 53 52 52.105 52 51C52 49.895 51.105 49 50 49C48.895 49 48 49.895 48 51C48 52.105 48.895 53 50 53Z" fill="#FFB800"/>
  </svg>`,

  'group-mesto-zima': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="group-mesto-zima">
  <path d="M40 51.5L45 44.5C46.333 42.5 48 42.5 50 44.5L52 41.5C54 39.5 55.667 40.167 57 43.5V51.5H40Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 27.5H24V17.5H36L42 29.5H48V41.5H7V27.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M28 21.5H34L38 29.5H28V21.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12 32.5H19M24 30.5V40.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27 16.5V12.5H33V16.5H27Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 51.5C20.866 51.5 24 48.366 24 44.5C24 40.634 20.866 37.5 17 37.5C13.134 37.5 10 40.634 10 44.5C10 48.366 13.134 51.5 17 51.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39 51.5C42.866 51.5 46 48.366 46 44.5C46 40.634 42.866 37.5 39 37.5C35.134 37.5 32 40.634 32 44.5C32 48.366 35.134 51.5 39 51.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 47C18.381 47 19.5 45.881 19.5 44.5C19.5 43.119 18.381 42 17 42C15.619 42 14.5 43.119 14.5 44.5C14.5 45.881 15.619 47 17 47Z" fill="#FFB800"/>
  <path d="M39 47C40.381 47 41.5 45.881 41.5 44.5C41.5 43.119 40.381 42 39 42C37.619 42 36.5 43.119 36.5 44.5C36.5 45.881 37.619 47 39 47Z" fill="#FFB800"/>
  <path d="M46 40.5H51" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M52 31.5C50 36.833 51.333 42.5 56 48.5L49 50.5C45 44.5 44 38.833 46 33.5L52 31.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-bagre': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-bagre">
  <path d="M28 36.5L35 9.5H40L51 20.5L52 36.5L46 37.5L45 23.5L39 18.5L34 39.5L28 36.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M45 35.5L52 34.5L57 43.5H44L45 35.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12 41.5V22.5H27L34 41.5H12Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 26.5H24L28 35.5H17V26.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 38.5H34L38 45.5H8V38.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12 44.5H34C35.3261 44.5 36.5979 45.027 37.5355 45.964C38.4732 46.902 39 48.174 39 49.5C39 50.826 38.4732 52.098 37.5355 53.036C36.5979 53.973 35.3261 54.5 34 54.5H12C10.6739 54.5 9.4021 53.973 8.4645 53.036C7.5268 52.098 7 50.826 7 49.5C7 48.174 7.5268 46.902 8.4645 45.964C9.4021 45.027 10.6739 44.5 12 44.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 49.5H31" stroke="#FFB800" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-nakladace': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-nakladace">
  <path d="M7.5 30H12.5V15H28.5L34.5 31H39.5V40H7.5V30Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17.5 19H25.5L29.5 29H17.5V19Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32.5 31L36.5 27L47.5 35V41H41.5L32.5 31Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46.5 31L52.5 29L53.5 38H56.5V44H45.5L46.5 31Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.5 49C19.918 49 23.5 45.418 23.5 41C23.5 36.582 19.918 33 15.5 33C11.082 33 7.5 36.582 7.5 41C7.5 45.418 11.082 49 15.5 49Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.5 44C17.157 44 18.5 42.657 18.5 41C18.5 39.343 17.157 38 15.5 38C13.843 38 12.5 39.343 12.5 41C12.5 42.657 13.843 44 15.5 44Z" fill="#FFB800"/>
  <path d="M37.5 49C41.918 49 45.5 45.418 45.5 41C45.5 36.582 41.918 33 37.5 33C33.082 33 29.5 36.582 29.5 41C29.5 45.418 33.082 49 37.5 49Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M37.5 44C39.157 44 40.5 42.657 40.5 41C40.5 39.343 39.157 38 37.5 38C35.843 38 34.5 39.343 34.5 41C34.5 42.657 35.843 44 37.5 44Z" fill="#FFB800"/>
  </svg>`,

  'sub-buldozery': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-buldozery">
  <path d="M8.75 35.5V15.5H25.75L31.75 28.5H40.75V38.5H8.75V35.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.75 19.5H22.75L26.75 28.5H13.75V19.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M6.75 31.5H38.75V39.5H6.75V31.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M11.75 37.5H35.75C37.209 37.5 38.608 38.079 39.639 39.111C40.671 40.142 41.25 41.541 41.25 43C41.25 44.459 40.671 45.858 39.639 46.889C38.608 47.921 37.209 48.5 35.75 48.5H11.75C10.291 48.5 8.892 47.921 7.861 46.889C6.829 45.858 6.25 44.459 6.25 43C6.25 41.541 6.829 40.142 7.861 39.111C8.892 38.079 10.291 37.5 11.75 37.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.75 43H33.75" stroke="#FFB800" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39.75 36.5H50.75V42.5H39.75V36.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M47.75 24.5H52.75L53.75 38.5L57.75 46.5H45.75L47.75 24.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-zeriavy-plosiny': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-zeriavy-plosiny">
  <path d="M15 38L40 8L46 13L23 42L15 38Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M45 14H53V25" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M53 25V29C53 34 47 34 47 30" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 38H32V26H46L53 39H57V47H7V38Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M37 30H44L49 39H37V30Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 56C20.418 56 24 52.418 24 48C24 43.582 20.418 40 16 40C11.582 40 8 43.582 8 48C8 52.418 11.582 56 16 56Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 51C17.657 51 19 49.657 19 48C19 46.343 17.657 45 16 45C14.343 45 13 46.343 13 48C13 49.657 14.343 51 16 51Z" fill="#FFB800"/>
  <path d="M48 56C52.418 56 56 52.418 56 48C56 43.582 52.418 40 48 40C43.582 40 40 43.582 40 48C40 52.418 43.582 56 48 56Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 51C49.657 51 51 49.657 51 48C51 46.343 49.657 45 48 45C46.343 45 45 46.343 45 48C45 49.657 46.343 51 48 51Z" fill="#FFB800"/>
  </svg>`,

  'sub-miesacky-beton': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-miesacky-beton">
  <path d="M15 34L34 32L38 43H12L15 34Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12.928 17.841C2.879 22.315 12.234 43.327 22.283 38.853L35.072 33.159C45.121 28.685 35.766 7.673 25.717 12.147L12.928 17.841Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16.582 16.214C13.541 24.136 18.015 34.185 25.937 37.226L32.332 34.379C24.41 31.338 19.936 21.289 22.977 13.367L16.582 16.214Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39 26H49C51 26 52.333 27.333 53 30L57 39V47H38V29C38 27 38.333 26 39 26Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M43 27H49C50.333 27 51.333 28 52 30L55 37H43V27Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 40H39V43H57V48H7V40Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 55C19.866 55 23 51.866 23 48C23 44.134 19.866 41 16 41C12.134 41 9 44.134 9 48C9 51.866 12.134 55 16 55Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 50.75C17.519 50.75 18.75 49.519 18.75 48C18.75 46.481 17.519 45.25 16 45.25C14.481 45.25 13.25 46.481 13.25 48C13.25 49.519 14.481 50.75 16 50.75Z" fill="#FFB800"/>
  <path d="M48 55C51.866 55 55 51.866 55 48C55 44.134 51.866 41 48 41C44.134 41 41 44.134 41 48C41 51.866 44.134 55 48 55Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 50.75C49.519 50.75 50.75 49.519 50.75 48C50.75 46.481 49.519 45.25 48 45.25C46.481 45.25 45.25 46.481 45.25 48C45.25 49.519 46.481 50.75 48 50.75Z" fill="#FFB800"/>
  </svg>`,

  'sub-valce-cestari': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-valce-cestari">
  <path d="M8 31H16V15H32V31H44L50 39H8V31Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21 19H28V30H21V19Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 15H34Z" fill="#FFB800"/>
  <path d="M13 15H34" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 49C20.418 49 24 45.418 24 41C24 36.582 20.418 33 16 33C11.582 33 8 36.582 8 41C8 45.418 11.582 49 16 49Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 44C17.657 44 19 42.657 19 41C19 39.343 17.657 38 16 38C14.343 38 13 39.343 13 41C13 42.657 14.343 44 16 44Z" fill="#FFB800"/>
  <path d="M46 49C51.523 49 56 44.523 56 39C56 33.477 51.523 29 46 29C40.477 29 36 33.477 36 39C36 44.523 40.477 49 46 49Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36 31H49V39H44V36H36V31Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-specialne-stroje': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-specialne-stroje">
  <path d="M21.5 37L42.5 15L47.5 19L29.5 42L21.5 37Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M37.5 20L48.5 9L52.5 13L42.5 25L37.5 20Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M51.5 13V28H57.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M6.5 37H11.5V23H26.5L32.5 37H40.5L44.5 46H6.5V37Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16.5 27H23.5L27.5 36H16.5V27Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14.5 55C18.918 55 22.5 51.418 22.5 47C22.5 42.582 18.918 39 14.5 39C10.082 39 6.5 42.582 6.5 47C6.5 51.418 10.082 55 14.5 55Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14.5 50C16.157 50 17.5 48.657 17.5 47C17.5 45.343 16.157 44 14.5 44C12.843 44 11.5 45.343 11.5 47C11.5 48.657 12.843 50 14.5 50Z" fill="#FFB800"/>
  <path d="M38.5 55C42.918 55 46.5 51.418 46.5 47C46.5 42.582 42.918 39 38.5 39C34.082 39 30.5 42.582 30.5 47C30.5 51.418 34.082 55 38.5 55Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M38.5 50C40.157 50 41.5 48.657 41.5 47C41.5 45.343 40.157 44 38.5 44C36.843 44 35.5 45.343 35.5 47C35.5 48.657 36.843 50 38.5 50Z" fill="#FFB800"/>
  </svg>`,

  'sub-sklapace': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-sklapace">
  <path d="M7.5 18.5L33.5 9.5L39.5 28.5L17.5 36.5L7.5 18.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16.5 19.5L20.5 29.5M26.5 16.5L30.5 26.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M10.5 38.5H36.5V24.5H48.5L56.5 35.5V47.5H10.5V38.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M41.5 28.5H46.5L51.5 36.5H41.5V28.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M20.5 54.5C24.366 54.5 27.5 51.366 27.5 47.5C27.5 43.634 24.366 40.5 20.5 40.5C16.634 40.5 13.5 43.634 13.5 47.5C13.5 51.366 16.634 54.5 20.5 54.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46.5 54.5C50.366 54.5 53.5 51.366 53.5 47.5C53.5 43.634 50.366 40.5 46.5 40.5C42.634 40.5 39.5 43.634 39.5 47.5C39.5 51.366 42.634 54.5 46.5 54.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-kamiony-valniky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-kamiony-valniky">
  <path d="M7 27.25H38V35.25H7V27.25Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 35.25H50V40.25H32V35.25Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39 35.25V16.25H49L57 28.25V39.25H39V35.25Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M43 20.25H47L53 29.25H43V20.25Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 47.75C17.59 47.75 20.5 44.84 20.5 41.25C20.5 37.66 17.59 34.75 14 34.75C10.41 34.75 7.5 37.66 7.5 41.25C7.5 44.84 10.41 47.75 14 47.75Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 47.75C32.59 47.75 35.5 44.84 35.5 41.25C35.5 37.66 32.59 34.75 29 34.75C25.41 34.75 22.5 37.66 22.5 41.25C22.5 44.84 25.41 47.75 29 47.75Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M50 47.75C53.59 47.75 56.5 44.84 56.5 41.25C56.5 37.66 53.59 34.75 50 34.75C46.41 34.75 43.5 37.66 43.5 41.25C43.5 44.84 46.41 47.75 50 47.75Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-cisterny': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-cisterny">
  <path d="M30 14H18C11.925 14 7 18.925 7 25V27C7 33.075 11.925 38 18 38H30C36.075 38 41 33.075 41 27V25C41 18.925 36.075 14 30 14Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 15V37" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 37H41V20H51L57 31V43H7V37Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M45 24H49L53 32H45V24Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 50C20.866 50 24 46.866 24 43C24 39.134 20.866 36 17 36C13.134 36 10 39.134 10 43C10 46.866 13.134 50 17 50Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 50C51.866 50 55 46.866 55 43C55 39.134 51.866 36 48 36C44.134 36 41 39.134 41 43C41 46.866 44.134 50 48 50Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-odtahovky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-odtahovky">
  <path d="M7 33.5H39V20.5H49L57 31.5V42.5H7V33.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M43 24.5H47L53 32.5H43V24.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 22.5H12L16 14.5H26L31 22.5H35V29.5H8V22.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 18.5H24L27 22.5H15L17 18.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 33C15.933 33 17.5 31.433 17.5 29.5C17.5 27.567 15.933 26 14 26C12.067 26 10.5 27.567 10.5 29.5C10.5 31.433 12.067 33 14 33Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 33C30.933 33 32.5 31.433 32.5 29.5C32.5 27.567 30.933 26 29 26C27.067 26 25.5 27.567 25.5 29.5C25.5 31.433 27.067 33 29 33Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 49.5C20.866 49.5 24 46.366 24 42.5C24 38.634 20.866 35.5 17 35.5C13.134 35.5 10 38.634 10 42.5C10 46.366 13.134 49.5 17 49.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 49.5C51.866 49.5 55 46.366 55 42.5C55 38.634 51.866 35.5 48 35.5C44.134 35.5 41 38.634 41 42.5C41 46.366 44.134 49.5 48 49.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-voziky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-voziky">
  <path d="M14 15.5H32V35.5H14V15.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M10 15.5V11.5H35V15.5H10Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 32.5H21V37.5H35V45.5H7V32.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36 18.5H41V38.5H57V43.5H36V18.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M56 24.5H46C45.448 24.5 45 24.948 45 25.5V37.5C45 38.052 45.448 38.5 46 38.5H56C56.552 38.5 57 38.052 57 37.5V25.5C57 24.948 56.552 24.5 56 24.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M51 25.5V29.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 51.5C17.314 51.5 20 48.814 20 45.5C20 42.186 17.314 39.5 14 39.5C10.686 39.5 8 42.186 8 45.5C8 48.814 10.686 51.5 14 51.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M31 52.5C34.866 52.5 38 49.366 38 45.5C38 41.634 34.866 38.5 31 38.5C27.134 38.5 24 41.634 24 45.5C24 49.366 27.134 52.5 31 52.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-traktory': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-traktory">
  <path d="M15 11H33V30H49C51.6667 30 53 31.667 53 35V43H15V11Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 15H29V28H19V15Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M45 29V21" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12 11H35Z" fill="#2ECC71"/>
  <path d="M12 11H35" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 33C13.6667 27 21 26.667 29 32L31 38H53" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 53C25.0751 53 30 48.075 30 42C30 35.925 25.0751 31 19 31C12.9249 31 8 35.925 8 42C8 48.075 12.9249 53 19 53Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 46C21.2091 46 23 44.209 23 42C23 39.791 21.2091 38 19 38C16.7909 38 15 39.791 15 42C15 44.209 16.7909 46 19 46Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M49 53C53.4183 53 57 49.418 57 45C57 40.582 53.4183 37 49 37C44.5817 37 41 40.582 41 45C41 49.418 44.5817 53 49 53Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M49 48C50.6569 48 52 46.657 52 45C52 43.343 50.6569 42 49 42C47.3431 42 46 43.343 46 45C46 46.657 47.3431 48 49 48Z" fill="#FFB800"/>
  </svg>`,

  'sub-kombajny': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-kombajny">
  <path d="M7.25 18.5H27.25V12.5H43.25L47.25 31.5V41.5H10.25L7.25 18.5Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M31.25 16.5H40.25L43.25 28.5H31.25V16.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M6.75 18.5H26.25V27.5H9.25L6.75 18.5Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M26.25 11.5H44.25Z" fill="#2ECC71"/>
  <path d="M26.25 11.5H44.25" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M44.25 35.5L52.25 30.5V38.5H57.25V46.5H42.25L44.25 35.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M57.25 38.5V33.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18.25 52.5C23.773 52.5 28.25 48.023 28.25 42.5C28.25 36.977 23.773 32.5 18.25 32.5C12.727 32.5 8.25 36.977 8.25 42.5C8.25 48.023 12.727 52.5 18.25 52.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18.25 46C20.183 46 21.75 44.433 21.75 42.5C21.75 40.567 20.183 39 18.25 39C16.317 39 14.75 40.567 14.75 42.5C14.75 44.433 16.317 46 18.25 46Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M40.25 52C43.84 52 46.75 49.09 46.75 45.5C46.75 41.91 43.84 39 40.25 39C36.66 39 33.75 41.91 33.75 45.5C33.75 49.09 36.66 52 40.25 52Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M40.25 48C41.631 48 42.75 46.881 42.75 45.5C42.75 44.119 41.631 43 40.25 43C38.869 43 37.75 44.119 37.75 45.5C37.75 46.881 38.869 48 40.25 48Z" fill="#FFB800"/>
  </svg>`,

  'sub-lesne-stroje': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-lesne-stroje">
  <path d="M9 34.5V18.5H25V34.5H51V44.5H9V34.5Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 22.5H21V33.5H13V22.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 18.5H27Z" fill="#2ECC71"/>
  <path d="M7 18.5H27" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M23 35.5V12.5C23 10.5 24.333 9.5 27 9.5H42L50 18.5L45 22.5L39 15.5H30V35.5H23Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M34 24.5H53C55.667 24.5 57 25.833 57 28.5C57 31.167 55.667 32.5 53 32.5H34C31.333 32.5 30 31.167 30 28.5C30 25.833 31.333 24.5 34 24.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M34 32.5H53C55.667 32.5 57 33.833 57 36.5C57 39.167 55.667 40.5 53 40.5H34C31.333 40.5 30 39.167 30 36.5C30 33.833 31.333 32.5 34 32.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M52 26.5V29.5M52 34.5V37.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M44 36.5L40 33.5V24.5L47 21.5L56 23.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 54.5C20.971 54.5 25 50.471 25 45.5C25 40.529 20.971 36.5 16 36.5C11.029 36.5 7 40.529 7 45.5C7 50.471 11.029 54.5 16 54.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 48.5C17.657 48.5 19 47.157 19 45.5C19 43.843 17.657 42.5 16 42.5C14.343 42.5 13 43.843 13 45.5C13 47.157 14.343 48.5 16 48.5Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 54.5C51.866 54.5 55 51.366 55 47.5C55 43.634 51.866 40.5 48 40.5C44.134 40.5 41 43.634 41 47.5C41 51.366 44.134 54.5 48 54.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M48 50C49.381 50 50.5 48.881 50.5 47.5C50.5 46.119 49.381 45 48 45C46.619 45 45.5 46.119 45.5 47.5C45.5 48.881 46.619 50 48 50Z" fill="#2ECC71"/>
  </svg>`,

  'sub-kosacky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-kosacky">
  <path d="M14.75 12.75H20.75L22.75 23.75H31.75V29.75H18.75L14.75 12.75Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24.75 29.75V34.75M35.75 30.75L39.75 20.75M35.75 18.75L43.75 21.75" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8.75 29.75H21.75L26.75 35.75H35.75V27.75H48.75C51.417 27.75 53.083 29.417 53.75 32.75L55.75 41.75H10.75L8.75 29.75Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21.75 41.75H46.75V48.75H19.75C17.75 48.75 16.75 47.75 16.75 45.75C16.75 43.083 18.417 41.75 21.75 41.75Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.75 50.75C20.721 50.75 24.75 46.721 24.75 41.75C24.75 36.779 20.721 32.75 15.75 32.75C10.779 32.75 6.75 36.779 6.75 41.75C6.75 46.721 10.779 50.75 15.75 50.75Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.75 44.75C17.407 44.75 18.75 43.407 18.75 41.75C18.75 40.093 17.407 38.75 15.75 38.75C14.093 38.75 12.75 40.093 12.75 41.75C12.75 43.407 14.093 44.75 15.75 44.75Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M50.75 51.25C54.34 51.25 57.25 48.34 57.25 44.75C57.25 41.16 54.34 38.25 50.75 38.25C47.16 38.25 44.25 41.16 44.25 44.75C44.25 48.34 47.16 51.25 50.75 51.25Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M50.75 47.25C52.131 47.25 53.25 46.131 53.25 44.75C53.25 43.369 52.131 42.25 50.75 42.25C49.369 42.25 48.25 43.369 48.25 44.75C48.25 46.131 49.369 47.25 50.75 47.25Z" fill="#FFB800"/>
  </svg>`,

  'sub-smetiari': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-smetiari">
  <path d="M13 12H35V39H12L7 31V19L13 12Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 19H15V29L20 35H10L7 31V19Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21 18H29M21 24H29" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M35 20H47L56 31V41H35V20Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M41 24H46L51 31H41V24Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 38H57V44H13V38Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M41 36H44" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21 52C24.866 52 28 48.866 28 45C28 41.134 24.866 38 21 38C17.134 38 14 41.134 14 45C14 48.866 17.134 52 21 52Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21 47.5C22.3807 47.5 23.5 46.381 23.5 45C23.5 43.619 22.3807 42.5 21 42.5C19.6193 42.5 18.5 43.619 18.5 45C18.5 46.381 19.6193 47.5 21 47.5Z" fill="#2ECC71"/>
  <path d="M47 52C50.866 52 54 48.866 54 45C54 41.134 50.866 38 47 38C43.134 38 40 41.134 40 45C40 48.866 43.134 52 47 52Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M47 47.5C48.3807 47.5 49.5 46.381 49.5 45C49.5 43.619 48.3807 42.5 47 42.5C45.6193 42.5 44.5 43.619 44.5 45C44.5 46.381 45.6193 47.5 47 47.5Z" fill="#FF5500"/>
  </svg>`,

  'sub-zametacie': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-zametacie">
  <path d="M7.5 19.25C7.5 16.583 8.833 15.25 11.5 15.25H28.5V36.25H7.5V19.25Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M28.5 11.25H43.5L52.5 25.25V36.25H28.5V11.25Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M34.5 16.25H40.5L46.5 26.25H34.5V16.25Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.5 22.25H21.5M13.5 28.25H21.5M34.5 31.25H37.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7.5 35.25H56.5V41.25H7.5V35.25Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24.5 39.25V44.25M45.5 39.25V44.25" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.5 47.25C16.814 47.25 19.5 44.564 19.5 41.25C19.5 37.936 16.814 35.25 13.5 35.25C10.186 35.25 7.5 37.936 7.5 41.25C7.5 44.564 10.186 47.25 13.5 47.25Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.5 43.25C14.605 43.25 15.5 42.355 15.5 41.25C15.5 40.145 14.605 39.25 13.5 39.25C12.395 39.25 11.5 40.145 11.5 41.25C11.5 42.355 12.395 43.25 13.5 43.25Z" fill="#FF5500"/>
  <path d="M25.5 52.75C29.09 52.75 32 49.84 32 46.25C32 42.66 29.09 39.75 25.5 39.75C21.91 39.75 19 42.66 19 46.25C19 49.84 21.91 52.75 25.5 52.75Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46.5 52.75C50.09 52.75 53 49.84 53 46.25C53 42.66 50.09 39.75 46.5 39.75C42.91 39.75 40 42.66 40 46.25C40 49.84 42.91 52.75 46.5 52.75Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M25.5 44.25V48.25M23.5 46.25H27.5M46.5 44.25V48.25M44.5 46.25H48.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-snezne-pluhy': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-snezne-pluhy">
  <path d="M6.5 23H22.5V38H6.5V23Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M22.5 13H35.5L42.5 25V39H22.5V13Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27.5 18H32.5L37.5 26H27.5V18Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M6.5 36H42.5V42H6.5V36Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27.5 32H30.5M40.5 39L49.5 43" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14.5 50.5C18.09 50.5 21 47.59 21 44C21 40.41 18.09 37.5 14.5 37.5C10.91 37.5 8 40.41 8 44C8 47.59 10.91 50.5 14.5 50.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14.5 46.3C15.77 46.3 16.8 45.27 16.8 44C16.8 42.73 15.77 41.7 14.5 41.7C13.23 41.7 12.2 42.73 12.2 44C12.2 45.27 13.23 46.3 14.5 46.3Z" fill="#FF5500"/>
  <path d="M34.5 50.5C38.09 50.5 41 47.59 41 44C41 40.41 38.09 37.5 34.5 37.5C30.91 37.5 28 40.41 28 44C28 47.59 30.91 50.5 34.5 50.5Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M34.5 46.3C35.77 46.3 36.8 45.27 36.8 44C36.8 42.73 35.77 41.7 34.5 41.7C33.23 41.7 32.2 42.73 32.2 44C32.2 45.27 33.23 46.3 34.5 46.3Z" fill="#FF5500"/>
  <path d="M48.5 51C47.833 47 48.833 44.667 51.5 44C51.5 40.667 52.833 39.667 55.5 41L57.5 51H48.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M44.5 28L50.5 26C47.833 34.667 48.833 42.333 53.5 49L44.5 51C40.5 43 40.5 35.333 44.5 28Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'sub-ratraky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="sub-ratraky">
  <path d="M7 28H21V23H42L48 34V41H7V28Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 13H35L42 28H18L19 13Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 12H36V17H17V12Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 18V27M12 33H18M43 37L53 43" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 37H40C44.667 37 47 39.333 47 44C47 48.667 44.667 51 40 51H14C9.333 51 7 48.667 7 44C7 39.333 9.333 37 14 37Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15 41H39C41 41 42 42 42 44C42 46 41 47 39 47H15C13 47 12 46 12 44C12 42 13 41 15 41Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M22 42V46M32 42V46" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M51 27L57 25V50L48 52C50.667 44.667 51.667 36.333 51 27Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-all': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-all">
  <path d="M9 8H26C27.3333 8 28 9 28 11V27H8V11C8 9 8.3333 8 9 8Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M37 8H54C55.3333 8 56 9 56 11V27H36V11C36 9 36.3333 8 37 8Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 36H28V53C28 55 27 56 25 56H11C9 56 8 55 8 53V36Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36 36H56V53C56 55 55 56 53 56H39C37 56 36 55 36 53V36Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 15H21M42 15H49M14 43H21M42 43H49" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-hardhat': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-hardhat">
  <path d="M11 44.5V34.5C11 22.5 19 14.5 32 14.5C45 14.5 53 22.5 53 34.5V44.5H11Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27 39.5V12.5C30.333 9.833 33.667 9.833 37 12.5V39.5H27Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 30.5V39.5M46 30.5V39.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M9 43.5H55C56.333 43.5 57 44.5 57 46.5V50.5C57 52.5 56 53.5 54 53.5H10C8 53.5 7 52.5 7 50.5V46.5C7 44.5 7.667 43.5 9 43.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-camera': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-camera">
  <path d="M10 19.5H19L23 11.5H38L42 19.5H54C56 19.5 57 20.833 57 23.5V48.5C57 51.167 55.667 52.5 53 52.5H11C8.333 52.5 7 51.167 7 48.5V23.5C7 20.833 8 19.5 10 19.5Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 47.5C38.627 47.5 44 42.127 44 35.5C44 28.873 38.627 23.5 32 23.5C25.373 23.5 20 28.873 20 35.5C20 42.127 25.373 47.5 32 47.5Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27 33.5C27.667 30.833 29.333 29.5 32 29.5" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46 24.5H51V29.5H46V24.5Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-photo-library': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-photo-library">
  <path d="M8.3 14.6L46.3 7.6C48.3 6.933 49.633 7.933 50.3 10.6L56.3 43.6C56.967 45.6 55.967 46.933 53.3 47.6L15.3 54.6C13.3 55.267 11.967 54.267 11.3 51.6L6.8 18.6C6.467 16.6 6.967 15.267 8.3 14.6Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17.3 16.6H53.3C55.967 16.6 57.3 17.933 57.3 20.6V52.6C57.3 55.267 55.967 56.6 53.3 56.6H17.3C14.633 56.6 13.3 55.267 13.3 52.6V20.6C13.3 17.933 14.633 16.6 17.3 16.6Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M20.3 42.6L30.3 27.6L38.3 36.6L44.3 31.6L50.3 42.6V46.6H20.3V42.6Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46.3 27.6C47.957 27.6 49.3 26.257 49.3 24.6C49.3 22.943 47.957 21.6 46.3 21.6C44.643 21.6 43.3 22.943 43.3 24.6C43.3 26.257 44.643 27.6 46.3 27.6Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-horn-sound': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-horn-sound">
  <path d="M16.5 31V25H26.5L39.5 14V40L26.5 30H22.5V37H16.5V31Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19.5 32C11.5 32 6.5 36 6.5 42C6.5 48 11.5 52 19.5 52C27.5 52 31.5 48 31.5 42C31.5 36 27.5 32 19.5 32Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36.5 14C36.5 12.667 37.5 12 39.5 12H41.5V42H39.5C37.5 42 36.5 41.333 36.5 40V14Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M47.5 20C50.833 24.667 50.833 29.333 47.5 34M53.5 14C58.833 22.667 58.833 31.333 53.5 40" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M47.5 20C50.833 24.667 50.833 29.333 47.5 34M53.5 14C58.833 22.667 58.833 31.333 53.5 40" stroke="#00D8F1" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-tts-read': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-tts-read">
  <path d="M7 27C15.667 25 24 26.667 32 32C40 26.667 48.333 25 57 27V54C48.333 52 40 53 32 57C24 53 15.667 52 7 54V27Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 33V56M14 37C18 37 21.667 38 25 40M39 40C42.333 38 46 37 50 37" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M25 7H49C53 7 55 9 55 13V22C55 26 53 28 49 28H37L28 34V28H25C21 28 19 26 19 22V13C19 9 21 7 25 7Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27 17H46" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-map-pin': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-map-pin">
  <path d="M32 57C25 49 12 36 12 26C12 14 20 7 32 7C44 7 52 14 52 26C52 36 39 49 32 57Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 36C37.523 36 42 31.523 42 26C42 20.477 37.523 16 32 16C26.477 16 22 20.477 22 26C22 31.523 26.477 36 32 36Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-retry-blurry': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-retry-blurry">
  <path d="M11 27.315H19L23 20.315H35L39 27.315H45C47 27.315 48 28.648 48 31.315V52.315C48 54.982 46.6667 56.315 44 56.315H11C8.3333 56.315 7 54.982 7 52.315V31.315C7 28.648 8.3333 27.315 11 27.315Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M27 50.315C31.9706 50.315 36 46.286 36 41.315C36 36.344 31.9706 32.315 27 32.315C22.0294 32.315 18 36.344 18 41.315C18 46.286 22.0294 50.315 27 50.315Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 15.315C23 5.315 40 5.315 49 14.315L54 10.315L57 28.315L39 25.315L44 20.315C38 14.315 29 14.315 23 20.315L16 15.315Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-not-machine': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-not-machine">
  <path d="M8 25H32V39H36V27H47L56 38V48H8V25Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M41 32H45L51 39H41V32Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 56C21.866 56 25 52.866 25 49C25 45.134 21.866 42 18 42C14.134 42 11 45.134 11 49C11 52.866 14.134 56 18 56Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46 56C49.866 56 53 52.866 53 49C53 45.134 49.866 42 46 42C42.134 42 39 45.134 39 49C39 52.866 42.134 56 46 56Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M11 13L17 8L55 50L49 56L11 13Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-confirm-yes': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-confirm-yes">
  <path d="M7 30.5L16 22.5L27 34.5L47 10.5L57 19.5L28 53.5L7 30.5Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-back': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-back">
  <path d="M7.5 32L30.5 10V23H56.5V41H30.5V54L7.5 32Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-theme-toggle': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-theme-toggle">
  <path d="M29 8V12M13 15L16 18M7 32H11M13 49L16 46M29 56V52" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 8V12M13 15L16 18M7 32H11M13 49L16 46M29 56V52" stroke="#FFB800" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 16C22 16 15 23 15 32C15 41 22 48 32 48V16Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M32 10C39 9 43 11 47 14C38 19 37 31 44 37C48 41 53 41 57 40C53 51 43 56 32 54V10Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-settings': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-settings">
  <path d="M25.5 7H37.5L39.5 15L44.5 18L52.5 16L57.5 26L51.5 32V37L56.5 43L49.5 53L41.5 50L37.5 52L35.5 57H24.5L22.5 50L17.5 47L10.5 49L6.5 39L12.5 34V29L6.5 23L13.5 13L21.5 16L25.5 14V7Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M31.5 43C37.575 43 42.5 38.075 42.5 32C42.5 25.925 37.575 21 31.5 21C25.425 21 20.5 25.925 20.5 32C20.5 38.075 25.425 43 31.5 43Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  'ui-trash': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="ui-trash">
  <path d="M14 22H50L47 52C47 55.333 45.333 57 42 57H22C18.667 57 17 55.333 17 52L14 22Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 16V10C24 8 25 7 27 7H37C39 7 40 8 40 10V16H24Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M12 15H52C54 15 55 16 55 18V23H9V18C9 16 10 15 12 15Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 32H28V47H24V32ZM36 32H40V47H36V32Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  'group-hracky': `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" data-icon="group-hracky">
  <path d="M12 19H24V31H12V19Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M24 14H36V31H24V14Z" fill="#2ECC71" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 11L24 19H12L18 11Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M9 28H39V44H9V28Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39 22H49C51.5 22 53 23.5 54 26L57 34V44H39V22Z" fill="#FF5500" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M43 26H49.5L52.5 34H43V26Z" fill="#00D8F1" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M7 42H57V46H7V42Z" fill="#FFB800" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 54C23.4183 54 27 50.4183 27 46C27 41.5817 23.4183 38 19 38C14.5817 38 11 41.5817 11 46C11 50.4183 14.5817 54 19 54Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 49C20.6569 49 22 47.6569 22 46C22 44.3431 20.6569 43 19 43C17.3431 43 16 44.3431 16 46C16 47.6569 17.3431 49 19 49Z" fill="#FFB800"/>
  <path d="M46 54C50.4183 54 54 50.4183 54 46C54 41.5817 50.4183 38 46 38C41.5817 38 38 41.5817 38 46C38 50.4183 41.5817 54 46 54Z" fill="#272A2F" stroke="#14171C" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46 49C47.6569 49 49 47.6569 49 46C49 44.3431 47.6569 43 46 43C44.3431 43 43 44.3431 43 46C43 47.6569 44.3431 49 46 49Z" fill="#FFB800"/>
  </svg>`,
};

export const ICONS = {
  ...FIGMA_ICONS,

  // Aliasy pre systémové a herné UI prvky
  all: FIGMA_ICONS['ui-all'],
  hardhat: FIGMA_ICONS['ui-hardhat'],
  camera: FIGMA_ICONS['ui-camera'],
  photoLibrary: FIGMA_ICONS['ui-photo-library'],
  hornSound: FIGMA_ICONS['ui-horn-sound'],
  ttsRead: FIGMA_ICONS['ui-tts-read'],
  pin: FIGMA_ICONS['ui-map-pin'],
  retryBlurry: FIGMA_ICONS['ui-retry-blurry'],
  notMachine: FIGMA_ICONS['ui-not-machine'],
  confirmYes: FIGMA_ICONS['ui-confirm-yes'],
  back: FIGMA_ICONS['ui-back'],
  themeToggle: FIGMA_ICONS['ui-theme-toggle'],
  settings: FIGMA_ICONS['ui-settings'],
  trash: FIGMA_ICONS['ui-trash'],

  // Doplnkové ikony pre prihlásenie a zobrazenie API kľúča v rodičovských nastaveniach
  eye: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0112 19c-6.4 0-10-7-10-7a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c6.4 0 10 7 10 7a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  user: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z"/></svg>`,
  google: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.05l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.46 0-.72-.06-1.41-.19-2.05H12z"/><path fill="#4285F4" d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A9.996 9.996 0 0012 22z"/><path fill="#FBBC05" d="M6.3 13.75A5.99 5.99 0 016 12c0-.61.11-1.2.3-1.75V7.61H2.89A9.996 9.996 0 002 12c0 1.61.39 3.14 1.08 4.39l3.22-2.64z"/><path fill="#34A853" d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.75 2 12 2A9.996 9.996 0 002.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"/></svg>`,
};

export function renderIcon(name, extraClass = '') {
  const svg = FIGMA_ICONS[name] || ICONS[name] || FIGMA_ICONS['sub-specialne-stroje'];
  if (!extraClass) return svg;
  return `<span class="figma-icon-wrap ${extraClass}" aria-hidden="true">${svg}</span>`;
}

export function getGroupVisual(groupId) {
  if (groupId === 'hracky') {
    return {
      id: 'hracky',
      label: 'Hračky',
      iconName: 'group-hracky',
      iconHtml: FIGMA_ICONS['group-hracky'],
      bg: '#8B5CF6',
      ledge: '#5B21B6',
      text: '#FFFFFF',
    };
  }
  const group = getGroupById(groupId);
  if (!group) {
    return {
      id: 'stavba',
      label: 'Stavba',
      iconName: 'group-stavba',
      iconHtml: FIGMA_ICONS['group-stavba'],
      bg: '#FFB800',
      ledge: '#9E7200',
      text: '#1F1600',
    };
  }
  return {
    id: group.id,
    label: group.label,
    iconName: group.icon,
    iconHtml: FIGMA_ICONS[group.icon],
    bg: group.bg,
    ledge: group.ledge,
    text: group.text,
  };
}

export function getCategoryVisual(categoryName) {
  const sub = getSubcategoryMeta(categoryName);
  const iconHtml = FIGMA_ICONS[sub.icon] || FIGMA_ICONS['sub-specialne-stroje'];
  return {
    id: sub.name,
    label: sub.name,
    groupId: sub.groupId,
    groupLabel: sub.groupLabel,
    iconName: sub.icon,
    iconHtml,
    soundType: sub.soundType,
    bg: sub.bg,
    ledge: sub.ledge,
    text: sub.text,
    isEmoji: false,
  };
}

export function iconForCategory(categoryName) {
  return getCategoryVisual(categoryName).iconHtml;
}
