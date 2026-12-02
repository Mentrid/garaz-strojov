import React from 'react';
import SvgIcon from './SvgIcon.jsx';
import {
  sanitizeNickname,
  getTopCategoryRankTitle,
} from '../utils/garageHelpers.js';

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
  const isLight = theme === 'light';
  const kicker = isLight ? 'Ahojček!' : 'GARÁŽ';
  const nickname = sanitizeNickname(userNickname);
  const rankTitle = getTopCategoryRankTitle(machines);
  const userInitial = ((nickname || user?.displayName || user?.email || 'U')[0] || 'U').toUpperCase();

  return (
    <header
      className={`flex items-center justify-between gap-2.5 px-[18px] pt-[calc(14px+env(safe-area-inset-top,0px))] pb-2.5 shrink-0 transition-colors ${
        isLight
          ? 'bg-white/45 backdrop-blur-[8px] border-b border-white/45 text-heading'
          : ''
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          id="btn-hardhat-home"
          type="button"
          onClick={onGoHome}
          title="Domov – hlavné kategórie"
          className="w-[46px] h-[46px] rounded-[15px] bg-surface border-0 p-1.5 flex items-center justify-center shrink-0 cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-hardhat" className="w-[34px] h-[34px]" />
        </button>

        {nickname ? (
          <div className="flex flex-col leading-[1.08] min-w-0">
            <h1
              id="header-user-name"
              title={nickname}
              className={`m-0 text-[1.18rem] font-black tracking-[-0.02em] truncate ${
                isLight ? 'text-heading' : 'text-brand-yellow'
              }`}
            >
              {nickname}
            </h1>
            <span
              id="header-rank-title"
              className={`text-[0.73rem] font-extrabold truncate mt-0.5 ${
                isLight
                  ? 'text-slate-700'
                  : rankTitle
                  ? 'text-heading'
                  : 'text-muted'
              }`}
            >
              {rankTitle || 'Garáž strojov'}
            </span>
          </div>
        ) : (
          <div className="flex flex-col leading-[1.08] min-w-0">
            <span
              className={`text-[0.68rem] font-extrabold tracking-[0.06em] uppercase ${
                isLight ? 'text-slate-700' : 'text-muted'
              }`}
            >
              {kicker}
            </span>
            <h1
              className={`m-0 text-[1.18rem] font-black tracking-[-0.02em] truncate ${
                isLight ? 'text-heading' : 'text-brand-yellow'
              }`}
            >
              Garáž strojov
            </h1>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          id="btn-header-camera"
          type="button"
          onClick={onOpenCamera}
          aria-label="Pridať stroj"
          title="Pridať nový stroj"
          className="w-[42px] h-[42px] rounded-[14px] bg-surface border-2 border-brand-orange/55 p-[5px] flex items-center justify-center cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-camera" className="w-7 h-7" />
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
          className="w-[42px] h-[42px] rounded-[14px] bg-surface border-0 p-[5px] flex items-center justify-center cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-theme-toggle" className="w-7 h-7" />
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
          className="relative w-[42px] h-[42px] rounded-[14px] bg-surface text-ink border-0 p-0 flex items-center justify-center cursor-pointer btn-3d-pill"
        >
          {user ? (
            <>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-[34px] h-[34px] rounded-[10px] object-cover"
                />
              ) : (
                <span className="text-[0.95rem] font-black text-brand-yellow">
                  {userInitial}
                </span>
              )}
              <span
                className="absolute -bottom-0.5 -right-0.5 w-[11px] h-[11px] rounded-full bg-green-500 border-2 border-app"
                aria-hidden="true"
              />
            </>
          ) : (
            <SvgIcon name="user" className="w-5 h-5" />
          )}
        </button>

        <button
          id="btn-open-settings"
          type="button"
          onClick={onOpenSettings}
          aria-label="Rodičovské nastavenia"
          title="Rodičovské nastavenia a Gemini API"
          className="w-[42px] h-[42px] rounded-[14px] bg-surface border-0 p-[5px] flex items-center justify-center cursor-pointer btn-3d-pill"
        >
          <SvgIcon name="ui-settings" className="w-7 h-7" />
        </button>
      </div>
    </header>
  );
}
