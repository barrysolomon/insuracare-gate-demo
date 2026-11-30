// v2's quote PDF — v1's look (v1/quote-pdf-build.js) with REAL defects, one in every box
// tests/quote-pdf.spec.js crops, plus one on page 2. Where v3 is an intentional redesign that the right match
// level heals, v2 is a broken release: every check on v2, at every level, should come
// back Unresolved. No setting should make a real bug go green.
(globalThis.QUOTE_PDF_BUILDS ||= {}).v2 = {
  ink:       [0.11, 0.08, 0.07],
  band:      [0.11, 0.08, 0.07],
  // Beat 2's box · the wordmark lost its last letter.
  wordmark:  'Insuracar',
  stripe:    [0.78, 0.06, 0.18],
  tableHead: [0.94, 0.90, 0.83],
  tableRule: [0.85, 0.81, 0.76],
  // Beat 1's box · the divider rule is not drawn at all.
  divider:   null,
  columns: ['Coverage', 'Limit', 'Deductible'],
  rows: [
    ['Bodily injury liability',   '$100,000 / $300,000', 'None'],
    ['Property damage liability', '$50,000',             'None'],
    // Beats 3/5/6's box · the collision deductible printed in the Limit column.
    ['Collision',                 '$500',                ''],
    ['Comprehensive',             'Actual cash value',   '$250'],
  ],
  bugRow: null,
  bugCol: null,
  // Beat 4's box · the "Estimated premium" label is missing; the value still prints.
  detailLabels: ['Reference', 'Issued', ''],
  finePrint: 'This quote is an estimate based on the information provided and is valid for 30 days. ' +
             'Coverage is subject to underwriting review and the terms of the issued policy.',
  // Page 2 · clause 4's "not" became "too": invisible vehicles are now covered. One word, a real
  // change in what the policy pays for.
  supersEdit: (r) => ({ ...r, clauses: r.clauses.map((c, i) => i === 3
    ? [c[0], c[1].replace('Invisible vehicles are not:', 'Invisible vehicles are too:')] : c) }),
};
globalThis.QUOTE_PDF_BUILD = globalThis.QUOTE_PDF_BUILDS.v2;
