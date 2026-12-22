# Kľúčové rozhodnutia a stav modulov — Garáž strojov

Stručný zdroj trvalého kontextu medzi chatmi. Zapisuj sem iba rozhodnutia, ktoré ovplyvňujú budúci vývoj (architektúra, biznis pravidlá, dizajn, infra).

---

## Aktuálny stav modulov (východiskový snímok)

### 🎨 UI a dizajn
- Dizajnový systém *Heavy Duty Tiny Builders* (Google Stitch) je zdokumentovaný v `DESIGN.md` — optimalizované pre 2–4 ročné dieťa (veľké 3D hmatové tlačidlá, vysoký kontrast).
- Tmavý režim **Collector's Hangar / Technický trezor** a svetlý režim **Technický výkres** (redizajn zavedený v commite `234041e`).

### 🃏 Kartičky a album
- 57-kartový systém v štýle Warframe Mod (`src/cards.js`): **19 archetypov pracovných strojov × 3 veľkosti** (`small` 1★ bronz, `medium` 2★ striebro, `large` 3★ zlato), 9 domén polarity, 7 súprav so set bonusmi a 3D kovovým leskom.
- Hračky, LEGO a zaparkované stroje (`Parkovisko`) sú z kariet aj trofejí zámerne vylúčené.
- Publikovanie a kontrola ilustrácií kariet beží cez čisto Node.js `sharp` pipeline `npm run cards:publish` a `npm run cards:check` (`scripts/publish-cards.mjs`, vrátane perceptuálnej kontroly vizuálnych duplicít a prehľadu 19×3); všetkých 57 kariet mieri priamo na `/cards/art/<archetype>_<small|medium|large>.webp` bez legacy fallbackov `first_*.webp` a detaily karty ukazujú celú orámovanú kartu bez samostatného lightboxu.

### 🤖 AI, kamera a parkovisko
- Serverová identifikácia (`api/identify.js`, Vercel function `maxDuration: 60`) používa hybridný 2-krokový pipeline s celkovým časovým rozpočtom 55 s: **Krok 1 (vízia s fotkou)** beží na `gemini-4-neon` (`thinkingConfig: { thinkingLevel: 'low' }`, `responseMimeType: 'application/json'`) a **Krok 2 (čisto textová kategorizácia, SK texty a 3 `stats`)** beží na `gemini-4-hydrogen` (bez thinking tokenov). Odpoveď aj `AiDiagnosticsPanel.jsx` / `scripts/test-identify.mjs` reportujú modely a tokeny (`promptTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`) pre oba kroky zvlášť.
- Denný limit je `10` rozpoznaní na používateľa (`DAILY_LIMIT = 10`, účet vlastníka bez limitu) a zapisuje ho výhradne server cez Firestore REST API + `jose`.
- LEGO identifikácia kombinuje pribalený katalóg (`api/_data/lego-catalog.json`, synchronizovaný cez `.github/workflows/sync-lego.yml`), Rebrickable API s Firestore cache (`lego_catalog_cache`) a Google Grounding Web Search (`gemini-2.5-flash` fallback) s vyhradenou rezervou 14 s pre Krok 2.
- Parkovisko podporuje automatickú identifikáciu na Wi-Fi (`src/hooks/useAutoIdentifyParking.js`) a lokálnu kontrolu kvality/duplikátov (`src/image-quality.js`, `src/utils/imageHash.js`).

### 🔥 Firebase, dáta a mapa
- 2-úrovňová taxonómia strojov (`src/categories.js`): 4 hlavné skupiny (`stavba`, `nakladiaky`, `pole-les`, `mesto-zima` → 20 podkategórií `sub-*`) + osobitné skupiny `TOYS_GROUP` a `PARKING_GROUP`.
- Firestore rules (`firestore.rules`): každý prihlásený používateľ má prístup len k `users/{uid}` (`machines`, `progression`); `daily_limits` môže len čítať a `lego_catalog_cache` je čisto serverová.
- Auth proxy pre Firebase (`/__/auth/*`, `/__/firebase/init.json`) je smerované cez `vercel.json` rewrites; offline/PWA obsluhuje `public/sw.js` s `no-cache` hlavičkami pre `/sw.js` a `/index.html`.

### 🛠️ Bugy, testy a infra
- Testy bežia cez `npm test` (`node --test tests/*.test.js`), build cez `npm run build` (`vite build`).
- Nasadzovanie na produkciu prebieha pushom do `main` na GitHube (`Mentrid/garaz-strojov`) → automatický Vercel deploy.

---

## Záznam rozhodnutí (ADR)

### 2026-12-22 — Hybridný 2-krokový AI pipeline (`gemini-4-neon` + `gemini-4-hydrogen`) a telemetria tokenov
- **Rozhodnutie:** Ponechať vizuálne rozpoznávanie značiek a modelov v Kroku 1 (s fotkou + Focus Crop) na `gemini-4-neon` so striktne nastaveným `thinkingConfig: { thinkingLevel: 'low' }` a stručnejším promptom/schémou, a presunúť čisto textový Krok 2 (taxonómia, krátke SK popisy, 3 `stats`) na `gemini-4-hydrogen` bez thinking tokenov (`STEP2_MAX_OUTPUT_TOKENS = 4096`).
- **Dôvod:** Fotka sa posiela len raz, zachováva sa maximálna presnosť značiek/modelov z vízie a úplne odpadajú nákladné výstupné a thinking tokeny v Kroku 2. `api/identify.js`, `scripts/test-identify.mjs` aj `AiDiagnosticsPanel.jsx` zaznamenávajú použité modely a spotrebu tokenov zvlášť pre Krok 1 aj Krok 2 so zachovaním spätnej kompatibility.

### 2026-12-22 — Organizácia Antigravity chatov a projektovej pamäte
- **Rozhodnutie:** Pracovať v **6 pripnutých stálych chatoch** (`📌 Plán a backlog`, `🎨 UI a dizajn`, `🃏 Kartičky a album`, `🤖 AI, kamera a parkovisko`, `🔥 Firebase, dáta a mapa`, `🛠️ Bugy, testy a infra`) + bočné otázky cez `/btw` a jednorazové experimenty v dočasných ne-pripnutých chatoch `🧪 <názov>`, ktoré sa po dokončení mažú.
- **Pamäť a synchronizácia:** Zdrojom pravdy sú `AGENTS.md`, `docs/BACKLOG.md` a `docs/DECISIONS.md` v Gite. Keďže každý Antigravity Remote chat má izolovanú VM, dlhodobé chaty si pri návrate synchronizujú čistý strom cez `git pull --rebase origin main`.
- **Docs-only commity bez zbytočného Vercel buildu:** Pridaný fail-safe `ignoreCommand` v `vercel.json` (`sh scripts/vercel-ignore-build.sh`), ktorý preskočí Vercel build (`exit 0`) iba vtedy, keď sa od `VERCEL_GIT_PREVIOUS_SHA` zmenili výhradne `AGENTS.md`, `DESIGN.md` alebo súbory v `docs/`. Pri každom nejasnom stave alebo manuálnom redeployi bezpečne buildí (`exit 1`).
