import json, statistics, sys
sys.path.insert(0, "C:/opf-work/decks-study/round1/tools")
from compare import q, f
R = "C:/opf-work/decks-study"
ds = json.load(open(R + "/out2/metrics/dataset-metrics.json"))["decks"]
def g(d, s, k): return d["deck_metrics"][s].get(k)
M = [("title size (pt, 540-pt page)", "type", "title_size"), ("body size (pt)", "type", "body_size"), ("words per slide (median of slides)", "density", "words_per_slide_median"),
     ("margin left (pt)", "margins", "left"), ("margin right (pt)", "margins", "right"), ("margin top (pt)", "margins", "top"), ("margin bottom (pt)", "margins", "bottom"),
     ("main-text margin left (pt)", "margins", "main_left"), ("main-text margin top (pt)", "margins", "main_top"),
     ("text colors per deck", "color", "text_colors_deck"), ("shape colors per deck", "color", "shape_colors_deck"), ("raster colors per deck", "color", "raster_colors_deck"),
     ("dark-slide share", "color", "dark_share"), ("share of slides with a picture", "pictures", "slides_with_picture_share"), ("mean picture area share", "pictures", "picture_area_share_mean"),
     ("empty area share (boxes)", "density", "empty_share_boxes_median"), ("background colors per deck", "rhythm", "distinct_bg_colors")]
def col(decks, s, k): return [float(g(d, s, k)) for d in decks if isinstance(g(d, s, k), (int, float))]
out = ["# Spread across the 200 decks (measured)\n",
       "Per-deck values from `metrics.py` (`dataset-metrics.json`), one value per deck, then the distribution over decks. Decks are named by id only. p10, median and p90 are over the decks that have the value; `n` says how many. Sizes are on the 540-pt-high scale.\n",
       "| measure | n | p10 | median | p90 | min | max | p90 / p10 |", "|---|---|---|---|---|---|---|---|"]
for lab, s, k in M:
    v = col(ds, s, k)
    p10, p90 = q(v, .1), q(v, .9)
    out.append("| %s | %d | %s | %s | %s | %s | %s | %s |" % (lab, len(v), f(p10), f(statistics.median(v)), f(p90), f(min(v)), f(max(v)), ("%.1f" % (p90 / p10)) if p10 else "n/a"))
# clusters
by = {d["deck"]: d for d in ds}
def ids(pred): return sorted(d["deck"] for d in ds if pred(d))
C = {}
C["dark decks (dark-slide share >= 0.6)"] = ids(lambda d: (g(d, "color", "dark_share") or 0) >= 0.6)
C["light decks (dark-slide share <= 0.05)"] = ids(lambda d: (g(d, "color", "dark_share") or 0) <= 0.05)
C["mixed (0.05 < dark share < 0.6)"] = ids(lambda d: 0.05 < (g(d, "color", "dark_share") or 0) < 0.6)
C["photo-led (pictures on >= 70% of slides)"] = ids(lambda d: (g(d, "pictures", "slides_with_picture_share") or 0) >= 0.7)
C["picture-heavy by area (mean picture area >= 0.35)"] = ids(lambda d: (g(d, "pictures", "picture_area_share_mean") or 0) >= 0.35)
C["picture-free or nearly (pictures on <= 15% of slides)"] = ids(lambda d: (g(d, "pictures", "slides_with_picture_share") or 0) <= 0.15)
C["text-dense (median >= 40 words per slide)"] = ids(lambda d: (g(d, "density", "words_per_slide_median") or 0) >= 40)
C["sparse (median <= 15 words per slide)"] = ids(lambda d: (g(d, "density", "words_per_slide_median") or 99) <= 15)
C["big-margin decks (left margin >= 100 pt)"] = ids(lambda d: (g(d, "margins", "left") or 0) >= 100)
C["tight-margin decks (left margin <= 40 pt)"] = ids(lambda d: (g(d, "margins", "left") or 99) <= 40)
C["many colors (shape colors >= 12)"] = ids(lambda d: (g(d, "color", "shape_colors_deck") or 0) >= 12)
C["few colors (shape colors <= 6)"] = ids(lambda d: (g(d, "color", "shape_colors_deck") or 99) <= 6)
C["varied tone (background luminance SD >= 0.3)"] = ids(lambda d: (g(d, "rhythm", "bg_lum_sd") or 0) >= 0.3)
C["one tone (background luminance SD <= 0.1)"] = ids(lambda d: (g(d, "rhythm", "bg_lum_sd") if g(d, "rhythm", "bg_lum_sd") is not None else 9) <= 0.1)
out += ["", "## Clusters (by thresholds on the per-deck values; a deck can be in several)\n",
        "| cluster | decks | median title | median body | median words/slide | median dark share | median picture share | median left margin |", "|---|---|---|---|---|---|---|---|"]
