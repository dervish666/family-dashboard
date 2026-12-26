// Runnable check for the parts of the card that need no real pixels: config normalisation,
// calendar parsing, the loads from Home Assistant (data.js, on a fake hass) and the status line, the
// popup cards' HTML (popup.js), the school timetable and lunch parsers, the announcement extras and the town crier's
// rules, and the creature and scene registries (every module has the interface,
// every module file is registered, and each one draws and runs on a stub canvas without
// throwing). Then the engine itself, booted from src/ by tests/engine.mjs. No dependencies.
// Run: node tests/check.mjs [path/to/family-dashboard.js] [path/to/src]
// Exits 1 on the first broken expectation. tests/falsify.sh proves that it can.
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

// Just enough browser for the module to load (the card class and its registration), and a
// canvas whose 2D context accepts every call, so sprites and scenes can be run headless.
function stubContext(c) {
  const grad = { addColorStop() {} };
  const t = { canvas: c, measureText: function (s) { return { width: String(s).length * 8 }; },
    createLinearGradient: function () { return grad; }, createRadialGradient: function () { return grad; },
    getImageData: function (x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }; } };
  return new Proxy(t, { get: function (o, k) { if (k in o) return o[k]; return typeof k === "string" && /^[a-z]/.test(k) ? (o[k] = function () {}) : undefined; } });
}
function stubCanvas() { return { width: 0, height: 0, style: {}, getContext: function () { return this.g || (this.g = stubContext(this)); } }; }
globalThis.HTMLElement = class {};
globalThis.window = globalThis;
globalThis.customElements = { get() { return null; }, define() {}, whenDefined() { return Promise.resolve(); } };
globalThis.document = { createElement: stubCanvas, getElementById: function () { return null; }, head: { appendChild() {} } };
console.info = function () {};

const file = path.resolve(process.argv[2] || new URL("../dist/family-dashboard.js", import.meta.url).pathname);
const src = path.resolve(process.argv[3] || new URL("../src", import.meta.url).pathname);
const m = await import(pathToFileURL(file).href);

let n = 0;
function eq(got, want, what) {
  n++;
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { console.error("FAIL " + what + "\n  want " + w + "\n  got  " + g); process.exit(1); }
}
function ok(cond, what) { n++; if (!cond) { console.error("FAIL " + what); process.exit(1); } }
function throws(fn, re, what) {
  n++;
  try { fn(); } catch (e) { if (re.test(e.message)) return; console.error("FAIL " + what + ": wrong error: " + e.message); process.exit(1); }
  console.error("FAIL " + what + ": did not throw"); process.exit(1);
}

// v1.0.0 config: the sensor path and every default survive.
const v1 = m.normalize({ type: "custom:family-dashboard-card", people: [
  { name: "Parent 1", col: "#7FC8D2", r: 37, look: "crow", tg: 2.25, adult: true, glasses: true },
  { name: "Kid 1", col: "#9EE0B4", r: 31, look: "otter", tg: 2.55, school: true },
  { name: "House", col: "#E0A050", r: 37, look: "snail", tg: 2.05 }],
  sensors: { week: "sensor.family_week", music: null }, view: { music: null }, unknownKey: 1 });
eq(v1.calendarMode, false, "v1 config stays on the template sensor");
eq(v1.sensors.week, "sensor.family_week", "v1 keeps sensors.week");
eq(v1.sensors.extra, "sensor.family_extra", "v1 keeps the default extra sensor");
eq(v1.sensors.music, null, "v1 null switches a sensor off");
eq(v1.view.home, "/wall-panel/home", "v1 keeps the default views");
eq(v1.people[1].r, 31, "v1 keeps r");
eq(v1.people[0].glasses, true, "v1 keeps accessory flags");
eq(v1.schoolLine, ["Kid 1"], "school line drops names not in the cast");
eq("unknownKey" in v1, false, "unknown keys are ignored");
eq(v1.scene, "meadow", "scene defaults to the meadow");
eq(v1.sourceOwner[0][0] instanceof RegExp, true, "sourceOwner patterns become RegExps");

// Defaults alone still load (a v1.0.0 card with no people).
eq(m.normalize({}).people.length, 6, "no people means the default cast");

// v1.1.0 config: calendars on people, everything optional off.
const v2 = m.normalize({ people: [
  { name: "Alex", role: "adult", look: "deer", calendar: "calendar.alex" },
  { name: "Sky", role: "kid", school: true, calendar: ["calendar.sky", "calendar.sky_club", "calendar.sky"] },
  { name: "Home", calendar: "calendar.family" }], sensors: { weather: "weather.home" } });
