"""Look-and-feel metrics of slide decks, measured from PDFs (any producer).

Usage: python -I tools/metrics.py --json out.json --md out.md [--group-by-parent] [--sample-png dir] a.pdf ...

All lengths are in pt on a 960 x 540 pt slide ("pt540"): a page of another size is scaled by 540 / page height.
Per slide and per deck; see the Markdown output for the definitions and the known weaknesses of each metric.
"""
import argparse
import collections
import json
import math
import os
import re
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fitz  # noqa: E402
import numpy as np  # noqa: E402
import pdfslide as ps  # noqa: E402

DARK_LUM = 0.179  # relative luminance where contrast with white equals contrast with black


def is_numeric(text):
    t = re.sub(r"\s", "", text)
    if not t:
        return False
    digits = sum(c.isdigit() for c in t)
    letters = sum(c.isalpha() for c in t)
    return digits >= 1 and digits >= 2 * letters and len(t) <= 12


def median(v):
    v = [x for x in v if x is not None]
    return statistics.median(v) if v else None


def pctl(v, q):
    v = sorted(x for x in v if x is not None)
    if not v:
        return None
    k = (len(v) - 1) * q
    f = math.floor(k)
    c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def rnd(x, n=1):
    return None if x is None else round(float(x), n)


def cluster_1d(values, tol):
    """values sorted -> list of clusters (lists) where consecutive values differ by <= tol."""
    out = []
    for v in sorted(values):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return out


