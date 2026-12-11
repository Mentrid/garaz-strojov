import React, { useEffect, useMemo, useRef, useState } from 'react';
import cardsManifest from 'virtual:cards-manifest';
import { CREW_CARDS, MACHINE_CARDS, TROPHY_CARDS } from '../cards.js';
import { BUILDINGS } from '../buildings.js';
import { ALL_SUBCATEGORIES } from '../categories.js';
import {
  ANTIGRAVITY_ACTION_TYPES,
  buildStudioItems,
  exportStudioDataJson,
  exportStudioItemsMarkdown,
  generateAntigravityPrompt,
  getExpectedArtFolderForKind,
  normalizeCustomDraft,
  parseStudioImportJson,
  readCardsStudioStorage,
  slugifyStudioId,
  writeCardsStudioStorage,
} from '../utils/cardsStudio.js';

const KIND_FILTERS = [
  { id: 'all', label: 'Všetko' },
  { id: 'machine', label: 'Stroje ★' },
  { id: 'crew', label: 'Čaty ★★/★★★' },
  { id: 'building', label: 'Stavby' },
  { id: 'trophy', label: 'Trofeje' },
  { id: 'draft', label: 'Návrhy' },
];

const STATUS_FILTERS = [
  { id: 'all', label: 'Všetky' },
  { id: 'missing_art', label: 'Chýba obrázok' },
  { id: 'ready', label: 'Hotové' },
  { id: 'draft', label: 'Len návrhy' },
];

const RARITY_OPTIONS = [
  { id: 'bronze', label: 'Bronzová' },
  { id: 'silver', label: 'Strieborná' },
  { id: 'gold', label: 'Zlatá' },
  { id: 'diamond', label: 'Diamantová' },
];

function triggerTextDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  return ok;
}