eq(v2.calendarMode, true, "a calendar on a person switches on calendar mode");
eq(v2.people.map(function (p) { return p.calendars; }), [["calendar.alex"], ["calendar.sky", "calendar.sky_club"], ["calendar.family"]], "calendars become lists, deduplicated");
eq([v2.people[0].adult, v2.people[1].adult], [true, false], "role maps to adult");
eq(v2.people[0].tg, 2.75, "tg follows the look");
eq(/^#[0-9a-f]{6}$/i.test(v2.people[1].col), true, "a missing colour comes from the palette");
eq([v2.sensors.week, v2.sensors.extra, v2.sensors.music, v2.sensors.weather], [null, null, null, "weather.home"], "optional sensors start off in calendar mode");
eq(v2.view, { home: null, music: null, printer: null, office: null }, "building taps start off in calendar mode");
eq(v2.dates.birthdays, {}, "no demo birthdays on a real cast");
eq(v2.anniversary, ["Alex", "Sky"], "anniversary follows the cast");
eq(m.normalize({ people: [{ name: "A", col: [255, 0, 16], calendar: "calendar.a" }] }).people[0].col, "#ff0010", "an [r,g,b] colour becomes hex");
eq(m.normalize({ people: [{ name: "A", col: "#abc", calendar: "calendar.a" }] }).people[0].col, "#aabbcc", "short hex expands");
eq(m.normalize({ demo: true, people: [{ name: "A", calendar: "calendar.a" }] }).calendarMode, false, "demo wins over calendars");

// Errors that say what to change.
throws(function () { m.normalize(null); }, /config must be an object/, "null config");
throws(function () { m.normalize({ people: {} }); }, /people must be a list/, "people as a mapping");
throws(function () { m.normalize({ people: [] }); }, /at least one person/, "empty cast");
throws(function () { m.normalize({ people: [{ look: "crow" }] }); }, /needs a name/, "nameless person");
throws(function () { m.normalize({ people: [{ name: "A" }, { name: "A" }] }); }, /names must be unique/, "duplicate names");
throws(function () { m.normalize({ people: [{ name: "A", look: "dragon" }] }); }, /look must be one of/, "unknown look");
throws(function () { m.normalize({ people: [{ name: "A", col: "teal" }] }); }, /hex colour/, "bad colour");
throws(function () { m.normalize({ people: [{ name: "A", calendar: "sensor.a" }] }); }, /calendar entity id/, "non-calendar entity");
throws(function () { m.normalize({ people: [{ name: "A", role: "pet" }] }); }, /adult or kid/, "unknown role");
throws(function () { m.normalize({ people: [{ name: "A" }], sensors: { week: null } }); }, /give at least one person a calendar/, "nothing to read");
throws(function () { m.normalize({ demo: true, scene: "moon" }); }, /scene must be one of/, "unknown scene");
throws(function () { m.normalize({ sensors: ["x"] }); }, /sensors must be a mapping/, "sensors as a list");

// Calendar parsing, in the shape GET /api/calendars/<id> answers.
const range = m.weekRange(new Date(2026, 9, 26, 15, 30));
eq([range.start.getDate(), range.end.getDate(), range.start.getHours()], [26, 2, 0], "the week runs from local midnight for seven days");
eq(/^calendars\/calendar\.a\?start=.+&end=.+$/.test(m.calendarPath("calendar.a", range)), true, "the API path carries start and end");
const rows = m.parseCalendarEvents([
  { summary: "Dentist", start: { dateTime: "2026-10-27T10:15:00+00:00" }, end: { dateTime: "2026-10-27T11:00:00+00:00" } },
  { summary: "Bin day", start: { date: "2026-10-28" }, end: { date: "2026-10-29" } },
  { summary: "Half term", start: { date: "2026-10-24" }, end: { date: "2026-11-01" } },
  { start: { dateTime: "2026-10-29T18:00:00+01:00" } },
  { summary: "broken", start: {} }, null], "Alex", range);
eq(rows[0], { who: "Alex", what: "Dentist", day: "2026-10-27", all_day: false, start: "2026-10-27T10:15:00+00:00", at: "10:15", end: "2026-10-27T11:00:00+00:00" }, "a calendar event becomes a week row");
const brief = function (rs) { return rs.map(function (r) { return r.day.slice(5) + " " + (r.all_day ? "all day" : r.at) + " " + r.what + (r.cont ? " (cont)" : ""); }); };
eq(brief(rows), ["10-27 10:15 Dentist", "10-28 all day Bin day", "10-26 all day Half term (cont)", "10-27 all day Half term (cont)", "10-28 all day Half term (cont)",
  "10-29 all day Half term (cont)", "10-30 all day Half term (cont)", "10-31 all day Half term (cont)", "10-29 18:00 Busy"], "calendar events become week rows, one per day they cover");
// Multi-day and overnight: every day an event covers inside the week, once. An all-day end is
// exclusive, a timed one ending at 00:00 stops the day before, and a day after the first says
// until when, or all day in between.
const span = function (start, end) { return { summary: "x", start: start.length > 10 ? { dateTime: start } : { date: start }, end: end.length > 10 ? { dateTime: end } : { date: end } }; };
const cover = function (start, end) { return brief(m.parseCalendarEvents([span(start, end)], "Alex", range)).map(function (r) { return r.replace(" x", ""); }); };
eq(cover("2026-10-27", "2026-10-30"), ["10-27 all day", "10-28 all day (cont)", "10-29 all day (cont)"], "a Tuesday to Thursday trip is on all three days");
eq(cover("2026-10-25T22:00:00+00:00", "2026-10-26T06:00:00+00:00"), ["10-26 until 06:00 (cont)"], "last night's shift reads until 06:00 this morning, not 22:00");
eq(cover("2026-10-26T22:00:00+00:00", "2026-10-27T06:00:00+00:00"), ["10-26 22:00", "10-27 until 06:00 (cont)"], "tonight's shift starts tonight and ends tomorrow");
eq(cover("2026-10-27T20:00:00+00:00", "2026-10-28T00:00:00+00:00"), ["10-27 20:00"], "an evening ending at 00:00 does not cover the next day");
eq(cover("2026-10-26T22:00:00+00:00", "2026-10-28T00:00:00+00:00"), ["10-26 22:00", "10-27 all day (cont)"], "a night cover ending at 00:00 two days on is all day on the day between, not until 00:00");
eq(cover("2026-10-27T10:00:00+00:00", "2026-10-29T16:00:00+00:00"), ["10-27 10:00", "10-28 all day (cont)", "10-29 until 16:00 (cont)"], "a three-day course: its start, all day, until its end");
eq(cover("2026-10-30", "2026-11-20"), ["10-30 all day", "10-31 all day (cont)", "11-01 all day (cont)"], "a long trip stops at the end of the week");
eq([cover("2026-10-28", "2026-10-28"), cover("2026-10-28T09:00:00+00:00", "2026-10-27T09:00:00+00:00"), cover("2026-10-28T09:00:00+00:00", "")], [["10-28 all day"], ["10-28 09:00"], ["10-28 09:00"]],
  "an end on, before or missing from its start is one day");
throws(function () { m.parseCalendarEvents({ message: "Entity not found" }, "Alex", range); }, /not a list/, "an error answer is not an empty week");
throws(function () { m.parseCalendarEvents([null, { summary: "Broken shift", start: {} }], "Alex", range); }, /^calendar answer unreadable \(2 entries, none with a start\)$/,
  "an answer with entries but none readable is not an empty week");
eq(m.parseCalendarEvents([], "Alex", range), [], "an empty answer is an empty week");
// A person's card: a failed load, or one of their calendars down, is not a free day.
const gotAt = new Date(2026, 9, 26, 12);
eq([m.calendarHealth({ events: [], error: null, calFailed: [], gotAt: gotAt }, "Alex"), m.calendarHealth({ events: [], error: "no calendar answered (calendar.alex)" }, "Alex"),
  m.calendarHealth({ events: [], error: null, calFailed: [{ who: "Sky", id: "calendar.sky" }], gotAt: gotAt }, "Sky"), m.calendarHealth({ events: [], error: null, calFailed: [{ who: "Sky", id: "calendar.sky" }], gotAt: gotAt }, "Alex"),
  m.calendarHealth({ events: [], extra: null, weekAt: null, error: null, gotAt: null }, "Alex")],
  ["ok", "error", "failed", "ok", "loading"], "calendar health: loaded and free, total failure, one of theirs down, someone else's down, before any load");

// ── The loads (data.js), without the engine ───────────────────────────────────────
// A fake hass whose callApi answers from a map (an answer, an Error, or HOLD to stay open),
// and timers the case fires by hand.
{
  const HOLD = {}, logs = [], warnWas = console.warn, errorWas = console.error;
  console.warn = console.error = function () { const l = [].slice.call(arguments).join(" "); if (/^FAIL /.test(l)) errorWas(l); else logs.push(l); };   // a FAIL still reaches the console
  const tok = function (map) { return { states: {}, asked: [], callApi: function (method, p) { this.asked.push(p);
    const id = (String(p).match(/^calendars\/([^?]+)\?/) || [])[1], a = map[id] === undefined ? [] : map[id];
    return a === HOLD ? new Promise(function () {}) : a instanceof Error ? Promise.reject(a) : Promise.resolve(a); } }; };
  const timers = { due: [], setTimeout: function (f, ms) { this.due.push([f, ms]); return this.due.length; }, clearTimeout: function (id) { if (this.due[id - 1]) this.due[id - 1][0] = null; } };
  const at = new Date(2026, 9, 26, 12), cal = { calendarMode: true, sensors: {}, people: [{ name: "Alex", calendars: ["calendar.a", "calendar.b"] }, { name: "Sky", calendars: ["calendar.c"] }] };
  const timedEv = function (what, hm) { return { summary: what, start: { dateTime: "2026-10-26T" + hm + ":00+00:00" }, end: { dateTime: "2026-10-26T" + hm + ":30+00:00" } }; };
  const wk = await m.readWeek(tok({ "calendar.a": [timedEv("Dentist", "15:00")], "calendar.b": new Error("Calendar offline") }), cal, at, timers);
  eq([wk.events.map(function (e) { return e.who + " " + e.what; }), wk.failed.map(function (f) { return [f.who, f.id, f.err]; })], [["Alex Dentist"], [["Alex", "calendar.b", "Calendar offline"]]],
    "readWeek: the calendars that answered give the week, the one that failed is named with its owner");
  const allDown = await m.readWeek(tok({ "calendar.a": new Error("x"), "calendar.b": new Error("x"), "calendar.c": new Error("x") }), cal, at, timers).then(function () { return "resolved"; }, function (e) { return e.message; });
  eq(allDown, "no calendar answered (calendar.a, calendar.b, calendar.c)", "readWeek: every calendar failing is an error, not an empty week");
  const junk = await m.readWeek(tok({ "calendar.a": [timedEv("Dentist", "15:00")], "calendar.b": [null, { start: {} }] }), cal, at, timers);
  eq(junk.failed.map(function (f) { return [f.who, f.id, f.err]; }), [["Alex", "calendar.b", "calendar answer unreadable (2 entries, none with a start)"]],
    "readWeek: a calendar whose answer has no readable event is named as failed, not read as free");
  timers.due = [];
  const hung = m.readWeek(tok({ "calendar.a": HOLD }), cal, at, timers);
  eq(timers.due.map(function (t) { return t[1]; }), [m.CAL_WAIT, m.CAL_WAIT, m.CAL_WAIT], "readWeek: each calendar asked waits CAL_WAIT on the engine's timers");
  eq(m.CAL_WAIT, 20000, "a calendar has 20 s to answer");
  await new Promise(function (r) { setImmediate(r); });
  timers.due.forEach(function (t) { if (t[0]) t[0](); });
  eq((await hung).failed.map(function (f) { return f.id + ": " + f.err; }), ["calendar.a: no answer in 20 s"], "readWeek: a calendar that never answers fails when its wait runs out");
  const v1 = { calendarMode: false, sensors: { week: "sensor.family_week" }, people: [] };
  eq(await m.readWeek({ states: {} }, v1, at, timers).then(null, function (e) { return e.message; }), "sensor.family_week not found. Give people a calendar in the card editor, or set up that sensor",
    "readWeek: v1.0.0 mode without its sensor says what to set up");
  eq(await m.holidays(tok({ "calendar.trips": [allDayEv("Holidays: Cornwall", "2026-12-21"), allDayEv("Dentist", "2026-12-22"), allDayEv("Holiday", "2027-02-15")] }), "calendar.trips", at, timers),
    [{ date: "2026-12-21", label: "Cornwall" }, { date: "2027-02-15", label: "Holiday" }], "holidays: only titles with holiday in them, labelled with the rest of the title");
  eq(await m.holidays(tok({ "calendar.trips": new Error("Trips offline") }), "calendar.trips", at, timers).then(null, function (e) { return "failed: " + e.message; }), "failed: Trips offline",
    "holidays: a failed fetch is a failure for the loader to report, not an empty list");
  eq(m.byStart([{ day: "2026-10-27", start: "2026-10-27T09:00", at: "09:00" }, { day: "2026-10-26", start: "2026-10-26T18:00", at: "18:00" }, { day: "2026-10-26", start: "2026-10-25T22:00", at: "until 06:00", cont: true },
    { day: "2026-10-26", start: "2026-10-26", all_day: true, at: "" }]).map(function (e) { return e.day.slice(8) + " " + (e.at || "all day"); }), ["26 all day", "26 until 06:00", "26 18:00", "27 09:00"],
  "byStart: by day, then all day, then carried over, then start");
  // Two loads in flight: the older one answering last is dropped, for the week and the holidays alike.
  const held = [], puts = [];
  const hass = { states: {}, callApi: function (method, p) { return new Promise(function (ok) { held.push({ p: p, ok: ok }); }); } };
  const load = m.newLoader({ calendarMode: true, sensors: { trips: "calendar.trips" }, people: [{ name: "Alex", calendars: ["calendar.a"] }] }, function () { return at; }, timers);
  load(hass, [], function (patch) { puts.push(patch); });
  load(hass, [], function (patch) { puts.push(patch); });
  await new Promise(function (r) { setImmediate(r); });
  eq(held.length, 4, "newLoader: each load asks for the week and the holidays");
  const answer = function (i, what) { held[i].ok(/trips/.test(held[i].p) ? [allDayEv("Holiday " + what, "2026-12-21")] : [timedEv(what, "15:00")]); };
  answer(2, "new"); answer(3, "new"); await new Promise(function (r) { setImmediate(r); });
  answer(0, "old"); answer(1, "old"); await new Promise(function (r) { setImmediate(r); });
  eq(puts.filter(function (p) { return p.events || p.holidays; }).map(function (p) { return p.events ? "week " + p.events[0].what : "holidays " + p.holidays[0].label; }).sort(), ["holidays new", "week new"],
    "newLoader: a slow older load landing last does not replace the newer week or holidays");
  const noHass = [];
  load(null, [], function (patch) { noHass.push(patch); });
  await new Promise(function (r) { setImmediate(r); });
  eq(noHass, [{ error: "no connection to Home Assistant yet" }], "newLoader: no hass yet is an error on the week, not a quiet empty one");
  console.warn = warnWas; console.error = errorWas;
  ok(logs.some(function (l) { return /^meadow: calendar\.b/.test(l); }), "readWeek logs the calendar that failed");
}
function allDayEv(summary, day) { return { summary: summary, start: { date: day }, end: { date: day } }; }

// The status line (data.js statusLine): with everything wrong at once, each fix uncovers the
// next thing down, so the order is the one the HUD shows them in.
{
  const at = new Date(2026, 9, 26, 12, 0);
  const snap = { events: [], error: "no calendar answered (calendar.a)", gotAt: new Date(2026, 9, 25, 23, 50), weekAt: new Date(2026, 9, 25, 9, 0),
    calFailed: [{ who: "Sky", id: "calendar.sky" }, { who: "Alex", id: "calendar.a" }], holidaysErr: "Trips offline", holidaysAt: new Date(2026, 9, 26, 11, 5) };
  const o = { demo: false, letters: { bad: [{ who: "Alex" }], clearErr: "boom" }, weatherLive: false, annErr: "bang" };
  const peel = [function () { snap.error = null; }, function () { snap.weekAt = new Date(2026, 9, 26, 11, 30); }, function () { snap.calFailed = []; },
    function () { o.letters.bad = []; }, function () { snap.holidaysErr = null; }, function () { o.weatherLive = true; }, function () { o.letters.clearErr = null; }, function () { o.annErr = null; }];
  const lines = [m.statusLine(snap, at, o)].concat(peel.map(function (f) { f(); return m.statusLine(snap, at, o); }));
  eq(lines, ["Can't load the week (no calendar answered (calendar.a)). Showing Sun 25 23:50", "Calendars last checked Sun 25 09:00", "2 calendars unavailable: Sky, Alex",
    "Letters unavailable: Alex", "Holidays unavailable (Trips offline). Showing the list from today 11:05", "Weather unavailable, showing made-up showers",
    "Couldn't clear the letter in Home Assistant", "Couldn't clear the announcement in Home Assistant", ""], "statusLine: what is wrong, most urgent first, and nothing once all is well");
  const quiet = { demo: false, letters: { bad: [] }, weatherLive: true };
  eq([m.statusLine({ events: [], error: "x", gotAt: new Date(2026, 9, 26, 11, 20) }, at, quiet), m.statusLine({ events: [], error: "x", gotAt: null }, at, quiet)],
    ["Can't load the week (x). Showing 11:20", "Can't load the week (x)"], "statusLine: a failed load says how old the week showing is, or nothing to show");
  eq([m.statusLine(snap, at, Object.assign({}, quiet, { offline: { at: new Date(2026, 9, 25, 23, 58) } })), m.statusLine(snap, at, Object.assign({}, quiet, { offline: { at: null } }))],
    ["No connection to Home Assistant. Showing Sun 25 23:58", "No connection to Home Assistant"], "statusLine: Home Assistant disconnected comes first, with the time of the last read");
  eq([m.statusLine({ events: [], gotAt: null }, at, quiet), m.statusLine({ events: [], gotAt: null }, at, { demo: true, letters: { bad: [] }, weatherLive: false })],
    ["Loading the week", ""], "statusLine: before the first load the week is loading, and the demo has nothing to load");
  eq([39, 41].map(function (mins) { return m.statusLine({ events: [], gotAt: at, weekAt: new Date(at - mins * 60000) }, at, quiet); }), ["", "Calendars last checked today 11:19"],
    "statusLine: a week checked over 40 minutes ago is stale");
  eq(["2026-10-26", "2026-10-27", "2026-10-29", "2026-10-31", "2026-11-05"].map(function (ds) { return m.dayLabel(ds, at); }), ["Today", "Tomorrow", "Thu 29", "Sat 31", "Thu 5 Nov"],
    "dayLabel: today, tomorrow, the day this week, and the month once a week or more on");
}
// The line under the date (data.js nextLine), at 11:59 on Monday 26 October.
{
  const at = new Date(2026, 9, 26, 11, 59), T = "2026-10-26", W = "2026-10-27";
  const all = function (who, what, day, o) { return Object.assign({ who: who, what: what, day: day, all_day: true, start: day, at: "" }, o); };
  const hm = function (who, what, day, t, o) { return Object.assign({ who: who, what: what, day: day, all_day: false, start: day + "T" + t + ":00", at: t }, o); };
  [
    ["nothing loaded, or a free week", [], []],
    ["the rest of the week only", [all("Ann", "Trip", "2026-10-29")], ["Nothing else on today"]],
    ["today's timed things over", [hm("Ann", "Dentist", T, "09:00")], ["Nothing else on today"]],
    ["a timed thing still to come", [hm("Ann", "Dentist", T, "09:00"), hm("Ann", "Choir", T, "19:00"), all("House", "Bin day", W)], ["Next: <b>19:00</b> Ann, Choir"]],
    ["only an all-day thing", [all("House", "Bin day", T)], ["Today: Bin day"]],
    ["four all-day things", [all("House", "Bin day", T), all("Sky", "PE kit", T), all("Ann", "Leave", T), all("Tom", "Leave late", T)], ["Today: Bin day \u00b7 Sky, PE kit \u00b7 +2 more"]],
    ["one thing on two calendars", [all("Ann", "Christmas Day", T), all("Tom", "Christmas day ", T)], ["Today: Christmas Day"]],
    ["one timed thing on two calendars", [hm("Ann", "Parents evening", T, "18:00"), hm("Tom", "Parents evening", T, "18:00")], ["Next: <b>18:00</b> Parents evening"]],
    ["the same person twice", [all("Ann", "Leave", T), all("Ann", "Leave", T)], ["Today: Ann, Leave"]],
    ["tomorrow, all day and timed", [all("House", "Bin day", W), all("Sky", "PE kit", W), hm("Ann", "Dentist", W, "09:40"), hm("Ann", "Choir", W, "19:00")], ["Tomorrow: Bin day \u00b7 <b>09:40</b> Ann, Dentist \u00b7 +2 more"]],
    ["tomorrow, all day only", [all("House", "Bin day", W), all("Sky", "PE kit", W)], ["Tomorrow: Bin day \u00b7 Sky, PE kit"]],
    ["a trip's second day tomorrow", [all("Ann", "Trip", T), all("Ann", "Trip", W, { cont: true })], ["Today: Ann, Trip"]],
    ["a trip's second day today", [all("Ann", "Trip", T, { cont: true })], ["Today: Ann, Trip"]],
    ["last night's shift", [hm("Ann", "Night shift", T, "until 06:00", { cont: true, start: "2026-10-25T22:00:00" })], ["Nothing else on today"]],
    ["an evening with all of it", [all("House", "Bin day", T), hm("Ann", "Dentist", T, "09:00"), all("Sky", "PE kit", W)], ["Today: Bin day", "Tomorrow: Sky, PE kit"]],
    ["markup in a title and a name", [all("<i>A</i>", "<b>x</b>", T), hm("<i>A</i>", "<b>y</b>", T, "19:00")], ["Next: <b>19:00</b> &lt;i&gt;A&lt;/i&gt;, &lt;b&gt;y&lt;/b&gt;", "All day: &lt;i&gt;A&lt;/i&gt;, &lt;b&gt;x&lt;/b&gt;"]]
  ].forEach(function (c) { eq(m.nextLine(m.byStart(c[1]), at, "House"), c[2].map(function (g) { return "<span>" + g + "</span>"; }).join(" "), "nextLine: " + c[0]); });
  // The UK's clocks go forward on 29 March, so this one needs the UK's zone wherever it runs.
  const tz = process.env.TZ;
  process.env.TZ = "Europe/London";
  eq([new Date(2026, 2, 29, 12).getTimezoneOffset(), m.nextLine([all("Ann", "Sunday lunch", "2026-03-29")], new Date(2026, 2, 28, 23, 30), "House")], [-60, "<span>Tomorrow: Ann, Sunday lunch</span>"],
    "nextLine: tomorrow is the next civil day on the eve of a clock change");
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
}
// Who has school (data.js schoolDay): the child's own timetable first, then the term dates.
{
  const src = m.schoolSources([{ name: "Sky", school: true, timetable: { entity: "sensor.sky_tt", attribute: "timetable" } }, { name: "Ann", school: true }, { name: "Home" }], false);
  eq(src, { Sky: { timetable: { entity: "sensor.sky_tt", attribute: "timetable" }, lunch: undefined, choice: undefined } }, "schoolSources: only a child with a school entity has sources");
  const tt = { weeks: ["A"], days: { A: { mon: ["Maths"], tue: ["Art"], wed: ["PE"], thu: ["Music"], fri: ["French"] } }, closed: ["2026-10-27"] };
  const term = function (terms) { return { schools: [{ who: "Ann", terms: terms }] }; };
  const snap = { events: [], school: { states: { "sensor.sky_tt": { state: "A", attributes: { timetable: tt } } } },
    extra: term([{ label: "T1", from: "2026-09-01", to: "2026-10-23" }, { label: "T2", from: "2026-11-02", to: "2026-12-18" }]) };
  const on = function (data, name, day) { return m.schoolDay(data, src, name, new Date(2026, 9, day, 12)); };
  eq([on(snap, "Sky", 26), on(snap, "Sky", 27), on(snap, "Sky", 31), on({ events: [] }, "Sky", 26)], [true, false, false, null],
    "schoolDay: a lesson day, a closed day, a Saturday, and nothing read yet");
  eq([on(snap, "Ann", 26), m.schoolDay(snap, src, "Ann", new Date(2026, 10, 2, 12)), on({ events: [], extra: term([{ label: "T1", from: "2026-09-01", to: null }]) }, "Ann", 26), on(snap, "Home", 26)],
    [false, true, null, null], "schoolDay: half term between two known terms, the first day back, an open-ended term, and no school data at all");
  // A timetable day that is ok but has no lessons sends nobody to school: the lunch and terms decide.
  const bare = { weeks: ["A"], days: { A: { mon: ["Maths"], tue: [], wed: ["PE"], thu: ["Music"], fri: ["French"] } } };
  const sl = { "sensor.sky_tt": { state: "A", attributes: { timetable: bare } } };
  const lsrc = m.schoolSources([{ name: "Sky", school: true, timetable: { entity: "sensor.sky_tt", attribute: "timetable" }, lunch: { entity: "sensor.sky_lunch", attribute: "menu" } }], false);
  const withLunch = function (st) { return { events: [], school: { states: Object.assign({ "sensor.sky_lunch": { state: "ok", attributes: { menu: { "2026-10-27": { status: st } } } } }, sl) } }; };
  eq([m.schoolDay({ events: [], school: { states: sl } }, src, "Sky", new Date(2026, 9, 27, 12)), m.schoolDay(withLunch("served"), lsrc, "Sky", new Date(2026, 9, 27, 12)),
    m.schoolDay(withLunch("closed"), lsrc, "Sky", new Date(2026, 9, 27, 12))], [null, true, false],
    "schoolDay: a timetable day with no lessons is no evidence of school; the lunch menu then decides");
  const first = m.schoolParse(snap, src, "timetable", "Sky", new Date(2026, 9, 26, 12), new Date(2026, 9, 26, 12));
  eq([first.status, first.lessons.map(function (l) { return l.subject; }), m.schoolParse({ events: [] }, src, "timetable", "Sky", new Date(2026, 9, 26, 12)).status],
    ["ok", ["Maths"], "loading"], "schoolParse: the day's lessons once the sensors are read, loading before");
  ok(m.schoolParse(snap, src, "timetable", "Sky", new Date(2026, 9, 26, 9), new Date()) === first, "schoolParse: a child's day is parsed once per snapshot");
}

// ── The popup cards (popup.js), from a snapshot alone ─────────────────────────────
{
  const at = new Date(2026, 9, 26, 12, 0), cfg = m.normalize({ people: [{ name: "Alex", calendar: "calendar.alex" }, { name: "Sky", role: "kid", school: true, calendar: "calendar.sky" },
    { name: "Pat" }, { name: "House", calendar: "calendar.house" }], sensors: { extra: "sensor.family_extra" } });
  const who = function (n) { return cfg.people.filter(function (p) { return p.name === n; })[0]; };
  const card = function (name, data, more) {
    return m.personCard(Object.assign({ data: data, now: at, config: cfg, src: {}, demo: false, person: who(name), letter: null, letters: { clearErr: null, bad: [] }, due: null }, more || {})); };
  const loaded = { events: [], gotAt: at, weekAt: at, error: null, calFailed: [], extra: { items: [] }, othersAt: at };
  const one = card("Alex", Object.assign({}, loaded, { calFailed: [{ who: "Alex", id: "calendar.alex" }] }));
  eq(one.sum, "Calendar unavailable", "personCard: their calendar failed, so the summary is not Free today");
  ok(one.html.indexOf("Calendar unavailable, so this card can't say what's on.") >= 0 && one.html.indexOf("Calendar unavailable: calendar.alex. This week may be missing events.") >= 0,
    "personCard: Today says the calendar is unavailable, and the foot names which one");
  eq(card("House", Object.assign({}, loaded, { calFailed: [{ who: "Alex", id: "calendar.alex" }] })).sum, "Free today", "personCard: someone else's calendar down leaves the House free");
  const down = card("Alex", Object.assign({}, loaded, { error: "no calendar answered (calendar.alex)" }));
  eq(down.sum, "Calendar unavailable", "personCard: a failed load is not a free day");
  ok(/Can't load the week \(no calendar answered \(calendar\.alex\)\), so this is the last week that loaded\./.test(down.html), "personCard: the foot names the failed load, and that the week showing is the last one");
  const loading = card("Alex", { events: [], gotAt: null, weekAt: null, error: null });
  eq(loading.sum, "Loading the week", "personCard: before the first load the summary says the week is loading");
  ok(loading.html.indexOf("Still loading the week, so this card can't say what's on yet.") >= 0 && loading.html.indexOf("Nothing on today") < 0, "personCard: and Today is not a free day");
  eq([card("Pat", loaded).sum, card("Alex", loaded).sum], ["No calendar", "Free today"], "personCard: no calendar of their own is not a free day; an empty calendar is");
  // A v1.0.0 week (sensor.family_week) that stopped updating: older than the stale limit, an empty day is not a free one.
  const legacy = m.normalize({ people: [{ name: "Alex" }, { name: "House" }], sensors: { week: "sensor.family_week" } });
  const aged = function (mins) { return m.personCard({ data: Object.assign({}, loaded, { weekAt: new Date(at - mins * 60000) }), now: at, config: legacy, src: {}, demo: false,
    person: legacy.people[0], letter: null, letters: { clearErr: null, bad: [] }, due: null }); };
  const old = aged(41);
  eq([old.sum, aged(39).sum], ["Last checked today 11:19", "Free today"], "personCard: a week past the stale limit says when it was checked instead of Free today");
  ok(old.html.indexOf("Calendars last checked today 11:19, so this card can't say what's on.") >= 0 && old.html.indexOf("Nothing on today") < 0, "personCard: and Today says so too");
  const title = card("Alex", Object.assign({}, loaded, { events: [{ who: "Alex", what: "Dentist <b>x</b> & \"co\"", day: "2026-10-26", at: "15:00", all_day: false, start: "2026-10-26T15:00:00" },
    { who: "Alex", what: "<i>Trip</i>", day: "2026-10-28", at: "", all_day: true, start: "2026-10-28" }] }),
    { letter: { from: "<i>Mum</i>", text: "Tea <now>", at: new Date(2026, 9, 26, 11, 58) } });
  ok(title.html.indexOf("Dentist &lt;b&gt;x&lt;/b&gt; &amp; &quot;co&quot;") >= 0 && title.html.indexOf("&lt;i&gt;Trip&lt;/i&gt;") >= 0 && !/<b>x<\/b>|<i>/.test(title.html),
    "personCard: a title's markup comes out escaped, today and later in the week");
  ok(/^<div class="post">.*Letter from <b>&lt;i&gt;Mum&lt;\/i&gt;<\/b> <span class="pt">11:58<\/span>.*Tea &lt;now&gt;/.test(title.html), "personCard: the letter comes first, its sender and words escaped");
  eq(title.sum, "1 thing today", "personCard: today's events count in the summary");
  eq(m.postCleared({ from: "<i>Mum</i>" }) + m.postCleared({ from: "" }), '<div class="post done">Letter from &lt;i&gt;Mum&lt;/i&gt; cleared.</div><div class="post done">Letter cleared.</div>',
    "postCleared: the line a read letter leaves, its sender escaped");
  const bad = Object.assign({}, loaded, { extra: { items: [{ who: "Sky", date: "2026-10-27", kind: "homework", what: "Maths <sheet>" }] }, extraBad: ["schools is not a list"] });
  ok(card("Sky", bad).html.indexOf("School info unreadable (schools is not a list).") >= 0 && card("Sky", bad, { demo: true }).html.indexOf("School info") < 0,
    "personCard: school info in the wrong shape is named in the foot, and the demo's never is");
  // The household is the last person, whatever it is called: its flags, every source that could
  // not be checked and its own Today line follow it to "Home".
  const homeCfg = m.normalize({ people: [{ name: "Sam", calendar: "calendar.sam" }, { name: "Home", calendar: "calendar.family" }], sensors: { extra: "sensor.family_extra" } });
  const homeData = Object.assign({}, loaded, { extra: { items: [], flags: ["Half term starts in three weeks"], sources: { ok: [], unavailable: ["parent-mail"] } } });
  const homeCard = function (i) { return m.personCard({ data: homeData, now: at, config: homeCfg, src: {}, demo: false, person: homeCfg.people[i], letter: null, letters: { clearErr: null, bad: [] }, due: null }).html; };
  const hc = homeCard(1), sc = homeCard(0);
  ok(/Heads up<\/span>Half term starts in three weeks/.test(hc) && /Couldn't check: parent-mail\./.test(hc) && /Nothing for the house today\./.test(hc),
    "personCard: a household called Home has the flags, the sources that could not be checked and the house's Today");
  ok(!/Half term starts/.test(sc) && !/parent-mail/.test(sc), "personCard: and the person before it has neither");
  // Lunch on a Friday: the next school day skips Monday's INSET to Tuesday's menu.
  const lunchSrc = { Sky: { lunch: { entity: "sensor.sky_lunch", attribute: "menu" } } }, fri = new Date(2026, 9, 30, 12);
  const lunchData = Object.assign({}, loaded, { school: { states: { "sensor.sky_lunch": { state: "served", attributes: { menu: {
    "2026-10-30": { status: "served", options: ["Friday pie"] }, "2026-11-02": { status: "closed", note: "INSET" }, "2026-11-03": { status: "served", options: ["Tuesday pasta"] } } } } } } });
  const lunchRows = [...m.personCard({ data: lunchData, now: fri, config: cfg, src: lunchSrc, demo: false, person: who("Sky"), letter: null, letters: { clearErr: null, bad: [] }, due: null })
    .html.split("<h2>Lunch</h2>")[1].matchAll(/<div class="when">([^<]*)<\/div><div class="what">(?:<[^>]*>)*([^<]*)/g)].map(function (x) { return x[1] + " " + x[2]; });
  eq(lunchRows, ["Today Friday pie", "Tue 3 Tuesday pasta"], "personCard: on a Friday the next lunch skips a closed Monday to Tuesday's menu");
  const sch = function (data, day, more) { return m.schoolCard(Object.assign({ data: data, now: day, config: cfg, src: {}, demo: false }, more || {})); };
  const mon = sch(bad, at);
  ok(mon.html.indexOf("Tomorrow</div><div class=\"what\"><span class=\"chip\">Sky</span>Homework: Maths &lt;sheet&gt;") >= 0, "schoolCard: a school item is coming up, escaped, under the child's name");
  ok(mon.html.indexOf("Sky: ") < 0 && mon.html.indexOf("School info unreadable (schools is not a list).") >= 0, "schoolCard: the foot names the unreadable school info");
  eq([mon.sum, sch(bad, new Date(2026, 9, 31, 12)).sum], ["Can't tell who has school today", "Weekend"], "schoolCard: a weekday nobody can be placed on is not a day off, and Saturday is the weekend");
}
{
  const at = new Date(2026, 9, 26, 12, 0), job = { status: "running", progress: 45.4, remain: 75, name: "Benchy <v2>", layer: 10, layers: 100, at: new Date(2026, 9, 26, 11, 58), err: null };
  const run = m.shopCard({ printer: job, state: "running", now: at });
  ok(run.sum === "Printing, 45%" && run.html.indexOf("Benchy &lt;v2&gt;") >= 0 && run.html.indexOf("1h 15m") >= 0 && run.html.indexOf("13:15") >= 0 && run.html.indexOf("10 of 100") >= 0,
    "shopCard: a print running says how far, the job escaped, the time left and when it lands");
  ok(m.shopCard({ printer: Object.assign({}, job, { status: "pause" }), state: "pause", now: at }).html.indexOf("13:15 once it resumes") >= 0, "shopCard: a paused print is done once it resumes");
  const gone = m.shopCard({ printer: Object.assign({}, job, { err: "sensor.a1_print_status not found", at: null }), state: "empty", now: at });
  ok(gone.sum === "Printer not reachable" && gone.html.indexOf("Can't reach the printer sensors (sensor.a1_print_status not found).") >= 0,
    "shopCard: a printer that stopped answering says so, not its last status");
  ok(m.shopCard({ printer: Object.assign({}, job, { at: null }), state: "empty", now: at }).html.indexOf("No fresh reading from the printer.") >= 0, "shopCard: a reading gone stale says so in the foot");
}

// First install: the demo cast, picking up whatever calendars exist.
const one = m.stubConfig({ states: { "calendar.home": {}, "weather.forecast_home": {}, "sun.sun": {} } });
eq([one.demo, one.people.length, one.people[5].calendar, one.sensors], [true, 6, "calendar.home", { weather: "weather.forecast_home", week: null }], "one calendar goes to the household");
const many = m.stubConfig({ states: { "calendar.a": {}, "calendar.b": {}, "calendar.c": {}, "calendar.d": {}, "calendar.e": {}, "calendar.family": {}, "calendar.f": {}, "calendar.g": {} } });
eq(many.people.map(function (p) { return p.calendar || null; }), [null, null, null, null, null, "calendar.family"], "of several calendars only the shared one is handed out, to the household");
eq(m.normalize(Object.assign({}, many, { demo: false })).calendarMode, true, "the stub with demo off reads the calendars");
const none = m.stubConfig(null);
eq([none.demo, none.people.length, none.sensors, none.people.some(function (p) { return p.calendar; })], [true, 6, { week: null }, false], "no hass still gives the demo cast");

// ── Birthdays, the first-run stub and the editor ─────────────────────────────────
// A real cast's birthdays are its own. dates without birthdays used to merge the demo
// cast's in, and the sky counted down to Kid 1 and Parent 1 in a two-person house.
const realCast = [{ name: "Sam", calendar: "calendar.sam" }, { name: "Home" }];
eq(m.normalize({ people: realCast, dates: { fixed: [] } }).dates, { birthdays: {}, fixed: [] }, "dates without birthdays brings none of the demo cast's to a cast with calendars");
const ownBd = m.normalize({ people: realCast, dates: { birthdays: { Sam: "02-29" } } }).dates;
eq([ownBd.birthdays, ownBd.fixed.length], [{ Sam: "02-29" }, 4], "a cast's own birthdays, and the fixed days still default");
eq(m.normalize({ people: realCast, dates: { birthdays: null } }).dates.birthdays, {}, "an empty birthdays: in YAML is no birthdays");
eq([m.normalize({}).dates.birthdays["Kid 1"], m.normalize({ sensors: { week: "sensor.family_week" }, people: [{ name: "Kid 1" }], dates: { fixed: [] } }).dates.birthdays["Parent 1"]],
  ["01-22", "03-14"], "a v1.0.0 config keeps the demo birthdays, as it always merged them");
throws(function () { m.normalize({ people: realCast, dates: { birthdays: { Sam: "1985-03-14" } } }); }, /Sam's birthday must be a month and day as MM-DD, like "03-14", got "1985-03-14"/, "a birthday with a year names the person and the value");
throws(function () { m.normalize({ people: realCast, dates: { birthdays: { Sam: "02-30" } } }); }, /Sam's birthday .*"02-30"/, "a day the month does not have");
["13-01", "00-10", "3-14", "03-14 "].forEach(function (v) { throws(function () { m.normalize({ people: realCast, dates: { birthdays: { Sam: v } } }); }, /Sam's birthday/, "birthday " + JSON.stringify(v)); });
throws(function () { m.normalize({ people: realCast, dates: { birthdays: { Sam: 314 } } }); }, /Sam's birthday .*got 314/, "a birthday that is a number");
throws(function () { m.normalize({ people: realCast, dates: { birthdays: ["03-14"] } }); }, /dates.birthdays must be a mapping/, "birthdays as a list");
throws(function () { m.normalize({ sensors: { week: "sensor.family_week" }, dates: { birthdays: { "Kid 1": "22-01" } } }); }, /Kid 1's birthday/, "a v1.0.0 config's birthdays are checked too");

// First run: only a calendar named for the whole house is handed out. A work or partner's
// calendar the setup login can see stays off the wall until someone picks it.
const priv = m.stubConfig({ states: { "calendar.sam_work": {}, "calendar.partner": {}, "calendar.family": {}, "calendar.holidays_uk": {} } });
eq(priv.people.map(function (p) { return p.calendar || null; }), [null, null, null, null, null, ["calendar.family", "calendar.holidays_uk"]], "personal calendars are not handed to the demo cast");
const solo = m.stubConfig({ states: { "calendar.sam_work": {}, "weather.home": {} } });
eq([solo.people.some(function (p) { return p.calendar; }), solo.sensors], [false, { weather: "weather.home", week: null }], "a lone personal calendar goes to nobody");
throws(function () { m.normalize(Object.assign({}, solo, { demo: false })); }, /give at least one person a calendar/, "and demo off then asks for a calendar instead of reading sensor.family_week");

// The editor, on its plain-input fallback (no ha-form here), with just enough DOM to build.
function fakeEl(tag) {
  return { tag: tag, kids: [], style: {}, on: {}, q: {}, value: "", checked: false, textContent: "",
    appendChild: function (c) { this.kids.push(c); return c; }, setAttribute: function () {},
    addEventListener: function (t, f) { this.on[t] = f; }, querySelector: function (s) { return this.q[s] || (this.q[s] = fakeEl(s)); } };
}
const domWas = { create: document.createElement, text: document.createTextNode };
let Editor = null, sent = [];
document.createElement = fakeEl; document.createTextNode = function (t) { return { text: t }; };
globalThis.HTMLElement.prototype.attachShadow = function () { return (this.shadowRoot = fakeEl("shadow")); };
globalThis.HTMLElement.prototype.dispatchEvent = function (e) { sent.push(e.detail.config); return true; };
const defineWas = customElements.define;
customElements.define = function (name, cls) { if (name === "family-dashboard-card-editor") Editor = cls; };
await import(pathToFileURL(path.join(src, "editor.js")).href);
customElements.define = defineWas;
ok(typeof Editor === "function", "src/editor.js defines the editor element");
function editor(cfg) { const ed = new Editor(); ed.setConfig(cfg); sent = []; return ed; }
function field(ed, i, label) { const row = ed._forms.people[i].el.kids.filter(function (r) { return r.kids[0] && r.kids[0].textContent === label; })[0]; return row && row.kids[1]; }
function type(ed, i, label, v) { const el = field(ed, i, label); el.value = v; el.on.change(); return sent[sent.length - 1]; }
const BD = "Birthday (MM-DD)";
const edCfg = { people: [{ name: "Sam", calendar: "calendar.sam", adult: true }, { name: "Ann", adult: true }, { name: "Home", calendar: "calendar.family", adult: true, glasses: true }],
  dates: { birthdays: { Sam: "03-14", Ann: "06-02" }, fixed: [] }, anniversary: ["Sam", "Ann"] };
const ed = editor(edCfg);
eq([field(ed, 0, BD).value, field(ed, 1, BD).value], ["03-14", "06-02"], "editor: each person's birthday field shows dates.birthdays");
eq(type(ed, 1, BD, " 07-04 ").dates, { birthdays: { Sam: "03-14", Ann: "07-04" }, fixed: [] }, "editor: a typed birthday is written under the name, the other dates keys kept");
eq(type(ed, 1, BD, "").dates.birthdays, { Sam: "03-14" }, "editor: an emptied birthday field removes it");
// Two calendars for one person go out as a list, and come back into the field as they went in.
const two = type(ed, 0, "Calendar", "calendar.sam, calendar.sam_work");
eq(two.people[0].calendar, ["calendar.sam", "calendar.sam_work"], "editor: two calendars typed for one person are written as a list");
eq(field(editor(two), 0, "Calendar").value, "calendar.sam, calendar.sam_work", "editor: and the field shows both when the config comes back");
const ren = type(ed, 0, "Name", "Samira");
eq([ren.dates.birthdays, ren.anniversary], [{ Samira: "03-14" }, ["Samira", "Ann"]], "editor: a rename carries the birthday and the anniversary entry");
// Typed key by key, a new name can pass through someone else's: Tobias to Tommy via Tom.
const ty = editor({ people: [{ name: "Tom", calendar: "calendar.tom" }, { name: "Tobias" }, { name: "Home" }], dates: { birthdays: { Tom: "01-01", Tobias: "05-05" } }, anniversary: ["Tom", "Ann"] });
let last = null;
["T", "To", "Tom", "Tomm", "Tommy"].forEach(function (v) { last = type(ty, 1, "Name", v); });
eq([last.dates.birthdays, last.anniversary, field(ty, 0, BD).value, field(ty, 1, BD).value], [{ Tom: "01-01", Tommy: "05-05" }, ["Tom", "Ann"], "01-01", "05-05"],
  "editor: a name typed through another person's takes nothing of theirs and keeps its own");
// A v1.0.0 cast with no dates goes by the demo birthdays and anniversary, so those follow a rename too.
const v1r = type(editor({ sensors: { week: "sensor.family_week" } }), 0, "Name", "Pat"), v1b = (v1r.dates || {}).birthdays || {};
eq([v1b.Pat, "Parent 1" in v1b, v1b["Kid 1"], v1r.anniversary], ["03-14", false, "01-22", ["Pat", "Parent 2"]], "editor: renaming a v1.0.0 default person carries the default birthday and anniversary");
// The first-run demo's birthdays are nobody's. Renaming its cast before a calendar is picked saves
// none of them, nor its anniversary, and the demo counts down to nobody who is not in it.
const dr = editor(m.stubConfig({ states: { "calendar.sam_work": {}, "weather.home": {} } }));
eq(field(dr, 0, BD).value, "", "editor: the demo cast's birthday fields are empty, not the demo's dates");
const dr1 = type(dr, 0, "Name", "Sam");
eq([dr1.people[0].name, dr1.dates, dr1.anniversary], ["Sam", undefined, undefined], "editor: renaming the demo cast saves none of its birthdays or its anniversary");
eq([Object.keys(m.normalize(dr1).dates.birthdays), m.normalize(dr1).anniversary], [["Parent 2", "Kid 1", "Kid 2", "Kid 3"], ["Sam", "Parent 2"]], "the demo then counts down to the rest of its cast, and the anniversary follows the rename");
eq(type(dr, 0, BD, "05-04").dates, { birthdays: { Sam: "05-04" } }, "editor: a birthday typed into the demo is the only one saved");
type(dr, 0, "Calendar", "calendar.sam_work");
dr._forms.liveBtn.on.click();
const drLive = m.normalize(sent[sent.length - 1]);
eq([drLive.demo, drLive.dates.birthdays, drLive.anniversary], [false, { Sam: "05-04" }, ["Sam", "Parent 2"]], "and going live keeps that one and no other");
// The same with the Demo cast switch turned off first, whatever calendars Home Assistant had: none,
// a personal one, or a shared one that was handed to the household and then cleared.
[["no calendars", {}], ["a personal calendar", { "calendar.sam_work": {} }], ["a shared calendar", { "calendar.family": {} }]].forEach(function (c) {
  const stub = m.stubConfig({ states: c[1] });
  delete stub.demo;
  stub.people.forEach(function (p) { delete p.calendar; });
  const off = editor(stub);
  eq(field(off, 0, BD).value, "", "editor: demo off before a calendar is picked, " + c[0] + ": the birthday fields are empty");
  const cfg = type(off, 0, "Name", "Sam");
  eq([cfg.people[0].name, cfg.dates, cfg.anniversary], ["Sam", undefined, undefined], "editor: demo off before a calendar is picked, " + c[0] + ": a rename saves no demo birthday or anniversary");
});
eq(m.normalize({ demo: true }).dates.birthdays, m.normalize({}).dates.birthdays, "the untouched demo still counts down to its whole cast");
const drWeek = type(editor({ demo: true, sensors: { week: "sensor.family_week" } }), 0, "Name", "Pat");
eq(drWeek.dates.birthdays.Pat, "03-14", "editor: a v1.0.0 cast trying the demo keeps its default birthdays on a rename");
// The household's row asks nothing a household does not have, and an edit keeps YAML's flags.
const rowLabels = function (e, i) { return e._forms.people[i].el.kids.map(function (r) { return r.kids[0] && r.kids[0].textContent; }); };
eq(["Role", BD, "Accessories", "Goes to school"].map(function (l) { return [rowLabels(ed, 0).indexOf(l) >= 0, rowLabels(ed, 2).indexOf(l) >= 0]; }),
  [[true, false], [true, false], [true, false], [true, false]], "editor: the household's row has no role, birthday, accessories or school");
const house = type(ed, 2, "Name", "Our house").people[2];
eq([house.name, house.adult, house.glasses], ["Our house", true, true], "editor: editing the household keeps its YAML role and accessories");
// A person with no look in YAML is drawn as the card's own pick; an edit keeps that, not a crow.
const noLook = { people: [{ name: "Ann", calendar: "calendar.ann" }, { name: "Bo" }, { name: "Home", calendar: "calendar.family" }] };
const nl = type(editor(noLook), 2, "Name", "Our home").people[2];
eq(nl.look == null ? m.normalize(noLook).people[2].look : nl.look, m.normalize(noLook).people[2].look, "editor: an edit keeps a look-less person's drawn animal");
// Quick setup banner, config error banner, Match creatures to scene, and collapsible optional sections.
const qsEmpty = editor({ demo: true, people: [{ name: "Sam" }, { name: "Home" }], sensors: { weather: "weather.home", week: null } });
eq([qsEmpty._forms.setup.style.display, qsEmpty._forms.liveBtn.disabled, qsEmpty._forms.err.style.display], ["block", true, "none"],
  "editor: quick setup banner shows in demo mode with Switch to live calendars disabled when no calendar is picked");
const qsReady = editor({ demo: true, people: [{ name: "Sam", calendar: "calendar.sam" }, { name: "Home" }], sensors: { weather: "weather.home" } });
eq([qsReady._forms.setup.style.display, qsReady._forms.liveBtn.disabled, qsReady._forms.secSensors.open, qsReady._forms.badges.sensors.textContent],
  ["block", false, false, "Weather set"], "editor: quick setup enables Switch to live calendars once a calendar is picked, and sensors starts collapsed with Weather set");
qsReady._forms.liveBtn.on.click();
const liveCfg = sent[sent.length - 1];
eq([liveCfg.demo, qsReady._forms.setup.style.display], [undefined, "none"], "editor: clicking Switch to live calendars turns demo off and hides the quick setup banner");
const badEd = editor({ people: [{ name: "Sam", calendar: "calendar.sam" }, { name: "Home" }], dates: { birthdays: { Sam: "1990-03-14" } } });
ok(badEd._forms.err.style.display === "block" && /Sam's birthday/.test(badEd._forms.err.textContent), "editor: an invalid config shows the validation error banner");
const stEd = editor({ scene: "station", people: [{ name: "Sam", calendar: "calendar.sam", look: "crow" }, { name: "Jo", look: "otter" }, { name: "Home", calendar: "calendar.family", look: "snail" }] });
stEd._forms.matchBtn.on.click();
const stMatched = sent[sent.length - 1];
eq([stMatched.people.map(function (p) { return p.look; }), stMatched.people[0].name, stMatched.people[0].calendar],
  [["alien_tetra", "alien_rock", "alien_dome"], "Sam", "calendar.sam"], "editor: Match creatures to scene assigns station aliens (Domo on household) and keeps names and calendars");
const exEd = editor({ people: [{ name: "Sam", calendar: "calendar.sam" }, { name: "Home" }], announcement: "input_text.family_announcement", status_tiles: [{ entity: "light.porch", icon: "bulb" }] });
eq([exEd._forms.secExtras.open, exEd._forms.badges.extras.textContent, exEd._forms.secTiles.open, exEd._forms.badges.tiles.textContent],
  [true, "Announcement", true, "1 of 4"], "editor: configured optional sections open automatically with their counts");
document.createElement = domWas.create; document.createTextNode = domWas.text;
delete globalThis.HTMLElement.prototype.attachShadow; delete globalThis.HTMLElement.prototype.dispatchEvent;

// ── School data per child (v1.2.0) ──────────────────────────────────────────────
// Config: people[].timetable / .lunch / .choice, and v1.1.0's sensors + schoolWho mapped on.
const sc = m.normalize({ people: [
  { name: "Ash", school: true, calendar: "calendar.ash", timetable: "sensor.ash_timetable", lunch: { entity: "sensor.ash_school", attribute: "lunch" }, choice: "packed" },
  { name: "Bea", school: true, timetable: { entity: "sensor.bea_tt" }, choice: { fri: "packed", Monday: "school" } },
  { name: "Cy", school: true, lunch: "sensor.cy_lunch", choice: "input_select.cy_lunch" },
  { name: "Home" }] });
eq(sc.people[0].timetable, { entity: "sensor.ash_timetable", attribute: "timetable" }, "a timetable entity id gets the default attribute");
eq(sc.people[0].lunch, { entity: "sensor.ash_school", attribute: "lunch" }, "a lunch source keeps its own attribute");
eq(sc.people[1].timetable, { entity: "sensor.bea_tt", attribute: "timetable" }, "{ entity } alone gets the default attribute");
eq(sc.people[2].lunch, { entity: "sensor.cy_lunch", attribute: "menu" }, "lunch defaults to the menu attribute");
eq([sc.people[0].choice, sc.people[1].choice, sc.people[2].choice], [{ value: "packed" }, { days: { fri: "packed", mon: "school" } }, { entity: "input_select.cy_lunch" }], "choice is a word, a weekday map or an entity");
eq([sc.people[3].timetable, sc.people[3].lunch, sc.people[3].choice], [null, null, null], "no school sources is null, not undefined");
eq(sc.schoolOrphans, [], "a calendar config with no legacy school sensors has nothing orphaned");
throws(function () { m.normalize({ people: [{ name: "A", timetable: "calendar.a", calendar: "calendar.a" }] }); }, /timetable must be a sensor entity id/, "a timetable that is not a sensor");
throws(function () { m.normalize({ people: [{ name: "A", lunch: { entity: "input_text.a" }, calendar: "calendar.a" }] }); }, /lunch must be a sensor entity id/, "a lunch source that is not a sensor");
throws(function () { m.normalize({ people: [{ name: "A", lunch: ["sensor.a"], calendar: "calendar.a" }] }); }, /lunch must be a sensor entity id/, "a lunch source as a list");
throws(function () { m.normalize({ people: [{ name: "A", timetable: { entity: "sensor.a", attribute: "" }, calendar: "calendar.a" }] }); }, /attribute must be an attribute name/, "an empty attribute name");
throws(function () { m.normalize({ people: [{ name: "A", choice: { someday: "packed" }, calendar: "calendar.a" }] }); }, /choice days must be weekdays/, "a choice map with a key that is not a day");
throws(function () { m.normalize({ people: [{ name: "A", choice: 3, calendar: "calendar.a" }] }); }, /choice must be a word/, "a choice that is a number");

// v1.0.0 defaults: the default cast's Kid 2 owns sensor.family_timetable, Kid 3 sensor.family_lunch.
const d0 = m.normalize({});
eq([d0.people[3].timetable, d0.people[4].lunch], [{ entity: "sensor.family_timetable", attribute: "timetable", legacy: true }, { entity: "sensor.family_lunch", attribute: "menu", legacy: true }], "v1.0.0 school sensors land on their schoolWho owners");
eq([d0.people[2].timetable, d0.people[3].lunch, d0.schoolOrphans], [null, null, []], "and on nobody else");
// v1.1.0 calendar config naming the sensors and their owner.
const leg = m.normalize({ people: [{ name: "Sky", school: true, calendar: "calendar.sky" }, { name: "Rue", school: true, timetable: "sensor.rue_own" }, { name: "Home" }],
  sensors: { timetable: "sensor.old_tt", lunch: "sensor.old_lunch" }, schoolWho: { timetable: "Rue", lunch: "Sky" } });
eq(leg.people[1].timetable, { entity: "sensor.rue_own", attribute: "timetable" }, "a person's own timetable wins over the v1.1.0 one");
eq(leg.people[0].lunch, { entity: "sensor.old_lunch", attribute: "menu", legacy: true }, "v1.1.0 sensors.lunch is copied onto schoolWho.lunch");
// An owner who is not in the cast warns once and is listed for the School card.
const warns = [], warn0 = console.warn;
console.warn = function (msg) { warns.push(String(msg)); };
const orph = m.normalize({ people: [{ name: "Sky", school: true, calendar: "calendar.sky" }, { name: "Home" }], sensors: { timetable: "sensor.lost_tt" }, schoolWho: { timetable: "Nobody" } });
m.normalize({ people: [{ name: "Sky", school: true, calendar: "calendar.sky" }, { name: "Home" }], sensors: { timetable: "sensor.lost_tt" }, schoolWho: { timetable: "Nobody" } });
const quiet = m.normalize({ people: [{ name: "Sky", calendar: "calendar.sky" }, { name: "Home" }] });
console.warn = warn0;
eq(warns.length, 1, "a schoolWho owner missing from people warns, once");
ok(/sensors\.timetable \(sensor\.lost_tt\).*"Nobody"/.test(warns[0] || ""), "the warning names the sensor and the missing owner");
eq(orph.schoolOrphans, [{ key: "timetable", entity: "sensor.lost_tt", who: "Nobody" }], "the orphaned sensor is listed for the School card");
eq([orph.people[0].timetable, quiet.schoolOrphans], [null, []], "an orphan is not handed to someone else, and a default is not an orphan");

// parseTimetable: a two-week rotation counted from the anchor, week_of overrides, closures.
const TT = { weeks: ["A", "B"], anchor: "2026-09-07", week_of: { "2026-11-02": "B", "2026-12-21": null },
  periods: [{ p: 1, start: "08:50", end: "09:50" }, { p: 2, start: "09:50", end: "10:50" }, { p: 3, start: "11:10", end: "12:10" }],
  days: { A: { mon: [{ p: 1, subject: "Maths", room: "M1" }, { p: 2, subject: "Art" }] },
    B: { mon: [{ p: 1, subject: "French", room: "L2" }], tue: ["History|H2", "Science|\u2014"], Wednesday: [{ p: 3, subject: "PE", start: "11:00" }] } },
  closed: ["2026-10-28", { date: "2026-12-18", note: "INSET" }] };
const tst = { state: "ok", attributes: { timetable: TT } };
const pt = function (d, st) { return m.parseTimetable(st === undefined ? tst : st, d); };
eq([pt("2026-10-19").status, pt("2026-10-19").week], ["ok", "A"], "six weeks after the anchor is week A");
eq(pt("2026-10-19").lessons, [{ p: 1, start: "08:50", end: "09:50", subject: "Maths", room: "M1" }, { p: 2, start: "09:50", end: "10:50", subject: "Art", room: "" }], "lessons get their period times");
eq([pt("2026-10-26").week, pt("2026-10-26").lessons.map(function (l) { return l.subject; })], ["B", ["French"]], "seven weeks after the anchor is week B");
eq(pt(new Date(2026, 9, 27, 8, 0)).lessons, [{ p: 1, start: "08:50", end: "09:50", subject: "History", room: "H2" }, { p: 2, start: "09:50", end: "10:50", subject: "Science", room: "" }], "a Date works, and \"Subject|Room\" strings parse inside days");
eq(pt("2026-09-01").week, "B", "weeks before the anchor count backwards");
eq(pt("2026-11-02").week, "B", "week_of overrides the count");
eq(pt("2026-11-09").week, "A", "and the count restarts from the override");
eq([pt("2026-12-22").status, pt("2026-12-22").note], ["closed", "not a timetable week"], "week_of null is a week off the timetable");
eq(pt("2026-10-24").status, "weekend", "Saturday is the weekend");
eq(pt("2026-10-25").status, "weekend", "so is Sunday");
eq([pt("2026-10-28").status, pt("2026-10-28").note, pt("2026-10-28").lessons], ["closed", "", []], "a closed date has no lessons");
eq([pt("2026-12-18").status, pt("2026-12-18").note], ["closed", "INSET"], "a closed date can say why");
const g = pt("2026-10-26").grid;
eq([g.monday, g.week, g.rows.map(function (r) { return r.p; }), g.days.map(function (d) { return d.closed; })], ["2026-10-26", "B", [1, 2, 3], [false, false, true, false, false]], "the week grid has every period and marks the closed day");
eq([g.rows[0].cells.map(function (c) { return c && c.subject; }), g.rows[2].cells[2]], [["French", "History", null, null, null], null], "grid cells line up by period and day, and a closed day is empty");
eq(pt("2026-10-21").lessons, [], "a day missing from the week is a day with no lessons, not an error");
const sevenP = { weeks: ["A"], days: { A: { mon: [1, 2, 3, 4, 5, 6, 7].map(function (n) { return { p: n, subject: "S" + n }; }) } } };
eq(pt("2026-10-26", { state: "x", attributes: { timetable: sevenP } }).lessons.length, 7, "any number of periods");
eq([pt("2026-10-26", { state: "x", attributes: { timetable: sevenP } }).week, pt("2026-10-26", { state: "x", attributes: { timetable: sevenP } }).grid.rows.length], ["A", 7], "a one-week rotation needs no anchor");
const noAnchor = { weeks: ["A", "B"], days: TT.days };
eq(pt("2026-10-26", { state: "x", attributes: { timetable: noAnchor } }).status, "no_week", "two weeks with nothing to count from cannot say");
eq(m.parseTimetable({ state: "x", attributes: { tt: JSON.stringify(TT) } }, "2026-10-26", null, "tt").week, "B", "a JSON string in another attribute parses");
// lessonsOver: the card moves to the next school day at the last lesson's end, else at 15:30
const at = function (h, mi) { return new Date(2026, 9, 19, h, mi); };
const monA = pt("2026-10-19"), wedB = pt("2026-11-04");
eq(m.lessonsEnd(monA), 10 * 60 + 50, "a day ends when its last period does");
eq([m.lessonsOver(monA, at(10, 49)), m.lessonsOver(monA, at(10, 50)), m.lessonsOver(monA, at(15, 0))], [false, true, true], "lessons are over from the minute the last one ends");
eq([wedB.lessons.map(function (l) { return l.start + "-" + l.end; }), m.lessonsEnd(wedB)], [["11:00-12:10"], 12 * 60 + 10], "a lesson's own start keeps its period's end");
const late = { state: "x", attributes: { timetable: { weeks: ["A"], periods: [{ p: 1, start: "13:00", end: "14:00" }], days: { A: { mon: [{ p: 1, subject: "Art" }, { p: 2, subject: "Club", start: "15:30", end: "16:45" }] } } } } };
eq(m.lessonsEnd(pt("2026-10-26", late)), 16 * 60 + 45, "a lesson's own end time past the periods counts");
eq([m.lessonsOver(pt("2026-10-26", late), at(16, 0)), m.lessonsOver(pt("2026-10-26", late), at(16, 45))], [false, true], "a late club day stays on today until it ends");
eq([m.lessonsEnd(fl0()), m.lessonsOver(fl0(), at(15, 29)), m.lessonsOver(fl0(), at(15, 30))], [null, false, true], "no end times falls back to 15:30");
eq(m.lessonsOver(fl0(), at(15, 0), 15 * 60), true, "the fallback can be moved");
eq([m.lessonsEnd(null), m.lessonsEnd(pt("2026-10-24"))], [null, null], "no day, or a day with no lessons, has no end");
function fl0() { return m.parseTimetable({ state: "Week 1", attributes: { open_today: true, lessons_today: ["Maths|M1", "English|E2"] } }, "2026-10-26", "2026-10-26"); }
// unavailable says why, and never reads as a day with no lessons
eq([pt("2026-10-26", null).status, pt("2026-10-26", null).reason], ["unavailable", "not found"], "a missing entity is unavailable");
eq(pt("2026-10-26", { state: "unavailable", attributes: {} }).reason, "is unavailable", "an unavailable entity says so");
eq(pt("2026-10-26", { state: "3", attributes: { other: 1 } }).reason, "has no timetable attribute", "an entity without the attribute says so");
eq(pt("2026-10-26", { state: "3", attributes: { timetable: { weeks: ["A"] } } }).status, "unavailable", "a timetable with no days is unavailable");
// v1.1.0's flat sensor: the week as the state, today and tomorrow as "Subject|Room" lists
const flat = { state: "Week 1", attributes: { open_today: true, day_today: "Monday", lessons_today: ["Maths|M1", "English|E2"], open_tomorrow: false, week_tomorrow: "Week 1",
  grid: { "Week 1": { Monday: ["Maths|M1", "English|E2"], Wednesday: ["Art|A1"] } } } };
const fl = m.parseTimetable(flat, "2026-10-26", "2026-10-26");
eq([fl.status, fl.week, fl.lessons], ["ok", "Week 1", [{ p: 1, start: "", end: "", subject: "Maths", room: "M1" }, { p: 2, start: "", end: "", subject: "English", room: "E2" }]], "v1.1.0 lessons_today parses");
eq(m.parseTimetable(flat, "2026-10-27", "2026-10-26").status, "closed", "v1.1.0 open_tomorrow false is a closed day");
eq(m.parseTimetable(flat, "2026-10-28", "2026-10-26").lessons.map(function (l) { return l.subject; }), ["Art"], "v1.1.0 grid days parse");
eq(m.parseTimetable({ state: "Week 2", attributes: { open_today: true, lessons_today: ["PE|Gym"] } }, "2026-10-26", "2026-10-26").lessons.map(function (l) { return l.room; }), ["Gym"], "v1.1.0 without a grid still has today");

// parseLunch: served with options and allergens, closed, no menu, past the end, weekend.
const LU = { "2026-10-26": { status: "served", options: [{ name: "Pasta bake", kind: "main", allergens: ["Gluten", "Milk", "Milk"] }, "Jacket potato", { kind: "veg" }],
    pudding: "Apple crumble", choice: "packed", note: "Theme day" },
  "2026-10-27": { status: "closed", note: "INSET" }, "2026-10-28": { status: "no_menu" }, "2026-10-29": { options: [{ name: "Curry", allergens: "Celery, Mustard" }] } };
const lst = { state: "served", attributes: { menu: LU, menu_ends: "2026-10-30" } };
const pl = function (d, st, t, a) { return m.parseLunch(st === undefined ? lst : st, d, t, a); };
const mon = pl("2026-10-26");
eq([mon.status, mon.options, mon.pudding, mon.choice, mon.note], ["served", [{ name: "Pasta bake", kind: "main", allergens: ["Gluten", "Milk"] }, { name: "Jacket potato", kind: "", allergens: [] }],
  { name: "Apple crumble", kind: "", allergens: [] }, "packed", "Theme day"], "a served day has its options, allergens, pudding, choice and note");
eq([pl("2026-10-27").status, pl("2026-10-27").note], ["closed", "INSET"], "a closed day says why");
eq(pl("2026-10-28").status, "no_menu", "no_menu stays no_menu");
eq([pl("2026-10-29").status, pl("2026-10-29").options[0].allergens], ["served", ["Celery", "Mustard"]], "options with no status are served, and allergens can be a string");
eq(pl("2026-10-30").status, "no_menu", "a school day missing from the menu is no_menu");
eq([pl("2026-11-02").status, pl("2026-11-02").menuEnds], ["ended", "2026-10-30"], "past menu_ends is ended");
eq(pl("2026-10-31").status, "weekend", "Saturday is the weekend");
eq(pl("2026-10-27", { state: "x", attributes: { lunch: { menu: LU, menu_ends: "2026-10-30" } } }, null, "lunch").note, "INSET", "menu and menu_ends inside one attribute");
eq([pl("2026-10-26", null).status, pl("2026-10-26", { state: "unknown", attributes: {} }).reason], ["unavailable", "is unknown"], "a missing or unknown lunch sensor is unavailable");
const fll = { state: "served", attributes: { status_today: "served", served_today: true, main_today: "Pasta bake", veg_today: "Veggie bake", pudding_today: "Crumble", status_tomorrow: "closed", menu_ends: "2026-12-18" } };
eq([pl("2026-10-26", fll, "2026-10-26").options.map(function (o) { return o.kind + ":" + o.name; }), pl("2026-10-26", fll, "2026-10-26").pudding.name], [["main:Pasta bake", "veg:Veggie bake"], "Crumble"], "v1.1.0 main_today parses");
eq([pl("2026-10-27", fll, "2026-10-26").status, pl("2026-10-28", fll, "2026-10-26").status, pl("2026-12-21", fll, "2026-10-26").status], ["closed", "no_menu", "ended"], "v1.1.0 tomorrow, other days and past the end");

// lunchChoice: a live entity, then the menu's day, then the config.
const fri = "2026-10-30", monday = "2026-10-26";
eq(m.lunchChoice({ value: "packed" }, monday, null, ""), { text: "Packed lunch", from: "config", err: "" }, "a fixed word");
eq([m.lunchChoice({ days: { fri: "packed" } }, fri, null, "").text, m.lunchChoice({ days: { fri: "packed" } }, monday, null, "")], ["Packed lunch", null], "a weekday map");
eq(m.lunchChoice({ entity: "input_select.k" }, monday, { state: "School dinner" }, "packed"), { text: "School dinner", from: "input_select.k", err: "" }, "a live entity wins");
eq(m.lunchChoice({ entity: "input_select.k" }, monday, { state: "unavailable" }, "school"), { text: "School dinner", from: "menu", err: "input_select.k is unavailable" }, "an unavailable entity falls back and says so");
eq(m.lunchChoice({ value: "packed" }, monday, null, "Jacket potato").text, "Jacket potato", "the menu's day choice beats the config");
eq(m.lunchChoice(null, monday, null, ""), null, "nothing says, nothing shown");

// readExtra: sensors.extra's attributes, checked. The documented example reads clean; a part in
// the wrong shape is left out and named, and the rest is kept.
const exJson = JSON.parse(fs.readFileSync(new URL("../homeassistant/www/family-extra.example.json", import.meta.url), "utf8"));
const exOk = m.readExtra(exJson);
eq([exOk.bad, exOk.data.items.length, exOk.data.schools.map(function (s) { return s.terms[0].to; }), exOk.data.sources.unavailable, exOk.data.needs_human],
  [[], 6, ["2026-10-23", "2026-10-23"], ["second-mailbox"], 1], "the documented sensors.extra reads clean, other keys kept");
const exBad = m.readExtra({ checked_at: "yesterday", sources: { unavailable: "mailbox" }, items: [{ who: "Sky", date: "2026-10-27", what: "PE kit" }, "Swimming", { who: "Sky", date: "soon", what: "x" }],
  kit: { who: "Sky" }, flags: ["Heads up", { text: "x" }], schools: [{ who: "Sky", terms: "Term 1", days: [{ date: "2026-11-02", what: "INSET" }] }, { school: "No one" },
    { who: "Ash", terms: [{ label: "Term 1", from: "2026-09-01", to: "2026-10-23" }, { label: "Bad", to: 23 }] }] });
eq(exBad.bad, ["checked_at is not a time", "sources.unavailable is not a list", "2 entries in items", "kit is not a list", "1 entry in flags", "terms of Sky is not a list",
  "1 entry in terms of Ash", "1 entry in schools"], "each part in the wrong shape is named");
eq([exBad.data.checked_at, exBad.data.sources.unavailable, exBad.data.items, exBad.data.kit, exBad.data.flags, exBad.data.schools.map(function (s) { return [s.who, s.terms.length, s.days.length]; })],
  [undefined, [], [{ who: "Sky", date: "2026-10-27", kind: "", what: "PE kit" }], [], ["Heads up"], [["Sky", 0, 1], ["Ash", 1, 0]]], "and left out, with the rest kept");
eq([m.readExtra(null), m.readExtra("x").bad, m.readExtra({ schools: "Example" }).data.schools], [{ data: null, bad: [] }, ["the attributes are not a mapping"], []], "no attributes, a string, a string list");

// ── Announcement, due times, status tiles (v1.6.0) ─────────────────────────────────
// Config: absent means off, so a v1.5.1 config normalises to exactly what it did, plus three empty keys.
const off = m.normalize({ people: [{ name: "A", calendar: "calendar.a" }, { name: "H" }] });
eq([off.announcement, off.due, off.status_tiles], [null, null, []], "v1.5.1 configs: no announcement, no due row, no tiles");
eq([m.normalize({}).announcement, m.normalize({}).due, m.normalize({}).status_tiles], [null, null, []], "and so does a v1.0.0 config");
const xc = m.normalize({ demo: true, announcement: "input_text.notice", announcement_title: " Notice ", due: "sensor.due", status_tiles: ["sensor.t",
  { entity: "binary_sensor.back_door", label: "Back door" }, { entity: "light.porch" }, { entity: "sensor.fridge", icon: "flask", unit: "C", min: "2", max: 12, decimals: 1,
    thresholds: [{ from: 14, color: "#c9594a" }, { from: 0, color: [91, 127, 214] }], on_color: "#abc" }] });
eq(xc.announcement, { entity: "input_text.notice", title: "Notice" }, "announcement and its trimmed title");
eq(xc.due, { entity: "sensor.due", attribute: "items" }, "due defaults to the items attribute");
eq(m.normalize({ demo: true, due: { entity: "sensor.d", attribute: "list" } }).due, { entity: "sensor.d", attribute: "list" }, "due can name its attribute");
eq(xc.status_tiles.map(function (t) { return t.icon; }), ["thermometer", "door", "bulb", "flask"], "a tile's icon defaults by domain");
eq(xc.status_tiles[3].thresholds, [{ from: 0, color: "#5b7fd6" }, { from: 14, color: "#c9594a" }], "thresholds sort by from, and [r,g,b] becomes hex");
eq([xc.status_tiles[3].min, xc.status_tiles[3].max, xc.status_tiles[3].on_color, xc.status_tiles[3].off_color], [2, 12, "#aabbcc", null], "min, max and colours normalise");
eq(m.normalize({ demo: true, status_tiles: [{ entity: "sensor.x", thresholds: "0 #5B7FD6, 8:#3FA34D" }] }).status_tiles[0].thresholds, [{ from: 0, color: "#5B7FD6" }, { from: 8, color: "#3FA34D" }], "thresholds as the editor's one-line text");
throws(function () { m.normalize({ demo: true, announcement: "light.kitchen" }); }, /announcement must be an input_text/, "an announcement from a light");
throws(function () { m.normalize({ demo: true, announcement: "input_text.a", announcement_title: 3 }); }, /announcement_title must be text/, "a title that is a number");
throws(function () { m.normalize({ demo: true, due: "not an entity" }); }, /due must be an entity id/, "a due that is not an entity");
throws(function () { m.normalize({ demo: true, due: { entity: "sensor.d", attribute: "" } }); }, /due.attribute must be an attribute name/, "a due with an empty attribute");
throws(function () { m.normalize({ demo: true, status_tiles: "sensor.t" }); }, /status_tiles must be a list/, "tiles as one string");
throws(function () { m.normalize({ demo: true, status_tiles: ["sensor.a", "sensor.b", "sensor.c", "sensor.d", "sensor.e"] }); }, /at most 4 tiles, got 5/, "five tiles");
throws(function () { m.normalize({ demo: true, status_tiles: [{ label: "x" }] }); }, /status_tiles\[0\] needs an entity id/, "a tile with no entity");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", icon: "rocket" }] }); }, /icon must be one of flask, thermometer, bulb, door, plug/, "an unknown icon");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", thresholds: [{ from: "warm", color: "#fff" }] }] }); }, /from must be a number/, "a threshold with no number");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", thresholds: "8 red" }] }); }, /must read like/, "threshold text that does not parse");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", on_color: "teal" }] }); }, /on_color must be a hex colour/, "a colour name");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", min: 5, max: 5 }] }); }, /max must be more than min/, "max not above min");
throws(function () { m.normalize({ demo: true, status_tiles: [{ entity: "sensor.t", decimals: 1.5 }] }); }, /decimals must be 0, 1, 2 or 3/, "half a decimal");
eq(m.thresholdText([{ from: 0, color: "#5B7FD6" }, { from: 8.5, color: [63, 163, 77] }]), "0 #5B7FD6, 8.5 #3fa34d", "thresholds back to the editor's text");
eq(m.parseThresholdText(m.thresholdText([{ from: -2, color: "#123456" }])), [{ from: -2, color: "#123456" }], "and the text parses back");
eq(m.TILE_ICONS.length <= 5 && m.MAX_TILES, 4, "four tiles at most, five icons");

