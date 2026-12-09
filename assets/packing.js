/* Packing checklist: per-person items have a box for 신랑 and 신부, shared items one box.
   State lives behind a small store so a shared backend can replace localStorage later. */
(function () {
  'use strict';
  var boxes = Array.prototype.slice.call(document.querySelectorAll('input[data-pack]'));
  var progress = document.getElementById('pack-progress');
  if (!boxes.length) return;

  var KEY = 'camino-2027-packing-v1';
  var store = {
    load: function () {
      try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; }
    },
    save: function (state) {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* private mode: keep in memory */ }
    }
  };

  var state = store.load();
  boxes.forEach(function (b) { b.checked = state[b.dataset.pack] === true; });

  function count(suffix) {
    var all = boxes.filter(function (b) { return b.dataset.pack.slice(-suffix.length) === suffix; });
    var done = all.filter(function (b) { return b.checked; }).length;
    return done + '/' + all.length;
  }
  function render() {
    if (progress) {
      progress.textContent = '챙긴 짐: 신랑 ' + count('-groom') + ', 신부 ' + count('-bride') + ', 공용 ' + count('-shared');
    }
  }

  boxes.forEach(function (b) {
    b.addEventListener('change', function () {
      if (b.checked) state[b.dataset.pack] = true; else delete state[b.dataset.pack];
      store.save(state);
      render();
    });
  });
  render();
})();
