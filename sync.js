/* 가족 실시간 동기화
 *
 * 폰끼리 같은 기록을 보도록 맞춰 주는 모듈이에요. (서버: Supabase, 구조는 supabase/sync.sql 참고)
 *  - 가족 코드(125비트 난수) 하나로 '방 번호'와 '암호 키'를 폰 안에서 만들어요. 코드는 서버로 보내지 않아요.
 *  - 기록·일정 체크는 폰에서 AES-GCM으로 암호화한 뒤 올려요. 서버에는 암호문만 저장돼요.
 *  - 항목(기록 1건, 접종 체크 1개 등)별로 '마지막에 고친 쪽이 이겨요'. 삭제도 표시로 남겨 다른 폰에 전달해요.
 *  - 앱을 켜 두면 8초마다, 폰을 다시 열면 즉시, 내용을 고치면 1~2초 뒤에 맞춰요.
 *  - 동기화 상태(가족 코드 등)는 백업 파일에 들어가지 않도록 별도 저장소에 둬요.
 */
(function () {
'use strict';

// 서버 주소와 공개 키(앱용 공개 키라 코드에 있어도 안전해요. 표는 잠겨 있고 함수 두 개로만 접근해요)
const CFG = { url: 'https://franjysqkzrcdejbljlr.supabase.co', key: 'sb_publishable_EdpPfrQa2YwiRh6NK7y1zQ_3hZwl7AV' };

const META_KEY = 'seungwoo-sync-v1';
const POLL_MS = 8000, BATCH = 300, PULL_LIMIT = 500, OVERLAP = 200;
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';        // 헷갈리는 글자(I, L, O, U) 뺀 32글자
const te = new TextEncoder(), td = new TextDecoder();

let M = loadMeta();                                       // { code, init, rev, ents:{키:{t,h,d,x}}, last, err }
let FID = '', CKEY = null;
let gen = 0;                                              // 동기화를 켜거나 끌 때마다 올라가요(끄기 직전에 시작한 통신 결과를 버리려고)
let running = false, again = false, timer = null, poller = null, applying = false, pendingRender = false;
let state = M.code ? 'idle' : 'off';                      // off | idle | busy | ok | err | offline
let pendingJoin = '';

/* ---------- 저장 ---------- */
function loadMeta() {
  try { const j = JSON.parse(localStorage.getItem(META_KEY) || 'null'); if (j && j.code) { j.ents = j.ents || {}; return j; } } catch (_) {}
  return { ents: {} };
}
const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(M)); } catch (_) {} };
function persist() { applying = true; try { save(); } finally { applying = false; } }   // 받은 내용 저장(다시 올리지 않도록)

/* ---------- 암호 ---------- */
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
const hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function derive(code) {
  FID = hex(await sha('fid|' + code));
  CKEY = await crypto.subtle.importKey('raw', await sha('key|' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(str) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, CKEY, te.encode(str)));
  const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12);
  return b64(o);
}
async function unseal(s) {
  const u = unb64(s);
  return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, CKEY, u.subarray(12)));
}
function newCode() { let s = ''; for (const x of crypto.getRandomValues(new Uint8Array(25))) s += ALPHA[x & 31]; return s; }
const pretty = c => c.match(/.{1,5}/g).join('-');
function normCode(s) {
  s = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === 25 && [...s].every(ch => ALPHA.indexOf(ch) >= 0) ? s : '';
}
function h53(str) {                                       // 내용이 바뀌었는지 비교용 짧은 지문
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/* ---------- 서버 호출 ---------- */
async function rpc(fn, args) {
  const g = gen;
  const headers = { 'Content-Type': 'application/json', apikey: CFG.key };
  if (/^eyJ/.test(CFG.key)) headers.Authorization = 'Bearer ' + CFG.key;
  const r = await fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers, body: JSON.stringify(args) });
  if (g !== gen) throw new Error('stopped');                // 응답을 기다리는 사이에 동기화를 껐으면 결과를 쓰지 않아요
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message || ''; } catch (_) {}
    throw new Error(m || ('서버 응답 ' + r.status));
  }
  const j = await r.json();
  if (g !== gen) throw new Error('stopped');
  return j;
}

