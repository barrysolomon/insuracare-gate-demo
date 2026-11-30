# Talk track: the visual gate (8–10 minutes)

Before the call:

- Do the setup in [VISUAL-GATE-DEMO.md](VISUAL-GATE-DEMO.md) and run Beat 1.
- Pre-open the bug PR (`npm run demo:gate:pr -- bug`) about 3 minutes before you need it, so the job has finished.
- Keep a terminal, the GitHub PR and Eyes Test Manager in three tabs.

| Time | Beat | Say | Click / run | Objection it preempts |
|---|---|---|---|---|
| 0:00 | Setup | "Your pipeline already gates on unit and API tests. None of them look at the screen. This adds one gate that does, and shows you what a human has to sign off before a UI change merges." | Show the repo, `tests/visual-gate/gate.spec.js`: three tests, one `eyes.check` each. | "Do we rewrite our tests?" No: one line per page, inside the tests you already have. |
| 0:45 | **Beat 1:** baseline | "The first run on main records what correct looks like. Three pages, saved as the baseline." | Test Manager → the `main` batch, 3 **New**. | — |
| 1:30 | **Beat 2:** no change | "Same code again. Nothing changed, so nothing is flagged." | `npm run gate` live (about 6 s): `3 passed`. Test Manager: 3 **Passed**. | **"Isn't this just screenshot diffing? We drowned in false positives."** Eyes compares the way a person looks, not pixel by pixel. Anti-aliasing, rendering noise and sub-pixel shifts don't flag. Match levels go from Strict, through Layout (structure only, which suits content that changes), to Ignore-colours. You choose per page or per region. A run with nothing wrong comes back green, as you just saw. |
| 2:30 | **Beat 3:** the PR | "A developer tightens the buttons. One line of CSS. Code review would wave it through. Here's the PR." | GitHub PR → **Files changed**: the one line. → **Checks**: `visual-checkpoints` ✘, `tests/applitools` ✘, **merge blocked**. | **"What does this do to our pipeline duration?"** Three checkpoints take about 6 seconds. Screenshots render in parallel on the Eyes side, and the job only waits for the verdict. You decide how many pages are on the gate. |
| 3:30 | Beat 3 | "The job failed and named the pages: Quote form and Quote result. The dashboard passed, because this change doesn't touch it." | Job log: `DiffsFoundError: Test 'Quote form' … detected differences! See details at …` | "Will it flag every page on every change?" Only the pages that changed. |
| 4:15 | **Beat 4:** review | "The **Details** link takes the reviewer straight to the diff." | **Details** → Quote form → toggle baseline/checkpoint → show the highlight on the buttons. | **"How does it handle dynamic content: timestamps, A/B tests, ads?"** This page's quote number and price come from the form data, so it's stable. Where content really changes, you mark a region once, and it's then checked as a number, a date or a currency, or ignored, instead of turning the whole page loose. A/B variants get one baseline each. |
| 5:15 | Beat 4: reject | "This is a real bug: the buttons lost their padding. Reject it. The gate stays red and the developer fixes it. Nobody had to write an assertion about button padding." | Thumbs down ×2 → **Save**. PR: `tests/applitools` still ✘. | **"Who approves the baseline, and what stops rubber-stamping?"** Accept and reject are per user and audited in Eyes. Roles decide who may approve. Branch protection decides what blocks the merge. The diff is shown, not described, so the reviewer sees exactly what they're signing off. |
| 6:15 | Beat 4: intended change | "Now a change product asked for: a 'Paid up' badge on the dashboard." | Second PR (pre-opened with `npm run demo:gate:pr -- change`): Policy summary ✘, the other two ✓. | — |
| 7:00 | ⭐ **THE MOMENT. SLOW DOWN.** | "I accept it… and save." *(pause)* "Watch the PR. No re-run." *(wait for it)* "The check is green. The merge button is live. A human looked at the change, said yes, and that decision is now the baseline every future build is checked against." | Thumbs up → **Save** → switch to the PR tab and **wait**: `tests/applitools` ✓, `scm/applitools` ✓, merge unblocks. | **"On a redesign, do we re-baseline 200 screens by hand?"** No. Eyes groups identical diffs across pages and browsers, so you accept a header change once and it applies everywhere it appears. Review once, apply everywhere. |
| 8:15 | Wrap | "Two gates: the job fails, so your pipeline knows, and the PR is blocked until someone has looked. Unit tests check what you thought to assert. This checks everything else on the screen." | Back to the checks list. | — |
| 9:00 | Q&A | | | |

**At ⭐, stop talking and let the room watch the check flip.** The status can take a few seconds to
a minute. Fill the wait with one sentence ("this is the GitHub App reading the review result"), not a
new topic.

## If the live demo breaks

- **The job is still running, or GitHub Actions is slow:** use the pre-opened PR from before the call.
  Always open both PRs early.
- **The status doesn't flip after the accept:** refresh the PR page once, then show the Eyes batch
  (Accepted) and say what the PR does next. Troubleshooting is in VISUAL-GATE-DEMO.md §5.
- **Nothing works (network, Eyes, GitHub):** run the local loop. `DEMO_VISUAL_BUG=1 npm run gate` shows
  the process gate (red, `DiffsFoundError`, exit 1) with no GitHub. Then show the recorded batches:
  - bug run (2 Unresolved, 1 Passed): `https://eyes.applitools.com/app/batches/00000251606222959999`
  - intended-change run (1 Unresolved): `https://eyes.applitools.com/app/batches/00000251606222944014`

  These were recorded locally on 2026-11-30 in the account that built the demo. They only open for
  members of that Eyes account. `TODO(verify)`: record a full PR run (screen capture plus batch link) on
  the public demo repo, and link it here.
