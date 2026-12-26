// Family Dashboard, a Lovelace card: <family-dashboard-card>.
// A small animated world where each member of the household lives as a creature.
// Tap one to see that person's week. It reads hass.states directly, so it needs no token
// and no iframe. Built for a 1280x800 wall panel whose browser is Chrome 87, so: no
// backdrop-filter, no ctx.roundRect, no CSS aspect-ratio, no :is().
//
// This is the source. `npm run build` bundles it with esbuild into the one plain module
// HACS serves, dist/family-dashboard.js, which is committed. Edit here, never in dist.
//
//   card.js           the card element, its style and markup
//   editor.js         the visual editor
//   config.js         DEFAULTS, normalize(), the first-install stub
//   calendar.js       reading calendars straight from Home Assistant
//   data.js           the loads from Home Assistant (week, holidays, sensors), each child's school sources, the status line
//   school.js         each child's timetable and lunch menu, parsed from sensor attributes
//   extras.js         the announcement banner, due-time row and status tiles: config and parsing
//   crier.js          the town crier for a new announcement: config, what is new or late, its steps
//   letters.js        per-person letters (the room panels' from|text), and the dedupe with the postie
//   post.js           the post office's hours (the hint by the postbox) and the letter badge on a name tag
//   popup.js          the popup cards' HTML (a person's, the School's, the workshop's), built from the snapshot
//   engine/engine.js  the world: creatures, the day, weather, parties, and opening and closing the cards
//   engine/draw.js    canvas helpers shared by the engine, creatures and scenes
//   creatures/*.js    one module per animal, listed in creatures/index.js
//   scenes/*.js       one module per scene, listed in scenes/index.js
import "./card.js";

// For tests/check.mjs. Home Assistant loads this file as a module and ignores the exports.
export { normalize, stubConfig, SCENES, LOOKS } from "./config.js";
export { parseCalendarEvents, weekRange, calendarPath, calendarHealth } from "./calendar.js";
export { readWeek, holidays, byStart, newLoader, schoolSources, schoolEntities, CAL_WAIT, statusLine, nextLine, dayLabel,
  schoolParse, schoolDay } from "./data.js";
export { personCard, schoolCard, shopCard, postCleared } from "./popup.js";
export { parseTimetable, parseLunch, lunchChoice, lessonsEnd, lessonsOver, readExtra } from "./school.js";
export { parseAnnouncement, parseDue, dueForHud, tileState, thresholdText, parseThresholdText, TILE_ICONS, MAX_TILES } from "./extras.js";
export { normCrier, parseAnnounce, annStep, newCrier, crierStep, crierShowing, holdFor, wrapWords, fitWords, CRIER_LATE, CRIER_TIMES } from "./crier.js";
export { parseLetter, letterMirror, newLetterBook, letterStep, bridgeCopy, letterShared, letterRead, nextLetter } from "./letters.js";
export { sleepCurve, postHours, postHint, postBadge, badgeSpot, POST_GATE } from "./post.js";
export { CREATURES, HELPERS as CREATURE_HELPERS, bakeRig } from "./creatures/index.js";
export { SCENE_LIST, HOTSPOT_IDS } from "./scenes/index.js";
