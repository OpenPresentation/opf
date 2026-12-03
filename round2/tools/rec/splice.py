import sys, pathlib
md = pathlib.Path(sys.argv[1]); new = pathlib.Path(sys.argv[2]).read_text(encoding='utf-8')
s = md.read_text(encoding='utf-8')
a = s.index('## 7. Importer'); b = s.index('---\n\n## 9. Validation')
s = s[:a] + new.rstrip('\n') + '\n\n' + s[b:]
old = "- `native/report2.md` (the PowerPoint analysis of the 80 recreation exports) was not written when this file was; section 8 uses `native/report.md` only.\n"
assert old in s
s = s.replace(old, "- `native/report2.md` arrived after the first draft; sections 7 and 8 use it, the ranking does not change with it (the importer and PowerPoint items are not ranked by lift). Repair prompts, editing in PowerPoint and a line-by-line check of every run 2 slide were not done in either PowerPoint run.\n")
md.write_text(s, encoding='utf-8'); print('ok')
