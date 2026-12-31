# Equations

Write an equation in LaTeX, alone on the slide or inside a sentence.

```json
{ "title": "How long a customer stays", "math": "c = \\frac{1}{50}" }
```

```json
{
  "title": "How long a customer stays",
  "text": ["At a monthly loss of ", { "math": "c = 0.02" }, " a customer stays ", { "math": "\\frac{1}{c}" }, " = 50 months."]
}
```

- Leave out the `$` signs. In JSON every backslash is written twice.
- `math` on a slide or a block is an equation that stands alone, larger than the text. `{ "math": … }` among the runs of a text stands in its line. That works in every text that takes runs: titles, lists, table cells, quotes.
- An equation in a line can have its own `color` and `fontSize`. Otherwise it looks like the text around it.

## In Markdown

```markdown
At a monthly loss of $c = 0.02$ a customer stays $\frac{1}{c}$ months.

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$
```

A price stays a price: "$5 and $6" is text. An equation has no space just inside its `$` signs and no letter or digit just outside them. Write `\$` for a dollar sign that would otherwise start or end one.

## What it can hold

| | Write |
| --- | --- |
| Fractions, roots | `\frac{a}{b}`, `\dfrac`, `\tfrac`, `\binom{n}{k}`, `\sqrt{x}`, `\sqrt[3]{x}` |
| Raised, lowered | `x^2`, `x_i`, `x_i^2`, `f'` |
| Large signs | `\sum_{i=1}^{n}`, `\prod`, `\int_0^1`, `\iint`, `\oint`, `\bigcup`; `\limits` and `\nolimits` |
| Greek and other letters | `\alpha` to `\omega`, `\Gamma` to `\Omega`, `\infty`, `\partial`, `\nabla`, `\hbar`, `\ell` |
| Functions | `\sin`, `\log`, `\lim_{x \to 0}`, `\max`, `\operatorname{name}` |
| Relations, operators, arrows | `\le`, `\ne`, `\approx`, `\in`, `\subset`, `\times`, `\cdot`, `\pm`, `\to`, `\Rightarrow`, `\xrightarrow{f}`; `\not` in front |
| Brackets | `\left( … \right)`, `\langle`, `\lfloor`, `\lceil`, `\big` to `\Bigg` |
| Accents | `\hat`, `\bar`, `\vec`, `\dot`, `\tilde`, `\widehat`, `\overline`, `\underline`, `\overbrace{…}^{…}`, `\underbrace{…}_{…}` |
| Several lines | `aligned`, `gathered`, `cases`, `matrix`, `pmatrix`, `bmatrix`, `Bmatrix`, `vmatrix`, `Vmatrix`, `smallmatrix`, `array` with `l`, `c` and `r` |
| Words and letter styles | `\text{if }`, `\mathrm`, `\mathbf`, `\mathit`, `\mathbb`, `\mathcal`, `\mathfrak`, `\mathsf`, `\mathtt` |
| Space | `\,` `\:` `\;` `\!` `\quad` `\qquad` |

Letters are Latin, Greek and Cyrillic. Anything else is an error that names the place, so an equation never loses a sign in silence:

```text
opf/math-invalid  /slides/0/math  The equation cannot be drawn: OPF does not know \fraq. Did you mean \frac? (character 5, at "\fraq").
```

## Where it goes

| Where | What you get |
| --- | --- |
| Slides, `.pdf`, `.png`, `.html`, video | The equation, drawn in STIX Two Math. A screen reader hears it in words |
| PowerPoint | A PowerPoint equation you can edit there, in Cambria Math. It looks a little different and is up to a third taller |
| Programs that show no PowerPoint equations, such as LibreOffice | In a `.pptx`: a picture of the text with its equations, in a list one picture for each line that has one. In a table: the equation in words, such as "1/c". A file that such a program saves again keeps only the picture |
| LibreOffice's own `.odp` | A LibreOffice Math equation that you can edit, in the text or alone |
| Keynote's `.keyx` | A shape that looks the same and names its LaTeX. OPF opens it as an equation again |
| Marp, Slidev | `$…$` in the text, which they set themselves; an equation that stands alone is a picture |
| reveal.js | The drawn equation |

[What each file format keeps](export-formats.md) has the same for reveals, comments and locks.

Opening a PowerPoint or LibreOffice file reads its equations as `math`, also from files that OPF did not write. Spaces that draw nothing can go: `c = 0.02` comes back as `c=0.02`. What OPF cannot write in LaTeX comes in as words, and the import says so (`math-equation-flattened`).

## In code

The part that draws equations is 0.7 MB, so nothing loads it but a deck that has one. `loadFonts({ presentation })` and `fonts.ensure(presentation)` load it for you. A host that draws without them awaits it once:

```js
import { loadMath } from '@openpresentation/opf-render/math';

await loadMath();
```

A page that uses the [one-file build](https://github.com/OpenPresentation/opf/blob/main/packages/render/README.md#one-file-for-a-script-tag) adds `opf-render-math.min.js`. Without the engine the equation is written in words and `onDiagnostic` gets `math-not-loaded`.
