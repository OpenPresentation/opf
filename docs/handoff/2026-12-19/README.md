# Handoff of 2026-12-19: the 0.38.0 release in progress

Written for whoever resumes the 0.38.0 release. The live state is the tracking issue [opf#1672](https://github.com/OpenPresentation/opf/issues/1672); this page records the decisions and the order so they survive the issue's edits. It follows the [handoff of 2026-11-25](../2026-11-25/README.md); the working rules of [2026-11-24](../2026-11-24/working-rules.md) still hold. The owner's decisions pages are Claude artifacts, "OPF 0.38 decisions" (round 2) and "OPF 0.38 decisions, round 3"; the release tracker is the artifact "OPF Release Tracker".

## Who does what

- **Release operator:** one coordinating Claude session owns the 0.38.0 release (tracker opf#1672). Nothing is dispatched (dry run or real) until every gate on the tracker's candidate checklist holds on one commit.
- Two report sessions do the work: Report 1 is the only PowerPoint driver; Report 2 does the chart, card, color and theme items. A Fable review of the final head is shown to the owner before any PR that changes `spec/schemas/` merges.
- Release steps are in [docs/release-process.md](../../release-process.md); the Keynote candidate and release tiers run on the Mac on the same SHA.

## Decisions, and who gave them

Round 2 (the owner, 2026-12-18 and 2026-12-19, on the decisions page). Where an answer differs from something already merged on a delegated call, his answer wins.

- Restore the themes `minimal`, `classic` and `bold` next to `studio`, `night` and `gazette` (DD-07b, [opf#1785](https://github.com/OpenPresentation/opf/pull/1785)).
- A line's thickness is called `width` everywhere (the title rule included).
- The card style is a theme-level setting, `design.card` ([opf#1762](https://github.com/OpenPresentation/opf/pull/1762)); cards in a row line up from the top by default, and `tracks: "none"` turns shared lines off.
- Key framework: the written standard is adopted and every schema change is reviewed against it. The group A keys (new in 0.38) are fixed before 0.38.0, with icons as one object (`icon: { name, color, size, chip }`); the group B keys that 0.37.1 shipped also change in 0.38.0, each with an `opf fix` rewrite and no aliases. A title rule's gap is in pixels.
- Named colors for good and bad news are `positive` and `negative` ([opf#1790](https://github.com/OpenPresentation/opf/pull/1790)).
- Charts: a written chart color is drawn as written with a warning; the contrast message is an info finding; charts on gradient and picture cards are tested first.
- Size: a sized block lines up with its text and claims only its width ([opf#1774](https://github.com/OpenPresentation/opf/pull/1774)).
- Typography: `design.title`, `design.subtitle`, `design.opener.*` and `design.tag` keep their shape; the footer and header get the same text-style fields; small capitals stay as built; the preview draws a black Arial title as Arial Black or an open stand-in with a warning; a cover's subtitle goes into PowerPoint's own subtitle placeholder; the PowerPoint body box carries the new type settings behind its switch.
- A lone short body under a layout that says where the body sits: a written anchor always wins ([opf#1775](https://github.com/OpenPresentation/opf/pull/1775)).

Round 3 (the owner, 2026-12-19, first-hand on the decisions page; every answer so far took the recommendation):

- **Merging:** the hold covered only the card test. Reviewed, green PRs merge one at a time in the operator's order.
- **Sealed test PowerPoints:** a standing yes for every sealed test file that an intended, reviewed change moves (only the intended lines differ; script-logic changes and observations that do not reproduce still go to him). [opf#1773](https://github.com/OpenPresentation/opf/pull/1773) writes it into the runbook and merges.
- **Title slide:** the layout record carries a `type` (`title`, `section`, `titleOnly`, `content`).
- **Placement:** keep the keys; teach block, group, "its space" and on-or-in; all four fixes ship in 0.38.0.
- **Chart on a card:** the whole fix ships in 0.38.0; a translucent band behind charts follows as a before/after set after 0.38.0.
- **Line height:** `lineSpacing` becomes `lineHeight` before 0.38.0.
- **Surface:** one card per group, and a lone block hugs; a variant's background becomes the fill; the accent bar is filed for 0.39 ([opf#1782](https://github.com/OpenPresentation/opf/issues/1782)). Row alignment, one card per side-by-side block and the small label for a short first line were answered on 19 December ("Go with your recommendations") and are built in #1802 and #1803.
- **Drafts in 0.38.0:** [#1739](https://github.com/OpenPresentation/opf/pull/1739), [#1710](https://github.com/OpenPresentation/opf/pull/1710), [#1756](https://github.com/OpenPresentation/opf/pull/1756), [#1749](https://github.com/OpenPresentation/opf/pull/1749) and [#1754](https://github.com/OpenPresentation/opf/pull/1754) (security review before the candidate); [#1748](https://github.com/OpenPresentation/opf/pull/1748) only if green at the candidate.
- **Lone body:** under the heading is right; a split at the bottom is fine.
- **Pictures:** `@openpresentation/photos` is not in 0.38.0 ([opf#1675](https://github.com/OpenPresentation/opf/pull/1675) is parked); the owner prefers pointers in the gallery over a package. PowerPoint's own body box stays behind its switch in 0.38.0. The rule for siblings that write the same middle ([opf#1769](https://github.com/OpenPresentation/opf/issues/1769)) comes after 0.38.
- **Release go:** no separate final go; the release goes out when every gate passes on one commit.

Delegated and operator calls (the owner's delegation of 2026-12-16, "make a call"; vetoable, not his personal sign-off): the six title-key recommendations of [opf#1690](https://github.com/OpenPresentation/opf/pull/1690) as merged, the FR-20 colors-as-written pick, the FR-17 `align` store-and-reseal call, strict color-scheme records ([opf#1771](https://github.com/OpenPresentation/opf/pull/1771), option b), and keeping DD-07b in 0.38.0.

## State now

The three 0.38.0 coding batches are on main: batch 1 ([opf#1800](https://github.com/OpenPresentation/opf/pull/1800)), batch 3 ([opf#1803](https://github.com/OpenPresentation/opf/pull/1803)) and batch 2 ([opf#1802](https://github.com/OpenPresentation/opf/pull/1802), which also restores `minimal`, `classic` and `bold`, the card fixes and the surface rules of the owner's 19 December answers). The docs (the migration note, the program pages, this handoff and the AGENTS pointer) are reconciled with main in [opf#1770](https://github.com/OpenPresentation/opf/pull/1770). A renamed key gets its migration line in the PR that renames it.

## Before the release

One PR at a time while anything else merges: ready, `verify` green, `behind_by` 0, a PowerPoint pass for a drawing change, the sealed re-record right before a merge that changes gallery layout records, and the Fable schema review shown for every schema PR. Before the release, all on one commit:

- Nightly run 50546454670 green on main.
- The release dry run on the candidate SHA (`release.yml`, `dry-run` true), then the same version for real.
- The Keynote candidate tier on the Mac, on the same SHA.
- After publishing: the seven npm packages and the GitHub release assets verified, and the three site bump PRs (a minor bump, so each is merged by hand: Native Preview green, `behind_by` 0). Then the Keynote summary PR and the slow-checks run of #1266.

## Open with the owner

- Surface question 4 was answered on 19 December (row alignment, built in #1803); the remaining unanswered round-3 items ("smaller" questions 2 to 4) have no call.
- Photos: the owner wants pointers in the gallery; the shape of that is not decided.
- The sealed #1710 chart-font reseal waits for his word on the worker change it needs.

## 0.38.1 follow-ups

[opf#1801](https://github.com/OpenPresentation/opf/issues/1801) (header and footer `"none"` on layout records and themes), [opf#1780](https://github.com/OpenPresentation/opf/issues/1780), [opf#1781](https://github.com/OpenPresentation/opf/issues/1781), [opf#1782](https://github.com/OpenPresentation/opf/issues/1782) (the accent bar, filed for 0.39 by the owner's answer) and [opf#1783](https://github.com/OpenPresentation/opf/issues/1783); the rule for siblings that write the same middle ([opf#1769](https://github.com/OpenPresentation/opf/issues/1769)).