/* ---------- 앱 데이터 <-> 항목 ---------- */
// 동기화하는 것: 아기 정보, 기록, 발달 체크, 달력 설정·내 일정·접종/검진 완료·날짜 수정
// 동기화하지 않는 것: 화면 상태(탭, 월/주/목록, 필터), 화면 색, 예전 접종표(S.vax)
function localEntries() {
  const o = {}, c = S.cal || {};
  if (S.profile && S.profile.birth) o.p = JSON.stringify(S.profile);
  for (const r of S.records) if (r && r.id) o['r:' + r.id] = JSON.stringify(r);
  for (const k in S.ms) if (S.ms[k]) o['m:' + k] = '1';
  if (c.settings) o.cs = JSON.stringify(c.settings);
  for (const e of c.events || []) if (e && e.id) o['ce:' + e.id] = JSON.stringify(e);
  for (const k in c.done || {}) o['cd:' + k] = JSON.stringify(c.done[k]);
  for (const k in c.ov || {}) o['co:' + k] = JSON.stringify(c.ov[k]);
  return o;
}
function calObj() { if (!S.cal || typeof S.cal !== 'object') S.cal = {}; for (const k of ['events']) if (!Array.isArray(S.cal[k])) S.cal[k] = []; for (const k of ['done', 'ov', 'settings']) if (!S.cal[k] || typeof S.cal[k] !== 'object') S.cal[k] = {}; return S.cal; }

// 받은 항목 한 개를 앱 데이터에 반영 (기록은 모았다가 한 번에)
function applyOne(k, val, recChg) {
  if (k === 'p') { if (val != null) S.profile = Object.assign({ name: '', birth: '', gender: 'M' }, JSON.parse(val)); return; }
  const i = k.indexOf(':'), pre = i < 0 ? k : k.slice(0, i), id = i < 0 ? '' : k.slice(i + 1);
  if (pre === 'r') { recChg.set(id, val == null ? null : JSON.parse(val)); return; }
  if (pre === 'm') { if (val == null) delete S.ms[id]; else S.ms[id] = true; return; }
  if (k === 'cs') { if (val != null) calObj().settings = Object.assign({}, S.cal.settings, JSON.parse(val)); return; }
  const c = calObj();
  if (pre === 'ce') { const j = c.events.findIndex(e => e.id === id); if (val == null) { if (j >= 0) c.events.splice(j, 1); } else if (j >= 0) c.events[j] = JSON.parse(val); else c.events.push(JSON.parse(val)); return; }
  if (pre === 'cd') { if (val == null) delete c.done[id]; else c.done[id] = JSON.parse(val); return; }
  if (pre === 'co') { if (val == null) delete c.ov[id]; else c.ov[id] = JSON.parse(val); }
}

// 같은 내용의 기록이 서로 다른 id로 두 번 들어온 경우(두 폰이 같은 파일을 따로 가져온 때) 하나만 남겨요.
// 항상 id가 가장 작은 쪽을 남기므로 두 폰이 같은 결론에 도달해요.
function dedupeLocal() {
  const seen = new Map(), drop = new Set();
  for (const r of S.records) {
    if (!r || r.t === 'growth') continue;
    const key = [r.t, r.ts, r.end || '', r.sub || '', r.ml || '', r.name || '', r.min || ''].join('|'), o = seen.get(key);
    if (!o) { seen.set(key, r); continue; }
    if (String(r.id) < String(o.id)) { drop.add(o.id); seen.set(key, r); } else drop.add(r.id);
  }
  if (!drop.size) return false;
  S.records = S.records.filter(r => !drop.has(r.id));
  persist();
  return true;
}

// 이 폰에서 바뀐 것을 찾아 '고친 시각'을 붙여요(삭제는 삭제 표시로)
function diff() {
  const cur = localEntries(), now = Date.now();
  for (const k in cur) { const h = h53(cur[k]), m = M.ents[k]; if (!m || m.x || m.h !== h) M.ents[k] = { t: now, h, d: 1 }; }
  for (const k in M.ents) if (!(k in cur) && !M.ents[k].x) M.ents[k] = { t: now, h: 0, d: 1, x: 1 };
}

async function applyRows(rows) {
  const cur = localEntries(), recChg = new Map(), got = [];
  let changed = false;
  for (const e of rows) {
    const m = M.ents[e.k];
    if (m && m.t > e.t) continue;                          // 이 폰의 수정이 더 최신이면 유지
    let val = null;
    if (e.v != null) { try { val = await unseal(e.v); } catch (_) { continue; } }
    got.push({ k: e.k, t: e.t, del: val == null });
    if (val === (cur[e.k] == null ? null : cur[e.k])) continue;   // 이미 같은 내용
    try { applyOne(e.k, val, recChg); changed = true; } catch (_) { got.pop(); }
  }
  if (recChg.size) {
    S.records = S.records.filter(r => !recChg.has(r.id)).concat([...recChg.values()].filter(Boolean));
  }
  if (changed) persist();
  const after = localEntries();
  for (const g of got) M.ents[g.k] = g.del ? { t: g.t, h: 0, x: 1 } : { t: g.t, h: after[g.k] != null ? h53(after[g.k]) : 0 };
  return changed;
}

