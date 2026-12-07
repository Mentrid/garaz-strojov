import { useCallback, useEffect, useRef, useState } from 'react';
import { isNeverIdentifiedMachine } from '../db.js';

/**
 * Zistí, či je zariadenie pripravené na automatickú AI identifikáciu na pozadí na Wi-Fi:
 * - Ak je zariadenie offline (`navigator.onLine === false`) -> `false`.
 * - Ak prehliadač podporuje `navigator.connection?.type` (napr. Android Chrome) -> vyžaduje presne `'wifi'`.
 * - Ak `navigator.connection?.type` nie je dostupné alebo je `'unknown'` (napr. desktop / Safari) -> bezpečný fallback na `navigator.onLine === true`.
 */
export function canAutoIdentifyOnWifi(
  nav = typeof navigator !== 'undefined' ? navigator : undefined
) {
  if (!nav || typeof nav !== 'object') return false;
  if (nav.onLine === false) return false;

  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  const rawType =
    typeof conn?.type === 'string' ? conn.type.trim().toLowerCase() : '';

  if (rawType && rawType !== 'unknown') {
    return rawType === 'wifi';
  }

  return nav.onLine === true || nav.onLine === undefined;
}

/**
 * Vyhodnotí výsledok AI identifikácie pre automatické spracovanie na Parkovisku:
 * - `'move_to_garage'` – úspešná a istá identifikácia → presun z Parkoviska do hlavnej kategórie v Garáži.
 * - `'mark_uncertain'` – neistá / žltá zhoda → ostáva na Parkovisku s `aiAttempted: true` a žltým upozornením.
 * - `'mark_rejected'` – na fotke nie je stroj / obrazovka / rozmazané → ostáva na Parkovisku s `aiAttempted: true`.
 * - `'network_error'` – chyba siete / timeout → neoznačuje ako žltý ani ako `aiAttempted`, skúsi sa znova pri ďalšom Wi-Fi.
 * - `'rate_limit'` – vyčerpaný denný AI limit alebo chýbajúce prihlásenie → okamžite pozastaví front.
 * - `'api_error'` – iná dočasná API chyba → neoznačuje ako žltý, preskočí do ďalšieho pripojenia.
 */
export function classifyAutoIdentifyOutcome(aiResult) {
  if (!aiResult || typeof aiResult !== 'object') {
    return { action: 'api_error', reason: 'empty_result' };
  }
  if (aiResult.isNetworkError) {
    return { action: 'network_error', reason: 'network_error' };
  }
  if (aiResult.mode === 'rate-limit' || aiResult.mode === 'missing-key') {
    return { action: 'rate_limit', reason: aiResult.mode };
  }
  if (aiResult.mode !== 'gemini') {
    return { action: 'api_error', reason: aiResult.mode || 'api-error' };
  }

  const status =
    aiResult.status || (aiResult.isMachine === false ? 'not_a_machine' : 'ok');
  const confidence =
    typeof aiResult.confidence === 'number'
      ? aiResult.confidence
      : status === 'ok'
      ? 0.7
      : 0.2;
  const confidenceLevel = String(
    aiResult.confidenceLevel ||
      aiResult?.aiDiagnostics?.confidence ||
      (confidence >= 0.85 ? 'high' : confidence >= 0.45 ? 'medium' : 'low')
  )
    .trim()
    .toLowerCase();

  const typeConf =
    aiResult?.confidenceBreakdown?.typeConfidence ||
    aiResult?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
    null;
  const brandConf =
    aiResult?.confidenceBreakdown?.brandConfidence ||
    aiResult?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
    null;
  const hasAlternatives =
    Array.isArray(aiResult?.alternativeSubcategories) &&
    aiResult.alternativeSubcategories.length > 0;
  const hasCandidateModels =
    Array.isArray(aiResult?.candidateModels) &&
    aiResult.candidateModels.length >= 2;

  const isLegoToy = Boolean(
    aiResult?.isToyOrModel &&
      /\blego\b/i.test(
        [
          aiResult.brand,
          aiResult.toyManufacturer,
          aiResult.exactName,
          aiResult.name,
        ]
          .filter(Boolean)
          .join(' ')
      )
  );
  const rbStatus = String(
    aiResult?.rebrickableStatus ||
      aiResult?.aiDiagnostics?.rebrickableStatus ||
      ''
  )
    .trim()
    .toLowerCase();
  const isUnverifiedLego = Boolean(
    isLegoToy &&
      rbStatus &&
      rbStatus !== 'matched' &&
      rbStatus !== 'exact_match' &&
      rbStatus !== 'skipped_no_key'
  );

  const needsReview = Boolean(
    (typeConf && typeConf !== 'high') ||
      brandConf === 'low' ||
      hasAlternatives ||
      hasCandidateModels ||
      isUnverifiedLego ||
      confidenceLevel !== 'high'
  );

  if (status === 'ok' && confidence >= 0.85 && !needsReview) {
    return { action: 'move_to_garage', status, confidence };
  }
  if (status === 'ok' && (confidence >= 0.45 || needsReview)) {
    return { action: 'mark_uncertain', status, confidence };
  }
  return { action: 'mark_rejected', status, confidence };
}

