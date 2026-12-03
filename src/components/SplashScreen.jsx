import React, { useCallback, useEffect, useRef, useState } from 'react';

export const SPLASH_FADE_MS = 400;
export const SPLASH_FALLBACK_MS = 9000;

export default function SplashScreen({ onFinish }) {
  const [isFadingOut, setIsFadingOut] = useState(false);
  const videoRef = useRef(null);
  const exitingRef = useRef(false);
  const finishTimerRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setIsFadingOut(true);
    finishTimerRef.current = setTimeout(() => {
      onFinishRef.current?.();
    }, SPLASH_FADE_MS);
  }, []);

  useEffect(() => {
    fallbackTimerRef.current = setTimeout(() => {
      triggerExit();
    }, SPLASH_FALLBACK_MS);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.muted = true;
      const playPromise = videoEl.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ak prehliadač blokuje autoplay, bezpečnostný timer alebo tlačidlo Preskočiť ukončí splash
        });
      }
    }

    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    };
  }, [triggerExit]);

  return (
    <div
      id="splash-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Úvodná animácia Garáž strojov"
      className={`fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center transition-opacity duration-[400ms] ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={triggerExit}
        onError={triggerExit}
        className="w-full h-full object-cover md:max-w-md md:object-contain"
      />

      <button
        id="btn-skip-splash"
        type="button"
        onClick={triggerExit}
        className="absolute top-[calc(16px+env(safe-area-inset-top,0px))] right-4 z-10 rounded-full bg-slate-900/65 hover:bg-slate-800/80 text-white/90 backdrop-blur-md border border-white/15 px-4 py-2 text-[0.84rem] font-extrabold tracking-[0.01em] cursor-pointer transition-colors"
      >
        Preskočiť
      </button>
    </div>
  );
}
