"""Turn the raw camera files in pictures/ into web-sized images + a manifest.

Usage:  python3 scripts/build_photo_assets.py

For every JPG/PNG in pictures/<collection>/ it writes
  assets/images/photography/<slug>/<name>.jpg        (long edge 2400px, for viewing / zoom)
  assets/images/photography/<slug>/mid/<name>.jpg    (long edge 1400px, for photos shown large on the page)
  assets/images/photography/<slug>/thumb/<name>.jpg  (long edge 700px, for the book / near views)
  assets/images/photography/<slug>/wall/<name>.jpg   (long edge 480px, small copies for the intro strips)
and assets/images/photography/manifest.json with size, orientation, camera settings and
average colour ("lab"), which the portfolio page reads to place photos. No dates are kept.

Every image is signed with pictures/watermark.png (centred, near the bottom edge). The name alone
(without the lines and the ©), recoloured in ink, is written to
assets/images/photography/brand/signature.png for the introduction wall.

Raw files (.CR3) and folders whose name starts with "_" are skipped.
Re-running only rebuilds images that are missing (colours are always recomputed), unless the
watermark or its settings changed, in which case everything is rebuilt.
"""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "pictures"
OUT = ROOT / "assets" / "images" / "photography"
FULL_EDGE, MID_EDGE, THUMB_EDGE, WALL_EDGE = 2400, 1400, 700, 480
EXTS = {".jpg", ".jpeg", ".png"}
REMOVED = {"graduation/7L6A1208", "graduation/7L6A1209"}            # taken off the website: never built again

WATERMARK = SRC / "watermark.png"
WM_WIDTH = {"portrait": 0.34, "square": 0.30, "landscape": 0.24}   # share of the photo's width
WM_MARGIN = 0.03                                                    # share of the short edge
WM_OPACITY = 0.85
WM_PLACE = "bottom-centre"
INK = (44, 62, 80)                                                  # the site's ink, #2C3E50


def load_watermark():
    """The signature, cropped to its strokes (None if there is no watermark file)."""
    if not WATERMARK.exists():
        return None
    wm = Image.open(WATERMARK).convert("RGBA")
    return wm.crop(wm.getchannel("A").getbbox())


