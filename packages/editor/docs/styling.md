# Styling the editor's chrome with plain CSS (CE-29)

The editor's chrome (the toolbar and the parts in it, the slide navigator, the thumbnail strip and the `<opf-editor>` element) is plain DOM with stable class names, state attributes and `--opf-ui-*` tokens. This page is the contract: everything listed here keeps working across releases, and `test/styling-contract.mjs` fails when a listed class, attribute, token or icon name stops existing in the part's source. Anything not listed (a DOM nesting, a class without the part's prefix, an inline style) is internal. The slide itself is not chrome: the document's theme, colors and fonts draw it.

There are four levers, from the lightest to the most specific:

1. **Tokens.** [Theming](theming.md) lists every `--opf-ui-*` token. The component tokens below (`--opf-ui-bar-*`, `--opf-ui-title-*`, `--opf-ui-z-overlay`) restyle the bar, the deck title and the expanded editor's layer in one value. Pass them as `theme.tokens` (`{ barBackground: "#111", titleFont: "Georgia, serif" }`), or set them in CSS on the `.opf-ui` elements with a selector that outranks `.opf-ui`, such as `html .opf-ui { --opf-ui-bar-gap: 12px; }`: every component root declares the tokens on itself, so a value on a wrapper does not reach it.
2. **Classes and state attributes.** Select the root class, or an inner class, and set any property. The attributes below say what state a part is in (`data-state`, `data-density`, `data-severity`, `aria-pressed`, `aria-expanded`, `data-opf-expanded`); style them instead of watching the DOM.
3. **The layered stylesheet.** `@openpresentation/opf-editor/styles.layered.css` is `styles.css` inside `@layer opf { ... }`. A rule of yours outside any layer then beats the package's rule whatever its specificity, so one class is enough and the order of the two stylesheets does not matter. With the plain `styles.css` your rule needs the same specificity and has to come later. The one exception is `!important`: layers invert it, so the expanded editor's `!important` box (below) stays above an unlayered `!important`. The rules for CodeMirror's elements (every rule whose selector names a `.cm-` class: the code of the source pane and of the JSON editor) are not in the layer: they follow it, unlayered, in the same order and under the same `@media`. CodeMirror injects its own theme as unlayered rules at runtime, and those beat any layered rule, so inside the layer the package's gutters, padding and indentation would lose to CodeMirror's defaults. Override a `.cm-` rule as with `styles.css`: the same specificity, later.
4. **Icons.** Each part that draws an icon takes an `icons` option: an SVG element, a function returning one, or SVG path data (24x24, stroked, `currentColor`). The names are listed per part. The icon is `<svg class="opf-icon" data-opf-icon="<name>" aria-hidden="true" focusable="false">`, so `.opf-icon[data-opf-icon="more"]` styles one icon and the part's own class (`.opf-nav-icon`) sizes all of them.

```js
import { createSlideNavigator } from "@openpresentation/opf-editor/slide-navigator";

createSlideNavigator(container, {
  icons: {
    previous: "M15 6l-6 6 6 6",           // path data
    next: () => myChevronElement.cloneNode(true), // or a function, or an SVG element
  },
});
```

The examples below assume the layered stylesheet (lever 3). Every table below has the columns `Hook`, `Kind` and `What it is`. A kind is `root` (the class the part's element carries), `class` (an inner element), `attribute` (a state or a marker), `token` (a custom property the part's CSS reads) or `icon` (a name for the `icons` option). Sizes follow `--opf-ui-control-h` (32px, 40px with `data-density="touch"`, 44px on a coarse pointer); keep a control at least 44px high there.

## Toolbar

The bar is `.opf-ws-bar` (the header the workspace builds, or the element you give `toolbar`'s container) holding `.opf-tb`, one row that never wraps. Items that do not fit move into the `⋯` menu.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-tb` | root | The row of items. Also `.opf-ui`, so it declares the tokens on itself. |
| `.opf-ws-bar` | class | The header around the row in the workspace's default arrangement: the background, the rule below and the padding. |
| `.opf-tb-item` | class | The slot of one named item. |
| `.opf-tb-spacer` | class | The free space between items (`spacer`). |
| `.opf-tb-divider` | class | A 1px rule between two visible items (`\|`). |
| `.opf-tb-more` | class | The slot of the `⋯` item; hidden while nothing is collapsed. |
| `.opf-tb-more-button` | class | The `⋯` button. |
| `.opf-tb-more-icon` | class | Its glyph. |
| `.opf-tb-menu` | class | The overflow menu (`role="menu"`). |
| `.opf-tb-menu-item` | class | One entry of the menu. |
| `.opf-tb-menu-separator` | class | A rule between groups of entries. |
| `data-opf-toolbar-item` | attribute | On every slot: the item name (`title`, `history`, `export`, ...). Select `[data-opf-toolbar-item="export"]`. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `data-overflowing` | attribute | On the row while at least one item is in the menu. |
| `data-collapsed` | attribute | On a slot whose item moved into the menu (the slot is hidden). |
| `aria-expanded` | attribute | On the `⋯` button: `true` while the menu is open. |
| `aria-checked` | attribute | On a menu entry that is a toggle. |
| `--opf-ui-bar-bg` | token | The bar's background. Default `--opf-ui-surface`. |
| `--opf-ui-bar-fg` | token | The bar's text color. Default `--opf-ui-fg`. |
| `--opf-ui-bar-border` | token | The rule under the bar. Default `--opf-ui-border`. |
| `--opf-ui-bar-gap` | token | The space between items. Default `8px`. |
| `--opf-ui-bar-padding` | token | The padding of `.opf-ws-bar`. Default `6px 12px`, and `4px 8px` in the `embed` layout (set it with `theme.tokens`, or with a selector as specific as `html .opf-workspace[data-opf-layout="embed"]`). |
| `--opf-ui-bar-height` | token | The bar's minimum height. Default `0px`. |
| `--opf-ui-control-h` | token | The height of the `⋯` button and the menu entries. |
| `more` | icon | The `⋯` button (`createToolbar`'s `icons.more`). |

A dark toolbar over a light page: the tokens go on the bar and on every part inside it, because each part root redeclares them.

```css
.opf-ws-bar,
.opf-ws-bar .opf-ui {
  --opf-ui-bar-bg: #111827;
  --opf-ui-bar-fg: #f9fafb;
  --opf-ui-bar-border: #374151;
  --opf-ui-surface: #1f2937;
  --opf-ui-fg: #f9fafb;
  --opf-ui-muted: #374151;
  --opf-ui-muted-fg: #d1d5db;
  --opf-ui-border: #374151;
}
```

## Deck title

The `title` item: an input that looks like text until it is hovered or focused. Focusing it opens an edit: the field stretches over the whole row (the row's other controls are hidden, its height is kept) with Save and Cancel buttons. Enter or Save commits and keeps the focus in the field, Escape or Cancel reverts, and leaving the field never commits: with the name unchanged the edit closes (as Cancel does), with typed text it stays open. While an edit with the name unchanged is open, a change to the name from elsewhere closes it and shows the new name. The row is the container's nearest ancestor with `data-opf-title-row`, else its parent (`row` option).

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-title` | root | The wrapper. |
| `.opf-title-input` | class | The text field. |
| `.opf-title-button` | class | The Save and Cancel buttons (`data-action` is `save` or `cancel`), shown while the name is edited. |
| `data-editing` | attribute | On the root while the name is edited. The row carries `data-opf-title-editing` meanwhile. |
| `data-state` | attribute | On the root: `editable`, `readonly` or `disabled`. |
| `data-density` | attribute | `comfortable` or `touch` (40px). |
| `aria-disabled` | attribute | On the input while the document cannot be edited. |
| `--opf-ui-title-font` | token | The font family. Default `--opf-ui-font`. |
| `--opf-ui-title-size` | token | The font size. Default `13px`. |
| `--opf-ui-title-weight` | token | The font weight. Default `500`. |
| `--opf-ui-title-fg` | token | The text color. Default `--opf-ui-fg`. |

The deck title in a serif heading face:

```css
html .opf-ui {
  --opf-ui-title-font: "Source Serif 4", Georgia, serif;
  --opf-ui-title-size: 18px;
  --opf-ui-title-weight: 700;
}
```

## Expand

The `expand` item: an icon button that makes the editor fill the window in place.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-expand-button` | root | The toggle button. Also `.opf-ui`. |
| `.opf-expand-icon` | class | Its glyph. |
| `data-opf-expanded` | attribute | On the editor's host element while it is expanded: the element becomes a fixed overlay (`position`, `inset`, `width`, `height`, `margin` and `z-index` are `!important`; style its `background` and `color`). |
| `data-expanded` | attribute | On `.opf-workspace` while expanded. |
| `aria-pressed` | attribute | On the button: `true` while expanded. |
| `aria-disabled` | attribute | On the button while expanding is not allowed. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `--opf-ui-z-overlay` | token | The overlay's `z-index`. Default `1000` (the presenter is at 2000). The expanded element is the one you mounted the editor in, which is not a `.opf-ui`: set the token on it or on an ancestor (or in `theme.tokens`). |
| `--opf-expand-z` | token | The older name; it wins over `--opf-ui-z-overlay` when set. |
| `expand` | icon | Shown while the editor is not expanded. |
| `collapse` | icon | Shown while it is expanded. |

An expanded editor above a sticky site header at `z-index: 5000` (the editor is mounted in `<div id="editor">`), with a tinted page behind it:

```css
#editor {
  --opf-ui-z-overlay: 6000;
}
[data-opf-expanded] {
  background: #f3f4f6;
}
```

## Design menu

The `design` item: a button that opens the editor's one panel (shared with Find and Export: the same frame and place, one open at a time; a bottom sheet on a phone) with four tabs that set the theme, colors, fonts and the slide's layout. The panel's frame, tabs and rows also carry the shared `.opf-panel-*` classes.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-design-menu` | root | The button and its panel. Also `.opf-ui`. |
| `.opf-design-menu-trigger` | class | The button. |
| `.opf-design-menu-trigger-label` | class | The button's text. |
| `.opf-design-menu-popover` | class | The panel or sheet (`role="dialog"`, also `.opf-panel`). |
| `.opf-design-menu-scrim` | class | The backdrop of the sheet. |
| `.opf-design-menu-handle` | class | The sheet's grabber. |
| `.opf-design-menu-head` | class | The panel's header row. |
| `.opf-design-menu-title` | class | The heading. |
| `.opf-design-menu-close` | class | The close button. |
| `.opf-design-menu-tabs` | class | The segmented switch (`role="tablist"`). |
| `.opf-design-menu-tab` | class | One tab: Theme, Colors, Fonts, Layout. |
| `.opf-design-menu-menu` | class | The panel's scrolling body. |
| `.opf-design-menu-group` | class | One section (`role="tabpanel"`). |
| `.opf-design-menu-group-label` | class | The section's small label ("Theme · 3"). |
| `.opf-design-menu-list` | class | The section's choices (`role="menu"`). |
| `.opf-design-menu-item` | class | One choice (`role="menuitemradio"`). |
| `.opf-design-menu-label` | class | The choice's name. |
| `.opf-design-menu-thumb` | class | A theme's small slide, or a layout's schematic. |
| `.opf-design-menu-swatches` | class | A color scheme's four accents. |
| `.opf-design-menu-sample` | class | A font scheme's "Ag" in its own face. |
| `.opf-design-menu-filter` | class | The font filter field. |
| `.opf-design-menu-check` | class | The mark on the chosen row. |
| `.opf-design-menu-more` | class | The "More design options" row. |
| `.opf-design-menu-empty` | class | The text shown when there is nothing to choose. |
| `data-mode` | attribute | On the root: `popover` or `sheet`. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `data-section` | attribute | On a tab, a section and a choice: `theme`, `colors`, `fonts` or `layout`. |
| `data-value` | attribute | On a choice: the record or layout id. |
| `aria-checked` | attribute | On a choice: `true` for the one in use. |
| `aria-selected` | attribute | On a tab: `true` for the section shown. |
| `aria-expanded` | attribute | On the button: `true` while open. |
| `--opf-ui-shadow-pop` | token | The panel's shadow. |
| `--opf-ui-radius-lg` | token | The panel's corners. |
| `--opf-ui-border-strong` | token | The panel's border. |
| `trigger` | icon | The palette on the button. |
| `close` | icon | The X in the panel's header. |
| `check` | icon | The mark on the chosen row. |

A wider panel with square corners:

```css
.opf-design-menu-popover {
  width: 420px;
  border-radius: 0;
}
```

## Review pill

The `review` item: one status button that opens the Review panel. Not color alone: every state has a glyph and words.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-review-pill` | root | The button. |
| `.opf-review-pill-icon` | class | The glyph. |
| `.opf-review-pill-text` | class | "Valid", "3 issues", "Checking...". |
| `data-state` | attribute | `checking`, `valid`, `issues` or `unavailable`. |
| `data-severity` | attribute | With `issues`: the most severe level present, `error`, `warning` or `info`. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `--opf-ui-success` | token | The glyph of `valid`. |
| `--opf-ui-danger` | token | The glyph of `error`. |
| `--opf-ui-warn` | token | The glyph of `warning`. |
| `--opf-ui-accent-strong` | token | The glyph of `info`. |
| `valid` | icon | No findings. |
| `error` | icon | The most severe finding is an error. |
| `warning` | icon | ... a warning. |
| `info` | icon | ... a note. |
| `checking` | icon | Before the first count. |
| `unavailable` | icon | The review could not run. |

A pill-shaped status, filled for errors:

```css
.opf-review-pill {
  border-radius: 999px;
  padding-inline: 14px;
}
.opf-review-pill[data-severity="error"] {
  background: var(--opf-ui-danger);
  color: var(--opf-ui-surface);
}
.opf-review-pill[data-severity="error"] .opf-review-pill-icon {
  color: inherit;
}
```

## Help

The `help` item: a button, and the `?` key, that open the keyboard shortcuts sheet.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-help-button` | root | The toolbar button. |
| `.opf-help-icon` | class | Its glyph. |
| `.opf-help-sheet` | class | The overlay of the open sheet (also `.opf-shortcuts`). |
| `.opf-shortcuts-dialog` | class | The dialog box (`role="dialog"`). |
| `.opf-shortcuts-head` | class | The header row. |
| `.opf-shortcuts-title` | class | The heading. |
| `.opf-shortcuts-close` | class | The close button. |
| `.opf-help-close-icon` | class | The close button's glyph, when you give a `close` icon (otherwise it reads "×"). |
| `.opf-shortcuts-search` | class | The filter field. |
| `.opf-shortcuts-list` | class | The scrolling list. |
| `.opf-shortcuts-group` | class | One group of shortcuts. |
| `.opf-shortcuts-group-title` | class | The group's heading. |
| `.opf-shortcuts-row` | class | One shortcut. |
| `.opf-shortcuts-name` | class | What it does. |
| `.opf-shortcuts-keys` | class | Its keys. |
| `.opf-shortcuts-key` | class | One key cap. |
| `aria-expanded` | attribute | On the button: `true` while the sheet is open. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `help` | icon | The question mark on the button. |
| `close` | icon | Replaces the "×" of the close button. |

A narrower sheet with a brand-colored heading:

```css
.opf-shortcuts-dialog {
  max-width: 480px;
}
.opf-shortcuts-title {
  color: var(--opf-ui-accent-strong);
}
```

## Toolbar actions

The `actions` item: the host's own buttons, each with a label and an optional icon (per action, `icon` in the action: an SVG element, a function or path data; there are no named icons).

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-actions` | root | The group (`role="group"`); hidden while there are no actions. |
| `.opf-actions-button` | class | One button. |
| `.opf-actions-label` | class | Its text. |
| `.opf-actions-icon` | class | Its glyph. |
| `.is-primary` | class | On the button of an action with `primary: true`. |
| `data-action` | attribute | On the button: the action id. |
| `aria-pressed` | attribute | On a toggle action: its state. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `--opf-ui-accent` | token | The fill of a primary button. |

Square, outlined actions with a primary one in the accent color:

```css
.opf-actions-button {
  border-radius: 0;
}
.opf-actions-button.is-primary {
  background: var(--opf-ui-accent);
  color: var(--opf-ui-accent-fg);
}
```

## Slide navigator

The `counter` item: previous and next buttons around a `01 / 03` counter.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-nav` | root | The group. |
| `.opf-nav-button` | class | A previous or next button. |
| `.opf-nav-icon` | class | Its arrow. |
| `.opf-nav-counter` | class | The `01 / 03` text (monospace). |
| `data-action` | attribute | On a button: `previous` or `next`. |
| `data-index` | attribute | On the root: the 0-based slide index. |
| `data-count` | attribute | On the root: the number of slides. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `--opf-ui-mono` | token | The counter's font. |
| `previous` | icon | The previous arrow. |
| `next` | icon | The next arrow. |

A counter in the page's body font:

```css
.opf-nav-counter {
  font-family: inherit;
  font-weight: 600;
}
```

## Thumbnail strip

A `nav` of real slide renders. With `actions: true` it also manages slides: a trailing add button and a context menu on each thumbnail.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-thumbs` | root | The strip. |
| `.opf-thumbs-list` | class | The list that scrolls. |
| `.opf-thumbs-slot` | class | One list item. |
| `.opf-thumbs-item` | class | The button of one slide; `aria-current="true"` marks the current one. |
| `.opf-thumbs-frame` | class | The box that holds the slide's render. |
| `.opf-thumbs-label` | class | The row under the render. |
| `.opf-thumbs-index` | class | The slide number. |
| `.opf-thumbs-title` | class | The slide title. |
| `.opf-thumbs-note` | class | The "Hidden" note. |
| `.opf-thumbs-status` | class | The screen-reader status line. |
| `.opf-thumbs-add-slot` | class | The list item of the add button (`actions`). |
| `.opf-thumbs-add` | class | The add button. |
| `.opf-thumbs-add-icon` | class | Its glyph. |
| `.opf-thumbs-menu` | class | The context menu and the layout menu of the add button (`role="menu"`). |
| `.opf-thumbs-menu-item` | class | One entry. |
| `.opf-thumbs-menu-heading` | class | A heading in the layout menu. |
| `.opf-thumbs-menu-group` | class | A group of entries. |
| `.opf-thumbs-menu-separator` | class | A rule between entries. |
| `aria-current` | attribute | On the current slide's button. |
| `aria-expanded` | attribute | On the add button while its menu is open. |
| `data-state` | attribute | On a frame: `pending`, `ready` or `error`. |
| `data-hidden` | attribute | On a slide's button: `true` for a hidden slide. |
| `data-untitled` | attribute | On the title: `true` when the slide has no title. |
| `data-orientation` | attribute | On the root: `horizontal` or `vertical`. |
| `data-density` | attribute | `comfortable` or `touch`. |
| `data-actions` | attribute | On the root: `true` with `actions`. |
| `data-readonly` | attribute | On the root: `true` while the document cannot be edited. |
| `--opf-ui-accent` | token | The current slide's ring. |
| `add` | icon | The `+` of the add button. |

A strip with a thicker ring and a round add button:

```css
.opf-thumbs-item[aria-current="true"] .opf-thumbs-frame {
  outline-width: 3px;
}
.opf-thumbs-add {
  border-radius: 50%;
}
```

## Composition and group controls

The fields follow the measured columns of a row or grid and the measured rows of a column. A two-track arrangement also offers a percentage slider. The preview shows relative weights before **Apply weights** commits the edit. **Clear weights** removes the authored array. The grid, spacing and content stay in place.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-track-weights` | root | Disclosure containing the current ratio and editable weights. |
| `.opf-weight-preview` | class | Proportional bar, with one segment per track. |
| `.opf-weight-actions` | class | Apply and clear buttons. |
| `--opf-ui-accent` | token | Slider and odd-numbered segments. |
| `--opf-ui-muted-fg` | token | Even-numbered segments. |

To make the preview taller in a wide inspector, increase the bar height.

```css
.opf-track-weights .opf-weight-preview {
  height: 16px;
}
```

## Diagram code

The Diagram Studio shows the diagram's own text (Mermaid, Graphviz DOT or PlantUML) with real lines above the deck's source, and the slide redraws after each pause in typing. Text that cannot be drawn stays in the box with the line and what to fix, and the deck keeps the last text that can. The type menu starts another diagram, and the buttons add a line. A Studio panel has the same box between its controls and the inspector.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-diagram-code` | root | The section with the type menu, the code and its message. |
| `.opf-diagram-code-about` | class | The language the text is written in, and the link to its guide. |
| `.opf-diagram-code-text` | class | The frame around the code. |
| `.opf-diagram-code-problem` | class | The line that cannot be read. |
| `.opf-diagram-code-add` | class | The buttons that add a line. |
| `.opf-diagram-code-status` | class | What to fix; empty while the code can be drawn. |
| `data-problem` | attribute | On the root while the code cannot be drawn. |
| `--opf-ui-code-bg` | token | The background of the code. |
| `--opf-ui-warn` | token | The frame and the underline of code that cannot be drawn. |

To give long diagrams more room, raise the height of the code.

```css
.opf-diagram-code .opf-diagram-code-text {
  max-height: 520px;
}
```

## Studio finder

When embedding an object Studio on a page that disallows compiling JavaScript from strings, import
`@openpresentation/opf/precompiled` before validating the initial example. This installs OPF’s build-time
validators. Bundles that already select the `worker`, `workerd` or `edge-light` condition use them automatically.
The finder itself needs only the directory and the host's links.

`mountStudioFinder(nav)` from `@openpresentation/opf-editor/object-studio` enhances a navigation element with a search dialog. Give each link a Studio kind and mark the current page. The finder uses the existing destinations. Call the returned cleanup function when unmounting the navigation.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-finder` | root | The modal dialog with a search field, result count and grouped links. |
| `.opf-finder-open` | class | The button that opens the dialog. It sits outside the dialog in the same navigation element. |
| `.opf-finder-results` | class | Scrollable grid of Studio families. |
| `data-studio-kind` | attribute | The host link's object name, for example chart. |
| `aria-current` | attribute | The host marks the active page with `page`. The matching result has the value `true`. |
| `--opf-ui-muted` | token | Background of the current, hovered or focused result. |
| `--opf-ui-ring` | token | Keyboard focus outline. |

Use a stronger label for the current Studio while keeping its task description readable.

```css
.opf-finder a[aria-current] strong {
  color: var(--opf-ui-accent);
}
```

## Changes panel

`createChangesPanel` from `@openpresentation/opf-editor/changes-panel` lists suggested changes, a comparison of two versions, or a merge.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-changes` | root | The panel. |
| `.opf-changes-list` | class | The scrolling list of changes, one group per slide. |
| `.opf-changes-row` | class | One change, with what it was, what it becomes and its buttons. |
| `.opf-changes-button` | class | Accept, Reject and the choices of a merge. |
| `data-status` | attribute | On a row: `pending`, `accepted`, `rejected` or `outdated`. |
| `--opf-ui-accent` | token | The bar beside new text, and the main button. |
| `--opf-ui-muted-fg` | token | Replaced text, and changes already decided against. |

To give the changes more room, widen the space between them.

```css
.opf-changes .opf-changes-row {
  padding-block: 12px;
}
```

## Comments

`commentsPanel` and `createCommentsPanel` from `@openpresentation/opf-editor/comments-panel` list the review comments. The panel shares its buttons and list with the Changes panel; the markers lie over the slide.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-comments` | root | The panel. |
| `.opf-comments-new` | class | The form for a new comment. |
| `.opf-comments-thread` | class | One comment with its replies and buttons. |
| `.opf-comment-markers` | class | The layer over the slide that holds the markers. |
| `.opf-comment-marker` | class | A marker beside a part with open comments. |
| `data-status` | attribute | On a comment: `open` or `resolved`. |
| `data-about` | attribute | On a marker: `slide` or `block`. |
| `--opf-ui-accent` | token | The bar beside the comment that was opened, and a marker under the pointer. |

Fill the markers so that they stand out.

```css
.opf-comment-marker {
  background: var(--opf-ui-accent);
  color: var(--opf-ui-accent-fg);
}
```

## Brand

`brandPanel` and `createBrandPanel` from `@openpresentation/opf-editor/brand-panel` list what strays from the brand. The panel shares its rows and buttons with the Changes panel.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-brand` | root | The panel. |
| `.opf-brand-colors` | class | The row of brand colors at the top. |
| `.opf-brand-swatch` | class | One color, there and beside a finding. |
| `data-kind` | attribute | On a finding: its `kind`, such as a color or a font. |
| `--opf-ui-border-strong` | token | The line around a color. |

Show the colors as dots.

```css
.opf-brand-swatch {
  border-radius: 50%;
}
```

## Automation

`automationPanel` and `createAutomationPanel` from `@openpresentation/opf-editor/automation-panel` list the deck's variables and what they turn into. The panel shares its buttons with the Changes panel.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-automation` | root | The panel. |
| `.opf-automation-item` | class | One variable, closed or open. |
| `.opf-automation-row` | class | Its button: name and value. |
| `.opf-automation-value` | class | The value as the slides show it. |
| `.opf-automation-input` | class | The field that changes it. |
| `.opf-automation-place` | class | One place that shows it. |
| `data-missing` | attribute | On a value: there is none yet. |

Make a missing value stand out.

```css
.opf-automation-value[data-missing] {
  color: var(--opf-ui-danger);
}
```

## Collaborators

`editor.setCollaborators(list)` draws the other people and AI agents in the deck over the slide, on the slide cards and beside the source.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-collaborators` | root | The layer over the slide. |
| `.opf-collaborator-frame` | class | The outline around what someone is at, or an agent holds. |
| `.opf-collaborator-label` | class | A name, and what an agent is doing. |
| `.opf-collaborator-pointer` | class | Someone's mouse pointer. |
| `.opf-people` | class | The dots on a slide card. |
| `data-kind` | attribute | On frames, labels, pointers and dots: `person` or `agent`. |
| `data-status` | attribute | On an agent's frame: `reading`, `editing`, `waiting`, `stuck` or `done`. |

To make an agent that needs an answer stand out, thicken its frame.

```css
.opf-collaborators .opf-collaborator-frame[data-status="waiting"] {
  border-width: 4px;
}
```

## Forms

`createObjectForm` from `@openpresentation/opf-editor/object-form` makes a form for any object of a deck from the schema. `createDeckDetails` from `@openpresentation/opf-editor/deck-details` shows a deck's audience, speakers and brand with it.

| Hook | Kind | What it is |
| --- | --- | --- |
| `.opf-form` | root | The fields of one object. |
| `.opf-form-field` | class | One field: its label, its control and its problem. |
| `.opf-form-label` | class | The label, also of a group of fields that opens. |
| `.opf-form-problem` | class | Why a change was refused. |
| `.opf-details-card` | class | One audience, speaker or organization. |
| `data-path` | attribute | On a control: the JSON Pointer of its field. |
| `--opf-ui-border-strong` | token | The border of a control. |
| `--opf-ui-danger` | token | The text of a problem. |

To show two fields side by side in a wide panel, turn the form into a grid.

```css
.opf-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
```

## The element

`<opf-editor>` is a block element that holds the editor; the editor mounts in a `div` inside it. Its default box (`display: block`, `position: relative`, `height: 600px`, `min-height: 240px`) is written with `:where()`, so any rule of yours wins, and you size and frame it like any block.

| Hook | Kind | What it is |
| --- | --- | --- |
| `opf-editor` | root | The custom element. Give it a `width`, `height`, `border`, `border-radius` or `aspect-ratio`. |
| `data-opf-element-host` | attribute | On the inner `div` the editor mounts in (height 100%). |
| `data-opf-state` | attribute | On the element: `loading`, `ready` or `error`. |
| `--opf-ui-z-overlay` | token | The layer of the editor while it is expanded; set it on the `opf-editor` element. |

A framed, rounded embed that fades in once ready:

```css
opf-editor {
  height: 420px;
  border: 1px solid #d1d5db;
  border-radius: 12px;
  overflow: hidden;
}
opf-editor[data-opf-state="loading"] {
  opacity: 0.5;
}
```
