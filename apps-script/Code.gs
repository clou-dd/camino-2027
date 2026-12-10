/**
 * Camino 2027 shared checklists backend (Google Apps Script web app).
 *
 * Each list is a tab in the spreadsheet this script is bound to:
 *   packing  짐 구성 (keys like g0-i3-groom, g2-i1-shared)
 *   prep     출발 전 준비 체크리스트 (keys c0 to c10)
 * Reads are open; writes need the shared passcode saved in Script Properties as PASSCODE.
 * Setup steps: see README.md in this repository.
 */
var LISTS = {
  packing: { pattern: /^g\d{1,2}-i\d{1,2}-(groom|bride|shared)$/, seed: [] },
  prep: { pattern: /^c\d{1,2}$/, seed: ['c0', 'c4'] } // approved state carried over from checklist.json
};

function doGet(e) {
  var list = listName_(e && e.parameter && e.parameter.list);
  if (!list) return json_({ ok: false, error: 'bad_request' });
  return json_({ ok: true, list: list, state: readState_(list) });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  var list = listName_(body.list);
  if (!list) return json_({ ok: false, error: 'bad_request' });

  var passcode = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!passcode || body.code !== passcode) return json_({ ok: false, error: 'wrong_code' });
  if (body.check === true) return json_({ ok: true, list: list, state: readState_(list) }); // passcode check only
  if (!LISTS[list].pattern.test(String(body.key)) || typeof body.checked !== 'boolean') {
    return json_({ ok: false, error: 'bad_request' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = sheet_(list);
    var keys = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues() : [];
    var row = -1;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i][0] === body.key) { row = i + 2; break; }
    }
    var values = [body.key, body.checked, new Date()];
    if (row === -1) sheet.appendRow(values);
    else sheet.getRange(row, 1, 1, 3).setValues([values]);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, list: list, state: readState_(list) });
}

function listName_(name) {
  if (name === undefined || name === null || name === '') return 'packing'; // older pages sent no list
  return Object.prototype.hasOwnProperty.call(LISTS, name) ? name : null;
}

function readState_(list) {
  var sheet = sheet_(list);
  var state = {};
  if (sheet.getLastRow() < 2) return state;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (LISTS[list].pattern.test(String(r[0])) && r[1] === true) state[r[0]] = true;
  });
  return state;
}

function sheet_(list) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(list);
  if (!sheet) {
    sheet = book.insertSheet(list);
    sheet.appendRow(['key', 'checked', 'updated_at']);
    LISTS[list].seed.forEach(function (key) { sheet.appendRow([key, true, new Date()]); });
  }
  return sheet;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