export default function CardsStudioView({ onBack, onToast = null }) {
  const initialStored = useMemo(() => readCardsStudioStorage(), []);
  const [customDrafts, setCustomDrafts] = useState(() => initialStored.customDrafts);
  const [promptOverrides, setPromptOverrides] = useState(
    () => initialStored.promptOverrides
  );

  const [kindFilter, setKindFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOrphans, setShowOrphans] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [copiedKey, setCopiedKey] = useState('');

  // Modal: Generátor promptu pre Antigravity
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorAction, setGeneratorAction] = useState('add_drafts_to_code');

  // Modal: Nový / upraviť návrh karty
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState(null);
  const [draftForm, setDraftForm] = useState({
    name: '',
    draftKind: 'crew',
    rarity: 'bronze',
    emoji: '🃏',
    description: '',
    expectedArtPath: '',
    selectedSubcategoryIds: [],
  });

  const importInputRef = useRef(null);

  useEffect(() => {
    writeCardsStudioStorage({ customDrafts, promptOverrides });
  }, [customDrafts, promptOverrides]);

  const notify = (msg) => {
    if (typeof onToast === 'function') {
      onToast(msg);
    }
  };

  const studio = useMemo(
    () =>
      buildStudioItems({
        machineCards: MACHINE_CARDS,
        crewCards: CREW_CARDS,
        trophyCards: TROPHY_CARDS,
        buildings: BUILDINGS,
        categories: ALL_SUBCATEGORIES,
        fileManifest: cardsManifest,
        customDrafts,
        promptOverrides,
      }),
    [customDrafts, promptOverrides]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (statusFilter === 'missing_art') {
        if (item.artExists && item.missingMedallions.length === 0) return false;
      } else if (statusFilter === 'ready') {
        if (!item.inCode || !item.artExists || item.missingMedallions.length > 0) {
          return false;
        }
      } else if (statusFilter === 'draft') {
        if (item.inCode) return false;
      }
      if (q) {
        const hay = `${item.name} ${item.id} ${item.expectedArtPath}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [studio.items, kindFilter, statusFilter, searchQuery]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => studio.items.filter((item) => selectedIdSet.has(item.id)),
    [studio.items, selectedIdSet]
  );

  const generatedAntigravityPrompt = useMemo(
    () =>
      generateAntigravityPrompt(
        selectedItems.length > 0 ? selectedItems : filteredItems,
        generatorAction,
        { orphanFiles: studio.orphanFiles }
      ),
    [selectedItems, filteredItems, generatorAction, studio.orphanFiles]
  );

  const handleCopy = async (key, text, label = 'Text') => {
    try {
      await copyTextToClipboard(text);
      setCopiedKey(key);
      notify(`${label} skopírovaný do schránky ✓`);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1800);
    } catch {
      notify('Kopírovanie do schránky zlyhalo.');
    }
  };

  const handlePromptFieldChange = (itemId, field, value) => {
    setPromptOverrides((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] || {}),
        [field]: value,
      },
    }));
  };

  const handleResetPromptOverride = (itemId) => {
    setPromptOverrides((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    notify('Predvolené prompty boli obnovené.');
  };

  const toggleSelectItem = (itemId) => {
    setSelectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const openCreateDraftModal = () => {
    setEditingDraftId(null);
    setDraftForm({
      name: '',
      draftKind: 'crew',
      rarity: 'bronze',
      emoji: '🃏',
      description: '',
      expectedArtPath: '',
      selectedSubcategoryIds: [],
    });
    setDraftModalOpen(true);
  };

  const openEditDraftModal = (item) => {
    setEditingDraftId(item.id);
    const subIds = [];
    for (const s of item.slots || []) {
      for (const sid of s.subcategoryIds || []) {
        if (!subIds.includes(sid)) subIds.push(sid);
      }
    }
    setDraftForm({
      name: item.name || '',
      draftKind: item.draftKind || 'crew',
      rarity: item.rarity || 'bronze',
      emoji: item.emoji || '🃏',
      description: item.description || '',
      expectedArtPath: item.expectedArtPath || '',
      selectedSubcategoryIds: subIds,
    });
    setDraftModalOpen(true);
  };

  const handleSaveDraft = (e) => {
    e.preventDefault();
    const cleanName = draftForm.name.trim();
    if (!cleanName) {
      notify('Zadaj prosím názov návrhu karty.');
      return;
    }

    const folder = getExpectedArtFolderForKind(draftForm.draftKind);
    const slug = slugifyStudioId(cleanName);
    const nextId = editingDraftId || `draft-${slug}`;
    const expectedArtPath =
      draftForm.expectedArtPath.trim() ||
      `/cards/${folder}/${slug.replace(/-/g, '_')}.webp`;

    const slots =
      draftForm.draftKind === 'crew'
        ? draftForm.selectedSubcategoryIds.map((subId) => {
            const meta = ALL_SUBCATEGORIES.find((c) => c.icon === subId);
            const label = meta?.name || subId;
            return {
              id: slugifyStudioId(label),
              label,
              subcategoryIds: [subId],
              medallion: `/cards/medallions/${slugifyStudioId(label)}.png`,
            };
          })
        : [];

    const normalized = normalizeCustomDraft(
      {
        id: nextId,
        name: cleanName,
        draftKind: draftForm.draftKind,
        rarity: draftForm.rarity,
        emoji: draftForm.emoji.trim() || '🃏',
        description: draftForm.description.trim(),
        expectedArtPath,
        slots,
        updatedAt: Date.now(),
      },
      ALL_SUBCATEGORIES
    );
    if (!normalized) return;

    setCustomDrafts((prev) => {
      const idx = prev.findIndex((d) => d.id === normalized.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...normalized, createdAt: prev[idx].createdAt || Date.now() };
        return copy;
      }
      return [normalized, ...prev];
    });
    setDraftModalOpen(false);
    notify(editingDraftId ? 'Návrh karty bol upravený ✓' : 'Nový návrh karty pridaný ✓');
  };

  const handleDeleteDraft = (draftId) => {
    setCustomDrafts((prev) => prev.filter((d) => d.id !== draftId));
    setSelectedIds((prev) => prev.filter((id) => id !== draftId));
    notify('Návrh karty bol odstránený.');
  };

  const handleExportJson = () => {
    const json = exportStudioDataJson({ customDrafts, promptOverrides });
    triggerTextDownload(
      'garaz-cards-studio.json',
      json,
      'application/json;charset=utf-8'
    );
    notify('Export JSON stiahnutý ✓');
  };

  const handleImportJsonFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseStudioImportJson(text, ALL_SUBCATEGORIES);
      if (!parsed.ok) {
        notify(parsed.error || 'Import JSON zlyhal.');
        return;
      }
      setCustomDrafts((prev) => {
        const byId = new Map(prev.map((d) => [d.id, d]));
        for (const incoming of parsed.data.customDrafts) {
          byId.set(incoming.id, incoming);
        }
        return [...byId.values()];
      });
      setPromptOverrides((prev) => ({
        ...prev,
        ...parsed.data.promptOverrides,
      }));
      notify(
        `Importované: ${parsed.data.customDrafts.length} návrhov a ${
          Object.keys(parsed.data.promptOverrides).length
        } upravených promptov ✓`
      );
    } catch {
      notify('Nepodarilo sa prečítať JSON súbor.');
    }
  };

  const handleExportMarkdown = () => {
    const md = exportStudioItemsMarkdown(studio);
    triggerTextDownload(
      'garaz-cards-studio.md',
      md,
      'text/markdown;charset=utf-8'
    );
    notify('Export Markdown stiahnutý ✓');
  };

  const toggleDraftCategory = (subId) => {
    setDraftForm((prev) => {
      const exists = prev.selectedSubcategoryIds.includes(subId);
      return {
        ...prev,
        selectedSubcategoryIds: exists
          ? prev.selectedSubcategoryIds.filter((id) => id !== subId)
          : [...prev.selectedSubcategoryIds, subId],
      };
    });
  };

  return (
    <main
      aria-label="Štúdio kariet a promptov"
      data-cards-studio-view="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Horná lišta štúdia */}
      <div className="px-3.5 pt-2.5 pb-2 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            id="btn-studio-back"
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/95 border border-highest/80 text-[0.8rem] font-extrabold text-ink shadow-sm cursor-pointer active:translate-y-[1px]"
          >
            <span aria-hidden="true">←</span>
            <span>Garáž</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="m-0 text-[0.98rem] font-black text-heading truncate">
              Štúdio kariet
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/85 text-[0.65rem] font-black text-[#FFF6E0] shrink-0">
              ADMIN
            </span>
          </div>
        </div>

        {/* Nástrojová lišta: Nový návrh, Antigravity generátor, Export/Import */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-studio-add-draft="true"
            onClick={openCreateDraftModal}
            className="px-2.5 py-1.5 rounded-[12px] bg-[#f5ecd9] text-[#3A2E25] border border-[#d6b779] text-[0.72rem] font-black shadow-sm cursor-pointer active:translate-y-[1px]"
          >
            + Nový návrh
          </button>
          <button
            type="button"
            data-studio-open-generator="true"
            onClick={() => setGeneratorOpen(true)}
            className="px-2.5 py-1.5 rounded-[12px] bg-[#3A2E25] text-[#FFF6E0] border border-[#E5C170]/85 text-[0.72rem] font-black shadow-sm cursor-pointer active:translate-y-[1px]"
          >
            ⚡ Antigravity ({selectedItems.length || filteredItems.length})
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-2 py-1.5 rounded-[12px] bg-surface/90 text-ink border border-highest/80 text-[0.7rem] font-extrabold cursor-pointer"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="px-2 py-1.5 rounded-[12px] bg-surface/90 text-ink border border-highest/80 text-[0.7rem] font-extrabold cursor-pointer"
          >
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="px-2 py-1.5 rounded-[12px] bg-surface/90 text-ink border border-highest/80 text-[0.7rem] font-extrabold cursor-pointer"
          >
            Export MD
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
        </div>

        {/* Horný súhrnný panel so živými počítadlami z kódu a disku */}
        <div
          data-studio-summary="true"
          className="rounded-[16px] bg-[#f8ecd2]/95 border border-[#d6b779] px-3 py-2 shadow-sm flex flex-col gap-1.5 text-[#3A2E25]"
        >
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-[10px] bg-white/75 px-1.5 py-1 border border-[#e3cca0]">
              <div className="text-[0.9rem] font-black leading-tight">
                {studio.summary.totalInCode}
              </div>
              <div className="text-[0.6rem] font-extrabold text-[#6b5642]">V kóde</div>
            </div>
            <div className="rounded-[10px] bg-white/75 px-1.5 py-1 border border-[#e3cca0]">
              <div className="text-[0.9rem] font-black leading-tight text-emerald-700">
                {studio.summary.readyCount}/{studio.summary.totalInCode}
              </div>
              <div className="text-[0.6rem] font-extrabold text-[#6b5642]">Grafika OK</div>
            </div>
            <div className="rounded-[10px] bg-white/75 px-1.5 py-1 border border-[#e3cca0]">
              <div
                className={`text-[0.9rem] font-black leading-tight ${
                  studio.summary.missingMedallionsCount > 0
                    ? 'text-red-700'
                    : 'text-emerald-700'
                }`}
              >
                {studio.summary.missingMedallionsCount}
              </div>
              <div className="text-[0.6rem] font-extrabold text-[#6b5642]">Chýb. med.</div>
            </div>
            <button
              type="button"
              onClick={() => setShowOrphans((prev) => !prev)}
              className={`rounded-[10px] px-1.5 py-1 border cursor-pointer ${
                studio.summary.orphanCount > 0
                  ? 'bg-amber-200/80 border-amber-500/60 text-amber-950'
                  : 'bg-white/75 border-[#e3cca0] text-[#3A2E25]'
              }`}
            >
              <div className="text-[0.9rem] font-black leading-tight">
                {studio.summary.orphanCount}
              </div>
              <div className="text-[0.6rem] font-extrabold">Nepoužité ▾</div>
            </button>
          </div>

          {showOrphans && (
            <div
              data-studio-orphans="true"
              className="rounded-[10px] bg-white/85 border border-amber-500/45 px-2.5 py-2 text-[0.7rem] flex flex-col gap-1"
            >
              <div className="font-black text-amber-900">
                Nepoužité súbory v public/cards/ ({studio.orphanFiles.length}):
              </div>
              {studio.orphanFiles.length === 0 ? (
                <div className="text-emerald-800 font-bold">
                  Všetky súbory v public/cards/ sú čisto namapované ✓
                </div>
              ) : (
                <ul className="m-0 pl-4 flex flex-col gap-0.5 font-semibold text-[#4a392b]">
                  {studio.orphanFiles.map((f) => (
                    <li key={f.path}>
                      <code>public{f.path}</code> ({f.sizeKb} KB)
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Filtre typu, stavu a vyhľadávanie */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {KIND_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-2.5 py-1 rounded-full text-[0.7rem] font-black shrink-0 cursor-pointer border ${
                  kindFilter === f.id
                    ? 'bg-[#3A2E25] text-[#FFF6E0] border-[#E5C170]'
                    : 'bg-surface/90 text-ink border-highest/80'
                }`}
              >
                {f.label}
                {f.id !== 'all' ? ` (${studio.summary.countsByKind[f.id] ?? 0})` : ''}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-full text-[0.68rem] font-extrabold shrink-0 cursor-pointer border ${
                  statusFilter === f.id
                    ? 'bg-[#f5ecd9] text-[#3A2E25] border-[#d6b779]'
                    : 'bg-surface/80 text-muted border-highest/70'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Hľadať kartu, stavbu, ID alebo cestu súboru..."
            className="w-full rounded-[12px] bg-surface/95 border border-highest/80 px-3 py-1.5 text-[0.76rem] font-bold text-ink placeholder:text-muted outline-none select-text"
          />
        </div>
      </div>

      {/* Zoznam kariet v štúdiu */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pt-1 pb-6 flex flex-col gap-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-[18px] bg-surface/90 border border-highest/80 p-5 text-center text-[0.8rem] font-bold text-muted">
            Pre zvolený filter sa nenašli žiadne položky.
          </div>
        ) : (
          filteredItems.map((item) => {
            const isSelected = selectedIdSet.has(item.id);
            return (
              <article
                key={item.id}
                data-studio-item={item.id}
                className="rounded-[18px] bg-surface/95 border border-highest/85 p-3 shadow-md flex flex-col gap-2.5"
              >
                {/* Hlavička karty: checkbox, náhľad, názov a pravdivé odznaky z disku */}
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectItem(item.id)}
                    aria-label={`Označiť ${item.name} pre generátor`}
                    className="mt-1 w-4 h-4 accent-[#d97706] cursor-pointer shrink-0"
                  />

                  {/* Náhľad obrázka z disku alebo placeholder */}
                  {item.artExists && item.artFileInfo ? (
                    <img
                      src={item.artFileInfo.path}
                      alt={item.name}
                      loading="lazy"
                      className="w-14 h-[84px] rounded-[10px] object-cover shrink-0 border border-[#d6b779] bg-[#f5ecd9]"
                    />
                  ) : (
                    <div className="w-14 h-[84px] rounded-[10px] shrink-0 border-2 border-dashed border-amber-500/50 bg-app/70 flex flex-col items-center justify-center text-center px-1">
                      <span className="text-[1.1rem]">{item.emoji}</span>
                      <span className="text-[0.55rem] font-black text-amber-400 leading-tight mt-0.5">
                        Chýba .webp
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="m-0 text-[0.88rem] font-black text-heading truncate">
                        {item.emoji} {item.name}
                      </h3>
                      <span className="text-[0.64rem] font-extrabold text-muted shrink-0 uppercase">
                        {item.rarity}
                      </span>
                    </div>

                    <div className="text-[0.65rem] font-mono text-muted truncate">
                      {item.id} • public{item.expectedArtPath}
                    </div>

                    {/* Automatické odznaky (pravda z kódu a disku) */}
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[0.64rem] font-black border ${
                          item.inCode
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                            : 'bg-violet-500/15 text-violet-300 border-violet-400/45'
                        }`}
                      >
                        {item.inCode ? 'V kóde' : 'Návrh'}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[0.64rem] font-black border ${
                          item.artExists
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                            : 'bg-red-500/15 text-red-400 border-red-500/40'
                        }`}
                      >
                        {item.artExists
                          ? `Obrázok OK (${item.artFileInfo?.sizeKb || '?'} KB)`
                          : 'Chýba súbor'}
                      </span>

                      {item.missingMedallions.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[0.64rem] font-black bg-amber-500/15 text-amber-300 border border-amber-400/45">
                          Chýb. medailóny: {item.missingMedallions.length}
                        </span>
                      )}
                    </div>

                    {/* Náhľady medailónov slotov */}
                    {item.slots.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {item.slots.map((slot) => (
                          <span
                            key={`${item.id}-${slot.id}`}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[0.64rem] font-bold border ${
                              slot.medallionExists
                                ? 'bg-app/80 border-highest text-ink'
                                : 'bg-red-500/12 border-red-500/40 text-red-300'
                            }`}
                          >
                            {slot.medallionExists ? (
                              <img
                                src={slot.medallionPath}
                                alt={slot.label}
                                loading="lazy"
                                className="w-4 h-4 object-contain shrink-0"
                              />
                            ) : (
                              <span>⚠️</span>
                            )}
                            <span>{slot.label}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Editovateľná Krátka scéna (pre Google Flow) */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`scene-${item.id}`}
                      className="text-[0.68rem] font-black uppercase tracking-[0.03em] text-muted"
                    >
                      Krátka scéna (Google Flow)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(`scene-${item.id}`, item.shortScene, 'Scéna')
                      }
                      className="px-2 py-0.5 rounded-full bg-elevated border border-highest text-[0.65rem] font-black text-ink cursor-pointer"
                    >
                      {copiedKey === `scene-${item.id}` ? 'Skopírované ✓' : 'Kopírovať'}
                    </button>
                  </div>
                  <textarea
                    id={`scene-${item.id}`}
                    rows={2}
                    value={item.shortScene}
                    onChange={(e) =>
                      handlePromptFieldChange(item.id, 'shortScene', e.target.value)
                    }
                    className="w-full rounded-[10px] bg-app/90 border border-highest/80 px-2.5 py-1.5 text-[0.74rem] font-semibold text-ink leading-[1.35] outline-none focus:border-brand-yellow resize-y select-text"
                  />
                </div>

                {/* Editovateľný Plný prompt (Nano Banana 3) */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`prompt-${item.id}`}
                      className="text-[0.68rem] font-black uppercase tracking-[0.03em] text-muted"
                    >
                      Plný prompt (Nano Banana 3)
                    </label>
                    <div className="flex items-center gap-1">
                      {item.hasCustomPromptOverride && (
                        <button
                          type="button"
                          onClick={() => handleResetPromptOverride(item.id)}
                          className="px-2 py-0.5 rounded-full bg-surface border border-highest text-[0.63rem] font-bold text-muted cursor-pointer"
                        >
                          Obnoviť
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(`prompt-${item.id}`, item.fullPrompt, 'Prompt')
                        }
                        className="px-2 py-0.5 rounded-full bg-[#3A2E25] border border-[#E5C170]/80 text-[0.65rem] font-black text-[#FFF6E0] cursor-pointer"
                      >
                        {copiedKey === `prompt-${item.id}` ? 'Skopírované ✓' : 'Kopírovať'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    id={`prompt-${item.id}`}
                    rows={3}
                    value={item.fullPrompt}
                    onChange={(e) =>
                      handlePromptFieldChange(item.id, 'fullPrompt', e.target.value)
                    }
                    className="w-full rounded-[10px] bg-app/90 border border-highest/80 px-2.5 py-1.5 text-[0.71rem] font-medium text-ink/95 leading-[1.35] outline-none focus:border-brand-yellow resize-y select-text"
                  />
                </div>

                {/* Akcie pre vlastné návrhy */}
                {!item.inCode && (
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-highest/60">
                    <button
                      type="button"
                      onClick={() => openEditDraftModal(item)}
                      className="px-2.5 py-1 rounded-[10px] bg-elevated border border-highest text-[0.7rem] font-extrabold text-ink cursor-pointer"
                    >
                      Upraviť návrh
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDraft(item.id)}
                      className="px-2.5 py-1 rounded-[10px] bg-red-500/15 border border-red-400/45 text-[0.7rem] font-extrabold text-red-300 cursor-pointer"
                    >
                      Odstrániť
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* MODAL 1: Generátor promptu pre Antigravity */}
      {generatorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Generátor promptu pre Antigravity"
          data-studio-generator-modal="true"
          onClick={() => setGeneratorOpen(false)}
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-[3px] p-3.5 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[395px] max-h-[88dvh] overflow-y-auto no-scrollbar rounded-[22px] bg-surface border border-highest p-4 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[1rem] font-black text-heading">
                ⚡ Generátor pre Antigravity
              </h3>
              <button
                type="button"
                onClick={() => setGeneratorOpen(false)}
                className="w-8 h-8 rounded-full bg-elevated border border-highest text-ink font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="studio-generator-action"
                className="text-[0.72rem] font-black uppercase text-muted"
              >
                Typ úlohy
              </label>
              <select
                id="studio-generator-action"
                value={generatorAction}
                onChange={(e) => setGeneratorAction(e.target.value)}
                className="w-full rounded-[12px] bg-app border border-highest px-3 py-2 text-[0.8rem] font-bold text-ink outline-none"
              >
                {ANTIGRAVITY_ACTION_TYPES.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 text-[0.72rem] font-bold text-muted">
              <span>
                Vybrané položky:{' '}
                <strong className="text-ink">
                  {selectedItems.length > 0
                    ? `${selectedItems.length} označených`
                    : `${filteredItems.length} filtrovaných`}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIds(filteredItems.map((i) => i.id))}
                  className="text-amber-400 font-black cursor-pointer"
                >
                  Označiť filtrované
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-muted underline cursor-pointer"
                  >
                    Zrušiť
                  </button>
                )}
              </div>
            </div>

            <textarea
              readOnly
              rows={11}
              value={generatedAntigravityPrompt}
              className="w-full rounded-[12px] bg-app border border-highest p-2.5 text-[0.72rem] font-mono text-ink leading-[1.38] outline-none select-text"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'antigravity-prompt',
                    generatedAntigravityPrompt,
                    'Prompt pre Antigravity'
                  )
                }
                className="flex-1 py-2.5 rounded-[14px] bg-[#3A2E25] border border-[#E5C170] text-[#FFF6E0] text-[0.84rem] font-black cursor-pointer"
              >
                {copiedKey === 'antigravity-prompt'
                  ? 'Skopírované ✓'
                  : 'Kopírovať prompt'}
              </button>
              <button
                type="button"
                onClick={() => setGeneratorOpen(false)}
                className="px-4 py-2.5 rounded-[14px] bg-elevated border border-highest text-[0.84rem] font-black text-ink cursor-pointer"
              >
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Pridať / upraviť vlastný návrh karty */}
      {draftModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingDraftId ? 'Upraviť návrh karty' : 'Nový návrh karty'}
          data-studio-draft-modal="true"
          onClick={() => setDraftModalOpen(false)}
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-[3px] p-3.5 flex items-center justify-center"
        >
          <form
            onSubmit={handleSaveDraft}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[395px] max-h-[88dvh] overflow-y-auto no-scrollbar rounded-[22px] bg-surface border border-highest p-4 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[1rem] font-black text-heading">
                {editingDraftId ? 'Upraviť návrh karty' : 'Nový návrh karty'}
              </h3>
              <button
                type="button"
                onClick={() => setDraftModalOpen(false)}
                className="w-8 h-8 rounded-full bg-elevated border border-highest text-ink font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-[1fr_72px] gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[0.7rem] font-black text-muted">Názov</label>
                <input
                  type="text"
                  required
                  value={draftForm.name}
                  onChange={(e) =>
                    setDraftForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="napr. Mostná čata"
                  className="rounded-[12px] bg-app border border-highest px-3 py-2 text-[0.82rem] font-bold text-ink outline-none select-text"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[0.7rem] font-black text-muted">Emoji</label>
                <input
                  type="text"
                  value={draftForm.emoji}
                  onChange={(e) =>
                    setDraftForm((p) => ({ ...p, emoji: e.target.value }))
                  }
                  className="rounded-[12px] bg-app border border-highest px-2 py-2 text-center text-[0.95rem] outline-none select-text"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[0.7rem] font-black text-muted">Typ návrhu</label>
                <select
                  value={draftForm.draftKind}
                  onChange={(e) =>
                    setDraftForm((p) => ({ ...p, draftKind: e.target.value }))
                  }
                  className="rounded-[12px] bg-app border border-highest px-2.5 py-2 text-[0.8rem] font-bold text-ink outline-none"
                >
                  <option value="crew">Čata (art/)</option>
                  <option value="building">Stavba (buildings/)</option>
                  <option value="trophy">Trofej (trophies/)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[0.7rem] font-black text-muted">Vzácnosť</label>
                <select
                  value={draftForm.rarity}
                  onChange={(e) =>
                    setDraftForm((p) => ({ ...p, rarity: e.target.value }))
                  }
                  className="rounded-[12px] bg-app border border-highest px-2.5 py-2 text-[0.8rem] font-bold text-ink outline-none"
                >
                  {RARITY_OPTIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[0.7rem] font-black text-muted">Popis</label>
              <textarea
                rows={2}
                value={draftForm.description}
                onChange={(e) =>
                  setDraftForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Krátky popis karty alebo stavby..."
                className="rounded-[12px] bg-app border border-highest px-3 py-1.5 text-[0.78rem] font-semibold text-ink outline-none select-text"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[0.7rem] font-black text-muted">
                Očakávaná cesta obrázka (voliteľné)
              </label>
              <input
                type="text"
                value={draftForm.expectedArtPath}
                onChange={(e) =>
                  setDraftForm((p) => ({ ...p, expectedArtPath: e.target.value }))
                }
                placeholder="/cards/art/moj_obrazok.webp"
                className="rounded-[12px] bg-app border border-highest px-3 py-1.5 text-[0.75rem] font-mono text-ink outline-none select-text"
              />
            </div>

            {draftForm.draftKind === 'crew' && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[0.7rem] font-black text-muted">
                  Kategórie strojov z src/categories.js ({draftForm.selectedSubcategoryIds.length})
                </span>
                <div className="max-h-[150px] overflow-y-auto rounded-[12px] bg-app border border-highest p-2 grid grid-cols-2 gap-1.5">
                  {ALL_SUBCATEGORIES.map((sub) => {
                    const checked = draftForm.selectedSubcategoryIds.includes(sub.icon);
                    return (
                      <label
                        key={sub.icon}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-[8px] text-[0.7rem] font-bold cursor-pointer border ${
                          checked
                            ? 'bg-amber-500/20 border-amber-400/50 text-ink'
                            : 'bg-surface/70 border-transparent text-muted'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftCategory(sub.icon)}
                          className="accent-[#d97706]"
                        />
                        <span className="truncate">{sub.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-[14px] bg-[#3A2E25] border border-[#E5C170] text-[#FFF6E0] text-[0.84rem] font-black cursor-pointer"
              >
                {editingDraftId ? 'Uložiť zmeny' : 'Pridať návrh'}
              </button>
              <button
                type="button"
                onClick={() => setDraftModalOpen(false)}
                className="px-4 py-2.5 rounded-[14px] bg-elevated border border-highest text-[0.84rem] font-black text-ink cursor-pointer"
              >
                Zrušiť
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
