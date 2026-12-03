# Round 2: the look-and-feel standard of 200 decks, as principles for OPF's defaults (brief for one design reviewer)

Context: the owner of OPF (Open Presentation Format) wants OPF's defaults (themes, color and font schemes, layouts, examples, the starter deck, the gallery on pptx.gallery) to reach the look-and-feel level of a dataset of 200 professionally designed decks. Not their content, not any deck's distinctive design: the principles. Round 1 did this for 17 decks (`C:/opf-work/decks-study/round1/report/report-2-defaults-upgrade.md`, its `out/report2/standard.md`, `gaps.md`, `plan.md`, and the proof deck in `round1/proof/` with `principles.md`). Round 2 has all 200.

ROOT = `C:/opf-work/decks-study`. Read first: round 1's Report 2 and the four files above; the measured comparison `ROOT/out2/metrics/comparison.md` and `spread.md` (dataset vs OPF 0.37.1 defaults, measured); `ROOT/out2/features.md` (PDF drawing features over all slides). Then the reviewers' per-deck notes `ROOT/out2/classify/E*.md` (183 decks: color, type, density, pictures, signature devices, slides most worth studying) and the `pattern` field of every slide row in `ROOT/out2/agg/slides.json`. OPF's current assets: `ROOT/round1/out/assets-inventory.md` and `ROOT/round1/out/assets-inv/` (0.37.0; 0.37.1 changed no catalog record), and the 0.37.1 source `ROOT/opf-src/packages/gallery/catalog/` (themes, colorSchemes, fontSchemes, layouts). Look at slides: `ROOT/px/sheets/<id>.png` (contact sheets), `ROOT/px/half/<id>/s-NN.png`.

## What to produce

`ROOT/out2/patterns/standard.md`, the second edition of round 1's `standard.md`, built on 200 decks:

1. **Families of looks.** Group the 200 decks into a small number of look families (for example "light editorial with one accent", "dark tech with glow", "photo-led", "pastel playful", "bold color blocks"), each with: deck count and example deck ids (by id only), the measured ranges that define it (pull from `spread.md` and the metrics JSON when you can; mark measured vs seen), its type pairing (serif/sans, weights, display sizes), color structure (neutrals, accent count, dark/light rhythm), surfaces (cards, panels, bands, rules), picture treatment, icon style, and the 3 to 5 signature devices that make it look designed. Say which families OPF's current themes already cover and which have no OPF counterpart.
2. **Cross-family principles.** What nearly every good deck does regardless of family (margins, rhythm between dark and light slides, one idea per slide, type scale steps, chart styling, how pictures are placed and masked, how icons are chipped, how a section opener differs from a content slide). Each principle: one sentence, the measurement or slides that show it, and the OPF 0.37 default that already follows or breaks it.
3. **Slide-kind playbook.** For the 12 most frequent slide kinds (`slides.json` `kind`), the two or three common treatments that look best, described as structure (not content), with example slides, and whether OPF 0.37's layout catalog has an equivalent record (name it) or not.
4. **Fonts.** Which font families the dataset uses most (`ROOT/out2/features.md` and `ROOT/out2/inventory/part-*.json` `fonts_pages`; ignore Type 3 entries), which of them or close equivalents OPF bundles under a permissive license (check `ROOT/opf-src/packages/render/` font packs and the font scheme records), and which pairings OPF's font schemes should offer.
5. **The gap list for defaults, second edition.** Round 1's 18 gaps (`round1/out/report2/gaps.md`) re-judged with 200 decks (stronger / same / weaker / wrong, with why), plus new ones. Rank them by how much they would lift OPF's defaults toward the standard.

Also write `ROOT/out2/patterns/families.json` (family -> deck ids, defining measures) and `ROOT/out2/patterns/picks.json`: 40 to 60 slides that best teach each principle or family (deck, slide, what it teaches). The owner sees some of these in a private examples page.

## Rules

- Principles only. Describe structure and look; never quote slide text; never name brands, people or logos; refer to slides as `E042 s-07`. Never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Read only under ROOT; write only under `ROOT/out2/patterns/`. You may run Python (`ROOT/venv/Scripts/python.exe -I`) on the JSON outputs to count, never on the deck PDFs. No Office, no network, no GitHub.
- Mark statements **measured**, **seen** or **inferred**. American English. Never wait in a loop. Do not spawn subagents.

Final message under 300 words: the families with deck counts, the ten principles, the five defaults gaps that matter most, anything not done.
