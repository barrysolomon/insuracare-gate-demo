#!/usr/bin/env node
// Presenter switches for the visual-gate demo (demo/VISUAL-GATE-DEMO.md). They edit one file,
// apps/web/v1/overrides.css, so the presenter never edits CSS live. The CSS itself lives in
// server/gate-demo.mjs, shared with the env-var path (DEMO_VISUAL_BUG=1 / DEMO_VISUAL_CHANGE=1).
//
//   npm run demo:gate:bug          write the unintended change (quote form buttons lose padding)
//   npm run demo:gate:change       write the intended change ("Paid up" badge on the dashboard)
//   npm run demo:gate:reset        take both out again
//   npm run demo:gate:status       which are in
//   npm run demo:gate:pr -- bug    from an up-to-date main: branch, write, commit, push, open the PR
//   npm run demo:gate:pr -- change
//   npm run demo:gate:cleanup      close the open demo PRs and delete their branches, local and remote
//
// bug/change/reset/status never run git. pr and cleanup do, and pr refuses to start from anywhere
// but a clean, up-to-date main.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { GATE_CHANGES, gateLine } from '../../server/gate-demo.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const FILE = resolve(ROOT, 'apps/web/v1/overrides.css');
const REL = 'apps/web/v1/overrides.css';
const BRANCH_PREFIX = 'demo/gate-';

// What each change looks like as a real commit and PR.
const COMMITS = {
  bug: {
    subject: 'style(quote): compact form action buttons',
    pr: 'Compact action buttons on the quote form',
    body: 'Tightens the quote form actions. Looks harmless in the diff; Eyes shows what it does to the page.',
  },
  change: {
    subject: 'feat(dashboard): "Paid up" badge on Active policies',
    pr: 'Dashboard: "Paid up" badge on Active policies',
    body: 'Product request: show the household is paid up at a glance. An intended visual change: review it in Eyes and accept it as the new baseline.',
  },
};

const read = () => readFileSync(FILE, 'utf8');
const has = (css, name) => css.includes(`gate-demo:${name}`);
const without = (css, name) => css.split('\n').filter((l) => !l.includes(`gate-demo:${name}`)).join('\n');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
// stderr is captured, not shown: gh prints a multi-line "gh event listen" hint on every PR command,
// which is noise in front of an audience. A failing gh call still throws with its stderr.
const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' }).trim();

function apply(name) {
  const css = read();
  if (has(css, name)) return console.log(`${name}: already in ${REL}`);
  writeFileSync(FILE, `${css.replace(/\n?$/, '\n')}${gateLine(name)}\n`);
  console.log(`${name}: written to ${REL}`);
}

function reset() {
  let css = read();
  for (const name of Object.keys(GATE_CHANGES)) css = without(css, name);
  writeFileSync(FILE, css.replace(/\n*$/, '\n'));
  console.log(`${REL}: no demo changes`);
}

function status() {
  const css = read();
  for (const name of Object.keys(GATE_CHANGES)) {
    const env = process.env[GATE_CHANGES[name].env];
    console.log(`${name.padEnd(7)} in file: ${has(css, name) ? 'yes' : 'no '}   ${GATE_CHANGES[name].env}=${env ?? '(unset)'}`);
  }
}

function pr(name) {
  if (!COMMITS[name]) throw new Error('usage: demo:gate:pr -- bug|change');
  if (git('branch', '--show-current') !== 'main') throw new Error('start from main (git switch main && git pull)');
  if (git('status', '--porcelain')) throw new Error('working tree is not clean; commit or stash first');
  git('fetch', '--quiet', 'origin', 'main');
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) throw new Error('main is not up to date with origin/main (git pull)');
  if (Object.keys(GATE_CHANGES).some((n) => has(read(), n))) throw new Error(`${REL} on main already has a demo change; reset it on main first`);

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const branch = `${BRANCH_PREFIX}${name}-${stamp}`;
  git('switch', '-c', branch);
  apply(name);
  const { subject, pr: title, body } = COMMITS[name];
  git('commit', '--quiet', '-m', subject, '--', REL);
  git('push', '--quiet', '-u', 'origin', branch);
  const url = gh('pr', 'create', '--base', 'main', '--head', branch, '--title', title,
    '--body', `${body}\n\n_Visual-gate demo PR (scripts/demo/gate.mjs). Close it, do not merge, unless you are rehearsing the merge: see demo/VISUAL-GATE-DEMO.md, Reset._`);
  git('switch', '--quiet', 'main');
  console.log(`opened ${url}\nback on main; the PR branch is ${branch}`);
}

function cleanup() {
  const open = JSON.parse(gh('pr', 'list', '--state', 'open', '--json', 'number,headRefName', '--limit', '100'))
    .filter((p) => p.headRefName.startsWith(BRANCH_PREFIX));
  for (const p of open) {
    gh('pr', 'close', String(p.number), '--delete-branch');
    console.log(`closed #${p.number} (${p.headRefName})`);
  }
  const remote = git('ls-remote', '--heads', 'origin', `${BRANCH_PREFIX}*`).split('\n').filter(Boolean)
    .map((l) => l.split('refs/heads/')[1]);
  for (const b of remote) { git('push', '--quiet', 'origin', '--delete', b); console.log(`deleted origin/${b}`); }
  const local = git('branch', '--list', `${BRANCH_PREFIX}*`, '--format=%(refname:short)').split('\n').filter(Boolean);
  for (const b of local) { git('branch', '-D', b); console.log(`deleted ${b}`); }
  if (!open.length && !remote.length && !local.length) console.log('no demo PRs or branches');
  if (Object.keys(GATE_CHANGES).some((n) => has(read(), n))) {
    console.log(`note: ${REL} in this checkout still has a demo change (npm run demo:gate:status)`);
  }
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'bug' || cmd === 'change') apply(cmd);
  else if (cmd === 'reset') reset();
  else if (cmd === 'status') status();
  else if (cmd === 'pr') pr(arg);
  else if (cmd === 'cleanup') cleanup();
  else throw new Error('usage: gate.mjs bug|change|reset|status|pr <bug|change>|cleanup');
} catch (e) {
  console.error(`demo:gate: ${e.message}`);
  process.exit(1);
}
