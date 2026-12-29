/* =====================================================================
   달력 탭 (기획서 1·2단계): 월간·주간 달력, 자동 일정, 일정 추가, 완료 체크
   - 기준 일정은 data/schedules/*.json 에 있고, 여기서는 생년월일로 날짜를 계산만 합니다.
   - 저장: S.cal (index.html의 S에 같이 저장되어 백업 파일에도 포함됩니다)
   ===================================================================== */
(function () {
'use strict';

const FILES = ['vaccines', 'checkups', 'anniversaries', 'weaning', 'wonderweeks'];
// 완료 체크·메모를 남기는 카테고리 (접종·검진). 기념일·원더윅스·이유식은 날짜 안내만 합니다.
const CHECKABLE = { vax: 1, check: 1 };

/* ---------- 카테고리·아이콘 ---------- */
const CATS = {
  anniv:  { n: '기념일' },
  vax:    { n: '예방접종' },
  check:  { n: '건강검진·병원' },
  food:   { n: '이유식' },
  wonder: { n: '원더윅스·발달' },
  life:   { n: '일상·메모' }
};
const ICONS = {
  anniv:  '<path d="M12 20s-7-4.4-8.6-9A4.7 4.7 0 0 1 12 8a4.7 4.7 0 0 1 8.6 3C19 15.6 12 20 12 20z"/>',
  vax:    '<path d="M7 3h10M12 3v4M8 7h8v8a4 4 0 0 1-8 0zM8 11h3M12 19v3"/>',
  check:  '<path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v2a4 4 0 0 0 8 0v-1"/><circle cx="18" cy="12" r="2"/>',
  food:   '<ellipse cx="12" cy="7" rx="3.5" ry="4.5"/><path d="M12 12v9"/>',
  wonder: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  life:   '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.3 6.3 0 0 0 20 14.5z"/>'
};
const svg = c => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[c] || ICONS.life}</svg>`;
const WD = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------- 작은 도구들 ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function addM(d, n) {            // 31일 + 1개월 → 그 달의 마지막 날
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return x;
}
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);   // b - a (일)
const today = () => fmt(new Date());
const md = s => { const d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); };
const kdate = s => { const d = parse(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
const nid = () => 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/* ---------- 저장 데이터(S.cal) ---------- */
function ensure() {
  const D = { v: 1, mode: 'm', settings: { due: '', vaxType: 'hex6', rota: 'unknown', wonder: true, dayBase: 1 }, events: [], done: {}, ov: {} };
  if (!S.cal || typeof S.cal !== 'object') S.cal = {};
  const c = S.cal;
  for (const k in D) if (c[k] == null) c[k] = D[k];
  for (const k in D.settings) if (c.settings[k] == null) c.settings[k] = D.settings[k];
  return c;
}

/* ---------- 화면 상태(저장 안 함) ---------- */
let VS = null, DATA = null, LOADING = false, ERR = '', SETOPEN = false, SRCOPEN = false;
function vs() {
  if (!VS) { const t = new Date(); VS = { y: t.getFullYear(), m: t.getMonth(), sel: fmt(t) }; }
  return VS;
}

/* ---------- 기준 일정 JSON 불러오기 ---------- */
function loadData() {
  if (DATA || LOADING) return;
  LOADING = true;
  Promise.all(FILES.map(f => fetch('data/schedules/' + f + '.json').then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); })))
    .then(a => { DATA = a; LOADING = false; repaint(); if ((S.tab === 'home' || S.tab === 'analysis') && typeof render === 'function') render(true); })
    .catch(e => { ERR = String((e && e.message) || e); LOADING = false; repaint(); });
}
// 홈 화면이 데이터를 미리 불러올 수 있게
function load() { ensure(); loadData(); }

/* ---------- 기준 일정 → 승우 날짜 계산 ---------- */
// 오프셋: {y,m}=년·개월, {w}=주, {days}=일(0=기준일), {day}=n번째 날(태어난 날=1일 또는 0일), {date}=고정 날짜
function offset(base, o, dayBase) {
  if (o.date) return parse(o.date);
  let d = addM(base, (o.y || 0) * 12 + (o.m || 0));
  let n = (o.w || 0) * 7 + (o.days || 0);
  if (o.day != null) n += o.day - dayBase;
  return n ? addD(d, n) : d;
}
const matches = (when, st) => !when || Object.keys(when).every(k => when[k].indexOf(st[k]) >= 0);

let CACHE = { key: '', list: [] };
function templates() {
  const c = ensure(), st = c.settings, birth = S.profile.birth;
  const key = birth + '|' + JSON.stringify(st) + '|' + JSON.stringify(c.ov) + '|' + JSON.stringify(c.done) + '|' + (DATA ? 1 : 0);
  if (CACHE.key === key) return CACHE.list;
  const out = [];
  if (DATA && birth) {
    const due = st.due ? parse(st.due) : null;
    for (const f of DATA) {
      if (f.category === 'wonder' && !st.wonder) continue;
      const base = f.base === 'due' ? due : parse(birth);
      if (!base) continue;
      const list = [];
      for (const it of f.items) {
        const variants = [];
        if (it.repeat) {
          for (let n = it.repeat.from; n <= it.repeat.to; n++) {
            if ((it.repeat.skip || []).indexOf(n) >= 0) continue;
            variants.push(Object.assign({}, it, { id: it.id + '-' + n, title: it.title.replace('{n}', n), start: { [it.repeat.unit]: n }, end: null }));
          }
        } else variants.push(it);
        for (const x of variants) {
          if (!matches(x.when, st)) continue;
          let s = offset(base, x.start, st.dayBase), e = x.end ? offset(base, x.end, st.dayBase) : null;
          if (e && e < s) { const t = s; s = e; e = t; }
          const ev = {
            id: f.category + ':' + x.id, cat: f.category, title: x.title, tpl: true, check: !!CHECKABLE[f.category] && !x.marker,
            start: fmt(s), end: e && fmt(e) !== fmt(s) ? fmt(e) : null,
            note: [x.note, f.itemNote].filter(Boolean).join(' '), details: x.details || [],
            ver: f.version, src: f.sources || [], fileTitle: f.title, hide: x.hideIfAllDone || null, endEst: !!x.endEstimated
          };
          ev.orig = { start: ev.start, end: ev.end };
          const o = c.ov[ev.id];                                  // 사용자가 수정한 기간
          if (o) { ev.start = o.start; ev.end = o.end || null; ev.ovr = true; }
          list.push(ev);
        }
      }
      for (const ev of list) {                                    // 시리즈를 모두 마쳤으면 마감 경고는 숨김
        if (ev.hide) {
          const ids = ev.hide.map(x => f.category + ':' + x).filter(id => list.some(e => e.id === id));
          if (ids.length && ids.every(id => c.done[id])) continue;
        }
        out.push(ev);
      }
    }
  }
  const order = Object.keys(CATS);
  out.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : order.indexOf(a.cat) - order.indexOf(b.cat));
  CACHE = { key, list: out };
  return out;
}

/* ---------- 직접 추가한 일정(반복 포함) ---------- */
function occ(ev, from, to) {
  const s0 = parse(ev.start), len = ev.end ? Math.max(0, diff(ev.start, ev.end)) : 0;
  const f = parse(from), t = parse(to), out = [];
  const rep = ev.repeat || 'none';
  const step = k => rep === 'weekly' ? addD(s0, 7 * k) : rep === 'monthly' ? addM(s0, k) : rep === 'yearly' ? addM(s0, 12 * k) : s0;
  for (let k = 0, max = rep === 'none' ? 1 : 3000; k < max; k++) {
    const s = step(k); if (s > t) break;
    const e = addD(s, len);
    if (e >= f) out.push({ s: fmt(s), e: fmt(e) });
  }
  return out;
}

// from~to(포함)에 걸치는 모든 일정
const doneDate = t => { const d = ensure().done[t.id]; return d && !d.skip && d.date ? d.date : ''; };
function between(from, to) {
  const res = [];
  for (const t of templates()) {
    const ad = doneDate(t);                              // 접종·검진을 마치고 실제 날짜를 적었으면 그 날에 표시
    const s = ad || t.start, e = ad || t.end || t.start;
    if (e >= from && s <= to) res.push({ ev: t, s, e, actual: !!ad });
  }
  for (const ev of ensure().events) for (const o of occ(ev, from, to)) res.push({ ev, s: o.s, e: o.e });
  return res;
}
const findEv = id => templates().find(e => e.id === id) || ensure().events.find(e => e.id === id);

// 상태: done 완료 / skip 건너뜀 / late 지난 일정(체크 전) / todo 예정 / mark 날짜 안내 / plain 직접 일정
function stat(ev) {
  if (!ev.tpl) return 'plain';
  if (!ev.check) return 'mark';
  const d = ensure().done[ev.id];
  if (d) return d.skip ? 'skip' : 'done';
  return (ev.end || ev.start) < today() ? 'late' : 'todo';
}

/* ---------- 화면 조각 ---------- */
const chip = (cls, t) => `<span class="chip ${cls}">${t}</span>`;
function badge(it) {
  const ev = it.ev, st = stat(ev), t = today();
  if (st === 'done') return chip('ok', '완료');
  if (st === 'skip') return chip('info', '건너뜀');
  if (st === 'late') return chip('low', '체크 필요');
  if (st === 'mark' && it.e < t) return '';
  if (it.s <= t && t <= it.e) {
    if (ev.tpl && ev.end) { const n = diff(t, ev.end); return n <= 14 ? chip('alert', `마감 D-${n}`) : chip('info', '진행 중'); }
    return chip('info', '오늘');
  }
  const n = diff(t, it.s);
  return n > 0 ? chip('info', 'D-' + n) : '';
}
const repLabel = { weekly: '매주 반복', monthly: '매월 반복', yearly: '매년 반복' };

const wd = s => WD[parse(s).getDay()];
const planned = ev => ev.end ? `${md(ev.start)} ~ ${md(ev.end)}${ev.endEst && !ev.ovr ? ' (종료일 예상)' : ''}` : `${md(ev.start)}(${wd(ev.start)})`;
function whenText(it, withDate) {            // 행 아래 줄에 보여줄 날짜 설명
  const ev = it.ev, d = ensure().done[ev.id];
  if (ev.check && d && !d.skip) {
    const lab = ev.cat === 'vax' ? '접종일' : '검진일';
    if (d.date) return `${lab} ${md(d.date)}(${wd(d.date)})${d.place ? ', ' + d.place : ''}${d.date !== ev.start ? `, 예정은 ${planned(ev)}` : ''}`;
    return '완료했어요. 눌러서 실제 날짜를 적어 두세요';
  }
  if (ev.check && d && d.skip) return `건너뜀, 예정은 ${planned(ev)}`;
  if (withDate) return planned(ev);
  return it.e > it.s ? `${md(it.s)} ~ ${md(it.e)}${ev.endEst && !ev.ovr ? ' (종료일 예상)' : ''}` : '';
}
function row(it, withDate, compact) {
  const ev = it.ev, st = stat(ev), done = st === 'done';
  const sub = [whenText(it, withDate), repLabel[ev.repeat] || ''].filter(Boolean).join(', ');
  const box = ev.check
    ? `<input type="checkbox" data-cal-tick="${esc(ev.id)}" ${done ? 'checked' : ''} aria-label="${esc(ev.title)} 완료 표시">`
    : '<span class="sp"></span>';
  const clamp = 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden';
  return `<div class="cal-row cat-${ev.cat}${done ? ' is-done' : ''}">${box}<span class="cal-ic">${svg(ev.cat)}</span>
    <button class="cal-main" data-cal="open" data-id="${esc(ev.id)}"><b>${esc(ev.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${ev.note && !compact ? `<span style="${clamp}">${esc(ev.note)}</span>` : ''}</button>${badge(it)}</div>`;
}
function sortItems(a) {
  const order = Object.keys(CATS);
  return a.slice().sort((x, y) => order.indexOf(x.ev.cat) - order.indexOf(y.ev.cat) || x.s.localeCompare(y.s));
}

/* 달력 칸에 들어가는 짧은 이름 (칸 폭에 맞춰 3~5글자) */
const SHORT = { bcg: 'BCG', flu: '독감', var: '수두', hpv: 'HPV', mmr: 'MMR', hib: 'Hib', pcv: '폐렴', rota: '로타', hepb: 'B간', hepa: 'A간', hex: '6가', sep: '4·5가', dtap: 'DTaP', je: '일뇌' };
function shortTitle(ev) {
  if (!ev.tpl) return (ev.title || '일정').replace(/\s+/g, '').slice(0, 5);
  const id = ev.id.slice(ev.id.indexOf(':') + 1), n = (id.match(/(\d+)$/) || [])[1];
  if (ev.cat === 'check') return '검진' + (n ? n + '차' : '');
  if (ev.cat === 'anniv') return id.indexOf('mb-') === 0 ? n + '개월' : ({ b1: '첫돌', b2: '두돌' })[id] || ev.title.replace(/\s/g, '');
  if (ev.cat === 'wonder') return '도약' + (n || '');
  if (ev.cat === 'food') return id === 'ready' ? '이유식준비' : '이유식';
  if (id === 'rota-deadline') return '로타마감';
  if (id === 'age4-6') return '만4~6세';
  if (id === 'age11-12') return 'Tdap';
  const k = id.replace(/\d+$/, '');
  if (k === 'je') return '일뇌' + (id === 'je1' ? '1~2차' : n + '차');
  const nm = SHORT[k]; if (!nm) return ev.title.replace(/\s/g, '').slice(0, 5);
  return nm + (n && ['bcg', 'flu', 'var', 'hpv', 'mmr'].indexOf(k) < 0 ? n + '차' : n && k === 'mmr' ? n : '');
}
function monthGrid() {
  const v = vs(), t = today();
  const first = new Date(v.y, v.m, 1), dim = new Date(v.y, v.m + 1, 0).getDate();
  const rows = Math.ceil((first.getDay() + dim) / 7), gs = addD(first, -first.getDay()), ge = addD(gs, rows * 7 - 1);
  const gsS = fmt(gs), geS = fmt(ge), chips = {}, bands = {}, cnt = {};
  for (const it of between(gsS, geS)) {
    const st = stat(it.ev); if (st === 'skip') continue;
    const done = st === 'done', win = it.e > it.s;
    for (let d = parse(it.s < gsS ? gsS : it.s), end = parse(it.e > geS ? geS : it.e); d <= end; d = addD(d, 1)) {
      const k = fmt(d); cnt[k] = (cnt[k] || 0) + 1;
      if (win && !done) (bands[k] = bands[k] || {})[it.ev.cat] = 1;
    }
    const lab = shortTitle(it.ev), add = (k, cont) => (chips[k] = chips[k] || []).push({ cat: it.ev.cat, lab, done, cont, full: it.ev.title });
    if (it.s >= gsS && it.s <= geS) add(it.s, false);
  }
  const order = Object.keys(CATS);
  let h = `<div class="cal-wd">${WD.map(w => `<span>${w}</span>`).join('')}</div><div class="cal-grid">`;
  for (let i = 0; i < rows * 7; i++) {
    const d = addD(gs, i), ds = fmt(d), out = d.getMonth() !== v.m;
    const cs = (chips[ds] || []).slice().sort((a, b) => a.cont - b.cont || order.indexOf(a.cat) - order.indexOf(b.cat));
    const dd = cs.slice(0, 3).map(x => `<span class="cal-chip cat-${x.cat}${x.done ? ' done' : ''}${x.cont ? ' cont' : ''}">${x.done ? '✓' : ''}${esc(x.lab)}</span>`).join('') + (cs.length > 3 ? `<span class="cal-more">+${cs.length - 3}</span>` : '');
    const bb = order.filter(k => bands[ds] && bands[ds][k]).slice(0, 2).map(k => `<i class="cal-band cat-${k}"></i>`).join('');
    h += `<button class="cal-cell${out ? ' out' : ''}${ds === t ? ' today' : ''}${ds === v.sel ? ' sel' : ''}${d.getDay() === 0 ? ' sun' : ''}" data-cal="day" data-d="${ds}" aria-pressed="${ds === v.sel}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일${ds === t ? ' 오늘' : ''}, 일정 ${cnt[ds] || 0}개${cs.length ? ': ' + cs.map(x => x.full).join(', ') : ''}"><span class="n">${d.getDate()}</span><span class="cal-dots">${dd}</span><span class="cal-bands">${bb}</span></button>`;
  }
  return h + '</div>';
}

function weekView() {
  const v = vs(), t = today(), s0 = addD(parse(v.sel), -parse(v.sel).getDay());
  let h = '';
  for (let i = 0; i < 7; i++) {
    const d = addD(s0, i), ds = fmt(d), items = sortItems(between(ds, ds));
    h += `<div class="cal-wk-day${ds === t ? ' today' : ''}${items.length ? '' : ' empty'}"><h3>${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})${ds === t ? ' · 오늘' : ''}</h3>${items.length ? items.map(row).join('') : '<div class="cal-empty">일정 없음</div>'}</div>`;
  }
  return h;
}

const modeRow = c => `<div class="row" style="margin-bottom:8px"><div class="seg" style="flex:1"><button data-cal="mode" data-m="m" class="${c.mode === 'm' ? 'on' : ''}">월간</button><button data-cal="mode" data-m="w" class="${c.mode === 'w' ? 'on' : ''}">주간</button><button data-cal="mode" data-m="l" class="${c.mode === 'l' ? 'on' : ''}">목록</button></div><button class="btn sec" data-cal="today">오늘</button><button class="btn add" data-cal="add" aria-label="일정 추가">+</button></div>`;

/* ---------- 목록: 전체 일정을 날짜 순서대로 ---------- */
const FILTERS = { vc: ['접종·검진', ['vax', 'check']], food: ['이유식', ['food']], fun: ['발달·기념일', ['wonder', 'anniv']], all: ['전체', null] };
function progress(k, label) {
  const a = templates().filter(e => e.check && e.cat === k);
  if (!a.length) return '';
  const d = a.filter(e => stat(e) === 'done').length, l = a.filter(e => stat(e) === 'late').length, pct = Math.round(d / a.length * 100);
  return `<div class="cal-prog cat-${k}"><div class="row" style="justify-content:space-between"><b>${label}</b><span class="small">${a.length}개 중 ${d}개 완료${l ? `, 체크 필요 ${l}개` : ''}</span></div><div class="bar" role="img" aria-label="${label} ${pct}% 완료"><i style="width:${pct}%"></i></div></div>`;
}
function listCard() {
  const c = ensure(), t = today(), f = FILTERS[c.filter] ? c.filter : 'vc', cats = FILTERS[f][1], order = Object.keys(CATS);
  let items = templates().filter(ev => !cats || cats.indexOf(ev.cat) >= 0).map(ev => { const ad = doneDate(ev); return { ev, s: ad || ev.start, e: ad || ev.end || ev.start, actual: !!ad }; });
  if (!cats) for (const ev of c.events) if ((ev.repeat || 'none') === 'none') items.push({ ev, s: ev.start, e: ev.end || ev.start });
  items.sort((a, b) => a.s < b.s ? -1 : a.s > b.s ? 1 : order.indexOf(a.ev.cat) - order.indexOf(b.ev.cat));
  let h = `<div class="card">${modeRow(c)}<div class="cal-filter">${Object.keys(FILTERS).map(k => `<button class="chipbtn" data-cal="filter" data-f="${k}" ${k === f ? 'aria-current="true"' : ''}>${FILTERS[k][0]}</button>`).join('')}</div>`;
  if (f === 'vc') h += progress('vax', '예방접종') + progress('check', '건강검진');
  let mk = '', marked = false;
  const mark = () => { marked = true; return `<div class="cal-today" id="calToday"><i></i><span>오늘 ${md(t)}</span><i></i></div>`; };
  for (const it of items) {
    if (!marked && it.s >= t) h += (mk = '') + mark();
    const m = it.s.slice(0, 7);
    if (m !== mk) { mk = m; h += `<h3 class="cal-mh">${it.s.slice(0, 4)}년 ${+it.s.slice(5, 7)}월</h3>`; }
    h += row(it, true, true);
  }
  if (!marked) h += mark();
  if (!items.length) h += '<div class="cal-empty">표시할 일정이 없어요.</div>';
  return h + '</div>';
}

function calCard() {
  const c = ensure(), v = vs();
  let label;
  if (c.mode === 'm') label = `${v.y}년 ${v.m + 1}월`;
  else { const a = addD(parse(v.sel), -parse(v.sel).getDay()), b = addD(a, 6); label = `${md(fmt(a))} ~ ${md(fmt(b))}`; }
  let h = `<div class="card"><div class="cal-nav"><button class="btn ghost" data-cal="prev" aria-label="이전">‹</button><h2>${label}</h2><button class="btn ghost" data-cal="next" aria-label="다음">›</button></div>
    ${modeRow(c)}`;
  h += c.mode === 'm' ? monthGrid() : weekView();
  h += `<div class="cal-legend">${Object.keys(CATS).map(k => `<span class="cat-${k}"><i class="cal-dot cat-${k}"></i>${CATS[k].n}</span>`).join('')}</div><p class="small muted" style="margin:6px 0 0">이름표는 그 기간이 시작되는 날에 한 번만 나와요. 칸 아래의 색 막대는 맞을 수 있는 기간이에요(매주 맞는다는 뜻이 아니에요).</p>`;
  if (c.settings.wonder && !c.settings.due) h += `<div class="notice">출산예정일을 설정에 입력하면 원더윅스(참고용) 일정이 표시돼요.</div>`;
  return h + '</div>';
}

function dayCard() {
  const v = vs(), items = sortItems(between(v.sel, v.sel));
  return `<div class="card" id="calDay"><div class="cal-day-h"><h2>${kdate(v.sel)}</h2><button class="btn sec mini" data-cal="add">+ 일정 추가</button></div>
    ${items.length ? items.map(row).join('') : '<div class="cal-empty">이 날은 일정이 없어요.</div>'}</div>`;
}

function upcomingCard() {
  const t = today(), end = fmt(addD(parse(t), 90));
  const list = between(t, end).filter(it => { const s = stat(it.ev); return s === 'todo' || s === 'mark' || s === 'plain'; })
    .sort((a, b) => (a.s < t ? t : a.s).localeCompare(b.s < t ? t : b.s)).slice(0, 5);
  return `<div class="card"><h2>다가오는 일정 <span class="muted small">(90일 이내)</span></h2>${list.length ? list.map(row).join('') : '<div class="cal-empty">90일 안에 예정된 일정이 없어요.</div>'}</div>`;
}

const lateItems = () => templates().filter(e => stat(e) === 'late');
function lateCard() {
  const l = lateItems(); if (!l.length) return '';
  return `<div class="card cal-late"><div class="cal-late-t"><b>체크가 필요한 지난 일정</b><span class="chip low">${l.length}건</span><div class="small muted">이미 맞았거나 다녀왔다면 한꺼번에 완료로 표시해요.</div></div><button class="btn mini" data-cal="late">체크하기</button></div>`;
}

function settingsCard() {
  const s = ensure().settings, o = (v, cur, t) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
  return `<details class="card more cal-set" id="calSet" ${SETOPEN ? 'open' : ''}><summary>달력 설정</summary>
    <label for="calDue">출산예정일 (원더윅스 계산용)</label><input type="date" id="calDue" data-cal-set="due" value="${esc(s.due)}">
    <label for="calVt">예방접종 방식</label><select id="calVt" data-cal-set="vaxType">${o('hex6', s.vaxType, '6가 혼합백신 (DTaP·IPV·Hib·B형간염)')}${o('sep', s.vaxType, '4·5가 혼합 + B형간염 별도')}</select>
    <label for="calRota">로타바이러스 백신 종류</label><select id="calRota" data-cal-set="rota">${o('unknown', s.rota, '아직 모름 (예방접종도우미에서 확인)')}${o('RV1', s.rota, 'RV1 (2회)')}${o('RV5', s.rota, 'RV5 (3회)')}</select>
    <label for="calDb">기념일 일수 기준</label><select id="calDb" data-cal-set="dayBase">${o(1, s.dayBase, '태어난 날을 1일로 (국내 관례)')}${o(0, s.dayBase, '태어난 날을 0일로')}</select>
    <div class="cb" style="margin-top:8px"><input type="checkbox" id="calWd" data-cal-set="wonder" ${s.wonder ? 'checked' : ''}><label for="calWd" style="margin:0;color:var(--ink);font-size:14px">원더윅스(참고용) 표시</label></div>
  </details>`;
}

function sourcesCard() {
  if (!DATA) return '';
  return `<details class="card more cal-src" id="calSrc" ${SRCOPEN ? 'open' : ''}><summary>일정 기준과 출처</summary>
    ${DATA.map(f => `<div style="margin-top:10px"><b>${esc(f.title)}</b><div class="muted small">${esc(f.version)}</div>${f.status ? `<div class="small" style="margin-top:2px">확인 상태: ${esc(f.status)}</div>` : ''}${(f.sources || []).length ? `<ul class="tips small">${f.sources.map(s => `<li>${s.u ? `<a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a>` : esc(s.t)}</li>`).join('')}</ul>` : ''}</div>`).join('')}
    <p class="small muted">기준 일정은 data/schedules/*.json 파일로 따로 관리돼서, 지침이 바뀌면 파일만 고치면 됩니다. 실제 접종 기록의 기준은 질병관리청 예방접종도우미입니다.</p></details>`;
}

function duePrompt() {
  const s = ensure().settings; if (s.due || !s.wonder) return '';
  return `<div class="card cal-due"><b>원더윅스를 보려면 출산예정일이 필요해요</b>
    <div class="small">원더윅스는 태어난 날이 아니라 출산예정일을 기준으로 계산해요. 입력하면 달력에 도약기가 표시돼요.</div>
    <div class="row" style="margin-top:10px"><input type="date" id="calDueQuick" aria-label="출산예정일" style="flex:1;min-width:0"><button class="btn mini" data-cal="due-save">저장</button></div></div>`;
}
function view() {
  ensure(); loadData();
  if (!S.profile.birth) return '<div class="card">먼저 아기 정보를 설정해 주세요.</div>';
  let h = '';
  if (!DATA) return h + `<div class="card"><p class="muted" style="margin:0">${ERR ? '일정 데이터를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 열어 주세요. (' + esc(ERR) + ')' : '일정을 만드는 중이에요…'}</p></div>`;
  h += lateCard() + duePrompt();
  if (ensure().mode === 'l') h += listCard();
  else {
    h += calCard();
    if (ensure().mode === 'm') h += dayCard();
    else h += `<div class="card"><button class="btn sec" data-cal="add">+ 일정 추가</button></div>`;
    h += upcomingCard();
  }
  h += settingsCard() + sourcesCard();
  return h + (typeof disclaimer === 'function' ? disclaimer() : '');
}

let SCROLLTODAY = false;
function repaint() {
  if (S.tab !== 'cal' || !S.profile.birth) return;
  const so = $('#calSet'), sr = $('#calSrc');          // 다시 그리기 전에 펼침 상태를 읽어 둠
  if (so) SETOPEN = so.open;
  if (sr) SRCOPEN = sr.open;
  const y = window.scrollY;
  $('#view').innerHTML = view();
  const tt = SCROLLTODAY && $('#calToday');
  SCROLLTODAY = false;
  if (tt) tt.scrollIntoView({ block: 'center' }); else window.scrollTo(0, y);
}

/* ---------- 시트(팝업) ---------- */
const catSelect = cur => `<select id="calCat">${Object.keys(CATS).map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${CATS[k].n}</option>`).join('')}</select>`;

function sheetTpl(ev) {
  const c = ensure(), d = c.done[ev.id], st = stat(ev), t = today();
  const it = { ev, s: ev.start, e: ev.end || ev.start };
  const range = ev.end ? `${ev.start} ~ ${ev.end}` : ev.start;
  let h = `<div class="cal-detail cat-${ev.cat}"><div class="row" style="justify-content:space-between"><span class="cal-tag">${svg(ev.cat)}${CATS[ev.cat].n}</span>${badge(it)}</div>
    <h2 style="margin:10px 0 2px">${esc(ev.title)}</h2><div class="muted small">${range}${ev.ovr ? ' (기간 수정됨)' : ev.endEst ? ' (종료일은 예상값)' : ''}${ev.end ? ` · ${diff(ev.start, ev.end) + 1}일간` : ''}</div>`;
  if (ev.note) h += `<p style="margin:10px 0 0">${esc(ev.note)}</p>`;
  if (ev.details.length) h += `<ul>${ev.details.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (ev.check) {
    const orig = ev.orig.end ? `${md(ev.orig.start)} ~ ${md(ev.orig.end)}` : md(ev.orig.start);
    if (st !== 'done') h += `<h3>예약한 날짜</h3><p class="small muted" style="margin:0 0 4px">권장 기간은 ${orig}이에요. 병원에 예약했다면 날짜를 적어 두세요. 달력에 그 날짜로 표시되고, 몇 일 남았는지도 알려 드려요. 비우고 저장하면 권장 기간으로 돌아가요.</p>
      <input type="date" id="calAp" value="${ev.ovr && !ev.end ? esc(ev.start) : ''}" aria-label="예약한 날짜">`;
    h += `<h3>기록</h3><label style="display:flex;gap:8px;align-items:center;color:var(--ink);font-size:14px;margin:4px 0"><input type="checkbox" id="calDone" style="width:20px;height:20px;accent-color:var(--accent)" ${st === 'done' ? 'checked' : ''}>완료했어요</label>
      <label for="calAd">실제로 맞은(다녀온) 날짜 <span class="muted small">· 오늘까지만 고를 수 있어요</span></label><input type="date" id="calAd" value="${esc(d && d.date || '')}" max="${t}">
      <label for="calPl">병원·장소</label><input type="text" id="calPl" value="${esc(d && d.place || '')}" placeholder="예: 우리동네소아과">
      <label for="calMe">메모</label><textarea id="calMe" style="min-height:70px" placeholder="예: 접종 후 미열, 다음 접종 안내">${esc(d && d.memo || '')}</textarea>
      <details style="margin-top:10px"><summary>기간 수정</summary><p class="small muted" style="margin:6px 0 0">건강검진 종료일처럼 정확한 날짜를 확인했다면 여기에 입력하세요. 종료일을 비우면 하루짜리 일정이 됩니다.</p>
      <label for="calS">시작일</label><input type="date" id="calS" value="${ev.start}"><label for="calE">종료일</label><input type="date" id="calE" value="${ev.end || ''}">
      ${ev.ovr ? `<div style="margin-top:8px"><button class="btn ghost mini" data-cal="reset-ov" data-id="${esc(ev.id)}">원래 기간으로</button></div>` : ''}</details>
      <div class="row" style="margin-top:14px"><button class="btn" data-cal="save-tpl" data-id="${esc(ev.id)}">저장</button><button class="btn ghost" data-cal="skip-tpl" data-id="${esc(ev.id)}">${st === 'skip' ? '건너뜀 취소' : '건너뜀으로 표시'}</button><button class="btn ghost" data-act="closesheet2">닫기</button></div>`;
  } else h += `<div class="row" style="margin-top:14px"><button class="btn ghost" data-act="closesheet2">닫기</button></div>`;
  const src = (ev.src || []).filter(s => s.u);
  h += `<p class="small muted cal-src" style="margin:14px 0 0">기준: ${esc(ev.fileTitle)} · ${esc(ev.ver)}${src.length ? ' · ' + src.map(s => `<a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t.replace(/ [—(].*$/, ''))}</a>`).join(' · ') : ''}</p></div>`;
  return h;
}

