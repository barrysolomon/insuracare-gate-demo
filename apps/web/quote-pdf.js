// The quote PDF renderer (page 1 the quote, page 2 the Supers Rider), shared by every build. The build's own look — colours, table
// copy, the planted bugs — comes from that build's quote-pdf-build.js, which is where
// v3's targeted diffs live. Keep this file free of build-specific values.
//
// Browser: <script src="/quote-pdf.js"> after the layout and build scripts. When a quote
// is generated, it builds the PDF and shows two links beside the result banner: View
// (opens it in the browser's PDF viewer, new tab) and Download.
//
// Node: `import '../quote-pdf.js'` defines globalThis.buildQuotePdf for the spec's
// local pre-flight (no DOM is touched there).

// jsPDF writes colours rounded to two decimals of 0..1, so a build's colours are
// written as those fractions and converted here: what you read in a build file is
// exactly what lands in the PDF.
function rgb(f) { return f.map(function (c) { return Math.round(c * 255); }); }

/**
 * @param {any} JsPDF  jsPDF constructor
 * @param {{ name: string, email: string, dob: string, zip: string, vehicle: string,
 *           vin: string, coverage: string, ref: string, issued: string, premium: string }} d
 * @param {any} build  a QUOTE_PDF_BUILDS entry
 * @param {URLSearchParams} [params]  ?bug=row / ?bug=col drop a coverage row / column
 *                                    where the build plants one (v3 only)
 */
globalThis.buildQuotePdf = function (JsPDF, d, build, params) {
  var L = globalThis.QUOTE_PDF_LAYOUT;
  var doc = new JsPDF({ unit: 'pt', format: 'letter' });
  var ink = rgb(build.ink);

  quotePdfHeader(doc, build);

  // Policyholder + vehicle.
  doc.setTextColor.apply(doc, ink);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text('Auto policy quote', 48, L.holderTop);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
  [
    'Policyholder: ' + d.name,
    'Email: ' + d.email + '    Date of birth: ' + d.dob + '    ZIP: ' + d.zip,
    'Vehicle: ' + d.vehicle + (d.vin ? '    VIN: ' + d.vin : ''),
    'Coverage level: ' + d.coverage,
  ].forEach(function (line, i) { doc.text(line, 48, L.holderTop + 26 + i * 18); });

  // Coverage table.
  var c = L.coverage;
  doc.setFillColor.apply(doc, rgb(build.tableHead));
  doc.rect(c.x, c.y, c.w, L.rowH, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  var bug = params ? params.get('bug') : null;
  var dropCol = bug === 'col' && build.bugCol != null ? build.bugCol : -1;
  var keep = function (_, j) { return j !== dropCol; };
  build.columns.forEach(function (h, j) { if (keep(h, j)) doc.text(h, L.cols[j], c.y + 16); });
  doc.setFont('helvetica', 'normal');
  var rows = build.rows;
  if (bug === 'row' && build.bugRow != null) {
    rows = rows.filter(function (_, i) { return i !== build.bugRow; });
  }
  doc.setDrawColor.apply(doc, rgb(build.tableRule)); doc.setLineWidth(0.5);
  rows.forEach(function (r, i) {
    var y = c.y + L.rowH * (i + 1);
    r.forEach(function (cell, j) { if (keep(cell, j)) doc.text(cell, L.cols[j], y + 16); });
    doc.line(c.x, y + L.rowH, c.x + c.w, y + L.rowH);
  });

  // Beat 1's hairline (a build may omit it — v2's bug).
  if (build.divider) {
    doc.setDrawColor.apply(doc, rgb(build.divider)); doc.setLineWidth(1);
    doc.line(L.divider.x, L.dividerY, L.divider.x + L.divider.w, L.dividerY);
  }

  // Volatile block — labels in one column, values in their own, each last on its line.
  doc.setFontSize(11);
  var labels = build.detailLabels || ['Reference', 'Issued', 'Estimated premium'];
  ['#' + d.ref, d.issued, d.premium].map(function (v, i) { return [labels[i], v]; })
    .forEach(function (lv, i) {
      if (lv[0]) doc.text(lv[0], L.dynamic.x, L.dynamicLines[i]);
      doc.text(lv[1], L.dynamicValueX, L.dynamicLines[i]);
    });

  // Fine print + signature.
  doc.setFontSize(8.5);
  doc.text(build.finePrint, 48, L.finePrintY, { maxWidth: 516 });
  doc.setLineWidth(0.75); doc.setDrawColor.apply(doc, ink);
  doc.line(48, L.signatureY, 288, L.signatureY);
  doc.text('Policyholder signature', 48, L.signatureY + 14);

  // Page 2 — the Supers Rider. Same header, then numbered clauses wrapped to the margins.
  var S = L.supers;
  var rider = build.supersEdit ? build.supersEdit(SUPERS_RIDER) : SUPERS_RIDER;
  doc.addPage();
  quotePdfHeader(doc, build);
  doc.setTextColor.apply(doc, ink);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  var title = doc.splitTextToSize(rider.title, S.w);
  doc.text(title, S.x, S.titleY);
  var y = S.titleY + title.length * S.titleLineH + S.clauseGap;
  rider.clauses.forEach(function (c, i) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text((i + 1) + '.', S.x, y);
    doc.text(c[0], S.x + S.indent, y);
    var heading = doc.getTextWidth(c[0]) + S.headingGap;
    doc.setFont('helvetica', 'normal');
    // The heading's line carries the start of the body; the rest wraps under the indent.
    var lines = doc.splitTextToSize(c[1], S.w - S.indent - heading);
    doc.text(lines[0], S.x + S.indent + heading, y);
    var rest = lines.length > 1 ? doc.splitTextToSize(lines.slice(1).join(' '), S.w - S.indent) : [];
    rest.forEach(function (line, k) { doc.text(line, S.x + S.indent, y + (k + 1) * S.lineH); });
    y += (rest.length + 1) * S.lineH + S.clauseGap;
  });
  doc.setFont('helvetica', 'italic'); doc.setFontSize(10);
  doc.text(rider.closing, S.x, y + S.clauseGap);
  return doc;
};