def sign(img: Image.Image, wm) -> Image.Image:
    """Put the signature centred near the bottom edge, with a faint shadow so the light
    strokes still read over a bright sky."""
    if wm is None:
        return img
    w, h = img.size
    orient = "portrait" if h > w * 1.05 else "landscape" if w > h * 1.05 else "square"
    ww = max(60, round(w * WM_WIDTH[orient]))
    mark = wm.resize((ww, round(wm.height * ww / wm.width)), Image.LANCZOS)
    alpha = mark.getchannel("A").point(lambda a: round(a * WM_OPACITY))
    m = round(min(w, h) * WM_MARGIN)
    x, y = (w - mark.width) // 2, h - mark.height - m
    shadow = Image.new("RGBA", mark.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.point(lambda a: round(a * 0.35)).filter(ImageFilter.GaussianBlur(max(1, ww // 140))))
    out = img.convert("RGBA")
    out.alpha_composite(shadow, (x + max(1, ww // 300), y + max(1, ww // 300)))
    mark.putalpha(alpha)
    out.alpha_composite(mark, (x, y))
    return out.convert("RGB")


def name_only(wm):
    """The handwritten name on its own: the watermark is a row of separate pieces (line, ©,
    name, line); the name is the piece with the tallest strokes."""
    a = np.asarray(wm.getchannel("A")) > 20
    xs = np.where(a.any(0))[0]
    pieces, start = [], xs[0]
    for prev, x in zip(xs, xs[1:]):
        if x - prev > 25:                                   # a gap between pieces
            pieces.append((start, prev)); start = x
    pieces.append((start, xs[-1]))
    def height(p):
        rows = np.where(a[:, p[0]:p[1] + 1].any(1))[0]
        return rows[-1] - rows[0]
    x0, x1 = max(pieces, key=height)
    part = wm.crop((x0, 0, x1 + 1, wm.height))
    return part.crop(part.getchannel("A").getbbox())


def write_signature(wm):
    """An ink-coloured copy of the name for the light introduction wall."""
    if wm is None:
        return
    (OUT / "brand").mkdir(parents=True, exist_ok=True)
    wm = name_only(wm)
    ink = Image.new("RGBA", wm.size, INK + (0,))
    ink.putalpha(wm.getchannel("A"))
    ink.thumbnail((1400, 1400), Image.LANCZOS)
    ink.save(OUT / "brand" / "signature.png", optimize=True)


def stamp_of(wm_path: Path) -> str:
    """Changes whenever the watermark file or its settings change, so the images are re-signed."""
    h = hashlib.sha1(wm_path.read_bytes() if wm_path.exists() else b"")
    h.update(repr((WM_WIDTH, WM_MARGIN, WM_OPACITY, WM_PLACE, FULL_EDGE, THUMB_EDGE, WALL_EDGE)).encode())
    return h.hexdigest()


def slugify(name: str) -> str:
    return name.split(":")[0].strip().lower().replace(" ", "-")


def colour_of(img: Image.Image):
    """The photo's overall colour as CIE Lab [L, a, b], from a small copy of it.
    The grid view groups each series by these, so every row holds one colour family."""
    small = img.copy()
    small.thumbnail((64, 64))
    rgb = np.asarray(small, dtype=np.float64) / 255
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    xyz = lin.reshape(-1, 3) @ np.array([[0.4124, 0.3576, 0.1805],
                                         [0.2126, 0.7152, 0.0722],
                                         [0.0193, 0.1192, 0.9505]]).T
    xyz /= np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    lab = np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)
    return [round(float(v), 1) for v in lab.mean(0)]


def camera_info(img: Image.Image):
    """Exposure settings for the viewfinder readout (None when the file has no EXIF)."""
    exif = img.getexif()
    sub = exif.get_ifd(0x8769)
    f, t, iso, fl = sub.get(33437), sub.get(33434), sub.get(34855), sub.get(37386)
    if not (f or t or iso):
        return None
    shutter = None
    if t:
        t = float(t)
        shutter = f"1/{round(1 / t)}" if t < 1 else f"{t:g}s"
    return {
        "f": f"{float(f):.1f}".rstrip("0").rstrip(".") if f else None,
        "shutter": shutter,
        "iso": int(iso) if iso else None,
        "mm": round(float(fl)) if fl else None,
        "body": (exif.get(272) or "").strip("\x00 ") or None,
    }


def resized(img: Image.Image, edge: int) -> Image.Image:
    img = img.copy()
    img.thumbnail((edge, edge), Image.LANCZOS)
    return img


def main():
    manifest = {}
    wm = load_watermark()
    write_signature(wm)
    stamp_file = OUT / ".watermark-stamp"
    stamp = stamp_of(WATERMARK)
    rebuild = not stamp_file.exists() or stamp_file.read_text() != stamp
    if rebuild:
        print("watermark changed: re-signing every image")
    for folder in sorted(p for p in SRC.iterdir() if p.is_dir() and not p.name.startswith("_")):
        slug = slugify(folder.name)
        files = sorted(f for f in folder.iterdir() if f.suffix.lower() in EXTS)
        if not files:
            continue
        (OUT / slug / "thumb").mkdir(parents=True, exist_ok=True)
        (OUT / slug / "wall").mkdir(parents=True, exist_ok=True)
        (OUT / slug / "mid").mkdir(parents=True, exist_ok=True)
        items = []
        for f in files:
            if f.name.startswith(".") or f"{slug}/{f.stem}" in REMOVED:
                continue
            name = f.stem + ".jpg"
            full_p, thumb_p = OUT / slug / name, OUT / slug / "thumb" / name
            wall_p = OUT / slug / "wall" / name
            mid_p = OUT / slug / "mid" / name
            with Image.open(f) as src:
                cam = camera_info(src)
                img = ImageOps.exif_transpose(src).convert("RGB")
                w, h = img.size
                if rebuild or not (full_p.exists() and thumb_p.exists() and wall_p.exists()):
                    full = sign(resized(img, FULL_EDGE), wm)          # signed once, then scaled down
                    full.save(full_p, "JPEG", quality=84, optimize=True, progressive=True)
                    resized(full, THUMB_EDGE).save(thumb_p, "JPEG", quality=80, optimize=True, progressive=True)
                    resized(full, WALL_EDGE).save(wall_p, "JPEG", quality=80, optimize=True)
                    resized(full, MID_EDGE).save(mid_p, "JPEG", quality=80, optimize=True, progressive=True)
                elif not mid_p.exists():                                # the middle size came later: cut it from the signed copy
                    resized(Image.open(full_p).convert("RGB"), MID_EDGE).save(mid_p, "JPEG", quality=80, optimize=True, progressive=True)
                lab = colour_of(Image.open(wall_p).convert("RGB"))
            items.append({
                "src": f"assets/images/photography/{slug}/{name}",
                "mid": f"assets/images/photography/{slug}/mid/{name}",
                "thumb": f"assets/images/photography/{slug}/thumb/{name}",
                "wall": f"assets/images/photography/{slug}/wall/{name}",
                "w": w, "h": h,
                "orient": "portrait" if h > w * 1.05 else "landscape" if w > h * 1.05 else "square",
                "lab": lab,
                "cam": cam,
            })
            print(f"{slug:12s} {name:44s} {lab}")
        manifest[slug] = {"title": folder.name.split(":")[0], "items": items}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
    # Same data as a script, so photography.html also works when opened straight from disk.
    (OUT / "manifest.js").write_text("window.PHOTO_MANIFEST = " + json.dumps(manifest) + ";\n")
    stamp_file.write_text(stamp)
    print("manifest:", OUT / "manifest.json")


if __name__ == "__main__":
    main()
