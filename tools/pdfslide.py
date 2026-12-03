"""Shared PDF page extraction for inventory.py and metrics.py (PyMuPDF).

Everything is read from PDF structure, plus one raster of the page for color sampling.
All lengths are also reported normalized to a 960 x 540 pt slide ("pt540") so that decks
with other page sizes (OPF renders 1280 x 720 pt) compare directly.
"""
import collections
import math
import re

import fitz
import numpy as np

RASTER_WIDTH = 1280
ICON_FONT = re.compile(r"symbol|icon|awesome|emoji|wingding|webding", re.I)

WEIGHT_WORDS = [
    ("extralight", 200), ("ultralight", 200), ("hairline", 100), ("thin", 100),
    ("semibold", 600), ("demibold", 600), ("demi", 600), ("extrabold", 800), ("ultrabold", 800),
    ("heavy", 800), ("black", 900), ("light", 300), ("medium", 500), ("bold", 700),
    ("book", 400), ("regular", 400), ("normal", 400), ("roman", 400),
]


def strip_subset(name):
    return re.sub(r"^[A-Z]{6}\+", "", name or "")


def parse_font_name(name, flags=0, descriptor_weight=None):
    """Return (family, weight, italic) from a PostScript-ish font name."""
    base = strip_subset(name)
    if "-" in base:
        family, style = base.split("-", 1)
    else:
        family, style = base, ""
    low = base.lower()
    style_low = style.lower() if style else low
    weight = None
    for word, w in WEIGHT_WORDS:
        if word in style_low:
            weight = w
            break
    if weight is None and not style:
        # names like GothamBold: look for a weight word at the end of the name
        for word, w in WEIGHT_WORDS:
            if low.endswith(word) and len(low) > len(word):
                weight = w
                family = base[: len(base) - len(word)]
                break
    if weight is None and descriptor_weight:
        weight = int(descriptor_weight)
    if weight is None:
        weight = 700 if flags & 16 else 400
    italic = "italic" in low or "oblique" in low or bool(flags & 2)
    family = re.sub(r"(MT|PS|Std|Pro)$", "", family) or family
    return family, weight, italic


def rel_lum(rgb):
    def ch(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = rel_lum(a), rel_lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def to_rgb255(c):
    if c is None:
        return None
    if isinstance(c, int):
        return ((c >> 16) & 255, (c >> 8) & 255, c & 255)
    if len(c) == 1:
        v = int(round(c[0] * 255))
        return (v, v, v)
    if len(c) == 4:  # CMYK
        cc, m, y, k = c
        return tuple(int(round(255 * (1 - min(1, x + k)))) for x in (cc, m, y))
    return tuple(int(round(x * 255)) for x in c[:3])


def hexc(rgb):
    return "#%02x%02x%02x" % tuple(int(v) for v in rgb)


def rgb_to_lab(rgb):
    r, g, b = [x / 255.0 for x in rgb]
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = lin(r), lin(g), lin(b)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = (0.2126 * r + 0.7152 * g + 0.0722 * b)
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    def f(t):
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = f(x), f(y), f(z)
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))


def delta_e(a, b):
    la, lb = rgb_to_lab(a), rgb_to_lab(b)
    return math.sqrt(sum((p - q) ** 2 for p, q in zip(la, lb)))


def cluster_colors(weighted, threshold=10.0):
    """Greedy clustering of [(rgb, weight)] by CIE76 distance; heaviest first.
    Returns [(rgb, weight)] sorted by weight desc."""
    items = sorted(weighted, key=lambda x: -x[1])
    clusters = []
    for rgb, w in items:
        lab = rgb_to_lab(rgb)
        for c in clusters:
            if math.sqrt(sum((p - q) ** 2 for p, q in zip(lab, c[2]))) < threshold:
                c[1] += w
                break
        else:
            clusters.append([rgb, w, lab])
    return [(c[0], c[1]) for c in clusters]


