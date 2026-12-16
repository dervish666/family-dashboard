// The creature registry. Every look a person can be is one entry here, in this order;
// the first six are the default cast's, and the config falls back to them by position,
// so keep them first. A new animal is a module in this folder plus one line below.
//
// A creature module's default export:
//   id, label        the look's name in config and in the editor (a lower-case word; the space
//                    station's aliens are alien_<word>)
//   sprite(o, eyes, k)  draws the whole animal (or, while rig.part is set, one piece) on a
//                    new canvas: { c, ax, ay, k }, anchored at the feet
//   editor           true to offer it in the visual editor's animal list
//   tg               where the name tag sits, in body radii above the feet
// and, for a rigged animal (all but the classic looks):
//   rig: { order, eyesIn, piv, extra? }   the pieces in draw order, the piece that carries
//                    the eyes, each piece's pivot from the feet in body radii, extra pieces
//   anim(t, p, time, M)  [rotation, dx, dy] for piece p this frame (undefined = still).
//                    M.g is the walk (0 to 1), M.idle its opposite, M.sleep 1 once the
//                    family is asleep (the eyes are shut by then; the pose is the module's)
//   sleeps           true when anim() has its own sleeping pose for M.sleep (tests check it)
//   hat              [x, y, tilt] of a party hat, sprite-local, in body radii
//   timers           the habit timers on t that the engine counts down
//   life(t, dt, still, A)   habits: sets timers at random. Nothing here moves a creature.
//   habits(t, dt, A)        longer acts (the crow's shiny, the swimmers' dive)
// tests/check.mjs fails if an entry breaks this shape or a module in this folder is not listed.
import { K, rig, canvas } from "../engine/draw.js";
import { classicSprite } from "./classic.js";
import crow from "./crow.js";
import capybara from "./capybara.js";
import deer from "./deer.js";
import shark from "./shark.js";
import otter from "./otter.js";
import snail from "./snail.js";
import fox from "./fox.js";
import hedgehog from "./hedgehog.js";
import owl from "./owl.js";
import rabbit from "./rabbit.js";
import frog from "./frog.js";
import cat from "./cat.js";
import alienGloop from "./alien_gloop.js";
import alienTetra from "./alien_tetra.js";
import alienZib from "./alien_zib.js";
import alienRock from "./alien_rock.js";
import alienBloom from "./alien_bloom.js";
import alienDome from "./alien_dome.js";

function classic(id, label, editor) { return { id: id, label: label, editor: editor, sprite: classicSprite }; }

export const CREATURES = [crow, capybara, deer, shark, otter, snail, fox, hedgehog, owl, rabbit, frog, cat,
  alienGloop, alienTetra, alienZib, alienRock, alienBloom, alienDome,
  classic("bear", "Bear", true), classic("bunny", "Bunny (classic)", true),
  classic("phones", "Phones", false), classic("curls", "Curls", false), classic("flower", "Flower", false)];

export const CREATURE = {};
CREATURES.forEach(function (c) { CREATURE[c.id] = c; });

// Shared helper modules in this folder that are not creatures themselves.
export const HELPERS = ["index.js", "classic.js", "front.js", "swim.js", "alien.js"];

// o: { r, col, look, ... } a person or a stand-in. Unknown looks (the meadow's grazers,
// foxes and villagers) are classic sprites.
export function creatureSprite(o, eyes, k) {
  var c = CREATURE[o.look];
  return (c ? c.sprite : classicSprite)(o, eyes, k || K);
}

var EYE_STATES = ["open", "shut", "happy", "wide"];
var ALPHA_MASK = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? 0xff000000 : 0x000000ff;
// Draw one piece on a full-size canvas, then keep only its bounds.
// Scans via Uint32Array (one integer per pixel, skipping empty rows from top and bottom)
// so booting a full cast on a slow tablet spends a fraction of the time in getImageData loops.
function cropPart(full) {
  var c = full.c, g = c.getContext("2d", { willReadFrequently: true }), w = c.width, h = c.height;
  var d = g.getImageData(0, 0, w, h).data;
  var x0 = w, y0 = h, x1 = -1, y1 = -1, x, y, row;
  if (d.buffer && (d.byteLength & 3) === 0) {
    var u32 = new Uint32Array(d.buffer, d.byteOffset, d.byteLength >> 2);
    for (y = 0; y < h; y++) {
      row = y * w;
      for (x = 0; x < w; x++) if (u32[row + x] & ALPHA_MASK) { y0 = y; break; }
      if (y0 < h) break;
    }
    if (y0 >= h) return null;
    for (y = h - 1; y >= y0; y--) {
      row = y * w;
      for (x = 0; x < w; x++) if (u32[row + x] & ALPHA_MASK) { y1 = y; break; }
      if (y1 >= 0) break;
    }
    for (y = y0; y <= y1; y++) {
      row = y * w;
      for (x = 0; x < x0; x++) if (u32[row + x] & ALPHA_MASK) { x0 = x; break; }
      for (x = w - 1; x > x1; x--) if (u32[row + x] & ALPHA_MASK) { x1 = x; break; }
    }
  } else {
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
  }
  var out = canvas(x1 - x0 + 1, y1 - y0 + 1); out.getContext("2d").drawImage(c, -x0, -y0);
  return { c: out, ox: x0, oy: y0 };
}
// Bake a person's rig once: every piece cropped to its bounds, the eye piece in four states.
export function bakeRig(p) {
  var C = CREATURE[p.look], D = C && C.rig; if (!D) return null;
  var R = { parts: {}, eyes: {}, ax: 0, ay: 0 };
  D.order.concat(D.extra || []).forEach(function (name) {
    if (name === D.eyesIn) return;
    rig.part = name; var full = C.sprite(p, "open", K); R.ax = full.ax; R.ay = full.ay;
    R.parts[name] = cropPart(full);
  });
  EYE_STATES.forEach(function (e) { rig.part = D.eyesIn; R.eyes[e] = cropPart(C.sprite(p, e, K)); });
  rig.part = null;
  return R;
}

// The habit timers the engine counts down: the common ones, then every creature's own.
export const TIMERS = ["cock", "flickL", "flickR", "chew", "curl", "twitch", "twL", "twR", "flick", "pronk", "graze", "wave", "startle", "gcool", "wcool", "scool"];
CREATURES.forEach(function (c) { (c.timers || []).forEach(function (k) { if (TIMERS.indexOf(k) < 0) TIMERS.push(k); }); });
