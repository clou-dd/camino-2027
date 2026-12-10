/* Our notes: post-its that both of us write with the shared checklist passcode.
   They appear in the notes wall and, when a day is chosen, on that day's card too.
   Backend: apps-script/Code.gs, notes_ (tab notes). */
(function () {
  'use strict';
  var root = document.querySelector('[data-notes]');
  if (!root) return;
  var ENDPOINT = root.getAttribute('data-endpoint');
  var CODE_KEY = 'camino-2027-packing-code'; // same passcode as the checklists
  var CACHE_KEY = 'camino-2027-notes-v2';
  var WHO_KEY = 'camino-2027-note-who';
  var WHO = { groom: '신랑', bride: '신부' };

  var $ = function (sel) { return root.querySelector(sel); };
  var login = $('[data-notes-login]'), form = $('[data-notes-form]'), wall = $('[data-notes-wall]');
  var status = $('[data-notes-status]'), cancel = $('[data-notes-cancel]');
  var daySel = form.querySelector('select'), text = form.querySelector('textarea');
  var idField = form.querySelector('input[name=id]'), submit = form.querySelector('button[type=submit]');
  var dayNames = {};
  Array.prototype.forEach.call(daySel.options, function (o) { dayNames[o.value] = o.textContent; });
  var notes = [];

  function getCode() { try { return localStorage.getItem(CODE_KEY); } catch (_) { return null; } }
  function setCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (_) {} }
  function say(t, pop) { status.textContent = t; if (pop && window.caminoToast) window.caminoToast(t); }
  function who() { var r = form.querySelector('input[name=who]:checked'); return r ? r.value : 'groom'; }
  function font() { var r = form.querySelector('input[name=font]:checked'); return r ? r.value : 'gowun'; }
  var textBox = form.querySelector('textarea');
  function previewFont() { textBox.className = 'f-' + font(); }

  try { var saved = localStorage.getItem(WHO_KEY); if (saved) form.querySelector('input[name=who][value=' + saved + ']').checked = true; } catch (_) {}
  try { var sf = localStorage.getItem(WHO_KEY + '-font'); if (sf) form.querySelector('input[name=font][value=' + sf + ']').checked = true; } catch (_) {}
  Array.prototype.forEach.call(form.querySelectorAll('input[name=font]'), function (r) {
    r.addEventListener('change', function () { previewFont(); try { localStorage.setItem(WHO_KEY + '-font', font()); } catch (_) {} });
  });
  previewFont();
  Array.prototype.forEach.call(form.querySelectorAll('input[name=who]'), function (r) {
    r.addEventListener('change', function () { try { localStorage.setItem(WHO_KEY, who()); } catch (_) {} });
  });

  function call(payload) {
    payload.code = payload.code || getCode();
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function dayIndex(d) { return d === 'trip' ? -1 : +d.slice(1); }
  function shortDay(d) { return d === 'trip' ? '여행 전체' : (dayNames[d] || d).split(' ').slice(0, 2).join(' '); }

  // a small stable tilt per note, so the wall looks hand-placed but never jumps around
  function tilt(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return ((Math.abs(h) % 5) - 2) * 0.8; }

  function postit(n, withDay) {
    var li = el('li', 'postit is-' + n.who + ' f-' + (n.font || 'gowun'));
    li.style.setProperty('--tilt', tilt(n.id) + 'deg');
    if (withDay) li.appendChild(el('p', 'postit-day', shortDay(n.day)));
    li.appendChild(el('p', 'postit-text', n.text));
    var foot = el('p', 'postit-foot');
    foot.appendChild(el('span', 'postit-who', WHO[n.who] || ''));
    if (withDay) {
      var edit = el('button', 'postit-btn', '고치기'); edit.type = 'button';
      edit.addEventListener('click', function () {
        idField.value = n.id; daySel.value = n.day; text.value = n.text;
        var r = form.querySelector('input[name=who][value=' + n.who + ']'); if (r) r.checked = true;
        var f = form.querySelector('input[name=font][value=' + (n.font || 'gowun') + ']'); if (f) f.checked = true; previewFont();
        cancel.hidden = false; submit.textContent = '고친 내용 붙이기';
        form.scrollIntoView({ block: 'center' }); text.focus();
      });
      var del = el('button', 'postit-btn', '떼기'); del.type = 'button';
      del.addEventListener('click', function () {
        if (del.getAttribute('data-sure') !== '1') { del.setAttribute('data-sure', '1'); del.textContent = '정말 뗄까요?'; return; }
        act({ notes: 'delete', id: n.id }, '메모를 뗐어요.', '메모를 떼는 중…');
      });
      foot.appendChild(edit); foot.appendChild(del);
    }
    li.appendChild(foot);
    return li;
  }

  function render() {
    var sorted = notes.slice().sort(function (a, b) { return dayIndex(a.day) - dayIndex(b.day) || (a.at < b.at ? -1 : 1); });
    wall.textContent = '';
    if (!sorted.length) wall.appendChild(el('li', 'note-empty', '아직 붙은 메모가 없어요. 첫 메모를 붙여 보세요.'));
    sorted.forEach(function (n) { wall.appendChild(postit(n, true)); });

    // the same notes on each day card
    Array.prototype.forEach.call(document.querySelectorAll('.day'), function (card) {
      var box = card.querySelector('.day-notes');
      var mine = sorted.filter(function (n) { return n.day === card.id; });
      if (!mine.length) { if (box) box.remove(); return; }
      if (!box) {
        box = el('div', 'day-notes');
        box.appendChild(el('p', 'day-notes-title', '우리의 메모'));
        box.appendChild(el('ul', 'postits is-small'));
        card.querySelector('.day-body').appendChild(box);
      }
      var ul = box.querySelector('ul'); ul.textContent = '';
      mine.forEach(function (n) { ul.appendChild(postit(n, false)); });
    });
  }

  function show(loggedIn) { login.hidden = loggedIn; form.hidden = !loggedIn; }
  function store() { try { localStorage.setItem(CACHE_KEY, JSON.stringify(notes)); } catch (_) {} }
  function adopt(res) { notes = res.notes || []; store(); render(); }

  function resetForm() {
    idField.value = ''; text.value = ''; cancel.hidden = true; submit.textContent = '붙이기';
  }

  var ERR = { wrong_code: '공유 암호가 맞지 않아요.', bad_request: '메모 내용을 확인해 주세요.', not_found: '메모를 찾지 못했어요. 새로고침해 주세요.' };

  function act(payload, done, busy) {
    say(busy || '저장하는 중…');
    submit.disabled = true;
    return call(payload).then(function (res) {
      if (!res.ok) {
        if (res.error === 'wrong_code') { setCode(null); show(false); }
        say(ERR[res.error] || '저장하지 못했어요.', true); return;
      }
      adopt(res); resetForm(); say(done, true);
    }).catch(function () { say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.', true); })
      .then(function () { submit.disabled = false; });
  }

  function load() {
    try { var cached = JSON.parse(localStorage.getItem(CACHE_KEY)); if (cached) { notes = cached; render(); } } catch (_) {}
    if (!getCode()) { show(false); say('공유 암호를 입력하면 메모를 보고 붙일 수 있어요.'); return; }
    show(true);
    call({ notes: 'list' }).then(function (res) {
      if (!res.ok) { if (res.error === 'wrong_code') { setCode(null); show(false); } say(ERR[res.error] || '불러오지 못했어요.'); return; }
      adopt(res); say('');
    }).catch(function () { say('인터넷 연결이 없어 마지막으로 본 메모를 보여주고 있어요.'); });
  }

  login.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = login.querySelector('input'), tried = input.value.trim();
    if (!tried) return;
    say('암호를 확인하는 중…');
    call({ notes: 'list', code: tried }).then(function (res) {
      if (!res.ok) { say(ERR[res.error] || '확인하지 못했어요.'); input.select(); return; }
      setCode(tried); input.value = ''; show(true); adopt(res); say('');
      if (window.caminoSyncLogout) window.caminoSyncLogout();
    }).catch(function () { say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    act({ notes: 'save', id: idField.value || undefined, who: who(), day: daySel.value, text: text.value, font: font() },
      idField.value ? '메모를 고쳤어요.' : '메모를 붙였어요.', idField.value ? '메모를 고치는 중…' : '메모를 붙이는 중…');
  });
  cancel.addEventListener('click', resetForm);

  if (!ENDPOINT) { say('메모 저장소가 연결되지 않았어요.'); return; }
  load();
})();
