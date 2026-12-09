/* Shared checklists kept in a Google Sheet (see apps-script/Code.gs).
   Markup: a container with data-sync-list="<tab name>" holding
     input[data-key]                checkboxes
     [data-sync-progress]           progress line ("people" or "count" style)
     form[data-sync-code]           passcode form, shown until a passcode is saved
     [data-sync-status]             status messages
   Without ENDPOINT, every list is saved only in this browser. */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbzhEQHlGfQa0pGEAhgL7oM79K7_qVcQl4FdeWHqsnBmaT6V_pOdbdbPV96hoqLx_7T9/exec';
  var CODE_KEY = 'camino-2027-packing-code';
  var lists = Array.prototype.slice.call(document.querySelectorAll('[data-sync-list]')).map(setup);
  if (!lists.length) return;

  function getCode() { try { return localStorage.getItem(CODE_KEY); } catch (_) { return null; } }
  function setCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (_) {} }
  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }

  function post(payload) {
    // text/plain keeps this a simple request, so the browser sends no CORS preflight.
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }

  function setup(root) {
    var name = root.getAttribute('data-sync-list');
    var L = {
      name: name,
      cache: 'camino-2027-' + name + '-v1',
      boxes: Array.prototype.slice.call(root.querySelectorAll('input[data-key]')),
      progress: root.querySelector('[data-sync-progress]'),
      status: root.querySelector('[data-sync-status]'),
      form: root.querySelector('form[data-sync-code]'),
      busy: false
    };
    L.state = readJSON(L.cache) || {};
    L.say = function (t) { if (L.status) L.status.textContent = t; };
    L.adopt = function (s) { L.state = s || {}; writeJSON(L.cache, L.state); render(L); };

    L.boxes.forEach(function (b) {
      b.addEventListener('change', function () {
        var key = b.getAttribute('data-key'), checked = b.checked;
        if (checked) L.state[key] = true; else delete L.state[key];
        if (!ENDPOINT) { L.adopt(L.state); return; }
        L.busy = true; render(L); L.say('저장하는 중…');
        post({ list: name, code: getCode(), key: key, checked: checked })
          .then(function (res) {
            if (res.ok) { L.adopt(res.state); L.say('저장했어요.'); return; }
            if (checked) delete L.state[key]; else L.state[key] = true;
            if (res.error === 'wrong_code') { setCode(null); renderAll(); L.say('암호가 바뀌었어요. 다시 입력해 주세요.'); }
            else L.say('저장하지 못했어요. 다시 시도해 주세요.');
          })
          .catch(function () {
            if (checked) delete L.state[key]; else L.state[key] = true;
            L.say('인터넷 연결을 확인한 뒤 다시 체크해 주세요.');
          })
          .then(function () { L.busy = false; render(L); });
      });
    });

    if (L.form) L.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = L.form.querySelector('input');
      var tried = input.value.trim();
      if (!tried) return;
      L.say('암호를 확인하는 중…');
      post({ list: name, code: tried, check: true })
        .then(function (res) {
          if (!res.ok) { L.say('암호가 맞지 않아요.'); input.select(); return; }
          setCode(tried); input.value = '';
          L.adopt(res.state); renderAll(); L.say('확인했어요. 이제 체크할 수 있어요.');
        })
        .catch(function () { L.say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); });
    });
    return L;
  }

  function render(L) {
    var code = getCode();
    L.boxes.forEach(function (b) {
      b.checked = L.state[b.getAttribute('data-key')] === true;
      b.disabled = Boolean(ENDPOINT) && (!code || L.busy);
    });
    if (L.form) L.form.hidden = !ENDPOINT || Boolean(code);
    if (!L.progress) return;
    if (L.progress.getAttribute('data-sync-progress') === 'people') {
      var part = function (suffix) {
        var all = L.boxes.filter(function (b) { return b.getAttribute('data-key').slice(-suffix.length) === suffix; });
        return all.filter(function (b) { return b.checked; }).length + '/' + all.length;
      };
      L.progress.textContent = '챙긴 짐: 신랑 ' + part('-groom') + ', 신부 ' + part('-bride') + ', 공용 ' + part('-shared');
    } else {
      L.progress.textContent = '완료 ' + L.boxes.filter(function (b) { return b.checked; }).length + '/' + L.boxes.length;
    }
  }
  function renderAll() { lists.forEach(render); }

  function pull() {
    if (!ENDPOINT) return;
    lists.forEach(function (L) {
      fetch(ENDPOINT + '?list=' + encodeURIComponent(L.name), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.error);
          L.adopt(res.state);
          L.say(getCode() ? '두 사람이 함께 보는 체크예요.' : '암호를 입력하면 체크할 수 있어요.');
        })
        .catch(function () { L.say('공유 상태를 불러오지 못했어요. 마지막으로 확인한 상태를 보여주고 있어요.'); });
    });
  }

  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  renderAll();
  if (ENDPOINT) pull(); else lists.forEach(function (L) { L.say('체크는 이 브라우저에만 저장돼요.'); });
})();
