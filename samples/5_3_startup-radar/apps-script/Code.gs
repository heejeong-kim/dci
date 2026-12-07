// 구글 시트 확장 프로그램 > Apps Script 에 붙여 넣고 웹 앱으로 배포합니다.
// 시트 이름: dci / 같은 기업명 줄이 있으면 고치고, 없으면 맨 아래에 추가합니다.
// 받는 값: { "company": "기업명", "field": "분야", "memo": "메모" }
// 돌려주는 값: 성공 { ok: true, result: "created" | "updated", savedAt }, 실패 { ok: false, error }
const HEAD = ['작성일시', '기업명', '분야', '메모'];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('dci');
    if (!sheet) return out({ ok: false, error: "'dci' 시트를 찾을 수 없어요" });
    if (sheet.getLastRow() === 0) sheet.appendRow(HEAD);
    const savedAt = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    const values = [savedAt, body.company || '', body.field || '', body.memo || ''];
    if (!values[1]) return out({ ok: false, error: '기업명이 없어요' });
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][1] === values[1]) { // 기업명(B열)이 같으면 그 줄을 고침
        sheet.getRange(i + 1, 1, 1, HEAD.length).setValues([values]);
        return out({ ok: true, result: 'updated', row: i + 1, savedAt });
      }
    }
    sheet.appendRow(values);
    return out({ ok: true, result: 'created', row: sheet.getLastRow(), savedAt });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