def med(sub, s, k):
    v = col([by[i] for i in sub], s, k); return f(statistics.median(v)) if v else "n/a"
for name, sub in C.items():
    out.append("| %s | %d | %s | %s | %s | %s | %s | %s |" % (name, len(sub), med(sub, "type", "title_size"), med(sub, "type", "body_size"), med(sub, "density", "words_per_slide_median"),
               med(sub, "color", "dark_share"), med(sub, "pictures", "slides_with_picture_share"), med(sub, "margins", "left")))
out.append("\n## Members (deck ids)\n")
for name, sub in C.items():
    out.append("- **%s** (%d): %s" % (name, len(sub), ", ".join(sub)))
# correlations
import itertools
def rank(v):
    s = sorted(range(len(v)), key=lambda i: v[i]); r = [0] * len(v)
    for pos, i in enumerate(s): r[i] = pos
    return r
def spear(a, b):
    ra, rb = rank(a), rank(b); ma, mb = statistics.mean(ra), statistics.mean(rb)
    num = sum((x - ma) * (y - mb) for x, y in zip(ra, rb)); den = (sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb)) ** .5
    return num / den if den else 0
keys = [("dark share", "color", "dark_share"), ("picture share", "pictures", "slides_with_picture_share"), ("words/slide", "density", "words_per_slide_median"),
        ("title size", "type", "title_size"), ("body size", "type", "body_size"), ("left margin", "margins", "left"), ("shape colors", "color", "shape_colors_deck")]
good = [d for d in ds if all(isinstance(g(d, s, k), (int, float)) for _, s, k in keys)]
out += ["", "## Rank correlations between per-deck measures (Spearman, %d decks)\n" % len(good), "| | " + " | ".join(k[0] for k in keys) + " |", "|---|" + "---|" * len(keys)]
for a in keys:
    out.append("| %s | " % a[0] + " | ".join("%.2f" % spear([g(d, a[1], a[2]) for d in good], [g(d, b[1], b[2]) for d in good]) for b in keys) + " |")
open(R + "/out2/metrics/spread.md", "w").write("\n".join(out) + "\n")
# appendix for comparison: non-Type3 decks
def has_t3(d): return any(x.startswith("Type3") for x in (g(d, "type", "family_list") or []))
non = [d for d in ds if not has_t3(d)]
ap = ["| metric | all 200 | %d decks without Type 3 font programs | %d decks with them |" % (len(non), 200 - len(non)), "|---|---|---|---|"]
for lab, s, k in [("families", "type", "families"), ("faces", "type", "faces"), ("fam./slide", "type", "families_per_slide_median"), ("bold share", "type", "bold_share"), ("big num.", "type", "big_numeral_size"), ("caps tracking em", "type", "tracking_upper_median_em")]:
    t3 = [d for d in ds if has_t3(d)]
    ap.append("| %s | %s | %s | %s |" % (lab, f(statistics.median(col(ds, s, k))), f(statistics.median(col(non, s, k))), f(statistics.median(col(t3, s, k)))))
open(R + "/out2/metrics/_appendix.md", "w").write("\n".join(ap) + "\n")
print("\n".join(ap)); print({k: len(v) for k, v in C.items()})