// parseAnnouncement: the pipe form expires, "Name:" names someone in the cast, unknown is empty, missing is unavailable.
const T0 = new Date(2026, 9, 26, 12, 0).getTime(), lc0 = new Date(T0 - 10 * 60000).toISOString();
const pa = function (st, at) { return m.parseAnnouncement(st, at == null ? T0 : at, ["Alex", "Sky", "Skye"]); };
eq(pa({ state: "30|Alex|Dinner's ready", last_changed: lc0 }), { status: "show", text: "Dinner's ready", from: "Alex", mins: 30, until: T0 + 20 * 60000, key: "30|Alex|Dinner's ready|" + lc0 }, "minutes|from|text from a script");
eq(pa({ state: "30|Alex|Dinner's ready", last_changed: lc0 }, T0 + 20 * 60000).status, "expired", "and it goes when its minutes are up");
eq([pa({ state: "sky: back by nine", last_changed: lc0 }).from, pa({ state: "sky: back by nine", last_changed: lc0 }).text], ["Sky", "back by nine"], "Name: text names a person, any case");
eq([pa({ state: "Note: bins tonight", last_changed: lc0 }).from, pa({ state: "Note: bins tonight", last_changed: lc0 }).text], ["", "Note: bins tonight"], "a colon after a word that is nobody stays in the text");
eq([pa({ state: "Bins tonight", last_changed: lc0 }).status, pa({ state: "Bins tonight", last_changed: lc0 }, T0 + 864e5).status], ["show", "show"], "plain text stays until it is emptied");
eq([pa({ state: "" }).status, pa({ state: "   " }).status, pa({ state: "unknown" }).status, pa({ state: "5|x|" }).status], ["empty", "empty", "empty", "empty"], "nothing to say is empty, not unavailable");
eq([pa(null).status, pa(null).reason, pa({ state: "unavailable" }).reason], ["unavailable", "not found", "is unavailable"], "missing or unavailable says so");
eq(pa({ state: "9999|x|hi", last_changed: lc0 }).mins, 1440, "a day at most");

