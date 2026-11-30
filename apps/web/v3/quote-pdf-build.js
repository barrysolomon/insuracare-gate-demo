// v3's quote PDF look — v1's (v1/quote-pdf-build.js) with one planted change per match
// level. tests/quote-pdf.spec.js crops each change on its own and asserts the status.
// Colours are 0..1 fractions at two decimals: that is all the precision jsPDF writes,
// so 0.01 is the smallest change a build can plant (0.60 and 0.598 are the same PDF).
(globalThis.QUOTE_PDF_BUILDS ||= {}).v3 = {
  ink:       [0.11, 0.08, 0.07],
  // Beat 2 · IgnoreColors heals it. The web header's teal (#123B39), and it had to be
  // re-measured for the PDF rather than borrowed: pdf.js rasterizes, so does the window.
  // Ladder against v1's [0.11,0.08,0.07], band crop checked on its own (2026-10-05, run twice):
  //   [0.05,0.17,0.16]  Strict PASSES      — too subtle
  //   [0.06,0.20,0.19]  Strict FAILS, IgnoreColors PASSES
  //   [0.07,0.23,0.22]  Strict FAILS, IgnoreColors PASSES   <- here, mid-window
  //   [0.07,0.25,0.24]  Strict FAILS, IgnoreColors PASSES
  //   [0.08,0.27,0.26]  Strict PASSES again — and so does every brighter rung tried.
  // Unlike the web bar, the window closes from ABOVE by Strict going green, not by
  // IgnoreColors going red: the crop is near-uniform, and a big uniform shift reads as
  // brightness. Retune only by re-running the ladder.
  band:      [0.07, 0.23, 0.22],
  stripe:    [0.78, 0.06, 0.18],
  tableHead: [0.94, 0.90, 0.83],
  tableRule: [0.85, 0.81, 0.76],
  // Beat 1 · Exact catches it, Strict doesn't. ONE jsPDF step darker than v1's 0.60 on a
  // 1pt rule; measured: 0.59 / 0.58 / 0.57 / 0.55 all Strict Passed, Exact Unresolved.
  divider:   [0.59, 0.59, 0.59],
  // Beat 3 · Layout heals it. Same rows, same columns, every label reworded within ~20%
  // of its v1 length so no cell wraps or changes the row geometry.
  columns: ['Cover', 'Limits', 'You pay first'],
  rows: [
    ['Liability, bodily injury',   '$100,000 / $300,000', 'Nothing'],
    ['Liability, property damage', '$50,000',             'Nothing'],
    ['Crash damage',               'Market value',        '$500'],
    ['Glass & theft',              'Market value',        '$250'],
  ],
  // Beats 5 and 6 · real defects, planted only here (v1 has both null, so its baselines
  // are always the full table). Measured on Layout, 2026-10-05:
  //   ?bug=col  drops the "You pay first" column    Layout CATCHES it  (beat 5, the control)
  //   ?bug=row  drops the property-damage row       Layout PASSES it   (beat 6, the blind spot)
  // Layout reads the table as a repeating row pattern, so one repeat fewer is the same
  // structure; an emptied header row passed too. A cell in the wrong column was caught.
  bugCol: 2,
  bugRow: 1,
  finePrint: 'This quote is an estimate based on the information provided and is valid for 30 days. ' +
             'Coverage is subject to underwriting review and the terms of the issued policy.',
};
globalThis.QUOTE_PDF_BUILD = globalThis.QUOTE_PDF_BUILDS.v3;
