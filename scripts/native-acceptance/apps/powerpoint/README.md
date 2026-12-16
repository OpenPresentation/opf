# The PowerPoint driver

The native-testing driver for PowerPoint on Windows (NT-16). It opens OPF-exported `.pptx` files in PowerPoint over COM and records what PowerPoint made of each in the shared result format (`../../core/result/README.md`): PowerPoint's picture of every slide, its object list, its own PowerPoint copy, one copy per edit case, the verb statuses and timings. It is built from the release supervisor's pass scripts and the format agreement of opf#1468 (comment of 2026-11-25).

| File | What it is |
| --- | --- |
| `driver.mjs` | `check` and `runFiles`: the Node side (plan, lock, hashes, `result.json`, `run.json`) |
| `powerpoint.ps1` | the PowerPoint side: one Windows PowerShell 5.1 process for the whole run; the verbs `open`, `resave`, `render`, `probe`, `close` and the edit cases |
| `powerpoint-fake.ps1` | the fake COM layer `powerpoint.ps1 -SelfTest` uses (tests only) |
| `normalize.mjs` | what the script writes (`powerpoint-raw.json`) to `result.json`: the shared kind of every PowerPoint shape |
| `machine.mjs` | the facts `check` needs (tasklist.exe, reg.exe), the process runner and the run directory's lock |
| `run.mjs` | the driver's own command |

## What it does

- `check` refuses when `POWERPNT.EXE` or `EXCEL.EXE` is running (that instance is the owner's), when PowerPoint is not installed, on another system, or when a live driver holds the run directory's lock. It reads PowerPoint's version and build from the registry (`VersionToReport`) and starts neither PowerShell nor Office.
- `runFiles` takes `<run>/powerpoint.lock`, takes the SHA-256 of every input, writes `<run>/powerpoint-plan.json` and starts `powershell.exe -NoProfile -NonInteractive -File powerpoint.ps1 -Plan <plan>` once. The script checks the process list again, creates one `PowerPoint.Application` on a worker thread (STA) and, per file: `Presentations.Open(path, ReadOnly msoTrue, Untitled msoFalse, WithWindow msoFalse)`; `SaveCopyAs` to `resaved.pptx` (first, before any probe reads the open file); the pictures of every slide in one `SaveCopyAs(<folder>, ppSaveAsPNG)`, each resampled (System.Drawing, high-quality bicubic) to 1920 pixels wide at the slide's aspect (1920 x 1080 for 16:9) as `slides/slide-NNN.png`, and PowerPoint's folder removed (see "Pictures" below); the probe of every slide; `Close` with `Saved` set. Then the edit cases, each on a fresh read-only open of the same file: retype a table cell, refill a table cell, change a web link's address, add a table row, delete a table row, add a paragraph to a text box, move a shape; one `SaveCopyAs` to `edits/<id>.pptx` each. A case that does not apply to the file (no table) is `not-run` with `not applicable: <why>`. At the end it quits PowerPoint only when `Presentations.Count` is 0.
- The end of a clean run, on the worker thread: no global keeps a COM object, `Quit()` (only when `Presentations.Count` is 0), `FinalReleaseComObject` of the application, then `[GC]::Collect()` and `WaitForPendingFinalizers()` twice. Then the worker runspace is closed and the script ends normally. It waits at most 15 seconds in all (`TIMEOUTS.exit`, `Process.WaitForExit`) for the `POWERPNT.EXE` it started (the id that is new after it created the application) to end on its own, and records `finish.exited`, `finish.exitSeconds` and, when it has not ended, `finish.left` and `powerpointMayBeLeft: true` in `powerpoint-run.json`. Node prints it as the run's summary line and keeps it in every `result.json` under `details.powerpoint` (the format's `run.json` has no `details`). A PowerPoint still running after Quit is a note, not a failed verb. The first contact (2026-11-27) found a PowerPoint that stayed alive after the earlier release path (one `ReleaseComObject`, then `Environment.Exit`); `Environment.Exit` is now used only after a call that did not answer, where the worker thread may still wait inside PowerPoint.
- That end runs on every path but a call PowerPoint did not answer (opf#1557 review): after a clean run, after `EXCEL.EXE` appeared (exit 4), and after an exception of the script itself (exit 5, `error` in `powerpoint-run.json`, the file it happened in written as far as it got). `Ppt-Finish` first closes a presentation the run still holds; a `Quit()` that throws is recorded in `finish.problems` and release and collect still run. A file that opens but cannot be read is closed before its `open` fails. When no new `POWERPNT.EXE` id was seen, the exit is not checked and `finish.exited` is null. Each file's `started` and `finished` are its own.
- `change-link` edits the first hyperlink with a web address in `Slide.Hyperlinks`, which lists the links on shapes and on text. The probe also reads that list into the slide's `details.hyperlinks`.
- Every PowerPoint call has a time limit (`TIMEOUTS` in `driver.mjs`). A call that does not return in time is `timeout`, the rest of the file and every file after it are `not-run`, and the script exits without ending PowerPoint; the result says that a `POWERPNT.EXE` process may be left for the supervisor to look at.
- The probe reports the kinds of the shared format: placeholders (title, body, footer with its role), text and lists, tables (`rows`, `columns`, and in `details.cells` every cell's text, fill and text color), charts, connectors (both ends in `details.line`), groups (members' frames in slide coordinates, as PowerPoint reports them and the format means), pictures, live SmartArt as `diagram` (`details.layout`, `layoutId`, `nodes`), media, and notes. It writes no `link` objects: the round-trip step makes them, named and with an outcome, from PowerPoint's own copy (link objects from the probe could only repeat those unpaired, as the first smoke and release runs showed). The links PowerPoint reports are kept as facts: an object's `details.links` (on the shape, in its text, in a cell; `target` a URL or `slide:<index>`) and the slide's `details.hyperlinks`. `details` also holds a text frame's autosize, word wrap and bound height, the placeholder type and the shape id. Fonts (the result's `details.fonts` and an object's `fonts`) keep each real name once; an empty name and theme references such as `+mn-lt` (from SmartArt data parts) go to `details.fontsOmitted`. A chart is read only through the chart object's own properties (type, title, legend, series names, plot area).
- `result.json` records `unchangedAfterRun` from Node's hashes before and after the run, checked against the script's own `Get-FileHash` before the open and after the last close; the close of each file is in `details.close` (the format has no close verb).
- `open: done` means "opened without an error": PowerPoint shows no repair prompt in this mode, so it does not establish that none would appear. Import warnings are `not-read`.

First real timings (the supervisor's first contact, 2026-11-27, PowerPoint 16.0 build 20625): one 11-slide file (`full-feature-tour`, a hidden slide included) with six edit copies took about 12 seconds in all; start 0.79 s, open 0.51 s, close 0.02 s. Those runs drew the pictures with `Slide.Export`.

## Pictures

`Slide.Export(path, 'PNG', w, h)` ignores the fonts embedded in the file: in PowerPoint 16.0 build 20625 (2026-12-06) it drew a fallback face laid out with the embedded face's metrics, while the PowerPoint window, PDF export and `SaveCopyAs` with ppSaveAsPNG (18) drew the embedded face. So the render verb (NT-33) makes one `SaveCopyAs(<file dir>\saved-pictures, 18)` per file on the same read-only, windowless open; PowerPoint writes `Slide1.PNG`, `Slide2.PNG`, ... (the word is localized; the number is the slide's index) at a size that follows the screen's DPI (2933 x 1650 on the supervisor's computer). The script resamples each to the size it asks for, records `render.method` and `render.savedPixelSize` in `powerpoint-raw.json` (`details.render` in `result.json`) and removes the folder. Unless PowerPoint wrote exactly one picture for each slide, which picture shows which slide is not known and the render fails with every picture null; a picture that cannot be resampled fails that slide only. The call's time limit is `TIMEOUTS.slide` times the slide count. No registry value is read or changed.

