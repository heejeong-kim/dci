/* 창업 지원사업 레이더 — 화면 동작 (HTML/CSS/JS만 사용, 설치 불필요)
   저장 단계: 화면 → 로컬 스토리지 → 구글 시트(기업 메모) → Supabase 데이터베이스(평가표) → API(K-Startup) */
(function () {
  'use strict';
  const D = window.RADAR_DATA;
  const CFG = window.RADAR_CONFIG || {};
  let P = D.programs.slice(); // API 연동 시 실제 공고로 바뀔 수 있음
  const C = D.startups, HOL = new Set(D.holidays.map(h => h.date));
  const KEY = 'radar:v1', MEMO_KEY = 'radar:memos:v1';
  const DIMS = [
    { k: 'region', label: '지역', get: p => p.region },
    { k: 'field', label: '지원 분야', get: p => p.field },
    { k: 'stage', label: '창업 단계', get: p => p.stages || p.stage }, // API 공고는 여러 단계(배열)
    { k: 'target', label: '신청 대상', get: p => p.targets || p.target }, // API 공고는 여러 대상(배열)
    { k: 'org', label: '주관기관', get: p => p.org, scroll: true },
    { k: 'status', label: '접수 상태', get: p => status(p) }
  ];
  const RANGES = [['all', '전체 기간', null], ['week', '이번 주(7일 안)', 7], ['2w', '2주 안', 14], ['month', '한 달 안', 30], ['custom', '직접 날짜 고르기', null]];
  const DOCS = ['신청서', '사업계획서', '사업자등록증', '재무제표', '개인정보 동의서'];
  const CRIT = [['biz', '사업성', 30], ['tech', '기술성', 30], ['grow', '성장 가능성', 20], ['team', '팀 역량', 20]];
  const STAGES = ['신청서류 확인', '적정성 검토', '서류평가', '발표평가', '최종 선정'];
  // 카드 사진 자리: 분야별 색·이모지
  const LOOK = {
    '사업화': ['💡', '#FFE0E6', '#FFB3C1'], '기술개발': ['🔬', '#DDEBFF', '#A8CBFF'], '멘토링·컨설팅': ['🤝', '#FFF0CC', '#FFD98A'],
    '글로벌': ['🌏', '#D9F5EC', '#9EE3CB'], '시설·공간': ['🏢', '#EADFFF', '#CDB6FF'], '인력': ['👥', '#FFE6D5', '#FFC09A'], '행사·네트워크': ['🎤', '#E3F2FD', '#B5DCF8']
  };
  const look = f => LOOK[f] || ['📌', '#EEE', '#DDD'];

  // ---------- 저장소(로컬 스토리지) ----------
  const defaults = () => ({
    keywords: [], kwOn: true, scraps: {}, scrapDate: {}, q: '', filters: {}, range: 'all', from: '', to: '', scrapOnly: false,
    hideClosed: false, sort: 'recent', summary: 'all', compare: [], history: [], sel: {}, msg: {}, notified: {}, manual: {}, taskDone: {}, apps: {}, view: 'radar', detail: null, tab: 'prog', ap: null
  });
  let S = defaults(), M = {}; // S: 나만 쓰는 설정 / M: 팀이 같이 볼 기업 메모(따로 저장)
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 저장소를 못 쓰면 메모리에서만 동작 */ }
  try { M = JSON.parse(localStorage.getItem(MEMO_KEY) || '{}'); } catch (e) { M = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 무시 */ } };
  const saveMemos = () => { try { localStorage.setItem(MEMO_KEY, JSON.stringify(M)); } catch (e) { /* 무시 */ } };
  let showFilter = false, liveNote = null, draftText = '';

  // ---------- 연결(구글 시트 · Supabase) ----------
  // Supabase는 CDN 라이브러리 없이 REST(fetch)로 직접 호출함 → 라이브러리가 못 불러와져도 저장됨
  const sb = (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY) ? { url: CFG.SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/evaluations', key: CFG.SUPABASE_ANON_KEY } : null;
  async function sbReq(method, query, body, prefer) { // 실패하면 Supabase가 준 메시지로 에러를 던짐
    const headers = { apikey: sb.key, 'Content-Type': 'application/json' };
    if (!sb.key.startsWith('sb_')) headers.Authorization = 'Bearer ' + sb.key; // 예전 anon(JWT) 키일 때만
    if (prefer) headers.Prefer = prefer;
    const r = await fetch(sb.url + query, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { let m = r.status + ''; try { const j = await r.json(); m = j.message || j.msg || m; } catch (e) { /* 무시 */ } throw new Error(m); }
  }
  const sheetUrl = () => CFG.SHEET_DEPLOY_ID ? `https://script.google.com/macros/s/${CFG.SHEET_DEPLOY_ID}/exec` : '';
  function syncPill() {
    const el = document.getElementById('syncpill'); if (!el) return;
    const parts = ['브라우저']; if (sheetUrl()) parts.push('구글 시트'); if (sb) parts.push('Supabase');
    el.textContent = parts.join(' · ') + ' 저장';
  }
  async function pushMemo(c, text) { // 기업 메모 → 구글 시트 (같은 기업명 줄은 고침)
    if (!sheetUrl()) return { ok: true, local: true, msg: '이 브라우저에 저장했어요 (시트는 아직 연결 전)' };
    try {
      const r = await fetch(sheetUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ company: c.name, field: c.field, memo: text }) });
      const j = await r.json();
      return j.ok ? { ok: true, msg: j.updated ? '시트의 기존 줄을 고쳤어요' : '시트에 새 줄로 저장했어요' } : { ok: false, msg: '시트 저장 실패: ' + (j.error || '알 수 없는 오류') };
    } catch (e) { return { ok: false, msg: '시트 저장 실패: 주소(배포 ID)나 인터넷 연결을 확인해 주세요' }; }
  }
  async function pushEvals(pid, cid, forms, removed) { // 평가표 → Supabase (upsert / delete)
    if (!sb) return { ok: true, local: true, msg: '이 브라우저에 저장했어요 (Supabase는 아직 연결 전: js/config.js 값 확인)' };
    try {
      if (forms.length) {
        const p = byId(pid) || {}, c = cById(cid) || {}; // company_name은 DB에서 필수 칸
        const rows = forms.map(f => ({ program_id: pid, company_id: cid, company_name: c.name || cid, title: p.name || null, org: p.org || null, eval_date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }), evaluator: f.evaluator, evaluator_sign: f.sign || '', scores: f.scores, total: formTotal(f), updated_at: new Date().toISOString() }));
        await sbReq('POST', '?on_conflict=program_id,company_id,evaluator', rows, 'resolution=merge-duplicates,return=minimal');
      }
      for (const name of removed) {
        const q = `?program_id=eq.${encodeURIComponent(pid)}&company_id=eq.${encodeURIComponent(cid)}&evaluator=eq.${encodeURIComponent(name)}`;
        await sbReq('DELETE', q, null, 'return=minimal');
      }
      return { ok: true, msg: 'Supabase에 저장했어요' };
    } catch (e) { return { ok: false, msg: 'Supabase 저장 실패: ' + (e.message || '연결을 확인해 주세요') }; }
  }

  // ---------- 날짜 유틸(한국 날짜 기준) ----------
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const dn = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
  const fromDn = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const dday = p => dn(p.end) - dn(today());
  const ddayLabel = p => { const d = dday(p); return d < 0 ? '마감' : d === 0 ? 'D-day' : 'D-' + d; };
  const status = p => { const t = today(); return t < p.start ? '접수 예정' : t > p.end ? '마감' : '접수 중'; };
  const isBiz = n => { const w = new Date(n * 864e5).getUTCDay(); return w !== 0 && w !== 6 && !HOL.has(fromDn(n)); };
  function prepDeadline(p, k = 3) { // 접수 마감일에서 k영업일 전 (주말·공휴일 제외)
    let n = dn(p.end);
    while (k > 0) { n--; if (isBiz(n)) k--; }
    return fromDn(n);
  }
  const weekRange = () => { const n = dn(today()), w = (new Date(n * 864e5).getUTCDay() + 6) % 7; return [fromDn(n - w), fromDn(n - w + 6)]; };
  const inWeek = d => { const [a, b] = weekRange(); return d >= a && d <= b; };
  const md = s => s.slice(5).replace('-', '/');

  // ---------- 작은 도우미 ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const app = $('#app');
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) { /* 무시 */ } ta.remove();
    }
    toast('복사했어요');
  }
  const byId = id => P.find(p => p.id === id);
  const cById = id => C.find(c => c.id === id);
  const now = () => new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });

  // ---------- 매칭 ----------
  function matches(p) { // 지역(전국 공고는 모두)·창업 단계가 같고 관심 키워드가 1개 이상 겹치는 기업 + 담당자가 직접 추가한 기업
    const text = [p.name, p.field, p.desc, p.search || '', ...p.keywords].join(' ').toLowerCase(); // 실제 공고는 키워드 칸이 없어 본문에서 찾음
    const manual = (S.manual && S.manual[p.id]) || [];
    const auto = C.map(c => {
      const common = c.keywords.filter(k => p.keywords.includes(k) || text.includes(k.toLowerCase()));
      const okRegion = p.region === '전국' || p.region === c.region;
      return okRegion && (p.stages || [p.stage]).includes(c.stage) && common.length ? { c, common } : null;
    }).filter(Boolean);
    const extra = manual.filter(id => !auto.some(m => m.c.id === id)).map(cById).filter(Boolean).map(c => ({ c, common: [], manual: true }));
    return [...auto, ...extra];
  }
  const nKey = (pid, cid) => pid + '|' + cid;
  const isDone = (pid, cid) => !!S.notified[nKey(pid, cid)];
  const hasNotified = pid => Object.keys(S.notified).some(k => k.startsWith(pid + '|'));
  const doneThisWeek = () => Object.entries(S.notified).filter(([k, v]) => inWeek(v.date) && byId(k.split('|')[0]));

  // ---------- 목록 필터링 ----------
  function inRange(p, r) {
    const d = dday(p);
    if (r === 'all') return true;
    if (r === 'custom') return (!S.from || p.end >= S.from) && (!S.to || p.end <= S.to);
    return d >= 0 && d <= RANGES.find(x => x[0] === r)[2];
  }
  function visible() {
    const q = S.q.trim().toLowerCase(), kws = S.kwOn ? S.keywords : [];
    const list = P.filter(p => {
      if (S.summary !== 'all' && status(p) !== S.summary) return false;
      for (const d of DIMS) { const sel = S.filters[d.k] || []; if (sel.length && ![].concat(d.get(p)).some(v => sel.includes(v))) return false; }
      if (!inRange(p, S.range)) return false;
      if (S.scrapOnly && !S.scraps[p.id]) return false;
      if (S.hideClosed && status(p) === '마감') return false;
      const hay = (p.name + ' ' + p.keywords.join(' ') + ' ' + p.desc).toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (kws.length && !kws.some(k => hay.includes(k.toLowerCase()))) return false;
      return true;
    });
    const closedLast = (a, b) => (dday(a) < 0) - (dday(b) < 0);
    if (S.sort === 'recent') list.sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
    if (S.sort === 'deadline') list.sort((a, b) => closedLast(a, b) || dday(a) - dday(b));
    if (S.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    return list;
  }

  // ---------- 화면: 레이더 ----------
  function cardHtml(p) {
    const d = dday(p), st = status(p), [emo, c1, c2] = look(p.field);
    const cls = st === '마감' ? 'gray' : d <= 3 ? 'red' : d <= 7 ? 'soon' : 'dark';
    const sc = !!S.scraps[p.id], cp = S.compare.includes(p.id), mc = matches(p).length; // 매칭 입주기업 수 (우측 하단 뱃지)
    return `<article class="card ${sc ? 'scrapped' : ''}" tabindex="0" data-open="${p.id}">
      <div class="photo" style="background:linear-gradient(135deg,${c1},${c2})"><span aria-hidden="true">${emo}</span>
        <div class="tl"><span class="pill ${cls}">${ddayLabel(p)}</span>${hasNotified(p.id) ? '<span class="pill ok">안내함</span>' : ''}</div>
        <div class="tr"><button class="icon cmp ${cp ? 'on' : ''}" data-cmp="${p.id}" title="비교 담기" aria-label="비교 담기" aria-pressed="${cp}">${cp ? '✓' : '＋'}</button>
          <button class="icon ${sc ? 'on' : ''}" data-scrap="${p.id}" title="스크랩" aria-label="스크랩" aria-pressed="${sc}">${sc ? '♥' : '♡'}</button></div>
        <div class="bl"><span class="pill">${esc(st)}</span></div>
        <div class="br"><span class="pill ${mc ? 'match' : 'gray'}" title="매칭 입주기업 ${mc}곳">🏢 매칭 ${mc}</span></div></div>
      <div class="t">${esc(p.name)}</div>
      <div class="m">${esc(p.org)} · ${esc(p.region)} · ${esc(p.stage)}</div>
      <div class="m">${esc(p.field)} · 대상 ${esc(p.target)}</div>
      <div class="m"><span class="strong">접수 ${md(p.start)} ~ ${md(p.end)}</span></div>
      <div class="m">준비 마감 <b>${md(prepDeadline(p))}</b> <small>(3영업일 전)</small></div>
    </article>`;
  }
  function chipsHtml() {
    const c = [];
    if (S.q) c.push(['q', '', '검색: ' + S.q]);
    DIMS.forEach(d => (S.filters[d.k] || []).forEach(v => c.push(['f', d.k + '\u0001' + v, d.label + ': ' + v])));
    if (S.range !== 'all') c.push(['range', '', '마감: ' + (S.range === 'custom' ? `${S.from || '…'} ~ ${S.to || '…'}` : RANGES.find(r => r[0] === S.range)[1])]);
    if (S.scrapOnly) c.push(['scrapOnly', '', '스크랩만']);
    if (S.hideClosed) c.push(['hideClosed', '', '마감 숨김']);
    return c.map(([t, v, l]) => `<span class="chip">${esc(l)}<button data-chip="${t}" data-v="${esc(v)}" aria-label="조건 지우기">×</button></span>`).join('');
  }
  function filterHtml() {
    const boxes = DIMS.map(d => {
      const vals = [...new Set(P.flatMap(p => [].concat(d.get(p))))].sort((a, b) => a.localeCompare(b, 'ko'));
      const sel = S.filters[d.k] || [];
      return `<fieldset class="${d.scroll ? 'scroll' : ''}"><legend>${d.label}</legend>${vals.map(v => `<label><input type="checkbox" data-f="${d.k}" value="${esc(v)}" ${sel.includes(v) ? 'checked' : ''}>${esc(v)} <span class="cnt">(${P.filter(p => [].concat(d.get(p)).includes(v)).length})</span></label>`).join('')}</fieldset>`;
    }).join('');
    const opts = RANGES.map(([k, l]) => `<option value="${k}" ${S.range === k ? 'selected' : ''}>${l}${k !== 'custom' ? ` (${P.filter(p => inRange(p, k)).length})` : ''}</option>`).join('');
    return `<div class="filters"><div class="fgrid">${boxes}</div>
      <div class="row" style="margin-top:16px"><label>마감 기간 <select id="range">${opts}</select></label>
      ${S.range === 'custom' ? `<input type="date" id="from" value="${S.from}"> ~ <input type="date" id="to" value="${S.to}">` : ''}</div>
      <div class="row sp" style="margin-top:16px;border-top:1px solid var(--line);padding-top:16px">
        <label><input type="checkbox" id="scrapOnly" ${S.scrapOnly ? 'checked' : ''}> 스크랩한 공고만 보기 (${Object.keys(S.scraps).length})</label>
        <button class="btn sm" id="resetF">초기화</button></div></div>`;
  }
  function viewRadar() {
    const list = visible();
    const cnt = k => P.filter(p => k === 'all' || status(p) === k).length;
    const sums = [['all', '전체 공고'], ['접수 중', '접수 중'], ['접수 예정', '접수 예정'], ['마감', '마감']];
    const fields = [...new Set(P.map(p => p.field))];
    const curField = (S.filters.field || [])[0];
    app.innerHTML = `
      ${liveNote ? `<div class="banner ${liveNote.ok ? 'ok' : 'warn'}">${esc(liveNote.text)}</div>` : ''}
      <div class="searchbar" role="search">
        <div class="seg"><label for="q">검색어</label><input type="text" id="q" placeholder="공고명·키워드·지원 내용" value="${esc(S.q)}"></div>
        <span class="div"></span>
        <div class="seg"><label for="kw">관심 키워드 등록</label><input type="text" id="kw" placeholder="키워드 입력 후 엔터"></div>
        <button class="go" id="qGo" aria-label="검색"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button>
      </div>
      <div class="tools"><button class="btn sm ${showFilter ? 'dark' : ''}" id="fToggle">상세 필터 <span class="arrow">▾</span></button>
        <button class="btn sm ghost" id="kwAdd">키워드 등록</button><button class="btn sm ghost" id="exp">스크랩 내보내기</button>
        <label class="btn sm ghost">스크랩 불러오기<input type="file" id="imp" accept="application/json" hidden></label>
        <button class="btn sm ghost" id="resetAll">내 설정 초기화</button></div>
      <div class="row" style="justify-content:center;margin-top:16px">
        ${S.keywords.map(k => `<span class="chip">${esc(k)}<button data-kdel="${esc(k)}" aria-label="${esc(k)} 삭제">×</button></span>`).join('')}
        ${S.keywords.length ? `<label class="meta"><input type="checkbox" id="kwOn" ${S.kwOn ? 'checked' : ''}> 키워드 적용</label>` : ''}</div>
      ${showFilter ? `<div class="box" style="margin-top:24px">${filterHtml()}</div>` : ''}
      <div class="cats" role="tablist" aria-label="지원 분야">
        <button class="cat ${!curField ? 'on' : ''}" data-cat=""><span class="ico">✨</span>전체</button>
        ${fields.map(f => `<button class="cat ${curField === f ? 'on' : ''}" data-cat="${esc(f)}"><span class="ico">${look(f)[0]}</span>${esc(f)}</button>`).join('')}</div>
      <div class="summary">${sums.map(([k, l]) => `<button class="sum ${S.summary === k ? 'on' : ''}" data-sum="${k}"><span>${l}</span><b>${cnt(k)}</b></button>`).join('')}</div>
      <div class="chips" style="margin:0 0 16px">${chipsHtml()}</div>
      <div class="row sp"><h2>지원사업 공고 ${list.length}건 <span class="meta" style="font-weight:400">${today()}</span></h2>
        <div class="row"><label class="meta"><input type="checkbox" id="hideClosed" ${S.hideClosed ? 'checked' : ''}> 마감 공고 숨기기</label>
        <label class="meta">정렬 <select id="sort">${[['recent', '최근 접수 시작순'], ['deadline', '마감 임박순'], ['name', '공고명 가나다순']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <div class="cards" style="margin-top:16px">${list.length ? list.map(cardHtml).join('') : '<div class="empty">조건에 맞는 공고가 없어요. 검색어나 선택한 조건을 줄여 보세요.</div>'}</div>`;
    bindRadar();
  }
  function bindRadar() {
    const rerender = () => { save(); render(); };
    const go = () => { S.q = $('#q').value; rerender(); };
    $$('[data-sum]').forEach(b => b.onclick = () => { // 다른 조건은 풀고 해당 상태만 보여 줌
      S.summary = b.dataset.sum; S.q = ''; S.filters = {}; S.range = 'all'; S.scrapOnly = false; S.hideClosed = false; S.kwOn = false; rerender();
    });
    $$('[data-cat]').forEach(b => b.onclick = () => { const f = b.dataset.cat; if (f) S.filters.field = [f]; else delete S.filters.field; S.summary = 'all'; rerender(); });
    $('#qGo').onclick = go;
    $('#q').onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#fToggle').onclick = () => { showFilter = !showFilter; render(); };
    const addKw = () => { const v = $('#kw').value.trim(); if (!v) return; if (!S.keywords.includes(v)) S.keywords.push(v); S.kwOn = true; S.summary = 'all'; rerender(); };
    $('#kwAdd').onclick = addKw;
    $('#kw').onkeydown = e => { if (e.key === 'Enter') addKw(); };
    $$('[data-kdel]').forEach(b => b.onclick = () => { S.keywords = S.keywords.filter(k => k !== b.dataset.kdel); rerender(); });
    if ($('#kwOn')) $('#kwOn').onchange = e => { S.kwOn = e.target.checked; rerender(); };
    $('#resetAll').onclick = () => { S.keywords = []; S.scraps = {}; S.scrapDate = {}; rerender(); toast('스크랩과 키워드를 지웠어요 (기업 메모는 그대로예요)'); };
    $('#exp').onclick = exportScraps;
    $('#imp').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); Object.assign(S.scraps, d.scraps || {}); Object.assign(S.scrapDate, d.scrapDate || {}); rerender(); toast('스크랩을 불러왔어요'); } catch (x) { toast('파일을 읽지 못했어요'); } }); };
    $('#sort').onchange = e => { S.sort = e.target.value; rerender(); };
    $('#hideClosed').onchange = e => { S.hideClosed = e.target.checked; rerender(); };
    $$('[data-f]').forEach(i => i.onchange = () => {
      const k = i.dataset.f, a = S.filters[k] || [];
      S.filters[k] = i.checked ? [...a, i.value] : a.filter(v => v !== i.value);
      if (!S.filters[k].length) delete S.filters[k];
      S.summary = 'all'; rerender();
    });
    if ($('#range')) $('#range').onchange = e => { S.range = e.target.value; rerender(); };
    if ($('#from')) { $('#from').onchange = e => { S.from = e.target.value; rerender(); }; $('#to').onchange = e => { S.to = e.target.value; rerender(); }; }
    if ($('#scrapOnly')) $('#scrapOnly').onchange = e => { S.scrapOnly = e.target.checked; rerender(); };
    if ($('#resetF')) $('#resetF').onclick = () => { S.q = ''; S.filters = {}; S.range = 'all'; S.from = S.to = ''; S.scrapOnly = false; S.hideClosed = false; S.summary = 'all'; rerender(); };
    $$('[data-chip]').forEach(b => b.onclick = () => {
      const t = b.dataset.chip;
      if (t === 'q') S.q = '';
      else if (t === 'f') { const [k, v] = b.dataset.v.split('\u0001'); S.filters[k] = (S.filters[k] || []).filter(x => x !== v); if (!S.filters[k].length) delete S.filters[k]; }
      else if (t === 'range') { S.range = 'all'; S.from = S.to = ''; }
      else S[t] = false;
      rerender();
    });
    $$('[data-open]').forEach(c => {
      c.onclick = () => openDetail(c.dataset.open);
      c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) openDetail(c.dataset.open); };
    });
    $$('[data-scrap]').forEach(b => b.onclick = e => { e.stopPropagation(); toggleScrap(b.dataset.scrap); });
    $$('[data-cmp]').forEach(b => b.onclick = e => { e.stopPropagation(); toggleCmp(b.dataset.cmp); });
  }
  function toggleScrap(id) { if (S.scraps[id]) { delete S.scraps[id]; delete S.scrapDate[id]; } else { S.scraps[id] = now(); S.scrapDate[id] = today(); } save(); render(); }

  // ---------- 비교 ----------
  function toggleCmp(id) {
    if (S.compare.includes(id)) S.compare = S.compare.filter(x => x !== id);
    else if (S.compare.length >= 3) { toast('3개까지 비교할 수 있어요'); return; }
    else S.compare.push(id);
    save(); render();
  }
  function renderBar() {
    const bar = $('#comparebar');
    S.compare = S.compare.filter(byId);
    bar.hidden = !S.compare.length;
    if (!S.compare.length) return;
    bar.innerHTML = `<b>비교 ${S.compare.length}/3</b>${S.compare.map(id => `<span class="chip">${esc(byId(id).name)}<button data-cx="${id}" aria-label="빼기">×</button></span>`).join('')}
      <button class="btn pri" id="cmpGo" ${S.compare.length < 2 ? 'disabled' : ''}>비교하기</button>`;
    $$('[data-cx]', bar).forEach(b => b.onclick = () => toggleCmp(b.dataset.cx));
    $('#cmpGo').onclick = () => { S.history.unshift({ at: now(), ids: [...S.compare] }); S.history = S.history.slice(0, 30); save(); openCompare([...S.compare], true); };
  }
  function openCompare(ids, clearOnClose) {
    const ps = ids.map(byId).filter(Boolean);
    const rows = [['지원 분야', p => p.field], ['신청 대상', p => p.target], ['창업 단계', p => p.stage], ['지역', p => p.region], ['접수 기간', p => `${p.start} ~ ${p.end}`], ['마감까지', p => ddayLabel(p)], ['적합 기업', p => { const ms = matches(p); return ms.length ? `${ms.length}곳 (${ms.map(m => m.c.name).join(', ')})` : '0곳'; }], ['지원 내용', p => p.desc]]; // 적합 기업 = 상세 화면의 매칭 입주기업(직접 가져온 기업 포함)
    $('#modal').hidden = false;
    $('#modal').innerHTML = `<div><div class="row sp"><h2>공고 비교</h2><button class="btn" id="mc">닫기</button></div>
      <div class="scroll-x"><table><tr><th></th>${ps.map(p => `<th style="color:var(--ink)">${esc(p.name)}</th>`).join('')}</tr>
      ${rows.map(([l, f]) => { const v = ps.map(f), diff = new Set(v).size > 1; return `<tr><th>${l}</th>${v.map(x => `<td class="${diff ? 'diff' : ''}">${esc(x)}</td>`).join('')}</tr>`; }).join('')}</table></div>
      <p class="meta">노란 칸은 서로 다른 항목이에요.</p></div>`;
    $('#mc').onclick = () => { $('#modal').hidden = true; if (clearOnClose) { S.compare = []; save(); render(); } };
  }
  function viewHistory() {
    app.innerHTML = `<h1>비교 이력</h1><p class="sub">비교한 공고를 최근 순으로 보여요.</p>` + (S.history.length ? S.history.map((h, i) => `
      <div class="box row sp"><div><b>${esc(h.at)}</b><div class="meta">${h.ids.map(id => byId(id) ? esc(byId(id).name) : '(없는 공고)').join(' · ')}</div></div>
      <div class="row"><button class="btn sm" data-hopen="${i}">다시 보기</button><button class="btn sm ghost" data-hdel="${i}">삭제</button></div></div>`).join('') : '<div class="empty">아직 비교한 이력이 없어요. 레이더 카드의 ＋ 아이콘으로 공고를 담아 보세요.</div>');
    $$('[data-hopen]').forEach(b => b.onclick = () => openCompare(S.history[b.dataset.hopen].ids, false));
    $$('[data-hdel]').forEach(b => b.onclick = () => { S.history.splice(b.dataset.hdel, 1); save(); render(); });
  }

  // ---------- 공고 상세 ----------
  function openDetail(id) { S.view = 'detail'; S.detail = id; draftText = ''; save(); render(); scrollTo(0, 0); }
  function defaultMsg(p, cs) {
    return `안녕하세요, ${cs.map(c => c.name).join(', ')} 담당자님.\n센터에서 '${p.name}' 공고를 안내드려요.\n\n- 주관: ${p.org}\n- 지원 내용: ${p.desc}\n- 접수 기간: ${p.start} ~ ${p.end}\n- 내부 준비 마감 권장: ${prepDeadline(p)}\n\n신청 자격은 공고문을 꼭 확인해 주세요. 궁금한 점은 편하게 문의 주세요.`;
  }
  // ---------- 모집공고·지원서류 다운로드 (가상 양식: Word로 열리는 .doc) ----------
  const safeName = t => String(t).replace(/[\\/:*?"<>|]/g, '').trim();
  const wordDoc = (title, body) => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:'맑은 고딕',sans-serif;font-size:11pt;line-height:1.6}h1{font-size:18pt;text-align:center}h2{font-size:13pt;border-bottom:1px solid #444;padding-bottom:2pt;margin-top:18pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #444;padding:6pt;vertical-align:top}th{background:#eee;width:28%;text-align:left}.s{color:#666;font-size:9pt}</style></head><body>${body}<p class="s">※ 교육용 가상 양식입니다. 실제 기관·개인 정보를 기재하지 마세요.</p></body></html>`;
  const formRows = rows => `<table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v === undefined ? '&nbsp;' : esc(v)}</td></tr>`).join('')}</table>`;
  const FILES = [
    { id: 'notice', icon: '📄', label: '모집공고문', note: '공고 전문(지원대상·지원내용·제출서류·유의사항)', build: p => ['모집공고문', `<h1>${esc(p.name)} 모집 공고</h1>${formRows([['주관기관', p.org], ['지원 분야', p.field], ['지역', p.region], ['지원 대상', `${p.stage} / ${p.target}`], ['접수 기간', `${p.start} ~ ${p.end}`], ['지원 내용', p.desc], ['키워드', p.keywords.join(', ')], ['접수 방법', '온라인 접수 (가상)'], ['문의', '(가상) 담당 부서 000-0000-0000']])}<h2>제출 서류</h2><ol>${DOCS.map(d => `<li>${esc(d)}</li>`).join('')}<li>IR 자료 (선택)</li></ol><h2>선정 절차</h2><p>${STAGES.map(esc).join(' → ')}<br>발표평가 합계 100점 만점, 70점 이상 기업 중 고득점순으로 선정합니다.</p><h2>유의 사항</h2><ul><li>접수 마감일 이후에는 접수할 수 없습니다.</li><li>제출 서류가 사실과 다를 경우 선정이 취소될 수 있습니다.</li></ul>`] },
    { id: 'form', icon: '📝', label: '신청서', note: '신청 기업 기본 정보 양식', build: p => ['신청서', `<h1>${esc(p.name)} 신청서</h1>${formRows([['기업명'], ['대표자(가명)'], ['사업자등록번호'], ['창업 단계', p.stage], ['소재지', p.region], ['지원 분야', p.field], ['신청 사유'], ['신청일']])}<p style="text-align:right;margin-top:24pt">신청인 (서명): ____________</p>`] },
    { id: 'plan', icon: '📘', label: '사업계획서', note: '5개 항목 작성 양식', build: p => ['사업계획서', `<h1>${esc(p.name)} 사업계획서</h1>${['1. 아이템 개요', '2. 시장·고객 분석', '3. 기술·사업화 계획', '4. 성장 가능성', '5. 팀 역량'].map(h => `<h2>${h}</h2><p>&nbsp;<br>&nbsp;<br>&nbsp;</p>`).join('')}`] },
    { id: 'biz', icon: '🏢', label: '사업자등록증 제출 안내', note: '사본 제출 방법 안내 시트', build: p => ['사업자등록증 제출 안내', `<h1>사업자등록증 사본 제출 안내</h1>${formRows([['제출 공고', p.name], ['제출 방법', '스캔본(PDF) 업로드'], ['유효 기준', '접수 마감일 기준 유효한 사본'], ['확인 사항', '상호·대표자·사업자번호가 신청서와 일치']])}`] },
    { id: 'fin', icon: '📊', label: '재무제표 제출 안내', note: '최근 연도 재무제표 안내 시트', build: p => ['재무제표 제출 안내', `<h1>재무제표 제출 안내</h1>${formRows([['제출 공고', p.name], ['제출 범위', '최근 사업연도 재무상태표·손익계산서'], ['창업 3년 미만', '창업 후 결산 자료 또는 가결산'], ['확인 사항', '대표자 확인·날인본']])}`] },
    { id: 'consent', icon: '🔒', label: '개인정보 수집·이용 동의서', note: '동의서 양식', build: p => ['개인정보 수집·이용 동의서', `<h1>개인정보 수집·이용 동의서</h1>${formRows([['수집 목적', `${p.name} 신청 접수 및 평가 진행`], ['수집 항목', '기업명, 대표자(가명), 연락처'], ['보유 기간', '사업 종료 후 3년'], ['동의 거부 권리', '동의하지 않을 수 있으며, 이 경우 신청이 제한됩니다.']])}<p>□ 동의합니다 &nbsp;&nbsp; □ 동의하지 않습니다</p><p style="text-align:right">성명(가명): ____________ (서명)</p>`] },
    { id: 'ir', icon: '🎯', label: 'IR 자료 작성 안내 (선택)', note: '발표자료 작성 가이드', build: p => ['IR 자료 작성 안내', `<h1>IR 자료 작성 안내 (선택)</h1>${formRows([['분량', '10장 이내'], ['구성', '문제 → 해결 → 시장 → 사업모델 → 팀 → 계획'], ['제출', '선택 사항 (발표평가 시 참고)']])}`] }
  ];
  async function saveFile(name, text) { // 앱 안(downloads 기능) → 일반 브라우저 순서로 저장 시도
    const blob = new Blob(['﻿' + text], { type: 'application/msword' });
    try {
      const dl = window.claude && await window.claude.use('downloads');
      if (dl) { await dl.save({ filename: name, data: blob }); return true; }
    } catch (e) { if (e && /cancel|declin|denied/i.test(String(e.message || e.code || e))) return false; }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true; } catch (e) { return false; }
  }
  // ---------- 공고별 실제 파일 일괄 등록 (이 브라우저의 IndexedDB에 보관, 서버로 보내지 않음) ----------
  const MAX_MB = 20;
  let fdbP = null;
  const fdb = () => fdbP || (fdbP = new Promise((ok, no) => {
    const r = indexedDB.open('radar-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' }).createIndex('pid', 'pid');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const fTx = async (mode, fn) => { const db = await fdb(); return new Promise((ok, no) => { const tx = db.transaction('files', mode), q = fn(tx.objectStore('files')); tx.oncomplete = () => ok(q && q.result); tx.onerror = () => no(tx.error); }); };
  const listUploads = pid => fTx('readonly', st => st.index('pid').getAll(pid));
  const putUpload = rec => fTx('readwrite', st => st.put(rec));
  const delUpload = id => fTx('readwrite', st => st.delete(id));
  const UP_TYPES = [['consent', /동의/], ['biz', /사업자\s*등록/], ['fin', /재무/], ['plan', /사업\s*계획/], ['ir', /IR|발표/i], ['form', /신청서|지원서/], ['notice', /공고/]]; // 파일 이름으로 서류 종류 추정 (위에서부터 먼저 맞는 것)
  const guessType = name => (UP_TYPES.find(([, re]) => re.test(name)) || ['etc'])[0];
  const typeLabel = id => (FILES.find(f => f.id === id) || { label: '기타 첨부' }).label;
  const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB';
  function saveBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  async function addUploads(p, files) { // 여러 파일을 한 번에 등록
    const ok = [], skip = [];
    for (const f of files) {
      if (f.size > MAX_MB * 1048576) { skip.push(f.name); continue; }
      await putUpload({ id: p.id + '|' + Date.now() + '|' + Math.random().toString(36).slice(2, 7), pid: p.id, name: f.name, size: f.size, mime: f.type, type: guessType(f.name), blob: f, at: now() });
      ok.push(f.name);
    }
    toast(`${ok.length}개 파일을 등록했어요` + (skip.length ? ` · ${MAX_MB}MB 넘는 ${skip.length}개는 제외` : ''));
  }
  async function drawFileCards(p) { // 서류 칸: 등록한 실제 파일이 있으면 실제 파일, 없으면 가상 양식(.doc)
    const box = $('#fileCards'); if (!box) return;
    let list = [];
    if (!box.children.length) paint([]); // 저장소를 기다리지 않고 서류 목록부터 바로 보여 줌
    try { list = await Promise.race([listUploads(p.id), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 1500))]); } catch (e) { return list; /* 저장소를 못 쓰면 가상 양식 목록 유지 */ }
    if (!$('#fileCards') || S.detail !== p.id) return; // 그사이 다른 화면으로 이동
    paint(list); return list;
    function paint(list) {
    const real = id => list.filter(r => r.type === id);
    const card = (icon, label, note, act, isReal) => `<div class="file ${isReal ? 'real' : ''}"><span class="fi" aria-hidden="true">${icon}</span><div class="fb"><b>${esc(label)}${isReal ? ' <span class="badge b-ok">실제 파일</span>' : ''}</b><div class="meta">${note}</div></div>${act}</div>`;
    const realCard = (f, r) => card(f ? f.icon : '📎', f ? f.label : '기타 첨부', `${esc(r.name)} · ${fmtSize(r.size)}${f ? '' : ` <select data-uptype="${esc(r.id)}" aria-label="${esc(r.name)} 서류 종류" style="margin-top:4px"><option value="etc">종류 지정…</option>${FILES.map(x => `<option value="${x.id}">${esc(x.label)}</option>`).join('')}</select>`}`,
      `<div class="row" style="gap:4px;flex:none"><button class="btn sm pri" data-upget="${esc(r.id)}" aria-label="${esc(r.name)} 내려받기">다운로드</button><button class="btn sm ghost" data-updel="${esc(r.id)}" aria-label="${esc(r.name)} 등록 취소" title="등록 취소">×</button></div>`, true);
    box.innerHTML = FILES.map(f => { const rs = real(f.id);
      return rs.length ? rs.map(r => realCard(f, r)).join('') : card(f.icon, f.label, esc(f.note) + ' <small>(가상 양식)</small>', `<button class="btn sm ${f.id === 'notice' ? 'pri' : ''}" data-dl="${f.id}" aria-label="${esc(f.label)} 다운로드">다운로드</button>`, false);
    }).join('') + real('etc').map(r => realCard(null, r)).join('');
    const n = list.length; $('#fileNote').innerHTML = n ? `실제 공고 파일 <b>${n}개</b>가 등록돼 있어요. 등록하지 않은 서류는 가상 양식(.doc)으로 받아요. <small>(이 브라우저에만 저장)</small>` : '아직 실제 파일이 없어 가상 양식(.doc)을 보여 줘요. <b>실제 공고 파일 일괄 등록</b>으로 공고문·신청서 등을 한 번에 올리면 파일 이름으로 서류 칸에 자동으로 들어가요.';
    const rec = id => list.find(r => r.id === id);
    $$('[data-dl]', box).forEach(b => b.onclick = () => download(p, FILES.find(f => f.id === b.dataset.dl)));
    $$('[data-uptype]', box).forEach(sel => sel.onchange = async () => { const r = rec(sel.dataset.uptype); r.type = sel.value; await putUpload(r); toast(`${r.name} → ${typeLabel(r.type)}`); drawFileCards(p); });
    $$('[data-upget]', box).forEach(b => b.onclick = () => { const r = rec(b.dataset.upget); saveBlob(r.name, r.blob); });
    $$('[data-updel]', box).forEach(b => b.onclick = async () => { const r = rec(b.dataset.updel); await delUpload(r.id); toast(r.name + ' 등록을 취소했어요'); drawFileCards(p); });
    }
  }


  async function download(p, f) {
    const [t, body] = f.build(p), name = `${safeName(p.name)}_${f.label.replace(/[ ·()]/g, '')}.doc`;
    const ok = await saveFile(name, wordDoc(t, body));
    toast(ok ? `${name} 저장을 시작했어요` : '이 화면에서는 저장이 막혀 있어요. 로컬에서 열어 다시 시도해 주세요');
  }

  function openCompanySearch(p, ms) { // 입주기업 검색 창: 검색 → 여러 곳 체크 → 가져오기
    const m = $('#modal'), have = new Set(ms.map(x => x.c.id)), picked = new Set();
    m.hidden = false;
    m.innerHTML = `<div style="max-width:640px"><div class="row sp"><h2>입주기업 검색</h2><button class="btn" id="mc">닫기</button></div>
      <p class="meta">${esc(p.name)} 매칭 목록에 가져올 기업을 골라 주세요. (기업명·분야·지역·단계·키워드로 검색)</p>
      <input type="search" id="csq" placeholder="예: 로봇, 대전, 바이오누리" autocomplete="off" aria-label="입주기업 검색" style="width:100%;margin-top:8px">
      <div id="csr" style="margin-top:12px;max-height:50vh;overflow:auto"></div>
      <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="mc2">취소</button><button class="btn pri" id="csAdd" disabled>가져오기</button></div></div>`;
    const sync = () => { const b = $('#csAdd', m); b.disabled = !picked.size; b.textContent = '가져오기' + (picked.size ? ` (${picked.size})` : ''); };
    const draw = () => {
      const q = $('#csq', m).value.trim().toLowerCase();
      const list = C.filter(c => !q || [c.name, c.field, c.region, c.stage, ...c.keywords].join(' ').toLowerCase().includes(q));
      $('#csr', m).innerHTML = list.length ? `<table class="tbl stack" style="margin-top:0"><tr><th><label><input type="checkbox" id="csAll" aria-label="검색 결과 전체 선택"> 전체</label></th><th>기업명</th><th>분야</th><th>지역·단계</th><th>키워드</th></tr>${list.map(c => `<tr>
        <td class="pick"><label><input type="checkbox" data-csp="${c.id}" ${have.has(c.id) ? 'checked disabled' : picked.has(c.id) ? 'checked' : ''} aria-label="${esc(c.name)} 선택"> <b class="mname">${esc(c.name)}</b></label></td>
        <td class="nm" data-l="기업명"><b>${esc(c.name)}</b>${have.has(c.id) ? ' <small class="meta">이미 매칭됨</small>' : ''}</td><td data-l="분야">${esc(c.field)}</td><td data-l="지역·단계">${esc(c.region)} · ${esc(c.stage)}</td><td data-l="키워드">${c.keywords.map(esc).join(', ')}</td></tr>`).join('')}</table>`
        : '<p class="meta">검색 결과가 없어요.</p>';
      const free = () => $$('[data-csp]', m).filter(i => !i.disabled); // 이미 매칭된 기업은 제외
      const syncAll = () => { const a = $('#csAll', m); if (!a) return; const f = free(), n = f.filter(i => i.checked).length; a.disabled = !f.length; a.checked = f.length > 0 && n === f.length; a.indeterminate = n > 0 && n < f.length; };
      $$('[data-csp]', m).forEach(i => i.onchange = () => { i.checked ? picked.add(i.dataset.csp) : picked.delete(i.dataset.csp); sync(); syncAll(); });
      if ($('#csAll', m)) $('#csAll', m).onchange = e => { free().forEach(i => { i.checked = e.target.checked; e.target.checked ? picked.add(i.dataset.csp) : picked.delete(i.dataset.csp); }); sync(); syncAll(); };
      syncAll();
    };
    $('#csq', m).oninput = draw;
    $('#mc', m).onclick = $('#mc2', m).onclick = () => { m.hidden = true; $('#openCs') && $('#openCs').focus(); };
    $('#csAdd', m).onclick = () => {
      S.manual[p.id] = [...new Set([...(S.manual[p.id] || []), ...picked])];
      m.hidden = true; save(); render(); toast(`${picked.size}곳을 매칭에 가져왔어요`);
    };
    draw(); sync(); $('#csq', m).focus();
  }

  function viewDetail() {
    const p = byId(S.detail);
    if (!p) { S.view = 'radar'; return render(); }
    const ms = matches(p), sel = S.sel[p.id] || [], cs = ms.filter(m => sel.includes(m.c.id)).map(m => m.c);
    const msg = S.msg[p.id] != null ? S.msg[p.id] : (cs.length ? defaultMsg(p, cs) : '');
    const allDone = cs.length && cs.every(c => isDone(p.id, c.id));
    const [emo, c1, c2] = look(p.field), cls = dday(p) < 0 ? 'gray' : dday(p) <= 3 ? 'red' : dday(p) <= 7 ? 'soon' : 'dark';
    app.innerHTML = `
      <p><button class="btn sm ghost" id="back">← 레이더로</button></p>
      <div class="row sp"><h1>${esc(p.name)}</h1><button class="icon ${S.scraps[p.id] ? 'on' : ''}" id="dScrap" aria-label="스크랩" style="color:${S.scraps[p.id] ? '' : 'var(--ink)'};text-shadow:none">${S.scraps[p.id] ? '♥' : '♡'}</button></div>
      <p class="meta">${esc(p.org)} · ${esc(p.region)} · ${esc(p.stage)}</p>
      <div style="height:200px;border-radius:16px;background:linear-gradient(135deg,${c1},${c2});display:grid;place-items:center;font-size:72px;position:relative;margin-bottom:24px"><span>${emo}</span>
        <div style="position:absolute;left:16px;top:16px;display:flex;gap:8px"><span class="pill ${cls}">${ddayLabel(p)}</span><span class="pill">${status(p)}</span></div></div>
      <section class="box"><dl class="kv"><dt>지원 분야</dt><dd>${esc(p.field)}</dd><dt>지역 · 단계</dt><dd>${esc(p.region)} · ${esc(p.stage)} · 대상 ${esc(p.target)}</dd>
        <dt>접수 기간</dt><dd>${p.start} ~ ${p.end}</dd><dt>내부 준비 마감</dt><dd><b>${prepDeadline(p)}</b> <small class="meta">주말·공휴일 제외 3영업일 전</small></dd>
        <dt>키워드</dt><dd>${p.keywords.map(k => `<span class="tag">${esc(k)}</span>`).join(' ')}</dd><dt>지원 내용</dt><dd>${esc(p.desc)}</dd>${p.url ? `<dt>공고 원문</dt><dd><a href="${esc(p.url)}" target="_blank" rel="noopener">K-Startup에서 보기 ↗</a></dd>` : ''}</dl>
        <div style="margin-top:16px"><button class="btn sm" id="ai">AI 초안: 공고 3줄 요약</button> <span class="meta">내 PC의 Ollama(${esc(CFG.OLLAMA_MODEL || 'gemma4:31b-cloud')})를 사용해요</span></div>
        <div id="aiBox"></div></section>
      <section class="box"><div class="row sp"><h2>모집공고·지원서류</h2><div class="row"><button class="btn sm pri" id="upBtn">실제 공고 파일 일괄 등록</button><button class="btn sm" id="dlAll">지원서류 전체 받기</button></div></div>
        <input type="file" id="upFiles" multiple accept=".pdf,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.jpeg,.png" hidden>
        <p class="meta" id="fileNote">공고별 모집공고문과 지원서류 양식이에요. 실제 공고 파일을 등록하면 같은 서류 칸이 실제 파일로 바뀌어요.</p>
        <div class="files" id="fileCards"></div></section>
      <section class="box"><div class="row sp"><h2>매칭 입주기업 ${ms.length}곳</h2><button class="btn sm" id="openCs">🔍 입주기업 검색해서 가져오기</button></div>
        <p class="meta">지역(전국 공고는 모두)·창업 단계가 같고 관심 키워드가 공고에 들어 있는 기업이에요. 맞는 기업이 없으면 검색 창을 열어 직접 가져올 수 있어요. 신청 자격 확정은 아니니 담당자가 확인해 주세요. 메모에는 <b>개인정보를 적지 마세요</b> (200자까지, 팀이 같이 보는 기록이에요).</p>
        ${ms.length ? `<div class="scroll-x"><table class="stack"><tr><th></th><th>기업명</th><th>분야</th><th>지역·단계</th><th>매칭 이유</th><th>안내 상태</th><th>메모</th></tr>
        ${ms.map(({ c, common }) => { const n = S.notified[nKey(p.id, c.id)], m = M[nKey(p.id, c.id)]; return `<tr><td class="pick"><label><input type="checkbox" data-sel="${c.id}" ${sel.includes(c.id) ? 'checked' : ''} aria-label="${esc(c.name)} 선택"> <b class="mname">${esc(c.name)}</b></label></td><td data-l="기업명" class="nm"><b>${esc(c.name)}</b></td><td data-l="분야">${esc(c.field)}</td><td data-l="지역·단계">${esc(c.region)} · ${esc(c.stage)}</td><td data-l="매칭 이유">${common.length ? '키워드 일치: ' + common.map(esc).join(', ') : '직접 추가'}${(S.manual[p.id] || []).includes(c.id) ? ` <button class="btn sm ghost" data-unman="${c.id}" aria-label="${esc(c.name)} 매칭에서 빼기">빼기</button>` : ''}</td><td data-l="안내 상태">${n ? `<span class="good">안내 완료</span><br><small>${n.date}</small>` : '<span class="meta">미안내</span>'}</td>
          <td data-l="메모"><textarea class="memo" maxlength="200" data-memo="${c.id}" placeholder="메모 (200자)" aria-label="${esc(c.name)} 메모">${esc(m ? m.text : '')}</textarea><div class="meta" data-ms="${c.id}">${m ? '수정 ' + esc(m.at) : ''}</div></td></tr>`; }).join('')}</table></div>`
        : '<div class="empty">자동으로 맞는 입주기업이 없어요. 오른쪽 위 검색 버튼으로 기업을 찾아 가져올 수 있어요.</div>'}
