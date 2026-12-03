# Round 2: the defaults upgrade plan, second edition (brief for one design lead)

Context: a study for the owner of OPF (Open Presentation Format). His words: "i want our defaults to be this level of quality. we don't want to steal the content just the look & feel standard at this level. prepare a report of existing assets in this department and a plan to upgrade it based on this dataset", and now: "take what we did in round 1 and further extend/test it with these 200 decks; at the end create a whole pile of recommendations and improvements for OPF to implement and organize it". Defaults = themes, color and font schemes, layout records and their samples, the starter deck, gallery examples, the docs' example decks, pptx.gallery's presentation of all of them.

ROOT = `C:/opf-work/decks-study`. REPO = `C:/Users/micha/Source/opf/.claude/worktrees/furniture-headers-footers-eli5-8eb405` (current `main`; read only).

## Read

1. Round 1: `ROOT/round1/report/report-2-defaults-upgrade.md`, `ROOT/round1/out/report2/{standard,gaps,plan}.md`, `ROOT/round1/out/assets-inventory.md`, the proof deck notes `ROOT/round1/proof/principles.md`.
2. Round 2: `ROOT/out2/patterns/standard.md` (families, ten principles, slide-kind playbook, fonts, gap list second edition), `ROOT/out2/patterns/verify.md` and the two corrections files (a second reviewer's check against the pictures: apply the corrections), `ROOT/out2/fonts/fonts.md` (font families, bundling, licenses, pairings), `ROOT/out2/metrics/comparison.md` and `spread.md` (dataset against OPF 0.37.1 defaults, measured), `ROOT/out2/agg/final.md` (grades and gap reach).
3. The hand recreations: `ROOT/recreate2/E*/review.md` and `grades.json` (what single change would lift each slide; the defaults-type ones matter here).
4. What OPF has and is already doing: `REPO/packages/gallery/catalog/` (themes, colorSchemes, fontSchemes, layouts), `REPO/docs/default-catalog.md`, `REPO/docs/programs/layout-harvest/{README,burndown}.md` (LH items built and planned), the starter deck and examples (`REPO/examples/`). An LH item already on `main` that does part of a step is cited, not re-proposed.
5. Look at pictures to decide, not only text: `ROOT/px/sheets/<id>.png`, `ROOT/px/half/<id>/s-NN.png`, and OPF's own defaults rendered in `ROOT/opf-defaults-0371/` (PDFs; view them via any PNGs there or the round 1 renders under `ROOT/round1/out/assets-inv/`).

## Produce

`ROOT/out2/rec/defaults-plan.md`, the second edition of round 1's plan, and `ROOT/out2/rec/defaults-plan.json`:

- **Phase 0, decisions for the owner**: round 1's decisions re-stated with what 200 decks changed (keep, change, drop, new), each as options with short labels and the reason on a line under each, your recommendation first.
- **Phases 1 to 3**: numbered steps (DD-01 ...), each with what changes (records by id, new records named), which principle and family it serves, the measured target (from `comparison.md` and `spread.md`: the dataset's median and range, OPF's value today), the evidence slides (by id), dependencies on format/engine items (cite them as round 1's F/E/L ids; a second engineer is writing the format list in parallel, so name the need, not the final id), effort, and how to check it is done (a metric from `ROOT/tools/metrics.py`'s set, a review sheet, a PowerPoint pass).
- **Theme set**: the proposed themes to cover the ten families (one per family or fewer with variants), each with ground and tone rhythm, scheme structure (tinted neutrals, accent and its tints; hues of OPF's own choosing, never a deck's palette), font pairing from bundled permissive faces, surface, icon and picture treatment, title mark. Mark which can be built today from records alone and which need a format or engine item.
- **Gallery and examples**: what pptx.gallery and the docs' examples should show (a showcase deck per theme, slide-kind galleries with two or three treatments), with original content and original or permissively licensed pictures only (name the source policy, not specific images).
- **Keeping the standard**: the checks that keep defaults at the standard (metric gates, review sheets, PowerPoint passes), proposed as CI checks or release steps.

## Rules

- Principles only: never a deck's palette, signature decoration, picture, wording or composition with its proportions; generalize structures seen in many decks. Never quote slide text; refer to slides by id; never name brands, people or logos; never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Fonts: only faces with a verified OFL-1.1, Apache-2.0, MIT or UFL-1.0 license, bundled, never hotlinked.
- Read only under ROOT and REPO; write only `ROOT/out2/rec/defaults-plan.*`. No programs on deck PDFs, no Office, no network, no GitHub, no git.
- American English. Mark statements measured / seen / inferred. Never wait in a loop. Do not spawn subagents.

Final message under 300 words: Phase 0 decisions with your recommendation, the first five steps, the theme set in one line each, what you could not check.
