"""Merge metrics/inventory parts; write dataset-metrics.json, tables in three groups, inventory tables."""
import json, glob, os, sys, collections
sys.path.insert(0, "C:/opf-work/decks-study/round1/tools")
import metrics as M
import inventory as I
ROOT = "C:/opf-work/decks-study"
mp = {m["id"]: m["inRound1"] for m in json.load(open(ROOT + "/private/mapping.json"))}
decks = []
for f in sorted(glob.glob(ROOT + "/out2/metrics/part-0?.json")):
    decks += json.load(open(f))["decks"]
decks.sort(key=lambda d: d["deck"])
assert len(decks) == 200, len(decks)
for d in decks:
    d["inRound1"] = mp[d["deck"]]
json.dump({"decks": decks}, open(ROOT + "/out2/metrics/dataset-metrics.json", "w"), separators=(",", ":"))
sets = [("all 200", decks), ("round 1's 17", [d for d in decks if d["inRound1"]]), ("183 new", [d for d in decks if not d["inRound1"]])]
out = []
for title, sec, cols in M.GROUPS:
    out.append("## %s\n" % title)
    for lab, ds in sets:
        tabs = dict(M.md_tables(ds, lab, per_deck=False))
        out.append("### %s (%d decks)\n\n%s\n" % (lab, len(ds), tabs[title]))
open(ROOT + "/out2/metrics/dataset-metrics-tables.md", "w").write("\n".join(out))
# inventory
inv = []
for f in sorted(glob.glob(ROOT + "/out2/inventory/part-0?.json")):
    inv += json.load(open(f))["decks"]
inv.sort(key=lambda d: d["file"])
for d in inv: d["page_sizes_pt"] = [tuple(p) for p in d["page_sizes_pt"]]
rows = [I.summarize(d) for d in inv]
ids = {r["deck"]: mp.get(r["deck"]) for r in rows}
parts = []
for lab, rs in [("all 200", rows), ("round 1's 17", [r for r in rows if ids[r["deck"]]]), ("183 new", [r for r in rows if not ids[r["deck"]]])]:
    allrows = [I.overall_row(rs)]
    parts.append("## %s (%d decks): totals\n" % (lab, len(rs)))
    for title, cols in I.COLS:
        parts.append("### %s\n\n%s\n" % (title, I.table(allrows, cols)))
    fc = collections.Counter()
    sel = {r["deck"] for r in rs}
    for d in inv:
        if d["file"].rsplit(".", 1)[0] in sel:
            for f in d["fonts_pages"]:
                fc[f] += 1
    parts.append("### Font programs (%s; name | type | embedded: decks), top 25\n\n" % lab + "\n".join("- %s: %d" % (k, v) for k, v in sorted(fc.items(), key=lambda x: (-x[1], x[0]))[:25]) + "\n")
parts.append("## Per deck (all 200)\n")
for title, cols in I.COLS:
    parts.append("### %s\n\n%s\n" % (title, I.table(rows, cols)))
open(ROOT + "/out2/metrics/inventory-tables.md", "w").write("\n".join(parts))
print(len(decks), len(rows), sum(ids.values()))
