import React, { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_GROUPS,
  getGroupById,
  normalizeTaxonomyPair,
  resolveSubcategoryById,
  normalizeAlternativeSubcategories,
  sanitizeCandidateModelList,
  buildCandidateSelectionUpdate,
  getMachineEntries,
  normalizeMachineStats,
  normalizeLegoMetadata,
} from '../categories.js';
import {
  MACHINE_CARD_BY_ID,
  classifyMachineSizeTier,
  getMachineSizeTierInfo,
  isEligibleForCrew,
  machineMatchesSlot,
  normalizeCardRarity,
} from '../cards.js';
import { getCategoryVisual } from '../icons.js';
import {
  getGeminiApiKey,
  getDailyQuotaSnapshot,
  validateGeminiApiKey,
  setGeminiApiKey,
} from '../gemini.js';
import { COLOR_PRESETS, isToyRecord } from '../utils/garageHelpers.js';
import { computeDHashFromDataUrl } from '../utils/imageHash.js';
import { prepareMachineImagePair } from '../exif-gps.js';
import SvgIcon from './SvgIcon.jsx';
import FilterBar from './FilterBar.jsx';
import AiDiagnosticsPanel from './AiDiagnosticsPanel.jsx';
import CollectibleCard, { LOCKED_CARD_BACK_SRC } from './CollectibleCard.jsx';

const MAX_REVEAL_HISTORY = 48;
const completedRevealKeys = new Set();
const vibratedRevealKeys = new Set();

