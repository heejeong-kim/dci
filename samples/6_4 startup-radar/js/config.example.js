// 연결 설정은 이 파일 한 곳에만 둠 (이 파일은 .gitignore에 들어 있음)
// 비워 두면 지금처럼 이 브라우저에만 저장됨
window.RADAR_CONFIG = {
  SHEET_DEPLOY_ID: '',      // 구글 시트 Apps Script 웹 앱 배포 ID
  SUPABASE_URL: '',         // Supabase Project URL
  SUPABASE_ANON_KEY: '',    // Supabase publishable key (secret/service_role 키는 절대 넣지 않음)
  USE_API: false,           // true면 server.js의 /api/programs로 K-Startup 실제 공고를 받아 옴
  OLLAMA_URL: 'http://localhost:11434/api/chat', // 내 PC의 Ollama 주소
  OLLAMA_MODEL: 'gemma4:31b-cloud'
};