</section>
      <section class="box"><h2>기업 공통 안내 메시지 작성</h2>
        ${cs.length ? `<p class="meta">선택: ${cs.map(c => esc(c.name)).join(', ')}</p><textarea id="msg" aria-label="안내 문구">${esc(msg)}</textarea>
        <div class="row" style="margin-top:16px"><button class="btn" id="mcopy">복사</button>
        <button class="btn ${allDone ? '' : 'pri'}" id="mdone">${allDone ? '안내 완료 취소' : '안내 완료'}</button>
        <span class="meta">복사만으로는 완료로 기록되지 않아요. 실제로 안내한 뒤 눌러 주세요.</span></div>`
        : '<p class="meta">위 표에서 안내할 기업을 체크하면 문구가 만들어져요.</p>'}</section>`;
    $('#back').onclick = () => { S.view = 'radar'; save(); render(); };
    $('#dScrap').onclick = () => toggleScrap(p.id);
    $$('[data-sel]').forEach(i => i.onchange = () => {
      const a = S.sel[p.id] || [];
      S.sel[p.id] = i.checked ? [...a, i.dataset.sel] : a.filter(x => x !== i.dataset.sel);
      delete S.msg[p.id]; save(); render();
    });
    $('#openCs').onclick = () => openCompanySearch(p, ms);
    $$('[data-unman]').forEach(b => b.onclick = () => {
      S.manual[p.id] = (S.manual[p.id] || []).filter(x => x !== b.dataset.unman);
      S.sel[p.id] = (S.sel[p.id] || []).filter(x => x !== b.dataset.unman); delete S.msg[p.id];
      save(); render(); toast('매칭에서 뺐어요');
    });
    $$('[data-memo]').forEach(t => t.onchange = async () => { // 기업 메모: 로컬 저장 → 시트 저장
      const c = cById(t.dataset.memo), key = nKey(p.id, c.id), text = t.value.trim().slice(0, 200), at = now();
      if (text) M[key] = { program: p.name, company: c.name, text, at }; else delete M[key];
      saveMemos();
      const st = $(`[data-ms="${c.id}"]`); st.textContent = '저장 중…';
      const r = await pushMemo(c, text);
      st.textContent = r.msg; st.style.color = r.ok ? 'var(--ok)' : 'var(--warn)'; toast(r.msg);
    });
    if ($('#msg')) {
      $('#msg').oninput = e => { S.msg[p.id] = e.target.value; save(); };
      $('#mcopy').onclick = () => copy($('#msg').value);
      $('#mdone').onclick = () => {
        cs.forEach(c => { if (allDone) delete S.notified[nKey(p.id, c.id)]; else S.notified[nKey(p.id, c.id)] = { date: today(), text: $('#msg').value }; });
        save(); render(); toast(allDone ? '안내 완료를 취소했어요' : '안내 완료로 기록했어요');
      };
    }
    const upIn = $('#upFiles');
    $('#upBtn').onclick = () => upIn.click(); // 버튼 → 파일 여러 개 선택 → 서류 칸으로 자동 배치
    upIn.onchange = async () => { if (!upIn.files.length) return; await addUploads(p, [...upIn.files]); upIn.value = ''; drawFileCards(p); };
    drawFileCards(p);
    $('#dlAll').onclick = async () => { const list = await listUploads(p.id).catch(() => []); for (const f of FILES.filter(x => x.id !== 'notice')) { const rs = list.filter(r => r.type === f.id); if (rs.length) rs.forEach(r => saveBlob(r.name, r.blob)); else await download(p, f); await new Promise(r => setTimeout(r, 400)); } };
    $('#ai').onclick = () => askOllama(p);
    if (draftText) showDraft(p);
  }
  // 로컬 AI(Ollama): 결과는 초안으로만 보여 주고, 확인한 뒤 쓰게 함
  async function askOllama(p) {
    const box = $('#aiBox'); box.innerHTML = '<p class="meta">초안을 만드는 중…</p>';
    try {
      const r = await fetch(CFG.OLLAMA_URL, { method: 'POST', body: JSON.stringify({ model: CFG.OLLAMA_MODEL, stream: false, messages: [{ role: 'user', content: `다음 지원사업 공고를 입주기업 담당자가 읽기 쉽게 한국어 3줄로 요약해줘. 공고명: ${p.name}. 주관: ${p.org}. 지원 내용: ${p.desc}. 접수: ${p.start}~${p.end}.` }] }) });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(); draftText = (j.message && j.message.content || '').trim();
      if (!draftText) throw new Error('빈 응답'); showDraft(p);
    } catch (e) { box.innerHTML = '<p class="bad">Ollama가 꺼져 있거나 브라우저가 막고 있어요. Ollama를 켜고, 레이더를 서버 주소(예: http://localhost:8000)로 열었는지 확인해 주세요.</p>'; }
  }
  function showDraft(p) {
    $('#aiBox').innerHTML = `<div class="draft"><b>AI 초안</b> <span class="meta">— 내용을 확인한 뒤 써 주세요</span><textarea id="draft" style="min-height:90px;margin-top:8px">${esc(draftText)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="dcopy">복사</button></div></div>`;
    $('#draft').oninput = e => { draftText = e.target.value; };
    $('#dcopy').onclick = () => copy($('#draft').value);
  }

  // ---------- 현황 ----------
  function viewStatus() {
    const tabs = [['prog', '공고 현황'], ['work', '내 업무'], ['brief', '주간 브리핑']];
    app.innerHTML = `<h1>현황</h1><p class="sub">공고와 내 업무를 한눈에 봐요.</p><div class="sub-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="tabbody"></div>`;
    $$('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; save(); render(); });
    ({ prog: tabProg, work: tabWork, brief: tabBrief })[S.tab]($('#tabbody'));
  }
  const PALETTE = ['#FF385C', '#222222', '#FFB400', '#008489', '#7B61FF', '#717171', '#00A699'];
  const BAR_COLORS = ['#FF385C', '#FF8A3D', '#FFB400', '#8BC34A', '#00A699', '#008489', '#2D9CDB', '#3F51B5', '#7B61FF', '#B04BD8', '#E0479E', '#795548', '#607D8B', '#4CAF50', '#C13515', '#00796B', '#5C6BC0']; // 막대마다 다른 색
  function tabProg(el) {
    const count = f => { const m = {}; P.forEach(p => { m[f(p)] = (m[f(p)] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const reg = count(p => p.region), fld = count(p => p.field), mx = reg[0][1];
    const open = P.filter(p => dday(p) >= 0);
    const dist = [['이번 주(7일 안)', open.filter(p => dday(p) <= 7).length], ['2주 안', open.filter(p => dday(p) > 7 && dday(p) <= 14).length], ['그 이후', open.filter(p => dday(p) > 14).length]];
    el.innerHTML = `<div class="box"><h2>마감 분포</h2><p class="meta">접수 중인 공고 ${open.length}건 기준</p><div class="summary" style="grid-template-columns:repeat(3,1fr);margin:0">${dist.map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div></div>
      <div class="two-col"><div class="box bars"><h2>지역별 공고 수</h2><p class="meta">막대를 누르면 레이더에서 그 지역 공고만 봐요</p>
      ${reg.map(([k, n], i) => `<button class="bar" data-reg="${esc(k)}" aria-label="${esc(k)} ${n}건"><span>${esc(k)}</span><span class="track"><span class="fill" style="width:${n / mx * 100}%;background:${BAR_COLORS[i % BAR_COLORS.length]}"></span></span><b>${n}</b></button>`).join('')}</div>
      <div class="box bars wide"><h2>지원 분야 비율</h2><p class="meta">막대를 누르면 레이더에서 그 분야 공고만 봐요</p>
      ${fld.map(([k, n], i) => `<button class="bar" data-fld="${esc(k)}" aria-label="${esc(k)} ${n}건, ${Math.round(n / P.length * 100)}%"><span title="${esc(k)}">${esc(k)}</span><span class="track"><span class="fill" style="width:${n / fld[0][1] * 100}%;background:${PALETTE[i % 7]}"></span></span><b>${Math.round(n / P.length * 100)}% <small class="meta">${n}건</small></b></button>`).join('')}</div></div>
`;
    $$('[data-fld]', el).forEach(b => b.onclick = () => { S.filters = { field: [b.dataset.fld] }; S.q = ''; S.summary = 'all'; S.kwOn = false; S.view = 'radar'; showFilter = true; save(); render(); });
    $$('[data-reg]', el).forEach(b => b.onclick = () => { S.filters = { region: [b.dataset.reg] }; S.q = ''; S.summary = 'all'; S.kwOn = false; S.view = 'radar'; showFilter = true; save(); render(); });
  }
  function tasks() {
    const out = [];
    P.filter(p => dday(p) >= 0).forEach(p => {
      const ms = matches(p), done = ms.filter(m => isDone(p.id, m.c.id)).length;
      if (dday(p) <= 7 && ms.length && !done) out.push({ p, kind: 'due', why: `마감 7일 안인데 매칭 기업 ${ms.length}곳에 아직 안내하지 않았어요` });
      const sel = S.sel[p.id] || [];
      if (sel.length && sel.some(cid => !isDone(p.id, cid))) out.push({ p, kind: 'sel', why: '기업을 골라 놓고 안내 완료를 누르지 않았어요' });
      if (S.scraps[p.id] && !hasNotified(p.id)) out.push({ p, kind: 'scrap', why: '스크랩만 하고 안내하지 않았어요' });
    });
    out.forEach(t => { t.key = t.p.id + '|' + t.kind; t.done = (S.taskDone || {})[t.key] || null; }); // 담당자가 직접 완료 처리한 할 일
    return out.sort((a, b) => dday(a.p) - dday(b.p));
  }
  function tabWork(el) { // 내 업무: 할 일 표 + 전체·개별 선택 후 완료 처리
    const all = tasks(), t = all.filter(x => !x.done), fin = all.filter(x => x.done);
    const row = (x, done, i) => `<tr><td class="no" data-l="번호">${i + 1}</td><td class="pick"><label><input type="checkbox" data-tk="${esc(x.key)}" aria-label="${esc(x.p.name)} 선택"> <b class="mname">${esc(x.p.name)}</b></label></td>
      <td data-l="공고" class="nm"><a href="#" data-go="${x.p.id}">${esc(x.p.name)}</a></td>
      <td data-l="마감"><span class="badge ${dday(x.p) <= 3 ? 'b-red' : 'b-oc'}">${ddayLabel(x.p)}</span> <small class="meta">${x.p.end}</small></td>
      <td data-l="할 일">${esc(x.why)}</td><td data-l="상태">${done ? `<span class="good">완료</span> <small class="meta">${esc(x.done)}</small>` : '<span class="meta">할 일</span>'}</td></tr>`;
    const table = (list, done) => `<div class="scroll-x"><table class="stack tbl worktable"><tr><th class="no">번호</th><th><label><input type="checkbox" data-tkall="${done ? 'fin' : 'todo'}" aria-label="전체 선택"> 전체</label></th><th>공고</th><th>마감</th><th>할 일</th><th>상태</th></tr>${list.map((x, i) => row(x, done, i)).join('')}</table></div>`;
    const finWeek = fin.filter(x => inWeek(x.done)).length;
    el.innerHTML = `<div class="summary">${[['남은 할 일', t.length + '건'], ['완료한 일', fin.length + '건'], ['이번 주 완료', finWeek + '건'], ['이번 주 안내 완료', doneThisWeek().length + '건']].map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div>
      <div class="box"><div class="row sp"><h2 style="margin:0">다음에 할 일 ${t.length}건</h2>${t.length ? '<button class="btn pri" id="tkDone" disabled>선택 완료 처리</button>' : ''}</div>
      ${t.length ? table(t, false) : '<div class="empty" style="margin-top:16px">지금 해야 할 일이 없어요.</div>'}</div>
      ${fin.length ? `<div class="box"><div class="row sp"><h2 style="margin:0">완료한 일 ${fin.length}건</h2><button class="btn" id="tkUndo" disabled>선택 되돌리기</button></div>${table(fin, true)}</div>` : ''}`;
    const boxes = scope => $$(`[data-tk]`, el).filter(i => i.closest('.box') === scope);
    $$('[data-tkall]', el).forEach(all => {
      const scope = all.closest('.box'), btn = $('#tkDone, #tkUndo', scope) || scope.querySelector('button');
      const sync = () => { const bs = boxes(scope), n = bs.filter(i => i.checked).length; all.checked = n === bs.length && n > 0; all.indeterminate = n > 0 && n < bs.length; btn.disabled = !n; btn.textContent = (all.dataset.tkall === 'todo' ? '선택 완료 처리' : '선택 되돌리기') + (n ? ` (${n})` : ''); };
      all.onchange = () => { boxes(scope).forEach(i => { i.checked = all.checked; }); sync(); };
      boxes(scope).forEach(i => i.onchange = sync);
    });
    const apply = (id, done) => { const b = $(id, el); if (!b) return; b.onclick = () => {
      const keys = boxes(b.closest('.box')).filter(i => i.checked).map(i => i.dataset.tk);
      S.taskDone = S.taskDone || {}; keys.forEach(k => { if (done) S.taskDone[k] = today(); else delete S.taskDone[k]; });
      save(); render(); toast(`${keys.length}건을 ${done ? '완료 처리' : '할 일로 되돌림'}했어요`);
    }; };
    apply('#tkDone', true); apply('#tkUndo', false);
    $$('[data-go]', el).forEach(a => a.onclick = e => { e.preventDefault(); openDetail(a.dataset.go); });
  }
  function briefData() {
    const [a, b] = weekRange();
    const ps = P.filter(p => (S.scrapDate[p.id] && inWeek(S.scrapDate[p.id])) || (p.end >= a && p.end <= b)).sort((x, y) => x.end.localeCompare(y.end));
    return { a, b, ps, done: doneThisWeek() };
  }
  function briefText() {
    const { a, b, ps, done } = briefData();
    let t = `[주간 지원사업 브리핑] ${a} ~ ${b}\n\n`;
    t += ps.length ? ps.map(p => { const ns = matches(p).filter(m => isDone(p.id, m.c.id)).map(m => m.c.name); return `■ ${p.name}\n  마감 ${p.end} (${ddayLabel(p)}) · 안내: ${ns.length ? ns.join(', ') + ' 완료' : '미안내'}`; }).join('\n') : '이번 주에 스크랩한 공고가 없어요. 레이더에서 관심 공고를 스크랩해 보세요.';
    t += `\n\n[이번 주 안내 완료 ${done.length}건]\n` + (done.length ? done.map(([k, v]) => { const [pid, cid] = k.split('|'); return `- ${v.date} ${byId(pid).name} → ${cById(cid).name}`; }).join('\n') : '-');
    return t;
  }
  function tabBrief(el) {
    const { a, b, ps, done } = briefData();
    el.innerHTML = `<div class="box"><div class="row sp"><div><h2>${a} ~ ${b}</h2><p class="meta">이번 주(월~일)에 스크랩했거나 접수 마감인 공고예요.</p></div>
      <div class="row no-print"><button class="btn pri" id="bcopy">한 번에 복사</button><button class="btn" id="bprint">인쇄</button></div></div>
      ${ps.length ? `<div class="scroll-x"><table class="stack tbl"><tr><th class="no">번호</th><th>공고</th><th>마감일</th><th>안내한 기업</th><th>안내 여부</th></tr>${ps.map((p, i) => { const ns = matches(p).filter(m => isDone(p.id, m.c.id)); return `<tr><td class="no" data-l="번호">${i + 1}</td><td class="nm"><a href="#" data-go="${p.id}">${esc(p.name)}</a></td><td data-l="마감일">${p.end} (${ddayLabel(p)})</td><td data-l="안내한 기업">${ns.map(m => esc(m.c.name)).join(', ') || '-'}</td><td data-l="안내 여부">${ns.length ? '<span class="good">안내함</span>' : '미안내'}</td></tr>`; }).join('')}</table></div>` : '<div class="empty">이번 주에 스크랩한 공고가 없어요. 레이더에서 ♡를 눌러 관심 공고를 담아 보세요.</div>'}
      <h3 style="margin-top:24px">이번 주 안내 완료 ${done.length}건</h3>
      ${done.length ? `<div class="scroll-x"><table class="stack tbl"><tr><th class="no">번호</th><th>날짜</th><th>공고</th><th>기업</th></tr>${done.map(([k, v], i) => { const [pid, cid] = k.split('|'); return `<tr><td class="no" data-l="번호">${i + 1}</td><td data-l="날짜">${v.date}</td><td data-l="공고">${esc(byId(pid).name)}</td><td data-l="기업">${esc(cById(cid).name)}</td></tr>`; }).join('')}</table></div>` : '<p class="meta">아직 없어요.</p>'}</div>`;
    $('#bcopy').onclick = () => copy(briefText());
    $('#bprint').onclick = () => { try { print(); } catch (e) { toast('이 화면에서는 인쇄가 막혀 있어요. 복사를 이용해 주세요'); } };
    $$('[data-go]', el).forEach(x => x.onclick = e => { e.preventDefault(); openDetail(x.dataset.go); });
  }

  // ---------- 2차: 신청·평가 (평가위원별 평가표) ----------
  const emptyForm = () => ({ evaluator: '', sign: '', scores: {} });
  const formTotal = f => CRIT.reduce((s, [k]) => s + (+f.scores[k] || 0), 0);
  const formDone = f => f.evaluator.trim() && CRIT.every(([k]) => f.scores[k] !== undefined && f.scores[k] !== '');
  function appState(pid) {
    const a = S.apps[pid] = S.apps[pid] || { recruit: 3, docs: {}, dpass: {}, evals: {} };
    a.docs = a.docs || {}; a.dpass = a.dpass || {}; a.recruit = +a.recruit || 3; // 이전 저장값이 비어 있거나 모양이 달라도 멈추지 않게 보정
    if (!a.evals) { a.evals = {}; Object.entries(a.scores || {}).forEach(([cid, sc]) => { a.evals[cid] = [{ evaluator: '위원A', sign: '', scores: sc }]; }); delete a.scores; }
    Object.keys(a.evals).forEach(cid => { a.evals[cid] = (Array.isArray(a.evals[cid]) ? a.evals[cid] : []).filter(f => f && typeof f === 'object').map(f => ({ evaluator: String(f.evaluator || ''), sign: String(f.sign || ''), scores: f.scores && typeof f.scores === 'object' ? f.scores : {} })); });
    return a;
  }
  function applicants(p) {
    const real = C.filter(c => isDone(p.id, c.id)), out = [...real]; // 8곳보다 적으면 입주기업 10곳 중 가상 신청 기업으로 채움
    C.forEach(c => { if (out.length < 8 && !out.includes(c)) out.push(c); });
    return out.map(c => ({ c, virtual: !real.includes(c) }));
  }
  function calcApply(p) { // 신청 기업별 단계·점수·순위 계산 (평가위원 평균)
    const a = appState(p.id), list = applicants(p), skipDoc = list.length <= a.recruit * 2;
    const rows = list.map(({ c, virtual }) => {
      const docs = a.docs[c.id] || [], full = DOCS.every(d => docs.includes(d)), forms = a.evals[c.id] || [];
      const stage = !full ? 0 : (!skipDoc && !a.dpass[c.id]) ? 2 : 3;
      const scored = forms.length > 0 && forms.every(formDone);
      const tot = scored ? Math.round(forms.reduce((s, f) => s + formTotal(f), 0) / forms.length * 10) / 10 : 0;
      return { c, virtual, docs, full, forms, stage, scored, tot };
    });
    const ranked = rows.filter(r => r.stage === 3 && r.scored && r.tot >= 70).sort((x, y) => y.tot - x.tot);
    ranked.forEach((r, i) => { r.rank = i + 1; r.final = i < a.recruit; });
    return { a, rows, skipDoc, ranked };
  }
  function viewApply() {
    if (!S.ap || !byId(S.ap)) S.ap = (P.find(p => hasNotified(p.id)) || P[2]).id;
    const p = byId(S.ap), { a, rows, skipDoc, ranked } = calcApply(p);
    const sum = [['신청 기업', rows.length], ['서류 완료', rows.filter(r => r.full).length], ['평가 입력 완료', rows.filter(r => r.stage === 3 && r.scored).length], ['최종 선정', ranked.filter(r => r.final).length + ' / ' + a.recruit]];
    const stageTxt = r => !r.full ? '신청서류 확인' : r.stage === 2 ? '서류평가' : r.final ? '최종 선정' : '발표평가';
    app.innerHTML = `<h1>신청·평가 현황</h1><p class="sub">목록에서 기업별 [평가 입력]을 눌러 서류와 평가위원별 평가표를 입력하고 저장해요. 모든 값은 가상 데이터예요.</p>
      <section class="box row"><label>공고 <select id="apSel">${P.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>모집 규모 <input type="number" id="recruit" min="1" max="8" value="${a.recruit}" class="score"> 곳</label>
        <span class="meta">${skipDoc ? `신청 ${rows.length}곳 ≤ 2배수(${a.recruit * 2}곳) → <b>서류평가 생략</b>, 발표평가로` : `신청 ${rows.length}곳 > 2배수(${a.recruit * 2}곳) → <b>서류평가</b> 진행`}</span></section>
      <div class="summary">${sum.map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div>
      <div class="box"><p class="meta">단계: ${STAGES.join(' → ')}</p><div class="scroll-x"><table class="stack apply">
        <tr><th>기업</th><th>서류(필수 ${DOCS.length}종)</th><th>현재 단계</th><th>평가표</th><th>평균(100)</th><th>결과</th><th></th></tr>
        ${rows.map(r => `<tr><td class="nm"><b>${esc(r.c.name)}</b>${r.virtual ? ' <span class="badge b-gray">가상</span>' : ''}</td>
          <td data-l="서류">${DOCS.filter(d => r.docs.includes(d)).length} / ${DOCS.length}${r.full ? ' <span class="good">✓</span>' : ''}</td>
          <td data-l="현재 단계">${stageTxt(r)}</td><td data-l="평가표">${r.forms.length}장</td><td data-l="평균(100)">${r.stage === 3 && r.scored ? `<b>${r.tot}</b>` : '-'}</td>
          <td data-l="결과">${r.stage < 3 ? '<span class="meta">진행 중</span>' : !r.scored ? '<span class="meta">평가 입력 전</span>' : r.tot < 70 ? '<span class="bad">기준 미달</span>' : `${r.rank}위 ${r.final ? '<span class="badge b-g">최종 선정</span>' : '<span class="badge b-gray">예비</span>'}`}</td>
          <td class="act"><button class="btn sm pri" data-eval="${r.c.id}">평가 입력</button></td></tr>`).join('')}</table></div></div>`;
    $('#apSel').onchange = e => { S.ap = e.target.value; save(); render(); };
    $('#recruit').onchange = e => { a.recruit = Math.max(1, Math.min(8, +e.target.value || 1)); save(); render(); };
    $$('[data-eval]').forEach(b => b.onclick = () => openEval(p, b.dataset.eval));
  }
  function openEval(p, cid) { // 기업별 평가 입력 레이어 (저장 버튼을 눌러야 반영)
    const { a, skipDoc } = calcApply(p), c = cById(cid);
    const docs = new Set(a.docs[cid] || []);
    const before = (a.evals[cid] || []).map(f => f.evaluator);
    const forms = (a.evals[cid] || []).map(f => ({ evaluator: f.evaluator, sign: f.sign, scores: Object.assign({}, f.scores) }));
    if (!forms.length) forms.push(emptyForm());
    let dp = !!a.dpass[cid];
    const m = $('#modal'); m.hidden = false;
    const read = () => { // 화면 입력값을 변수로 옮김
      $$('[data-fi]', m).forEach(el => {
        const f = forms[+el.dataset.fi], k = el.dataset.f;
        if (k === 'evaluator' || k === 'sign') f[k] = el.value;
        else { const mx = CRIT.find(x => x[0] === k)[2]; f.scores[k] = el.value === '' ? '' : Math.max(0, Math.min(mx, +el.value)); }
      });
    };
    const keyOf = el => !el ? null : el.dataset.fi !== undefined ? `[data-fi="${el.dataset.fi}"][data-f="${el.dataset.f}"]` : el.dataset.d ? `[data-d="${el.dataset.d}"]` : el.dataset.del ? `[data-del="${el.dataset.del}"]` : el.id ? '#' + el.id : null;
    const draw = (focusSel) => { // 다시 그려도 Tab 위치(포커스)를 잃지 않게 기억했다가 되돌림
      const keep = focusSel || (m.contains(document.activeElement) ? keyOf(document.activeElement) : null);
      const full = DOCS.every(d => docs.has(d)), scoreOpen = full && (skipDoc || dp);
      m.innerHTML = `<div style="max-width:720px"><div class="row sp"><h2>${esc(c.name)} 평가 입력</h2><button class="btn" id="mc">닫기</button></div>
        <p class="meta">${esc(p.name)}</p>
        <h3>① 제출서류</h3><div>${[...DOCS, 'IR 자료(선택)'].map(d => `<label style="display:block;margin:4px 0"><input type="checkbox" data-d="${d}" ${docs.has(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
        <p>${full ? '<span class="good">적정성 검토 통과</span>' : '<span class="bad">필수 서류가 모두 체크돼야 다음 단계로 가요</span>'}</p>
        <h3>② 서류평가</h3>${!full ? '<p class="meta">서류를 먼저 완료해 주세요.</p>' : skipDoc ? '<p class="meta">신청 기업 수가 2배수 이내라 생략돼요.</p>' : `<label><input type="checkbox" id="dp" ${dp ? 'checked' : ''}> 서류평가 통과</label>`}
        <h3 style="margin-top:16px">③ 발표평가 평가표 <span class="meta" style="font-weight:400">(평가위원별 1장, 평균으로 순위를 매겨요)</span></h3>
        ${scoreOpen ? forms.map((f, i) => `<div class="evalform"><div class="row sp"><b data-tot="${i}">평가표 ${i + 1} · 합계 ${formTotal(f)} / 100</b><button class="btn sm ghost" data-del="${i}">평가표 삭제</button></div>
          <div class="grid" style="grid-template-columns:1fr 1fr"><div><label>평가위원 (가명, 예: 위원A)</label><input type="text" data-fi="${i}" data-f="evaluator" value="${esc(f.evaluator)}" style="width:100%"></div>
          <div><label>서명 (가명 입력)</label><input type="text" data-fi="${i}" data-f="sign" value="${esc(f.sign)}" style="width:100%"></div></div>
          <div class="grid">${CRIT.map(([k, l, mx]) => `<div><label>${l} (0~${mx})</label><input type="number" class="score" min="0" max="${mx}" data-fi="${i}" data-f="${k}" value="${f.scores[k] ?? ''}" style="width:100%"></div>`).join('')}</div></div>`).join('') + '<button class="btn sm" id="addform">+ 평가표 추가</button>'
          : '<p class="meta">서류(및 서류평가)가 끝나면 입력할 수 있어요.</p>'}
        <p class="meta" id="evmsg" style="margin-top:12px">평가위원 이름은 실명 대신 가명을 써 주세요.</p>
        <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="mc2">취소</button><button class="btn pri" id="msave">저장</button></div></div>`;
      $$('[data-d]', m).forEach(i => i.onchange = () => { read(); i.checked ? docs.add(i.dataset.d) : docs.delete(i.dataset.d); draw(); });
      if ($('#dp', m)) $('#dp', m).onchange = e => { read(); dp = e.target.checked; draw(); };
      $$('[data-fi]', m).forEach(i => {
        const fix = () => { read(); const f = forms[+i.dataset.fi], t = $(`[data-tot="${i.dataset.fi}"]`, m); if (t) t.textContent = `평가표 ${+i.dataset.fi + 1} · 합계 ${formTotal(f)} / 100`; };
        i.oninput = fix;
        i.onchange = () => { fix(); const k = i.dataset.f; if (k !== 'evaluator' && k !== 'sign') i.value = forms[+i.dataset.fi].scores[k]; }; // 배점 넘는 점수는 최댓값으로 보여 줌
      });
      $$('[data-del]', m).forEach(b => b.onclick = () => { read(); forms.splice(+b.dataset.del, 1); draw(); });
      if ($('#addform', m)) $('#addform', m).onclick = () => { read(); forms.push(emptyForm()); draw(`[data-fi="${forms.length - 1}"][data-f="evaluator"]`); };
      $('#mc2', m).onclick = () => { m.hidden = true; };
      $('#mc', m).onclick = () => { m.hidden = true; };
      $('#msave', m).onclick = async () => {
        read();
        const used = forms.filter(f => f.evaluator.trim() || Object.keys(f.scores).length);
        const names = used.map(f => f.evaluator.trim());
        if (scoreOpen && used.some(f => !f.evaluator.trim())) { $('#evmsg').innerHTML = '<span class="bad">평가위원 이름(가명)을 입력해 주세요</span>'; return; }
        if (new Set(names).size !== names.length) { $('#evmsg').innerHTML = '<span class="bad">같은 평가위원 이름이 두 번 있어요</span>'; return; }
        used.forEach(f => { f.evaluator = f.evaluator.trim(); });
        a.docs[cid] = [...docs]; a.dpass[cid] = dp; a.evals[cid] = used; save();
        const complete = used.filter(formDone), removed = before.filter(n => !names.includes(n));
        const r = (complete.length || removed.length) ? await pushEvals(p.id, cid, complete, removed)
          : { msg: sb ? 'DB에는 보내지 않았어요: 서류 5종 체크 → 평가위원 이름 → 점수 4칸을 모두 채운 평가표만 저장돼요' : '' }; // 덜 채운 평가표는 브라우저에만 저장
        console.log('[평가 저장]', { supabase: !!sb, 완성된평가표: complete.length, 삭제: removed.length, 결과: r.msg });
        m.hidden = true; render(); toast(c.name + ' 평가를 저장했어요' + (r.msg ? ' · ' + r.msg : ''));
      };
      const back = keep && $(keep, m); // 기억한 칸으로 포커스 복원, 처음 열 때는 첫 칸
      (back || $('input, button', m)).focus();
    };
    draw();
  }

  // ---------- 스크랩 내보내기 (공고 ID와 시각만 담김) ----------
  function exportScraps() {
    const data = JSON.stringify({ scraps: S.scraps, scrapDate: S.scrapDate }, null, 2);
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = 'radar-scraps.json'; a.click(); } catch (e) { copy(data); }
  }

  // ---------- API 연동 (선택): server.js가 켜져 있을 때만 ----------
  const dfmt = s => s && String(s).length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : (s || '');
  // K-Startup 값 정리: 실제 응답은 여러 값을 쉼표로 잇고, 가운뎃점으로 'ㆍ'(한글 자모)를 씀
  const splitList = v => String(v || '').split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
  const SIDO = { 서울: '서울', 부산: '부산', 대구: '대구', 인천: '인천', 광주: '광주', 대전: '대전', 울산: '울산', 세종: '세종', 경기: '경기', 강원: '강원', 충청북: '충북', 충북: '충북', 충청남: '충남', 충남: '충남', 전라북: '전북', 전북: '전북', 전라남: '전남', 전남: '전남', 경상북: '경북', 경북: '경북', 경상남: '경남', 경남: '경남', 제주: '제주' };
  const normRegion = v => { // "대전광역시" → "대전", 여러 지역이면 첫 지역, 비면 전국
    const r = splitList(v)[0] || '전국'; if (r.includes('전국')) return '전국';
    const k = Object.keys(SIDO).find(k => r.startsWith(k)); return k ? SIDO[k] : r;
  };
  const normField = v => { // "기술개발(R&D)" → "기술개발", "시설ㆍ공간ㆍ보육" → "시설·공간" 처럼 샘플 분야 이름에 맞춤
    const f = String(v || '기타').replace(/&amp;/g, '&').replace(/[ㆍ・･]/g, '·').trim(); // 실제 응답에 기술개발(R&amp;D)처럼 엔티티가 섞여 옴
    const k = Object.keys(LOOK).find(k => f.startsWith(k) || f.startsWith(k.split('·')[0]));
    return k || f;
  };
  const stageOf = y => y.includes('예비') ? '예비창업자' : /^[1-3]년/.test(y) ? '3년미만' : /^([4-9]|10)년/.test(y) ? '7년미만' : null; // 10년미만 공고도 7년 미만 기업은 신청 가능
  function mapApi(it) {
    const name = String(it.biz_pbanc_nm || it.intg_pbanc_biz_nm || '(이름 없음)').replace(/&amp;/g, '&');
    const stages = [...new Set(splitList(it.biz_enyy).map(stageOf).filter(Boolean))];
    const targets = splitList(it.aply_trgt);
    return {
      id: 'K' + (it.pbanc_sn || Math.random().toString(36).slice(2, 8)), name, field: normField(it.supt_biz_clsfc), region: normRegion(it.supt_regin),
      stage: stages.join(', ') || '7년미만', stages: stages.length ? stages : ['7년미만'],
      target: targets.join(', ') || '일반인', targets: targets.length ? targets : ['일반인'],
      start: dfmt(it.pbanc_rcpt_bgng_dt), end: dfmt(it.pbanc_rcpt_end_dt), org: it.pbanc_ntrp_nm || '-',
      keywords: [...new Set(name.split(/[\s·ㆍ,/()]+/).filter(w => w.length >= 2))].slice(0, 5), desc: String(it.pbanc_ctnt || '').replace(/\s+/g, ' ').slice(0, 90),
      search: [it.pbanc_ctnt, it.aply_trgt_ctnt, it.prfn_matr].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 2000), // 매칭용 본문
      url: /^https?:\/\//.test(it.detl_pg_url || '') ? it.detl_pg_url : '' // 공고 상세 링크 (http/https만 허용)
    };
  }
  async function loadLive() {
    if (!(CFG.USE_API || location.hostname === 'localhost')) return;
    try {
      const r = await fetch('/api/programs'), j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      const list = j.data.map(mapApi).filter(p => p.start && p.end);
      if (!list.length) throw new Error('받아 온 공고가 없어요');
      P = list; liveNote = { ok: true, text: `K-Startup 실시간 공고 ${list.length}건` };
      console.log('받아 온 공고 3건:', list.slice(0, 3).map(p => `${p.name} (마감 ${p.end})`));
    } catch (e) { liveNote = { ok: false, text: '실시간 공고를 못 받아 왔어요. ' + (e.message || '서버를 확인해 주세요') }; }
    render();
  }

  // ---------- 모달 닫기 · 라우팅 ----------
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#mc') && $('#mc').click(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) $('#mc') && $('#mc').click(); });
  document.addEventListener('keydown', e => { // 모달이 열려 있으면 Tab·Shift+Tab이 모달 안에서만 돌게 함
    const m = $('#modal'); if (e.key !== 'Tab' || m.hidden) return;
    const els = $$('input, button, select, textarea, a[href], [tabindex]:not([tabindex="-1"])', m).filter(el => !el.disabled && el.offsetParent !== null);
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1], cur = document.activeElement;
    if (!m.contains(cur)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  });
  const closeMenu = () => { $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); $('#burger').setAttribute('aria-label', '메뉴 열기'); };
  $('#burger').onclick = e => { e.stopPropagation(); const open = $('#nav').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', open); $('#burger').setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기'); };
  document.addEventListener('click', e => { if (!e.target.closest('#nav')) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  $$('#nav button').forEach(b => b.onclick = () => { closeMenu(); S.view = b.dataset.view; save(); render(); scrollTo(0, 0); });
  $('#home').onclick = e => { e.preventDefault(); closeMenu(); S.view = 'radar'; save(); render(); };
  function render() {
    const v = S.view === 'detail' ? 'radar' : S.view;
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    ({ radar: viewRadar, detail: viewDetail, status: viewStatus, apply: viewApply, history: viewHistory }[S.view] || (() => { S.view = 'radar'; viewRadar(); }))(); // 다른 샘플에서 저장된 알 수 없는 화면 이름이면 레이더로
    renderBar(); syncPill(); favCount();
  }
  let lastFav = -1;
  function favCount() { // 헤더 하트: 스크랩(즐겨찾기) 개수
    const n = Object.keys(S.scraps).filter(byId).length, b = $('#fav');
    $('#favn').textContent = n; b.classList.toggle('has', n > 0);
    if (lastFav >= 0 && n !== lastFav) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    lastFav = n;
  }
  $('#fav').onclick = () => { // 누르면 스크랩한 공고만 모아 보기
    S.view = 'radar'; S.summary = 'all'; S.scrapOnly = true; S.q = ''; S.filters = {}; S.range = 'all'; S.kwOn = false; showFilter = false;
    save(); render(); scrollTo(0, 0);
  };
  render();
  loadLive();
})();
