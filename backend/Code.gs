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
      default: return json({ events: events(), items: items() });
    }
  } catch (err) {
    return json({ error: String(err) });
  }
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

// Run this once from the editor to grant permissions and check it works.
function test() {
  Logger.log(JSON.stringify({ events: events().slice(0, 5), items: items() }, null, 2));
}
