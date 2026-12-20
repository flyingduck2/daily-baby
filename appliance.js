/* =====================================================================
   가전 탭: 우리 집 가전의 보증기간, A/S 연락처, 필터·소모품 교체 시기를 한곳에서 챙겨요.
   - 저장: S.appl (index.html의 S에 같이 저장되어 백업 파일에도 들어갑니다)
   - 교체 주기·보증기간은 제품 설명서 기준으로 직접 입력합니다(앱이 임의로 정하지 않아요).
   ===================================================================== */
(function () {
'use strict';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = parse(s); return fmt(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
function addM(s, n) {
  const d = parse(s), x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return fmt(x);
}
const today = () => fmt(new Date());
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const nid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

const PRESETS = ['공기청정기', '가습기', '젖병 소독기', '분유 포트', '로봇청소기', '세탁기', '건조기', '식기세척기'];
const PART_IDEAS = ['필터', '배터리', '먼지봉투', '정수 필터', '세척·소독'];
const CYCLES = [[7, '1주'], [14, '2주'], [30, '1개월'], [60, '2개월'], [90, '3개월'], [180, '6개월'], [365, '1년']];
const WARRANTY = [[0, '입력 안 함'], [12, '12개월'], [24, '24개월'], [36, '36개월'], [60, '60개월']];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="3" width="15" height="18" rx="3"/><circle cx="12" cy="13.5" r="4"/><path d="M8 7h.01M11 7h.01"/></svg>';

function ensure() {
  if (!S.appl || typeof S.appl !== 'object') S.appl = {};
  if (!Array.isArray(S.appl.items)) S.appl.items = [];
  return S.appl;
}
const items = () => ensure().items;

/* ---------- 계산 ---------- */
const wEnd = it => it.bought && it.wMonths ? addM(it.bought, it.wMonths) : '';
const partNext = p => p.last && p.days ? addD(p.last, p.days) : '';
const partLeft = p => { const n = partNext(p); return n ? diff(today(), n) : null; };
const wLeft = it => { const e = wEnd(it); return e ? diff(today(), e) : null; };
function urgency(it) {                       // 작을수록 급함
  const a = (it.parts || []).map(partLeft).filter(v => v != null);
  const w = wLeft(it);
  if (w != null && w >= 0 && w <= 60) a.push(w);
  return a.length ? Math.min(...a) : 9999;
}

// 홈 화면용: 교체일이 14일 안이거나 지난 소모품, 60일 안에 끝나는 보증
function due() {
  const out = [];
  for (const it of items()) {
    for (const p of it.parts || []) { const l = partLeft(p); if (l != null && l <= 14) out.push({ it, p, left: l, text: `${it.name} ${p.name} 교체` }); }
    const w = wLeft(it); if (w != null && w >= 0 && w <= 60) out.push({ it, left: w, text: `${it.name} 무상 보증 종료` });
  }
  return out.sort((a, b) => a.left - b.left);
}
const dLabel = n => n < 0 ? `${-n}일 지남` : n === 0 ? '오늘' : `D-${n}`;

/* ---------- 화면 ---------- */
const chip = (c, t) => `<span class="chip ${c}">${esc(t)}</span>`;
function partChip(p) {
  const l = partLeft(p);
  if (l == null) return chip('info', '교체일 입력');
  return chip(l < 0 ? 'alert' : l <= 14 ? 'low' : 'info', l < 0 ? `교체 ${-l}일 지남` : `교체 ${dLabel(l)}`);
}
function wChip(it) {
  const l = wLeft(it); if (l == null) return '';
  return l < 0 ? chip('info', '보증 끝남') : l <= 60 ? chip('low', `보증 ${dLabel(l)}`) : chip('ok', '보증 중');
}

function emptyState() {
  return `<div class="card empty c-appl">
    <svg viewBox="0 0 120 80" aria-hidden="true"><rect x="22" y="14" width="46" height="56" rx="12" fill="var(--p-appl)"/><circle cx="45" cy="46" r="13" fill="var(--card)" stroke="var(--pr-appl)" stroke-width="3"/><circle cx="34" cy="26" r="2.5" fill="var(--pr-appl)"/><circle cx="43" cy="26" r="2.5" fill="var(--pr-appl)"/><rect x="76" y="30" width="26" height="40" rx="10" fill="var(--p-feed)"/><path d="M82 30c0-9 14-9 14 0" fill="none" stroke="var(--pr-feed)" stroke-width="3" stroke-linecap="round"/></svg>
    <h2>우리 집 가전을 담아 보세요</h2>
    <p class="muted small">보증이 끝나는 날, 필터 갈 때, A/S 번호를 한곳에 모아 두면 급할 때 바로 찾을 수 있어요.</p>
    <div class="row" style="justify-content:center">${PRESETS.slice(0, 4).map(n => `<button class="btn sec mini" data-ap="preset" data-n="${esc(n)}">${esc(n)}</button>`).join('')}<button class="btn mini" data-ap="add">직접 입력</button></div></div>`;
}

function itemRow(it) {
  const next = (it.parts || []).filter(p => partNext(p)).sort((a, b) => partLeft(a) - partLeft(b))[0];
  const chips = [it.place ? chip('', it.place) : '', wChip(it), next ? partChip(next) : ''].filter(Boolean).join(' ');
  return `<div class="item" style="padding:11px 0"><span class="dot c-appl">${ICON}</span>
    <button class="tx" data-ap="open" data-id="${esc(it.id)}" style="background:none;border:0;text-align:left;padding:0;color:inherit"><b>${esc(it.name)}</b><span>${esc(it.model || '')}</span><div class="row" style="gap:5px;margin-top:3px">${chips}</div></button></div>`;
}

function view() {
  const list = items().slice().sort((a, b) => urgency(a) - urgency(b) || a.name.localeCompare(b.name, 'ko'));
  let h = `<div class="sec-h"><h2>우리 집 가전</h2><button class="btn mini" data-ap="add">+ 가전 추가</button></div>`;
  if (!list.length) return h + emptyState();
  const d = due();
  if (d.length) {
    h += `<div class="card c-appl" style="background:var(--p-appl);border-color:transparent"><h2>곧 챙길 것</h2><div class="list">${d.map(x => `<div class="item"><div class="tx"><b>${esc(x.text)}</b><span>${x.left < 0 ? `${-x.left}일 지났어요` : x.left === 0 ? '오늘이에요' : `${x.left}일 남았어요`}</span></div>${x.p ? `<button class="btn mini" data-ap="done" data-id="${esc(x.it.id)}" data-pid="${esc(x.p.id)}">교체했어요</button>` : ''}</div>`).join('')}</div></div>`;
  }
  const places = [...new Set(list.map(i => i.place || ''))];
  const grouped = places.length > 1 || places[0];
  if (grouped) {
    for (const pl of places.sort((a, b) => (a === '' ) - (b === '') || a.localeCompare(b, 'ko'))) {
      h += `<div class="card"><h2>${esc(pl || '놓인 곳 미정')}</h2><div class="list">${list.filter(i => (i.place || '') === pl).map(itemRow).join('')}</div></div>`;
    }
  } else h += `<div class="card"><div class="list">${list.map(itemRow).join('')}</div></div>`;
  return h + `<p class="notice">보증기간·교체 주기는 제품 설명서를 기준으로 직접 입력해 주세요. 데이터는 이 기기에만 저장되고, 설정의 백업 파일에 함께 담겨요.</p>`;
}

/* ---------- 입력 시트 ---------- */
let DRAFT = null;
const val = id => { const e = $('#' + id); return e ? e.value : ''; };
function readDraft() {                       // 시트의 입력값을 draft에 반영
  if (!DRAFT || !$('#apName')) return;
  DRAFT.name = val('apName').trim(); DRAFT.place = val('apPlace').trim(); DRAFT.model = val('apModel').trim();
  DRAFT.bought = val('apBought'); DRAFT.wMonths = +val('apWm') || 0; DRAFT.as = val('apAs').trim(); DRAFT.url = val('apUrl').trim(); DRAFT.memo = val('apMemo').trim();
  for (const p of DRAFT.parts) {
    const n = $('#pn-' + p.id); if (!n) continue;
    p.name = n.value.trim(); p.last = val('pl-' + p.id); p.days = +val('pc-' + p.id) || 0;
  }
}
function sheetBody() {
  const d = DRAFT, o = (v, cur, t) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
  const places = ['거실', '아기방', '안방', '주방', '욕실', '베란다'];
  const cyc = cur => `<option value="0" ${!cur ? 'selected' : ''}>주기 선택</option>` + CYCLES.map(([v, t]) => o(v, cur, t)).join('') + (cur && !CYCLES.some(c => c[0] === cur) ? o(cur, cur, cur + '일') : '');
  return `<h2>${d.isNew ? '가전 추가' : '가전 정보'}</h2>
    <label for="apName">이름</label><input type="text" id="apName" value="${esc(d.name)}" placeholder="예: 공기청정기">
    <div class="row" style="align-items:flex-start"><div style="flex:1 1 140px"><label for="apPlace">놓인 곳</label><input type="text" id="apPlace" list="apPlaces" value="${esc(d.place)}" placeholder="예: 거실"><datalist id="apPlaces">${places.map(p => `<option value="${p}">`).join('')}</datalist></div>
      <div style="flex:1 1 140px"><label for="apModel">모델명·브랜드 (선택)</label><input type="text" id="apModel" value="${esc(d.model)}"></div></div>
    <div class="row" style="align-items:flex-start"><div style="flex:1 1 140px"><label for="apBought">구입일</label><input type="date" id="apBought" value="${esc(d.bought)}"></div>
      <div style="flex:1 1 140px"><label for="apWm">무상 보증기간</label><select id="apWm">${WARRANTY.map(([v, t]) => o(v, d.wMonths, t)).join('')}</select></div></div>
    <label for="apAs">A/S 연락처 (선택)</label><input type="text" id="apAs" inputmode="tel" value="${esc(d.as)}" placeholder="고객센터 전화번호">
    <label for="apUrl">설명서·고객센터 링크 (선택)</label><input type="url" id="apUrl" value="${esc(d.url)}" placeholder="https://">
    <h3>필터·소모품 교체</h3>
    <p class="muted small" style="margin:0 0 4px">교체 주기는 제품 설명서에 나온 대로 골라 주세요.</p>
    ${d.parts.map(p => `<div class="card" style="padding:10px 12px;margin:8px 0;background:var(--bg)"><div class="row"><input type="text" id="pn-${p.id}" value="${esc(p.name)}" aria-label="소모품 이름" style="flex:1"><button class="btn ghost mini" data-ap="partdel" data-pid="${p.id}" aria-label="${esc(p.name)} 삭제">삭제</button></div>
      <div class="row" style="margin-top:6px;align-items:flex-start"><div style="flex:1 1 130px"><label for="pl-${p.id}" style="margin-top:2px">마지막 교체일</label><input type="date" id="pl-${p.id}" value="${esc(p.last)}"></div>
      <div style="flex:1 1 110px"><label for="pc-${p.id}" style="margin-top:2px">교체 주기</label><select id="pc-${p.id}">${cyc(p.days)}</select></div></div></div>`).join('')}
    <div class="row" style="margin-top:6px">${PART_IDEAS.map(n => `<button class="btn sec mini" data-ap="partadd" data-n="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>
    <label for="apMemo">메모 (선택)</label><textarea id="apMemo" style="min-height:70px" placeholder="구입처, 영수증 위치 등">${esc(d.memo)}</textarea>
    <div class="row" style="margin-top:16px"><button class="btn" data-ap="save">저장</button><button class="btn ghost" data-ap="close">닫기</button>${d.isNew ? '' : `<button class="btn danger" data-ap="del" style="margin-left:auto">삭제</button>`}</div>
    ${!d.isNew && (d.as || d.url) ? `<div class="row" style="margin-top:10px">${d.as ? `<a class="btn sec mini" href="tel:${esc(d.as.replace(/[^0-9+]/g, ''))}">전화하기</a>` : ''}${/^https?:\/\//.test(d.url) ? `<a class="btn sec mini" href="${esc(d.url)}" target="_blank" rel="noopener">설명서·고객센터 열기</a>` : ''}</div>` : ''}`;
}
const showSheet = () => openSheet(sheetBody());
function openItem(id, preset) {
  const it = id && items().find(x => x.id === id);
  DRAFT = it ? JSON.parse(JSON.stringify(it)) : { id: nid(), isNew: true, name: preset || '', place: '', model: '', bought: '', wMonths: 0, as: '', url: '', memo: '', parts: [] };
  DRAFT.parts = DRAFT.parts || [];
  showSheet();
  if (!it) setTimeout(() => { const e = $('#apName'); if (e) e.focus(); }, 50);
}
function toast(t) {
  const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t;
  document.body.appendChild(e); setTimeout(() => e.remove(), 2200);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-ap]'); if (!el) return;
  const a = el.dataset.ap;
  if (a === 'add') openItem(null);
  else if (a === 'preset') openItem(null, el.dataset.n);
  else if (a === 'open') openItem(el.dataset.id);
  else if (a === 'close') { DRAFT = null; closeSheet(); }
  else if (a === 'partadd') { readDraft(); DRAFT.parts.push({ id: nid(), name: el.dataset.n, last: today(), days: 0 }); showSheet(); }
  else if (a === 'partdel') { readDraft(); DRAFT.parts = DRAFT.parts.filter(p => p.id !== el.dataset.pid); showSheet(); }
  else if (a === 'save') {
    readDraft();
    if (!DRAFT.name) { toast('가전 이름을 입력해 주세요'); const n = $('#apName'); if (n) n.focus(); return; }
    DRAFT.parts = DRAFT.parts.filter(p => p.name);
    const rec = Object.assign({}, DRAFT); delete rec.isNew;
    const list = items(), i = list.findIndex(x => x.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
    DRAFT = null; save(); closeSheet(); render(true); toast('저장했어요');
  } else if (a === 'del') {
    if (!el.dataset.ok) { el.dataset.ok = 1; el.textContent = '정말 삭제? 한 번 더'; return; }
    S.appl.items = items().filter(x => x.id !== DRAFT.id); DRAFT = null; save(); closeSheet(); render(true); toast('삭제했어요');
  } else if (a === 'done') {
    const it = items().find(x => x.id === el.dataset.id), p = it && (it.parts || []).find(x => x.id === el.dataset.pid);
    if (p) { p.last = today(); save(); render(true); toast(`${it.name} ${p.name} 교체일을 오늘로 기록했어요`); }
  }
});

window.Appl = { view, due, dLabel, count: () => items().length, ICON };
})();
