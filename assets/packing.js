/* Packing checklist: per-person items have a box for 신랑 and 신부, shared items one box.
   With ENDPOINT set, state is shared through a Google Sheet (apps-script/Code.gs);
   without it, each browser keeps its own state. */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbzhEQHlGfQa0pGEAhgL7oM79K7_qVcQl4FdeWHqsnBmaT6V_pOdbdbPV96hoqLx_7T9/exec'; // Apps Script web app URL (ends with /exec)

  var boxes = Array.prototype.slice.call(document.querySelectorAll('input[data-pack]'));
  var progress = document.getElementById('pack-progress');
  var status = document.getElementById('pack-status');
  var form = document.getElementById('pack-code');
  var codeInput = document.getElementById('pack-code-input');
  if (!boxes.length) return;

  var CACHE = 'camino-2027-packing-v1';
  var CODE = 'camino-2027-packing-code';
  var state = read(CACHE) || {};
  var code = ENDPOINT ? localStorage_get(CODE) : null;
  var busy = false;

  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function localStorage_get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function say(t) { if (status) status.textContent = t; }

  function count(suffix) {
    var all = boxes.filter(function (b) { return b.dataset.pack.slice(-suffix.length) === suffix; });
    return all.filter(function (b) { return b.checked; }).length + '/' + all.length;
  }
  function render() {
    boxes.forEach(function (b) {
      b.checked = state[b.dataset.pack] === true;
      b.disabled = Boolean(ENDPOINT) && (!code || busy);
    });
    if (progress) progress.textContent = '챙긴 짐: 신랑 ' + count('-groom') + ', 신부 ' + count('-bride') + ', 공용 ' + count('-shared');
    if (form) form.hidden = !ENDPOINT || Boolean(code);
  }
  function adopt(next) { state = next || {}; write(CACHE, state); render(); }

  function post(payload) {
    // text/plain keeps this a simple request, so the browser sends no CORS preflight.
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }
  function pull() {
    if (!ENDPOINT) return;
    fetch(ENDPOINT, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (res.ok) { adopt(res.state); say(code ? '두 사람이 함께 보는 체크예요.' : '암호를 입력하면 체크할 수 있어요.'); } })
      .catch(function () { say('공유 상태를 불러오지 못했어요. 마지막으로 확인한 상태를 보여주고 있어요.'); });
  }

  boxes.forEach(function (b) {
    b.addEventListener('change', function () {
      var key = b.dataset.pack, checked = b.checked;
      if (checked) state[key] = true; else delete state[key];
      if (!ENDPOINT) { write(CACHE, state); render(); return; }
      busy = true; render(); say('저장하는 중…');
      post({ code: code, key: key, checked: checked })
        .then(function (res) {
          if (res.ok) { adopt(res.state); say('저장했어요.'); return; }
          if (checked) delete state[key]; else state[key] = true;
          if (res.error === 'wrong_code') { code = null; try { localStorage.removeItem(CODE); } catch (_) {} say('암호가 바뀌었어요. 다시 입력해 주세요.'); }
          else say('저장하지 못했어요. 다시 시도해 주세요.');
        })
        .catch(function () {
          if (checked) delete state[key]; else state[key] = true;
          say('인터넷 연결을 확인한 뒤 다시 체크해 주세요.');
        })
        .then(function () { busy = false; render(); });
    });
  });

  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var tried = codeInput.value.trim();
    if (!tried) return;
    say('암호를 확인하는 중…');
    post({ code: tried, check: true })
      .then(function (res) {
        if (!res.ok) { say('암호가 맞지 않아요.'); codeInput.select(); return; }
        code = tried; try { localStorage.setItem(CODE, tried); } catch (_) {}
        codeInput.value = ''; adopt(res.state); say('확인했어요. 이제 체크할 수 있어요.');
      })
      .catch(function () { say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); });
  });

  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  render();
  if (ENDPOINT) pull(); else say('체크는 이 브라우저에만 저장돼요.');
})();
