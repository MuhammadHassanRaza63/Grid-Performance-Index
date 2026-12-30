/* Theme switch (dark / light). Loaded in <head> so the saved theme is applied before first paint (no flash).
   Module pages (RCTO, Grid, Cross, Chatbot) open in the light theme (white background); the landing page keeps the dark theme.
   Each keeps its own saved choice, so switching on one does not change the other. */
(function () {
  var root = document.documentElement;
  var landing = location.pathname === '/' || location.pathname === '' || location.pathname.indexOf('/update') === 0;   /* the upload page follows the landing page */
  var KEY = landing ? 'rcto-theme' : 'rcto-theme-modules', DEF = landing ? 'dark' : 'light';
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#FFFFFF' : '#040C07');
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      var next = t === 'light' ? 'dark' : 'light';
      b.setAttribute('aria-label', 'Switch to ' + next + ' theme'); b.setAttribute('title', 'Switch to ' + next + ' theme');
    });
  }
  /* module pages always open white (light); the landing page keeps its saved choice (dark by default) */
  var s = saved();
  apply(landing ? (s === 'light' || s === 'dark' ? s : DEF) : 'light');
  document.addEventListener('DOMContentLoaded', function () {
    apply(root.getAttribute('data-theme'));
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        apply(t); if (landing) { try { localStorage.setItem(KEY, t); } catch (e) {} }
      });
    });
  });
})();
