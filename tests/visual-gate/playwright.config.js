// @ts-check
// The visual-gate demo (demo/VISUAL-GATE-DEMO.md): three Eyes checkpoints, its own Eyes app and
// its own server, so it never shares baselines, settings or a port with the rest of the repo.
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Same rule as the repo's eyes.config.js: the repo-root .env wins over a shell export, so a stale
// key in ~/.zshrc cannot send runs to the wrong account. CI has no .env, so the secret is used.
dotenv.config({ path: path.join(here, '..', '..', '.env'), quiet: true, override: true });

const PORT = Number(process.env.GATE_PORT) || 8383;
const isPullRequest = (process.env.GITHUB_EVENT_NAME || '').startsWith('pull_request');

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.js/,
  fullyParallel: true,
  retries: 0,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }]],

  // Its own server on its own port, with no settings file (so the rating engine runs on its
  // defaults, and premiums never depend on what an underwriter test last saved). Never reuses a
  // running server: DEMO_VISUAL_BUG / DEMO_VISUAL_CHANGE reach this one through the environment.
  webServer: {
    command: 'node ../../server/index.mjs',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      PORT: String(PORT),
      SETTINGS_FILE: path.join(os.tmpdir(), 'insuracare-visual-gate-settings-unused.json'),
    },
  },

  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}/v1/`,
    viewport: { width: 1280, height: 800 },
    /** @type {import('@applitools/eyes-playwright/fixture').EyesConfig} */
    eyesConfig: {
      apiKey: process.env.APPLITOOLS_API_KEY,
      serverUrl: process.env.APPLITOOLS_SERVER_URL,
      // Own app name: these baselines are the demo's alone, and deleting this app resets the demo.
      // GATE_APP_NAME gives a presenter sharing an Eyes account with others a set of their own.
      appName: process.env.GATE_APP_NAME || 'InsuraCare Visual Gate',
      // Test names are the Playwright titles exactly, not the SDK's file-path-derived default,
      // so the Eyes baselines survive a file move.
      testName: (testInfo) => testInfo.title,
      // Batch id comes from APPLITOOLS_BATCH_ID (the commit SHA in CI, so the GitHub App can pair
      // the batch with the commit); only the name is set here.
      batch: { name: process.env.APPLITOOLS_BATCH_NAME || 'InsuraCare Visual Gate' },
      // THE PROCESS GATE. 'afterEach' fails the very test whose checkpoint differs, with the Eyes
      // link in the error, so the console says which page broke. The SDK's own default is
      // `process.env.CI ? 'afterAll' : 'afterEach'` (dist/fixture/defaults/eyesConfiguration.js:88);
      // set explicitly so the demo never depends on CI being set.
      failTestsOnDiff: 'afterEach',
      // A PR may not introduce an unreviewed page: with no baseline the test fails (New) instead of
      // saving itself. Pushes to main and local runs save new tests, which is how Beat 1 seeds.
      saveNewTests: !isPullRequest,
      // The real host OS, so a laptop run and a CI run never share a baseline. Fonts render
      // differently on macOS and Linux, and the Desktop Chrome device's user agent reports
      // "Windows 10.0" on both: without this, a local run seeds the baseline that CI then
      // diffs against on every checkpoint (seen on the export's first push, 2026-11-30).
      hostOS: { darwin: 'Mac OS X', linux: 'Linux', win32: 'Windows' }[process.platform] || process.platform,
      // Checkpoints only; never open the NLP debugging port.
      nlpOptions: { enabled: false },
    },
  },
});
