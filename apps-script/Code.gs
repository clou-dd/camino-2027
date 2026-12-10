/**
 * Camino 2027 shared checklists backend (Google Apps Script web app).
 *
 * Each list is a tab in the spreadsheet this script is bound to:
 *   packing  짐 구성 (keys like g0-i3-groom, g2-i1-shared)
 *   prep     출발 전 준비 체크리스트 (keys c0 to c10)
 * Reads are open; writes need the shared passcode saved in Script Properties as PASSCODE.
 * Notes (tab notes): post-its read and written with the same PASSCODE.
 *   Note text is scrambled in the sheet with NOTES_KEY so it is not readable at a glance.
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
  if (body.notes) return notes_(body);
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

/* ---------- notes (post-its) ----------
   Shared passcode (PASSCODE) to read and write, so the public page never shows them.
   Each note: who wrote it (groom/bride), which day (d0-d12 or trip), text. */
var NOTE_DAYS = /^(d([0-9]|1[0-2])|trip)$/;
var NOTE_MAX = 1000;
var NOTE_FONTS = /^(gowun|pen|poor|gamja|plain)$/;

function notes_(body) {
  var passcode = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!passcode || body.code !== passcode) return json_({ ok: false, error: 'wrong_code' });
  var sheet = notesSheet_();
  var action = body.notes;

  if (action === 'save' || action === 'delete') {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var found = null;
      if (body.id) noteRows_(sheet).forEach(function (r) { if (r.id === body.id) found = r; });
      if (body.id && !found) return json_({ ok: false, error: 'not_found' });
      if (action === 'delete') {
        if (found) sheet.deleteRow(found.row);
      } else {
        var text = String(body.text || '').trim();
        var day = String(body.day || '');
        var who = body.who === 'bride' ? 'bride' : body.who === 'groom' ? 'groom' : null;
        if (!text || text.length > NOTE_MAX || !NOTE_DAYS.test(day) || !who) return json_({ ok: false, error: 'bad_request' });
        var stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
        var font = NOTE_FONTS.test(String(body.font)) ? String(body.font) : 'gowun';
        var values = [found ? found.id : Utilities.getUuid(), who, day, stamp, scramble_(text), new Date(), font];
        if (found) sheet.getRange(found.row, 1, 1, 7).setValues([values]);
        else sheet.appendRow(values);
      }
    } finally {
      lock.releaseLock();
    }
  } else if (action !== 'list') {
    return json_({ ok: false, error: 'bad_request' });
  }

  var notes = noteRows_(sheet).map(function (r) {
    return { id: r.id, who: r.author, day: r.day, at: r.reveal, text: unscramble_(r.body), font: r.font || 'gowun' };
  });
  return json_({ ok: true, notes: notes });
}

function notesSheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName('notes');
  if (!sheet) {
    sheet = book.insertSheet('notes');
    sheet.appendRow(['id', 'author', 'day', 'written_at', 'body', 'updated_at', 'font']);
  }
  // plain text, so dates stay as typed and scrambled text that starts with + or = is never read as a formula
  sheet.getRange('A:E').setNumberFormat('@');
  return sheet;
}

function noteRows_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], author: r[1], day: r[2], reveal: r[3], body: r[4], font: r[6] };
  });
}

function noteKey_() {
  var key = PropertiesService.getScriptProperties().getProperty('NOTES_KEY') || 'camino-2027';
  return Utilities.newBlob(key).getBytes();
}

function scramble_(text) {
  var k = noteKey_(), b = Utilities.newBlob(text).getBytes();
  for (var i = 0; i < b.length; i++) b[i] = b[i] ^ k[i % k.length];
  return Utilities.base64Encode(b);
}

function unscramble_(stored) {
  try {
    var k = noteKey_(), b = Utilities.base64Decode(stored);
    for (var i = 0; i < b.length; i++) b[i] = b[i] ^ k[i % k.length];
    return Utilities.newBlob(b).getDataAsString('UTF-8');
  } catch (err) {
    return '';
  }
}
