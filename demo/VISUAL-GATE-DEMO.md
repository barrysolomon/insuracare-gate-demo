# Visual gate demo: Applitools Eyes blocks a PR on an unreviewed visual change

A pull request carries a one-line CSS change. Its unit tests pass and its diff looks harmless. Eyes
catches what the change does to the page, the CI job goes red, and the merge button stays blocked
until someone reviews the change in Eyes. Rejecting a real bug keeps the gate red. Accepting an
intended change turns the gate green, and that accepted screen becomes the new baseline.

There are two gates, and they fail in different ways:

| Gate | What goes red | What turns it green |
|---|---|---|
| **Process gate** | the CI job (`Visual gate (demo) / visual-checkpoints`): the test fails with `DiffsFoundError` and the job exits 1 | a new run that matches the baseline |
| **PR gate** | the `tests/applitools` and `scm/applitools` statuses that the Applitools GitHub App posts on the commit | a review in Eyes. **No re-run is needed.** |

Branch protection makes the PR gate block the merge. Applitools does not block anything itself.

Presenter script: [TALK-TRACK.md](TALK-TRACK.md). Unverified points: [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).

**What is in the repo**

- [tests/visual-gate/](../tests/visual-gate/): three Strict, full-page checkpoints: Quote form, Quote result and Policy summary. The folder is its own npm package with three dependencies.
- [.github/workflows/visual-gate-demo.yml](../.github/workflows/visual-gate-demo.yml): a single job that runs on every PR to `main` and every push to `main`.
- [scripts/demo/gate.mjs](../scripts/demo/gate.mjs): the presenter switches.
- [server/gate-demo.mjs](../server/gate-demo.mjs): the two demo changes.

---

## 1. One-time setup (about 30 minutes)

