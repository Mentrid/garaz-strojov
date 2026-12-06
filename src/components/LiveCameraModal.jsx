import React, { useEffect, useRef } from 'react';
import { captureFullResCameraBlob } from '../utils/garageHelpers.js';
import SvgIcon from './SvgIcon.jsx';

export { captureFullResCameraBlob };

export default function LiveCameraModal({
  stream,
  isOnline,
  facingMode,
  error,
  initializing,
  capturing,
  hasMultiple,
  allowFileUpload = false,
  onClose,
  onRetry,
  onFlip,
  onCapture,
  onPickFromFile,
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl && stream) {
      videoEl.srcObject = stream;
      videoEl.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div
      id="live-camera-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={error ? 'Fotoaparát' : 'Odfotiť pracovný stroj'}
      className="absolute inset-0 z-[75] bg-[#07090d] flex flex-col justify-between px-4 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(22px+env(safe-area-inset-bottom,0px))] gap-3"
    >
      <div className="flex items-center justify-between gap-2.5 z-[2]">
        <button
          id="btn-close-camera"
          type="button"
          onClick={onClose}
          className="rounded-full bg-[#14171c]/82 text-white border border-white/20 px-3.5 py-2 text-[0.88rem] font-black inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
        >
          <SvgIcon name="ui-back" className="w-[18px] h-[18px]" />
          <span>Späť</span>
        </button>

        {!isOnline && (
          <div className="px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/70 text-amber-200 text-[0.75rem] font-black text-center">
            Offline • Zaparkuje sa na Parkovisko
          </div>
        )}

        {!error && hasMultiple ? (
          <button
            id="btn-flip-camera"
            type="button"
            onClick={onFlip}
            aria-label="Prepnúť kameru"
            title="Prepnúť kameru"
            className="w-11 h-11 rounded-full border border-white/20 bg-[#14171c]/82 text-white flex items-center justify-center cursor-pointer backdrop-blur-md"
          >
            <SvgIcon name="flipCamera" className="w-5 h-5" />
          </button>
        ) : (
          <span className="w-11 h-11" aria-hidden="true" />
        )}
      </div>

      {error ? (
        <div className="flex-1 flex items-center justify-center p-2">
          <div className="w-full max-w-[380px] bg-surface text-ink rounded-[28px] px-5 py-6 flex flex-col items-center text-center gap-3 shadow-2xl">
            <div className="w-[72px] h-[72px] rounded-[22px] bg-elevated p-2.5 flex items-center justify-center">
              <SvgIcon name="ui-camera" className="w-full h-full" />
            </div>
            <h2 className="m-0 text-[1.24rem] font-black text-heading">
              Fotoaparát nie je dostupný
            </h2>
            <p className="m-0 text-[0.9rem] font-extrabold leading-[1.4] text-ink break-words [overflow-wrap:anywhere]">
              {error}
            </p>
            <p className="m-0 text-[0.8rem] font-bold leading-[1.4] text-muted">
              {allowFileUpload
                ? 'V testovacom režime môžeš nahrať fotku priamo z PC, notebooku alebo telefónu.'
                : 'Na lov pracovných strojov v Garáži strojov je potrebný živý fotoaparát — nahrávanie fotiek z galérie je vypnuté.'}
            </p>
            <div className="w-full flex flex-col gap-2.5 mt-1.5">
              {allowFileUpload && onPickFromFile && (
                <button
                  id="btn-camera-fallback-upload"
                  type="button"
                  onClick={onPickFromFile}
                  className="w-full min-h-[56px] border-0 rounded-[20px] px-4 text-[1rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-orange"
                >
                  <SvgIcon name="ui-photo-library" className="w-6 h-6" />
                  <span>Vybrať fotku z PC / telefónu</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="w-full min-h-[56px] border-0 rounded-[20px] text-[1.02rem] font-black cursor-pointer btn-3d-yellow"
              >
                Skúsiť znova
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] border-0 rounded-[16px] bg-elevated text-muted text-[0.92rem] font-extrabold cursor-pointer"
              >
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="relative flex-1 min-h-[240px] rounded-[28px] overflow-hidden bg-[#10141b] shadow-2xl">
            <video
              ref={videoRef}
              id="live-camera-video"
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover block ${
                facingMode === 'user' ? '-scale-x-100' : ''
              }`}
            />
            <div
              className="absolute inset-[18px] rounded-[22px] border-2 border-dashed border-brand-yellow/45 pointer-events-none"
              aria-hidden="true"
            />
            {initializing && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-2.5 rounded-full bg-[#0f131a]/90 text-white text-[0.88rem] font-extrabold whitespace-nowrap">
                Spúšťam fotoaparát...
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-2 pt-1">
            <button
              id="btn-shutter-capture"
              type="button"
              disabled={initializing || capturing}
              onClick={() => onCapture(videoRef.current, stream)}
              aria-label="Odfotiť stroj"
              className="w-full max-w-[310px] min-h-[66px] border-0 rounded-[24px] px-5 text-[1.12rem] font-black inline-flex items-center justify-center gap-3 cursor-pointer btn-3d-orange disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <SvgIcon name="ui-camera" className="w-[34px] h-[34px]" />
              <span>{capturing ? 'Fotím...' : 'Odfotiť stroj'}</span>
            </button>
            {allowFileUpload && onPickFromFile && (
              <button
                id="btn-camera-live-upload"
                type="button"
                onClick={onPickFromFile}
                className="w-full max-w-[310px] min-h-[44px] rounded-[16px] border border-white/20 bg-[#14171c]/90 text-white px-4 text-[0.86rem] font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <SvgIcon name="ui-photo-library" className="w-5 h-5" />
                <span>Vybrať fotku z PC / telefónu (TEST)</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