async function pull(since) {
  let cursor = since, changed = false, top = M.rev || 0;
  for (;;) {
    const rows = await rpc('baby_sync_pull', { p_fid: FID, p_since: cursor, p_limit: PULL_LIMIT });
    if (!rows.length) break;
    if (await applyRows(rows)) changed = true;
    for (const r of rows) { if (r.rev > cursor) cursor = r.rev; if (r.rev > top) top = r.rev; }
    if (rows.length < PULL_LIMIT) break;
  }
  M.rev = top;
  return changed;
}

async function push() {
  const ks = Object.keys(M.ents).filter(k => M.ents[k].d);
  if (!ks.length) return;
  const cur = localEntries();
  for (let i = 0; i < ks.length; i += BATCH) {
    const items = [], sent = [];
    for (const k of ks.slice(i, i + BATCH)) {
      const m = M.ents[k];
      if (!m.x && cur[k] == null) continue;                // 그 사이 지워짐: 다음 번에 삭제로 처리
      items.push({ k, t: m.t, v: m.x ? null : await seal(cur[k]) }); sent.push([k, m.t]);
    }
    if (!items.length) continue;
    await rpc('baby_sync_push', { p_fid: FID, p_items: items });
    for (const [k, t] of sent) if (M.ents[k] && M.ents[k].t === t) delete M.ents[k].d;
    saveMeta();
  }
}

/* ---------- 실행 ---------- */
function setState(s) { state = s; paint(); }
async function run(full) {
  if (!M.code || !CFG.url) return;
  if (running) { again = true; return; }
  const g = gen;
  running = true; if (full || !M.last) setState('busy');
  try {
    if (!CKEY) await derive(M.code);
    let chg = false;
    if (!M.init) { chg = await pull(0); M.init = 1; dedupeLocal(); diff(); }          // 처음에는 서버 내용을 먼저 받아 합쳐요
    else { dedupeLocal(); diff(); chg = await pull(full ? Math.max(0, (M.rev || 0) - OVERLAP) : (M.rev || 0)); dedupeLocal(); diff(); }
    await push();
    if (g !== gen) return;
    M.last = Date.now(); M.err = ''; saveMeta(); setState('ok');
    if (chg) rerender();
  } catch (e) {
    if (g !== gen) return;
    M.err = String(e && e.message || e); saveMeta();
    setState(navigator.onLine === false ? 'offline' : 'err');
  } finally {
    running = false;
    if (again) { again = false; schedule(400); }
  }
}
function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => run(false), ms); }
function touch() { if (applying || !M.code) return; schedule(1200); }

function rerender() {
  const a = document.activeElement;
  if (document.querySelector('#modal .sheet') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { pendingRender = true; return; }
  pendingRender = false;
  render(true);
}
function startPolling() {
  clearInterval(poller);
  poller = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (pendingRender) rerender();
    if (navigator.onLine !== false) run(false); else setState('offline');
  }, POLL_MS);
}
function stopPolling() { clearInterval(poller); clearTimeout(timer); poller = timer = null; }

/* ---------- 상태 표시 ---------- */
const ago = ms => { const s = Math.round((Date.now() - ms) / 1000); return s < 10 ? '방금' : s < 60 ? s + '초 전' : s < 3600 ? Math.floor(s / 60) + '분 전' : Math.floor(s / 3600) + '시간 전'; };
function statusText() {
  if (!M.code) return '';
  if (state === 'busy') return '맞추는 중…';
  if (state === 'offline') return '오프라인이에요. 인터넷에 연결되면 자동으로 맞춰요.';
  if (state === 'err') return '연결에 문제가 있어요. 잠시 뒤 다시 시도해요.' + (M.err ? ' (' + M.err + ')' : '');
  return M.last ? '가족 폰과 연결됨 · ' + ago(M.last) + ' 동기화' : '연결 준비 중…';
}
function paint() {
  const s = document.getElementById('syncStatus'); if (s) s.textContent = statusText();
  const d = document.getElementById('syncDot'); if (d) d.className = 'syncdot ' + state;
}
function dot() {
  if (!M.code) return '';
  return `<span id="syncDot" class="syncdot ${state}" role="img" aria-label="가족 동기화 켜짐"></span>`;
}

