// Geometry of the two-page quote PDF (every beat crops page 1), in PDF points (US Letter, 612 x 792, top-left
// origin). Shared by every build AND imported by tests/quote-pdf.spec.js, so the boxes the
// test crops are the boxes the renderer draws into — never typed twice.
//
// Every build draws into the same boxes. v3's planted diffs change colour and copy inside
// a box, never a box itself, so a v1 baseline crop and a v3 checkpoint crop line up.
//
// A plain side-effect script (no import/export): a <script> tag in the browser, a bare
// `import '../quote-pdf-layout.js'` in Node.
globalThis.QUOTE_PDF_LAYOUT = {
  page: { w: 612, h: 792 },

  // Beat 2 — colour only. Wordmark text sits inside; the red stripe sits BELOW the box.
  band: { x: 0, y: 0, w: 612, h: 72 },
  stripeY: 72, stripeH: 3,

  holderTop: 112, // "Auto policy quote" title, then the policyholder + vehicle lines

  // Beats 3 and 5 — header row + four rows of 24pt.
  coverage: { x: 48, y: 252, w: 516, h: 124 },
  rowH: 24,
  cols: [56, 260, 440], // x of Coverage / Limit / Deductible

  // Beat 1 — a 1pt rule on an INTEGER y: at render scale 2 it covers exactly two pixel
  // rows, no antialiasing smear, so a one-step colour change is a clean pixel change.
  dividerY: 400,
  divider: { x: 48, y: 396, w: 516, h: 8 },

  // Beat 4 — three label/value lines. Each volatile value sits in its own column, alone
  // at the end of its line, so its changing width moves nothing else, and `dynamicValues`
  // boxes it without its label: the labels stay compared, only the values are exempt.
  dynamic: { x: 48, y: 420, w: 300, h: 68 },
  dynamicLines: [438, 458, 478],
  dynamicValueX: 170,
  dynamicValues: [
    { x: 166, y: 426, w: 176, h: 17 },
    { x: 166, y: 446, w: 176, h: 17 },
    { x: 166, y: 466, w: 176, h: 17 },
  ],

  finePrintY: 540,
  signatureY: 660,

  // Page 2 — the Supers Rider, under the same header band. Not cropped by any beat.
  supers: { x: 48, w: 516, titleY: 112, titleLineH: 20, indent: 18, headingGap: 4, lineH: 14, clauseGap: 10 },
};