// Header band + red stripe + wordmark, on every page.
function quotePdfHeader(doc, build) {
  var L = globalThis.QUOTE_PDF_LAYOUT;
  doc.setFillColor.apply(doc, rgb(build.band));
  doc.rect(L.band.x, L.band.y, L.band.w, L.band.h, 'F');
  doc.setFillColor.apply(doc, rgb(build.stripe));
  doc.rect(0, L.stripeY, L.page.w, L.stripeH, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(22);
  doc.text(build.wordmark || 'Insuracare', 48, 44);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text('PROTECTION, PERFECTED', 48, 58);
}

// Page 2's copy, shared by every build. A build's `supersEdit(rider)` may return an edited
// copy (v2 does, to plant a defect); build files load first, hence a function, not a value.
// [heading, body] per clause.
var SUPERS_RIDER = {
  title: 'Supers Rider \u2014 Exclusions, Exceptions & Things We Saw on the News',
  clauses: [
    ['Collateral damage.', '\u201cHelping\u201d is not a covered peril. This includes trains stopped by hand, buildings used as handholds, and any car lifted overhead \u201cjust to get it out of the way.\u201d'],
    ['Elasticity.', 'Stretch-related claims are limited to one city block per incident. Policyholders used as a parachute, a speedboat or a bridge are excluded, as is anyone who walked across them.'],
    ['Super speed.', 'Speeding tickets are not covered. \u201cI was technically running\u201d is not a defense. Sonic booms in a school zone void this policy.'],
    ['Force fields.', 'Force-field damage is covered. Invisible vehicles are not: if you cannot see it, neither can the adjuster.'],
    ['Infant powers.', 'Claims involving fire, lasers, raccoons, demonic transformation or passing through walls are pre-denied. A weekend with Edna Mode is a pre-existing condition.'],
    ['Ice.', 'Roads made slick by the policyholder are the policyholder\u2019s fault. Loss of a super suit after a spouse moves it \u201cfor safety\u201d is not a covered peril.'],
    ['The Mode Clause.', 'NO CAPES. Any loss involving a cape is excluded: snagged on a missile fin, caught in a jet turbine, or pulled into a vortex.'],
    ['Monologuing.', 'Delays caused by a villain\u2019s monologue do not extend the claims window.'],
    ['Robots.', 'An Omnidroid rampage is an Act of Syndrome, not an Act of God.'],
    ['Secret identities.', 'A claim filed under a secret identity must still be signed by the real policyholder. Rick Dicker may make the paperwork disappear. We will not.'],
  ],
  closing: 'Insuracare is not responsible for the Underminer. Nobody is.',
};

// Browser glue, in an IIFE so nothing here lands on window.
if (typeof document !== 'undefined') (function () {
  var params = new URLSearchParams(location.search);

  function pad(n) { return String(n).padStart(2, '0'); }
  // Fields are found by PLACEHOLDER, the one thing every build keeps: v2 renames every id,
  // turns labels into <div>s and puts the email field in an open shadow root.
  function field(ph) {
    var sel = '[placeholder="' + ph + '"]';
    var el = document.querySelector(sel);
    if (!el) {
      document.querySelectorAll('*').forEach(function (host) {
        if (!el && host.shadowRoot) el = host.shadowRoot.querySelector(sel);
      });
    }
    return el;
  }
  function val(ph) { var el = field(ph); return el ? el.value.trim() : ''; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function quoteData() {
    var q = window.quoteResult || {};
    var now = new Date();
    var cov = document.querySelector('input[type="radio"]:checked');
    var year = document.querySelector('select.ctl');
    return {
      name: (val('Robert') + ' ' + val('Parr')).trim(),
      email: val('r.parr@example.com'), dob: val('MM/DD/YYYY'), zip: val('80301'),
      vehicle: (year ? year.value + ' ' : '') + val('Incredibile'), vin: val('1NCRD8L3M0B1L3007'),
      coverage: cov ? cap(cov.value) : 'Not selected',
      ref: q.ref || '', premium: q.premium || '',
      issued: pad(now.getMonth() + 1) + '/' + pad(now.getDate()) + '/' + now.getFullYear(),
    };
  }

  var links = document.getElementById('pdfLinks');
  var view = document.getElementById('viewPdf');
  var save = document.getElementById('downloadPdf');
  if (!links || !view || !save || !window.showQuoteResult) return;

  var submitted = false, loaded = false, url = null;
  // Builds the PDF from the form as submitted, points both links at it, and shows them —
  // only once a quote exists AND jsPDF has loaded, so neither link can lead to a missing
  // library. Re-submitting rebuilds it. (.btn sets display, so the row is toggled by style.)
  function publish() {
    if (!submitted || !loaded) return;
    var d = quoteData();
    var doc = globalThis.buildQuotePdf(window.jspdf.jsPDF, d, globalThis.QUOTE_PDF_BUILD, params);
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(doc.output('blob'));
    view.href = url;
    save.href = url;
    save.download = 'insuracare-quote-' + d.ref + '.pdf';
    links.style.display = 'block';
  }
  var s = document.createElement('script');
  s.src = '/vendor/jspdf.umd.min.js';
  s.onload = function () { loaded = true; publish(); };
  document.head.appendChild(s);
  // "A quote exists" = result.js's showQuoteResult, which every build's submit path calls
  // (v1/v3 a form submit, v2 a div's click/keydown).
  var show = window.showQuoteResult;
  window.showQuoteResult = function () {
    // result.js's showQuoteResult is async (it asks the rating engine): wait for it so
    // publish() reads the final window.quoteResult.
    return Promise.resolve(show.apply(this, arguments)).then(function () {
      // An engine validation error leaves no quote to print.
      if (window.quoteResult && window.quoteResult.errors) return;
      submitted = true; publish();
    });
  };
})();
