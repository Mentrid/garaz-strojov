import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lottie } from 'lottie-react';

export const SPLASH_FADE_MS = 400;
export const SPLASH_FALLBACK_MS = 2500;
export const SPLASH_ANIMATION_URL = '/splash-animation.json';

export default function SplashScreen({ onFinish }) {
  const [animationData, setAnimationData] = useState(null);
  const [isFadingOut, setIsFadingOut] = useState(false);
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

  const lottieSubscriptions = useMemo(
    () => ({
      complete: triggerExit,
      error: triggerExit,
    }),
    [triggerExit]
  );

  useEffect(() => {
    const controller = new AbortController();

    fallbackTimerRef.current = setTimeout(() => {
      triggerExit();
    }, SPLASH_FALLBACK_MS);

    fetch(SPLASH_ANIMATION_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        if (!controller.signal.aborted && json && typeof json === 'object') {
          setAnimationData(json);
        }
      })
      .catch(() => {
        // Bezpečnostný fallback timer 2,5 s automaticky ukončí splash obrazovku
      });

    return () => {
      controller.abort();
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
      onClick={triggerExit}
      className={`fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center p-6 transition-opacity duration-400 ease-out cursor-pointer select-none ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <button
        id="btn-skip-splash"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerExit();
        }}
        className="absolute top-[calc(16px+env(safe-area-inset-top,0px))] right-4 z-10 rounded-full bg-slate-900/70 hover:bg-slate-800/85 text-white/85 backdrop-blur-md border border-white/15 px-4 py-2 text-[0.82rem] font-extrabold tracking-[0.01em] cursor-pointer transition-colors"
      >
        Preskočiť
      </button>

      <div className="w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
        {animationData ? (
          <Lottie
            src={animationData}
            loop={false}
            autoplay={true}
            subscriptions={lottieSubscriptions}
            className="w-full h-full"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-24 h-24 rounded-full border-4 border-amber-400/25 border-t-amber-400 animate-spin"
          />
        )}
      </div>

      <h1 className="m-0 mt-4 text-[1.85rem] sm:text-[2.1rem] font-black tracking-[-0.02em] text-white text-center">
        Garáž strojov
      </h1>
    </div>
  );
}
