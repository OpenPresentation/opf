// The sample slide of every layout: what the layout previews (previews/layouts/ and previews/layouts-dark/) draw.
//
// DD-12: one invented subject for all 58 layouts, written as a real deck would be: the season report of the Brindle Coast
// Path Trust, a volunteer body that keeps a 96 km coastal footpath open. The trust, its places, its people and every
// number are invented. Each slide names its layout and fills the layout's regions with content of the kind the layout is
// for (groups, icons, metrics, sentences of real length, a photograph in every layout that has a picture region), at the
// density of a designed deck: 15 to 36 words on most slides. Nothing here sets a size, a color or a position: the layout
// record and the theme decide the look, so a preview shows what a deck gets by naming the layout.
//
// The same slide is drawn on two grounds: `studio` (the default theme, light) and `night` (the dark theme). The
// photographs are small copies of pictures of packages/photos (scripts/sample-photos/, written by
// scripts/build-sample-photos.mjs), embedded as data URIs so each preview stays one self-contained SVG.
//
// These slides are separate from the exhaustive filled/empty stability fixtures (scripts/gallery-stability-fixtures.mjs).
import { readFileSync } from 'node:fs';

const PHOTO_INDEX = JSON.parse(readFileSync(new URL('./sample-photos/index.json', import.meta.url), 'utf8'));
const PHOTOS = new Map(PHOTO_INDEX.photos.map((record) => [record.id, record]));
const dataUris = new Map();

/** The subject of the samples, for the preview index and the docs. */
export const SAMPLE_SUBJECT = 'Brindle Coast Path Trust: the 2026 season (an invented organization; every place, person and number is invented)';

/** The theme each ground is drawn on. */
export const SAMPLE_THEMES = Object.freeze({ light: 'studio', dark: 'night' });

/** An image block of a sample photograph: the small copy as a data URI, the record's alt text and its focal point for the cut. */
function photo(id, cut = 'landscape') {
  const record = PHOTOS.get(id);
  if (!record) throw new Error(`scripts/sample-photos has no photograph ${id}`);
  if (!dataUris.has(id)) dataUris.set(id, `data:image/jpeg;base64,${readFileSync(new URL(`./sample-photos/${record.file}`, import.meta.url)).toString('base64')}`);
  return { image: { src: dataUris.get(id), alt: record.alt, focus: record.focal[cut] } };
}

// One list entry with its explanation as the two roles of one entry (`list: [{ text, description }]`), not two lines of one string.
const entry = (text, description, extra = {}) => ({ list: [{ text, description, ...extra }] });
// A heading over a sentence under an icon, as one group.
const group = (icon, heading, body) => ({ icon, blocks: [{ text: heading }, { text: body }] });
// A board column: its heading over its cards.
const column = (heading, ...cards) => ({ blocks: [{ text: heading }, ...cards.map((text) => ({ text, surface: 'card' }))] });
const metric = (value, label, description, extra = {}) => ({ metric: { value, label, ...(description ? { description } : {}), ...extra } });

const WALKERS_BY_MONTH = { chart: {
  type: 'column',
  data: { columns: ['Month', { name: 'Walkers', format: '#,##0' }], rows: [['Apr', 3100], ['May', 4900], ['Jun', 6200], ['Jul', 8300], ['Aug', 9600], ['Sep', 5800], ['Oct', 3300]] },
  alt: 'Walkers counted at the four gates each month from April to October 2026: 3,100 in April, rising to 9,600 in August, then 3,300 in October.',
} };

/**
 * The sample slide of each layout: `{ title, subtitle?, blocks? }` (the layout is the key).
 */