/**
 * Sekvenčne (po jednom stroji) spracuje front nikdy neidentifikovaných strojov na Parkovisku.
 * Pred každou položkou overí Wi-Fi pripojenie a bezpečne sa pozastaví pri výpadku siete,
 * prepnutí z Wi-Fi na mobilné dáta alebo vyčerpaní denného AI limitu.
 */
export async function processAutoIdentifyParkingQueue({
  items = [],
  getLatestItem = null,
  isWifiReady = () => canAutoIdentifyOnWifi(),
  shouldContinue = () => true,
  identifyItem,
  onStartItem = () => {},
  onFinishItem = () => {},
  onMoveToGarage = async () => {},
  onMarkUncertain = async () => {},
  onMarkRejected = async () => {},
  onNetworkError = async () => {},
  onRateLimit = async () => {},
  onApiError = async () => {},
  skipIds = null,
} = {}) {
  const result = {
    processedIds: [],
    movedIds: [],
    uncertainIds: [],
    rejectedIds: [],
    networkErrorIds: [],
    apiErrorIds: [],
    stoppedReason: null,
  };

  if (typeof identifyItem !== 'function') {
    return result;
  }

  const queue = (Array.isArray(items) ? items : []).filter((item) => {
    if (!item?.id) return false;
    if (skipIds && skipIds.has(item.id)) return false;
    if (!item.aiBase64 && !item.photoDataUrl) return false;
    return isNeverIdentifiedMachine(item);
  });

  if (queue.length === 0) {
    return result;
  }

  for (const candidate of queue) {
    if (!shouldContinue()) {
      result.stoppedReason = 'aborted';
      break;
    }
    if (!isWifiReady()) {
      result.stoppedReason = 'wifi_lost';
      break;
    }

    const current =
      typeof getLatestItem === 'function'
        ? getLatestItem(candidate.id)
        : candidate;
    if (!current || !isNeverIdentifiedMachine(current)) {
      continue;
    }

    onStartItem(current.id);
    try {
      const identified = await identifyItem(current);
      const aiResult = identified?.aiResult ?? identified;
      const locInfo = identified?.locInfo ?? null;
      const outcome = classifyAutoIdentifyOutcome(aiResult);

      if (outcome.action === 'network_error') {
        result.networkErrorIds.push(current.id);
        await onNetworkError(current, aiResult, locInfo);
        result.stoppedReason = 'network_error';
        break;
      }

      if (outcome.action === 'rate_limit') {
        await onRateLimit(current, aiResult, locInfo);
        result.stoppedReason = outcome.reason || 'rate-limit';
        break;
      }

      if (outcome.action === 'api_error') {
        result.apiErrorIds.push(current.id);
        await onApiError(current, aiResult, locInfo);
        continue;
      }

      result.processedIds.push(current.id);

      if (outcome.action === 'move_to_garage') {
        await onMoveToGarage(current, aiResult, locInfo);
        result.movedIds.push(current.id);
      } else if (outcome.action === 'mark_uncertain') {
        await onMarkUncertain(current, aiResult, locInfo);
        result.uncertainIds.push(current.id);
      } else {
        await onMarkRejected(current, aiResult, locInfo);
        result.rejectedIds.push(current.id);
      }
    } catch (err) {
      const syntheticNetErr = {
        mode: 'api-error',
        isNetworkError: true,
        errorMessage: err?.message || 'Chyba siete pri automatickej identifikácii.',
      };
      result.networkErrorIds.push(current.id);
      await onNetworkError(current, syntheticNetErr, null);
      result.stoppedReason = 'network_error';
      break;
    } finally {
      onFinishItem(current.id);
    }
  }

  return result;
}

/**
 * React hook pre automatickú identifikáciu nikdy neidentifikovaných strojov na Parkovisku na pozadí
 * pri pripojení na Wi-Fi. Sleduje `window` event `online`/`offline` a `navigator.connection` `change`.
 */
