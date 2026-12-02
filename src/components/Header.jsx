import React from 'react';
import SvgIcon from './SvgIcon.jsx';
import {
  sanitizeNickname,
  getTopCategoryRankTitle,
} from '../utils/garageHelpers.js';

function GoldenTrophyIcon({ count }) {
  const displayCount = count > 99 ? '99+' : String(count ?? 0);
  const fontSize = displayCount.length >= 3 ? '9.5' : displayCount.length === 2 ? '11.5' : '13';

  return (
    <svg
      viewBox="0 0 36 36"
      className="w-[30px] h-[30px] drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="trophyGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="48%" stopColor="#FFB800" />
          <stop offset="100%" stopColor="#C87500" />
        </linearGradient>
      </defs>
      {/* Left & right handles */}
      <path
        d="M9.5 8.5H6.2c-.7 0-1.2.6-1.1 1.3.5 3.6 2.4 6.2 5.9 7"
        fill="none"
        stroke="#3D2210"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M9.5 8.5H6.2c-.7 0-1.2.6-1.1 1.3.5 3.6 2.4 6.2 5.9 7"
        fill="none"
        stroke="#FFD23F"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M26.5 8.5h3.3c.7 0 1.2.6 1.1 1.3-.5 3.6-2.4 6.2-5.9 7"
        fill="none"
        stroke="#3D2210"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M26.5 8.5h3.3c.7 0 1.2.6 1.1 1.3-.5 3.6-2.4 6.2-5.9 7"
        fill="none"
        stroke="#FFD23F"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Cup body */}
      <path
        d="M10 6.5h16v6.8c0 4.8-3.6 8.4-8 8.4s-8-3.6-8-8.4V6.5Z"
        fill="url(#trophyGold)"
        stroke="#3D2210"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Stem & base */}
      <rect
        x="15.5"
        y="21.5"
        width="5"
        height="4.8"
        fill="#E09100"
        stroke="#3D2210"
        strokeWidth="1.8"
      />
      <rect
        x="11"
        y="26"
        width="14"
        height="4.2"
        rx="1.8"
        fill="#B45309"
        stroke="#3D2210"
        strokeWidth="1.8"
      />
      {/* Count inside cup */}
      <text
        x="18"
        y="17.2"
        textAnchor="middle"
        fill="#3D2210"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
      >
        {displayCount}
      </text>
    </svg>
  );
}

