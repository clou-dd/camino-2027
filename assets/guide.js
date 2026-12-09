/* Guide navigation: tab highlighting, the date picker and previous/next day.
   Without JavaScript the page still works: the <details> date list in the nav is the fallback. */
(function () {
  'use strict';
  var root = document.documentElement;
  var nav = document.querySelector('.guide-nav');
  var select = document.getElementById('day-select');
  var prev = document.getElementById('prev-day');
  var next = document.getElementById('next-day');
  var days = Array.prototype.slice.call(document.querySelectorAll('.day'));
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.guide-tabs a'));
  var printBtn = document.querySelector('[data-print]');
  var current = 0;
  var queued = false;

  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
  if (!nav || !select || !prev || !next || !days.length) return;

  function navHeight() { return nav.getBoundingClientRect().height; }
  function measure() { root.style.setProperty('--nav-h', Math.round(navHeight()) + 'px'); }

  function setDay(i) {
    current = Math.max(0, Math.min(days.length - 1, i));
    select.selectedIndex = current;
    prev.disabled = current === 0;
    next.disabled = current === days.length - 1;
  }

  function update() {
    queued = false;
    var line = nav.getBoundingClientRect().bottom + 24;
    var i = 0;
    for (var j = 0; j < days.length; j++) {
      if (days[j].getBoundingClientRect().top <= line) i = j;
    }
    setDay(i);
    var active = tabs[0];
    tabs.forEach(function (t) {
      var el = document.getElementById(t.getAttribute('href').slice(1));
      if (el && el.getBoundingClientRect().top <= line) active = t;
    });
    tabs.forEach(function (t) {
      if (t === active) t.setAttribute('aria-current', 'location');
      else t.removeAttribute('aria-current');
    });
  }

  function queue() {
    if (!queued) { queued = true; window.requestAnimationFrame(update); }
  }

  function scrollToTarget(el) {
    if (!el) return;
    measure();
    var y = el.getBoundingClientRect().top + window.pageYOffset - navHeight() - 12;
    window.scrollTo(0, Math.max(0, y));
    if (history.replaceState) history.replaceState(null, '', '#' + el.id);
    queue();
  }

  function go(i) { if (i >= 0 && i < days.length) scrollToTarget(days[i]); }

  select.addEventListener('change', function () { go(select.selectedIndex); });
  prev.addEventListener('click', function () { go(current - 1); });
  next.addEventListener('click', function () { go(current + 1); });
  tabs.forEach(function (t) {
    t.addEventListener('click', function (e) {
      var el = document.getElementById(t.getAttribute('href').slice(1));
      if (!el) return;
      e.preventDefault();
      scrollToTarget(el);
    });
  });

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', function () { measure(); queue(); });
  window.addEventListener('pageshow', function () { measure(); queue(); });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { measure(); queue(); }).observe(nav);

  measure();
  update();
})();