function sheetEv(ev, date) {
  const e = ev || { id: '', title: '', start: date, end: '', cat: 'life', repeat: 'none', note: '' };
  return `<div class="cal-detail"><h2 style="margin:0 0 4px">${ev ? '일정 수정' : '일정 추가'}</h2>
    <label for="calT">제목</label><input type="text" id="calT" value="${esc(e.title)}" placeholder="예: 소아과 방문, 어린이집 상담" maxlength="60">
    <label for="calS">시작일</label><input type="date" id="calS" value="${esc(e.start)}">
    <label for="calE">종료일 (하루면 비워 두세요)</label><input type="date" id="calE" value="${esc(e.end || '')}">
    <label for="calCat">분류</label>${catSelect(e.cat)}
    <label for="calRep">반복</label><select id="calRep">${[['none', '반복 안 함'], ['weekly', '매주'], ['monthly', '매월'], ['yearly', '매년']].map(([k, n]) => `<option value="${k}" ${(e.repeat || 'none') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <label for="calMe">메모</label><textarea id="calMe" style="min-height:70px">${esc(e.note || '')}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn" data-cal="save-ev" data-id="${esc(e.id)}">저장</button>${ev ? `<button class="btn danger" data-cal="del-ev" data-id="${esc(e.id)}">삭제</button>` : ''}<button class="btn ghost" data-act="closesheet2">닫기</button></div></div>`;
}

function sheetLate() {
  const l = lateItems();
  return `<div class="cal-detail"><h2 style="margin:0 0 4px">지난 일정 한꺼번에 체크</h2>
    <p class="small muted" style="margin:0 0 8px">이미 맞았거나 다녀온 일정만 골라 주세요. 날짜와 병원 기록은 일정을 눌러 따로 적을 수 있어요. 시기를 놓쳤더라도 일정은 그대로 두니, 남은 차수는 소아과와 상의하세요. 접종 기록이 헷갈리면 <a href="https://nip.kdca.go.kr" target="_blank" rel="noopener" style="color:var(--accent)">예방접종도우미</a>에서 확인할 수 있어요.</p>
    <div class="cal-late-list">${l.map(e => `<div class="cb"><input type="checkbox" id="lt-${esc(e.id)}" data-late="${esc(e.id)}"><label for="lt-${esc(e.id)}" style="margin:0;color:var(--ink);font-size:14px">${esc(e.title)} <span class="muted small">${e.end ? md(e.start) + '~' + md(e.end) : md(e.start)}</span></label></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" data-cal="late-save">선택한 일정 완료로 표시</button><button class="btn sec" data-cal="late-all">모두 선택</button><button class="btn ghost" data-act="closesheet2">닫기</button></div></div>`;
}

function openEv(id) {
  const ev = findEv(id); if (!ev) return;
  openSheet(ev.tpl ? sheetTpl(ev) : sheetEv(ev));
}

/* ---------- 이벤트 ---------- */
const val = id => { const e = $('#' + id); return e ? e.value : ''; };
function go(sel) {                    // 선택한 날짜로 이동
  const v = vs(), d = parse(sel); v.sel = sel; v.y = d.getFullYear(); v.m = d.getMonth();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-cal]'); if (!el) return;
  const a = el.dataset.cal, c = ensure(), v = vs(), id = el.dataset.id;
  if (a === 'day') {
    go(el.dataset.d); repaint();
    const box = $('#calDay'); if (box) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } else if (a === 'prev' || a === 'next') {
    const k = a === 'prev' ? -1 : 1;
    if (c.mode === 'm') { const d = new Date(v.y, v.m + k, 1), t = new Date(); v.y = d.getFullYear(); v.m = d.getMonth(); v.sel = (t.getFullYear() === v.y && t.getMonth() === v.m) ? fmt(t) : fmt(d); }
    else go(fmt(addD(parse(v.sel), 7 * k)));
    repaint();
  } else if (a === 'today') { go(today()); SCROLLTODAY = c.mode === 'l'; repaint(); }
  else if (a === 'mode') { c.mode = el.dataset.m; SCROLLTODAY = c.mode === 'l'; save(); repaint(); }
  else if (a === 'filter') { c.filter = el.dataset.f; SCROLLTODAY = true; save(); repaint(); }
  else if (a === 'due-save') {
    const d = val('calDueQuick');
    if (!d) { alert('출산예정일을 골라 주세요.'); return; }
    const gap = Math.abs((parse(d) - parse(S.profile.birth)) / 864e5);
    if (gap > 120 && !confirm('출산예정일이 생일과 4개월 넘게 차이 나요. 이 날짜로 저장할까요?')) return;
    c.settings.due = d; save(); repaint();
  }
  else if (a === 'open') openEv(id);
  else if (a === 'add') openSheet(sheetEv(null, v.sel));
  else if (a === 'late') openSheet(sheetLate());
  else if (a === 'late-all') document.querySelectorAll('[data-late]').forEach(x => { x.checked = true; });
  else if (a === 'late-save') {
    document.querySelectorAll('[data-late]:checked').forEach(x => { c.done[x.dataset.late] = { date: '', place: '', memo: '' }; });
    save(); closeSheet(); repaint();
  } else if (a === 'save-tpl') {
    const ev = findEv(id); if (!ev) return;
    let s = val('calS'), en = val('calE');
    const ap = $('#calAp');                                   // 예약한 날짜를 바꿨다면 그 날짜가 우선
    if (ap && ap.value !== ap.defaultValue) { if (ap.value) { s = ap.value; en = ''; } else { s = ev.orig.start; en = ev.orig.end || ''; } }
    if (!s || (en && en < s)) { alert('시작일과 종료일을 확인해 주세요. 종료일은 시작일보다 빠를 수 없어요.'); return; }
    if ($('#calDone').checked) c.done[id] = { date: val('calAd'), place: val('calPl').trim(), memo: val('calMe').trim() };
    else delete c.done[id];
    if (s === ev.orig.start && (en || null) === ev.orig.end) delete c.ov[id]; else c.ov[id] = { start: s, end: en && en !== s ? en : null };
    save(); closeSheet(); repaint();
  } else if (a === 'skip-tpl') {
    const d = c.done[id];
    if (d && d.skip) delete c.done[id]; else c.done[id] = { skip: true, memo: val('calMe').trim() };
    save(); closeSheet(); repaint();
  } else if (a === 'reset-ov') { delete c.ov[id]; save(); closeSheet(); repaint(); }
  else if (a === 'save-ev') {
    const s = val('calS'), en = val('calE');
    if (!s || (en && en < s)) { alert('시작일과 종료일을 확인해 주세요. 종료일은 시작일보다 빠를 수 없어요.'); return; }
    const rec = { id: id || nid(), title: val('calT').trim() || '일정', start: s, end: en && en !== s ? en : '', cat: val('calCat'), repeat: val('calRep'), note: val('calMe').trim() };
    const i = c.events.findIndex(x => x.id === rec.id);
    if (i >= 0) c.events[i] = rec; else c.events.push(rec);
    go(s); save(); closeSheet(); repaint();
  } else if (a === 'del-ev') {
    if (!confirm('이 일정을 삭제할까요? 반복 일정이면 모든 반복이 함께 삭제돼요.')) return;
    c.events = c.events.filter(x => x.id !== id); save(); closeSheet(); repaint();
  }
});

