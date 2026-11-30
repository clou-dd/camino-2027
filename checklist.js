(function () {
  'use strict';
  const labels = {"c0":"왕복 항공권과 10개 숙소 예약 확인","c1":"기차 2구간 예매","c2":"버스 왕복 예매 및 연결시간 점검","c3":"Correos 캐리어 발송·보관·월요일 수령 확인","c4":"순례자 여권 각 1부 확보 계획","c5":"숙소 결제 카드 및 무료 취소 기한 확인","c6":"장거리 걷기 연습, 신발·양말·배낭 점검","c7":"우비·물집 보호용품·자외선 차단제·물병 준비","c8":"여행자보험, eSIM, 오프라인 지도","c9":"귀국편 시각·터미널 및 공항 셔틀 예약"};
  const ids = Object.keys(labels);
  const boxes = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
  const submit = document.getElementById('check-submit');
  const refresh = document.getElementById('check-refresh');
  const status = document.getElementById('check-status');
  const progress = document.getElementById('check-progress');
  const raw = 'https://raw.githubusercontent.com/clou-dd/camino-2027/main/checklist.json';
  const api = 'https://api.github.com/repos/clou-dd/camino-2027/contents/checklist.json?ref=main';
  const cacheKey = 'camino-2027-approved-v1';
  let source = '캐시';
  let apiRetryAt = 0;
  let lastRead = 0;
  async function readState() {
    if (Date.now() >= apiRetryAt) {
      try {
        const r = await fetch(api + '&_=' + Date.now(), {cache:'no-store', credentials:'omit'});
        if (!r.ok) {
          if (r.status === 403 || r.status === 429) {
            const reset = Number(r.headers.get('x-ratelimit-reset') || 0) * 1000;
            apiRetryAt = Math.max(Date.now() + 60000, reset + 1000);
          }
          throw new Error('API HTTP ' + r.status);
        }
        const file = await r.json();
        if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new Error('Invalid API content');
        const bytes = Uint8Array.from(atob(file.content.replace(/\s/g,'')), c => c.charCodeAt(0));
        const state = JSON.parse(new TextDecoder().decode(bytes));
        if (!valid(state) || (base && state.revision < base.revision)) throw new Error('Invalid or stale API state');
        source = 'GitHub API'; lastRead = Date.now(); return state;
      } catch (_) { /* Fall back to the public raw file when the API is unavailable. */ }
    }
    const r = await fetch(raw + '?t=' + Date.now(), {cache:'no-store', credentials:'omit'});
    if (!r.ok) throw new Error('Raw HTTP ' + r.status);
    const state = await r.json();
    if (!valid(state) || (base && state.revision < base.revision)) throw new Error('Invalid or stale raw state');
    source = 'Raw 보조 조회'; lastRead = Date.now(); return state;
  }
  function syncedMessage() {
    return '동기화 완료 · v' + base.revision + ' · ' + source +
      (source === 'GitHub API' ? '' : ' (최신 반영 지연 가능)');
  }
  let base = null, online = false, busy = false;
  function valid(s) {
    return s && s.schema === 1 && Number.isSafeInteger(s.revision) && s.revision >= 0 &&
      s.items && Object.keys(s.items).length === ids.length && ids.every(id => {
        const x = s.items[id];
        return x && typeof x.checked === 'boolean' && Number.isSafeInteger(x.version) &&
          x.version >= 0 && x.version <= s.revision;
      });
  }
  function changes() {
    return base ? ids.filter(id => boxes[id].checked !== base.items[id].checked) : [];
  }
  function render() {
    const changed = changes();
    progress.textContent = base ? '승인 완료 ' + ids.filter(id => base.items[id].checked).length + '/' + ids.length +
      (changed.length ? ' · 변경 요청 ' + changed.length + '건' : '') + ' · v' + base.revision : '공용 상태 미확인';
    ids.forEach(id => { boxes[id].disabled = !online || busy; });
    submit.disabled = !online || busy || changed.length === 0;
    refresh.disabled = busy;
  }
  function adopt(s) {
    base = s;
    ids.forEach(id => { boxes[id].checked = s.items[id].checked; });
    try { localStorage.setItem(cacheKey, JSON.stringify(s)); } catch (_) {}
  }
  async function sync(manual) {
    if (busy) return;
    if (changes().length) {
      if (!manual || !window.confirm('아직 제출하지 않은 변경을 지우고 공용 상태를 다시 불러올까요?')) return;
    }
    busy = true; render();
    status.textContent = '공용 체크 상태를 확인하고 있습니다.';
    try {
      const s = await readState();
      if (!valid(s) || (base && s.revision < base.revision)) throw new Error('Invalid or stale state');
      adopt(s); online = true;
      status.textContent = syncedMessage();
    } catch (_) {
      online = false;
      if (!base) {
        try { const s = JSON.parse(localStorage.getItem(cacheKey)); if (valid(s)) adopt(s); } catch (_) {}
      }
      status.textContent = base ? '연결 실패 · 마지막 확인 상태입니다. 다시 동기화해 주세요.' :
        '공용 상태를 불러오지 못했습니다. 인터넷 연결 후 동기화해 주세요.';
    } finally { busy = false; render(); }
  }
  ids.forEach(id => boxes[id].addEventListener('change', render));
  refresh.addEventListener('click', () => checkApproval(true));
  submit.addEventListener('click', () => {
    const changed = changes();
    if (!online || !changed.length) return;
    const body = 'CAMINO-CHECKLIST-V1\n' + changed.map(id =>
      '- [' + (boxes[id].checked ? 'x' : ' ') + '] ' + id + ' | ' + base.items[id].version + ' | ' + labels[id]
    ).join('\n');
    const url = 'https://github.com/clou-dd/camino-2027/issues/new?title=' +
      encodeURIComponent("여행 준비 체크리스트 반영 요청") + '&body=' + encodeURIComponent(body);
    status.textContent = 'GitHub에서 이슈를 제출해 주세요. 승인 전에는 공용 상태가 바뀌지 않습니다.';
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click();
  });
  window.addEventListener('pageshow', () => checkApproval());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkApproval();
  });
  // If the owner approved our draft, recognize it without erasing unsent edits.
  async function checkApproval(manual = false) {
    if ((!manual && (document.hidden || Date.now() - lastRead < 5000)) || busy) return;
    if (!changes().length) { await sync(false); return; }
    busy = true; render();
    try {
      const s = await readState();
      if (!valid(s) || s.revision < base.revision) throw new Error('Invalid or stale state');
      if (s.revision === base.revision) {
        online = true;
        if (manual) status.textContent = '아직 공용 상태에 반영되지 않은 변경이 있습니다. · v' + base.revision + ' · ' + source;
        return;
      }
      const pending = changes().map(id => ({id, checked: boxes[id].checked, version: base.items[id].version}));
      if (pending.some(p => s.items[p.id].version !== p.version && s.items[p.id].checked !== p.checked)) {
        status.textContent = '공용 상태가 바뀌었습니다. 동기화 후 변경 항목을 다시 확인해 주세요.';
        online = false;
        if (manual && window.confirm('다른 변경이 먼저 승인되었습니다. 공용 상태를 다시 불러올까요?')) { adopt(s); online = true; status.textContent = syncedMessage(); }
        return;
      }
      adopt(s);
      pending.forEach(p => { if (s.items[p.id].version === p.version) boxes[p.id].checked = p.checked; });
      online = true; render();
      status.textContent = changes().length ? '공용 상태 갱신 · 아직 반영되지 않은 변경이 있습니다.' : syncedMessage();
    } catch (_) {
      if (manual) status.textContent = '동기화에 실패했습니다. 인터넷 연결 후 다시 시도해 주세요.';
    } finally { busy = false; render(); }
  }
  try { const cached = JSON.parse(localStorage.getItem(cacheKey)); if (valid(cached)) adopt(cached); } catch (_) {}
  window.addEventListener('focus', () => checkApproval());
  render(); sync(false);
  window.setInterval(() => checkApproval(), 90000);
})();
