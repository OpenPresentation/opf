import { numberLocale, parseReference, resolveReference } from "@openpresentation/opf";
import { resolveSocialProfile } from "@openpresentation/opf/composition";
import { listCitations, listReferences, updateReference } from "./annotations.js";
import { listSwitchOptions } from "./switches.js";
import { intentObjects, intentStarters } from "./studio-intent.js";

const planning = { audience: "audiences", narrative: "narratives", purpose: "purposes", tone: "tones" };
const tagOf = value => typeof value === "string" ? value : value.bcp47;
const refOf = value => typeof value === "string" ? value : value.id;

export function intentSettings(deck, index, target, catalogs) {
  const { family, value, platform, owner } = target;
  if (!Object.hasOwn(intentStudios, family)) return {};
  if (family === "social-platform") return { owner, profile: resolveSocialProfile(platform, value[platform], owner) };
  if (family === "reference") {
    const note = listReferences(deck).find(item => item.id === value.id);
    return { note, citedOn: listCitations(deck).slides.filter(s => s.notes.includes(note?.number)).map(s => s.slideIndex + 1) };
  }
  if (family === "language") {
    const effective = deck.slides[index].language ?? deck.language;
    const tag = tagOf(effective);
    const entry = listSwitchOptions(deck, "languages").find(item => item.id === tag)?.record;
    return { language: effective, vocabulary: entry, numbers: numberLocale(tag) };
  }
  const id = refOf(value);
  const found = resolveReference(deck, planning[family], id, { catalogs });
  const guidance = { ...found?.record, ...(typeof value === "string" ? {} : value) };
  if (family !== "narrative") return { guidance, origin: found?.origin };
  const beats = guidance.beats ?? [];
  const coverage = beats.map(beat => ({ ...beat, slides: deck.slides.flatMap((slide, i) =>
    [slide.beat].flat().includes(beat.id) ? [i + 1] : []) }));
  return { guidance, coverage, origin: found?.origin };
}

export function intentSummary(deck, index, target, catalogs) {
  const { family, value } = target;
  const info = intentSettings(deck, index, target, catalogs);
  if (info.note) return info.citedOn.length ? "Source " + info.note.number + " · cited on " + info.citedOn.join(", ") : "No slide cites this source.";
  if (info.profile) return (target.owner === "speaker" ? "Speaker metadata · " : "Organization profile · ") + info.profile.text;
  if (info.language) return "Slide language " + tagOf(info.language) + " · " + info.numbers.system + " digits. Changing the tag keeps the written text.";
  if (info.coverage) return info.coverage.length ? info.coverage.filter(b => b.slides.length).length + " of " + info.coverage.length + " beats covered · " +
    info.coverage.map(b => b.name + " (" + (b.slides.join(", ") || "unused") + ")").join(" → ") : "Choose a narrative with beats.";
  const g = info.guidance;
  if (!g) return "";
  const detail = family === "audience" && g.attentionBudgetMinutes ? g.attentionBudgetMinutes + " minutes" : g.outcome || g.voiceCues?.[0] || g.summary;
  return ["Planning only", g.name || refOf(value), detail].filter(Boolean).join(" · ");
}

