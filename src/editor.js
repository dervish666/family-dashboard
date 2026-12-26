import { DEFAULTS, LOOKS, LOOK_TG, PALETTE, ACCESSORIES, SCENES, normalize, v1Cast, rgbHex, clone } from "./config.js";
import { CREATURES, CREATURE } from "./creatures/index.js";
import { SCENE_LIST, SCENE_BY_ID } from "./scenes/index.js";
import { TILE_ICONS, MAX_TILES, TILE_DEFAULTS, thresholdText, parseThresholdText, hexOf } from "./extras.js";

// ── The visual editor ─────────────────────────────────────────────────────────
// <family-dashboard-card-editor>: the cast, each person's calendar, the optional sensors,
// the scene and the demo switch. It uses Home Assistant's own ha-form where the frontend
// has it and falls back to plain inputs where it does not. It writes only the keys a
// change touches, so YAML it does not know about (aliases, dates.fixed, sourceOwner) survives.
// The animals the editor offers: every creature in the registry marked editor: true.
const EDITOR_LOOKS = CREATURES.filter(function (c) { return c.editor; }).map(function (c) { return c.id; });
const ACCESSORY_LABELS = { glasses: "Glasses", phones: "Headphones", daisy: "Daisy", bee: "Bee (one person only)" };
const SENSOR_FIELDS = [
  ["weather", "weather", "Weather"],
  ["music", "media_player", "Music speaker (the meadow dances)"],
  ["letter", "input_text", "Letter helper for everyone (the postie, \"Name: text\")"],
  ["trips", "calendar", "Trips calendar (Holiday events become countdowns)"],
  ["printer", null, "3D printer sensor prefix (Bambu Lab)"],
  ["extra", "sensor", "School notes sensor (items, kit days, term dates)"],
  ["kit", "sensor", "School kit"]
];
const LABELS = { name: "Name", role: "Role", look: "Animal", col: "Colour", calendar: "Calendar", accessories: "Accessories",
  school: "Goes to school", birthday: "Birthday (MM-DD)", person_letter: "Own letter helper (room panel letters)", timetable: "Timetable sensor", lunch: "Lunch menu sensor", demo: "Demo cast (no Home Assistant data)", scene: "Scene", week: "Week template sensor (v1.0.0 setups)" };
SENSOR_FIELDS.forEach(function (f) { LABELS[f[0]] = f[2]; });
Object.assign(LABELS, { announcement: "Announcement entity (input_text or sensor)", announcement_title: "Announcement heading (optional)", due: "Due times sensor",
  announcement_crier: "Town crier for a new announcement", announcement_sound: "Ring a bell sound", announcement_clear: "A tap empties the entity (input_text or text)",
  announcement_late: "Banner only if older than (minutes)",
  entity: "Entity", label: "Label", icon: "Icon", unit: "Unit (optional)", thresholds: "Colour from a value: 0 #5B7FD6, 8 #3FA34D", on_color: "Colour when on or open", off_color: "Colour when off or closed", min: "Empty at", max: "Full at" });
// v1.6.0: the announcement banner, the due-time row and the status tiles (extras.js has the shapes).
// v1.7.0: the town crier's switches sit under the announcement (crier.js has the rules).
const EXTRA_SCHEMA = [entityField("announcement", ["input_text", "text", "sensor", "input_select"]), { name: "announcement_title", selector: { text: {} } },
  { type: "grid", name: "", schema: [{ name: "announcement_crier", selector: { boolean: {} } }, { name: "announcement_sound", selector: { boolean: {} } }] },
  { type: "grid", name: "", schema: [{ name: "announcement_clear", selector: { boolean: {} } }, { name: "announcement_late", selector: { text: {} } }] },
  entityField("due", "sensor")];
const CRIER_FLAGS = { announcement_crier: true, announcement_sound: false, announcement_clear: false };
const TILE_SCHEMA = [
  entityField("entity", ["sensor", "binary_sensor", "switch", "light", "input_boolean"]),
  { type: "grid", name: "", schema: [{ name: "label", selector: { text: {} } },
    { name: "icon", required: true, selector: { select: { mode: "dropdown", options: TILE_ICONS.map(function (i) { return { value: i, label: i.charAt(0).toUpperCase() + i.slice(1) }; }) } } }] },
  { type: "grid", name: "", schema: [{ name: "unit", selector: { text: {} } }, { name: "min", selector: { text: {} } }, { name: "max", selector: { text: {} } }] },
  { name: "thresholds", selector: { text: {} } },
  { type: "grid", name: "", schema: [{ name: "on_color", selector: { color_rgb: {} } }, { name: "off_color", selector: { color_rgb: {} } }] }
];

