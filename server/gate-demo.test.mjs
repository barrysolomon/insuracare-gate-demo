import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './index.mjs';
import { envChanges, gateLine, withEnvChanges } from './gate-demo.mjs';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web');

test('envChanges reads only truthy switches', () => {
  assert.deepEqual(envChanges({}), []);
  assert.deepEqual(envChanges({ DEMO_VISUAL_BUG: '0' }), []);
  assert.deepEqual(envChanges({ DEMO_VISUAL_BUG: '1' }), ['bug']);
  assert.deepEqual(envChanges({ DEMO_VISUAL_BUG: 'true', DEMO_VISUAL_CHANGE: 'on' }), ['bug', 'change']);
});

test('withEnvChanges appends a switched-on change once, and never twice', () => {
  const base = '/* empty */\n';
  assert.equal(withEnvChanges(base, {}), base);
  const once = withEnvChanges(base, { DEMO_VISUAL_BUG: '1' });
  assert.equal(once, `${base}${gateLine('bug')}\n`);
  // Already committed into the file (the branch path): env adds nothing.
  assert.equal(withEnvChanges(once, { DEMO_VISUAL_BUG: '1' }), once);
});

test('the server serves overrides.css unchanged with the switches off, and with the bug appended when on', async (t) => {
  const settingsFile = path.join(os.tmpdir(), `gate-demo-${process.pid}.json`);
  const server = await startServer({ port: 0, root: webRoot, settingsFile, quiet: true });
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}/v1/overrides.css`;
  const saved = process.env.DEMO_VISUAL_BUG;
  t.after(() => { if (saved === undefined) delete process.env.DEMO_VISUAL_BUG; else process.env.DEMO_VISUAL_BUG = saved; });

  delete process.env.DEMO_VISUAL_BUG;
  const off = await (await fetch(url)).text();
  assert.ok(!off.includes('gate-demo:bug'));

  process.env.DEMO_VISUAL_BUG = '1';
  const res = await fetch(url);
  assert.equal(res.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.ok((await res.text()).includes(gateLine('bug')));
});
