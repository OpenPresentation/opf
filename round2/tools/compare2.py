import json, glob, re, statistics, sys
sys.path.insert(0, "C:/opf-work/decks-study/round1/tools")
import metrics as M
from compare import vals, q, f, SINGLE_SLIDE_SKIP
R = "C:/opf-work/decks-study"
ds = json.load(open(R + "/out2/metrics/dataset-metrics.json"))["decks"]
op = []
for p in sorted(glob.glob(R + "/out2/metrics-opf/part-??.json")):
    op += json.load(open(p))["decks"]
json.dump({"decks": op}, open(R + "/out2/metrics/opf-0371-metrics.json", "w"), separators=(",", ":"))
G = {
 "dataset 200": (ds, False), "round 1's 17 (recomputed)": ([d for d in ds if d["inRound1"]], False),
 "183 new": ([d for d in ds if not d["inRound1"]], False),
 "OPF 0.37.1 gallery ex.": ([d for d in op if d["group"] == "ex-gallery"], False),
 "OPF 0.37.1 layouts": ([d for d in op if d["group"] == "layouts"], True),
 "OPF 0.37.1 tech+md": ([d for d in op if d["group"] in ("ex-technical", "ex-markdown")], False),
 "OPF 0.37.1 starter": ([d for d in op if d["group"] == "starter"], True),
}
print({k: len(v[0]) for k, v in G.items()}, file=sys.stderr)
# round 1 published
r1 = {}
lines = open(R + "/round1/out/metrics/comparison.md", encoding="utf8").read().split("\n")
hdr = None
for ln in lines:
    if ln.startswith("| group | metric"):
        hdr = [c.strip() for c in ln.strip("|").split("|")]
        continue
    if hdr and ln.startswith("| ") and not ln.startswith("|---"):
        c = [x.strip() for x in ln.strip("|").split("|")]
        if len(c) == len(hdr):
            r1[(c[0], c[1])] = dict(zip(hdr, c))
def med(cell):
    m = re.match(r"^(-?[\d.]+)", cell or "")
    return float(m.group(1)) if m else None
def pct(v, p): return q(v, p) if v else None
rows = []
for title, sec, cols in M.GROUPS:
    for label, key in cols:
        r = {"group": title, "label": label}
        for g, (decks, single) in G.items():
            v = vals(decks, sec, key, single)
            r[g] = v
        pub = r1.get((title, label), {})
        r["r1pub"] = {"dataset": med(pub.get("dataset")), "gal": med(pub.get("OPF gallery examples")), "lay": med(pub.get("OPF layout samples")),
                      "tech": med(pub.get("OPF technical+md examples")), "start": med(pub.get("OPF starter"))}
        rows.append(r)
def c_dist(v):
    return "n/a" if not v else "%s (%s-%s)" % (f(statistics.median(v)), f(pct(v, .1)), f(pct(v, .9)))
def c_med(v):
    return "n/a" if not v else f(statistics.median(v))
def n(x): return "n/a" if x is None else f(x)
out = ["| group | metric | dataset 200: median (p10-p90) | round 1's 17 recomputed | round 1's 17 as published | 183 new: median (p10-p90) | OPF 0.37.1 gallery ex. | OPF 0.37.1 layouts | OPF 0.37.0 gallery ex. | OPF 0.37.0 layouts |", "|" + "---|" * 10]
out2 = ["| group | metric | OPF 0.37.1 tech+md | OPF 0.37.0 tech+md | OPF 0.37.1 starter | OPF 0.37.0 starter |", "|" + "---|" * 6]
moved = []; shifts = []
for r in rows:
    p = r["r1pub"]
    out.append("| %s | %s | %s | %s | %s | %s | %s | %s | %s | %s |" % (r["group"], r["label"], c_dist(r["dataset 200"]), c_med(r["round 1's 17 (recomputed)"]), n(p["dataset"]), c_dist(r["183 new"]),
        c_med(r["OPF 0.37.1 gallery ex."]), c_med(r["OPF 0.37.1 layouts"]), n(p["gal"]), n(p["lay"])))
    out2.append("| %s | %s | %s | %s | %s | %s |" % (r["group"], r["label"], c_med(r["OPF 0.37.1 tech+md"]), n(p["tech"]), c_med(r["OPF 0.37.1 starter"]), n(p["start"])))
    a = r["dataset 200"]; b = r["round 1's 17 (recomputed)"]
    if a and b:
        ma, mb = statistics.median(a), statistics.median(b)
        base = abs(mb) if mb else None
        if base and abs(ma - mb) / base > 0.10 and abs(ma - mb) > 1e-9:
            moved.append((r["group"], r["label"], mb, ma, (ma - mb) / base, statistics.median(r["183 new"]) if r["183 new"] else None))
    for g, k in (("OPF 0.37.1 gallery ex.", "gal"), ("OPF 0.37.1 layouts", "lay")):
        v = r[g]
        if v and p[k] is not None and p[k] != 0 and abs(statistics.median(v) - p[k]) / abs(p[k]) > 0.10:
            shifts.append((r["group"], r["label"], g, p[k], statistics.median(v)))
rec = []
for r in rows:
    p = r["r1pub"]; b = r["round 1's 17 (recomputed)"]
    if b and p["dataset"] is not None and abs(statistics.median(b) - p["dataset"]) > 0.0015 + 0.002 * abs(p["dataset"]):
        rec.append((r["label"], p["dataset"], statistics.median(b)))
json.dump({"table": out, "table2": out2, "moved": moved, "shifts": shifts, "recompute_diff": rec}, open(R + "/out2/metrics/_cmp.json", "w"), indent=1)
open(R + "/out2/metrics/_table.md", "w").write("\n".join(out) + "\n\n" + "\n".join(out2) + "\n")
print(len(moved), len(shifts), len(rec))
import pickle; pickle.dump(rows, open(R + "/out2/metrics/_rows.pkl", "wb"))
