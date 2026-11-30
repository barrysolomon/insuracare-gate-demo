import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './index.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(repo, 'apps', 'web');
let server, base;
before(async () => {
  server = await startServer({ port: 0, root, settingsFile: path.join(repo, 'server/data/settings.json'), quiet: true });
  base = `http://localhost:${server.address().port}`;
});
after(() => new Promise((r) => { server.close(r); server.closeAllConnections(); }));

test('serves /v1/ index.html', async () => {
  const r = await fetch(base + '/v1/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(await r.text(), /quoteForm/);
});
test('serves pdf and docx with right types', async () => {
  const p = await fetch(base + '/documents/premium-invoice-2026-09.pdf');
  assert.equal(p.headers.get('content-type'), 'application/pdf');
  const d = await fetch(base + '/documents/premium-invoice-2026-09.docx');
  assert.equal(d.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
});
test('no caching', async () => {
  const r = await fetch(base + '/v1/');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
test('refuses paths outside the repo root', async () => {
  // fetch() normalises "/../", so send the raw request path over http.
  const rawGet = (p) => new Promise((resolve, reject) => {
    http.get({ host: 'localhost', port: server.address().port, path: p }, (r) => {
      r.resume(); r.on('end', () => resolve(r.statusCode));
    }).on('error', reject);
  });
  for (const p of ['/..%2F..%2Fetc/passwd', '/../package.json', '/%2e%2e/package.json']) {
    assert.notEqual(await rawGet(p), 200, p);
  }
});
test('hides dotfiles', async () => {
  assert.equal((await fetch(base + '/.env')).status, 404);
});
test('api health', async () => {
  const r = await fetch(base + '/api/health');
  assert.deepEqual(await r.json(), { ok: true });
});
test('unknown api route is json 404', async () => {
  const r = await fetch(base + '/api/nope');
  assert.equal(r.status, 404);
  assert.ok(Array.isArray((await r.json()).errors));
});

const raw = (p, method = 'GET', body) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: server.address().port, path: p, method }, (r) => {
    let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: b }));
  });
  req.on('error', reject);
  if (body) req.write(body);
  req.end();
});

test('directory without trailing slash redirects', async () => {
  const r = await raw('/v1?x=1');
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, '/v1/?x=1');
});
test('denies internal top-level dirs', async () => {
  for (const p of ['/server/app.mjs', '/logs/', '/node_modules/jspdf/package.json', '/scripts/verify.mjs', '/ai-notes/', '/scratchpad.md']) {
    assert.equal((await raw(p)).status, 404, p);
  }
  assert.equal((await raw('/vendor/jspdf.umd.min.js')).status, 200);
});
test('deny list is case-insensitive and path-normalised', async () => {
  for (const p of ['/SERVER/app.mjs', '/Node_Modules/jspdf/package.json', '/Logs/', '//server/app.mjs', '/v1/%2e%2e/server/app.mjs']) {
    assert.equal((await raw(p)).status, 404, p);
  }
});
test('nested dotfiles are hidden', async () => {
  assert.equal((await raw('/.git/config')).status, 404);
  assert.equal((await raw('/v1/.x')).status, 404);
});
test('double-slash path is not protocol-relative', async () => {
  // Collapsed to /v1/index.html: serves v1's index, never the root index.
  const r = await raw('//v1/index.html');
  assert.equal(r.status, 200);
  assert.match(r.body, /quoteForm/);
  const rootIndex = (await raw('/')).body;
  assert.notEqual(r.body, rootIndex);
});
test('oversized json body is 413', async () => {
  const { readJson, sendJson } = await import('./app.mjs');
  const s = http.createServer(async (req, res) => {
    try { await readJson(req); res.end('ok'); } catch (e) { sendJson(res, e.status, { errors: [{ field: 'body', message: 'Body too large' }] }); }
  });
  await new Promise((r) => s.listen(0, r));
  const resp = await fetch(`http://localhost:${s.address().port}/`, { method: 'POST', body: '"' + 'a'.repeat(1.1e6) + '"' });
  assert.equal(resp.status, 413);
  assert.ok(Array.isArray((await resp.json()).errors));
  s.closeAllConnections();
  s.close();
});

test('source and fixed in the body are ignored, same data gives the same quote', async () => {
  const post = async (extra) => (await fetch(base + '/api/quote', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ firstName: 'Dana', zip: '30301', coverage: 'standard', ...extra }),
  })).json();
  const want = await post({});
  assert.deepEqual(await post({ source: 'site', fixed: true }), want);
  assert.deepEqual(await post({ fixed: 'false' }), want);
});