function controls(target, editor, select, fields, choose) {
  const { family, value, path, platform } = target;
  const deck = editor.getDocument();
  const index = editor.slideIndex ?? 0;
  const pointer = "/" + path.replaceAll(".", "/");
  const apply = patches => editor.session.applyPatch(patches, { rejectInvalid: true });
  const replace = next => apply([{ op: "replace", path: pointer, value: next }]);
  const options = dim => listSwitchOptions(deck, dim, { catalogs: editor.session.catalogs }).map(item => item.id);
  function picker(label, current, choices, update) {
    select(label, [...new Set([current, ...choices])], current, next => {
      if (next !== current) update(next);
    });
  }
  if (family === "language") {
    picker("Language tag", tagOf(value), options("languages"), tag =>
      replace(typeof value === "string" ? tag : { ...value, bcp47: tag }));
    fields?.([["name", "Language name", value.name], ["tag", "BCP-47 tag", tagOf(value)]], next => {
      const record = { ...(typeof value === "string" ? {} : value), bcp47: next.tag };
      if (next.name) record.name = next.name;
      else delete record.name;
      replace(Object.keys(record).length === 1 ? next.tag : record);
    });
    return;
  }
  if (family === "social-platform") {
    const parent = pointer.slice(0, pointer.lastIndexOf("/"));
    const occupied = intentObjects(deck, index, family).filter(item => item.path.startsWith(path.slice(0, -platform.length))).map(item => item.platform);
    picker("Platform", platform, options("socials").filter(id => !occupied.includes(id)), id =>
      apply([{ op: "remove", path: pointer }, { op: "add", path: parent + "/" + id, value: value[platform] }]));
    fields?.([["text", "Profile or handle", value[platform]]], next => {
      if (!next.text.trim()) throw new Error("Enter a profile or handle.");
      replace(next.text.trim());
    });
    return;
  }
  if (family === "reference") {
    const rich = Array.isArray(value.text);
    const runs = rich ? value.text : [value.text];
    const at = choose?.("Source run", runs.length) ?? 0;
    const run = runs[at];
    const text = typeof run === "string" ? run : run?.text;
    fields?.([...(typeof text === "string" ? [["text", "Source text", text]] : []), ["link", "Source link", value.link]], next => {
      const updated = typeof run === "string" ? next.text : { ...run, text: next.text };
      updateReference(editor.session, value.id, { ...(next.text ? { text: rich ? runs.with(at, updated) : updated } : {}), link: next.link || null });
    });
    return;
  }
  const current = refOf(value) || "Inline";
  const labels = { narrative: "Narrative plan", audience: "Audience record", purpose: "Purpose record", tone: "Tone record" };
  picker(labels[family], current, options(planning[family]), id =>
    replace(typeof value === "string" ? id : { ...value, id }));
  if (family === "narrative") {
    const beats = intentSettings(deck, index, target, editor.session.catalogs).coverage;
    if (!beats.length) return;
    const written = deck.slides[index].beat;
    const slot = Array.isArray(written) ? choose?.("Beat slot", written.length) ?? 0 : 0;
    const selected = Array.isArray(written) ? written[slot] : written;
    picker("Slide beat", selected ?? "Unassigned", beats.map(b => b.id), id => {
      const next = Array.isArray(written) ? written.with(slot, id) : id;
      apply([{ op: "add", path: "/slides/" + index + "/beat", value: next }]);
    });
    const beat = beats.find(b => b.id === selected);
    if (beat) fields?.([["name", "Beat name", beat.name], ["description", "Beat guidance", beat.description, true]], next => {
      const found = resolveReference(deck, "narratives", value, { catalogs: editor.session.catalogs });
      const custom = deck.catalogs?.custom ?? {};
      const plans = custom.narratives ?? {};
      let key = found.group === "custom" ? found.id : "my-" + found.id;
      if (found.group !== "custom") {
        let n = 1;
        while (Object.hasOwn(plans, key)) key = "my-" + found.id + "-" + ++n;
      }
      const record = Object.fromEntries(Object.entries(found.record).filter(([k]) => k !== "id" && k !== "$schema" && !k.startsWith("x-")));
      record.beats = record.beats.map(b => b.id === selected ? { ...b, name: next.name, description: next.description } : b);
      const catalogs = { ...deck.catalogs, custom: { ...custom, narratives: { ...plans, [key]: record } } };
      apply([{ op: "add", path: "/catalogs", value: catalogs }, { op: "replace", path: pointer, value: "custom:" + key }]);
    });
    return;
  }
  const record = typeof value !== "string" ? value : parseReference(value) ? { id: value } : { name: value };
  const entries = [["name", "Display name", record.name]];
  if (family === "purpose") entries.push(["outcome", "Desired outcome", record.outcome]);
  if (family === "audience") entries.push(["attentionBudgetMinutes", "Attention in minutes", record.attentionBudgetMinutes]);
  if (family === "tone") entries.push(["voiceCues", "Voice cues, one per line", record.voiceCues?.join("\n"), true]);
  fields?.(entries, next => {
    const result = { ...record };
    for (const [key, input] of Object.entries(next)) {
      if (!String(input).trim()) delete result[key];
      else if (key === "attentionBudgetMinutes") {
        if (!(Number(input) > 0 && Number.isFinite(Number(input)))) throw new Error("Enter a positive number of minutes.");
        result[key] = Number(input);
      } else result[key] = key === "voiceCues" ? input.split(/\r?\n/).filter(Boolean) : input;
    }
    replace(result);
  });
}

export const intentStudios = Object.fromEntries(Object.keys(intentStarters).map(kind => [
  kind, { kind, objects: (deck, index) => intentObjects(deck, index, kind), controls },
]));