const SLIDES = {
  cover: () => ({
    title: 'Ninety-six kilometers, kept by hand',
    subtitle: 'Brindle Coast Path Trust: the 2026 season',
    blocks: [{ region: 'media', ...photo('shore-in-fog') }],
  }),
  'cover-split': () => ({
    title: 'Walk it. Mend it. Hand it on.',
    subtitle: 'Brindle Coast Path Trust, season report 2026',
    blocks: [{ region: 'media', ...photo('kelp-coast-aerial', 'portrait') }],
  }),
  'cover-top': () => ({
    title: 'After the January storms',
    subtitle: 'Brindle Coast Path Trust: the winter repair plan',
    blocks: [{ region: 'media', ...photo('storm-over-meadow', 'portrait') }],
  }),
  'cover-middle': () => ({
    title: 'A harbor at each end of the path',
    subtitle: 'Brindle Coast Path Trust: report to the members, 2026',
    blocks: [{ region: 'media', ...photo('harbor-town-aerial', 'portrait') }],
  }),
  section: () => ({
    title: 'The path underfoot',
    subtitle: 'Part one: what fourteen wardens found on their monthly walks',
  }),
  'section-centered': () => ({
    title: 'What comes next',
    subtitle: 'Part four: the 2027 season',
  }),
  'section-picture': () => ({
    title: 'Where the feet go',
    subtitle: 'Part two: four gate counters, one season',
    blocks: [{ region: 'media', ...photo('sea-and-sky', 'portrait') }],
  }),
  agenda: () => ({
    title: 'This evening at the boat shed',
    blocks: [{ region: 'body', list: ['The season in numbers', 'What the January storms cost', 'Three repairs for 2027', 'How to adopt a kilometer'] }],
  }),
  'agenda-beside': () => ({
    title: 'This evening',
    blocks: [
      { region: 'body', list: ['The season in numbers', 'What the January storms cost', 'Three repairs for 2027', 'How to adopt a kilometer'] },
      { region: 'media', ...photo('wharf-shed', 'portrait') },
    ],
  }),
  statement: () => ({
    title: 'A path is not built once. It is kept open one Saturday at a time.',
    blocks: [{ region: 'body', text: 'Every kilometer of the Brindle coast is walked by its warden once a month.' }],
  }),
  closing: () => ({
    title: 'Adopt a kilometer this winter',
    blocks: [{ region: 'body', text: 'Working parties leave Skerry Harbor at nine on the first Saturday of every month.\nwardens@brindlepath.example' }],
  }),
  text: () => ({
    title: 'Why the path moved inland at Scar Cove',
    blocks: [
      { region: 'body', ...group('lucide:cloud-rain', 'What happened', 'The cliff lost four meters in the January storms.') },
      { region: 'body', ...group('lucide:route', 'What we did', 'The path now runs behind the old coastguard wall.') },
    ],
  }),
  list: () => ({
    title: 'What a warden checks each month',
    blocks: [{ region: 'body', list: [
      { text: 'Waymarks', description: 'Posts standing, arrows readable.', icon: 'lucide:signpost' },
      { text: 'Gates and stiles', description: 'Latches close; steps hold.', icon: 'lucide:fence' },
      { text: 'The tread', description: 'Water runs off, not down.', icon: 'lucide:footprints' },
      { text: 'The edges', description: 'Bramble cut back an arm\'s length.', icon: 'lucide:leaf' },
    ] }],
  }),
  'list-beside': () => ({
    title: 'What walkers told us',
    subtitle: 'From 618 cards left at the gates.',
    blocks: [{ region: 'body', list: [
      { text: 'Mark the tide times', description: 'Two fords close at high water.' },
      { text: 'Keep the old stiles', description: 'Make them safe, not new.' },
      { text: 'More benches facing the sea', description: 'Above all on the Tern Head climb.' },
    ] }],
  }),
  quote: () => ({
    title: 'From a warden\'s log',
    blocks: [{ region: 'body', quote: {
      text: 'I have walked my section two hundred times, and it has never been the same path twice.',
      attribution: 'Ines Calder',
      source: 'Warden, Scar Cove to Tern Head',
    } }],
  }),
  'two-column': () => ({
    title: 'Two ways around Scar Cove',
    blocks: [
      { region: 'first', ...entry('Along the cliff top', 'Keeps the sea in view, but needs 40 meters of fence.') },
      { region: 'second', ...entry('Behind the wall', 'Sheltered in a gale, and ready next week.') },
    ],
  }),
  'three-column': () => ({
    title: 'Three surfaces, three kinds of care',
    blocks: [
      { region: 'first', ...entry('Sand', 'Moves every winter. We re-stake the dune route each March.') },
      { region: 'second', ...entry('Stone', 'Lasts for centuries. Nine steps were reset this year.') },
      { region: 'third', ...entry('Timber', 'Rots in fifteen years. The Kell Wood boardwalk is next.') },
    ],
  }),
  pillars: () => ({
    title: 'Three rules of a working party',
    blocks: [
      { region: 'body', ...entry('Dry weeks only', 'Wet ground is hurt by the boots that mend it.', { icon: 'lucide:sun' }) },
      { region: 'body', ...entry('Six people, one lead', 'Enough hands to carry a stile.', { icon: 'lucide:users' }) },
      { region: 'body', ...entry('Leave no trace', 'Every tool and offcut goes home.', { icon: 'lucide:leaf' }) },
    ],
  }),
  comparison: () => ({
    title: 'A bridge or stepping stones at Otter Burn?',
    blocks: [
      { region: 'first', ...entry('Timber bridge', 'Open in a spate. Nine Saturdays to build; lasts fifteen years.') },
      { region: 'second', ...entry('Stepping stones', 'Closed part of each winter. Two Saturdays to set; last a lifetime.') },
      { region: 'aside', text: 'The wardens chose the bridge.' },
    ],
  }),
  process: () => ({
    title: 'How a repair gets done',
    blocks: [
      { region: 'body', ...entry('Report', 'A warden files what they saw, with a photograph.', { start: 1 }), numbering: 'numbers' },
      { region: 'body', ...entry('Survey', 'The path manager walks out and costs the job.', { start: 2 }), numbering: 'numbers' },
      { region: 'body', ...entry('Working party', 'Six volunteers and a dry Saturday.', { start: 3 }), numbering: 'numbers' },
    ],
  }),
  timeline: () => ({
    title: 'The Otter Burn bridge, from survey to opening',
    blocks: [
      { region: 'body', timeline: { events: [
        { when: 'March', what: 'Survey' },
        { when: 'May', what: 'Timber delivered' },
        { when: 'July', what: 'Deck laid' },
        { when: 'September', what: 'Opened' },
      ] } },
      { region: 'aside', text: 'Built by 31 volunteers over nine Saturdays.' },
    ],
  }),
  faq: () => ({
    title: 'Before you adopt a kilometer',
    blocks: [
      { region: 'body', ...entry('How long does it take?', 'Three hours a month: one walk, one report.') },
      { region: 'body', ...entry('Must I know the path?', 'No. You walk it twice with a guide.') },
      { region: 'body', ...entry('What if I find damage?', 'Report it. The working party repairs it.') },
    ],
  }),
  pyramid: () => ({
    title: 'What an open path rests on',
    blocks: [{ region: 'body', list: ['An open path', 'Seven repairs', '212 reports', 'A warden on every section'] }],
  }),
  'inverted-pyramid': () => ({
    title: 'From every report to this year\'s repairs',
    blocks: [{ region: 'body', list: ['212 reports', '64 surveyed', '19 costed', '7 repaired'] }],
  }),
  matrix: () => ({
    title: 'Which repairs come first',
    blocks: [{ region: 'body', list: ['Unsafe and busy', 'Unsafe and quiet', 'Worn and busy', 'Worn and quiet'] }],
  }),
  cycle: () => ({
    title: 'A warden\'s month',
    blocks: [{ region: 'body', list: ['Walk', 'Report', 'Repair', 'Check'] }],
  }),
  chevrons: () => ({
    title: 'From a report to a reopened path',
    blocks: [{ region: 'body', list: ['Report', 'Survey', 'Repair', 'Reopen'] }],
  }),
  'vertical-process': () => ({
    title: 'How a new warden starts',
    blocks: [{ region: 'body', list: ['Walk it twice with a guide', 'Take on the section', 'File a first report'] }],
  }),
  'org-chart': () => ({
    title: 'Who looks after what',
    blocks: [{ region: 'body', list: [{ text: 'Path manager', level: 0 }, { text: 'North wardens', level: 1 }, { text: 'South wardens', level: 1 }, { text: 'Working parties', level: 1 }] }],
  }),
  hierarchy: () => ({
    title: 'The path in sections',
    blocks: [{ region: 'body', list: [{ text: 'Brindle Coast Path', level: 0 }, { text: 'North', level: 1 }, { text: 'Harl dunes', level: 2 }, { text: 'Scar Cove', level: 2 }, { text: 'South', level: 1 }] }],
  }),
  venn: () => ({
    title: 'Where a repair is worth a Saturday',
    blocks: [{ region: 'body', list: ['Busy', 'Unsafe', 'Fixable by hand'] }],
  }),
  board: () => ({
    title: 'Repairs on the path this autumn',
    blocks: [
      { region: 'body', ...column('Planned', 'Route posts, Harl dunes', 'Cliff fence, Scar Cove') },
      { region: 'body', ...column('Under way', 'Boardwalk, Kell Wood', 'Steps, Tern Head') },
      { region: 'body', ...column('Finished', 'Stile, Otter Burn', 'Drain, Monks\' Stair', 'Gate, Skerry Harbor') },
    ],
  }),
  stairs: () => ({
    title: 'How a walker becomes a warden',
    blocks: [{ region: 'body', list: ['Walks the path', 'Reports damage', 'Joins a Saturday', 'Adopts a section'] }],
  }),
  hub: () => ({
    title: 'Everyone who keeps the path open',
    blocks: [{ region: 'body', list: ['Path trust', 'Wardens', 'Farmers', 'Council', 'Schools', 'Donors'] }],
  }),
  'nested-circles': () => ({
    title: 'Who walks the path, and who works on it',
    blocks: [{ region: 'body', list: [{ text: 'Walkers', description: '41,200 counted in 2026' }, { text: 'Members', description: '1,150 households' }, { text: 'Volunteers', description: '86 people' }] }],
  }),
  'linked-rings': () => ({
    title: 'Three groups, one open path',
    blocks: [{ region: 'body', list: ['Wardens', 'Farmers', 'Council'] }],
  }),
  converging: () => ({
    title: 'What goes into the repair plan',
    blocks: [{ region: 'body', list: ['Warden reports', 'Gate counts', 'Site surveys', 'Repair plan'] }],
  }),
  honeycomb: () => ({
    title: 'What a warden looks after',
    blocks: [{ region: 'body', list: ['Section', 'Gates', 'Signs', 'Steps', 'Drains', 'Hedges', 'Bridges'] }],
  }),
  path: () => ({
    title: 'The road to a reopened Scar Cove',
    blocks: [{ region: 'body', list: ['Survey', 'Permits', 'Timber', 'New steps', 'Reopening'] }],
  }),
  funnel: () => ({
    title: 'From a report to a finished repair',
    blocks: [{ region: 'body', list: ['212 reports', '64 surveyed', '19 costed', '7 repaired'] }],
  }),
  metrics: () => ({
    title: 'The 2026 season in three measures',
    design: { title: { align: 'center' } },
    blocks: [
      { region: 'body', ...metric('41,200', 'Walkers counted', 'Up 12% on 2025') },
      { region: 'body', ...metric('212', 'Warden reports', 'From all fourteen sections') },
      { region: 'body', ...metric('7', 'Repairs finished', 'One more than planned') },
      { region: 'aside', text: 'Walkers are counted at four gates from April to October.' },
    ],
  }),
  'metrics-beside': () => ({
    title: 'A season of Saturdays',
    subtitle: 'What 86 volunteers gave the path in 2026.',
    blocks: [
      { region: 'body', ...metric('1,940', 'Hours of work', 'A third more than last year') },
      { region: 'body', ...metric('27', 'Working parties', 'Only two were rained off') },
      { region: 'body', ...metric('3.4', 'Path resurfaced', 'Mostly on the Harl dunes', { unit: 'km' }) },
    ],
  }),
  numbers: () => ({
    title: 'The path in three numbers',
    blocks: [
      { region: 'body', ...metric('96', 'From Harlmouth to Tern Head', 'Five days at an easy pace', { unit: 'km' }) },
      { region: 'body', ...metric('14', 'Sections', 'Each with a warden of its own') },
      { region: 'body', ...metric('212', 'Steps on the Monks\' Stair', 'Cut in the fifteenth century') },
    ],
  }),
  scorecard: () => ({
    title: 'Against this season\'s targets',
    blocks: [
      { region: 'body', ...metric('13', 'Sections walked every month', 'Target: all 14') },
      { region: 'body', ...metric('91%', 'Reports answered in a week', 'Target: 90%') },
      { region: 'body', ...metric('7', 'Repairs finished', 'Target: 6') },
    ],
  }),
  image: () => ({
    title: 'Skerry Harbor, where the path begins',
    blocks: [{ region: 'media', ...photo('harbor-town-aerial'), caption: 'Mile zero is the slipway beside the boat shed.' }],
  }),
  'image-beside': () => ({
    title: 'The Monks\' Stair',
    blocks: [
      { region: 'media', ...photo('worn-stone-stairs') },
      { region: 'body', text: 'Two hundred and twelve steps, cut in the fifteenth century. We reset nine this year and replaced none.' },
    ],
  }),
  gallery: () => ({
    title: 'Sand, timber and leaf: three kinds of tread',
    blocks: [
      { region: 'body', ...photo('dune-ripples'), caption: 'The Harl dunes' },
      { region: 'body', ...photo('driftwood-grain'), caption: 'The Otter Burn boardwalk' },
      { region: 'body', ...photo('fallen-leaves'), caption: 'Kell Wood in October' },
    ],
  }),
  chart: () => ({
    title: 'Walkers peak in August, and the path wears with them',
    blocks: [
      { region: 'body', ...WALKERS_BY_MONTH },
      { region: 'aside', text: 'Counted at four gates: 41,200 walkers in all.' },
    ],
  }),
  'chart-beside': () => ({
    title: 'Scar Cove is the busiest gate',
    blocks: [
      { region: 'body', chart: {
        type: 'bar',
        data: { columns: ['Gate', { name: 'Walkers', format: '#,##0' }], rows: [['Scar Cove', 13800], ['Skerry Harbor', 11900], ['Tern Head', 9200], ['Harlmouth', 6300]] },
        dataLabels: 'all',
        alt: 'Walkers counted at each gate in 2026: Scar Cove 13,800, Skerry Harbor 11,900, Tern Head 9,200 and Harlmouth 6,300.',
      } },
      { region: 'aside', text: 'One walker in three passes Scar Cove. Next year\'s stone goes there first.' },
    ],
  }),
  'chart-under-title': () => ({
    title: 'Repairs cost more after every stormy winter',
    blocks: [
      { region: 'body', chart: {
        type: 'column',
        data: { columns: ['Winter', { name: 'Repair materials', format: '$#,##0' }], rows: [['2022', 4100], ['2023', 5200], ['2024', 4800], ['2025', 7900], ['2026', 11400]] },
        alt: 'Spending on repair materials after each winter: $4,100 in 2022, $5,200 in 2023, $4,800 in 2024, $7,900 in 2025 and $11,400 in 2026.',
        highlight: { categories: ['2026'] },
      } },
      { region: 'aside', ...metric('$11,400', 'Spent on materials in 2026', 'Almost three times the 2022 figure') },
      { region: 'aside', text: 'Two of the five winters brought gales over 90 km/h.' },
    ],
  }),
  table: () => ({
    title: 'Four sections that need work in 2027',
    blocks: [
      { region: 'body', table: {
        columns: ['Section', 'What is wrong', { name: 'Materials', format: '$#,##0' }],
        rows: [['Harl dunes', 'Route posts buried', 400], ['Kell Wood', 'Boardwalk rotting', 6800], ['Scar Cove', 'Cliff fence missing', 1900], ['Tern Head', 'Steps washed out', 2300]],
      } },
      { region: 'aside', text: 'Materials only: the labor is given.' },
    ],
  }),
  'table-beside': () => ({
    title: 'Where the 2026 budget went',
    blocks: [
      { region: 'body', table: {
        columns: ['Spent on', { name: 'Amount', format: '$#,##0' }],
        rows: [['Timber and stone', 14200], ['Tools and repairs to them', 3100], ['Gate counters', 2400], ['Training and insurance', 1900]],
      } },
      { region: 'aside', text: 'Two dollars in three bought timber and stone. Nobody was paid to carry them.' },
    ],
  }),
  code: () => ({
    title: 'How a gate counter reports',
    blocks: [
      { region: 'body', code: { language: 'javascript', source: '// Out and back trips the gate twice.\nfunction walkers(passes) {\n  const back = passes.filter(isInbound);\n  return passes.length - back.length;\n}' } },
      { region: 'aside', text: 'Each gate logs every pass. We count a walker once, on the way out.' },
    ],
  }),
  hero: () => ({
    title: 'One storm closed four sections',
    blocks: [
      { region: 'lead', ...metric('11', 'to reopen all four', undefined, { unit: 'days' }) },
      { region: 'body', list: [
        { text: 'Sixty fallen trees cleared', icon: 'lucide:axe' },
        { text: 'Two stiles rebuilt', icon: 'lucide:hammer' },
        { text: 'Forty volunteers, three weekends', icon: 'lucide:users' },
      ] },
      { region: 'media', ...photo('storm-over-meadow', 'portrait') },
    ],
  }),
  dashboard: () => ({
    title: 'The season at a glance',
    blocks: [
      { region: 'lead', ...metric('41,200', 'Walkers counted') },
      { region: 'lead', ...metric('212', 'Warden reports') },
      { region: 'lead', ...metric('1,940', 'Volunteer hours') },
      { region: 'body', chart: { ...WALKERS_BY_MONTH.chart, type: 'line' } },
      { region: 'body', table: { columns: ['Gate', { name: 'Walkers', format: '#,##0' }], rows: [['Scar Cove', 13800], ['Skerry Harbor', 11900], ['Tern Head', 9200], ['Harlmouth', 6300]] } },
    ],
  }),
  tiles: () => ({
    title: 'What the season gave the path',
    blocks: [
      { region: 'lead', ...metric('41,200', 'Walkers counted', 'Up 12% on 2025') },
      { region: 'second', ...metric('86', 'Volunteers') },
      { region: 'third', ...metric('7', 'Repairs finished') },
      { region: 'body', text: 'August was the busiest month at all four gates.' },
    ],
  }),
  team: () => ({
    title: 'Three people to know',
    blocks: [
      { region: 'body', ...entry('Ines Calder', 'Path manager\nWalks every section once a season.') },
      { region: 'body', ...entry('Tomas Reyle', 'Lead warden, north\nKeeps the route across the dunes.') },
      { region: 'body', ...entry('Wren Okafor', 'Working parties\nBrings the tools and the soup.') },
    ],
  }),
  logos: () => ({
    title: 'With thanks to those who paid for the stone',
    blocks: ['Harlmouth Parish', 'Tern Head Light Trust', 'Skerry Boatyard', 'Kell Wood Estate'].map((text) => ({ region: 'body', text })),
  }),
};

