# Native-app testing

Read this page before you run OPF's exported files in a native application: Keynote, PowerPoint or LibreOffice Impress. It says
what a run is for, how to start one, how to read the result, and where a run sits in a release. The program that builds the
tools is [the native-testing program](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/native-testing/README.md); its decisions D1 to D6, given by the owner on
2026-11-25, are in [decisions.md](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/native-testing/decisions.md). The command's own reference is "One command: pnpm
native" in [scripts/native-acceptance/README.md](../scripts/native-acceptance/README.md).

## What a run is for

OPF's preview does not prove what an application draws. A native run opens every exported `.pptx` of a tier in one application
and answers four questions for every file and slide:

1. **Does it open?** With no repair prompt; the application's own import warnings are recorded word for word.
2. **Does it look right?** The application's picture of each slide against OPF's preview.
3. **Is it native?** What each object became (`native`, `changed`, `picture`, `dropped`), in the 15 kinds of the shared result
   format ([core/result/README.md](../scripts/native-acceptance/core/result/README.md)).
4. **Does it come back?** The application's own PowerPoint copy of the file, imported with OPF.

Editing in the application's user interface is not part of a run.

## Targets

| Application | System | How it is driven | Who runs it | State today |
| --- | --- | --- | --- | --- |
| Keynote (`keynote`) | macOS | AppleScript through Keynote's own scripting dictionary ([apps/keynote/](../scripts/native-acceptance/apps/keynote/README.md)) | An agent session or the owner on the Mac | The driver is in the repository and tested without Keynote. Not run in Keynote yet |
| PowerPoint (`powerpoint`) | Windows | COM, one Windows PowerShell process for the whole run, read-only and without a window ([apps/powerpoint/](../scripts/native-acceptance/apps/powerpoint/README.md)) | The release supervisor session on the owner's Windows computer | The driver is in the repository and tested without PowerPoint (NT-16): on Windows `pnpm native powerpoint` runs it, elsewhere `--from-run` classifies its run directory. First runs in PowerPoint 16.0 on 2026-11-27: the smoke tier (13 files) and the release tier (74 files, 242 s in PowerPoint), every file opened, no window, no dialog, inputs unchanged. The first reviewed baseline is `runs/0.37.0/powerpoint.json` |
| LibreOffice Impress (`impress`) | Linux, in CI | LibreOffice's headless conversion, `scripts/libreoffice/run.mjs` in `nightly.yml` | GitHub's runners | The runner writes the shared format into its artifact ([libreoffice.md](libreoffice.md)); the first real run is the nightly after that change merges. The nightly does not run the classify step, and there is no `known/impress.json` yet |
| PowerPoint for Mac (`powerpoint-mac`) | macOS | A reserved slot, no driver (decision D3) | The owner's: it needs a license and an install (opf#1314) | The command says "no driver yet" |

Native runs are not CI jobs (decision D4): an agent or the owner starts Keynote and PowerPoint runs on their own machines. Only
Impress runs on GitHub's runners.

## The command

```sh
pnpm native <target> [--tier smoke|release|full|candidate] [--decks a,b] [--baseline <opf version>|none] [--out <dir>]
                     [--from-run <dir>] [--warnings-dir <dir>] [--look deck#slide,...] [--release <x.y.z>] [--review <file>]
                     [--write-summary] [--force-summary] [--json]
```

The steps are select, check, build, run, classify and report. `check` runs before the build and before every file; a refusal
opens nothing. The full list of flags is in the command's reference.