export default function Header({
  theme,
  user,
  userNickname,
  machines,
  onGoHome,
  onOpenCamera,
  onToggleTheme,
  onOpenSettings,
}) {
  const nickname = sanitizeNickname(userNickname);
  const rankTitle = getTopCategoryRankTitle(machines);
  const totalMachines = Array.isArray(machines) ? machines.length : 0;
  const userInitial = (
    (nickname || user?.displayName || user?.email || 'U')[0] || 'U'
  ).toUpperCase();

  return (
    <header className="relative px-3 pt-[calc(10px+env(safe-area-inset-top,0px))] pb-6 shrink-0 z-20">
      {/* Dekoratívne závesné lanká hornej drevenej tabule */}
      <span
        aria-hidden="true"
        className="absolute top-0 left-[14%] w-2 h-3.5 rounded-b-sm bg-gradient-to-b from-[#d6a265] to-[#8b5a2b] border-x border-[#3d2210]"
      />
      <span
        aria-hidden="true"
        className="absolute top-0 right-[14%] w-2 h-3.5 rounded-b-sm bg-gradient-to-b from-[#d6a265] to-[#8b5a2b] border-x border-[#3d2210]"
      />

      <div className="relative wood-header-board rounded-[22px] px-2.5 pt-2 pb-3 flex items-center justify-between gap-2">
        {/* Vľavo: prilba v tmavom kruhovom odznaku + názov / prezývka */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            id="btn-hardhat-home"
            type="button"
            onClick={onGoHome}
            title="Domov – hlavné kategórie"
            className="w-[42px] h-[42px] rounded-full bg-gradient-to-b from-[#494e59] via-[#2b2f38] to-[#17191f] border-2 border-[#14161b] shadow-[inset_0_2px_2px_rgba(255,255,255,0.28),0_3px_0_#14161b,0_5px_10px_rgba(0,0,0,0.35)] p-1.5 flex items-center justify-center shrink-0 cursor-pointer transition-transform active:translate-y-0.5"
          >
            <SvgIcon name="ui-hardhat" className="w-[28px] h-[28px]" />
          </button>

          {nickname ? (
            <div className="flex flex-col leading-[1.06] min-w-0">
              <span
                id="header-rank-title"
                className="text-[0.74rem] font-black tracking-[0.01em] text-[#a3e635] header-text-shadow truncate"
              >
                {rankTitle || 'Ahojček!'}
              </span>
              <h1
                id="header-user-name"
                title={nickname}
                className="m-0 text-[1.02rem] font-black tracking-[-0.02em] text-[#ffb84d] header-text-shadow truncate"
              >
                {nickname}
              </h1>
            </div>
          ) : (
            <div className="flex flex-col leading-[1.06] min-w-0">
              <span className="text-[0.76rem] font-black tracking-[0.01em] text-[#a3e635] header-text-shadow truncate">
                Ahojček!
              </span>
              <h1 className="m-0 text-[1.02rem] font-black tracking-[-0.02em] text-[#ffb84d] header-text-shadow truncate">
                Garáž strojov
              </h1>
            </div>
          )}
        </div>

        {/* Vpravo: 4 farebné 3D zaoblené štvorčeky */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            id="btn-header-camera"
            type="button"
            onClick={onOpenCamera}
            aria-label="Pridať stroj"
            title="Pridať nový stroj"
            className="w-[35px] h-[35px] rounded-[11px] bg-gradient-to-b from-[#ffe473] via-[#ffc629] to-[#e89f00] p-[4px] flex items-center justify-center cursor-pointer wood-header-btn"
          >
            <SvgIcon name="ui-camera" className="w-6 h-6" />
          </button>

          <button
            id="btn-header-theme"
            type="button"
            onClick={onToggleTheme}
            aria-label="Prepnúť tému"
            title={
              theme === 'dark'
                ? 'Prepnúť na hravú svetlú tému'
                : 'Prepnúť na tmavú industriálnu tému'
            }
            className="w-[35px] h-[35px] rounded-[11px] bg-gradient-to-b from-[#8ce0ff] via-[#38bdf8] to-[#0284c7] p-[4px] flex items-center justify-center cursor-pointer wood-header-btn"
          >
            <SvgIcon name="ui-theme-toggle" className="w-6 h-6" />
          </button>

          <button
            id="btn-account-quick"
            type="button"
            onClick={onOpenSettings}
            aria-label={
              user
                ? `Prihlásený účet ${nickname || user.email || user.displayName || ''}`
                : 'Prihlásiť sa cez Google účet'
            }
            title={
              user
                ? `Google účet: ${nickname || user.email || user.displayName || ''}`
                : 'Prihlásiť sa cez Google účet'
            }
            className="relative w-[35px] h-[35px] rounded-[11px] bg-gradient-to-b from-[#6ea8ff] via-[#3b82f6] to-[#1d4ed8] text-white p-0 flex items-center justify-center cursor-pointer wood-header-btn"
          >
            {user ? (
              <>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-[27px] h-[27px] rounded-[7px] object-cover"
                  />
                ) : (
                  <span className="text-[0.88rem] font-black text-white">
                    {userInitial}
                  </span>
                )}
                <span
                  className="absolute -bottom-1 -right-1 w-[11px] h-[11px] rounded-full bg-green-400 border-2 border-[#3d2210]"
                  aria-hidden="true"
                />
              </>
            ) : (
              <SvgIcon name="user" className="w-[18px] h-[18px]" />
            )}
          </button>

          <button
            id="btn-open-settings"
            type="button"
            onClick={onOpenSettings}
            aria-label="Rodičovské nastavenia"
            title="Rodičovské nastavenia a Gemini API"
            className="w-[35px] h-[35px] rounded-[11px] bg-gradient-to-b from-[#ff7a6b] via-[#f44336] to-[#c62828] p-[4px] flex items-center justify-center cursor-pointer wood-header-btn"
          >
            <SvgIcon name="ui-settings" className="w-6 h-6" />
          </button>
        </div>

        {/* Spodný stredový dreveno-bronzový medailón so zlatou trofejou */}
        <div
          id="header-trophy-medallion"
          title={`Počet strojov v garáži: ${totalMachines}`}
          aria-label={`Počet strojov v garáži: ${totalMachines}`}
          className="absolute left-1/2 -bottom-[28px] -translate-x-1/2 w-[46px] h-[46px] rounded-full wood-trophy-medallion flex items-center justify-center pointer-events-none select-none z-20"
        >
          <GoldenTrophyIcon count={totalMachines} />
        </div>
      </div>
    </header>
  );
}
