"""Build the seven round 2 proof decks (six wave-1 themes plus the untouched default) from one content set.
Usage: python -I build_decks.py <proof2_dir>
Records only (plan P0.10): each themed deck defines its theme, color scheme, font scheme and layouts in
catalogs.custom; slides set only content, a layout and (tone by role) design.variant. No overlays, run styling,
per-cell styles or image recolor."""
import copy
import json
import os
import sys

P = sys.argv[1]
SCHEMA = "https://openpresentation.org/schema/opf/v1"

# ------------------------------------------------------------------ content (invented: a fictional kelp cooperative)
ORG = "Tessel Cove Kelp Commons"
C = {
    "cover": ("Farming cold water", "Tessel Cove Kelp Commons · 2026 harvest review"),
    "agenda": ("What this review covers", ["The harvest", "Water in the cove", "Our members", "Next season"]),
    "section": ("The harvest", "Six kilometers of line, one winter of growth"),
    "statement": "Every line we hang filters the water it grows in.",
    "rows": ("Three changes made the season work", [
        ("Seeded lines in November", "Two weeks earlier, ahead of the first cold snap."),
        ("Deeper droppers", "Blades hang at four meters, below the summer warmth."),
        ("Shared boat rota", "Three boats now cover every line twice a week."),
    ]),
    "cards": ("Three products leave the cove", [
        ("lucide:leaf", "Fresh blades", "Sold to four kitchens on the coast road."),
        ("lucide:sprout", "Soil feed", "Dried, milled and bagged for local growers."),
        ("lucide:droplets", "Seed stock", "Spores raised for two new farms up the coast."),
    ]),
    "chart": ("The harvest reached 41 tonnes", [["2019", 12], ["2020", 15], ["2021", 19], ["2022", 22],
                                                ["2023", 27], ["2024", 30], ["2025", 33.5], ["2026", 41]]),
    "metrics": ("A season in three numbers", [(41, "tonnes", "wet weight landed"), (118, None, "member households"),
                                               (6.2, "km", "of seeded line")]),
    "picture": ("Winter starts in the hatchery", "Spores settle on twine in cold tanks for six weeks before the "
                "lines go out. This year the hatchery ran on the cooperative's own solar roof."),
    "closing": ("Come out on a harvest morning", "Open boats every Saturday in April\ntesselcove.example/visit"),
}
CHART_ALT = "Harvest in tonnes per year rose from 12 in 2019 to 41 in 2026; 2026 is highlighted."
ALT = {"cover": "Abstract artwork: kelp strands hanging from a line under a bright water surface",
       "picture": "Abstract artwork: a few long kelp blades in deep water"}

