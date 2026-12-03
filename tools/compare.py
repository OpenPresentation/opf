"""Compare deck-level metrics of the dataset with OPF's renders, metric by metric.

Usage: python -I tools/compare.py dataset-metrics.json opf-metrics.json out.md out.json
Groups: dataset; OPF gallery examples (ex-gallery); OPF technical + Markdown examples; OPF layout samples; starter.
Difference size = (OPF median - dataset median) / dataset spread, where spread = the dataset's interquartile range
(or 10% of the dataset median when the IQR is 0). |size| >= 1 means the OPF median lies outside the middle half of the
dataset by more than its width.
"""
import json
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metrics import GROUPS  # noqa: E402

SINGLE_SLIDE_SKIP = {"title_x_sd", "title_y_sd", "title_box_repeat_share", "bg_lum_sd", "distinct_bg_colors",
                     "page_number_recurrence", "eyebrow_fixed_recurrence", "dark_light_switches", "words_per_slide_max",
                     "objects_per_slide_max", "eyebrow_slides"}


def vals(decks, sec, key, single=False):
    if single and key in SINGLE_SLIDE_SKIP:
        return []
    out = []
    for d in decks:
        v = d["deck_metrics"][sec].get(key)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out.append(float(v))
    return out


def q(v, p):
    v = sorted(v)
    k = (len(v) - 1) * p
    f = int(k)
    c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def f(x):
    if x is None:
        return "n/a"
    return ("%.3f" % x).rstrip("0").rstrip(".") if abs(x) < 10 else "%.1f" % x


def summ(v):
    if not v:
        return None
    return {"median": statistics.median(v), "min": min(v), "max": max(v), "q1": q(v, .25), "q3": q(v, .75), "n": len(v)}


def cell(s):
    return "n/a" if not s else "%s (%s-%s)" % (f(s["median"]), f(s["min"]), f(s["max"]))


def main():
    ds = json.load(open(sys.argv[1]))["decks"]
    op = json.load(open(sys.argv[2]))["decks"]
    groups = {
        "dataset": (ds, False),
        "OPF gallery examples": ([d for d in op if d["group"] == "ex-gallery"], False),
        "OPF gallery ex. 16:9": ([d for d in op if d["group"] == "ex-gallery" and abs(d["deck_metrics"]["aspect"] - 16 / 9) < 0.01], False),
        "OPF technical+md examples": ([d for d in op if d["group"] in ("ex-technical", "ex-markdown")], False),
        "OPF layout samples": ([d for d in op if d["group"] == "layouts"], True),
        "OPF starter": ([d for d in op if d["group"] == "starter"], True),
    }
    rows = []
    for title, sec, cols in GROUPS:
        for label, key in cols:
            r = {"group": title, "label": label, "sec": sec, "key": key}
            for g, (decks, single) in groups.items():
                r[g] = summ(vals(decks, sec, key, single))
            d = r["dataset"]
            for g in ("OPF gallery examples", "OPF layout samples", "OPF technical+md examples"):
                o = r[g]
                if d and o:
                    spread = (d["q3"] - d["q1"]) or (abs(d["median"]) * 0.1) or 1.0
                    r["size:" + g] = (o["median"] - d["median"]) / spread
                else:
                    r["size:" + g] = None
            rows.append(r)
    names = list(groups)
    out = ["| group | metric | " + " | ".join(names) + " | size (gallery ex.) | size (layouts) |",
           "|" + "---|" * (len(names) + 4)]
    for r in rows:
        out.append("| %s | %s | %s | %s | %s |" % (
            r["group"], r["label"], " | ".join(cell(r[g]) for g in names),
            f(r["size:OPF gallery examples"]), f(r["size:OPF layout samples"])))
    rank = sorted([r for r in rows if r["size:OPF gallery examples"] is not None],
                  key=lambda r: -abs(r["size:OPF gallery examples"]))
    rk = ["| rank | metric | dataset median | OPF gallery ex. median | OPF layouts median | size |", "|---|---|---|---|---|---|"]
    for i, r in enumerate(rank[:25], 1):
        rk.append("| %d | %s: %s | %s | %s | %s | %s |" % (i, r["group"], r["label"], f(r["dataset"]["median"]),
                                                       f(r["OPF gallery examples"]["median"]),
                                                       f(r["OPF layout samples"]["median"]) if r["OPF layout samples"] else "n/a",
                                                       f(r["size:OPF gallery examples"])))
    with open(sys.argv[3], "w") as fh:
        fh.write("\n".join(out) + "\n\nRANKED\n\n" + "\n".join(rk) + "\n")
    with open(sys.argv[4], "w") as fh:
        json.dump(rows, fh, indent=1)


if __name__ == "__main__":
    main()