def parse_tounicode(doc, xref):
    """code -> unicode string for a font's ToUnicode CMap (bfchar and bfrange)."""
    m = {}
    try:
        key = doc.xref_get_key(xref, "ToUnicode")
        if key[0] != "xref":
            return m
        tx = int(key[1].split()[0])
        s = doc.xref_stream(tx).decode("latin1")
    except Exception:
        return m
    for block in re.findall(r"beginbfchar(.*?)endbfchar", s, re.S):
        for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            try:
                m[int(a, 16)] = bytes.fromhex(b).decode("utf-16-be", "ignore")
            except Exception:
                pass
    for block in re.findall(r"beginbfrange(.*?)endbfrange", s, re.S):
        for a, b, c in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            lo, hi, start = int(a, 16), int(b, 16), int(c, 16)
            for i in range(lo, min(hi, lo + 512) + 1):
                m[i] = chr(start + i - lo)
    return m


def font_descriptor(doc, xref):
    out = {}
    try:
        key = doc.xref_get_key(xref, "FontDescriptor")
        if key[0] == "xref":
            fx = int(key[1].split()[0])
            for k in ("FontName", "FontFamily", "FontWeight", "Flags"):
                v = doc.xref_get_key(fx, k)
                if v[0] != "null":
                    out[k] = v[1].strip("/()")
    except Exception:
        pass
    return out


class FontTable:
    """Per-document font facts: Type 3 fonts' code maps, so a Type 3 glyph run can be named."""

    def __init__(self, doc):
        self.doc = doc
        self.t3 = {}  # xref -> {map, name, weight}
        self.kinds = {}  # basefont (stripped) -> set of (type, embedded)

    def page_fonts(self, page):
        out = []
        for f in page.get_fonts(full=True):
            xref, ext, ftype, basefont = f[0], f[1], f[2], f[3]
            if ftype == "Type3":
                if xref not in self.t3:
                    desc = font_descriptor(self.doc, xref)
                    self.t3[xref] = {
                        "map": parse_tounicode(self.doc, xref),
                        "name": desc.get("FontName") or basefont or "Type3-%d" % xref,
                        "weight": desc.get("FontWeight"),
                    }
                name = self.t3[xref]["name"]
            else:
                name = basefont
            emb = ext not in ("n/a", "") or ftype == "Type3"
            out.append({"xref": xref, "type": ftype, "name": strip_subset(name), "embedded": emb})
        return out

    def resolve_t3(self, page_t3_xrefs, codes):
        """Pick the Type 3 font whose code->unicode map explains the (code, char) pairs best."""
        best, score = None, -1
        for x in page_t3_xrefs:
            m = self.t3[x]["map"]
            s = sum(1 for code, ch in codes if m.get(code) == ch)
            if s > score:
                best, score = x, s
        if best is None:
            return None
        return self.t3[best]


