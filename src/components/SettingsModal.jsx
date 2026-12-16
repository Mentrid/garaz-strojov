import React, { useState } from 'react';
import { isMobileDevice } from '../auth.js';
import {
  getGeminiApiKey,
  setGeminiApiKey,
  validateGeminiApiKey,
  discoverVisionModels,
  getPreferredGeminiModel,
  setPreferredGeminiModel,
  getCachedVisionModels,
  getDailyQuotaSnapshot,
} from '../gemini.js';
import { ALL_CARDS } from '../cards.js';
import {
  MAX_NICKNAME_LENGTH,
  getTopCategoryRankTitle,
} from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function SettingsModal({
  theme,
  user,
  userNickname,
  pendingNickname,
  machines,
  dailyQuota,
  syncInfo,
  authBusy,
  authError,
  testFileUploadFeatureEnabled = false,
  allowFileUpload = false,
  onToggleAllowFileUpload,
  fullAlbumUnlocked = false,
  onToggleFullAlbumUnlocked = null,
  cardsStudioAvailable = false,
  onOpenCardsStudio = null,
  onClose,
  onSetTheme,
  onGoogleLogin,
  onGoogleLogout,
  onSaveNickname,
  onChangePendingNickname,
  onClearGarage,
  onToast,
}) {
  const [apiKeyDraft, setApiKeyDraft] = useState(() => getGeminiApiKey());
  const [showKey, setShowKey] = useState(false);
  const [preferredModel, setPreferredModel] = useState(() =>
    getPreferredGeminiModel()
  );
  const [cachedModels, setCachedModels] = useState(() =>
    getCachedVisionModels()
  );
  const [keyTestStatus, setKeyTestStatus] = useState(null);
  const [nicknameDraft, setNicknameDraft] = useState(() =>
    user ? userNickname || '' : pendingNickname || userNickname || ''
  );

  const totalAlbumCards = ALL_CARDS.length;
  const hasCustomKey = Boolean(getGeminiApiKey());
  const settingsQuota = user
    ? dailyQuota?.uid === user.uid
      ? dailyQuota
      : getDailyQuotaSnapshot(user)
    : null;
  const userInitial = (
    (user?.displayName || user?.email || 'U')[0] || 'U'
  ).toUpperCase();
  const activeRankTitle = getTopCategoryRankTitle(machines);

  const defaultModelOptions =
    cachedModels.length > 0
      ? cachedModels
      : [{ id: 'gemini-4-neon', displayName: 'Gemini 4 Neon (Hlavný)' }];

  const handleTestKey = async () => {
    const check = validateGeminiApiKey(apiKeyDraft);
    if (!check.valid) {
      setKeyTestStatus({ type: 'error', message: check.message });
      return;
    }
    setKeyTestStatus({
      type: 'loading',
      message: 'Overujem kľúč a načítavam dostupné modely...',
    });
    try {
      const discovered = await discoverVisionModels(check.key);
      setGeminiApiKey(check.key);
      setCachedModels(discovered.models || []);
      setKeyTestStatus({
        type: 'ok',
        message: `Kľúč je platný ✓ Načítaných ${
          discovered.models?.length || 0
        } Gemini modelov.`,
      });
    } catch (err) {
      setKeyTestStatus({
        type: 'error',
        message: err?.message || 'Test kľúča zlyhal.',
      });
    }
  };

  const handleSaveAll = async () => {
    const rawKey = apiKeyDraft.trim();
    if (rawKey) {
      const check = validateGeminiApiKey(rawKey);
      if (!check.valid) {
        setKeyTestStatus({ type: 'error', message: check.message });
        return;
      }
      setGeminiApiKey(check.key);
    } else {
      setGeminiApiKey('');
    }
    setPreferredGeminiModel(preferredModel);
    await onSaveNickname(nicknameDraft);
    if (!user) {
      onChangePendingNickname(nicknameDraft);
    }
    onToast('Nastavenia uložené ✓');
    onClose(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rodičovské nastavenia"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
      className="absolute inset-0 z-[60] bg-[#0a0c10]/92 backdrop-blur-md flex flex-col justify-end px-[18px] pt-[calc(16px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
    >
      <div className="max-h-[88dvh] overflow-y-auto no-scrollbar bg-surface rounded-[28px] px-[18px] py-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-[1.22rem] font-black text-heading flex items-center gap-2">
            <SvgIcon name="ui-settings" className="w-6 h-6" />
            <span>Rodičovské nastavenia</span>
          </h2>
          <button
            id="btn-close-settings"
            type="button"
            onClick={() => onClose(false)}
            className="border-0 rounded-[16px] bg-elevated text-ink px-3.5 py-2 text-[0.86rem] font-extrabold cursor-pointer"
          >
            Hotovo
          </button>
        </div>

        {/* Google účet a cloud */}
        <div
          id="google-account-card"
          className="bg-app border-2 border-elevated rounded-[18px] p-3.5 flex flex-col gap-2.5"
        >
          {user ? (
            <>
              <div className="text-[0.78rem] font-extrabold text-muted uppercase tracking-[0.04em]">
                Google účet a cloudová garáž
              </div>
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-[42px] h-[42px] rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-[42px] h-[42px] rounded-full bg-elevated text-brand-yellow flex items-center justify-center text-[1.05rem] font-black shrink-0">
                      {userInitial}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="text-[0.92rem] font-black text-heading truncate">
                      {userNickname || user.displayName || 'Prihlásený používateľ'}
                    </div>
                    {activeRankTitle && (
                      <div className="text-[0.74rem] font-extrabold text-brand-yellow">
                        ⭐ {activeRankTitle}
                      </div>
                    )}
                    <div className="text-[0.75rem] font-bold text-muted truncate">
                      {user.email || ''}
                    </div>
                  </div>
                </div>
                <button
                  id="btn-google-logout"
                  type="button"
                  onClick={onGoogleLogout}
                  className="border-0 rounded-[14px] bg-elevated text-ink px-3 py-2 text-[0.82rem] font-extrabold cursor-pointer shrink-0"
                >
                  Odhlásiť sa
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[0.76rem] font-extrabold text-muted">
                  <label htmlFor="input-settings-nickname">
                    Meno v hlavičke garáže
                  </label>
                  <span>
                    {nicknameDraft.length} / {MAX_NICKNAME_LENGTH}
                  </span>
                </div>
                <div className="flex gap-2 items-center">
                  <input
                    id="input-settings-nickname"
                    type="text"
                    maxLength={MAX_NICKNAME_LENGTH}
                    value={nicknameDraft}
                    onChange={(e) =>
                      setNicknameDraft(
                        e.target.value.slice(0, MAX_NICKNAME_LENGTH)
                      )
                    }
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = await onSaveNickname(nicknameDraft);
                        onToast(
                          clean ? `Meno „${clean}“ uložené ✓` : 'Meno bolo vymazané'
                        );
                      }
                    }}
                    placeholder="napr. Jakubko"
                    autoComplete="nickname"
                    className="flex-1 min-w-0 border-2 border-elevated rounded-[14px] bg-surface text-ink px-3.5 py-2.5 text-[0.9rem] font-bold outline-none focus:border-brand-yellow select-text"
                  />
                  <button
                    id="btn-save-nickname"
                    type="button"
                    onClick={async () => {
                      const clean = await onSaveNickname(nicknameDraft);
                      onToast(
                        clean ? `Meno „${clean}“ uložené ✓` : 'Meno bolo vymazané'
                      );
                    }}
                    className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black cursor-pointer whitespace-nowrap btn-3d-yellow"
                  >
                    Uložiť
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[0.78rem] font-extrabold text-muted">
                <span>Dnešné AI rozpoznania:</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-black ${
                    !hasCustomKey &&
                    !settingsQuota?.unlimited &&
                    settingsQuota?.remaining === 0
                      ? 'bg-red-500/20 text-badge-danger'
                      : 'bg-elevated text-ink'
                  }`}
                >
                  {hasCustomKey
                    ? 'Vlastný kľúč (∞)'
                    : settingsQuota?.unlimited
                    ? 'Neobmedzene (∞)'
                    : `${settingsQuota?.remaining ?? 10} / ${
                        settingsQuota?.limit ?? 10
                      }`}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="text-[0.78rem] font-extrabold text-muted uppercase tracking-[0.04em]">
                Google účet a ukladanie dát (10 AI rozpoznaní / deň)
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[0.76rem] font-extrabold text-muted">
                  <label htmlFor="input-login-nickname">
                    Zvoľ si svoje meno (max. {MAX_NICKNAME_LENGTH} znakov)
                  </label>
                  <span>
                    {nicknameDraft.length} / {MAX_NICKNAME_LENGTH}
                  </span>
                </div>
                <input
                  id="input-login-nickname"
                  type="text"
                  maxLength={MAX_NICKNAME_LENGTH}
                  value={nicknameDraft}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, MAX_NICKNAME_LENGTH);
                    setNicknameDraft(val);
                    onChangePendingNickname(val);
                  }}
                  placeholder="napr. Jakubko, Kubko, Riško..."
                  autoComplete="nickname"
                  className="w-full border-2 border-elevated rounded-[14px] bg-surface text-ink px-3.5 py-2.5 text-[0.9rem] font-bold outline-none focus:border-brand-yellow select-text"
                />
              </div>

              <button
                id="btn-google-login"
                type="button"
                disabled={authBusy}
                onClick={() => onGoogleLogin({ preferRedirect: false })}
                className="w-full min-h-[48px] border-2 border-slate-400/25 rounded-[14px] bg-white text-gray-800 shadow-[0_4px_0_#cbd5e1] text-[0.92rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer px-3.5 active:translate-y-0.5 disabled:opacity-60"
              >
                <SvgIcon name="google" className="w-5 h-5" />
                <span>
                  {authBusy
                    ? 'Prihlasujem cez Google...'
                    : 'Prihlásiť sa cez Google účet'}
                </span>
              </button>

              {(isMobileDevice() || authError) && (
                <button
                  id="btn-google-login-redirect"
                  type="button"
                  disabled={authBusy}
                  onClick={() => onGoogleLogin({ preferRedirect: true })}
                  className="w-full border-0 rounded-[14px] bg-elevated text-ink px-3.5 py-2.5 text-[0.82rem] font-extrabold cursor-pointer disabled:opacity-60"
                >
                  Prihlásiť bez vyskakovacieho okna (presmerovaním)
                </button>
              )}
            </>
          )}

          <div
            id="account-sync-status"
            className={`text-[0.76rem] font-extrabold leading-[1.35] break-words [overflow-wrap:anywhere] ${
              syncInfo?.state === 'synced'
                ? 'text-green-500'
                : syncInfo?.state === 'error'
                ? 'text-badge-danger'
                : 'text-muted'
            }`}
          >
            {syncInfo?.message ||
              'Po prihlásení získavaš ukladanie v cloude a 10 AI rozpoznaní strojov denne zdarma bez zadávania API kľúča.'}
          </div>

          {authError && (
            <div
              id="auth-error-feedback"
              className="mt-1 px-3 py-2 rounded-[12px] text-[0.79rem] font-extrabold bg-red-500/12 text-badge-danger border border-red-400/45 break-words [overflow-wrap:anywhere]"
            >
              {authError}
            </div>
          )}
        </div>

        {/* Vlastný Gemini API kľúč */}
        <div>
          <label
            htmlFor="input-gemini-key"
            className="block text-[0.82rem] font-extrabold mb-1.5 text-muted"
          >
            Vlastný Gemini API kľúč (voliteľný – formát AIza... alebo AQ....)
          </label>
          <div className="relative flex items-center">
            <input
              id="input-gemini-key"
              type={showKey ? 'text' : 'password'}
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIza... alebo AQ...."
              autoComplete="off"
              spellCheck={false}
              className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink py-2.5 pl-3.5 pr-11 text-[0.9rem] font-bold outline-none focus:border-brand-yellow select-text"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Skryť API kľúč' : 'Zobraziť API kľúč'}
              className="absolute right-1.5 w-8 h-8 rounded-[10px] border-0 bg-transparent text-muted flex items-center justify-center cursor-pointer"
            >
              <SvgIcon name={showKey ? 'eyeOff' : 'eye'} className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap mt-2">
            <button
              id="btn-test-gemini-key"
              type="button"
              onClick={handleTestKey}
              className="border-0 rounded-[14px] bg-elevated text-ink px-3.5 py-2 text-[0.82rem] font-extrabold cursor-pointer"
            >
              Otestovať kľúč a načítať modely
            </button>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[0.75rem] font-extrabold text-brand-yellow underline"
            >
              Získať kľúč v AI Studiu ↗
            </a>
          </div>
          {keyTestStatus && (
            <div
              id="key-test-feedback"
              className={`mt-2 px-3 py-2 rounded-[12px] text-[0.79rem] font-extrabold leading-[1.35] break-words [overflow-wrap:anywhere] ${
                keyTestStatus.type === 'ok'
                  ? 'bg-green-500/15 text-green-400 border border-green-500/45'
                  : keyTestStatus.type === 'error'
                  ? 'bg-red-500/12 text-badge-danger border border-red-400/45'
                  : 'bg-elevated text-ink'
              }`}
            >
              {keyTestStatus.message}
            </div>
          )}
          <p className="m-0 mt-2 text-[0.74rem] text-muted font-bold">
            Podporované sú kľúče z Google AI Studio vo formáte AIza... aj
            AQ.... (min. 20 znakov). Kľúč je uložený iba v tvojom prehliadači.
          </p>
        </div>

        {/* Model */}
        <div>
          <label
            htmlFor="select-gemini-model"
            className="block text-[0.82rem] font-extrabold mb-1.5 text-muted"
          >
            Model pre rozpoznávanie fotiek
          </label>
          <select
            id="select-gemini-model"
            value={preferredModel}
            onChange={(e) => setPreferredModel(e.target.value)}
            className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3.5 py-2.5 text-[0.9rem] font-bold outline-none focus:border-brand-yellow"
          >
            <option value="">Automaticky (najlepší dostupný model)</option>
            {defaultModelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
                {m.displayName && m.displayName !== m.id
                  ? ` — ${m.displayName}`
                  : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Dočasný testovací režim: nahrávanie fotiek z PC / NB / telefónu */}
        {testFileUploadFeatureEnabled && (
          <div className="rounded-[20px] bg-app border-2 border-amber-400/45 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[1rem]" aria-hidden="true">
                  🧪
                </span>
                <span className="text-[0.86rem] font-black text-heading truncate">
                  Testovací režim
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[0.7rem] font-black shrink-0 ${
                  allowFileUpload
                    ? 'bg-amber-400/20 text-brand-yellow border border-amber-400/50'
                    : 'bg-elevated text-muted'
                }`}
              >
                {allowFileUpload ? 'ZAPNUTÉ' : 'VYPNUTÉ'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.86rem] font-extrabold text-ink leading-[1.28]">
                  Povoliť nahrávanie fotiek z PC / telefónu
                </div>
                <p className="m-0 mt-1 text-[0.74rem] font-bold text-muted leading-[1.35]">
                  Dočasná voľba na testovanie z disku alebo galérie. Po vypnutí
                  bude fungovať už iba živý fotoaparát.
                </p>
              </div>
              <button
                id="toggle-allow-file-upload"
                type="button"
                role="switch"
                aria-checked={allowFileUpload}
                aria-label="Povoliť nahrávanie fotiek z PC, notebooku alebo telefónu"
                onClick={() => onToggleAllowFileUpload?.(!allowFileUpload)}
                className={`relative w-14 h-8 rounded-full border-0 p-1 shrink-0 cursor-pointer transition-colors ${
                  allowFileUpload ? 'bg-brand-yellow' : 'bg-elevated'
                }`}
              >
                <span
                  className={`block w-6 h-6 rounded-full bg-white shadow-md transition-transform ${
                    allowFileUpload ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* Testovací / admin prepínač: 5 kariet zadarmo + Trezor vs. Plný album */}
        {(testFileUploadFeatureEnabled || cardsStudioAvailable) &&
          typeof onToggleFullAlbumUnlocked === 'function' && (
            <div
              data-settings-full-album-box="true"
              className="rounded-[20px] bg-app border-2 border-[#d6b779]/55 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[1rem]" aria-hidden="true">
                    🃏
                  </span>
                  <span className="text-[0.86rem] font-black text-heading truncate">
                    Album kariet (Test / Admin)
                  </span>
                </div>
                <span
                  data-settings-full-album-status="true"
                  className={`px-2.5 py-0.5 rounded-full text-[0.68rem] font-black shrink-0 ${
                    fullAlbumUnlocked
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/45'
                      : 'bg-amber-400/20 text-brand-yellow border border-amber-400/50'
                  }`}
                >
                  {fullAlbumUnlocked
                    ? `PLNÝ ALBUM (${totalAlbumCards})`
                    : '5 ZADARMO + TREZOR'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[0.86rem] font-extrabold text-ink leading-[1.28]">
                    Odomknúť plný album ({totalAlbumCards} kariet)
                  </div>
                  <p className="m-0 mt-1 text-[0.74rem] font-bold text-muted leading-[1.35]">
                    {fullAlbumUnlocked
                      ? `Všetkých ${totalAlbumCards} získaných kariet je odomknutých bez limitu trezoru.`
                      : 'Prvých 5 získaných kariet je zadarmo, 6. a ďalšia karta čaká v trezore.'}{' '}
                    <span className="opacity-80">
                      ({user ? 'Synchronizované s Firestore účtom' : 'Uložené lokálne v prehliadači'})
                    </span>
                  </p>
                </div>
                <button
                  id="toggle-full-album-unlocked"
                  type="button"
                  role="switch"
                  aria-checked={fullAlbumUnlocked}
                  aria-label={`Odomknúť plný album ${totalAlbumCards} kariet`}
                  onClick={() => onToggleFullAlbumUnlocked(!fullAlbumUnlocked)}
                  className={`relative w-14 h-8 rounded-full border-0 p-1 shrink-0 cursor-pointer transition-colors ${
                    fullAlbumUnlocked ? 'bg-emerald-500' : 'bg-elevated'
                  }`}
                >
                  <span
                    className={`block w-6 h-6 rounded-full bg-white shadow-md transition-transform ${
                      fullAlbumUnlocked ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

        {/* Skrytý admin/dev vstup do Štúdia kariet a promptov */}
        {cardsStudioAvailable && typeof onOpenCardsStudio === 'function' && (
          <div
            data-admin-cards-studio-box="true"
            className="bg-app border-2 border-[#d6b779]/60 rounded-[18px] p-3.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-[0.72rem] font-black text-brand-yellow uppercase tracking-[0.04em]">
                Admin / Dev nástroj
              </div>
              <div className="text-[0.86rem] font-extrabold text-ink leading-[1.28] mt-0.5">
                Štúdio kariet a promptov
              </div>
              <p className="m-0 mt-0.5 text-[0.72rem] font-bold text-muted leading-[1.3]">
                Kontrola grafiky v public/cards/, editácia promptov a generátor pre Antigravity.
              </p>
            </div>
            <button
              id="btn-open-cards-studio"
              type="button"
              data-btn-open-cards-studio="settings"
              onClick={onOpenCardsStudio}
              className="px-3 py-2 rounded-[14px] bg-[#3A2E25] border border-[#E5C170] text-[#FFF6E0] text-[0.78rem] font-black shrink-0 cursor-pointer active:translate-y-[1px]"
            >
              🎨 Otvoriť
            </button>
          </div>
        )}

        {/* Téma */}
        <div>
          <div className="text-[0.82rem] font-extrabold mb-2 text-muted flex items-center gap-1.5">
            <SvgIcon name="ui-theme-toggle" className="w-[18px] h-[18px]" />
            <span>Dizajnový variant</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              id="btn-set-dark"
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`rounded-[16px] p-3 text-[0.86rem] font-extrabold cursor-pointer border-2 transition ${
                theme === 'dark'
                  ? 'border-brand-yellow bg-brand-yellow/15 text-ink'
                  : 'border-transparent bg-app text-ink'
              }`}
            >
              Tmavá industriálna (#14171C)
            </button>
            <button
              id="btn-set-light"
              type="button"
              onClick={() => onSetTheme('light')}
              className={`rounded-[16px] p-3 text-[0.86rem] font-extrabold cursor-pointer border-2 transition ${
                theme === 'light'
                  ? 'border-brand-yellow bg-brand-yellow/15 text-ink'
                  : 'border-transparent bg-app text-ink'
              }`}
            >
              Hravá svetlá (Ahojček!)
            </button>
          </div>
        </div>

        {/* Akcie */}
        <div className="flex flex-col gap-2.5">
          <button
            id="btn-save-settings"
            type="button"
            onClick={handleSaveAll}
            className="w-full min-h-[54px] border-0 rounded-[20px] text-[1.03rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-yellow"
          >
            <SvgIcon name="ui-confirm-yes" className="w-6 h-6" />
            <span>Uložiť nastavenia</span>
          </button>

          <button
            id="btn-clear-garage"
            type="button"
            onClick={onClearGarage}
            className="w-full border-0 rounded-[16px] bg-elevated text-badge-danger px-3.5 py-2.5 text-[0.86rem] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <SvgIcon name="ui-trash" className="w-[18px] h-[18px]" />
            <span>Vymazať všetky stroje</span>
          </button>
        </div>
      </div>
    </div>
  );
}
