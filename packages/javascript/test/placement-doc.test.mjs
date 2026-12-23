// docs/placement.md ("Placing things on a slide"): every JSON example is a slide that parses and validates with no error, and the page
// keeps its own word rules (no "along" or "across", no "space between", "cell" only for tables and the 3 x 3 grid).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validate } from '../dist/index.js';

const page = readFileSync(new URL('../../../docs/placement.md', import.meta.url), 'utf8');
const examples = [...page.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1]);

test('every JSON example of the placement page is a valid slide', () => {
  assert.ok(examples.length >= 10, `the page has its examples (${examples.length})`);
  for (const [index, source] of examples.entries()) {
    const slide = JSON.parse(source);
    const errors = validate({ language: 'en', slides: [slide] }).findings.filter((finding) => finding.severity === 'error');
    assert.deepEqual(errors.map((finding) => `${finding.ruleId} ${finding.path} ${finding.message}`), [], `example ${index + 1} (${slide.title})`);
  }
});

test('the placement page keeps its word rules', () => {
  const prose = page.replace(/```[\s\S]*?```/g, '');
  assert.doesNotMatch(prose, /\b(along|across)\b/i, 'no sentence needs along or across');
  assert.doesNotMatch(prose, /space between/i, '"gap" names the distance between blocks');
  for (const line of prose.split('\n').filter((entry) => /\bcells?\b/i.test(entry))) assert.match(line, /table|3 x 3 grid/, `"cell" only for tables and the 3 x 3 grid: ${line}`);
});
