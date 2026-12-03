# Round 2: review the theme proof and write Report 2, second edition (brief for one design lead)

The owner of OPF asked: "if we can have samples/defaults/examples/docs that are this good. maybe in pptx.gallery, maybe other places. i want our defaults to be this level of quality. we don't want to steal the content just the look & feel standard at this level. prepare a report of existing assets in this department and a plan to upgrade it based on this dataset", and for round 2: "take what we did in round 1 and further extend/test it with these 200 decks; at the end create a whole pile of recommendations and improvements for OPF to implement and organize it".

ROOT = `C:/opf-work/decks-study`.

## Step 1: review the theme proof (design judgment, yours)

`ROOT/proof2/` holds six proposed themes (`studio`, `duet`, `night`, `gazette`, `plain`, `tonal`) and OPF 0.37.1's untouched default, built from records only on one original content set: `overview-<theme>.png`, `compare/<slide>.png` (all seven side by side), `notes.md` (what the builder could and could not say), `metrics.md` (against the plan's targets). Open every overview and every compare sheet. For each theme: does it reach its family's look (`ROOT/out2/patterns/standard.md` section 1, with `verify.md` corrections; open two or three contact sheets `ROOT/px/sheets/<id>.png` of the family to compare), what is the one thing that most holds it back, and is that a record fix (doable now) or a format/engine item (name it from `ROOT/out2/rec/format-engine.md`, for example F4 chips, F1 surface, F3 display titles, F19 heading margins, F5 weights). Is any theme too close to a single dataset deck (it must not be)? Write `ROOT/proof2/review.md` (marks **seen**).

## Step 2: write `ROOT/report2/report-2-defaults-upgrade-2nd.md`

Second edition of `ROOT/round1/report/report-2-defaults-upgrade.md` (read it for structure). Sources: `ROOT/out2/patterns/standard.md`, `verify.md`, `families.json` and the two corrections files; `ROOT/out2/fonts/fonts.md` and `licenses-web.md`; `ROOT/out2/metrics/comparison.md` and `spread.md`; `ROOT/out2/rec/defaults-plan.md` (the plan; this report presents it, not copies it), `ROOT/out2/rec/index.md`; `ROOT/round1/out/assets-inventory.md` (the assets report; 0.37.1 changed no catalog record, so say what is unchanged and what is new on `main` since, from `C:/Users/micha/Source/opf/.claude/worktrees/furniture-headers-footers-eli5-8eb405/packages/gallery/catalog/` and `docs/programs/layout-harvest/burndown.md`, read only); your proof review.

Sections:

1. **The answer**: can OPF's defaults reach this standard, how far they are today (the measured gaps in one table), and what it takes (Phase 0 decisions, the first steps), in under a page.
2. **The standard, second edition**: the ten families (counts after corrections, which have an OPF counterpart), the ten principles as sharpened by the verification, the slide-kind playbook in short, fonts and pairings (licenses as verified).
3. **Existing assets**: what OPF has (themes, schemes, fonts, layouts, examples, starter, gallery), measured against the standard; what changed since round 1.
4. **The theme proof**: the six themes with pictures referenced by path (own renders: `proof2/overview-<theme>.png`), what each proves, what blocked it, the metrics left.
5. **The plan**: Phase 0 decisions as options with short labels and the reason on a line under each (recommendation first), then Phases 1 to 3 in short (step id, what, depends on), then "keeping the standard".
6. **What round 1 got wrong** about defaults (G10 under-filled was wrong for gallery examples, square corners not a defect, etc.).
7. **Limits**.

About 350 to 500 lines. Marks **measured** / **seen** / **inferred**.

## Rules

- Principles only. Never a deck's palette, signature decoration, picture, wording or composition. Never quote slide text; refer to slides by id; never name brands, people, logos or deck file names (`ROOT/private/` is off limits); never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress. The report shows only OPF's own renders.
- Read only under ROOT (except `private/`) and the repository path above; write only `ROOT/proof2/review.md` and `ROOT/report2/report-2-defaults-upgrade-2nd.md`. No Office, no network, no GitHub, no git.
- American English, plain words. Never wait in a loop. Do not spawn subagents.

Final message under 250 words: per theme verdict and its main blocker, the Phase 0 recommendations, anything inconsistent between the source files.