| Tier | What it runs today |
| --- | --- |
| `smoke` (the default) | About a dozen decks named in `tiers.smoke` of the qualification manifest, plus the decks that unreleased changelog fragments name in `native:` |
| `release` | Examples named in changelog fragments, every deck and variant of the qualification corpus (`scripts/native-acceptance/qualification/`), plus the gallery-layout and language decks that a known difference needs (`layouts-lots`, `lang-rtl`, `lang-cjk~native-body`), so every known difference that names a place can show again |
| `candidate` | For a release candidate: builds the `release` tier, hashes what each file's slides draw, and opens only the `smoke` tier, the files of the slides that fragments or `--look` name, and the files with a slide whose export changed since the baseline (every file of a deck whose masters, layouts or theme changed). It prints the selection before the run |
| `full` | The corpus, plus every deck of the sources `gallery-layouts` (every gallery layout at three content sizes) and `languages` in every variant. The example decks cannot be built by the runner yet: they are listed as "not run" and the run exits with 2 |

In every tier, the slides that unreleased fragments name and the slides given with `--look` are reported as `new` whatever their
score, so someone looks at each one.

**Output.** `--out` must be a new or empty folder outside the repository. Without it the run goes to
`~/opf-work/native/<target>-<date>-<time>` when `~/opf-work` exists, else to the system's temporary folder. `<out>/build` holds
the exported files and OPF's previews; `<out>/run` the run directory, `classify.json` and a labeled sheet for every new slide
(`<out>/run/sheets/`). All of it is evidence and stays out of `main`.

**Exit codes.** 0: nothing new. 1: something new; look at each item. 2: refused, something not run, or the run could not finish.

```sh
pnpm native keynote --tier candidate --release 0.37.0 --warnings-dir ~/opf-work/warnings-0.37.0
pnpm native keynote --tier release --release 0.37.0 --out ~/opf-work/native/keynote-0.37.0
pnpm native powerpoint --from-run D:/opf-work/native/run --inputs D:/opf-work/native/build --previews D:/opf-work/native/build/preview
```

The baseline is, by default, the newest version under `scripts/native-acceptance/runs/` that has the target, below the
`--release` version when one is given. A run is never its own baseline.

**A release candidate** is built from a workspace that still carries the previous release's version
(`packages/cli/package.json`). `--release <x.y.z>` names the version the candidate will be released as. The report then names
both, for example "OPF workspace 0.36.0 at <commit>, release candidate 0.37.0": the workspace version is the previous release's,
and the commit identifies the candidate. `run.json` and every `result.json` keep the workspace's version and commit; only the
summary carries the release.

**Changed slides.** A summary keeps, per file, a deck hash and one hash per slide of what the export draws
(`scripts/native-acceptance/core/select/slide-parts.mjs`): the slide part and every part it reaches (charts with their
workbooks, diagrams, pictures, media, notes, tags), and for the deck the masters, the layouts slides use, the theme and the
presentation properties. Part names, relationship ids and `docProps` do not count, so inserting a slide changes no other
slide's hash. `--tier candidate` compares these with the baseline's; a baseline without them (0.36.0) selects the `smoke` tier
and the named files only, and says so. In every run, a slide whose hash changed gets `changed: true` in `classify.json` (and on
its sheet when it is new), and the report counts the slides whose export changed since the baseline.

## Before a Keynote run

- The checkout is the commit you mean to test, installed and built (`pnpm install --frozen-lockfile`, `pnpm build:packages`).
- Keynote runs, with no document open. The owner or the agent on the Mac starts it before the run (the owner allowed the agent
  to on 2026-12-28); an agent quits Keynote only when it started it. The run itself never starts, activates or quits Keynote.
- The screen stays unlocked for the whole run.
- No other Keynote document is open; `check` refuses when one is.
- Keynote has room for the run. Keynote keeps two file descriptors open for every document it imports (on its remote-assets
  cache) and never closes them while it runs; on 2026-11-27 a Keynote started two days before stopped importing after about
  890 documents. `check` reads the count with `lsof` (no Apple event) and refuses when the planned files would take it past
  1,500 descriptors, with a warning past 1,000. Whoever started Keynote quits and reopens it before a release tier that
  follows a long Keynote session.
