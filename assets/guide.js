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

/* Today: D-day before the trip, "오늘" during it, and the next to-do in the timeline.
   Dates use the phone's own clock, so they follow it from Korea to Spain.
   For testing, add ?today=2027-06-22 to the address. */
(function () {
  'use strict';
  var START = '2027-06-20', END = '2027-07-02';
  var days = Array.prototype.slice.call(document.querySelectorAll('.day'));
  var box = document.querySelector('[data-today]');
  var label = document.querySelector('[data-today-label]');
  var link = document.querySelector('[data-today-link]');
  var btn = document.getElementById('today-day');
  var select = document.getElementById('day-select');

  function iso(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function toDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function between(a, b) { return Math.round((toDate(b) - toDate(a)) / 864e5); }

  var forced = /[?&]today=(\d{4}-\d{2}-\d{2})/.exec(location.search);
  var today = forced ? forced[1] : iso(new Date());

  // timeline: highlight the first open item that is not past its date yet
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-timeline] li'));
  for (var i = 0; i < items.length; i++) {
    var li = items[i];
    if (li.classList.contains('is-done')) continue;
    if (li.getAttribute('data-until') >= today) { li.classList.add('is-next'); break; }
  }

  if (!box || !label || !link) return;
  var todayCard = null;
  days.forEach(function (d) {
    var t = d.querySelector('time[datetime]');
    if (t && t.getAttribute('datetime') === today) todayCard = d;
  });

  if (today < START) {
    label.textContent = '출발까지 D-' + between(today, START);
    link.textContent = '지금 준비할 일 보기';
    link.setAttribute('href', '#timeline');
  } else if (todayCard) {
    var n = days.indexOf(todayCard) + 1;
    var title = todayCard.querySelector('h3');
    todayCard.classList.add('is-today');
    label.textContent = '오늘은 ' + n + '일차';
    link.textContent = (title ? title.textContent + ', ' : '') + '오늘 일정 보기';
    link.setAttribute('href', '#' + todayCard.id);
    if (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () {
        if (select) {
          select.selectedIndex = days.indexOf(todayCard);
          select.dispatchEvent(new Event('change'));
        } else todayCard.scrollIntoView();
      });
    }
    // opening the guide during the trip lands on today, unless a link points elsewhere
    if (!location.hash && select) {
      window.addEventListener('load', function () {
        select.selectedIndex = days.indexOf(todayCard);
        select.dispatchEvent(new Event('change'));
      });
    }
  } else if (today > END) {
    label.textContent = '무사히 다녀왔어요';
    link.textContent = '';
  } else {
    return;
  }
  box.hidden = false;
})();

/* Offline: keep a copy of the guide on the phone (see sw.js). */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  });
}

/* Packing categories fold away; one button opens or closes them all, and printing opens them. */
(function () {
  'use strict';
  var groups = Array.prototype.slice.call(document.querySelectorAll('details.pack-group'));
  var btn = document.querySelector('[data-pack-toggle]');
  if (!groups.length) return;
  function sync() {
    if (!btn) return;
    var allOpen = groups.every(function (g) { return g.open; });
    btn.textContent = allOpen ? '분류 모두 접기' : '분류 모두 펼치기';
  }
  if (btn) btn.addEventListener('click', function () {
    var open = !groups.every(function (g) { return g.open; });
    groups.forEach(function (g) { g.open = open; });
    sync();
  });
  groups.forEach(function (g) { g.addEventListener('toggle', sync); });
  var was = null;
  window.addEventListener('beforeprint', function () {
    was = groups.map(function (g) { return g.open; });
    groups.forEach(function (g) { g.open = true; });
  });
  window.addEventListener('afterprint', function () {
    if (was) groups.forEach(function (g, i) { g.open = was[i]; });
    sync();
  });
  sync();
})();