// ── The town crier (v1.7.0) ─────────────────────────────────────────────────────────
// Config: on by default with an announcement, sound and clear off by default, nothing without one.
eq(off.crier, null, "no announcement, no crier: a v1.5.1 config grows nothing");
eq(xc.crier, { on: true, sound: false, clear: false, late: 1 }, "an announcement brings the crier, silent, never clearing, late after a minute");
const cr = function (o) { return m.normalize(Object.assign({ demo: true, announcement: "input_text.notice" }, o)).crier; };
eq([cr({ announcement_crier: false }).on, cr({ announcement_sound: true }).sound, cr({ announcement_clear: true }).clear, cr({ announcement_late: "5" }).late, cr({ announcement_late: 0 }).late],
  [false, true, true, 5, 0], "each switch and the late minutes");
eq(m.normalize({ demo: true, announcement: "text.notice", announcement_clear: true }).crier.clear, true, "a text entity can be cleared too");
eq(m.normalize({ demo: true, announcement_crier: true, announcement_clear: true }).crier, null, "crier keys without an announcement are ignored");
throws(function () { cr({ announcement_sound: "yes" }); }, /announcement_sound must be true or false/, "a sound switch that is a word");
throws(function () { cr({ announcement_late: -1 }); }, /announcement_late must be minutes from 0 to 1440/, "negative late minutes");
throws(function () { cr({ announcement_late: true }); }, /announcement_late must be minutes/, "late minutes that are a switch");
throws(function () { m.normalize({ demo: true, announcement: "sensor.notice", announcement_clear: true }); }, /announcement_clear can only empty an input_text or text entity/, "clearing a sensor");
// parseAnnounce: the message or nothing; at is last_changed.
const ann = function (s, lc, at) { return m.parseAnnounce({ state: s, last_changed: lc }, at == null ? T0 : at, ["Alex", "Sky"]); };
const p1 = ann("30|Alex|Dinner's ready", lc0);
eq([p1.text, p1.from, p1.mins, p1.at, p1.key], ["Dinner's ready", "Alex", 30, T0 - 10 * 60000, "30|Alex|Dinner's ready|" + lc0], "the pipe form, with when it changed");
eq([ann("", lc0), ann("unknown", lc0), ann("30|Alex|x", lc0, T0 + 3600e3), m.parseAnnounce(null, T0), m.parseAnnounce({ state: "unavailable" }, T0), m.parseAnnounce(undefined, T0)],
  [null, null, null, null, null, null], "empty, unknown, run out, missing, unavailable and no hass are no message");
