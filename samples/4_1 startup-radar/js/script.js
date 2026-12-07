(() => {
  'use strict';
  // 화면 체험용 가상 자료입니다. CSV와 data/data.js는 읽지 않습니다.
  const programs = [
  {
    "id": "demo-1",
    "공고명": "시제품 첫걸음 지원",
    "주관기관": "가상 창업지원기관",
    "지원 분야": "사업화",
    "지역": "대전",
    "창업 단계": "예비창업자",
    "신청 대상": "해당 지역·창업 단계의 가상 창업기업",
    "시작일": "2026-12-01",
    "마감일": "2026-12-13",
    "키워드": "시제품;아이디어",
    "지원 내용": "시제품 제작과 아이디어 검증을 지원합니다."
  },
  {
    "id": "demo-2",
    "공고명": "인공지능 서비스 실증 지원",
    "주관기관": "가상 창업지원기관",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "해당 지역·창업 단계의 가상 창업기업",
    "시작일": "2026-12-01",
    "마감일": "2026-12-16",
    "키워드": "AI;실증",
    "지원 내용": "가상 공공서비스 환경에서 인공지능 서비스를 시험합니다."
  },
  {
    "id": "demo-3",
    "공고명": "친환경 제품 시장진출 지원",
    "주관기관": "가상 창업지원기관",
    "지원 분야": "판로",
    "지역": "충청권",
    "창업 단계": "7년미만",
    "신청 대상": "해당 지역·창업 단계의 가상 창업기업",
    "시작일": "2026-12-01",
    "마감일": "2026-12-19",
    "키워드": "친환경;판로",
    "지원 내용": "친환경 제품의 홍보 자료 제작과 전시 참가를 지원합니다."
  },
  {
    "id": "demo-4",
    "공고명": "로봇 기술 고도화 지원",
    "주관기관": "가상 창업지원기관",
    "지원 분야": "기술개발",
    "지역": "대전",
    "창업 단계": "7년미만",
    "신청 대상": "해당 지역·창업 단계의 가상 창업기업",
    "시작일": "2026-12-01",
    "마감일": "2026-12-22",
    "키워드": "로봇;제조",
    "지원 내용": "로봇 시제품 개선과 전문가 자문을 지원합니다."
  },
  {
    "id": "demo-5",
    "공고명": "초기기업 성장 멘토링",
    "주관기관": "가상 창업지원기관",
    "지원 분야": "교육·멘토링",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "해당 지역·창업 단계의 가상 창업기업",
    "시작일": "2026-12-01",
    "마감일": "2026-12-25",
    "키워드": "멘토링;고객발굴",
    "지원 내용": "사업계획과 고객 발굴을 위한 멘토링을 제공합니다."
  }
];
  const startups = [
  {
    "기업명": "가상 새봄에이아이",
    "분야": "AI 서비스",
    "지역": "대전",
    "창업 단계": "3년미만",
    "관심 키워드": "AI;실증"
  },
  {
    "기업명": "가상 초록공방",
    "분야": "친환경 제품",
    "지역": "충남",
    "창업 단계": "7년미만",
    "관심 키워드": "친환경;판로"
  },
  {
    "기업명": "가상 별빛로봇",
    "분야": "로봇",
    "지역": "대전",
    "창업 단계": "예비창업자",
    "관심 키워드": "로봇;시제품"
  }
];
  const main = document.getElementById('main');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const value = (program, key) => escape(program[key] || '정보 없음');
  const tags = program => `<div class="tags"><span class="tag">${value(program, '지역')}</span><span class="tag">${value(program, '지원 분야')}</span></div>`;
  const intro = (label, title, description) => `<div class="intro"><div class="eyebrow">${label}</div><h1>${title}</h1><p class="muted">${description}</p></div>`;

  function radar() {
    return intro('SUPPORT RADAR', '우리 기업에 필요한 기회를 한곳에서', '가상 공고 5건과 가상 입주기업 3곳으로 화면 이동을 체험하세요.') +
      `<div class="summary"><strong>지원사업 공고 <span>${programs.length}</span>건</strong><span class="muted">공고 카드를 누르면 상세 화면이 열립니다.</span></div>` +
      (programs.length ? `<div class="grid">${programs.map((program, index) => `<a class="card" href="#program/${index}"><span class="agency">${value(program, '주관기관')}</span><h2>${value(program, '공고명')}</h2>${tags(program)}<div class="deadline">접수 기간 · ${value(program, '시작일')} ~ ${value(program, '마감일')}</div><div class="card-bottom"><span class="muted">${value(program, '창업 단계')}</span><span class="link-label">상세 보기</span></div></a>`).join('')}</div>` :
        '<div class="empty"><h2>공고 데이터를 기다리고 있어요</h2><p>현재 폴더에 CSV가 없어 공고를 표시할 수 없습니다.<br>데이터 연결 후 이곳에 공고 카드가 표시됩니다.</p></div>');
  }

  function detail(index) {
    const program = programs[index];
    if (!program) return '<a class="back" href="#radar">레이더로 돌아가기</a><div class="empty"><h1>공고를 찾을 수 없어요</h1><p>레이더에서 공고를 다시 선택해 주세요.</p></div>';
    const fields = ['주관기관', '지원 분야', '지역', '창업 단계', '신청 대상', '시작일', '마감일', '키워드', '지원 내용'];
    return `<a class="back" href="#radar">레이더로 돌아가기</a>${intro('PROGRAM DETAIL', value(program, '공고명'), '공고 내용을 확인하고 입주기업 안내를 준비하는 화면입니다.')}${tags(program)}<section class="panel" aria-label="공고 정보"><dl class="details">${fields.map(key => `<div class="${key === '지원 내용' ? 'full' : ''}"><dt>${key}</dt><dd>${value(program, key)}</dd></div>`).join('')}</dl></section><section class="panel"><h2>입주기업 예시 · 3곳</h2><p class="muted">화면 구성 확인용 전체 기업 목록입니다. 자동 추천 결과가 아닙니다.</p><div class="sample-companies">${startups.map(company => `<article class="sample-company"><h3>${value(company, '기업명')}</h3><p>${value(company, '분야')} · ${value(company, '지역')} · ${value(company, '창업 단계')}</p><p class="muted">관심 키워드 · ${value(company, '관심 키워드')}</p></article>`).join('')}</div></section><section class="panel"><h2>안내 문구</h2><p class="muted">안내 문구 예시 · 편집과 발송 기능은 아직 없습니다.</p><p class="placeholder">[가상 안내] ${value(program, '공고명')} 공고를 안내드립니다. 접수 기간은 ${value(program, '시작일')}부터 ${value(program, '마감일')}까지입니다. 신청 대상을 확인해 주세요.</p></section>`;
  }

  function briefing() {
    return intro('WEEKLY BRIEFING', '한 주의 안내를 한눈에', '월~일 활동을 모아 보는 화면 예시입니다. 아래 내용은 실제 스크랩·안내 기록이 아닙니다.') +
      `<div class="brief-grid"><section class="panel"><h2>스크랩 공고 예시 · 2건</h2><p class="muted">화면 체험용 예시</p>${[0, 1].map(index => `<a class="brief-item" href="#program/${index}"><strong>${value(programs[index], '공고명')}</strong><span>접수 마감 · ${value(programs[index], '마감일')}</span></a>`).join('')}</section><section class="panel"><h2>안내 내역 예시 · 1건</h2><p class="muted">화면 체험용 예시 · 실제 발송 없음</p><a class="brief-item" href="#program/0"><strong>${value(programs[0], '공고명')}</strong><span>대상 기업 · ${value(startups[2], '기업명')}</span><span>안내 완료 예시</span></a></section></div>`;
  }

  function render(moveFocus = false) {
    const route = location.hash.slice(1) || 'radar';
    const match = /^program\/(\d+)$/.exec(route);
    const active = route === 'briefing' ? 'briefing' : 'radar';
    main.innerHTML = match ? detail(Number(match[1])) : route === 'briefing' ? briefing() : radar();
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
