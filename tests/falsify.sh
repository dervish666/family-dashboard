#!/bin/sh
# Proves tests/check.mjs can fail. Breaks the card in known ways on temp copies and expects
# the check to exit non-zero each time. Each break is made in src/ and rebuilt with esbuild
# (calendar parsing and calendar mode, creature and scene registries and their landmarks,
# the animals' walk, idle and sleep, a scene's exit and the duty walks round its obstacles,
# the school timetable and lunch parsers, the per-child school config, v1.6.0's
# announcement, due-time and status-tile parsers and config, and v1.7.0's town crier: its
# config, what counts as new or late, its steps, the scroll's words and each scene's walk,
# and v1.8.0's per-person letters: the from|text parser, the copy it matches against the
# postie, the dedupe and their config, and v1.9.0's post hours, hint and badge, and the engine
# booted through the card: failed, partial, hung and out-of-order loads, the stale flag,
# escaping, the letters, the holidays, midnight, reduced motion, stop() and a new config, and the loads, the status line
# and the popup cards on their own in data.js and popup.js). The breaks go in src/, not dist/, because dist/ is
# minified and its names change with every build. Exits 1 if any broken copy passes. Needs
# npm ci first.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
esbuild="$here/node_modules/.bin/esbuild"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
node "$here/tests/check.mjs" "$here/dist/family-dashboard.js" "$here/src" >/dev/null || { echo "check fails on the real files"; exit 1; }
n=0

# file | sed expression | what it breaks. No "|" inside an expression: it splits the line. A file that does not exist yet is created from
# hedgehog.js, so the sabotage is a new module.
while IFS='|' read -r f expr what; do
  rm -rf "$tmp/src"; cp -R "$here/src" "$tmp/src"
  if [ -f "$tmp/src/$f" ]; then sed "$expr" "$tmp/src/$f" > "$tmp/x.js" || { echo "sed failed: $what"; exit 1; }; cmp -s "$tmp/x.js" "$tmp/src/$f" && { echo "sabotage did not apply: $what"; exit 1; }
  else sed "$expr" "$tmp/src/creatures/hedgehog.js" > "$tmp/x.js"; fi
  mv "$tmp/x.js" "$tmp/src/$f"
  "$esbuild" "$tmp/src/index.js" --bundle --format=esm --log-level=error --outfile="$tmp/fd.js" || { echo "sabotaged source did not build: $what"; exit 1; }
  if node "$here/tests/check.mjs" "$tmp/fd.js" "$tmp/src" >/dev/null 2>&1; then echo "broken copy passed: $what"; exit 1; fi
  n=$((n + 1))
