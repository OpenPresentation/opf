import { drawnTracks } from "./slide-edits.js";
import { layoutOptionsFor } from "./workspace-measure.js";

// Use the same measured tracks as the canvas. A block count cannot tell us
// which blocks share a row, occupy reserved slots or sit outside the flow.
export function trackWeightPlan(target, editor) {
  const deck = editor.getDocument();
  const { session, slideIndex } = editor;
  const group = target.family === "group";
  const path = group ? target.path : target.path.slice(0, -".composition".length);
  const current = group ? target.value.composition ?? {} : target.value;
  let flow;
  try {
    const options = layoutOptionsFor(editor.fonts, deck, slideIndex, session.catalogs);
    flow = session.composeSlide(slideIndex, options).flows?.find(item => item.path === path);
  } catch {
    // A missing font or unresolved dependency must not block the other
    // controls, source pane or the canvas's own diagnostic.
    return;
  }
  if (!flow || flow.slotCount !== flow.itemCount) return;
  const vertical = flow.composition.mode === "column";
  const count = (vertical ? flow.rows : flow.columns).length;
  if (count < 2 || count > 12) return;
  const automatic = !flow.composition.mode || flow.composition.mode === "auto";
  const drawn = drawnTracks(flow).weights;
  // Some content-sized rows use pixel lengths internally. Only authored
  // weights are OPF values. Scale the proposed ratio into the schema range.
  const largest = Math.max(...drawn);
  const initial = current.weights
    ? drawn.map((_, i) => current.weights[i] ?? 1)
    : drawn.map(value => largest > 100 ? Number((value / largest * 100).toPrecision(5)) : value);
  function apply(values) {
    if (editor.getDocument() !== deck || editor.slideIndex !== slideIndex) throw Error("The slide changed. Review the weights again.");
    const next = { ...current };
    if (values === null) {
      if (!current.weights) return;
      delete next.weights;
    } else {
      if (!Array.isArray(values) || values.length !== count || !values.every(v => Number.isFinite(v) && v > 0 && v <= 100)) {
        throw Error("Each weight must be greater than 0 and at most 100.");
      }
      if (initial.every((v, i) => v === values[i])) return;
      // As with a canvas divider, keep the same number of visible columns.
      if (automatic) {
        next.mode = "grid";
        next.columns = count;
      } else if (!next.mode && vertical) next.mode = "column";
      next.weights = [...values, ...(current.weights?.slice(count) ?? [])];
    }
    session.set(path + ".composition", next, { rejectInvalid: true });
  }
  return { initial, vertical, automatic, authored: !!current.weights, apply };
}

function split(percent) {
  let a = percent, b = 100 - percent;
  while (b) [a, b] = [b, a % b];
  return [percent / a, (100 - percent) / a];
}

export function mountTrackWeights(target, editor, { controls, add, run }) {
  const plan = trackWeightPlan(target, editor);
  if (!plan) return;
  const { initial, vertical, automatic, authored } = plan;
  const track = vertical ? "Row" : "Column";
  const pane = add(controls, "details");
  pane.className = "opf-object-fields opf-track-weights";
  add(pane, "summary", track + " weights" + (authored ? " · " + initial.join(" : ") : ""));
  const form = add(pane, "form");
  const hint = add(form, "small", "Larger weights give a " + track.toLowerCase() + " more space." +
    (automatic ? " Adjusting weights fixes the grid at " + initial.length + " columns." : ""));
  const shares = add(hint, "strong");
  const preview = add(form, "div");
  preview.className = "opf-weight-preview";
  preview.setAttribute("aria-hidden", "true");
  const bars = initial.map(() => add(preview, "span"));
  const share = initial.length === 2 ? add(form, "input") : null;
  const inputs = initial.map((value, i) => {
    const label = add(form, "label", track + " " + (i + 1) + " weight");
    const input = add(label, "input");
    input.type = "number";
    input.required = true;
    input.step = "any";
    input.min = "0";
    input.max = "100";
    input.value = String(value);
    input.oninput = () => {
      input.setCustomValidity(input.valueAsNumber === 0 ? "Use a weight greater than zero." : "");
      update();
    };
    return input;
  });
  const values = () => inputs.map(input => input.valueAsNumber);
  function update() {
    const weights = values();
    const valid = inputs.every(input => input.validity.valid);
    preview.hidden = !valid;
    shares.textContent = "";
    if (!valid) return;
    const total = weights.reduce((sum, v) => sum + v, 0);
    bars.forEach((bar, i) => { bar.style.flexGrow = String(weights[i] / total); });
    const percentages = weights.map(v => Number((v / total * 100).toFixed(1)) + "%");
    shares.textContent = " " + percentages.join(" · ");
    if (share) {
      const percent = weights[0] / total * 100;
      share.value = String(Math.round(percent));
      share.setAttribute("aria-valuetext", percentages[0] + " of the space");
    }
  }
  if (share) {
    share.type = "range";
    share.min = "1";
    share.max = "99";
    share.setAttribute("aria-label", "First " + track.toLowerCase() + " share");
    share.oninput = () => {
      split(share.valueAsNumber).forEach((weight, i) => {
        inputs[i].setCustomValidity("");
        inputs[i].value = String(weight);
      });
      update();
    };
  }
  update();
  const commit = clear => run(({ target: selected }) => {
    if (!controls.contains(form) || selected?.path !== target.path) throw Error("The selection or source changed. Review the weights again.");
    plan.apply(clear ? null : values());
  });
  const actions = add(form, "div");
  actions.className = "opf-weight-actions";
  add(actions, "button", "Apply weights").type = "submit";
  const submit = commit(false);
  form.onsubmit = event => { event.preventDefault(); void submit(); };
  if (authored) {
    const reset = add(actions, "button", "Clear weights");
    reset.type = "button";
    reset.onclick = commit(true);
  }
}
