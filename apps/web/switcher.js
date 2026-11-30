// Demo-only version switcher: a v1 / v2 / v3 / v4 tab strip pinned to the right edge that opens the
// same page (and hash) in another build. Presenter chrome, not part of any build, so it never
// renders where it could change what a test sees:
//   - navigator.webdriver is true: Playwright, WebdriverIO, Eyes and every script in scripts/
//     drive an automated browser, so baselines, pixel counts and locator counts are unaffected.
//   - #clean is in the URL: the side-by-side "spot the difference" view stays bare.
// Built inside a shadow root so neither the pages' CSS nor their selectors reach it.
(function () {
  if (navigator.webdriver) return;

  var VERSIONS = ['v1', 'v2', 'v3', 'v4'];
  // Pages that exist only in some builds; a tab is hidden when its build has no such page.
  var ONLY_IN = { 'claim.html': ['v4'] };
  var m = location.pathname.match(/^(.*\/)(v[1-4])\/([^/]*)$/);
  if (!m) return;
  var prefix = m[1], current = m[2], file = m[3];

  var host = document.createElement('div');
  host.id = 'ic-version-switcher';
  var root = host.attachShadow({ mode: 'open' });
  var style = document.createElement('style');
  style.textContent =
    ':host{position:fixed;top:50%;right:0;transform:translateY(-50%);z-index:2147483647}' +
    'nav{display:flex;flex-direction:column;gap:2px;background:#1b1512;padding:4px;' +
    'border-radius:8px 0 0 8px;box-shadow:0 2px 10px rgba(0,0,0,.25);' +
    'font:700 12px/1 system-ui,-apple-system,sans-serif}' +
    'a{color:#f5efe6;text-decoration:none;padding:8px 10px;border-radius:5px;text-align:center}' +
    'a:hover{background:#3a302a}' +
    'a[aria-current]{background:#c8102e;color:#fff}' +
    'a.gear{margin-top:4px;border-top:1px solid #3a302a;border-radius:0 0 5px 5px;font-size:16px}';
  var nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Demo version');
  VERSIONS.filter(function (v) { return !ONLY_IN[file] || ONLY_IN[file].indexOf(v) !== -1; }).forEach(function (v) {
    var a = document.createElement('a');
    a.href = prefix + v + '/' + file;
    a.textContent = v;
    if (v === current) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  });
  // Gear: opens the underwriter settings page (site root, not inside a build).
  var gear = document.createElement('a');
  gear.href = prefix + 'underwriter/';
  gear.setAttribute('aria-label', 'Underwriter settings');
  gear.title = 'Underwriter settings';
  gear.className = 'gear';
  gear.textContent = '\u2699';
  nav.appendChild(gear);
  root.append(style, nav);

  // Carry the hash across builds, and hide the strip whenever #clean is on.
  function sync() {
    host.style.display = location.hash === '#clean' ? 'none' : '';
    root.querySelectorAll('a:not(.gear)').forEach(function (a) {
      a.href = a.href.split('#')[0] + location.hash;
    });
  }
  sync();
  addEventListener('hashchange', sync);
  document.body.appendChild(host);
})();
