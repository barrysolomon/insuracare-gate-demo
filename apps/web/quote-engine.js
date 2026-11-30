// Client for the local rating engine (POST /api/quote). Loaded before each build's
// result.js. Exposes window.quoteEngine:
//   collect(form) -> payload   form fields -> API field names (v1/v3/v4 by name, v2 by its qx_* ids)
//   price(payload) -> Promise<{ok:true,result} | {ok:false,errors} | {ok:false,offline:true}>
// Nothing here throws: an unreachable or misbehaving engine resolves to {offline:true}
// so the page can fall back to its random values.
(function () {
  var TIMEOUT_MS = 1500;

  // v2 renames every control (qx_01...); the labels' data-i18n keys confirm the mapping.
  var V2 = {
    qx_01: 'firstName', qx_02: 'lastName', qx_04: 'dob', qx_05: 'zip',
    qx_06: 'vehicleYear', qx_07: 'vehicleMake', qx_08: 'vin', cvg: 'coverage', rx_p: 'paperless'
  };
  var PLAIN = ['firstName', 'lastName', 'email', 'dob', 'zip', 'vehicleYear', 'vehicleMake', 'vin'];

  function collect(form) {
    var root = form || document;
    var out = {};
    function put(api, v) { if (v !== undefined && v !== null && String(v).trim() !== '') out[api] = String(v).trim(); }
    function byName(name) { return root.querySelector('[name="' + name + '"]'); }

    PLAIN.forEach(function (n) { var el = byName(n); if (el) put(n, el.value); });
    Object.keys(V2).forEach(function (n) {
      var el = byName(n);
      if (!el) return;
      var api = V2[n];
      if (el.type === 'checkbox') out[api] = !!el.checked;
      else if (el.type === 'radio') { var on = root.querySelector('[name="' + n + '"]:checked'); if (on) put(api, on.value); }
      else put(api, el.value);
    });
    // v2 keeps the email in <ic-secure>'s shadow root.
    var sec = document.querySelector('ic-secure');
    var em = sec && sec.shadowRoot && sec.shadowRoot.querySelector('#qx_email');
    if (em) put('email', em.value);

    var cov = root.querySelector('[name="coverage"]:checked');
    if (cov) put('coverage', cov.value);
    var pl = byName('paperless');
    if (pl && pl.type === 'checkbox') out.paperless = !!pl.checked;
    return out;
  }

  function price(payload) {
    var offline = { ok: false, offline: true };
    if (typeof fetch !== 'function') return Promise.resolve(offline);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, TIMEOUT_MS);
    var req = fetch('/api/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.json().then(function (body) {
        if (r.status === 200 && body && typeof body.monthlyPremium === 'number') return { ok: true, result: body };
        if (r.status === 400 && body && Array.isArray(body.errors)) return { ok: false, errors: body.errors };
        return offline;
      });
    }).catch(function () { return offline; });
    // Without AbortController, still never wait past the timeout.
    var cap = new Promise(function (res) { setTimeout(function () { res(offline); }, TIMEOUT_MS + 100); });
    return Promise.race([req, cap]).then(function (v) { clearTimeout(timer); return v; });
  }

  window.quoteEngine = { collect: collect, price: price };
})();
