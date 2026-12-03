"""Structural inventory of PDF decks (PyMuPDF).

Usage: python -I tools/inventory.py --json out.json --md out.md a.pdf b.pdf ...
Per slide, per deck and overall: page size, fonts, text spans by size and color, blocks, lines, words,
images, vector drawings, clips, shadings, links, annotations, form fields, embedded files, layers.
"""
import argparse
import collections
import json
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fitz  # noqa: E402
import pdfslide as ps  # noqa: E402


def r1(x):
    return round(float(x), 1)


def slide_inventory(doc, page, fonts, masks=None):
    e = ps.extract_page(doc, page, fonts, raster=False, masks=masks)
    s = e["s540"]
    vis = [sp for sp in e["spans"] if sp["visible"] and sp["text"].strip()]
    chars_real = sum(len(sp["text"].strip()) for sp in vis if not sp["type3"])
    chars_t3 = sum(len(sp["text"].strip()) for sp in vis if sp["type3"])
    invisible = sum(len(sp["text"].strip()) for sp in e["spans"] if not sp["visible"])
    by_size = collections.Counter()
    by_color = collections.Counter()
    by_font = collections.Counter()
    for sp in vis:
        n = len(sp["text"].strip())
        by_size[r1(sp["size540"])] += n
        by_color[ps.hexc(sp["color"])] += n
        by_font["%s %d%s%s" % (sp["family"], sp["weight"], " italic" if sp["italic"] else "", " (Type 3)" if sp["type3"] else "")] += n
    lines = [ln for b in e["blocks"] for ln in b["lines"]]
    words = sum(len(ln["text"].split()) for ln in lines)
    text_boxes = [sp["bbox"] for sp in vis]
    # candidate outlined text: small filled free-curve paths not under any text box
    outlined = 0
    for sh in e["shapes"]:
        if sh["kind"] == "curve" and sh["fill"] is not None and sh["rect"].height * s < 60 and sh["rect"].width * s < 80:
            if not any(sh["rect"].intersects(tb) for tb in text_boxes):
                outlined += 1
    shapes = [sh for sh in e["shapes"]]
    kinds = collections.Counter(sh["kind"] for sh in shapes)
    fills = collections.Counter(ps.hexc(sh["fill"]) for sh in shapes if sh["fill"] is not None)
    strokes = [sh for sh in shapes if sh["type"] in ("s", "fs")]
    widths = collections.Counter(r1((sh["width"] or 0) * s) for sh in strokes)
    dashed = sum(1 for sh in strokes if sh["dashes"] and sh["dashes"].strip() not in ("[] 0", "[]0"))
    transl = sum(1 for sh in shapes if (sh["fill_opacity"] is not None and sh["fill_opacity"] < 0.999)
                 or (sh["stroke_opacity"] is not None and sh["stroke_opacity"] < 0.999))
    blends = collections.Counter((g.get("blendmode") or "Normal") for g in e["groups"])
    group_opacity = sum(1 for g in e["groups"] if g.get("opacity") is not None and g["opacity"] < 0.999)
    imgs = []
    for im in e["images"]:
        imgs.append({
            "placed_pt540": [r1(im["bbox"].width * s), r1(im["bbox"].height * s)],
            "visible_pt540": [r1(im["visible"].width * s), r1(im["visible"].height * s)],
            "pixels": list(im["px"]), "ppi_at_960x540": r1(im["ppi540"] or 0),
            "page_share": round(im["share"], 4), "cropped": im["cropped"], "curved_clip": im["curved_clip"],
            "soft_mask": im["smask"], "smask_corners_transparent": im["smask_corners_transparent"],
            "visible_fill_ratio": None if im["fill_ratio"] is None else round(im["fill_ratio"], 3),
        })
    return {
        "page_pt": [r1(e["W"]), r1(e["H"])],
        "fonts": sorted({"%s|%s|%s" % (f["name"], f["type"], "emb" if f["embedded"] else "not-emb") for f in e["fonts"]}),
        "chars_real_font": chars_real, "chars_type3": chars_t3, "chars_invisible": invisible,
        "outlined_glyph_candidates": outlined, "type3_glyph_paths": e["glyph_paths"],
        "spans": len(vis), "spans_by_size_pt540": dict(sorted(by_size.items(), reverse=True)),
        "chars_by_color": dict(by_color.most_common()), "chars_by_font": dict(by_font.most_common()),
        "blocks": len(e["blocks"]), "lines": len(lines), "words": words,
        "images": imgs,
        "paths": len(shapes), "path_kinds": dict(kinds), "page_cover_paths": sum(1 for sh in shapes if sh["page_cover"]),
        "filled_paths": sum(1 for sh in shapes if sh["fill"] is not None), "stroked_paths": len(strokes),
        "fill_colors": dict(fills.most_common()), "stroke_widths_pt540": dict(widths.most_common()), "dashed": dashed,
        "translucent_paths": transl, "shadings": e["shadings"], "groups": len(e["groups"]),
        "group_blend_modes": dict(blends), "group_opacity_lt1": group_opacity,
        "clip_paths_unique": len(e["clips"]), "clip_paths_curved": sum(1 for c in e["clips"] if c["curved"]),
        "links": len(e["links"]), "link_kinds": dict(collections.Counter(
            ("uri" if l.get("uri") else "internal" if l.get("page", -1) >= 0 else "other") for l in e["links"])),
        "annotations": dict(collections.Counter(e["annots"])), "form_fields": e["widgets"],
    }


