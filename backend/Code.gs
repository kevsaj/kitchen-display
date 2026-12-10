/**
 * Kitchen Display backend — Google Apps Script.
 * Serves upcoming Google Calendar events and a shared grocery list (kept in this Google Sheet).
 * Setup steps: see SETUP.md in the repo.
 */

// 1) Change this to any long random word. The iPad needs the same value in Settings › Key.
const KEY = 'change-me-to-something-long';

// 2) Calendars to show. 'primary' is your main calendar. Add shared family calendars by ID
//    (Google Calendar › Settings › the calendar › "Calendar ID").
const CALENDARS = ['primary'];

// 3) Optional: your Peel Region waste calendar link (peelregion.ca › Collection calendar ›
//    enter your address › "Get a calendar" › copy the iCal / calendar-feed link). Leave '' to skip.
const BIN_CALENDAR_URL = '';

// 4) Optional: a Google Drive folder of photos for the slideshow. Open the folder in Drive and copy
//    the ID from the address bar (drive.google.com/drive/folders/THIS_PART). Anyone you share the
//    folder with can add photos from their phone, and the iPad picks them up automatically.
const PHOTO_FOLDER_ID = '';

const DAYS_AHEAD = 14;
const SHEET = 'Groceries';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return json({ error: 'bad key' });
  try {
    switch (p.action) {
      case 'events': return json({ events: events() });
      case 'groceries': return json({ items: items() });
      case 'add': add(p.item); return json({ items: items() });
      case 'toggle': toggle(Number(p.row), p.item); return json({ items: items() });
      case 'clear': clearDone(); return json({ items: items() });
      case 'bins': return json({ bins: bins() });
      case 'photos': return json({ photos: listPhotos() });
      case 'photo': return json({ photo: getPhoto(p.id) });
      case 'loadSettings': return json({ settings: JSON.parse(PropertiesService.getScriptProperties().getProperty('settings') || 'null') });
      default: return json({ events: events(), items: items(), bins: bins() });
    }
  } catch (err) {
    return json({ error: String(err) });
  }
}

// Settings backup from the iPad (sent as a POST so longer settings fit)
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json({ error: 'bad request' }); }
  if (body.key !== KEY) return json({ error: 'bad key' });
  if (body.action === 'saveSettings' && body.settings) {
    PropertiesService.getScriptProperties().setProperty('settings', JSON.stringify(body.settings).slice(0, 8500));
    return json({ ok: true, saved: new Date().toISOString() });
  }
  return json({ error: 'unknown action' });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['Item', 'Done']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function isDone(v) {
  return v === true || ['true', 'x', 'yes', '✓'].indexOf(String(v).trim().toLowerCase()) >= 0;
}

function items() {
  const sh = sheet(), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 2).getValues()
    .map((r, i) => ({ row: i + 2, item: String(r[0]).trim(), done: isDone(r[1]) }))
    .filter(x => x.item);
}

function add(item) {
  item = String(item || '').trim().slice(0, 80);
  if (!item) return;
  const sh = sheet();
  sh.appendRow([item, false]);
  sh.getRange(sh.getLastRow(), 2).insertCheckboxes();
}

function toggle(row, item) {
  const sh = sheet();
  // Find the row again by name in case the sheet was edited on a phone meanwhile
  let r = row;
  if (item && (r < 2 || r > sh.getLastRow() || String(sh.getRange(r, 1).getValue()).trim() !== item)) {
    const found = items().filter(x => x.item === item)[0];
    if (!found) return;
    r = found.row;
  }
  if (r < 2 || r > sh.getLastRow()) return;
  const c = sh.getRange(r, 2);
  c.setValue(!isDone(c.getValue()));
}

function clearDone() {
  const sh = sheet();
  items().filter(x => x.done).map(x => x.row).sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
}

function events() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + DAYS_AHEAD * 864e5);
  const out = [];
  CALENDARS.forEach(id => {
    const cal = id === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(id);
    if (!cal) return;
    cal.getEvents(start, end).forEach(ev => out.push({
      title: ev.getTitle(),
      start: ev.getStartTime().toISOString(),
      end: ev.getEndTime().toISOString(),
      allDay: ev.isAllDayEvent(),
      cal: cal.getName()
    }));
  });
  out.sort((a, b) => (a.start < b.start ? -1 : 1));
  return out;
}

// Waste collection days from the Peel Region calendar feed (cached for 6 hours)
function bins() {
  if (!BIN_CALENDAR_URL) return null;
  const cache = CacheService.getScriptCache(), hit = cache.get('bins');
  if (hit) return JSON.parse(hit);
  const text = UrlFetchApp.fetch(BIN_CALENDAR_URL.replace(/^webcal:/, 'https:')).getContentText();
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  const out = [];
  let ev = null;
  lines.forEach(l => {
    if (l === 'BEGIN:VEVENT') ev = {};
    else if (l === 'END:VEVENT') {
      if (ev && ev.date && ev.what && ev.date >= today) out.push(ev);
      ev = null;
    } else if (ev) {
      const m = l.match(/^DTSTART[^:]*:(\d{8})/);
      if (m) ev.date = m[1];
      if (/^SUMMARY/.test(l)) ev.what = l.slice(l.indexOf(':') + 1).replace(/\\,/g, ',').trim();
    }
  });
  const result = out.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 40)
    .map(e => ({ date: e.date.slice(0, 4) + '-' + e.date.slice(4, 6) + '-' + e.date.slice(6, 8), what: e.what }));
  cache.put('bins', JSON.stringify(result), 6 * 3600);
  return result;
}

// ---- Photos from a Drive folder ----
function listPhotos() {
  if (!PHOTO_FOLDER_ID) return null;
  const it = DriveApp.getFolderById(PHOTO_FOLDER_ID).getFiles(), out = [];
  while (it.hasNext() && out.length < 2000) {
    const f = it.next();
    if (/^image\//.test(f.getMimeType())) out.push({ id: f.getId(), name: f.getName() });
  }
  return out;
}

// Returns one photo, resized to 1600 px by Drive, with its date and location when Drive knows them
function getPhoto(id) {
  const file = DriveApp.getFileById(id);
  if (PHOTO_FOLDER_ID && !inFolder(file)) throw new Error('not in photo folder');
  const token = ScriptApp.getOAuthToken();
  let meta = {};
  try {
    meta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id +
      '?fields=thumbnailLink,imageMediaMetadata(time,location)', { headers: { Authorization: 'Bearer ' + token } }).getContentText());
  } catch (err) {}
  let blob = null;
  if (meta.thumbnailLink) {
    try {
      const r = UrlFetchApp.fetch(meta.thumbnailLink.replace(/=s\d+$/, '=s1600'), { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
      if (r.getResponseCode() === 200) blob = r.getBlob();
    } catch (err) {}
  }
  if (!blob) blob = file.getBlob();                 // fall back to the original file
  const im = meta.imageMediaMetadata || {};
  return {
    id: id,
    type: blob.getContentType() || 'image/jpeg',
    data: Utilities.base64Encode(blob.getBytes()),
    taken: im.time ? im.time.slice(0, 7).replace(':', '-') : '',
    lat: im.location ? im.location.latitude : null,
    lon: im.location ? im.location.longitude : null
  };
}

function inFolder(file) {
  const parents = file.getParents();
  while (parents.hasNext()) if (parents.next().getId() === PHOTO_FOLDER_ID) return true;
  return false;
}

// Run this once from the editor to grant permissions and check it works.
function test() {
  Logger.log(JSON.stringify({ events: events().slice(0, 5), items: items(), bins: bins(), photos: (listPhotos() || []).length }, null, 2));
}