function hexRgb(h) { const v = parseInt(String(h).slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }
function entityField(name, domain) {
  return domain ? { name: name, selector: { entity: { filter: { domain: domain } } } } : { name: name, selector: { text: {} } };
}
const TOP_SCHEMA = [{ type: "grid", name: "", schema: [
  { name: "scene", required: true, selector: { select: { mode: "dropdown", options: SCENES.map(function (s) { return { value: s.id, label: s.name }; }) } } },
  { name: "demo", selector: { boolean: {} } }] }];
const NAME_FIELD = { name: "name", required: true, selector: { text: {} } };
const LOOK_ROW = { type: "grid", name: "", schema: [
  { name: "look", required: true, selector: { select: { mode: "dropdown", options: EDITOR_LOOKS.map(function (l) { return { value: l, label: CREATURE[l].label }; }) } } },
  { name: "col", selector: { color_rgb: {} } }] };
const CALENDAR_FIELD = { name: "calendar", selector: { entity: { multiple: true, filter: { domain: "calendar" } } } };
// v1.8.0: people[].letter. Named person_letter here because LABELS.letter is the shared helper's.
const LETTER_FIELD = entityField("person_letter", ["input_text", "text"]);
const PERSON_BASE = [
  { type: "grid", name: "", schema: [NAME_FIELD,
    { name: "role", required: true, selector: { select: { mode: "dropdown", options: [{ value: "adult", label: "Adult" }, { value: "kid", label: "Kid" }] } } },
    { name: "birthday", selector: { text: {} } }] },
  LOOK_ROW, CALENDAR_FIELD, LETTER_FIELD,
  { name: "accessories", selector: { select: { multiple: true, mode: "list", options: ACCESSORIES.map(function (a) { return { value: a, label: ACCESSORY_LABELS[a] }; }) } } },
  { name: "school", selector: { boolean: {} } }
];
// The household is nobody's age, has no birthday, goes to no school and wears nothing. Its
// row leaves those out, and _person writes only the keys a form sends, so YAML keeps them.
const HOUSE_SCHEMA = [NAME_FIELD, LOOK_ROW, CALENDAR_FIELD, LETTER_FIELD];
const HOUSE_HIDES = ["role", "birthday", "accessories", "school", "timetable", "lunch"];
// A child who goes to school also gets their timetable and lunch menu sensors (school.js
// reads them; the shapes are in the README).
const SCHOOL_FIELDS = [{ type: "grid", name: "", schema: [entityField("timetable", "sensor"), entityField("lunch", "sensor")] }];
function personSchema(school, house) { return house ? HOUSE_SCHEMA : school ? PERSON_BASE.concat(SCHOOL_FIELDS) : PERSON_BASE; }
function entityOf(v) { return v == null || v === "" ? "" : typeof v === "string" ? v : v.entity || ""; }
function isMap(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function calendarCast(people) {
  return people.some(function (p) { const v = p && (p.calendar != null ? p.calendar : p.calendars); return v != null && v !== "" && [].concat(v).length > 0; });
}
// The birthdays and anniversary an edit starts from. They are the config's own, else a v1.0.0
// cast's defaults. A cast with calendars and the first-run demo (v1Cast) have no default
// birthdays, so none of the demo cast's is ever saved as a real person's, and their default
// anniversary is the first two names, which follows a rename by itself (null).
function ownDates(c, people) { return calendarCast(people) || !v1Cast(c); }
function birthdaysOf(c, people) {
  const d = isMap(c.dates) ? c.dates : {};
  return d.birthdays !== undefined ? (isMap(d.birthdays) ? d.birthdays : {}) : ownDates(c, people) ? {} : DEFAULTS.dates.birthdays;
}
function anniversaryOf(c, people) {
  if (Array.isArray(c.anniversary)) return c.anniversary;
  return c.anniversary === undefined && !ownDates(c, people) ? DEFAULTS.anniversary : null;
}
function sensorSchema(withWeek) {
  const s = SENSOR_FIELDS.map(function (f) { return entityField(f[0], f[1]); });
  return withWeek ? [entityField("week", "sensor")].concat(s) : s;
}
function flatFields(schema) {
  return [].concat.apply([], schema.map(function (f) { return f.type === "grid" ? flatFields(f.schema) : [f]; }));
}

// One form: ha-form when the frontend has it, else plain inputs for the same schema.
// onChange gets the whole data object, as ha-form's value-changed does.
function makeForm(schema, onChange) {
  if (customElements.get("ha-form")) {
    const f = document.createElement("ha-form");
    f.schema = schema;
    f.computeLabel = function (s) { return LABELS[s.name] || s.name; };
    f.addEventListener("value-changed", function (e) { e.stopPropagation(); onChange(e.detail.value); });
    return { el: f, set: function (d) { f.data = d; }, hass: function (h) { f.hass = h; } };
  }
  const box = document.createElement("div"); box.className = "plain";
  let data = {}, hass = null;
  const inputs = flatFields(schema).map(function (s) {
    const sel = s.selector, row = document.createElement("label"), cap = document.createElement("span"), kind = Object.keys(sel)[0];
    cap.textContent = LABELS[s.name] || s.name; row.appendChild(cap);
    let get, put, el;
    if (kind === "boolean") {
      el = document.createElement("input"); el.type = "checkbox"; row.className = "check";
      get = function () { return el.checked; }; put = function (v) { el.checked = !!v; };
    } else if (kind === "select" && sel.select.multiple) {
      el = document.createElement("span");
      const boxes = sel.select.options.map(function (o) {
        const l = document.createElement("label"), c = document.createElement("input"); c.type = "checkbox"; c.value = o.value;
        l.appendChild(c); l.appendChild(document.createTextNode(" " + o.label)); el.appendChild(l); return c; });
      get = function () { return boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); };
      put = function (v) { boxes.forEach(function (c) { c.checked = (v || []).indexOf(c.value) >= 0; }); };
    } else if (kind === "select") {
      el = document.createElement("select");
      sel.select.options.forEach(function (o) { const op = document.createElement("option"); op.value = o.value; op.textContent = o.label; el.appendChild(op); });
      get = function () { return el.value; }; put = function (v) { el.value = v == null ? "" : v; };
    } else if (kind === "color_rgb") {
      el = document.createElement("input"); el.type = "color";
      get = function () { return hexRgb(el.value); }; put = function (v) { el.value = Array.isArray(v) ? rgbHex(v) : "#888888"; };
    } else {
      el = document.createElement("input"); el.type = "text";
      const multi = kind === "entity" && sel.entity.multiple;
      const doms = kind === "entity" ? [].concat(sel.entity.filter.domain) : [];
      if (kind === "entity") { el.placeholder = doms.map(function (d) { return d + "."; }).join(" or ") + (multi ? " (comma between several)" : ""); el.setAttribute("list", "fd-" + doms.join("-")); }
      get = function () { const v = el.value.trim(); return multi ? v.split(/\s*,\s*/).filter(Boolean) : v; };
      put = function (v) { el.value = Array.isArray(v) ? v.join(", ") : v == null ? "" : v; };
    }
    el.addEventListener("change", function () { const d = Object.assign({}, data); d[s.name] = get(); data = d; onChange(d); });
    row.appendChild(el); box.appendChild(row);
    return { put: function () { put(data[s.name]); }, domain: kind === "entity" && [].concat(sel.entity.filter.domain) };
  });
  function lists() {                                     // entity suggestions for the text inputs
    if (!hass) return;
    inputs.forEach(function (i) {
      if (!i.domain || box.querySelector("#fd-" + i.domain.join("-"))) return;
      const dl = document.createElement("datalist"); dl.id = "fd-" + i.domain.join("-");
      Object.keys(hass.states).filter(function (id) { return i.domain.indexOf(id.split(".")[0]) >= 0; }).sort().forEach(function (id) {
        const o = document.createElement("option"); o.value = id; dl.appendChild(o); });
      box.appendChild(dl);
    });
  }
  return { el: box, set: function (d) { data = d || {}; inputs.forEach(function (i) { i.put(); }); },
    hass: function (h) { const first = !hass; hass = h; if (first) lists(); } };
}

const EDITOR_STYLE = `
  :host { display: block; }
  .banner { border-radius: 12px; padding: 12px 14px; margin: 0 0 16px; font-size: 13px; line-height: 1.4; }
  .setup { background: var(--secondary-background-color, #f4f6f8); border: 1px solid var(--primary-color, #03a9f4); }
  .setup h3 { margin: 0 0 4px; font-size: 14px; font-weight: 600; color: var(--primary-text-color, #222); }
  .setup p { margin: 0 0 10px; color: var(--secondary-text-color, #555); }
  .err { background: rgba(201, 89, 74, .12); border: 1px solid #C9594A; color: var(--primary-text-color, #222); font-weight: 500; }
  .sec { margin: 0 0 18px; }
  .sec > h3 { margin: 0 0 6px; font-size: 15px; font-weight: 500; }
  .hint { margin: 0 0 10px; color: var(--secondary-text-color); font-size: 13px; }
  .match-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 4px 0 0; }
  .match-row .hint { margin: 0; flex: 1; min-width: 180px; }
  .person { border: 1px solid var(--divider-color, #ddd); border-radius: 12px; padding: 10px 12px 12px; margin: 0 0 10px; }
  .phead { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; flex-wrap: wrap; }
  .phead b { flex: 1; font-weight: 500; min-width: 80px; }
  .dot { width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .cal-tag { font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 999px;
    background: var(--secondary-background-color, #eee); color: var(--secondary-text-color, #666); }
  .cal-tag.ok { background: rgba(63, 163, 77, .16); color: var(--primary-text-color, #222); }
  details.opt { border: 1px solid var(--divider-color, #ddd); border-radius: 12px; padding: 0 12px; margin: 0 0 12px; }
  details.opt[open] { padding-bottom: 12px; }
  details.opt > summary { display: flex; align-items: center; gap: 8px; padding: 11px 0; cursor: pointer;
    font-size: 15px; font-weight: 500; list-style: none; }
  details.opt > summary::-webkit-details-marker { display: none; }
  details.opt > summary::before { content: "▸"; font-size: 12px; color: var(--secondary-text-color, #666); width: 12px; flex: none; }
  details.opt[open] > summary::before { content: "▾"; }
  details.opt > summary > span:first-child { flex: 1; }
  .badge { font-size: 12px; font-weight: 500; padding: 2px 9px; border-radius: 999px;
    background: var(--secondary-background-color, #eee); color: var(--secondary-text-color, #666); }
  .badge.on { background: rgba(3, 169, 244, .14); color: var(--primary-text-color, #222); }
  button { font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 16px; cursor: pointer;
    border: 1px solid var(--divider-color, #ccc); background: var(--card-background-color, #fff); color: var(--primary-text-color, #222); }
  button.add { color: var(--primary-color, #03a9f4); border-color: var(--primary-color, #03a9f4); }
  button.primary { background: var(--primary-color, #03a9f4); border-color: var(--primary-color, #03a9f4); color: #fff; font-weight: 500; padding: 6px 14px; }
  button:disabled { opacity: .4; cursor: default; }
  .plain label { display: block; margin: 0 0 8px; }
  .plain label > span:first-child { display: block; font-size: 12px; color: var(--secondary-text-color, #666); }
  .plain label.check { display: flex; gap: 8px; align-items: center; flex-direction: row-reverse; justify-content: flex-end; }
  .plain label.check > span:first-child { font-size: 14px; color: inherit; }
  .plain input[type=text], .plain select { width: 100%; box-sizing: border-box; padding: 6px; font: inherit; }
  .plain span > label { display: inline-block; margin-right: 12px; }
`;

class FamilyDashboardCardEditor extends HTMLElement {
  constructor() { super(); this._config = null; this._hass = null; this._forms = null; this.attachShadow({ mode: "open" }); }
  setConfig(config) { this._config = clone(config || {}); this._update(); }
  set hass(h) { this._hass = h; if (this._forms) this._forms.all.forEach(function (f) { f.hass(h); }); }
  _people() { return Array.isArray(this._config.people) && this._config.people.length ? this._config.people : clone(DEFAULTS.people); }
  _emit(cfg) {
    this._config = cfg; this._update();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
  }
  // Rebuilds the DOM only when the cast changes size, so typing never loses focus.
  _update() {
    if (!this._config) return;
    // The v1.0.0 week sensor field shows for configs that read it: a cast with no calendars.
    const people = this._people(), withWeek = !!(this._config.sensors && this._config.sensors.week) ||
      (Array.isArray(this._config.people) && !this._config.people.some(function (p) { return p && (p.calendar || p.calendars); }));
    // ...and when someone's school switch flips, since that adds or removes their school fields.
    const mask = people.map(function (p) { return p && p.school ? 1 : 0; }).join("");
    const nt = this._tiles().length;
    if (!this._forms || this._forms.n !== people.length || this._forms.week !== withWeek || this._forms.mask !== mask || this._forms.nt !== nt) this._build(people.length, withWeek, mask, nt);
    let eff = null, errMsg = "";
    try { eff = normalize(this._config); } catch (e) { eff = null; errMsg = e && e.message ? e.message.replace(/^family-dashboard-card:\s*/, "") : String(e); }
    const sensors = eff ? eff.sensors : Object.assign({}, this._config.sensors);
    if (this._forms.err) {
      this._forms.err.style.display = errMsg ? "block" : "none";
      this._forms.err.textContent = errMsg ? "Check config: " + errMsg : "";
    }
    const calPeople = people.filter(function (p) { const v = p && (p.calendar != null ? p.calendar : p.calendars); return v != null && v !== "" && [].concat(v).length > 0; }).length;
    const hasSource = calPeople > 0 || !!(this._config.sensors && this._config.sensors.week);
    const isDemo = this._config.demo === true;
    if (this._forms.setup) {
      this._forms.setup.style.display = isDemo || !hasSource ? "block" : "none";
      if (isDemo) {
        this._forms.setupSteps.textContent = calPeople > 0
          ? calPeople + " of " + people.length + " people have a calendar. Rename anyone you like below, then switch to live calendars."
          : "1. Rename your household under People and pick at least one calendar. 2. Switch to live calendars (or turn off Demo cast).";
        this._forms.liveBtn.style.display = "";
        this._forms.liveBtn.disabled = !hasSource;
      } else if (!hasSource) {
        this._forms.setupSteps.textContent = "Pick at least one calendar under People below, or turn Demo cast back on to preview.";
        this._forms.liveBtn.style.display = "none";
      }
    }
    this._forms.top.set({ scene: this._config.scene || SCENES[0].id, demo: isDemo });
    // which animals suit the chosen scene (the scene module's creatures list)
    const sc = SCENE_BY_ID[this._config.scene || SCENES[0].id];
    if (this._forms.suits) this._forms.suits.textContent = sc && sc.creatures ? "Animals that suit the " + sc.label.toLowerCase() + ": " +
      sc.creatures.filter(function (id) { return CREATURE[id] && CREATURE[id].editor; }).map(function (id) { return CREATURE[id].label; }).join(", ") + "." : "";
    this._forms.sensors.set(sensors);
    const c0 = this._config, dueV = c0.due;
    const dueId = typeof dueV === "string" ? dueV : dueV && dueV.entity || "";
    this._forms.extras.set({ announcement: c0.announcement || "", announcement_title: c0.announcement_title || "", due: dueId,
      announcement_crier: c0.announcement_crier !== false, announcement_sound: c0.announcement_sound === true, announcement_clear: c0.announcement_clear === true,
      announcement_late: c0.announcement_late == null ? "" : String(c0.announcement_late) });
    if (this._forms.badges) {
      const sKeys = (withWeek ? ["week"] : []).concat(SENSOR_FIELDS.map(function (f) { return f[0]; }));
      const setKeys = sKeys.filter(function (k) { return !!(sensors && sensors[k]); });
      const sb = this._forms.badges.sensors;
      sb.textContent = !setKeys.length ? "Off" : setKeys.length === 1 && setKeys[0] === "weather" ? "Weather set" : setKeys.length + " set";
      sb.className = "badge" + (setKeys.length ? " on" : "");
      const eb = this._forms.badges.extras, exCount = (c0.announcement ? 1 : 0) + (dueId ? 1 : 0);
      eb.textContent = exCount === 2 ? "2 set" : c0.announcement ? "Announcement" : dueId ? "Due times" : "Off";
      eb.className = "badge" + (exCount ? " on" : "");
      const tb = this._forms.badges.tiles;
      tb.textContent = nt ? nt + " of " + MAX_TILES : "Off";
      tb.className = "badge" + (nt ? " on" : "");
    }
    const self = this;
    this._tileShown = this._tiles().map(function (t, i) {
      const o = typeof t === "string" ? { entity: t } : t || {}, sh = { entity: o.entity || "", label: o.label == null ? "" : String(o.label), icon: o.icon || "",
        unit: o.unit == null ? "" : String(o.unit), min: o.min == null ? "" : String(o.min), max: o.max == null ? "" : String(o.max),
        thresholds: typeof o.thresholds === "string" ? o.thresholds : thresholdText(o.thresholds) };
      ["on_color", "off_color"].forEach(function (k) { let h = TILE_DEFAULTS[k]; try { if (o[k]) h = hexOf(o[k], k); } catch (e) { h = TILE_DEFAULTS[k]; } sh[k] = hexRgb(h); });
      if (!sh.icon) { const dm = sh.entity.split(".")[0]; sh.icon = dm === "light" ? "bulb" : dm === "switch" || dm === "input_boolean" ? "plug" : dm === "binary_sensor" ? "door" : "thermometer"; }
      self._forms.tiles[i].set(sh);
      self._forms.theads[i].querySelector("b").textContent = sh.label || sh.entity || "New tile";
      return sh;
    });
    const prev = this._shown || [], bdays = birthdaysOf(this._config, people);
    this._shown = [];
    people.forEach(function (p, i) {
      const cal = p.calendar != null ? p.calendar : p.calendars;
      const calList = cal == null || cal === "" ? [] : [].concat(cal).filter(Boolean);
      // School sensors: the person's own, else the v1.1.0 sensors.timetable / lunch normalize()
      // gave them, so a legacy card shows what it reads.
      const ep = eff && eff.people[i], shown = {}, nm = p.name == null ? "" : String(p.name);
      ["timetable", "lunch"].forEach(function (k) { shown[k] = entityOf(p[k]) || (ep && ep[k] && ep[k].legacy ? ep[k].entity : ""); shown[k + "Legacy"] = !entityOf(p[k]) && !!shown[k]; });
      // shown.key is the name this row's birthday and anniversary entries sit under. While another
      // row has the same name (Tom, typed on the way to Tommy) it keeps the last one, so neither
      // person's entries are mixed up.
      shown.key = prev[i] && people.some(function (q, k) { return k !== i && q && String(q.name) === nm; }) ? prev[i].key : nm;
      shown.birthday = has(bdays, shown.key) && bdays[shown.key] != null ? String(bdays[shown.key]) : "";
      self._shown[i] = shown;
      const data = { timetable: shown.timetable, lunch: shown.lunch, birthday: shown.birthday, name: nm, role: p.adult || p.role === "adult" ? "adult" : "kid",
        look: EDITOR_LOOKS.indexOf(p.look) >= 0 ? p.look : p.look || LOOKS[i % 6], col: hexRgb(/^#[0-9a-f]{6}$/i.test(p.col || "") ? p.col : PALETTE[i % PALETTE.length]),
        person_letter: typeof p.letter === "string" ? p.letter : "", calendar: calList, accessories: ACCESSORIES.filter(function (a) { return p[a]; }), school: !!p.school };
      // the household's form has none of these, so its changes never rewrite them
      if (i === people.length - 1 && people.length > 1) HOUSE_HIDES.forEach(function (k) { delete data[k]; });
      self._forms.people[i].set(data);
      self._forms.heads[i].querySelector(".dot").style.background = /^#[0-9a-f]{6}$/i.test(p.col || "") ? p.col : PALETTE[i % PALETTE.length];
      self._forms.heads[i].querySelector("b").textContent = (p.name || "Unnamed") + (i === people.length - 1 && people.length > 1 ? " (household)" : "");
      const ct = self._forms.heads[i].querySelector(".cal-tag");
      if (ct) {
        ct.textContent = calList.length ? calList.length + (calList.length === 1 ? " calendar" : " calendars") : "No calendar";
        ct.className = "cal-tag" + (calList.length ? " ok" : "");
      }
    });
  }
  _tiles() { return Array.isArray(this._config.status_tiles) ? this._config.status_tiles : []; }
  _build(n, withWeek, mask, nt) {
    const self = this, sr = this.shadowRoot, prevF = this._forms;
    const c0 = this._config || {}, s0 = c0.sensors || {};
    const hasExtraSensors = withWeek || SENSOR_FIELDS.some(function (f) { return f[0] !== "weather" && !!s0[f[0]]; });
    const hasExtras = !!(c0.announcement || (typeof c0.due === "string" ? c0.due : c0.due && c0.due.entity));
    const openSensors = prevF && prevF.secSensors ? !!prevF.secSensors.open : hasExtraSensors;
    const openExtras = prevF && prevF.secExtras ? !!prevF.secExtras.open : hasExtras;
    const openTiles = (prevF && prevF.secTiles ? !!prevF.secTiles.open : false) || nt > 0;
    sr.innerHTML = "<style>" + EDITOR_STYLE + "</style>";
    const F = { n: n, week: withWeek, mask: mask, nt: nt, people: [], heads: [], tiles: [], theads: [], badges: {}, all: [] };
    function sec(title, hint) {
      const s = document.createElement("div"); s.className = "sec";
      s.innerHTML = "<h3>" + title + "</h3>" + (hint ? '<p class="hint">' + hint + "</p>" : ""); sr.appendChild(s); return s;
    }
    function optSec(title, hint, isOpen) {
      const d = document.createElement("details"); d.className = "opt"; d.open = !!isOpen;
      const sum = document.createElement("summary");
      const cap = document.createElement("span"); cap.textContent = title;
      const badge = document.createElement("span"); badge.className = "badge";
      sum.appendChild(cap); sum.appendChild(badge); d.appendChild(sum);
      if (hint) { const p = document.createElement("p"); p.className = "hint"; p.textContent = hint; d.appendChild(p); }
      sr.appendChild(d);
      return { el: d, badge: badge };
    }
    F.err = document.createElement("div"); F.err.className = "banner err"; F.err.style.display = "none";
    sr.appendChild(F.err);
    F.setup = document.createElement("div"); F.setup.className = "banner setup"; F.setup.style.display = "none";
    const sh = document.createElement("h3"); sh.textContent = "Quick setup";
    F.setupSteps = document.createElement("p");
    F.liveBtn = document.createElement("button"); F.liveBtn.className = "primary"; F.liveBtn.textContent = "Switch to live calendars";
    F.liveBtn.addEventListener("click", function () { self._goLive(); });
    F.setup.appendChild(sh); F.setup.appendChild(F.setupSteps); F.setup.appendChild(F.liveBtn);
    sr.appendChild(F.setup);
    F.top = makeForm(TOP_SCHEMA, function (d) {
      const c = clone(self._config);
      if (d.demo) c.demo = true; else delete c.demo;
      if (d.scene && d.scene !== SCENES[0].id) c.scene = d.scene; else delete c.scene;
      self._emit(c);
    });
    // the hint is each scene's own blurb, so a new scene describes itself here
    const blurbs = SCENE_LIST.map(function (s) { return s.blurb; }).filter(Boolean).map(function (b) { return b.charAt(0).toUpperCase() + b.slice(1) + ". "; }).join("");
    // a scene marked experimental is a draft, and the hint says so
    const drafts = SCENE_LIST.filter(function (s) { return s.experimental; }).map(function (s) { return s.label.replace(/ \(draft\)$/, ""); });
    const draftNote = drafts.length ? "The " + drafts.join(" and ").toLowerCase() + (drafts.length > 1 ? " are drafts" : " is a draft") + ": it may change before it is finished. " : "";
    const ss = sec("Scene", blurbs + draftNote + "The demo cast runs on made-up data, so turn it off to see your calendars.");
    ss.appendChild(F.top.el);
    const mrow = document.createElement("div"); mrow.className = "match-row";
    F.suits = document.createElement("p"); F.suits.className = "hint suits";
    F.matchBtn = document.createElement("button"); F.matchBtn.className = "add"; F.matchBtn.textContent = "Match creatures to scene";
    F.matchBtn.addEventListener("click", function () { self._matchScene(); });
    mrow.appendChild(F.suits); mrow.appendChild(F.matchBtn); ss.appendChild(mrow);
    const ps = sec("People", "One creature each. Give each person their calendar. The last one is the household: bin day and anything nobody owns.");
    for (let i = 0; i < n; i++) {
      const box = document.createElement("div"); box.className = "person";
      const head = document.createElement("div"); head.className = "phead";
      head.innerHTML = '<span class="dot"></span><b></b><span class="cal-tag"></span>';
      [["Up", -1], ["Down", 1]].forEach(function (b) {
        const bt = document.createElement("button"); bt.textContent = b[0]; bt.disabled = i + b[1] < 0 || i + b[1] >= n;
        bt.addEventListener("click", function () { self._move(i, b[1]); }); head.appendChild(bt); });
      const rm = document.createElement("button"); rm.textContent = "Remove"; rm.disabled = n < 2;
      rm.addEventListener("click", function () { self._remove(i); }); head.appendChild(rm);
      const f = makeForm(personSchema(mask && mask[i] === "1", i === n - 1 && n > 1), function (d) { self._person(i, d); });
      box.appendChild(head); box.appendChild(f.el); ps.appendChild(box);
      F.people.push(f); F.heads.push(head);
    }
    const add = document.createElement("button"); add.className = "add"; add.textContent = "Add person";
    add.addEventListener("click", function () { self._add(); }); ps.appendChild(add);
    F.sensors = makeForm(sensorSchema(withWeek), function (d) { self._sensors(d); });
    const sSec = optSec("Optional sensors", "All optional. Leave one empty and that part of the scene stays off. A sensor that is set but missing says unavailable on the cards. " +
      "School notes is one sensor for what calendars cannot hold (see docs/06-views.md).", openSensors);
    sSec.el.appendChild(F.sensors.el); F.secSensors = sSec.el; F.badges.sensors = sSec.badge;
    F.extras = makeForm(EXTRA_SCHEMA, function (d) { self._extras(d); });
    const eSec = optSec("Announcements and due times", "A banner in the sky while the announcement entity holds text, and a town crier who walks out and reads a new one aloud on a scroll. A row of chips for a sensor whose items attribute lists { label, due, person }. Empty means off.", openExtras);
    eSec.el.appendChild(F.extras.el); F.secExtras = eSec.el; F.badges.extras = eSec.badge;
    const tSec = optSec("Status tiles", "Up to " + MAX_TILES + " small tiles under the corner hint, one per entity: a number fills the icon in its threshold colour, on and off use their two colours. A tap opens the entity in Home Assistant.", openTiles);
    F.secTiles = tSec.el; F.badges.tiles = tSec.badge;
    for (let i = 0; i < nt; i++) {
      const box = document.createElement("div"); box.className = "person";
      const head = document.createElement("div"); head.className = "phead"; head.innerHTML = "<b></b>";
      const rm = document.createElement("button"); rm.textContent = "Remove";
      rm.addEventListener("click", function () { self._tileRemove(i); }); head.appendChild(rm);
      const f = makeForm(TILE_SCHEMA, function (d) { self._tile(i, d); });
      box.appendChild(head); box.appendChild(f.el); tSec.el.appendChild(box);
      F.tiles.push(f); F.theads.push(head);
    }
    const addT = document.createElement("button"); addT.className = "add"; addT.textContent = "Add tile"; addT.disabled = nt >= MAX_TILES;
    addT.addEventListener("click", function () { self._tileAdd(); }); tSec.el.appendChild(addT);
    F.all = [F.top, F.sensors, F.extras].concat(F.people, F.tiles);
    this._forms = F;
    if (this._hass) F.all.forEach(function (f) { f.hass(self._hass); });
  }
  _goLive() {
    const c = clone(this._config);
    delete c.demo;
    this._emit(c);
  }
  _matchScene() {
    const sc = SCENE_BY_ID[this._config.scene || SCENES[0].id];
    if (!sc) return;
    const c = clone(this._config), people = clone(this._people()), last = people.length - 1;
    const cast = Array.isArray(sc.demoCast) && sc.demoCast.length ? sc.demoCast
      : (sc.creatures || []).filter(function (id) { return CREATURE[id] && CREATURE[id].editor; });
    if (!cast.length) return;
    const houseLook = sc.demoCast ? cast[cast.length - 1] : cast.indexOf("snail") >= 0 ? "snail" : cast[last % cast.length];
    const pool = sc.demoCast && cast.length > 1 ? cast.slice(0, -1)
      : cast.filter(function (id) { return id !== houseLook; });
    const pickFrom = pool.length ? pool : cast;
    people.forEach(function (p, i) {
      const look = last > 0 && i === last ? houseLook : pickFrom[i % pickFrom.length];
      p.look = look;
      if (LOOK_TG[look]) p.tg = LOOK_TG[look]; else delete p.tg;
    });
    c.people = people;
    this._emit(c);
  }
  _person(i, d) {
    const c = clone(this._config), people = clone(this._people()), p = people[i];
    const shown = (this._shown && this._shown[i]) || {}, from = shown.key != null ? shown.key : String(p.name);
    const bdays = clone(birthdaysOf(c, people)), ann = anniversaryOf(c, people);
    if (d.name != null) p.name = d.name;
    // A rename takes the birthday and the anniversary entry along, but never onto or off a name
    // another person has. Until the name is unique again, the row keeps its key.
    function taken(nm) { return people.some(function (q, k) { return k !== i && String(q.name) === nm; }); }
    const to = String(p.name), key = to !== from && !taken(to) && !taken(from) ? to : from;
    let bd = false;
    if (key !== from) {
      if (has(bdays, from)) { bdays[key] = bdays[from]; delete bdays[from]; bd = true; }
      if (ann && ann.indexOf(from) >= 0) c.anniversary = ann.map(function (n) { return n === from ? key : n; });
    }
    if ("birthday" in d) { const v = String(d.birthday == null ? "" : d.birthday).trim();
      if (v !== (shown.birthday || "")) { if (v) bdays[key] = v; else delete bdays[key]; bd = true; } }
    if (bd) c.dates = Object.assign({}, isMap(c.dates) ? c.dates : {}, { birthdays: bdays });
    if ("role" in d) { if (d.role === "adult") p.adult = true; else delete p.adult; delete p.role; }
    if (d.look && d.look !== p.look) { p.look = d.look; if (LOOK_TG[d.look]) p.tg = LOOK_TG[d.look]; else delete p.tg; }
    if (Array.isArray(d.col) && rgbHex(d.col) !== String(p.col || "").toLowerCase()) p.col = rgbHex(d.col);
    const cal = (d.calendar == null ? [] : [].concat(d.calendar)).filter(Boolean);
    delete p.calendars; if (!cal.length) delete p.calendar; else p.calendar = cal.length === 1 ? cal[0] : cal;
    if ("accessories" in d) { const acc = d.accessories || [];
      ACCESSORIES.forEach(function (a) { if (acc.indexOf(a) >= 0) p[a] = true; else delete p[a]; });
      if (p.bee) people.forEach(function (q, k) { if (k !== i) delete q.bee; }); }
    if ("school" in d) { if (d.school) p.school = true; else delete p.school; }
    if ("person_letter" in d) { const v = (d.person_letter || "").trim(), cur = typeof p.letter === "string" ? p.letter : "";
      if (v !== cur) { if (v) p.letter = v; else delete p.letter; } }
    // Only a field the user changed is written, so a v1.1.0 sensor shown here stays where it is.
    ["timetable", "lunch"].forEach(function (k) {
      if (!(k in d)) return;
      const v = (d[k] || "").trim();
      if (v === (shown[k] || "")) return;
      if (!v) { delete p[k]; if (shown[k + "Legacy"]) { c.sensors = Object.assign({}, c.sensors || {}); c.sensors[k] = null; } }
      else if (p[k] && typeof p[k] === "object") p[k] = Object.assign({}, p[k], { entity: v });
      else p[k] = v;
    });
    c.people = people; this._emit(c);
  }
  _add() {
    const c = clone(this._config), people = clone(this._people()), n = people.length;
    let k = n, name; do { name = "Person " + k++; } while (people.some(function (p) { return p.name === name; }));
    const look = EDITOR_LOOKS[n % 6];
    const p = { name: name, col: PALETTE[n % PALETTE.length], look: look, tg: LOOK_TG[look], adult: false };
    people.splice(Math.max(0, n - 1), 0, p);        // before the household
    c.people = people; this._emit(c);
  }
  _remove(i) { const c = clone(this._config), people = clone(this._people()); people.splice(i, 1); c.people = people; this._emit(c); }
  _move(i, d) {
    const c = clone(this._config), people = clone(this._people()), j = i + d;
    if (j < 0 || j >= people.length) return;
    const t = people[i]; people[i] = people[j]; people[j] = t; c.people = people; this._emit(c);
  }
  // Writes only the keys that changed, and keeps a due attribute that YAML set.
  _extras(d) {
    const c = clone(this._config);
    ["announcement", "announcement_title"].forEach(function (k) { if (!(k in d)) return; const v = (d[k] || "").trim();
      if (v === (c[k] || "")) return; if (v) c[k] = v; else delete c[k]; });
    // a switch at its default leaves no key behind, so a v1.6.0 config stays as it was
    Object.keys(CRIER_FLAGS).forEach(function (k) { if (!(k in d)) return; const v = d[k] === true, cur = c[k] == null ? CRIER_FLAGS[k] : c[k] === true;
      if (v === cur) return; if (v === CRIER_FLAGS[k]) delete c[k]; else c[k] = v; });
    if ("announcement_late" in d) { const v = String(d.announcement_late == null ? "" : d.announcement_late).trim(), cur = c.announcement_late == null ? "" : String(c.announcement_late);
      if (v !== cur) { if (!v) delete c.announcement_late; else c.announcement_late = isFinite(+v) ? +v : v; } }
    if ("due" in d) { const v = (d.due || "").trim(), cur = typeof c.due === "string" ? c.due : c.due && c.due.entity || "";
      if (v !== cur) { if (!v) delete c.due; else if (c.due && typeof c.due === "object") c.due = Object.assign({}, c.due, { entity: v }); else c.due = v; } }
    this._emit(c);
  }
  _tile(i, d) {
    const c = clone(this._config), tiles = clone(this._tiles()), sh = (this._tileShown || [])[i] || {};
    const t = typeof tiles[i] === "string" ? { entity: tiles[i] } : tiles[i] || {};
    ["entity", "label", "icon", "unit", "min", "max"].forEach(function (k) { if (!(k in d)) return; const v = d[k] == null ? "" : String(d[k]).trim();
      if (v === (sh[k] || "")) return; if (v === "") delete t[k]; else t[k] = (k === "min" || k === "max") && isFinite(+v) ? +v : v; });
    if ("thresholds" in d) { const v = (d.thresholds || "").trim();
      if (v !== (sh.thresholds || "")) { if (!v) delete t.thresholds; else { try { t.thresholds = parseThresholdText(v); } catch (e) { t.thresholds = v; } } } }
    ["on_color", "off_color"].forEach(function (k) { if (Array.isArray(d[k]) && rgbHex(d[k]) !== rgbHex(sh[k] || [0, 0, 0])) t[k] = rgbHex(d[k]); });
    tiles[i] = t; c.status_tiles = tiles; this._emit(c);
  }
  _tileAdd() { const c = clone(this._config), tiles = clone(this._tiles()); if (tiles.length >= MAX_TILES) return; tiles.push({ entity: "", icon: "flask" }); c.status_tiles = tiles; this._emit(c); }
  _tileRemove(i) { const c = clone(this._config), tiles = clone(this._tiles()); tiles.splice(i, 1); if (tiles.length) c.status_tiles = tiles; else delete c.status_tiles; this._emit(c); }
  _sensors(d) {
    const c = clone(this._config), prev = (function () { try { return normalize(c).sensors; } catch (e) { return c.sensors || {}; } })();
    const s = Object.assign({}, c.sensors || {});
    Object.keys(d).forEach(function (k) {
      const v = d[k] === "" || d[k] == null ? null : d[k];
      if (v !== (prev[k] == null ? null : prev[k])) s[k] = v;
    });
    c.sensors = s; this._emit(c);
  }
}
if (!customElements.get("family-dashboard-card-editor")) customElements.define("family-dashboard-card-editor", FamilyDashboardCardEditor);

// Makes sure ha-form is defined before the editor picks a path. In the card editor dialog it
// usually is; if not, opening a built-in card's editor loads it. Gives up after 2 s and the
// editor uses plain inputs instead.
export function loadFormParts() {
  if (customElements.get("ha-form")) return Promise.resolve();
  const helpers = window.loadCardHelpers ? window.loadCardHelpers() : Promise.reject(new Error("no loadCardHelpers"));
  const load = helpers.then(function (h) { return h.createCardElement({ type: "entities", entities: [] }); })
    .then(function (c) { return c && c.constructor && c.constructor.getConfigElement ? c.constructor.getConfigElement() : null; })
    .then(function () { return customElements.whenDefined("ha-form"); })
    .catch(function (e) { console.warn("family-dashboard-card: ha-form not available, using plain inputs", e); });
  return Promise.race([load, new Promise(function (r) { setTimeout(r, 2000); })]);
}
