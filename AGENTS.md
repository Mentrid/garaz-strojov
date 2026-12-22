# AGENTS.md — Garáž strojov

Projektové pravidlá a mapa chatov pre aplikáciu **Garáž strojov** (`/home/antigravity/Mentrid/garaz-strojov`, GitHub `Mentrid/garaz-strojov`, vetva `main`, nasadenie na Vercel).

## 1. Rýchly prehľad projektu

- **Účel:** PWA zbierka pracovných strojov pre deti 2–4 roky (optimalizované pre 3-ročné dieťa) so zberateľským albumom kariet, fotením/AI rozpoznávaním, mapou a cloudovou synchronizáciou.
- **Stack:** React 19, Vite 8, Tailwind CSS 4, Leaflet, Firebase (Auth Google Sign-In, Firestore, Storage), Vercel serverless API (`api/identify.js`) s Gemini (`gemini-4-neon`).
- **Kľúčové podklady v repozitári:**
  - `DESIGN.md` – vizuálny systém *Heavy Duty Tiny Builders* (Google Stitch)
  - `docs/BACKLOG.md` – otvorené nápady, plánované funkcie a bugy podľa 6 okruhov
  - `docs/DECISIONS.md` – aktuálny stav modulov a trvalé produktové/technické rozhodnutia

## 2. Mapa 6 stálych Antigravity chatov

V projekte **GarazStrojov** sa pracuje v **6 pripnutých stálych tematických chatoch**:

| Stály chat (pripnutý) | Rozsah tém | Hlavné súbory |
| :--- | :--- | :--- |
| **`📌 Plán a backlog`** | Smerovanie appky, nápady, priority, rozdeľovanie úloh, čistenie backlogu | `docs/BACKLOG.md`, `docs/DECISIONS.md`, `AGENTS.md` |
| **`🎨 UI a dizajn`** | Obrazovky, komponenty, Stitch, svetlá/tmavá téma (*Collector's Hangar / Technický výkres*), ergonómia pre 3-ročné dieťa | `DESIGN.md`, `src/index.css`, `src/App.jsx`, `src/components/*` |
| **`🃏 Kartičky a album`** | 57-kartový album (19 archetypov × 3 veľkosti), rámy, medailóny, ilustrácie, Cards Studio, publikovanie assetov | `src/cards.js`, `src/utils/cardsStudio.js`, `src/components/CardsView.jsx`, `src/components/CardsStudioView.jsx`, `src/components/CollectibleCard.jsx`, `scripts/publish-cards.mjs`, `scripts/process_card_assets.py` |
| **`🤖 AI, kamera a parkovisko`** | Gemini identifikácia, lokálny detektor, kvalita fotiek, živá kamera, auto-identify parkovisko, LEGO katalóg | `api/identify.js`, `src/gemini.js`, `src/local-detector.js`, `src/image-quality.js`, `src/exif-gps.js`, `src/hooks/useAutoIdentifyParking.js`, `src/components/LiveCameraModal.jsx`, `src/components/AnalyzeModal.jsx`, `src/components/ParkingView.jsx`, `scripts/sync-lego-catalog.mjs` |
| **`🔥 Firebase, dáta a mapa`** | Firestore, Storage, rules, Google prihlasovanie, sync, offline/PWA, mapa, taxonómia kategórií a progres | `src/db.js`, `src/auth.js`, `src/firebase.js`, `src/map.js`, `src/buildings.js`, `src/categories.js`, `firestore.rules`, `storage.rules`, `public/sw.js` |
| **`🛠️ Bugy, testy a infra`** | Rýchle opravy chýb naprieč appkou, testy, Vercel, GitHub Actions, skripty, Antigravity workflow a skilly | `tests/*`, `vercel.json`, `vite.config.js`, `package.json`, `scripts/vercel-ignore-build.sh`, `.github/workflows/*` |

**Bočné otázky a experimenty:**
- Drobné odbočky rieš cez `/btw` priamo v aktuálnom stálom chate.
- Väčšie experimenty, audity alebo `/grill-me` patria do ne-pripnutého dočasného chatu `🧪 <stručný názov>` — po zapísaní výsledkov do kódu alebo `docs/` sa `🧪` chat zmaže.

## 3. Pravidlá pre agenta v každom chate

1. **Synchronizácia Remote VM pred prácou:** Každý Antigravity chat má vlastnú izolovanú VM. Pri návrate do dlhodobo otvoreného chatu (pred úpravou súborov alebo čítaním `docs/`) najprv skontroluj `git status` v `/home/antigravity/Mentrid/garaz-strojov`. Ak je pracovný strom čistý, spusti `git pull --rebase origin main`. Ak existujú necommitnuté lokálne zmeny, najprv na ne upozorni používateľa.
2. **Stráženie hraníc chatu (stručne a neotravne):** Ak je zrejmé, že používateľ v jednom stálom chate otvára úlohu z iného okruhu (alebo mieša dva odlišné okruhy), jednou vetou navrhni príslušný stály chat z tabuľky vyššie a opýtaj sa, či pokračovať tu alebo položku radšej zapísať do `docs/BACKLOG.md`.
3. **Udržiavanie projektovej pamäte:** Po dôležitom produktovom/technickom rozhodnutí navrhni krátky zápis do `docs/DECISIONS.md`. Ak počas práce vznikne nový nápad alebo nesúvisiaci bug, navrhni jeho zápis do príslušnej sekcie `docs/BACKLOG.md`.
4. **Dlhý chat a extrakcia:** Pri extrakcii otvorených bodov zo starého chatu pred zmazaním alebo pri „otočení“ (rollover) presýteného stáleho chatu postupuj podľa skillu `garaz-strojov-chat-workflow`.
5. **Ukladanie zmien na GitHub / Vercel:**
   - **Zmeny kódu, konfigurácie, testov alebo assetov:** vždy postupuj podľa skillu `garaz-strojov-deploy-workflow` (`npm run build`, `npm test`, kontrola tajných údajov a `ask_question` s otázkou `Uložiť na Vercel?`).
   - **Čisto dokumentačné zmeny (`AGENTS.md`, `DESIGN.md`, `docs/*`):** postupuj podľa skillu `garaz-strojov-chat-workflow` (bez lokálneho `npm run build` a `npm test`, s potvrdením `Uložiť poznámky na GitHub?`; Vercel build preskočí bezpečne `scripts/vercel-ignore-build.sh`).
   - Nikdy necommituj, nepushuj ani nezahadzuj zmeny bez výslovného potvrdenia používateľa.