- If Keynote refuses an import anyway, the run stops at that file (exit 2): Keynote may show one alert ("<file>.pptx can't be
  imported"), which only the owner dismisses; the run never dismisses alerts. The same after a permission or write error on
  `render` or `resave`: the document is closed and no further file is sent.
- One job at a time on the machine, and only the session that runs the command sends Keynote events. Before you start, read the
  tracking issue of any round that may be running (for 0.36.0, opf#1466).
- The run never saves and closes only the documents it opened.
- macOS permission prompts are the owner's to answer. An agent never approves one.
- Keynote shows its import warnings only while it is in front. An agent with computer use reads the Warnings window of each file
  and puts the text in `<dir>/<fileId>.txt`, passed with `--warnings-dir <dir>`; the run reads it when it opens that file. Without
  it, the warnings are recorded as `not-read`.

## Reading the result

Each slide gets one class:

| Class | Meaning |
| --- | --- |
| `same` | The picture matches OPF's preview (score at or below the threshold). |
| `known-present` | A known record names the slide, or the baseline reviewed it and the score has not moved beyond the tolerance. |
| `known-gone` | A known record names the slide, but the slide now matches the preview: the difference is gone. |
| `new` | Look here. Nobody has reviewed this difference, the score moved since the baseline, or a change names the slide. |
| `not-compared` | There is no picture pair (a hidden slide, or the render did not run). |

The file-level findings follow the same idea: an `open` that was not `done`, an import-warning line no record explains, a failed
import of the application's copy, and object outcome counts that differ from the baseline.
A new import warning becomes known only through a known-differences record (`known/<app>.json`), never through a baseline: a
summary carries for each file only the warning lines already classified as known (`reviewedWarnings`), so committing a run
as the next baseline leaves its new warnings new. A visible slide that is `not-compared` blocks the run (exit 2, no
summary); only a hidden slide may stay without a comparison.

`new` means "look here". It never means that every other slide is unchanged. The classify step
([core/classify/README.md](../scripts/native-acceptance/core/classify/README.md), "What the rule cannot see") does not see:

- small shifts inside text that already differs (a one-space shift of wrapped lines under Keynote's Helvetica substitution);
- scores that move within the tolerance;
- anything on a slide no picture shows: a hidden slide, alt text, tags, names.

This is why a change that alters the exported file names its slide in its changelog fragment (`native: [deck#slide]`,
[changes/README.md](../changes/README.md)): the initial classification always flags the named slides as `new`. Review each one in every run.

## What to do with a new item

Open its sheet and decide whose difference it is:

1. **Nothing visible**, or an intended change that the preview shows too: nothing to record. The next baseline carries the slide as
   reviewed.
2. **The application's limit** (the file is valid and the application reads it differently): add a record to
   `scripts/native-acceptance/known/<target>.json`, or add the slide to an existing record's `where`. A record has an `id`, the
   places (`where`: deck, variant, slide), what a user `sees`, `whose: application`, the `workaround` and `workaroundTried`, the
   `issue` if there is one, and `firstSeen` and `lastSeen`. Set `skill: true` only when an author can act on it; then run
   `pnpm build:native-known`, which regenerates the Keynote table in `skills/opf-export/references/keynote.md`.
3. **OPF's defect** (its file, its importer reading the application's copy, or its preview when the preview is wrong and the
   exported file is right): open an issue, add a record with `whose: opf-file`, `opf-importer` or `preview` and that issue,
   and fix it. A failed import is recorded with `importError`, the
   importer's error code.
4. **A difference that is gone** (`known-gone`, or a `new` slide whose score went down): retire the record (`status: retired`) or
   narrow its `where`.

### Record a review for one run

Keep the original run and its build directory together. First check that the requested tier finished on the intended
commit. If it exited with 2, fix the cause and repeat the tier in a new directory. A partial run cannot qualify.
Use the same candidate commit when replaying. The execution receipt records the baseline file's digest and the original
named slides, including any `--look` selections. Replay retains those and can add more. If the original run used a
nondefault `--baseline`, repeat that option. Keep the original exported files, application pictures and compared previews.
Release qualification checks that every file's input and slide inventory match its export, even when nothing looks new.
Only a complete, unfiltered candidate or release run can write a release-named summary for Keynote or PowerPoint.
The separate Keynote Warnings window review still applies. An unexplained Keynote warning needs a known-differences
record before it can be accepted.

For an exit of 1, list the items with their review keys. Use a different review file for each tier. For example,
in a shell where `out` names the candidate output directory, run

```sh
pnpm --silent native keynote --from-run "$out/run" --release 0.38.0 --json > "$out/findings.json"
```

Read each entry in `review.items` alongside its sheet or file evidence. Compare the preview and application pictures at
the same scale. Keep decisions in `$out/review.json` outside the repository. Copy the exact key from the report and
explain what you checked in at least five words and 24 characters. A decision for an intended change looks like this.

```json
{
  "decisions": [
    {
      "key": "<key from review.items>",
      "disposition": "no-defect",
      "rationale": "The subtitle moved below the rule in both pictures. Both lines are visible."
    }
  ]
}
```

Use `application-limit` or `earlier-defect` with the matching open known record's ID in `record` for a documented
difference. Check the issue and first release for any earlier OPF defect. A new OPF defect goes to the release
supervisor. Follow the release gate below.

```sh
pnpm native keynote --from-run "$out/run" --release 0.38.0 --review "$out/review.json"
```

Use `powerpoint` for PowerPoint. The original findings stay in `classify.json`. Read the replay report for outstanding
items and the exit code. Retain the review file with the evidence and pass it again when writing the summary.

## The release gate

Decision D1: a Keynote run gates OPF's defects only. A release supervisor applies these rules:

1. A release candidate is the commit of `main` that the Release workflow's dry run tested. Before the real run, Keynote runs the
   `candidate` tier on it, then the `release` tier, both with `--release <the version being released>`.
2. Each run must finish. Exit 2 is not a pass: fix the cause and run again.
3. Every `new` item of both runs is reviewed and settled as above, until the run classified again exits with 0.
4. A reviewed difference that is OPF's defect (`whose: opf-file`, `opf-importer` or `preview`) and first seen in this candidate
   blocks the release until it is fixed on `main` and a new candidate passes, or the owner accepts it in writing on the release's
   tracking issue.
5. A limit of the application (`whose: application`) is recorded and does not block.
6. An OPF defect first seen in an earlier release and still open does not block by itself. The release supervisor lists it under
   known differences on the release's tracking issue.

PowerPoint on Windows has a driver that writes the shared format (`pnpm native powerpoint`). The release supervisor ran the smoke
tier (13 files) and the release tier (74 files) with it in PowerPoint on 2026-11-27, and every slide of the release run was
reviewed. Its records are in `known/powerpoint.json` (among them `kn-pp-text-offset`, the ambient record for the text that sat a
few pixels higher in PowerPoint than in the preview until 0.41.0, opf#1556), and its summary is PowerPoint's first baseline,
`runs/0.37.0/powerpoint.json`. PowerPoint keeps its existing rule: "A change that moves what the export writes (layout rules,
chart geometry, text boxes) is opened in PowerPoint and compared with the preview before the owner is asked to approve it and
before it merges" ([working-rules.md of 2026-11-24](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/handoff/2026-11-24/working-rules.md), "PowerPoint before merge"). Whether a
PowerPoint run joins the release gate above is not decided: that is the owner's decision. Impress does not gate: its nightly leg is report-only, and `release.yml` turns it off in the release gate, until the
classify step runs on it and it has a known-difference file.

PowerPoint's slide pictures come from `SaveCopyAs` with ppSaveAsPNG, resampled to the run's size, not from `Slide.Export` (NT-33).
`Slide.Export` ignores the fonts embedded in the file: it draws a fallback face laid out with the embedded face's metrics, so a
deck that embeds its fonts looked wrong in the picture although PowerPoint's window and PDF export drew it right (PowerPoint 16.0
build 20625, 2026-12-06). Runs before NT-33 drew their pictures with `Slide.Export`; that matters only for decks with embedded
fonts. It also drops every table style that is not one of PowerPoint's own, so an exported table with a `style` comes out as a black
grid, while the window, the PDF and a saved or copied picture draw it right (same build, 2026-12-28). Details: [apps/powerpoint/README.md](../scripts/native-acceptance/apps/powerpoint/README.md#pictures).

## After the release

- The summary of a release is `scripts/native-acceptance/runs/<version>/<target>.json` (decision D5). It is written from the
  reviewed candidate run, without opening Keynote again:
  `pnpm native keynote --from-run <out>/run --release <version> --write-summary`. Its `opf` is the release's version with the
  candidate's commit. With `--release` the run must exit 0. The command never replaces an existing summary unless
  `--force-summary` is given; without it the command says which file it would have replaced and exits with 2.
  Run it in a checkout of the candidate commit, the one that made the run; at any other commit it stops with exit 2.
- Commit the summary in a small pull request after the release, together with the updated known records: set `lastSeen` (the application's version and the release) on
  every record the run reported, and retire the records that are gone. No tool updates `lastSeen`; it is edited by hand.
- Pictures, sheets, saved decks and logs go to an evidence branch (`codex/evidence-<slug>`), are attached to the issue, or stay
  on the machine. They never go into `main` (`pnpm check:evidence-size`).

## Coverage and budgets

The corpus stays small only if every file earns its place. `pnpm report:native-coverage [--tier release] [--out <file.md>]
[--json]` computes, from the repository alone, the units each corpus file shows: the schema locations its decks use (keys, enum
values, `oneOf`/`anyOf` branches, default layouts, chart types), the manifest features it carries, the scripts of its text, its
export variant, and the known differences whose `where` names its slides. It prints the units each tier covers against the
totals, the units on exactly one slide, the decks with no unit of their own, the schema locations no deck shows, and each tier's
files, slides and modeled minutes. The report is not committed.

`pnpm check:native-coverage` fails on any of four rules:

1. **Known places.** Every record of `known/<application>.json` with places has one that the release tier runs (the deck and
   variant are in the manifest, the slide is within the deck). Records whose deck is still being moved into the corpus are
   listed with the item that moves it in `core/coverage/pending-known-places.json`; a listed record that no longer needs it fails.
2. **Schema.** Every schema location is on a corpus slide, or `scripts/format-coverage-allowlist.json` gives a reason.
3. **Earned place.** Every corpus deck shows a schema location, script or variant no other deck shows, or a known record or a
   feature names it. The exceptions are in `core/coverage/dominated-decks.json`, each with a reason.
4. **Time budget.** Modeled seconds = 4.15 x files + 0.86 x slides (fitted on 584 Keynote opens); the model and the budgets per
   application and tier (smoke 6.5, release 25, full 90 minutes) are in `core/coverage/budgets.json`.

To add a deck, give it something no corpus deck shows, or a feature with `targets`. To add a schema key or value, put it on a
slide of a `coverage-*` deck. When a tier goes over its budget, move decks to a later tier or merge decks that show the same
units before raising the budget.

## Who does what

| Who | Does |
| --- | --- |
| The owner | Answers macOS permission prompts, keeps the screen unlocked, accepts an OPF defect in writing when it should not block, and provides the license and install for PowerPoint for Mac |
| An agent on the Mac | Checks out and builds the candidate, starts Keynote when it is not running, reads Keynote's Warnings window, runs `pnpm native keynote`, reviews every new item, writes the known records and issues, reports the result on the release's tracking issue, and after the release writes and commits the Keynote summary |
| The release supervisor on Windows | Runs the PowerPoint pass on the owner's Windows computer and applies the gate before the real run |
| CI | Runs the Impress leg in `nightly.yml` and the tests of the pure parts (`pnpm check:native`) without any application |
