// Page-text translation for every build (v1, v2, v3). One flat JSON per language in /i18n/,
// keyed with dotted names ("quote.heading"); the page marks what to translate:
//   data-i18n="key"                 textContent
//   data-i18n-html="key"            innerHTML (only for strings that carry markup, e.g. <strong>)
//   data-i18n-attr="placeholder:key;aria-label:key"
//   data-i18n-vars='{"id":"C-8842"}'  values for {{id}} in the string
//
// Picking the language, first match wins:
//   ?lang=es in the URL  ->  localStorage "ic-lang"  ->  English.
// The browser locale is deliberately NOT consulted, so an automated run lands on English
// unless the test asks for ?lang=.
//
// English is a no-op: the HTML already carries the English text inline (scripts/i18n-check.js
// keeps it identical to en.json, and --fix rewrites it from en.json), so the default page is
// byte-for-byte what it was and no baseline moves. Any other language is loaded synchronously
// and applied before the first paint after this script, so a ?lang=es run never sees English.
//
// The globe toggle is presenter chrome like /switcher.js: hidden from automated browsers and
// on #clean, so it never shows up in a baseline. Tests switch with ?lang=, or window.i18n.set().
(function () {
  var LANGS = ['en', 'es'];
  var STORE = 'ic-lang';
  var dicts = {};

  function load(lang) {
    if (dicts[lang]) return dicts[lang];
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/i18n/' + lang + '.json', false);
      xhr.send();
      dicts[lang] = xhr.status === 200 ? JSON.parse(xhr.responseText) : {};
    } catch (e) { dicts[lang] = {}; }
    return dicts[lang];
  }

  function stored() { try { return localStorage.getItem(STORE); } catch (e) { return null; } }
  function store(lang) { try { localStorage.setItem(STORE, lang); } catch (e) {} }

  function detect() {
    var q = new URLSearchParams(location.search).get('lang');
    if (LANGS.indexOf(q) >= 0) { store(q); return q; }
    var s = stored();
    return LANGS.indexOf(s) >= 0 ? s : 'en';
  }

  var current = detect();

  // Look the key up in the current language, then English. Existence is checked directly
  // (never "the key came back unchanged"), and a miss returns null so the caller keeps the
  // inline English instead of showing a raw key.
  function lookup(key) {
    var d = load(current);
    if (Object.prototype.hasOwnProperty.call(d, key)) return d[key];
    if (current !== 'en') {
      console.warn('[i18n-missing] ' + current + ' ' + key);
      var en = load('en');
      if (Object.prototype.hasOwnProperty.call(en, key)) return en[key];
    }
    return null;
  }

  function fill(str, vars) {
    return str.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, function (m, name) {
      return vars && vars[name] != null ? String(vars[name]) : m;
    });
  }

  function t(key, vars) {
    var s = lookup(key);
    return s == null ? key : fill(s, vars);
  }

  function varsOf(el) {
    var raw = el.getAttribute('data-i18n-vars');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function applyOne(el) {
    var vars = varsOf(el), key, s;
    if ((key = el.getAttribute('data-i18n')) && (s = lookup(key)) != null) el.textContent = fill(s, vars);
    if ((key = el.getAttribute('data-i18n-html')) && (s = lookup(key)) != null) el.innerHTML = fill(s, vars);
    var attrs = el.getAttribute('data-i18n-attr');
    if (attrs) attrs.split(';').forEach(function (pair) {
      var p = pair.split(':');
      if (p.length === 2 && (s = lookup(p[1].trim())) != null) el.setAttribute(p[0].trim(), fill(s, vars));
    });
  }

  // Translate root and everything under it, including open shadow roots (v2's <ic-secure>).
  function apply(root) {
    root = root || document;
    if (current === 'en' && !dicts.en) return;  // the inline English is already en.json
    if (root.nodeType === 1 && root.matches('[data-i18n],[data-i18n-html],[data-i18n-attr]')) applyOne(root);
    root.querySelectorAll('*').forEach(function (el) {
      if (el.matches('[data-i18n],[data-i18n-html],[data-i18n-attr]')) applyOne(el);
      if (el.shadowRoot) apply(el.shadowRoot);
    });
  }

  function set(lang) {
    if (LANGS.indexOf(lang) < 0 || lang === current) return;
    current = lang;
    store(lang);
    load(lang);
    var url = new URL(location.href);
    url.searchParams.set('lang', lang);
    history.replaceState(history.state, '', url);
    document.documentElement.lang = lang;
    apply(document);
    renderToggle();
    document.dispatchEvent(new CustomEvent('i18n:change', { detail: { lang: lang } }));
  }

  window.i18n = { t: t, apply: apply, set: set, lang: function () { return current; }, langs: LANGS.slice() };

  if (current !== 'en') {
    document.documentElement.lang = current;
    apply(document);
  }

  // --- globe toggle (presenter chrome) ------------------------------------
  var btn, label;
  function renderToggle() {
    if (!btn) return;
    var d = load(current), next = LANGS[(LANGS.indexOf(current) + 1) % LANGS.length];
    label.textContent = current.toUpperCase();
    btn.title = (d['lang.label'] || 'Language') + ': ' + (d['lang.' + next] || next);
    btn.setAttribute('aria-label', btn.title);
  }

  if (navigator.webdriver) return;
  var host = document.createElement('div');
  host.id = 'ic-lang-toggle';
  var root = host.attachShadow({ mode: 'open' });
  var style = document.createElement('style');
  style.textContent =
    ':host{position:fixed;right:0;bottom:24px;z-index:2147483647}' +
    'button{display:flex;align-items:center;gap:6px;background:#1b1512;color:#f5efe6;border:0;' +
    'padding:8px 10px;border-radius:8px 0 0 8px;box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:pointer;' +
    'font:700 12px/1 system-ui,-apple-system,sans-serif}' +
    'button:hover{background:#3a302a}' +
    'svg{width:16px;height:16px}';
  btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('data-testid', 'language-toggle');
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/>' +
    '<path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20"/></svg>';
  label = document.createElement('span');
  btn.appendChild(label);
  btn.addEventListener('click', function () {
    set(LANGS[(LANGS.indexOf(current) + 1) % LANGS.length]);
  });
  renderToggle();
  root.append(style, btn);

  function sync() { host.style.display = location.hash === '#clean' ? 'none' : ''; }
  sync();
  addEventListener('hashchange', sync);
  document.body.appendChild(host);
})();
