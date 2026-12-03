"""Compare the proof decks' measured metrics with the plan's targets (section 2) and family ranges.
Usage: python -I metrics_compare.py <proof2_dir>   (reads metrics/metrics.json, writes metrics/table.md)"""
import json
import sys

P = sys.argv[1]
D = {d["deck"]: d for d in json.load(open(f"{P}/metrics/metrics.json"))["decks"]}
ORDER = ["default", "studio", "duet", "night", "gazette", "plain", "tonal"]


def g(d, path):
    x = d["deck_metrics"]
    for k in path.split("."):
        x = x.get(k) if isinstance(x, dict) else None
    return x


def cover_title(d):
    t = d["slides"][0].get("title")
    return t.get("size") if t else None


def picture_area_mean_all(d):
    v = [s.get("picture_area_share") or 0 for s in d["slides"]]
    return sum(v) / len(v)


# id, label, getter, gate (lo, hi) or None, dataset median (p10-p90)
ROWS = [
    ("T1", "background luminance SD", lambda d: g(d, "rhythm.bg_lum_sd"), (0.25, None), "0.35 (0.09-0.44)"),
    ("T2", "dark/light switches", lambda d: g(d, "color.dark_light_switches"), (3, None), "4 (0-8)"),
    ("T3", "background colors", lambda d: g(d, "rhythm.distinct_bg_colors"), (3, 5), "3 (2-5)"),
    ("--", "dark share", lambda d: g(d, "color.dark_share"), None, "0.26 (family ranges below)"),
    ("T4", "body contrast (median)", lambda d: g(d, "color.contrast_body_median"), None, "9.3 (4-14.9)"),
    ("T4", "text under WCAG AA (char share)", lambda d: g(d, "color.below_wcag_char_share"), (None, 0), "0.048"),
    ("T5", "slides with a picture", lambda d: g(d, "pictures.slides_with_picture_share"), (0.40, None), "0.53 (0.33-0.78)"),
    ("T5", "mean picture area", lambda d: g(d, "pictures.picture_area_share_mean"), (0.15, None), "0.20 (0.08-0.42)"),
    ("T5", "full-bleed pictures", lambda d: g(d, "pictures.full_bleed"), (2, None), "2 (1-6)"),
    ("T6", "page-number recurrence", lambda d: g(d, "rhythm.page_number_recurrence"), (None, 0.12), "0.07 (0-0.12)"),
    ("T6", "fixed eyebrow recurrence", lambda d: g(d, "rhythm.eyebrow_fixed_recurrence"), (None, 0.17), "0.08 (0-0.17)"),
    ("T7", "bottom margin pt", lambda d: g(d, "margins.bottom"), (55, None), "94 (55-132)"),
    ("T7", "top margin pt", lambda d: g(d, "margins.top"), (33, 60), "35.6 (33-82)"),
    ("T7", "left margin pt", lambda d: g(d, "margins.left"), (48, 100), "59 (37.5-124)"),
    ("T7", "content title y pt", lambda d: g(d, "margins.title_y_median"), (None, 50), "31 (25-110)"),
    ("T8", "title x SD", lambda d: g(d, "margins.title_x_sd"), (67, None), "134 (67-200)"),
    ("T8", "title y SD", lambda d: g(d, "margins.title_y_sd"), (37, None), "73 (37-114)"),
    ("T8", "same title box share", lambda d: g(d, "margins.title_box_repeat_share"), (None, 0.5), "0.26 (0.11-0.75)"),
    ("T9", "body pt", lambda d: g(d, "type.body_size"), (15, 19), "17 (14-19)"),
    ("T9", "title pt (content)", lambda d: g(d, "type.title_size_content"), (34, 41), "37.5 (30-40.2)"),
    ("T9", "title/body", lambda d: g(d, "type.title_body_ratio"), (1.9, 2.6), "2.08 (1.67-2.78)"),
    ("T9", "size steps", lambda d: g(d, "type.scale_steps"), (8, None), "11 (8-13)"),
    ("T9", "caps tracking em", lambda d: g(d, "type.tracking_upper_median_em"), (None, 0.03), "0 (-0.03-0.03)"),
    ("T10", "words per slide", lambda d: g(d, "density.words_per_slide_median"), (15, 36), "24.5 (15-36.5)"),
    ("T10", "text blocks per slide", lambda d: g(d, "density.text_blocks_per_slide_median"), (4, 10), "7.75 (3.5-10.5)"),
    ("T10", "empty area (boxes)", lambda d: g(d, "density.empty_share_boxes_median"), (0.45, 0.75), "0.61 (0.42-0.77)"),
    ("T11", "shape colors", lambda d: g(d, "color.shape_colors_deck"), (6, 10), "9 (6-13)"),
    ("T11", "text colors", lambda d: g(d, "color.text_colors_deck"), (3, 5), "4 (3-6)"),
    ("T11", "text colors per slide", lambda d: g(d, "color.text_colors_per_slide_median"), (None, 2), "2 (1-2)"),
    ("T12", "corner radius pt", lambda d: g(d, "pictures.corner_radius_median"), None, "4.7 (2.2-17.6)"),
    ("T13", "cover title pt (4 words or fewer)", cover_title, (60, None), "60-110 seen"),
    ("T13", "big numeral pt", lambda d: g(d, "type.big_numeral_size"), (84, None), "37.5 (28.5-84)"),
    ("--", "families / faces", lambda d: "%s / %s" % (g(d, "type.families"), g(d, "type.faces")), None, "2 / 3"),
    ("--", "bold share", lambda d: g(d, "type.bold_share"), None, "0.17 (no Type 3)"),
]

