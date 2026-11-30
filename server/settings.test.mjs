import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { loadSettings, saveSettings, resetSettings, validateSettings, defaultSettings } from './settings.mjs';
import { startServer } from './index.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-test-'));
let n = 0;
const tmpFile = () => path.join(dir, `s${n++}.json`);
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('loadSettings returns defaults when file missing', () => {
  assert.deepEqual(loadSettings(tmpFile()), defaultSettings());
});
test('loadSettings falls back to defaults on unreadable file', () => {
  const f = tmpFile(); fs.writeFileSync(f, '{not json');
  assert.deepEqual(loadSettings(f), defaultSettings());
});
test('merges missing keys from defaults', () => {
  const f = tmpFile(); fs.writeFileSync(f, JSON.stringify({ fees: 99 }));
  const s = loadSettings(f);
  assert.equal(s.fees, 99);
  assert.ok(s.addOns.rental);
});
test('save bumps rulesVersion and persists', () => {
  const f = tmpFile();
  const s = defaultSettings(); s.fees = 77;
  const { settings: saved } = saveSettings(f, s);
  assert.equal(saved.rulesVersion, s.rulesVersion + 1);
  assert.deepEqual(loadSettings(f), saved);
});
test('rejects non-numeric rate', () => {
  const s = defaultSettings(); s.coverage.standard.baseAnnual = 'lots';
  assert.throws(() => saveSettings(tmpFile(), s), (e) => e.status === 400 && e.errors[0].field === 'coverage.standard.baseAnnual');
});
test('rejects unknown mistake key', () => {
  const s = defaultSettings(); s.underwritingMistake = 'bogus';
  assert.throws(() => saveSettings(tmpFile(), s), (e) => e.status === 400 && e.errors[0].field === 'underwritingMistake');
});
test('rejects missing coverage level', () => {
  const s = defaultSettings(); delete s.coverage.premium;
  assert.throws(() => saveSettings(tmpFile(), s), (e) => e.errors[0].field === 'coverage.premium');
});
test('implausible values save with warnings', () => {
  const f = tmpFile();
  const s = defaultSettings();
  s.coverage.standard.deductibleOptions = [-500, 500];
  s.paperlessDiscountPct = 150;
  s.ageBands[0].factor = 9;
  const { settings: saved, warnings } = saveSettings(f, s);
  assert.equal(saved.paperlessDiscountPct, 150);
  assert.ok(warnings.length >= 3);
  assert.ok(validateSettings(saved).warnings.length >= 3);
});
test('reset restores defaults', () => {
  const f = tmpFile();
  const s = defaultSettings(); s.fees = 5; saveSettings(f, s);
  const r = resetSettings(f);
  assert.equal(r.fees, defaultSettings().fees);
  assert.equal(r.rulesVersion, 3);
});

function req(port, method, p, body, extra = {}, raw) {
  return new Promise((resolve, reject) => {
    const r = http.request({ port, host: '127.0.0.1', method, path: p, headers: { 'Content-Type': 'application/json', ...extra }, agent: false }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(d) }));
    });
    r.on('error', reject);
    if (body !== undefined) r.write(raw ? body : JSON.stringify(body));
    r.end();
  });
}

test('HTTP round trip: PUT, GET, bad PUT, reset', async () => {
  const server = await startServer({ port: 0, root: process.cwd(), settingsFile: tmpFile(), quiet: true });
  try {
    const port = server.address().port;
    const g = await req(port, 'GET', '/api/settings');
    assert.equal(g.status, 200);
    const next = { ...g.body, fees: 123, paperlessDiscountPct: 150 };
    const p = await req(port, 'PUT', '/api/settings', next);
    assert.equal(p.status, 200);
    assert.ok(p.body.warnings.length >= 1);
    assert.equal((await req(port, 'GET', '/api/settings')).body.fees, 123);
    const bad = await req(port, 'PUT', '/api/settings', { ...next, fees: 'x' });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.errors[0].field, 'fees');
    const r = await req(port, 'POST', '/api/settings/reset');
    assert.equal(r.status, 200);
    assert.equal(r.body.settings.fees, defaultSettings().fees);
  } finally {
    await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  }
});

