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
  const CRIT = [['biz', '사업성', 30], ['tech', '기술성', 30], ['grow', '성장 가능성', 20], ['team', '팀 역량', 20]];
  const STAGES = ['신청서류 확인', '적정성 검토', '서류평가', '발표평가', '최종 선정'];

  // ---------- 저장소(로컬 스토리지) ----------
  const defaults = () => ({
    keywords: [], kwOn: true, scraps: {}, q: '', filters: {}, range: 'all', from: '', to: '', scrapOnly: false,
    hideClosed: false, sort: 'recent', summary: 'all', compare: [], history: [], sel: {}, msg: {}, notified: {}, apps: {}, view: 'radar', detail: null, tab: 'prog', ap: null
  });
  let S = defaults();
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 저장소 사용 불가 시 메모리만 사용 */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 무시 */ } };
  let showFilter = false;

  // ---------- 날짜 유틸(한국 날짜 기준) ----------
  const kstToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const dn = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
  const fromDn = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const today = () => kstToday();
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
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }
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
  function matches(p) { // 지역(전국은 모두)·창업 단계가 같고 관심 키워드가 1개 이상 겹치는 기업
    return C.map(c => {
      const common = c.keywords.filter(k => p.keywords.includes(k));
      const okRegion = p.region === '전국' || p.region === c.region;
      return okRegion && p.stage === c.stage && common.length ? { c, common } : null;
    }).filter(Boolean);
  }
  const nKey = (pid, cid) => pid + '|' + cid;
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
  function visible() {
    const q = S.q.trim().toLowerCase();
    const kws = S.kwOn ? S.keywords : [];
    let list = P.filter(p => {
      if (S.summary !== 'all' && status(p) !== S.summary) return false;
      if (!passes(p)) return false;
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
    const d = dday(p), st = status(p);
    const cls = st === '마감' ? 'b-gray' : d <= 3 ? 'b-red' : d <= 7 ? 'b-oc' : 'b-g';
    const sc = !!S.scraps[p.id], cp = S.compare.includes(p.id);
    return `<article class="card ${sc ? 'scrapped' : ''}" tabindex="0" data-open="${p.id}">
      <div class="acts">
        <button class="icon cmp ${cp ? 'on' : ''}" data-cmp="${p.id}" title="비교 담기" aria-label="비교 담기" aria-pressed="${cp}">${cp ? '◼' : '◻'}</button>
        <button class="icon ${sc ? 'on' : ''}" data-scrap="${p.id}" title="스크랩" aria-label="스크랩" aria-pressed="${sc}">${sc ? '★' : '☆'}</button>
      </div>
      <h3>${esc(p.name)}</h3>
      <div><span class="badge ${cls}">${ddayLabel(p)}</span> <span class="badge">${st}</span> ${S.notified && Object.keys(S.notified).some(k => k.startsWith(p.id + '|')) ? '<span class="badge b-g">안내함</span>' : ''}</div>
      <div class="meta">${esc(p.org)} · ${esc(p.region)} · ${esc(p.stage)}</div>
      <div><span class="tag">${esc(p.field)}</span> <span class="tag">${esc(p.target)}</span></div>
      <div class="meta">접수 ${md(p.start)} ~ ${md(p.end)}</div>
      <div class="meta">준비 마감 <b>${md(prepDeadline(p))}</b> <small>(주말·공휴일 제외 3영업일 전)</small></div>
      <div>${esc(p.desc)}</div>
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
    const list = visible();
    const cnt = k => P.filter(p => k === 'all' || status(p) === k).length;
    const sums = [['all', '전체 공고'], ['접수 중', '접수 중'], ['접수 예정', '접수 예정'], ['마감', '마감']];
    app.innerHTML = `
      <h1>지원사업 레이더</h1><p class="sub">오늘 ${today()} · 관심 키워드에 맞는 공고를 확인하고 입주기업 안내를 준비해요.</p>
      <div class="summary">${sums.map(([k, l]) => `<button class="sum ${S.summary === k ? 'on' : ''}" data-sum="${k}"><span>${l}</span><b>${cnt(k)}</b></button>`).join('')}</div>
      <section class="box">
        <div class="row"><b>관심 키워드</b>
          ${S.keywords.map(k => `<span class="chip">${esc(k)}<button data-kdel="${esc(k)}" aria-label="${esc(k)} 삭제">×</button></span>`).join('') || '<span class="meta">등록한 키워드가 없으면 전체 공고를 보여요</span>'}
          <input type="text" id="kw" placeholder="키워드 입력 후 엔터" size="16"><button class="btn sm" id="kwAdd">등록</button>
          ${S.keywords.length ? `<label><input type="checkbox" id="kwOn" ${S.kwOn ? 'checked' : ''}> 키워드 적용</label>` : ''}
          <span style="flex:1"></span><button class="btn sm" id="exp">스크랩 내보내기</button><label class="btn sm">불러오기<input type="file" id="imp" accept="application/json" hidden></label><button class="btn sm" id="resetAll">내 설정 초기화</button></div>
        <div class="row" style="margin-top:16px">
          <input type="text" id="q" placeholder="공고명·키워드·지원 내용 검색" value="${esc(S.q)}">
          <button class="btn ${showFilter ? 'open' : ''}" id="fToggle">상세 필터 <span class="arrow">▾</span></button>
          <button class="btn pri" id="qGo">검색</button></div>
        ${showFilter ? filterHtml() : ''}
        <div class="chips">${chipsHtml()}</div>
      </section>
      <div class="row sp"><h2>지원사업 공고 ${list.length}건 <span class="meta">${today()}</span></h2>
        <div class="row"><label><input type="checkbox" id="hideClosed" ${S.hideClosed ? 'checked' : ''}> 마감 공고 숨기기</label>
        <label>정렬 <select id="sort">${[['recent', '최근 접수 시작순'], ['deadline', '마감 임박순'], ['name', '공고명 가나다순']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <div class="cards" style="margin-top:8px">${list.length ? list.map(cardHtml).join('') : '<div class="empty">조건에 맞는 공고가 없어요. 검색어나 선택한 조건을 줄여 보세요.</div>'}</div>`;
    bindRadar();
  }
  function bindRadar() {
    const rerender = () => { save(); render(); };
    const go = () => { S.q = $('#q').value; rerender(); };
    $$('[data-sum]').forEach(b => b.onclick = () => { // 다른 조건은 풀고 해당 상태만 보여 줌
      S.summary = b.dataset.sum; S.q = ''; S.filters = {}; S.range = 'all'; S.scrapOnly = false; S.hideClosed = false; S.kwOn = false; rerender();
    });
    $('#qGo').onclick = go;
    $('#q').onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#fToggle').onclick = () => { showFilter = !showFilter; render(); };
    const addKw = () => { const v = $('#kw').value.trim(); if (!v) return; if (!S.keywords.includes(v)) S.keywords.push(v); S.kwOn = true; S.summary = 'all'; rerender(); };
    $('#kwAdd').onclick = addKw;
    $('#kw').onkeydown = e => { if (e.key === 'Enter') addKw(); };
    $$('[data-kdel]').forEach(b => b.onclick = () => { S.keywords = S.keywords.filter(k => k !== b.dataset.kdel); rerender(); });
    if ($('#kwOn')) $('#kwOn').onchange = e => { S.kwOn = e.target.checked; rerender(); };
    $('#resetAll').onclick = () => { S.keywords = []; S.scraps = {}; S.scrapDate = {}; rerender(); toast('스크랩과 키워드를 지웠어요(공고 데이터는 그대로)'); };
    $('#exp').onclick = exportScraps;
    $('#imp').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); Object.assign(S.scraps, d.scraps || {}); S.scrapDate = Object.assign(S.scrapDate || {}, d.scrapDate || {}); rerender(); toast('스크랩을 불러왔어요'); } catch (x) { toast('파일을 읽지 못했어요'); } }); };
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
      if (t === 'q') S.q = '';
      else if (t === 'f') { const [k, v] = b.dataset.v.split('\u0001'); S.filters[k] = (S.filters[k] || []).filter(x => x !== v); if (!S.filters[k].length) delete S.filters[k]; }
      else if (t === 'range') { S.range = 'all'; S.from = S.to = ''; }
      else S[t] = false;
      rerender();
    });
    bindCards();
  }
  function resetFilters() { S.q = ''; S.filters = {}; S.range = 'all'; S.from = S.to = ''; S.scrapOnly = false; S.hideClosed = false; S.summary = 'all'; save(); render(); }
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
  function viewHistory() {
    app.innerHTML = `<h1>비교 이력</h1><p class="sub">비교한 공고를 최근 순으로 보여요.</p>` + (S.history.length ? S.history.map((h, i) => `
      <div class="box row sp"><div><b>${esc(h.at)}</b><div>${h.ids.map(id => esc(byId(id).name)).join(' · ')}</div></div>
      <div class="row"><button class="btn" data-hopen="${i}">다시 보기</button><button class="btn" data-hdel="${i}">삭제</button></div></div>`).join('') : '<div class="empty">아직 비교한 이력이 없어요. 레이더에서 ◻ 아이콘으로 공고를 담아 보세요.</div>');
    $$('[data-hopen]').forEach(b => b.onclick = () => openCompare(S.history[b.dataset.hopen].ids, false));
    $$('[data-hdel]').forEach(b => b.onclick = () => { S.history.splice(b.dataset.hdel, 1); save(); render(); });
  }

  // ---------- 공고 상세 ----------
  function openDetail(id) { S.view = 'detail'; S.detail = id; save(); render(); scrollTo(0, 0); }
  function defaultMsg(p, cs) {
    const names = cs.map(c => c.name).join(', ');
    return `안녕하세요, ${names} 담당자님.\n센터에서 '${p.name}' 공고를 안내드려요.\n\n- 주관: ${p.org}\n- 지원 내용: ${p.desc}\n- 접수 기간: ${p.start} ~ ${p.end}\n- 내부 준비 마감 권장: ${prepDeadline(p)}\n\n신청 자격은 공고문을 꼭 확인해 주세요. 궁금한 점은 편하게 문의 주세요.`;
  }
  function viewDetail() {
    const p = byId(S.detail);
    if (!p) { S.view = 'radar'; return render(); }
    const ms = matches(p), sel = S.sel[p.id] || [], cs = ms.filter(m => sel.includes(m.c.id)).map(m => m.c);
    const msg = S.msg[p.id] != null ? S.msg[p.id] : (cs.length ? defaultMsg(p, cs) : '');
    const allDone = cs.length && cs.every(c => isDone(p.id, c.id));
    app.innerHTML = `
      <p><button class="btn sm" id="back">← 레이더로</button></p>
      <section class="box"><div class="row sp"><h1>${esc(p.name)}</h1>
        <div class="row"><button class="icon ${S.scraps[p.id] ? 'on' : ''}" id="dScrap" aria-label="스크랩">${S.scraps[p.id] ? '★' : '☆'}</button></div></div>
        <p><span class="badge ${dday(p) < 0 ? 'b-gray' : dday(p) <= 7 ? 'b-red' : 'b-g'}">${ddayLabel(p)}</span> <span class="badge">${status(p)}</span></p>
        <dl class="kv"><dt>주관기관</dt><dd>${esc(p.org)}</dd><dt>지원 분야</dt><dd>${esc(p.field)}</dd><dt>지역 · 단계</dt><dd>${esc(p.region)} · ${esc(p.stage)} · 대상 ${esc(p.target)}</dd>
        <dt>접수 기간</dt><dd>${p.start} ~ ${p.end}</dd><dt>내부 준비 마감</dt><dd><b>${prepDeadline(p)}</b> <small class="meta">주말·공휴일 제외 3영업일 전</small></dd>
        <dt>키워드</dt><dd>${p.keywords.map(k => `<span class="tag">${esc(k)}</span>`).join(' ')}</dd><dt>지원 내용</dt><dd>${esc(p.desc)}</dd></dl></section>
      <section class="box"><h2>매칭 입주기업 ${ms.length}곳</h2>
        <p class="meta">지역(전국 공고는 모두)·창업 단계가 같고 관심 키워드가 겹치는 기업이에요. 신청 자격 확정은 아니니 담당자가 확인해 주세요.</p>
        ${ms.length ? `<div class="scroll-x"><table><tr><th></th><th>기업명</th><th>분야</th><th>지역·단계</th><th>매칭 이유</th><th>안내 상태</th></tr>
        ${ms.map(({ c, common }) => { const n = S.notified[nKey(p.id, c.id)]; return `<tr><td><input type="checkbox" data-sel="${c.id}" ${sel.includes(c.id) ? 'checked' : ''} aria-label="${esc(c.name)} 선택"></td><td>${esc(c.name)}</td><td>${esc(c.field)}</td><td>${esc(c.region)} · ${esc(c.stage)}</td><td>키워드 일치: ${common.map(esc).join(', ')}</td><td>${n ? `<span class="good">안내 완료</span> ${n.date}` : '<span class="meta">미안내</span>'}</td></tr>`; }).join('')}</table></div>`
        : '<div class="empty">맞는 입주기업이 없어요. 지역·창업 단계·키워드를 확인해 보세요.</div>'}</section>
      <section class="box"><h2>선택 기업 공통 안내</h2>
        ${cs.length ? `<p class="meta">선택: ${cs.map(c => esc(c.name)).join(', ')}</p><textarea id="msg" aria-label="안내 문구">${esc(msg)}</textarea>
        <div class="row" style="margin-top:8px"><button class="btn" id="mcopy">복사</button>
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
  const PALETTE = ['#1f7a5c', '#b7791f', '#2563eb', '#d64545', '#6b7c75', '#7c3aed', '#0891b2'];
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
    return a;
  }
  function applicants(p) {
    const real = C.filter(c => isDone(p.id, c.id));
    const out = [...real]; // 8곳보다 적으면 입주기업 10곳 중 가상 신청 기업으로 채움
    C.forEach(c => { if (out.length < 8 && !out.includes(c)) out.push(c); });
    return out.map(c => ({ c, virtual: !real.includes(c) }));
  }
  const total = sc => CRIT.reduce((s, [k]) => s + (+sc[k] || 0), 0);
  function calcApply(p) { // 신청 기업별 단계·점수·순위 계산
    const a = appState(p.id), list = applicants(p), skipDoc = list.length <= a.recruit * 2;
    const rows = list.map(({ c, virtual }) => {
      const docs = a.docs[c.id] || [], full = DOCS.every(d => docs.includes(d)), sc = a.scores[c.id] || {};
      const stage = !full ? 0 : (!skipDoc && !a.dpass[c.id]) ? 2 : 3;
      return { c, virtual, docs, full, sc, stage, tot: total(sc), scored: CRIT.every(([k]) => sc[k] !== undefined && sc[k] !== '') };
    });
    const ranked = rows.filter(r => r.stage === 3 && r.scored && r.tot >= 70).sort((x, y) => y.tot - x.tot);
    ranked.forEach((r, i) => { r.rank = i + 1; r.final = i < a.recruit; });
    return { a, rows, skipDoc, ranked };
  }
  function viewApply() {
    if (!S.ap || !byId(S.ap)) S.ap = (P.find(p => Object.keys(S.notified).some(k => k.startsWith(p.id + '|'))) || P[2]).id;
    const p = byId(S.ap), { a, rows, skipDoc, ranked } = calcApply(p);
    const sum = [['신청 기업', rows.length], ['서류 완료', rows.filter(r => r.full).length], ['점수 입력 완료', rows.filter(r => r.stage === 3 && r.scored).length], ['최종 선정', ranked.filter(r => r.final).length + ' / ' + a.recruit]];
    const stageTxt = r => !r.full ? '신청서류 확인' : r.stage === 2 ? '서류평가' : r.final ? '최종 선정' : '발표평가';
    app.innerHTML = `<h1>신청·평가 현황</h1><p class="sub">목록에서 기업별 [평가 입력]을 눌러 서류·점수를 입력하고 저장해요. 모든 값은 가상 데이터예요.</p>
      <section class="box row"><label>공고 <select id="apSel">${P.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>모집 규모 <input type="number" id="recruit" min="1" max="8" value="${a.recruit}" class="score"> 곳</label>
        <span class="meta">${skipDoc ? `신청 ${rows.length}곳 ≤ 2배수(${a.recruit * 2}곳) → <b>서류평가 생략</b>, 발표평가로` : `신청 ${rows.length}곳 > 2배수(${a.recruit * 2}곳) → <b>서류평가</b> 진행`}</span></section>
      <div class="summary">${sum.map(([l, n]) => `<div class="sum"><span>${l}</span><b>${n}</b></div>`).join('')}</div>
      <div class="box"><p class="meta">단계: ${STAGES.join(' → ')}</p><div class="scroll-x"><table>
        <tr><th>기업</th><th>서류(필수 ${DOCS.length}종)</th><th>현재 단계</th><th>합계(100)</th><th>결과</th><th></th></tr>
        ${rows.map(r => `<tr><td>${esc(r.c.name)}${r.virtual ? ' <span class="badge b-gray">가상</span>' : ''}</td>
          <td>${DOCS.filter(d => r.docs.includes(d)).length} / ${DOCS.length}${r.full ? ' <span class="good">✓</span>' : ''}</td>
          <td>${stageTxt(r)}</td><td>${r.stage === 3 && r.scored ? `<b>${r.tot}</b>` : '-'}</td>
          <td>${r.stage < 3 ? '<span class="meta">진행 중</span>' : !r.scored ? '<span class="meta">점수 입력 전</span>' : r.tot < 70 ? '<span class="bad">기준 미달</span>' : `${r.rank}위 ${r.final ? '<span class="badge b-g">최종 선정</span>' : '<span class="badge b-gray">예비</span>'}`}</td>
          <td><button class="btn sm pri" data-eval="${r.c.id}">평가 입력</button></td></tr>`).join('')}</table></div></div>`;
    $('#apSel').onchange = e => { S.ap = e.target.value; save(); render(); };
    $('#recruit').onchange = e => { a.recruit = Math.max(1, Math.min(8, +e.target.value || 1)); save(); render(); };
    $$('[data-eval]').forEach(b => b.onclick = () => openEval(p, b.dataset.eval));
  }
  function openEval(p, cid) { // 기업별 평가 입력 레이어 (저장 버튼을 눌러야 반영)
    const { a, skipDoc } = calcApply(p), c = cById(cid);
    const docs = new Set(a.docs[cid] || []), sc = Object.assign({}, a.scores[cid] || {});
    let dp = !!a.dpass[cid];
    const m = $('#modal'); m.hidden = false;
    const readScores = () => $$('[data-k]', m).forEach(i => { const mx = CRIT.find(x => x[0] === i.dataset.k)[2]; sc[i.dataset.k] = i.value === '' ? '' : Math.max(0, Math.min(mx, +i.value)); });
    const draw = () => {
      const full = DOCS.every(d => docs.has(d)), scoreOpen = full && (skipDoc || dp);
      const tot = CRIT.reduce((s, [k]) => s + (+sc[k] || 0), 0);
      m.innerHTML = `<div style="max-width:640px"><div class="row sp"><h2>${esc(c.name)} 평가 입력</h2><button class="btn" id="mc">닫기</button></div>
        <p class="meta">${esc(p.name)}</p>
        <h3>① 제출서류</h3><div>${[...DOCS, 'IR 자료(선택)'].map(d => `<label style="display:block"><input type="checkbox" data-d="${d}" ${docs.has(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
        <p>${full ? '<span class="good">적정성 검토 통과</span>' : '<span class="bad">필수 서류가 모두 체크돼야 다음 단계로 가요</span>'}</p>
        <h3>② 서류평가</h3>${!full ? '<p class="meta">서류를 먼저 완료해 주세요.</p>' : skipDoc ? '<p class="meta">신청 기업 수가 2배수 이내라 생략돼요.</p>' : `<label><input type="checkbox" id="dp" ${dp ? 'checked' : ''}> 서류평가 통과</label>`}
        <h3>③ 발표평가 점수</h3>${scoreOpen ? `<table>${CRIT.map(([k, l, mx]) => `<tr><th>${l} <small>(0~${mx})</small></th><td><input type="number" class="score" min="0" max="${mx}" data-k="${k}" value="${sc[k] ?? ''}"></td></tr>`).join('')}<tr><th>합계</th><td><b>${tot}</b> / 100 ${tot >= 70 ? '<span class="good">통과</span>' : '<span class="bad">70점 미만</span>'}</td></tr></table>` : '<p class="meta">서류(및 서류평가)가 끝나면 입력할 수 있어요.</p>'}
        <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="mc2">취소</button><button class="btn pri" id="msave">저장</button></div></div>`;
      $$('[data-d]', m).forEach(i => i.onchange = () => { readScores(); i.checked ? docs.add(i.dataset.d) : docs.delete(i.dataset.d); draw(); });
      if ($('#dp', m)) $('#dp', m).onchange = e => { readScores(); dp = e.target.checked; draw(); };
      $$('[data-k]', m).forEach(i => i.onchange = () => { readScores(); draw(); });
      $('#mc2', m).onclick = () => { m.hidden = true; };
      $('#mc', m).onclick = () => { m.hidden = true; };
      $('#msave', m).onclick = () => {
        readScores();
        a.docs[cid] = [...docs]; a.dpass[cid] = dp; a.scores[cid] = sc; save();
        m.hidden = true; render(); toast(c.name + ' 평가를 저장했어요');
      };
    };
    draw();
  }

  // ---------- 모달 닫기 · 라우팅 ----------
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#mc') && $('#mc').click(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) $('#mc') && $('#mc').click(); });
  $$('#nav button').forEach(b => b.onclick = () => { S.view = b.dataset.view; save(); render(); scrollTo(0, 0); });
  function render() {
    const v = S.view === 'detail' ? 'radar' : S.view;
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    ({ radar: viewRadar, detail: viewDetail, status: viewStatus, apply: viewApply, history: viewHistory })[S.view]();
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