def deck_inventory(path):
    doc = fitz.open(path)
    fonts = ps.FontTable(doc)
    masks = ps.image_masks(path)
    slides = [slide_inventory(doc, p, fonts, masks) for p in doc]
    try:
        ocgs = len(doc.get_ocgs() or {})
    except Exception:
        ocgs = 0
    doc_fonts = collections.Counter()
    for sl in slides:
        for f in sl["fonts"]:
            doc_fonts[f] += 1
    return {
        "file": os.path.basename(path), "pages": doc.page_count,
        "page_sizes_pt": sorted({tuple(sl["page_pt"]) for sl in slides}),
        "embedded_files": doc.embfile_count(), "layers_ocg": ocgs, "is_form": bool(doc.is_form_pdf),
        "has_outline": bool(doc.get_toc()), "fonts_pages": dict(doc_fonts), "slides": slides,
    }


def summarize(deck):
    sl = deck["slides"]
    imgs = [im for s in sl for im in s["images"]]
    kinds = collections.Counter()
    for s in sl:
        kinds.update(s["path_kinds"])
    fams = set()
    for s in sl:
        fams.update(k.rsplit(" ", 1)[0] if not k.endswith("(Type 3)") else k.rsplit(" ", 3)[0] for k in s["chars_by_font"])
    total_chars = sum(s["chars_real_font"] + s["chars_type3"] for s in sl)
    return {
        "deck": deck["file"].rsplit(".", 1)[0], "slides": len(sl),
        "page": " / ".join("%gx%g" % p for p in deck["page_sizes_pt"]),
        "font_programs": len({f.split("|")[0] for f in deck["fonts_pages"]}),
        "type3_fonts": len({f.split("|")[0] for f in deck["fonts_pages"] if "|Type3|" in f}),
        "chars": total_chars,
        "pct_type3": round(100 * sum(s["chars_type3"] for s in sl) / total_chars, 1) if total_chars else 0,
        "outlined_cand": sum(s["outlined_glyph_candidates"] for s in sl),
        "spans": sum(s["spans"] for s in sl), "blocks": sum(s["blocks"] for s in sl),
        "lines": sum(s["lines"] for s in sl), "words": sum(s["words"] for s in sl),
        "images": len(imgs), "img_ge1pct": sum(1 for im in imgs if im["page_share"] >= 0.01),
        "img_cropped": sum(1 for im in imgs if im["cropped"]), "img_curved": sum(1 for im in imgs if im["curved_clip"]),
        "img_smask": sum(1 for im in imgs if im["soft_mask"]),
        "img_smask_shaped": sum(1 for im in imgs if im["smask_corners_transparent"]),
        "img_ppi_med": round(statistics.median([im["ppi_at_960x540"] for im in imgs]), 0) if imgs else None,
        "paths": sum(s["paths"] for s in sl), "rect": kinds["rect"] + kinds["rects"] + kinds["quad"],
        "roundrect": kinds["roundrect"], "ellipse": kinds["ellipse"], "line": kinds["line"] + kinds["polyline"],
        "polygon": kinds["polygon"], "curve": kinds["curve"],
        "stroked": sum(s["stroked_paths"] for s in sl), "dashed": sum(s["dashed"] for s in sl),
        "translucent": sum(s["translucent_paths"] for s in sl), "shadings": sum(s["shadings"] for s in sl),
        "groups": sum(s["groups"] for s in sl),
        "blend_non_normal": sum(v for s in sl for k, v in s["group_blend_modes"].items() if k not in ("Normal", None)),
        "clips": sum(s["clip_paths_unique"] for s in sl), "clips_curved": sum(s["clip_paths_curved"] for s in sl),
        "links": sum(s["links"] for s in sl), "annots": sum(sum(s["annotations"].values()) for s in sl),
        "fields": sum(s["form_fields"] for s in sl), "embedded_files": deck["embedded_files"], "layers": deck["layers_ocg"],
    }