eq(ann("Bins tonight", undefined).at, 0, "no last_changed reads as 0");
// annStep: start, late, same, old, end, and back from unavailable without a second walk.
const iso = function (ms) { return new Date(ms).toISOString(); };
const st = function (s, lcMs) { return { state: s, last_changed: iso(lcMs) }; };
let seen = {};
eq(m.annStep(seen, undefined, T0).act, "wait", "no hass yet: wait");
eq(seen.started, undefined, "and waiting does not use up the first reading");
let r = m.annStep(seen, st("Dinner's ready", T0 - 3 * 60000), T0, { late: 1 });
eq([r.act, r.first, r.late], ["start", true, true], "a message three minutes old at load: banner only (late)");
eq(m.annStep(seen, st("Dinner's ready", T0 - 3 * 60000), T0 + 1000, { late: 1 }).act, "same", "the same reading again is nothing new");
r = m.annStep(seen, st("Coats on", T0 + 5000), T0 + 6000, { late: 1 });
eq([r.act, r.first, r.late, r.a.text], ["start", false, false, "Coats on"], "a new message: the crier walks");
eq(m.annStep(seen, st("Dinner's ready", T0 - 3 * 60000), T0 + 7000, { late: 1 }).act, "old", "a slow reading from before it is old, not new");
eq(m.annStep(seen, st("Coats on", T0 + 5000), T0 + 8000, { late: 1 }).act, "same", "and the newest stays put");
eq(m.annStep(seen, { state: "unavailable", last_changed: iso(T0 + 9000) }, T0 + 9000).act, "end", "unavailable ends it");
eq(m.annStep(seen, st("Coats on", T0 + 60000), T0 + 61000, { late: 1 }).act, "same", "back from unavailable with the same words: no second walk");
eq(m.annStep(seen, st("", T0 + 62000), T0 + 62000).act, "end", "emptied: end");
r = m.annStep(seen, st("Coats on", T0 + 63000), T0 + 64000, { late: 1 });
eq([r.act, r.late], ["start", false], "the same words set again after an empty: a new announcement");
eq(m.annStep(seen, null, T0 + 65000).act, "end", "a missing entity ends it");
seen = {};
eq([m.annStep(seen, st("Hello", T0 - 20000), T0, { late: 1 }).late], [false], "a message 20 s old at load: the panel was woken for it, the crier walks");
seen = {};
eq(m.annStep(seen, { state: "Hello" }, T0, { late: 1 }).late, true, "no last_changed: cannot tell, so late");
seen = {};
eq(m.annStep(seen, st("Hello", T0 - 1000), T0, { late: 0 }).late, true, "announcement_late: 0 means anything already there is late");
eq(m.annStep({}, st("sky: back by nine", T0), T0, { names: ["Alex", "Sky"] }).a.from, "Sky", "Name: text says who it is from");
// crierStep: out, ring, unroll, hold (with a second ring half way), roll up, home, gone.
const A1 = { key: "a|1", text: "Dinner's ready" }, A2 = { key: "b|2", text: "Coats on, we're off" };
const run = function (K1, secs, want, dt) { dt = dt || 0.05; for (let t = 0; t < secs; t += dt) m.crierStep(K1, dt, want); return K1; };
let K1 = m.newCrier(A1);
eq([K1.st, K1.roll, K1.rings], ["out", 0, 0], "a new crier sets out");
run(K1, 2, A1); eq(K1.st, "out", "it walks until the engine says it has arrived");
K1.arrived = true; m.crierStep(K1, 0.05, A1);
eq([K1.st, K1.rings, K1.say > 0, K1.bell > 0], ["ring", 1, true, true], "arrived: it rings and shouts");
ok(m.crierShowing(K1, A1.key) && !m.crierShowing(K1, A2.key), "while it is out for a message, it is that message (the banner waits)");
run(K1, 1.5, A1); eq(K1.st, "unroll", "then unrolls");
run(K1, 1, A1); eq([K1.st, K1.roll, K1.hold], ["hold", 1, m.holdFor(A1.text)], "and holds for holdFor(text)");
run(K1, K1.hold / 2 + 0.2, A1); eq(K1.rings, 2, "a second ring half way through the hold");
run(K1, K1.hold / 2, A1); eq([K1.st, K1.done], ["rollup", A1.key], "then rolls it up, done with that message");
ok(!m.crierShowing(K1, A1.key), "read out and rolling up: the banner takes over");
run(K1, 0.6, A1); eq(K1.st, "home", "and walks home, though the message is still up (the banner has it now)");
ok(!m.crierShowing(K1, A1.key), "walking home it is no longer the message");
run(K1, 1, A1); eq(K1.st, "home", "the same message does not bring it back");
K1.arrived = true; m.crierStep(K1, 0.05, A1); eq(K1.st, "gone", "home: gone");
K1 = run(Object.assign(m.newCrier(A1), { arrived: true }), 3, A1);
eq(K1.st, "hold", "set up for a replacement");
run(K1, 0.3, A2); eq([K1.st, K1.roll < 1], ["rollup", true], "a new message rolls the old scroll up");
run(K1, 0.4, A2); eq([K1.st, K1.rings], ["ring", 2], "and rings for the new one");
run(K1, 3, A2); eq([K1.st, K1.ann.key], ["hold", A2.key], "and holds the new one");
run(K1, 0.6, null); eq(K1.st, "home", "taken down (tap, cleared, run out): rolled up and home");
m.crierStep(K1, 0.05, A1); eq(K1.st, "out", "a message it has not read out brings it back from the walk home");
m.crierStep(K1, 0.05, null); eq(K1.st, "home", "and emptied on the way out, it turns round");
K1 = m.newCrier(A1); K1.arrived = true; m.crierStep(K1, 0.05, A1); m.crierStep(K1, 0.05, null);
eq(K1.st, "home", "emptied while it rings: home without a scroll");
eq([m.holdFor("Hi"), m.holdFor("x".repeat(400)), m.holdFor("x".repeat(60))], [20, 60, 30], "the hold: 20 s for a few words, a minute at most");
// wrapWords / fitWords: big as fits, wrapped, long words broken, overflow cut with an ellipsis.
const meas = function (t, fs) { return String(t).length * fs * 0.5; };
const f1 = m.fitWords("Dinner's ready!", 800, 400, 112, 28, meas);
eq([f1.lines.length, f1.cut], [1, false], "a short message is one line");
ok(f1.fs >= 80, "and big (" + f1.fs + "px)");
const long = "The car is booked in for its MOT at nine tomorrow morning so someone needs to drop it at the garage on the way to school and pick it up after five";
const f2 = m.fitWords(long, 700, 360, 112, 28, meas);
ok(f2.lines.length > 2 && !f2.cut && f2.lines.length * f2.lh <= 360 && f2.lines.every(function (l) { return meas(l, f2.fs) <= 700; }), "a long one wraps to fit, every line inside the width");
eq(f2.lines.join(" "), long, "and loses no words");
const f3 = m.fitWords(long + " " + long + " " + long, 400, 120, 112, 28, meas);
ok(f3.cut && /…$/.test(f3.lines[f3.lines.length - 1]) && f3.lines.length * f3.lh <= 120, "too long even small: cut with an ellipsis, still inside");
const w4 = m.wrapWords("Supercalifragilisticexpialidocious", 200, function (t) { return t.length * 20; });
ok(w4.length > 1 && w4.every(function (l) { return l.length * 20 <= 200; }) && /-$/.test(w4[0]), "a word wider than the line is broken with a hyphen");

