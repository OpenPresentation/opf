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
- **Surface:** one card per group, and a lone block hugs; a variant's background becomes the fill; the accent bar is filed for 0.39 ([opf#1782](https://github.com/OpenPresentation/opf/issues/1782)). Question 4 (card-deck rows) is still open.
- **Drafts in 0.38.0:** [#1739](https://github.com/OpenPresentation/opf/pull/1739), [#1710](https://github.com/OpenPresentation/opf/pull/1710), [#1756](https://github.com/OpenPresentation/opf/pull/1756), [#1749](https://github.com/OpenPresentation/opf/pull/1749) and [#1754](https://github.com/OpenPresentation/opf/pull/1754) (security review before the candidate); [#1748](https://github.com/OpenPresentation/opf/pull/1748) only if green at the candidate.
- **Lone body:** under the heading is right; a split at the bottom is fine.
- **Pictures:** `@openpresentation/photos` is not in 0.38.0 ([opf#1675](https://github.com/OpenPresentation/opf/pull/1675) is parked); the owner prefers pointers in the gallery over a package. PowerPoint's own body box stays behind its switch in 0.38.0. The rule for siblings that write the same middle ([opf#1769](https://github.com/OpenPresentation/opf/issues/1769)) comes after 0.38.
- **Release go:** no separate final go; the release goes out when every gate passes on one commit.

Delegated and operator calls (the owner's delegation of 2026-12-16, "make a call"; vetoable, not his personal sign-off): the six title-key recommendations of [opf#1690](https://github.com/OpenPresentation/opf/pull/1690) as merged, the FR-20 colors-as-written pick, the FR-17 `align` store-and-reseal call, strict color-scheme records ([opf#1771](https://github.com/OpenPresentation/opf/pull/1771), option b), and keeping DD-07b in 0.38.0.

## Merge order

One PR at a time: ready, `verify` green, `behind_by` 0, a PowerPoint pass for a drawing change, the sealed re-record right before a merge that changes gallery layout records, and the Fable schema review shown for every schema PR. The positive/negative rename goes first (from main after #1727, #1755 and #1728); the draft #1739 rebases onto it. Framework cleanup A depends on the title-rule PR, the title `type` rename and the positive/negative rename, and cleanup B follows A. The sized-block PR follows the title-rule PR, and the lone-body PR is stacked on it; `lineHeight` lands before the release. The tracker lists the PRs and their state.

## Open with the owner

- Surface question 4 (card-deck rows) and the other still-unanswered round-3 items.
- Photos: the owner wants pointers in the gallery; the shape of that is not decided.
- The sealed #1710 chart-font reseal waits for his word on the worker change it needs.

## Open for the candidate

Nightly green on main, the release dry run on the candidate SHA, the Keynote candidate and release tiers, the seven-package registry check, and the bump PRs on the three sites (a minor bump, so each is merged by hand: Native Preview green, `behind_by` 0). After publishing: the Keynote summary PR and the slow-checks run of #1266.

## Docs

The program burndowns and `docs/migrations/0.38.md` are reconciled with main in [opf#1770](https://github.com/OpenPresentation/opf/pull/1770). A renamed key gets its migration line in the PR that renames it, not before it merges.
