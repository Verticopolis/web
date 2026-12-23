# Analytics data map

Every event the game sends, what it carries, why it is collected, and how long
it is kept. A new event or field lands here in the same change that adds it to
the vocabulary (`GameplayEvents` in `src/analyticsCore.ts`), before it ships to
production. `src/analyticsDataMap.test.ts` fails when an event in the vocabulary
has no row in the Events table, when an `engine_status` field or code is
missing from its entry or listed there without the game sending it, and when
the limits below drift from the code.

The player-facing summary of this posture is the studio's privacy policy,
<https://gumlark.com/privacy> (`docs/privacy.html` in gumlark/gumlark.com),
which About this game, the recordings question and the manual's sidebar link
to. The manual's old Privacy page redirects there (`vercel.json`); the page
stays in the desktop build, which links it instead and where other consumers
put their own notice. It was first drafted in
`_bmad-output/specs/spec-analytics-posthog-migration/transparency-note.md`.
Anything here that would make that copy untrue changes the copy in the same
change. Every claim on that page is an identity claim, on purpose: the
session-scoped id and the on-device returning bucket are kept, and what the
page promises is that none of it identifies the player or links one visit to
the next. Keep any edit on that side of the line.

What each measure can and cannot tell us, and which ones are not measurable
under this posture, is in
[`analytics-measurement-status.md`](./analytics-measurement-status.md).

## Posture

- **Cookieless and personless.** The game posts each event to its own relay
  (`/api/ingest`, `src/analyticsIngest.ts`), which forwards it to PostHog with
  `$process_person_profile: false`. No cookie is set and no person profile
  exists.
- **The session id is per tab.** `distinct_id` is a random id kept in
  `sessionStorage` (`src/analyticsRelay.ts`). It survives a same-tab reload, so
  one session can span several page lives, and it dies with the tab. Nothing
  links one visit to the next. The session's facts (`returning` and the visit
  counter below) are kept beside it (`vc-analytics-visit`,
  `src/analyticsVisits.ts`) and die with it.
