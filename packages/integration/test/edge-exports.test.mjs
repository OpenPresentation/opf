// CE-02, CE-03 (opf#1965): PNG, PDF and PowerPoint files made on an edge server. The Worker of support/edge-exports-worker.mjs runs in
// the real `workerd`, with the engines a Worker imports and the fonts served from a folder; each file is compared with the one Node
// makes. OPF_REQUIRE_WORKERD=1 (set in CI) turns "no workerd binary for this platform" into a failure.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gallery } from '@openpresentation/gallery';
import { convert, open, stringify } from '@openpresentation/opf';
import { copyPreviewFonts } from '@openpresentation/opf-render/preview-fonts-node';
import { build } from 'esbuild';
import sharp from 'sharp';
import { startWorker, workerd } from '../../javascript/test/support/workerd.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const examples = path.resolve(here, '../../../examples');
const catalogs = [gallery];
const available = workerd() !== undefined;
if (!available && process.env.OPF_REQUIRE_WORKERD) throw new Error('OPF_REQUIRE_WORKERD is set, but the workerd package has no binary for this platform.');

const example = (name) => JSON.parse(readFileSync(path.join(examples, `${name}.opf.json`), 'utf8'));
// Native charts; weights that are faces of their own; a face family's middle weights; other scripts and right to left; pictures.
const DECKS = ['kinds/chart', 'technical/typography', 'technical/duration-timeline', 'technical/multilingual-slides', 'kinds/picture-text'];

/** The files a deck names, by the name it uses. */
function picturesOf(deck, folder) {
	const pictures = {};
	const visit = (value) => {
		if (typeof value === 'string' && /^[^:]+\.(?:png|jpe?g|webp|gif|svg)$/i.test(value)) pictures[value] = readFileSync(path.join(folder, value)).toString('base64');
		else if (value && typeof value === 'object') Object.values(value).forEach(visit);
	};
	visit(deck);
	return pictures;
}

/** What was found, less where a face came from: Node names its file. */
const said = (findings) => JSON.parse(JSON.stringify(findings), (key, value) => (key === 'origin' ? undefined : value));

