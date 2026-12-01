import React, { useState } from 'react';
import {
  MAX_NICKNAME_LENGTH,
  getTopCategoryRankTitle,
} from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export default function NicknameModal({
  initialValue,
  machines,
  onSave,
  onSkip,
}) {
  const [value, setValue] = useState(() =>
    String(initialValue || '').slice(0, MAX_NICKNAME_LENGTH)
  );
  const rankPreview = getTopCategoryRankTitle(machines) || 'Bagrista';

  return (
    <div
      id="nickname-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Zvoľ si svoje meno"
      className="absolute inset-0 z-[70] bg-[#0a0c10]/92 backdrop-blur-md flex items-center justify-center px-[18px]"
    >
      <div
        id="nickname-modal"
        className="w-full bg-surface rounded-[28px] p-6 flex flex-col items-center text-center gap-3.5 shadow-2xl"
      >
        <div className="w-16 h-16 rounded-[20px] bg-elevated p-2.5 flex items-center justify-center">
          <SvgIcon name="ui-hardhat" className="w-full h-full" />
        </div>

        <h2 className="m-0 text-[1.35rem] font-black text-heading">
          Ako sa voláš?
        </h2>

        <p className="m-0 text-[0.86rem] font-bold leading-[1.45] text-muted">
          Zvoľ si svoje meno (max. {MAX_NICKNAME_LENGTH} znakov). Pod menom sa
          automaticky zobrazí tvoja hodnosť (napr. <strong>{rankPreview}</strong>
          ) podľa strojov, ktorých máš najviac!
        </p>

        <div className="w-full text-left flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[0.76rem] font-extrabold text-muted">
            <label htmlFor="input-modal-nickname">Tvoje meno</label>
            <span>
              {value.length} / {MAX_NICKNAME_LENGTH}
            </span>
          </div>
          <input
            id="input-modal-nickname"
            type="text"
            maxLength={MAX_NICKNAME_LENGTH}
            value={value}
            onChange={(e) =>
              setValue(e.target.value.slice(0, MAX_NICKNAME_LENGTH))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onSave(value);
              }
            }}
            placeholder="napr. Jakubko"
            autoComplete="nickname"
            className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3.5 py-2.5 text-[0.94rem] font-bold outline-none focus:border-brand-yellow select-text"
          />
        </div>

        <div className="w-full flex flex-col gap-2.5 mt-1">
          <button
            id="btn-confirm-nickname"
            type="button"
            onClick={() => onSave(value)}
            className="w-full min-h-[56px] border-0 rounded-[20px] text-[1.05rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-yellow"
          >
            <SvgIcon name="ui-confirm-yes" className="w-6 h-6" />
            <span>Uložiť meno</span>
          </button>
          <button
            id="btn-skip-nickname"
            type="button"
            onClick={onSkip}
            className="w-full min-h-[44px] border-0 rounded-[16px] bg-elevated text-muted text-[0.9rem] font-extrabold cursor-pointer"
          >
            Neskôr
          </button>
        </div>
      </div>
    </div>
  );
}