| # | Step | Time |
|---|---|---|
| 1 | **Applitools account and API key.** In the Eyes dashboard, open your profile menu, then **My API key**. | 2 min |
| 2 | **Toolchain:** Node 24.20 (`nvm install` reads `.nvmrc`), git, and the [GitHub CLI](https://cli.github.com) signed in (`gh auth status`). You don't need Chrome: Playwright downloads its own Chromium. | 5 min |
| 3 | **Your own demo repo** (see below). | 5 min |
| 4 | **The API key as a repo secret.** In the demo repo, run `gh secret set APPLITOOLS_API_KEY` and paste the key. | 1 min |
| 5 | **Connect the repo to Eyes, on both sides.** On GitHub, grant the Applitools GitHub App access to the demo repo (Settings → Applications → Applitools → Configure → Repository access). In Eyes, add the repo to the GitHub integration as well. Then check that it worked: the rehearsal PR in step 7 must get a `tests/applitools` status. If it doesn't, see "No `tests/applitools` status" in Troubleshooting. `TODO(verify)`: the Eyes menu path, and what else the link needs (see [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md) #3). | 5 min |
| 6 | **Seed the baseline** (Beat 1 below): push `main`. | 3 min |
| 7 | **Rehearsal PR**, so the App's statuses exist on the repo: run `npm run demo:gate:pr -- change` and wait for `tests/applitools` to appear on the PR. | 3 min |
| 8 | **Branch protection on `main`.** Go to Settings → Branches → Add rule (or Rules → Rulesets). Turn on **Require status checks to pass**, then search for and add **`tests/applitools`** and **`scm/applitools`**. GitHub only offers checks it has seen in the last week, which is why step 7 comes first. Do **not** make the Actions job required: see Beat 4. | 3 min |
| 9 | `npm run demo:gate:cleanup` closes the rehearsal PR. | 1 min |

### Your demo repo

Branch protection needs a **public repository**, or a private one on **GitHub Pro, Team or
Enterprise**. On a free plan, GitHub refuses branch protection on a private repo with "Upgrade to GitHub
Pro or make this repository public". That is the case for the `barrysolomon` account and the
`applitools` org as of 2026-11-30.

Don't make a public copy of the whole InsuraCare repo: it contains customer material. Export the
gate on its own instead:

```bash
npm run demo:gate:export -- ../insuracare-gate-demo   # the app, server, gate spec, scripts, workflow, these docs
cd ../insuracare-gate-demo
gh repo create <you>/insuracare-gate-demo --public --source . --push
```

The export is about 190 files and has its own `package.json` and README. It is already a git repo with one
commit on `main`, so the push in the last line runs Beat 1. Every command in this guide works the
same in the export as in the full repo.

## 2. Cold start on a laptop

```bash
git clone <your demo repo> && cd <it>
nvm use                          # Node 24.20
npm run gate:install             # installs tests/visual-gate only (~10 s)
cp .env.example .env             # then put your key in APPLITOOLS_API_KEY
npm run gate                     # starts its own server on :8383, runs the 3 checkpoints
```

- A `.env` value **wins** over an exported `APPLITOOLS_API_KEY`. That is deliberate, so a stale key in
  your shell profile can't send runs to the wrong account. With no `.env`, the exported key is used.
- The gate starts its own app server on port 8383 (`GATE_PORT` changes it). You don't run `npm run serve`.
- Local runs land in their own batch, "InsuraCare Visual Gate", and never touch a PR's status.
- Baselines are kept per host OS (`hostOS` in `playwright.config.js`), because fonts render differently
  on macOS and on CI's Linux. The first local run on a laptop saves its own **New** baseline, and it never
  becomes the baseline CI compares against.

## 3. The demo, four beats

The **fast local loop** (no GitHub) uses the same switches as environment variables:
`DEMO_VISUAL_BUG=1 npm run gate` or `DEMO_VISUAL_CHANGE=1 npm run gate`. The server adds the change as it
serves the page, and nothing in the repo is edited. The **PR path** below commits the same change on a branch.

### Beat 1: seed the baseline (push to `main`)

```bash
git push origin main             # or the export's first push
```

- **Console** (the Actions log; same locally with `npm run gate`):
  ```
  ✓  gate.spec.js › InsuraCare visual gate › Quote form
  ✓  gate.spec.js › InsuraCare visual gate › Quote result
  ✓  gate.spec.js › InsuraCare visual gate › Policy summary
  3 passed
  ```
- **Test Manager:** a batch named `InsuraCare Visual Gate · main` with 3 tests in **New** status, saved as the
  baseline automatically. Pushes to `main` set `saveNewTests: true`. The environment is **Linux**, and the
  branch is `<owner>/<repo>/main`. Verified on 2026-12-01.
- **GitHub:** the job is green on the `main` commit. The App posted no status on that push commit. Its link
  to the repo wasn't working at the time, so this isn't proof that it never posts on pushes.

### Beat 2: run again with no change (no false alarms)

Run `npm run gate`, or re-run the workflow from the Actions tab.

- **Console:** `3 passed`.
- **Test Manager:** 3 tests, all **Passed**.
- **GitHub:** green.

The point of this beat is that nothing changed, so nothing was flagged.

### Beat 3: a PR with an unintended change goes red

```bash
git switch main && git pull
npm run demo:gate:pr -- bug      # branch, one-line CSS commit, push, open the PR, back to main
```

The script prints the PR URL. The diff is one line in `apps/web/v1/overrides.css`: the quote form's
buttons lose their padding and shadow.

- **Console** (in the job log):
  ```
  ✘  gate.spec.js › InsuraCare visual gate › Quote form
  ✘  gate.spec.js › InsuraCare visual gate › Quote result
     DiffsFoundError: Test 'Quote form' of 'InsuraCare Visual Gate' detected differences! See details at: https://eyes.applitools.com/app/batches/…
  2 failed
  1 passed
  ```
  The job exits 1.
- **Test Manager:** 2 **Unresolved** (Quote form, Quote result) and 1 **Passed** (Policy summary).
- **GitHub:** `visual-checkpoints` ✘, `tests/applitools` ✘ and **merge blocked**. `scm/applitools` may show a
  yellow dot: that means baseline conflicts haven't been checked yet, not that something failed.

### Beat 4: review in Eyes, then reject the bug and accept the intended change

1. On the bug PR, click **Details** next to `tests/applitools`. It opens the batch in Eyes.
2. Open **Quote form**, show the diff highlight on the buttons, and toggle between baseline and checkpoint.
3. **Reject** (thumbs down) both Unresolved steps, then **Save**.
   - Result: `tests/applitools` stays ✘, the merge stays blocked, and the developer fixes the bug.
   - Close the PR (`npm run demo:gate:cleanup`).
4. Open the intended change: `npm run demo:gate:pr -- change`. This adds a "Paid up" badge on the dashboard's
   Active policies card. Wait for the job (Policy summary ✘, the other two ✓, `tests/applitools` ✘).
5. **Details** → **Policy summary** → **Accept** (thumbs up) → **Save**.
   - Result: within a minute or so, and **with no re-run**, `tests/applitools` turns ✓, `scm/applitools`
     turns ✓, and the **merge button unblocks**. That is the moment the demo is built around.
   - The `visual-checkpoints` job stays ✘, because it ran before the review. That is why it is not a
     required check. Re-running it after the accept shows it green. `TODO(verify)`: whether a re-run on the
     same SHA joins the closed batch or opens a new one.
6. Don't merge (see Reset). If you do merge, Eyes merges the PR's accepted baseline into `main`'s
   baseline, and the badge becomes the expected state on `main`.

## 4. Reset (between demos)

**Normal reset (you closed the PRs, nothing merged):**

```bash
npm run demo:gate:cleanup        # closes open demo PRs, deletes demo/gate-* branches, local and remote
npm run demo:gate:status         # both "in file: no"
```

The `main` baseline was never touched: rejecting changes nothing, and accepting on a PR branch only
changes `main` when the PR merges. The next demo starts at Beat 2. This path was verified for the
scripts on 2026-11-30. The PR side is in [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).

**If a demo PR was merged:** revert it on `main` (`git revert <merge sha>` and push). That push runs the
gate against the badge baseline, and Policy summary goes Unresolved. Accept the badge's removal on that
`main` batch, or do the full reset.

**Full reset (to show "New" in Beat 1 again):** in Eyes Test Manager, open the app **InsuraCare Visual
Gate** (or your `GATE_APP_NAME`), select its three tests and delete them (trash icon). Then push `main` or
run `npm run gate` once to re-seed. Optionally, delete the old demo batches from the batch list. `TODO(verify)`:
the exact page and menu labels.

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Beat 1 says **Passed**, not **New** | a baseline already exists for this app and these test names, from an earlier run or another presenter on the same Eyes account | full reset, or set `GATE_APP_NAME=<your name> Gate` (locally and as an Actions env) |
| Job fails at "Check the Applitools key is set" | the `APPLITOOLS_API_KEY` repo secret is missing | `gh secret set APPLITOOLS_API_KEY` |
| Eyes 401 or 403 in the log | wrong key, or a key from a different Eyes account or server | check the key; set the `APPLITOOLS_SERVER_URL` secret for a dedicated cloud |
| No `tests/applitools` status on the PR, and every checkpoint is **New** (`NewTestError`) | Eyes doesn't know the PR's target branch, so it can't fall back to `main`'s baseline and has no PR to post to. To confirm, download the job's `applitools-logs` artifact: the `updateIfScm` reply has `parentBranchName: '<owner>/<repo>/'`, with nothing after the last slash | connect the repo on both sides (setup step 5), then open a **new** PR. A re-run doesn't help. Seen on the export on 2026-12-01, and still unsolved: see [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md) #3 |
| Beat 1 shows every checkpoint **Unresolved**, not New | a laptop run seeded the baseline, and CI renders on Linux. Before the `hostOS` setting, every run reported "Windows 10.0", the Desktop Chrome device's user agent, so laptop and CI runs shared one baseline | keep `hostOS` in `playwright.config.js`. A baseline already polluted this way needs the full reset |
| Status shows but the merge button is not blocked | the required checks aren't configured, or the repo is private on a free plan | setup step 8; see "Your demo repo" |
| Status stays pending | the batch was never closed | check the "Close the Eyes batch" step in the job log |
| `tests/applitools` red although every step passed | another job wrote to the same `<sha>` batch | only this workflow may use the SHA as its batch id |
| A page diffs on every run (flaky) | dynamic content | the three pages have none: the quote reference and premium are derived from the fixed form data. If you add a page with timestamps or rotating content, add an Eyes region for it rather than lowering the match level |
| Quote result diffs after a year boundary | the premium depends on the driver's age, which comes from the fixed date of birth and today's date | accept the new premium once |
| `port 8383 already in use` | an earlier run is still serving | stop it, or set `GATE_PORT` |
| Locally the test passes but the job fails on Unresolved | expected: local runs and CI runs have their own batches, SCM branches and OS baselines | review the CI batch |

### The failTestsOnDiff default

The installed SDK (`@applitools/eyes-playwright` 1.52.0) types the option as
`'afterEach' | 'afterAll' | false` (`types/fixture.d.ts:34`). Its default is
`process.env.CI ? 'afterAll' : 'afterEach'` (`dist/fixture/defaults/eyesConfiguration.js:88`). The
Applitools Configuration Options page has been reported to tag `false` as the default. If it does,
the installed source is what runs. This demo sets `'afterEach'` explicitly, so it never depends on
`CI` being set, and the failing test names the page that broke. `'afterAll'` fails the run once at
the end instead: a little faster, but less specific.

## Appendix: scaling this to a real pipeline

- **Parallel shards or a matrix:** every shard shares one `APPLITOOLS_BATCH_ID`. Set
  `APPLITOOLS_DONT_CLOSE_BATCHES: 'true'` on every shard. Close the batch **once** in a job that
  `needs:` all the shards (the same `curl … /close/bypointerid` as the last step here). Otherwise the
  first shard to finish closes the batch, and the others fork into new batches. This demo already does
  it, because Playwright's parallel workers have the same problem inside one job.
- **Push and PR builds of the same SHA at once:** set `APPLITOOLS_BATCH_BUILD_ID: ${{ github.run_id }}`
  so the two runs can be told apart (read by the SDK as `BATCH_BUILD_ID`, `@applitools/core`
  `dist/open-eyes.js:79`). `TODO(verify)`: how the App's status treats two builds of one batch.
- **Merge queues:** queue builds run on a temporary `gh-readonly-queue/...` ref with its own SHA. Run the
  gate on the `merge_group` event too, with that SHA as the batch id, or the queue waits for a status
  that never comes. `TODO(verify)`: the App's support for `merge_group`.
- **Many pages:** keep checkpoints high-signal. Group them into one batch per commit, and let Eyes'
  grouping of identical diffs make one review apply across pages.
