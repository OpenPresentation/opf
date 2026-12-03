"""Build the three proof decks (0 baseline, A intended, B best today) from one content set.
Usage: python -I build_decks.py <proof_dir>"""
import json, sys, copy, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1]
SCHEMA = "https://openpresentation.org/schema/opf/v1"

# ---------------------------------------------------------------- content (shared, original)
ORG = "Lumen Ridge Dark Sky Reserve"
C = {
 "cover": {"title": "Keeping the night dark", "subtitle": "Lumen Ridge Dark Sky Reserve \u00b7 2026 season review"},
 "big": {"title": "One valley, 1,284 lights turned downward", "value": 1284,
         "label": "outdoor lights shielded or replaced in 2026",
         "body": "Every fixture now points at the ground it is meant to light. The glow over the ridge has dropped for a third straight year."},
 "wardens": {"title": "Volunteer night wardens keep the ridge open",
             "items": [("42 wardens on the rota", "Two on duty every clear night from April to October."),
                       ("Red light only", "Headlamps and torches filtered red so eyes stay adapted."),
                       ("1,900 visitors guided", "Parking, safety and a first look through the big refractor.")]},
 "programs": {"title": "Four programs share one goal",
              "cards": [("lucide:lamp", "Lighting retrofits", "Free shields and warm lamps for homes, farms and the main street."),
                        ("lucide:graduation-cap", "School nights", "Every primary class in the valley visits the dome once a year."),
                        ("lucide:flashlight", "Night wardens", "Volunteers who host public nights and keep the car park dark."),
                        ("lucide:gauge", "Sky monitoring", "Six meters log sky brightness every five minutes, all year.")]},
 "chart": {"title": "Clear, dark nights reached 104 this season",
           "rows": [["2019", 61], ["2020", 64], ["2021", 58], ["2022", 70], ["2023", 76], ["2024", 83], ["2025", 91], ["2026", 104]],
           "takeaway": "+14% on 2025\nThe best season since the reserve opened, and the first above one hundred nights."},
 "timeline": {"title": "From a petition to a reserve in eleven years",
              "events": [("2015", "Petition", "312 residents ask the council to dim the main street."),
                         ("2018", "Lighting rules", "New outdoor fixtures must be shielded and warm."),
                         ("2021", "Reserve status", "The ridge is designated a dark sky reserve."),
                         ("2024", "Observatory", "The public dome opens with a 40 cm refractor."),
                         ("2026", "Valley retrofit", "The last unshielded street lights are replaced.")]},
 "table": {"title": "A shielded lamp sends no light upward",
           "columns": ["Per street light", "Before retrofit", "After retrofit"],
           "rows": [["Light sent above the horizon", "18%", "0%"],
                    ["Power drawn", "120 W", "18 W"],
                    ["Color temperature", "4,000 K", "2,200 K"],
                    ["Running cost per year", "$46", "$9"]]},
 "closing": {"title": "Come up the ridge on a new moon",
             "text": "Public nights 18 Dec \u00b7 16 Jan \u00b7 14 Feb\nBook at lumenridge.example, four weeks ahead"},
}
ALT_COVER = "Abstract artwork: a starry night sky over layered blue ridges with a warm glow on the horizon"
ALT_WARDEN = "Abstract artwork: star trails circling over dark ridges, one small red lamp on the slope"
CHART_ALT = "Clear, dark nights per season rose from 61 in 2019 to 104 in 2026, with a dip in 2021."

def chart_payload(highlight=True):
    c = {"type": "column", "data": {"columns": ["Season", "Clear dark nights"], "rows": C["chart"]["rows"]},
         "legend": "none", "dataLabels": True, "alt": CHART_ALT}
    if highlight: c["highlight"] = {"categories": ["2026"]}
    c["referenceLines"] = [{"value": 100, "label": "100 nights"}]
    return c

def timeline_payload():
    return {"events": [{"when": w, "what": a, "description": d} for w, a, d in C["timeline"]["events"]]}

def table_payload():
    t = C["table"]
    return {"columns": t["columns"], "rows": t["rows"]}