// parseDue: times today, dates, date-times, people by name or alias, the words, and the bad ones counted.
const NOW = new Date(2026, 9, 26, 12, 0);
const pd = function (items, attr) { return m.parseDue({ state: "x", attributes: { items: items, other: items } }, attr, NOW, ["Alex", "Sky", "Skye"]); };
const D1 = pd([{ label: "Library books", due: "12:25", person: "skye" }, { label: "Bins", due: "19:00" }, { label: "Homework", due: "11:30", person: "Alex" },
  { label: "Trip form", due: "2026-10-29" }, { label: "PE kit", due: "2026-10-27 08:15" }, { label: "Dentist", due: "2026-10-26T12:00:30" },
  { label: "Today thing", due: "2026-10-26" }, { label: "Old", due: "2026-10-25" }, { label: "", due: "10:00" }, { label: "No time", due: "soon" }, "string", { label: "Bad day", due: "2026-02-30" }]);
eq([D1.status, D1.bad], ["ok", 4], "four items that do not parse are counted, not shown");
eq(D1.items.map(function (i) { return i.label + "|" + i.kind + "|" + i.rel + "|" + i.short + "|" + i.when + "|" + i.person; }), [
  "Old|overdue|overdue|late|Yesterday|",
  "Homework|overdue|overdue 30 min|late|11:30|Alex",
  "Dentist|now|due now|now|12:00|",
  "Library books|soon|due in 25 min|25m|12:25|Skye",
  "Bins|today|due in 7h|7h|19:00|",
  "Today thing|today|due today|today|Today|",
  "PE kit|tomorrow|due tomorrow 08:15|08:15|Tomorrow 08:15|",
  "Trip form|later|due Thu|Thu|Thu|"], "sorted soonest first, worded");
eq(pd([{ label: "x", due: "13:05" }]).items[0].rel, "due in 1h 5m", "hours and minutes");
eq(pd([{ label: "x", due: "2026-11-10" }]).items[0].when, "Tue 10 Nov", "more than a week away gets a date");
// An hour before NOW, written in a zone three hours ahead of this one: its clock reads 14:00,
// so only a parser that honours the offset calls it overdue. Built from the local offset, so
// it holds in any TZ.
const offAhead = 180 - NOW.getTimezoneOffset(), offWall = new Date(NOW.getTime() - 3600e3 + offAhead * 60000).toISOString().slice(0, 19);
const offStr = offWall + (offAhead < 0 ? "-" : "+") + String(Math.floor(Math.abs(offAhead) / 60)).padStart(2, "0") + ":" + String(Math.abs(offAhead) % 60).padStart(2, "0");
eq([offStr.slice(11, 16), pd([{ label: "x", due: offStr }]).items[0].kind], ["14:00", "overdue"], "an offset is honoured");
eq(m.dueForHud(D1, NOW).map(function (i) { return i.label; }), ["Old", "Homework", "Dentist"], "the row in the sky takes three, soonest first");
eq(m.dueForHud(D1, NOW, 9).map(function (i) { return i.label; }), ["Old", "Homework", "Dentist", "Library books", "Bins", "Today thing"], "and nothing more than 18 hours off");
eq(m.parseDue({ state: "1", attributes: { items: JSON.stringify([{ label: "j", due: "13:00" }]) } }, "items", NOW).items.length, 1, "a JSON string attribute parses");
eq(pd([{ label: "o", due: "13:00" }], "other").items.length, 1, "another attribute name");
eq([m.parseDue(null, "items", NOW).status, m.parseDue(null, "items", NOW).reason], ["unavailable", "not found"], "a missing due sensor is unavailable");
eq(m.parseDue({ state: "unavailable", attributes: {} }, "items", NOW).reason, "is unavailable", "an unavailable one says so");
eq(m.parseDue({ state: "0", attributes: {} }, "items", NOW).reason, "has no items list", "and one without the list says that");
eq([m.parseDue({ state: "0", attributes: { items: [] } }, "items", NOW).status, m.dueForHud(m.parseDue(null, "items", NOW), NOW)], ["ok", []], "an empty list is ok and empty");

// tileState: thresholds, levels, on/off and doors, other words, unavailable.
const TL = { thresholds: [{ from: 0, color: "#000001" }, { from: 10, color: "#000002" }], min: 0, max: 20, unit: null, decimals: null, color: null, on_color: null, off_color: "#000003" };
const ts0 = function (st, t) { return m.tileState(t || TL, st); };
eq([ts0({ state: "12.44", attributes: { unit_of_measurement: "°C" } }).text, ts0({ state: "12.44" }).color, ts0({ state: "12.44" }).level.toFixed(3)], ["12.4°C", "#000002", "0.622"], "a number, its unit, its threshold colour and its level");
eq([ts0({ state: "-3" }).color, ts0({ state: "10" }).color, ts0({ state: "9.99" }).color], ["#3F5FA8", "#000002", "#000001"], "below every threshold is the default; reaching one takes it");
eq([ts0({ state: "45", attributes: { unit_of_measurement: "%" } }).text, ts0({ state: "45", attributes: { unit_of_measurement: "W" } }).text, ts0({ state: "99" }).level], ["45%", "45 W", 1], "units sit right, levels clamp");
eq(ts0({ state: "7" }, { thresholds: [], min: null, max: null, decimals: 2, unit: "kWh" }).text, "7.00 kWh", "decimals and a unit from the config");
eq([ts0({ state: "on", attributes: {} }).text, ts0({ state: "on", attributes: {} }).color, ts0({ state: "off", attributes: {} }).color, ts0({ state: "off", attributes: {} }).level], ["on", "#E8A93C", "#000003", 0], "on and off take their colours");
eq([ts0({ state: "on", attributes: { device_class: "door" } }).text, ts0({ state: "off", attributes: { device_class: "window" } }).text, ts0({ state: "open" }).text], ["open", "closed", "open"], "doors and windows read open or closed");
eq(ts0({ state: "heating" }).text, "heating", "any other word shows as it is");
eq([ts0(null).status, ts0(null).text, ts0({ state: "unavailable" }).reason, ts0({ state: "unknown" }).status], ["unavailable", "unavailable", "is unavailable", "unavailable"], "missing, unavailable or unknown reads unavailable");

// ── Per-person letters (v1.8.0) ─────────────────────────────────────────────────────
// The same table as tests/panels/check.py, so the card, the package and the panel agree.
const LF = JSON.parse(fs.readFileSync(new URL("./panels/letters.json", import.meta.url), "utf8"));
const KIND = { 1: "none", 2: "letter", 3: "unavailable" };
ok(LF.letters.length >= 12 && LF.mirrors.length >= 5, "letters.json has the contract's cases");
LF.letters.forEach(function (c) { const p = m.parseLetter({ state: c[0] });
  eq([p.kind, p.kind === "unavailable" ? "" : p.from, p.kind === "unavailable" ? "" : p.text], [KIND[c[1]], c[2], c[3]], "letter " + JSON.stringify(c[0]) + " parses as the panels do"); });
eq([m.parseLetter(null).kind, m.parseLetter(null).reason, m.parseLetter({ state: "unavailable" }).reason], ["unavailable", "not found", "is unavailable"], "a missing or unavailable helper is unavailable, never no letter");
eq(m.parseLetter({ state: " hi " }).text, " hi ", "only spaces, tabs and newlines are trimmed, as the panel's C++ does");
const RCP = { kid_a: "Kid A", kid_b: "Kid B", kid_c: "Kid C" };
LF.mirrors.forEach(function (c) { const p = m.parseLetter({ state: c[3] }), name = RCP[String(c[0]).trim().toLowerCase().replace(/\s+/g, "_")];
  eq(m.letterMirror(name, p.from, p.text), c[4], "the card's copy of " + JSON.stringify(c[3]).slice(0, 40) + " is what the script writes to the postie"); });
