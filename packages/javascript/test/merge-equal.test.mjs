import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeEqualDeclarations } from '../scripts/merge-equal.mjs';

const run = (source) => new Function('const exports = {};' + source + '\nreturn exports;')();

test('equal functions are kept once, with the constants they read', () => {
	const source = `const limit0 = [1, 2]; const limit1 = [1, 2]; const limit2 = [1, 3];
function check0(value) { check0.errors = value > limit0[1] ? ["too high"] : null; return check0.errors === null; }
check0.evaluated = { props: true };
function check1(value) { check1.errors = value > limit1[1] ? ["too high"] : null; return check1.errors === null; }
check1.evaluated = { props: true };
function check2(value) { check2.errors = value > limit2[1] ? ["too high"] : null; return check2.errors === null; }
check2.evaluated = { props: true };
exports.a = check0; exports.b = check1; exports.c = check2;`;
	const merged = mergeEqualDeclarations(source), after = run(merged.source);
	assert.deepEqual([merged.before, merged.after], [6, 4]);
	assert.equal(after.a, after.b);
	assert.notEqual(after.a, after.c);
	assert.deepEqual([after.a(3), after.a.errors, after.c(3), after.c.errors], [false, ['too high'], true, null]);
	assert.deepEqual(after.b.evaluated, { props: true });
});

test('what a function is given after its declaration keeps it apart', () => {
	const merged = mergeEqualDeclarations('function a0() { return 1; } a0.evaluated = 1; function a1() { return 1; } a1.evaluated = 2; exports.a = a0; exports.b = a1;');
	assert.equal(merged.after, 2);
	assert.deepEqual([run(merged.source).a.evaluated, run(merged.source).b.evaluated], [1, 2]);
});

test('functions that call each other in a circle are merged, and only when the whole circle is equal', () => {
	const circle = (tag, end) => `function odd${tag}(n) { return n === 0 ? ${end} : even${tag}(n - 1); } function even${tag}(n) { return n === 0 ? "even" : odd${tag}(n - 1); } exports.odd${tag} = odd${tag};`;
	const same = mergeEqualDeclarations(circle(0, '"odd"') + circle(1, '"odd"')), other = mergeEqualDeclarations(circle(0, '"odd"') + circle(1, '"no"'));
	assert.equal(same.after, 2);
	assert.equal(other.after, 4, 'a difference anywhere in the circle keeps all of it apart');
	assert.deepEqual([run(same.source).odd1(5), run(other.source).odd1(5), run(other.source).odd1(4)], ['even', 'even', 'no']);
});

test('a property with the name of a declaration is not taken for it, and code it cannot read stops the build', () => {
	const merged = mergeEqualDeclarations('const x0 = 1; const x1 = 1; exports.v = { x1: x0 }.x1; exports.w = "x1";');
	assert.deepEqual({ ...run(merged.source) }, { v: 1, w: 'x1' });
	assert.throws(() => mergeEqualDeclarations('const x0 = 1; exports.v = { x0 };'), /shorthand/);
	assert.throws(() => mergeEqualDeclarations('const x0 = 1; function f(x0) { return x0; }'), /declared again/);
	assert.throws(() => mergeEqualDeclarations('let x0 = 1;'), /not one constant/);
});
