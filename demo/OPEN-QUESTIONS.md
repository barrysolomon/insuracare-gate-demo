# Visual-gate demo: open questions

What was verified on 2026-11-30, and what was not. Each `TODO(verify)` in the demo docs is listed here.

## Verified (local runs and the installed SDK source)

- `failTestsOnDiff` type: `'afterEach' | 'afterAll' | false` (`eyes-playwright/types/fixture.d.ts:34`).
  Default: `CI ? 'afterAll' : 'afterEach'` (`dist/fixture/defaults/eyesConfiguration.js:88`). With
  `'afterEach'`, a diff fails its test with `DiffsFoundError` and the run exits 1. Run locally with
  `DEMO_VISUAL_BUG=1` (2 failed, 1 passed), with the same bug written to `overrides.css`, and with
  `DEMO_VISUAL_CHANGE=1` (1 failed).
- `saveNewTests: false` fails a test that has no baseline with `NewTestError` (checked with a throwaway
  test name and `GITHUB_EVENT_NAME=pull_request`). `testName` as a function is in `fixture.d.ts:21`.
  `saveNewTests` is in `ConfigurationPlain` (`types/index.d.ts`).
- Unchanged re-run: 3 passed (Beat 2).
- `APPLITOOLS_DONT_CLOSE_BATCHES=true` stops the per-worker batch close: the SDK logs `closeBatch` called
  with `[]`. The explicit `DELETE …/close/bypointerid` returns 200. `APPLITOOLS_LOG_DIR` plus
  `APPLITOOLS_SHOW_LOGS` write rolling logs to `logs/` (`LOG_DIR` alone wrote nothing). All are read as
  `APPLITOOLS_<name>` by `@applitools/utils` `getEnvValue`. `BATCH_BUILD_ID` is read in `core/dist/open-eyes.js:79`.
- The export (`npm run demo:gate:export`) cold-starts: `gate:install` takes about 8 s, the gate passes 3/3,
  and the server tests pass 66/66.
- The Applitools GitHub App posts `tests/applitools` and `scm/applitools` on this repo (seen on PR #5, 2026-10-22).
- **Beat 1 in CI (2026-12-01, export repo `barrysolomon/insuracare-gate-demo`):** a push to `main` gave 3 **New**,
  saved, with the job green. The environment was Linux and the branch `barrysolomon/insuracare-gate-demo/main`.
  The first push (2026-11-30) had come up **3 Unresolved**. Laptop runs had seeded the baseline, and every run
  reported "Windows 10.0" (the Desktop Chrome user agent), so CI's Linux render was compared with a macOS one.
  Fixed by setting `hostOS` to the real OS in `tests/visual-gate/playwright.config.js`. A local run after the fix
  saved 3 New under its own Mac environment.
- **A PR with no SCM link fails closed:** with no baseline found for the PR branch, `saveNewTests: false` makes
  all 3 checkpoints **New** (`NewTestError`), so the job is red even with no visual change. Seen on export PRs #1–#3.

## Not verified yet

1. **The GitHub side of Beats 3 and 4 has never run with this workflow.** That covers the red PR, the required
   checks, and the flip after accept with no re-run. Beat 1 is verified (above). Blocked on #3, which is why
   Barry parked the live beats on 2026-12-01. The rehearsal never produced the App's statuses, so branch
   protection was not set on the export's `main` either.
2. **Which repo hosts the live demo.** Branch protection is refused on `barrysolomon/insuracare-demo`
   and on the `applitools` org, because both are private repos on free plans. Proposed: a public repo made
   with `npm run demo:gate:export`. The alternative is GitHub Pro on the personal account.
3. **Linking a new repo to the Applitools GitHub App. This is the blocker.** Barry granted the App access to
   `insuracare-gate-demo` on GitHub, then added the repo in the Eyes GitHub integration. Even so, three fresh PRs
   (#1–#3) and one job re-run got **no** `tests/applitools` or `scm/applitools` status. In every run, the server's
   `update-if-scm` reply (`POST /api/scm-integrations/batches/<sha>/update-if-scm`, 202) echoed the source branch
   but gave an empty target: `parentBranchName: 'barrysolomon/insuracare-gate-demo/'`. The Eyes account
   (`tmYfYglZ…`) and the workflow env are the same as `insuracare-demo`, where PR #5 does get both statuses. Still
   open: what the Eyes integration page shows for the two repos (team, enabled state), whether it needs a
   refresh or time, and the exact menu labels. The Eyes REST API has no listing for SCM integrations
   (`/api/scm-integrations` returns 404).
4. **Test Manager labels** for deleting an app's tests or baselines (full reset), and whether Reject
   needs **Save** before the status updates.
5. **Re-running the failed job after an accept:** whether it joins the closed `<sha>` batch or opens a
   new one, and what `tests/applitools` shows then.
6. **Baseline separation between repos on one Eyes account.** Does a second presenter's export (a different
   GitHub repo, same app and test names) get its own `main` baseline through SCM branch qualification, or
   share one? `GATE_APP_NAME` sidesteps it either way.
7. **`APPLITOOLS_BATCH_BUILD_ID` and merge queues (`merge_group`)** with the App: appendix only, not exercised.
8. **The Configuration Options doc page:** the brief reports it contradicting the SDK default. I have not read it.
