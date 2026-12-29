# What each file format keeps

An OPF file holds everything. Other formats hold what they have a place for. This page says what each export carries, and what it can't yet.

## Click animations, equations, comments and locks

| File | [Click animations](reveals.md) | [Equations](math.md) | [Review comments](comments.md) | [Locks](locks.md) |
| --- | --- | --- | --- | --- |
| `.json`, `.opf.yaml`, `.opf.md` | Kept | Kept | Kept | Kept |
| PowerPoint `.pptx` | PowerPoint's own | PowerPoint's own, editable | PowerPoint's own, with `--comments` | PowerPoint's own object locks |
| PowerPoint template `.potx` | Only on slides you keep | Only on slides you keep | **No** | Only on slides you keep |
| LibreOffice `.odp` | **No.** The finished slide | A drawing you can't edit as an equation | **No** | **No** |
| Marp, Slidev | **No.** The finished slide | `$…$` in the text, which the tool sets. One that stands alone is a picture | **No** | Kept as data. The tool does not enforce them |
| reveal.js | **No.** The finished slide | A drawing | **No** | Kept as data. The tool does not enforce them |
| Web page `.html` | One step for each click | A drawing, read aloud in words | **No** | **No** |
| Video `.mp4` | Each step in turn | A drawing | **No** | **No** |
| `.pdf`, `.png`, `.svg` | **No.** The finished slide | A drawing | **No** | **No** |

- **A template has no slides** unless you ask for them with `--template-slides keep`. Those slides then carry what a `.pptx` does, except comments.
- **Comments stay out on purpose**, so that review notes and email addresses don't reach an audience. Only a `.pptx` can take them, and only when you ask.
- **Opening the file again.** A `.pptx` gives all four back (comments if you wrote them), and so does a template with its slides, except comments. Marp, Slidev and reveal.js files give back everything but the comments. An `.odp` gives back none of the four, and an equation in it comes back as a drawing.

## Will I be told?

`opf convert` lists what it left out as findings, and so does `convert` in code. These are the ones for the table above:

| Finding | Means |
| --- | --- |
| `pptx/comments-omitted` | The comments are not in the file. Add `--comments` to a `.pptx` to write them |
| `odp/odp-reveal-dropped` | The slide shows everything at once |
| `marp/not-kept`, `slidev/not-kept`, `reveal/not-kept` | Opening the file again will not give back what it names, such as comments |

An `.odp` says nothing yet about comments and locks it leaves out. Neither do a web page, a video, a PDF and pictures.

## Everything else on the slide

| File | Words | Charts | What else changes |
| --- | --- | --- | --- |
| `.pptx` | Editable | PowerPoint charts with their data, where PowerPoint has the chart | [How each part is written](../packages/pptx/README.md) |
| `.odp` | Editable | LibreOffice charts with their data for the common kinds, shapes and text for the others | Fonts are named, not included. A clip plays whole, at normal speed and without captions. [Details](../packages/odp/README.md) |
| Marp, Slidev, reveal.js | Editable | Pictures | Diagrams, timelines and shapes are pictures too. Marp does not show hidden slides and has no live web pages. [Details](marp-slidev-reveal.md) |
| `.html` | Fixed | Drawn | Plays transitions and clips, and has a speaker view with the notes |
| `.mp4` | Fixed | Drawn | Plays transitions and clips. No speaker notes |
| `.pdf`, `.png`, `.svg` | Fixed | Drawn | A clip is its picture. No transitions or speaker notes. Hidden slides are left out unless you add `--include-hidden` |
