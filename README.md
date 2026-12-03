# Family Dashboard

An animated Lovelace card for Home Assistant where each member of your household lives as a creature in a living world — a village meadow, British seaside, snowy winter village, forest camp, or space station. Tap anyone to see their week pulled straight from your Home Assistant calendars.

![The meadow by day, with the band playing and a print on the go](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/meadow.png)

- **Zero YAML to start** — install via HACS, add the card to a Panel view, pick your calendars in the visual editor.
- **Lives with your home** — follows your weather, sleeps at night, throws parties on birthdays and holidays, dances when music plays, and builds 3D prints in the workshop.
- **Built for family walls** — kids walk to school on school days, a postie delivers notes from your phone, a town crier announces new messages, and optional status tiles and due-time chips sit in the sky.
- **Honest when data is missing** — an offline calendar, stale feed, or missing sensor is named clearly instead of pretending it is a quiet day.

| A person's week | Christmas Eve, snowing, bedtime |
|---|---|
| ![Kid 2's card open](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/card.png) | ![The meadow at night in snow](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/night.png) |

> Every screenshot uses the built-in demo cast. No real household data is in this repo.

### Pick your setup level

You only need **Level 1** to use the dashboard. Everything else is optional and can be added later.

| Level | What you get | Effort |
|---|---|---|
| **1. Just the card** *(start here)* | Animated scene, household creatures, live calendars, weather | ~5 mins · UI only, no YAML |
| **2. Optional extras** | Announcements & town crier, postie letters, due times, status tiles, music dancing, 3D printer, per-child school timetable & lunch | Pick entities in the editor (or drop in 1 HA package file) |
| **3. Full wall panel & room panels** | Multi-view frosted-glass tablet dashboard (Home, Lights, Music, Printer) and ESP32 touchscreens for rooms | Copy YAML/ESPHome files (see [Wall panel](#the-rest-of-the-wall-panel) & [Room panels](#room-panels-optional)) |

**Contents:** [Quick start](#quick-start-5-minutes-no-yaml) · [Add optional extras](#add-optional-extras) · [Scenes](#scenes) · [Animals & Aliens](#animals) · [School data](#school-data-per-child) · [Announcements, due times & tiles](#announcements-due-times-and-status-tiles) · [YAML options](#options) · [Wall panel](#the-rest-of-the-wall-panel) · [Room panels](#room-panels-optional) · [Try without HA](#try-it-without-home-assistant) · [Troubleshooting](#troubleshooting) · [Known limits](#known-limits) · [Working on the card](#working-on-the-card)

---

## Quick start (5 minutes, no YAML)

**Requirements:** Home Assistant **2024.11 or later**, [HACS](https://hacs.xyz/), and at least one calendar in Home Assistant (Local Calendar, Google Calendar, CalDAV, iCloud, etc.).

### Step 1: Install via HACS

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=dervish666&repository=family-dashboard&category=plugin)

*(From Home Assistant 2026.11, HACS moves to **Settings → Marketplace**; the button works for both.)*

1. Click the **Open in HACS** button above — or open **HACS → ⋮ menu → Custom repositories**, add `https://github.com/dervish666/family-dashboard` with type **Dashboard**.
2. Search for **Family Dashboard** in HACS and click **Download**. HACS registers `/hacsfiles/family-dashboard/family-dashboard.js` automatically.
3. Reload your browser (or restart the Home Assistant companion app).

<details>
<summary>Manual install (without HACS)</summary>

1. Copy the `dist/` folder from this repo to `config/www/family-dashboard/` on your Home Assistant server.
2. Go to **Settings → Dashboards → ⋮ menu → Resources → Add Resource**.
3. Set URL to `/local/family-dashboard/family-dashboard.js` and Resource type to **JavaScript Module**.
4. Reload your browser.

</details>

### Step 2: Create a full-screen Panel view and add the card

The card is designed to fill the whole screen, so give it its own **Panel** view:

1. Open any dashboard (or create a new one under **Settings → Dashboards → Add Dashboard**).
2. Click the **pencil (Edit)** icon, then **+** to add a new view.
3. Give it a title (e.g. `Family`) and set **View type** to **Panel (1 card)**, then **Save**.
4. Click **Add card** and pick **Family Dashboard**.

### Step 3: Connect your household in the visual editor

The card opens with a **Quick setup** guide at the top and starts on **Demo cast** so you can explore right away. To switch to your own family:

1. **Choose a scene** — pick *Meadow*, *Seaside*, *Winter village*, *Forest camp*, or *Space station*. Click **Match creatures to scene** if you want your household's creatures updated to suit that scene (for example, the six aliens on the space station).
2. **Set up People** — rename each entry, remove extras or click **Add person**, pick each person's creature, colour, birthday (`MM-DD`), and **Calendar**.
   - The **last entry** in the list is always the **household** (for shared calendars like bin day, family holidays, etc.).
   - On first install, shared calendars (whose id contains `family`, `home`, `house`, `holiday`, or `birthday`) are automatically assigned to the household. Personal calendars are never auto-assigned so private/work calendars do not appear on a wall by surprise.
3. **Go live** — click **Switch to live calendars** in the Quick setup banner (or toggle **Demo cast** off) and click **Save**.

| The cast & scene | Optional sensors (collapsed until you need them) |
|---|---|
| ![The card editor: scene, demo switch and the first person](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/editor-cast.png) | ![The card editor: optional sensors, all empty](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/editor-sensors.png) |

That's it! Tap any creature on the screen to view their week.

<details>
<summary>Prefer YAML? Minimal working card config</summary>

```yaml
type: custom:family-dashboard-card
scene: meadow   # meadow, seaside, winter, forest, or station
people:
  - { name: Parent 1, role: adult, look: crow, col: "#7FC8D2", calendar: calendar.parent_1, glasses: true }
  - { name: Kid 1, role: kid, look: otter, col: "#9EE0B4", calendar: calendar.kid_1, school: true }
  - { name: House, look: snail, calendar: [calendar.family, calendar.holidays] }
sensors:
  weather: weather.forecast_home
```

</details>

**How calendar reading works:** The card reads each calendar directly through Home Assistant's calendar API every 5 minutes (no template sensors needed). Multi-day events appear on every day they span, and overnight shifts read `"until 06:00"` the next morning. If a calendar fails or takes over 20 seconds to reply, it is flagged on its owner's card and in the corner — never shown as a free day.

---

## Add optional extras

Everything below is **off by default** until you pick an entity in the card editor's collapsible optional sections:

- **Weather, music, trips & 3D printer (zero YAML):** Open **Optional sensors** in the card editor.
  - **Weather** *(auto-detected)*: drives sun, rain, snow, storms, fog, and wind in the scene.
  - **Music speaker**: everyone dances and the band/campfire/holo-table puts on a show when music plays.
  - **Trips calendar**: events with "Holiday" in the title become countdown pills in the sky (e.g. `Holiday Cornwall` → `Cornwall`).
  - **3D printer**: enter a [Bambu Lab integration](https://github.com/greghesp/ha-bambulab) sensor prefix (e.g. `sensor.a1mini_SERIAL_`) and the workshop builds the print live.
- **Announcements (with Town Crier) & Postie letters:**
  - **Quickest way (no YAML):** Create one or two **Text** helpers under **Settings → Devices & services → Helpers → Create Helper → Text** (max length `255`), then pick them in the card editor under **Announcements and due times** and **Optional sensors → Letter helper**.
  - **Drop-in package (adds timed announcements & phone scripts):** Copy [`homeassistant/packages/family_dashboard_extras.yaml`](homeassistant/packages/family_dashboard_extras.yaml) to `/config/packages/family_dashboard_extras.yaml`, make sure `configuration.yaml` has `homeassistant: { packages: !include_dir_named packages }`, and restart Home Assistant. That gives you `input_text.family_announcement`, `script.family_announce`, `input_text.family_letter`, and `script.family_send_letter` — plus a ready-to-uncomment `sensor.due_times` template sensor.
- **Due times & status tiles:** Configure directly in **Announcements and due times** and **Status tiles** in the editor (see [details below](#announcements-due-times-and-status-tiles)).
- **School timetables & lunch menus:** Tick **Goes to school** on a child in **People** to reveal their **Timetable sensor** and **Lunch menu sensor** pickers (see [School data per child](#school-data-per-child)).

---

## Scenes

![The seaside by day: the promenade and its beach huts, the pier with the band in its pavilion, the boat shed and the lighthouse](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/seaside.png)

| Scene | `scene:` | Setting | Tappable landmarks (`view.*` & School) |
|---|---|---|---|
| **Meadow** *(default)* | `meadow` | Village green, high street, school, pond, pitch, cottage, workshop, bandstand | School → School card · Cottage → `home` · Bandstand → `music` · Workshop → `printer` · Office robot → `office` |
| **Seaside** | `seaside` | Promenade, beach huts, pier pavilion, rock pools, chalk cliffs, lighthouse | Fingerpost → School card · Beach hut No. 7 → `home` · Pier pavilion → `music` · Boat shed → `printer` · Lighthouse → `office` |
| **Winter village** | `winter` | Snowy village, school with bell, church, pub, post office, smithy, frozen pond, Christmas lights | School → School card · Cottage → `home` · Church → `music` · Smithy → `printer` · Post office → `office` |
| **Forest camp** | `forest` | Woodland clearing, bell tent, campfire, paper lanterns, woodpile, stream & pool, oak lookout | Fingerpost → School card · Bell tent → `home` · Campfire → `music` · Woodpile → `printer` · Lookout → `office` |
| **Space station** | `station` | Observation deck with window onto space, ringed planet, hab pod, holo table, fabricator, hydroponics pool | Airlock → School card · Hab pod → `home` · Comms console → `music` · Fabricator → `printer` · Bridge → `office` |

| Winter village at dusk | Forest camp at night |
|---|---|
| ![The winter village at dusk: lamps and Christmas lights on, carol singers at the church, smoke from the chimneys](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/winter.png) | ![The forest camp at night: the campfire lighting everyone round it, lanterns, fireflies and an owl in the oak](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/forest.png) |

Kids walk to school on school days in every scene, and anyone with a timed calendar appointment walks out on time and returns after. Swimmers dive in the meadow pond, seaside water, forest pool, and hydroponics pool (the winter pond is frozen, so they stay out). Every scene has its own ambient life, lighting cycle, and music celebration.

### Postie letters

Type `Kid 1: tea's at six` into your shared letter helper (`sensors.letter`), run `script.family_send_letter`, or send to a child's own room-panel helper (`people[].letter`). The postie (or airmail at the seaside) delivers it, and a red envelope badge stays on their name tag until read.

- Opening their card shows an airmail letter sheet with sender, large text, and **Got it**.
- Tapping **Got it** or closing the card clears the letter. If a card auto-closes after a minute of inactivity, the letter stays unread for next time.
- Post runs while the family is awake (`07:09`–`19:50`, or `20:50` on party nights). Letters sent overnight wait with a `"Post goes at 07:09"` pill by the postbox.

![Kid 1's card with a letter from Parent 1: an airmail-striped sheet at the top with the envelope, the sender, the text and a Got it button](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/letter.png)

### The space station

![The space station by day: the big window onto space with its ringed planet, the airlock, comms console, corridor, fabricator and bridge along the wall, and the aliens round the holo table](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/station.png)

On the station, weather shows outside the observation window: cloud/fog becomes a drifting nebula, rain is a meteor shower (while hydroponics misters run), storms trigger a solar flare with shields and amber beacons, snow drifts past as an ice field with frost on the glass, and rainbows become an aurora over the planet. Click **Match creatures to scene** in the editor to cast your household as the six station aliens (or mix animals and aliens freely).

<details>
<summary>Space station YAML example</summary>

```yaml
type: custom:family-dashboard-card
scene: station
people:
  - { name: Parent 1, role: adult, look: alien_tetra, col: "#F4C95D", calendar: calendar.parent_1, glasses: true }
  - { name: Parent 2, role: adult, look: alien_rock, col: "#7FC8D2", calendar: calendar.parent_2 }
  - { name: Kid 1, role: kid, look: alien_zib, col: "#E68AB0", calendar: calendar.kid_1, school: true, phones: true }
  - { name: Kid 2, role: kid, look: alien_gloop, col: "#E86A5B", calendar: calendar.kid_2, school: true }
  - { name: Kid 3, role: kid, look: alien_bloom, col: "#9A72C8", calendar: calendar.kid_3, school: true }
  - { name: House, look: alien_dome, col: "#5FC2BE", calendar: calendar.family }
```

</details>

---

## Animals

![The new animals in their poses: idle, walking, a habit, asleep, and as grown-ups](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/animals.png)

Pick any creature in the editor's **Animal** drop-down or with `look:` in YAML. Every creature can wear optional accessories (`glasses`, `phones`, `daisy`, `bee`).

| Animal | `look:` | Habits | Suits |
|---|---|---|---|
| Crow | `crow` | Hops, cocks its head, stoops for shiny things | meadow, seaside, winter, forest |
| Capybara | `capybara` | Chews, flicks ears, balances a yuzu | meadow, seaside, winter |
| Deer | `deer` | Twitches ears, grazes, pronks | meadow, winter, forest |
| Shark | `shark` | Swims across land in its own puddle, dives in water | meadow, seaside, station |
| Otter | `otter` | Twitches whiskers, floats on its back in water | meadow, seaside, forest, station |
| Snail | `snail` | Carries the house about, slowly | every scene |
| Fox | `fox` | Flicks ears, swishes brush, pounces on nothing | every scene |
| Hedgehog | `hedgehog` | Snuffles, bristles when startled | meadow, seaside, winter, forest |
| Owl | `owl` | Turns head right round, rouses with a flap, waddles, sleeps sunk in feathers | winter, forest, station, meadow |
| Bunny | `rabbit` | Ears twitch one at a time, binkies when happy, thumps when startled | winter, forest, meadow |
| Frog | `frog` | Croaks with cheek sacs, leaps, sleeps low | forest, meadow, station |
| Cat | `cat` | Slow blink, ear flicks, washes a paw; collar takes `col` | every scene |
| Bear, Bunny (classic) | `bear`, `bunny` | Older whole-sprite looks (kept for backwards compatibility) | any |

### Aliens

![The six aliens in their poses: idle, walking, a habit, waving, asleep, and as grown-ups with and without glasses](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/aliens.png)

Listed with `(alien)` in the editor's **Animal** drop-down. Each species keeps its own body colour while wearing the person's `col` on one accent piece:

| Alien | `look:` | Habits | Accent taking `col` |
|---|---|---|---|
| Gloop | `alien_gloop` | One-eyed mint jelly; wobbles, puddles to sleep; glasses become a monocle | Bow on its curl |
| Tetra | `alien_tetra` | Tall, four arms, always holding a cup of tea | Bow tie |
| Zib | `alien_zib` | Little tentacled floater; bobs and boings | Bulb on antenna |
| Boulder | `alien_rock` | Gentle stone giant with a head sprout; stomps and pats sprout | Shoulder crystals |
| Bloom | `alien_bloom` | Walking plant; flaps leaves, shakes pollen, flower closes at night | Petals |
| Domo | `alien_dome` | Six-legged walker carrying a glass garden dome on its back | Band round the dome |

---

## School data per child

Each child can optionally display a **lesson timetable** and **school lunch menu**, read from sensor attributes:

- Tap the child to see today's lessons (automatically switching to the next school day once today's last lesson ends), the foldable week grid, and lunch with allergens and packed/school choice.
- Tap the school landmark to see every child's week side-by-side in one grid plus today's lunches.

```yaml
people:
  - { name: Kid 1, school: true, calendar: calendar.kid_1, timetable: sensor.kid_1_timetable }
  - { name: Kid 2, school: true, timetable: sensor.kid_2_timetable, lunch: sensor.kid_2_lunch }
```

Unset sources are hidden; a configured sensor that is missing says `Timetable unavailable (sensor.kid_1_timetable)` instead of pretending it's a day off. Full attribute schemas, packed-lunch choice options, and four ways to populate the sensors are in [docs/08-school-data.md](docs/08-school-data.md).

---

## Announcements, due times and status tiles

![The meadow with an announcement, two due-time chips and four status tiles](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/extras.png)

Three optional HUD overlays that work in every scene (configure them in the visual editor or YAML). Any configured entity that becomes unavailable displays a clear grey dashed indicator instead of silently disappearing.

### Announcements & the town crier

Point `announcement` at an `input_text`, `text`, `input_select`, or `sensor` entity. When it holds text, a banner appears under the countdowns; empty it and the banner clears.

- **Plain text:** `"Dinner's at six"` stays up until cleared.
- **With sender:** `"Parent 2: Dinner's at six"` shows `"From Parent 2"` when that name is in `people`.
- **Timed (for scripts):** `"45|Parent 2|Dinner's at six"` shows `"From Parent 2"` and expires 45 minutes after the entity changed.

When a **new** announcement arrives, a **town crier** (or alien herald on the space station) walks out, rings a bell, and unrolls a large readable scroll for 20–60 seconds before handing over to the banner. Messages already present on page load or older than `announcement_late` minutes show the banner only.

![The town crier's scroll in the meadow](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/crier.png)

![The crier at the seaside, and the station's herald with its holo sheet](https://raw.githubusercontent.com/dervish666/family-dashboard/main/docs/img/crier-scenes.png)

```yaml
announcement: input_text.family_announcement
announcement_title: Announcement # optional heading
announcement_crier: true # default true; false for banner only
announcement_sound: false # true rings a WebAudio bell (browser may require prior tap)
announcement_clear: false # true: tapping the scroll/banner empties the input_text/text entity
announcement_late: 1 # minutes; older messages skip the crier and show banner only
```

Use the drop-in package [`homeassistant/packages/family_dashboard_extras.yaml`](homeassistant/packages/family_dashboard_extras.yaml) to add `input_text.family_announcement` and `script.family_announce` in one file.

### Due times

Shows countdown chips (`25m`, `7h`, `late`) for anything overdue or due in the next 18 hours, plus a **Due** list on each person's card (unassigned items go to the household card).

```yaml
due: sensor.due_times # or { entity: sensor.x, attribute: my_list }
```

The sensor's `items` attribute should be a list of `{ label, due, person }`:

```yaml
items:
  - { label: Library books back, due: "15:15", person: Kid 1 } # today at 15:15
  - { label: Maths homework, due: "2026-11-03T09:00", person: Kid 2 }
  - { label: Trip form, due: "2026-11-05" } # household card
```

A ready-to-use `todo.get_items` template sensor is included in [`homeassistant/packages/family_dashboard_extras.yaml`](homeassistant/packages/family_dashboard_extras.yaml) and [`homeassistant/configuration.example.yaml`](homeassistant/configuration.example.yaml).

### Status tiles

Up to four compact tiles under the corner hint (a filling flask/thermometer, lit bulb, opening door, or plug). Tapping a tile opens Home Assistant's standard more-info dialog with history.

```yaml
status_tiles:
  - entity: sensor.fridge_temperature
    label: Fridge
    icon: flask # flask, thermometer, bulb, door, or plug
    min: 4 # empty at 4, full at 18
    max: 18
    thresholds: # highest reached sets the colour
      - { from: 0, color: "#5B7FD6" }
      - { from: 10, color: "#3FA34D" }
      - { from: 15, color: "#C9594A" }
  - entity: binary_sensor.back_door
    icon: door
    on_color: "#C9594A" # open
    off_color: "#3FA34D" # closed
  - light.porch # shorthand: auto-picks bulb icon & friendly name
```

---

## Options

Everything can be edited in the visual editor except `choice`, custom school attributes, `dates.fixed`, `view`, `schoolLine`, `sourceOwner`, and `officeUrl`. Plain objects (`sensors`, `view`, `dates`) merge with defaults; lists (`people`) replace them.

| Option | Default | What it does |
|---|---|---|
| `scene` | `meadow` | `meadow`, `seaside`, `winter`, `forest`, or `station` |
| `demo` | `false` | Run on the built-in demo cast (no Home Assistant data needed) |
| `people` | demo cast of six | List of household members: `name`, `calendar` (one id or a list), `col`, `look`, `role` (`adult`/`kid`), `r`, `tg`, `timetable`, `lunch`, `choice`, `letter`, plus flags `adult`, `school`, `glasses`, `phones`, `daisy`, `bee`. The last entry is the household |
| `sensors` | `sun` & `weather` *(calendar mode)* | Entity ids: `weather`, `sun`, `music`, `letter`, `trips`, `printer`, `extra`, `kit`, `rain` (and legacy `week`, `timetable`, `lunch`). Set any to `null` to disable |
| `dates` | fixed holidays only *(calendar mode)* | `birthdays` (map of `Name: "MM-DD"`) and `fixed` holidays shown as sky countdowns |
| `view` | all `null` *(calendar mode)* | Dashboard paths opened when tapping landmarks: `home`, `music`, `printer`, `office` |
| `anniversary` | first two people | Who gets a party on a calendar event titled `"Anniversary"` |
| `announcement`, `announcement_title` | none | Announcement entity and optional heading |
| `announcement_crier`, `announcement_sound`, `announcement_clear`, `announcement_late` | `true`, `false`, `false`, `1` | Town crier toggle, WebAudio bell, tap-to-clear, and late threshold (minutes) |
| `due` | none | Sensor whose `items` attribute lists `{ label, due, person }` |
| `status_tiles` | none | Up to 4 `{ entity, label, icon, unit, decimals, min, max, color, thresholds, on_color, off_color }` tiles |
| `schoolWho`, `schoolLine`, `sourceOwner`, `rainStates` | demo defaults | Kit owner, school-door queue order, `sensors.extra` source-to-person regexes, rain sensor state mapping |
| `officeUrl` | `null` | Cross-origin JSON status URL for the optional office robot |
| `query` | none | Test hooks string (e.g. `hour=21.5&weather=snow`) |
| `height` | `calc(100vh - var(--header-height, 56px))` | Card height. Use `100vh` when hiding the Home Assistant top bar |

Full YAML reference and test hooks: [docs/06-views.md](docs/06-views.md).

<details>
<summary>Upgrading from v1.0.0 (sensor.family_week setups)</summary>

v1.0.0 configs continue working unchanged: a config with no `calendar` on anyone keeps reading `sensor.family_week` and keeps v1.0.0 defaults (`family_*` sensors and `/wall-panel/...` landmark links). Add a `calendar` to any person to switch to direct calendar reading, then delete `sensor.family_week` if nothing else uses it. Opening a v1.0.0 card in the editor shows a **Week template sensor** field under **Optional sensors**.

</details>

---

## The rest of the wall panel

Want more than the animated card? This repo also includes the full multi-view wall tablet dashboard: **Home**, **Music**, **Lights**, **Printer**, and an optional **Today** agenda in [`homeassistant/dashboards/wall-panel.yaml`](homeassistant/dashboards/wall-panel.yaml), plus a frosted-glass theme (needs [card-mod](https://github.com/thomasloven/lovelace-card-mod) and [Mushroom](https://github.com/piitaya/lovelace-mushroom) 4+).

| Guide | Covers |
|---|---|
| [01 Any tablet](docs/01-any-tablet.md) | Wall-panel install, kiosk browser, auto-login, other screen sizes |
| [05 Theme and glass](docs/05-theme-and-glass.md) | Glass theme without blur, wallpaper generator, grid maths |
| [06 Views](docs/06-views.md) | Each dashboard view, full card options, adding people & views |
| [07 Room panels](docs/07-room-panels.md) | Optional ESPHome panels, letter contracts, presets |
| [08 School data](docs/08-school-data.md) | Timetable & lunch attribute schemas and four ways to feed them |

## Room panels (optional)

Small ESP32 touchscreens for kids' rooms and the kitchen, built with ESPHome in [`esphome/`](esphome/) (requires Home Assistant 2024.12+ for the companion packages).

- **Boards supported:** Guition JC3248W535 (3.5", ESP32-S3), Guition JC2432W328C, and ESP32-2432S028R "Cheap Yellow Display" (2.8", ESP32).
- **Room letters sync both ways:** Give a child `letter: input_text.letter_kid_a` (or set **Own letter helper** in the editor) and clearing a letter on either the wall dashboard or the room panel clears it everywhere.
- **Encrypted native API only** — no web server, no cloud, no "Allow device to perform HA actions".

Setup, hardware, and flashing: [esphome/README.md](esphome/README.md) · Home Assistant package: [`homeassistant/panels.example.yaml`](homeassistant/panels.example.yaml) · Contracts: [docs/07-room-panels.md](docs/07-room-panels.md#the-wall-card).

---

## Try it without Home Assistant

Clone the repo, start any local static server from the repo root, and open `/demo/`:

```sh
python3 -m http.server 8000
# Open http://localhost:8000/demo/
```

Pass query parameters to preview scenes, weather, night mode, and extras:

- `/demo/?scene=seaside` (or `winter`, `forest`, `station`)
- `/demo/?hour=21.5&weather=snow`
- `/demo/?extras&scene=station` *(adds announcement, due chips & status tiles)*
- `/demo/?scene=winter&announce=45%7CParent%202%7CDinner%27s%20at%20six` *(triggers the town crier after 2.5s)*
- `/demo/?pletter=Kid%201%7CParent%201%7CTea%27s%20at%20six` *(delivers a letter; add `&hour=22` to see it queue for morning post)*

---

## Troubleshooting

- **Card is not in the picker, or "Custom element doesn't exist":** Check **Settings → Dashboards → ⋮ → Resources** lists `/hacsfiles/family-dashboard/family-dashboard.js`, then hard-reload the browser or restart the companion app.
- **Card looks squashed or cut off vertically:** Put the card alone inside a view with **View type: Panel (1 card)** (see [Step 2](#step-2-create-a-full-screen-panel-view-and-add-the-card)).
- **Still showing made-up demo people/events:** **Demo cast** is on by default for new cards (the status line says `"Demo data"`). Open the card editor and click **Switch to live calendars** (or toggle **Demo cast** off).
- **"Calendar unavailable" on a card and in the corner:** The calendar entity is missing or took more than 20 seconds to answer. Verify the entity id in the editor and check the calendar in Home Assistant.
- **"No calendar picked":** That person has no calendar assigned yet. Pick one under **People** in the card editor.
- **"Loading the week" never goes away:** Reload the page — the browser may have lost its connection to Home Assistant.
- **"No connection to Home Assistant. Showing 21:40":** The panel is offline and showing its last loaded data; it automatically refreshes as soon as the connection returns.

---

## Known limits

- Tuned for **1280×800** landscape (typical 10" wall tablet). Under 1100 px wide, countdowns, due chips, and announcements move to full-width rows under the clock and tiles; under 700 px (phones), the corner hint hides, the clock shrinks, and person popups stack vertically.
- With `prefers-reduced-motion`, the scene redraws every 10 seconds instead of animating continuously; clocks, popups, and status updates continue normally.
- Event times follow Home Assistant's time zone — make sure the tablet browser's time zone matches Home Assistant.
- Multi-day/overnight event spans require direct calendar mode (v1.0.0 `sensor.family_week` rows carry no end time).
- Without `announcement_clear: true`, tapping an announcement hides it on that screen only.
- On very short cards, the town crier's canvas scroll can sit behind the top clock.
- The 3D printer workshop currently supports the [Bambu Lab integration](https://github.com/greghesp/ha-bambulab) sensor naming convention.

---

## Working on the card

Source files live in `src/`. `dist/family-dashboard.js` is built by esbuild and committed because HACS serves that file directly. After editing `src/`:

```sh
npm ci
npm run build
node tests/check.mjs && sh tests/falsify.sh
```

- `npm run build:debug` writes an unminified copy with source maps to `build/` (git-ignored) for debugging stack traces.
- Browser checks (also run in CI; require Playwright + Chromium): `python3 tests/demo/smoke.py` checks HUD layout and keyboard navigation across 4 viewports; `python3 tests/ha-card/ha_card.py` loads the built card into a throwaway Home Assistant Docker container.
- CI rebuilds `dist/` and fails if the committed bundle differs from `src/`. Adding a creature = module in `src/creatures/` + entry in `src/creatures/index.js`; adding a scene = module in `src/scenes/` + entry in `src/scenes/index.js` with all 5 landmarks mapped (`school`, `home`, `music`, `printer`, `office`).

## Licence

MIT — see [LICENSE](LICENSE). Bundled Fredoka font uses SIL OFL 1.1 — see [dist/fonts/NOTICE](dist/fonts/NOTICE).
