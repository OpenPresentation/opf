// FA-05: the preview resolves the color-scheme roles and link colors through core resolveColorRoles, the definition opf-pptx
// and the audit share (the cross-engine comparison is test/color-roles.mjs in opf-pptx). The designs name the gallery's `studio`
// theme and `cool-horizon` colour scheme, so the host catalog is registered (./catalog-harness.mjs).
import assert from 'node:assert/strict';
import { resolveColorRoles } from '@openpresentation/opf/composition';
import { defaultCatalog, toSvg } from './catalog-harness.mjs';

const cool = defaultCatalog.colorSchemes['cool-horizon'];
assert.ok(cool, 'the gallery cool-horizon colour scheme');
const fillOf = (svg, label) => {
  const found = new RegExp(`<(?:tspan|text)[^>]*? fill="(#[0-9A-Fa-f]{6})"[^>]*>${label}</(?:tspan|text)>`).exec(svg);
  assert.ok(found, `${label} run in the SVG`);
  return found[1].toUpperCase();
};
const one = (design, run) => toSvg({ design, slides: [{ title: 'T', subtitle: 'T', text: [run] }] }, 1);

// Slots set beside the id, on a light slide: every role ColorRef and the default text.
const light = { theme: 'studio', colorScheme: { id: 'cool-horizon', light2: '#EEEEDD', dark1: '#334455', dark2: '#556677', light1: '#FFF8E7', accent3: '#FF00AA' } };
// The studio theme's own background is light1, so that is the slide background the roles resolve against.
const lightRoles = resolveColorRoles({ ...cool, ...light.colorScheme }, { background: '#FFF8E7' });
assert.equal(lightRoles.dark, false);
for (const role of ['surface', 'text', 'textSecondary', 'background', 'accent']) {
  assert.equal(fillOf(one(light, { text: 'sample', color: role }), 'sample'), lightRoles[role].toUpperCase(), role);
}
assert.equal(fillOf(one(light, { text: 'sample' }), 'sample'), '#334455', 'dark1 is the default text color on a light slide');

// With no single-color background (a gradient) the scheme's light1 is the default slide background.
const gradient = { theme: 'studio', background: { type: 'gradient', gradient: { angle: 90, stops: [{ color: '#FFFFFF', position: 0 }, { color: '#EEEEEE', position: 1 }] } }, colorScheme: light.colorScheme };
assert.equal(fillOf(one(gradient, { text: 'sample', color: 'background' }), 'sample'), '#FFF8E7');

// A dark slide keeps readable light1 text whatever dark1 is; its surface is dark2 and its secondary text light2.
const dark = { theme: 'studio', background: '#10151C', colorScheme: { id: 'cool-horizon', dark1: '#334455', dark2: '#202A36', light2: '#8899AA' } };
const darkSvg = one(dark, { text: 'sample' });
assert.equal(fillOf(darkSvg, 'sample'), cool.light1.toUpperCase(), 'light1 is the text of a dark slide');
assert.equal(fillOf(one(dark, { text: 'sample', color: 'surface' }), 'sample'), '#202A36');
assert.equal(fillOf(one(dark, { text: 'sample', color: 'textSecondary' }), 'sample'), '#8899AA');
assert.equal(fillOf(one(dark, { text: 'sample', color: 'background' }), 'sample'), '#10151C', 'the background role is the slide background');

// Links: underlined, in the scheme hyperlink color; a run color wins; a hard-to-read link color takes the text color.
const linkDesign = { theme: 'studio', colorScheme: { id: 'cool-horizon', hyperlink: '#AA3311' } };
const link = one(linkDesign, { text: 'link', link: 'https://example.com' });
assert.equal(fillOf(link, 'link'), '#AA3311');
assert.match(link, /text-decoration="underline"[^>]*>link</);
assert.equal(fillOf(one(linkDesign, { text: 'link', link: 'https://example.com', color: '#C0FFEE' }), 'link'), '#C0FFEE');
assert.equal(fillOf(one({ theme: 'studio', background: '#011842', colorScheme: { id: 'cool-horizon', hyperlink: '#0000EE' } }, { text: 'link', link: 'https://example.com' }), 'link'), cool.light1.toUpperCase(), 'a dark blue link on a navy slide takes the slide text color');
const plain = one(linkDesign, { text: 'plain' });
assert.doesNotMatch(plain, /text-decoration="underline"/, 'text with no link is not underlined');

console.log('Color roles: preview roles, dark-slide text, background role and link colors follow core resolveColorRoles.');
