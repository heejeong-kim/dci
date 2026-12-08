// 창업 지원사업 레이더 — 로컬 서버 (설치 없이 Node만으로 실행: node server.js)
// 1) 폴더의 화면 파일을 http://localhost:8000 으로 열어 줌
// 2) /api/programs 요청이 오면 .env 인증키로 K-Startup 공고를 대신 받아 옴 (키가 브라우저로 나가지 않음)
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = __dirname, PORT = Number(process.env.PORT) || 8000;
// .env 읽기 (KEY=VALUE 형식, # 주석 무시)
try {
  fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  });
} catch (e) { /* .env가 없으면 키 없이 동작 */ }
const KEY = process.env.KSTARTUP_API_KEY || '';
// 서비스설계서 261125판: Service02 / 기능 이름 끝이 02
const API = 'https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const BLOCK = ['.env', 'server.js', '.gitignore']; // 밖으로 내보내지 않는 파일

const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };

async function programs(res) {
  if (!KEY) return send(res, 500, JSON.stringify({ error: '.env에 KSTARTUP_API_KEY가 없어요' }));
  // 모집 중 공고만, 한 번에 최대 500건 (대괄호는 미리 인코딩)
  const q = `serviceKey=${encodeURIComponent(KEY)}&page=1&perPage=500&returnType=json&cond%5Brcrt_prgs_yn%3A%3AEQ%5D=Y`;
  try {
    const r = await fetch(`${API}?${q}`, { signal: AbortSignal.timeout(15000) });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch (e) { throw new Error(`JSON이 아닌 응답(${r.status}): ${text.slice(0, 120).replace(KEY, '***')}`); }
    if (!r.ok || !Array.isArray(j.data)) throw new Error(`K-Startup 응답 오류(${r.status}): ${JSON.stringify(j).slice(0, 160)}`);
    console.log(`[api] K-Startup 공고 ${j.data.length}건 (전체 ${j.totalCount ?? '?'}건)`);
    send(res, 200, JSON.stringify({ data: j.data, totalCount: j.totalCount }));
  } catch (e) {
    console.error('[api] 실패:', e.message);
    send(res, 502, JSON.stringify({ error: e.message }));
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/programs') return programs(res);
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || BLOCK.includes(path.basename(file)) || rel.split('/').some(s => s.startsWith('.'))) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  fs.readFile(file, (err, buf) => err ? send(res, 404, 'Not found', 'text/plain; charset=utf-8') : send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream'));
}).listen(PORT, () => console.log(`레이더: http://localhost:${PORT}  (인증키 ${KEY ? '있음' : '없음'})`));
