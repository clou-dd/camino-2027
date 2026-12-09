/**
 * Camino 2027 packing checklist backend (Google Apps Script web app).
 *
 * Stores checkbox state in the "packing" sheet of the spreadsheet this script is bound to.
 * Reads are open; writes need the shared passcode saved in Script Properties as PASSCODE.
 * Setup steps: see README.md in this repository.
 */
var SHEET_NAME = 'packing';
var KEY_PATTERN = /^g\d{1,2}-i\d{1,2}-(groom|bride|shared)$/;

function doGet() {
  return json_({ ok: true, state: readState_() });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }

  var passcode = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!passcode || body.code !== passcode) return json_({ ok: false, error: 'wrong_code' });
  if (body.check === true) return json_({ ok: true, state: readState_() }); // passcode check only
  if (!KEY_PATTERN.test(String(body.key)) || typeof body.checked !== 'boolean') {
    return json_({ ok: false, error: 'bad_request' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = sheet_();
    var keys = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues() : [];
    var row = -1;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i][0] === body.key) { row = i + 2; break; }
    }
    var values = [[body.key, body.checked, new Date()]];
    if (row === -1) sheet.appendRow(values[0]);
    else sheet.getRange(row, 1, 1, 3).setValues(values);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, state: readState_() });
}

function readState_() {
  var sheet = sheet_();
  var state = {};
  if (sheet.getLastRow() < 2) return state;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (KEY_PATTERN.test(String(r[0])) && r[1] === true) state[r[0]] = true;
  });
  return state;
}

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(['key', 'checked', 'updated_at']);
  }
  return sheet;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
