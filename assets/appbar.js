/* 고정 헤더: 로고를 누르면 맨 위로, 날짜 줄은 일정 구간에서만 보이기 */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('layout-appbar')) return;
  var brand = document.querySelector('.brand');
  if (brand) brand.addEventListener('click', function (e) {
    e.preventDefault();
    var smooth = window.scrollY < 4000 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  });
  var days = document.querySelectorAll('.day');
  var nav = document.querySelector('.guide-nav');
  if (!days.length || !nav) return;
  var first = days[0], last = days[days.length - 1], queued = false;
  function update() {
    queued = false;
    var line = nav.getBoundingClientRect().top + 52 + 24;
    var off = first.getBoundingClientRect().top > line + 40 || last.getBoundingClientRect().bottom < line;
    root.classList.toggle('date-off', off);
  }
  window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