def classify_items(items, rect):
    """Classify a drawing path geometrically: rect, roundrect, ellipse, line, polyline, polygon, curve.
    Returns (kind, corner_radius_pt or None)."""
    ops = [i[0] for i in items]
    n = len(ops)
    if n == 0:
        return "empty", None
    if all(o == "re" for o in ops):
        return ("rect" if n == 1 else "rects"), None
    if n == 1 and ops[0] == "qu":
        return "quad", None
    r = fitz.Rect(rect)
    x0, y0, x1, y1 = r.x0, r.y0, r.x1, r.y1
    tol = max(0.6, 0.004 * max(r.width, r.height))

    def on_edge(p):
        return min(abs(p.x - x0), abs(p.x - x1)) < tol or min(abs(p.y - y0), abs(p.y - y1)) < tol

    lines = [i for i in items if i[0] == "l"]
    curves = [i for i in items if i[0] == "c"]
    others = [i for i in items if i[0] not in ("l", "c")]
    if others:
        return "curve", None
    if not curves:
        if n == 1:
            return "line", None
        axis = all(abs(i[1].x - i[2].x) < 0.01 or abs(i[1].y - i[2].y) < 0.01 for i in lines)
        if axis and all(on_edge(i[1]) and on_edge(i[2]) for i in lines) and n in (3, 4, 5):
            return "rect", None
        pts = [i[1] for i in lines] + [lines[-1][2]]
        closed = abs(pts[0].x - pts[-1].x) < 0.5 and abs(pts[0].y - pts[-1].y) < 0.5
        return ("polygon" if closed or n >= 3 else "polyline"), None
    # ellipse: only curves, endpoints on the inscribed ellipse
    if not lines and r.width > 0 and r.height > 0:
        cx, cy, a, b = (x0 + x1) / 2, (y0 + y1) / 2, r.width / 2, r.height / 2
        pts = [i[1] for i in curves] + [i[4] for i in curves]
        dev = [abs(((p.x - cx) / a) ** 2 + ((p.y - cy) / b) ** 2 - 1) for p in pts]
        if max(dev) < 0.06:
            return "ellipse", None
    # rounded rectangle: straight parts axis-aligned on the box edges, curves inside corner squares
    if lines and r.width > 0 and r.height > 0:
        axis_edge = all((abs(i[1].x - i[2].x) < 0.01 or abs(i[1].y - i[2].y) < 0.01) and on_edge(i[1]) and on_edge(i[2])
                        for i in lines)
        if axis_edge and len(lines) <= 4:
            rad = 0.0
            ok = True
            for i in curves:
                for p in (i[1], i[4]):
                    dx = min(abs(p.x - x0), abs(p.x - x1))
                    dy = min(abs(p.y - y0), abs(p.y - y1))
                    if not on_edge(p) and (dx > r.width / 2 + tol or dy > r.height / 2 + tol):
                        ok = False
                    rad = max(rad, min(dx, dy) if not on_edge(p) else 0, dx if abs(p.y - y0) < tol or abs(p.y - y1) < tol else 0)
            if ok and rad <= min(r.width, r.height) / 2 + tol:
                return "roundrect", round(rad, 2)
    return "curve", None


def area(r):
    r = fitz.Rect(r)
    return 0.0 if r.is_empty else r.width * r.height


def render_raster(page, width=RASTER_WIDTH):
    z = width / page.rect.width
    pix = page.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3]
    return arr, z


def mode_color(region):
    """Modal color of a pixel region (quantized to 32 levels), returned as the mean of the modal bin."""
    if region.size == 0:
        return None
    px = region.reshape(-1, 3).astype(np.int32)
    q = px >> 3
    keys = (q[:, 0] << 10) | (q[:, 1] << 5) | q[:, 2]
    vals, counts = np.unique(keys, return_counts=True)
    k = vals[np.argmax(counts)]
    sel = px[keys == k]
    return tuple(int(v) for v in sel.mean(axis=0)), counts.max() / len(keys)


def _pix_array(page, width):
    z = width / page.rect.width
    pix = page.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3].astype(np.int16), z