done <<'EOF'
calendar.js|s/at: allDay ? "" : s.slice(11, 16)/at: allDay ? "" : s.slice(11, 15)/|calendar times lose their last digit
config.js|s/  if (calendarMode) {/  if (false) {/|calendar mode never switches on
creatures/fox.js|s/^  anim: function (t, p, time, M) {/  move: function (t, p, time, M) {/|the fox loses anim()
creatures/badger.js|s/id: "hedgehog", label: "Hedgehog"/id: "badger", label: "Badger"/|a badger module nobody registered
creatures/index.js|s/owl, rabbit, frog, cat,/owl, frog, cat,/|the bunny dropped from the registry
creatures/index.js|s/classic("bunny", "Bunny (classic)", true)/Object.assign({}, rabbit, { id: "bunny" })/|look: bunny becomes the rig, changing v1.3.0 configs
creatures/owl.js|s/var sl = M.sleep .. 0, aw = 1 - sl;/var sl = 0, aw = 1 - sl;/|the owl has no sleeping pose
creatures/cat.js|s/editor: true, sleeps: true,/editor: true,/|the cat does not say it sleeps
creatures/cat.js|s/sl \* (0.04 + 0.012 \* Math.sin(time \* 1.5))/sl * 0.04/|the sleeping cat stops breathing
creatures/frog.js|s/^  anim: function (t, p, time, M) {/  anim: function (t, p, time, M) { return;/|the frog stands stock still, walking or not
creatures/frog.js|s/var breathe = aw \* 0.01 \* Math.sin(time \* 3.2) \* M.idle;/var breathe = 0;/|the idle frog never stirs
scenes/index.js|s/export const SCENE_LIST = \[meadow, seaside, winter, forest, station\];/export const SCENE_LIST = [meadow, winter, forest, station];/|the seaside dropped from the registry
scenes/index.js|s/export const SCENE_LIST = \[meadow, seaside, winter, forest, station\];/export const SCENE_LIST = [meadow, seaside, winter, station];/|the forest camp dropped from the registry
scenes/winter.js|s/    office:  { box: function () { var p = G.post;/    offis:   { box: function () { var p = G.post;/|the winter village's post office loses its tap
scenes/winter.js|s/var h = G.home; return \[h.x - 86, h.y - 150, h.x + 86, h.y + 30\];/var h = G.post; return [h.x - 56, h.y - 110, h.x + 70, h.y + 14];/|home's tap box sits on the post office
scenes/forest.js|s/return \[f.x - 80, f.y - 78, f.x + 80, f.y + 20\];/return [f.x - 10, f.y - 78, f.x + 10, f.y + 20];/|the campfire is too thin to tap
scenes/forest.js|s/off: { x: -60, y: G.post.y - 10 }/off: { x: 60, y: G.post.y - 10 }/|the trail to school ends on the card
engine/route.js|s/^  if (!best) return null;/  return null;/|duty walks go straight through the campfire and the pond
scenes/seaside.js|s/    ground: function (ctx, S, WX) {/    floor: function (ctx, S, WX) {/|the seaside loses weather.ground()
scenes/seaside.js|s/    music:   { box: function () { var p = G.pav;/    musik:   { box: function () { var p = G.pav;/|the seaside's band on the pier loses its tap
scenes/meadow.js|s/    office:  { robot: true }/    office:  null/|the meadow's office robot is no longer mapped
scenes/seaside.js|s/return \[l.x - 40, l.y - 92, l.x + 40, l.y + 12\];/return [l.x - 10, l.y - 92, l.x + 10, l.y + 12];/|the lighthouse is too thin to tap
school.js|s/(ref.i + weeksBetween(ref.at, mon))/(ref.i + weeksBetween(ref.at, mon) + 1)/|the timetable counts from the wrong week
school.js|s/if (Object.prototype.hasOwnProperty.call(T.weekOf, key)) {/if (false) {/|the timetable ignores week_of
school.js|s/const ref = before\[0\]/const ref = null/|the count does not restart at a week_of entry
school.js|s/if (dow === 0 \(.*\)"weekend"; return out; }/if (dow === 7 \1"weekend"; return out; }/|the timetable has lessons at weekends
school.js|s/if (Object.prototype.hasOwnProperty.call(T.closed, out.date)) {/if (false) {/|the timetable ignores closed days
school.js|s/out.lessons = g.days\[dow - 1\].lessons;/out.lessons = g.days[dow % 5].lessons;/|lessons come from the wrong day
school.js|s/if (!isObj(raw) \&\& state \&\& isLegacyTimetable/if (false \&\& isLegacyTimetable/|v1.1.0 timetables stop parsing
school.js|s/out.reason = isObj(raw) ? "no days in the " + attr + " attribute" : unavailable(state, attr); return out;/out.status = "ok"; return out;/|a missing timetable reads as a day off
school.js|s/else if (out.menuEnds \&\& out.date > out.menuEnds) out.status = "ended";//|the lunch menu never runs out
school.js|s/? st : out.options.length/? "served" : out.options.length/|a closed lunch day reads as served
school.js|s/menu\[ymdOf(d)\] = { status: st/menu.x = { status: st/|v1.1.0 lunch sensors stop parsing
school.js|s/if (t) return { text: t, from: conf.entity, err: "" };//|the live choice entity is ignored
school.js|s/: fallback) : end;/: fallback) : LESSONS_FALLBACK;/|the card ignores the last lesson's end and waits for 15:30
school.js|s/v > end) end = v;/v < 0) end = v;/|the day ends at its first lesson's end, not its last
school.js|s/getMinutes() >= cut;/getMinutes() > cut;/|the minute the last lesson ends still counts as lessons on
scenes/index.js|s/export const SCENE_LIST = \[meadow, seaside, winter, forest, station\];/export const SCENE_LIST = [meadow, seaside, winter, forest];/|the space station dropped from the registry
scenes/station.js|s/    school:  { box: function () { var l = G.lock;/    skool:   { box: function () { var l = G.lock;/|the station's airlock loses its tap
scenes/station.js|s/return \[p.x - 104, p.y - 172, p.x + 104, p.y + 10\];/return [p.x - 14, p.y - 172, p.x + 14, p.y + 10];/|the hab pod is too thin to tap
scenes/station.js|s/off: { x: -60, y: B + 12 }/off: { x: 60, y: B + 12 }/|the airlock leads nowhere: the school run ends on the card
scenes/station.js|s/return around(t, dest, G.big, 30,/return null; void around(t, dest, G.big, 30,/|duty walks go straight through the holo table
scenes/station.js|s/  indoor: true, darkSky: true,/  darkSky: true,/|the station gets the sky's clouds and rain
scenes/station.js|s/  id: "station", label: "Space station",/  id: "station", label: "Space station", experimental: true,/|a draft scene passes for finished
scenes/station.js|s/  disco: function () { return { x: Math.round(G.W \* 0.475), y: G.WT + 52, top: G.WT + 3 }; },/  disco: function () { return { x: G.W \/ 2, y: 92, top: 0 }; },/|the glitter ball floats outside the window again
scenes/station.js|s/"alien_bloom", "alien_dome"\],/"alien_bloom", "alien_bloom"],/|two demo characters share a species
creatures/index.js|s/alienRock, alienBloom, alienDome,/alienRock, alienBloom,/|Domo dropped from the registry
creatures/alien_bloom.js|s/var sl = M.sleep .. 0, aw = 1 - sl;/var sl = 0, aw = 1 - sl;/|Bloom has no sleeping pose
creatures/alien_dome.js|s/^  anim: function (t, p, time, M) {/  anim: function (t, p, time, M) { return;/|Domo stands stock still, scuttling or not
creatures/alien_tetra.js|s/BOW = ownCol(o, "#F4C95D")/BOW = ownCol({}, "#F4C95D"), BAD = o.col.x/|an alien breaks without an owner colour
scenes/station.js|s/  demoCast: \[/  castDemo: [/|the station's demo cast stay animals
config.js|s/const cast = !raw.people \&\& /const cast = /|a cast someone chose is recast as aliens
creatures/index.js|s/  alienGloop, alienTetra, alienZib, alienRock,/  alienGloop, alienTetra, alienRock,/|Zib dropped from the registry
creatures/alien_rock.js|s/tg: 2.55, editor: true, sleeps: true,/tg: 2.55, editor: true,/|Boulder does not say it sleeps
creatures/alien_gloop.js|s/var sl = M.sleep .. 0, aw = 1 - sl;/var sl = 0, aw = 1 - sl;/|Gloop has no sleeping pose
creatures/alien_zib.js|s/^  anim: function (t, p, time, M) {/  anim: function (t, p, time, M) { return;/|Zib floats stock still, moving or not
creatures/alien_tetra.js|s/var breathe = sl \* (0.05 + 0.014 \* Math.sin(time \* 1.3))/var breathe = sl * 0.05/|Tetra stops breathing in its sleep
creatures/cat.js|s/id: "cat", label: "Cat"/id: "alien_cat", label: "Cat"/|an animal takes the alien_ prefix
config.js|s#!/^sensor#!/^[a-z_]*#|a timetable from any domain is accepted
config.js|s/if (owner) { if (!owner\[k\]) owner\[k\]/if (owner) { if (false) owner[k]/|v1.1.0 school sensors are not copied onto their owner
config.js|s/      warnOnce("sensors." + k/      void ("sensors." + k/|a missing schoolWho owner does not warn
extras.js|s/if (until != null \&\& t >= until)/if (false)/|an announcement never expires
extras.js|s/list.indexOf(n\[1\].trim().toLowerCase()) >= 0)/list.indexOf(n[1].trim().toLowerCase()) >= -1)/|any word before a colon reads as who it is from
extras.js|s/raw === "unknown"/raw === "nope"/|an unknown announcement shows the word unknown
extras.js|s/return { status: "unavailable", reason: why, items: \[\], bad: 0 };/return { status: "ok", reason: why, items: [], bad: 0 };/|a missing due sensor reads as nothing due
extras.js|s/\(if (!label .. !at) {\) bad++; return; }/\1 return; }/|due items that do not parse vanish silently
extras.js|s/return a.sort - b.sort/return b.sort - a.sort/|due items sort latest first
extras.js|s/it.kind === "today" .. it.sort <= cap/true/|the row in the sky shows items days away
extras.js|s/if (it.at <= t) {/if (it.at < t - 1e12) {/|an overdue item reads as due later
extras.js|s/const x = Date.parse(s.replace(" ", "T"));/const x = Date.parse(s.replace(" ", "T").slice(0, 19));/|a due time's offset is dropped and its clock read as local
extras.js|s/if (v >= th.from) color = th.color;/if (v > th.from) color = th.color;/|a value on a threshold does not take its colour
extras.js|s/door ? (on ? "open" : "closed")/door ? (on ? "on" : "off")/|a door reads on and off
extras.js|s/ .. s === "unknown"//|an unknown tile shows the word unknown
extras.js|s/if (v.length > MAX_TILES)/if (v.length > 9)/|five tiles are accepted
extras.js|s/domain === "binary_sensor" ? "door"/domain === "binary_sensor" ? "flask"/|a binary sensor tile gets the wrong default icon
extras.js|s/Math.max(0, Math.min(1, (v - tile.min)/Math.max(0, Math.min(9, (v - tile.min)/|a tile's level runs past full
extras.js|s/return s.from + " " + /return s.from + ":" + /|the editor's threshold text changes shape
config.js|s/out.due = normDue(raw);/out.due = normDue(raw) ? normDue(raw) : { entity: "sensor.due", attribute: "items" };/|a v1.5.1 config grows a due row
crier.js|s/t - a.at > lateMs/t - a.at > lateMs * 1e9/|a message from hours ago walks the crier out at load
crier.js|s/  if (a.key === seen.key) return { act: "same", a: a };//|the same message rings again every second
crier.js|s/const back = seen.out \&\& seen.text === a.text;/const back = false;/|Home Assistant coming back from unavailable walks the crier out again
crier.js|s/if (a.at \&\& seen.at \&\& a.at < seen.at)/if (false)/|a slow, older reading starts the crier again
crier.js|s/if (state === undefined) return { act: "wait" };/if (state === undefined) state = null;/|the first reading is used up before hass arrives
crier.js|s/C.done = C.ann.key; C.st = "rollup";/C.st = "rollup";/|the crier comes straight back out for the message it just read
crier.js|s/else if (half \&\& C.t <= C.hold \/ 2) ring(C, 1, false);//|no second ring half way through the hold
crier.js|s/const on = flag(raw, keys\[0\], true)/const on = flag(raw, keys[0], false)/|the crier is off unless asked for
crier.js|s/clear = flag(raw, keys\[2\], false)/clear = flag(raw, keys[2], true)/|a test tap clears the entity by default
crier.js|s/if (clear \&\& CLEARABLE.indexOf/if (false \&\& CLEARABLE.indexOf/|a sensor is set up to be cleared
crier.js|s/return Math.max(20, Math.min(60,/return Math.max(2, Math.min(60,/|a short message is gone before anyone reads it
crier.js|s/    if (lines.length \* lh > maxH) continue;//|a long message runs off the bottom of the scroll
crier.js|s/    while (w.length > 1 \&\& measure(w) > maxW) {/    while (false) {/|a long word runs off the side of the scroll
crier.js|s/return !!C \&\& C.key === key \&\& C.done !== key/return !!C \&\& C.key === key/|the banner stays hidden after the crier has read it out
config.js|s/out.crier = normCrier(raw, out.announcement);/out.crier = normCrier(raw, { entity: "input_text.x", title: "" });/|a config with no announcement grows a crier
scenes/meadow.js|s/face: -1, top: R + 12/face: 1, top: R + 12/|the meadow's scroll hangs off the right edge
scenes/seaside.js|s/{ x: Math.round(sf.x + 30), y: Math.round(sf.y + 18) }\], face: 1/{ x: G.pool.x, y: G.pool.y }], face: 1/|the seaside crier stands in the rock pool
scenes/station.js|s/look: { col: "#9BE3C8", hat: "antennae" }/look: { col: "#9BE3C8", hat: "helmet" }/|the herald wears a hat the sprite cannot draw
scenes/forest.js|s/y: Math.round(G.H \* 0.8) }\], face: 1 };/y: Math.round(G.H * 1.2) }], face: 1 };/|the forest crier walks off the bottom of the card
scenes/winter.js|s/  crier: function () {/  krier: function () {/|the winter village has no crier
letters.js|s/const p = s.indexOf(/const p = s.lastIndexOf(/|a per-person letter splits on the last bar
letters.js|s/  if (s === "unknown") s = "";//|a helper that never held a letter reads as a letter
letters.js|s/  if (s === "unavailable") return/  if (false) return/|an unavailable helper reads as a letter
letters.js|s/function trim(s) { return String(s).replace(EDGE, ""); }/function trim(s) { return String(s).trim(); }/|the card trims more than the panels do
letters.js|s/"From " + from + ": "/"from " + from + ": "/|the card's copy drifts from the script's
letters.js|s/const a = Array.from(s);/const a = s.split("");/|the copy is cut by UTF-16 units, not characters
letters.js|s/return book.mirrors.indexOf(trim(text)) >= 0;/return false;/|the bridge's copy shows as a second letter
letters.js|s/const into = cur .. twin;/const into = cur;/|a copy seen first stays as a second envelope
letters.js|s/if (cur) { drop(book, cur); out.drop.push(cur); }//|a letter read on a panel stays on the wall
letters.js|s/if (cur .. twin) { drop(book, twin); out.drop.push(twin); }//|a stale copy stays out next to the new letter
letters.js|s/if (book.seen\[o.entity\] === key) return;//|the same letter arrives again every poll
letters.js|s/  if (sharedId .. sharedState/  if (false \&\& sharedState/|reading leaves the copy in the shared helper
letters.js|s/if (h .. h !== L .. (L.src .. h.src)) continue;//|a second per-person letter is handed over on top of the first
letters.js|s/if (p.kind === "unavailable") { out.bad.push/if (p.kind === "unavailable") { out.bad.slice/|an unavailable helper is not reported
config.js|s/  if (!\/^(input_text/  if (false \&\& !\/^(input_text/|a sensor is accepted as a letter helper
config.js|s/if (twin) throw/if (false) throw/|two people share one letter helper
config.js|s/if (p.letter .. p.letter === out.sensors.letter)/if (false)/|a person's helper can be the postie's
config.js|s/let bdays = calendarMode ? raw.dates .. raw.dates.birthdays :/let bdays = calendarMode ? (raw.dates ? out.dates.birthdays : {}) :/|dates without birthdays brings the demo cast's to a cast with calendars
config.js|s/if (!md .*MONTH_DAYS\[+md\[1\] - 1\])/if (false)/|a birthday with a year in it is accepted
config.js|s/+md\[2\] > MONTH_DAYS\[+md\[1\] - 1\]/+md[2] > 31/|02-30 is accepted as a birthday
config.js|s/birthday\/.test(id); });/birthday\/.test(id) + 1; });/|the first-run stub hands every calendar out
config.js|s/{ weather: weather, week: null }/{ weather: weather }/|with no calendar handed out, demo off reads sensor.family_week
config.js|s/sensors: cals.length ? { weather: weather, week: null } : { week: null } }/sensors: cals.length ? { weather: weather, week: null } : {} }/|demo off with no calendars in Home Assistant saves the demo birthdays as real ones
config.js|s/(c.demo !== true \&\& s.week === undefined)/c.demo !== true/|demo off before a calendar is picked saves the demo birthdays as real ones
data.js|s/new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)), out = \[\]/new Date(+d + 864e5)), out = []/|the Next line skips tomorrow on the eve of the clocks going forward
card.js|s/^\(.fd.compact #next {.*\)-webkit-line-clamp: 2;/\1/|a long Next line runs down over the village on a narrow card
data.js|s/  var up = once(events.filter(\(.*\)));$/  var up = events.filter(\1);/|a parents evening on two calendars is put down to one parent on the day
engine/engine.js|s/if (!SETTLING \&\& !(HELD \&\& e.detail)) closeCard(); }/if (!SETTLING) closeCard(); }/|a finger held on a creature and lifted over Done closes the card unread
engine/engine.js|s/if (!((SETTLING .. HELD) \&\& e.detail) \&\& e.target/if (!(SETTLING \&\& e.detail) \&\& e.target/|a finger held on a creature and lifted over Got it clears the letter
engine/engine.js|s/{ HELD = false; if (!SETTLING/{ if (!SETTLING/|after a tap on a creature, no tap on Done ever closes its card
engine/engine.js|s/^    if (e.key === "Enter" \&\& e.repeat) .*$//|Enter held down opens the card and then presses Done
engine/engine.js|s/    if (openThing .. SHUT) return;$/    if (openThing) return;/;s/if (openThing \(..\) OPENING .. SHUT) return;/if (openThing \1 OPENING) return;/|the second tap on Done opens the card of whoever stands behind it
engine/engine.js|s/setTimeout(function () { SHUT = 0; }, 400)/1/|once a card has shut, no tap opens another
editor.js|s/if (bd) c.dates = /if (false) c.dates = /|a birthday typed in the editor is never written
editor.js|s/if (has(bdays, from)) {/if (false) {/|a rename in the editor orphans the birthday
editor.js|s/if (ann .. ann.indexOf(from) >= 0)/if (false)/|a rename in the editor orphans the anniversary entry
editor.js|s/shown.key = prev\[i\] .. people.some/shown.key = false \&\& people.some/|a name typed through another person's shows and carries their birthday
editor.js|s/key = to !== from .. !taken(to) .. !taken(from) ? to : from/key = to !== from ? to : from/|a name typed through another person's takes their birthday
editor.js|s/ : ownDates(c, people) ? {} : DEFAULTS.dates.birthdays;/ : {};/|renaming a v1.0.0 default person orphans the demo birthday
editor.js|s/, i === n - 1 .. n > 1), function (d)/, false), function (d)/|the household's row asks adult or kid, school and accessories
editor.js|s/if ("accessories" in d) {/if (true) {/|an edit to the household drops the accessories YAML gave it
editor.js|s/if ("role" in d) {/if (true) {/|an edit to the household drops the adult flag YAML gave it
post.js|s/export const POST_GATE = 0.35;/export const POST_GATE = 0.3;/|the hint's gate drifts from the postie's
post.js|s/  if (h < 7.5) return 7.5 - h;/  if (h < 7.5) return 7.4 - h;/|the morning curve moves and the post goes at 07:03
post.js|s/function open(m, bed) { return !(sleepCurve(clockAt(m), bed) > POST_GATE); }/function open(m, bed) { return !(sleepCurve(clockAt(m), bed) > POST_GATE + 0.01); }/|the hint's gate is a hair looser than the postie's
post.js|s/ + (m >= hrs.closes ? " tomorrow" : "");/ + (m > hrs.closes ? " tomorrow" : "");/|the cut-off minute itself says today
post.js|s/  if (!waiting) return "";//|the hint shows with nothing waiting
post.js|s/  if (open(m, bed) .. hrs.opens >= 1440) return "";/  if (hrs.opens >= 1440) return "";/|the hint stays up while the post is going
post.js|s/return { getHours: function () { return Math.floor(m \/ 60); }/return { getHours: function () { return Math.round(m \/ 60); }/|the clock is read to the nearest hour
post.js|s/export function postBadge(letter) { return !!letter .. !letter.gone; }/export function postBadge(letter) { return !!letter; }/|a letter taken back keeps its badge
post.js|s/export function badgeSpot(x, y) { return { x: x + 1, y: y + 19, r: 13 }; }/export function badgeSpot(x, y) { return { x: x + 24, y: y + 19, r: 13 }; }/|the badge covers the name
engine/engine.js|s/^import { sleepCurve, postHint, postBadge, badgeSpot } from "..\/post.js";/import { postHint, postBadge, badgeSpot } from "..\/post.js"; function sleepCurve(d, bed) { return 0; }/|the engine keeps its own copy of the curve
engine/engine.js|s/var txt = postHint(d, PARTY ? 21.5 : 20.5, LETTER.queue.length);/var txt = postHint(d, 20.5, LETTER.queue.length);/|the hint forgets a party night's later bedtime
engine/engine.js|s/nightness > 0.35 \(..\) POSTIE.busy) return;/nightness > 0.4 \1 POSTIE.busy) return;/|the postie keeps other hours than the hint says
engine/engine.js|s/if (!LETTER.queue.length \(..\) nightness > 0.35) return;/if (!LETTER.queue.length \1 nightness > 0.45) return;/|the airmail keeps other hours than the hint says
engine/engine.js|s/if (postBadge(t.letter)) {/if (t.letter) {/|the tags draw the badge on their own rule
scenes/meadow.js|s/  postbox: function (S) { var p = S.lay.post; return { x: p.x + 57, y: S.lay.B - 32 }; },/  postbox: function (S) { return { x: S.W \/ 2, y: 20 }; },/|the meadow's hint points at the sky
scenes/winter.js|s/  postbox: function () { var p = G.postbox; return { x: p.x, y: p.y - 36 }; },/  postbox: function () { var p = G.postbox; return { x: p.x, y: NaN }; },/|the winter postbox is nowhere
scenes/winter.js|s/  postbox: function () {/  postbox: 3, xx: function () {/|a postbox that is not a function
data.js|s/if (!ok.length) throw new Error("no calendar answered/if (false) throw new Error("no calendar answered/|every calendar failing reads as an empty week
popup.js|s/: calHealth !== "ok" ? "Calendar unavailable" : "Free today";/: "Free today";/|a failed load's summary says Free today
popup.js|s/: calHealth !== "ok" ? "Calendar unavailable, so this card/: false ? "Calendar unavailable, so this card/|a failed load's Today reads as nothing on
popup.js|s/if (data.error) foot.push(/if (false) foot.push(/|the foot does not name a failed load
popup.js|s/if (calBad.length) foot.push(/if (false) foot.push(/|the foot does not name the calendar that failed
calendar.js|s/? "failed" : "ok";/? "ok" : "ok";/|one of a person's calendars down reads as a free day
data.js|s/d - data.weekAt > WEEK_STALE) st = /d - data.weekAt > 10 * WEEK_STALE) st = /|a week hours old is not flagged stale
popup.js|s/(raw ? what : esc(what))/(raw ? what : what)/|card rows stop escaping titles
data.js|s/e.who + ", ") + esc(e.what); }/e.who + ", ") + e.what; }/|the Next line stops escaping titles
engine/engine.js|s/if (s \&\& String(s.state) !== l.was) return;//|closing a card empties a shared letter that landed while it was up
engine/engine.js|s/if (!s .. String(s.state) !== c.expect) return;/if (!s) return;/|closing a card empties a per-person letter that landed while it was up
engine/engine.js|s/return h.callService("input_text", "set_value", { entity_id: SENSORS.letter, value: "" });/return;/|closing a card never empties the shared helper
engine/engine.js|s/window.cancelAnimationFrame(RAF);//|stop() leaves the frame queued
engine/engine.js|s/if (!STOPPED) RAF = window.requestAnimationFrame(f);/RAF = window.requestAnimationFrame(f);/|a frame that runs after stop() queues another
engine/engine.js|s/TIMERS.forEach(function (id) { window.clearInterval(id); });//|stop() leaves the polls running
data.js|s/else if (data.holidaysErr) st = /else if (false) st = /|a failed holiday fetch is not on the status line
data.js|s/if (newest("hol", gen)) put({ holidaysErr: /if (newest("hol", gen)) put({ holidays: [], holidaysErr: /|a failed holiday fetch drops the last list
data.js|s/    .then(function (evs) { return evs.filter(/    .catch(function () { return []; }).then(function (evs) { return evs.filter(/|holidays() swallows its own failure
card.js|s/    this._stop(); this._run();/    this._run();/|a new config leaves the old engine running
engine/engine.js|s/    READING = { t: t, l: l, tap: tap,/    l.was = sh \&\& sh.state != null ? String(sh.state) : null; READING = { t: t, l: l, tap: tap,/|a shared letter is cleared against what the helper held when its card opened
calendar.js|s/  if (!data .. !data.gotAt) return "loading";//|a card opened before the first load says Free today
popup.js|s/: calHealth === "loading" ? "Loading the week" : /: /|a loading card's summary says Calendar unavailable
data.js|s/  else if (!data.gotAt \&\& !o.demo) st = "Loading the week";//|the status line never says the week is loading
data.js|s/var CAL_WAIT = 20000;/var CAL_WAIT = 2e9;/|a calendar that never answers holds the week forever
data.js|s/var rest = Promise.all(\[extra, school, opt(SENSORS.kit), opt(SENSORS.sun), opt(SENSORS.weather)\])/var rest = week.then(function () { return Promise.all([extra, school, opt(SENSORS.kit), opt(SENSORS.sun), opt(SENSORS.weather)]); })/|the weather and school wait for the week
data.js|s/if (today() \&\& newest("week", gen)) put({ error: /if (today() \&\& newest("week", gen)) put({ events: [], error: /|a failed reload throws away the last good week
data.js|s/calFailed: wk.failed, error: null, gotAt/calFailed: wk.failed, gotAt/|a good load after a failed one leaves "Can't load the week" up until the page reloads
editor.js|s/else p.calendar = cal.length === 1 ? cal\[0\] : cal;/else p.calendar = cal[0];/|the editor writes only the first of two calendars
engine/engine.js|s/  function setTimeout(f, ms) { var id = window.setTimeout(/  function setTimeoutX(f, ms) { var id = window.setTimeout(/|the engine's timeouts are not its own, so stop() cannot clear them
engine/engine.js|s/      TOUTS.splice(0).forEach(function (id) { window.clearTimeout(id); });//|stop() leaves the auto-close and a tap's open waiting
engine/engine.js|s/      if (CAUDIO) { var ac = CAUDIO;/      if (false) { var ac = CAUDIO;/|stop() leaves the bell's AudioContext open
engine/engine.js|s/      FETCHES.splice(0).forEach(function (ac) { ac.abort(); });//|stop() leaves the office fetch running with no deadline
engine/engine.js|s/^    if (offline()) return;$//|disconnected, the polls read the cached states and stamp them fresh
engine/engine.js|s/if (!off) { load(); loadLive(); loadMusic(); }/if (!off) {}/|back from a lost connection the card waits for the next poll
data.js|s/  else if (o.offline) st = /  else if (false) st = /|a lost connection to Home Assistant is not on the status line
engine/engine.js|s/function (patch, retag) { if (STOPPED) return; /function (patch, retag) { /|a calendar answer that lands after stop() is published into the stopped engine
engine/engine.js|s/^      if (openThing .. openThing.person) openCard(openThing, false, true); });/      });/|a card opened while its week is loading says Loading the week after the week lands
data.js|s/if (!today() .. !newest("week", gen)) return;/if (!newest("week", gen)) return;/|a week asked for before midnight that lands after it is shown as today's
data.js|s/function newest(k, gen) { if (gen < SHOWN\[k\]) return false;/function newest(k, gen) {/|a slow load that lands last replaces a newer week
engine/engine.js|s/if (HUD_DAY \&\& HUD_DAY !== ymd(d)) { load(); /if (HUD_DAY \&\& HUD_DAY !== ymd(d)) { /|midnight waits for the five-minute reload
engine/engine.js|s/{ load(); if (openThing \&\& openThing.person) openCard(openThing, false, true); }/{ load(); }/|an open card keeps yesterday's Today after midnight
engine/engine.js|s/    if (again) { if (READING \&\& READING.t === t) letter = READING.l; }/    if (false) {}/|the midnight redraw reads the letter again and clears it
data.js|s/tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);/tm = new Date(t.getTime() + 864e5);/|Tomorrow is 24 hours on, wrong on the eve of a clock change
engine/engine.js|s/    var plan = letterRead(BOOK, l, SENSORS.letter, sh);/    var plan = l.src ? letterRead(BOOK, l, SENSORS.letter, sh) : null;/|a read shared letter stays in the book and swallows a later letter
engine/engine.js|s/if (list.length > 20) list.splice(0, list.length - 20);//|the histories grow for as long as the panel runs
data.js|s/". Showing " + (ymd(at) === ymd(d) ? "" : dayWord(ymd(at), d) + " ") +/". Showing " +/|an overnight outage's Showing time has no day
data.js|s/return w === "Today" .. w === "Tomorrow" ? w.toLowerCase() : w;/return w.toLowerCase();/|the status line lower-cases a day: "Showing mon 26"
engine/engine.js|s/^    update(dt);$//;s/if (!REDUCED .. ms - lastPaint >= REDUCED_PAINT) { lastPaint = ms; /&update(dt); /|reduced motion stops the world between paints, not just the picture
engine/engine.js|s/REDUCED_PAINT = 10000;/REDUCED_PAINT = 4000;/|reduced motion repaints every four seconds
engine/engine.js|s/REDUCE_MQ.addEventListener("change", readReduced)/REDUCE_MQ.addEventListener("change", function () {})/|turning reduced motion on or off needs a reload
engine/engine.js|s/REDUCE_MQ.removeEventListener("change", readReduced)/REDUCE_MQ.removeEventListener("change", function () {})/|stop() keeps listening to the reduced motion preference
engine/engine.js|s/else if (REDUCE_MQ.addListener) REDUCE_MQ.addListener(readReduced);//|Chrome 87 never hears the reduced motion preference change
engine/engine.js|s/at = REDUCED \&\& t.seen ? t.seen : seenAt(t)/at = seenAt(t)/|under reduced motion a tap aims at where the creature is, not where it was painted
engine/engine.js|s/      if (REDUCED) fam.forEach(function (t) { t.seen = seenAt(t); }); }/      }/|under reduced motion nothing records where a creature was painted
engine/engine.js|s/    if (DEMO) { DATA = demoData(); DATA.events = byStart(DATA.events); refreshTags(); return; }//|the demo asks Home Assistant for a week it does not have
engine/engine.js|s/closeTimer = setTimeout(autoClose, 60000)/closeTimer = setTimeout(closeCard, 60000)/|the card closing itself clears an unread letter
engine/engine.js|s/  \$("card").addEventListener("pointerdown", function () { if (openThing) armClose(); });//|a tap inside the card does not start its minute again
engine/engine.js|s/  \$("card").addEventListener("keydown", function () { if (openThing) armClose(); });//|scrolling the card from the keyboard does not start its minute again
card.js|s/<div id="lists" tabindex="0" /<div id="lists" /|the card's lists take no focus, so a keyboard cannot scroll a long card
engine/engine.js|s/)) BOOK.live.push(r.l);/)) void 0;/|a letter kept by the auto-close is left out of the book, so a panel's Done cannot take it back
engine/engine.js|s/      if (!stillHeld(r.l)) { r.t.letter = null; r.l.gone = true; }/      if (false) {}/|the card closing itself brings back a letter read on a panel while it was up
engine/engine.js|s/String(s.state).trim() !== "";$/true;/|the card closing itself keeps a shared letter cleared elsewhere
data.js|s/var xr = readExtra(s\[0\] ? s\[0\].attributes : null);/var xr = { data: s[0] ? s[0].attributes : null, bad: [] };/|the engine hands sensors.extra to the cards unchecked, and schools as a string stops the HUD
popup.js|s/  if (data.extraBad \&\& data.extraBad.length) return "School info unreadable/  if (false) return "School info unreadable/|school info in the wrong shape is left out without a word on the cards
school.js|s/const kept = v.map(each).filter(function (x) { return x != null; })/const kept = v.slice()/|an entry of sensors.extra in the wrong shape is kept
school.js|s/if (!Array.isArray(v)) { bad.push(key + " is not a list"); return \[\]; }/if (!Array.isArray(v)) return [];/|a part of sensors.extra that is not a list is dropped without a word
calendar.js|s/for (let day = sd < first ? first : sd; day <= ed /for (let day = sd < first ? first : sd; day <= (sd < first ? first : sd) /|an event is listed on its first day only
calendar.js|s/(allDay .. MIDNIGHT.test(end))/(MIDNIGHT.test(end))/|an all-day event's end date counts as one of its days
calendar.js|s/(allDay .. MIDNIGHT.test(end))/(allDay)/|a timed event ending at 00:00 covers the next day too
calendar.js|s/at: "until " + end.slice(11, 16)/at: s.slice(11, 16)/|the morning after a night shift reads the time it started
calendar.js|s/const until = !atMidnight \&\& /const until = /|a day covered to its end by an event ending at 00:00 reads until 00:00
calendar.js|s/  if (evs.length \&\& !read) throw/  if (false) throw/|a calendar answer with no readable event reads as a free week
popup.js|s/  if (calHealth === "ok" \&\& data.weekAt \&\& v.now - data.weekAt > WEEK_STALE) calHealth = "stale";//|a v1.0.0 week hours old reads Free today on an empty day
popup.js|s/var flags = house ? /var flags = name === "House" ? /|a household not called House loses its flags
popup.js|s/    return house .. v.config.sourceOwner/    return name === "House" ? true : v.config.sourceOwner/|a household not called House loses the sources that could not be checked
data.js|s/esc(e.who === household ? ""/esc(e.who === "House" ? ""/|the Next line names a household not called House
data.js|s/  if (all.length) out.push(line(up.length.*$//|bin day is not under the date on the day
data.js|s/  if (!up.length \&\& show.length) out.push(line("Tomorrow: ".*$//|a day with nothing left does not say what is on tomorrow
data.js|s/return e.day === tm \&\& !e.cont; }/return e.day === tm; }/|the second day of a trip is news under the date
data.js|s/      else if (was.who !== e.who) was.who = household;/      else if (false) return;/|an event on two people's calendars is put down to one of them
engine/engine.js|s/if (openThing .. OPENING \(..\) SHUT) return;/if (openThing \1 SHUT) return;/|a double tap opens the card twice and clears the letter unread
engine/engine.js|s/if (!SETTLING \&\& e.target === \$("scrim")) closeCard();/if (e.target === $("scrim")) closeCard();/|the second tap of a slow double tap closes the card on a letter nobody has read
engine/engine.js|s/if (!((SETTLING .. HELD) \&\& e.detail) \&\& e.target/if (!(HELD \&\& e.detail) \&\& e.target/|the second tap of a slow double tap is taken for Got it
engine/engine.js|s/if (!((SETTLING .. HELD) \&\& e.detail) \&\& e.target/if (!SETTLING \&\& e.target/|Tab to Got it and Enter, straight after opening a card, does nothing
engine/engine.js|s/if (!SETTLING \&\& !(HELD \&\& e.detail)) closeCard(); }/if (!(HELD \&\& e.detail)) closeCard(); }/|the second tap of a slow double tap is taken for Done
engine/engine.js|s/setTimeout(function () { SETTLING = 0; }, SETTLE);/setTimeout(function () {}, SETTLE);/|a card a tap opened never closes again
engine/engine.js|s/ + "." + ymd(now()) : "";.*$/ : "";/|the plane still says Tomorrow after midnight
engine/engine.js|s/    POSTIE.busy = false; POSTIE.letter = null;$//|a resize with the postie out stops the post until a reload
engine/engine.js|s/    if (POSTIE.letter .. !POSTIE.letter.gone) LETTER.queue.unshift(POSTIE.letter);$//|a resize loses the letter the postie was carrying
engine/engine.js|s/LETTER.queue.unshift(run.letter); POSTIE.letter = null; return; }/LETTER.queue.unshift(run.letter); return; }/|a letter taken back at dusk is delivered twice after a resize
engine/engine.js|s/run.st = "back"; POSTIE.letter = null;$/run.st = "back";/|a delivered letter is delivered again after a resize
editor.js|s/return calendarCast(people) .. !v1Cast(c); }/return calendarCast(people); }/|renaming the demo cast saves the demo birthdays as real ones
config.js|s/if (bdays === DEFAULTS.dates.birthdays \&\& !v1Cast(raw)) {/if (false) {/|the renamed demo counts down to people who are not in it
data.js|s/if (tt \&\& tt.status === "ok" \&\& tt.lessons.length) return true;/if (tt \&\& tt.status === "ok") return true;/|a timetable day with no lessons sends the child to school
popup.js|s/    if (lunchFor(v, name, x).status !== "closed" .*$/    return x; }/|a Friday's next lunch is a closed Monday, not Tuesday's menu
engine/engine.js|s/ e.cont .. !e.start) continue;/ !e.start) continue;/|the day after a late shift walks the creature out at the time it started
engine/engine.js|s#if (e.day !== td .. e.cont) continue;     // a party#if (e.day !== td) continue;     // a party#|a birthday party that ran past midnight is on again the next day
engine/engine.js|s/var e = DATA.events\[i\]; if (e.day !== td .. e.cont) continue;$/var e = DATA.events[i]; if (e.day !== td) continue;/|a friend's party that ran past midnight fills the house again the next day
engine/engine.js|s#      if (e.cont) continue;  *// the second day of a trip#      // the second day of a trip#|the banner's next thing on is the second day of a trip
data.js|s/return a.day < b.day ? -1 : a.day > b.day ? 1 : rank(a) - rank(b) .. new Date(a.start) - new Date(b.start);/return new Date(a.start) - new Date(b.start);/|the week sorts by start alone, so the morning after a shift sorts back to the day it began
editor.js|s/: p.look .. LOOKS\[i % 6\],/: p.look ? p.look : "crow",/|an edit turns a look-less person into a crow
popup.js|s/calHealth === "ok") calHealth = "none";/false) calHealth = "none";/|a person with no calendar reads Free today
data.js|s/  else if (L.clearErr) st = /  else if (false) st = /|a letter that could not be cleared is not on the status line
data.js|s/  else if (o.annErr) st = /  else if (false) st = /|an announcement that could not be cleared is not on the status line
data.js|s/  if (inTerm) return true;/  if (inTerm) return null;/|a day in term reads as cannot tell, so nobody goes to school on term dates alone
popup.js|s/sum = !weekday(d) ? "Weekend" :/sum = false ? "Weekend" :/|the School card counts who is at school at the weekend
popup.js|s/"Letter from " + esc(l.from) + " cleared."/"Letter from " + l.from + " cleared."/|the cleared letter's line stops escaping who it was from
popup.js|s/  else sum = live ? label : "Printer not reachable";/  else sum = label;/|a printer that stopped answering reads as its last status on the workshop card
engine/engine.js|s/    if (e.key === "Escape" .. e.key === "Esc") { e.preventDefault(); e.stopPropagation(); closeCard(); return; }//|Escape does not close the card
engine/engine.js|s/    if (e.key === "Escape" .. e.key === "Esc") { e.preventDefault(); e.stopPropagation(); closeCard(); return; }/    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $("scrim").classList.remove("open"); openThing = null; return; }/|Escape hides the card without clearing the letter as Done does
engine/engine.js|s/^    \$("done").focus({ preventScroll: true });$//|opening a card leaves focus where it was, not on Done
engine/engine.js|s/^    \$("done").focus({ preventScroll: true });          \/\/ Got it is about to go.*$//|Got it takes focus out of the dialog with it
engine/engine.js|s/if (o .. o.isConnected !== false .. o.focus) o.focus({ preventScroll: true });/if (false) {}/|closing a card does not hand focus back to the button that opened it
engine/engine.js|s/^    else if (a .. a.blur) a.blur();$//|closing a card opened by a tap leaves focus on a hidden Done
card.js|s/opacity: 0; visibility: hidden;/opacity: 0;/|the closed popup is only see-through, so Tab lands on its Done
card.js|s/<div id="status" role="status">/<div id="status">/|the status line is not spoken when it changes
card.js|s/^#done:focus { outline: none; }$//|Done keeps the browser's blue ring after a tap
engine/engine.js|s/    if (\$("status").textContent !== stl) \$("status").textContent = stl;/    $("status").textContent = stl;/|the status line is written every second, so a reader says it every second
engine/engine.js|s/        b.addEventListener("click", function () { keyAct(w.k); });//|the key buttons do nothing
engine/engine.js|s/ + (postBadge(t.letter) ? ", letter waiting" : "")//|a person's button does not say a letter is waiting
engine/engine.js|s/label: t.person.name + onToday(todayFor(t.person.name).length)/label: t.person.name/|a person's button does not say how many things are on today
engine/engine.js|s/if (h.robot ? ROBOT .. VIEW.office : VIEW\[id\])/if (h.robot ? ROBOT \&\& VIEW.office : false)/|a landmark with a view has no button
engine/engine.js|s/      tl.addEventListener("click", function (e) { activity();/      tl.addEventListener("pointerdown", function (e) { activity();/|a status tile acts on pointerdown, so Enter on it does nothing
engine/engine.js|s/      an.addEventListener("click", function () { activity();/      an.addEventListener("pointerdown", function () { activity();/|the banner acts on pointerdown, so Enter on it does nothing
engine/engine.js|s/      an.setAttribute("role", "status");//|a new announcement is not read out
engine/engine.js|s/return '<button type="button" class="tile'/return '<div class="tile'/|a status tile is a div that Tab never reaches
card.js|s/border-style: dashed; color: #55555E; }/border-style: dashed; color: #6E6E78; }/|an unavailable tile's text is 3.9:1 on its grey
card.js|s/.tile .tl { display: block; font: 500 13px\/16px/.tile .tl { display: block; font: 500 11px\/14px/|a tile's label stays at 11 px
engine/engine.js|s/WRAP.classList.toggle("compact", W < 1100);/WRAP.classList.toggle("compact", false);/|under 1100 px the countdowns and the banner stay squeezed between the clock and the tiles
engine/engine.js|s/ refreshKeys(); layHud();/ refreshKeys();/|nothing moves the rows under the clock on a narrow card
engine/engine.js|s/^    CD_KEY = ""; XS.dueKey = null; .*$//|the countdown chips are fitted once a day, never on a resize
engine/engine.js|s/if (SCENE.ambient) SCENE.ambient.setup(SV); hud(); },/if (SCENE.ambient) SCENE.ambient.setup(SV); },/|a resize leaves the HUD in the old layout until the next tick
engine/engine.js|s/    cn.style.top = narrow ? foot(\$("hud")) + 6 + "px" : "";/    cn.style.top = "";/|on a phone the tiles stay on the clock
engine/engine.js|s/    if (W < 700) WRAP.classList.add("narrow");/    if (W < 640) WRAP.classList.add("narrow");/|between 640 and 700 px the tiles stay beside a long date and run into it
card.js|s/justify-content: center; pointer-events: none; }/justify-content: center; }/|the banner's whole row takes taps, so a tag beside the banner cannot be tapped
data.js|s/  if (o.demoInHa) st = DEMO_IN_HA;/  if (false) st = DEMO_IN_HA;/|the demo in a real dashboard has a clear status line, so nothing says it is the demo
popup.js|s/  if (v.demoInHa) foot.push(.*$/  if (false) {}/|the demo in a real dashboard says nothing about it on the cards
popup.js|s/^  else {$/  {/|the demo in a real dashboard still says Calendars checked on a person's card
popup.js|s/^  else if (ex.checked_at) foot.push(checkedAt(ex));$/  if (ex.checked_at) foot.push(checkedAt(ex));/|the demo in a real dashboard still says School info checked on the School card
engine/engine.js|s/demoInHa: DEMO .. !!HA.hass()/demoInHa: DEMO/|the demo page with no Home Assistant says Demo data too, and the docs' screenshots change
card.js|s/margin-top: 6px; max-width: 300px; margin-left: auto; }/margin-top: 6px; }/|a long status line runs left into the countdown chips
editor.js|s/this._forms.liveBtn.disabled = !hasSource;/this._forms.liveBtn.disabled = false;/|Switch to live calendars is clickable with no calendar picked
editor.js|s/delete c.demo;/c.demo = true;/|clicking Switch to live calendars leaves demo on
editor.js|s/const houseLook = sc.demoCast ? cast\[cast.length - 1\]/const houseLook = sc.demoCast ? cast[0]/|Match creatures to scene does not put Domo on the household
editor.js|s/this._forms.err.style.display = errMsg ? "block" : "none";/this._forms.err.style.display = "none";/|a config error is hidden in the editor
EOF
echo "ok: all $n sabotaged copies failed the check"