test('deleted map entries stay deleted after reload', () => {
  const f = tmpFile();
  const s = defaultSettings();
  delete s.territory.prefixes['100'];
  delete s.addOns.glass;
  s.coverage.standard.deductibleOptions = [100, 500];
  s.coverage.standard.deductibleAdjust = { 100: 5, 500: 0 };
  saveSettings(f, s);
  const l = loadSettings(f);
  assert.equal('100' in l.territory.prefixes, false);
  assert.equal('glass' in l.addOns, false);
  assert.deepEqual(Object.keys(l.coverage.standard.deductibleAdjust).sort(), ['100', '500']);
});
test('merge skips __proto__ keys', () => {
  const f = tmpFile();
  fs.writeFileSync(f, '{"__proto__":{"polluted":1},"territory":{"prefixes":{"__proto__":{"x":1}}}}');
  loadSettings(f);
  assert.equal({}.polluted, undefined);
  assert.equal({}.x, undefined);
});
test('wrong-type file loads as defaults', () => {
  const f = tmpFile();
  fs.writeFileSync(f, JSON.stringify({ coverage: null, fees: '60', ageBands: 'x' }));
  assert.deepEqual(loadSettings(f), defaultSettings());
});
test('age warning message is age-specific', () => {
  const s = defaultSettings(); s.defaults.age = -3;
  const { warnings } = validateSettings(s);
  assert.equal(warnings.find((w) => w.field === 'defaults.age').message, 'Negative age');
});
test('CSRF guard and content type on settings routes', async () => {
  const server = await startServer({ port: 0, root: process.cwd(), settingsFile: tmpFile(), quiet: true });
  try {
    const port = server.address().port;
    const cur = (await req(port, 'GET', '/api/settings')).body;
    const evil = { Origin: 'http://evil.example' };
    assert.equal((await req(port, 'PUT', '/api/settings', cur, evil)).status, 403);
    assert.equal((await req(port, 'POST', '/api/settings/reset', undefined, evil)).status, 403);
    const same = { Origin: `http://127.0.0.1:${port}` };
    assert.equal((await req(port, 'PUT', '/api/settings', cur, same)).status, 200);
    const txt = await req(port, 'PUT', '/api/settings', JSON.stringify(cur), { 'Content-Type': 'text/plain' }, true);
    assert.equal(txt.status, 415);
  } finally {
    await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  }
});

test('rejects hostile map keys and falls back on a stored file with them', () => {
  const bad = '1"><img src=x onerror=1>';
  const a = defaultSettings(); a.territory.prefixes[bad] = 1.2;
  assert.equal(validateSettings(a).errors[0].field, 'territory.prefixes');
  const b = defaultSettings(); b.coverage.standard.deductibleAdjust['x"'] = 1;
  assert.equal(validateSettings(b).errors[0].field, 'coverage.standard.deductibleAdjust');
  const c = defaultSettings(); c.addOns[bad] = { annual: 1, coverages: [] };
  assert.equal(validateSettings(c).errors[0].field, 'addOns');
  assert.throws(() => saveSettings(tmpFile(), a), (e) => e.status === 400);
  const f = tmpFile(); fs.writeFileSync(f, JSON.stringify({ territory: { prefixes: { [bad]: 1 } } }));
  assert.deepEqual(loadSettings(f), defaultSettings());
});

test('rejects reserved add-on keys', () => {
  for (const k of ['__proto__', 'constructor', 'prototype']) {
    const a = JSON.parse(JSON.stringify(defaultSettings()));
    Object.defineProperty(a.addOns, k, { value: { annual: 1, coverages: [] }, enumerable: true, configurable: true, writable: true });
    assert.equal(validateSettings(a).errors[0].field, 'addOns', k);
  }
});