# ------------------------------------------------------------------ the six themes, as the plan specifies them
THEMES = {
    "studio": dict(
        name="Studio",
        colors=dict(light1="#F7F5F0", light2="#E2EEEC", dark1="#2C3842", dark2="#142630",
                    accent1="#0E6B6B", accent2="#4F9895", accent3="#9CC6C2", accent4="#28474F",
                    accent5="#C2AE90", accent6="#76838C", hyperlink="#0E6B6B", followedHyperlink="#28474F"),
        fonts=dict(major="Figtree", minor="Figtree"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover"),
        mark="rule",
        # role -> variant; content slides on the theme's light1
        roles=dict(cover="dark2", section="accent1", statement="light2", closing="dark2"),
        rows_style="rows",
    ),
    "duet": dict(
        name="Duet",
        colors=dict(light1="#F6F3EE", light2="#F3E6D1", dark1="#3A2B3A", dark2="#2B1622",
                    accent1="#995E0D", accent2="#E3A23F", accent3="#8C7C88", accent4="#5B4659",
                    accent5="#E9CB98", accent6="#C9BEC6", hyperlink="#995E0D", followedHyperlink="#5B4659"),
        fonts=dict(major="Montserrat", minor="Source Sans 3"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover", contentBox=True),
        mark=None,
        dark=dict(background="dark2", accents=["accent2", "accent1", "accent3", "accent4", "accent5", "accent6"]),
        roles=dict(cover="DARK", section="DARK", statement="light2", metrics="DARK", closing="DARK"),
        rows_style="rows",
    ),
    "night": dict(
        name="Night",
        colors=dict(light1="#F0EDE6", light2="#DDD8CC", dark1="#1C1B19", dark2="#2B2A27",
                    accent1="#C8DB3C", accent2="#5D6913", accent3="#8F8C84", accent4="#77822C",
                    accent5="#A9A59B", accent6="#4C4A45", hyperlink="#C8DB3C", followedHyperlink="#A9A59B"),
        fonts=dict(major="Red Hat Display", minor="Red Hat Text", code="Roboto Mono"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover", listStyle="rows"),
        mark="rule",
        theme_ground="dark1",  # the theme record sets the dark ground; no deck variant
        light=dict(background="light2", accents=["accent2", "accent1", "accent3", "accent4", "accent5", "accent6"]),
        roles=dict(section="dark2", statement="LIGHT"),
        rows_style="rows",
    ),
    "gazette": dict(
        name="Gazette",
        colors=dict(light1="#F5EFE2", light2="#E9DEC6", dark1="#4A3E34", dark2="#2E4934",
                    accent1="#A63A2B", accent2="#7B8B5C", accent3="#C39556", accent4="#6B5848",
                    accent5="#B7A688", accent6="#8B6E58", hyperlink="#A63A2B", followedHyperlink="#6B5848"),
        fonts=dict(major="Playfair Display", minor="Source Sans 3"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover", listStyle="rows"),
        mark="rule",
        roles=dict(cover="dark2", section="dark2", statement="light2", closing="dark2"),
        tags=dict(rows="The harvest", chart="Landings", picture="Hatchery"),
        rows_style="rows",
    ),
    "plain": dict(
        name="Plain",
        colors=dict(light1="#FBFBF9", light2="#EEECE7", dark1="#4C4B47", dark2="#6C6A64",
                    accent1="#4A4945", accent2="#C6C1B6", accent3="#8C8880", accent4="#D7D3CA",
                    accent5="#605E59", accent6="#2F2E2B", hyperlink="#4A4945", followedHyperlink="#6C6A64"),
        fonts=dict(major="Work Sans", minor="Work Sans"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover", listStyle="rows"),
        mark="number",
        roles=dict(section="accent2", statement="light2"),
        closing_picture=True,
        rows_style="rows",
    ),
    "tonal": dict(
        name="Tonal (indigo)",
        colors=dict(light1="#F7F7FC", light2="#E4E6F6", dark1="#353B7A", dark2="#1D235E",
                    accent1="#3F4BC0", accent2="#6C76D6", accent3="#9CA3E6", accent4="#2A3290",
                    accent5="#C6CBF2", accent6="#141945", hyperlink="#3F4BC0", followedHyperlink="#2A3290"),
        fonts=dict(major="Poppins", minor="Open Sans"),
        design=dict(titleAlignment="start", contentAlignment="start", imageFit="cover", contentBox=True),
        mark=None,
        roles=dict(cover="dark2", section="accent1", statement="light2", cards="light2", metrics="light2",
                   closing="dark2"),
        rows_style="rows",
    ),
}


# ------------------------------------------------------------------ layout records: exact copies of the 0.37.1 built-ins
# (cached by `opf catalog layouts` in builtin-layouts-0371.json), with the theme's title mark set on every title region.
BUILTIN = {r["id"]: r for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                         "builtin-layouts-0371.json"), encoding="utf8"))}
KIND_LAYOUT = dict(cover="cover", agenda="agenda", section="section", statement="statement", rows="list",
                   cards="pillars", chart="chart-beside", metrics="metrics", picture="hero", closing="closing")


def set_rule(regions, rule):
    for r in regions:
        if r.get("name") == "title":
            if rule:
                r["rule"] = True
            else:
                r.pop("rule", None)
        if "regions" in r:
            set_rule(r["regions"], rule)


def layouts(rule, rows_style):
    out = {}
    for kind, lid in KIND_LAYOUT.items():
        r = copy.deepcopy(BUILTIN[lid])
        for k in ("id", "$schema", "preview", "tags", "summary", "description"):
            r.pop(k, None)
        set_rule(r["regions"], rule)
        if kind == "rows":
            r["name"] = "Ruled rows"
            r["design"] = {**r.get("design", {}), "listStyle": rows_style, "listBullet": "none"}
            r["anchor"] = "middle"
        out[f"t-{kind}"] = r
    return out


def chart(highlight=True):
    c = {"type": "column", "data": {"columns": ["Year", "Tonnes"], "rows": C["chart"][1]}, "legend": "none",
         "dataLabels": True, "alt": CHART_ALT}
    if highlight:
        c["highlight"] = {"categories": ["2026"]}
    return c


def metric_blocks():
    out = []
    for v, unit, label in C["metrics"][1]:
        m = {"value": v, "label": label}
        if unit:
            m["unit"] = unit
        out.append({"metric": m})
    return out


def slides(theme, spec, L):
    """Same content and slide kinds for every deck; L maps kind -> layout id."""
    a = f"assets/{theme}"
    s = [
        {"id": "cover", "layout": L["cover"], "title": C["cover"][0], "subtitle": C["cover"][1],
         "image": {"src": f"{a}/cover.jpg", "alt": ALT["cover"]}},
        {"id": "agenda", "layout": L["agenda"], "title": C["agenda"][0],
         "blocks": [{"items": [{"text": x} for x in C["agenda"][1]]}]},
        {"id": "section", "layout": L["section"], "title": C["section"][0], "subtitle": C["section"][1]},
        {"id": "statement", "layout": L["statement"], "title": C["statement"]},
        {"id": "rows", "layout": L["rows"], "title": C["rows"][0],
         "blocks": [{"items": [{"text": h, "description": d} for h, d in C["rows"][1]]}]},
        {"id": "cards", "layout": L["cards"], "title": C["cards"][0],
         "blocks": [{"icon": i, "blocks": [{"text": f"{h}\n{d}"}]} for i, h, d in C["cards"][1]]},
        {"id": "chart", "layout": L["chart"], "title": C["chart"][0],
         "blocks": [{"id": "harvest", "chart": chart()},
                    {"id": "delta", "metric": {"value": 0.22, "format": "+0%", "label": "more than in 2025",
                                               "description": "Earlier seeding gave the blades a longer cold season."}}]},
        {"id": "metrics", "layout": L["metrics"], "title": C["metrics"][0], "blocks": metric_blocks()},
        {"id": "picture", "layout": L["picture"], "title": C["picture"][0],
         "blocks": [{"text": C["picture"][1]}, {"image": {"src": f"{a}/picture.jpg", "alt": ALT["picture"]}}]},
        {"id": "closing", "layout": L["closing"], "title": C["closing"][0], "text": C["closing"][1]},
    ]
    if spec is None:
        return s
    for sl in s:
        v = spec["roles"].get(sl["id"])
        if v == "DARK":
            v = spec["dark"]
        elif v == "LIGHT":
            v = spec["light"]
        if v:
            sl["design"] = {"variant": v}
        tag = spec.get("tags", {}).get(sl["id"])
        if tag:
            sl["tag"] = tag
    if spec.get("closing_picture"):
        sl = s[-1]
        sl["design"] = {"variant": "dark1", "background": {"type": "image", "src": f"assets/{theme}/wide.jpg", "alt": "",
                                                           "fit": "cover", "appearance": "dark", "overlay": False}}
    return s


def deck(theme):
    if theme == "default":
        s = slides("plain", None, KIND_LAYOUT)  # the same built-in layouts the themes copy; plain's artwork
        return {"$schema": SCHEMA, "id": "5c1e9a3b-7d42-4b0e-9f61-2a8c4d7e1b01",
                "name": "Tessel Cove 2026 (OPF 0.37.1 defaults)", "language": "en-US", "slides": s}
    spec = THEMES[theme]
    L = {k: f"t-{k}" for k in ("cover", "agenda", "section", "statement", "rows", "cards", "chart", "metrics",
                                "picture", "closing")}
    cs = {"name": f"{spec['name']} colors", **spec["colors"]}
    fs = {"name": f"{spec['name']} type", **spec["fonts"]}
    th = {"name": spec["name"], "colorScheme": f"{theme}-colors", "fontScheme": f"{theme}-type",
          "dimensions": "widescreen", "background": {"type": "theme", "slot": spec.get("theme_ground", "light1")},
          "design": spec["design"]}
    design = {"theme": theme}
    if spec.get("deck_variant"):
        design["variant"] = spec["deck_variant"]
    if spec["mark"] == "number":
        design["footer"] = {"end": {"text": "{{slide.number}}"}}
    return {"$schema": SCHEMA, "id": {"studio": "1b2c3d4e-0001-4a00-8000-00000000a001",
                                      "duet": "1b2c3d4e-0002-4a00-8000-00000000a002",
                                      "night": "1b2c3d4e-0003-4a00-8000-00000000a003",
                                      "gazette": "1b2c3d4e-0004-4a00-8000-00000000a004",
                                      "plain": "1b2c3d4e-0005-4a00-8000-00000000a005",
                                      "tonal": "1b2c3d4e-0006-4a00-8000-00000000a006"}[theme],
            "name": f"Tessel Cove 2026 ({theme})", "language": "en-US", "design": design,
            "catalogs": {"custom": {"themes": {theme: th}, "colorSchemes": {f"{theme}-colors": cs},
                                    "fontSchemes": {f"{theme}-type": fs},
                                    "layouts": layouts(spec["mark"] == "rule", spec["rows_style"])}},
            "slides": slides(theme, spec, L)}


if __name__ == "__main__":
    os.makedirs(f"{P}/decks", exist_ok=True)
    for t in ["default", *THEMES]:
        json.dump(deck(t), open(f"{P}/decks/{t}.opf.json", "w", encoding="utf8"), indent=1, ensure_ascii=False)
    print("ok")