# ---------------------------------------------------------------- variant 0: untouched defaults
def deck0():
    s = []
    s.append({"id": "cover", "layout": "cover", **C["cover"],
              "image": {"src": "assets/ridge-cover.png", "alt": ALT_COVER}})
    s.append({"id": "big", "layout": "statement", "title": C["big"]["title"],
              "metric": {"value": C["big"]["value"], "label": C["big"]["label"], "description": C["big"]["body"]}})
    s.append({"id": "wardens", "layout": "image-beside", "title": C["wardens"]["title"],
              "blocks": [{"image": {"src": "assets/ridge-warden.png", "alt": ALT_WARDEN}},
                         {"items": [{"text": a, "description": d} for a, d in C["wardens"]["items"]]}]})
    s.append({"id": "programs", "layout": "pillars", "title": C["programs"]["title"],
              "blocks": [{"icon": i, "blocks": [{"text": f"{h}\n{d}"}]} for i, h, d in C["programs"]["cards"]]})
    s.append({"id": "chart", "layout": "chart", "title": C["chart"]["title"],
              "blocks": [{"id": "nights", "chart": chart_payload()}, {"text": C["chart"]["takeaway"]}]})
    s.append({"id": "timeline", "layout": "timeline", "title": C["timeline"]["title"], "timeline": timeline_payload()})
    s.append({"id": "table", "layout": "table", "title": C["table"]["title"], "table": table_payload()})
    s.append({"id": "closing", "layout": "closing", "title": C["closing"]["title"], "text": C["closing"]["text"]})
    return {"$schema": SCHEMA, "id": "8f1d2c40-5b8e-4d6a-9a51-7c0e3b2f9a10", "name": "Lumen Ridge 2026 (variant 0: defaults)",
            "language": "en-US", "slides": s}

# ---------------------------------------------------------------- shared design records (A and B)
COLORS = {"name": "Lumen night",
          "dark1": "#13222A", "light1": "#F4F1EA", "dark2": "#1D3540", "light2": "#E8E2D5",
          "accent1": "#B8442C", "accent2": "#6F8F96", "accent3": "#C9A27E", "accent4": "#2C4B57",
          "accent5": "#A9BAB6", "accent6": "#EBD3B8",
          "hyperlink": "#B8442C", "followedHyperlink": "#6F8F96"}
FONTS = {"name": "Lumen type", "major": "EB Garamond", "minor": "Red Hat Text"}
THEME = {"name": "Lumen", "colorScheme": "lumen-night", "fontScheme": "lumen-type", "dimensions": "widescreen",
         "background": {"type": "theme", "slot": "light1"},
         "design": {"titleAlignment": "start", "contentAlignment": "start", "imageFit": "cover", "listStyle": "rows"}}
LAYOUTS = {
 # picture half bleeding off the end edge, title anchored low on the start half
 "cover-split": {"name": "Cover split", "direction": "row", "design": {"titleAlignment": "start"},
                 "regions": [{"name": "title", "anchor": "bottom", "size": 0.52},
                             {"name": "media", "accepts": ["image"], "role": "media", "max": 1, "bleed": True, "size": 0.48}]},
 # text first, picture bleeding off the end edge
 "number-beside": {"name": "Number beside", "direction": "column",
                   "regions": [{"name": "title"}, {"direction": "row", "anchor": "middle", "regions": [
                       {"name": "body", "accepts": ["metric"], "max": 1, "size": 0.55},
                       {"name": "aside", "accepts": ["text"], "role": "supporting", "size": 0.45, "anchor": "middle"}]}]},
 "table-note": {"name": "Table with a number", "direction": "column",
                "regions": [{"name": "title"}, {"direction": "row", "anchor": "middle", "regions": [
                    {"name": "body", "accepts": ["table"], "max": 1, "size": 0.66, "anchor": "middle"},
                    {"name": "aside", "accepts": ["metric", "text"], "role": "supporting", "flow": "column", "size": 0.34, "anchor": "middle"}]}]},
 "picture-end": {"name": "Picture end", "direction": "row",
                 "regions": [{"direction": "column", "size": 0.56, "regions": [{"name": "title"},
                              {"name": "body", "accepts": ["text", "list", "metric", "group"], "flow": "column", "anchor": "middle"}]},
                             {"name": "media", "accepts": ["image"], "role": "media", "max": 1, "bleed": True, "size": 0.44}]},
}