function rememberBoundedKey(store, key) {
  if (!key) return;
  if (store.has(key)) return;
  store.add(key);
  if (store.size > MAX_REVEAL_HISTORY) {
    const oldest = store.values().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
}

export function resetCardRevealHistoryForTests() {
  completedRevealKeys.clear();
  vibratedRevealKeys.clear();
}

export function getRevealHapticPattern(isNewCard) {
  return isNewCard ? [30, 40, 60] : 35;
}

export function triggerCardRevealHaptic(
  isNewCard,
  nav = typeof navigator !== 'undefined' ? navigator : null
) {
  if (!nav || typeof nav.vibrate !== 'function') return false;
  try {
    nav.vibrate?.(getRevealHapticPattern(Boolean(isNewCard)));
    return true;
  } catch {
    return false;
  }
}

function prefersReducedMotionNow() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Odvodí zberateľskú kartu rozpoznaného reálneho stroja pre 3D reveal efekt v AnalyzeModal.
 * Pre hračky/LEGO, chybové stavy alebo úpravu existujúceho záznamu vráti `null`.
 */
export function resolveRecognizedCardReveal(
  draft,
  machines = [],
  existingMatch = null
) {
  if (!draft || typeof draft !== 'object') return null;
  if (draft.analyzing) return null;
  if (draft.isEditingExisting && !draft.isReidentifying) return null;
  if (
    draft.mode === 'api-error' ||
    draft.mode === 'rate-limit' ||
    draft.mode === 'missing-key'
  ) {
    return null;
  }
  const isRecognized =
    (draft.mode === 'gemini' || draft.reviewMode === 'confirm') &&
    draft.isMachine !== false &&
    draft.status !== 'not_a_machine' &&
    draft.status !== 'screen_or_picture' &&
    draft.status !== 'blurry' &&
    (typeof draft.confidence !== 'number' || draft.confidence >= 0.45);
  if (!isRecognized) return null;
  if (isToyRecord(draft) || draft.isToyOrModel) return null;

  const resolvedSub = resolveSubcategoryById(
    draft.subcategoryId || draft.subcategoryIcon || draft.category
  );
  const normalizedDraft = resolvedSub
    ? {
        ...draft,
        category: resolvedSub.name,
        subcategoryId: resolvedSub.subcategoryId,
        subcategoryIcon: resolvedSub.icon,
      }
    : draft;

  const tierInfo = getMachineSizeTierInfo(normalizedDraft);
  if (!tierInfo?.cardId) return null;
  const card = MACHINE_CARD_BY_ID.get(tierInfo.cardId);
  if (!card) return null;

  const slot = card.slots?.[0];
  let existingCardCount = 0;
  if (Array.isArray(machines) && machines.length > 0 && slot) {
    for (const machine of machines) {
      if (draft.isReidentifying && draft.existingId && machine?.id === draft.existingId) {
        continue;
      }
      if (
        isEligibleForCrew(machine) &&
        machineMatchesSlot(machine, slot) &&
        classifyMachineSizeTier(machine, card.archetypeId) === card.sizeClass
      ) {
        existingCardCount += 1;
      }
    }
  }
  if (existingMatch && !draft.isReidentifying) {
    const matchCount = Math.max(1, getMachineEntries(existingMatch).length);
    existingCardCount = Math.max(existingCardCount, matchCount);
  }

  const isNewCard = existingCardCount === 0;
  const tier = normalizeCardRarity(card.rarity ?? card.tier);

  return {
    card,
    tier,
    tierInfo,
    isNewCard,
    existingCardCount,
    previewCount: existingCardCount + 1,
  };
}

function CardRevealShowcase({ reveal, sessionKey }) {
  const cardId = reveal?.card?.id || '';
  const isNewCard = Boolean(reveal?.isNewCard);
  const tier = reveal?.tier || 'bronze';
  const revealKey = cardId ? `${sessionKey || 'draft'}:${cardId}` : '';

  const [activeAnimKey, setActiveAnimKey] = useState(() =>
    revealKey && !prefersReducedMotionNow() && !completedRevealKeys.has(revealKey)
      ? revealKey
      : null
  );

  useEffect(() => {
    if (!revealKey) {
      setActiveAnimKey(null);
      return undefined;
    }
    if (completedRevealKeys.has(revealKey)) {
      setActiveAnimKey(null);
      return undefined;
    }
    if (!vibratedRevealKeys.has(revealKey)) {
      rememberBoundedKey(vibratedRevealKeys, revealKey);
      triggerCardRevealHaptic(isNewCard);
    }
    if (prefersReducedMotionNow()) {
      rememberBoundedKey(completedRevealKeys, revealKey);
      setActiveAnimKey(null);
      return undefined;
    }
    setActiveAnimKey(revealKey);
    const settleMs = isNewCard ? 820 : 690;
    const timer = window.setTimeout(() => {
      rememberBoundedKey(completedRevealKeys, revealKey);
      setActiveAnimKey((prev) => (prev === revealKey ? null : prev));
    }, settleMs);
    return () => window.clearTimeout(timer);
  }, [revealKey, isNewCard]);

  if (!reveal?.card) return null;

  const isAnimating = activeAnimKey === revealKey;
  const flipperAnimClass = isAnimating
    ? isNewCard
      ? 'card-reveal-flipper--new'
      : 'card-reveal-flipper--duplicate'
    : '';
  const sweepAnimClass = isAnimating
    ? isNewCard
      ? 'card-reveal-sweep-beam--new'
      : 'card-reveal-sweep-beam--duplicate'
    : '';
  const auraAnimClass = isAnimating
    ? isNewCard
      ? 'card-reveal-aura--active'
      : 'card-reveal-aura--duplicate'
    : '';

  return (
    <div
      data-card-reveal-showcase="true"
      data-reveal-card-id={reveal.card.id}
      data-reveal-tier={tier}
      data-reveal-new={isNewCard ? 'true' : 'false'}
      data-reveal-animated={isAnimating ? 'true' : 'false'}
      className={`glass-vault-panel card-reveal-stage card-reveal-stage--${tier} w-full rounded-[22px] p-3 flex items-center gap-3.5 text-left`}
    >
      <div className="card-reveal-scene relative w-[98px] sm:w-[112px] shrink-0 overflow-visible">
        <div
          aria-hidden="true"
          data-card-reveal-aura="true"
          className={`card-reveal-aura ${auraAnimClass}`.trim()}
        />
        <div
          key={revealKey}
          data-card-reveal-flipper="true"
          className={`card-reveal-flipper ${flipperAnimClass}`.trim()}
        >
          <div
            aria-hidden="true"
            data-card-reveal-back="true"
            className="card-reveal-face card-reveal-face--back"
          >
            <img
              src={LOCKED_CARD_BACK_SRC}
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              className="w-full h-full object-cover object-center block pointer-events-none"
            />
          </div>
          <div
            data-card-reveal-front="true"
            className="card-reveal-face card-reveal-face--front"
          >
            <CollectibleCard
              card={reveal.card}
              count={reveal.previewCount}
              previewUnlocked={true}
              interactive={false}
              enableTilt={!isAnimating}
              className="w-full h-full cursor-default"
            />
            <div
              aria-hidden="true"
              data-card-reveal-sweep="true"
              className="card-reveal-sweep-layer"
            >
              <span
                className={`card-reveal-sweep-beam ${sweepAnimClass}`.trim()}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 min-w-0 flex flex-col items-start gap-1">
        {isNewCard ? (
          <span
            data-card-reveal-new-badge="true"
            className={`card-reveal-new-badge ${
              isAnimating ? 'card-reveal-new-badge--animated' : ''
            } font-hangar-heading inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[0.68rem] font-bold uppercase tracking-[0.08em]`.trim()}
          >
            <span aria-hidden="true">★</span>
            <span>NOVÁ KARTA</span>
          </span>
        ) : (
          <span
            data-card-reveal-duplicate-badge="true"
            className="font-hangar-num tabular-nums inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-ink/90 text-[0.66rem] font-bold uppercase tracking-[0.06em]"
          >
            <span>V ALBUME</span>
            <span>•</span>
            <span>{reveal.previewCount}×</span>
          </span>
        )}

        <div className="font-hangar-heading text-[0.98rem] font-bold text-heading leading-tight break-words">
          {reveal.card.categoryTitle}
        </div>

        {reveal.card.specBadge && (
          <div className="font-hangar-num tabular-nums text-[0.74rem] font-semibold text-[#F5C451] leading-snug">
            {reveal.card.specBadge}
          </div>
        )}

        <p className="m-0 text-[0.74rem] font-medium text-muted leading-[1.35]">
          {isNewCard
            ? 'Prvý úlovok tejto zberateľskej karty do tvojho albumu!'
            : 'Túto kartu už máš v zbierke — pridá sa ďalší úlovok.'}
        </p>
      </div>
    </div>
  );
}

function KidConfirmScreen({
  draft,
  machines = [],
  existingMatch,
  onUpdateDraft,
  onConfirmSave,
  onAddSecondaryPhoto,
  saving = false,
  onRetake,
  onClose,
}) {
  const [isEditingName, setIsEditingName] = useState(false);

  const currentSub =
    resolveSubcategoryById(draft.subcategoryId || draft.subcategoryIcon || draft.category) ||
    resolveSubcategoryById('Špeciálne stroje');
  const [initialPrimarySubId, setInitialPrimarySubId] = useState(
    () => currentSub?.subcategoryId || 'sub-specialne-stroje'
  );

  useEffect(() => {
    setIsEditingName(false);
    const resolved =
      resolveSubcategoryById(draft.subcategoryId || draft.subcategoryIcon || draft.category) ||
      resolveSubcategoryById('Špeciálne stroje');
    setInitialPrimarySubId(resolved?.subcategoryId || 'sub-specialne-stroje');
  }, [draft._sessionToken]);

  const machineName = (draft.exactName || 'pracovný stroj').trim();
  const catVisual = getCategoryVisual(draft.category || 'Špeciálne stroje');
  const existingCount = existingMatch ? getMachineEntries(existingMatch).length : 0;
  const isToyDraft = isToyRecord(draft);
  const legoMeta = isToyDraft
    ? normalizeLegoMetadata(draft, { isToyOrModel: true })
    : { legoInfo: null };
  const cardReveal = useMemo(
    () => resolveRecognizedCardReveal(draft, machines, existingMatch),
    [draft, machines, existingMatch]
  );

  const candidateModels = useMemo(
    () => sanitizeCandidateModelList(draft?.candidateModels, 4),
    [draft?.candidateModels]
  );
  const hasCandidateModels = candidateModels.length >= 2;
  const candidateBrandLabel = String(
    draft?.brand || draft?.toyManufacturer || (legoMeta.legoInfo ? 'LEGO' : '')
  ).trim();

  const typeConfidence =
    draft?.confidenceBreakdown?.typeConfidence ||
    draft?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
    null;
  const brandConfidence =
    draft?.confidenceBreakdown?.brandConfidence ||
    draft?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
    null;
  const isAmbiguous = Boolean(
    (typeConfidence && typeConfidence !== 'high') ||
      brandConfidence === 'low' ||
      hasCandidateModels ||
      Boolean(draft?.photoTip)
  );
  const hasSecondaryPhoto = Boolean(draft?.secondaryPhotoDataUrl);
  const secondaryRejectedByAi = Boolean(
    hasSecondaryPhoto && draft?.bothPhotosValidMachine === false
  );
  const canUseFreeRetry = Boolean(
    isAmbiguous && !draft?.ambiguityRetryUsed && !hasSecondaryPhoto
  );

  const quickCategoryOptions = useMemo(() => {
    if (typeConfidence === 'high') return [];
    const primary = resolveSubcategoryById(initialPrimarySubId) || currentSub;
    if (!primary) return [];

    const validAlternatives = normalizeAlternativeSubcategories(
      draft.alternativeSubcategories,
      primary.subcategoryId,
      2
    );

    const shouldShow =
      typeConfidence === 'low' || validAlternatives.length > 0;
    if (!shouldShow) return [];

    const ids = [primary.subcategoryId, ...validAlternatives];

    // Pri nízkej istote bez alternatív doplň 1–2 príbuzné podkategórie zo rovnakej skupiny
    if (ids.length < 2 && typeConfidence === 'low') {
      const groupObj = getGroupById(primary.groupId);
      for (const sub of groupObj?.subcategories || []) {
        if (!ids.includes(sub.icon)) {
          ids.push(sub.icon);
          if (ids.length >= 3) break;
        }
      }
    }

    return ids
      .slice(0, 3)
      .map((id) => resolveSubcategoryById(id))
      .filter(Boolean);
  }, [
    typeConfidence,
    initialPrimarySubId,
    currentSub,
    draft.alternativeSubcategories,
  ]);

  const handleQuickSelectSubcategory = (sub) => {
    if (!sub) return;
    onUpdateDraft?.({
      group: sub.groupId,
      groupId: sub.groupId,
      category: sub.name,
      subcategoryId: sub.subcategoryId,
      subcategoryIcon: sub.icon,
      categoryEmoji: isToyDraft ? '🧸' : sub.emoji || '🚜',
    });
  };

  return (
    <main
      aria-label="Potvrdenie rozpoznaného stroja"
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] py-4 flex items-center justify-center"
    >
      <div
        id="kid-confirm-card"
        className="w-full bg-surface rounded-[28px] p-5 flex flex-col items-center text-center gap-3.5 surface-card-shadow"
      >
        <div className="relative w-full aspect-[4/3] rounded-[22px] overflow-hidden bg-[#0c0f14]">
          <img
            src={draft.photoDataUrl}
            alt={machineName}
            className="w-full h-full object-cover block"
          />
          <span
            style={{
              backgroundColor: catVisual.bg,
              color: catVisual.text,
              boxShadow: `0 3px 0 ${catVisual.ledge}`,
            }}
            className="absolute left-3 bottom-3 rounded-full py-1.5 pr-3 pl-2 text-[0.82rem] font-black inline-flex items-center gap-1.5"
          >
            <SvgIcon html={catVisual.iconHtml} className="w-5 h-5" />
            <span>{catVisual.label}</span>
          </span>
          {hasSecondaryPhoto && !secondaryRejectedByAi && (
            <span className="absolute right-3 bottom-3 rounded-full px-2.5 py-1 bg-black/75 text-white text-[0.72rem] font-black backdrop-blur-sm">
              2 fotky ✓
            </span>
          )}
        </div>

        {cardReveal && (
          <CardRevealShowcase
            reveal={cardReveal}
            sessionKey={draft._sessionToken || draft.existingId || machineName}
          />
        )}

        {hasSecondaryPhoto && (
          <div
            data-secondary-photo-preview="true"
            className="w-full grid grid-cols-2 gap-2"
          >
            <div className="relative aspect-[4/3] rounded-[14px] overflow-hidden bg-[#0c0f14] border border-highest">
              <img
                src={draft.photoDataUrl}
                alt="1. fotka stroja"
                className="w-full h-full object-cover block"
              />
              <span className="absolute left-1.5 bottom-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[0.66rem] font-black">
                1. fotka
              </span>
            </div>
            <div
              className={`relative aspect-[4/3] rounded-[14px] overflow-hidden bg-[#0c0f14] border-2 ${
                secondaryRejectedByAi ? 'border-amber-400/80 opacity-70' : 'border-sky-400'
              }`}
            >
              <img
                src={draft.secondaryPhotoDataUrl}
                alt="2. fotka stroja (iný uhol)"
                className="w-full h-full object-cover block"
              />
              <span className="absolute left-1.5 bottom-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[0.66rem] font-black">
                {secondaryRejectedByAi ? '2. fotka (neuloží sa)' : '2. uhol ✓'}
              </span>
            </div>
          </div>
        )}

        {isEditingName ? (
          <div className="w-full mt-1 flex flex-col gap-1.5 text-left">
            <label
              htmlFor="input-kid-confirm-name"
              className="text-[0.7rem] font-extrabold uppercase tracking-[0.04em] text-muted text-center"
            >
              Upraviť názov stroja pred uložením
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="input-kid-confirm-name"
                type="text"
                autoFocus
                value={draft.exactName || ''}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  onUpdateDraft?.({ exactName: nextVal, name: nextVal });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setIsEditingName(false);
                  }
                }}
                placeholder="napr. Yanmar ViO80, JCB 4CX..."
                className="flex-1 min-w-0 border-2 border-brand-yellow rounded-[14px] bg-app text-ink px-3 py-2 text-[0.98rem] font-black outline-none select-text text-center"
              />
              <button
                id="btn-kid-edit-name-done"
                type="button"
                onClick={() => setIsEditingName(false)}
                aria-label="Potvrdiť upravený názov"
                className="shrink-0 h-[42px] px-3 border-0 rounded-[14px] bg-brand-yellow text-on-yellow text-[0.82rem] font-black cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full mt-1 flex flex-col items-center gap-1.5">
            <div className="w-full flex items-center justify-center gap-2">
              <h2 className="m-0 text-[1.42rem] font-black tracking-[-0.02em] leading-[1.2] text-ink break-words">
                Je toto {machineName}?
              </h2>
              <button
                id="btn-kid-edit-name"
                type="button"
                onClick={() => setIsEditingName(true)}
                aria-label="Upraviť názov stroja"
                title="Upraviť názov stroja"
                className="w-8 h-8 shrink-0 rounded-full bg-elevated border border-highest text-muted hover:text-ink hover:border-brand-yellow inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path
                    d="M13.6 3.4a2.1 2.1 0 0 1 3 3L7.1 15.9l-4.1 1.1 1.1-4.1L13.6 3.4Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>

            {isToyDraft && legoMeta.legoInfo && (
              <span
                data-confirm-lego-badge="true"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400/20 text-heading border border-amber-500/50 text-[0.8rem] font-black"
              >
                <span>LEGO • {legoMeta.legoInfo}</span>
              </span>
            )}
          </div>
        )}

        {existingMatch && (
          <div className="w-full rounded-[16px] px-3 py-2 bg-brand-yellow/15 border border-brand-yellow/45 text-[0.8rem] font-extrabold text-heading">
            Tento model už máš v garáži ({existingCount}×) — táto fotka sa pridá
            do jeho galérie!
          </div>
        )}

        <p className="m-0 text-[0.9rem] font-bold leading-[1.4] text-muted">
          {draft.retryHint ||
            (hasSecondaryPhoto && !secondaryRejectedByAi
              ? 'Obe fotky sa uložia spolu pod tento jeden stroj v garáži!'
              : 'Ak je to správny stroj, uložme ho do tvojej garáže!')}
        </p>

        {draft.secondaryPhotoWarning && (
          <div
            data-secondary-photo-warning="true"
            className="w-full rounded-[16px] px-3 py-2 bg-amber-500/15 border border-amber-500/45 text-[0.78rem] font-extrabold text-heading text-left"
          >
            ⚠️ {draft.secondaryPhotoWarning}
          </div>
        )}

        <AiDiagnosticsPanel
          source={draft}
          resetKey={draft._sessionToken || draft.exactName || ''}
        />

        {quickCategoryOptions.length >= 2 && (
          <div
            data-quick-category-picker="true"
            className="w-full rounded-[20px] bg-elevated/75 border border-highest/80 p-3 flex flex-col gap-2 text-left"
          >
            <span className="text-[0.72rem] font-extrabold uppercase tracking-[0.04em] text-muted text-center">
              Vyber správnu kategóriu pred uložením
            </span>
            <div
              className={`grid gap-2 ${
                quickCategoryOptions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {quickCategoryOptions.map((sub) => {
                const vis = getCategoryVisual(sub.name);
                const isSelected = currentSub?.subcategoryId === sub.subcategoryId;
                return (
                  <button
                    key={sub.subcategoryId}
                    type="button"
                    data-quick-category-option={sub.subcategoryId}
                    aria-pressed={isSelected}
                    onClick={() => handleQuickSelectSubcategory(sub)}
                    style={
                      isSelected
                        ? {
                            backgroundColor: vis.bg,
                            color: vis.text,
                            boxShadow: `0 4px 0 ${vis.ledge}`,
                          }
                        : undefined
                    }
                    className={`min-h-[84px] rounded-[18px] px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all border-2 ${
                      isSelected
                        ? 'border-white/75 scale-[1.02] font-black'
                        : 'border-highest/80 bg-surface text-ink hover:border-brand-yellow/70 font-extrabold'
                    }`}
                  >
                    <SvgIcon html={vis.iconHtml} className="w-8 h-8 shrink-0" />
                    <span className="text-[0.74rem] leading-[1.18] break-words">
                      {sub.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {hasCandidateModels && (
          <div
            data-candidate-model-picker="true"
            className="w-full rounded-[20px] bg-amber-400/12 border-2 border-amber-400/55 p-3.5 flex flex-col gap-2.5 text-left"
          >
            <div className="flex flex-col gap-0.5 text-center">
              <span className="text-[0.84rem] font-black text-heading leading-snug">
                AI pozná značku{candidateBrandLabel ? ` (${candidateBrandLabel})` : ''}, ale váha medzi viacerými modelmi.
              </span>
              <span className="text-[0.74rem] font-bold text-muted">
                Vyber správny model pre uloženie do Garáže:
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {candidateModels.map((cand) => (
                <button
                  key={cand.name}
                  type="button"
                  disabled={saving}
                  data-candidate-model-option={cand.name}
                  onClick={() =>
                    onConfirmSave(buildCandidateSelectionUpdate(draft, cand))
                  }
                  className="w-full min-h-[54px] rounded-[16px] px-3.5 py-2.5 text-left flex flex-col items-start justify-center gap-0.5 cursor-pointer transition-all border-2 border-amber-400/45 bg-surface hover:border-brand-yellow active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait"
                >
                  <span className="text-[0.94rem] font-black text-heading leading-tight">
                    {cand.name}
                  </span>
                  {cand.hint && (
                    <span className="text-[0.75rem] font-bold text-muted leading-snug">
                      {cand.hint}
                    </span>
                  )}
                </button>
              ))}
              <button
                id="btn-candidate-unsure"
                type="button"
                disabled={saving}
                data-candidate-unsure="true"
                onClick={() =>
                  onConfirmSave(buildCandidateSelectionUpdate(draft, 'unsure'))
                }
                className="w-full min-h-[48px] rounded-[16px] px-3.5 py-2 text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer border border-highest bg-elevated hover:border-amber-400/70 transition-colors disabled:opacity-60 disabled:cursor-wait"
              >
                <span className="text-[0.88rem] font-black text-ink leading-tight">
                  {saving ? 'Ukladám...' : 'Nie som si istý'}
                </span>
                <span className="text-[0.71rem] font-bold text-muted leading-tight">
                  Uloží iba značku na Parkovisko — model môžeš vybrať neskôr
                </span>
              </button>
            </div>
          </div>
        )}

        {onAddSecondaryPhoto && (
          <div className="w-full flex flex-col gap-1.5">
            {isAmbiguous && draft.photoTip && (
              <div
                data-ai-photo-tip="true"
                className="w-full rounded-[16px] px-3 py-2 bg-sky-500/12 border border-sky-400/45 text-[0.78rem] font-extrabold text-ink text-left leading-[1.35]"
              >
                <span className="text-sky-400 font-black">💡 AI tip: </span>
                <span>{draft.photoTip}</span>
              </div>
            )}
            <button
              id="btn-add-secondary-photo"
              type="button"
              disabled={saving}
              onClick={onAddSecondaryPhoto}
              data-highlighted={isAmbiguous && !hasSecondaryPhoto ? 'true' : 'false'}
              className={`w-full min-h-[50px] rounded-[18px] px-3.5 py-2.5 text-[0.9rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 ${
                isAmbiguous && !hasSecondaryPhoto
                  ? 'border-2 border-sky-400 bg-sky-500/18 text-heading shadow-[0_3px_0_rgba(56,189,248,0.4)] hover:bg-sky-500/25'
                  : 'border border-highest/90 bg-elevated text-ink hover:border-brand-yellow/65'
              }`}
            >
              <SvgIcon name="ui-camera" className="w-5 h-5 shrink-0" />
              <span>
                {hasSecondaryPhoto
                  ? 'Odfotiť iný 2. uhol / bližšie'
                  : 'Pridať iný uhol / bližšie'}
              </span>
              {canUseFreeRetry && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-400/40 text-[0.66rem] font-black leading-none shrink-0">
                  1× zadarmo
                </span>
              )}
            </button>
          </div>
        )}

        <div className="w-full flex flex-col gap-2.5 mt-1">
          {!hasCandidateModels && (
            <button
              id="btn-kid-confirm-save"
              type="button"
              disabled={saving}
              onClick={() => onConfirmSave({ manuallyVerified: true })}
              className="w-full min-h-[62px] border-0 rounded-[22px] px-4 text-[1.08rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-yellow disabled:opacity-65 disabled:cursor-wait"
            >
              <SvgIcon name="ui-confirm-yes" className="w-8 h-8" />
              <span>
                {saving
                  ? 'Ukladám...'
                  : draft.isReidentifying
                  ? 'Áno, aktualizovať kartu'
                  : existingMatch
                  ? 'Áno, pridať fotku'
                  : hasSecondaryPhoto && !secondaryRejectedByAi
                  ? 'Uložiť obe fotky do garáže'
                  : 'Uložiť do garáže'}
              </span>
            </button>
          )}

          <button
            id="btn-kid-retake"
            type="button"
            onClick={onRetake}
            className="w-full min-h-[62px] border-0 rounded-[22px] px-4 text-[1.08rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-orange"
          >
            <SvgIcon name="ui-camera" className="w-8 h-8" />
            <span>Odfotiť znova</span>
          </button>

          <button
            id="btn-kid-close"
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] border-0 rounded-[16px] bg-elevated text-muted text-[0.92rem] font-extrabold cursor-pointer"
          >
            {draft.isReidentifying ? 'Späť na kartu' : 'Zrušiť'}
          </button>
        </div>
      </div>
    </main>
  );
}

function KidRetryScreen({ draft, onRetake, onClose }) {
  const isScreenOrPicture = draft.status === 'screen_or_picture';
  const isNotMachine = draft.status === 'not_a_machine';
  const reason = draft.qualityReason || '';

  let title = 'Skúsime to ešte raz!';
  if (isScreenOrPicture) {
    title = 'Stroj z obrazovky alebo obrázka!';
  } else if (reason === 'too_dark') {
    title = 'Je tu trošku tma!';
  } else if (reason === 'too_bright') {
    title = 'Príliš veľa svetla!';
  } else if (isNotMachine) {
    title = 'Hľadáme pracovný stroj!';
  } else {
    title = 'Fotka sa nám trošku rozmazala!';
  }

  const badgeIconName =
    isNotMachine || isScreenOrPicture ? 'ui-not-machine' : 'ui-retry-blurry';

  const hintText =
    (draft.retryHint || '').trim() ||
    (isScreenOrPicture
      ? 'Aha, tento stroj je len v telke alebo v knižke! Poďme odfotiť ozajstný vonku alebo tvoju hračku.'
      : isNotMachine
      ? 'Hmm, tu nevidím žiadny pracovný stroj! Skúsme spolu nájsť bager, traktor, žeriav alebo nákladiak.'
      : 'Jejda, táto fotka sa rozmazala! Podrž telefón chvíľku nehybne a cvakni stroj znova.');

  return (
    <main
      aria-label="Skúsime odfotiť znova"
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] py-4 flex items-center justify-center"
    >
      <div
        id="kid-retry-card"
        data-retry-status={draft.status || 'blurry'}
        className="w-full bg-surface rounded-[28px] p-5 flex flex-col items-center text-center gap-3.5 surface-card-shadow"
      >
        <div className="relative w-full h-44 rounded-[22px] overflow-hidden bg-elevated flex items-center justify-center">
          {draft.photoDataUrl && (
            <img
              src={draft.photoDataUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-25 blur-[2px]"
            />
          )}
          <div className="relative z-[1] w-24 h-24 rounded-[26px] bg-surface/90 p-3 flex items-center justify-center shadow-lg">
            <SvgIcon name={badgeIconName} className="w-[72px] h-[72px]" />
          </div>
        </div>

        <h2 className="m-0 mt-1 text-[1.42rem] font-black tracking-[-0.02em] leading-[1.2] text-ink">
          {title}
        </h2>
        <p
          id="kid-retry-hint-text"
          className="m-0 text-[0.92rem] font-bold leading-[1.42] text-muted break-words"
        >
          {hintText}
        </p>

        <AiDiagnosticsPanel
          source={draft}
          resetKey={draft._sessionToken || draft.status || ''}
        />

        <div className="w-full flex flex-col gap-2.5 mt-1">
          <button
            id="btn-kid-retake"
            type="button"
            onClick={onRetake}
            className="w-full min-h-[62px] border-0 rounded-[22px] px-4 text-[1.08rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-orange"
          >
            <SvgIcon name="ui-camera" className="w-8 h-8" />
            <span>Odfotiť znova</span>
          </button>

          <button
            id="btn-kid-close"
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] border-0 rounded-[16px] bg-elevated text-muted text-[0.92rem] font-extrabold cursor-pointer"
          >
            {draft.isReidentifying ? 'Späť na kartu (ponechať pôvodnú)' : 'Zavrieť'}
          </button>
        </div>
      </div>
    </main>
  );
}

function DuplicatePhotoScreen({
  draft,
  duplicateMatch,
  onDiscard,
  onReplace,
  replacing = false,
}) {
  const matchedMachine = duplicateMatch?.machine;
  const matchedEntry = duplicateMatch?.entry;
  const matchedName =
    matchedMachine?.exactName || matchedMachine?.name || 'Uložený stroj';
  const originalPhotoUrl =
    matchedEntry?.thumbUrl ||
    matchedEntry?.imageUrl ||
    matchedEntry?.photo ||
    matchedMachine?.thumbUrl ||
    matchedMachine?.imageUrl ||
    matchedMachine?.photo ||
    '';
  const distance =
    typeof duplicateMatch?.distance === 'number' ? duplicateMatch.distance : 0;
  const similarityPct = Math.max(
    0,
    Math.min(100, Math.round(((64 - distance) / 64) * 100))
  );

  return (
    <main
      aria-label="Detekcia duplicitného záberu"
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] py-4 flex items-center justify-center"
    >
      <div
        id="duplicate-photo-card"
        className="w-full bg-surface rounded-[28px] p-5 flex flex-col items-center text-center gap-3.5 surface-card-shadow"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-[0.76rem] font-black uppercase tracking-[0.04em]">
          <span>Takmer rovnaký uhol</span>
          <span>•</span>
          <span>Zhoda {similarityPct} %</span>
        </div>

        <h2 className="m-0 text-[1.36rem] font-black tracking-[-0.02em] leading-[1.2] text-ink break-words">
          Tento záber už máš v garáži!
        </h2>

        <p className="m-0 text-[0.88rem] font-bold leading-[1.42] text-muted">
          Nová fotka je takmer totožná so strojom{' '}
          <strong className="text-ink">„{matchedName}“</strong> (rozdiel{' '}
          {distance}/64 bitov). AI analýza sa nespustila, aby sme šetrili denný
          limit.
        </p>

        <div className="w-full grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <div className="relative w-full aspect-[4/3] rounded-[18px] overflow-hidden bg-[#0c0f14] border border-highest">
              {originalPhotoUrl && (
                <img
                  src={originalPhotoUrl}
                  alt={`Pôvodná fotka – ${matchedName}`}
                  className="w-full h-full object-cover block"
                />
              )}
            </div>
            <span className="text-[0.76rem] font-extrabold text-muted">
              Pôvodná fotka
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="relative w-full aspect-[4/3] rounded-[18px] overflow-hidden bg-[#0c0f14] border-2 border-brand-yellow">
              {draft.photoDataUrl && (
                <img
                  src={draft.photoDataUrl}
                  alt="Nová fotka z fotoaparátu"
                  className="w-full h-full object-cover block"
                />
              )}
            </div>
            <span className="text-[0.76rem] font-extrabold text-heading">
              Nová fotka
            </span>
          </div>
        </div>

        <div className="w-full flex flex-col gap-2.5 mt-1">
          <button
            id="btn-duplicate-replace"
            type="button"
            disabled={replacing}
            onClick={onReplace}
            className="w-full min-h-[58px] border-0 rounded-[20px] px-4 text-[1.02rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-yellow disabled:opacity-65 disabled:cursor-wait"
          >
            <SvgIcon name="ui-confirm-yes" className="w-7 h-7" />
            <span>{replacing ? 'Nahrádzam...' : 'Nahradiť pôvodnú'}</span>
          </button>

          <button
            id="btn-duplicate-discard"
            type="button"
            disabled={replacing}
            onClick={onDiscard}
            className="w-full min-h-[54px] border-0 rounded-[20px] px-4 text-[0.98rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-orange disabled:opacity-65"
          >
            <SvgIcon name="ui-trash" className="w-6 h-6" />
            <span>Zahodiť novú</span>
          </button>
        </div>
      </div>
    </main>
  );
}

function NoWifiScreen({
  draft,
  isOnline,
  parking = false,
  onParkWithoutAi,
  onContinueWithAi,
  onClose,
}) {
  const canUseMobileData = Boolean(isOnline);

  return (
    <main
      aria-label="Pripojenie bez Wi-Fi"
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] py-4 flex items-center justify-center"
    >
      <div
        id="no-wifi-card"
        className="w-full bg-surface rounded-[28px] p-5 flex flex-col items-center text-center gap-3.5 surface-card-shadow"
      >
        <div className="relative w-full aspect-[4/3] rounded-[22px] overflow-hidden bg-[#0c0f14]">
          {draft.photoDataUrl && (
            <img
              src={draft.photoDataUrl}
              alt="Odfotená fotka stroja"
              className="w-full h-full object-cover block"
            />
          )}
          <span
            className={`absolute left-3 bottom-3 rounded-full py-1.5 px-3 text-[0.78rem] font-black inline-flex items-center gap-1.5 backdrop-blur-sm ${
              canUseMobileData
                ? 'bg-sky-600/90 text-white'
                : 'bg-amber-500/95 text-[#1f1600]'
            }`}
          >
            <span>{canUseMobileData ? '📶 Mobilné dáta (bez Wi-Fi)' : '✈️ Offline (bez internetu)'}</span>
          </span>
        </div>

        <h2 className="m-0 mt-1 text-[1.35rem] font-black tracking-[-0.02em] leading-[1.2] text-heading">
          {canUseMobileData
            ? 'Nie si na Wi-Fi — odložiť fotku?'
            : 'Si bez internetu'}
        </h2>

        <p className="m-0 text-[0.9rem] font-bold leading-[1.42] text-muted">
          {canUseMobileData
            ? 'Fotku môžeš hneď bezpečne odložiť na Parkovisko bez spúšťania AI analýzy (ušetríš mobilné dáta), alebo ju rozpoznať hneď teraz cez mobilné dáta.'
            : 'Bez internetu sa AI rozpoznanie nedá spustiť. Odlož fotku aj s polohou na Parkovisko a rozpoznáme ju, keď sa pripojíš na Wi-Fi.'}
        </p>

        <div className="w-full flex flex-col gap-2.5 mt-1">
          <button
            id="btn-nowifi-park"
            type="button"
            disabled={parking}
            onClick={onParkWithoutAi}
            className="w-full min-h-[60px] border-0 rounded-[22px] px-4 text-[1.02rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-yellow disabled:opacity-65 disabled:cursor-wait"
          >
            <SvgIcon name="group-parkovisko" className="w-7 h-7" />
            <span>
              {parking ? 'Odkladám...' : 'Odložiť na Parkovisko (bez AI)'}
            </span>
          </button>

          {canUseMobileData && (
            <button
              id="btn-nowifi-continue-ai"
              type="button"
              disabled={parking}
              onClick={onContinueWithAi}
              className="w-full min-h-[54px] border-0 rounded-[20px] px-4 text-[0.96rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer btn-3d-orange disabled:opacity-65"
            >
              <SvgIcon name="ui-confirm-yes" className="w-6 h-6" />
              <span>Rozpoznať cez mobilné dáta</span>
            </button>
          )}

          <button
            id="btn-nowifi-cancel"
            type="button"
            disabled={parking}
            onClick={onClose}
            className="w-full min-h-[46px] border-0 rounded-[16px] bg-elevated text-muted text-[0.92rem] font-extrabold cursor-pointer disabled:opacity-65"
          >
            Zrušiť
          </button>
        </div>
      </div>
    </main>
  );
}

export default function AnalyzeModal({
  draft,
  machines = [],
  existingMatch,
  activeUser,
  dailyQuota,
  authBusy,
  isOnline = true,
  onUpdateDraft,
  onBack,
  onSave,
  onParkWithoutAi,
  onReplaceDuplicate,
  onAddSecondaryPhoto,
  onCancel,
  onRetake,
  onRetryAi,
  onGoogleLogin,
  onPreviewMap,
}) {
  const [inlineKey, setInlineKey] = useState(() => getGeminiApiKey());
  const [showKey, setShowKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const recognizedCardReveal = useMemo(
    () =>
      resolveRecognizedCardReveal(
        draft,
        machines,
        draft?.isReidentifying ? null : existingMatch
      ),
    [draft, machines, existingMatch]
  );

  useEffect(() => {
    setIsSaving(false);
  }, [draft?._sessionToken, draft?.existingId]);

  if (!draft) return null;

  const handlePrepareAndSave = async (draftPatch = null) => {
    if (isSaving) return;
    const cleanPatch =
      draftPatch &&
      typeof draftPatch === 'object' &&
      !('nativeEvent' in draftPatch) &&
      !('preventDefault' in draftPatch)
        ? draftPatch
        : null;
    if (cleanPatch) {
      onUpdateDraft?.(cleanPatch);
    }
    setIsSaving(true);
    try {
      const prepared = await prepareMachineImagePair(
        draft.photoDataUrl,
        draft.thumbDataUrl || ''
      );
      const imageHash =
        draft.imageHash ||
        (await computeDHashFromDataUrl(
          prepared.imageDataUrl || draft.photoDataUrl
        ));

      let secondaryMedia = {};
      if (
        draft.secondaryPhotoDataUrl &&
        draft.bothPhotosValidMachine !== false
      ) {
        const preparedSecondary = await prepareMachineImagePair(
          draft.secondaryPhotoDataUrl,
          draft.secondaryThumbDataUrl || ''
        );
        const secondaryImageHash =
          draft.secondaryImageHash ||
          (await computeDHashFromDataUrl(
            preparedSecondary.imageDataUrl || draft.secondaryPhotoDataUrl
          ));
        secondaryMedia = {
          secondaryImageDataUrl:
            preparedSecondary.imageDataUrl || draft.secondaryPhotoDataUrl,
          secondaryThumbDataUrl:
            preparedSecondary.thumbDataUrl || draft.secondaryThumbDataUrl || '',
          secondaryImageHash,
          secondaryOriginalFile: draft.secondaryOriginalFile || null,
          secondaryOriginalFileSize:
            draft.secondaryOriginalFileSize ||
            draft.secondaryOriginalFile?.size ||
            null,
          secondaryCaptureSource:
            draft.secondaryCaptureSource || draft.captureSource || null,
        };
      }

      await onSave(
        {
          ...prepared,
          imageHash,
          originalFile: draft.originalFile || null,
          originalFileSize:
            draft.originalFileSize || draft.originalFile?.size || null,
          captureSource: draft.captureSource || null,
          ...secondaryMedia,
        },
        cleanPatch
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleParkWithoutAiClick = async () => {
    if (isSaving || !onParkWithoutAi) return;
    setIsSaving(true);
    try {
      await onParkWithoutAi(draft);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReplaceDuplicate = async () => {
    if (isSaving || !draft.duplicateMatch || !onReplaceDuplicate) return;
    setIsSaving(true);
    try {
      const prepared = await prepareMachineImagePair(
        draft.photoDataUrl,
        draft.thumbDataUrl || ''
      );
      const imageHash =
        draft.imageHash ||
        (await computeDHashFromDataUrl(
          prepared.imageDataUrl || draft.photoDataUrl
        ));
      await onReplaceDuplicate(draft.duplicateMatch, {
        ...prepared,
        imageHash,
        originalFile: draft.originalFile || null,
        originalFileSize:
          draft.originalFileSize || draft.originalFile?.size || null,
        captureSource: draft.captureSource || null,
      });
    } finally {
      setIsSaving(false);
    }
  };

  if ((!draft.isEditingExisting || draft.isReidentifying) && !draft.analyzing) {
    if (draft.reviewMode === 'duplicate' && draft.duplicateMatch) {
      return (
        <DuplicatePhotoScreen
          draft={draft}
          duplicateMatch={draft.duplicateMatch}
          onDiscard={onCancel}
          onReplace={handleReplaceDuplicate}
          replacing={isSaving}
        />
      );
    }
    if (draft.reviewMode === 'no-wifi') {
      return (
        <NoWifiScreen
          draft={draft}
          isOnline={isOnline}
          parking={isSaving}
          onParkWithoutAi={handleParkWithoutAiClick}
          onContinueWithAi={onRetryAi}
          onClose={onCancel}
        />
      );
    }
    if (draft.reviewMode === 'confirm') {
      return (
        <KidConfirmScreen
          draft={draft}
          machines={machines}
          existingMatch={draft.isReidentifying ? null : existingMatch}
          onUpdateDraft={onUpdateDraft}
          onConfirmSave={handlePrepareAndSave}
          onAddSecondaryPhoto={draft.isReidentifying ? undefined : onAddSecondaryPhoto}
          saving={isSaving}
          onRetake={onRetake}
          onClose={onCancel}
        />
      );
    }
    if (
      draft.reviewMode === 'retry' &&
      draft.mode !== 'api-error' &&
      draft.mode !== 'rate-limit' &&
      draft.mode !== 'missing-key'
    ) {
      return (
        <KidRetryScreen
          draft={draft}
          onRetake={onRetake}
          onClose={onCancel}
        />
      );
    }
  }

  const resolvedTax = normalizeTaxonomyPair(
    draft.group,
    draft.category,
    draft.exactName
  );
  const selectedGroupObj =
    getGroupById(resolvedTax.group) || CATEGORY_GROUPS[0];
  const selectedSubName = resolvedTax.category;
  const isToyDraft = isToyRecord(draft);
  const showReplicaFields = Boolean(
    isToyDraft &&
      (draft.isExactReplica ||
        draft.originalMachineName ||
        draft.detailedDescription)
  );

  const isSignedIn = Boolean(activeUser);
  const hasCustomKey = Boolean(getGeminiApiKey());
  const canAutoIdentify = isSignedIn || hasCustomKey;
  const isAnalyzingNow = Boolean(draft.analyzing);
  const hasSecondaryPhoto = Boolean(draft.secondaryPhotoDataUrl);
  const formTypeConf =
    draft?.confidenceBreakdown?.typeConfidence ||
    draft?.aiDiagnostics?.confidenceBreakdown?.typeConfidence ||
    null;
  const formBrandConf =
    draft?.confidenceBreakdown?.brandConfidence ||
    draft?.aiDiagnostics?.confidenceBreakdown?.brandConfidence ||
    null;
  const isFormAmbiguous = Boolean(
    (formTypeConf && formTypeConf !== 'high') ||
      formBrandConf === 'low' ||
      Boolean(draft?.photoTip)
  );
  const canUseFormFreeRetry = Boolean(
    isFormAmbiguous && !draft?.ambiguityRetryUsed && !hasSecondaryPhoto
  );

  const cachedUserQuota =
    activeUser && dailyQuota?.uid === activeUser.uid
      ? dailyQuota
      : activeUser
      ? getDailyQuotaSnapshot(activeUser)
      : null;

  const activeQuota =
    typeof draft.remaining === 'number' || draft.unlimited
      ? {
          remaining: draft.remaining,
          limit: draft.limit || 10,
          unlimited: Boolean(draft.unlimited),
        }
      : cachedUserQuota;

  let statusLabel = 'AI rozpoznáva stroj...';
  let statusBadgeClass = 'bg-black/75 text-white';
  if (draft.isEditingExisting && !draft.isReidentifying) {
    statusLabel = '✎ Úprava údajov stroja';
  } else if (isAnalyzingNow) {
    statusLabel = hasSecondaryPhoto
      ? 'AI analyzuje obe fotky...'
      : draft.isReidentifying
      ? 'AI znova rozpoznáva stroj...'
      : 'AI rozpoznáva stroj...';
  } else if (draft.mode === 'gemini' && draft.isMachine !== false) {
    if (draft.viaServer && activeQuota) {
      statusLabel = activeQuota.unlimited
        ? '✓ Rozpoznané • Neobmedzene (∞)'
        : `✓ Rozpoznané • ${activeQuota.remaining} / ${activeQuota.limit} dnes`;
    } else {
      statusLabel = `✓ Rozpoznané (${draft.usedModel || 'Gemini AI'})`;
    }
    statusBadgeClass = 'bg-green-600/90 text-white';
  } else if (draft.mode === 'gemini' && draft.isMachine === false) {
    statusLabel = 'Nerozpoznaný stroj';
    statusBadgeClass = 'bg-amber-500/95 text-[#1f1600]';
  } else if (draft.mode === 'rate-limit') {
    statusLabel = `Denný limit vyčerpaný (0 / ${draft.limit || 10})`;
    statusBadgeClass = 'bg-red-600/95 text-white';
  } else if (draft.mode === 'missing-key' && !canAutoIdentify) {
    statusLabel = 'Prihlás sa cez Google';
    statusBadgeClass = 'bg-amber-500/95 text-[#1f1600]';
  } else if (draft.mode === 'api-error') {
    statusLabel = 'Chyba AI identifikácie';
    statusBadgeClass = 'bg-red-600/95 text-white';
  }

  const handleInlineSaveAndRetry = () => {
    const typed = inlineKey.trim();
    if (!typed && activeUser && draft.mode !== 'rate-limit') {
      onRetryAi();
      return;
    }
    const check = validateGeminiApiKey(typed);
    if (!check.valid) {
      onUpdateDraft({
        mode:
          check.reason === 'empty' && !activeUser ? 'missing-key' : 'api-error',
        errorMessage: check.message,
      });
      return;
    }
    setGeminiApiKey(check.key);
    onRetryAi();
  };

  const isValidMachineResult =
    draft.mode === 'gemini' &&
    draft.status !== 'not_a_machine' &&
    draft.status !== 'screen_or_picture' &&
    draft.status !== 'blurry' &&
    draft.isMachine !== false &&
    (typeof draft.confidence !== 'number' || draft.confidence >= 0.45);
  const canSaveDraft = Boolean(
    (draft.isEditingExisting && !draft.isReidentifying) || isValidMachineResult
  );

  return (
    <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[18px] pt-3.5 pb-[calc(24px+env(safe-area-inset-bottom,0px))] flex flex-col gap-3.5">
      <div className="relative w-full h-[210px] rounded-[24px] bg-[#0b0e13] shrink-0 overflow-hidden surface-card-shadow">
        <img
          src={draft.photoDataUrl}
          alt="Stroj"
          className="w-full h-full object-cover block"
        />
        {hasSecondaryPhoto && (
          <div className="absolute right-3 top-3 w-16 h-12 rounded-[12px] overflow-hidden border-2 border-sky-400 shadow-lg bg-[#0b0e13]">
            <img
              src={draft.secondaryPhotoDataUrl}
              alt="2. uhol"
              className="w-full h-full object-cover block"
            />
            <span className="absolute left-1 bottom-0.5 px-1 rounded bg-black/75 text-white text-[0.58rem] font-black">
              2.
            </span>
          </div>
        )}
        <div
          id="ai-status-pill"
          className={`absolute left-3 bottom-3 px-3 py-1.5 rounded-full text-[0.76rem] font-black backdrop-blur-sm ${statusBadgeClass}`}
        >
          {statusLabel}
        </div>
        <button
          id="btn-analysis-back"
          type="button"
          onClick={onBack}
          aria-label="Späť"
          className="absolute top-3 left-3 w-11 h-11 rounded-full border-0 bg-surface/90 text-ink flex items-center justify-center cursor-pointer shadow-lg"
        >
          <SvgIcon name="ui-back" className="w-7 h-7" />
        </button>
        {isAnalyzingNow && (
          <div className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-brand-yellow to-transparent shadow-[0_0_16px_3px_var(--accent-yellow)] animate-scan-beam" />
        )}
      </div>

      {!isAnalyzingNow && isValidMachineResult && recognizedCardReveal && (
        <CardRevealShowcase
          reveal={recognizedCardReveal}
          sessionKey={
            draft._sessionToken || draft.existingId || draft.exactName || 'result'
          }
        />
      )}

      {!draft.isEditingExisting && !isAnalyzingNow && onAddSecondaryPhoto && (
        <div className="flex flex-col gap-1.5">
          {draft.secondaryPhotoWarning && (
            <div
              data-secondary-photo-warning="true"
              className="rounded-[14px] px-3 py-2 bg-amber-500/15 border border-amber-500/45 text-[0.78rem] font-extrabold text-heading"
            >
              ⚠️ {draft.secondaryPhotoWarning}
            </div>
          )}
          {isFormAmbiguous && draft.photoTip && (
            <div
              data-ai-photo-tip="true"
              className="rounded-[14px] px-3 py-2 bg-sky-500/12 border border-sky-400/45 text-[0.78rem] font-extrabold text-ink leading-[1.35]"
            >
              <span className="text-sky-400 font-black">💡 AI tip: </span>
              <span>{draft.photoTip}</span>
            </div>
          )}
          <button
            id="btn-add-secondary-photo"
            type="button"
            disabled={isSaving}
            onClick={onAddSecondaryPhoto}
            data-highlighted={
              isFormAmbiguous && !hasSecondaryPhoto ? 'true' : 'false'
            }
            className={`w-full min-h-[46px] rounded-[16px] px-3.5 py-2 text-[0.86rem] font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 ${
              isFormAmbiguous && !hasSecondaryPhoto
                ? 'border-2 border-sky-400 bg-sky-500/18 text-heading shadow-[0_3px_0_rgba(56,189,248,0.4)] hover:bg-sky-500/25'
                : 'border border-highest/80 bg-surface text-ink hover:border-brand-yellow/65'
            }`}
          >
            <SvgIcon name="ui-camera" className="w-5 h-5 shrink-0" />
            <span>
              {hasSecondaryPhoto
                ? 'Odfotiť iný 2. uhol / bližšie'
                : 'Pridať iný uhol / bližšie'}
            </span>
            {canUseFormFreeRetry && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-400/40 text-[0.66rem] font-black leading-none shrink-0">
                1× zadarmo
              </span>
            )}
          </button>
        </div>
      )}

      {(!draft.isEditingExisting || draft.isReidentifying) &&
        (hasCustomKey || (isSignedIn && activeQuota)) && (
        <div
          id="daily-quota-pill"
          className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-[14px] bg-surface text-[0.78rem] font-extrabold text-muted"
        >
          <span>
            {hasCustomKey
              ? 'AI limit: Vlastný API kľúč (∞)'
              : activeQuota?.unlimited
              ? 'AI limit: Neobmedzene (∞)'
              : `AI limit: ${activeQuota?.remaining ?? 10} / ${
                  activeQuota?.limit ?? 10
                } dnes`}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[0.74rem] font-black ${
              !hasCustomKey &&
              !activeQuota?.unlimited &&
              activeQuota?.remaining === 0
                ? 'bg-red-500/20 text-badge-danger'
                : 'bg-elevated text-ink'
            }`}
          >
            {hasCustomKey
              ? 'Neobmedzene'
              : activeQuota?.unlimited
              ? 'Neobmedzene (∞)'
              : `${activeQuota?.remaining ?? 10} / ${activeQuota?.limit ?? 10}`}
          </span>
        </div>
      )}

      <section
        aria-label="Údaje o stroji"
        className="bg-surface rounded-[28px] p-4 flex flex-col gap-3 min-w-0 max-w-full surface-card-shadow"
      >
        {/* Inline AI alert banners */}
        {(!draft.isEditingExisting || draft.isReidentifying) && !isAnalyzingNow && (
          <>
            {draft.mode === 'missing-key' && !canAutoIdentify && (
              <div
                id="ai-missing-key-box"
                className="rounded-[18px] p-3.5 flex flex-col gap-2.5 bg-elevated border-2 border-brand-yellow/50 min-w-0 max-w-full break-words"
              >
                <div className="text-[0.9rem] font-black text-heading">
                  Prihlás sa pre automatické rozpoznanie stroja
                </div>
                <p className="m-0 text-[0.8rem] font-bold leading-[1.38] text-ink select-text break-words [overflow-wrap:anywhere]">
                  {draft.errorMessage ||
                    'Prihlás sa cez Google účet (10 AI rozpoznaní denne zdarma) alebo zadaj vlastný Gemini API kľúč.'}
                </p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onGoogleLogin}
                  className="w-full min-h-[48px] border-2 border-slate-400/25 rounded-[14px] bg-white text-gray-800 shadow-[0_4px_0_#cbd5e1] text-[0.9rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer px-3.5 active:translate-y-0.5"
                >
                  <SvgIcon name="google" className="w-5 h-5" />
                  <span>
                    {authBusy
                      ? 'Prihlasujem...'
                      : 'Prihlásiť sa cez Google (10 rozpoznaní / deň)'}
                  </span>
                </button>
                <div className="flex gap-2 items-center">
                  <div className="relative flex items-center flex-1 min-w-0">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={inlineKey}
                      onChange={(e) => setInlineKey(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleInlineSaveAndRetry();
                        }
                      }}
                      placeholder="Alebo vlastný kľúč (AIza... / AQ....)"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full min-w-0 border-2 border-slate-400/30 rounded-[12px] bg-app text-ink py-2.5 pl-3 pr-11 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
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
                  <button
                    type="button"
                    onClick={handleInlineSaveAndRetry}
                    className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black cursor-pointer whitespace-nowrap btn-3d-yellow"
                  >
                    Použiť kľúč
                  </button>
                </div>
              </div>
            )}

            {draft.mode === 'rate-limit' && (
              <div
                id="ai-rate-limit-box"
                className="rounded-[18px] p-3.5 flex flex-col gap-2.5 bg-red-500/10 border-2 border-red-400/75 min-w-0 max-w-full break-words"
              >
                <div className="text-[0.9rem] font-black text-heading">
                  Denný limit AI rozpoznaní vyčerpaný (0 / {draft.limit || 10})
                </div>
                <p className="m-0 text-[0.8rem] font-bold leading-[1.38] text-ink select-text break-words [overflow-wrap:anywhere]">
                  {draft.errorMessage ||
                    'Vyčerpal si denný limit 10 AI rozpoznaní. Skús to znova zajtra alebo vlož vlastný API kľúč v nastaveniach.'}
                </p>
                <div className="flex gap-2 items-center">
                  <div className="relative flex items-center flex-1 min-w-0">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={inlineKey}
                      onChange={(e) => setInlineKey(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleInlineSaveAndRetry();
                        }
                      }}
                      placeholder="Voliteľný vlastný kľúč (AIza... / AQ....)"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full min-w-0 border-2 border-slate-400/30 rounded-[12px] bg-app text-ink py-2.5 pl-3 pr-11 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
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
                  <button
                    type="button"
                    onClick={handleInlineSaveAndRetry}
                    className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black cursor-pointer whitespace-nowrap btn-3d-yellow"
                  >
                    Použiť kľúč
                  </button>
                </div>
              </div>
            )}

            {draft.mode === 'api-error' && (
              <div
                id="ai-error-box"
                className="rounded-[18px] p-3.5 flex flex-col gap-2.5 bg-red-500/10 border-2 border-red-400/75 min-w-0 max-w-full break-words"
              >
                <div className="text-[0.9rem] font-black text-heading">
                  {isSignedIn && !hasCustomKey
                    ? 'Nepodarilo sa dokončiť AI rozpoznanie'
                    : 'Nepodarilo sa identifikovať stroj cez Gemini AI'}
                </div>
                <p className="m-0 text-[0.8rem] font-bold leading-[1.38] text-ink select-text break-words [overflow-wrap:anywhere]">
                  {draft.errorMessage ||
                    'Skontroluj platnosť API kľúča alebo pripojenie na internet.'}
                </p>
                {isSignedIn && !hasCustomKey ? (
                  <div>
                    <button
                      type="button"
                      onClick={onRetryAi}
                      className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black cursor-pointer btn-3d-yellow"
                    >
                      Skúsiť znova
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2 items-center">
                    <div className="relative flex items-center flex-1 min-w-0">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={inlineKey}
                        onChange={(e) => setInlineKey(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleInlineSaveAndRetry();
                          }
                        }}
                        placeholder="Vlastný kľúč (AIza... alebo AQ....)"
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full min-w-0 border-2 border-slate-400/30 rounded-[12px] bg-app text-ink py-2.5 pl-3 pr-11 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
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
                    <button
                      type="button"
                      onClick={handleInlineSaveAndRetry}
                      className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black cursor-pointer whitespace-nowrap btn-3d-yellow"
                    >
                      Skúsiť znova
                    </button>
                  </div>
                )}
              </div>
            )}

            {draft.mode === 'gemini' && draft.isMachine === false && (
              <div
                id="ai-not-machine-box"
                className="rounded-[18px] p-3.5 flex flex-col gap-2.5 bg-amber-500/12 border-2 border-amber-400/75 min-w-0 max-w-full break-words"
              >
                <div className="text-[0.9rem] font-black text-heading flex items-center gap-1.5">
                  <SvgIcon name="ui-not-machine" className="w-6 h-6" />
                  <span>Na fotke sa nepodarilo rozoznať pracovný stroj</span>
                </div>
                <p className="m-0 text-[0.8rem] font-bold leading-[1.38] text-ink break-words [overflow-wrap:anywhere]">
                  AI na zábere rozpoznala: „
                  {draft.detectedObjectLabel || 'iný objekt'}“. Tento objekt
                  nepatrí medzi pracovné stroje. Odfoť stroj znova alebo fotku
                  zruš.
                </p>
                <div>
                  <button
                    type="button"
                    onClick={onRetake}
                    className="border-0 rounded-[12px] px-3.5 py-2.5 text-[0.82rem] font-black inline-flex items-center gap-1.5 cursor-pointer btn-3d-yellow"
                  >
                    <SvgIcon name="ui-camera" className="w-[18px] h-[18px]" />
                    <span>Odfotiť inú fotku</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Prepínač Skutočný stroj / Hračka */}
        <div className="flex flex-col gap-[5px] min-w-0">
          <label className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted">
            Zaradenie v garáži
          </label>
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            <button
              type="button"
              disabled={isAnalyzingNow}
              onClick={() =>
                onUpdateDraft({ isToyOrModel: false, isExactReplica: false })
              }
              className={`rounded-[14px] py-2.5 px-3 text-[0.84rem] font-black cursor-pointer transition border-2 ${
                !isToyDraft
                  ? 'bg-brand-yellow text-on-yellow border-transparent shadow-[0_3px_0_var(--ledge-yellow)]'
                  : 'bg-elevated text-ink border-transparent shadow-[0_3px_0_var(--pill-ledge)]'
              }`}
            >
              Skutočný stroj
            </button>
            <button
              type="button"
              disabled={isAnalyzingNow}
              onClick={() => onUpdateDraft({ isToyOrModel: true })}
              className={`rounded-[14px] py-2.5 px-3 text-[0.84rem] font-black cursor-pointer transition border-2 ${
                isToyDraft
                  ? 'bg-violet-500 text-white border-transparent shadow-[0_3px_0_#5b21b6]'
                  : 'bg-elevated text-ink border-transparent shadow-[0_3px_0_var(--pill-ledge)]'
              }`}
            >
              🧸 Hračka / model
            </button>
          </div>
        </div>

        {/* Horizontálne posúvateľný výber skupiny a podkategórie */}
        <FilterBar
          groups={CATEGORY_GROUPS}
          selectedGroupId={selectedGroupObj.id}
          selectedSubcategory={selectedSubName}
          groupLabel={
            isToyDraft
              ? 'Typ stroja (hlavná skupina)'
              : '1. Hlavná skupina stroja'
          }
          subcategoryLabel={
            isToyDraft
              ? `Podkategória hračky (${selectedGroupObj.label})`
              : `2. Podkategória (${selectedGroupObj.label})`
          }
          onSelectGroup={(gId) => {
            if (isAnalyzingNow) return;
            const gObj = getGroupById(gId);
            if (!gObj) return;
            onUpdateDraft({
              group: gObj.id,
              category: gObj.subcategories[0].name,
            });
          }}
          onSelectSubcategory={(catName) => {
            if (isAnalyzingNow) return;
            const resolved = normalizeTaxonomyPair(selectedGroupObj.id, catName);
            onUpdateDraft({
              group: resolved.group,
              category: resolved.category,
            });
          }}
        />

        {/* Názov */}
        <div className="flex flex-col gap-[5px] min-w-0">
          <label
            htmlFor="input-draft-exact-name"
            className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
          >
            {isToyDraft
              ? 'Názov hračky / makety (značka a model)'
              : 'Názov stroja (iba značka a model)'}
          </label>
          <input
            id="input-draft-exact-name"
            type="text"
            disabled={isAnalyzingNow}
            value={draft.exactName || ''}
            onChange={(e) => onUpdateDraft({ exactName: e.target.value })}
            placeholder={
              isAnalyzingNow
                ? 'AI rozpoznáva stroj...'
                : isToyDraft
                ? 'napr. Bruder JCB 4CX alebo Wacker Neuson'
                : 'napr. JCB 4CX, Komatsu PC138US, Wacker Neuson'
            }
            className="w-full border-2 border-elevated rounded-[14px] bg-app text-heading px-3.5 py-2.5 text-[0.98rem] font-black outline-none focus:border-brand-yellow select-text"
          />
        </div>

        {/* Polia pre hračky */}
        {isToyDraft && (() => {
          const draftLego = normalizeLegoMetadata(draft, { isToyOrModel: true });
          const isLegoToyDraft = /\blego\b/i.test(
            `${draft.toyManufacturer || ''} ${draft.exactName || ''} ${draft.name || ''}`
          );
          const updateLegoDraft = (patch) => {
            const nextRaw = { ...draft, ...patch };
            const recomputed = normalizeLegoMetadata(nextRaw, { isToyOrModel: true });
            onUpdateDraft({
              ...patch,
              legoInfo: recomputed.legoInfo,
            });
          };

          return (
            <>
              {isLegoToyDraft && draftLego.legoInfo && (
                <div className="flex items-center gap-2">
                  <span
                    data-form-lego-badge="true"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400/20 text-heading border border-amber-500/50 text-[0.78rem] font-black"
                  >
                    <span>LEGO • {draftLego.legoInfo}</span>
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-[5px] min-w-0">
                  <label
                    htmlFor="input-draft-toy-manufacturer"
                    className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                  >
                    Výrobca hračky
                  </label>
                  <input
                    id="input-draft-toy-manufacturer"
                    type="text"
                    value={draft.toyManufacturer || ''}
                    onChange={(e) =>
                      updateLegoDraft({ toyManufacturer: e.target.value })
                    }
                    placeholder="napr. Bruder, SIKU, LEGO"
                    className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                  />
                </div>
                <div className="flex flex-col gap-[5px] min-w-0">
                  <label
                    htmlFor="input-draft-toy-dimensions"
                    className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                  >
                    Rozmery hračky
                  </label>
                  <input
                    id="input-draft-toy-dimensions"
                    type="text"
                    value={draft.toyDimensions || ''}
                    onChange={(e) =>
                      onUpdateDraft({ toyDimensions: e.target.value })
                    }
                    placeholder="napr. 1:16 • 41 × 17 × 25 cm"
                    className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                  />
                </div>
              </div>

              {isLegoToyDraft && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-[5px] min-w-0">
                    <label
                      htmlFor="input-draft-lego-series"
                      className="text-[0.7rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                    >
                      LEGO séria
                    </label>
                    <input
                      id="input-draft-lego-series"
                      type="text"
                      value={draft.legoSeries || ''}
                      onChange={(e) =>
                        updateLegoDraft({ legoSeries: e.target.value || null })
                      }
                      placeholder="City, Technic"
                      className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-2.5 py-2 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
                    />
                  </div>
                  <div className="flex flex-col gap-[5px] min-w-0">
                    <label
                      htmlFor="input-draft-lego-set"
                      className="text-[0.7rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                    >
                      Číslo setu
                    </label>
                    <input
                      id="input-draft-lego-set"
                      type="text"
                      inputMode="numeric"
                      value={draft.legoSetNumber || ''}
                      onChange={(e) =>
                        updateLegoDraft({ legoSetNumber: e.target.value || null })
                      }
                      placeholder="60420"
                      className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-2.5 py-2 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
                    />
                  </div>
                  <div className="flex flex-col gap-[5px] min-w-0">
                    <label
                      htmlFor="input-draft-lego-year"
                      className="text-[0.7rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                    >
                      Rok
                    </label>
                    <input
                      id="input-draft-lego-year"
                      type="text"
                      inputMode="numeric"
                      value={draft.legoReleaseYear ?? ''}
                      onChange={(e) =>
                        updateLegoDraft({ legoReleaseYear: e.target.value || null })
                      }
                      placeholder="2026"
                      className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-2.5 py-2 text-[0.84rem] font-bold outline-none focus:border-brand-yellow select-text"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-[5px] min-w-0">
                <label
                  htmlFor="input-draft-original-name"
                  className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                >
                  Názov originálu (pri presnej replike)
                </label>
                <input
                  id="input-draft-original-name"
                  type="text"
                  value={draft.originalMachineName || ''}
                  onChange={(e) =>
                    onUpdateDraft({
                      originalMachineName: e.target.value,
                      isExactReplica: Boolean(e.target.value.trim()),
                    })
                  }
                  placeholder="napr. JCB 3CX Eco (nechaj prázdne pri bežnej hračke)"
                  className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                />
              </div>
            </>
          );
        })()}

        {/* Farba */}
        <div className="flex flex-col gap-[5px] min-w-0">
          <label
            htmlFor="input-draft-color-name"
            className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
          >
            {isToyDraft ? 'Farba hračky' : 'Farba stroja'}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="input-draft-color-hex"
              type="color"
              value={draft.colorHex || '#FFB800'}
              onChange={(e) => onUpdateDraft({ colorHex: e.target.value })}
              aria-label="Vzorka farby"
              className="w-11 h-11 rounded-[12px] border-2 border-elevated bg-app p-1 cursor-pointer shrink-0"
            />
            <input
              id="input-draft-color-name"
              type="text"
              value={draft.colorName || ''}
              onChange={(e) => onUpdateDraft({ colorName: e.target.value })}
              placeholder={
                isAnalyzingNow
                  ? 'Zisťujem farbu...'
                  : 'napr. Stavebná žltá s čiernou'
              }
              className="flex-1 min-w-0 border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2.5 text-[0.88rem] font-bold outline-none focus:border-brand-yellow select-text"
            />
          </div>
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            {COLOR_PRESETS.map((cp) => (
              <button
                key={cp.hex}
                type="button"
                title={cp.name}
                onClick={() =>
                  onUpdateDraft({ colorHex: cp.hex, colorName: cp.name })
                }
                style={{ backgroundColor: cp.hex }}
                className="w-7 h-7 rounded-full border-2 border-white/30 cursor-pointer transition-transform active:scale-90"
              />
            ))}
          </div>
        </div>

        {/* Pozícia GPS (iba pre reálne stroje) */}
        {!isToyDraft && (
          <div className="flex flex-col gap-[5px] min-w-0">
            <label
              htmlFor="input-draft-location"
              className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
            >
              Pozícia nálezu
            </label>
            <div className="flex items-center gap-2 bg-app border-2 border-elevated rounded-[14px] px-2.5 py-1.5">
              <SvgIcon name="ui-map-pin" className="w-5 h-5" />
              <input
                id="input-draft-location"
                type="text"
                value={draft.location || ''}
                onChange={(e) =>
                  onUpdateDraft({
                    location: e.target.value,
                    gpsSource: 'Upravené',
                  })
                }
                className="flex-1 min-w-0 border-0 bg-transparent text-ink text-[0.86rem] font-bold outline-none select-text"
              />
              <span className="text-[0.7rem] font-extrabold text-muted shrink-0">
                {draft.gpsSource || 'GPS'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onPreviewMap({
                    exactName: draft.exactName,
                    photo: draft.photoDataUrl,
                    location: draft.location,
                    lat: draft.lat,
                    lng: draft.lng,
                    gpsSource: draft.gpsSource,
                    colorHex: draft.colorHex,
                  })
                }
                className="border-0 rounded-[10px] bg-brand-yellow text-on-yellow px-2.5 py-1 text-[0.75rem] font-black cursor-pointer whitespace-nowrap"
              >
                Mapa
              </button>
            </div>
          </div>
        )}

        {/* Popisy */}
        <div className="flex flex-col gap-[5px] min-w-0">
          <label
            htmlFor="input-draft-short-desc"
            className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
          >
            Stručný popis
          </label>
          <textarea
            id="input-draft-short-desc"
            rows={2}
            value={draft.shortDescription || ''}
            onChange={(e) =>
              onUpdateDraft({ shortDescription: e.target.value })
            }
            placeholder={
              isAnalyzingNow
                ? 'Generujem stručný popis...'
                : isToyDraft
                ? 'napr. Hračkársky traktor bager s pohyblivou lyžicou...'
                : 'napr. Traktor bager alebo pásové rýpadlo v akcii...'
            }
            className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow resize-y select-text"
          />
        </div>

        {(!isToyDraft || showReplicaFields) && (
          <div className="flex flex-col gap-[5px] min-w-0">
            <label
              htmlFor="input-draft-detailed-desc"
              className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
            >
              {isToyDraft
                ? 'O skutočnom stroji (pri replike)'
                : 'Detailnejšia charakteristika'}
            </label>
            <textarea
              id="input-draft-detailed-desc"
              rows={3}
              value={draft.detailedDescription || ''}
              onChange={(e) =>
                onUpdateDraft({ detailedDescription: e.target.value })
              }
              placeholder={
                isAnalyzingNow
                  ? 'Generujem detailnú charakteristiku...'
                  : isToyDraft
                  ? 'Krátka zaujímavosť o skutočnej predlohe...'
                  : 'Podrobnejší opis častí stroja a práce na stavbe...'
              }
              className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow resize-y select-text"
            />
          </div>
        )}

        {/* Technické údaje reálnych strojov */}
        {!isToyDraft && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-[5px] min-w-0">
                <label
                  htmlFor="input-draft-chassis"
                  className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                >
                  Podvozok
                </label>
                <input
                  id="input-draft-chassis"
                  type="text"
                  value={draft.chassis || ''}
                  onChange={(e) => onUpdateDraft({ chassis: e.target.value })}
                  placeholder="napr. Kolesový 4x4 / Pásy"
                  className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                />
              </div>
              <div className="flex flex-col gap-[5px] min-w-0">
                <label
                  htmlFor="input-draft-weight"
                  className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
                >
                  Hmotnosť
                </label>
                <input
                  id="input-draft-weight"
                  type="text"
                  value={draft.weight || ''}
                  onChange={(e) => onUpdateDraft({ weight: e.target.value })}
                  placeholder="napr. 8 500 kg"
                  className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
                />
              </div>
            </div>

            <div className="flex flex-col gap-[5px] min-w-0">
              <label
                htmlFor="input-draft-capacity"
                className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted"
              >
                Výkon / Nosnosť / Dosah
              </label>
              <input
                id="input-draft-capacity"
                type="text"
                value={draft.capacityOrReach || ''}
                onChange={(e) =>
                  onUpdateDraft({ capacityOrReach: e.target.value })
                }
                placeholder="napr. Dosah 6 m / Objem 8 m³"
                className="w-full border-2 border-elevated rounded-[14px] bg-app text-ink px-3 py-2 text-[0.86rem] font-bold outline-none focus:border-brand-yellow select-text"
              />
            </div>

            {(() => {
              const draftStats = normalizeMachineStats(draft.stats, {
                isToy: false,
                category: draft.category,
              });
              if (draftStats.length === 0) return null;
              return (
                <div className="flex flex-col gap-2 min-w-0">
                  <span className="text-[0.73rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                    Porovnávacie atribúty (hodnota a hviezdičky)
                  </span>
                  <div className="flex flex-col gap-2">
                    {draftStats.map((stat, idx) => (
                      <div
                        key={`${stat.key || idx}-${stat.label}`}
                        className="flex items-center gap-2 bg-app border-2 border-elevated rounded-[14px] px-2.5 py-1.5"
                      >
                        <span className="text-[0.76rem] font-extrabold text-muted shrink-0 max-w-[38%] truncate">
                          {stat.label}
                        </span>
                        <input
                          type="text"
                          aria-label={`Hodnota atribútu ${stat.label}`}
                          value={stat.value}
                          onChange={(e) => {
                            const nextStats = draftStats.map((s, sIdx) =>
                              sIdx === idx ? { ...s, value: e.target.value } : s
                            );
                            onUpdateDraft({ stats: nextStats });
                          }}
                          className="flex-1 min-w-0 border-0 bg-transparent text-ink text-[0.84rem] font-black outline-none select-text"
                        />
                        <select
                          aria-label={`Hviezdičky atribútu ${stat.label}`}
                          value={stat.stars}
                          onChange={(e) => {
                            const stars = Math.max(
                              1,
                              Math.min(5, Number(e.target.value) || 3)
                            );
                            const nextStats = draftStats.map((s, sIdx) =>
                              sIdx === idx ? { ...s, stars } : s
                            );
                            onUpdateDraft({ stats: nextStats });
                          }}
                          className="border border-elevated rounded-[10px] bg-surface text-brand-yellow px-1.5 py-1 text-[0.78rem] font-black outline-none shrink-0"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {'★'.repeat(n)} ({n})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </>
        )}

        {!draft.isEditingExisting && existingMatch && canSaveDraft && (
          <div className="rounded-[16px] px-3.5 py-2.5 bg-brand-yellow/15 border border-brand-yellow/45 text-[0.8rem] font-extrabold text-heading">
            Model „{existingMatch.exactName}“ už máš v garáži (
            {getMachineEntries(existingMatch).length}×) — táto fotka a jej poloha
            sa pridajú do jeho galérie.
          </div>
        )}

        {!isAnalyzingNow && (
          <AiDiagnosticsPanel
            source={draft}
            resetKey={draft._sessionToken || draft.existingId || ''}
          />
        )}

        {/* Akčné tlačidlo dole */}
        {isAnalyzingNow ? (
          <button
            id="btn-save-machine"
            type="button"
            disabled
            className="w-full min-h-[62px] border-0 rounded-[22px] text-[1.08rem] font-black btn-3d-orange opacity-65 cursor-not-allowed mt-1"
          >
            AI rozpoznáva stroj...
          </button>
        ) : !canSaveDraft ? (
          <button
            id="btn-cancel-draft"
            type="button"
            onClick={onCancel}
            className="w-full min-h-[54px] border-0 rounded-[20px] bg-elevated text-ink text-[1rem] font-black cursor-pointer mt-1"
          >
            Zrušiť
          </button>
        ) : (
          <button
            id="btn-save-machine"
            type="button"
            disabled={isSaving}
            onClick={handlePrepareAndSave}
            className="w-full min-h-[64px] border-0 rounded-[22px] px-5 text-[1.12rem] font-black inline-flex items-center justify-center gap-2.5 cursor-pointer btn-3d-orange disabled:opacity-65 disabled:cursor-wait mt-1"
          >
            <SvgIcon name="ui-confirm-yes" className="w-8 h-8" />
            <span>
              {isSaving
                ? 'Ukladám...'
                : draft.isEditingExisting
                ? 'Uložiť zmeny'
                : existingMatch
                ? 'Pridať do galérie stroja'
                : 'Uložiť do garáže'}
            </span>
          </button>
        )}
      </section>
    </main>
  );
}
