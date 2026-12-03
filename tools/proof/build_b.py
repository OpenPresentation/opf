"""Variant B 'best today': variant A plus every means 0.37.0 has (overlays, back-layer surfaces,
decoration, run sizes and weights, styled cells, callouts)."""
import copy

CREAM = "#F4F1EA"; INK = "#13222A"; CORAL = "#B8442C"; GLOWC = "#D4553A"

def T(text, size=None, bold=False):
    r = {"text": text, "bold": bold}
    if size: r["fontSize"] = size
    return r

def ring(x, y, d, color, width=1, layer="back", dash=None):
    """A thin circle of diameter d (fraction of slide width) centered at x, y."""
    w = d; h = d * 16 / 9
    st = {"color": color, "width": width}
    if dash: st["dash"] = dash
    return {"shape": "ellipse", "x": x - w / 2, "y": y - h / 2, "width": w, "height": h, "fill": "none",
            "stroke": st, "layer": layer, "decorative": True}

def dot(x, y, d, color, layer="back"):
    w = d; h = d * 16 / 9
    return {"shape": "ellipse", "x": x - w / 2, "y": y - h / 2, "width": w, "height": h, "fill": color,
            "stroke": "none", "layer": layer, "decorative": True}

def glow(x, y, d, color, alpha="66"):
    w = d; h = d * 16 / 9
    return {"shape": "ellipse", "x": x - w / 2, "y": y - h / 2, "width": w, "height": h, "layer": "back", "decorative": True,
            "stroke": "none", "fill": {"gradient": {"type": "radial", "stops": [
                {"color": color + alpha, "position": 0}, {"color": color + "00", "position": 1}]}}}

def deckB(A, C):
    d = copy.deepcopy(A)
    d["id"] = "c51f0e77-2d9a-4b3c-a6e8-19f4d2b7e035"
    d["name"] = "Lumen Ridge 2026 (variant B: best today)"
    S = {s["id"]: s for s in d["slides"]}
    for s in d["slides"]:   # display serif in its regular cut, larger than the fitted default
        if isinstance(s.get("title"), str):
            s["title"] = [T(s["title"], 40)]

    s = S["cover"]
    s["title"] = [T(C["cover"]["title"], 66)]
    s["shapes"] = [ring(0.80, 0.30, 0.56, CREAM + "40", 1, layer="front"),
                   ring(0.80, 0.30, 0.34, CREAM + "26", 1, layer="front", dash="dash"),
                   dot(0.52, 0.30, 0.012, GLOWC, layer="front")]

    s = S["big"]
    s["design"]["variant"] = "accent1"
    # the metric value is drawn in the accent, invisible on an accent slide: a text block with runs instead
    d["catalogs"]["custom"]["layouts"]["number-beside"]["regions"][1]["regions"][0]["accepts"] = ["metric", "text"]
    s["tag"] = [{"text": "This season", "color": "light1"}]
    s["blocks"][0] = {"id": "bignum", "region": "body", "text": [
        {"text": "1,284", "fontSize": 150, "fontFamily": "EB Garamond", "color": "light1"},
        {"text": "\noutdoor lights shielded or replaced in 2026", "fontSize": 16, "color": "light1"}]}
    s["shapes"] = [ring(1.06, 1.02, 0.50, CREAM + "55", 1), ring(1.06, 1.02, 0.34, CREAM + "33", 1),
                   dot(1.06 - 0.25 * 0.8, 1.02 - 0.25 * 0.6 * 16 / 9, 0.012, CREAM)]

    s = S["wardens"]
    img = [b for b in s["blocks"] if "image" in b][0]
    img["image"]["callouts"] = [{"text": "Warden post", "x": 0.06, "y": 0.62, "width": 0.40, "height": 0.08}]
    s["shapes"] = [ring(0.70, 0.12, 0.30, CREAM + "50", 1, layer="front")]

    s = S["programs"]
    s["design"] = {"variant": "dark2"}
    for i, g in enumerate(s["blocks"]):
        g["id"] = f"card{i+1}"
        g["blocks"].insert(0, {"text": f"0{i+1}"})
        g.pop("icon", None)
    s["shapes"] = [{"shape": "rect", "at": {"block": f"card{i+1}", "edge": "top", "width": 1, "heightPx": 4},
                    "fill": CORAL, "stroke": "none", "decorative": True} for i in range(4)]
    s["shapes"].append(glow(0.92, 1.05, 0.7, GLOWC, "38"))

    s = S["chart"]
    s["shapes"] = [{"shape": "triangle", "rotate": 180, "fill": CORAL, "stroke": "none", "decorative": True,
                    "at": {"block": "nights", "series": "Clear dark nights", "point": "2026", "edge": "top", "offset": 36,
                           "widthPx": 18, "heightPx": 12}}]

    s = S["timeline"]
    s["shapes"] = [glow(0.85, 0.05, 0.75, GLOWC, "30"), ring(0.88, 0.02, 0.36, CREAM + "30", 1),
                   ring(0.88, 0.02, 0.54, CREAM + "1f", 1), ring(0.88, 0.02, 0.72, CREAM + "14", 1),
                   dot(0.88 - 0.18 * 0.6, 0.02 + 0.18 * 0.8 * 16 / 9, 0.010, CORAL)]
    for x, y, r in ((0.12, 0.86, .004), (0.31, 0.93, .003), (0.55, 0.88, .003), (0.07, 0.30, .003), (0.66, 0.21, .004)):
        s["shapes"].append(dot(x, y, r, CREAM + "aa"))

    s = S["table"]
    t = [b for b in s["blocks"] if "table" in b][0]["table"]
    hdr = {"fill": "dark1", "color": "light1", "bold": True}
    t["columns"] = [{"value": c, "style": dict(hdr)} for c in t["columns"]]
    t["columns"][2]["style"]["fill"] = "accent1"
    t["rows"] = [[r[0], r[1], {"value": r[2], "style": {"color": "dark1", "bold": True}}] for r in t["rows"]]

    s = S["closing"]
    s["title"] = [T(C["closing"]["title"], 54)]
    s["shapes"] = [{"shape": "ellipse", "x": 0.80, "y": 0.40, "width": 0.11, "height": 0.11 * 16 / 9, "fill": INK + "cc",
                    "stroke": {"color": CREAM + "aa", "width": 1.25}, "layer": "back", "decorative": True,
                    "glow": {"color": CREAM, "radius": 6, "opacity": 0.18}}]
    return d