/* ---------- 화면 ---------- */
const link = () => location.href.split('#')[0].replace(/index\.html$/, '') + '#join=' + M.code;
function card() {
  if (!CFG.url) return `<div class="card"><h2>가족 동기화</h2><p class="muted small" style="margin:0">동기화 서버가 아직 연결되지 않았어요.</p></div>`;
  if (!M.code) return `<div class="card"><h2>가족 동기화</h2>
    <p class="small" style="margin-top:0">가족 폰끼리 같은 기록과 접종 체크를 보게 연결해요. 한쪽에서 고치면 몇 초 안에 다른 폰에도 나타나요.</p>
    <div class="row"><button class="btn" data-act="synccreate">새 가족 방 만들기</button><button class="btn ghost" data-act="syncjoin">초대 코드로 참여</button></div>
    <p class="small muted" style="margin:10px 0 0">기록은 폰에서 암호화한 뒤 올라가서 서버에는 읽을 수 없는 암호문만 저장돼요.</p></div>`;
  return `<div class="card"><h2>가족 동기화</h2>
    <p class="small" style="margin-top:0" id="syncStatus" aria-live="polite">${esc(statusText())}</p>
    <div class="row"><button class="btn" data-act="syncinvite">가족 초대하기</button><button class="btn sec" data-act="syncnow">지금 동기화</button><button class="btn ghost" data-act="syncleave">동기화 끄기</button></div>
    <p class="small muted" style="margin:10px 0 0">초대 링크나 코드를 아는 사람은 누구나 같은 기록을 볼 수 있어요. 가족에게만 보내세요. 동기화를 꺼도 이 폰의 기록과 서버의 기록은 그대로 남아요.</p></div>`;
}
function inviteSheet() {
  openSheet(`<h2>가족 초대하기</h2>
    <p class="small muted" style="margin-top:0">아래 링크를 가족에게 보내고, 가족 폰에서 열면 바로 참여할 수 있어요. 링크를 열 수 없으면 앱의 '초대 코드로 참여'에 코드를 입력해도 돼요.</p>
    <label>초대 코드</label><div class="synccode" id="syncCodeBox">${esc(pretty(M.code).split('-').slice(0, 3).join('-'))}<br>${esc(pretty(M.code).split('-').slice(3).join('-'))}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-act="syncshare">링크 보내기</button><button class="btn sec" data-act="synccopy" data-v="link">링크 복사</button><button class="btn sec" data-act="synccopy" data-v="code">코드 복사</button></div>
    <p class="small muted" style="margin:12px 0 0">이 링크와 코드는 가족 방의 열쇠예요. 공개된 곳(단체방, SNS)에는 올리지 마세요.</p>
    <div class="row" style="margin-top:14px"><button class="btn ghost" data-act="closesheet2">닫기</button></div>`);
}
function joinSheet(code) {
  openSheet(`<h2>가족 방에 참여할까요?</h2>
    <p class="small" style="margin-top:0">이 폰의 아기 정보·기록·접종 체크가 가족 방의 내용과 합쳐져요. 아기 정보와 달력 설정은 가족 방의 것으로 바뀌고, 기록은 서로 더해져요.</p>
    <div id="syncJoinMsg" class="small" aria-live="polite" style="min-height:1.4em"></div>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="syncdojoin" data-code="${esc(code)}">참여하기</button><button class="btn ghost" data-act="closesheet2">취소</button></div>`);
}
function joinInputSheet() {
  openSheet(`<h2>초대 코드로 참여</h2>
    <p class="small muted" style="margin-top:0">가족이 보낸 초대 코드(5글자씩 5덩어리)를 입력하세요.</p>
    <label for="syncCodeIn">초대 코드</label><input type="text" id="syncCodeIn" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX">
    <div id="syncJoinMsg" class="small" aria-live="polite" style="min-height:1.4em;margin-top:6px"></div>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="syncdojoin">참여하기</button><button class="btn ghost" data-act="closesheet2">취소</button></div>`);
  const i = document.getElementById('syncCodeIn'); if (i) i.focus();
}

/* ---------- 시작·참여·끄기 ---------- */
async function enable(code, isNew) {
  stopPolling(); gen++;
  M = { code, init: 0, rev: 0, ents: {}, last: 0, err: '' };
  CKEY = null; saveMeta(); setState('idle');
  await derive(code);
  startPolling();
  await run(false);
  if (state === 'err' && isNew) throw new Error(M.err);
}
async function checkExists(code) {
  await derive(code);
  const rows = await rpc('baby_sync_pull', { p_fid: FID, p_since: 0, p_limit: 1 });
  return rows.length > 0;
}
function leave() {
  stopPolling(); gen++; try { localStorage.removeItem(META_KEY); } catch (_) {}
  M = { ents: {} }; CKEY = null; FID = ''; state = 'off';
}