def image_masks(path, width=960):
    """Visible region of every placed image, measured by rendering: each image is replaced in turn by a flat magenta
    picture in a scratch copy of the document (never saved) and the changed pixels are the image's visible region.
    This sees every clip, crop and mask applied by the content stream (but not the image's own soft mask, which is
    reported separately). Returns {(page_no, rounded bbox): {visible, fill_ratio, corners_cut}}."""
    base = fitz.open(path)
    out = {}
    uses = collections.defaultdict(list)
    for pno, page in enumerate(base):
        for info in page.get_image_info(xrefs=True):
            if info["xref"]:
                uses[info["xref"]].append((pno, fitz.Rect(info["bbox"])))
    orig = {}
    magenta = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 2, 2), False)
    magenta.set_rect(magenta.irect, (255, 0, 255))
    for xref, places in uses.items():
        doc = fitz.open(path)
        try:
            doc[places[0][0]].replace_image(xref, pixmap=magenta)
        except Exception:
            doc.close()
            continue
        for pno in sorted({p for p, _ in places}):
            if pno not in orig:
                orig[pno] = _pix_array(base[pno], width)
            a, z = orig[pno]
            b, _ = _pix_array(doc[pno], width)
            changed = np.abs(a - b).max(axis=2) > 24
            for p2, bb in places:
                if p2 != pno:
                    continue
                h, w = changed.shape
                x0, y0 = max(0, int(bb.x0 * z)), max(0, int(bb.y0 * z))
                x1, y1 = min(w, int(math.ceil(bb.x1 * z))), min(h, int(math.ceil(bb.y1 * z)))
                sub = changed[y0:y1, x0:x1]
                key = (pno, tuple(round(v) for v in bb))
                if sub.size == 0 or not sub.any():
                    out[key] = {"visible": fitz.Rect(), "fill_ratio": 0.0, "corners_cut": 0}
                    continue
                ys, xs = np.nonzero(sub)
                vy0, vy1, vx0, vx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                region = sub[vy0:vy1, vx0:vx1]
                k = 2
                corners = [region[:k, :k], region[:k, -k:], region[-k:, :k], region[-k:, -k:]]
                cut = sum(1 for c in corners if c.mean() < 0.5) if min(region.shape) >= 8 else 0
                out[key] = {
                    "visible": fitz.Rect((x0 + vx0) / z, (y0 + vy0) / z, (x0 + vx1) / z, (y0 + vy1) / z),
                    "fill_ratio": float(region.mean()), "corners_cut": cut,
                }
        doc.close()
    return out


def smask_corners(doc, xref):
    """Share of the four corners of an image's soft mask that are transparent (alpha < 50%)."""
    try:
        sm = doc.xref_get_key(xref, "SMask")
        if sm[0] != "xref":
            return None
        pix = fitz.Pixmap(doc, int(sm[1].split()[0]))
        a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, 0]
        k = max(1, min(a.shape) // 40)
        corners = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:]]
        return sum(1 for c in corners if c.mean() < 128)
    except Exception:
        return None


