/* 테마 선택: 이정표(기본) / 숲길 / 순례자 여권. 이 기기에만 저장됩니다. */
(function () {
  var KEY = 'camino-2027-theme';
  var NAMES = { '': '이정표', forest: '숲길', credencial: '순례자 여권' };
  var btn = document.querySelector('[data-theme-toggle]');
  var menu = document.getElementById('theme-menu');
  if (!btn || !menu) return;
  function current() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function apply(v) {
    ['forest', 'credencial'].forEach(function (id) {
      var l = document.getElementById('theme-' + id); if (l) l.disabled = (id !== v);
    });
    try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {}
    menu.querySelectorAll('[data-theme]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-theme') === v)); });
    document.documentElement.setAttribute('data-site-theme', v || 'marker');
  }
  function open(o) { menu.hidden = !o; btn.setAttribute('aria-expanded', String(o)); if (o) { var c = menu.querySelector('[aria-checked="true"]'); if (c) c.focus(); } }
  btn.addEventListener('click', function () { open(menu.hidden); });
  menu.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme]'); if (!b) return;
    apply(b.getAttribute('data-theme')); open(false); btn.focus();
  });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) open(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { open(false); btn.focus(); } });
  apply(current());
})();
