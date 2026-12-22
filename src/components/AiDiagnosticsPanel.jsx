import React, { useEffect, useState } from 'react';
import {
  VISUAL_CLUE_LABELS,
  normalizeAiDiagnostics,
} from '../categories.js';

const CONFIDENCE_STYLES = {
  high: {
    label: 'high',
    badgeClass:
      'bg-emerald-500/15 text-emerald-500 border-emerald-500/40',
    dotClass: 'bg-emerald-500',
  },
  medium: {
    label: 'medium',
    badgeClass:
      'bg-amber-500/15 text-amber-500 border-amber-500/40',
    dotClass: 'bg-amber-500',
  },
  low: {
    label: 'low',
    badgeClass:
      'bg-red-500/15 text-red-500 border-red-500/40',
    dotClass: 'bg-red-500',
  },
};

function hasTokenCounts(entry) {
  if (!entry || typeof entry !== 'object') return false;
  return (
    typeof entry.promptTokenCount === 'number' ||
    typeof entry.candidatesTokenCount === 'number' ||
    typeof entry.thoughtsTokenCount === 'number' ||
    typeof entry.totalTokenCount === 'number'
  );
}

function TokenMetricsRow({ label, model, entry, dataAttr }) {
  if (!hasTokenCounts(entry)) return null;
  return (
    <div
      {...(dataAttr ? { [dataAttr]: 'true' } : {})}
      className="flex items-center justify-between gap-2 flex-wrap text-[0.71rem] leading-[1.35]"
    >
      <span className="font-bold text-muted">
        {label}
        {model ? (
          <>
            {' '}
            <code className="px-1 py-0.5 rounded-[5px] bg-elevated text-ink text-[0.66rem] font-extrabold">
              {model}
            </code>
          </>
        ) : null}
      </span>
      <span className="inline-flex items-center gap-1.5 flex-wrap justify-end tabular-nums font-bold text-ink/90">
        {typeof entry.promptTokenCount === 'number' && (
          <span>
            <span className="text-muted font-semibold">in:</span>{' '}
            {entry.promptTokenCount.toLocaleString('sk-SK')}
          </span>
        )}
        {typeof entry.candidatesTokenCount === 'number' && (
          <span>
            <span className="text-muted font-semibold">out:</span>{' '}
            {entry.candidatesTokenCount.toLocaleString('sk-SK')}
          </span>
        )}
        {typeof entry.thoughtsTokenCount === 'number' && (
          <span className="text-amber-400">
            <span className="opacity-80 font-semibold">think:</span>{' '}
            {entry.thoughtsTokenCount.toLocaleString('sk-SK')}
          </span>
        )}
        {typeof entry.totalTokenCount === 'number' && (
          <span className="text-heading font-extrabold">
            ({entry.totalTokenCount.toLocaleString('sk-SK')})
          </span>
        )}
      </span>
    </div>
  );
}

