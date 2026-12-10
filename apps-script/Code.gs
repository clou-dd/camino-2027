/**
 * Camino 2027 shared checklists backend (Google Apps Script web app).
 *
 * Each list is a tab in the spreadsheet this script is bound to:
 *   packing  짐 구성 (keys like g0-i3-groom, g2-i1-shared)
 *   prep     출발 전 준비 체크리스트 (keys c0 to c10)
 * Reads are open; writes need the shared passcode saved in Script Properties as PASSCODE.
 * Sealed notes (tab notes): each person has a personal code, NOTE_CODE_GROOM and NOTE_CODE_BRIDE.
 *   The writer picks a reveal date; before that date the partner only sees that a note exists.
 *   Note text is scrambled in the sheet with NOTES_KEY (any long random text) so it is not readable at a glance.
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

/* ---------- sealed notes ---------- */
var NOTE_DAYS = /^(d([0-9]|1[0-2])|trip)$/;
var NOTE_MAX = 2000;

function notes_(body) {
  var props = PropertiesService.getScriptProperties();
  var me = null;
  if (body.code && body.code === props.getProperty('NOTE_CODE_GROOM')) me = 'groom';
  else if (body.code && body.code === props.getProperty('NOTE_CODE_BRIDE')) me = 'bride';
  if (!me) return json_({ ok: false, error: 'wrong_code' });

  var today = Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd');
  var sheet = notesSheet_();
  var action = body.notes;

  if (action === 'save' || action === 'delete') {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var rows = noteRows_(sheet);
      var found = null;
      if (body.id) rows.forEach(function (r) { if (r.id === body.id) found = r; });
      if (body.id && (!found || found.author !== me)) return json_({ ok: false, error: 'not_found' });
      if (found && found.reveal <= today) return json_({ ok: false, error: 'locked' });
      if (action === 'delete') {
        if (found) sheet.deleteRow(found.row);
      } else {
        var text = String(body.text || '').trim();
        var day = String(body.day || '');
        var reveal = String(body.reveal || '');
        if (!text || text.length > NOTE_MAX || !NOTE_DAYS.test(day) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(reveal) || reveal <= today || reveal > '2028-12-31') {
          return json_({ ok: false, error: 'bad_request' });
        }
        var values = [found ? found.id : Utilities.getUuid(), me, day, reveal, scramble_(text), new Date()];
        if (found) sheet.getRange(found.row, 1, 1, 6).setValues([values]);
        else sheet.appendRow(values);
      }
    } finally {
      lock.releaseLock();
    }
  } else if (action !== 'list') {
    return json_({ ok: false, error: 'bad_request' });
  }

  var mine = [], theirs = [];
  noteRows_(sheet).forEach(function (r) {
    var open = r.reveal <= today;
    if (r.author === me) mine.push({ id: r.id, day: r.day, reveal: r.reveal, text: unscramble_(r.body), open: open });
    else if (open) theirs.push({ id: r.id, day: r.day, reveal: r.reveal, text: unscramble_(r.body), open: true });
    else theirs.push({ id: r.id, day: r.day, reveal: r.reveal, open: false }); // sealed: no text leaves the server
  });
  return json_({ ok: true, me: me, today: today, mine: mine, theirs: theirs });
}

function notesSheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName('notes');
  if (!sheet) {
    sheet = book.insertSheet('notes');
    sheet.appendRow(['id', 'author', 'day', 'reveal', 'body', 'updated_at']);
  }
  // plain text, so dates stay as typed and scrambled text that starts with + or = is never read as a formula
  sheet.getRange('A:E').setNumberFormat('@');
  return sheet;
}

function noteRows_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], author: r[1], day: r[2], reveal: r[3], body: r[4] };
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