def raster_palette(arr, z, images, page_rect, min_share=0.01):
    """Raster colors outside picture regions, clustered (CIE76 < 10). Returns [(hex, share)] and the mask share."""
    h, w, _ = arr.shape
    mask = np.ones((h, w), dtype=bool)
    for im in images:
        v = im["visible"]
        if v.is_empty:
            continue
        x0, y0 = max(0, int(v.x0 * z)), max(0, int(v.y0 * z))
        x1, y1 = min(w, int(math.ceil(v.x1 * z))), min(h, int(math.ceil(v.y1 * z)))
        mask[y0:y1, x0:x1] = False
    px = arr[mask].astype(np.int32)
    if len(px) == 0:
        return [], 0.0
    q = px >> 3
    keys = (q[:, 0] << 10) | (q[:, 1] << 5) | q[:, 2]
    vals, counts = np.unique(keys, return_counts=True)
    total = counts.sum()
    keep = counts >= total * 0.001
    weighted = []
    for k, c in zip(vals[keep], counts[keep]):
        rgb = (((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4)
        weighted.append((rgb, c / total))
    cl = ps.cluster_colors(weighted, 10.0)
    return [(ps.hexc(c), round(wt, 4)) for c, wt in cl if wt >= min_share], float(mask.mean())


def text_contrast(arr, z, bbox, color, opacity=1.0):
    """Background behind a text box: modal raster color among pixels not close to the text color."""
    h, w, _ = arr.shape
    x0, y0 = max(0, int(bbox.x0 * z) - 2), max(0, int(bbox.y0 * z) - 2)
    x1, y1 = min(w, int(math.ceil(bbox.x1 * z)) + 2), min(h, int(math.ceil(bbox.y1 * z)) + 2)
    if x1 <= x0 or y1 <= y0:
        return None, None, None
    crop = arr[y0:y1, x0:x1].reshape(-1, 3).astype(np.int32)
    tc = np.array(color, dtype=np.int32)
    dist = np.sqrt(((crop - tc) ** 2).sum(axis=1))
    far = crop[dist > 40]
    if len(far) < 0.15 * len(crop):
        # the box is almost all text-colored (or text invisible against the background): fall back to all pixels
        far = crop
    q = far >> 3
    keys = (q[:, 0] << 10) | (q[:, 1] << 5) | q[:, 2]
    vals, counts = np.unique(keys, return_counts=True)
    k = vals[np.argmax(counts)]
    bg = tuple(int(v) for v in far[keys == k].mean(axis=0))
    # raster check: the pixel farthest from the background (98th percentile) is what the text looks like
    d2 = np.sqrt(((crop - np.array(bg)) ** 2).sum(axis=1))
    i = np.argsort(d2)[int(0.98 * (len(d2) - 1))]
    fg_r = tuple(int(v) for v in crop[i])
    op = 1.0 if opacity is None else max(0.0, min(1.0, opacity))
    eff = tuple(op * c + (1 - op) * b for c, b in zip(color, bg))  # text drawn with opacity < 1 blends with the background
    return bg, ps.contrast(eff, bg), ps.contrast(fg_r, bg)


def slide_metrics(doc, page, fonts, index, masks=None):
    e = ps.extract_page(doc, page, fonts, raster=True, masks=masks)
    W, H, s, arr, z = e["W"], e["H"], e["s540"], e["raster"], e["z"]
    page_rect = page.rect
    spans = [sp for sp in e["spans"] if sp["visible"] and sp["text"].strip() and sp["horizontal"] and not sp["icon"]]
    Wn = W * s  # page width on the 540-pt-high scale (960 for 16:9, 720 for 4:3)
    out = {"index": index + 1, "page_pt": [rnd(W), rnd(H)], "width540": rnd(Wn)}

    # ---- type
    runs = []
    for sp in spans:
        n = len(sp["text"].strip())
        letters = [c for c in sp["text"] if c.isalpha()]
        upper = len(letters) >= 3 and all(c.isupper() for c in letters)
        bb = sp["bbox"]
        bg, cr, cr_raster = text_contrast(arr, z, bb, sp["color"], sp["opacity"])
        runs.append({
            "n": n, "size": rnd(sp["size540"], 2), "family": sp["family"], "weight": sp["weight"],
            "italic": sp["italic"], "numeric": is_numeric(sp["text"]), "upper": upper,
            "tracking": rnd(sp["tracking"], 3), "color": ps.hexc(sp["color"]), "opacity": rnd(sp["opacity"], 2),
            "bg": ps.hexc(bg) if bg else None, "contrast": rnd(cr, 2), "contrast_raster": rnd(cr_raster, 2),
            "box": [rnd(bb.x0 * s), rnd(bb.y0 * s), rnd(bb.x1 * s), rnd(bb.y1 * s)],
            "text": sp["text"].strip()[:24] if len(sp["text"].strip()) <= 3 else None,  # page numbers only
        })
    out["runs"] = runs

    # ---- lines and blocks
    lines, blocks = [], []
    for bi, b in enumerate(e["blocks"]):
        ls = [ln for ln in b["lines"] if abs(ln["dir"][1]) < 0.01]
        if not ls:
            continue
        bb = b["bbox"]
        blocks.append({"box": [rnd(bb.x0 * s), rnd(bb.y0 * s), rnd(bb.x1 * s), rnd(bb.y1 * s)],
                       "max_size": rnd(max(ln["size540"] for ln in ls), 2), "chars": sum(len(ln["text"].strip()) for ln in ls)})
        for li, ln in enumerate(ls):
            lb = ln["bbox"]
            lines.append({"block": len(blocks) - 1, "last": li == len(ls) - 1, "n": len(ln["text"].strip()), "text": ln["text"].strip(),
                          "words": len(ln["text"].split()), "size": rnd(ln["size540"], 2), "numeric": is_numeric(ln["text"]),
                          "box": [rnd(lb.x0 * s), rnd(lb.y0 * s), rnd(lb.x1 * s), rnd(lb.y1 * s)]})
    out["lines"] = lines
    out["blocks"] = blocks
    out["words"] = sum(ln["words"] for ln in lines)

    # title: the biggest non-numeric line; its block's box
    cand = [ln for ln in lines if not ln["numeric"] and sum(c.isalpha() for c in ln.get("text", "")) >= 2]
    if cand:
        # the topmost line among the big ones (>= 70% of the biggest non-numeric line): a big callout lower on the
        # slide does not win over a slightly smaller title above it
        big = max(ln["size"] for ln in cand)
        t = min((ln for ln in cand if ln["size"] >= 0.7 * big), key=lambda ln: (ln["box"][1], -ln["size"]))
        tb = blocks[t["block"]]["box"]
        out["title"] = {"size": t["size"], "box": tb, "line_box": t["box"]}
    else:
        out["title"] = None
    for ln in lines:
        ln.pop("text", None)  # the deck's words stay out of the results

    # ---- pictures (images placed at >= 1% of the page)
    pics = []
    for im in e["images"]:
        v = im["visible"]
        if v.is_empty:
            continue
        edges = sum([v.x0 <= 2 / s, v.y0 <= 2 / s, v.x1 >= W - 2 / s, v.y1 >= H - 2 / s])
        pics.append({"share": rnd(im["share"], 4), "edges": edges, "curved_clip": im["curved_clip"],
                     "shaped_by_alpha": bool(im["smask_corners_transparent"]),
                     "soft_mask": im["smask"], "cropped": im["cropped"], "ppi540": rnd(im["ppi540"], 0),
                     "box": [rnd(v.x0 * s), rnd(v.y0 * s), rnd(v.x1 * s), rnd(v.y1 * s)]})
    out["images_all"] = len(pics)
    out["pictures"] = [p for p in pics if p["share"] >= 0.01]

    # ---- shapes
    shapes = [sh for sh in e["shapes"] if not sh["page_cover"]]
    # objects: shapes, with small overlapping shapes (icons, glyph-like drawings) merged into one object
    small = [sh["rect"] for sh in shapes if sh["rect"].width * s < 60 and sh["rect"].height * s < 60]
    big = [sh for sh in shapes if not (sh["rect"].width * s < 60 and sh["rect"].height * s < 60)]
    groups = []
    for r in small:
        rr = fitz.Rect(r) + (-1, -1, 1, 1)
        hit = [g for g in groups if g.intersects(rr)]
        for g in hit:
            groups.remove(g)
            rr |= g
        groups.append(rr)
    big_keys = {tuple(round(v) for v in sh["rect"]) for sh in big}
    out["objects"] = {"text_blocks": len(blocks), "images": len(pics), "shapes": len(big_keys) + len(groups)}
    out["objects"]["total"] = sum(out["objects"].values())
    out["shape_kinds"] = dict(collections.Counter(sh["kind"] for sh in shapes))
    radii = [sh["radius"] * s for sh in shapes if sh["kind"] == "roundrect" and sh["radius"]]
    out["corner_radii"] = [rnd(r) for r in radii]
    cards = {}
    for sh in shapes:
        if sh["kind"] in ("rect", "roundrect") and (sh["fill"] is not None or sh["stroke"] is not None) and 0.01 <= sh["area_share"] <= 0.45:
            r = sh["rect"]
            cards[tuple(round(v * s) for v in r)] = [rnd(r.x0 * s), rnd(r.y0 * s), rnd(r.x1 * s), rnd(r.y1 * s)]
    out["cards"] = list(cards.values())

    # ---- empty area, from boxes (240 x 135 grid of 4 pt cells)
    gw, gh = int(math.ceil(Wn / 4)), 135
    grid = np.zeros((gh, gw), dtype=bool)

    def mark(r):
        x0, y0 = int(max(0, r.x0 * s) / 4), int(max(0, r.y0 * s) / 4)
        x1, y1 = int(math.ceil(min(Wn, r.x1 * s) / 4)), int(math.ceil(min(540, r.y1 * s) / 4))
        if x1 > x0 and y1 > y0:
            grid[y0:y1, x0:x1] = True

    for b in e["blocks"]:
        for ln in b["lines"]:
            mark(ln["bbox"])
    for im in e["images"]:
        if not im["visible"].is_empty and im["share"] < 0.9:
            mark(im["visible"])
    for sh in shapes:
        if sh["area_share"] < 0.9:
            mark(sh["rect"])
    out["empty_share_boxes"] = rnd(1 - grid.mean(), 3)
    picgrid = np.zeros((gh, gw), dtype=bool)
    for im in e["images"]:
        if not im["visible"].is_empty and im["share"] >= 0.01:
            v = im["visible"]
            x0, y0 = int(max(0, v.x0 * s) / 4), int(max(0, v.y0 * s) / 4)
            x1, y1 = int(math.ceil(min(Wn, v.x1 * s) / 4)), int(math.ceil(min(540, v.y1 * s) / 4))
            picgrid[y0:y1, x0:x1] = True
    out["picture_area_share"] = rnd(picgrid.mean(), 3)

    # ---- empty area and background, from the raster (16 px cells at 1280 px wide)
    bgc, bgshare = ps.mode_color(arr)
    hh, ww, _ = arr.shape
    cs = 16
    cells = arr[: hh // cs * cs, : ww // cs * cs].reshape(hh // cs, cs, ww // cs, cs, 3).astype(np.int16)
    cmean = cells.mean(axis=(1, 3))
    cspread = (cells.max(axis=(1, 3)) - cells.min(axis=(1, 3))).max(axis=2)
    dist = np.sqrt(((cmean - np.array(bgc)) ** 2).sum(axis=2))
    out["empty_share_raster"] = rnd(((cspread <= 6) & (dist < 12)).mean(), 3)
    out["bg"] = ps.hexc(bgc)
    out["bg_share"] = rnd(bgshare, 3)
    tone = ps.rel_lum(bgc) if (bgshare >= 0.25 or out["picture_area_share"] < 0.5) else ps.rel_lum(tuple(arr.reshape(-1, 3).mean(axis=0)))
    out["bg_lum"] = rnd(tone, 3)
    out["dark"] = tone < DARK_LUM

    # ---- colors
    tcol = collections.Counter()
    for sp in spans:
        tcol[tuple(sp["color"])] += len(sp["text"].strip())
    out["text_colors"] = [(ps.hexc(c), w) for c, w in ps.cluster_colors(list(tcol.items()), 10.0)]
    fcol = collections.Counter()
    for sh in e["shapes"]:
        if sh["fill"] is not None:
            fcol[tuple(sh["fill"])] += max(sh["area_share"], 1e-4)
        if sh["stroke"] is not None:
            fcol[tuple(sh["stroke"])] += 1e-4
    out["shape_colors"] = [(ps.hexc(c), rnd(w, 4)) for c, w in ps.cluster_colors(list(fcol.items()), 10.0)]
    pal, nonpic = raster_palette(arr, z, e["images"], page_rect)
    out["raster_palette"] = pal
    out["non_picture_share"] = rnd(nonpic, 3)

    # ---- fonts used on the slide
    out["families"] = sorted({sp["family"] for sp in spans})
    out["faces"] = sorted({"%s %d%s" % (sp["family"], sp["weight"], "i" if sp["italic"] else "") for sp in spans})
    return out


# ------------------------------------------------------------------ deck level

def type_scale(runs):
    sizes = collections.Counter()
    for r in runs:
        sizes[round(r["size"] * 2) / 2] += r["n"]
    total = sum(sizes.values()) or 1
    clusters = []
    for sz in sorted(sizes):
        if clusters and sz <= clusters[-1]["min"] * 1.08:
            clusters[-1]["sizes"].append(sz)
            clusters[-1]["n"] += sizes[sz]
        else:
            clusters.append({"min": sz, "sizes": [sz], "n": sizes[sz]})
    steps = []
    for c in clusters:
        wsum = sum(sizes[x] for x in c["sizes"])
        rep = sorted(c["sizes"], key=lambda x: -sizes[x])[0]
        steps.append({"size": rep, "range": [min(c["sizes"]), max(c["sizes"])], "share": round(wsum / total, 4)})
    return steps


def deck_metrics(slides):
    allruns = [r for sl in slides for r in sl["runs"]]
    chars = sum(r["n"] for r in allruns) or 1
    scale = type_scale(allruns)
    sig = [st for st in scale if st["share"] >= 0.005]
    body = max(scale, key=lambda st: st["share"])["size"] if scale else None
    titles = [sl["title"]["size"] for sl in slides if sl["title"]]
    title = median(titles)
    content = slides[1:-1] if len(slides) > 3 else slides
    content_titles = [sl["title"]["size"] for sl in content if sl["title"]]
    caps = [st["size"] for st in sig if body and st["size"] < body * 0.93 and st["share"] >= 0.02]
    caption = min(caps) if caps else None
    num_runs = [r for r in allruns if r["numeric"] and body and r["size"] >= 1.5 * body]
    big_num = median([r["size"] for r in num_runs])
    subs = [st for st in sig if body and title and body * 1.12 <= st["size"] <= median(content_titles or titles) * 0.92]
    subtitle = max(subs, key=lambda st: st["share"])["size"] if subs else None
    sig_sizes = sorted({st["size"] for st in sig}, reverse=True)
    ratios = [round(a / b, 2) for a, b in zip(sig_sizes, sig_sizes[1:])]
    weights = collections.Counter()
    for r in allruns:
        weights[r["weight"]] += r["n"]
    families = collections.Counter()
    for r in allruns:
        families[r["family"]] += r["n"]
    faces = collections.Counter()
    for r in allruns:
        faces["%s %d%s" % (r["family"], r["weight"], "i" if r["italic"] else "")] += r["n"]
    upper_runs = [r for r in allruns if r["upper"]]
    tracked = [r for r in allruns if r["tracking"] is not None]
    letterspaced = [r for r in tracked if r["tracking"] >= 0.04]

    # line length: body-size lines (within 12% of the body size), wrapped lines = not the last line of a multi-line block
    body_lines = [ln for sl in slides for ln in sl["lines"] if body and abs(ln["size"] - body) <= 0.12 * body and not ln["numeric"]]
    wrapped = []
    for sl in slides:
        per_block = collections.Counter(ln["block"] for ln in sl["lines"])
        for ln in sl["lines"]:
            if body and abs(ln["size"] - body) <= 0.12 * body and per_block[ln["block"]] >= 2 and not ln["last"]:
                wrapped.append(ln)

    # margins (all text; and main text = runs >= 0.8 x body)
    def margins(sl, min_size=0):
        rs = [r for r in sl["runs"] if r["size"] >= min_size]
        if not rs:
            return None
        return (min(r["box"][0] for r in rs), sl["width540"] - max(r["box"][2] for r in rs),
                min(r["box"][1] for r in rs), 540 - max(r["box"][3] for r in rs))
    m_all = [margins(sl) for sl in slides]
    m_main = [margins(sl, 0.8 * body if body else 0) for sl in slides]

    def mcol(ms, i):
        return median([m[i] for m in ms if m])

    # title position consistency (content slides)
    tx = [sl["title"]["box"][0] for sl in content if sl["title"]]
    ty = [sl["title"]["box"][1] for sl in content if sl["title"]]
    def sd(v):
        return statistics.pstdev(v) if len(v) >= 2 else None
    # repetition of the same title box: share of content slides within 8 pt of the modal title position
    rep = None
    if tx:
        key = collections.Counter((round(x / 8), round(y / 8)) for x, y in zip(tx, ty)).most_common(1)[0][0]
        rep = sum(1 for x, y in zip(tx, ty) if abs(x - key[0] * 8) <= 8 and abs(y - key[1] * 8) <= 8) / len(tx)
    # left edges per slide
    edges = []
    for sl in slides:
        xs = [b["box"][0] for b in sl["blocks"] if b["chars"] >= 2]
        edges.append(len(cluster_1d(xs, 4)) if xs else 0)
    # gutters between cards/columns: same-row rectangles, rounded rectangles and pictures
    gutters = []
    for sl in slides:
        items = [p["box"] for p in sl["pictures"] if p["share"] < 0.45]
        items += sl["cards"]
        if len(items) < 2:
            # no cards or pictures side by side: text blocks of a column layout stand in for them
            items += [b["box"] for b in sl["blocks"] if b["chars"] >= 8]
        rows = collections.defaultdict(list)
        for bx in items:
            rows[round(bx[1] / 10)].append(bx)
        for row in rows.values():
            row.sort()
            for a, b in zip(row, row[1:]):
                g = b[0] - a[2]
                if 4 <= g <= 144 and abs((a[3] - a[1]) - (b[3] - b[1])) <= 0.25 * max(a[3] - a[1], b[3] - b[1]):
                    gutters.append(g)

    # color
    def clustered_count(pairs, min_w):
        cl = ps.cluster_colors([(tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)), w) for h, w in pairs], 10.0)
        tot = sum(w for _, w in cl) or 1
        return [(ps.hexc(c), round(w / tot, 4)) for c, w in cl if w / tot >= min_w]
    deck_text = clustered_count([c for sl in slides for c in sl["text_colors"]], 0.005)
    deck_shape = clustered_count([c for sl in slides for c in sl["shape_colors"]], 0.0)
    deck_raster = clustered_count([c for sl in slides for c in sl["raster_palette"]], 0.01)
    per_slide_text = [len([c for c in sl["text_colors"]]) for sl in slides]
    per_slide_raster = [len(sl["raster_palette"]) for sl in slides]

    contr = [(r["contrast"], r["n"], r["size"], r["weight"]) for r in allruns if r["contrast"] is not None]
    def wmedian(pairs):
        pairs = sorted(pairs)
        tot = sum(w for _, w in pairs)
        acc = 0
        for v, w in pairs:
            acc += w
            if acc >= tot / 2:
                return v
        return None
    def is_large(size, weight):
        return size >= 18 or (size >= 14 and weight >= 700)
    below = sum(n for c, n, sz, wt in contr if c < (3.0 if is_large(sz, wt) else 4.5))
    body_contr = [(c, n) for c, n, sz, wt in contr if body and abs(sz - body) <= 0.12 * body]

    darks = [sl["dark"] for sl in slides]
    switches = sum(1 for a, b in zip(darks, darks[1:]) if a != b)

    # recurring page number and eyebrow labels
    pn = []
    for sl in slides:
        for r in sl["runs"]:
            if r["text"] and re.fullmatch(r"\d{1,3}", r["text"]) and body and r["size"] <= body * 1.2:
                cx, cy = (r["box"][0] + r["box"][2]) / 2, (r["box"][1] + r["box"][3]) / 2
                if cx < 140 or cx > sl["width540"] - 140 or cy < 80 or cy > 460:
                    pn.append((sl["index"], round(cx / 16), round(cy / 16)))
    pn_rec = 0
    if pn:
        pos = collections.Counter((x, y) for _, x, y in pn).most_common(1)[0][0]
        pn_rec = len({i for i, x, y in pn if abs(x - pos[0]) <= 1 and abs(y - pos[1]) <= 1}) / len(slides)
    eyebrows = []
    for sl in slides:
        if not sl["title"]:
            continue
        ty0 = sl["title"]["box"][1]
        for r in sl["runs"]:
            if r["box"][3] <= ty0 + 2 and ty0 - r["box"][3] <= 90 and r["size"] <= 0.7 * sl["title"]["size"] and not r["numeric"]:
                eyebrows.append((sl["index"], round(r["box"][0] / 12), round(r["box"][1] / 12), r["upper"]))
                break
    eb_rec = 0
    if eyebrows:
        pos = collections.Counter((x, y) for _, x, y, _ in eyebrows).most_common(1)[0][0]
        eb_rec = len({i for i, x, y, _ in eyebrows if abs(x - pos[0]) <= 1 and abs(y - pos[1]) <= 1}) / len(slides)

    lums = [sl["bg_lum"] for sl in slides]
    words = [sl["words"] for sl in slides]
    objs = [sl["objects"]["total"] for sl in slides]
    radii = [r for sl in slides for r in sl["corner_radii"]]
    return {
        "slides": len(slides), "aspect": rnd(slides[0]["width540"] / 540, 3) if slides else None,
        "type": {
            "scale": sig, "scale_steps": len(sig), "step_ratios": ratios,
            "title_size": rnd(title), "title_size_content": rnd(median(content_titles)),
            "subtitle_size": subtitle, "body_size": body, "caption_size": caption, "big_numeral_size": rnd(big_num),
            "title_share_h": rnd(title / 540 * 100, 1) if title else None,
            "body_share_h": rnd(body / 540 * 100, 2) if body else None,
            "title_body_ratio": rnd(title / body, 2) if title and body else None,
            "families": len([f for f, n in families.items() if n / chars >= 0.01]),
            "family_list": [f for f, n in families.most_common()],
            "faces": len([f for f, n in faces.items() if n / chars >= 0.01]),
            "face_list": [(f, round(n / chars, 3)) for f, n in faces.most_common()],
            "families_per_slide_median": median([len(sl["families"]) for sl in slides]),
            "faces_per_slide_median": median([len(sl["faces"]) for sl in slides]),
            "weight_share": {str(k): round(v / chars, 3) for k, v in sorted(weights.items())},
            "bold_share": round(sum(v for k, v in weights.items() if k >= 600) / chars, 3),
            "upper_runs": len(upper_runs), "upper_char_share": round(sum(r["n"] for r in upper_runs) / chars, 3),
            "letterspaced_runs": len(letterspaced),
            "tracking_median_em": rnd(median([r["tracking"] for r in tracked]), 3),
            "tracking_upper_median_em": rnd(median([r["tracking"] for r in upper_runs if r["tracking"] is not None]), 3),
        },
        "density": {
            "chars_per_line_median": median([ln["n"] for ln in body_lines]),
            "chars_per_line_p90": rnd(pctl([ln["n"] for ln in body_lines], 0.9)),
            "chars_per_wrapped_line_median": median([ln["n"] for ln in wrapped]),
            "wrapped_lines": len(wrapped),
            "words_per_slide_median": median(words), "words_per_slide_max": max(words) if words else None,
            "text_blocks_per_slide_median": median([len(sl["blocks"]) for sl in slides]),
            "objects_per_slide_median": median(objs), "objects_per_slide_max": max(objs) if objs else None,
            "empty_share_boxes_median": rnd(median([sl["empty_share_boxes"] for sl in slides]), 3),
            "empty_share_raster_median": rnd(median([sl["empty_share_raster"] for sl in slides]), 3),
        },
        "margins": {
            "left": rnd(mcol(m_all, 0)), "right": rnd(mcol(m_all, 1)), "top": rnd(mcol(m_all, 2)), "bottom": rnd(mcol(m_all, 3)),
            "main_left": rnd(mcol(m_main, 0)), "main_right": rnd(mcol(m_main, 1)),
            "main_top": rnd(mcol(m_main, 2)), "main_bottom": rnd(mcol(m_main, 3)),
            "title_x_median": rnd(median(tx)), "title_y_median": rnd(median(ty)),
            "title_x_sd": rnd(sd(tx)), "title_y_sd": rnd(sd(ty)), "title_box_repeat_share": rnd(rep, 2),
            "left_edges_per_slide_median": median(edges), "left_edges_per_slide_max": max(edges) if edges else None,
            "gutter_median": rnd(median(gutters)), "gutters_found": len(gutters),
        },
        "color": {
            "text_colors_deck": len(deck_text), "text_colors_per_slide_median": median(per_slide_text),
            "shape_colors_deck": len(deck_shape),
            "raster_colors_deck": len(deck_raster), "raster_colors_per_slide_median": median(per_slide_raster),
            "raster_palette_deck": deck_raster[:8],
            "bg_share_median": rnd(median([sl["bg_share"] for sl in slides]), 3),
            "contrast_median": rnd(wmedian([(c, n) for c, n, _, _ in contr]), 2),
            "contrast_body_median": rnd(wmedian(body_contr), 2),
            "contrast_min": rnd(min((c for c, _, _, _ in contr), default=None), 2),
            "contrast_p10": rnd(pctl([c for c, n, _, _ in contr for _ in range(min(n, 50))], 0.1), 2),
            "below_wcag_char_share": round(below / (sum(n for _, n, _, _ in contr) or 1), 3),
            "dark_slides": sum(darks), "dark_share": round(sum(darks) / len(slides), 2), "dark_light_switches": switches,
        },
        "pictures": {
            "slides_with_picture_share": round(sum(1 for sl in slides if sl["pictures"]) / len(slides), 2),
            "picture_area_share_median": rnd(median([sl["picture_area_share"] for sl in slides]), 3),
            "picture_area_share_mean": rnd(statistics.mean([sl["picture_area_share"] for sl in slides]), 3),
            "pictures": sum(len(sl["pictures"]) for sl in slides),
            "full_bleed": sum(1 for sl in slides for p in sl["pictures"] if p["edges"] >= 2),
            "curved_clip": sum(1 for sl in slides for p in sl["pictures"] if p["curved_clip"]),
            "soft_mask": sum(1 for sl in slides for p in sl["pictures"] if p["soft_mask"]),
            "shaped_by_alpha": sum(1 for sl in slides for p in sl["pictures"] if p["shaped_by_alpha"]),
            "rounded_shapes": len(radii), "corner_radius_median": rnd(median(radii)),
        },
        "rhythm": {
            "bg_lum_sd": rnd(statistics.pstdev(lums), 3) if len(lums) > 1 else None,
            "bg_lum_range": [rnd(min(lums), 3), rnd(max(lums), 3)],
            "distinct_bg_colors": len(ps.cluster_colors([(tuple(int(sl["bg"][i:i + 2], 16) for i in (1, 3, 5)), 1) for sl in slides], 10.0)),
            "title_box_repeat_share": rnd(rep, 2),
            "page_number_recurrence": rnd(pn_rec, 2), "eyebrow_slides": len(eyebrows),
            "eyebrow_fixed_recurrence": rnd(eb_rec, 2),
            "eyebrow_upper_share": rnd(sum(1 for e in eyebrows if e[3]) / len(eyebrows), 2) if eyebrows else None,
        },
    }


def run_pdf(path):
    doc = fitz.open(path)
    fonts = ps.FontTable(doc)
    masks = ps.image_masks(path)
    slides = [slide_metrics(doc, p, fonts, i, masks) for i, p in enumerate(doc)]
    return {"file": path, "deck": os.path.basename(path).rsplit(".", 1)[0], "slides": slides, "deck_metrics": deck_metrics(slides)}


# ------------------------------------------------------------------ Markdown

GROUPS = [
    ("Type", "type", [
        ("title", "title_size"), ("title cont.", "title_size_content"), ("subtitle", "subtitle_size"), ("body", "body_size"),
        ("caption", "caption_size"), ("big num.", "big_numeral_size"), ("title %H", "title_share_h"), ("body %H", "body_share_h"),
        ("title/body", "title_body_ratio"), ("steps", "scale_steps"), ("families", "families"), ("faces", "faces"),
        ("fam./slide", "families_per_slide_median"), ("faces/slide", "faces_per_slide_median"), ("bold share", "bold_share"),
        ("caps share", "upper_char_share"), ("caps tracking em", "tracking_upper_median_em"), ("spaced runs", "letterspaced_runs")]),
    ("Line length and density", "density", [
        ("chars/line med", "chars_per_line_median"), ("chars/line p90", "chars_per_line_p90"),
        ("wrapped line med", "chars_per_wrapped_line_median"), ("words/slide med", "words_per_slide_median"),
        ("words/slide max", "words_per_slide_max"), ("blocks/slide", "text_blocks_per_slide_median"),
        ("objects/slide", "objects_per_slide_median"), ("objects max", "objects_per_slide_max"),
        ("empty (boxes)", "empty_share_boxes_median"), ("empty (raster)", "empty_share_raster_median")]),
    ("Margins and grid", "margins", [
        ("left", "left"), ("right", "right"), ("top", "top"), ("bottom", "bottom"),
        ("main left", "main_left"), ("main right", "main_right"), ("main top", "main_top"), ("main bottom", "main_bottom"),
        ("title x", "title_x_median"), ("title y", "title_y_median"), ("title x sd", "title_x_sd"), ("title y sd", "title_y_sd"),
        ("left edges/slide", "left_edges_per_slide_median"), ("gutter", "gutter_median")]),
    ("Color", "color", [
        ("text colors", "text_colors_deck"), ("text col./slide", "text_colors_per_slide_median"),
        ("shape colors", "shape_colors_deck"), ("raster colors", "raster_colors_deck"),
        ("raster col./slide", "raster_colors_per_slide_median"), ("bg share", "bg_share_median"),
        ("contrast med", "contrast_median"), ("body contrast", "contrast_body_median"), ("contrast p10", "contrast_p10"),
        ("contrast min", "contrast_min"), ("below WCAG", "below_wcag_char_share"), ("dark share", "dark_share"),
        ("dark/light switches", "dark_light_switches")]),
    ("Pictures", "pictures", [
        ("slides w/ picture", "slides_with_picture_share"), ("area med", "picture_area_share_median"),
        ("area mean", "picture_area_share_mean"), ("pictures", "pictures"), ("full-bleed", "full_bleed"),
        ("corners cut by clip", "curved_clip"), ("soft mask", "soft_mask"), ("shaped by alpha", "shaped_by_alpha"), ("rounded shapes", "rounded_shapes"),
        ("corner radius", "corner_radius_median")]),
    ("Rhythm and consistency", "rhythm", [
        ("bg lum sd", "bg_lum_sd"), ("bg colors", "distinct_bg_colors"), ("title box repeat", "title_box_repeat_share"),
        ("page no. recur.", "page_number_recurrence"), ("eyebrow slides", "eyebrow_slides"),
        ("eyebrow fixed", "eyebrow_fixed_recurrence"), ("eyebrow caps", "eyebrow_upper_share")]),
]


def fmt(v):
    if v is None:
        return ""
    if isinstance(v, float):
        return ("%.3f" % v).rstrip("0").rstrip(".") if abs(v) < 10 else "%.1f" % v
    return str(v)


def overall(decks, sec, key):
    vals = [d["deck_metrics"][sec].get(key) for d in decks]
    vals = [v for v in vals if isinstance(v, (int, float)) and not isinstance(v, bool)]
    if not vals:
        return ""
    return "%s (%s-%s)" % (fmt(statistics.median(vals)), fmt(min(vals)), fmt(max(vals)))


def md_tables(decks, label="all", per_deck=True):
    parts = []
    for title, sec, cols in GROUPS:
        head = ["deck"] + [c[0] for c in cols]
        rows = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
        if per_deck:
            for d in decks:
                rows.append("| " + " | ".join([d["deck"]] + [fmt(d["deck_metrics"][sec].get(k)) for _, k in cols]) + " |")
        rows.append("| **%s: median (range)** | " % label + " | ".join(overall(decks, sec, k) for _, k in cols) + " |")
        parts.append((title, "\n".join(rows)))
    return parts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--md")
    ap.add_argument("--group-by-parent", action="store_true", help="group decks by their parent folder name")
    ap.add_argument("pdfs", nargs="+")
    a = ap.parse_args()
    decks = []
    for p in a.pdfs:
        try:
            d = run_pdf(p)
        except Exception as ex:  # keep going: a broken file is reported, not fatal
            print("failed: %s: %s" % (p, ex), file=sys.stderr)
            continue
        d["group"] = os.path.basename(os.path.dirname(p)) if a.group_by_parent else "all"
        decks.append(d)
        print("ok %s (%d slides)" % (d["deck"], len(d["slides"])), file=sys.stderr)
    with open(a.json, "w") as f:
        json.dump({"decks": decks}, f, indent=None, separators=(",", ":"), default=lambda o: o.item() if hasattr(o, "item") else str(o))
    if a.md:
        groups = collections.OrderedDict()
        for d in decks:
            groups.setdefault(d["group"], []).append(d)
        out = []
        for title, sec, cols in GROUPS:
            out.append("## %s\n" % title)
            for g, ds in groups.items():
                tabs = dict(md_tables(ds, g, per_deck=True))
                if len(groups) > 1:
                    out.append("### %s (%d decks)\n" % (g, len(ds)))
                out.append(tabs[title] + "\n")
        with open(a.md, "w") as f:
            f.write("\n".join(out))


if __name__ == "__main__":
    main()
