// Post-submit banner. Reference and premium come from the rating engine, so the page and
// POST /api/quote agree exactly for the same data.
//
//   Quote submitted — reference #IC-41487 · Estimated premium $106/mo
//
// Query switches inject a REAL defect on demand:
//   ?bug=unit    -> $217/yr   (billing period wrong)
//   ?bug=symbol  -> 245/mo    (currency symbol dropped)
//   ?bug=ref     -> #IC-553   (reference number malformed)
//
// The numbers come from the rating engine (/quote-engine.js -> POST /api/quote). If the
// engine is unreachable, random values are used.
(function () {
  function rnd(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

  var params = new URLSearchParams(location.search);
  var bug = params.get('bug');

  // Random fallback, computed once so a rerender of the same page load is stable.
  var fbRef = 'IC-' + rnd(10000, 99999);
  var fbAmt = rnd(100, 249);  // floor 100: a 2-digit vs 3-digit pairing shifts the "/mo" literal, which a Currency dynamic region cannot absorb

  function build(ref, amt) {
    var premium = '$' + amt + '/mo';
    if (bug === 'unit')   { premium = '$' + amt + '/yr'; }
    if (bug === 'symbol') { premium = amt + '/mo'; }
    if (bug === 'ref')    { ref = 'IC-' + rnd(100, 999); }
    return { ref: ref, premium: premium };
  }

  // The quote PDF (/quote-pdf.js) prints the same reference and premium, bugs included.
  var fb = build(fbRef, fbAmt);
  window.quoteResult = { ref: fb.ref, premium: fb.premium, breakdown: null };

  function paint(el, key, vars, text) {
    el.classList.remove('is-skeleton');
    el.removeAttribute('aria-busy');
    el.textContent = text;
    // Translated by /i18n.js when a language other than English is active.
    el.setAttribute('data-i18n', key);
    el.setAttribute('data-i18n-vars', JSON.stringify(vars));
    if (window.i18n) window.i18n.apply(el);
    el.classList.add('on');
  }

  // Tiered loading states while the engine prices the quote (styles in loading.css):
  //   1. button loader   "Get quote" shows three dots, straight away
  //   2. content skeleton the result area shows placeholder bars, if pricing is still running
  //                       after SKELETON_DELAY_MS
  //   3. loaded           the result banner (paint), button back to normal
  // Each tier has a matching variant in Figma ("Quote / loading state" component set), checked by
  // tests/playwright/figma-loading-states.spec.js (which steps time with Playwright's page.clock).
  var SKELETON_DELAY_MS = 400;

  function buttonLoading(on) {
    var btn = document.getElementById('submitQuote');
    if (!btn) return;
    btn.classList.toggle('is-loading', on);
    btn.disabled = on;
    if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
  }

  function skeleton(el) {
    el.textContent = '';
    el.removeAttribute('data-i18n');
    el.removeAttribute('data-i18n-vars');
    el.setAttribute('aria-busy', 'true');
    ['wide', 'narrow'].forEach(function (w) {
      var bar = document.createElement('span');
      bar.className = 'sk-bar sk-' + w;
      el.appendChild(bar);
    });
    el.classList.add('is-skeleton', 'on');
  }

  // Resolves after the banner is final and window.quoteResult is set.
  window.showQuoteResult = function () {
    var el = document.querySelector('.result');
    var engine = window.quoteEngine;
    var payload = engine ? engine.collect(document.getElementById('quoteForm')) : {};
    var priced = engine ? engine.price(payload) : Promise.resolve({ ok: false, offline: true });

    buttonLoading(true);
    var tier2 = setTimeout(function () { skeleton(el); }, SKELETON_DELAY_MS);
    priced = priced.then(function (res) { clearTimeout(tier2); buttonLoading(false); return res; });

    return priced.then(function (res) {
      if (res.ok === false && res.errors) {
        var msgs = res.errors.map(function (e) { return e.message; }).join('; ');
        window.quoteResult = { ref: null, premium: null, breakdown: null, errors: res.errors };
        paint(el, 'quote.error', { messages: msgs }, 'Please check: ' + msgs);
        return;
      }
      var q;
      if (res.ok) {
        var amt = Math.round(res.result.monthlyPremium);
        q = build(res.result.quoteId, amt);
        q.breakdown = res.result;
      } else {
        q = build(fbRef, fbAmt);   // engine offline: today's random values
        q.breakdown = null;
      }
      window.quoteResult = { ref: q.ref, premium: q.premium, breakdown: q.breakdown };
      paint(el, 'quote.result', { ref: q.ref, premium: q.premium },
            'Quote submitted — reference #' + q.ref + ' · Estimated premium ' + q.premium);
    });
  };
})();
