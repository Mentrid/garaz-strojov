import React from 'react';
import SvgIcon from './SvgIcon.jsx';
import {
  sanitizeNickname,
  getTopCategoryRankTitle,
} from '../utils/garageHelpers.js';

function MiniTrophyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-3.5 h-3.5 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M7 4h10v5a5 5 0 0 1-10 0V4Z"
        fill="#F59E0B"
        stroke="#B45309"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M7 6H4.8a.8.8 0 0 0-.8.9c.2 2.2 1.3 3.7 3 4.1M17 6h2.2a.8.8 0 0 1 .8.9c-.2 2.2-1.3 3.7-3 4.1"
        stroke="#D97706"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12 14v4m-3.5 2h7"
        stroke="#B45309"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.4-2h4.2l1.4 2h2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

function ThemeIcon({ theme }) {
  if (theme === 'dark') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="w-[18px] h-[18px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.2 14.4A8.2 8.2 0 1 1 9.6 3.8a6.5 6.5 0 0 0 10.6 10.6Z" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.3-3.1 4-4.7 7-4.7s5.7 1.6 7 4.7" />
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
  const isDark = theme === 'dark';

  return (
    <header className="relative px-3.5 pt-[calc(10px+env(safe-area-inset-top,0px))] pb-2.5 shrink-0 z-20">
      <div className="bento-header-bar hangar-header-bar glass-panel rounded-2xl px-2.5 py-2 flex items-center justify-between gap-2">
        {/* Vľavo: profil (avatar prilby, hodnosť, meno) + kompaktný odznak počtu strojov */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            id="btn-hardhat-home"
            type="button"
            onClick={onGoHome}
            title="Domov – hlavné kategórie"
            aria-label="Domov – hlavné kategórie"
            className="w-10 h-10 rounded-xl bento-medallion p-1.5 flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
          >
            <SvgIcon name="ui-hardhat" className="w-full h-full" />
          </button>

          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                id="header-rank-title"
                className={`font-hangar-heading text-[0.66rem] uppercase tracking-[0.06em] truncate ${
                  isDark ? 'text-[#F2B644]' : 'text-[#9A5B0B]'
                }`}
              >
                {nickname ? rankTitle || 'Ahojček!' : 'Ahojček!'}
              </span>

              <span
                id="header-trophy-medallion"
                title={`Počet strojov v garáži: ${totalMachines}`}
                aria-label={`Počet strojov v garáži: ${totalMachines}`}
                className={`telemetry-bar font-hangar-num inline-flex items-center gap-1 px-2 py-[1px] rounded-full text-[0.7rem] font-bold tabular-nums shrink-0 ${
                  isDark
                    ? 'border-[#F2B644]/40 text-[#F5C451]'
                    : 'border-[#C88A16]/35 text-[#8A5408]'
                }`}
              >
                <MiniTrophyIcon />
                <span>{totalMachines}</span>
              </span>
            </div>

            <h1
              id="header-user-name"
              title={nickname || 'Garáž strojov'}
              className="m-0 font-hangar-heading text-[1.04rem] font-bold tracking-[0.015em] leading-[1.15] truncate"
              style={{ color: 'var(--bento-ink)' }}
            >
              {nickname || 'Garáž strojov'}
            </h1>
          </div>
        </div>

        {/* Vpravo: kovové sklenené ikonové tlačidlá */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            id="btn-header-camera"
            type="button"
            onClick={onOpenCamera}
            aria-label="Pridať stroj"
            title="Pridať nový stroj"
            className="w-[34px] h-[34px] rounded-xl flex items-center justify-center cursor-pointer bento-header-btn"
          >
            <CameraIcon />
          </button>

          <button
            id="btn-header-theme"
            type="button"
            onClick={onToggleTheme}
            aria-label="Prepnúť tému"
            title={
              isDark
                ? 'Prepnúť na svetlý Technický výkres'
                : 'Prepnúť na tmavý Technický trezor'
            }
            className="w-[34px] h-[34px] rounded-xl flex items-center justify-center cursor-pointer bento-header-btn"
          >
            <ThemeIcon theme={theme} />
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
            className="relative w-[34px] h-[34px] rounded-xl flex items-center justify-center cursor-pointer bento-header-btn"
          >
            {user ? (
              <>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-[24px] h-[24px] rounded-lg object-cover"
                  />
                ) : (
                  <span className="font-hangar-heading text-[0.8rem] font-bold leading-none">
                    {userInitial}
                  </span>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 ${
                    isDark ? 'border-[#0E131A]' : 'border-[#F3F6FA]'
                  }`}
                  aria-hidden="true"
                />
              </>
            ) : (
              <UserIcon />
            )}
          </button>

          <button
            id="btn-open-settings"
            type="button"
            onClick={onOpenSettings}
            aria-label="Rodičovské nastavenia"
            title="Rodičovské nastavenia a diagnostika"
            className="w-[34px] h-[34px] rounded-xl flex items-center justify-center cursor-pointer bento-header-btn"
          >
            <SettingsIcon />
          </button>
        </div>
      </div>
    </header>
  );
}
