#!/usr/bin/env python3
"""Produkčný nástroj na spracovanie grafických podkladov kariet pre Garáž strojov.

Podporované režimy (--mode):
  frames : Spracuje surové kovové rámiky (clamp-bronze.png, clamp-silver.png, clamp-gold.png)
           z `raw_assets/frames/`, oreže ich zo stredu na presný pomer 2:3 (1600 × 2400 px),
           vyreže 32-bit RGBA alfa kanál pomocou OpenCV floodFill + Signed Distance Field
           (distanceTransform) + farebnej dekontaminácie proti bielemu závoju na hranách,
           uloží výsledok do `public/cards/frames/` a vygeneruje kontrolný obrázok
           `raw_assets/frames/_preview_frames_check.png`.
  art    : Dávkovo spracuje 2K ilustrácie strojov (.png, .jpg, .jpeg, .webp) z `raw_assets/art/`,
           oreže ich na 2:3 (1400 × 2100 px, LANCZOS), jemne doostrí (UnsharpMask), uloží ako
           .webp (quality=90, method=6) do `public/cards/art/` a vypíše prehľad pripravenosti
           všetkých 57 kariet (19 kategórií × 3 veľkosti small/medium/large).
  all    : Spustí oba režimy po sebe (frames aj art).

Požiadavky:
  pip install pillow numpy opencv-python
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Iterable, Sequence

# Koreň repozitára odvodený od umiestnenia skriptu (`scripts/process_card_assets.py`)
REPO_ROOT = Path(__file__).resolve().parent.parent

RAW_FRAMES_DIR = REPO_ROOT / "raw_assets" / "frames"
OUT_FRAMES_DIR = REPO_ROOT / "public" / "cards" / "frames"
PREVIEW_FRAMES_PATH = RAW_FRAMES_DIR / "_preview_frames_check.png"

RAW_ART_DIR = REPO_ROOT / "raw_assets" / "art"
OUT_ART_DIR = REPO_ROOT / "public" / "cards" / "art"

FRAME_TARGET_SIZE: tuple[int, int] = (1600, 2400)  # presný pomer 2:3
ART_TARGET_SIZE: tuple[int, int] = (1400, 2100)    # presný pomer 2:3

FRAME_FILENAMES: tuple[str, ...] = (
    "clamp-bronze.png",
    "clamp-silver.png",
    "clamp-gold.png",
)

SUPPORTED_ART_EXTENSIONS: frozenset[str] = frozenset({
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
})

# Presný zoznam 19 kategórií (archetypov) z `src/cards.js` -> 19 × 3 = 57 kariet
CARD_CATEGORIES: tuple[str, ...] = (
    "bager",
    "sklapac",
    "nakladac",
    "buldozer",
    "domiesavac",
    "kamion",
    "vozik",
    "valec",
    "finiser",
    "zeriav",
    "plosina",
    "pluh",
    "ratrak",
    "smetiarske",
    "zametacie",
    "traktor",
    "kombajn",
    "lesny_traktor",
    "zvoz_dreva",
)

CARD_SIZES: tuple[str, ...] = ("small", "medium", "large")

# Farba tmavého asfaltu na kontrolnom obrázku (dolná polovica)
ASPHALT_RGB: tuple[int, int, int] = (0x18, 0x1C, 0x24)
CARD_BG_RGB: tuple[int, int, int] = (0x15, 0x19, 0x21)


def _get_lanczos():
    from PIL import Image

    resampling = getattr(Image, "Resampling", Image)
    return resampling.LANCZOS


def center_crop_and_resize(img, target_size: tuple[int, int]):
    """Oreže obrázok zo stredu na presný pomer strán cieľa a zmení rozlíšenie cez LANCZOS."""
    target_w, target_h = target_size
    target_ratio = target_w / target_h
    src_w, src_h = img.size
    src_ratio = src_w / src_h

    if abs(src_ratio - target_ratio) > 1e-6:
        if src_ratio > target_ratio:
            # Príliš široký -> orež ľavý a pravý okraj
            new_w = max(1, int(round(src_h * target_ratio)))
            left = (src_w - new_w) // 2
            img = img.crop((left, 0, left + new_w, src_h))
        else:
            # Príliš vysoký -> orež horný a dolný okraj
            new_h = max(1, int(round(src_w / target_ratio)))
            top = (src_h - new_h) // 2
            img = img.crop((0, top, src_w, top + new_h))

    if img.size != (target_w, target_h):
        img = img.resize((target_w, target_h), _get_lanczos())

    return img


def _require_pillow():
    try:
        from PIL import Image, ImageDraw, ImageFilter, ImageOps
        return Image, ImageDraw, ImageFilter, ImageOps
    except ImportError as exc:
        print(
            "[CHYBA] Chýba knižnica Pillow. Nainštaluj ju príkazom:\n"
            "  pip install pillow",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc


def _require_cv2_numpy():
    try:
        import cv2
        import numpy as np
        return cv2, np
    except ImportError as exc:
        print(
            "[CHYBA] Režim 'frames' vyžaduje knižnice OpenCV a NumPy. Nainštaluj ich príkazom:\n"
            "  pip install opencv-python numpy pillow",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc


def _floodfill_background_mask(
    rgb,
    pre_alpha,
    has_alpha: bool,
    tolerance: int,
):
    """Identifikuje priehľadné pozadie pomocou OpenCV floodFill zo 7 semienok mimo kovu."""
    cv2, np = _require_cv2_numpy()
    h, w = rgb.shape[:2]

    # Referenčná farba pozadia z mediánu 11×11 oblasti v strede výrezu karty
    cy, cx = h // 2, w // 2
    patch = rgb[max(0, cy - 5) : min(h, cy + 6), max(0, cx - 5) : min(w, cx + 6)]
    bg_rgb = np.median(patch.reshape(-1, 3), axis=0).astype(np.float32)

    # 7 semienok mimo kovu: 4 vonkajšie rohy, stred ľavého/pravého okraja a stred výrezu
    seeds: list[tuple[int, int, bool]] = [
        (0, 0, False),           # ľavý horný vonkajší roh
        (w - 1, 0, False),       # pravý horný vonkajší roh
        (0, h - 1, False),       # ľavý dolný vonkajší roh
        (w - 1, h - 1, False),   # pravý dolný vonkajší roh
        (0, h // 2, False),      # stred ľavého okraja
        (w - 1, h // 2, False),  # stred pravého okraja
        (w // 2, h // 2, True),  # stred výrezu karty (vždy priehľadné pozadie)
    ]

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    ff_mask = np.zeros((h + 2, w + 2), dtype=np.uint8)
    lo_up = (int(tolerance), int(tolerance), int(tolerance))
    ff_flags = 4 | (255 << 8) | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE
    seed_max_diff = max(float(tolerance) * 2.5, 65.0)

    for sx, sy, always_seed in seeds:
        if ff_mask[sy + 1, sx + 1] != 0:
            continue
        if not always_seed:
            px_rgb = rgb[sy, sx].astype(np.float32)
            px_diff = float(np.max(np.abs(px_rgb - bg_rgb)))
            already_transparent = has_alpha and int(pre_alpha[sy, sx]) < 16
            if px_diff > seed_max_diff and not already_transparent:
                # Ochrana: ak by roh zasahoval do kovu, nespúšťaj floodFill do kovu
                continue
        cv2.floodFill(bgr, ff_mask, (sx, sy), 0, lo_up, lo_up, ff_flags)

    bg_mask = ff_mask[1:-1, 1:-1] > 0
    if has_alpha:
        bg_mask |= pre_alpha <= 8

    return bg_mask, bg_rgb


def _composite_over_white(rgba_np, has_alpha: bool):
    """Zlúči prípadné už priehľadné pixely na čistú bielu pre jednotný floodFill."""
    _, np = _require_cv2_numpy()
    pre_alpha = rgba_np[:, :, 3]
    if has_alpha and int(pre_alpha.min()) < 255:
        a_norm = (pre_alpha.astype(np.float32) / 255.0)[..., None]
        rgb = np.clip(
            rgba_np[:, :, :3].astype(np.float32) * a_norm + 255.0 * (1.0 - a_norm),
            0.0,
            255.0,
        ).astype(np.uint8)
    else:
        rgb = rgba_np[:, :, :3].copy()
    return rgb, pre_alpha


def _extract_frame_rgba(
    src_path: Path,
    *,
    tolerance: int = 28,
    feather: float = 1.6,
    edge_shift: float = 0.85,
    decon_radius: float = 3.5,
):
    """Vyreže skutočný 32-bit RGBA alfa kanál kovového rámika bez poškodenia odleskov.

    Postup:
      1. Detekcia a orez prípadného vonkajšieho prázdneho okraja okolo kovových líšt,
         následne orez zo stredu na presný pomer 2:3 a resize na 1600 × 2400 px (LANCZOS).
      2. OpenCV floodFill (FLOODFILL_FIXED_RANGE | FLOODFILL_MASK_ONLY) zo 7 semienok
         mimo kovu: 4 vonkajšie rohy, stred ľavého/pravého okraja a stred výrezu karty.
      3. Výpočet presného euklidovského Signed Distance Field (distanceTransform) pre
         sub-pixelové smoothstep vyhladenie hrán.
      4. Farebná dekontaminácia okrajového pásma (un-matting + prítiahnutie čistej farby
         z jadra kovu cez distanceTransformWithLabels), aby na tmavom asfalte #181C24
         nezostal biely závoj.
    """
    Image, _, _, ImageOps = _require_pillow()
    cv2, np = _require_cv2_numpy()

    with Image.open(src_path) as raw_img:
        img = ImageOps.exif_transpose(raw_img)
        has_alpha = img.mode in ("RGBA", "LA") or (
            img.mode == "P" and "transparency" in img.info
        )
        img_rgba = img.convert("RGBA")

        # Ak kovový rámik v surovom AI výstupe pláva vo vnútri prázdneho okraja,
        # najprv orež vonkajší prázdny okraj, aby lišty presne dosadli na 2:3 okraje karty.
        raw_np = np.array(img_rgba, dtype=np.uint8)
        raw_rgb, raw_pre_alpha = _composite_over_white(raw_np, has_alpha)
        raw_bg_mask, _ = _floodfill_background_mask(
            raw_rgb, raw_pre_alpha, has_alpha, tolerance
        )
        raw_fg_mask = ~raw_bg_mask
        if has_alpha:
            raw_fg_mask &= raw_pre_alpha >= 96

        fg_ys, fg_xs = np.nonzero(raw_fg_mask)
        if len(fg_ys) > 0:
            x0, x1 = int(fg_xs.min()), int(fg_xs.max())
            y0, y1 = int(fg_ys.min()), int(fg_ys.max())
            src_h, src_w = raw_np.shape[:2]
            has_outer_margin = (
                x0 > 2 or y0 > 2 or x1 < src_w - 3 or y1 < src_h - 3
            )
            bbox_w = x1 - x0 + 1
            bbox_h = y1 - y0 + 1
            target_ratio = FRAME_TARGET_SIZE[0] / FRAME_TARGET_SIZE[1]
            bbox_ratio = bbox_w / max(bbox_h, 1)
            if has_outer_margin and abs(bbox_ratio - target_ratio) <= 0.12:
                img_rgba = img_rgba.crop((x0, y0, x1 + 1, y1 + 1))
                img_rgba = img_rgba.resize(FRAME_TARGET_SIZE, _get_lanczos())
            else:
                img_rgba = center_crop_and_resize(img_rgba, FRAME_TARGET_SIZE)
        else:
            img_rgba = center_crop_and_resize(img_rgba, FRAME_TARGET_SIZE)

    rgba_np = np.array(img_rgba, dtype=np.uint8)
    rgb, pre_alpha = _composite_over_white(rgba_np, has_alpha)
    bg_mask, bg_rgb = _floodfill_background_mask(
        rgb, pre_alpha, has_alpha, tolerance
    )

    # Euklidovský Signed Distance Field (SDF): kladný vnútri kovu, záporný v pozadí
    fg_u8 = (~bg_mask).astype(np.uint8)
    bg_u8 = bg_mask.astype(np.uint8)
    dist_in = cv2.distanceTransform(fg_u8, cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    dist_out = cv2.distanceTransform(bg_u8, cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    sdf = dist_in - dist_out

    feather_safe = max(float(feather), 1e-4)
    half_feather = feather_safe * 0.5
    t = np.clip((sdf - (float(edge_shift) - half_feather)) / feather_safe, 0.0, 1.0)
    # Hermite smoothstep pre hladký sub-pixelový prechod hrán
    alpha_f = t * t * (3.0 - 2.0 * t)

    if has_alpha and int(pre_alpha.min()) < 255:
        alpha_f = np.minimum(alpha_f, pre_alpha.astype(np.float32) / 255.0)

    # Farebná dekontaminácia proti bielemu závoju na hranách
    rgb_f = rgb.astype(np.float32)
    out_rgb_f = rgb_f.copy()

    decon_r = max(float(decon_radius), 1.5)
    solid_core = (dist_in >= decon_r) & (alpha_f >= 0.995)
    if not np.any(solid_core):
        solid_core = (dist_in >= 1.5) & (alpha_f >= 0.95)

    edge_band = (dist_in < decon_r) & (alpha_f > 0.0)
    if np.any(solid_core) and np.any(edge_band):
        # Jemne vyhladené farby vnútri pevného kovového jadra (bez pozadia)
        core_f = solid_core.astype(np.float32)
        weighted_rgb = cv2.GaussianBlur(rgb_f * core_f[..., None], (5, 5), 1.0)
        weight_sum = cv2.GaussianBlur(core_f, (5, 5), 1.0)
        smooth_core_rgb = np.where(
            weight_sum[..., None] > 1e-4,
            weighted_rgb / np.maximum(weight_sum[..., None], 1e-4),
            rgb_f,
        )

        # Najbližší pixel z čistého kovového jadra pre každý okrajový pixel
        non_core_u8 = (~solid_core).astype(np.uint8)
        _, labels = cv2.distanceTransformWithLabels(
            non_core_u8,
            cv2.DIST_L2,
            5,
            labelType=cv2.DIST_LABEL_PIXEL,
        )
        core_ys, core_xs = np.nonzero(solid_core)
        edge_labels = labels[edge_band] - 1
        nearest_core_rgb = smooth_core_rgb[core_ys[edge_labels], core_xs[edge_labels]]

        obs_col = rgb_f[edge_band]
        a_col = alpha_f[edge_band][..., None]
        bg_col = bg_rgb[None, :]

        # Inverzné odmatovanie (un-premultiply) polopriehľadných okrajových pixelov
        unmatted = np.clip(
            (obs_col - (1.0 - a_col) * bg_col) / np.maximum(a_col, 0.35),
            0.0,
            255.0,
        )

        # Plynulá váha podľa vzdialenosti od okraja (1.0 na vonkajšom okraji -> 0.0 v jadre)
        edge_t = np.clip(
            (decon_r - dist_in[edge_band]) / max(decon_r - 1.0, 1e-4),
            0.0,
            1.0,
        )
        edge_t = edge_t * edge_t * (3.0 - 2.0 * edge_t)
        edge_t_col = edge_t[..., None]

        pull_weight = np.clip(np.maximum(1.0 - a_col, edge_t_col * 0.85), 0.0, 1.0)
        decon_rgb = unmatted * (1.0 - pull_weight) + nearest_core_rgb * pull_weight

        # Ak okrajový pixel stále ťahá k farbe pozadia silnejšie než kovové jadro,
        # plynule ho nahradíme čistou farbou kovu
        dist_obs_bg = np.linalg.norm(obs_col - bg_col, axis=-1, keepdims=True)
        dist_core_bg = np.linalg.norm(nearest_core_rgb - bg_col, axis=-1, keepdims=True)
        contaminated = dist_obs_bg < dist_core_bg * 0.85
        decon_rgb = np.where(
            contaminated,
            decon_rgb * (1.0 - edge_t_col) + nearest_core_rgb * edge_t_col,
            decon_rgb,
        )

        out_rgb_f[edge_band] = decon_rgb

    alpha_u8 = np.clip(np.rint(alpha_f * 255.0), 0, 255).astype(np.uint8)
    out_rgb_u8 = np.clip(np.rint(out_rgb_f), 0, 255).astype(np.uint8)
    # Čisté nulové RGB na úplne priehľadných pixeloch (lepšia kompresia PNG bez farebného šumu)
    out_rgb_u8[alpha_u8 == 0] = 0

    out_rgba = np.dstack((out_rgb_u8, alpha_u8))
    transparent_pct = float(np.mean(alpha_u8 == 0) * 100.0)
    return Image.fromarray(out_rgba, mode="RGBA"), transparent_pct


def _build_frames_preview(processed_frames: Sequence[tuple[str, object, float]]) -> Path:
    """Vygeneruje kontrolný obrázok: horná polovica šachovnica, dolná polovica asfalt #181C24."""
    Image, ImageDraw, _, _ = _require_pillow()
    _, np = _require_cv2_numpy()

    tile_w, tile_h = 800, 1200  # polovičné 2:3 rozlíšenie pre ostrú kontrolu hrán
    pad = 40
    header_h = 56
    footer_h = 40
    count = len(processed_frames)

    canvas_w = pad + count * (tile_w + pad)
    canvas_h = header_h + tile_h + footer_h

    # Vytvor šachovnicové pozadie pre hornú polovicu dlaždice a tmavý asfalt #181C24 pre dolnú
    mid_y = tile_h // 2
    checker_size = 16
    yy, xx = np.indices((mid_y, tile_w))
    checker_pattern = ((yy // checker_size) + (xx // checker_size)) % 2

    tile_bg = np.empty((tile_h, tile_w, 4), dtype=np.uint8)
    light_sq = np.array([216, 220, 227, 255], dtype=np.uint8)
    dark_sq = np.array([174, 182, 194, 255], dtype=np.uint8)
    tile_bg[:mid_y] = np.where(checker_pattern[..., None] == 0, light_sq, dark_sq)
    tile_bg[mid_y:] = np.array([*ASPHALT_RGB, 255], dtype=np.uint8)
    # Tenká horizontálna deliaca čiara medzi šachovnicou a tmavým asfaltom
    tile_bg[max(0, mid_y - 1) : min(tile_h, mid_y + 1)] = np.array([255, 184, 0, 255], dtype=np.uint8)
    tile_bg_img = Image.fromarray(tile_bg, mode="RGBA")

    canvas = Image.new("RGBA", (canvas_w, canvas_h), (18, 21, 28, 255))
    draw = ImageDraw.Draw(canvas)

    for idx, (filename, frame_img, transparent_pct) in enumerate(processed_frames):
        x0 = pad + idx * (tile_w + pad)
        y0 = header_h

        scaled = frame_img.resize((tile_w, tile_h), _get_lanczos())
        composed = Image.alpha_composite(tile_bg_img, scaled)
        canvas.paste(composed, (x0, y0))

        # Jemný rámček okolo dlaždice + popisky
        draw.rectangle(
            [x0 - 1, y0 - 1, x0 + tile_w, y0 + tile_h],
            outline=(72, 82, 98, 255),
            width=1,
        )
        label = f"{filename}  |  {FRAME_TARGET_SIZE[0]}x{FRAME_TARGET_SIZE[1]} RGBA  |  alfa: {transparent_pct:.1f}%"
        draw.text((x0 + 4, 20), label, fill=(235, 240, 248, 255))

        # Malé vysvetľujúce štítky v ľavom okraji každej polovice
        draw.rectangle([x0 + 12, y0 + 12, x0 + 210, y0 + 36], fill=(18, 21, 28, 195))
        draw.text((x0 + 20, y0 + 18), "HORNA POLOVICA: SACHOVNICA", fill=(255, 245, 214, 255))

        draw.rectangle(
            [x0 + 12, y0 + mid_y + 12, x0 + 260, y0 + mid_y + 36],
            fill=(10, 12, 16, 215),
        )
        draw.text(
            (x0 + 20, y0 + mid_y + 18),
            "DOLNA POLOVICA: ASFALT #181C24",
            fill=(255, 212, 102, 255),
        )

    footer_text = (
        "Kontrola okrajov rámikov | Horná polovica: šachovnica (alfa) | "
        "Dolná polovica: tmavý asfalt #181C24 (kontrola bieleho závoja)"
    )
    draw.text((pad, header_h + tile_h + 12), footer_text, fill=(166, 178, 196, 255))

    RAW_FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(PREVIEW_FRAMES_PATH, format="PNG", optimize=True)
    return PREVIEW_FRAMES_PATH


def run_frames_mode(
    *,
    tolerance: int = 28,
    feather: float = 1.6,
    edge_shift: float = 0.85,
    decon_radius: float = 3.5,
) -> int:
    """Spracuje kovové rámiky v `raw_assets/frames/` a uloží čisté 32-bit RGBA PNG."""
    _require_pillow()
    _require_cv2_numpy()

    print("=== REŽIM FRAMES: Spracovanie kovových rámikov (1600 × 2400 px, 32-bit RGBA) ===")
    OUT_FRAMES_DIR.mkdir(parents=True, exist_ok=True)

    if not RAW_FRAMES_DIR.exists():
        print(f"[INFO] Priečinok `{RAW_FRAMES_DIR.relative_to(REPO_ROOT)}` zatiaľ neexistuje.")
        print(
            "       Vlož doň surové súbory: "
            + ", ".join(FRAME_FILENAMES)
        )
        return 0

    processed: list[tuple[str, object, float]] = []
    missing: list[str] = []

    for filename in FRAME_FILENAMES:
        src_path = RAW_FRAMES_DIR / filename
        if not src_path.is_file():
            missing.append(filename)
            print(f"  [CHÝBA] {src_path.relative_to(REPO_ROOT)}")
            continue

        out_path = OUT_FRAMES_DIR / filename
        rgba_img, transparent_pct = _extract_frame_rgba(
            src_path,
            tolerance=tolerance,
            feather=feather,
            edge_shift=edge_shift,
            decon_radius=decon_radius,
        )
        rgba_img.save(out_path, format="PNG", optimize=True, compress_level=9)
        size_kb = out_path.stat().st_size / 1024.0
        print(
            f"  [OK] {filename:18s} -> {out_path.relative_to(REPO_ROOT)} "
            f"({rgba_img.size[0]}×{rgba_img.size[1]}, {rgba_img.mode}, "
            f"{size_kb:.1f} KB, priehľadnosť {transparent_pct:.1f}%)"
        )
        processed.append((filename, rgba_img, transparent_pct))

    if processed:
        preview_path = _build_frames_preview(processed)
        preview_kb = preview_path.stat().st_size / 1024.0
        print(
            f"\n[PREVIEW] Kontrolný obrázok uložený do: "
            f"{preview_path.relative_to(REPO_ROOT)} ({preview_kb:.1f} KB)"
        )
    else:
        print("\n[INFO] Žiadny z očakávaných rámikov nebol nájdený na spracovanie.")

    if missing:
        print(f"[POZNÁMKA] Chýbajúce surové rámiky ({len(missing)}/{len(FRAME_FILENAMES)}): {', '.join(missing)}")

    return 0


def _collect_raw_art_files(raw_dir: Path) -> list[Path]:
    if not raw_dir.exists():
        return []
    files: list[Path] = []
    for entry in sorted(raw_dir.iterdir(), key=lambda p: p.name.lower()):
        if not entry.is_file():
            continue
        if entry.name.startswith(".") or entry.name.startswith("_"):
            continue
        if entry.suffix.lower() in SUPPORTED_ART_EXTENSIONS:
            files.append(entry)
    return files


def _print_card_inventory(out_art_dir: Path) -> None:
    """Vypíše detailný prehľad, koľko z 57 kariet (19 × 3) je pripravených a ktoré chýbajú."""
    existing_stems: set[str] = set()
    fallback_count = 0
    if out_art_dir.exists():
        for p in out_art_dir.iterdir():
            if p.is_file() and p.suffix.lower() == ".webp":
                existing_stems.add(p.stem)
                if p.stem.startswith("first_"):
                    fallback_count += 1

    cat_count = len(CARD_CATEGORIES)
    total = cat_count * len(CARD_SIZES)
    ready: list[str] = []
    missing_by_cat: list[tuple[str, list[str]]] = []

    print(
        f"\n=== PREHĽAD {total} KARIET ({cat_count} kategórií × {len(CARD_SIZES)} veľkosti: small / medium / large) ==="
    )
    for cat in CARD_CATEGORIES:
        cat_missing: list[str] = []
        status_cells: list[str] = []
        for size in CARD_SIZES:
            stem = f"{cat}_{size}"
            if stem in existing_stems:
                ready.append(f"{stem}.webp")
                status_cells.append(f"[OK] {size:<6s}")
            else:
                cat_missing.append(f"{stem}.webp")
                status_cells.append(f"[--] {size:<6s}")
        if cat_missing:
            missing_by_cat.append((cat, cat_missing))
        print(f"  {cat:<15s}  " + "  ".join(status_cells))

    ready_count = len(ready)
    missing_count = total - ready_count
    pct = (ready_count / total * 100.0) if total else 0.0

    print(
        f"\nSúhrn: {ready_count} / {total} kariet pripravených ({pct:.1f}%), "
        f"chýba {missing_count}."
    )
    if fallback_count:
        print(
            f"Doplnkové fallback ilustrácie (`first_*.webp`) v "
            f"`{out_art_dir.relative_to(REPO_ROOT)}`: {fallback_count}"
        )

    if missing_by_cat:
        print("\nChýbajúce súbory:")
        for cat, files in missing_by_cat:
            print(f"  - {cat}: {', '.join(files)}")
    else:
        print(f"\nVšetkých {total} ilustrácií kariet je kompletne pripravených!")


def run_art_mode(*, webp_quality: int = 90, webp_method: int = 6) -> int:
    """Dávkovo spracuje ilustrácie z `raw_assets/art/` do `public/cards/art/*.webp`."""
    Image, _, ImageFilter, ImageOps = _require_pillow()

    print("=== REŽIM ART: Dávková konverzia ilustrácií kariet (1400 × 2100 px, WebP) ===")
    OUT_ART_DIR.mkdir(parents=True, exist_ok=True)

    raw_files = _collect_raw_art_files(RAW_ART_DIR)
    if not raw_files:
        if not RAW_ART_DIR.exists():
            print(f"[INFO] Priečinok `{RAW_ART_DIR.relative_to(REPO_ROOT)}` zatiaľ neexistuje.")
        else:
            print(f"[INFO] V `{RAW_ART_DIR.relative_to(REPO_ROOT)}` sa nenašli žiadne zdrojové obrázky.")
        print("       Vlož sem 2K obrázky (.png/.jpg/.jpeg/.webp), napr. `bager_small.png`.")
    else:
        converted = 0
        for src_path in raw_files:
            out_path = OUT_ART_DIR / f"{src_path.stem}.webp"
            with Image.open(src_path) as raw_img:
                img = ImageOps.exif_transpose(raw_img)
                orig_size = img.size

                # Ak má obrázok alfa kanál, zlúč ho na tmavé pozadie karty (#151921)
                if img.mode in ("RGBA", "LA") or (
                    img.mode == "P" and "transparency" in img.info
                ):
                    rgba = img.convert("RGBA")
                    bg = Image.new("RGBA", rgba.size, (*CARD_BG_RGB, 255))
                    img = Image.alpha_composite(bg, rgba).convert("RGB")
                else:
                    img = img.convert("RGB")

                img = center_crop_and_resize(img, ART_TARGET_SIZE)
                # Jemné doostrenie detailov po zmenšení z 2K
                img = img.filter(
                    ImageFilter.UnsharpMask(radius=1.2, percent=95, threshold=3)
                )
                img.save(
                    out_path,
                    format="WEBP",
                    quality=int(webp_quality),
                    method=int(webp_method),
                )

            out_kb = out_path.stat().st_size / 1024.0
            print(
                f"  [OK] {src_path.name} ({orig_size[0]}×{orig_size[1]}) -> "
                f"{out_path.relative_to(REPO_ROOT)} "
                f"({ART_TARGET_SIZE[0]}×{ART_TARGET_SIZE[1]}, {out_kb:.1f} KB)"
            )
            converted += 1

        print(f"\nSpracovaných ilustrácií: {converted}")

    _print_card_inventory(OUT_ART_DIR)
    return 0


def parse_args(argv: Iterable[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Spracovanie grafických podkladov kariet pre Garáž strojov "
            "(kovové rámiky RGBA + 2K ilustrácie do WebP)."
        )
    )
    parser.add_argument(
        "--mode",
        choices=("frames", "art", "all"),
        default="all",
        help="Režim spracovania: frames (kovové rámiky), art (ilustrácie strojov), all (oboje).",
    )
    parser.add_argument(
        "--tolerance",
        type=int,
        default=28,
        help="Tolerancia OpenCV floodFill pre pozadie rámikov (predvolene 28).",
    )
    parser.add_argument(
        "--feather",
        type=float,
        default=1.6,
        help="Šírka sub-pixelového SDF vyhladenia hrán rámikov v px (predvolene 1.6).",
    )
    parser.add_argument(
        "--edge-shift",
        type=float,
        default=0.85,
        help="Vnútorný posun SDF hranice v px proti bielemu okraju (predvolene 0.85).",
    )
    parser.add_argument(
        "--decon-radius",
        type=float,
        default=3.5,
        help="Polomer pásma farebnej dekontaminácie hrán rámikov v px (predvolene 3.5).",
    )
    parser.add_argument(
        "--webp-quality",
        type=int,
        default=90,
        help="Kvalita výstupného WebP pre ilustrácie kariet (predvolene 90).",
    )
    parser.add_argument(
        "--webp-method",
        type=int,
        default=6,
        help="Metóda kompresie WebP 0-6 pre ilustrácie kariet (predvolene 6).",
    )
    return parser.parse_args(list(argv) if argv is not None else None)


def main(argv: Iterable[str] | None = None) -> int:
    args = parse_args(argv)
    exit_code = 0

    if args.mode in ("frames", "all"):
        exit_code |= run_frames_mode(
            tolerance=args.tolerance,
            feather=args.feather,
            edge_shift=args.edge_shift,
            decon_radius=args.decon_radius,
        )

    if args.mode == "all":
        print()

    if args.mode in ("art", "all"):
        exit_code |= run_art_mode(
            webp_quality=args.webp_quality,
            webp_method=args.webp_method,
        )

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