// Config: people[].letter, an input_text or text entity of their own.
const lc = m.normalize({ people: [{ name: "Ash", calendar: "calendar.ash", letter: " input_text.letter_ash " }, { name: "Bea", letter: "text.bea_letter" }, { name: "Home" }] });
eq(lc.people.map(function (p) { return p.letter; }), ["input_text.letter_ash", "text.bea_letter", null], "a letter helper is an input_text or text entity, trimmed; none is null");
eq([m.normalize({}).people.every(function (p) { return p.letter === null; }), off.people.every(function (p) { return p.letter === null; })], [true, true], "v1.0.0 and v1.7.0 configs have no per-person letters");
throws(function () { m.normalize({ people: [{ name: "A", calendar: "calendar.a", letter: "sensor.a" }] }); }, /A: letter must be an input_text or text entity id/, "a letter helper that is a sensor");
throws(function () { m.normalize({ people: [{ name: "A", calendar: "calendar.a", letter: ["input_text.a"] }] }); }, /letter must be an input_text/, "a letter helper as a list");
throws(function () { m.normalize({ people: [{ name: "A", calendar: "calendar.a", letter: "input_text.x" }, { name: "B", letter: "input_text.x" }] }); }, /A and B both read input_text.x/, "two people on one helper");
throws(function () { m.normalize({ people: [{ name: "A", calendar: "calendar.a", letter: "input_text.family_letter" }], sensors: { letter: "input_text.family_letter" } }); }, /also sensors.letter/, "a person's helper that is the postie's");
// letterStep: arrive, same again, replace in place, emptied elsewhere, unavailable, not polled, sent again.
const OW = [{ name: "Kid A", entity: "input_text.letter_kid_a" }, { name: "Kid B", entity: "text.kid_b" }];
const L0 = "2026-10-26T11:50:00.000Z", L1x = "2026-10-26T11:55:00.000Z", NOWL = Date.parse("2026-10-26T12:00:00Z");
let bk = m.newLetterBook(), rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 1|Tea's at six", last_changed: L0 }, "text.kid_b": { state: "" } }, NOWL);
const la = rr.add[0];
eq([rr.add.length, la.to, la.from, la.text, la.src, la.at.toISOString(), la.mirror, rr.drop.length, rr.bad.length], [1, "Kid A", "Parent 1", "Tea's at six", "input_text.letter_kid_a", L0, "Kid A: From Parent 1: Tea's at six", 0, 0], "a new letter: who, from, what, when it was written");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 1|Tea's at six", last_changed: L0 } }, NOWL);
eq([rr.add.length, rr.drop.length, bk.live.length], [0, 0, 1], "the same letter next poll is nothing new");
m.letterRead(bk, la, null, null);
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 1|Tea's at six", last_changed: L0 } }, NOWL);
eq([rr.add.length, bk.live.length], [0, 0], "read, but the helper not emptied yet (or the write failed): it does not come back");
bk.live.push(la);
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 2|Coats on", last_changed: L1x } }, NOWL);
eq([rr.add.length, bk.live.length, bk.live[0] === la, la.text, la.from], [0, 1, true, "Coats on", "Parent 2"], "a new letter replaces the unread one in the same envelope");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 2|Coats on", last_changed: L1x }, "text.kid_b": { state: "unavailable" } }, NOWL);
eq([rr.bad, bk.live.length], [[{ who: "Kid B", entity: "text.kid_b", reason: "is unavailable" }], 1], "an unavailable helper is reported, and nothing is taken back");
rr = m.letterStep(bk, OW, { "text.kid_b": null }, NOWL);
eq([rr.bad[0].reason, bk.live.length], ["not found", 1], "a missing helper is reported; one not polled is left alone");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "", last_changed: L1x } }, NOWL);
eq([rr.drop[0] === la, la.gone, bk.live.length], [true, true, 0], "emptied elsewhere (a panel's Done, the expiry): the card takes it back");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 2|Coats on", last_changed: L1x } }, NOWL);
eq(rr.add.length, 1, "the same words sent again after an empty are a new letter");
eq(m.letterStep(m.newLetterBook(), OW, { "text.kid_b": { state: "|Hi" } }, NOWL).add[0].at.getTime(), NOWL, "no last_changed: when the card saw it");
// The bridge's copy in the shared helper: shown once, as the per-person letter.
bk = m.newLetterBook();
m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 1|Tea's at six", last_changed: L0 } }, NOWL);
eq([m.bridgeCopy(bk, "Kid A: From Parent 1: Tea's at six"), m.bridgeCopy(bk, " Kid A: From Parent 1: Tea's at six "), m.bridgeCopy(bk, "Kid A: Tea's at six"), m.bridgeCopy(bk, "Kid B: From Parent 1: Tea's at six")],
  [true, true, false, false], "a shared value that is exactly the copy is the same letter; anything else is a letter of its own");
m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "", last_changed: L1x } }, NOWL);
ok(m.bridgeCopy(bk, "Kid A: From Parent 1: Tea's at six"), "the copy left behind after the letter was read is still not shown");
bk = m.newLetterBook();
const sl = { to: "Kid A", text: "From Parent 1: Tea's at six", key: "k" };
m.letterShared(bk, sl, "Kid A: From Parent 1: Tea's at six");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 1|Tea's at six", last_changed: L0 } }, NOWL);
eq([rr.add.length, bk.live.length, sl.src, sl.text, sl.from, "shared" in sl], [0, 1, "input_text.letter_kid_a", "Tea's at six", "Parent 1", false], "the copy seen first: the per-person letter takes over its envelope");
const s2 = { to: "Kid A", text: "From Parent 2: Coats on", key: "k2" };
m.letterShared(bk, s2, "Kid A: From Parent 2: Coats on");
rr = m.letterStep(bk, OW, { "input_text.letter_kid_a": { state: "Parent 2|Coats on", last_changed: L1x } }, NOWL);
eq([rr.add.length, rr.drop[0] === s2, s2.gone, bk.live.length, sl.text], [0, true, true, 1, "Coats on"], "a new letter and its copy both out: one envelope, the copy taken back");
const own = { to: "Kid A", text: "Kid A typed by hand", key: "k3" };
m.letterShared(bk, own, "Kid A: Kid A typed by hand");
eq(bk.live.length, 2, "a shared letter that is not a copy stays a letter of its own");
// letterRead: the person's helper, the shared one only while it holds the copy, with the values to expect.
eq(m.letterRead(bk, sl, "input_text.family_letter", { state: "Kid A: From Parent 2: Coats on" }), [{ entity: "input_text.letter_kid_a", expect: "Parent 2|Coats on" }, { entity: "input_text.family_letter", expect: "Kid A: From Parent 2: Coats on" }], "reading empties the helper and the copy");
eq(bk.live, [own], "and the letter is no longer out");
eq(m.letterRead(m.newLetterBook(), sl, "input_text.family_letter", { state: "Kid B: something else" }).length, 1, "a shared helper holding another letter is left alone");
eq(m.letterRead(m.newLetterBook(), sl, null, null).length, 1, "no shared helper: only the person's");
eq(m.letterRead(bk, own, "input_text.family_letter", { state: "Kid A: Kid A typed by hand" }), [], "a shared letter is cleared the v1.7.0 way, not here");
// nextLetter: one per-person letter at a time per person; shared-only queues are taken in order as before.
const pA = { to: "Kid A", src: "x" }, pA2 = { to: "Kid A", src: "x2" }, sB = { to: "Kid B" }, sA = { to: "Kid A" };
const wear = function (w) { return function (n) { return w[n] || null; }; };
eq([m.nextLetter([sA, sB], wear({ "Kid A": { to: "Kid A" } })) === sA, m.nextLetter([], wear({})), m.nextLetter([pA], wear({ "Kid A": pA })) === pA], [true, null, true], "shared letters go in order, as in v1.7.0");
eq([m.nextLetter([pA2, sB], wear({ "Kid A": pA })) === sB, m.nextLetter([sA, sB], wear({ "Kid A": pA })) === sB, m.nextLetter([pA2], wear({ "Kid A": pA }))], [true, true, null], "a letter for someone already wearing a per-person one waits");

// ── The post office's hours and the letter badge (v1.9.0) ────────────────────────────────
// The hours come off the curve the creatures sleep on, at the gate the postie keeps (nightness
// over 0.35 and it stays in). Expected times worked out by hand from that curve: 7.5 - h <= 0.35
// from 07:09, h - 19.5 > 0.35 from 19:51 (20:51 with bed at 21:30, a party night).
const pat = function (h, mi) { return new Date(2026, 9, 26, h, mi, 0); };
eq(m.POST_GATE, 0.35, "the post's gate is the postie's");
eq([m.sleepCurve(pat(6, 29), 20.5), m.sleepCurve(pat(6, 30), 20.5), m.sleepCurve(pat(7, 0), 20.5), m.sleepCurve(pat(12, 0), 20.5), m.sleepCurve(pat(20, 0), 20.5), m.sleepCurve(pat(20, 30), 20.5)],
  [1, 1, 0.5, 0, 0.5, 1], "the sleep curve the creatures and the postie share");
eq(m.postHours(20.5), { opens: 7 * 60 + 9, closes: 19 * 60 + 51 }, "the post goes from 07:09, last post 19:50");
eq(m.postHours(21.5), { opens: 7 * 60 + 9, closes: 20 * 60 + 51 }, "a party night: last post 20:50, the morning is the same");
eq([m.postHint(pat(7, 8), 20.5, 1), m.postHint(pat(7, 9), 20.5, 1), m.postHint(pat(19, 50), 20.5, 1), m.postHint(pat(19, 51), 20.5, 1)],
  ["Post goes at 07:09", "", "", "Post goes at 07:09 tomorrow"], "the boundaries: 07:08 waits, 07:09 goes, 19:50 goes, 19:51 waits for tomorrow");
eq([m.postHint(pat(0, 0), 20.5, 2), m.postHint(pat(5, 0), 20.5, 1), m.postHint(pat(23, 59), 20.5, 1), m.postHint(pat(22, 0), 20.5, 0), m.postHint(pat(12, 0), 20.5, 3)],
  ["Post goes at 07:09", "Post goes at 07:09", "Post goes at 07:09 tomorrow", "", ""], "after midnight it is today; nothing waiting, no hint; midday, the post is out");
eq([m.postHint(pat(20, 50), 21.5, 1), m.postHint(pat(20, 51), 21.5, 1)], ["", "Post goes at 07:09 tomorrow"], "a party night keeps the post an hour longer");
// The engine's own gate, read out of the source, is the one the hours use.
const engSrc = fs.readFileSync(path.join(src, "engine", "engine.js"), "utf8");
ok(/import \{[^}]*\bsleepCurve\b[^}]*\} from "\.\.\/post\.js"/.test(engSrc) && !/function sleepCurve/.test(engSrc), "the engine sleeps on post.js's curve, not a copy of it");
ok(engSrc.indexOf("if (!LETTER.queue.length || asleep || nightness > 0.35 || POSTIE.busy) return;") >= 0 && engSrc.indexOf("if (!LETTER.queue.length || nightness > 0.35) return;") >= 0,
  "the postie's letter run and the airmail stop at the same 0.35 the hint reads");
ok(/postHint\(d, PARTY \? 21\.5 : 20\.5, LETTER\.queue\.length\)/.test(engSrc) && /sleepCurve\(now\(\), PARTY \? 21\.5 : 20\.5\)/.test(engSrc), "the hint and the frame use the same bedtime");
// The badge: only a letter someone holds, not one taken back; docked on the tag's left end, clear of the name.
eq([m.postBadge(null), m.postBadge(undefined), m.postBadge({ text: "hi" }), m.postBadge({ text: "hi", gone: true }), m.postBadge({ text: "hi", gone: false })], [false, false, true, false, true], "the badge: a letter held, and only that");
const bsp = m.badgeSpot(100, 50);
ok(bsp.x + bsp.r <= 100 + 17 && bsp.x - bsp.r >= 100 - 14 && Math.abs(bsp.y - (50 + 2 + 17)) <= 1 && bsp.r >= 11, "the badge sits on the pill's left end, centred on it, clear of the name");
ok(/if \(postBadge\(t\.letter\)\)/.test(engSrc), "the tags draw the badge from postBadge");
// The scenes' postboxes: a point on the card, below the sky, for each scene that has one.
// ── The creature registry ───────────────────────────────────────────────────────
const isFn = function (f) { return typeof f === "function"; };
const C = m.CREATURES, ids = C.map(function (c) { return c && c.id; });
ok(Array.isArray(C) && C.length >= 8, "the creature registry is exported and has the cast");
eq(m.LOOKS, ids, "config's looks are the registry's, in order");
eq(ids.slice(0, 6), m.normalize({}).people.map(function (p) { return p.look; }), "the first six looks are the default cast's");
ok(new Set(ids).size === ids.length, "creature ids are unique");
C.forEach(function (c) {
  const who = "creature " + (c && c.id);
  ok(c && typeof c.id === "string" && /^(alien_)?[a-z]+$/.test(c.id), who + ": id is a lower-case word (an alien's is alien_<word>)");
  ok(typeof c.label === "string" && c.label.length > 0, who + ": has a label");
  ok(isFn(c.sprite), who + ": has sprite()");
  ok(c.tg == null || (typeof c.tg === "number" && c.tg > 0), who + ": tg is a positive number");
  if (!c.rig) return;
  const R = c.rig, parts = R.order.concat(R.extra || []);
  ok(Array.isArray(R.order) && R.order.length > 0, who + ": rig.order lists its pieces");
  ok(R.order.indexOf(R.eyesIn) >= 0, who + ": rig.eyesIn is one of its pieces");
  ok(R.piv && Object.keys(R.piv).every(function (k) { return parts.indexOf(k) >= 0; }), who + ": every pivot belongs to a piece");
  ok(isFn(c.anim), who + ": a rigged creature has anim()");
  ok(Array.isArray(c.hat) && c.hat.length === 3, who + ": a rigged creature says where a party hat sits");
  ok(c.tg > 0 && c.editor === true, who + ": a rigged creature has a tag height and is in the editor");
  ok(!c.timers || c.timers.every(function (k) { return typeof k === "string"; }), who + ": timers are names");
  ok(c.life == null || isFn(c.life), who + ": life is a function");
  ok(c.habits == null || isFn(c.habits), who + ": habits is a function");
  // it draws, whole and piece by piece, and its habits run, on a stub canvas
  ["open", "shut", "happy", "wide"].forEach(function (e) {
    const out = c.sprite({ r: 34, col: "#9EE0B4", look: c.id, adult: e === "shut", glasses: true, phones: true, daisy: true }, e, 2);
    ok(out && out.c && isFinite(out.ax) && isFinite(out.ay), who + ": sprite(" + e + ") returns an anchored canvas"); });
  ok(m.bakeRig({ r: 34, col: "#9EE0B4", look: c.id }) !== null, who + ": its rig bakes");
  const t = { x: 600, y: 500, r: 34, face: 1, phase: 1, gait: 0.5, wave: 1, idle: true, wait: 0, dipT: -1, startle: 0.5, person: { look: c.id } };
  const M = { g: 0.5, ph: 1, air: 0.4, idle: 0.5, time: 2, spike: function () { return 0.5; }, wave: 1, stepL: -0.1, stepR: 0, stiff: 0, sleep: 0 };
  parts.forEach(function (p) { const a = c.anim(t, p, 2, M); ok(a === undefined || (Array.isArray(a) && a.length === 3 && a.every(isFinite)), who + ": anim(" + p + ") is [rot, dx, dy]"); });
  // Behaviour, compared pose by pose on a still creature: walking moves something (feet, a
  // waddle, ears on the hop); and an animal that says it sleeps also stirs when idle and has
  // a sleeping pose of its own.
  const t0 = { x: 0, y: 0, r: 34, face: 1, phase: 1, gait: 0, wave: 0, startle: 0, person: { look: c.id } };
  const M0 = { g: 0, ph: 1.2, air: 0, idle: 1, time: 2, spike: function () { return 0.5; }, wave: 0, stepL: 0, stepR: 0, stiff: 0, sleep: 0 };
  const pose = function (over) { const Mx = Object.assign({}, M0, over); return JSON.stringify(parts.map(function (p) { return c.anim(t0, p, Mx.time, Mx) || [0, 0, 0]; })); };
  ok(pose({}) !== pose({ g: 1, idle: 0, air: 0.9, stepL: -0.13 }), who + ": walking moves a piece");
  ok(c.sleeps == null || typeof c.sleeps === "boolean", who + ": sleeps is true or false");
  if (c.sleeps) {
    ok(pose({}) !== pose({ time: 3.1 }), who + ": standing idle, something stirs over time");
    ok(pose({}) !== pose({ sleep: 1 }), who + ": asleep, it has its own pose");
    ok(pose({ sleep: 1 }) !== pose({ sleep: 1, time: 3.1 }), who + ": asleep, it still breathes");
  }
  const A = { rand: function (a, b) { return (a + b) / 2; }, puff: function () {}, water: { x: 600, y: 600, rx: 100, ry: 30 } };
  for (let i = 0; i < 90; i++) { if (c.life) c.life(t, 1 / 30, true, A); if (c.habits) c.habits(t, 1 / 30, A); }
});
// The space station's aliens: rigged, in the editor, with a sleep pose, and alien_ ids that no animal uses.
const ALIENS = ["alien_gloop", "alien_tetra", "alien_zib", "alien_rock", "alien_bloom", "alien_dome"];
ALIENS.forEach(function (id) { const c = C.filter(function (x) { return x.id === id; })[0];
  ok(!!c && !!c.rig && c.editor === true && c.sleeps === true, "creature " + id + ": registered, rigged, in the editor, with a sleep pose");
  // a species colour of its own: it draws with no colour given, or a bad one, for the owner's accessory
  ["open", "shut"].forEach(function (e) { let out = null, bad = null;
    try { out = c.sprite({ r: 34, look: id }, e, 2); bad = c.sprite({ r: 34, col: "teal", look: id }, e, 2); } catch (err) { out = null; }
    ok(out && out.c && isFinite(out.ax) && bad && bad.c, "creature " + id + ": draws without an owner colour"); }); });