export function useAutoIdentifyParking({
  parkedPhotos = [],
  parkedPhotosRef,
  canRunAi = false,
  manualBusy = false,
  authKey = '',
  identifyItem,
  onMoveToGarage,
  onMarkUncertain,
  onMarkRejected,
  onNetworkError,
  onRateLimit,
  onQueueCompleted,
} = {}) {
  const [currentlyIdentifyingId, setCurrentlyIdentifyingId] = useState(null);
  const [autoIdentifying, setAutoIdentifying] = useState(false);

  const runningRef = useRef(false);
  const mountedRef = useRef(true);
  const rateLimitedRef = useRef(false);
  const transientSkipIdsRef = useRef(new Set());
  const callbacksRef = useRef({
    identifyItem,
    onMoveToGarage,
    onMarkUncertain,
    onMarkRejected,
    onNetworkError,
    onRateLimit,
    onQueueCompleted,
  });

  callbacksRef.current = {
    identifyItem,
    onMoveToGarage,
    onMarkUncertain,
    onMarkRejected,
    onNetworkError,
    onRateLimit,
    onQueueCompleted,
  };

  const canRunAiRef = useRef(canRunAi);
  canRunAiRef.current = canRunAi;
  const manualBusyRef = useRef(manualBusy);
  manualBusyRef.current = manualBusy;

  // Reset rate-limit / skip flags when user logs in or changes custom API key
  useEffect(() => {
    rateLimitedRef.current = false;
    transientSkipIdsRef.current.clear();
  }, [authKey]);

  const runAutoIdentifyQueue = useCallback(async () => {
    if (
      !mountedRef.current ||
      runningRef.current ||
      manualBusyRef.current ||
      !canRunAiRef.current ||
      rateLimitedRef.current
    ) {
      return;
    }

    if (!canAutoIdentifyOnWifi()) {
      return;
    }

    const latestItems = parkedPhotosRef?.current || parkedPhotos || [];
    const hasCandidates = latestItems.some(
      (item) =>
        item?.id &&
        !transientSkipIdsRef.current.has(item.id) &&
        (item.aiBase64 || item.photoDataUrl) &&
        isNeverIdentifiedMachine(item)
    );
    if (!hasCandidates) {
      return;
    }

    runningRef.current = true;
    setAutoIdentifying(true);

    try {
      const summary = await processAutoIdentifyParkingQueue({
        items: latestItems,
        getLatestItem: (id) =>
          (parkedPhotosRef?.current || []).find((p) => p.id === id) || null,
        isWifiReady: () => canAutoIdentifyOnWifi(),
        shouldContinue: () =>
          mountedRef.current &&
          canRunAiRef.current &&
          !manualBusyRef.current &&
          !rateLimitedRef.current,
        skipIds: transientSkipIdsRef.current,
        identifyItem: (item) => callbacksRef.current.identifyItem(item),
        onStartItem: (id) => {
          if (mountedRef.current) {
            setCurrentlyIdentifyingId(id);
          }
        },
        onFinishItem: () => {
          if (mountedRef.current) {
            setCurrentlyIdentifyingId(null);
          }
        },
        onMoveToGarage: async (item, aiResult, locInfo) => {
          await callbacksRef.current.onMoveToGarage?.(item, aiResult, locInfo);
        },
        onMarkUncertain: async (item, aiResult, locInfo) => {
          await callbacksRef.current.onMarkUncertain?.(item, aiResult, locInfo);
        },
        onMarkRejected: async (item, aiResult, locInfo) => {
          await callbacksRef.current.onMarkRejected?.(item, aiResult, locInfo);
        },
        onNetworkError: async (item, aiResult, locInfo) => {
          await callbacksRef.current.onNetworkError?.(item, aiResult, locInfo);
        },
        onRateLimit: async (item, aiResult, locInfo) => {
          rateLimitedRef.current = true;
          await callbacksRef.current.onRateLimit?.(item, aiResult, locInfo);
        },
        onApiError: async (item) => {
          transientSkipIdsRef.current.add(item.id);
        },
      });

      if (mountedRef.current) {
        callbacksRef.current.onQueueCompleted?.(summary);
      }
    } finally {
      runningRef.current = false;
      if (mountedRef.current) {
        setCurrentlyIdentifyingId(null);
        setAutoIdentifying(false);
      }
    }
  }, [parkedPhotos, parkedPhotosRef]);

  // Listen to browser online / offline / navigator.connection change events
  useEffect(() => {
    mountedRef.current = true;

    const handleNetworkReadyEvent = () => {
      transientSkipIdsRef.current.clear();
      if (canAutoIdentifyOnWifi()) {
        void runAutoIdentifyQueue();
      }
    };

    const netConnection =
      typeof navigator !== 'undefined'
        ? navigator.connection ||
          navigator.mozConnection ||
          navigator.webkitConnection
        : null;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleNetworkReadyEvent);
    }
    netConnection?.addEventListener?.('change', handleNetworkReadyEvent);

    return () => {
      mountedRef.current = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleNetworkReadyEvent);
      }
      netConnection?.removeEventListener?.('change', handleNetworkReadyEvent);
    };
  }, [runAutoIdentifyQueue]);

  // Trigger whenever parked photos, auth availability, or manual busy state changes while on Wi-Fi
  const eligibleCount = parkedPhotos.filter(
    (item) =>
      item?.id &&
      (item.aiBase64 || item.photoDataUrl) &&
      isNeverIdentifiedMachine(item)
  ).length;

  useEffect(() => {
    if (eligibleCount > 0 && canRunAi && !manualBusy && canAutoIdentifyOnWifi()) {
      void runAutoIdentifyQueue();
    }
  }, [eligibleCount, canRunAi, manualBusy, runAutoIdentifyQueue]);

  return {
    currentlyIdentifyingId,
    autoIdentifying,
    triggerAutoIdentifyCheck: runAutoIdentifyQueue,
  };
}