# per-theme family gates (standard.md section 1, p25-p75; the plan's own numbers where it gives them)
FAMILY = {
    "studio": ("A+B (plan: dark 0.10-0.25, contrast 9-11)", (0.10, 0.25), (9, 11), (3, 5)),
    "duet": ("B", (0.25, 0.41), (7, 13), (5, 8)),
    "night": ("C", (0.81, 0.97), (11.9, 15.3), (0.5, 5)),
    "gazette": ("E (plan: contrast 8-10)", (0.02, 0.32), (8, 10), (0, 6)),
    "plain": ("I", (0.07, 0.31), (6.3, 8.6), (1.5, 5)),
    "tonal": ("G (plan: contrast 6.7-9, dark about 0.3)", (0.27, 0.39), (6.7, 9), (3, 7)),
}


def fmt(v):
    if v is None:
        return "n/a"
    if isinstance(v, float):
        return ("%.3f" % v).rstrip("0").rstrip(".") if abs(v) < 10 else ("%.1f" % v)
    return str(v)


def ok(v, gate):
    if gate is None or v is None or isinstance(v, str):
        return ""
    lo, hi = gate
    return "" if (lo is None or v >= lo) and (hi is None or v <= hi) else " **x**"


out = ["| id | metric | dataset median (p10-p90) | gate | " + " | ".join(ORDER) + " |",
       "|---|---|---|---|" + "---|" * len(ORDER)]
fails = {k: [] for k in ORDER}
for tid, label, fn, gate, ds in ROWS:
    cells = []
    for k in ORDER:
        v = fn(D[k])
        m = ok(v, gate)
        if m:
            fails[k].append(f"{tid} {label}")
        cells.append(fmt(v) + m)
    gs = "" if gate is None else ("%s-%s" % gate).replace("None-", "at most ").replace("-None", " or more")
    if gate and gate[0] is None:
        gs = "at most %s" % gate[1]
    elif gate and gate[1] is None:
        gs = "at least %s" % gate[0]
    out.append(f"| {tid} | {label} | {ds} | {gs} | " + " | ".join(cells) + " |")

fam = ["| theme | family gate | dark share | in? | body contrast | in? | switches | in? |", "|---|---|---|---|---|---|---|---|"]
for k, (name, dr, cr, sr) in FAMILY.items():
    d = D[k]
    ds_, c, s = g(d, "color.dark_share"), g(d, "color.contrast_body_median"), g(d, "color.dark_light_switches")
    yn = lambda v, r: "yes" if r[0] <= v <= r[1] else "**no**"  # noqa: E731
    fam.append(f"| {k} | {name}: dark {dr[0]}-{dr[1]}, contrast {cr[0]}-{cr[1]}, switches {sr[0]}-{sr[1]} | "
               f"{fmt(ds_)} | {yn(ds_, dr)} | {fmt(c)} | {yn(c, cr)} | {s} | {yn(s, sr)} |")
    if yn(ds_, dr) != "yes":
        fails[k].append("family dark share")
    if yn(c, cr) != "yes":
        fails[k].append("family body contrast")

per_slide = ["| deck | " + " | ".join(str(i) for i in range(1, 11)) + " |", "|---|" + "---|" * 10]
for k in ORDER:
    per_slide.append(f"| {k} | " + " | ".join(
        "%s %s" % (s["bg"], "D" if s["dark"] else "L") for s in D[k]["slides"]) + " |")

open(f"{P}/metrics/table.md", "w", encoding="utf8").write(
    "\n".join(out) + "\n\n" + "\n".join(fam) + "\n\n" + "\n".join(per_slide) + "\n\n" +
    "\n".join(f"- {k}: {len(v)} outside: {', '.join(v)}" for k, v in fails.items()) + "\n")
print("\n".join(out)); print(); print("\n".join(fam)); print(); print("\n".join(per_slide))
for k, v in fails.items():
    print(k, len(v), v)