/** The ids of the photographs a layout's sample shows, in slide order (empty when it shows none). */
export function samplePhotos(id) {
  const slide = SLIDES[id]?.();
  const ids = [];
  for (const block of slide?.blocks ?? []) {
    if (!block.image) continue;
    const found = [...dataUris].find(([, uri]) => uri === block.image.src);
    if (found) ids.push(found[0]);
  }
  return ids;
}

/** The record of a sample photograph (scripts/sample-photos/index.json): license, author, source page, sizes. */
export function samplePhotoRecord(id) {
  return PHOTOS.get(id);
}

/**
 * The sample deck of a layout: one slide that names the layout, on the theme of the ground (`light`: studio, `dark`: night).
 * The content is the same on both grounds.
 */
export function editorialDeck(id, record, { ground = 'light' } = {}) {
  const theme = SAMPLE_THEMES[ground];
  if (!theme) throw new Error(`unknown ground ${ground}: use light or dark`);
  const authored = SLIDES[id]?.();
  // A layout with no authored sample yet shows its name; test/editorial-previews.test.mjs fails until one is written.
  const slide = { layout: id, ...(authored ?? { title: record?.name ?? id }) };
  return {
    name: `Layout sample ${id}`,
    description: `Sample slide of the ${id} layout. ${SAMPLE_SUBJECT}.`,
    language: 'en-US',
    design: { theme },
    slides: [slide],
  };
}

/** Whether a layout has an authored sample. */
export function hasSample(id) {
  return Object.hasOwn(SLIDES, id);
}
