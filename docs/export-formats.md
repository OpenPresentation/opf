# What each file format keeps

An OPF file holds everything. Other formats hold what they have a place for. This page says what each export carries, and what it can't yet.

## Click animations, equations, comments and locks

| File | [Click animations](reveals.md) | [Equations](math.md) | [Review comments](comments.md) | [Locks](locks.md) |
| --- | --- | --- | --- | --- |
| `.json`, `.opf.yaml`, `.opf.md` | Kept | Kept | Kept | Kept |
| PowerPoint `.pptx` | PowerPoint's own | PowerPoint's own, editable | PowerPoint's own, with `--comments` | PowerPoint's own object locks |
| PowerPoint template `.potx` | Only on slides you keep | Only on slides you keep | On slides you keep, with `--comments` | Only on slides you keep |
| LibreOffice `.odp` | LibreOffice's own | LibreOffice's own, editable | LibreOffice's own, with `--comments` | LibreOffice's own object locks |
| Keynote `.keyx` (beta) | **No.** The finished slide | A shape that looks the same. OPF opens it as an equation again | **No** | In the file, but Keynote opens everything unlocked |
| Slidev | Slidev's own | `$…$` in the text, which the tool sets. One that stands alone is a picture | **No** | Kept as data. The tool does not enforce them |
| Marp | Marp's own, without fades and wipes | As in Slidev | **No** | Kept as data. The tool does not enforce them |
| reveal.js | reveal.js's own | A drawing | **No** | Kept as data. The tool does not enforce them |
| Web page `.html` | One step for each click | A drawing, read aloud in words | **No** | **No** |
| Video `.mp4` | Each step in turn | A drawing | **No** | **No** |
| `.pdf` | **No.** The finished slide | A drawing | Notes on the page, with `--comments` | **No** |
| `.png`, `.svg` | **No.** The finished slide | A drawing | **No** | **No** |

- **A template has no slides** unless you ask for them with `--template-slides keep`. Those slides then carry what a `.pptx` does.
- **Comments stay out on purpose**, so that review notes and email addresses don't reach an audience. A `.pptx`, `.odp`, `.pdf` or a template with its slides takes them, and only when you ask with `--comments`. A PDF made of pictures (`--raster`) takes none.
- **Opening the file again.** A `.pptx`, an `.odp` and a template with its slides give all four back (comments if you wrote them). Marp, Slidev and reveal.js files give back everything but the comments. A `.keyx` gives back equations and locks, except a lock on the design alone.

### Where a feature comes out smaller

| File | What changes |
| --- | --- |
| `.odp` | LibreOffice shows a chart only whole. A chart that arrives by series or category is therefore saved as shapes, which arrive on the right clicks but have no data table and come back as shapes. With `chartMode: "native"` the chart keeps its data and arrives at once |
| `.odp`, `.keyx` | A list or table with an equation in it is laid out in pieces, and comes back as separate text |
| `.odp` | LibreOffice has no lock for a whole slide or for words alone. After LibreOffice saves the file, `"locked": true` comes back as `"design"` |
| `.odp` | LibreOffice Impress shows no reply or resolved mark: a reply is the next comment beside it, and a resolved comment says `[Resolved]`. OPF reads both back |
| `.odp`, `.pdf`, `.pptx` | A comment on the whole deck stands on the first slide |
| `.pdf` | A note holds the whole conversation as text, with `[Resolved]` at its end. The window it opens in, and in some readers the size of its text, are the reader's own |
| Marp | Marp counts clicks in the order of the page, one part for each click. A slide that needs another order, or two parts on one click, shows everything at once |
| Slidev, Marp, reveal.js | The points of a chart or diagram arrive as layers of one picture. The panel behind a block that has one is there from the start |

## Will I be told?

`opf convert` lists what it left out as findings, and so does `convert` in code. These are the ones for the table above:

| Finding | Means |
| --- | --- |
| `comments-omitted` (with `pptx/`, `odp/` or `pdf/` before it, and for pictures and web pages) | The comments are not in the file. Add `--comments` where the format takes them |
| `odp/odp-reveal-adapted` | The chart arrives at once, because you asked for a LibreOffice chart |
| `keyx/reveals-dropped`, `keyx/equation-drawn-as-shape`, `keyx/locks-not-kept` | Apple's `.keyx` format has no animations or equations, and Keynote ignores its locks |
| `marp/reveal-at-once` | The slide shows everything at once, because Marp has no way to show its order |
| `animation-adapted` | On opening: the file has an animation that OPF writes in a simpler way, or not at all |
| `marp/not-kept`, `slidev/not-kept`, `reveal/not-kept` | Opening the file again will not give back what it names, such as comments |

No finding says that a web page, a video, a PDF or a picture has no locks.

## Everything else on the slide

| File | Words | Charts | What else changes |
| --- | --- | --- | --- |
| `.pptx` | Editable | PowerPoint charts with their data, where PowerPoint has the chart | [How each part is written](../packages/pptx/README.md) |
| `.odp` | Editable | LibreOffice charts with their data for the common kinds, shapes and text for the others | Fonts are named, not included. A clip plays whole, at normal speed and without captions. [Details](../packages/odp/README.md) |
| `.keyx` | Editable | Keynote charts with their data for the common kinds, shapes and text for the others | No transitions, no links on shapes and pictures, and hidden slides are shown. [Details](../packages/keyx/README.md) |
| Marp, Slidev, reveal.js | Editable | Pictures | Diagrams, timelines and shapes are pictures too. Marp does not show hidden slides and has no live web pages. [Details](marp-slidev-reveal.md) |
| `.html` | Fixed | Drawn | Plays transitions and clips, and has a speaker view with the notes |
| `.mp4` | Fixed | Drawn | Plays transitions and clips. No speaker notes |
| `.pdf`, `.png`, `.svg` | Fixed | Drawn | A clip is its picture. No transitions or speaker notes. Hidden slides are left out unless you add `--include-hidden` |
