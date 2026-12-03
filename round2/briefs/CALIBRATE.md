# Round 2: one grading rule across all recreated slides (brief for one design reviewer)

Ten reviewers graded 99 hand-recreated slides (`C:/opf-work/decks-study/recreate2/E*/grades.json`, `review.md`; brief `round2/briefs/GRADE.md`). They applied two points differently:

1. **Workarounds that give up the format's own construct.** Some covers reach their look only by setting the title as a text block or overlay text instead of the slide title (the slide title is drawn at about half the asked size). One reviewer graded those on the picture (E139 s-01 exact, E027 s-01 and E147 s-01 close-minor); another graded the same workaround close-drawn (E121 s-01, E179 s-15 for a quote set as overlay text).
2. **Core element as free shapes.** One reviewer graded a slide close-drawn because its three large icons are pasted overlay paths though the picture is close (E083 s-02); another kept a slide whose glyphs are free paths over a native table at close-visible (E197 s-06).

Round 1's rule (`round1/out/report1/shares.md`, top section): **close-drawn** when the look is reached only by free shapes at hand-set coordinates or the core element is drawn, so the slide is no longer a construct the format understands. Apply it as one rule:

- A slide whose **core element** (the chart, diagram, arrangement, the title of a cover or section, the quote of a quote slide, the metric of a metric slide) is overlays, free paths or text boxes at hand-set positions: **close-drawn**, whatever the picture.
- A slide where only **secondary** parts are drawn (a decoration, a badge, a rule, glyphs inside an otherwise native table or list): grade the picture, and say the drawn part in `reviewNote`.
- A title moved from the slide title to a text block inside a native layout: the title is the core of a cover, section or statement slide, so those are **close-drawn**; on a content slide it is secondary.

Do: read every `grades.json` (99 objects) and `review.md`, open the compare picture of every slide where the rule could change the grade (at least every slide named above and every slide whose `differences` or `notes.md` mention overlays, drawn, text block title, or free paths), and write `C:/opf-work/decks-study/recreate2/calibration.json`: `[{deck, slide, from, to, why}]` for each change only, plus `calibration.md` with the counts before and after and every change in one line. Also add a field `routeGrade` for slides where a reviewer stated what the intended (format-native) route would be graded: `[{deck, slide, routeGrade}]` in the same JSON under a second key. Write the JSON as `{"changes": [...], "routeGrades": [...]}`. Do not edit the reviewers' files.

Rules: read only under `C:/opf-work/decks-study/`; write only the two files named. No programs on deck files, no Office, no network. Never quote slide text; refer to slides as `E042 s-07`; never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress. American English. Never wait in a loop. Do not spawn subagents.

Final message under 150 words: counts before and after, changes, anything you could not decide.