describe('exports in workerd', { skip: available ? false : 'workerd has no binary for this platform' }, () => {
	let worker, fonts;
	const post = async (body) => {
		const response = await fetch(worker.url, { method: 'POST', body: JSON.stringify(body) });
		assert.equal(response.status, 200, worker.log());
		return response.json();
	};
	const made = async (body) => {
		const answer = await post(body);
		assert.equal(answer.error, undefined, answer.error && `${answer.error.code}: ${answer.error.message}\n${answer.error.stack}`);
		return { ...answer, files: answer.files?.map((file) => ({ ...file, bytes: Buffer.from(file.bytes, 'base64') })) };
	};
	const wasm = (specifier, from) => readFileSync(createRequire(from).resolve(specifier));

	before(async () => {
		fonts = mkdtempSync(path.join(tmpdir(), 'opf-edge-fonts-'));
		const { missing } = copyPreviewFonts({ outDir: fonts, scripts: 'all' });
		assert.deepEqual(missing, []);
		const bundle = await build({
			entryPoints: [path.join(here, 'support', 'edge-exports-worker.mjs')],
			bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', mainFields: ['browser', 'module', 'main'], conditions: ['workerd', 'worker', 'browser'],
			write: false, logLevel: 'silent',
			// A Worker's WebAssembly is uploaded beside its script, compiled.
			plugins: [{ name: 'wasm', setup: (step) => step.onResolve({ filter: /\.wasm$/ }, ({ path: file }) => ({ path: path.basename(file), external: true })) }],
		});
		const render = createRequire(import.meta.url).resolve('@openpresentation/opf-render/raster.wasm');
		worker = await startWorker({ script: bundle.outputFiles[0].text, assets: fonts, wasm: { 'raster.wasm': readFileSync(render), 'harfbuzz.wasm': wasm('harfbuzzjs/dist/harfbuzz.wasm', render) } });
	});
	after(async () => {
		await worker?.stop();
		if (fonts) rmSync(fonts, { recursive: true, force: true });
	});

	for (const name of DECKS) {
		it(`${name}: PNG, PDF and PowerPoint files are Node's`, async () => {
			const deck = example(name), assetDir = path.dirname(path.join(examples, name));
			for (const format of ['png', 'pdf', 'pptx']) {
				const [expected, actual] = await Promise.all([convert(deck, { format, catalogs, assetDir }), made({ deck, pictures: picturesOf(deck, assetDir), options: { format } })]);
				assert.deepEqual(actual.files.map((file) => file.name), expected.files.map((file) => file.name), format);
				for (const [index, file] of expected.files.entries()) assert.ok(Buffer.from(file.bytes).equals(actual.files[index].bytes), `${format} ${file.name} differs from Node's`);
				assert.deepEqual(said(actual.findings), said(expected.findings), format);
			}
		});
	}

	it('the words of a logo that names a font nobody holds are drawn as Node draws them', async () => {
		const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><text x="20" y="60" font-family="Arial" font-size="40" font-weight="700">Acme</text></svg>';
		const deck = { name: 'Logo', design: { theme: 'studio' }, slides: [{ title: 'Logo', image: { src: `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`, alt: 'Acme' } }] };
		for (const format of ['png', 'pdf', 'pptx']) {
			const [expected, actual] = await Promise.all([convert(deck, { format, catalogs }), made({ deck, options: { format } })]);
			assert.ok(Buffer.from(expected.files[0].bytes).equals(actual.files[0].bytes), format);
		}
	});

	it('a PowerPoint file held in memory opens as the deck Node reads from it', async () => {
		const { files } = await convert(example('kinds/chart'), { format: 'pptx', catalogs });
		const { deck } = await made({ bytes: Buffer.from(files[0].bytes).toString('base64'), open: true });
		assert.deepEqual(deck, JSON.parse(JSON.stringify(await open(files[0].bytes, { catalogs }))));
		const { files: [json] } = await made({ bytes: Buffer.from(files[0].bytes).toString('base64'), options: { format: 'json' } });
		assert.equal(JSON.parse(json.bytes.toString()).slides.length, deck.slides.length);
	});

	it('YAML and Markdown bytes say what they are', async () => {
		const deck = example('kinds/statement'), expected = (await convert(deck, { format: 'pdf', catalogs })).files[0].bytes;
		for (const from of ['yaml', 'json']) {
			const { files } = await made({ bytes: Buffer.from(stringify(deck, { format: from })).toString('base64'), options: { format: 'pdf', from } });
			assert.ok(files[0].bytes.equals(Buffer.from(expected)), from);
		}
		const { files } = await made({ bytes: Buffer.from('# One slide\n\nAnd its text.\n').toString('base64'), options: { format: 'png', from: 'markdown' } });
		assert.equal(files.length, 1);
	});

	it('a WebP picture reaches the PowerPoint file', async () => {
		const webp = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#2874a6' } }).webp({ lossless: true }).toBuffer();
		const deck = { slides: [{ title: 'A picture', image: { src: 'photo.webp', alt: 'A blue field' } }] };
		const { findings } = await made({ deck, pictures: { 'photo.webp': webp.toString('base64') }, options: { format: 'pptx' } });
		assert.deepEqual(findings.filter((finding) => /asset|image|picture/.test(finding.ruleId)), []);
	});

	it('a picture nobody supplies is reported, and what needs a disk says so', async () => {
		const { findings } = await made({ deck: { slides: [{ title: 'A picture', image: { src: 'photo.png', alt: 'A field' } }] }, options: { format: 'png' } });
		assert.ok(findings.some((finding) => /unresolved-asset|asset-/.test(finding.ruleId)), JSON.stringify(findings));
		for (const format of ['html', 'mp4']) assert.equal((await post({ deck: example('kinds/chart'), options: { format } })).error?.code, 'node-only', format);
	});
});
