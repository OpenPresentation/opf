import {resolveSlideContext} from '@openpresentation/opf';
import {composeLayoutAreas, composeSlide} from '@openpresentation/opf/composition';
import {gallery} from '@openpresentation/gallery';
const square = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
for (const id of ['agenda-beside', 'agenda', 'list-beside', 'section-picture']) {
  const record = gallery.layouts[id];
  const deck = {name: 'B', catalogs: {custom: {layouts: gallery.layouts}}, design: {footer: {start: {text: 'Board review'}, end: {text: '{{slide.number}}'}}},
    slides: [{layout: id, title: `${record.name} slide`, subtitle: 'Subtitle', blocks: [{image: {src: square}, placement: {edge: 'start', size: 0.2}}, {items: ['Alpha', 'Beta', 'Gamma']}]}]};
  const ctx = resolveSlideContext(deck, 0, {});
  const g = composeSlide(ctx.slide, {...ctx.options, recompose: false, fill: false});
  const r = Object.fromEntries(g.regions.map(x => [x.name, x.box]));
  const titleItem = g.items.filter(i => i.field === 'title' || i.field === 'subtitle').map(i => [i.field, Math.round(i.box?.y ?? i.y), Math.round(i.box?.height ?? i.height)]);
  console.log(id, 'slide regions', JSON.stringify(r), JSON.stringify(titleItem), 'titleArea', JSON.stringify(g.titleArea ?? g.areas?.find?.(a => a.name === 'title')?.box));
}
