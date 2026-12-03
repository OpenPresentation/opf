"""Assemble a Markdown report: head file + generated tables, with a paragraph inserted under each '## Group' heading.
Usage: python -I tools/assemble_md.py head.md tables.md paragraphs.json tail.md out.md"""
import json, sys
head, tables, paras, tail, out = sys.argv[1:6]
p = json.load(open(paras)) if paras != "-" else {}
lines = open(tables).read().split("\n")
res = []
for ln in lines:
    res.append(ln)
    if ln.startswith("## ") and ln[3:].strip() in p:
        res.append("")
        res.append(p[ln[3:].strip()])
        res.append("")
t = open(tail).read() if tail != "-" else ""
open(out, "w").write(open(head).read() + "\n" + "\n".join(res) + "\n" + t)
