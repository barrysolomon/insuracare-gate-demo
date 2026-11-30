// v1's quote PDF look — the BASELINE for tests/quote-pdf.spec.js. Colours are 0..1
// fractions at two decimals because that is all the precision jsPDF writes (see
// /quote-pdf.js); the renderer and the box geometry are shared by every build.
(globalThis.QUOTE_PDF_BUILDS ||= {}).v1 = {
  ink:       [0.11, 0.08, 0.07], // --ink #1B1512
  band:      [0.11, 0.08, 0.07], // the header bar, as on the web pages
  stripe:    [0.78, 0.06, 0.18], // --red #C8102E
  tableHead: [0.94, 0.90, 0.83], // --cream-2 #EFE6D4
  tableRule: [0.85, 0.81, 0.76],
  divider:   [0.60, 0.60, 0.60],
  columns: ['Coverage', 'Limit', 'Deductible'],
  rows: [
    ['Bodily injury liability',   '$100,000 / $300,000', 'None'],
    ['Property damage liability', '$50,000',             'None'],
    ['Collision',                 'Actual cash value',   '$500'],
    ['Comprehensive',             'Actual cash value',   '$250'],
  ],
  bugRow: null,
  bugCol: null,
  finePrint: 'This quote is an estimate based on the information provided and is valid for 30 days. ' +
             'Coverage is subject to underwriting review and the terms of the issued policy.',
};
globalThis.QUOTE_PDF_BUILD = globalThis.QUOTE_PDF_BUILDS.v1;
