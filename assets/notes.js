/* Sealed notes: each of us writes notes with a reveal date; the other sees only a sealed envelope until then.
   The server (apps-script/Code.gs, notes_) never sends sealed text, so this page cannot leak it.
   Uses the same ENDPOINT as sheet-sync.js and a personal code (not the shared checklist code). */
(function () {
  'use strict';
  var root = document.querySelector('[data-notes]');
  if (!root) return;
  var ENDPOINT = root.getAttribute('data-endpoint');
  var CODE_KEY = 'camino-2027-note-code';
  var CACHE_KEY = 'camino-2027-notes-v1';
  var WHO = { groom: '신랑', bride: '신부' };

  var $ = function (sel) { return root.querySelector(sel); };
  var login = $('[data-notes-login]'), app = $('[data-notes-app]'), status = $('[data-notes-status]');
  var form = $('[data-notes-form]'), mineList = $('[data-notes-mine]'), theirsList = $('[data-notes-theirs]');
  var whoami = $('[data-notes-who]'), daySel = form.querySelector('select'), text = form.querySelector('textarea');
  var reveal = form.querySelector('input[type=date]'), idField = form.querySelector('input[name=id]');
  var cancel = $('[data-notes-cancel]'), submit = form.querySelector('button[type=submit]');
  var dayNames = {};
  Array.prototype.forEach.call(daySel.options, function (o) { dayNames[o.value] = o.textContent; });

  function getCode() { try { return localStorage.getItem(CODE_KEY); } catch (_) { return null; } }
  function setCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (_) {} }
  function say(t, pop) { status.textContent = t; if (pop && window.caminoToast) window.caminoToast(t); }
  function md(iso) { var p = iso.split('-'); return +p[1] + '/' + +p[2]; }

  function call(payload) {
    payload.code = payload.code || getCode();
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function sortNotes(a, b) { return (a.day === 'trip' ? -1 : +a.day.slice(1)) - (b.day === 'trip' ? -1 : +b.day.slice(1)) || (a.reveal < b.reveal ? -1 : 1); }

  function render(data) {
    login.hidden = true; app.hidden = false;
    var partner = data.me === 'groom' ? 'bride' : 'groom';
    whoami.textContent = (data.me === 'groom' ? '신랑으로' : '신부로') + ' 들어왔어요.';
    reveal.min = nextDay(data.today);

    mineList.textContent = '';
    if (!data.mine.length) mineList.appendChild(el('li', 'note-empty', '아직 쓴 메모가 없어요.'));
    data.mine.slice().sort(sortNotes).forEach(function (n) {
      var li = el('li', 'note' + (n.open ? ' is-open' : ''));
      var head = el('p', 'note-head');
      head.appendChild(el('span', 'note-day', dayNames[n.day] || n.day));
      head.appendChild(el('span', 'note-reveal', n.open ? md(n.reveal) + ' 공개됨' : md(n.reveal) + '에 공개'));
      li.appendChild(head);
      li.appendChild(el('p', 'note-text', n.text));
      if (!n.open) {
        var tools = el('p', 'note-tools');
        var edit = el('button', 'text-btn', '고치기'); edit.type = 'button';
        edit.addEventListener('click', function () {
          idField.value = n.id; daySel.value = n.day; text.value = n.text; reveal.value = n.reveal;
          cancel.hidden = false; submit.textContent = '고친 내용 저장'; text.focus();
        });
        var del = el('button', 'text-btn', '지우기'); del.type = 'button';
        del.addEventListener('click', function () {
          if (del.getAttribute('data-sure') !== '1') { del.setAttribute('data-sure', '1'); del.textContent = '정말 지울까요? 한 번 더 누르기'; return; }
          act({ notes: 'delete', id: n.id }, '지웠어요.');
        });
        tools.appendChild(edit); tools.appendChild(del); li.appendChild(tools);
      }
      mineList.appendChild(li);
    });

    theirsList.textContent = '';
    var label = $('[data-notes-partner]'); if (label) label.textContent = WHO[partner] + '가 쓴 메모';
    if (!data.theirs.length) theirsList.appendChild(el('li', 'note-empty', '아직 도착한 메모가 없어요.'));
    data.theirs.slice().sort(sortNotes).forEach(function (n) {
      var li = el('li', 'note' + (n.open ? ' is-open' : ' is-sealed'));
      var head = el('p', 'note-head');
      head.appendChild(el('span', 'note-day', dayNames[n.day] || n.day));
      head.appendChild(el('span', 'note-reveal', n.open ? md(n.reveal) + ' 공개됨' : md(n.reveal) + '에 열려요'));
      li.appendChild(head);
      li.appendChild(n.open ? el('p', 'note-text', n.text) : el('p', 'note-seal', '봉인된 메모'));
      theirsList.appendChild(li);
    });
  }

  function nextDay(iso) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + 1);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function resetForm() {
    form.reset(); idField.value = ''; reveal.value = '2027-06-27';
    cancel.hidden = true; submit.textContent = '봉인해서 저장';
  }

  var ERR = {
    wrong_code: '메모 암호가 맞지 않아요.',
    locked: '이미 공개된 메모는 고칠 수 없어요.',
    bad_request: '내용과 공개 날짜(내일 이후)를 확인해 주세요.',
    not_found: '메모를 찾지 못했어요. 새로고침해 주세요.'
  };

  function act(payload, done) {
    say('저장하는 중…');
    return call(payload).then(function (res) {
      if (!res.ok) {
        if (res.error === 'wrong_code') { setCode(null); app.hidden = true; login.hidden = false; }
        say(ERR[res.error] || '저장하지 못했어요.', true); return;
      }
      store(res); render(res); resetForm(); say(done, true);
    }).catch(function () { say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.', true); });
  }

  function store(res) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(res)); } catch (_) {} }

  function load() {
    if (!getCode()) { login.hidden = false; app.hidden = true; return; }
    try { var cached = JSON.parse(localStorage.getItem(CACHE_KEY)); if (cached) render(cached); } catch (_) {}
    say('메모를 불러오는 중…');
    call({ notes: 'list' }).then(function (res) {
      if (!res.ok) { setCode(null); login.hidden = false; app.hidden = true; say(ERR[res.error] || '불러오지 못했어요.'); return; }
      store(res); render(res); say('');
    }).catch(function () { say('인터넷 연결이 없어 마지막으로 본 메모를 보여주고 있어요.'); });
  }

  login.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = login.querySelector('input'), tried = input.value.trim();
    if (!tried) return;
    say('암호를 확인하는 중…');
    call({ notes: 'list', code: tried }).then(function (res) {
      if (!res.ok) { say(ERR[res.error] || '확인하지 못했어요.'); input.select(); return; }
      setCode(tried); input.value = ''; store(res); render(res); say('');
    }).catch(function () { say('인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    act({ notes: 'save', id: idField.value || undefined, day: daySel.value, text: text.value, reveal: reveal.value },
      '봉인했어요. ' + md(reveal.value) + '에 공개돼요.');
  });
  cancel.addEventListener('click', resetForm);
  $('[data-notes-logout]').addEventListener('click', function () {
    setCode(null); try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
    app.hidden = true; login.hidden = false; say('이 기기에서 나왔어요.');
  });

  if (!ENDPOINT) { say('메모 저장소가 연결되지 않았어요.'); return; }
  resetForm();
  load();
})();
