import { useEffect } from 'react';

export const SPLASH_FADE_MS = 400;
export const SPLASH_FALLBACK_MS = 2500;

/**
 * Ľahký React most k okamžitej úvodnej animácii `#boot-splash` v `index.html`.
 * Animácia beží už od 1. milisekundy ešte pred načítaním Reactu/Firebase,
 * takže nevzniká dvojitý splash ani bliknutie pri štarte PWA.
 */
export default function SplashScreen({ onFinish }) {
  useEffect(() => {
    const boot =
      typeof window !== 'undefined' ? window.__garazBootSplash : null;
    const bootEl =
      typeof document !== 'undefined'
        ? document.getElementById('boot-splash')
        : null;

    if (!bootEl || boot?.isDismissed?.()) {
      onFinish?.();
      return undefined;
    }

    const safetyTimer = setTimeout(() => {
      boot?.dismiss?.();
      onFinish?.();
    }, SPLASH_FALLBACK_MS);

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (!document.getElementById('boot-splash')) {
              clearTimeout(safetyTimer);
              onFinish?.();
            }
          })
        : null;

    if (observer && document.body) {
      observer.observe(document.body, { childList: true });
    }

    return () => {
      clearTimeout(safetyTimer);
      observer?.disconnect();
    };
  }, [onFinish]);

  return null;
}