async function act(a, el) {
  const msg = t => { const x = document.getElementById('syncJoinMsg'); if (x) x.textContent = t; };
  if (a === 'synccreate') {
    openSheet(`<h2>새 가족 방 만들기</h2><p class="small" style="margin-top:0">이 폰의 기록을 암호화해서 올리고, 가족을 초대할 링크를 만들어요. 올라가는 내용은 아기 정보, 베이비타임 기록, 몸무게·키, 발달 체크, 접종·검진 체크와 일정이에요.</p>
      <div class="row"><button class="btn" data-act="syncdocreate">만들기</button><button class="btn ghost" data-act="closesheet2">취소</button></div>`);
  } else if (a === 'syncdocreate') {
    el.disabled = true; el.textContent = '만드는 중…';
    try { await enable(newCode(), true); closeSheet(); render(true); inviteSheet(); }
    catch (e) { leave(); closeSheet(); render(true); toast('만들지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'); }
  } else if (a === 'syncjoin') joinInputSheet();
  else if (a === 'syncdojoin') {
    const code = normCode(el.dataset.code || (document.getElementById('syncCodeIn') || {}).value);
    if (!code) { msg('코드가 올바르지 않아요. 5글자씩 5덩어리, 모두 25글자예요.'); return; }
    el.disabled = true; msg('가족 방을 찾는 중…');
    try {
      if (!(await checkExists(code))) { el.disabled = false; msg('이 코드의 가족 방을 찾지 못했어요. 코드를 다시 확인해 주세요.'); return; }
      msg('기록을 받아 오는 중…');
      await enable(code, false);
      if (state === 'err') throw new Error(M.err);
      closeSheet(); render(); toast('가족 방에 참여했어요');
    } catch (e) { el.disabled = false; msg('연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'); if (M.code && state === 'err') leave(); }
  } else if (a === 'syncinvite') inviteSheet();
  else if (a === 'synccopy' || a === 'syncshare') {
    const text = el.dataset.v === 'code' ? pretty(M.code) : link();
    try {
      if (a === 'syncshare' && navigator.share) { await navigator.share({ title: '가족 동기화 초대', text: '아기 기록을 같이 봐요. 링크를 열어 참여해 주세요.', url: link() }); return; }
      await navigator.clipboard.writeText(a === 'syncshare' ? link() : text); toast('복사했어요');
    } catch (e) { if (!e || e.name !== 'AbortError') toast('복사하지 못했어요. 화면의 코드를 직접 적어 주세요.'); }
  } else if (a === 'syncnow') { toast('맞추는 중이에요'); await run(true); paint(); }
  else if (a === 'syncleave') {
    if (!el.dataset.ok) { el.dataset.ok = 1; el.textContent = '정말 끌까요? 한 번 더'; return; }
    leave(); render(true); toast('동기화를 껐어요');
  }
}

// 초대 링크(#join=코드)로 열었을 때
function offerJoin() {
  if (!pendingJoin || !CFG.url) return;
  const code = pendingJoin; pendingJoin = '';
  if (M.code === code) { toast('이미 이 가족 방에 연결돼 있어요'); return; }
  if (M.code) { openSheet(`<h2>다른 가족 방이에요</h2><p class="small">이 폰은 이미 다른 가족 방에 연결돼 있어요. 설정에서 동기화를 끈 뒤 다시 링크를 열어 주세요.</p><div class="row"><button class="btn ghost" data-act="closesheet2">닫기</button></div>`); return; }
  joinSheet(code);
}
function readJoinLink() {
  const m = /^#join=([0-9A-Za-z-]+)/.exec(location.hash || '');
  if (!m) return;
  pendingJoin = normCode(m[1]);
  try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}   // 주소창에서 코드 지우기
}

function init() {
  if (!M.code || !CFG.url) return;
  startPolling(); run(true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(true); });
  window.addEventListener('online', () => run(false));
  window.addEventListener('offline', () => setState('offline'));
}

readJoinLink();
window.Sync = {
  available: () => !!(CFG.url && CFG.key), on: () => !!M.code, touch, run, act, card, dot, offerJoin, leave,
  init, config: CFG, _state: () => ({ state, M, FID })
};
document.addEventListener('DOMContentLoaded', init);
})();