- **The visit counter has no id.** The device keeps, in `localStorage`
  (`vc-analytics-visits`), the UTC week it first played, the UTC day and week
  it last played, and the day the note was started, and moves them only where
  events are sent. The note lasts 13 months from the day it was started (the
  cap CNIL sets for an audience-measurement tracker); playing never extends
  it, and once it expires it is dropped unread and a new one starts. A session
  sends the first-play week and two flags, worked out at its first boot. The
  relay gets no id: the first-play week is shared by every device that first
  played that week (hundreds a week today), and with the other coarse labels
  (`platform`, `display`, `scheme`) it can narrow a small group of devices but
  never names one or links two visits for certain. A visitor who is not
  counted (Don't count me, Global Privacy Control or Do Not Track, below) is
  taken as an objection: the game removes any note kept from before, unread
  (at once when Don't count me is chosen, otherwise at the next boot), and
  writes no new one.
- **PostHog's own new and returning counts do not apply.** Because every tab is
  a new `distinct_id`, PostHog's "first seen", new users, lifecycle and
  retention read nearly every session as a new user (652 of 675 weekly "users"
  in the week of 2026-11-29). Read the `returning` field instead.
- **No IP.** The relay uses the client IP only as its rate-limit key, never logs
  or forwards it, and sets `$geoip_disable: true`. From the release after
  2026-12-23 it adds the visitor's `country`, which Vercel's edge works out from
  the address (`x-vercel-ip-country`); the address itself goes nowhere.
- **Production is separate.** Every event, error and recording carries
  `environment`, read from the page's address (`src/pageEnvironment.ts`):
  `production` on verticopolis.com, www.verticopolis.com and
  help.verticopolis.com, `staging` on staging.verticopolis.com, `preview` on
  any other build. The relay reads it from the request's `Origin` the same way,
  over whatever the client sent; only a request with no origin (the `curl`
  smoke test) falls back to the deployment's `VERCEL_ENV`, or `unknown`. Rows
  sent before this rule shipped (late December 2026) were stamped from the
  deployment, which read staging as `preview`. Every governed number filters on
  `production`.
- **Host gated.** Nothing is sent from localhost, the e2e preview server or any
  host outside `telemetryHostAllowed` (`src/telemetry.ts`).
- **Who is counted** (`src/countRules.ts`, decided before the first send).
  "Nothing" means no events, errors, recordings, Vercel Analytics or Speed
  Insights. A visitor who chose Don't count me in the Privacy window (the
  `vc-dont-count` cookie, shared by the studio's sites), or whose browser sends
  Global Privacy Control or Do Not Track, sends nothing whatever `?count=` says,
  and is never asked the recording question (from the release after
  2026-12-23; the desktop build keeps its own terms). Choosing Don't count me
  mid-page stops the page at once: recordings stop, the recording answer and
  posthog-js's ID and cookies and the visit note are removed, and Vercel's reports drop at their
  `beforeSend`. An automated browser (`navigator.webdriver`, or a user agent naming
  a bot, crawler, spider, headless browser or Lighthouse) sends nothing. A
  preview build sends nothing; the live site and staging count an ordinary
  visit. `?count=off` on any page sends nothing from that tab until it closes
  (kept in `sessionStorage` as `vc-count`), and `?count=on` counts it again.
  `?count=test` counts the tab even in an automated browser or on a preview,
  with its true `environment` and `is_test: true`; add
  `&utm_source=setup_<word>`. It turns on nothing that Don't count me, Global
  Privacy Control, Do Not Track or the player's own answers turn off, and recordings stay on the live site
  for a person's browser only. The governed tiles filter on
  `environment = 'production'`, which leaves out staging and previews, and
  since 2026-12-23 every tile on the Gameplay Overview and both session-length
  views also leave out rows with `is_test: true` (owner's OK; a row without the
  property still counts). `scripts/posthog-dashboard.mjs` records the filter.
  `scripts/posthog-report.mjs` does not filter on `is_test` yet, so keep
  counting checks to as few visits as it takes. A tab the game
  opens on the help site carries the tab's `count=` choice in its link, since
  the help site's own tab storage starts empty.
- **Bounded.** The relay caps bodies at 8 KiB and each IP at 100 posts a minute.
  Repeating client events are capped: `crash` and `$exception` per page life,
  `engine_status` per page life as its section below sets out, and
  `economy_action`'s `demolish` at 40 a minute (its `price_tune` and
  `capacity_tune` are latched once a session).
- **Session summaries go once per reporting window.** `session_builds`,
  `session_peak_floors`, `tool_session_uses`, `session_fps`,
  `session_sim_cost` and `session_emergencies` are each sent at most once per
  window. A window is a page life, or, from the release after 4.13.1, the
  stretch of play after the page comes back from the browser's back/forward
  cache (#621): its `pagehide` already sent the first window's summaries, so
  the restored stretch starts from zero and reports its own, and nothing is
  counted twice or lost.

## Fields on every event

| Field | Values | Set by | Why |
| --- | --- | --- | --- |
| `distinct_id` | random per-tab session id | relay | Counts sessions (never people) |
| `environment` | `production`, `staging`, `preview`; `unknown` or the deployment's `VERCEL_ENV` with no origin | page address, checked by the relay | Keeps staging, preview and local traffic out of production numbers |
| `is_test` | `true`, or absent | client, kept by the relay only when exactly `true` | Marks a `?count=test` counting check |
| `$process_person_profile` | `false` | relay | No person profile |
| `$geoip_disable` | `true` | relay | No location from the relay's own IP |
| `version` | the build's `package.json` version | client | Ties every event to the build that sent it |
| `platform`, `distribution_channel` | closed label set (`INGEST_PLATFORM_LABELS`) | client, checked by the relay | Which surface the game runs on |
| `returning` | boolean | client | Whether the device had played before this session began: the first-run checklist was finished or skipped, or a tower is saved on the device. Fixed at the session's first boot and reused on its reloads. Builds up to 4.17.7 read the checklist alone, so a player who came back without finishing it read as new, and a reload after finishing it flipped the session to returning |
| `tenure`, `recency` | coarse buckets | client | How established the tower is, how long since the last save |
| `first_week` | a Monday as `YYYY-MM-DD` (UTC), or `earlier` | client | The week the device first played; `earlier` for a device that had played before the counter shipped (from the release after 4.17.8), or whose 13-month note expired and started over. Groups devices into cohorts |
| `new_day`, `new_week` | boolean | client | Whether this session is the device's first of the UTC day, or of the week (weeks start Monday). Counting sessions with `new_week: true` gives weekly active devices |
| `display` | `standalone`, `browser` | client | Installed app or browser tab |
| `language` | a two- or three-letter main language (`en`, `pt`, `fil`), or `other` | client, checked by the relay | The browser's main language only, never its region (`src/analyticsVisitor.ts`) |
| `browser` | `chrome`, `edge`, `firefox`, `safari`, `samsung`, `opera`, `other` | client, checked by the relay | Browser family, no version |
| `system` | `windows`, `macos`, `ios`, `android`, `chromeos`, `linux`, `other` | client, checked by the relay | System family, no version. An iPad asking for the desktop site reads `ios` |
| `device` | `phone`, `tablet`, `computer` | client, checked by the relay | Kind of device: an iOS or Android device under 600 CSS pixels on its shorter screen side is a phone, over is a tablet, anything else a computer |
| `country` | a two-letter code (`US`, `DE`), or absent | relay, from Vercel's edge | Where visits come from. The web game and the Android app only; a client value is dropped |
| `scheme` | `standard`, `skyline`, `high_contrast` | client | The appearance scheme the page wears (Options > Appearance…), read at boot and updated when the player changes it. Help site events carry it too: the manual wears the scheme the game's link named (`?scheme=`, left out for Standard) or the one it kept on its host |

The client fields after `is_test` arrive with the boot enrichment
(`src/analyticsEnrichment.ts`); an event sent before boot carries `version`
only. `language`, `browser`, `system`, `device` and `country` are new in the
release after 2026-12-23, so a readout reads them from the first build that
sends them; the desktop build sends none of them.

## Events

| Event | Fields | When | Why |
| --- | --- | --- | --- |
| `new_game_started` | `mode`, `tower_n`, `page_life` | A tower is founded | Funnel entry: new towers |
| `first_build` | `tool`, `tower_n`, `page_life` | First facility in a tower | Funnel: did they build anything |
| `tool_used` | `tool` | First use of each tool in a session | Tool mix |
| `star_reached` | `star`, `tower_n`, `page_life` | Each star rung crossed | Progression depth |
| `milestone_reached` | `id` | An optional milestone is achieved (from the engine's event) | Which goals players reach, beyond stars |
| `session_end` | `seconds`, `final` | Every tab hide and page hide | Session length, read only through the `session_lengths` view |
| `boot` | `reason`, `version`, `mode`, `star`, `floors`, `population`, `flights` | Once per page life | Why a session started and the tower it opened. `flights` counts its stairs and escalators, so a read can see how many Modern towers build past Classic's limit of 64 (Modern has none) |
| `crash` | `kind`, `repeat`, `recoveryFailed`, `saveFlushed`, `behindSplash`, `version`, `star`, `population` | A crash screen | Crash reliability |
| `update` | `from`, `to` | The player applies an update | Update adoption |
| `tool_session_uses` | `tool`, `uses` | Session end, per tool used | Per-tool depth |
| `session_builds` | `builds` | Session end | Build volume |
| `session_peak_floors` | `floors` | Session end | Height reached |
| `session_fps` | `p50`, `low`, `samples`, `population`, `speed` | Session end, once per reporting window | Frame rate. `low` is the 5th-percentile fps of the window's sampled frames, a hitch signal, not its single worst frame. From the release after 4.13.1 only frames where the simulation runs are sampled (#603), and `population` (the window's peak population) and `speed` (the running game speed most sampled frames used, in game minutes per real second: 3, 15 or 50) arrive, so a read can compare towers of the same size and speed. See [the FPS telemetry note](./analytics-fps-telemetry.md) |
| `session_sim_cost` | `ms_per_game_hour`, `game_hours`, `population`, `speed` | Session end, once per reporting window that moved the clock at least 2 game hours at one tower size and speed in a visible tab (from the release after 4.13.1) | Engine cost: the real milliseconds the engine step took per game hour, measured around the step in the frame loop. Time is kept apart per population band (the dashboard's: under 1,000, to 4,999, to 9,999, 10,000 or more) and speed, and the row reports the band and speed the window stepped the most game time at, with that band's peak `population`, so a small tower played for hours and a big one opened at the end are never blended. Opening, founding, undoing or redoing a tower re-anchors the clock, so its jump is never a step. Read by version within one population band and speed (a faster speed takes bigger steps) to see whether an engine change made the simulation cheaper or dearer, since the frame rate stays capped at the display rate |
| `app_action` | `action`, `detail`, `reason` (`import_failed` and `export_failed` only) | An app-chrome action | Which saves, dialogs and settings get used, and whether saves, loads and imports fail (see below) |
| `economy_action` | `action`, `detail` | Demolish, price or capacity tuning, or a Modern exterminator booking (`exterminator`, `detail` `menu` or `stats`, since 4.3) | The removal and tuning side of play, and which surface books the exterminator |
| `menu_open` | `menu`, `via`, `screen` | A trip into the menu bar begins (owner, 2026-11-14) | Which menus players open, and how (see below) |
| `menu_pick` | `menu`, `item`, `via`, `screen`, `browsed`, `after`, `grayed`, `state` | A menu item is clicked or chosen from the keyboard, grayed items included | Which commands players use from the menus, in what order, and what they look for that is grayed (see below) |
| `menu_dismiss` | `menu`, `how`, `screen`, `browsed` | A trip into the menus ends with no pick | Where players look and give up (see below) |
| `emergency_choice` | `kind`, `decision` | An answered emergency prompt | Accept and decline split |
| `bomb_outcome` | `outcome` | A bomb threat ends: `paid`, `found` or `exploded` | How bomb threats end, and whether Security wins the race |
| `fire_outcome` | `outcome` | A fire ends: `security` (guards reached it by the stairs), `rescue` (the paid helicopter landed) or `burnedOut` (nobody reached it), since #1889 | How fires end, and whether Security or the helicopter does the work |
| `session_emergencies` | `fires`, `firesGutRooms`, `bombs` | End of each played reporting window | How often emergencies happen, read per session (`distinct_id`) |
| `session_crashes` | `crashes` | Terminal page hide, only when a crash screen showed (approved 2026-11-03, #841) | How many crash screens a page life showed, which the capped `crash` rows cannot say |
| `file_imported` | `format`, `mode`, `star`, `population` | A `.vctower` or `.TDT` import finished and its tower is open (approved 2026-11-13) | Whether imports succeed, per format; `import_failed` (below) counts the refusals |
| `file_exported` | `format`, `mode`, `star`, `population` | A `.vctower` or `.TDT` download was handed to the browser (approved 2026-11-13) | Whether exports succeed, per format; `export_failed` (below) counts the refusals |
| `tdt_import_read` | `star`, `floors`, `basements`, `rooms`, `shafts`, `flights`, `decoded`, `hasRoster`, `notes`, `anomalies`, and one count per importer workaround (`unknown`, `droppedFloors`, `offLot`, `overlapping`, `misplaced`, `clamped`, `widthMismatch`, `asleepConverted`, `droppedShafts`, `adjustedShafts`, `droppedFlights`) | A 1994 `.TDT` read cleanly and its import report is on screen (approved 2026-11-13). A report that waits behind another dialog is counted when it opens, and not at all if it is dropped first | What old towers hold that the importer has to work around. Counts and flags only: the tower name and the report's note text are never sent |
| `$pageview` | `$referring_domain`, `$pathname`, `utm_source`, `utm_medium`, `utm_campaign` | Once per page life, with `boot` (approved 2026-11-13) | Where players come from (a launch post, a search, a direct visit), read beside what they did. Only the referrer's host travels, never its path or query; an IP address or local machine name goes as `$other`, a landing path outside the game's own as `/other`, and a UTM value only as a short plain token. A lower bound on visits: a page that never reaches boot (no WebGL, a failed engine start, an early close) sends none, so it reads below Vercel's count. It carries no `$session_id`, so PostHog's web analytics session and channel views stay empty; trend breakdowns work |
| `coach_opened` | `at`, `replay` | The Getting Started checklist opens on a tower: `at` is the step it opens on (`lobby`, `floor`, `office`, `connect` or `play`), `replay` is `true` when the player reopened it from the Help menu | The count every Getting Started step is read against, so a step's share is exact. Not sent when the tower has nothing left to teach |
| `coach_step` | `step`, `index` | A Getting Started step is done: `step` is its id, `index` its place (0 to 4). Each step is sent once per checklist, in order, and a step done before the checklist opened, or on a tower swapped in, is never sent | Which step new players stop at |
| `coach_closed` | `at` | The checklist closes: `at` is the step on screen when the player pressed Skip, `finished` when the last step was done, or `swapped` when an opened tower had already done every step | Whether new players skip the checklist, and where |
| `engine_status` | see below | See below | Engine reliability for the 3.0 release |

The fields of each event are documented where they are declared
(`GameplayEvents` in `src/analyticsCore.ts`). `session_end` re-fires on every
tab hide, so never count its rows; the dashboard's `session_lengths` view is
the governed read.

**This game's rows only.** A host that bundles the game stamps a `game`
property on every event it sends: `verticopolis` on the game's own rows, and
other values on rows that are not this game's but share some of its event
names. The web game never sets `game`. The dashboard's older tiles and the
`session_lengths` view filter on `environment` only, so they count those other
rows too. Their " (this game only)" twins (boots, boots over time, distinct
play sessions, session length percentiles, sessions ended, session FPS
percentiles and the first-tower funnel) keep a row only when `game` is unset
or `verticopolis`, and the session-length twins read the
`session_lengths_this_game` view, which is `session_lengths` with that one
clause added (`THIS_GAME_SQL` in `scripts/posthog-dashboard.mjs`).
`scripts/posthog-report.mjs` applies the same filter to every figure and names
it in its header. A readout quotes the twins or the report, and says which
filter its figures ran over.

Outside the typed vocabulary:

- **`$exception`** (`src/analyticsErrors.ts`): an uncaught error or rejection,
  with its type, message, a fingerprint and a raw stack clamped to 2,000
  characters, at most 10 a page life. Up to 12 stack frames (file, function,
  line, column, and whether the file is the game's own) are parsed from the
  scrubbed stack into `$exception_list` (`src/analyticsStackFrames.ts`), so
  PostHog Error Tracking can map them through the build's source maps.
  A `file:` frame is left out (its path can hold an account name), and a
  frame in a chunk `posthog-cli` stamped names that chunk's uploaded map
  (`chunk_id`). A report with wide text is fitted to the relay's 8 KB body
  cap: the frames nearest the throw are kept, then the raw stack is cut to
  what is left. Player text is scrubbed before it is sent
  (#607, `src/analyticsPlayerText.ts`): every whole-word, any-case match of a
  name the game knows becomes `<player text>` in the type, message, stack,
  source and fingerprint. The known names are the open tower's (from the engine and from the name box
  on screen, so a trapped engine does not hide it), every file in My
  Towers and the linked folder, every tower in File > Open Recent (each read
  when a report is about to go out, with and without a file extension), and any
  tower, facility or imported file name from a rename or import in the same page
  life, and every room the player named in the open tower. In a JSON error, everything from the first quote to the last (the start
  of the file being read) is blanked, in the message and where the stack
  repeats it. Names under two characters, and the names the game
  gives an unnamed tower or file (`Tower`, `Tower One`), are left alone. What the
  scrubber cannot know, such as a facility renamed on an earlier visit, is not
  quoted in any thrown message today. A grouped issue in PostHog Error Tracking
  therefore shows `<player text>` where a name was.
- **Vercel page-view counts and Speed Insights** (`src/telemetry.ts`): anonymous
  page visits and page performance metrics, on the same host gate.


## The first-tower funnel's tower fields

`new_game_started`, `first_build` and `star_reached` carry two fields so the
funnel can be counted per tower rather than per tab (#2392, from the first
release that sends them):

| Field | Values | Why |
| --- | --- | --- |
| `tower_n` | 1 to 50 | Which tower of this page life the event belongs to. An ordinal held in memory and never stored, so a reload starts it over. It moves on whenever the game takes up another tower (a New, an Open, an import) and at each founding the engine reports, so it has gaps; only two events carrying the same number matter. An undo or redo keeps it. 50 means the 50th tower or a later one, so a per-tower count leaves it out |
| `page_life` | random id | The same in-memory page-life id the `engine_status` rows carry: minted once per page life and never stored. It keeps two page lives of one tab apart, since `tower_n` starts over on a reload |

Together they name one tower of one page life and nothing more: they cannot
link a page life to another visit, a device or a person, and the tower's name
and contents are never sent. The game folds the outgoing tower's last events
before every swap, so a star it earns in the moment before a New or an Open
keeps its own tower's number.

## Persistence failure actions

Four `app_action` codes report a save, load, import or export that failed (#1533 and #1655, approved 2026-11-03). Each is the fact only, never a message, file name or tower content.

| `action` | `detail` | When | Reading |
| --- | --- | --- | --- |
| `autosave_failed` | `timer`, `swap`, `manual` or `file` | A background or system save (`timer`: the timer and tab-hide autosaves, the pre-update flush, the context-loss flush and the .TDT adoption flush; `swap`, from the release that ships #1631: the autosave right after a tower is founded, opened, loaded or imported) or a Quick Save or slot save (`manual`) threw, or (`file`, from 4.11) the autosave's write of the tower's own My Towers file failed after the crash copy was written, such as a full or blocked `localStorage` | Latched once per page life, so events can exceed sessions; read sessions with a failed save, not failures. The `detail` is the first source that failed |
| `load_failed` | none | A slot load from the saves manager or the title-screen picker adopted nothing | An empty slot and an unreadable one read alike. Quick Load ("No saved tower found") is not counted |
| `import_failed` | `save` (.vctower) or `tdt` (.TDT), and `reason` (below) | An imported file was refused or unreadable | Counted per attempt |
| `export_failed` | `save` (.vctower) or `tdt` (.TDT), and `reason` (below) | An export wrote no file: the engine threw (a memory failure on a huge tower) or refused (a Modern tower cannot become a `.TDT`) | Counted per attempt. A download the browser blocks is not seen |

These are lower bounds like every client event: a failure that kills the tab, or
a blocked relay, reports nothing. `docs/analytics-measurement-status.md` rows 8
to 10 and 24 say what they can and cannot support.

From the release that ships #2075, `import_failed` and `export_failed` also carry
`reason`, a closed code. The engine gives it with a refusal
(`lastRefusalCode()`, `src/file_refusal.rs` in gumlark/verticopolis-engine) and the page sends that
word, never the refusal's sentence, which can quote the file:

| `reason` | Meaning |
| --- | --- |
| `too_large` | The file is larger than the engine reads |
| `not_tower` | The file is no Verticopolis tower file |
| `damaged` | A tower file whose contents cannot be read |
| `newer_version` | A file or save from a later version of the game |
| `not_save` | Readable contents that hold no saved game |
| `unreadable` | A 1994 `.TDT` the reader could not walk |
| `modern` | A Modern tower, which a `.TDT` cannot hold |
| `refused` | Any other refusal, the loader's or the writer's own, or a code this build does not know |
| `error` | The engine threw (a memory failure on a huge tower), the `.TDT` reader failed to load, or another step failed |

## Graphics recovery

One `app_action` counts the WebGL losses the game survived (2026-11-16). The fact and where it happened only.

| `action` | `detail` | When | Reading |
| --- | --- | --- | --- |
| `graphics_recovered` | `game` or `title` | The device dropped the game's WebGL graphics and the game rebuilt them in place, mid-game (`game`) or behind the title screen (`title`) | Counted per recovery, a lower bound like every client event. Read it beside `crash` with `repeat` false (a first loss that ended on the crash screen). `crash` is deduped per page life on its flag set, so do not add the two as a count of first losses |

## Engine files from another build

One `app_action` counts the boots that reloaded once by themselves because the engine files were from another build than the page (2026-11-18). A browser can serve a cached older page while the engine files come from the newer build that is live; the byte check refuses that pair. On a page no service worker controls, the page now reloads once per build per tab before the stop screen (a controlled page would get the same pair from its precache, so it keeps the screen and its Repair), and that boot's `engine_status` settle row still says `package-mismatch` at `load`.

| `action` | `detail` | When | Reading |
| --- | --- | --- | --- |
| `engine_reload` | `mismatch` | Boot found engine files from another build and reloaded the page once | Counted per reload, a lower bound like every client event. The page life after it sends its own `engine_status` rows, so a reload that worked is a `settle` row with `none` from the same session. A page that comes back as a build the tab already reloaded from stops on the screen as before, and its settle row says `package-mismatch` with no second `engine_reload`. |

## Bridge floors between rooms (Modern)

From the release after 4.6.0, a new Modern tower starts with **Bridge floors between rooms**
off (owner, 2026-11-15). Two `app_action` codes say how often players turn it
back on. Each carries the new state only.

| `action` | `detail` | When |
| --- | --- | --- |
| `found_bridged` | `on` or `off` | A Modern tower is founded from the New Tower window: whether its box was ticked. A Classic founding sends nothing, since Classic always bridges |
| `auto_bridge` | `on` or `off` | The Settings switch was flipped in a Modern tower, with the state the engine answered |

## Elevator Auto (Modern)

From the release after 4.11, an elevator's Schedule window has an **Auto** box
(Modern): while it is ticked, the engine re-tunes that shaft's car counts every
game morning from its measured traffic. New Modern elevators start with it on
(owner, 2026-11-17), so one `app_action` code says how often players change it.
It carries the new state only, never the shaft or its schedule.

| `action` | `detail` | When |
| --- | --- | --- |
| `elevator_auto_tune` | `on` or `off` | The player pressed OK in the Schedule window with the Auto box changed from how the window opened, and the engine took the schedule |

## Sky bridges (Modern)

From the release after 4.8, the Sky Bridge tool lays a whole bridge between two
towers' sky lobbies in one click, at 3 stars and up (party, 2026-11-16). One
`app_action` code counts the bridges laid, and from 4.14.0 a
second names the look each bridge got (owner, 2026-11-16: "let the users
choose"). Neither carries a floor, place or price.

| `action` | `detail` | When |
| --- | --- | --- |
| `sky_bridge` | `new`, `finish` or `restyle` | The tool laid a bridge. `finish` means it completed a half bridge from a save made before the tool (a bridge tile already stood beside the gap), `new` any other bridge. `restyle` (from 4.14.0): a click on a finished bridge changed its look |
| `sky_bridge_look` | the look's name: `Lobby`, `Glass Skywalk`, `Steel Truss`, `Deco Arcade` or `Garden Walk` | From 4.14.0: the look a bridge went up in or was changed to, one event per bridge laid or restyled. The names are the catalog's `rules.skyBridge.looks` |

## Drags that stop

A drag keeps its refusals quiet while it moves and says the last one when it is
let go (#1847, #2046). One `app_action` code counts those releases, to show how
often a drag runs into a rule. It carries no floor, place or reason text.

| `action` | `detail` | When |
| --- | --- | --- |
| `drag_stopped` | `extend` or `bulldoze` | The release of an elevator's machine room or buffer pit drag (`extend`) or of a bulldoze drag (`bulldoze`) said why the drag stopped. For `extend` that is any stop: a floor the shaft can't serve (an unbuilt lobby, another shaft), too little money, the kind's longest span or the edge of the lot. A refusal the press already said is not said again and not counted |

## The star-up message box

`app_action` with `action` `star_notice` reports that the star-up message box
opened. It opens at most once per climb and never for the TOWER. Two climbs
before it can open make one box, for the higher rating, and a box still waiting
when the tower is swapped, loaded or undone is dropped, so `star_notice` can run
below `star_reached` for a rating without players having missed it.

| `action` | `detail` | When |
| --- | --- | --- |
| `star_notice` | the mode and the rating, `classic-2` to `classic-5` or `modern-2` to `modern-5` | The box opened on a calm frame after the tower earned the rating. The TOWER has its own congratulations and sends nothing here |

## My Towers (Open, Save As, Load)

Version 4.3 replaced Saved Towers… and its three numbered slots with My Towers,
a folder of tower files kept on the device (owner, 2026-11-15). Each event is
an `app_action` with a code, or a count, in `detail`. A file's name is the
player's own text and is never sent, and neither is a tower's contents.

| `action` | `detail` | When |
| --- | --- | --- |
| `files_open` | `open`, `open_key`, `open_title`, `recent` or `save_as` | The Open or Save As window opened, or a tower was asked for without it. Open says where the player asked: `open` for File > Open… in the menu, `open_key` for its Ctrl+O key, and `open_title` for the title screen's Open Tower… button (called Load Tower up to 4.2). `recent` is a tower picked from File > Open Recent (2026-11-16): no window shows, and the tower opens as its row would, so `file_open` or `folder_open` follows. `save_as` is File > Save As… |
| `files_waited` | `open` or `save_as` | That window opened while My Towers was still getting ready (its first open on the device, or the old slots still copying in); it said "Opening My Towers…" and filled in once ready. Before 4.3 shipped, File > Open… showed the device's file picker at that moment |
| `file_open` | `tower`, `tdt`, `live` or `auto` | A row opened: a tower file, a 1994 `.TDT` file, or (from 4.11, #2380) the live tower's own file, `live`, which loads nothing in a tower and opens it as Continue does behind the title screen. `auto` was the Auto-save's row, gone in 4.11 |
| `file_save` | `new`, `replace`, `current`, `created` or `forked` | The tower written into My Towers: under a new name, over a file the player agreed to replace, or by File > Save: into the live tower's own file (`current`), into a new file under the tower's name when it had none yet or it was deleted in another window (`created`, 4.11), or into a new file because another window saved the same file since (`forked`, 4.11) |
| `tower_file` | `founded`, `adopted`, `relinked`, `synced` or `forked` | From 4.11 (#2380, a tower is a document): the live tower got its own My Towers file from its autosave (`founded`: a new tower, or one whose file was deleted in another window), the crash copy found at boot got a file of its own (`adopted`: the first boot after updating from 4.10 or earlier, or a crash copy whose file can't be proven), the crash copy found at boot named its file by write time because the tag beside it lagged, as after a hard kill (`relinked`, #2712), or the crash copy was newer than its file at boot and was written into it (`synced`), or another window saved the tower's file since this one read or wrote it, so this window's tower moved to a new file under its name (`forked`: two windows playing one tower) |
| `file_versions` | `list`, `none`, `open` or `back` | From 4.11: right-click > Previous versions… on a My Towers tower opened its window on a tower with versions (`list`) or with none yet (`none`), or a version was opened as a new file (`open`). After 4.11.0: the window closed without opening one (Cancel, the ✕, Esc or a click beside it), back to the Open or Save As window it came from (`back`) |
| `file_menu` | `pointer`, `hold` or `key` | After 4.11.0: the Open or Save As window's right-click menu opened on a row, from a right-click (`pointer`), a finger held on the row (`hold`: the game's own hold, which Safari on an iPhone or iPad needs, or an Android browser's), or the context menu key or Shift+F10 (`key`). One hold sends one event even when the browser's hold also fires |
| `file_add` | `picked`, `drop` or `folder` | A file added to My Towers: `picked` once a file opened from the device has loaded, `drop` for a file dropped onto the Open or Save As window, `folder` for each tower file From a folder… copied in (from 4.4) |
| `file_dropped` | none | A file dropped on the game itself, to open as a picked file does |
| `file_handed` | none | No longer sent after 4.17.6: the desktop build only, when the desktop app started the game with a tower file to open, which opened as a picked file does. The desktop app no longer hands the game a tower, so the game stopped asking |
| `file_rename` | none | A file renamed |
| `file_copy` | none | A file duplicated (Duplicate, or Copy then Paste) |
| `file_delete` | none | A file deleted |
| `file_ask` | `replace` or `delete` | The window asked in its message box before replacing or deleting a file. A Yes (Replace) goes on to `file_save` `replace` or `file_delete`; from 4.4 the replace box also offers the next numbered name ("Sky (2)"), which goes on to `file_save` `new`. So the asks a player declined are the asks less all three |
| `file_failed` | `full` or `error` | A write to My Towers refused: the device is out of room, or another error |
| `files_copied` | a count | Once per device: the old save slots copied into My Towers, and how many |
| `tower_kept` | `file`, `folder`, `new`, `offered`, `download` or `failed` | From 4.9.0: another tower opened (File > Open…, New…, a picked or dropped file, or a 1994 import) and the tower left behind was kept: in its own My Towers file (`file`), in its own file in the linked folder (`folder`, from 4.11), as a new file under its name (`new`), or not at all (`failed`, said to the player). When My Towers couldn't take it, a message box offered it as a `.vctower` file (`offered`), and `download` follows when the player's click downloads it. Loading the Auto-save (Continue, or its row in the Open window) brings the same tower back, so it leaves nothing behind and sends nothing |
| `recent_missing` | `towers` or `folder` | A tower picked from File > Open Recent was gone: deleted from My Towers, or moved, renamed or deleted in the linked folder (or that folder unlinked). The game said so and took it off the list; nothing else changed |

File > Open Recent (2026-11-16) lists the last five towers opened or saved,
from My Towers or the linked folder, newest first. The list is a preference
on the device (`vc.recentTowers` in localStorage) and is never sent: a pick
sends its `menu_pick` (`recent_1` to `recent_5`, by line), then `files_open`
`recent`, then the open's own event. A file deleted from My Towers drops off
the list quietly as the File menu opens, so `recent_missing` counts only the
gone files a player actually picked.

`load_slot` still counts the Auto-save loading as the live tower (Continue;
its row in the Open window up to 4.10; File > Load in 4.1 and 4.2), and
`load_failed` a load that failed. Up to
4.2 the slots sent `save_slot`, `delete_save`, `rename_slot`, `saves_open`
(the Saved Towers window) and `splash_load_open` (the title screen's picker);
no build from 4.3 sends them, so a series that reads them stops there. A
`file_open` is not also an `import_save` or `import_tdt`: those still count
files picked from the device. A tower that opens sends `file_imported` either
way.

### Linked folder

The Open and Save As windows can also use a folder the player links on their
computer, in Chromium browsers (`docs/architecture/linked-folder.md`). Each
event is an `app_action` with a code in `detail`. A folder's name and a file's
name are the player's own text and are never sent.

| `action` | `detail` | When |
| --- | --- | --- |
| `folder_link` | `linked`, `cancel` or `refused` | The player chose Link a folder…: a folder linked, the picker closed without one, or the browser refused it |
| `folder_allow` | `granted` or `denied` | The player clicked Allow access… (or File > Save needed the OK again) and the browser answered |
| `folder_unlink` | none | The folder unlinked. Its files stay on disk |
| `folder_open` | `tower` or `tdt` | A file in the folder opened: a tower file or a 1994 `.TDT` file. It is not also a `file_open` or an `import_save`/`import_tdt` |
| `folder_save` | `new`, `replace` or `current` | The tower written into the folder: under a new name, over a tower file the player agreed to replace, or into the live tower's own file by File > Save |
| `folder_copy` | none | A file in the folder duplicated |
| `folder_failed` | none, `empty` or `autosave` | A folder step failed: the browser refused access, the disk was full, a name was taken, or another error. `empty`: the player opened an empty file, such as one a failed new-name save left (#2337). `autosave` (4.11): the once-a-minute autosave of a tower from the folder into its own file there failed; latched once a page life |
| `folder_mirror` | `on`, `off` or `failed` | The player turned the tower copy in the folder on or off (Keep a copy of my towers here too; "Keep the Auto-save here too" before 4.11), or a copy failed to write. `failed` is latched once a page life, since the copy retries every minute; a copy that worked sends nothing |

There is no `folder_delete` or `folder_rename`: the game never deletes or
renames a file on the player's computer (owner, 2026-11-15).

`app_action` `file_key` counts a File key that ran its command (version 4.1): `detail` is `open` (Ctrl+O, or Cmd+O on a Mac), `save` (Ctrl+S) or `save_as` (Ctrl+Shift+S). A key pressed in a text box, over a dialog, after the engine stopped, as a held key's repeat, or for a save on the title screen runs nothing and sends nothing. Its command's own event follows (`quick_save`, `files_open` and the rest), so a command's total stays the command's own event; `file_key` says how many of them came from the keys.

## The title screen's buttons

`app_action` `title_pick` counts a press on a title-screen button (owner,
2026-11-16), on a phone or a computer alike. `detail` is the button:
`continue`, `open` (Open Tower…), `new` (New Tower), `help` (How to Play),
`mute` (the speaker corner button), `install`, `update` (the Update button
beside Install, shown while a newer version waits; it opens the update
message), `release_notes` (the version number, a link to the release notes),
`sponsor`, `other_game` (the
news line's link to the window about our other game), `credit` (the credit
line's "A Gumlark game" link) or `exit` (Exit, shown
only in the desktop build when its shell offers it, `src/ui/desk/shellExit.ts`). Continue counts
however it was chosen: its button, Escape, or a click on the title
screen's empty background (on the 1994 desk that is the title window's own
empty face or poster; a click on the desk outside it does nothing). Each button's own event still follows (`files_open`
`open_title`, `help_open`, `mute`, `install_offer` `splash`, `sponsor_click`
`splash`, `other_game_open` `title`, `maker_click` `title`; New Tower's `new_game_started` once the tower is founded; the
version link's `page_changelog` landing with `detail` `title`), so a
command's total stays its own event and `title_pick` says what people did on
the title screen. A menu item that presses a title button for the player (File
> New… and Options > Sound on the title screen, or the desk's Start
menu) is that menu's own `menu_pick` or `desk_start`, never a `title_pick`.
The "Title screen: buttons pressed" dashboard tile splits it by `detail`. Read
it beside `desk_title_shown`, split by its `detail`, to tell a computer's title screen from a phone's.

## The Traffic readout's tap

`app_action` `traffic_jump` counts a click, tap, Enter or Space on the HUD's
Traffic readout while it names a floor (above Smooth): the view zoomed in on
the worst waiting line the readout names (`src/game/trafficHud.ts`). `detail`
is the readout's level at the tap: `busy`, `backed-up` or `gridlock`. Builds
before the readout followed live lines (app 4.13.1 and earlier) sent `shafts`
when the engine named the transports behind a floor's congestion reading, or
`none`. A tap while the readout says Smooth, or after the line has gone, does
nothing and sends nothing. Read it against sessions that saw the readout above
Smooth to tell whether players find the tap. The "Traffic readout taps"
dashboard tile splits it by `detail`.

## The Map's cards

`app_action` `map_card` counts a click or tap on the Map that opened a card
(`src/game/overviewMapCard.ts`): the room under the tap, or the nearest room
within reach, on the Eval, Pricing, Hotel and Occupancy views, and the shaft
serving the tapped floor nearest the tap on the Traffic view. `detail` is the
Map's view at the tap: `eval`, `pricing`, `hotel`, `occupancy` or `traffic`.
A tap on the Edit view, or one that lands near no room (on Traffic, on a floor
no shaft serves), opens nothing and sends nothing. Read it against sessions
that opened the Map to tell whether players use the Map to find a room's
gripe. The "Map card taps" dashboard tile splits it by `detail`.

## The manual's links to the game

The help site (help.verticopolis.com) reports through the same relay:
`page_help` and `page_changelog` count a visit's landing, `help_page_view`
every page read (`detail` its path), and `help_menu_pick` a pick on its menu
bar (`detail` the item's `data-help-item` code).

`help_offline_saved` (no `detail`) is sent once per device when the manual's
worker has saved the whole manual for offline reading
(`src/manual/manualOffline.ts`): the page sets the `vc_manual` cookie, which
holds only the manual's host, and sends the event when that cookie was not
there before. Help opened offline sends nothing, since nothing can reach the
relay then.

A landing's `detail` says where the visit started (#2037, owner 2026-11-12),
always one fixed code, never a URL or a referrer. A link the game opens carries
`?from=game&via=CODE` (`fromGameHref` in `src/ui/fromGame.ts`), the page reads
it once and takes both marks out of the address bar, so a copied or shared
link never carries them. The codes: `game_menu` (Help > Player's Manual, or
the desk's Start menu), `title` (How to Play, or the version number on the
title screen), `mode_badge` (the Tower
panel's mode badge), `compare` (a link in the Classic vs Modern table),
`welcome` (the version 4 welcome, through 4.22.0; the welcome is gone from the release after it, so a tab or installed app still on 4.22.0 or older that opens the manual from it reports `game`), `update_prompt` (All release notes),
`about` (the version number in About this game, and, in the desktop build only since 2026-12-23, the privacy link), `inspector` and `stats` (a problem line's Help
link on the room card or in Tower Statistics, #2036), `help_key` (F1 with
no room card up), and `recordings_prompt` (the recordings question's Privacy
link, desktop build only since 2026-12-23); `game` for a page the game opened without naming where (an older build,
still cached in a tab or an installed app); `direct` for every visit the game did not open (a
shared or saved link, a search, the gallery or the "page not found" page). A
reload of a tab the game opened reports its source again from that tab's
`sessionStorage`. Landings from builds before the change carry no `detail`.
In the game, `help_open` carries `detail` `game_menu`, `title` or `help_key` the same way.
The "Help landings by source" and "In-game Help opens" dashboard tiles split
them. `app_action` `help_game_link`
counts a press on its links to the game (owner, 2026-11-16): `detail` is
`bar_` for the title bar's button or `front_` for the front page's Play, then
`play` when it loads the game or `back` in a tab the game opened, where it
reads Back to game and closes the tab. The File menu's Play
Verticopolis/Back to Game item is `help_menu_pick` `game` instead.

`app_action` `help_bar_pick` counts a press on the Help bar along the bottom
of a page the game opened (#2035): `detail` is `run` (Keep my tower running),
`pause` (Pause it) or `back` (Back to game). The bar shows the tower's date,
money, population and stars, which the game sends to the page over the
browser's own channel; none of them is ever reported.

## Help links on problem lines

`app_action` `help_topic_open` counts a press on a problem line's **Help**
link (#2036): the room card's gripe, Won't lease, notice, access, long walk
and lobby lines, and the Tower Statistics rows that read as a problem.
`detail` is the surface and the topic joined by an underscore: `inspector`
(the room card, the hover card's F1 included) or `stats`, then a topic code
from `src/ui/helpTopics.ts` (`parking`, `recycling`, `noise`, `rent`,
`elevatorWaits`, `walkwayWaits`, `shops`, `access`, `farWalk`, `lobby`,
`wontLease`, `notice`, `housekeeping`, `cockroaches`, `nextStar`). It carries
no room, floor or tower detail. F1 with no card up opens the guide and counts
as `help_open`. The "Help links from problem lines" dashboard tile splits it
by `detail`.

## Sponsor link taps

`app_action` `sponsor_click` counts a tap on a link to the GitHub Sponsors page (owner, 2026-11-14). `detail` is `splash` for the title screen's corner link, `menu` for the menu bar's Help > Sponsor Verticopolis, or `help` for any help site link to that page (the sidebar's "Sponsor Verticopolis" entry and the front page's text). It is the tap only: whether anyone went on to sponsor is never known here, and the Android app shows no Sponsor link. It is not latched, so read taps, or sessions that tapped, and say which. A click, keyboard Enter or middle-click counts; a link opened from the right-click menu does not. The "Sponsor link taps" dashboard tile splits it by `detail`.

## Play recordings

The game asks "Can we use cookies and record your visit?" once, in a small
window at the bottom right, 20 seconds after the game starts (owner, 2026-12-22;
the studio's words since 2026-12-23, `src/game/replayFlow.ts`). Its Privacy
link opens the Privacy window below. Only an OK loads posthog-js, which keeps a
first-party cookie and records the page's DOM: the tower's canvas is blocked,
inputs are masked, and player text is scrubbed from text and from every attribute but the ones that only shape the page (`src/analyticsReplay.ts`). Named rooms are a player-text source (`src/game/playerTextSources.ts`), and the mask's name list rebuilds as soon as the game notes a new name, otherwise at most once a second.
Nothing else is captured by posthog-js (no autocapture, page views, errors,
console or feature flags). The question is never shown, and nothing records, in the desktop build,
anywhere but the live site (staging and previews included, for now), in an
automated browser (`navigator.webdriver`, or a user agent naming a bot, crawler,
spider, headless browser or Lighthouse), or for a visitor who is not counted
(`recordingsOffered` in `src/analyticsConsent.ts`). Only the live site
offers it, to ordinary visits. The answer is kept in the
`vc-consent` cookie (`yes` or `no`, a year, `Domain=verticopolis.com` on that
site and its subdomains so one answer covers them all, host-only on previews)
and never sent to PostHog. The posthog-js cookie is cross-subdomain too. While a recording runs, every
relay event carries its `$session_id`, so PostHog links counts to the replay;
the relay's own `distinct_id` (the per-tab session id) is unchanged, so the
`session_lengths` view reads the same as before. Recordings go through the studio's
shared address, `https://e.gumlark.com` (PostHog's managed reverse proxy); that
address and the project key live in one place, `src/posthogSetup.ts`.

`app_action` `recordings_answer` counts an answer to the question: `detail` is
`yes` (OK), `no` (No thanks) or `close` (the window's ✕, read as no). Sent
through the relay like every app action, so a `no` is counted too, with no
cookie. `app_action` `recordings_switch` counts Options > Share Play
Recordings: `detail` is `on` or `off`. That menu item is also a `menu_pick`
with item `recordings`. Both are new in this change, so a readout reads them
from the first build that sends them.

## The Privacy window

The studio's Privacy window (`src/ui/privacyWindow.ts`, drawn by the
components package) says what is recorded and counted, holds the recording
answer, and offers Don't count me and Count me again. It opens from Help >
Privacy…, the Privacy link at the end of the title screen's small print, the
recording question's Privacy link, and `#privacy` on the game's address.
`app_action` `privacy_open` counts it opening, with `detail` `menu`, `title`,
`recordings_prompt` or `address`; it is sent before the window can stop
counting, and only while the page counts. An answer given there is a
`recordings_switch` (`on` or `off`). Don't count me sends nothing, by design.
Count me again removes the cookie but leaves the page as it is, still
uncounted; counting starts again on the next visit.
The desktop build offers none of these ways in; About this game's privacy
link stays there.

## The window about our other game

`app_action` `other_game_open` counts the window about our other game opening, `other_game_click` a tap on its See it on itch.io button, which opens the game's store page in a new tab (owner, 2026-12-13), and `other_game_trailer` a tap on its Watch the trailer button, which opens the trailer on YouTube in a new tab (owner, 2026-12-21; a link only, nothing from YouTube loads in the game). `detail` is where the window was opened from: `menu` for the menu bar's Help menu item or `title` for the title screen's news line. Neither carries a destination, campaign tag or other identifier, and the button adds none to the address. A tap is the tap only: whether anyone went on to buy is never known here. The window is offered wherever the Sponsor link is, so the Android app and the desktop build offer none. Neither is latched, so read opens and taps, or sessions that opened or tapped, and say which. Offline neither button opens or counts anything. The "Other game window" dashboard tile shows the opens and store taps, split by `action` and `detail`, and the "Other game trailer" tile the trailer taps, split by `detail`.


## Links to our studio and our baseball game

Three links leave the game for our own sites, and each opens in a new tab: the
title screen's credit line, "A Gumlark game", and the Help menu's Gumlark item
to the studio's site (`https://gumlark.com/?utm_source=verticopolis`, owner,
2026-12-22 and 12-23), and the Help menu's BlipIt Baseball Legends item to that
game (`https://blipit.net/?utm_source=verticopolis`, owner, 2026-12-22). The one
tag, `utm_source=verticopolis`, is the same for every player and lets those
sites count visits that came from this game; nothing else travels in the
address, and both links keep `rel="noopener noreferrer"`, so the browser sends
no referrer either. The store, trailer and Sponsor links carry no tag.

`app_action` `maker_click` counts a tap on the credit line. `detail` is
`title`. A tap on the baseball game's item counts as `menu_pick` with `menu`
`help` and `item` `baseball_game`, and one on the Gumlark item as `item`
`gumlark` (see "The menu bar"). None carries the destination. All three show
wherever the Sponsor link does, so the Android app and the desktop build show
none. None is latched, so read taps, or sessions
that tapped, and say which. On the credit line a click or keyboard Enter
counts; a middle-click or a link opened from the right-click menu does not.

## Page not found

The "page not found" page (`src/404.html`) reports two `app_action` codes, so a broken link people follow shows up beside the pages that work. Neither carries the missing address: a mistyped path can hold anything a person typed or pasted.

| `action` | `detail` | When |
| --- | --- | --- |
| `not_found_view` | `game` or `help` | The page opened for a missing address on the game's site or the manual's (help.verticopolis.com, or /help on a build that serves the manual there) |
| `not_found_pick` | `game`, `manual`, `changelog`, `rooms`, `close` or `taskbar` | One of its buttons (Play the game, Player's Manual, Release notes, Every room), the window's close box, or the taskbar's Start button. A click, keyboard Enter or middle-click counts; a link opened from the right-click menu does not |

The "Page not found" dashboard tile splits both by `detail`. Read picks against views for the share of lost visitors who went on.

## The menu bar

Three events follow the version 4 menu bar (owner, 2026-11-14), from
`src/analyticsMenus.ts`. A trip into the menus is the time from a menu opening
with none open until the menus close. Each trip sends one `menu_open`, then one
`menu_pick` or one `menu_dismiss`; pointing from menu to menu inside a trip
sends nothing and is counted in `browsed` instead. A grayed item's click sends
a `menu_pick` with `grayed: true` and the trip goes on, so a trip can carry
more than one pick row. From 4.17.0 the title screen shows File's Save, Save As… and Close and
Help's Replay Getting Started grayed (up to 4.16 they were hidden there), so
`screen: title` picks of `quick_save`, `export`, `close` and `replay` arrive only
with `grayed: true`. Every value is a code from a closed list: never an
item's label, and never anything the player typed (Rename reports the pick,
never the name).

| Field | Values | Meaning |
| --- | --- | --- |
| `menu` | `file`, `edit`, `tower`, `window` (up to 4.2, and the 1994 desk's own Window menu after it), `options`, `help` | The menu opened, picked from, or open when the trip ended |
| `via` (open) | `click`, `keys`, `alt` | A click on a title, the keyboard on a focused title, or Alt with the underlined letter |
| `via` (pick) | `pointer`, `keys` | A mouse, pen or finger, or the keyboard |
| `screen` | `title`, `tower` | Over the title screen, or over a tower |
| `item` | `new_tower`, `quick_save`, `close`, `import`, `export`, `install_app`, `undo`, `redo`, `tower_info`, `map`, `statistics`, `rename`, `fire_rescue`, `exterminator`, `rules`, `tools`, `bulletin`, `status_bar`, `full_screen`, `settings`, `sound`, `recordings`, `screen_saver`, `appearance`, `control_panel`, `manual`, `compare`, `replay`, `sponsor`, `other_game`, `baseball_game`, `gumlark`, `privacy`, `about`, `window_tools`, `window_info`, `window_map`, `window_bulletin`, `window_tower_info`, `recent_1` to `recent_5`, `recent_none`, `other` | The item, by a code that does not change with its label (`MENU_ITEM_CODES`) |
| `browsed` | a count | Menus the trip showed, the last one included |
| `after` | an `item` code or `none` | The page life's previous real pick, so a breakdown shows what follows what without a paths query. A grayed click never becomes the next pick's `after` |
| `grayed` | `true`, `false` | The item was grayed out, so nothing happened |
| `state` | `on`, `off` | A checkmark item's new state (Tower Info, Map, Tools, Bulletin, Status Bar, Full Screen, Sound); absent on the others and on a grayed click |
| `how` | `outside`, `escape`, `tab`, `title`, `blur` | How a trip ended with no pick: a press outside the menus, Escape, Tab, the open menu's own title, or the window losing focus |

The 1994 desk (owner, 2026-11-15) has a Window menu of its own, with
`window_*` codes so its picks never mix with the Tower and Options items of
the same windows; on the desk, Status Bar and Full Screen move into it and keep
their codes, with `menu` reading `window`. From the release after 4.14.2 the
Tower menu leaves Tower Info, Map and Bulletin out while the desk is up (owner,
2026-11-21), so on the desk those windows arrive only as `window_*` picks and
Tower's `tower_info`, `map` and `bulletin` come from the ordinary layout alone.

File > Open Recent is a submenu: opening it sends nothing, and a pick from it
counts in the File menu (`menu: file`) as `recent_1` to `recent_5`, its line's
number, newest first. `recent_none` is the grayed "No recent towers" line, so
it only arrives with `grayed: true`.

Version 4.3 removed the Window menu (party and owner, 2026-11-15): Bulletin
moved to Tower, and Tools, Status Bar and Full Screen to Options. They kept
their codes, so their `menu` changes from that version on while `item` runs
on: count `bulletin`, `tools`, `status_bar` and `full_screen` by `item` across
the move, and expect no new `menu: window` rows. It also took Edit and Tower,
and File's Save, Save As and Close, Options' Tools and Status Bar and Help's
Replay, off the title screen, so `screen: title` rows for those end there.

Options > Full Screen is left out of the installed app on a phone (owner,
2026-11-15; `src/game/fullScreenItem.ts`). The common `display` property
(`standalone` or `browser`) already rides on every `menu_pick`, so the
"Menu bar: Full Screen by display mode" tile splits `full_screen` picks by it
and by `state`: from the release that carries the change, rows from phones in
`standalone` stop, while tablets, computers and browser tabs run on. No new
event or field was added.

In the desktop build, Full Screen showed no tick before the release that
carries `src/ui/desk/shellFullScreen.ts`, so every `full_screen` pick there
reported `state: on`, whichever way the window went. From that release its
`state` follows the window (the shell's answer as the menu opened), so read
desktop `full_screen` rows by `state` only from that version on.

Version 4.1 renamed the File items and kept their codes, so a series runs on
across the rename: `import` is Open…, `export` is Save As…, `quick_save` is
Save, and `saves` was Saved Towers… (gone in 4.3). File > Load (4.1 and 4.2)
sent `load_auto` and `load_slot_1` to `load_slot_3`; 4.3 removed it, and the
Auto-save and every tower open from the Open window (`files_open`,
`file_open`, `load_slot`). The File
keys are not menu trips, so they send no `menu_pick` and the menu funnels count
menus only: a key that ran sends `app_action` `file_key` (below), and the
command then sends its own event as from the menu.

The commands keep their own events too, so Settings from the menu sends
`menu_pick` `settings` and then `app_action` `settings_open`. Count the menu's
share of a command from `menu_pick`, and the command's total from its own event.
A funnel reads `menu_open` to `menu_pick`, and PostHog's paths read the order
of picks within a session; the "Menu bar" dashboard tiles are both
(`scripts/posthog-dashboard.mjs`).

The windows and cards that came with the menu bar report through `app_action`:

| `action` | `detail` | When |
| --- | --- | --- |
| `window_close` | `tower`, `bulletin` or `map` | The player's press on the Tower Info, Bulletin or Map window's own ✕ (`map` from the release after 4.7.0; through 4.7.0 a window-menu Close on the desk also sent `tower` or `bulletin`). Esc on the Map, the menus' own toggles (`menu_pick` rows) and the desk's window menu (`desk_win_menu <window>_close`, which presses the ✕ from a script) are not counted here |
| `window_move` | `tower`, `bulletin`, `map`, `dialog` or `card` | The first drag of that window in a page life (latched per window): Tower Info, the Bulletin and the Map off the 1994 desk (on it the desk sends `desk_window <window>_move`), any dialog (one latch for all of them) or the facility card, on the desk or off it. A double-click that puts a window home is not a drag. Through 4.7.0, `tower` and `bulletin` also fired on the desk beside `desk_window`, and `map`, `dialog` and `card` did not exist; from the release after 4.7.0 they read as above |
| `bulletin_read_back` | none | The player scrolled the Bulletin down from its newest line to read older ones, at most once per page life (`src/ui/bulletinReadBack.ts`). New lines arriving never move the Bulletin, so they never send it. From the release after 4.8.0; it counts the sessions that read the Bulletin's history. From the release after 4.11.1 the Bulletin no longer carries the daily breakfast, lunch and dinner rush lines (#2090), so a busy tower's Bulletin holds fewer lines and older ones stay in reach longer; compare read-back counts across that release with care |
| `welcome_shown` | none | The welcome window opened. Through 4.22.0 only: the release after it removed the welcome window, so it and the two rows below stop there |
| `welcome_close` | `ok`, `x`, `escape`, `backdrop` or `displaced` | How it went: its OK, its ✕, Escape, a click beside it, or another dialog taking its place. A page closed while it is up sends none |
| `welcome_link` | `first_tower`, `modes` or `whats_new` | One of its help links |
| `screensaver_start` | `idle`, `return` or `preview` | The screen saver came up: the paused tower sat untouched for the wait, the player came back to the tab after the wait, or the dialog's Preview |
| `screensaver_end` | `under_1m`, `1_5m` or `over_5m` | The screen saver ended, with how long it was up as a bucket |
| `screensaver_set` | `night`, `stars`, `express`, `endless`, `marquee` or `none` | The Screen Saver dialog's OK, with the saver picked |
| `appearance_set` | `standard`, `skyline` or `high_contrast` | The Appearance dialog's OK changed the scheme, with the new one. An OK that keeps the scheme sends nothing; the common `scheme` property carries the scheme on every event. The "Appearance: scheme changes" dashboard tile splits it by `detail`, and "Appearance: page loads by scheme" splits `boot` by `scheme` |
| `desk_shown` | `desk` or `pocket` | The 1994 desk came up over a tower (once per page life): `desk` for the full desk (a computer, or a sideways tablet), `pocket` for the pocket desk on a phone or upright tablet |
| `desk_title_shown` | `desk` or `pocket` (4.17.0 and later; none before) | The title screen came up in its window on the desk (once per page life): `desk` on a computer or a sideways tablet, `pocket` on a phone or an upright tablet |
| `desk_window` | `<window>_<verb>`: windows `tower`, `info`, `tools`, `map`, `bulletin`, `tower_info`, `control_panel`, `help` (the Help window, components 2.2.0 and later); verbs `min`, `restore`, `max`, `unmax`, `resize`, `move`, `close` | A desk window changed: minimized, brought back, maximized or put back (from its title-bar buttons, a double-click on its title, its taskbar button or its window menu), resized from its grip, or moved for the first time in a page life. `close` is the tower's ✕ (it runs File > Close) or the Control Panel's ✕ only; the Map, Bulletin and Tower Info ✕ keep their own events (`docs/ui/desk-windows.md`) |
| `desk_task` | `<window>_front`, `<window>_min` or `<window>_restore`, the window `title` on the title screen | A taskbar window button: it brought the window to the front, minimized the front window, or brought a minimized one back. The change itself is also a `desk_window` row, so `desk_task` says how many came from the taskbar |
| `desk_start_open` | `title` or `tower` | The taskbar's Start button opened its menu, over the title screen or a tower |
| `desk_start` | the menu item it ran (`btn-new`, `mb-import`, `desk-control-panel`, and in the desktop build `desk-shell-exit` when its shell offers Exit (`src/ui/desk/shellExit.ts`); up to 4.16 also `mb-close`, and before #2600 `btn-help`, `mb-screensaver`, `btn-settings`, `btn-about`) | A pick on the taskbar's Start menu, over a tower or the title screen (the same items on both from 4.17.0; up to 4.16 the title screen had only `btn-new` and `mb-import`). It is never also a `menu_pick`. Options > Control Panel… on the desk is a `menu_pick` with item `control_panel` |
| `desk_tray` | `update`, `display` or `sound` | A tray button: Update (opens the update message; on a phone's pocket desk only, while a newer version waits), the monitor (opens the Control Panel) or the speaker (sound on or off, which also sends `mute`). From 4.17.0 the title screen's tray has the monitor too |
| `desk_win_menu_open` | `taskbar` or `title_bar` | A window menu opened, from a taskbar button (right-click, Shift+F10 or the context menu key) or a window's title bar (right-click) |
| `desk_win_menu` | `<window>_<command>`, commands `restore`, `minimize`, `maximize`, `close` | A window menu pick. Restore, Minimize and Maximize also send their `desk_window` row |
| `desk_control` | `display`, `appearance`, `sounds` or `settings` | A Control Panel icon (the Screen Saver dialog, the Appearance dialog, sound on or off, or Settings), over a tower or, from 4.17.0, the title screen |
| `desk_help_menu` | `open_browser`, `print`, `exit`, `find`, `copy_link`, `theme_light`, `theme_dark`, `theme_auto`, `whats_new`, `report` or `sponsor` | A pick on the Help window's own menu bar (File, Edit, Options, Help; from the release after this change). The manual page in the window sends no `help_menu_pick` for it |

## Windows, exports and settings

These `app_action` codes say which windows, exports and settings get used. Each
carries the fact only, with no tower content. None is latched, so read actions,
or sessions that sent one, and say which.

| `action` | `detail` | When | Reading |
| --- | --- | --- | --- |
| `privacy_open` | `menu`, `title`, `recordings_prompt` or `address` | The Privacy window opens (see The Privacy window) | How often players look at what is counted, and from where |
| `about_open` | none | About this game opens (the version, the engine diagnostics and the privacy link) | How often players look for the version or the privacy link |
| `compare_open` | none | Classic vs Modern opens: the Help menu's comparison, the mode badge, or the Tower menu's rules before the first status pass | How often players look up what the two modes change |
| `stats_open` | none | The player opens the Statistics window. The exterminator's refresh, which reopens it, is not counted | How much the Statistics window gets used |
| `replay_onboarding` | none | The player asks for the Getting Started checklist again (Replay, from the Help menu or About this game). A replay that opens the checklist also sends `coach_opened` with `replay` true | How often players ask to see the checklist again |
| `export_save` | none | Save As… for a `.vctower` is chosen, before the file is written | Export attempts. `file_exported` counts the files handed over and `export_failed` the refusals |
| `export_tdt` | none | An export to a 1994 `.TDT` is chosen, before the file is written | The same, for `.TDT` files |
| `page_gallery` | none | A visit lands on the standalone `/gallery` page | Visits to the gallery page |
| `reduced_motion` | `on` or `off` | The player toggles reduced motion; `detail` is the new effective state, so it stays `on` when the device itself asks for less motion | How many players turn motion down, and back up |
| `steady_clock` | `on` or `off` | The steady-clock setting changes; `detail` is the new state | How many players keep the clock at one pace |

## `engine_status`

The reliability instrument for the 3.0 web release (release plan section 4.1,
step A1, in PR #1080; issue #1081). Code: `src/analyticsEngineStatus.ts`. Governed
definition: `scripts/engine-reliability.mjs`, pinned by
`src/engine-reliability.test.ts`.

**Why it is collected.** The #945 Reliability gate needs the share of engine
sessions that fell back to TypeScript (or stopped), counted by reason and by
build, with a confidence bound. Nothing else the game sends can tell a fallback
from a clean run. It also records when the engine save writer turns itself off,
the one silent failure the save path has.

**When rows go out.** One `settle` row per page life once boot has picked its
engine, sent before the boot's later steps so a throw in one of them cannot
lose it. A boot that throws before the game exists ran no engine and sends no
row; `$exception` reports it. Then one row for each later fallback or writer
latch-off. Past 10 such rows a page life drops repeats: the first row of a
reason it has not sent yet and the latch-off row still go out, so at most one
more row per code. When the cap drops a row, the next tab hide or page hide
sends a `summary` row with the true count, so a capped loop keeps its size
(the #841 lesson); `summary` rows are outside the cap, at most one a hide and
only after a drop. A reload is a new page life with its own `settle` row.

**What it never carries.** No error message, stack, tower name, path or URL.
Every value below is a code from a closed list in the code; the messages stay on
the device's console and on `window.__vcEngineBoot`, and the emitter is never
handed one. (A boot that throws still reaches `$exception`, as any uncaught
error does; see above.)

| Field | Values | Meaning |
| --- | --- | --- |
| `trigger` | `attempt`, `settle`, `fallback`, `crash-reload`, `writer-latch`, `summary`, `engaged` | Why this row was sent. `attempt` (#1090) goes once per page life when boot has chosen the engine, before the package loads, so a tab that closes or crashes during the load is still counted; it carries the settle row's fields as they stand then. `engaged` (#1090) goes once per page life at the first engagement (the running engine accepts a player's gameplay command, or 30 s of foreground play pass with the splash and dialogs closed and the game clock moving in every counted second) and names the engine running then. Neither counts toward the cap. `crash-reload` is a running Rust engine that trapped, sent just before the page reloads from its last autosave (#1422); it keeps the `engine` that crashed and counts as that page life's fallback |
| `engine_requested` | `ts`, `wasm`, `wasm-frame`, `wasm-worker` | The engine the page life asked for. A wasm-only build, which every deploy is, always sends `wasm`, whatever the URL says. The other values come from dev serves and tooling builds, and from rows sent before the Rust engine became the only engine. |
| `engine` | `ts`, `wasm`, `wasm-frame`, `wasm-worker`, `ts-fallback`, `none` | What runs when the row is sent. `ts-fallback` is a switchable build back on TypeScript (old rows and tooling builds only); `none` is a wasm-only build that stopped. After a fallback it stays `ts-fallback` for the rest of the page life. After a running engine's fault (#874) that is exact, since no later tower is hosted; after a refused tower the host can take a later one again, and no row reports that. |
| `build` | `switchable`, `wasm-only` | The bundle kind (`src/build/engineBundle.ts`) |
| `fallback_reason` | `none`, `boot-timeout`, `boot-error`, `package-mismatch`, `unverifiable`, `attach-refused`, `trap-command`, `trap-tick`, `trap-undo`, `trap-save`, `trap-census`, `other` | The latest fallback's reason. `package-mismatch` is a package this shell cannot use (engine files that are not the package this shell was built with, which the page's byte check refuses (#985), missing exports, a link error, a catalog of another version or one this build cannot draw, or, in a wasm-only build, no save writer), which is the deploy race (#1046), and sits outside the rate. (After the byte check has passed, a link error or a missing export is a broken build, not a mixed deploy, but it keeps this code for now.) `unverifiable` is a browser that cannot hash the engine files (an insecure context, a disabled `crypto.subtle`, or a digest call that failed), so the page refuses to run them (#985): the files may be fine, so it sits outside the rate, on its own line, like `package-mismatch`. `boot-error` also covers engine files that did not arrive whole. `attach-refused` is a tower the host would not take, including an engine that could not hand over its catalog. `other` is a boot step outside the engine that failed after the worker host started, or, on a running engine, a save or the reads when a tower is let go. The first three `trap-*` codes are a running engine's fault on the main-thread host (#874): a command (the undo capture's save just before an edit included), a tick, a frame sync or the per-frame event drain, and anything during an undo or redo. `trap-save` is a trap in the engine's save writer (#1205), such as the autosave a tab hide runs, and `trap-census` one in the slot census that reads a save's population (#1612). Builds that predate these two codes sent both as `trap-tick`. |
| `fallback_stage` | `none`, `load`, `start`, `adopt`, `undo` | Where the latest fallback happened: loading the package, the first tower (or a boot step just after it, for `other`), a later tower (a load or new game) or an undo or redo step (or a tooling restore). For a running engine's fault, how the faulted tower was hosted |
| `fallbacks` | integer | The running count for this page life. A reader takes its highest value per `page_life`, never the row count. |
| `writer_latched` | boolean | The engine save writer turned itself off this page life (also `writerLatched` on `window.__vcEngineBoot`). A running engine's fault (#874) also turns the writer off, and is reported as that fallback rather than here |
| `page_life` | random id | Minted in memory at the page life's first row and never stored, so a reload gets a new one. It only groups rows from one page life; it cannot link a page life to anything else. |
| `version` | the build's version | Which release sent the row |
| `sha` | the build's short commit (`__APP_SHA__`) | Which exact build, so two deploys of one version stay apart |
| `engaged_by` | `command`, `play` | Only on `engaged` rows: which branch engaged the page life. Absent reads as `none` |
| `trap_kind` | `none`, `unreachable`, `out-of-bounds`, `stack-overflow`, `poisoned`, `other` | Only once a running engine trapped in this page life (approved by Naftali 2026-11-13): what kind of trap it was, read from the error's type and message by `trapKind` in `src/wasmhost/hostFault.ts`, so no message is sent. `unreachable` is a Rust panic or abort, which is also how a failed allocation ends (a browser cannot tell the two apart); `out-of-bounds` a memory access outside the module's memory; `stack-overflow` a stack that ran out; `poisoned` a call on an object an earlier trap left borrowed; `other` any other trap. Absent reads as no trap |

**No longer sent.** The staged engine cohort is gone, since the Rust engine is
the only engine the shipped game runs. Builds before app 2.70.0 also sent
`stage`, `assigned_arm`, `selected_by` and `size_gated`, and the fallback
reasons `unclean-exit` and `marker-blocked`. They are not sent now, and old
rows keep them; the governed definition still reads them, and an absent value
reads as `none`, `default`, false, no attempt row or not engaged.

**Retired before it was sent.** #954 planned `divergence_reports`, a count of
commands the engine refused after the TypeScript instance accepted them. The
Rust engine is the only engine the game runs, so there is no second instance to
disagree with, and the field was never sent.

**How it is counted.** Only through `scripts/engine-reliability.mjs`: a window
holds the page lives whose `settle` (or `attempt`) row falls in it; sessions are
distinct `distinct_id`s in production, as in the `session_lengths` view; a page
life carrying a value the game never sends is left out and counted on its own
line. The overall rate counts the sessions with a settled page life that ran the
engine (one whose settle row already fell back on `package-mismatch` or
`unverifiable` alone did not); a session is a fault when any of those page lives
fell back for a reason other than those two, each of which is reported on its
own line. Rows from the retired cohort are read as they were sent: overrides and
the `unassigned` arm are left out unless asked for, and safety-suppressed page
lives (which ran TypeScript) are always left out and counted on their own line.
The bound is the exact one-sided 95% Clopper-Pearson bound, by build and by arm
as well. That rate is early telemetry. The fault count is a lower bound and the rate is
observed and coverage-limited, with unknown bias, because the relay has no
offline queue and a per-IP limit, a tab closed or crashed while the engine loads
is counted as having left (its `attempt` row is the only one it sent), runtime traps are reported only from
builds that carry #874, and the worker host reports only its first tower. The
script's header comment carries every rule and every gap.

## Retention and deletion

Events live in the PostHog project (US Cloud, project 524085) for as long as the
project's plan retains event data: one year on the free plan and seven years on
paid plans, per PostHog's events retention page as of 2026-10-20
(<https://posthog.com/docs/data/events-retention>). Retention cannot be
shortened to remove data. Nothing is copied
elsewhere apart from the aggregate reports the scripts print.

Because every event is personless, there is no person to delete and no way to
tie an event to a player who asks. To stop collecting a field, remove it from
the code and from this map in one change; old builds keep sending it until they
update. To remove events already stored, use PostHog's data deletion tools
(<https://posthog.com/docs/privacy/data-storage#data-deletion>) or its support,
filtered by event name; otherwise they age out with the plan's retention.