document.addEventListener('change', e => {
  const t = e.target, c = ensure();
  if (t.dataset.calTick) {
    if (t.checked) c.done[t.dataset.calTick] = { date: '', place: '', memo: '' }; else delete c.done[t.dataset.calTick];
    save(); repaint();
  } else if (t.dataset.calSet) {
    const k = t.dataset.calSet;
    c.settings[k] = k === 'wonder' ? t.checked : k === 'dayBase' ? Number(t.value) : t.value;
    save(); repaint();
  }
});
// 설정·출처 접힘 상태 기억(다시 그려도 닫히지 않게)
document.addEventListener('toggle', e => {
  if (e.target.id === 'calSet') SETOPEN = e.target.open;
  if (e.target.id === 'calSrc') SRCOPEN = e.target.open;
}, true);

// 홈·분석 화면용: 앞으로 N일 안에 시작했거나 시작할 접종·검진 (아직 체크 안 한 것)
function soon(days) {
  const t = today(), end = fmt(addD(parse(t), days));
  return between(t, end).filter(it => it.ev.check && CHECKABLE[it.ev.cat] && stat(it.ev) === 'todo')
    .sort((a, b) => a.s.localeCompare(b.s))
    .map(it => ({
      id: it.ev.id, cat: it.ev.cat, title: it.ev.title,
      when: it.s <= t ? `지금 받을 수 있는 기간이에요${it.e > it.s ? ` (${md(it.e)}까지${it.ev.endEst && !it.ev.ovr ? ', 종료일 예상' : ''})` : ''}` : `${md(it.s)}부터, D-${diff(t, it.s)}`
    }));
}
const lateCount = () => lateItems().length;
window.Cal = { view, load, soon, lateCount, templates, between, stat, openList() { ensure().mode = 'l'; SCROLLTODAY = false; save(); }, _reset() { CACHE = { key: '', list: [] }; } };
})();
