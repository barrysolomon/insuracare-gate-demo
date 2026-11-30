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

## Not verified yet

1. **The GitHub side of Beats 1, 3 and 4 has never run with this workflow.** That covers statuses on the
   push to `main`, the red PR, and the flip after accept with no re-run. Blocked on: the commit, and a
   repo where branch protection works.
2. **Which repo hosts the live demo.** Branch protection is refused on `barrysolomon/insuracare-demo`
   and on the `applitools` org, because both are private repos on free plans. Proposed: a public repo made
   with `npm run demo:gate:export`. The alternative is GitHub Pro on the personal account.
3. **The Applitools GitHub App install path** from the Eyes dashboard: the exact menu labels.
4. **Test Manager labels** for deleting an app's tests or baselines (full reset), and whether Reject
   needs **Save** before the status updates.
5. **Re-running the failed job after an accept:** whether it joins the closed `<sha>` batch or opens a
   new one, and what `tests/applitools` shows then.
6. **Baseline separation between repos on one Eyes account.** Does a second presenter's export (a different
   GitHub repo, same app and test names) get its own `main` baseline through SCM branch qualification, or
   share one? `GATE_APP_NAME` sidesteps it either way.
7. **`APPLITOOLS_BATCH_BUILD_ID` and merge queues (`merge_group`)** with the App: appendix only, not exercised.
8. **The Configuration Options doc page:** the brief reports it contradicting the SDK default. I have not read it.
