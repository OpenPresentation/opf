---
type: fixed
packages: [opf, cli]
---

**`opf fix` and `opf embed` no longer redraw a deck when they update an embedded layout from OPF 0.35 to 0.37.** Such a copy failed validation only because 0.38 renamed its title keys, yet it was replaced with today's gallery record, which could turn a light opener into a dark one. The copy now keeps its own values, written in the new keys (the fix `move-title-keys`). A copy from before 0.35 is still replaced (#1706).