def catalogs():
    return {"custom": {"themes": {"lumen": THEME}, "colorSchemes": {"lumen-night": COLORS},
                       "fontSchemes": {"lumen-type": FONTS}, "layouts": copy.deepcopy(LAYOUTS)}}

# ---------------------------------------------------------------- variant A: intended means only
def deckA():
    s = []
    s.append({"id": "cover", "layout": "cover-split", "design": {"variant": "dark1"}, "tag": ORG, "title": C["cover"]["title"],
              "subtitle": "2026 season review", "image": {"src": "assets/ridge-cover.png", "alt": ALT_COVER}})
    s.append({"id": "big", "layout": "number-beside", "design": {"variant": "light2"}, "tag": "This season", "title": C["big"]["title"],
              "blocks": [{"id": "bignum", "metric": {"value": C["big"]["value"], "label": C["big"]["label"]}}, {"id": "bigtext", "text": C["big"]["body"]}]})
    s.append({"id": "wardens", "layout": "picture-end", "tag": "People", "title": C["wardens"]["title"],
              "blocks": [{"items": [{"text": a, "description": d} for a, d in C["wardens"]["items"]], "numbering": {"style": "arabic"}},
                         {"image": {"src": "assets/ridge-warden.png", "alt": ALT_WARDEN}}]})
    s.append({"id": "programs", "layout": "pillars", "tag": "Programs", "title": C["programs"]["title"], "composition": {"columns": 4},
              "blocks": [{"icon": i, "blocks": [{"text": f"{h}\n{d}"}]} for i, h, d in C["programs"]["cards"]]})
    s.append({"id": "chart", "layout": "chart-beside", "tag": "Sky quality", "title": C["chart"]["title"],
              "blocks": [{"id": "nights", "chart": chart_payload()},
                         {"id": "delta", "metric": {"value": 0.14, "format": "+0%", "label": "more clear, dark nights than in 2025"}},
                         {"text": "The best season since the reserve opened, and the first above one hundred nights."}]})
    s.append({"id": "timeline", "layout": "timeline", "design": {"variant": "dark1"}, "tag": "History", "title": C["timeline"]["title"],
              "timeline": timeline_payload()})
    s.append({"id": "table", "layout": "table-note", "tag": "Retrofit", "title": C["table"]["title"],
              "blocks": [{"id": "tbl", "table": table_payload()},
                         {"id": "save", "metric": {"value": -0.85, "format": "0%", "label": "power per street light"}},
                         {"text": "Warm, shielded lamps pay for themselves in under four years."}]})
    s.append({"id": "closing", "layout": "closing", "design": {"variant": "dark1",
              "background": {"type": "image", "src": "assets/ridge-wide.png", "alt": "", "fit": "cover", "appearance": "dark", "overlay": False}},
              "title": C["closing"]["title"], "text": C["closing"]["text"]})
    for sl in s:  # body at about 16-17 pt, like the dataset's 15 pt body, instead of the grown default
        if sl["id"] in ():  # tried on wardens/programs/timeline: shrinks the whole hierarchy far below 16 pt, reverted
            sl["composition"] = {**sl.get("composition", {}), "maxFontSizePx": 26 if sl["id"] == "programs" else 22}
    return {"$schema": SCHEMA, "id": "3a7e9b12-0c44-4f1e-8d2b-6e5f1a9c7b21", "name": "Lumen Ridge 2026 (variant A: intended)",
            "language": "en-US", "design": {"theme": "lumen"}, "catalogs": catalogs(), "slides": s}

if __name__ == "__main__":
    import build_b
    for name, d in (("deck-0.opf.json", deck0()), ("deck-A.opf.json", deckA()), ("deck-B.opf.json", build_b.deckB(deckA(), C))):
        json.dump(d, open(f"{P}/{name}", "w"), indent=1, ensure_ascii=False)
    print("ok")
