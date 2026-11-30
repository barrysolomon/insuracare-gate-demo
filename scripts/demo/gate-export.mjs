#!/usr/bin/env node
// Export the visual-gate demo as a standalone repo (demo/VISUAL-GATE-DEMO.md, "Your demo repo").
//
//   npm run demo:gate:export -- ../insuracare-gate-demo
//
// Copies only what the gate needs: the web app, its server, the gate spec, the presenter scripts,
// the workflow and the demo docs. No customers/, no other test suites, no private dependency, no
// .env. Only git-tracked or new-but-not-ignored files are copied, so nothing gitignored can leak.
// The result is a git repo with one commit, ready for `gh repo create --source . --push`.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(import.meta.dirname, '../..');
const target = process.argv[2] && resolve(process.cwd(), process.argv[2]);
if (!target) { console.error('usage: npm run demo:gate:export -- <empty target dir>'); process.exit(1); }
if (existsSync(target) && readdirSync(target).length) { console.error(`demo:gate:export: ${target} is not empty`); process.exit(1); }

const PATHS = [
  'apps/web', 'server', 'tests/visual-gate', 'scripts/demo/gate.mjs', 'scripts/demo/gate-export.mjs',
  '.github/workflows/visual-gate-demo.yml', 'demo/VISUAL-GATE-DEMO.md', 'demo/TALK-TRACK.md',
  'demo/OPEN-QUESTIONS.md', '.nvmrc',
];
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', ...PATHS], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(Boolean).filter((f) => existsSync(resolve(ROOT, f)));
mkdirSync(target, { recursive: true });
for (const f of files) {
  mkdirSync(dirname(resolve(target, f)), { recursive: true });
  cpSync(resolve(ROOT, f), resolve(target, f));
}

const pkg = {
  name: 'insuracare-visual-gate-demo',
  private: true,
  description: 'Applitools Eyes as a visual merge gate in GitHub Actions. Start at demo/VISUAL-GATE-DEMO.md.',
  engines: { node: '>=24.16.0' },
  scripts: {
    serve: 'node server/index.mjs',
    'test:server': "node --test 'server/**/*.test.mjs'",
    'gate:install': 'npm --prefix tests/visual-gate ci',
    gate: 'npm --prefix tests/visual-gate test',
    'demo:gate:bug': 'node scripts/demo/gate.mjs bug',
    'demo:gate:change': 'node scripts/demo/gate.mjs change',
    'demo:gate:reset': 'node scripts/demo/gate.mjs reset',
    'demo:gate:status': 'node scripts/demo/gate.mjs status',
    'demo:gate:pr': 'node scripts/demo/gate.mjs pr',
    'demo:gate:cleanup': 'node scripts/demo/gate.mjs cleanup',
  },
};
writeFileSync(resolve(target, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
writeFileSync(resolve(target, '.gitignore'), ['node_modules/', 'playwright-report/', 'test-results/', 'logs/', '.env', 'server/data/', '.DS_Store', ''].join('\n'));
writeFileSync(resolve(target, '.env.example'), '# Copy to .env and fill in. A .env value wins over a shell export.\nAPPLITOOLS_API_KEY=\n# APPLITOOLS_SERVER_URL=https://eyesapi.applitools.com\n');
writeFileSync(resolve(target, 'README.md'), '# InsuraCare visual gate\n\nApplitools Eyes blocking a pull request on an unreviewed visual change.\n\nStart here: [demo/VISUAL-GATE-DEMO.md](demo/VISUAL-GATE-DEMO.md). Presenter script: [demo/TALK-TRACK.md](demo/TALK-TRACK.md).\n');

const git = (...a) => execFileSync('git', a, { cwd: target, stdio: 'pipe' });
git('init', '--quiet', '--initial-branch=main');
git('add', '-A');
git('commit', '--quiet', '-m', 'InsuraCare visual-gate demo');
console.log(`exported ${files.length} files to ${target} (git repo, one commit on main)`);
console.log('next: cd there, then gh repo create <owner>/<name> --public --source . --push');
