// The Diagram Studio's code box: the diagram's own text (Mermaid, DOT or PlantUML) with real lines, above the deck's source, where the same
// text is one long string with \n in it. The slide redraws after each pause in typing. Text that cannot be drawn stays in the box with what
// to fix, and the deck keeps the last text that can.
import { checkDiagram, ensureDiagrams } from "@openpresentation/opf/composition";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, EditorView, drawSelection, keymap, lineNumbers } from "@codemirror/view";
import { DIAGRAM_LANGUAGES, DIAGRAM_STARTS, addDiagramLine, diagramLanguage, diagramLines, diagramStartType, diagramWithSource, explainDiagramIssue, readDiagramCode, withoutLostHighlights } from "./diagram-code-help.js";
import { colorSchemeExtension } from "./source-color-scheme.js";

const PAUSE = 250;
const GUIDE = "https://openpresentation.org/docs/diagrams";
const markLine = StateEffect.define();
const problemLine = StateField.define({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const effect of tr.effects) if (effect.is(markLine)) {
      return effect.value ? Decoration.set([Decoration.line({ class: "opf-diagram-code-problem" }).range(tr.state.doc.line(Math.min(effect.value, tr.state.doc.lines)).from)]) : Decoration.none;
    }
    return marks.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

let nextId = 0;

/** `place(area)` puts the box on the page once its host is there. The session stays the only owner of the deck. */
export function createDiagramCode(editor, dom, place) {
  const make = (parent, tag, className, text) => {
    const el = dom.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };
  const area = dom.createElement("section");
  const id = "opf-diagram-code-" + ++nextId;
  area.className = "opf-ui opf-diagram-code";
  area.hidden = true;
  const head = make(area, "header");
  const title = make(head, "strong", "", "Diagram code");
  title.id = id;
  area.setAttribute("aria-labelledby", id);
  const typeLabel = make(head, "label", "", "Type ");
  const type = make(typeLabel, "select");
  const about = make(area, "p", "opf-diagram-code-about");
  const intro = make(about, "span");
  const guide = make(about, "a", "", "Learn the syntax");
  guide.href = GUIDE;
  guide.target = "_blank";
  guide.rel = "noopener";
  const host = make(area, "div", "opf-diagram-code-text");
  const add = make(area, "div", "opf-diagram-code-add");
  const status = make(area, "output", "opf-diagram-code-status");
  status.id = id + "-status";

  const editable = new Compartment();
  const access = (on) => [EditorState.readOnly.of(!on), EditorView.editable.of(on)];
  // `highlight` is the one the deck had before typing, and `written` the one the box left in it. A box renamed letter by letter is missing
  // for a moment, and its highlight comes back with its name.
  let highlight, written;
  let path, known, syntax = "mermaid", startType, timer, checking = 0, shown = "", destroyed = false;
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      extensions: [
        lineNumbers(), history(), drawSelection(), problemLine, colorSchemeExtension(host), EditorView.lineWrapping,
        editable.of(access(true)),
        // Tab indents, which mind maps need; Escape first hands Tab back to the page (CodeMirror's own rule).
        keymap.of([...historyKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.contentAttributes.of({ "aria-label": "Diagram code", "aria-describedby": status.id, spellcheck: "false", autocapitalize: "off", autocorrect: "off" }),
        EditorView.domEventHandlers({ blur: () => { if (timer) void apply(); } }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || update.transactions.some((tr) => tr.annotation(Transaction.remote))) return;
          clearTimeout(timer);
          timer = setTimeout(() => void apply(), PAUSE);
        }),
      ],
    }),
  });

  function say(message, line) {
    status.textContent = message;
    area.toggleAttribute("data-problem", line !== undefined);
    view.dispatch({ effects: markLine.of(line || null) });
  }

  /** The type menu and the lines to add, rebuilt only when the diagram becomes another type (so a focused button stays). */
  function showType() {
    const key = syntax + " " + startType;
    if (key === shown) return;
    shown = key;
    intro.textContent = `Written in ${DIAGRAM_LANGUAGES[syntax]}, a text language for diagrams. The slide redraws as you type. `;
    type.replaceChildren();
    const listed = DIAGRAM_STARTS.some((start) => start.type === startType);
    if (!listed) make(type, "option", "", startType ?? "Choose…").value = "";
    for (const start of DIAGRAM_STARTS) make(type, "option", "", start.label).value = start.type;
    type.value = listed ? startType : "";
    const labels = diagramLines(startType);
    add.replaceChildren();
    add.hidden = !labels.length;
    if (labels.length) make(add, "span", "", "Add");
    for (const label of labels) {
      const button = make(add, "button", "", label);
      button.type = "button";
      button.onclick = () => {
        const next = addDiagramLine(view.state.doc.toString(), syntax, startType, label);
        write(next.source, next.selection);
      };
    }
  }

  /** Replace the text as an edit of the person, so Undo in the box brings the old text back. */
  function write(source, selection) {
    if (view.state.readOnly) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: source },
      selection: selection ? { anchor: selection[0], head: selection[1] } : { anchor: 0 },
      scrollIntoView: true, userEvent: "input",
    });
    view.focus();
    void apply();
  }

  type.onchange = () => {
    const start = DIAGRAM_STARTS.find((entry) => entry.type === type.value);
    if (start) write(start.source);
  };

  /** Read the text and, when it can be drawn, put it in the deck. */
  async function apply() {
    clearTimeout(timer);
    timer = undefined;
    const request = ++checking, target = path, source = view.state.doc.toString();
    const language = diagramLanguage(source, syntax), value = { source, syntax: language };
    // Loaded types are checked at once, so leaving the box for Copy or Export takes the last words along.
    let result = checkDiagram(value);
    if (!result.ok && result.issue.code === "diagram-unloaded") {
      try { await ensureDiagrams({ diagram: value }); } catch { if (!destroyed && request === checking) say("This diagram type could not be loaded. Check the connection and type again.", 0); return; }
      if (destroyed || request !== checking || target !== path) return;
      result = checkDiagram(value);
    }
    if (!result.ok) {
      const { message, line } = explainDiagramIssue(result.issue, source, language);
      say(message + " The slide keeps the last diagram that works.", line ?? 0);
      return;
    }
    const changedType = startType && startType !== diagramStartType(language, result.type);
    syntax = language;
    startType = diagramStartType(language, result.type);
    showType();
    if (source !== known) {
      if (editor.readOnly || !editor.commit() || editor.readSource().draft) return say("Fix the deck's source first.", 0);
      // Flushing the source pane can have changed the diagram, or moved the selection to another one.
      if (target !== path) return;
      let current = editor.session.get(path);
      if (current === undefined) return;
      // Another type of diagram has other names and another meaning, so the old highlight and description would be wrong.
      if (changedType && typeof current === "object") { const { alt: _alt, highlight: _highlight, ...rest } = current; current = rest; highlight = written = undefined; }
      if (JSON.stringify(current.highlight) !== written) highlight = current.highlight;
      let next = diagramWithSource(current, source, syntax);
      if (highlight && typeof next === "object") next = withoutLostHighlights({ ...next, highlight });
      const before = [known, written];
      known = source;
      written = JSON.stringify(next.highlight);
      try {
        editor.session.set(path, next, { source: "studio-diagram-code", label: "Edit diagram code", rejectInvalid: true });
      } catch (error) {
        [known, written] = before;
        return say(error.message, 0);
      }
    }
    say("");
  }

  return {
    /** Follow the selected diagram. Text being typed stays unless the deck's own text changed. */
    update(target) {
      const code = target && readDiagramCode(target.value);
      area.hidden = !code;
      if (!code) { path = undefined; known = undefined; clearTimeout(timer); timer = undefined; checking++; return; }
      if (!area.isConnected) place(area);
      this.pause(false);
      if (target.path === path && code.source === known) return;
      const moved = target.path !== path;
      path = target.path;
      known = code.source;
      highlight = target.value.highlight;
      written = JSON.stringify(highlight);
      ({ syntax } = code);
      startType = code.startType;
      showType();
      clearTimeout(timer);
      timer = undefined;
      if (view.state.doc.toString() !== code.source) {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: code.source },
          annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(!moved)],
        });
      }
      // Also shows what is wrong with a diagram that arrived broken; it writes nothing, since the text is the deck's own.
      void apply();
    },
    /** The deck's source is being fixed, or the editor is read-only: show the text, take no edits. */
    pause(on) {
      if (view.state.readOnly !== on) view.dispatch({ effects: editable.reconfigure(access(!on)) });
      type.disabled = on;
      for (const button of add.querySelectorAll("button")) button.disabled = on;
    },
    destroy() {
      destroyed = true;
      clearTimeout(timer);
      view.destroy();
      area.remove();
    },
  };
}
