# DESIGN.md — Heavy Duty Tiny Builders (Google Stitch → Garáž strojov PWA)

- **Stitch Project**: `projects/663283660022141297` (*Garaz strojov*)
- **Stitch Design System**: `assets/1b7ef5a307824ffb986805b7dbc4b361` (*Heavy Duty Tiny Builders*)

## 1. Brand & Tactile Philosophy
Vysokokontrastné, hmatateľné prostredie stavebnej dielne pre deti vo veku 2–4 roky (špeciálne optimalizované pre 3-ročné dieťa). Kombinuje tmavé matné kovy so stavebnou žltou `#FFB800` a bezpečnostnou oranžovou `#FF5500` a s fyzickými 3D spodnými hranami tlačidiel, ktoré sa pri stlačení zatlačia nadol ako skutočné spínače v kabíne bagra.

## 2. Farebné tokeny

### Variant A – Tmavá industriálna (Stitch Default)
- **Podklad (`--bg-app`)**: `#14171C`
- **Karta (`--bg-surface`)**: `#1D2025`
- **Vyvýšený prvok (`--bg-elevated`)**: `#272A2F`
- **Stavebná žltá (`--accent-yellow`)**: `#FFB800` so spodnou 3D hranou `0 6px 0 #9E7200`
- **Bezpečnostná oranžová (`--accent-orange`)**: `#FF5500` so spodnou 3D hranou `0 6px 0 #822700`
- **Tyrkysový detský akcent (`--accent-cyan`)**: `#00D8F1` so spodnou 3D hranou `0 4px 0 #007A89`

### Variant B – Hravá svetlá (Stitch Variant 2 „Ahojček! 👋“)
- **Podklad (`--bg-app`)**: `#F5F7FA`
- **Karta (`--bg-surface`)**: `#FFFFFF`
- **Stavebná žltá (`--accent-yellow`)**: `#FFB800` so spodnou 3D hranou `0 6px 0 #D99800`
- **Bezpečnostná oranžová (`--accent-orange`)**: `#FF5500` so spodnou 3D hranou `0 6px 0 #C43800`

## 3. Typografia a ergonómia
- **Písmo**: `Plus Jakarta Sans` (`700`, `800`, `900`).
- **Hmatové 3D ovládanie**: Hlavné tlačidlá majú výšku `68px – 76px`, zaoblenie `22px – 28px` a pri stlačení sa posunú o `translateY(4px)` so znížením spodnej hrany.
