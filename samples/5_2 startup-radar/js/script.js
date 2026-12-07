'use strict';
// data/data.js는 fetch 없이 일반 script로 로드합니다.
const source = window.RADAR_DATA;
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const companies = source['입주기업'].map(c=>({id:c['기업 ID'],name:escapeHTML(c['기업명']),field:escapeHTML(c['분야']),region:escapeHTML(c['지역']),stage:escapeHTML(c['창업 단계']),keywords:c['관심 키워드'].map(escapeHTML).join(', ')}));
const rawPrograms = new Map(source['공고'].map(n=>[n['공고 ID'],n]));
function toNotice(n) {
 return {id:n['공고 ID'],title:escapeHTML(n['공고명']),org:escapeHTML(n['주관기관']),field:escapeHTML(n['지원 분야']),region:escapeHTML(n['지역']),stage:escapeHTML(n['창업 단계']),target:escapeHTML(n['신청 대상']),start:n['접수 시작일'],end:n['접수 마감일'],tags:n['키워드'].map(escapeHTML),support:escapeHTML(n['지원 내용'])};
}
const notices = source['공고'].map(toNotice);
const STORAGE_KEY='startup-radar.scraps.v1';
const programKey=n=>JSON.stringify([n['공고명'],n['주관기관'],n['접수 시작일'],n['접수 마감일']]);
let scraps=[];
let storageWarning='';
function validateBundle(bundle) {
 if(!bundle || bundle.version!==1 || !Array.isArray(bundle.items) || bundle.items.length>1000)throw Error('지원하는 스크랩 파일이 아닙니다.');
 const fields=['공고명','주관기관','지원 분야','지역','창업 단계','신청 대상','접수 시작일','접수 마감일','지원 내용'];
 const seen=new Set();
 return bundle.items.map(item=>{
  const n=item && item.program;
  if(!n || fields.some(k=>typeof n[k]!=='string'||!n[k].trim()||n[k].length>10000) || !Array.isArray(n['키워드']) || n['키워드'].length>100 || n['키워드'].some(k=>typeof k!=='string'||k.length>200))throw Error('공고 정보가 올바르지 않습니다.');
  for(const k of ['접수 시작일','접수 마감일'])if(!/^\d{4}-\d{2}-\d{2}$/.test(n[k]) || !Number.isFinite(Date.parse(n[k])) || new Date(n[k]).toISOString().slice(0,10)!==n[k])throw Error('날짜 형식을 확인해 주세요.');
  if(n['접수 시작일']>n['접수 마감일'] || typeof item.scrappedAt!=='string'||!Number.isFinite(Date.parse(item.scrappedAt)))throw Error('날짜 정보가 올바르지 않습니다.');
  const program=Object.fromEntries(fields.map(k=>[k,n[k]]));program['키워드']=[...n['키워드']];
  const key=programKey(program);if(seen.has(key))throw Error('중복된 공고가 있습니다.');seen.add(key);
  return {program,scrappedAt:new Date(item.scrappedAt).toISOString()};
 });
}
function attachPrograms(items) {
 for(const {program} of items){
  if([...rawPrograms.values()].some(n=>programKey(n)===programKey(program)))continue;
  const id=Math.max(0,...rawPrograms.keys())+1;
  const raw={...program,'공고 ID':id};rawPrograms.set(id,raw);notices.push(toNotice(raw));
 }
 notices.sort((a,b)=>a.end.localeCompare(b.end)||a.id-b.id);
}
try {
 const saved=localStorage.getItem(STORAGE_KEY);
 if(saved)scraps=validateBundle(JSON.parse(saved));
} catch(error) { storageWarning='저장한 스크랩을 읽지 못했습니다. 브라우저 저장 설정이나 저장 내용을 확인해 주세요.'; }
attachPrograms(scraps);
const isScrapped=id=>scraps.some(item=>programKey(item.program)===programKey(rawPrograms.get(id)));
function saveScraps(next){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,items:next}));scraps=next;return true;}
 catch(error){announce('브라우저에 저장하지 못했습니다. 저장 공간이나 브라우저 설정을 확인해 주세요.');return false;}
}
function announce(message){document.getElementById('app-status').textContent=message;}
function starButton(n){const saved=isScrapped(n.id);return `<button type="button" class="scrap-button" data-scrap="${n.id}" aria-pressed="${saved}" title="${saved?'스크랩 해제':'스크랩'}" aria-label="${n.title} ${saved?'스크랩 해제':'스크랩'}"><span aria-hidden="true">${saved?'★':'☆'}</span></button>`;}
const COMPARE_KEY='startup-radar.compare.v1';
let compareItems=[];
try{
 const saved=localStorage.getItem(COMPARE_KEY);
 if(saved){const items=validateBundle(JSON.parse(saved));if(items.length>5)throw Error('limit');compareItems=items;attachPrograms(compareItems);}
}catch(error){storageWarning='저장한 비교 목록을 읽지 못했습니다. 다시 담아 주세요.';}
const isCompared=id=>compareItems.some(item=>programKey(item.program)===programKey(rawPrograms.get(id)));
function compareButton(n){const selected=isCompared(n.id);return `<button type="button" class="scrap-button compare-button" data-compare="${n.id}" title="${selected?'비교 빼기':'비교 담기 (최대 5개)'}" aria-label="${n.title} ${selected?'비교 빼기':'비교 담기'}" aria-pressed="${selected}"><svg viewBox="0 0 24 24" fill="${selected?'currentColor':'none'}" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 3 3 8h3v12h2V8h3L7 3Z M17 21l4-5h-3V4h-2v12h-3l4 5Z" stroke-linejoin="round"/></svg></button>`;}
function saveCompare(next){
 try{localStorage.setItem(COMPARE_KEY,JSON.stringify({version:1,items:next}));compareItems=next;return true;}catch(error){document.getElementById('compare-status').textContent='비교 목록을 저장하지 못했습니다. 브라우저 저장 설정을 확인해 주세요.';return false;}
}
function toggleCompare(id){
 const raw=rawPrograms.get(id);if(!raw)return false;
 const key=programKey(raw),exists=compareItems.some(item=>programKey(item.program)===key);
 if(!exists&&compareItems.length>=5){document.getElementById('compare-status').textContent='5개까지 비교할 수 있어요';return false;}
 const next=exists?compareItems.filter(item=>programKey(item.program)!==key):[...compareItems,{program:raw,scrappedAt:new Date().toISOString()}];
 if(!saveCompare(next))return false;document.getElementById('compare-status').textContent='';return true;
}
function comparisonTable(today=koreanToday(),items=compareItems){
 const rows=[['지원 분야',n=>n['지원 분야']],['신청 대상',n=>n['신청 대상']],['창업 단계',n=>n['창업 단계']],['지역',n=>n['지역']],['접수 기간',n=>`${n['접수 시작일']} ~ ${n['접수 마감일']}`],['마감까지 남은 날',n=>deadlineLabel(n['접수 마감일'],today)],['지원 내용',n=>n['지원 내용']]];
 return `<p class="muted">${today} · 한국 시간 기준 / 배경색과 ‘다름’ 표시가 있는 행은 공고별 내용이 다릅니다.</p><div class="comparison-scroll" tabindex="0" role="region" aria-label="공고 비교표"><table class="comparison-table" style="min-width:${160+items.length*280}px"><caption class="sr-only">선택한 공고 ${items.length}건 비교</caption><thead><tr><th scope="col">항목</th>${items.map(({program:n})=>`<th scope="col">${escapeHTML(n['공고명'])}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,get])=>{const values=items.map(({program})=>get(program));const different=new Set(values).size>1;return `<tr class="${different?'comparison-different':''}"><th scope="row">${label}${different?'<span class="difference-label">다름</span>':''}</th>${values.map(value=>`<td>${escapeHTML(value)}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>`;
}
function renderComparison(){
 const bar=document.getElementById('compare-bar');bar.hidden=compareItems.length===0;
 document.getElementById('compare-bar-items').innerHTML=compareItems.map(({program:n})=>{const notice=notices.find(item=>programKey(rawPrograms.get(item.id))===programKey(n));return `<li><span>${escapeHTML(n['공고명'])}</span><button type="button" class="compare-remove" data-compare-remove="${notice.id}" aria-label="${escapeHTML(n['공고명'])} 비교에서 빼기" title="비교에서 빼기">×</button></li>`;}).join('');
 const open=document.getElementById('open-comparison');open.disabled=compareItems.length<2;open.textContent=`비교하기 (${compareItems.length}/5)`;
 if(!document.getElementById('comparison-dialog').open)document.getElementById('comparison-content').innerHTML=comparisonTable();
}
const COMPARE_HISTORY_KEY='startup-radar.compare-history.v1';
let comparisonHistory=[];
try{
 const saved=JSON.parse(localStorage.getItem(COMPARE_HISTORY_KEY)||'[]');
 if(!Array.isArray(saved))throw Error('history');
 comparisonHistory=saved.flatMap(entry=>{
  try{if(typeof entry.id!=='string'||typeof entry.viewedAt!=='string'||!Number.isFinite(Date.parse(entry.viewedAt)))return [];
   const items=validateBundle({version:1,items:entry.items});if(items.length<2||items.length>5)return [];
   return [{id:entry.id,viewedAt:new Date(entry.viewedAt).toISOString(),items}];
  }catch(error){return [];}
 }).sort((a,b)=>b.viewedAt.localeCompare(a.viewedAt));
}catch(error){storageWarning='비교 이력을 읽지 못했습니다. 브라우저 저장 내용을 확인해 주세요.';}
let comparisonOpener=null;
let clearOnComparisonClose=false;
function saveComparisonHistory(next){
 try{localStorage.setItem(COMPARE_HISTORY_KEY,JSON.stringify(next));comparisonHistory=next;return true;}
 catch(error){return false;}
}
function historyTimestamp(value){return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value));}
function showComparison(items,viewedAt,opener,saveHistory){
 let saved=true;
 if(saveHistory){const entry={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),viewedAt,items:JSON.parse(JSON.stringify(items))};saved=saveComparisonHistory([entry,...comparisonHistory]);}
 comparisonOpener=opener;clearOnComparisonClose=true;
 document.getElementById('comparison-content').innerHTML=comparisonTable(koreanToday(new Date(viewedAt)),items);
 document.getElementById('comparison-save-status').textContent=saved?'': '비교 이력을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.';
 document.getElementById('comparison-context').textContent=`${historyTimestamp(viewedAt)} · 최대 5개 비교${saveHistory?'':' · 저장된 비교 이력'}`;
 const dialog=document.getElementById('comparison-dialog');if(!dialog.open)dialog.showModal();
}
function comparisonHistoryScreen(){
 return `${intro('비교 기록','비교 이력','비교한 날짜와 공고를 최근 순으로 확인할 수 있어요.')}<div class="history-list">${comparisonHistory.map((entry,index)=>`<article class="panel history-entry"><div><h2>공고 ${entry.items.length}건 비교</h2><p class="muted">${historyTimestamp(entry.viewedAt)} · 한국 시간</p><ul>${entry.items.map(({program})=>`<li>${escapeHTML(program['공고명'])}</li>`).join('')}</ul></div><div class="history-actions"><button type="button" class="button primary-search" data-open-history="${index}">비교표 보기</button><button type="button" class="button" data-delete-history="${index}" aria-label="${historyTimestamp(entry.viewedAt)} 비교 이력 삭제">삭제</button></div></article>`).join('')||'<section class="panel"><p>아직 비교 이력이 없어요. 공고를 2~5개 담고 비교하기를 눌러 보세요.</p></section>'}</div>`;
}
const main=document.getElementById('main');
const tags = values => `<div class="tags">${values.map(value=>`<span>${value}</span>`).join('')}</div>`;
const intro=(label,title,description)=>`<div class="intro"><div class="eyebrow">${label}</div><h1 tabindex="-1">${title}</h1><p>${description}</p></div>`;
function koreanToday(now = new Date()) {
 const parts = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value = type => parts.find(part=>part.type===type).value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}
// 날짜만 UTC 자정으로 바꿔 시간대·일광절약시간에 따른 하루 차이를 방지합니다.
const dayMillis = value => Date.parse(`${value}T00:00:00Z`);
const holidayDates = new Set(source['공휴일'].map(h=>h['날짜']));
function deadlineLabel(end, today = koreanToday()) {
 const days = Math.round((dayMillis(end)-dayMillis(today))/86400000);
 return days < 0 ? '마감' : days === 0 ? 'D-day' : `D-${days}`;
}
function preparationDeadline(end) {
 const cursor = new Date(dayMillis(end));
 if(end < '2026-01-01' || end > '2027-12-31') return null;
 let remaining=3;
 while(remaining>0){
  cursor.setUTCDate(cursor.getUTCDate()-1);
  const date=cursor.toISOString().slice(0,10);
  if(date<'2026-01-01')return null;
  const weekday=cursor.getUTCDay();
  if(weekday!==0 && weekday!==6 && !holidayDates.has(date))remaining--;
 }
 return cursor.toISOString().slice(0,10);
}
function receptionBadge(n, today) {
 const status=today<n.start?'접수 예정':today>n.end?'마감':'접수 중';
 const tone=status==='접수 중'?'green':status==='마감'?'closed':'';
 return `<span class="badge reception-badge ${tone}">${status}</span>`;
}
function deadlineBadge(end, today) {
 const label=deadlineLabel(end,today);
 if(label==='마감')return '';
 const tone=label==='D-day'?'urgent':'';
 return `<span class="badge deadline-badge ${tone}">${label}</span>`;
}
function programSummary(today = koreanToday()) {
 const counts = {total:notices.length,open:0,upcoming:0,closed:0};
 notices.forEach(n=>{if(today<n.start)counts.upcoming++;else if(today>n.end)counts.closed++;else counts.open++;});
 return `<section class="program-summary" aria-label="공고 현황"><div class="stats summary-stats">${[['전체 공고',counts.total],['접수 중',counts.open],['접수 예정',counts.upcoming],['마감',counts.closed]].map(([label,count])=>`<button type="button" class="stat" data-status-quick="${label==='전체 공고'?'':label}" aria-pressed="${label==='전체 공고'?!searchState.filters['접수 상태'].length:searchState.filters['접수 상태'].length===1&&searchState.filters['접수 상태'][0]===label}"><span class="muted">${label}</span><strong>${count}건</strong></button>`).join('')}</div></section>`;
}
const SEARCH_KEY='startup-radar.search.v1';
const facets=[['지역','지역'],['지원 분야','지원 분야'],['창업 단계','창업 단계'],['신청 대상','신청 대상'],['주관기관','주관기관'],['접수 상태','접수 상태']];
const freshSearch=()=>({query:'',filters:Object.fromEntries(facets.map(([key])=>[key,[]])),period:'',from:'',to:'',savedOnly:false,sort:'recent',orderVersion:3});
let searchState=freshSearch(),filtersOpen=false;
try{
 const saved=JSON.parse(localStorage.getItem(SEARCH_KEY)||'null');
 if(saved){
  if(typeof saved.query==='string')searchState.query=saved.query.slice(0,1000);
  facets.forEach(([key])=>{if(Array.isArray(saved.filters?.[key]))searchState.filters[key]=saved.filters[key].filter(v=>typeof v==='string').slice(0,100);});
  if(['','week','fortnight','month','custom'].includes(saved.period))searchState.period=saved.period;
  for(const key of ['from','to'])if(typeof saved[key]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved[key]))searchState[key]=saved[key];
  searchState.savedOnly=saved.savedOnly===true;
  if(saved.orderVersion===3 && ['deadline','recent','name'].includes(saved.sort))searchState.sort=saved.sort;
 }
}catch(error){storageWarning='저장한 검색 조건을 읽지 못했습니다.';}
let queryDraft=searchState.query;
function saveSearch(){try{localStorage.setItem(SEARCH_KEY,JSON.stringify(searchState));}catch(error){announce('검색 조건을 저장하지 못했습니다. 브라우저 저장 설정을 확인해 주세요.');}}
function receptionStatus(n,today){return today<n.start?'접수 예정':today>n.end?'마감':'접수 중';}
function addDays(value,days){const date=new Date(dayMillis(value));date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}
function periodBounds(today){
 if(searchState.period==='week'){const weekday=new Date(dayMillis(today)).getUTCDay();return [today,addDays(today,(7-weekday)%7)];}
 if(searchState.period==='fortnight')return [today,addDays(today,13)];
 if(searchState.period==='month'){
  const date=new Date(dayMillis(today)),day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+1);
  const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();date.setUTCDate(Math.min(day,last));return [today,date.toISOString().slice(0,10)];
 }
 return searchState.period==='custom'?[searchState.from,searchState.to]:['',''];
}
function filterNotices(today=koreanToday(),skipFacet='',skipSaved=false){
 const query=searchState.query.normalize('NFKC').toLocaleLowerCase().trim();
 const [from,to]=periodBounds(today);
 return notices.filter(n=>{
  const raw=rawPrograms.get(n.id);
  const text=[raw['공고명'],...raw['키워드'],raw['지원 내용']].join(' ').normalize('NFKC').toLocaleLowerCase();
  if(query && !text.includes(query))return false;
  for(const [key] of facets){const chosen=searchState.filters[key];const value=key==='접수 상태'?receptionStatus(n,today):raw[key];if(key!==skipFacet&&chosen.length&&!chosen.includes(value))return false;}
  if(!skipSaved&&searchState.savedOnly&&!isScrapped(n.id))return false;
  return (!from||n.end>=from)&&(!to||n.end<=to);
 });
}
function sortedNotices(list){
 return [...list].sort((a,b)=>searchState.sort==='recent'?b.start.localeCompare(a.start)||a.id-b.id:searchState.sort==='name'?rawPrograms.get(a.id)['공고명'].localeCompare(rawPrograms.get(b.id)['공고명'],'ko')||a.id-b.id:a.end.localeCompare(b.end)||a.id-b.id);
}

const periods={'':'전체 기간',week:'이번 주',fortnight:'2주 안',month:'한 달 안',custom:'직접 날짜 고르기'};
function periodCount(period,today){
 const previous=searchState.period;
 try{searchState.period=period;return filterNotices(today).length;}finally{searchState.period=previous;}
}
function searchPanel(today){
 const chips=[];
 facets.forEach(([key])=>searchState.filters[key].forEach((value,index)=>chips.push(`<button type="button" class="filter-chip" data-clear-facet="${key}" data-index="${index}">${key}: ${escapeHTML(value)} <span aria-hidden="true">×</span><span class="sr-only"> 조건 삭제</span></button>`)));
 if(searchState.period)chips.push(`<button type="button" class="filter-chip" data-clear-period>마감: ${periods[searchState.period]}${searchState.period==='custom'?` ${searchState.from||'시작 제한 없음'} ~ ${searchState.to||'끝 제한 없음'}`:''} <span aria-hidden="true">×</span><span class="sr-only"> 조건 삭제</span></button>`);
 if(searchState.savedOnly)chips.push('<button type="button" class="filter-chip" data-clear-saved>스크랩만 <span aria-hidden="true">×</span><span class="sr-only"> 조건 삭제</span></button>');
 return `<section class="search-panel" aria-label="공고 검색"><form id="radar-search" class="search-row"><label class="sr-only" for="query-input">공고 검색어</label><input id="query-input" type="search" maxlength="1000" placeholder="공고명·키워드·지원 내용 검색" value="${escapeHTML(queryDraft)}"><div class="search-buttons"><button type="button" class="button" id="toggle-filters" aria-expanded="${filtersOpen}" aria-controls="advanced-filters">상세 필터<svg class="filter-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="submit" class="button primary-search">검색</button></div></form><div id="advanced-filters" ${filtersOpen?'':'hidden'}><div class="facet-grid">${facets.map(([key,label],index)=>{
 const values=key==='접수 상태'?['접수 예정','접수 중','마감']:[...new Set(notices.map(n=>rawPrograms.get(n.id)[key]))].sort((a,b)=>a.localeCompare(b,'ko'));
 const candidates=filterNotices(today,key);
 return `<fieldset class="facet"><legend>${label}</legend><div class="facet-options">${values.map((value,i)=>{const count=candidates.filter(n=>(key==='접수 상태'?receptionStatus(n,today):rawPrograms.get(n.id)[key])===value).length;return `<label><input type="checkbox" id="facet-${index}-${i}" data-facet="${key}" value="${escapeHTML(value)}" ${searchState.filters[key].includes(value)?'checked':''}>${escapeHTML(value)} <span class="muted">(${count})</span></label>`;}).join('')}</div></fieldset>`;
 }).join('')}</div><div class="date-filter"><label for="deadline-period">마감 기간</label><select id="deadline-period">${Object.entries(periods).map(([value,label])=>`<option value="${value}" ${searchState.period===value?'selected':''}>${label} (${periodCount(value,today)})</option>`).join('')}</select><div class="custom-dates" ${searchState.period==='custom'?'':'hidden'}><label>시작일 <input type="date" id="deadline-from" value="${searchState.from}"></label><span>~</span><label>종료일 <input type="date" id="deadline-to" value="${searchState.to}"></label></div></div>${searchState.period==='custom'&&searchState.from&&searchState.to&&searchState.from>searchState.to?'<p class="date-error" role="alert">종료일을 시작일 이후로 선택해 주세요.</p>':''}<label class="saved-filter"><input id="saved-only" type="checkbox" ${searchState.savedOnly?'checked':''}>스크랩한 공고만 보기 <span class="muted">(${filterNotices(today,'',true).filter(n=>isScrapped(n.id)).length})</span></label><div class="filter-footer"><button type="button" class="button" id="reset-search">초기화</button></div></div><div class="filter-chips" aria-label="적용된 조건">${chips.join('')}</div></section>`;
}
function refreshSearch(focusId){saveSearch();render();if(focusId)document.getElementById(focusId)?.focus();}

function radar(savedOnly=false){
 const today = koreanToday();
 const visibleNotices=savedOnly?notices.filter(n=>isScrapped(n.id)):sortedNotices(filterNotices(today),today);
 return `${savedOnly?'':programSummary(today)+searchPanel(today)}<div class="section-head"><h2>${savedOnly?'스크랩 공고':'지원사업 공고'} <span class="muted">${visibleNotices.length}건</span></h2><div class="list-controls"><span class="muted">${today} · 한국 시간 기준</span>${savedOnly?'':`<div class="result-tools"><label class="sr-only" for="result-sort">정렬</label><select id="result-sort"><option value="deadline" ${searchState.sort==='deadline'?'selected':''}>마감 임박순</option><option value="recent" ${searchState.sort==='recent'?'selected':''}>최근 접수 시작순</option><option value="name" ${searchState.sort==='name'?'selected':''}>공고명 가나다순</option></select></div>`}</div></div>${savedOnly&&!visibleNotices.length?'<p class="muted">아직 스크랩한 공고가 없어요. 레이더에서 별을 눌러 모아 보세요.</p>':''}${!savedOnly?`${!visibleNotices.length?'<p class="empty-results" role="status">조건에 맞는 공고가 없어요. 검색어나 선택한 조건을 줄여 보세요.</p>':''}`:''}<div class="grid">${visibleNotices.map(n=>`<article class="card"><div class="card-top"><div class="card-classification"><span class="badge support-category">${n.field}</span></div><div class="card-actions">${receptionBadge(n,today)}${deadlineBadge(n.end,today)}${compareButton(n)}${starButton(n)}</div></div><div><h3><a class="card-title-link" href="#detail/${n.id}">${n.title}</a></h3><p class="muted">${n.org}</p></div><p>${n.support}</p>${tags([n.region,n.stage,...n.tags])}<div class="card-bottom"><div class="deadline-dates"><span>접수 <strong>${n.end}</strong></span><span>준비 <strong>${preparationDeadline(n.end) || '지원 범위 밖'}</strong></span></div><div class="card-footer-actions"><span class="badge matching-count">매칭 기업 ${matchingCompanies(n).length}</span><span class="detail-icon" role="img" aria-label="상세 보기" title="상세 보기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div></div></article>`).join('')}</div>`;
}
const GUIDANCE_KEY='startup-radar.guidance.v1';
let guidance={};
try{
 const saved=JSON.parse(localStorage.getItem(GUIDANCE_KEY)||'{}');
 if(saved&&typeof saved==='object'&&!Array.isArray(saved))for(const [key,value] of Object.entries(saved)){
  if(value&&typeof value.message==='string'&&typeof value.memo==='string'&&(value.completedAt===null||typeof value.completedAt==='string'&&Number.isFinite(Date.parse(value.completedAt))))guidance[key]={message:value.message,memo:value.memo,completedAt:value.completedAt,selected:typeof value.selected==='boolean'?value.selected:Boolean(value.completedAt)};
 }
}catch(error){storageWarning='안내 기록을 읽지 못했습니다. 브라우저 저장 설정을 확인해 주세요.';}
const normalizeKeyword=value=>value.normalize('NFKC').trim().toLocaleLowerCase();
function matchingCompanies(n){
 const raw=rawPrograms.get(n.id);const keywords=new Set(raw['키워드'].map(normalizeKeyword));
 return source['입주기업'].map(c=>({company:c,shared:c['관심 키워드'].filter(k=>keywords.has(normalizeKeyword(k)))})).filter(({company:c,shared})=>(raw['지역']==='전국'||raw['지역']===c['지역'])&&raw['창업 단계']===c['창업 단계']&&shared.length>0).sort((a,b)=>b.shared.length-a.shared.length||a.company['기업명'].localeCompare(b.company['기업명'],'ko'));
}
const guidancePair=(n,c)=>JSON.stringify([programKey(rawPrograms.get(n.id)),c['기업 ID']]);
function defaultGuidance(n,c){const raw=rawPrograms.get(n.id);return `안녕하세요, ${c['기업명']} 담당자님.\n${c['분야']} 분야에 참고하실 수 있는 ${raw['주관기관']}의 「${raw['공고명']}」 공고를 안내드립니다.\n\n지원 내용: ${raw['지원 내용']}\n접수 기간: ${n.start} ~ ${n.end}\n\n신청 대상과 세부 요건을 공고 원문에서 확인하신 뒤 참여를 검토해 주세요.`;}
function persistGuidance(key,value){
 const next={...guidance,[key]:{...guidance[key],...value}};
 try{localStorage.setItem(GUIDANCE_KEY,JSON.stringify(next));guidance=next;return true;}catch(error){announce('안내 기록을 저장하지 못했습니다. 입력 내용을 복사해 두고 브라우저 저장 설정을 확인해 주세요.');return false;}
}
function selectedRecipients(n){return matchingCompanies(n).map(item=>item.company).filter(c=>guidance[guidancePair(n,c)]?.selected);}
function commonDraft(n,companies,field){
 const values=companies.map(c=>guidance[guidancePair(n,c)]?.[field]??(field==='message'?defaultGuidance(n,c):''));
 if(values.every(v=>v===values[0]))return {value:values[0]||'',mixed:false};
 if(field==='message'&&companies.every((c,i)=>values[i]===defaultGuidance(n,c))){const raw=rawPrograms.get(n.id);return {value:`안녕하세요, ${companies.map(c=>c['기업명']).join(', ')} 담당자님.\n${[...new Set(companies.map(c=>c['분야']))].join(', ')} 분야에 참고하실 수 있는 「${raw['공고명']}」 공고를 안내드립니다.\n\n지원 내용: ${raw['지원 내용']}\n접수 기간: ${n.start} ~ ${n.end}\n\n신청 대상과 세부 요건을 확인해 주세요.`,mixed:false};}
 return {value:'',mixed:true};
}
function saveBatch(n,companies,change){
 const next={...guidance};companies.forEach(c=>{const key=guidancePair(n,c);next[key]={message:defaultGuidance(n,c),memo:'',completedAt:null,selected:true,...guidance[key],...change(guidance[key]||{})};});
 try{localStorage.setItem(GUIDANCE_KEY,JSON.stringify(next));guidance=next;return true;}catch(error){announce('안내 기록을 저장하지 못했습니다. 브라우저 저장 설정을 확인해 주세요.');return false;}
}
const expandedCompanies=new Set();
function companyTable(n,matched){
 return `<div class="company-table-scroll" role="region" aria-label="매칭 입주기업 표" tabindex="0"><table class="company-table"><caption class="sr-only">안내 대상 선택과 기업 상세보기를 별도로 조작하는 매칭 기업 목록</caption><thead><tr><th scope="col">선택</th><th scope="col">번호</th><th scope="col">기업명</th><th scope="col">분야</th><th scope="col">지역</th><th scope="col">창업 단계</th><th scope="col">매칭 이유</th><th scope="col">안내 상태</th><th scope="col">상세보기</th></tr></thead><tbody>${matched.map(({company:c,shared},index)=>{
 const id=c['기업 ID'],key=guidancePair(n,c),record=guidance[key],opened=expandedCompanies.has(key);
 return `<tr class="${record?.selected?'selected-recipient':''}"><td><input class="recipient-checkbox" type="checkbox" id="company-check-${id}" data-select-company="${id}" data-program="${n.id}" aria-label="${escapeHTML(c['기업명'])} 안내 대상 선택" ${record?.selected?'checked':''}></td><td>${index+1}</td><th scope="row">${escapeHTML(c['기업명'])}</th><td>${escapeHTML(c['분야'])}</td><td>${escapeHTML(c['지역'])}</td><td>${escapeHTML(c['창업 단계'])}</td><td>지역·단계 일치 · <span class="muted">${shared.map(escapeHTML).join(', ')}</span></td><td><span class="badge ${record?.completedAt?'green':''}">${record?.completedAt?'안내 완료':'미안내'}</span>${record?.completedAt?`<span class="muted"> · ${koreanToday(new Date(record.completedAt))}</span>`:''}</td><td><button class="button company-detail-toggle" type="button" data-company-detail="${id}" data-program="${n.id}" aria-expanded="${opened}" aria-controls="company-details-${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${opened?'<path d="m6 6 12 12M18 6 6 18" stroke-linecap="round"/>':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'}</svg><span>${opened?'닫기':'보기'}</span></button></td></tr><tr id="company-details-${id}" class="company-detail-row" ${opened?'':'hidden'}><td colspan="9"><div class="company-detail-content"><h3>${escapeHTML(c['기업명'])}</h3><dl><dt>관심 키워드</dt><dd>${c['관심 키워드'].map(escapeHTML).join(', ')}</dd><dt>매칭 이유</dt><dd>${n.region==='전국'?'전국 대상 포함':escapeHTML(c['지역'])+' 지역 일치'} · ${escapeHTML(c['창업 단계'])} 일치 · 공통 키워드 ${shared.map(escapeHTML).join(', ')}</dd><dt>저장된 안내 문구</dt><dd class="preserve-lines">${record?escapeHTML(record.message):'아직 작성하지 않았습니다.'}</dd><dt>저장된 메모</dt><dd class="preserve-lines">${record?.memo?escapeHTML(record.memo):'아직 입력한 메모가 없습니다.'}</dd></dl></div></td></tr>`;
 }).join('')||'<tr><td colspan="9">조건에 맞는 기업이 없습니다.</td></tr>'}</tbody></table></div>`;
}
function detail(n){
 const matched=matchingCompanies(n),chosen=selectedRecipients(n);
 const message=commonDraft(n,chosen,'message'),memo=commonDraft(n,chosen,'memo');
 const allDone=chosen.length>0&&chosen.every(c=>guidance[guidancePair(n,c)]?.completedAt);
 return `<section class="panel program-overview"><h2>공고 정보</h2><h1 class="program-title">${n.title}</h1><p class="muted program-org">${n.org}</p><dl><dt>지원 분야</dt><dd>${n.field}</dd><dt>지역·단계</dt><dd>${n.region} · ${n.stage}</dd><dt>신청 대상</dt><dd>${n.target}</dd><dt>접수 기간</dt><dd>${n.start} ~ ${n.end}</dd><dt>키워드</dt><dd>${n.tags.join(', ')}</dd></dl><div class="divider"><h3>지원 내용</h3><p>${n.support}</p></div></section><section class="panel matching-section"><div class="section-head"><h2>매칭 입주기업 <span class="muted">${matched.length}곳</span></h2><span class="muted">선택 ${chosen.length}곳</span></div>${companyTable(n,matched)}</section><section class="panel full guidance-panel guidance-composer"><h2>선택 기업 공통 안내 작성 <span class="muted">${chosen.length}곳</span></h2>${chosen.length?`<p>${chosen.map(c=>escapeHTML(c['기업명'])).join(', ')}</p><p class="muted">한 번 입력하면 선택한 모든 기업에 같은 내용이 자동 저장됩니다.</p><label for="bulk-message">안내 문구</label>${message.mixed?'<p class="muted">기존 안내 문구가 서로 다릅니다. 새로 입력하면 선택 기업 모두의 문구를 바꿉니다.</p>':''}<textarea id="bulk-message" data-bulk-field="message" data-program="${n.id}" rows="8" placeholder="${message.mixed?'여러 문구가 저장되어 있습니다. 공통 문구를 입력하세요.':''}">${escapeHTML(message.value)}</textarea><label for="bulk-memo">메모 <span class="muted">자동 저장</span></label>${memo.mixed?'<p class="muted">기존 메모가 서로 다릅니다. 새로 입력하면 선택 기업 모두의 메모를 바꿉니다.</p>':''}<textarea id="bulk-memo" data-bulk-field="memo" data-program="${n.id}" rows="3">${escapeHTML(memo.value)}</textarea><div class="guidance-actions"><button type="button" class="button" data-bulk-copy data-program="${n.id}">문구 복사</button><button type="button" class="button primary-search" data-bulk-complete data-program="${n.id}">${allDone?'선택 기업 안내 완료 취소':'선택 기업 안내 완료'}</button></div>`:'<p>위 기업 리스트에서 안내할 기업을 선택해 주세요.</p>'}</section>`;
}
function weekRange(today=koreanToday()){
 const day=new Date(dayMillis(today)).getUTCDay();const start=addDays(today,-((day+6)%7));return {start,end:addDays(start,6)};
}
function completedGuidance(today=koreanToday()){
 const {start,end}=weekRange(today);
 return Object.entries(guidance).flatMap(([key,record])=>{
  if(!record.completedAt)return [];
  const date=koreanToday(new Date(record.completedAt));if(date<start||date>end)return [];
  try{const [program,companyId]=JSON.parse(key),n=notices.find(n=>programKey(rawPrograms.get(n.id))===program),c=source['입주기업'].find(c=>c['기업 ID']===companyId);return n&&c?[{n,c,date,completedAt:record.completedAt}]:[];}catch(error){return [];}
 }).sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
}
function workTasks(today=koreanToday()){
 return notices.flatMap(n=>{
  if(n.end<today)return [];
  const matched=matchingCompanies(n).map(item=>item.company),chosen=matched.filter(c=>guidance[guidancePair(n,c)]?.selected),done=matched.filter(c=>guidance[guidancePair(n,c)]?.completedAt);
  const pending=chosen.filter(c=>!guidance[guidancePair(n,c)]?.completedAt);
  const days=Math.round((dayMillis(n.end)-dayMillis(today))/86400000),actions=[];
  if(days<=7&&matched.length&&!done.length)actions.push('매칭 기업에 안내 준비');
  if(pending.length)actions.push(`선택 기업 ${pending.length}곳 안내 완료 확인`);
  if(isScrapped(n.id)&&!done.length)actions.push('스크랩 공고 검토 후 안내');
  return actions.length?[{n,actions,days}]:[];
 }).sort((a,b)=>a.n.end.localeCompare(b.n.end)||a.n.id-b.n.id);
}
function countBy(field){const result=new Map();notices.forEach(n=>{const value=rawPrograms.get(n.id)[field];result.set(value,(result.get(value)||0)+1);});return [...result].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'));}
function dashboardOverview(today){
 const region=countBy('지역'),fields=countBy('지원 분야'),max=Math.max(1,...region.map(([,n])=>n));
 const colors=['#0a2e0e','#aa2d00','#181d26','#a8d8c4','#f4d35e','#fcab79','#9297a0','#f5e9d4'];
 const {end}=weekRange(today),remaining=notices.filter(n=>n.end>=today);
 const buckets=[['이번 주',remaining.filter(n=>n.end<=end).length],['2주 안',remaining.filter(n=>n.end>end&&n.end<=addDays(today,13)).length],['그 이후',remaining.filter(n=>n.end>addDays(today,13)).length]];
 const maxDeadline=Math.max(1,...buckets.map(([,n])=>n));
 return `<div class="dashboard-grid"><section class="panel"><h2>지역별 공고 수</h2><p class="muted">막대를 누르면 해당 지역 공고로 이동합니다.</p><div class="region-chart">${region.map(([name,count],index)=>`<button type="button" class="region-bar" data-region-chart="${index}" aria-label="${escapeHTML(name)} 공고 ${count}건 보기"><span>${escapeHTML(name)}</span><span class="bar-track"><span class="bar-fill" style="width:${count/max*100}%"></span></span><strong>${count}건</strong></button>`).join('')}</div></section><section class="panel"><h2>지원 분야 비율</h2><p class="muted">전체 ${notices.length}건 기준</p><div class="ratio-chart" role="img" aria-label="${fields.map(([name,count])=>escapeHTML(name)+' '+(count/notices.length*100).toFixed(1)+'%').join(', ')}">${fields.map(([name,count],i)=>`<span style="width:${count/notices.length*100}%;background:${colors[i%colors.length]}"></span>`).join('')}</div><ul class="ratio-legend">${fields.map(([name,count],i)=>`<li><span class="legend-swatch" style="background:${colors[i%colors.length]}"></span><span>${escapeHTML(name)}</span><strong>${(count/notices.length*100).toFixed(1)}% · ${count}건</strong></li>`).join('')}</ul></section><section class="panel deadline-distribution"><h2>마감 분포</h2><p class="muted">마감 전 ${remaining.length}건 · 이번 주와 2주 안은 중복 없이 집계합니다.</p><div class="region-chart">${buckets.map(([label,count])=>`<div class="region-bar"><span>${label}</span><span class="bar-track"><span class="bar-fill" style="width:${count/maxDeadline*100}%"></span></span><strong>${count}건</strong></div>`).join('')}</div><p class="muted">이번 주: 오늘~일요일 / 2주 안: 그 다음 날~오늘 포함 14일째 / 그 이후: 15일째부터</p></section></div>`;
}
function dashboardWork(today){const completed=completedGuidance(today),tasks=workTasks(today);
 return `<section class="panel work-summary"><h2>이번 주 안내 완료 <strong>${completed.length}건</strong></h2><p class="muted">공고·기업 한 쌍을 1건으로 셉니다. 복사한 문구는 완료 건수에 포함하지 않습니다.</p></section><section class="panel full"><h2>다음에 할 일 <span class="muted">${tasks.length}건</span></h2><ul class="work-list">${tasks.map(({n,actions})=>`<li><a href="#detail/${n.id}"><span class="work-title">${n.title}</span><span class="badge">${deadlineLabel(n.end,today)}</span><span>${actions.join(' · ')}</span></a></li>`).join('')||'<li class="muted">지금 처리할 일이 없어요.</li>'}</ul></section>`;
}
function reportTable(title,list,today){
 return `<section class="panel report-section"><h2>${title} <span class="muted">${list.length}건</span></h2><div class="report-scroll"><table class="report-table"><thead><tr><th scope="col">공고명</th><th scope="col">주관기관</th><th scope="col">접수 마감</th><th scope="col">남은 날짜</th></tr></thead><tbody>${list.map(n=>`<tr><td><a href="#detail/${n.id}">${n.title}</a></td><td>${n.org}</td><td>${n.end}</td><td>${deadlineLabel(n.end,today)}</td></tr>`).join('')||'<tr><td colspan="4">해당 공고가 없습니다.</td></tr>'}</tbody></table></div></section>`;
}
function dashboardWeekly(today){const range=weekRange(today),completed=completedGuidance(today);const order=(a,b)=>a.end.localeCompare(b.end)||a.id-b.id;
 return `<div class="section-head report-toolbar"><p>${range.start} ~ ${range.end} · 한국 시간</p><button type="button" class="button primary-search" id="print-weekly">인쇄</button></div>${reportTable('이번 주 마감',notices.filter(n=>n.end>=range.start&&n.end<=range.end).sort(order),today)}${reportTable('접수 중',notices.filter(n=>n.start<=today&&n.end>=today).sort(order),today)}<section class="panel report-section"><h2>이번 주 안내 완료 <span class="muted">${completed.length}건</span></h2><div class="report-scroll"><table class="report-table"><thead><tr><th scope="col">공고명</th><th scope="col">입주기업</th><th scope="col">안내 완료일</th></tr></thead><tbody>${completed.map(({n,c,date})=>`<tr><td>${n.title}</td><td>${escapeHTML(c['기업명'])}</td><td>${date}</td></tr>`).join('')||'<tr><td colspan="3">이번 주 안내 완료 내역이 없습니다.</td></tr>'}</tbody></table></div></section>`;
}
function briefing(){
 const route=location.hash.split('/')[1],tab=['overview','work','weekly'].includes(route)?route:location.hash==='#briefing'?'weekly':'overview',today=koreanToday();
 return `<div class="status-view ${tab==='weekly'?'weekly-report':''}">${intro('업무 대시보드','현황',today+' · 한국 시간 기준')}<nav class="status-tabs" aria-label="현황 하위 메뉴">${[['overview','공고 현황'],['work','내 업무'],['weekly','주간 브리핑']].map(([id,label])=>`<a href="#status/${id}" ${tab===id?'aria-current="page"':''}>${label}</a>`).join('')}</nav>${tab==='work'?dashboardWork(today):tab==='weekly'?dashboardWeekly(today):dashboardOverview(today)}</div>`;
}
function render(moveFocus=false){
 const count=document.getElementById('scrap-count');
 count.textContent=String(scraps.length);
 count.setAttribute('aria-label',`스크랩 ${scraps.length}건`);
 const hash=location.hash.slice(1)||'radar';
 const match=hash.match(/^detail\/(\d+)$/);
 const n=match&&notices.find(n=>n.id===Number(match[1]));
 const screen=n?'detail':(hash==='briefing'||hash==='status'||hash.startsWith('status/'))?'briefing':hash==='scraps'?'scraps':hash==='comparisons'?'comparisons':'radar';
 document.querySelectorAll('[data-tab]').forEach(tab=>{if(tab.dataset.tab===(screen==='detail'?'radar':screen==='briefing'?'status':screen))tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');});
 main.innerHTML=`<div class="view">${screen==='detail'?detail(n):screen==='briefing'?briefing():screen==='comparisons'?comparisonHistoryScreen():radar(screen==='scraps')}</div>`;
 renderComparison();
 document.title=`${screen==='detail'?n.title:screen==='briefing'?'현황':screen==='scraps'?'스크랩 공고':screen==='comparisons'?'비교 이력':'레이더'} · 창업 지원사업 레이더`;
 if(moveFocus){(main.querySelector('h1') || main).focus();window.scrollTo(0,0);}
}
window.addEventListener('hashchange',()=>render(true));render();

// 화면을 바꾸지 않고 현재 페이지의 맨 위로 이동합니다.
document.getElementById('back-to-top').addEventListener('click',()=>{
 window.scrollTo({top:0,left:0,behavior:'instant'});
 main.focus({preventScroll:true});
});

document.addEventListener('click',event=>{
 const star=event.target.closest('[data-scrap]');
 if(star){
  const id=Number(star.dataset.scrap);const raw=rawPrograms.get(id);if(!raw)return;
  const saved=isScrapped(id);const next=saved?scraps.filter(item=>programKey(item.program)!==programKey(raw)):[...scraps,{program:raw,scrappedAt:new Date().toISOString()}];
  if(saveScraps(next)){render();(main.querySelector(`[data-scrap="${id}"]`) || main).focus();announce('');}
 }
 if(event.target.closest('#export-scraps')){
  const blob=new Blob([JSON.stringify({version:1,items:scraps},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='radar-briefing.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);announce('');
 }
 if(event.target.closest('#import-scraps'))document.getElementById('import-file').click();
});
document.getElementById('import-file').addEventListener('change',async event=>{
 const input=event.target;const file=input.files[0];if(!file)return;
 try{
  if(file.size>5*1024*1024)throw Error('파일은 5MB 이하로 선택해 주세요.');
  const imported=validateBundle(JSON.parse(await file.text()));
  const merged=new Map(scraps.map(item=>[programKey(item.program),item]));
  imported.forEach(item=>merged.set(programKey(item.program),item));
  const next=[...merged.values()];if(next.length>1000)throw Error('스크랩은 최대 1,000건까지 불러올 수 있습니다.');
  if(saveScraps(next)){attachPrograms(next);location.hash='#scraps';render();announce(`${imported.length}건을 불러왔어요. 기존 스크랩과 합치고 중복 공고는 한 번만 표시합니다.`);}
 }catch(error){announce('불러오지 못했습니다. 올바른 radar-briefing.json 파일인지 확인해 주세요. '+error.message);}
 finally{input.value='';}
});
if(storageWarning)announce(storageWarning);

main.addEventListener('submit',event=>{
 if(event.target.id!=='radar-search')return;event.preventDefault();searchState.query=queryDraft.trim();filtersOpen=false;refreshSearch('query-input');
});
main.addEventListener('input',event=>{if(event.target.id==='query-input')queryDraft=event.target.value;});
main.addEventListener('change',event=>{
 const input=event.target;
 if(input.dataset.facet){const values=new Set(searchState.filters[input.dataset.facet]);input.checked?values.add(input.value):values.delete(input.value);searchState.filters[input.dataset.facet]=[...values];}
 else if(input.id==='deadline-period')searchState.period=input.value;
 else if(input.id==='deadline-from')searchState.from=input.value;
 else if(input.id==='deadline-to')searchState.to=input.value;
 else if(input.id==='saved-only')searchState.savedOnly=input.checked;
 else if(input.id==='result-sort')searchState.sort=input.value;
 else return;
 refreshSearch(input.id);
});
main.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button)return;
 if(button.hasAttribute('data-status-quick')){const sort=searchState.sort;searchState=freshSearch();searchState.sort=sort;queryDraft='';searchState.filters['접수 상태']=button.dataset.statusQuick?[button.dataset.statusQuick]:[];refreshSearch();return;}
 if(button.id==='toggle-filters'){filtersOpen=!filtersOpen;render();document.getElementById('toggle-filters').focus();return;}
 if(button.id==='reset-search'){searchState=freshSearch();queryDraft='';refreshSearch('query-input');return;}
 if(button.hasAttribute('data-clear-query')){searchState.query='';queryDraft='';}
 else if(button.hasAttribute('data-clear-facet'))searchState.filters[button.dataset.clearFacet].splice(Number(button.dataset.index),1);
 else if(button.hasAttribute('data-clear-period')){searchState.period='';searchState.from='';searchState.to='';}
 else if(button.hasAttribute('data-clear-saved'))searchState.savedOnly=false;
 else return;
 refreshSearch('query-input');
});

function companyContext(programId,companyId){
 const n=notices.find(n=>n.id===Number(programId));if(!n)return null;
 const c=matchingCompanies(n).find(({company})=>company['기업 ID']===Number(companyId))?.company;
 return c?{n,c,key:guidancePair(n,c)}:null;
}
main.addEventListener('input',event=>{
 const input=event.target;if(!['message','memo'].includes(input.dataset.bulkField))return;
 const n=notices.find(n=>n.id===Number(input.dataset.program));if(!n)return;
 saveBatch(n,selectedRecipients(n),()=>({[input.dataset.bulkField]:input.value}));
});
main.addEventListener('change',event=>{
 const input=event.target;if(!input.hasAttribute('data-select-company'))return;
 const context=companyContext(input.dataset.program,input.dataset.selectCompany);if(!context)return;
 const {n,c,key}=context;
 if(!persistGuidance(key,{message:guidance[key]?.message??defaultGuidance(n,c),memo:guidance[key]?.memo??'',completedAt:guidance[key]?.completedAt??null,selected:input.checked})){input.checked=!input.checked;return;}
 render();document.getElementById(`company-check-${c['기업 ID']}`)?.focus();
});
main.addEventListener('click',async event=>{
 const complete=event.target.closest('[data-bulk-complete]'),copy=event.target.closest('[data-bulk-copy]');const button=complete||copy;if(!button)return;
 const n=notices.find(n=>n.id===Number(button.dataset.program));if(!n)return;const chosen=selectedRecipients(n);if(!chosen.length)return;
 if(complete){const allDone=chosen.every(c=>guidance[guidancePair(n,c)]?.completedAt);const now=new Date().toISOString();
  if(saveBatch(n,chosen,current=>({completedAt:allDone?null:current.completedAt||now}))){render();main.querySelector('[data-bulk-complete]')?.focus();}
 }else{const textarea=document.getElementById('bulk-message');
  try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(textarea.value);else{textarea.focus();textarea.select();if(!document.execCommand('copy'))throw Error('copy');}}
  catch(error){textarea.focus();textarea.select();announce('문구를 선택했습니다. Ctrl+C(맥은 ⌘C)로 복사해 주세요.');}
 }
});

main.addEventListener('click',event=>{
 const button=event.target.closest('[data-company-detail]');if(!button)return;
 const context=companyContext(button.dataset.program,button.dataset.companyDetail);if(!context)return;
 if(expandedCompanies.has(context.key))expandedCompanies.delete(context.key);else expandedCompanies.add(context.key);
 render();main.querySelector(`[data-company-detail="${context.c['기업 ID']}"]`)?.focus();
});

document.addEventListener('click',event=>{
 const add=event.target.closest('[data-compare]'),remove=event.target.closest('[data-compare-remove]');
 if(add||remove){event.preventDefault();const id=Number(add?add.dataset.compare:remove.dataset.compareRemove);if(toggleCompare(id)){render();const target=add?main.querySelector(`[data-compare="${id}"]`):document.querySelector('[data-compare-remove]')||document.getElementById('open-comparison');target?.focus();}return;}
 if(event.target.closest('#open-comparison')&&compareItems.length>=2)showComparison(compareItems,new Date().toISOString(),document.getElementById('open-comparison'),true);
 if(event.target.closest('#close-compare-bar')){if(saveCompare([])){document.getElementById('compare-status').textContent='';render();main.focus();}}
});
document.getElementById('comparison-dialog').addEventListener('close',()=>{
 if(clearOnComparisonClose){if(saveCompare([])){document.getElementById('compare-status').textContent='';render();main.focus();}else comparisonOpener?.focus();}else comparisonOpener?.focus();
 clearOnComparisonClose=false;
});

document.addEventListener('click',event=>{
 const open=event.target.closest('[data-open-history]');const remove=event.target.closest('[data-delete-history]');
 if(open){const entry=comparisonHistory[Number(open.dataset.openHistory)];if(entry)showComparison(entry.items,entry.viewedAt,open,false);}
 if(remove){const index=Number(remove.dataset.deleteHistory);if(!comparisonHistory[index])return;
  if(saveComparisonHistory(comparisonHistory.filter((_,i)=>i!==index))){render();main.focus();}else announce('비교 이력을 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');
 }
});

main.addEventListener('click',event=>{
 const region=event.target.closest('[data-region-chart]');
 if(region){const entry=countBy('지역')[Number(region.dataset.regionChart)];if(!entry)return;searchState=freshSearch();queryDraft='';searchState.filters['지역']=[entry[0]];saveSearch();location.hash='#radar';render(true);}
 if(event.target.closest('#print-weekly'))window.print();
});