## What it never does

- It never starts PowerPoint while one runs, never stops a process (no `Stop-Process`, no `taskkill`), never sends keys, never shows or activates a window and never answers a dialog.
- It never opens a chart's workbook (no `ChartData`, no `Workbook`). If `EXCEL.EXE` appears during a run, the run stops after that file and leaves it for the supervisor.
- It never saves the input. It installs and registers no font.

## Running it

```
node scripts/native-acceptance/apps/powerpoint/run.mjs --check
node scripts/native-acceptance/apps/powerpoint/run.mjs --out <dir outside the repository> --opf <version> [--opf-commit <sha>] [--input-root <dir>] [--no-edits] <file.pptx>...
```

Exit 0: every verb and every applicable edit case of every file done; 1: something did not finish; 2: refused, bad arguments, an input not proved unchanged, or stopped. The general entry point is `pnpm native powerpoint` (`scripts/native-acceptance/native.mjs`), which on Windows builds the tier's decks, runs this driver and classifies the result; on another system it says where the driver runs.

## Tested without PowerPoint

`pnpm check:native` runs `driver.test.mjs` (the Node side against a fake `powershell.exe` child, on every system) and `powerpoint.test.mjs`: the rules above read from the script's text, and on Windows the PowerShell parser and `powerpoint.ps1 -SelfTest -Fake <scenario>` runs of the script's real control flow with every `Com-*` function replaced by `powerpoint-fake.ps1` (the script refuses a self-test when one is not). What PowerPoint actually answers to each COM call is shown only by a real run.

This driver replaces, for native testing, the PowerPoint half of `../../run-windows.ps1` and `../../WINDOWS.md`: those remain for the suite-pinned Windows observations they describe and are not extended.