eq(ids.filter(function (id) { return /^alien_/.test(id); }), ALIENS, "six aliens, and only aliens take the alien_ prefix");
// The v1.4.0 animals are rigged, in the editor, and sleep in a pose of their own.
["owl", "rabbit", "frog", "cat"].forEach(function (id) { const c = C.filter(function (x) { return x.id === id; })[0];
  ok(!!c && !!c.rig && c.editor === true && c.sleeps === true, "creature " + id + ": registered, rigged, in the editor, with a sleep pose"); });
eq(C.filter(function (x) { return x.id === "bunny"; }).map(function (x) { return !!x.rig; }), [false], "look: bunny stays the classic whole sprite v1.3.0 configs use");
// Drift: every module in src/creatures is registered, and every rigged look has a module.
const helpers = m.CREATURE_HELPERS, files = fs.readdirSync(path.join(src, "creatures")).filter(function (f) { return /\.js$/.test(f) && helpers.indexOf(f) < 0; });
const fileIds = [];
for (const f of files) {
  const mod = (await import(pathToFileURL(path.join(src, "creatures", f)).href)).default;
  ok(mod && typeof mod.id === "string", "src/creatures/" + f + " default-exports a creature");
  fileIds.push(mod.id);
  ok(ids.indexOf(mod.id) >= 0, "src/creatures/" + f + " (" + mod.id + ") is listed in creatures/index.js");
}
C.filter(function (c) { return c.rig; }).forEach(function (c) { ok(fileIds.indexOf(c.id) >= 0, "rigged creature " + c.id + " has a module in src/creatures"); });

// ── The scene registry ──────────────────────────────────────────────────────────
const SL = m.SCENE_LIST, sids = SL.map(function (s) { return s && s.id; });
// Drift first: every module in src/scenes is registered, and every registered scene has one.
const sceneFiles = fs.readdirSync(path.join(src, "scenes")).filter(function (f) { return /\.js$/.test(f) && f !== "index.js"; });
for (const f of sceneFiles) {
  const mod = (await import(pathToFileURL(path.join(src, "scenes", f)).href)).default;
  ok(mod && sids.indexOf(mod.id) >= 0, "src/scenes/" + f + " is listed in scenes/index.js");
}
eq(sceneFiles.length, sids.length, "every scene in the registry has a module in src/scenes");

eq(m.SCENES.map(function (s) { return s.id; }), sids, "config's scenes are the registry's, in order");
eq(sids[0], "meadow", "the meadow stays first, the default for configs with no scene");
ok(new Set(sids).size === sids.length, "scene ids are unique");
eq(m.HOTSPOT_IDS, ["school", "printer", "music", "home", "office"], "the landmark ids are the ones the engine taps");
["seaside", "winter", "forest", "station"].forEach(function (id) { let got = null; try { got = m.normalize({ demo: true, scene: id }).scene; } catch (e) { got = e.message; }
  eq(got, id, "the " + id + " is a valid scene"); });
eq(sids.slice(0, 5), ["meadow", "seaside", "winter", "forest", "station"], "the scenes, in the editor's order");
// The space station: under a roof, light HUD text, its own banner tug, the party's glitter ball
// hung indoors, and the default cast recast as six different aliens (a cast someone chose keeps its looks).
const ST = SL.filter(function (s) { return s.id === "station"; })[0] || {};
ok(ST.indoor === true && ST.darkSky === true && isFn(ST.flyer), "scene station: indoor, dark sky, its own flyer");
eq(m.normalize({ demo: true, scene: "station" }).people.map(function (p) { return p.look; }), ST.demoCast, "the station's demo cast are its aliens");
ok(Array.isArray(ST.demoCast) && ST.demoCast.length === 6 && new Set(ST.demoCast).size === 6 && ST.demoCast.every(function (id) { return /^alien_/.test(id); }), "six demo characters, six different alien species");
eq(m.normalize({ demo: true, scene: "station" }).people.map(function (p) { return p.tg; }), (ST.demoCast || []).map(function (id) { return m.CREATURES.filter(function (c) { return c.id === id; })[0].tg; }), "and their tags sit at the aliens' heights");
eq(m.normalize({ demo: true, scene: "station", people: [{ name: "A", look: "fox" }, { name: "H" }] }).people.map(function (p) { return p.look; }), ["fox", "capybara"], "a cast someone chose keeps its looks on the station");
eq(m.normalize({ demo: true, scene: "forest" }).people.map(function (p) { return p.look; }), m.normalize({}).people.map(function (p) { return p.look; }), "other scenes keep the default cast's animals");
SL.forEach(function (sc) {
  const who = "scene " + (sc && sc.id);
  ok(sc && typeof sc.id === "string" && /^[a-z]+$/.test(sc.id), who + ": id is a lower-case word");
  ok(typeof sc.label === "string" && sc.label.length > 0, who + ": has a label");
  ok(!sc.experimental || /draft/i.test(sc.label), who + ": a scene marked experimental says draft in its label");
  ok(isFn(sc.bake), who + ": has bake()");
  ok(sc.weather && isFn(sc.weather.ground), who + ": has weather.ground()");
  ok(Array.isArray(sc.creatures) && sc.creatures.length > 0 && sc.creatures.every(function (id) { return ids.indexOf(id) >= 0; }), who + ": the creatures that suit it are all in the registry");
  ["start", "swimSpot", "via"].forEach(function (k) { ok(sc[k] == null || isFn(sc[k]), who + ": " + k + " is a function"); });
  if (sc.ambient) ["setup", "update"].forEach(function (k) { ok(isFn(sc.ambient[k]), who + ": ambient has " + k + "()"); });
  if (sc.ambient) ["under", "back", "front", "light"].forEach(function (k) { ok(sc.ambient[k] == null || isFn(sc.ambient[k]), who + ": ambient." + k + " is a function"); });
  // it bakes on a stub canvas and places a usable layout; its life runs by day and by night
  let L = null;
  const S = { W: 1280, H: 800, HZ: 216, TOP: 260, DPR: 1, place: function (x) { L = x; S.lay = x.lay; S.layout = x; },
    inZone: function () { return null; }, blit: function () {}, puff: function () {}, say: function () {}, depth: function () { return 1; },
    now: function () { return new Date(2026, 9, 24, 12); }, rand: function (a, b) { return a + Math.random() * (b - a); },
    sprites: { snowman: { c: stubCanvas(), ax: 0, ay: 0, k: 2 }, glow: stubCanvas() }, fam: [{ x: 640, y: 600 }],
    WX: { wind: 0.6, rain: 0.6, storm: 0.6, snow: 0.6, fog: 0.6 }, DARK: 0.8, nightness: 0, time: 3 };
  const g = stubCanvas().getContext("2d");
  sc.bake(g, S);
  ok(L !== null, who + ": bake() places its layout");
  ok(Array.isArray(L.zones) && Array.isArray(L.patch) && L.patch.length > 0 && Array.isArray(L.roam) && L.roam.length > 0, who + ": the layout has zones, the family's areas and everyone else's");
  ok(L.home && isFinite(L.home.x) && L.exit && isFinite(L.exit.x) && L.exit.off && isFinite(L.exit.off.x), who + ": the layout has a home spot and an exit");
  ok(L.exit.off.x < 0 || L.exit.off.x > S.W, who + ": the exit leads off the card (school runs and appointments leave the scene)");
  ok(L.water == null || (isFinite(L.water.x) && L.water.rx > 0 && L.water.ry > 0), who + ": water is an ellipse, or null for none");
  L.patch.concat(L.roam).forEach(function (a, i) {
    if (a.pick) { for (let k = 0; k < 20; k++) { const p = a.pick(); ok(a.has(p.x, p.y), who + ": area " + i + " picks points inside itself"); } }
    else ok(a.x0 < a.x1 && a.y0 < a.y1 && a.x0 >= 0 && a.x1 <= S.W && a.y0 >= S.HZ && a.y1 <= S.H, who + ": area " + i + " is a rect on the ground");
  });
  sc.weather.ground(g, S, S.WX);
  // every landmark the engine taps is mapped: a box on the card and a tap() that runs, or the robot
  ok(sc.hotspots && typeof sc.hotspots === "object", who + ": has hotspots");
  Object.keys(sc.hotspots || {}).forEach(function (k) { ok(m.HOTSPOT_IDS.indexOf(k) >= 0, who + ": hotspot " + k + " is one of " + m.HOTSPOT_IDS.join(", ")); });
  m.HOTSPOT_IDS.forEach(function (id) {
    const h = (sc.hotspots || {})[id];
    ok(!!h, who + ": maps the " + id + " landmark");
    if (h.robot) { ok(id === "office", who + ": only the office can be the robot"); return; }
    ok(isFn(h.box) && isFn(h.tap), who + ": " + id + " has box() and tap()");
    S.sign = id === "music" ? 40 : 0;
    const b = h.box(S);
    ok(Array.isArray(b) && b.length === 4 && b.every(isFinite) && b[0] < b[2] && b[1] < b[3], who + ": " + id + " box is [x0, y0, x1, y1]");
    ok(b[2] - b[0] >= 40 && b[3] - b[1] >= 40, who + ": " + id + " is at least 40 px each way, big enough for a finger");
    ok(b[0] < S.W && b[2] > 0 && b[1] < S.H && b[3] > S.HZ - 120, who + ": " + id + " is on the card");
    h.tap(S);
  });
  // no two landmarks share much of their tap box, so a tap opens the one you meant
  const bx = m.HOTSPOT_IDS.map(function (id) { const h = sc.hotspots[id]; S.sign = 0; return h && !h.robot ? h.box(S) : null; });
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) { const a = bx[i], b = bx[j]; if (!a || !b) continue;
    const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    ok(ix * iy <= 0.1 * Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])), who + ": the " + m.HOTSPOT_IDS[i] + " and " + m.HOTSPOT_IDS[j] + " landmarks do not overlap"); }
  // a walk on a duty that a scene routes (via) goes round its obstacles: step it there and back
  if (sc.via && L.lay && (L.lay.fire || L.lay.pond || L.lay.table)) {
    const z = L.lay.fire || L.lay.pond || L.lay.table, zn = L.lay.fire ? "campfire" : L.lay.pond ? "pond" : "holo table";
    ok(isFinite(z.x) && isFinite(z.y) && z.rx > 0 && z.ry > 0, who + ": the " + zn + " is the obstacle's ellipse");
    const inZ = function (x, y) { return L.zones.some(function (q) { const dx = (x - q.x) / (q.rx * 0.9), dy = (y - q.y) / (q.ry * 0.9); return dx * dx + dy * dy < 1; }); };
    const S2 = Object.assign({}, S, { inZone: function (x, y, pad) { return L.zones.filter(function (q) { const dx = (x - q.x) / (q.rx + pad), dy = (y - q.y) / (q.ry + pad); return dx * dx + dy * dy < 1; })[0] || null; } });
    [[-1, 1], [1, -1]].forEach(function (d) {
      const w = { x: z.x + d[0] * (z.rx + 150), y: z.y + 8, pass: true }, dest = { x: z.x + d[1] * (z.rx + 150), y: z.y - 4 };
      let crossed = false, k = 0;
      for (; k < 3000 && Math.hypot(dest.x - w.x, dest.y - w.y) > 3; k++) { const v = sc.via(w, dest, S2) || dest, dx = v.x - w.x, dy = v.y - w.y, l = Math.hypot(dx, dy) || 1;
        w.x += dx / l * Math.min(3, l); w.y += dy / l * Math.min(3, l); if (inZ(w.x, w.y)) crossed = true; }
      ok(!crossed && k > 20 && k < 3000, who + ": a duty walk across the " + zn + " goes round it and arrives");
    });
  }
  // the town crier (v1.7.0): a walk from a door to a spot on the ground, inside the card, out of
  // the water, with room for the scroll on the side it faces, and a look the villager sprite has
  ok(isFn(sc.crier), who + ": has crier()");
  const cw = sc.crier(S), cp = cw && cw.path, spot = cp && cp[cp.length - 1];
  ok(Array.isArray(cp) && cp.length >= 2 && cp.every(function (p) { return isFinite(p.x) && isFinite(p.y) && p.x >= 0 && p.x <= S.W && p.y >= S.HZ && p.y <= S.H; }), who + ": the crier's path runs on the card, below the horizon");
  ok(spot.y > S.TOP + 60 && spot.y < S.H - 40, who + ": the crier stands on the ground, clear of the back row and the bottom edge");
  ok(cw.face === 1 || cw.face === -1, who + ": the crier faces left or right");
  ok((cw.face < 0 ? spot.x - 76 : S.W - 76 - spot.x) >= 600, who + ": there is room for the scroll on the side the crier faces");
  ok(!L.water || cp.every(function (p) { const dx = (p.x - L.water.x) / L.water.rx, dy = (p.y - L.water.y) / L.water.ry; return dx * dx + dy * dy > 1; }), who + ": the crier never walks through the water");
  ok(!cw.look || (/^#[0-9a-f]{6}$/i.test(cw.look.col) && ["tricorn", "antennae"].indexOf(cw.look.hat) >= 0), who + ": the crier's look is a colour and a crier's hat");
  ok(!cw.style || cw.style === "parchment" || cw.style === "holo", who + ": the scroll is parchment or holo");
  ok(cw.top == null || (cw.top >= 112 && cw.top < S.H - 200), who + ": the scroll's top leaves the clock alone and room below");
  if (sc.flyer) { ok(isFn(sc.flyer), who + ": flyer is a function"); sc.flyer(g, 600, 160, 1, 2, S); sc.flyer(g, 600, 160, -1, 2.5, S); }
  if (sc.disco) { const dz = sc.disco(S); ok(dz && isFinite(dz.x) && isFinite(dz.top) && dz.y > dz.top + 26 && dz.y < S.H && dz.top >= (sc.indoor ? S.HZ : 0), who + ": the glitter ball hangs on the card, indoors under the roof"); }
  if (sc.postbox) { ok(isFn(sc.postbox), who + ": postbox is a function"); const pb = sc.postbox(S);
    ok(pb && isFinite(pb.x) && isFinite(pb.y) && pb.x > 140 && pb.x < S.W - 140 && pb.y > S.HZ && pb.y < S.H - 40, who + ": the postbox is on the card, below the horizon, with room for the hint"); }
  if (L.lay && L.lay.school) ok(isFinite(L.lay.school.x) && isFinite(L.lay.school.y) && (!L.lay.school.cut || (L.lay.school.cut.length === 4 && L.lay.school.cut.every(isFinite))), who + ": the School tag's spot is a point");
  if (sc.start) for (let i = 0; i < 8; i++) { const p = sc.start(i, S); ok(p && (p.x === null || (isFinite(p.x) && isFinite(p.y))), who + ": start(" + i + ") is a point"); }
  if (sc.ambient) {
    sc.ambient.setup(S);
    [0, 1].forEach(function (night) { S.nightness = night; for (let i = 0; i < 120; i++) sc.ambient.update(1 / 30, S);
      ["under", "back", "front", "light"].forEach(function (k) { if (sc.ambient[k]) sc.ambient[k](g, 4, S); }); });
  }
});
// The engine itself, booted through the card on a fake page with a fake Home Assistant: the
// week's loads and failures, escaping, the letters, the holidays, midnight, reduced motion and
// stop(). tests/engine.mjs has the cases.
await (await import("./engine.mjs")).engineChecks(src, { eq: eq, ok: ok });
console.log("ok: " + n + " checks passed");
