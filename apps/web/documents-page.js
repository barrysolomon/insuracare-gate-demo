// The Documents page's list, shared by every build: reads the build's own documents/index.json
// (vN/documents/, next to the page, written by scripts/make-documents.mjs) and fills the
// table's <tbody>, so every link carries the version, e.g. /v2/documents/<file>.pdf. Each row gets
// View (the browser's PDF viewer, new tab) and Download, a split button: the main half saves
// the PDF (the default), the caret opens a menu of formats (PDF, DOCX).
//
// A table with data-plain renders the actions as clickable <span>s instead of links, the
// way v2 renders all its controls.
(function () {
  var table = document.querySelector('[data-documents]');
  if (!table) return;
  var plain = table.hasAttribute('data-plain');
  var dir = new URL('documents/', location.href).pathname;
  var body = table.querySelector('tbody');
  var chip = { Paid: 'chip-ok', Document: 'chip-teal', Denied: 'chip-red', Escalated: 'chip-red', 'Action needed': 'chip-red' };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function action(label, href, download, key) {
    key = key || (download ? 'docs.download' : 'docs.view');
    if (!plain) {
      var a = tag(el('a', 'doclink', label), key);
      a.href = href;
      if (download) a.setAttribute('download', ''); else a.target = '_blank';
      return a;
    }
    var s = tag(el('span', 'doclink', label), key);
    s.tabIndex = 0;
    s.addEventListener('click', function () {
      if (!download) return void window.open(href, '_blank');
      var a = document.createElement('a'); a.href = href; a.download = ''; a.click();
    });
    return s;
  }
  // Download as a split button. v2 (plain) gets spans and no ARIA, like the rest of its controls.
  var open = null;
  function close() {
    if (!open) return;
    open.menu.hidden = true;
    if (!plain) open.caret.setAttribute('aria-expanded', 'false');
    open = null;
  }
  document.addEventListener('click', function (e) { if (open && !open.wrap.contains(e.target)) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  function split(pdf, docx) {
    var wrap = el('span', 'docsplit');
    wrap.appendChild(action('Download', pdf, true));
    var caret = el(plain ? 'span' : 'button', 'docsplit-caret', '\u25BE');
    if (plain) caret.tabIndex = 0;
    else {
      caret.type = 'button';
      caret.setAttribute('aria-haspopup', 'menu');
      caret.setAttribute('aria-expanded', 'false');
      caret.setAttribute('aria-label', 'More download formats');
      caret.setAttribute('data-i18n-attr', 'aria-label:' + 'docs.moreFormats'); // split so i18n:check sees the key
    }
    var menu = el('span', 'docsplit-menu');
    menu.hidden = true;
    if (!plain) menu.setAttribute('role', 'menu');
    [['PDF', pdf, 'docs.pdf'], ['DOCX', docx, 'docs.docx']].forEach(function (f) {
      if (!f[1]) return;
      var item = action(f[0], f[1], true, f[2]);
      item.className = 'docsplit-item';
      if (!plain) item.setAttribute('role', 'menuitem');
      item.addEventListener('click', close);
      menu.appendChild(item);
    });
    var self = { wrap: wrap, caret: caret, menu: menu };
    caret.addEventListener('click', function () {
      var was = open === self;
      close();
      if (was) return;
      menu.hidden = false;
      if (!plain) caret.setAttribute('aria-expanded', 'true');
      open = self;
    });
    wrap.appendChild(caret);
    wrap.appendChild(menu);
    return wrap;
  }
  // i18n keys for the data-driven strings; /i18n.js translates them when a language other
  // than English is active (the English text below stays the default render).
  var TYPE = { 'Claim notice': 'claimNotice', Receipt: 'receipt', 'Claim payment': 'claimPayment',
    Invoice: 'invoice', 'Policy document': 'policyDocument', 'Claim decision': 'claimDecision',
    'Policy notice': 'policyNotice' };
  var TITLE = {
    'Subrogation demand — City of Metroville': 'subrogation',
    'Payment receipt — thank you': 'paymentReceipt',
    'Claim escalated — load-bearing wall relocated': 'escalationWall',
    'Explanation of benefits — sedan compressed': 'eobSedan',
    'Premium invoice — September 2026': 'premiumInvoice',
    'Declarations page — personal liability': 'declarationsLiability',
    'Claim denial — roof failure': 'denialRoof',
    'Liability defense declined — Sansweet v. Parr': 'defenseDeclined',
    'Underwriting review — premium surcharge': 'underwritingSurcharge',
    'Reservation of rights — Metroville elevated train': 'reservationMonorail'
  };
  var STATUS = { 'In review': 'status.inReview', Paid: 'status.paid', Escalated: 'status.escalated',
    Document: 'common.document', Denied: 'status.denied', 'Action needed': 'status.actionNeeded' };
  function tag(e, key, vars) {
    if (!key) return e;
    e.setAttribute('data-i18n', key);
    if (vars) e.setAttribute('data-i18n-vars', JSON.stringify(vars));
    return e;
  }
  function statusKey(s) {
    var due = /^Due (.+)$/.exec(s);
    return due ? ['common.due', { date: due[1] }] : [STATUS[s]];
  }
  function policyKey(p) {
    if (p === 'Household · all policies') return ['policy.household'];
    var m = /^(Auto|Property|Liability|Umbrella) · (.+)$/.exec(p);
    return m ? ['policy.' + m[1].toLowerCase(), { id: m[2] }] : [];
  }

  function date(iso) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US',
      { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' });
  }

  fetch(dir + 'index.json').then(function (r) { return r.json(); }).then(function (docs) {
    docs.forEach(function (d) {
      var href = dir + d.file;
      var tr = el('tr');
      tr.appendChild(el('td', 'td num docdate', date(d.date)));
      var t = el('td', 'td'); t.appendChild(tag(el('b', null, d.title), TITLE[d.title] && 'docs.title.' + TITLE[d.title])); t.appendChild(el('br'));
      t.appendChild(tag(el('span', 'docmeta', d.type + ' · ' + d.ref),
        TYPE[d.type] && 'docs.type.' + TYPE[d.type], { ref: d.ref }));
      tr.appendChild(t);
      tr.appendChild(tag.apply(null, [el('td', 'td', d.policy)].concat(policyKey(d.policy))));
      tr.appendChild(el('td', 'td num', d.amount));
      var s = el('td', 'td');
      s.appendChild(tag.apply(null, [el('span', 'chip' + (chip[d.status] ? ' ' + chip[d.status] : ''), d.status)]
        .concat(statusKey(d.status))));
      tr.appendChild(s);
      var a = el('td', 'td docactions');
      a.appendChild(action('View', href, false));
      a.appendChild(split(href, d.docx && dir + d.docx));
      tr.appendChild(a);
      body.appendChild(tr);
    });
    if (window.i18n) window.i18n.apply(body);
    table.setAttribute('data-loaded', String(docs.length));
  });
})();
