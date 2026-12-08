/* 창업 지원사업 레이더 — 화면 동작 (HTML/CSS/JS만 사용, 설치 불필요) */
(function () {
  'use strict';
  const D = window.RADAR_DATA;
  const P = D.programs, C = D.startups, HOL = new Set(D.holidays.map(h => h.date));
  const KEY = 'radar:v1';
  const DIMS = [
    { k: 'region', label: '지역', get: p => p.region },
    { k: 'field', label: '지원 분야', get: p => p.field },
    { k: 'stage', label: '창업 단계', get: p => p.stage },
    { k: 'target', label: '신청 대상', get: p => p.target },
    { k: 'org', label: '주관기관', get: p => p.org, scroll: true },
    { k: 'status', label: '접수 상태', get: p => status(p) }
  ];
  const RANGES = [['all', '전체 기간', null], ['week', '이번 주(7일 안)', 7], ['2w', '2주 안', 14], ['month', '한 달 안', 30], ['custom', '직접 날짜 고르기', null]];
  const DOCS = ['신청서', '사업계획서', '사업자등록증', '재무제표', '개인정보 동의서'];
  // 발표평가표(샘플: 평가서류2026.hwpx) — [평가항목, 배점, [[키, 세부 평가항목, 배점], ...]]
  const SHEET = [
    ['사회적 가치창출', 35, [['s1', '사회적 미션의 구체성과 차별성', 10], ['s2', '중요성과 범위(중요성과 시급성, 가치창출 경험)', 10], ['s3', '사회적 가치 가능성(해결방법 구현 가능성, 협업 및 협력 체계)', 15]]],
    ['경제적 가치창출', 35, [['e1', '사업의 혁신성(기술, 사업모델)', 15], ['e2', '사업의 수익성(수익창출 계획 달성 가능성, 매출/수익)', 10], ['e3', '사업의 성장 가능성(시장잠재력, 사업영역 확장)', 10]]],
    ['팀 역량', 20, [['t1', '대표자의 전문성 및 기업가 정신', 10], ['t2', '팀원의 구성 및 역할 분담', 10]]],
    ['참여도', 10, [['p1', '교육의 필요성 및 참여 의지', 10]]]
  ];
  const CRIT = SHEET.flatMap(([, , items]) => items); // [키, 세부 항목, 배점]
  const PASS = 70; // 평균 70점 이상이면 순위 집계
  const STAGES = ['신청서류 확인', '적정성 검토', '서류평가', '발표평가', '최종 선정'];

  // ---------- 저장소(로컬 스토리지) ----------
  const defaults = () => ({
    keywords: [], kwOn: true, scraps: {}, q: '', filters: {}, range: 'all', from: '', to: '', scrapOnly: false,
    hideClosed: false, sort: 'recent', summary: 'all', compare: [], history: [], sel: {}, msg: {}, notified: {}, cmemo: {}, apps: {}, view: 'radar', detail: null, tab: 'prog', ap: null,
    companies: [], check: {}, // companies: 맞춤 공고 기준 입주기업 id 목록(N개), check: 공고별 신청 준비 체크리스트
    manual: {}, customC: [] // manual: 공고별 수동 매칭 { 공고id: { 기업id: { reason, by, at } } }, customC: 직접 등록한 기업
  });
  let S = defaults();
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 저장소 사용 불가 시 메모리만 사용 */ }
  if (typeof S.company === 'string') { if (S.company && !S.companies.length) S.companies = [S.company]; delete S.company; }
  if (!Array.isArray(S.companies)) S.companies = [];
  if (!Array.isArray(S.customC)) S.customC = [];
  S.customC.forEach(c => { if (!C.some(x => x.id === c.id)) C.push(c); }); // 직접 등록한 기업을 입주기업 목록에 합침
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 무시 */ } };
  let showFilter = false;
  // 페이지네이션: 한 페이지 30건, 검색·필터·정렬이 바뀌면 1페이지로
  const PER = 30;
  let page = 1, pageKey = '';


  // ---------- 날짜 유틸(한국 날짜 기준) ----------
  const kstToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const dn = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
  const fromDn = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const today = () => kstToday();
  const dday = p => dn(p.end) - dn(today());
  // ---------- 마지막 방문일 · NEW 공고 ----------
  // lastVisit: 가장 최근에 레이더를 연 날짜, prevVisit: 오늘 이전의 마지막 방문일(NEW 기준)
  // 같은 날 새로고침해도 NEW 기준은 그대로이고, 날짜가 바뀌어 처음 열 때만 기준이 넘어감
  // 처음 연 경우에는 기준일이 없어서 7일 전을 기준으로 삼음
  if (S.lastVisit !== today()) { S.prevVisit = S.lastVisit || fromDn(dn(today()) - 7); S.lastVisit = today(); }
  if (!S.prevVisit) S.prevVisit = fromDn(dn(today()) - 7);
  save();
  const isNew = p => p.start > S.prevVisit && p.start <= today(); // 지난 방문 이후 접수가 시작된 공고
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
  function toast(m, ms = 2200) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('복사했어요');
  }
  const byId = id => P.find(p => p.id === id);
  const cById = id => C.find(c => c.id === id);
  const now = () => new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });

  // ---------- 매칭 ----------
  function matches(p) { // 자동: 지역(전국은 모두)·창업 단계가 같고 키워드 1개 이상 겹침 / 수동: 담당자가 직접 등록
    const man = S.manual[p.id] || {};
    return C.map(c => {
      const common = c.keywords.filter(k => p.keywords.includes(k));
      const okRegion = p.region === '전국' || p.region === c.region;
      const auto = okRegion && p.stage === c.stage && common.length > 0;
      return auto ? { c, common } : man[c.id] ? { c, common, manual: man[c.id] } : null;
    }).filter(Boolean);
  }
  const REGIONS = [...new Set([...C.map(c => c.region), ...P.map(p => p.region)])].filter(r => r !== '전국');
  const STAGE_OPTS = [...new Set([...C.map(c => c.stage), ...P.map(p => p.stage)])];
  let manOpen = false; // 수동 등록 폼 열림 여부
  const nKey = (pid, cid) => pid + '|' + cid;
  // ---------- 구글 시트 연결 ----------
  // js/config.js의 SHEET_DEPLOY_ID(Apps Script 웹 앱 배포 ID)가 비어 있으면 이 브라우저에만 저장함
  const sheetUrl = () => { const id = ((window.RADAR_CONFIG || {}).SHEET_DEPLOY_ID || '').trim(); return id ? `https://script.google.com/macros/s/${id}/exec` : ''; };
  async function syncSheet(p, c) {
    const url = sheetUrl();
    if (!url) return '시트 미연결: 이 브라우저에만 저장';
    const m = S.cmemo[nKey(p.id, c.id)];
    const row = { company: c.name, field: c.field, memo: m ? m.text : '' }; // 작성일시는 시트 쪽 코드가 저장한 때로 채움
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(row) });
      const r = await res.json();
      return r.ok ? '시트에 ' + (r.result === 'updated' ? '수정했어요' : '저장했어요') : '시트 저장 실패: ' + (r.error || '알 수 없는 오류');
    } catch (e) { return '시트 저장 실패: 배포 ID와 접근 권한을 확인해 주세요'; }
  }
  // 평가표 저장: 데이터베이스(Supabase)에 평가위원별 한 줄. 주소·공개용 키가 비어 있으면 이 브라우저에만 저장
  const sb = (() => { const c = window.RADAR_CONFIG || {}; return c.SUPABASE_URL && c.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY) : null; })();
  async function syncEvals(p, c, evs, before) { // before: 저장 전 평가위원 이름들(지워진 사람은 delete)
    if (!sb) return '데이터베이스 미연결: 이 브라우저에만 저장';
    const keep = new Set(evs.map(e => e.name)), gone = before.filter(n => !keep.has(n));
    const rows = evs.filter(evalDone).map(e => ({ program_id: String(p.id), company_id: String(c.id), company_name: c.name, evaluator: e.name, org: e.org || null, title: e.title || null, eval_date: e.date || null, scores: e.scores, total: total(e.scores), opinion: e.opinion || null, updated_at: new Date().toISOString() }));
    if (!rows.length && !gone.length) return '보낼 평가표가 없어요. 먼저 [평가표 추가]를 눌러 주세요';
    try {
      if (rows.length) { const r = await sb.from('evaluations').upsert(rows, { onConflict: 'program_id,company_id,evaluator' }); if (r.error) throw r.error; }
      // 삭제 확인: RLS에 삭제 권한이 없으면 오류 없이 0줄만 지워지므로, 지운 줄 수를 직접 확인함
      const failed = [];
      for (const n of gone) {
        const key = { program_id: String(p.id), company_id: String(c.id), evaluator: n };
        const ex = await sb.from('evaluations').select('id', { count: 'exact', head: true }).match(key);
        if (ex.error) throw ex.error;
        if (!ex.count) continue; // DB에 올라간 적 없는 평가표는 지울 것이 없음
        const r = await sb.from('evaluations').delete({ count: 'exact' }).match(key);
        if (r.error) throw r.error;
        if (!r.count) failed.push(n);
      }
      if (failed.length) return `데이터베이스 일부 실패: ${failed.join(', ')} 위원 평가표가 DB에서 지워지지 않았어요(삭제 권한 없음). 관리자에게 삭제를 요청해 주세요`;
      return '데이터베이스에 저장했어요';
    } catch (e) { console.error('[평가 저장] 실패', e && e.message); return '데이터베이스 저장 실패: ' + (e.message || '주소와 키를 확인해 주세요'); }
  }
  // ---------- 신청 준비 체크리스트 ----------
  const CK_SUGGEST = ['사업계획서', '증빙서류', '추천서'];
  const ckList = pid => S.check[pid] || [];
  const ckPct = pid => { const l = ckList(pid); return l.length ? Math.round(l.filter(x => x.done).length / l.length * 100) : 0; };
  function ckBarHtml(pid, small) { // 진행률 막대(카드용 small)
    const l = ckList(pid); if (!l.length) return '';
    const n = l.filter(x => x.done).length, pct = ckPct(pid);
    return `<div class="ck-prog ${small ? 'sm' : ''} ${pct === 100 ? 'full' : ''}" title="신청 준비 ${n}/${l.length}">
      <span class="ck-label">신청 준비 ${n}/${l.length}</span><span class="ck-track"><i style="width:${pct}%"></i></span><b>${pct}%</b></div>`;
  }
  const isDone = (pid, cid) => !!S.notified[nKey(pid, cid)];
  const doneThisWeek = () => Object.entries(S.notified).filter(([, v]) => inWeek(v.date));

  // ---------- 목록 필터링 ----------
  function passes(p, skip) {
    if (skip !== 'status-only') {
      for (const d of DIMS) {
        if (d.k === skip) continue;
        const sel = S.filters[d.k] || [];
        if (sel.length && !sel.includes(d.get(p))) return false;
      }
    }
    return true;
  }
  function inRange(p, r) {
    const d = dday(p);
    if (r === 'all') return true;
    if (r === 'custom') return (!S.from || p.end >= S.from) && (!S.to || p.end <= S.to);
    const lim = RANGES.find(x => x[0] === r)[2];
    return d >= 0 && d <= lim;
  }
  // 선택한 입주기업 중 이 공고에 맞는 기업 목록
  const pickedFor = p => matches(p).filter(m => S.companies.includes(m.c.id)).map(m => m.c);
  const pickedNames = () => S.companies.map(cById).filter(Boolean).map(c => c.name);
  function visible() {
    const q = S.q.trim().toLowerCase();
    let list = P.filter(p => {
      if (S.summary === 'new' ? !isNew(p) : (S.summary !== 'all' && status(p) !== S.summary)) return false;
      if (!passes(p)) return false;
      if (!inRange(p, S.range)) return false;
      if (S.scrapOnly && !S.scraps[p.id]) return false;
      if (S.hideClosed && status(p) === '마감') return false;
      if (S.kwOn && S.keywords.length && !S.keywords.some(k => (p.name + ' ' + p.keywords.join(' ') + ' ' + p.desc).toLowerCase().includes(k.toLowerCase()))) return false; // 관심 키워드 중 하나라도 들어 있는 공고만
      if (S.companies.length && !pickedFor(p).length) return false; // 선택 기업 중 한 곳이라도 맞는 공고만
      const hay = (p.name + ' ' + p.keywords.join(' ') + ' ' + p.desc).toLowerCase();
      if (q && !hay.includes(q)) return false;
      return true;
    });
    const closedLast = (a, b) => (dday(a) < 0) - (dday(b) < 0);
    if (S.sort === 'recent') list.sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
    if (S.sort === 'deadline') list.sort((a, b) => closedLast(a, b) || dday(a) - dday(b));
    if (S.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (S.companies.length) list.sort((a, b) => closedLast(a, b) || dday(a) - dday(b) || a.id.localeCompare(b.id)); // 기업 선택 시 마감 빠른 순 고정
    return list;
  }

  // ---------- 화면: 레이더 ----------
  // 비교 체크박스·별 아이콘을 같은 크기(20×20) SVG로 그림
  const ICO = {
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    boxOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="currentColor" stroke="currentColor" stroke-width="1.8"/><path d="M7.5 12.2l3 3 6-6.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    starOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  };
  function cardHtml(p) {
    const d = dday(p), st = status(p);
    const cls = st === '마감' ? 'b-gray' : d <= 3 ? 'b-red' : d <= 7 ? 'b-oc' : 'b-g';
    const sc = !!S.scraps[p.id], cp = S.compare.includes(p.id);
    const ms = matches(p), mMan = ms.filter(m => m.manual).length; // 매칭 입주기업 수(자동+수동)
    return `<article class="card ${sc ? 'scrapped' : ''}" tabindex="0" data-open="${p.id}">
      <div class="acts">
        <button class="icon cmp ${cp ? 'on' : ''}" data-cmp="${p.id}" title="비교 담기" aria-label="비교 담기" aria-pressed="${cp}">${cp ? ICO.boxOn : ICO.box}</button>
        <button class="icon ${sc ? 'on' : ''}" data-scrap="${p.id}" title="스크랩" aria-label="스크랩" aria-pressed="${sc}">${sc ? ICO.starOn : ICO.star}</button>
      </div>
      <h3>${esc(p.name)}</h3>
      <div class="mcount ${ms.length ? '' : 'zero'}" title="${ms.length ? '매칭 입주기업: ' + esc(ms.map(m => m.c.name).join(', ')) : '매칭 입주기업 없음'}">🏢 매칭 기업 <b>${ms.length}</b>곳${mMan ? ` <span class="meta">(수동 ${mMan})</span>` : ''}</div>
      <div><span class="badge ${cls}">${ddayLabel(p)}</span> <span class="badge">${st}</span> ${isNew(p) ? '<span class="badge b-new">NEW</span>' : ''} ${S.notified && Object.keys(S.notified).some(k => k.startsWith(p.id + '|')) ? '<span class="badge b-g">안내함</span>' : ''}</div>
      <div class="meta">${esc(p.org)} · ${esc(p.region)} · ${esc(p.stage)}</div>
      <div><span class="tag">${esc(p.field)}</span> <span class="tag">${esc(p.target)}</span></div>
      <div class="meta">접수 ${md(p.start)} ~ ${md(p.end)}</div>
      <div class="meta">준비 마감 <b>${md(prepDeadline(p))}</b> <small>(주말·공휴일 제외 3영업일 전)</small></div>
      <div>${esc(p.desc)}</div>
      ${S.companies.length ? `<div class="fit">🏢 ${pickedFor(p).map(c => esc(c.name)).join(', ')}</div>` : ''}
      ${ckBarHtml(p.id, true)}
    </article>`;
  }
  function chipsHtml() {
    const c = [];
    S.companies.forEach(id => cById(id) && c.push(['company', id, '입주기업: ' + cById(id).name]));
    if (S.summary === 'new') c.push(['summary', '', '새 공고만']);
    if (S.q) c.push(['q', '', '검색: ' + S.q]);
    DIMS.forEach(d => (S.filters[d.k] || []).forEach(v => c.push(['f', d.k + '\u0001' + v, d.label + ': ' + v])));
    if (S.range !== 'all') c.push(['range', '', '마감: ' + (S.range === 'custom' ? `${S.from || '…'} ~ ${S.to || '…'}` : RANGES.find(r => r[0] === S.range)[1])]);
    if (S.scrapOnly) c.push(['scrapOnly', '', '스크랩만']);
    if (S.hideClosed) c.push(['hideClosed', '', '마감 숨김']);
    return c.map(([t, v, l]) => `<span class="chip">${esc(l)}<button data-chip="${t}" data-v="${esc(v)}" aria-label="조건 지우기">×</button></span>`).join('');
  }
  function filterHtml() {
    const boxes = DIMS.map(d => {
      const vals = [...new Set(P.map(d.get))].sort((a, b) => a.localeCompare(b, 'ko'));
      const sel = S.filters[d.k] || [];
      return `<fieldset class="${d.scroll ? 'scroll' : ''}"><legend>${d.label}</legend>${vals.map(v => `<label><input type="checkbox" data-f="${d.k}" value="${esc(v)}" ${sel.includes(v) ? 'checked' : ''}>${esc(v)} <span class="cnt">(${P.filter(p => d.get(p) === v).length})</span></label>`).join('')}</fieldset>`;
    }).join('');
    const opts = RANGES.map(([k, l]) => `<option value="${k}" ${S.range === k ? 'selected' : ''}>${l}${k !== 'custom' ? ` (${P.filter(p => inRange(p, k)).length})` : ''}</option>`).join('');
    return `<div class="filters"><div class="fgrid">${boxes}</div>
      <div class="row" style="margin-top:16px"><label>마감 기간 <select id="range">${opts}</select></label>
      ${S.range === 'custom' ? `<input type="date" id="from" value="${S.from}"> ~ <input type="date" id="to" value="${S.to}">` : ''}</div>
      <div class="row sp" style="margin-top:16px;border-top:1px solid var(--line);padding-top:8px">
        <label><input type="checkbox" id="scrapOnly" ${S.scrapOnly ? 'checked' : ''}> 스크랩한 공고만 보기 (${Object.keys(S.scraps).length})</label>
        <button class="btn sm" id="resetF">초기화</button></div></div>`;
  }
  function viewRadar() {
    const all = visible();
    const key = JSON.stringify([S.companies, S.q, S.filters, S.range, S.from, S.to, S.scrapOnly, S.hideClosed, S.sort, S.summary]);
    if (key !== pageKey) { page = 1; pageKey = key; }
    const pages = Math.max(1, Math.ceil(all.length / PER));
    if (page > pages) page = pages;
    const list = all.slice((page - 1) * PER, page * PER);
    const cnt = k => P.filter(p => k === 'all' || (k === 'new' ? isNew(p) : status(p) === k)).length;
    const sums = [['all', '전체 공고'], ['new', '새 공고'], ['접수 중', '접수 중'], ['접수 예정', '접수 예정'], ['마감', '마감']];
    app.innerHTML = `
      <div class="summary s5">${sums.map(([k, l]) => `<button class="sum ${S.summary === k ? 'on' : ''}" data-sum="${k}" ${k === 'new' ? `title="${S.prevVisit} 이후 접수가 시작된 공고"` : ''}><span>${l}${k === 'new' ? `<small>${md(S.prevVisit)} 이후</small>` : ''}</span><b>${cnt(k)}<small>건</small></b></button>`).join('')}</div>
      <section class="box">
        <div class="row">
          <div class="cpick"><button type="button" class="btn ${S.companies.length ? 'picked' : ''}" id="cpBtn" aria-haspopup="dialog" aria-expanded="false">🏢 입주기업 ${S.companies.length ? `<b class="cp-n">${S.companies.length}</b>` : '전체'} <span class="arrow">▾</span></button>
            <div class="cp-layer" id="cpLayer" role="dialog" aria-label="입주기업 선택" hidden></div></div>
          <input type="text" id="q" placeholder="공고명·키워드·지원 내용 검색" value="${esc(S.q)}">
          <button class="btn ${showFilter ? 'open' : ''}" id="fToggle">상세 필터 <span class="arrow">▾</span></button>
          <button class="btn pri" id="qGo">검색</button></div>
        <div class="row kwrow"><span class="meta">관심 키워드</span>${S.keywords.map(k => `<span class="chip">${esc(k)}<button data-kwdel="${esc(k)}" aria-label="${esc(k)} 키워드 지우기">×</button></span>`).join('')}
          <input type="text" id="kwIn" placeholder="예: 로봇" aria-label="관심 키워드 입력"><button class="btn sm" id="kwAdd">추가</button>
          ${S.keywords.length ? `<label><input type="checkbox" id="kwOn" ${S.kwOn ? 'checked' : ''}> 관심 키워드만 보기</label>` : ''}</div>
        ${showFilter ? filterHtml() : ''}
        <div class="chips">${chipsHtml()}</div>
      </section>
      <div class="row sp"><h2 id="listTop">총 ${all.length}건 <span class="meta">${today()}</span>${S.companies.length ? ` <span class="badge b-g">입주기업 ${S.companies.length}곳 맞춤 · 마감 빠른 순</span> <button class="btn sm" id="dlPack">⬇ 기업별 공고 파일 (${S.companies.length})</button>` : ''}</h2>
        <div class="row"><label><input type="checkbox" id="hideClosed" ${S.hideClosed ? 'checked' : ''}> 마감 공고 숨기기</label>
        <label>정렬 <select id="sort" ${S.companies.length ? 'disabled title="입주기업을 고르면 마감 빠른 순으로 보여요"' : ''}>${[['recent', '최근 접수 시작순'], ['deadline', '마감 임박순'], ['name', '공고명 가나다순']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <div class="cards" style="margin-top:8px">${list.length ? list.map(cardHtml).join('') : `<div class="empty">${S.companies.length ? esc(pickedNames().join(', ')) + '에 맞는 공고가 없어요. 지역·창업 단계·키워드가 함께 맞아야 보여요.' : '조건에 맞는 공고가 없어요. 검색어나 선택한 조건을 줄여 보세요.'}</div>`}</div>
      ${pagerHtml(pages, all.length)}`;
    bindRadar();
  }
  function pagerHtml(pages, total) { // 하단 페이지 번호
    if (!total) return '';
    const nums = Array.from({ length: pages }, (_, i) => i + 1)
      .map(n => `<button class="pg ${n === page ? 'on' : ''}" data-page="${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('');
    return `<nav class="pager" aria-label="페이지">
      <button class="pg" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="이전 페이지">‹ 이전</button>${nums}
      <button class="pg" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''} aria-label="다음 페이지">다음 ›</button>
      <span class="meta">${(page - 1) * PER + 1}–${Math.min(page * PER, total)} / ${total}건</span></nav>`;
  }
  function bindRadar() {
    const rerender = () => { save(); render(); };
    bindCompanyLayer(rerender);
    const addKw = () => { const v = $('#kwIn').value.trim(); if (!v) return; if (!S.keywords.includes(v)) S.keywords.push(v); S.kwOn = true; rerender(); };
    $('#kwAdd').onclick = addKw;
    $('#kwIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addKw(); } };
    $$('[data-kwdel]').forEach(b => b.onclick = () => { S.keywords = S.keywords.filter(k => k !== b.dataset.kwdel); rerender(); });
    if ($('#kwOn')) $('#kwOn').onchange = e => { S.kwOn = e.target.checked; rerender(); };
    if ($('#dlPack')) $('#dlPack').onclick = () => { // 선택 기업마다 파일 1개(공고문+신청서 양식)
      const cs = S.companies.map(cById).filter(Boolean); let n = 0;
      cs.forEach((c, i) => setTimeout(() => { if (dlCompanyPack(c)) n++; if (i === cs.length - 1) toast(`기업별 공고 파일 ${n}개를 내려받았어요`); }, i * 400));
    };
    $$('[data-page]').forEach(b => b.onclick = () => { page = +b.dataset.page; render(); $('#listTop').scrollIntoView({ behavior: 'smooth' }); });
    const go = () => { S.q = $('#q').value; rerender(); };
    $$('[data-sum]').forEach(b => b.onclick = () => { // 다른 조건은 풀고 해당 상태만 보여 줌
      S.summary = b.dataset.sum; S.q = ''; S.filters = {}; S.range = 'all'; S.scrapOnly = false; S.hideClosed = false; S.kwOn = false; rerender();
    });
    $('#qGo').onclick = go;
    $('#q').onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#fToggle').onclick = () => { showFilter = !showFilter; render(); };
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
    if ($('#resetF')) $('#resetF').onclick = resetFilters;
    $$('[data-chip]').forEach(b => b.onclick = () => {
      const t = b.dataset.chip;
      if (t === 'company') S.companies = S.companies.filter(x => x !== b.dataset.v);
      else if (t === 'summary') S.summary = 'all';
      else if (t === 'q') S.q = '';
      else if (t === 'f') { const [k, v] = b.dataset.v.split('\u0001'); S.filters[k] = (S.filters[k] || []).filter(x => x !== v); if (!S.filters[k].length) delete S.filters[k]; }
      else if (t === 'range') { S.range = 'all'; S.from = S.to = ''; }
      else S[t] = false;
      rerender();
    });
    bindCards();
  }
  // ---------- 입주기업 N개 선택 레이어 ----------
  function bindCompanyLayer(rerender) {
    const btn = $('#cpBtn'), layer = $('#cpLayer');
    let draft = [...S.companies], q = '';
    const fitCnt = id => P.filter(p => matches(p).some(m => m.c.id === id)).length;
    const draw = () => {
      const list = C.filter(c => !q || (c.name + c.field + c.region).toLowerCase().includes(q.toLowerCase()));
      layer.innerHTML = `<div class="cp-head"><b>입주기업 선택</b><span class="meta">${draft.length}곳 선택 · 맞는 공고를 마감 빠른 순으로 보여요</span></div>
        <input type="text" id="cpQ" placeholder="기업명·분야·지역 검색" value="${esc(q)}">
        <ul class="cp-list">${list.map(c => `<li><label><input type="checkbox" data-cp="${c.id}" ${draft.includes(c.id) ? 'checked' : ''}>
          <span class="cp-name">${esc(c.name)}</span><span class="meta">${esc(c.field)} · ${esc(c.region)} · ${esc(c.stage)}</span><span class="cp-fit">${fitCnt(c.id)}건</span></label></li>`).join('') || '<li class="meta" style="padding:12px">검색 결과가 없어요</li>'}</ul>
        <div class="cp-foot"><button class="btn sm" id="cpAll">전체 선택</button><button class="btn sm" id="cpNone">선택 해제</button><span style="flex:1"></span>
          <button class="btn sm" id="cpClose">닫기</button><button class="btn sm pri" id="cpApply">${draft.length ? draft.length + '곳 ' : ''}적용</button></div>`;
      $$('[data-cp]', layer).forEach(i => i.onchange = () => { draft = i.checked ? [...draft, i.dataset.cp] : draft.filter(x => x !== i.dataset.cp); draw(); });
      const qi = $('#cpQ', layer); qi.oninput = e => { q = e.target.value; const pos = e.target.selectionStart; draw(); const n = $('#cpQ', layer); n.focus(); n.setSelectionRange(pos, pos); };
      $('#cpAll', layer).onclick = () => { draft = [...new Set([...draft, ...list.map(c => c.id)])]; draw(); };
      $('#cpNone', layer).onclick = () => { draft = []; draw(); };
      $('#cpClose', layer).onclick = close;
      $('#cpApply', layer).onclick = () => { S.companies = C.map(c => c.id).filter(id => draft.includes(id)); S.summary = 'all'; close(); rerender(); };
    };
    const outside = e => { if (!layer.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
    const esc_ = e => { if (e.key === 'Escape') { close(); btn.focus(); } };
    function open() { draft = [...S.companies]; q = ''; draw(); layer.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('open'); $('#cpQ', layer).focus();
      setTimeout(() => document.addEventListener('mousedown', outside)); document.addEventListener('keydown', esc_); }
    function close() { layer.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('open'); document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc_); }
    btn.onclick = () => (layer.hidden ? open() : close());
  }
  function resetFilters() { S.companies = []; S.q = ''; S.filters = {}; S.range = 'all'; S.from = S.to = ''; S.scrapOnly = false; S.hideClosed = false; S.summary = 'all'; save(); render(); }
  function bindCards(root = app) {
    $$('[data-open]', root).forEach(c => {
      c.onclick = () => openDetail(c.dataset.open);
      c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) openDetail(c.dataset.open); };
    });
    $$('[data-scrap]', root).forEach(b => b.onclick = e => { e.stopPropagation(); toggleScrap(b.dataset.scrap); });
    $$('[data-cmp]', root).forEach(b => b.onclick = e => { e.stopPropagation(); toggleCmp(b.dataset.cmp); });
  }
  function toggleScrap(id) { if (S.scraps[id]) delete S.scraps[id]; else S.scraps[id] = now(); S.scrapDate = S.scrapDate || {}; if (S.scraps[id]) S.scrapDate[id] = today(); else delete S.scrapDate[id]; save(); render(); }
  const scrapDay = id => (S.scrapDate || {})[id];

  // ---------- 비교 ----------
  function toggleCmp(id) {
    if (S.compare.includes(id)) S.compare = S.compare.filter(x => x !== id);
    else if (S.compare.length >= 3) { toast('3개까지 비교할 수 있어요'); return; }
    else S.compare.push(id);
    save(); render();
  }
  function renderBar() {
    const bar = $('#comparebar');
    bar.hidden = !S.compare.length;
    if (!S.compare.length) return;
    bar.innerHTML = `<b>비교 ${S.compare.length}/3</b>${S.compare.map(id => `<span class="chip">${esc(byId(id).name)}<button data-cx="${id}" aria-label="빼기">×</button></span>`).join('')}
      <span style="flex:1"></span><button class="btn open" id="cmpGo" ${S.compare.length < 2 ? 'disabled' : ''}>비교하기</button>`;
    $$('[data-cx]', bar).forEach(b => b.onclick = () => toggleCmp(b.dataset.cx));
    $('#cmpGo').onclick = () => { S.history.unshift({ at: now(), ids: [...S.compare] }); S.history = S.history.slice(0, 30); save(); openCompare([...S.compare], true); };
  }
  function openCompare(ids, clearOnClose) {
    const ps = ids.map(byId).filter(Boolean);
    const rows = [['지원 분야', p => p.field], ['신청 대상', p => p.target], ['창업 단계', p => p.stage], ['지역', p => p.region], ['접수 기간', p => `${p.start} ~ ${p.end}`], ['마감까지', p => ddayLabel(p)], ['지원 내용', p => p.desc]];
    $('#modal').hidden = false;
    $('#modal').innerHTML = `<div><div class="row sp"><h2>공고 비교</h2><button class="btn" id="mc">닫기</button></div>
      <div class="scroll-x"><table><tr><th></th>${ps.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr>
      ${rows.map(([l, f]) => { const v = ps.map(f), diff = new Set(v).size > 1; return `<tr><th>${l}</th>${v.map(x => `<td class="${diff ? 'diff' : ''}">${esc(x)}</td>`).join('')}</tr>`; }).join('')}</table></div>
      <p class="meta">노란 칸은 서로 다른 항목이에요.</p></div>`;
    $('#mc').onclick = () => { $('#modal').hidden = true; if (clearOnClose) { S.compare = []; save(); render(); } };
  }
  // ---------- 화면: 북마크(스크랩한 공고 모아 보기) ----------
  function viewBookmark() {
    const ids = Object.keys(S.scraps).filter(byId);
    const sort = S.bmSort || 'deadline', hide = !!S.bmHide;
    let list = ids.map(byId).filter(p => !hide || status(p) !== '마감');
    const closedLast = (a, b) => (dday(a) < 0) - (dday(b) < 0);
    if (sort === 'deadline') list.sort((a, b) => closedLast(a, b) || dday(a) - dday(b));
    if (sort === 'saved') list.sort((a, b) => String(S.scraps[b.id]).localeCompare(String(S.scraps[a.id])));
    if (sort === 'prep') list.sort((a, b) => ckPct(a.id) - ckPct(b.id) || dday(a) - dday(b));
    const soon = ids.map(byId).filter(p => dday(p) >= 0 && dday(p) <= 7).length;
    const ready = ids.filter(id => ckList(id).length && ckPct(id) === 100).length;
    app.innerHTML = `
      <div class="row sp"><div><h1>북마크</h1><p class="sub">☆를 눌러 담은 공고를 모아 봐요. 카드의 ★를 다시 누르면 북마크에서 빠져요.</p></div></div>
      <div class="summary">
        <div class="sum" style="--orb:var(--sky)"><span>북마크</span><b>${ids.length}<small>건</small></b></div>
        <div class="sum" style="--orb:var(--rose)"><span>7일 안 마감</span><b>${soon}<small>건</small></b></div>
        <div class="sum" style="--orb:var(--mint)"><span>신청 준비 완료</span><b>${ready}<small>건</small></b></div>
        <div class="sum" style="--orb:var(--peach)"><span>준비 진행 중</span><b>${ids.filter(id => ckList(id).length && ckPct(id) < 100).length}<small>건</small></b></div>
      </div>
      <div class="row sp"><h2>총 ${list.length}건</h2>
        <div class="row"><label><input type="checkbox" id="bmHide" ${hide ? 'checked' : ''}> 마감 공고 숨기기</label>
        <label>정렬 <select id="bmSort">${[['deadline', '마감 빠른 순'], ['saved', '최근 북마크 순'], ['prep', '준비 덜 된 순']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <div class="cards" style="margin-top:8px">${list.length ? list.map(cardHtml).join('') : `<div class="empty">${ids.length ? '마감된 공고만 있어요. 「마감 공고 숨기기」를 풀어 보세요.' : '아직 북마크한 공고가 없어요.<br><br><button class="btn pri" id="goRadar">레이더에서 공고 찾기</button>'}</div>`}</div>`;
    $('#bmSort').onchange = e => { S.bmSort = e.target.value; save(); render(); };
    $('#bmHide').onchange = e => { S.bmHide = e.target.checked; save(); render(); };
    if ($('#goRadar')) $('#goRadar').onclick = () => { S.view = 'radar'; save(); render(); };
    bindCards();
  }
  function viewHistory() { // 비교 이력: 상단 검색 + 전체 삭제
    const hq = S.hq || '';
    app.innerHTML = `<h1>비교 이력</h1><p class="sub">비교한 공고를 최근 순으로 보여요.</p>
      <section class="box"><div class="row">
        <input type="text" id="hq" placeholder="공고명·주관기관·날짜(예: 2026-12) 검색" value="${esc(hq)}" style="flex:1;min-width:240px">
        <button class="btn pri" id="hqGo">검색</button>
        <span style="flex:0 0 8px"></span>
        <button class="btn" id="hDelAll" ${S.history.length ? '' : 'disabled'}>전체 삭제</button></div>
        <p class="ev-msg" id="hMsg" role="alert" style="margin-bottom:0"></p></section>
      <div id="hList"></div>`;
    const draw = () => {
      const q = (S.hq || '').trim().toLowerCase();
      const items = S.history.map((h, i) => ({ h, i })).filter(({ h }) => !q || (h.at + ' ' + h.ids.map(id => { const p = byId(id); return p ? p.name + ' ' + p.org : ''; }).join(' ')).toLowerCase().includes(q));
      $('#hList').innerHTML = `<div class="row sp" style="margin-bottom:12px"><h2 style="margin:0">총 ${items.length}건${q ? ` <span class="meta">전체 ${S.history.length}건 중 「${esc(S.hq.trim())}」 검색 결과</span>` : ''}</h2></div>` +
        (items.length ? items.map(({ h, i }, n) => `
        <div class="box row sp"><div class="row" style="gap:16px;align-items:flex-start"><span class="no">${n + 1}</span><div><b>${esc(h.at)}</b><div>${h.ids.map(id => byId(id) ? esc(byId(id).name) : '(삭제된 공고)').join(' · ')}</div></div></div>
        <div class="row"><button class="btn" data-hopen="${i}">다시 보기</button><button class="btn" data-hdel="${i}">삭제</button></div></div>`).join('')
        : `<div class="empty">${S.history.length ? '검색 결과가 없어요. 다른 검색어로 찾아 보세요.' : '아직 비교한 이력이 없어요. 레이더 카드의 □ 아이콘으로 공고를 담아 보세요.'}</div>`);
      $$('[data-hopen]').forEach(b => b.onclick = () => openCompare(S.history[b.dataset.hopen].ids, false));
      $$('[data-hdel]').forEach(b => b.onclick = () => { S.history.splice(+b.dataset.hdel, 1); save(); render(); });
    };
    const go = () => { S.hq = $('#hq').value; save(); draw(); };
    $('#hqGo').onclick = go;
    $('#hq').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) go(); };
    $('#hq').oninput = e => { if (!e.target.value) { S.hq = ''; save(); draw(); } };
    $('#hDelAll').onclick = e => { // 실수 방지: 두 번 눌러야 전체 삭제
      const btn = e.currentTarget;
      if (!btn.dataset.armed) {
        btn.dataset.armed = '1'; btn.textContent = '정말 전체 삭제'; btn.classList.add('danger');
        $('#hMsg').textContent = `비교 이력 ${S.history.length}건이 모두 지워지고 되돌릴 수 없어요. 한 번 더 누르면 삭제돼요.`;
        setTimeout(() => { if (btn.isConnected && btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = '전체 삭제'; btn.classList.remove('danger'); $('#hMsg').textContent = ''; } }, 4000);
        return;
      }
      const n = S.history.length; S.history = []; S.hq = ''; save(); render(); toast(`비교 이력 ${n}건을 모두 삭제했어요`);
    };
    draw();
  }

  // ---------- 공고문 · 신청서 양식 다운로드 (.doc: Word·한글에서 열림) ----------
  const fname = s => s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').slice(0, 60);
  function downloadDoc(filename, title, body) {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page{size:A4;margin:20mm 18mm}body{font-family:'IBM Plex Sans KR','맑은 고딕','Malgun Gothic',sans-serif;font-size:11pt;line-height:1.6;color:#111}
h1{font-size:18pt;text-align:center;margin:0 0 4pt}h2{font-size:13pt;margin:16pt 0 6pt;border-bottom:1px solid #999;padding-bottom:2pt}
.sub{text-align:center;color:#555;margin:0 0 14pt}.note{color:#777;font-size:9pt;text-align:center;margin-top:18pt}
table{border-collapse:collapse;width:100%;margin:4pt 0}th,td{border:1px solid #666;padding:5pt 7pt;vertical-align:top;font-size:10.5pt}
th{background:#eeeeee;text-align:center;width:22%}.c{text-align:center}.blank{height:70pt}.sign{height:40pt}
ul{margin:2pt 0 2pt 16pt;padding:0}.pb{page-break-before:always}</style></head>
<body>${body}<p class="note">※ 실습용 가상 데이터로 자동 생성한 문서이며 실제 공고가 아님 · 생성 ${esc(now())}</p></body></html>`;
    const blob = new Blob(['﻿', html], { type: 'application/msword' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname(filename) + '.doc';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function noticeBody(p, c) { // 모집 공고문 본문 (c가 있으면 해당 기업용 안내 포함)
    const m = c && matches(p).find(x => x.c.id === c.id);
    return `<h1>[가상] ${esc(p.name)} 모집 공고</h1>
      <p class="sub">${esc(p.org)} · 공고일 ${esc(p.start)}</p>
      ${c ? `<table><tr><th>안내 대상 기업</th><td>${esc(c.name)} (${esc(c.field)} · ${esc(c.region)} · ${esc(c.stage)})</td></tr>
        <tr><th>추천 사유</th><td>${!m ? '조건 확인 필요' : m.manual ? '담당자 수동 등록' + (m.manual.reason ? ': ' + esc(m.manual.reason) : '') : '키워드 일치: ' + m.common.map(esc).join(', ') + ' / 지역·창업 단계 조건 충족'}</td></tr>
        <tr><th>내부 준비 마감</th><td><b>${esc(prepDeadline(p))}</b> (접수 마감 3영업일 전, 주말·공휴일 제외)</td></tr></table>` : ''}
      <h2>1. 사업 개요</h2><table>
        <tr><th>사업명</th><td>${esc(p.name)}</td></tr><tr><th>주관기관</th><td>${esc(p.org)}</td></tr>
        <tr><th>지원 분야</th><td>${esc(p.field)}</td></tr><tr><th>지원 내용</th><td>${esc(p.desc)}</td></tr>
        <tr><th>키워드</th><td>${p.keywords.map(esc).join(', ')}</td></tr></table>
      <h2>2. 지원 대상</h2><table>
        <tr><th>지역</th><td>${esc(p.region)}${p.region === '전국' ? '' : ' 소재 기업'}</td></tr>
        <tr><th>창업 단계</th><td>${esc(p.stage)}</td></tr><tr><th>대상</th><td>${esc(p.target)}</td></tr></table>
      <h2>3. 접수 기간 및 방법</h2><table>
        <tr><th>접수 기간</th><td>${esc(p.start)} ~ ${esc(p.end)}</td></tr>
        <tr><th>접수 방법</th><td>신청서 양식 작성 후 제출서류와 함께 주관기관에 제출</td></tr></table>
      <h2>4. 제출 서류</h2><ul>${DOCS.map(d => `<li>${esc(d)} (필수)</li>`).join('')}<li>IR 자료 (선택)</li></ul>
      <h2>5. 선정 절차 및 평가 기준</h2><p>${STAGES.join(' → ')}</p>
      <table><tr><th>평가항목(배점)</th><th style="width:auto">세부 평가항목</th><th style="width:10%">배점</th></tr>
        ${SHEET.map(([cat, pts, items]) => items.map(([, l, mx], i) => `<tr>${i === 0 ? `<td class="c" rowspan="${items.length}">${cat}<br>(${pts})</td>` : ''}<td>${esc(l)}</td><td class="c">${mx}</td></tr>`).join('')).join('')}
        <tr><th colspan="2">합 계</th><td class="c">100</td></tr></table>
      <p>※ 평가위원 점수의 평균 ${PASS}점 이상인 기업 중 고득점 순으로 선정함</p>
      <h2>6. 문의</h2><p>${esc(p.org)} 담당 부서</p>`;
  }
  function formBody(p, c) { // 신청서 양식 (c가 있으면 기업 기본 정보 미리 채움)
    const v = x => x ? esc(x) : '';
    return `<h1>[가상] ${esc(p.name)} 참가 신청서</h1><p class="sub">${esc(p.org)} · 접수 ${esc(p.start)} ~ ${esc(p.end)}</p>
      <h2>1. 신청 기업 정보</h2><table>
        <tr><th>기업명</th><td>${v(c && c.name)}</td><th>대표자명</th><td></td></tr>
        <tr><th>사업자등록번호</th><td></td><th>설립일</th><td></td></tr>
        <tr><th>소재지(지역)</th><td>${v(c && c.region)}</td><th>창업 단계</th><td>${v(c && c.stage)}</td></tr>
        <tr><th>사업 분야</th><td>${v(c && c.field)}</td><th>임직원 수</th><td></td></tr>
        <tr><th>담당자명</th><td></td><th>연락처</th><td></td></tr>
        <tr><th>이메일</th><td colspan="3"></td></tr></table>
      <h2>2. 신청 아이템</h2><table>
        <tr><th>아이템명</th><td></td></tr>
        <tr><th>핵심 키워드</th><td>${c ? c.keywords.map(esc).join(', ') : ''}</td></tr>
        <tr><th>아이템 개요</th><td class="blank"></td></tr></table>
      <h2>3. 사업계획 요약 (평가항목 기준)</h2><table>
        ${SHEET.map(([cat, pts, items]) => `<tr><th>${cat}<br>(${pts}점)</th><td class="blank">${items.map(([, l]) => `<span style="color:#888">· ${esc(l)}</span>`).join('<br>')}</td></tr>`).join('')}</table>
      <h2>4. 제출 서류 확인</h2><table><tr><th>서류</th><th style="width:15%">구분</th><th style="width:15%">제출 여부</th></tr>
        ${DOCS.map(d => `<tr><td>${esc(d)}</td><td class="c">필수</td><td class="c">□</td></tr>`).join('')}<tr><td>IR 자료</td><td class="c">선택</td><td class="c">□</td></tr></table>
      <h2>5. 신청 확인</h2>
      <p>본인은 위 내용이 사실과 다름없음을 확인하며, 「${esc(p.name)}」에 위와 같이 신청합니다.</p>
      <p style="text-align:right">년 &nbsp;&nbsp;&nbsp; 월 &nbsp;&nbsp;&nbsp; 일</p>
      <table><tr><th>신청 기업</th><td>${v(c && c.name)}</td><th>대표자</th><td class="sign" style="text-align:right;vertical-align:bottom">(서명 또는 인)</td></tr></table>
      <p style="text-align:center;margin-top:14pt"><b>${esc(p.org)} 귀하</b></p>`;
  }
  function dlNotice(p, c) { downloadDoc(`모집공고_${p.name}${c ? '_' + c.name : ''}`, p.name + ' 모집 공고', noticeBody(p, c)); toast(`${c ? c.name + '용 ' : ''}모집 공고문을 내려받았어요`); }
  function dlForm(p, c) { downloadDoc(`신청서양식_${p.name}${c ? '_' + c.name : ''}`, p.name + ' 신청서', formBody(p, c)); toast(`${c ? c.name + ' ' : ''}신청서 양식을 내려받았어요`); }
  function dlCompanyPack(c) { // 기업 한 곳에 맞는 공고 전체: 공고문 + 신청서 양식을 한 파일로
    const ps = P.filter(p => dday(p) >= 0 && matches(p).some(m => m.c.id === c.id)).sort((a, b) => dday(a) - dday(b));
    if (!ps.length) { toast(`${c.name}에 맞는 접수 중·예정 공고가 없어요`); return false; }
    const body = `<h1>${esc(c.name)} 맞춤 모집 공고 모음</h1><p class="sub">${esc(c.field)} · ${esc(c.region)} · ${esc(c.stage)} · 공고 ${ps.length}건 (마감 빠른 순)</p>
      <table><tr><th>번호</th><th style="width:auto">공고명</th><th>접수 마감</th><th>내부 준비 마감</th></tr>
      ${ps.map((p, i) => `<tr><td class="c">${i + 1}</td><td>${esc(p.name)}<br><span style="color:#777">${esc(p.org)}</span></td><td class="c">${esc(p.end)} (${ddayLabel(p)})</td><td class="c">${esc(prepDeadline(p))}</td></tr>`).join('')}</table>
      ${ps.map(p => `<div class="pb">${noticeBody(p, c)}</div><div class="pb">${formBody(p, c)}</div>`).join('')}`;
    downloadDoc(`${c.name}_맞춤_모집공고_${ps.length}건`, c.name + ' 맞춤 모집 공고', body);
    return true;
  }

  // ---------- 공고 상세 ----------
  function openDetail(id) { if (S.view !== 'detail') S.back = S.view; S.view = 'detail'; S.detail = id; save(); render(); scrollTo(0, 0); }
  function defaultMsg(p, cs) {
    const names = cs.map(c => c.name).join(', ');
    return `안녕하세요, ${names} 담당자님.\n센터에서 '${p.name}' 공고를 안내드려요.\n\n- 주관: ${p.org}\n- 지원 내용: ${p.desc}\n- 접수 기간: ${p.start} ~ ${p.end}\n- 내부 준비 마감 권장: ${prepDeadline(p)}\n\n신청 자격은 공고문을 꼭 확인해 주세요. 궁금한 점은 편하게 문의 주세요.`;
  }
  function drawManForm(p) { // 매칭 입주기업 수동 등록: 기존 기업 선택 또는 새 기업 직접 입력
    const box = $('#manForm'), ids = new Set(matches(p).map(m => m.c.id));
    const rest = C.filter(c => !ids.has(c.id));
    let mode = rest.length ? 'pick' : 'new';
    const me = (S.evaluator && S.evaluator.name) || '';
    const draw = () => {
      box.innerHTML = `<div class="man-form">
        <div class="row" role="radiogroup" aria-label="등록 방식">
          <label><input type="radio" name="manMode" value="pick" ${mode === 'pick' ? 'checked' : ''} ${rest.length ? '' : 'disabled'}> 기존 입주기업에서 선택</label>
          <label><input type="radio" name="manMode" value="new" ${mode === 'new' ? 'checked' : ''}> 새 기업 직접 입력</label></div>
        ${mode === 'pick' ? `<div class="man-grid">
          <label>입주기업<select id="manC">${rest.map(c => `<option value="${c.id}">${esc(c.name)} — ${esc(c.field)} · ${esc(c.region)} · ${esc(c.stage)}</option>`).join('')}</select></label>
          <p class="meta" id="manWhy" style="grid-column:1/-1;margin:0"></p></div>`
        : `<div class="man-grid">
          <label>기업명 *<input type="text" id="mnName" placeholder="예: 새봄바이오"></label>
          <label>분야<input type="text" id="mnField" placeholder="예: 바이오"></label>
          <label>지역<select id="mnRegion">${REGIONS.map(r => `<option ${r === p.region ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
          <label>창업 단계<select id="mnStage">${STAGE_OPTS.map(s => `<option ${s === p.stage ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          <label style="grid-column:1/-1">관심 키워드 <span class="meta">쉼표로 구분</span><input type="text" id="mnKw" placeholder="${esc(p.keywords.slice(0, 3).join(', '))}"></label>
          <p class="meta" style="grid-column:1/-1;margin:0">새 기업은 입주기업 목록에도 추가되어 다른 공고 매칭·입주기업 선택에도 쓰여요.</p></div>`}
        <div class="man-grid">
          <label style="grid-column:1/-1">등록 사유<textarea id="manReason" maxlength="300" placeholder="예: 대표자 면담에서 해당 분야 진출 계획 확인 / 지역 요건 예외 문의 완료"></textarea></label>
          <label>등록자<input type="text" id="manBy" value="${esc(me)}" placeholder="담당자명"></label></div>
        <p class="ev-msg" id="manMsg" role="alert"></p>
        <div class="row" style="justify-content:flex-end"><button class="btn" id="manCancel">취소</button><button class="btn pri" id="manSave">매칭 기업으로 등록</button></div></div>`;
      $$('[name=manMode]', box).forEach(r => r.onchange = () => { mode = r.value; draw(); });
      const why = () => { // 자동 매칭에서 빠진 이유를 보여 줌
        const c = cById($('#manC', box).value); if (!c) return;
        const r = [];
        if (!(p.region === '전국' || p.region === c.region)) r.push(`지역 다름(공고 ${p.region} / 기업 ${c.region})`);
        if (p.stage !== c.stage) r.push(`창업 단계 다름(공고 ${p.stage} / 기업 ${c.stage})`);
        if (!c.keywords.some(k => p.keywords.includes(k))) r.push('겹치는 키워드 없음');
        $('#manWhy', box).textContent = '자동 매칭 제외 이유: ' + (r.join(' · ') || '-');
      };
      if ($('#manC', box)) { $('#manC', box).onchange = why; why(); }
      $('#manCancel', box).onclick = () => { manOpen = false; render(); };
      $('#manSave', box).onclick = () => {
        const msg = $('#manMsg', box), reason = $('#manReason', box).value.trim(), by = $('#manBy', box).value.trim();
        let c;
        if (mode === 'pick') c = cById($('#manC', box).value);
        else {
          const name = $('#mnName', box).value.trim();
          if (!name) { msg.textContent = '기업명을 입력해 주세요.'; $('#mnName', box).focus(); return; }
          if (C.some(x => x.name === name)) { msg.textContent = `「${name}」은 이미 입주기업 목록에 있어요. [기존 입주기업에서 선택]으로 등록해 주세요.`; return; }
          c = { id: 'U' + Date.now().toString(36), name, field: $('#mnField', box).value.trim() || '기타', region: $('#mnRegion', box).value, stage: $('#mnStage', box).value,
            keywords: $('#mnKw', box).value.split(/[,，]/).map(s => s.trim()).filter(Boolean), custom: true };
          S.customC.push(c); C.push(c);
        }
        if (!c) { msg.textContent = '등록할 기업을 골라 주세요.'; return; }
        S.manual[p.id] = Object.assign(S.manual[p.id] || {}, { [c.id]: { reason, by, at: now() } });
        if (by) S.evaluator = Object.assign({}, S.evaluator, { name: by });
        manOpen = false; save(); render(); toast(`${c.name}을(를) 매칭 기업으로 등록했어요`);
      };
    };
    draw();
  }
  function drawChecklist(p) { // 체크리스트만 다시 그려 입력 중 화면이 튀지 않게 함
    const box = $('#ckBox'), l = ckList(p.id);
    const left = CK_SUGGEST.filter(t => !l.some(x => x.t === t));
    box.innerHTML = `<div class="row sp"><h2>신청 준비 체크리스트</h2>${l.length ? `<span class="ck-pct">${ckPct(p.id)}%</span>` : ''}</div>
      ${ckBarHtml(p.id)}
      ${l.length ? `<ul class="ck-list">${l.map((x, i) => `<li class="${x.done ? 'done' : ''}"><label><input type="checkbox" data-ck="${i}" ${x.done ? 'checked' : ''}> <span>${esc(x.t)}</span></label>
        <button class="icon" data-ckdel="${i}" aria-label="${esc(x.t)} 삭제" title="삭제">×</button></li>`).join('')}</ul>`
        : '<p class="meta">준비할 서류·할 일을 추가하면 진행률이 계산돼요. 레이더 카드에도 진행률이 보여요.</p>'}
      <div class="row" style="margin-top:8px"><input type="text" id="ckNew" placeholder="항목 입력 후 엔터 (예: 사업계획서)" size="28"><button class="btn sm pri" id="ckAdd">추가</button>
        ${left.length ? `<span class="meta">추천:</span>${left.map(t => `<button class="btn sm" data-cksug="${esc(t)}">+ ${esc(t)}</button>`).join('')}` : ''}</div>`;
    const commit = () => { save(); drawChecklist(p); };
    const add = t => { t = (t || '').trim(); if (!t) return; if (ckList(p.id).some(x => x.t === t)) { toast('이미 있는 항목이에요'); return; } S.check[p.id] = [...ckList(p.id), { t, done: false }]; commit(); $('#ckNew').focus(); };
    $('#ckAdd', box).onclick = () => add($('#ckNew').value);
    $('#ckNew', box).onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) add(e.target.value); };
    $$('[data-cksug]', box).forEach(b => b.onclick = () => add(b.dataset.cksug));
    $$('[data-ck]', box).forEach(i => i.onchange = () => { S.check[p.id][+i.dataset.ck].done = i.checked; commit(); if (ckPct(p.id) === 100) toast('신청 준비 완료! 🎉'); });
    $$('[data-ckdel]', box).forEach(b => b.onclick = () => { S.check[p.id].splice(+b.dataset.ckdel, 1); if (!S.check[p.id].length) delete S.check[p.id]; commit(); });
  }
  function viewDetail() {
    const p = byId(S.detail);
    if (!p) { S.view = 'radar'; return render(); }
    const ms = matches(p), sel = S.sel[p.id] || [], cs = ms.filter(m => sel.includes(m.c.id)).map(m => m.c);
    const msg = S.msg[p.id] != null ? S.msg[p.id] : (cs.length ? defaultMsg(p, cs) : '');
    const allDone = cs.length && cs.every(c => isDone(p.id, c.id));
    app.innerHTML = `
      <p><button class="btn sm" id="back">← 목록으로</button></p>
      <section class="box"><div class="row sp"><h1>${esc(p.name)}</h1>
        <div class="row"><button class="btn sm" id="dlNotice">⬇ 모집 공고문</button><button class="btn sm" id="dlForm">⬇ 신청서 양식</button><button class="icon ${S.scraps[p.id] ? 'on' : ''}" id="dScrap" aria-label="스크랩">${S.scraps[p.id] ? ICO.starOn : ICO.star}</button></div></div>
        <p><span class="badge ${dday(p) < 0 ? 'b-gray' : dday(p) <= 7 ? 'b-red' : 'b-g'}">${ddayLabel(p)}</span> <span class="badge">${status(p)}</span></p>
        <dl class="kv"><dt>주관기관</dt><dd>${esc(p.org)}</dd><dt>지원 분야</dt><dd>${esc(p.field)}</dd><dt>지역 · 단계</dt><dd>${esc(p.region)} · ${esc(p.stage)} · 대상 ${esc(p.target)}</dd>
        <dt>접수 기간</dt><dd>${p.start} ~ ${p.end}</dd><dt>내부 준비 마감</dt><dd><b>${prepDeadline(p)}</b> <small class="meta">주말·공휴일 제외 3영업일 전</small></dd>
        <dt>키워드</dt><dd>${p.keywords.map(k => `<span class="tag">${esc(k)}</span>`).join(' ')}</dd><dt>지원 내용</dt><dd>${esc(p.desc)}</dd></dl></section>
      <section class="box" id="ckBox"></section>
      <section class="box"><div class="row sp"><h2 style="margin:0">매칭 입주기업 ${ms.length}곳 ${ms.some(m => m.manual) ? `<span class="meta">자동 ${ms.filter(m => !m.manual).length} · 수동 ${ms.filter(m => m.manual).length}</span>` : ''}</h2>
          <button class="btn sm ${manOpen ? 'open' : 'pri'}" id="manToggle" aria-expanded="${manOpen}">${manOpen ? '등록 닫기' : '＋ 매칭 기업 수동 등록'}</button></div>
        <p class="meta">자동 매칭: 지역(전국 공고는 모두)·창업 단계가 같고 관심 키워드가 겹치는 기업이에요. 조건 밖이지만 안내할 기업은 수동으로 등록할 수 있어요. 신청 자격 확정은 아니니 담당자가 확인해 주세요. 메모에는 개인정보를 적지 마세요.</p>
        <div id="manForm"></div>
        ${ms.length ? `<div class="scroll-x"><table><tr><th></th><th>기업명</th><th>분야</th><th>지역·단계</th><th>매칭 이유</th><th>안내 상태</th><th>메모</th><th>기업별 파일</th></tr>
        ${ms.map(m => { const { c, common } = m; const n = S.notified[nKey(p.id, c.id)]; return `<tr><td><input type="checkbox" data-sel="${c.id}" ${sel.includes(c.id) ? 'checked' : ''} aria-label="${esc(c.name)} 선택"></td><td>${esc(c.name)}${c.custom ? ' <span class="badge b-gray">직접 등록</span>' : ''}</td><td>${esc(c.field)}</td><td>${esc(c.region)} · ${esc(c.stage)}</td><td>${m.manual ? `<span class="badge b-man">수동 등록</span> ${esc(m.manual.reason || '사유 미입력')}<div class="meta">${esc(m.manual.by || '담당자')} · ${esc(m.manual.at)}${common.length ? ' · 키워드 일치: ' + common.map(esc).join(', ') : ''}</div><button class="btn sm" data-unman="${c.id}">등록 해제</button>` : `키워드 일치: ${common.map(esc).join(', ')}`}</td><td>${n ? `<span class="good">안내 완료</span> ${n.date}` : '<span class="meta">미안내</span>'}</td>
          <td><input type="text" class="cmemo" data-cmemo="${c.id}" maxlength="200" placeholder="예: 12/10 전화 안내 예정" aria-label="${esc(c.name)} 메모" value="${esc((S.cmemo[nKey(p.id, c.id)] || {}).text || '')}"></td>
          <td class="dl-cell"><button class="btn sm" data-dln="${c.id}" title="${esc(c.name)} 맞춤 공고문">⬇ 공고문</button><button class="btn sm" data-dlf="${c.id}" title="${esc(c.name)} 정보가 채워진 신청서">⬇ 신청서</button></td></tr>`; }).join('')}</table></div>`
        : '<div class="empty">맞는 입주기업이 없어요. [＋ 매칭 기업 수동 등록]으로 직접 추가할 수 있어요.</div>'}</section>
      <section class="box"><h2>선택 기업 공통 안내</h2>
        ${cs.length ? `<p class="meta">선택: ${cs.map(c => esc(c.name)).join(', ')}</p><textarea id="msg" aria-label="안내 문구">${esc(msg)}</textarea>
        <div class="row" style="margin-top:8px"><button class="btn" id="mcopy">복사</button>
        <button class="btn ${allDone ? '' : 'pri'}" id="mdone">${allDone ? '안내 완료 취소' : '안내 완료'}</button>
        <span class="meta">복사만으로는 완료로 기록되지 않아요. 실제로 안내한 뒤 눌러 주세요.</span></div>`
        : '<p class="meta">위 표에서 안내할 기업을 체크하면 문구가 만들어져요.</p>'}</section>`;
    $('#back').onclick = () => { S.view = S.back === 'bookmark' ? 'bookmark' : 'radar'; save(); render(); };
    drawChecklist(p);
    $('#dScrap').onclick = () => toggleScrap(p.id);
    $('#dlNotice').onclick = () => dlNotice(p);
    $('#dlForm').onclick = () => dlForm(p);
    $$('[data-dln]').forEach(b => b.onclick = () => dlNotice(p, cById(b.dataset.dln)));
    $('#manToggle').onclick = () => { manOpen = !manOpen; render(); if (manOpen) $('#manForm').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    if (manOpen) drawManForm(p);
    $$('[data-unman]').forEach(b => b.onclick = () => {
      const cid = b.dataset.unman, c = cById(cid);
      delete S.manual[p.id][cid]; if (!Object.keys(S.manual[p.id]).length) delete S.manual[p.id];
      S.sel[p.id] = (S.sel[p.id] || []).filter(x => x !== cid); delete S.msg[p.id];
      save(); render(); toast(`${c.name} 수동 매칭을 해제했어요`);
    });
    $$('[data-cmemo]').forEach(i => i.onchange = async () => {
      const c = cById(i.dataset.cmemo), k = nKey(p.id, c.id), text = i.value.trim();
      if (text) S.cmemo[k] = { text, at: now() }; else delete S.cmemo[k];
      save();
      const where = await syncSheet(p, c);
      toast(`${c.name} 메모를 저장했어요 · ${where}`);
    });
    $$('[data-dlf]').forEach(b => b.onclick = () => dlForm(p, cById(b.dataset.dlf)));
    $$('[data-sel]').forEach(i => i.onchange = () => {
      const a = S.sel[p.id] || [];
      S.sel[p.id] = i.checked ? [...a, i.dataset.sel] : a.filter(x => x !== i.dataset.sel);
      delete S.msg[p.id]; save(); render();
    });
    if ($('#msg')) {
      $('#msg').oninput = e => { S.msg[p.id] = e.target.value; save(); };
      $('#mcopy').onclick = () => copy($('#msg').value);
      $('#mdone').onclick = () => {
        cs.forEach(c => { if (allDone) delete S.notified[nKey(p.id, c.id)]; else S.notified[nKey(p.id, c.id)] = { date: today(), text: $('#msg').value }; });
        save(); render(); toast(allDone ? '안내 완료를 취소했어요' : '안내 완료로 기록했어요');
      };
    }
  }

  // ---------- 현황 (공고 현황 / 내 업무 / 주간 브리핑) ----------
  function viewStatus() {
    const tabs = [['prog', '공고 현황'], ['work', '내 업무'], ['brief', '주간 브리핑']];
    app.innerHTML = `<h1>현황</h1><div class="sub-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="tabbody"></div>`;
    $$('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; save(); render(); });
    ({ prog: tabProg, work: tabWork, brief: tabBrief })[S.tab]($('#tabbody'));
  }
  const PALETTE = ['#292524', '#7fcfb8', '#e9a982', '#a995cf', '#86afd9', '#d993a6', '#a8a29e']; // DESIGN.md: 잉크 + 파스텔 오브 톤
  function tabProg(el) {
    const count = f => { const m = {}; P.forEach(p => { m[f(p)] = (m[f(p)] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const reg = count(p => p.region), fld = count(p => p.field), mx = reg[0][1];
    const open = P.filter(p => dday(p) >= 0);
    const dist = [['이번 주(7일 안)', open.filter(p => dday(p) <= 7).length], ['2주 안', open.filter(p => dday(p) > 7 && dday(p) <= 14).length], ['그 이후', open.filter(p => dday(p) > 14).length]];
    el.innerHTML = `<div class="box bars"><h2>지역별 공고 수 <span class="meta">막대를 누르면 레이더에서 그 지역만 봐요</span></h2>
      ${reg.map(([k, n]) => `<button class="bar" data-reg="${esc(k)}"><span>${esc(k)}</span><span class="fill" style="width:${n / mx * 100}%"></span><b>${n}</b></button>`).join('')}</div>
      <div class="box"><h2>지원 분야 비율</h2><div class="pie">${fld.map(([k, n], i) => `<span style="width:${n / P.length * 100}%;background:${PALETTE[i % 7]}" title="${esc(k)} ${n}"></span>`).join('')}</div>
      <div class="legend">${fld.map(([k, n], i) => `<span><i class="dot" style="background:${PALETTE[i % 7]}"></i>${esc(k)} ${n}건 (${Math.round(n / P.length * 100)}%)</span>`).join('')}</div></div>
      <div class="box"><h2>마감 분포 <span class="meta">접수 중인 공고 ${open.length}건 기준</span></h2><div class="summary" style="grid-template-columns:repeat(3,1fr);margin:0">${dist.map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div></div>`;
    $$('[data-reg]', el).forEach(b => b.onclick = () => { S.filters = { region: [b.dataset.reg] }; S.q = ''; S.summary = 'all'; S.kwOn = false; S.view = 'radar'; showFilter = true; save(); render(); });
  }
  function tasks() {
    const out = [];
    P.filter(p => dday(p) >= 0).forEach(p => {
      const ms = matches(p), done = ms.filter(m => isDone(p.id, m.c.id)).length;
      if (dday(p) <= 7 && ms.length && !done) out.push({ p, why: `마감 7일 안인데 매칭 기업 ${ms.length}곳에 아직 안내하지 않았어요` });
      const sel = S.sel[p.id] || [];
      if (sel.length && sel.some(cid => !isDone(p.id, cid))) out.push({ p, why: '기업을 골라 놓고 안내 완료를 누르지 않았어요' });
      if (S.scraps[p.id] && !Object.keys(S.notified).some(k => k.startsWith(p.id + '|'))) out.push({ p, why: '스크랩만 하고 안내하지 않았어요' });
    });
    return out.sort((a, b) => dday(a.p) - dday(b.p));
  }
  function tabWork(el) {
    const t = tasks();
    el.innerHTML = `<div class="box"><div>이번 주 안내 완료</div><div class="big">${doneThisWeek().length}건</div></div>
      <h2>다음에 할 일 ${t.length}건</h2>` + (t.length ? t.map((x, i) => `<button class="task" data-go="${x.p.id}"><b>${esc(x.p.name)}</b><span class="badge ${dday(x.p) <= 3 ? 'b-red' : 'b-oc'}">${ddayLabel(x.p)}</span><span>${x.why}</span></button>`).join('') : '<div class="empty">지금 해야 할 일이 없어요. 👍</div>');
    $$('[data-go]', el).forEach(b => b.onclick = () => openDetail(b.dataset.go));
  }
  function briefData() {
    const [a, b] = weekRange();
    const ps = P.filter(p => (S.scrapDate && S.scrapDate[p.id] && inWeek(S.scrapDate[p.id])) || (p.end >= a && p.end <= b)).sort((x, y) => x.end.localeCompare(y.end));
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
      ${ps.length ? `<table><tr><th>공고</th><th>마감일</th><th>안내한 기업</th><th>안내 여부</th></tr>${ps.map(p => { const ms = matches(p), ns = ms.filter(m => isDone(p.id, m.c.id)); return `<tr><td><a href="#" data-go="${p.id}">${esc(p.name)}</a></td><td>${p.end} (${ddayLabel(p)})</td><td>${ns.map(m => esc(m.c.name)).join(', ') || '-'}</td><td>${ns.length ? '<span class="good">안내함</span>' : '미안내'}</td></tr>`; }).join('')}</table>` : '<div class="empty">이번 주에 스크랩한 공고가 없어요. 레이더에서 ☆를 눌러 관심 공고를 담아 보세요.</div>'}
      <h3 style="margin-top:16px">이번 주 안내 완료 ${done.length}건</h3>
      ${done.length ? `<table><tr><th>날짜</th><th>공고</th><th>기업</th></tr>${done.map(([k, v]) => { const [pid, cid] = k.split('|'); return `<tr><td>${v.date}</td><td>${esc(byId(pid).name)}</td><td>${esc(cById(cid).name)}</td></tr>`; }).join('')}</table>` : '<p class="meta">아직 없어요.</p>'}</div>`;
    $('#bcopy').onclick = () => copy(briefText());
    $('#bprint').onclick = () => print();
    $$('[data-go]', el).forEach(x => x.onclick = e => { e.preventDefault(); openDetail(x.dataset.go); });
  }

  // ---------- 2차: 신청·평가 ----------
  function appState(pid) {
    const a = S.apps[pid] = S.apps[pid] || { recruit: 3, docs: {}, dpass: {}, scores: {} };
    a.evals = a.evals || {}; // 기업 id → [평가위원별 평가표]
    a.dmemo = a.dmemo || {}; // 기업 id → 서류평가 메모 { text, by, at }
    a.docs = a.docs || {}; a.dpass = a.dpass || {}; a.recruit = +a.recruit || 3; // 다른 샘플에서 저장된 값이 달라도 멈추지 않게 보정
    Object.keys(a.evals).forEach(cid => { a.evals[cid] = (Array.isArray(a.evals[cid]) ? a.evals[cid] : []).filter(f => f && typeof f === 'object').map(f => ({ evaluator: String(f.evaluator || ''), sign: String(f.sign || ''), scores: f.scores && typeof f.scores === 'object' ? f.scores : {} })); });
    return a;
  }
  function applicants(p) {
    const real = C.filter(c => isDone(p.id, c.id));
    const out = [...real]; // 8곳보다 적으면 입주기업 10곳 중 가상 신청 기업으로 채움
    C.forEach(c => { if (out.length < 8 && !out.includes(c)) out.push(c); });
    return out.map(c => ({ c, virtual: !real.includes(c) }));
  }
  const total = sc => CRIT.reduce((s, [k]) => s + (+sc[k] || 0), 0);
  // 서명 이미지는 [저장] 뒤 브라우저에 남기지 않고 '서명 완료(signed)' 표시와 시각만 남김
  const evalDone = e => CRIT.every(([k]) => e.scores[k] !== undefined && e.scores[k] !== '') && e.name && (e.sign || e.signed);
  const stripSign = e => e.sign ? Object.assign({}, e, { sign: '', signed: true, signedAt: e.savedAt || now() }) : e;
  // 예전에 저장된 서명 이미지도 정리함
  Object.values(S.apps || {}).forEach(a => Object.keys(a.evals || {}).forEach(cid => { a.evals[cid] = a.evals[cid].map(stripSign); }));
  save();
  const avg = list => list.length ? Math.round(list.reduce((s, e) => s + total(e.scores), 0) / list.length * 10) / 10 : 0;
  function calcApply(p) { // 신청 기업별 단계·점수·순위 계산
    const a = appState(p.id), list = applicants(p), skipDoc = list.length <= a.recruit * 2;
    const rows = list.map(({ c, virtual }) => {
      const docs = a.docs[c.id] || [], full = DOCS.every(d => docs.includes(d));
      const evs = (a.evals[c.id] || []).filter(evalDone);
      const stage = !full ? 0 : (!skipDoc && !a.dpass[c.id]) ? 2 : 3;
      return { c, virtual, docs, full, evs, stage, tot: avg(evs), scored: evs.length > 0 };
    });
    const ranked = rows.filter(r => r.stage === 3 && r.scored && r.tot >= PASS).sort((x, y) => y.tot - x.tot);
    ranked.forEach((r, i) => { r.rank = i + 1; r.final = i < a.recruit; });
    return { a, rows, skipDoc, ranked };
  }
  function viewApply() {
    if (!S.ap || !byId(S.ap)) S.ap = (P.find(p => Object.keys(S.notified).some(k => k.startsWith(p.id + '|'))) || P[2]).id;
    const p = byId(S.ap), { a, rows, skipDoc, ranked } = calcApply(p);
    const sum = [['신청 기업', rows.length], ['서류 완료', rows.filter(r => r.full).length], ['평가 완료', rows.filter(r => r.scored).length], ['최종 선정', ranked.filter(r => r.final).length + ' / ' + a.recruit]];
    const stageTxt = r => !r.full ? '신청서류 확인' : r.stage === 2 ? '서류평가' : r.final ? '최종 선정' : '발표평가';
    app.innerHTML = `<h1>신청·평가 현황</h1><p class="sub">기업별 [평가 입력]에서 서류를 확인하고, 평가위원마다 발표평가표(점수·의견·서명)를 작성해요. 기업 점수는 평가위원 점수의 평균이에요. 모든 값은 가상 데이터예요.</p>
      <section class="box row"><label>공고 <select id="apSel">${P.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>모집 규모 <input type="number" id="recruit" min="1" max="8" value="${a.recruit}" class="score"> 곳</label>
        <span class="meta">${skipDoc ? `신청 ${rows.length}곳 ≤ 2배수(${a.recruit * 2}곳) → <b>서류평가 생략</b>, 발표평가로` : `신청 ${rows.length}곳 > 2배수(${a.recruit * 2}곳) → <b>서류평가</b> 진행`}</span></section>
      <div class="summary">${sum.map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div>
      <div class="box"><div class="row sp" style="margin-bottom:8px"><h2 style="margin:0">총 ${rows.length}개 <span class="meta">신청 기업</span></h2><p class="meta" style="margin:0">단계: ${STAGES.join(' → ')}</p></div><div class="scroll-x"><table>
        <tr><th class="num">번호</th><th>기업</th><th>서류(필수 ${DOCS.length}종)</th><th>현재 단계</th><th>평가위원</th><th>평균(100)</th><th>결과</th><th></th></tr>
        ${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${esc(r.c.name)}${r.virtual ? ' <span class="badge b-gray">가상</span>' : ''}</td>
          <td>${DOCS.filter(d => r.docs.includes(d)).length} / ${DOCS.length}${r.full ? ' <span class="good">✓</span>' : ''}</td>
          <td>${stageTxt(r)}${a.dmemo[r.c.id] ? ` <span class="dm-chip" title="${esc(a.dmemo[r.c.id].text)}">📝 메모</span>` : ''}</td><td>${r.evs.length ? r.evs.map(e => esc(e.name)).join(', ') : '<span class="meta">-</span>'}</td><td>${r.scored ? `<b>${r.tot}</b>` : '-'}</td>
          <td>${r.stage < 3 ? '<span class="meta">진행 중</span>' : !r.scored ? '<span class="meta">점수 입력 전</span>' : r.tot < PASS ? '<span class="bad">기준 미달</span>' : `${r.rank}위 ${r.final ? '<span class="badge b-g">최종 선정</span>' : '<span class="badge b-gray">예비</span>'}`}</td>
          <td><button class="btn sm pri" data-eval="${r.c.id}">평가 입력</button></td></tr>`).join('')}</table></div></div>`;
    $('#apSel').onchange = e => { S.ap = e.target.value; save(); render(); };
    $('#recruit').onchange = e => { a.recruit = Math.max(1, Math.min(8, +e.target.value || 1)); save(); render(); };
    $$('[data-eval]').forEach(b => b.onclick = () => openEval(p, b.dataset.eval));
  }
  function openEval(p, cid) { // 기업별 평가 입력: ① 서류 ② 서류평가 ③ 평가위원별 발표평가표(점수·의견·서명)
    const { a, skipDoc } = calcApply(p), c = cById(cid);
    const docs = new Set(a.docs[cid] || []);
    let dp = !!a.dpass[cid];
    const memo = Object.assign({ text: '', by: '', at: '' }, a.dmemo[cid] || {}); // 서류평가 메모
    const evs = (a.evals[cid] || []).map(e => Object.assign({}, e, { scores: Object.assign({}, e.scores) }));
    const me = S.evaluator || {}; // 마지막으로 입력한 평가위원 정보(소속·직위·성명) 기억
    const blank = () => ({ id: 'E' + Date.now(), name: me.name || '', org: me.org || '', title: me.title || '', date: today(), opinion: '', ceo: '', scores: {}, sign: '' });
    let cur = blank(), editIdx = -1, signDirty = false;
    const m = $('#modal'); m.hidden = false;
    const readForm = () => {
      $$('[data-k]', m).forEach(i => { const mx = CRIT.find(x => x[0] === i.dataset.k)[2]; cur.scores[i.dataset.k] = i.value === '' ? '' : Math.max(0, Math.min(mx, Math.round(+i.value))); });
      ['name', 'org', 'title', 'date', 'opinion', 'ceo'].forEach(f => { const el = $('#ev_' + f, m); if (el) cur[f] = el.value.trim ? el.value.trim() : el.value; });
      const cv = $('#sig', m); if (cv && signDirty) cur.sign = cv.toDataURL('image/png');
    };
    const sheetHtml = () => {
      const tot = total(cur.scores);
      return `<table class="ev-sheet">
        <tr><th>기업명</th><td>${esc(c.name)}</td><th>대표자명</th><td><input type="text" id="ev_ceo" value="${esc(cur.ceo)}" placeholder="대표자명"></td></tr>
        <tr><th>아이템명</th><td colspan="3">${esc(c.field)} <span class="meta">· ${esc(c.region)} · ${esc(c.stage)}</span></td></tr>
      </table>
      <table class="ev-sheet ev-score">
        <tr><th>평가항목(배점)</th><th>세부 평가항목</th><th class="num">배점</th><th class="num">점수</th></tr>
        ${SHEET.map(([cat, pts, items]) => items.map(([k, l, mx], i) => `<tr>${i === 0 ? `<th rowspan="${items.length}" class="cat">${cat}<br><span>(${pts})</span></th>` : ''}
          <td>${esc(l)}</td><td class="num">${mx}</td>
          <td class="num"><input type="number" class="score" min="0" max="${mx}" step="1" data-k="${k}" value="${cur.scores[k] ?? ''}" aria-label="${esc(l)} 점수(0~${mx})"></td></tr>`).join('')).join('')}
        <tr class="ev-total"><th colspan="2">합 계</th><td class="num">100</td><td class="num"><b id="evTot">${tot}</b></td></tr>
        <tr><th>평가의견</th><td colspan="3"><textarea id="ev_opinion" placeholder="강점·보완점·질의 요지 등">${esc(cur.opinion)}</textarea></td></tr>
      </table>
      <table class="ev-sheet ev-sign">
        <tr><th>평가일자</th><th>소속 / 직위</th><th>성 명</th><th>서 명</th></tr>
        <tr><td><input type="date" id="ev_date" value="${esc(cur.date)}"></td>
          <td><input type="text" id="ev_org" value="${esc(cur.org)}" placeholder="소속"> <input type="text" id="ev_title" value="${esc(cur.title)}" placeholder="직위"></td>
          <td><input type="text" id="ev_name" value="${esc(cur.name)}" placeholder="평가위원 성명"></td>
          <td><div class="sig-wrap"><canvas id="sig" width="260" height="90" aria-label="서명란: 마우스나 손가락으로 서명"></canvas><span class="sig-hint" ${cur.sign ? 'hidden' : ''}>여기에 서명 (인)</span></div>
            <button class="btn sm" id="sigClear" type="button">서명 지우기</button></td></tr>
      </table>`;
    };
    const draw = () => {
      const full = DOCS.every(d => docs.has(d));
      const ready = full && (skipDoc || dp);
      m.innerHTML = `<div class="ev-modal"><div class="row sp"><h2>${esc(c.name)} 평가 입력</h2><button class="btn" id="mc">닫기</button></div>
        <p class="meta">${esc(p.name)}</p>
        <div class="ev-steps">
          <section><h3>① 제출서류</h3>${[...DOCS, 'IR 자료(선택)'].map(d => `<label class="ev-doc"><input type="checkbox" data-d="${d}" ${docs.has(d) ? 'checked' : ''}> ${d}</label>`).join('')}
            <p>${full ? '<span class="good">적정성 검토 통과</span>' : '<span class="bad">필수 서류가 모두 체크돼야 해요</span>'}</p></section>
          <section><h3>② 서류평가</h3>${!full ? '<p class="meta">서류를 먼저 완료해 주세요.</p>' : skipDoc ? '<p class="meta">신청 기업 수가 2배수 이내라 생략돼요.</p>' : `<label><input type="checkbox" id="dp" ${dp ? 'checked' : ''}> 서류평가 통과</label>`}
            <label class="dm-label" for="dMemo">서류평가 메모</label>
            <textarea id="dMemo" class="dm-text" maxlength="1000" placeholder="보완 요청 서류, 적격 여부 판단 근거, 확인할 점 등">${esc(memo.text)}</textarea>
            <div class="row sp dm-foot"><input type="text" id="dMemoBy" value="${esc(memo.by || me.name || '')}" placeholder="작성자" aria-label="메모 작성자">
              <span class="meta" id="dMemoInfo">${memo.at ? `최종 수정 ${esc(memo.at)} · ` : ''}<span id="dMemoLen">${memo.text.length}</span>/1000</span></div></section>
        </div>
        <h3 style="margin-top:20px">③ 발표평가 — 평가위원별 평가표</h3>
        ${!ready ? '<p class="ev-note">서류(및 서류평가)가 끝나지 않았어요. 점수는 저장되지만 순위 집계에는 단계가 끝난 뒤 반영돼요.</p>' : ''}
        ${evs.length ? `<table class="ev-list"><tr><th>평가위원</th><th>소속 / 직위</th><th>평가일자</th><th class="num">합계</th><th>서명</th><th></th></tr>
          ${evs.map((e, i) => `<tr class="${i === editIdx ? 'editing' : ''}"><td>${esc(e.name)}</td><td>${esc([e.org, e.title].filter(Boolean).join(' / ')) || '-'}</td><td>${esc(e.date)}</td>
            <td class="num"><b>${total(e.scores)}</b></td><td>${e.sign ? `<img class="sig-thumb" src="${e.sign}" alt="${esc(e.name)} 서명">` : e.signed ? `<span class="good">서명 완료 ✓</span><div class="meta">${esc(e.signedAt || '')}</div>` : '<span class="bad">없음</span>'}</td>
            <td class="num"><button class="btn sm" data-eedit="${i}">수정</button> <button class="btn sm" data-edel="${i}">삭제</button></td></tr>`).join('')}
          <tr class="ev-total"><th colspan="3">평균 (${evs.length}명)</th><td class="num"><b>${avg(evs)}</b></td><td colspan="2">${avg(evs) >= PASS ? '<span class="good">통과 기준(70) 이상</span>' : '<span class="bad">70점 미만</span>'}</td></tr></table>`
          : '<p class="meta">아직 저장된 평가표가 없어요. 아래 평가표를 작성해 저장하면 평가위원별로 쌓여요.</p>'}
        <div class="ev-form"><div class="row sp"><h3 style="margin:0">${editIdx >= 0 ? `${esc(evs[editIdx].name)} 평가표 수정` : '새 평가표 작성'}</h3>
          <span class="meta">${esc(p.name)} 발표평가표</span></div>
          ${sheetHtml()}
          <p class="ev-msg" id="evMsg" role="alert"></p>
          <div class="row" style="justify-content:flex-end">${editIdx >= 0 ? '<button class="btn" id="evNew">새로 작성</button>' : ''}<button class="btn pri" id="evAdd">${editIdx >= 0 ? '평가표 수정 반영' : '평가표 추가'}</button></div></div>
        <div class="row" style="margin-top:16px;justify-content:flex-end;border-top:1px solid var(--line);padding-top:16px"><span class="meta" style="margin-right:auto">평가표 추가·수정 후 [저장]을 눌러야 최종 반영돼요.</span><button class="btn" id="mc2">취소</button><button class="btn pri" id="msave">저장</button></div></div>`;
      bindSig();
      $$('[data-d]', m).forEach(i => i.onchange = () => { readForm(); i.checked ? docs.add(i.dataset.d) : docs.delete(i.dataset.d); draw(); });
      if ($('#dp', m)) $('#dp', m).onchange = e => { readForm(); dp = e.target.checked; draw(); };
      $('#dMemo', m).oninput = e => { memo.text = e.target.value; memo.dirty = true; $('#dMemoLen', m).textContent = memo.text.length; };
      $('#dMemoBy', m).oninput = e => { memo.by = e.target.value.trim(); memo.dirty = true; };
      $$('[data-k]', m).forEach(i => i.oninput = () => { const mx = +i.max; if (+i.value > mx) i.value = mx; if (+i.value < 0) i.value = 0; readForm(); $('#evTot', m).textContent = total(cur.scores); });
      $$('[data-eedit]', m).forEach(b => b.onclick = () => { editIdx = +b.dataset.eedit; cur = Object.assign({}, evs[editIdx], { scores: Object.assign({}, evs[editIdx].scores), sign: '', signed: false }); signDirty = false; draw(); $('#evMsg', m).textContent = '수정한 평가표는 서명란에 다시 서명해야 반영돼요.'; });
      $$('[data-edel]', m).forEach(b => b.onclick = () => { const i = +b.dataset.edel; if (!confirmInline(b, `${evs[i].name} 평가표를 삭제할까요?`)) return; evs.splice(i, 1); if (editIdx === i) { editIdx = -1; cur = blank(); } else if (editIdx > i) editIdx--; draw(); });
      if ($('#evNew', m)) $('#evNew', m).onclick = () => { editIdx = -1; cur = blank(); signDirty = false; draw(); };
      $('#evAdd', m).onclick = () => {
        readForm();
        const miss = CRIT.filter(([k]) => cur.scores[k] === undefined || cur.scores[k] === '').length;
        const err = miss ? `점수 ${miss}칸이 비어 있어요.` : !cur.name ? '평가위원 성명을 입력해 주세요.' : !cur.sign ? '서명란에 서명해 주세요.' : '';
        if (err) { $('#evMsg', m).textContent = err; return false; }
        const dup = evs.findIndex((e, i) => i !== editIdx && e.name === cur.name);
        if (dup >= 0) { $('#evMsg', m).textContent = `${cur.name} 위원의 평가표가 이미 있어요. 목록에서 [수정]을 눌러 주세요.`; return false; }
        cur.savedAt = now();
        if (editIdx >= 0) evs[editIdx] = cur; else evs.push(cur);
        S.evaluator = { name: cur.name, org: cur.org, title: cur.title }; save();
        toast(`${cur.name} 위원 평가표 ${editIdx >= 0 ? '수정' : '추가'} (합계 ${total(cur.scores)}점)`);
        editIdx = -1; cur = blank(); signDirty = false; draw();
        return true;
      };
      $('#mc2', m).onclick = () => { m.hidden = true; };
      $('#mc', m).onclick = () => { m.hidden = true; };
      $('#msave', m).onclick = async () => {
        readForm(); // 작성 중인 평가표가 있으면 [평가표 추가]를 누른 것처럼 먼저 목록에 넣음(빠뜨리고 [저장]만 눌러도 반영)
        if ((Object.values(cur.scores).some(v => v !== '' && v !== undefined) || cur.sign) && !$('#evAdd', m).onclick()) return;
        const before = (a.evals[cid] || []).map(e => e.name);
        a.docs[cid] = [...docs]; a.dpass[cid] = dp; a.evals[cid] = evs.map(stripSign); // 서명 이미지는 저장하지 않음
        if (memo.dirty) { if (memo.text.trim()) a.dmemo[cid] = { text: memo.text.trim(), by: memo.by || $('#dMemoBy', m).value.trim(), at: now() }; else delete a.dmemo[cid]; }
        save();
        m.hidden = true; render();
        const where = await syncEvals(p, c, evs, before);
        toast(`${c.name} 평가를 저장했어요 (평가위원 ${evs.length}명, 평균 ${avg(evs)}점) · ${where}`, 5000);
      };
    };
    function confirmInline(btn, msg) { // 브라우저 확인창 없이 두 번 눌러 삭제
      if (btn.dataset.armed) return true;
      btn.dataset.armed = '1'; btn.textContent = '한 번 더'; btn.title = msg; $('#evMsg', m).textContent = msg + ' [한 번 더]를 누르면 삭제돼요.';
      setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = '삭제'; } }, 3000);
      return false;
    }
    function bindSig() { // 서명 패드: 마우스·펜·터치 모두 지원
      const cv = $('#sig', m), hint = $('.sig-hint', m), ctx = cv.getContext('2d');
      const ratio = window.devicePixelRatio || 1, W = 260, H = 90;
      cv.width = W * ratio; cv.height = H * ratio; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0c0a09';
      if (cur.sign) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, W, H); img.src = cur.sign; }
      let drawing = false, last = null;
      const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.onpointerdown = e => { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); hint.hidden = true; ctx.beginPath(); ctx.arc(last[0], last[1], 1.1, 0, Math.PI * 2); ctx.fillStyle = '#0c0a09'; ctx.fill(); };
      cv.onpointermove = e => { if (!drawing) return; const p2 = pos(e); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); last = p2; signDirty = true; };
      cv.onpointerup = cv.onpointercancel = () => { if (drawing) { drawing = false; signDirty = true; cur.sign = cv.toDataURL('image/png'); } };
      $('#sigClear', m).onclick = () => { ctx.clearRect(0, 0, W, H); cur.sign = ''; signDirty = false; hint.hidden = false; };
    }
    draw();
  }

  // ---------- 모달 닫기 · 라우팅 ----------
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#mc') && $('#mc').click(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) $('#mc') && $('#mc').click(); });
  $$('#nav button').forEach(b => b.onclick = () => { S.view = b.dataset.view; save(); render(); scrollTo(0, 0); });
  // 로고(창업 지원사업 레이더) 클릭 → 홈: 레이더 첫 화면으로 이동하고 검색·필터 초기화
  // ---------- 푸터 ----------
  $$('[data-fview]').forEach(b => b.onclick = () => { $('#modal').hidden = true; S.view = b.dataset.fview; save(); render(); scrollTo({ top: 0, behavior: 'smooth' }); });
  $('[data-fhome]').onclick = e => { e.preventDefault(); $('#home').click(); };
  // 내 설정 초기화: 나만 쓰는 정보(스크랩·비교·검색 조건·관심 키워드)만 비우고 안내·신청 기록은 남김
  $('#resetMine').onclick = () => {
    if (!confirm('스크랩·비교 담기·비교 이력·검색 조건·관심 키워드를 모두 비웁니다. 계속할까요?')) return;
    Object.assign(S, { keywords: [], kwOn: true, scraps: {}, scrapDate: {}, compare: [], history: [], hq: '', q: '', filters: {}, range: 'all', from: '', to: '', scrapOnly: false, hideClosed: false, sort: 'recent', summary: 'all' });
    save(); render(); toast('내 설정을 초기화했어요');
  };
  // 이 PC의 평가·메모 기록 지우기: 공용 PC에서 평가위원 정보·의견·메모가 남지 않게 함(DB·구글 시트는 그대로)
  $('#resetEval').onclick = () => {
    if (!confirm('이 브라우저에 저장된 평가표(평가위원 이름·소속·점수·의견), 서류 확인·서류평가 메모, 기업 메모, 수동 등록자 이름을 모두 지웁니다.\n데이터베이스와 구글 시트에 이미 보낸 값은 지워지지 않아요. 계속할까요?')) return;
    S.apps = {}; S.cmemo = {}; delete S.evaluator;
    Object.values(S.manual || {}).forEach(o => Object.values(o).forEach(r => { r.by = ''; }));
    $('#modal').hidden = true; save(); render(); toast('이 PC의 평가·메모 기록을 지웠어요');
  };
  // 맨 위로 떠 있는 버튼: 400px 넘게 내려가면 나타남
  const fab = $('#fabTop');
  fab.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
  addEventListener('scroll', () => { fab.hidden = scrollY < 400; }, { passive: true });
  $('#ftVisit').textContent = S.lastVisit; $('#ftPrev').textContent = S.prevVisit;
  $('#ftP').textContent = P.length; $('#ftC').textContent = C.length;
  $('#home').onclick = e => { e.preventDefault(); $('#modal').hidden = true; S.view = 'radar'; S.detail = null; showFilter = false; resetFilters(); scrollTo(0, 0); };
  function render() {
    const v = S.view === 'detail' ? (S.back === 'bookmark' ? 'bookmark' : 'radar') : S.view;
    const bn = Object.keys(S.scraps).filter(byId).length; $('#bmN').textContent = bn; $('#bmN').hidden = !bn; // 헤더 북마크 개수
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    ({ radar: viewRadar, bookmark: viewBookmark, detail: viewDetail, status: viewStatus, apply: viewApply, history: viewHistory }[S.view] || (() => { S.view = 'radar'; viewRadar(); }))(); // 알 수 없는 화면 이름이면 레이더로
    renderBar();
  }
  // 스크랩 JSON 내보내기·불러오기 (선택 실습)
  function exportScraps() {
    const data = JSON.stringify({ scraps: S.scraps, scrapDate: S.scrapDate || {} }, null, 2);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = 'radar-scraps.json'; a.click();
  }
  window.radar = { exportScraps };
  render();
})();
