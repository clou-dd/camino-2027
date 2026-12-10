/* Shared checklists kept in a Google Sheet (see apps-script/Code.gs).
   Markup: a container with data-sync-list="<tab name>" holding
     input[data-key]                checkboxes
     [data-sync-progress]           progress line ("people" or "count" style)
     form[data-sync-code]           passcode form, shown until a passcode is saved
     [data-sync-status]             status messages
   Without ENDPOINT, every list is saved only in this browser. */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbxmfHEoDj72HbPK18DbMfXdh5TFdgXzWW_aT4wKzyTr7qqvrFUygdMAWw-8RthuKDgw/exec';
  var CODE_KEY = 'camino-2027-packing-code';
  // a short notice at the bottom of the screen, so a result is seen wherever the checkbox is
  var toastEl = null, toastTimer = null;
  function toast(t) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = t;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }
  window.caminoToast = toast;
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
    L.say = function (t, pop) { if (L.status) L.status.textContent = t; if (pop) toast(t); };
    L.adopt = function (s) {
      lists.forEach(function (M) { if (M.name === name) { M.state = s || {}; render(M); } });
      writeJSON(L.cache, s || {});
    };

    L.boxes.forEach(function (b) {
      b.addEventListener('change', function () {
        var key = b.getAttribute('data-key'), checked = b.checked;
        if (checked) L.state[key] = true; else delete L.state[key];
        if (!ENDPOINT) { L.adopt(L.state); return; }
        L.busy = true; render(L); L.say('저장하는 중…');
        post({ list: name, code: getCode(), key: key, checked: checked })
          .then(function (res) {
            if (res.ok) { L.adopt(res.state); L.say('저장했어요.', true); return; }
            if (checked) delete L.state[key]; else L.state[key] = true;
            if (res.error === 'wrong_code') { setCode(null); renderAll(); L.say('암호가 바뀌었어요. 다시 입력해 주세요.', true); }
            else L.say('저장하지 못했어요. 다시 시도해 주세요.', true);
          })
          .catch(function () {
            if (checked) delete L.state[key]; else L.state[key] = true;
            L.say('인터넷 연결을 확인한 뒤 다시 체크해 주세요.', true);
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
          if (!res.ok) { L.say('암호가 맞지 않아요.', true); input.select(); return; }
          setCode(tried); input.value = '';
          L.adopt(res.state); renderAll(); L.say('확인했어요. 이제 체크할 수 있어요.', true);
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
    groupProgress(L);
    try { document.dispatchEvent(new CustomEvent('camino:sync', { detail: L.name })); } catch (_) {}
    if (!L.progress) return;
    if (L.progress.getAttribute('data-sync-progress') === 'people') {
      ['groom', 'bride', 'shared'].forEach(function (who) {
        var all = L.boxes.filter(function (b) { return b.getAttribute('data-key').slice(-(who.length + 1)) === '-' + who; });
        var done = all.filter(function (b) { return b.checked; }).length;
        var bar = L.progress.querySelector('[data-meter="' + who + '"]');
        var num = L.progress.querySelector('[data-meter-num="' + who + '"]');
        if (bar) bar.style.width = (all.length ? done / all.length * 100 : 0) + '%';
        if (num) num.textContent = done + '/' + all.length;
      });
    } else {
      L.progress.textContent = '완료 ' + L.boxes.filter(function (b) { return b.checked; }).length + '/' + L.boxes.length;
    }
  }
  // per-category counts on the collapsible packing groups
  function groupProgress(L) {
    Array.prototype.slice.call(document.querySelectorAll('[data-sync-list="' + L.name + '"] .pack-group')).forEach(function (g) {
      var out = g.querySelector('[data-group-progress]');
      if (!out) return;
      var boxes = Array.prototype.slice.call(g.querySelectorAll('input[data-key]'));
      var count = function (suffix) {
        var all = boxes.filter(function (b) { return b.getAttribute('data-key').slice(-suffix.length) === suffix; });
        return { done: all.filter(function (b) { return b.checked; }).length, all: all.length };
      };
      var parts = [], full = true;
      [['-groom', '신랑'], ['-bride', '신부'], ['-shared', '']].forEach(function (p) {
        var c = count(p[0]);
        if (!c.all) return;
        if (c.done < c.all) full = false;
        parts.push((p[1] ? p[1] + ' ' : '') + c.done + '/' + c.all);
      });
      out.textContent = parts.join(', ');
      out.classList.toggle('is-full', full && parts.length > 0);
    });
  }

  function renderAll() { lists.forEach(render); syncLogout(); }

  // one control in the top bar: "암호 입력" opens the passcode row; once saved it becomes "나가기"
  var authBtn = document.querySelector('[data-auth-toggle]');
  var authForm = document.querySelector('[data-auth-form]');
  var authMsg = document.querySelector('[data-auth-msg]');
  var authLabel = document.querySelector('[data-auth-label]');
  function setAuthText(t) { if (authLabel) authLabel.textContent = t; else if (authBtn) authBtn.textContent = t; if (authBtn) authBtn.setAttribute('aria-label', t); }
  function syncLogout() {
    if (!authBtn) return;
    authBtn.hidden = !ENDPOINT;
    setAuthText(getCode() ? '나가기' : '암호 입력');
    authBtn.classList.toggle('is-in', Boolean(getCode()));
  }
  window.caminoSyncLogout = syncLogout;
  function forget() {
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('camino-2027-') === 0) localStorage.removeItem(k); }); } catch (_) {}
  }
  var authDialog = document.querySelector('[data-auth-dialog]');
  var logoutDialog = document.querySelector('[data-logout-dialog]');
  // opening a dialog must not move the page underneath it
  function openModal(d) {
    if (!d) return;
    var y = window.pageYOffset;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    window.scrollTo(0, y);
  }
  function closeModal(d) { if (!d) return; if (d.close) d.close(); else d.removeAttribute('open'); }
  [authDialog, logoutDialog].forEach(function (d) {
    if (!d) return;
    // a click on the dimmed backdrop (the dialog itself, outside its box) closes it
    d.addEventListener('click', function (e) { if (e.target === d) closeModal(d); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-modal-close]'), function (b) {
      b.addEventListener('click', function () { closeModal(d); });
    });
  });
  if (authBtn) authBtn.addEventListener('click', function () {
    if (getCode()) { openModal(logoutDialog); return; }
    authMsg.textContent = '';
    openModal(authDialog);
    var input = authForm.querySelector('input'); input.value = ''; input.focus({ preventScroll: true });
  });
  var logoutYes = document.querySelector('[data-logout-confirm]');
  if (logoutYes) logoutYes.addEventListener('click', function () {
    forget();
    closeModal(logoutDialog);
    toast('이 기기에서 나왔어요.');
    setTimeout(function () { location.reload(); }, 700);
  });
  if (authForm) authForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = authForm.querySelector('input'), tried = input.value.trim();
    if (!tried) return;
    authMsg.textContent = '확인하는 중…';
    post({ list: 'prep', code: tried, check: true })
      .then(function (res) {
        if (!res.ok) { authMsg.textContent = '암호가 맞지 않아요.'; input.select(); return; }
        setCode(tried);
        closeModal(authDialog);
        toast('확인했어요. 이제 체크와 메모를 쓸 수 있어요.');
        setTimeout(function () { location.reload(); }, 700);
      })
      .catch(function () { authMsg.textContent = '인터넷 연결을 확인해 주세요.'; });
  });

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
