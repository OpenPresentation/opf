// DD-08: the starter deck, the one source for `opf create`, the MCP server's `open_editor` and the first-deck tutorial.
// Seven slides on the default theme that name a layout and nothing else: no colors, sizes, header or footer. The words say what
// goes where, so a person or a model replaces them; the sample numbers and the chart data are stand-ins too.
//
// The first three slides show a photograph each. Core bundles no photographs: the deck names their public copies on media.opf.gallery
// (@openpresentation/photos, CC0 or public domain). Without a connection their places stay empty and the words stand as they are.
import type { Presentation } from "./types.js";

/** What a starter deck is named when the caller gives no name. */
export const STARTER_NAME = "Untitled presentation";

/** The cover title of a starter deck when the caller gives none: it says how long a title should be. */
export const STARTER_TITLE = "Your title in two to five words";

/** The photographs of the starter: the unchanged files of packages/photos, with the alt text and the focal point of their records. */
const photo = (file: string, alt: string, x: number, y: number) => ({ image: { src: `https://media.opf.gallery/starter-photos/${file}.jpg`, alt, focus: { x, y } } });
const DUNES = () => photo("dunes-below-peaks.335f8b0a6740", "Sunset light on dunes and snowy peaks under pink clouds.", 0.3, 0.45);
const STAIRS = () => photo("worn-stone-stairs.facfba0d2892", "Worn stone steps curving up through a medieval passage.", 0.4, 0.55);
const LEAF = () => photo("leaf-veins.15141c2153a4", "A large green leaf with a pale midrib and fine veins, filling the frame.", 0.5, 0.5);

export interface StarterDeckOptions {
  /** The deck's name. Default: `title` when one is given, else "Untitled presentation". */
  name?: string;
  /** The cover slide's title. Default: words that say what a title is. */
  title?: string;
  /** The deck's BCP 47 language. Default "en-US". The placeholder words are English whatever the language. */
  language?: string;
  /** False leaves the three photographs out, for a host that cannot load pictures from the web. Default true. */
  pictures?: boolean;
}

/**
 * A new starter deck: cover, agenda, one idea, numbers, a chart with its takeaway, a statement and a closing slide, on the
 * `studio` theme. Every call returns a new object. It has no `id`: whoever stores the deck gives it one.
 */
export function starterDeck(options: StarterDeckOptions = {}): Presentation {
  const name = options.name ?? options.title ?? STARTER_NAME;
  const title = options.title ?? STARTER_TITLE;
  const pictures = options.pictures !== false;
  const deck = {
    $schema: "https://openpresentation.org/schema/opf/v1",
    name,
    language: options.language ?? "en-US",
    design: { theme: "studio" },
    slides: [
      { id: "cover", layout: "cover", title, subtitle: "One line that says who this is for and what they will decide", ...(pictures ? { blocks: [DUNES()] } : {}) },
      {
        id: "agenda",
        layout: "agenda-beside",
        title: "What this talk covers",
        blocks: [
          {
            region: "body",
            list: [
              { text: "Where things stand", description: "The situation, in one line" },
              { text: "What you found", description: "The evidence, in a few numbers" },
              { text: "What comes next", description: "The decision you ask for" },
            ],
          },
          ...(pictures ? [STAIRS()] : []),
        ],
      },
      {
        id: "idea",
        layout: "hero",
        title: "State one idea as a sentence",
        blocks: [
          { region: "lead", text: "Explain it in one or two short sentences, reason first." },
          { region: "body", list: ["An example the audience already knows", "A fact that supports it", "What changes if it is true"] },
          ...(pictures ? [LEAF()] : []),
        ],
      },
      {
        id: "numbers",
        layout: "numbers",
        title: "Three numbers that prove the idea",
        blocks: [
          { region: "body", metric: { value: "48%", label: "What it measures", description: "What it is compared with" } },
          { region: "body", metric: { value: "3.2x", label: "A second measure", description: "The period that it covers" } },
          { region: "body", metric: { value: "120", label: "A third measure", description: "The source it comes from" } },
        ],
      },
      {
        id: "chart",
        layout: "chart-beside",
        title: "Say what the chart shows, not what it is",
        blocks: [
          {
            chart: {
              type: "column",
              data: { columns: ["Period", "Your measure"], rows: [["Q1", 24], ["Q2", 31], ["Q3", 38], ["Q4", 52]] },
              alt: "A sample column chart: your measure rises from 24 in Q1 to 52 in Q4.",
            },
          },
          { text: "Write the one thing to take from the chart. Leave the rest to the bars." },
        ],
      },
      {
        id: "statement",
        layout: "statement",
        title: "The sentence your audience should repeat after the talk",
        subtitle: "Keep it short enough that anyone can say it aloud in a single breath.",
      },
      {
        id: "closing",
        layout: "closing",
        title: "Ask for one thing",
        blocks: [{ region: "body", text: "Say who does what, and by when. Then say how to reach you.\nyour.name@example.com" }],
      },
    ],
  };
  return deck as unknown as Presentation;
}
