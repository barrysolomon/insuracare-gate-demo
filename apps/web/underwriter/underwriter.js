// Underwriter settings page. Every input carries data-testid = its settings path.
(function () {
  var LEVELS = ['basic', 'standard', 'premium'];
  var MISTAKES = ['none', 'rows-dont-sum', 'deductible-ignores-coverage', 'double-discount', 'monthly-div-10'];
  var EXAMPLE = {
    firstName: 'Dana', lastName: 'Reyes', email: 'dana@example.com', dob: '1987-03-14', zip: '30301',
    vehicleYear: 2019, vehicleMake: 'Honda', vin: '1HGCM82633A004352', coverage: 'standard', paperless: true
  };
  var settings = null;
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tokens(path) { return path.match(/[^.\[\]]+/g); }
  function getPath(o, path) { return tokens(path).reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) {
    var t = tokens(path), a = o;
    for (var i = 0; i < t.length - 1; i++) a = a[t[i]];
    a[t[t.length - 1]] = v;
  }

  // kind: num | text | bool | list | select
  function field(path, label, kind) {
    var v = getPath(settings, path), id = 'f-' + path, h;
    var ep = esc(path), eid = esc(id);
    if (kind === 'bool') h = '<input type="checkbox" data-testid="' + ep + '" data-path="' + ep + '" data-kind="bool" id="' + eid + '"' + (v ? ' checked' : '') + '>';
    else if (kind === 'select') h = '<select data-testid="' + ep + '" data-path="' + ep + '" data-kind="text" id="' + eid + '">' +
      MISTAKES.map(function (m) { return '<option value="' + m + '"' + (m === v ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>';
    else h = '<input type="text" inputmode="' + (kind === 'num' ? 'decimal' : 'text') + '" data-testid="' + ep + '" data-path="' + ep + '" data-kind="' + kind +
      '" id="' + eid + '" value="' + esc(kind === 'list' ? (v || []).join(', ') : v == null ? '' : v) + '">';
    return '<div class="uw-field"><label for="' + eid + '">' + esc(label) + '</label>' + h +
      '<span class="uw-warn" data-warn="' + ep + '" data-testid="warning:' + ep + '"></span></div>';
  }
  function grid(items) { return '<div class="uw-grid">' + items.join('') + '</div>'; }
  function card(title, inner) { return '<section class="uw-card"><h2>' + title + '</h2>' + inner + '</section>'; }
  function mapFields(base, label) {
    return grid(Object.keys(getPath(settings, base)).map(function (k) { return field(base + '.' + k, label + ' ' + k, 'num'); }));
  }
  function bands(key, label) {
    return grid(settings[key].map(function (b, i) {
      return field(key + '[' + i + '].maxAge', label + ' band ' + (i + 1) + ' max age', 'num') +
        field(key + '[' + i + '].factor', label + ' band ' + (i + 1) + ' factor', 'num');
    }));
  }

  function render() {
    var s = settings, h = '';
    $('rules-version').textContent = s.rulesVersion;
    h += card('Coverage levels', LEVELS.map(function (lv) {
      var p = 'coverage.' + lv, c = s.coverage[lv];
      return '<h3>' + lv + '</h3>' + grid([
        field(p + '.baseAnnual', 'Base annual', 'num'),
        field(p + '.liabilityLimit', 'Liability limit', 'num'),
        field(p + '.defaultDeductible', 'Default deductible', 'num')
      ].concat(c.deductibleOptions.map(function (_, i) { return field(p + '.deductibleOptions[' + i + ']', 'Deductible option ' + (i + 1), 'num'); }))
       .concat(Object.keys(c.deductibleAdjust).map(function (k) { return field(p + '.deductibleAdjust.' + k, 'Adjustment % at ' + k + ' deductible', 'num'); })));
    }).join(''));
    h += card('Driver &amp; territory', '<h3>Driver age bands</h3>' + bands('ageBands', 'Age') +
      '<h3>Territory factors by ZIP prefix</h3>' + grid([field('territory.default', 'Default territory factor', 'num')]) + mapFields('territory.prefixes', 'ZIP prefix'));
    h += card('Vehicle', bands('vehicleAgeBands', 'Vehicle age'));
    h += card('Add-ons', Object.keys(s.addOns).map(function (k) {
      var a = s.addOns[k], p = 'addOns.' + k;
      return '<h3>' + esc(k) + '</h3>' + grid([
        field(p + '.label', 'Label', 'text'),
        a.annual !== undefined ? field(p + '.annual', 'Annual price', 'num') : field(p + '.percentOfBase', 'Percent of base', 'num'),
        field(p + '.coverages', 'Allowed coverages (comma separated)', 'list')
      ]);
    }).join(''));
    h += card('Discounts &amp; fees', grid([field('paperlessDiscountPct', 'Paperless discount %', 'num'), field('fees', 'Fees', 'num')]));
    h += card('Referral &amp; decline', grid([
      field('referral.minAge', 'Refer drivers under age', 'num'),
      field('referral.maxVehicleAge', 'Refer vehicles older than', 'num'),
      field('decline.minAge', 'Decline drivers under age', 'num')
    ]));
    h += card('Defaults (used when a field is missing)', grid([
      field('defaults.coverage', 'Coverage', 'text'),
      field('defaults.age', 'Driver age', 'num'),
      field('defaults.vehicleAge', 'Vehicle age', 'num'),
      field('defaults.zip', 'ZIP', 'text'),
      field('defaults.paperless', 'Paperless', 'bool')
    ]));
    h += card('Underwriting mistake', grid([
      field('underwritingMistake', 'Mistake', 'select'),
      field('exposeMistake', 'Expose mistake in the quote response', 'bool')
    ]));
    $('sections').innerHTML = h;
  }

  function collect() {
    var next = JSON.parse(JSON.stringify(settings));
    document.querySelectorAll('#sections [data-path]').forEach(function (el) {
      var k = el.getAttribute('data-kind'), v;
      if (k === 'bool') v = el.checked;
      else if (k === 'list') v = el.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      else if (k === 'num') { var t = el.value.trim(); v = /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : el.value; }
      else v = el.value;
      setPath(next, el.getAttribute('data-path'), v);
    });
    return next;
  }

  function clearMarks() {
    $('errors').innerHTML = '';
    document.querySelectorAll('[data-warn]').forEach(function (w) { w.textContent = ''; });
    document.querySelectorAll('.uw-bad').forEach(function (e) { e.classList.remove('uw-bad'); });
  }
  function showWarnings(list) {
    (list || []).forEach(function (w) {
      var el = document.querySelector('[data-warn="' + CSS.escape(w.field) + '"]');
      if (el) el.textContent = el.textContent ? el.textContent + '; ' + w.message : w.message;
      else $('errors').insertAdjacentHTML('beforeend', '<li class="uw-warn-li" data-testid="warning:' + esc(w.field) + '">Warning, ' + esc(w.field) + ': ' + esc(w.message) + '</li>');
    });
  }
  function showErrors(list) {
    $('errors').innerHTML = list.map(function (e) { return '<li data-testid="error:' + esc(e.field) + '">' + esc(e.field) + ': ' + esc(e.message) + '</li>'; }).join('');
    list.forEach(function (e) {
      var el = document.querySelector('[data-path="' + CSS.escape(e.field) + '"]');
      if (el) el.classList.add('uw-bad');
    });
  }
  function json(method, url, body) {
    var o = { method: method, headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, body: j }; }, function () { return { status: r.status, body: {}, bad: true }; });
    }).catch(function () { return { status: 0, body: {} }; });
  }

  function save() {
    var next = collect();
    clearMarks(); $('status').textContent = '';
    return json('PUT', '/api/settings', next).then(function (r) {
      if (r.status === 200) {
        settings = r.body.settings; render(); showWarnings(r.body.warnings);
        var n = (r.body.warnings || []).length;
        $('status').textContent = 'Saved' + (n ? ' with ' + n + ' warning' + (n > 1 ? 's' : '') : '');
      } else showErrors(r.body.errors || [{ field: 'settings', message: 'Save failed (' + r.status + ')' }]);
    });
  }
  function reset() {
    clearMarks();
    return json('POST', '/api/settings/reset').then(function (r) {
      if (r.status !== 200 || !r.body.settings) return showErrors([{ field: 'settings', message: 'Reset failed (' + r.status + ')' }]);
      settings = r.body.settings; render(); $('status').textContent = 'Reset to defaults';
    });
  }

  function send() {
    $('try-error').innerHTML = ''; $('try-response').textContent = ''; $('try-rows').innerHTML = '';
    var payload;
    try { payload = JSON.parse($('try-payload').value); }
    catch (e) { $('try-error').innerHTML = '<li>Payload is not valid JSON</li>'; return Promise.resolve(); }
    return json('POST', '/api/quote', payload).then(function (r) {
      if (!r.status || r.bad) { $('try-error').innerHTML = '<li>Request failed: ' + (r.status ? 'server returned ' + r.status + ' without JSON' : 'the server did not answer') + '</li>'; return; }
      $('try-response').textContent = JSON.stringify(r.body, null, 2);
      if (r.body && r.body.rows) {
        $('try-rows').innerHTML = '<tr><th>Row</th><th>Amount</th></tr>' + r.body.rows.map(function (x) {
          return '<tr><td>' + esc(x.label) + '</td><td>' + Number(x.amount).toFixed(2) + '</td></tr>';
        }).join('');
      }
    });
  }

  $('save').addEventListener('click', save);
  $('reset').addEventListener('click', reset);
  $('try-send').addEventListener('click', send);
  $('try-payload').value = JSON.stringify(EXAMPLE, null, 2);
  json('GET', '/api/settings').then(function (r) {
    if (r.status !== 200) return showErrors([{ field: 'settings', message: 'Could not load settings (' + r.status + ')' }]);
    settings = r.body; render();
  });
})();
