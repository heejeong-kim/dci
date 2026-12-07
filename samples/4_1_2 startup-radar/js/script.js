(() => {
  'use strict';
  // 화면 체험용 가상 자료입니다. 파일을 읽지 않고 아래 목록을 바로 씁니다.
  // 화면 체험용 가상 공고 30건 (공고명·기관 모두 가상)
  const programs = [
  {
    "id": "program-001",
    "공고명": "2027 예비창업 아이디어 실험실",
    "주관기관": "한빛창업재단",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "예비창업자",
    "신청 대상": "일반인",
    "시작일": "2026-12-01",
    "마감일": "2026-12-24",
    "키워드": "아이디어;예비창업;시제품",
    "지원 내용": "아이디어 검증 교육과 멘토링 6회, 시제품 제작비 일부"
  },
  {
    "id": "program-002",
    "공고명": "딥테크 초격차 스타트업 모집",
    "주관기관": "미래기술진흥원",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-03",
    "마감일": "2027-01-08",
    "키워드": "AI;반도체;로봇;딥테크",
    "지원 내용": "기술 고도화 개발비와 전문가 자문"
  },
  {
    "id": "program-003",
    "공고명": "대전 AI 서비스 실증 지원",
    "주관기관": "새빛정보문화원",
    "지원 분야": "사업화",
    "지역": "대전",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-07",
    "마감일": "2026-12-25",
    "키워드": "AI;실증;공공서비스",
    "지원 내용": "공공기관 현장 실증 기회와 실증비"
  },
  {
    "id": "program-004",
    "공고명": "청년 소셜벤처 성장 프로그램",
    "주관기관": "초록사회혁신재단",
    "지원 분야": "멘토링·컨설팅",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "청년",
    "시작일": "2026-12-01",
    "마감일": "2026-12-14",
    "키워드": "소셜벤처;ESG;청년",
    "지원 내용": "성장 단계별 컨설팅과 투자 연계 데모데이"
  },
  {
    "id": "program-005",
    "공고명": "제조 스타트업 스마트공장 도입",
    "주관기관": "새솔제조혁신센터",
    "지원 분야": "기술개발",
    "지역": "충청권",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-10",
    "마감일": "2027-01-15",
    "키워드": "제조;스마트팩토리;자동화",
    "지원 내용": "스마트공장 솔루션 도입비 일부"
  },
  {
    "id": "program-006",
    "공고명": "바이오 헬스케어 임상 준비 지원",
    "주관기관": "온빛바이오진흥원",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-14",
    "마감일": "2027-01-29",
    "키워드": "바이오;헬스케어;임상",
    "지원 내용": "임상 설계 컨설팅과 인허가 자문"
  },
  {
    "id": "program-007",
    "공고명": "글로벌 진출 액셀러레이팅",
    "주관기관": "다리글로벌창업센터",
    "지원 분야": "글로벌",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-02",
    "마감일": "2026-12-31",
    "키워드": "글로벌;수출;현지화",
    "지원 내용": "해외 현지 보육과 바이어 미팅"
  },
  {
    "id": "program-008",
    "공고명": "콘텐츠 창작 스튜디오 입주기업 모집",
    "주관기관": "누리콘텐츠진흥원",
    "지원 분야": "시설·공간",
    "지역": "대전",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-08",
    "마감일": "2027-01-01",
    "키워드": "콘텐츠;영상;게임",
    "지원 내용": "스튜디오 공간과 장비 무상 이용"
  },
  {
    "id": "program-009",
    "공고명": "여성 창업가 성장 캠프",
    "주관기관": "여울여성창업센터",
    "지원 분야": "멘토링·컨설팅",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-04",
    "마감일": "2026-12-22",
    "키워드": "여성;창업;네트워킹",
    "지원 내용": "집중 멘토링 캠프와 투자자 네트워킹"
  },
  {
    "id": "program-010",
    "공고명": "우주항공 부품 시제품 제작",
    "주관기관": "별누리항공우주센터",
    "지원 분야": "기술개발",
    "지역": "대전",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-15",
    "마감일": "2027-02-07",
    "키워드": "우주항공;부품;시제품",
    "지원 내용": "시제품 제작비와 시험 장비 지원"
  },
  {
    "id": "program-011",
    "공고명": "대학생 창업동아리 지원",
    "주관기관": "캠퍼스창업연합",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "예비창업자",
    "신청 대상": "대학생",
    "시작일": "2026-12-01",
    "마감일": "2026-12-20",
    "키워드": "대학생;아이디어;예비창업",
    "지원 내용": "활동비와 창업 교육"
  },
  {
    "id": "program-012",
    "공고명": "오픈이노베이션 대기업 협업 과제",
    "주관기관": "이음오픈이노베이션센터",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-09",
    "마감일": "2027-01-05",
    "키워드": "오픈이노베이션;협업;PoC",
    "지원 내용": "대기업 수요 과제 기술검증(PoC) 비용"
  },
  {
    "id": "program-013",
    "공고명": "탄소중립 그린테크 스타트업",
    "주관기관": "푸른환경기술원",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-11",
    "마감일": "2027-01-22",
    "키워드": "ESG;그린테크;탄소중립",
    "지원 내용": "환경 기술 실증과 판로 연계"
  },
  {
    "id": "program-014",
    "공고명": "로봇 서비스 현장 실증",
    "주관기관": "로보랩산업진흥원",
    "지원 분야": "사업화",
    "지역": "충청권",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-16",
    "마감일": "2027-02-09",
    "키워드": "로봇;실증;서비스로봇",
    "지원 내용": "공공시설 로봇 실증과 실증비"
  },
  {
    "id": "program-015",
    "공고명": "초기 창업 패키지(가상)",
    "주관기관": "한빛창업재단",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-01",
    "마감일": "2027-01-12",
    "키워드": "초기창업;사업화;마케팅",
    "지원 내용": "사업화 자금과 마케팅 지원"
  },
  {
    "id": "program-016",
    "공고명": "투자 유치 IR 데모데이",
    "주관기관": "씨앗투자센터",
    "지원 분야": "행사·네트워크",
    "지역": "대전",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-05",
    "마감일": "2026-12-29",
    "키워드": "투자;IR;데모데이",
    "지원 내용": "투자자 대상 IR 발표 기회"
  },
  {
    "id": "program-017",
    "공고명": "공공데이터 활용 창업 경진대회",
    "주관기관": "누리데이터진흥원",
    "지원 분야": "행사·네트워크",
    "지역": "전국",
    "창업 단계": "예비창업자",
    "신청 대상": "일반인",
    "시작일": "2026-12-02",
    "마감일": "2026-12-16",
    "키워드": "공공데이터;AI;경진대회",
    "지원 내용": "시상금과 사업화 연계"
  },
  {
    "id": "program-018",
    "공고명": "반도체 설계 스타트업 육성",
    "주관기관": "칩온반도체진흥원",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-18",
    "마감일": "2027-02-26",
    "키워드": "반도체;설계;딥테크",
    "지원 내용": "설계 툴 이용권과 시제품 제작"
  },
  {
    "id": "program-019",
    "공고명": "지역 상권 연계 로컬 크리에이터",
    "주관기관": "골목로컬창업센터",
    "지원 분야": "사업화",
    "지역": "대전",
    "창업 단계": "3년미만",
    "신청 대상": "청년",
    "시작일": "2026-12-07",
    "마감일": "2027-01-09",
    "키워드": "로컬;상권;청년",
    "지원 내용": "로컬 브랜드 사업화 자금"
  },
  {
    "id": "program-020",
    "공고명": "스타트업 인재 채용 연계",
    "주관기관": "함께고용지원센터",
    "지원 분야": "인력",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-01",
    "마감일": "2027-01-31",
    "키워드": "채용;인력;청년",
    "지원 내용": "신규 채용 인건비 일부 지원"
  },
  {
    "id": "program-021",
    "공고명": "메이커 시제품 공작소",
    "주관기관": "뚝딱메이커스페이스",
    "지원 분야": "시설·공간",
    "지역": "대전",
    "창업 단계": "예비창업자",
    "신청 대상": "일반인",
    "시작일": "2026-12-12",
    "마감일": "2027-01-16",
    "키워드": "시제품;메이커;제조",
    "지원 내용": "3D프린터 등 장비 이용과 설계 상담"
  },
  {
    "id": "program-022",
    "공고명": "핀테크 규제 샌드박스 컨설팅",
    "주관기관": "다온핀테크센터",
    "지원 분야": "멘토링·컨설팅",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-03",
    "마감일": "2027-01-07",
    "키워드": "핀테크;규제;컨설팅",
    "지원 내용": "규제 검토와 인허가 컨설팅"
  },
  {
    "id": "program-023",
    "공고명": "창업기업 특허 바우처",
    "주관기관": "바른지식재산센터",
    "지원 분야": "멘토링·컨설팅",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-01",
    "마감일": "2027-02-15",
    "키워드": "특허;지식재산;기술보호",
    "지원 내용": "특허 출원·분석 비용 바우처"
  },
  {
    "id": "program-024",
    "공고명": "세종·대전 스마트시티 실증",
    "주관기관": "도담스마트시티센터",
    "지원 분야": "사업화",
    "지역": "충청권",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-14",
    "마감일": "2027-02-12",
    "키워드": "스마트시티;AI;실증",
    "지원 내용": "도시 데이터 기반 실증 기회"
  },
  {
    "id": "program-025",
    "공고명": "농식품 푸드테크 창업 지원",
    "주관기관": "들녘농식품진흥원",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-10",
    "마감일": "2027-01-26",
    "키워드": "푸드테크;농식품;유통",
    "지원 내용": "제품 개발과 유통 판로 지원"
  },
  {
    "id": "program-026",
    "공고명": "게임 콘텐츠 글로벌 퍼블리싱",
    "주관기관": "놀이게임진흥원",
    "지원 분야": "글로벌",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-06",
    "마감일": "2027-01-30",
    "키워드": "게임;콘텐츠;글로벌",
    "지원 내용": "해외 퍼블리싱과 현지화 지원"
  },
  {
    "id": "program-027",
    "공고명": "창업 공간 입주기업 정기 모집",
    "주관기관": "새싹창업보육센터",
    "지원 분야": "시설·공간",
    "지역": "대전",
    "창업 단계": "3년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-01",
    "마감일": "2026-12-26",
    "키워드": "입주;사무공간;보육",
    "지원 내용": "사무 공간과 보육 프로그램"
  },
  {
    "id": "program-028",
    "공고명": "AI 데이터 바우처",
    "주관기관": "누리데이터진흥원",
    "지원 분야": "기술개발",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-08",
    "마감일": "2027-03-01",
    "키워드": "AI;데이터;가공",
    "지원 내용": "데이터 구매·가공 바우처"
  },
  {
    "id": "program-029",
    "공고명": "모빌리티 스타트업 실증",
    "주관기관": "바퀴모빌리티센터",
    "지원 분야": "사업화",
    "지역": "전국",
    "창업 단계": "7년미만",
    "신청 대상": "일반인",
    "시작일": "2026-12-17",
    "마감일": "2027-02-19",
    "키워드": "모빌리티;자율주행;실증",
    "지원 내용": "실증 구역 이용과 실증비"
  },
  {
    "id": "program-030",
    "공고명": "헬스케어 디지털 치료 아이디어톤",
    "주관기관": "온숨헬스케어센터",
    "지원 분야": "행사·네트워크",
    "지역": "대전",
    "창업 단계": "예비창업자",
    "신청 대상": "대학생",
    "시작일": "2026-12-09",
    "마감일": "2026-12-30",
    "키워드": "헬스케어;아이디어;대학생",
    "지원 내용": "아이디어톤 시상과 멘토링"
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
  const pin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="9.5" r="2.5" fill="currentColor"/></svg>';
  // 지원 분야별 배지 색
  const CATEGORY = { '사업화': 'c-biz', '기술개발': 'c-tech', '멘토링·컨설팅': 'c-mentor', '시설·공간': 'c-space', '행사·네트워크': 'c-event', '글로벌': 'c-global', '인력': 'c-people' };
  const tags = program => `<div class="tags"><span class="tag region">${pin}${value(program, '지역')}</span><span class="tag cat ${CATEGORY[program['지원 분야']] || ''}">${value(program, '지원 분야')}</span></div>`;
  const intro = (label, title, description) => `<div class="intro">${label ? `<span class="label">${label}</span>` : ''}<h1>${title}</h1><p class="muted">${description}</p></div>`;
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const arrowRight = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const backIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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

  function radar(page = 1) {
    const total = Math.max(1, Math.ceil(programs.length / PER_PAGE));
    page = Math.min(Math.max(1, page), total);
    const start = (page - 1) * PER_PAGE;
    const list = programs.slice(start, start + PER_PAGE);
    const soon = programs.filter(p => dday(p['마감일']).tone === 'hot').length;
    const top = hero(`<div class="hero-text">${intro('', '우리 기업에 맞는 기회를<br>한곳에서 찾아요', '관심 공고를 모아 보고, 맞는 입주기업에 보낼 안내를 준비합니다.')}
      <div class="stats"><div class="stat"><b>${programs.length}</b><span>지원사업 공고</span></div><div class="stat"><b>${soon}</b><span>7일 안 마감</span></div><div class="stat"><b>${startups.length}</b><span>입주기업</span></div></div></div>${radarArt}`, ' hero-main');
    const cards = list.length ? `<div class="grid">${list.map((program, i) => `<a class="card" href="#program/${start + i}"><div class="card-top"><span class="agency">${value(program, '주관기관')}</span>${badge(program)}</div><h3>${value(program, '공고명')}</h3>${tags(program)}<div class="card-bottom"><div class="meta"><span>${value(program, '창업 단계')}</span><span>~ ${value(program, '마감일')}</span></div><span class="go" aria-label="상세 보기" title="상세 보기">${arrow}</span></div></a>`).join('')}</div>` :
      '<div class="empty"><h2>공고 데이터를 기다리고 있어요</h2><p>데이터 연결 후 이곳에 공고 카드가 표시됩니다.</p></div>';
    return top + `<div class="container content"><div class="section-head"><h2>지원사업 공고 <span class="count">${programs.length}</span></h2></div>${cards}${pager(page, total)}</div>`;
  }

  function detail(index) {
    const program = programs[index];
    if (!program) return hero(`<div class="hero-text"><a class="back" href="#radar">${backIcon}레이더</a>${intro('', '공고를 찾을 수 없어요', '레이더에서 공고를 다시 선택해 주세요.')}</div>`, ' hero-sub');
    const fields = ['주관기관', '지원 분야', '지역', '창업 단계', '신청 대상', '시작일', '마감일', '키워드', '지원 내용'];
    const back = `#page/${Math.floor(index / PER_PAGE) + 1}`;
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
