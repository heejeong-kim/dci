(() => {
  'use strict';
  // 실습용 CSV를 JSON으로 바꾼 data/data.js를 읽어 씁니다. (원본 CSV는 그대로입니다)
  const { programs = [], startups = [] } = window.STARTUP_RADAR_DATA || {};
  const main = document.getElementById('main');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const value = (program, key) => escape(program[key] || '정보 없음');
  const pin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="9.5" r="2.5" fill="currentColor"/></svg>';
  // 지원 분야별 배지 색
  const CATEGORY = { '사업화': 'c-biz', '기술개발': 'c-tech', '멘토링·컨설팅': 'c-mentor', '시설·공간': 'c-space', '행사·네트워크': 'c-event', '글로벌': 'c-global', '인력': 'c-people' };
  const tags = program => `<div class="tags"><span class="tag region">${pin}${value(program, '지역')}</span><span class="tag cat ${CATEGORY[program['지원 분야']] || ''}">${value(program, '지원 분야')}</span></div>`;
  const intro = (label, title, description) => `<div class="intro">${label ? `<span class="label">${label}</span>` : ''}<h1>${title}</h1><p class="muted">${description}</p></div>`;
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const arrowRight = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const backIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';


  // 스크랩: 공고 id와 스크랩한 시각을 로컬 스토리지에 저장해 새로고침해도 남깁니다.
  const SCRAP_KEY = 'radar-scraps';
  const readScraps = () => { try { const v = JSON.parse(localStorage.getItem(SCRAP_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const writeScraps = list => { try { localStorage.setItem(SCRAP_KEY, JSON.stringify(list)); } catch { /* 저장 공간을 못 쓰면 이번 화면에서만 유지 */ } };
  const isScrapped = id => readScraps().some(item => item.id === id);
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const scrapButton = program => { const on = isScrapped(program.id); return `<button type="button" class="scrap${on ? ' is-on' : ''}" data-scrap="${escape(program.id)}" aria-pressed="${on}" aria-label="${value(program, '공고명')} 스크랩" title="스크랩">${star}</button>`; };
  const scrapCount = () => readScraps().filter(item => programs.some(p => p.id === item.id)).length;

  // 오늘 날짜 기준 D-day (화면 체험용 표시)
  function dday(dateText) {
    const end = new Date(`${dateText}T00:00:00`);
    if (Number.isNaN(end.getTime())) return { text: '날짜 확인', tone: '' };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((end - today) / 86400000);
    if (diff < 0) return { text: '마감', tone: 'closed' };
    if (diff === 0) return { text: 'D-day', tone: 'hot' };
    return { text: `D-${diff}`, tone: diff <= 7 ? 'hot' : diff <= 14 ? 'warm' : '' };
  }
  const badge = program => { const d = dday(program['마감일']); return `<span class="dday ${d.tone}">${d.text}</span>`; };

  const radarArt = `<div class="radar-art" aria-hidden="true"><span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span><span class="sweep"></span><span class="blip b1"></span><span class="blip b2"></span><span class="blip b3"></span><span class="core"></span></div>`;

  const PER_PAGE = 9;
  const hero = (inner, extra = '') => `<section class="hero${extra}"><div class="container hero-inner">${inner}</div></section>`;

  function pager(page, total) {
    if (total <= 1) return '';
    const btn = (n, label, cls = '', aria = '') => `<a class="page ${cls}" href="#page/${n}"${aria}>${label}</a>`;
    const prev = page > 1 ? btn(page - 1, backIcon, 'step', ' aria-label="이전 페이지"') : `<span class="page step off" aria-hidden="true">${backIcon}</span>`;
    const next = page < total ? btn(page + 1, arrowRight, 'step', ' aria-label="다음 페이지"') : `<span class="page step off" aria-hidden="true">${arrowRight}</span>`;
    const nums = Array.from({ length: total }, (_, i) => i + 1).map(n => btn(n, n, n === page ? 'on' : '', n === page ? ' aria-current="page"' : '')).join('');
    return `<nav class="pager" aria-label="공고 페이지">${prev}${nums}${next}</nav>`;
  }

  // 검색: 공고명·주관기관·키워드·지원 내용에 검색어가 들어 있는 공고만 남김 (원래 번호 유지)
  let query = '';
  const matched = () => programs.map((_, i) => i).filter(i => !query || ['공고명', '주관기관', '키워드', '지원 내용'].some(k => String(programs[i][k] ?? '').toLowerCase().includes(query.toLowerCase())));

  function results(page) {
    const idx = matched();
    const total = Math.max(1, Math.ceil(idx.length / PER_PAGE));
    page = Math.min(Math.max(1, page), total);
    const start = (page - 1) * PER_PAGE;
    const list = idx.slice(start, start + PER_PAGE);
    const cards = list.length ? `<div class="grid">${list.map(i => { const program = programs[i]; return `<div class="card"><a class="card-link" href="#program/${i}" aria-label="${value(program, '공고명')} 상세 보기"></a><div class="card-top"><span class="agency">${value(program, '주관기관')}</span><span class="top-right">${badge(program)}${scrapButton(program)}</span></div><h3>${value(program, '공고명')}</h3>${tags(program)}<div class="card-bottom"><div class="meta"><span>${value(program, '창업 단계')}</span><span>~ ${value(program, '마감일')}</span></div><span class="go" aria-hidden="true">${arrow}</span></div></div>`; }).join('')}</div>` :
      '<div class="empty"><h2>검색 결과가 없어요</h2><p>다른 검색어로 다시 찾아보세요.</p></div>';
    return `<div id="results" aria-live="polite">${cards}${pager(page, total)}</div>`;
  }

  function radar(page = 1) {
    const soon = programs.filter(p => dday(p['마감일']).tone === 'hot').length;
    const top = hero(`<div class="hero-text">${intro('', '우리 기업에 맞는 기회를<br>한곳에서 찾아요', '관심 공고를 모아 보고, 맞는 입주기업에 보낼 안내를 준비합니다.')}
      <div class="stats"><div class="stat"><b>${programs.length}</b><span>지원사업 공고</span></div><div class="stat"><b>${soon}</b><span>7일 안 마감</span></div><div class="stat"><b>${startups.length}</b><span>입주기업</span></div></div></div>${radarArt}`, ' hero-main');
    return top + `<div class="container content"><div class="section-head"><h2>지원사업 공고 <span class="count">${matched().length}</span></h2><input type="search" id="search" class="search" placeholder="공고명·기관·키워드 검색" aria-label="공고 검색" value="${escape(query)}"></div><div class="scrap-bar"><span class="scrap-count">스크랩 <b id="scrap-count">${scrapCount()}</b>건</span><button type="button" class="btn" id="scrap-export">내보내기</button><label class="btn" for="scrap-import">불러오기</label><input type="file" id="scrap-import" accept=".json,application/json" hidden><span id="scrap-status" class="scrap-status" role="status" aria-live="polite"></span></div>${results(page)}</div>`;
  }

  function detail(index) {
    const program = programs[index];
    if (!program) return hero(`<div class="hero-text"><a class="back" href="#radar">${backIcon}레이더</a>${intro('', '공고를 찾을 수 없어요', '레이더에서 공고를 다시 선택해 주세요.')}</div>`, ' hero-sub');
    const fields = ['주관기관', '지원 분야', '지역', '창업 단계', '신청 대상', '시작일', '마감일', '키워드', '지원 내용'];
    const back = `#page/${Math.floor(Math.max(0, matched().indexOf(index)) / PER_PAGE) + 1}`;
    return hero(`<div class="hero-text"><a class="back" href="${back}">${backIcon}레이더</a><div class="detail-head">${intro('공고 상세', value(program, '공고명'), '공고 내용을 확인하고 입주기업 안내를 준비합니다.')}${badge(program)}</div>${tags(program)}</div>`, ' hero-sub') + `<div class="container content">
      <div class="detail-grid"><section class="panel" aria-label="공고 정보"><h2>공고 정보</h2><dl class="details">${fields.map(key => `<div class="${key === '지원 내용' ? 'full' : ''}"><dt>${key}</dt><dd>${value(program, key)}</dd></div>`).join('')}</dl></section>
      <div class="side">${companyPanel(index, program)}</div></div></div>`;
  }


  // 공고 상세: 입주기업을 고르면 아래 안내 문구·메모가 그 기업 기준으로 바뀜 (화면 확인용, 저장·발송 없음)
  const selectedCompany = {};   // 공고 번호 → 고른 기업 번호
  const memos = {};             // '공고-기업' → 메모 (새로고침하면 사라짐)
  function companyPanel(index, program) {
    if (!startups.length) return `<section class="panel"><h2>입주기업</h2><p class="muted">이 공고에 맞는 입주기업이 없어요.</p></section>`;
    const sel = selectedCompany[index] ?? 0;
    const company = startups[sel];
    const name = value(company, '기업명');
    const key = `${index}-${sel}`;
    const list = startups.map((c, i) => `<button type="button" class="sample-company${i === sel ? ' is-selected' : ''}" data-company="${i}" aria-pressed="${i === sel}"><span class="avatar" aria-hidden="true">${escape(String(c['기업명']).replace('가상 ', '').slice(0, 1))}</span><div><h3>${value(c, '기업명')}</h3><p>${value(c, '분야')} · ${value(c, '지역')} · ${value(c, '창업 단계')}</p></div></button>`).join('');
    return `<section class="panel"><h2>입주기업 <span class="count">${startups.length}</span></h2><p class="muted">기업을 누르면 아래 안내가 그 기업 기준으로 바뀝니다.</p><div class="sample-companies">${list}</div></section>
      <section class="panel note"><p class="target">선택한 기업 <b>${name}</b></p><h2>안내 문구</h2><p class="placeholder">[가상 안내] ${name} 담당자님, ${value(program, '공고명')} 공고를 안내드립니다. 접수 기간은 ${value(program, '시작일')}부터 ${value(program, '마감일')}까지이며, ${value(company, '분야')} 분야·${value(company, '창업 단계')} 기업에 맞는 공고입니다.</p>
      <label class="memo-label" for="memo">메모</label><textarea id="memo" class="memo" data-memo="${key}" rows="3" placeholder="${name}에 남길 메모 (예: 12/5 전화 안내 예정)">${escape(memos[key] || '')}</textarea><p class="muted small">화면 확인용 · 메모는 새로고침하면 사라지고, 이메일 발송은 하지 않습니다.</p></section>`;
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.sample-company[data-company]');
    if (!btn) return;
    const m = /^program\/(\d+)$/.exec(location.hash.slice(1));
    if (!m) return;
    selectedCompany[Number(m[1])] = Number(btn.dataset.company);
    render();
    const again = document.querySelector(`.sample-company[data-company="${btn.dataset.company}"]`); if (again) again.focus();
  });

  const setStatus = text => { const el = document.getElementById('scrap-status'); if (el) el.textContent = text; };
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.scrap[data-scrap]');
    if (btn) {
      const id = btn.dataset.scrap;
      const list = readScraps();
      const next = list.some(item => item.id === id) ? list.filter(item => item.id !== id) : [...list, { id, scrappedAt: new Date().toISOString() }];
      writeScraps(next);
      const on = next.some(item => item.id === id);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on);
      const count = document.getElementById('scrap-count'); if (count) count.textContent = scrapCount();
      return;
    }
    if (!e.target.closest('#scrap-export')) return;
    const list = readScraps().filter(item => programs.some(p => p.id === item.id)).map(item => ({ id: item.id, 공고명: programs.find(p => p.id === item.id)['공고명'], scrappedAt: item.scrappedAt }));
    if (!list.length) { setStatus('내보낼 스크랩이 없어요. ★을 눌러 공고를 담아 보세요.'); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'radar-scraps.json'; link.click();
    URL.revokeObjectURL(url);
    setStatus(`${list.length}건을 radar-scraps.json으로 내려받았어요.`);
  });
  document.addEventListener('change', async (e) => {
    if (!e.target.matches('#scrap-import')) return;
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const items = (Array.isArray(data) ? data : data.scraps) || [];
      const seen = new Set();
      const list = items.filter(item => item && programs.some(p => p.id === item.id) && !seen.has(item.id) && seen.add(item.id)).map(item => ({ id: item.id, scrappedAt: item.scrappedAt || new Date().toISOString() }));
      if (!list.length) { setStatus('이 파일에서 불러올 공고를 찾지 못했어요. radar-scraps.json 파일이 맞는지 확인해 주세요.'); e.target.value = ''; return; }
      writeScraps(list);
      render();
      setStatus(`${list.length}건을 불러왔어요.`);
    } catch { setStatus('파일을 읽지 못했어요. 내보내기로 받은 radar-scraps.json을 골라 주세요.'); e.target.value = ''; }
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches('#search')) return;
    query = e.target.value.trim();
    if (location.hash !== '#page/1') history.replaceState(null, '', '#page/1');
    document.getElementById('results').outerHTML = results(1);
    document.querySelector('.section-head .count').textContent = matched().length;
  });
  document.addEventListener('input', (e) => { if (e.target.matches('.memo[data-memo]')) memos[e.target.dataset.memo] = e.target.value; });

  function briefing() {
    return hero(`<div class="hero-text">${intro('주간 브리핑', '한 주의 안내를 한눈에', '월~일 활동을 모아 보는 화면 예시입니다. 아래 내용은 실제 스크랩·안내 기록이 아닙니다.')}</div>`, ' hero-sub') +
      `<div class="container content"><div class="brief-grid"><section class="panel"><h2>스크랩 공고 <span class="count">2</span></h2>${[0, 1].map(index => `<a class="brief-item" href="#program/${index}"><div><strong>${value(programs[index], '공고명')}</strong><span>접수 마감 · ${value(programs[index], '마감일')}</span></div>${badge(programs[index])}</a>`).join('')}</section><section class="panel"><h2>안내 내역 <span class="count">1</span></h2><a class="brief-item" href="#program/0"><div><strong>${value(programs[0], '공고명')}</strong><span>대상 기업 · ${value(startups[2], '기업명')}</span></div><span class="done">안내 완료 예시</span></a></section></div></div>`;
  }

  function render(moveFocus = false) {
    const route = location.hash.slice(1) || 'radar';
    const match = /^program\/(\d+)$/.exec(route);
    const pageMatch = /^page\/(\d+)$/.exec(route);
    const active = route === 'briefing' ? 'briefing' : 'radar';
    main.innerHTML = match ? detail(Number(match[1])) : route === 'briefing' ? briefing() : radar(pageMatch ? Number(pageMatch[1]) : 1);
    document.querySelectorAll('[data-nav]').forEach(link => {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.title = `${match ? '공고 상세' : active === 'briefing' ? '주간 브리핑' : '레이더'} | 창업 지원사업 레이더`;
    if (moveFocus) { main.focus(); window.scrollTo(0, 0); }
  }
  window.addEventListener('hashchange', () => render(true));
  render();
})();