export default function AiDiagnosticsPanel({
  source,
  resetKey = '',
  className = '',
  onOpenCardsStudio = null,
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  const diag = normalizeAiDiagnostics(source);
  if (!diag) return null;

  const confMeta = CONFIDENCE_STYLES[diag.confidence] || CONFIDENCE_STYLES.medium;
  const step1Usage = diag.tokenUsage?.step1 || null;
  const step2Usage = diag.tokenUsage?.step2 || null;
  const webSearchUsage = diag.tokenUsage?.legoWebSearch || null;
  const totalUsage = diag.tokenUsage?.total || null;
  const resolvedStep1Model = diag.step1Model || step1Usage?.model || null;
  const hasStep2Info = diag.step2Model !== undefined || step2Usage !== null;
  const resolvedStep2Model =
    typeof diag.step2Model === 'string' && diag.step2Model
      ? diag.step2Model
      : typeof step2Usage?.model === 'string' && step2Usage.model
      ? step2Usage.model
      : null;
  const showHybridModels = Boolean(resolvedStep1Model && hasStep2Info);
  const showTokenUsage = Boolean(
    hasTokenCounts(step1Usage) ||
      hasTokenCounts(step2Usage) ||
      hasTokenCounts(webSearchUsage) ||
      hasTokenCounts(totalUsage)
  );
  const clueEntries = diag.visualCluesDetails
    ? Object.entries(VISUAL_CLUE_LABELS)
        .map(([key, label]) => ({
          key,
          label,
          value: diag.visualCluesDetails[key],
        }))
        .filter((item) => Boolean(item.value))
    : [];

  return (
    <div
      data-ai-diagnostics="true"
      className={`w-full text-left ${className}`.trim()}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full rounded-[14px] bg-elevated/80 border border-highest/80 px-3 py-2 flex items-center justify-between gap-2 text-[0.76rem] font-extrabold text-muted hover:text-ink cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            className="w-3.5 h-3.5 shrink-0 opacity-85"
            aria-hidden="true"
          >
            <circle
              cx="8.8"
              cy="8.8"
              r="5.6"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M13 13l4 4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <span>AI Diagnostika</span>
          {diag.escalated && (
            <span className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-400/35 text-[0.64rem] font-black leading-none">
              Eskalované
            </span>
          )}
        </span>
        <span
          aria-hidden="true"
          className={`text-[0.72rem] leading-none transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          data-ai-diagnostics-body="true"
          className="mt-1.5 rounded-[16px] bg-app border border-elevated px-3 py-2.5 flex flex-col gap-2 text-[0.76rem] select-text"
        >
          {showHybridModels ? (
            <div
              data-ai-pipeline-models="true"
              className="flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                  Model Krok 1
                </span>
                <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                  <code
                    data-ai-step1-model={resolvedStep1Model}
                    className="px-2 py-0.5 rounded-[8px] bg-elevated text-ink text-[0.73rem] font-extrabold"
                  >
                    {resolvedStep1Model}
                  </code>
                  {step1Usage?.thinkingLevel && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/35 text-[0.64rem] font-black leading-none">
                      thinking: {step1Usage.thinkingLevel}
                    </span>
                  )}
                  {diag.escalated && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-400/40 text-[0.68rem] font-black">
                      (Eskalované)
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                  Model Krok 2
                </span>
                <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                  {resolvedStep2Model ? (
                    <code
                      data-ai-step2-model={resolvedStep2Model}
                      className="px-2 py-0.5 rounded-[8px] bg-elevated text-ink text-[0.73rem] font-extrabold"
                    >
                      {resolvedStep2Model}
                    </code>
                  ) : (
                    <span
                      data-ai-step2-model="skipped"
                      className="px-2 py-0.5 rounded-full bg-elevated text-muted text-[0.68rem] font-bold"
                    >
                      Preskočené
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Model
              </span>
              <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                <code className="px-2 py-0.5 rounded-[8px] bg-elevated text-ink text-[0.74rem] font-extrabold">
                  {diag.modelUsed}
                </code>
                {diag.escalated && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-400/40 text-[0.68rem] font-black">
                    (Eskalované)
                  </span>
                )}
              </div>
            </div>
          )}

          {showTokenUsage && (
            <div
              data-ai-token-usage="true"
              className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Spotreba tokenov
              </span>
              <TokenMetricsRow
                label="Krok 1"
                model={resolvedStep1Model}
                entry={step1Usage}
                dataAttr="data-ai-step1-tokens"
              />
              <TokenMetricsRow
                label="Krok 1b"
                model={webSearchUsage?.model || null}
                entry={webSearchUsage}
                dataAttr="data-ai-web-search-tokens"
              />
              <TokenMetricsRow
                label="Krok 2"
                model={resolvedStep2Model}
                entry={step2Usage}
                dataAttr="data-ai-step2-tokens"
              />
              {hasTokenCounts(totalUsage) &&
                (hasTokenCounts(step2Usage) || hasTokenCounts(webSearchUsage)) && (
                  <div className="pt-1 mt-0.5 border-t border-elevated/60">
                    <TokenMetricsRow
                      label="Celkom"
                      model={null}
                      entry={totalUsage}
                      dataAttr="data-ai-total-tokens"
                    />
                  </div>
                )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
              Istota
            </span>
            <span
              data-ai-confidence={diag.confidence}
              className={`px-2 py-0.5 rounded-full border text-[0.72rem] font-black inline-flex items-center gap-1.5 ${confMeta.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${confMeta.dotClass}`}
              />
              <span>{confMeta.label}</span>
            </span>
          </div>

          {diag.confidenceBreakdown && (
            <div
              data-ai-confidence-breakdown="true"
              className="flex items-center justify-between gap-2 flex-wrap"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Rozdelená istota
              </span>
              <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                {[
                  {
                    key: 'typeConfidence',
                    label: 'Typ',
                    attr: 'data-ai-type-confidence',
                    value: diag.confidenceBreakdown.typeConfidence,
                  },
                  {
                    key: 'brandConfidence',
                    label: 'Značka',
                    attr: 'data-ai-brand-confidence',
                    value: diag.confidenceBreakdown.brandConfidence,
                  },
                  {
                    key: 'modelConfidence',
                    label: 'Model',
                    attr: 'data-ai-model-confidence',
                    value: diag.confidenceBreakdown.modelConfidence,
                  },
                ].map((item) => {
                  const style =
                    CONFIDENCE_STYLES[item.value] || CONFIDENCE_STYLES.low;
                  return (
                    <span
                      key={item.key}
                      {...{ [item.attr]: item.value }}
                      className={`px-1.5 py-0.5 rounded-full border text-[0.66rem] font-extrabold inline-flex items-center gap-1 ${style.badgeClass}`}
                    >
                      <span className="opacity-80">{item.label}:</span>
                      <span>{style.label}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {diag.inputImages && (
            <div
              data-ai-focus-crop={diag.inputImages.focusCropUsed ? 'true' : 'false'}
              data-ai-secondary-photo={
                diag.inputImages.hasSecondaryPhoto ? 'true' : 'false'
              }
              className="flex items-center justify-between gap-2 flex-wrap"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                {diag.inputImages.hasSecondaryPhoto
                  ? 'Vstup (2 fotky)'
                  : 'Vstup (Focus Crop)'}
              </span>
              <span className="text-[0.72rem] font-extrabold text-ink text-right">
                {diag.inputImages.hasSecondaryPhoto ? (
                  <>
                    <span className="text-sky-400">2 uhly ✓</span>
                    {typeof diag.inputImages.mainImageKb === 'number' &&
                    typeof diag.inputImages.secondaryImageKb === 'number'
                      ? ` • ${diag.inputImages.mainImageKb} KB + ${diag.inputImages.secondaryImageKb} KB`
                      : ''}
                    {diag.inputImages.isAmbiguityRetry
                      ? diag.inputImages.freeRetryGranted
                        ? ' • opravný (zadarmo)'
                        : ' • opravný'
                      : ''}
                  </>
                ) : diag.inputImages.focusCropUsed ? (
                  <>
                    <span className="text-emerald-500">Focus Crop ✓</span>
                    {typeof diag.inputImages.mainImageKb === 'number' &&
                    typeof diag.inputImages.cropImageKb === 'number'
                      ? ` • ${diag.inputImages.mainImageKb} KB + ${diag.inputImages.cropImageKb} KB`
                      : ''}
                  </>
                ) : (
                  <>
                    <span className="text-muted">Bez výrezu</span>
                    {typeof diag.inputImages.mainImageKb === 'number'
                      ? ` • ${diag.inputImages.mainImageKb} KB`
                      : ''}
                  </>
                )}
              </span>
            </div>
          )}

          {Array.isArray(diag.visibleText) && (
            <div
              data-ai-visible-text="true"
              className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Prečítané nápisy (visibleText)
              </span>
              {diag.visibleText.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {diag.visibleText.map((txt, idx) => (
                    <code
                      key={`${txt}-${idx}`}
                      className="px-1.5 py-0.5 rounded-[7px] bg-elevated border border-highest/70 text-[0.71rem] font-extrabold text-ink"
                    >
                      {txt}
                    </code>
                  ))}
                </div>
              ) : (
                <span className="text-[0.72rem] font-semibold text-muted">
                  Žiadne čitateľné nápisy
                </span>
              )}
            </div>
          )}

          {Array.isArray(diag.candidateModels) &&
            diag.candidateModels.length > 0 && (
              <div
                data-ai-candidate-models="true"
                className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1"
              >
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-amber-500">
                  Kandidátske modely (candidateModels)
                </span>
                <ul className="m-0 pl-4 flex flex-col gap-1 text-[0.72rem] leading-[1.35] text-ink/90 break-words">
                  {diag.candidateModels.map((cand, idx) => (
                    <li key={`${cand.name}-${idx}`}>
                      <strong className="font-extrabold text-heading">
                        {cand.name}
                      </strong>
                      {cand.hint ? (
                        <span className="text-muted font-semibold">
                          {' '}
                          — {cand.hint}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}

          {(diag.rebrickableStatus ||
            diag.rebrickableRateLimited ||
            diag.rebrickableLocalHit ||
            diag.rebrickableCacheHit) && (
            <div
              data-ai-rebrickable="true"
              data-ai-rebrickable-status={diag.rebrickableStatus || ''}
              data-ai-rebrickable-rate-limited={
                diag.rebrickableRateLimited ||
                diag.rebrickableStatus === 'rate_limited'
                  ? 'true'
                  : 'false'
              }
              className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                  Rebrickable katalóg
                </span>
                <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                  {diag.rebrickableLocalHit && (
                    <span
                      data-ai-rebrickable-local-hit="true"
                      className="px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/40 text-[0.66rem] font-black"
                    >
                      Lokálny katalóg ✓
                    </span>
                  )}
                  {diag.rebrickableCacheHit && (
                    <span
                      data-ai-rebrickable-cache-hit="true"
                      className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/40 text-[0.66rem] font-black"
                    >
                      Firestore cache ✓
                    </span>
                  )}
                  {diag.rebrickableLookupSource === 'live_api' && (
                    <span
                      data-ai-rebrickable-live-api="true"
                      className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/40 text-[0.66rem] font-black"
                    >
                      Živé API
                    </span>
                  )}
                  {diag.rebrickableLookupSource === 'mixed' && (
                    <span
                      data-ai-rebrickable-live-api="true"
                      className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/40 text-[0.66rem] font-black"
                    >
                      Lokálny/Cache + Živé API
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[0.68rem] font-black ${
                      diag.rebrickableRateLimited ||
                      diag.rebrickableStatus === 'rate_limited'
                        ? 'bg-red-500/15 text-red-400 border-red-500/40'
                        : diag.rebrickableStatus === 'matched'
                        ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40'
                        : diag.rebrickableStatus === 'error'
                        ? 'bg-red-500/15 text-red-400 border-red-500/40'
                        : 'bg-amber-500/15 text-amber-500 border-amber-500/40'
                    }`}
                  >
                    {diag.rebrickableRateLimited ||
                    diag.rebrickableStatus === 'rate_limited'
                      ? 'HTTP 429 – Rate limit (zastavené)'
                      : diag.rebrickableStatus === 'matched'
                      ? 'Overené ✓'
                      : diag.rebrickableStatus === 'candidates'
                      ? 'Kandidáti'
                      : diag.rebrickableStatus === 'skipped_no_key'
                      ? 'Bez API kľúča'
                      : diag.rebrickableStatus === 'error'
                      ? 'Chyba API'
                      : 'Bez zhody'}
                  </span>
                </div>
              </div>
              {diag.rebrickableLookupSource && (
                <div
                  data-ai-rebrickable-lookup-source={diag.rebrickableLookupSource}
                  className="text-[0.69rem] font-semibold text-muted break-words"
                >
                  Zdroj lookupu:{' '}
                  <strong className="text-ink">
                    {diag.rebrickableLookupSource === 'local'
                      ? 'Lokálny katalóg (JSON)'
                      : diag.rebrickableLookupSource === 'firestore_cache'
                      ? 'Firestore cache'
                      : diag.rebrickableLookupSource === 'mixed'
                      ? 'Lokálny/Cache + Živé API'
                      : diag.rebrickableLookupSource === 'live_api'
                      ? 'Živé Rebrickable API'
                      : 'Bez sieťového volania'}
                  </strong>
                  {typeof diag.rebrickableRequestCount === 'number'
                    ? ` (${diag.rebrickableRequestCount} API req)`
                    : ''}
                </div>
              )}
              {(diag.rebrickableQuery || diag.rebrickableFilters?.search) && (
                <div
                  data-ai-rebrickable-search="true"
                  className="text-[0.69rem] font-semibold text-muted break-words"
                >
                  Hľadanie (search):{' '}
                  <code className="px-1.5 py-0.5 rounded-[6px] bg-elevated text-ink font-extrabold">
                    {diag.rebrickableQuery || diag.rebrickableFilters?.search}
                  </code>
                </div>
              )}
              {Array.isArray(diag.rebrickableCheckedSetNums) &&
                diag.rebrickableCheckedSetNums.length > 0 && (
                  <div
                    data-ai-rebrickable-checked-sets="true"
                    className="flex items-center flex-wrap gap-1 text-[0.69rem] font-semibold text-muted"
                  >
                    <span>Priamo overované sety:</span>
                    {diag.rebrickableCheckedSetNums.map((setNum, idx) => (
                      <code
                        key={`${setNum}-${idx}`}
                        className="px-1.5 py-0.5 rounded-[6px] bg-elevated border border-highest/70 text-[0.69rem] font-extrabold text-ink"
                      >
                        {setNum}
                      </code>
                    ))}
                  </div>
                )}
              {diag.rebrickableFilters &&
                typeof diag.rebrickableFilters === 'object' &&
                Object.keys(diag.rebrickableFilters).length > 0 && (
                  <div className="text-[0.69rem] font-semibold text-muted break-words">
                    Filtre:{' '}
                    <code>
                      {Object.entries(diag.rebrickableFilters)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(', ')}
                    </code>
                  </div>
                )}
            </div>
          )}

          {diag.legoWebSearch && (
            <div
              data-ai-lego-web-search="true"
              data-ai-lego-web-search-used={diag.legoWebSearch.used ? 'true' : 'false'}
              data-ai-lego-web-search-timeout={
                typeof diag.legoWebSearch.timeoutAppliedMs === 'number'
                  ? String(diag.legoWebSearch.timeoutAppliedMs)
                  : ''
              }
              className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-sky-400">
                  LEGO Web Search (Google Grounding)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[0.68rem] font-black ${
                    diag.legoWebSearch.verifiedSetNum
                      ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40'
                      : diag.legoWebSearch.status === 'timeout' ||
                        diag.legoWebSearch.status === 'error'
                      ? 'bg-red-500/15 text-red-400 border-red-500/40'
                      : 'bg-amber-500/15 text-amber-500 border-amber-500/40'
                  }`}
                >
                  {diag.legoWebSearch.verifiedSetNum
                    ? 'Overené v Rebrickable ✓'
                    : diag.legoWebSearch.status === 'candidates'
                    ? 'Kandidáti v Rebrickable'
                    : diag.legoWebSearch.status === 'skipped_budget'
                    ? 'Preskočené (časový limit)'
                    : diag.legoWebSearch.status === 'timeout'
                    ? 'Timeout'
                    : diag.legoWebSearch.status === 'unverified'
                    ? 'Neoverené v Rebrickable'
                    : diag.legoWebSearch.used
                    ? 'Použité'
                    : 'Nepoužité'}
                  {typeof diag.legoWebSearch.durationMs === 'number'
                    ? ` • ${diag.legoWebSearch.durationMs} ms`
                    : ''}
                  {typeof diag.legoWebSearch.timeoutAppliedMs === 'number' &&
                  diag.legoWebSearch.timeoutAppliedMs > 0
                    ? ` / limit ${diag.legoWebSearch.timeoutAppliedMs} ms`
                    : ''}
                </span>
              </div>

              {(diag.legoWebSearch.retried ||
                diag.legoWebSearch.fallbackModelUsed ||
                diag.legoWebSearch.status === 'skipped_budget') && (
                <div
                  data-ai-lego-web-search-retry="true"
                  className="flex items-center flex-wrap gap-1 text-[0.69rem] font-bold"
                >
                  {diag.legoWebSearch.retried && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40 font-extrabold">
                      Retry ({diag.legoWebSearch.retryCount || 1}×)
                    </span>
                  )}
                  {diag.legoWebSearch.fallbackModelUsed &&
                    diag.legoWebSearch.modelUsed && (
                      <span
                        data-ai-lego-web-search-fallback-model={diag.legoWebSearch.modelUsed}
                        className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-400/40 font-extrabold"
                      >
                        Fallback model: {diag.legoWebSearch.modelUsed}
                      </span>
                    )}
                  {diag.legoWebSearch.retryReason && (
                    <span className="text-muted">
                      ({diag.legoWebSearch.retryReason})
                    </span>
                  )}
                  {diag.legoWebSearch.status === 'skipped_budget' && (
                    <span className="text-muted">
                      {diag.legoWebSearch.skipReason ||
                        (typeof diag.legoWebSearch.budgetRemainingMs === 'number'
                          ? `Zostávalo ${(diag.legoWebSearch.budgetRemainingMs / 1000).toFixed(1)} s pred Krokom 2`
                          : 'Nedostatok času pred Krokom 2')}
                    </span>
                  )}
                </div>
              )}

              {Array.isArray(diag.legoWebSearch.candidateSetNums) &&
                diag.legoWebSearch.candidateSetNums.length > 0 && (
                  <div className="flex items-center flex-wrap gap-1">
                    <span className="text-[0.7rem] font-bold text-muted mr-0.5">
                      Kandidáti setov:
                    </span>
                    {diag.legoWebSearch.candidateSetNums.map((setNum, idx) => (
                      <code
                        key={`${setNum}-${idx}`}
                        className="px-1.5 py-0.5 rounded-[7px] bg-elevated border border-highest/70 text-[0.7rem] font-extrabold text-ink"
                      >
                        {setNum}
                      </code>
                    ))}
                  </div>
                )}

              {diag.legoWebSearch.verifiedSetNum && (
                <div className="text-[0.72rem] font-bold text-ink/90 break-words">
                  <span>Rebrickable API: </span>
                  <strong className="text-heading">
                    {diag.legoWebSearch.verifiedSetNum}
                    {diag.legoWebSearch.verifiedSetName
                      ? ` – ${diag.legoWebSearch.verifiedSetName}`
                      : ''}
                    {diag.legoWebSearch.verifiedSetYear
                      ? ` (${diag.legoWebSearch.verifiedSetYear})`
                      : ''}
                  </strong>
                  {diag.legoWebSearch.verifiedSetUrl && (
                    <>
                      {' '}
                      <a
                        href={diag.legoWebSearch.verifiedSetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-400 underline font-extrabold"
                      >
                        rebrickable.com ↗
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {typeof diag.step2BudgetRemainingMs === 'number' && (
            <div
              data-ai-step2-budget="true"
              className="pt-1.5 border-t border-elevated/80 flex items-center justify-between gap-2 flex-wrap"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Rozpočet pred Krokom 2
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[0.68rem] font-black ${
                  diag.step2BudgetRemainingMs >= 20000
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40'
                    : diag.step2BudgetRemainingMs >= 14000
                    ? 'bg-amber-500/15 text-amber-500 border-amber-500/40'
                    : 'bg-red-500/15 text-red-400 border-red-500/40'
                }`}
              >
                {(diag.step2BudgetRemainingMs / 1000).toFixed(1)} s (
                {diag.step2BudgetRemainingMs} ms)
              </span>
            </div>
          )}

          {(clueEntries.length > 0 || diag.visualClues) && (
            <div className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1.5">
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Čo AI videla (visualClues)
              </span>
              {clueEntries.length > 0 ? (
                <dl className="m-0 flex flex-col gap-1">
                  {clueEntries.map((item) => (
                    <div
                      key={item.key}
                      className="text-[0.75rem] leading-[1.38] text-ink/90 break-words"
                    >
                      <dt className="inline font-extrabold text-muted">
                        {item.label}:{' '}
                      </dt>
                      <dd className="inline m-0 font-semibold text-ink/90">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="m-0 text-[0.75rem] font-semibold leading-[1.38] text-ink/90 whitespace-pre-line break-words">
                  {diag.visualClues}
                </p>
              )}
            </div>
          )}

          {diag.deterministicOverride && (
            <div
              data-ai-deterministic-override="true"
              className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1"
            >
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-sky-400">
                Deterministická oprava kategórie
              </span>
              <div className="text-[0.73rem] font-bold leading-[1.35] text-ink/90 break-words">
                {diag.deterministicOverride.targetGroup ? (
                  <span>
                    Skupina → <code>{diag.deterministicOverride.targetGroup}</code>
                  </span>
                ) : (
                  <span>
                    {diag.deterministicOverride.fromCategory ||
                      diag.deterministicOverride.fromSubcategoryId}{' '}
                    →{' '}
                    <strong>
                      {diag.deterministicOverride.toCategory ||
                        diag.deterministicOverride.toSubcategoryId}
                    </strong>
                    {diag.deterministicOverride.toSubcategoryId
                      ? ` (${diag.deterministicOverride.toSubcategoryId})`
                      : ''}
                  </span>
                )}
              </div>
              {diag.deterministicOverride.reason && (
                <span className="text-[0.71rem] font-semibold text-muted break-words">
                  {diag.deterministicOverride.reason}
                </span>
              )}
            </div>
          )}

          {Array.isArray(diag.diagnosticNotes) &&
            diag.diagnosticNotes.length > 0 && (() => {
              const maxTokensNotes = diag.diagnosticNotes.filter((n) =>
                /MAX_TOKENS/i.test(n)
              );
              return (
                <div className="pt-1.5 border-t border-elevated/80 flex flex-col gap-1">
                  {maxTokensNotes.length > 0 && (
                    <div
                      data-ai-max-tokens-warning="true"
                      className="rounded-[10px] bg-red-500/12 border border-red-500/40 px-2.5 py-1.5 flex flex-col gap-0.5 mb-0.5"
                    >
                      <span className="text-[0.68rem] font-black uppercase tracking-[0.04em] text-red-400">
                        Upozornenie: Limit tokenov (MAX_TOKENS)
                      </span>
                      {maxTokensNotes.map((note, idx) => (
                        <span
                          key={`mt-${idx}`}
                          className="text-[0.72rem] font-bold leading-[1.35] text-ink/95 break-words"
                        >
                          {note}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-amber-500">
                    Poznámky k výberu modelu / eskalácii
                  </span>
                  <ul className="m-0 pl-4 flex flex-col gap-0.5 text-[0.72rem] font-semibold leading-[1.35] text-muted break-words">
                    {diag.diagnosticNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              );
            })()}

          {typeof onOpenCardsStudio === 'function' && (
            <div className="pt-2 border-t border-elevated/80 flex items-center justify-between gap-2">
              <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                Admin / Dev nástroj
              </span>
              <button
                type="button"
                data-btn-open-cards-studio="diagnostics"
                onClick={onOpenCardsStudio}
                className="px-2.5 py-1 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[#FFF6E0] text-[0.7rem] font-black cursor-pointer active:translate-y-[1px]"
              >
                🎨 Štúdio kariet
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
