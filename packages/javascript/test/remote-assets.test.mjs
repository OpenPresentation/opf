// opf#1865: files at https addresses, downloaded for an export, and what an address in a deck cannot reach.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// esbuild is tsup's dependency, not core's own: resolve it through tsup.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('tsup'))('esbuild');

const dir = mkdtempSync(path.join(tmpdir(), 'opf-remote-'));
let remote, server, port, seen = [];
before(async () => {
  const outfile = path.join(dir, 'remote-assets.mjs');
  await build({ entryPoints: [fileURLToPath(new URL('../src/node/remote-assets.ts', import.meta.url))], outfile, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  remote = await import(pathToFileURL(outfile).href);
  server = createServer((request, response) => {
    seen.push(request);
    const send = (status, headers, body = '') => { response.writeHead(status, headers); response.end(body); };
    if (request.url === '/orbit.png') return send(200, { 'content-type': 'image/png; charset=binary' }, 'picture');
    if (request.url === '/moved') return send(302, { location: '/orbit.png' });
    if (request.url === '/insecure') return send(302, { location: 'http://cdn.example/orbit.png' });
    if (request.url === '/inside') return send(302, { location: 'https://169.254.169.254/latest/meta-data' });
    if (request.url === '/loop') return send(302, { location: '/loop' });
    if (request.url === '/declared-large') return send(200, { 'content-length': '5000' }, Buffer.alloc(5000));
    if (request.url === '/streamed-large') { response.writeHead(200); response.write(Buffer.alloc(900)); response.write(Buffer.alloc(900)); return response.end(); }
    if (request.url === '/cut') { response.writeHead(200, { 'content-length': '100' }); response.write('part'); return setTimeout(() => response.destroy(), 20); }
    if (request.url === '/slow') return undefined;
    return send(404, {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});
after(() => { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true }); });

// The real code, with the request sent as plain http to the local server, whose address stands for a public one.
const request = (url, options, callback) => httpRequest({ ...options, host: url.hostname, port, path: url.pathname, headers: { ...options.headers, host: url.host } }, callback);
const local = { maxBytes: 1000, resolve: async () => ['127.0.0.1'], allowed: (address) => address === '127.0.0.1', request };
const get = (address, options = {}) => remote.fetchRemote(address, { ...local, ...options });

test('a file is downloaded, through a redirect too, without cookies or a referrer', async () => {
  seen = [];
  const file = await get('https://cdn.example/moved');
  assert.deepEqual([Buffer.from(file.bytes).toString(), file.mediaType, file.url], ['picture', 'image/png', 'https://cdn.example/orbit.png']);
  assert.deepEqual([seen[0].headers.cookie, seen[0].headers.referer, seen[0].headers.authorization], [undefined, undefined, undefined]);
});

test('only https, on the first address and on a redirect, and no user name in it', async () => {
  await assert.rejects(get('http://cdn.example/orbit.png'), /only https/);
  await assert.rejects(get('file:///etc/passwd'), /only https/);
  await assert.rejects(get('https://user:secret@cdn.example/orbit.png'), /user name or password/);
  await assert.rejects(get('https://cdn.example/insecure'), /redirects to an address that is not https/);
  await assert.rejects(get('https://cdn.example/loop'), /too many times/);
});

test('no address inside a private network, by number, by name or by redirect', async () => {
  for (const address of ['127.0.0.1', '10.0.0.5', '172.20.1.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:10.0.0.1', '::ffff:8.8.8.8', '64:ff9b::a00:1', '2002:a00:1::', '2001:db8::1'])
    assert.equal(remote.isPublicAddress(address), false, address);
  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(remote.isPublicAddress(address), true, address);
  const never = () => { throw new Error('a request was sent'); };
  for (const host of ['127.0.0.1', '2130706433', '0x7f.1', '[::1]', '[::ffff:127.0.0.1]', '192.168.1.1'])
    await assert.rejects(remote.fetchRemote(`https://${host}/x.png`, { maxBytes: 1000, request: never }), /not on the public internet/, host);
  await assert.rejects(remote.fetchRemote('https://inside.example/x.png', { maxBytes: 1000, request: never, resolve: async () => ['8.8.8.8', '10.0.0.1'] }), /not on the public internet/);
  await assert.rejects(get('https://cdn.example/inside'), /169\.254\.169\.254 is not on the public internet/);
});

test('the connection goes to the address that was checked, however often the name is asked', async () => {
  let asked = 0;
  await get('https://cdn.example/orbit.png', { resolve: async () => (asked++ ? ['10.0.0.1'] : ['127.0.0.1']) });
  assert.equal(asked, 1);
});

test('the size, the answer and the time are limited', async () => {
  await assert.rejects(get('https://cdn.example/declared-large'), /larger than/);
  await assert.rejects(get('https://cdn.example/streamed-large'), /larger than/);
  await assert.rejects(get('https://cdn.example/none.png'), /answered 404/);
  await assert.rejects(get('https://cdn.example/cut'), /stopped before the end/);
  await assert.rejects(get('https://cdn.example/slow', { idle: 60 }), /stopped answering/);
  await assert.rejects(get('https://gone.example/x.png', { resolve: async () => { throw new Error('ENOTFOUND'); } }), /gone\.example was not found/);
  await assert.rejects(get('https://cdn.example/slow', { signal: AbortSignal.timeout(60) }), (error) => /abort|timeout/i.test(error.name));
});