def extract_page(doc, page, fonts, raster=True, masks=None):
    W, H = page.rect.width, page.rect.height
    s540 = 540.0 / H
    pf = fonts.page_fonts(page)
    t3_xrefs = [f["xref"] for f in pf if f["type"] == "Type3"]

    # drawings (extended: clips and groups too)
    ext = page.get_drawings(extended=True)
    paths = [d for d in ext if d["type"] in ("f", "s", "fs")]
    clips = [d for d in ext if d["type"] == "clip"]
    groups = [d for d in ext if d["type"] == "group"]

    # text runs from the trace
    trace = page.get_texttrace()
    raw = []
    for t in trace:
        chars = t["chars"]
        if not chars:
            continue
        is_t3 = t["font"] == "Unnamed-T3"
        rec = {
            "font_raw": t["font"], "t3": is_t3, "size": t["size"], "ttype": t["type"],
            "color": to_rgb255(t["color"]), "opacity": t.get("opacity", 1.0),
            "chars": chars, "bbox": fitz.Rect(t["bbox"]), "dir": t["dir"],
        }
        raw.append(rec)
    # merge consecutive Type 3 glyph entries into runs (this writer emits one Tj per glyph)
    runs = []
    for r in raw:
        if runs:
            p = runs[-1]
            same = (p["font_raw"] == r["font_raw"] and abs(p["size"] - r["size"]) < 0.01 and p["ttype"] == r["ttype"]
                    and p["color"] == r["color"] and abs(p["chars"][-1][2][1] - r["chars"][0][2][1]) < 0.5
                    and -2 < r["chars"][0][2][0] - p["bbox"].x1 < 0.6 * r["size"])
            if same and r["t3"]:
                p["chars"] = p["chars"] + r["chars"]
                p["bbox"] |= r["bbox"]
                continue
        runs.append(dict(r))

    glyph_ids = set()
    spans = []
    for r in runs:
        text = "".join(chr(c[0]) for c in r["chars"])
        weight_desc = None
        if r["t3"]:
            info = fonts.resolve_t3(t3_xrefs, [(c[1], chr(c[0])) for c in r["chars"]])
            fname = info["name"] if info else "Type3-unknown"
            weight_desc = info["weight"] if info else None
            # glyph procedures are drawn as fill paths inside the run box: they carry the visible color
            box = fitz.Rect(r["bbox"]) + (-1, -1, 1, 1)
            fills = collections.Counter()
            for i, d in enumerate(paths):
                if i in glyph_ids:
                    continue
                if d["rect"] in box and d["rect"].width < 2 * r["size"] and d["rect"].height < 2 * r["size"]:
                    glyph_ids.add(i)
                    if d.get("fill") is not None:
                        fills[to_rgb255(d["fill"])] += 1
            color = fills.most_common(1)[0][0] if fills else r["color"]
            visible = bool(fills) or not text.strip()
        else:
            fname = r["font_raw"]
            color = r["color"]
            visible = r["ttype"] != 3
        family, weight, italic = parse_font_name(fname, 0, weight_desc)
        # letter spacing: gap between one glyph's advance box and the next glyph's origin, in em
        gaps = []
        ch = r["chars"]
        for a, b in zip(ch, ch[1:]):
            if chr(a[0]).strip() and chr(b[0]).strip():
                gaps.append((b[2][0] - a[3][2]) / r["size"])
        spans.append({
            "text": text, "font": strip_subset(fname), "family": family, "weight": weight, "italic": italic,
            "type3": r["t3"], "size": r["size"], "size540": r["size"] * s540, "color": color,
            "opacity": r["opacity"], "bbox": r["bbox"], "visible": visible,
            "tracking": float(np.median(gaps)) if len(gaps) >= 3 else None,
            "horizontal": abs(r["dir"][1]) < 0.01,
        })

    # icon fonts (ligature glyphs such as symbol fonts) are not text
    for sp in spans:
        sp["icon"] = bool(ICON_FONT.search(sp["font"]))
    icon_boxes = [sp["bbox"] for sp in spans if sp["icon"]]

    # lines and blocks from the text dict, re-split: a dict line is cut where the span size changes by more than 10%,
    # and consecutive lines form one block only if they share a size and sit close under each other
    td = page.get_text("dict", flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)
    sublines = []
    for b in td["blocks"]:
        if b["type"] != 0:
            continue
        for ln in b["lines"]:
            cur = None
            for sp in ln["spans"]:
                if not sp["text"].strip():
                    if cur is not None:
                        cur["text"] += sp["text"]
                    continue
                r = fitz.Rect(sp["bbox"])
                c = fitz.Point((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)
                if any(c in ib for ib in icon_boxes):
                    continue
                if cur is not None and abs(sp["size"] - cur["size"]) <= 0.1 * cur["size"]:
                    cur["text"] += sp["text"]
                    cur["bbox"] |= r
                    cur["size"] = max(cur["size"], sp["size"])
                else:
                    if cur is not None:
                        sublines.append(cur)
                    cur = {"text": sp["text"], "bbox": r, "size": sp["size"], "dir": ln["dir"]}
            if cur is not None:
                sublines.append(cur)
    blocks = []
    for ln in sublines:
        ln["size540"] = ln["size"] * s540
        if blocks:
            prev = blocks[-1]["lines"][-1]
            bb = blocks[-1]["bbox"]
            same = abs(ln["size"] - prev["size"]) <= 0.1 * prev["size"]
            gap = ln["bbox"].y0 - prev["bbox"].y1
            overlap = min(ln["bbox"].x1, bb.x1) - max(ln["bbox"].x0, bb.x0)
            if same and -0.3 * ln["size"] <= gap <= 1.0 * ln["size"] and overlap > 0:
                blocks[-1]["lines"].append(ln)
                blocks[-1]["bbox"] |= ln["bbox"]
                continue
        blocks.append({"bbox": fitz.Rect(ln["bbox"]), "lines": [ln]})

    # images, with the clip that crops them (heuristic: unique clip rects overlapping the image)
    images = []
    clip_rects = []
    seen = set()
    for c in clips:
        r = fitz.Rect(c.get("scissor") or c.get("rect"))
        key = tuple(round(v) for v in r)
        curved = any(i[0] == "c" for i in c.get("items", []))
        if key in seen:
            if curved:
                for cr in clip_rects:
                    if cr["key"] == key:
                        cr["curved"] = True
            continue
        seen.add(key)
        clip_rects.append({"key": key, "rect": r, "curved": curved})
    page_area = W * H
    for info in page.get_image_info(xrefs=True):
        bb = fitz.Rect(info["bbox"])
        vis = bb & page.rect
        curved = False
        cropped = False
        best = None
        for cr in clip_rects:
            r = cr["rect"]
            if r.width >= W - 1 and r.height >= H - 1:
                continue
            inter = bb & r
            if inter.is_empty or area(inter) < 0.5 * area(r):
                continue
            if best is None or area(r) < area(best["rect"]):
                best = cr
        if best is not None:
            v2 = vis & best["rect"]
            if not v2.is_empty:
                if area(v2) < area(vis) * 0.98:
                    cropped = True
                vis = v2
            near = [cr for cr in clip_rects if all(abs(a - b) <= 2 for a, b in zip(cr["key"], best["key"]))]
            curved = any(cr["curved"] for cr in near)
        smask = False
        try:
            smask = doc.xref_get_key(info["xref"], "SMask")[0] == "xref" if info["xref"] else bool(info.get("has-mask"))
        except Exception:
            smask = bool(info.get("has-mask"))
        corners_cut = None
        fill_ratio = None
        mk = (masks or {}).get((page.number, tuple(round(v) for v in bb)))
        if mk is not None:
            vis = mk["visible"] & page.rect
            cropped = area(vis) < area(bb & page.rect) * 0.98
            corners_cut, fill_ratio = mk["corners_cut"], mk["fill_ratio"]
        sm_cut = smask_corners(doc, info["xref"]) if smask and info["xref"] else None
        pw, ph = info["width"], info["height"]
        eff_ppi = (pw / (bb.width / 72.0)) if bb.width > 0 else None
        images.append({
            "bbox": bb, "visible": vis, "px": (pw, ph), "ppi": eff_ppi,
            "ppi540": eff_ppi / s540 if eff_ppi else None,
            "share": area(vis) / page_area if not vis.is_empty else 0.0,
            "curved_clip": curved if mk is None else bool(corners_cut), "corners_cut": corners_cut, "fill_ratio": fill_ratio,
            "smask_corners_transparent": sm_cut, "measured_by_render": mk is not None,
            "cropped": cropped, "smask": smask, "has_mask": bool(info.get("has-mask")),
            "xref": info["xref"],
        })

    # shapes (non-glyph paths)
    shapes = []
    for i, d in enumerate(paths):
        if i in glyph_ids:
            continue
        r = fitz.Rect(d["rect"])
        kind, radius = classify_items(d["items"], r)
        shapes.append({
            "type": d["type"], "kind": kind, "radius": radius, "rect": r,
            "fill": to_rgb255(d.get("fill")) if d.get("fill") is not None else None,
            "stroke": to_rgb255(d.get("color")) if d.get("color") is not None and d["type"] != "f" else None,
            "width": d.get("width"), "dashes": d.get("dashes"),
            "fill_opacity": d.get("fill_opacity"), "stroke_opacity": d.get("stroke_opacity"),
            "area_share": area(r) / page_area,
            "page_cover": r.width >= W * 0.98 and r.height >= H * 0.98,
        })
    shading = sum(1 for t, b in page.get_bboxlog() if t == "fill-shade")

    out = {
        "W": W, "H": H, "s540": s540, "fonts": pf, "spans": spans, "blocks": blocks, "images": images,
        "shapes": shapes, "glyph_paths": len(glyph_ids), "clips": clip_rects, "groups": groups,
        "shadings": shading, "links": page.get_links(), "annots": [a.type[1] for a in page.annots()],
        "widgets": len(list(page.widgets())),
    }
    if raster:
        arr, z = render_raster(page)
        out["raster"] = arr
        out["z"] = z
    return out