COLS = [
    ("Structure", ["deck", "slides", "page", "font_programs", "type3_fonts", "chars", "pct_type3", "outlined_cand", "spans", "blocks", "lines", "words"]),
    ("Pictures", ["deck", "images", "img_ge1pct", "img_cropped", "img_curved", "img_smask", "img_smask_shaped", "img_ppi_med"]),
    ("Vector drawings", ["deck", "paths", "rect", "roundrect", "ellipse", "line", "polygon", "curve", "stroked", "dashed", "translucent", "shadings", "groups", "blend_non_normal", "clips", "clips_curved"]),
    ("Links, annotations and other objects", ["deck", "links", "annots", "fields", "embedded_files", "layers"]),
]


def table(rows, cols):
    out = ["| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
    for r in rows:
        out.append("| " + " | ".join("" if r.get(c) is None else str(r.get(c)) for c in cols) + " |")
    return "\n".join(out)


def overall_row(rows):
    o = {"deck": "**all**"}
    for k in rows[0]:
        if k in ("deck", "page"):
            continue
        vals = [r[k] for r in rows if isinstance(r.get(k), (int, float))]
        if not vals:
            continue
        if k in ("pct_type3",):
            tot = sum(r["chars"] for r in rows)
            o[k] = round(sum(r["chars"] * r[k] for r in rows) / tot, 1) if tot else 0
        elif k == "img_ppi_med":
            o[k] = "med %g (%g-%g)" % (statistics.median(vals), min(vals), max(vals))
        else:
            o[k] = sum(vals)
    o["page"] = " / ".join(sorted({r["page"] for r in rows}))
    return o


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--md")
    ap.add_argument("pdfs", nargs="+")
    a = ap.parse_args()
    decks = [deck_inventory(p) for p in a.pdfs]
    rows = [summarize(d) for d in decks]
    with open(a.json, "w") as f:
        json.dump({"decks": decks, "summary": rows}, f, indent=1, default=str)
    if a.md:
        allrows = rows + [overall_row(rows)]
        parts = []
        for title, cols in COLS:
            parts.append("### %s\n\n%s\n" % (title, table(allrows, cols)))
        # font programs overall
        fc = collections.Counter()
        for d in decks:
            for f in d["fonts_pages"]:
                fc[f] += 1
        parts.append("### Font programs (name | type | embedded: number of decks)\n\n" + "\n".join(
            "- %s: %d" % (k, v) for k, v in sorted(fc.items(), key=lambda x: (-x[1], x[0]))))
        with open(a.md, "w") as f:
            f.write("\n".join(parts) + "\n")


if __name__ == "__main__":
    main()
