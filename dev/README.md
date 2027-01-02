# Development tools

Not needed on the server. These let you try the app without a real recorder.

- `mock-recorder.mjs`: a small fake Trunk Recorder Pro. It serves the app, sends made-up calls
  every few seconds over the interface WebSocket and answers call searches (by system, talkgroup,
  unit and time). Its six talkgroups
  have short descriptions (1.2.0); `LONGDESC=1` gives Metro Fire Dispatch a long one, `ONESYS=1` (1.2.1) leaves only the Metro system, and `SITES=1` (1.2.1) gives Metro three sites and calls from an old site name. Run it with the path
  to the app folder and to TRP's `client.js` (in the Trunk Recorder Pro source under
  `docs/api/client.js`):
  ```bash
  EVERY=4000 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/trunk-recorder-pro/docs/api/client.js
  ```
  Then open http://localhost:8099/. `PORT=8098` serves on another port; `PATCHES=1` adds calls on patch supergroups not in the talkgroup list and turns `recordUnknown` off (`patch-search-test`, `screenshots.mjs`); `BULK=1` swaps the calls
  for 8000 of a busy talkgroup over three days and 5 of a quiet one, one a day (used by
  `multi-tg-search-test`, which starts its own mock on 8098; `CLIENT=` points it at `client.js` if
  it isn't in `~/work/trp/`).
- `*-test.mjs`: browser tests (`search-test` run-on playback, `live-filter-test` the search filters,
  `tag-group-test` the tag and group keys and multi-select filters, `collapse-test` and `system-bar-test` folding systems, `avoid-test`, `backlight-test`, `live-light-test`, `hold-keys-test`, `history-run-test`, `history-single-test`, `history-scroll-test`, `history-noscroll-test`, `rotate-hold-test`, `volume-hold-test`, `reset-test` (Search RESET clears every filter), `fullscreen-test` (Menu Fullscreen on/off), `search-view-test` (FILTER folding, still and playing search lines, the SELECT TG light), `columns-test` (Search > COLUMNS: fields, order, the 5-field cap, DEFAULTS, scroll speed, unit names; 1.2.0: playing a result leaving LIVE FEED off, the Live Feed On / Off label, ■ with LIVE FEED off not turning PAUSE on, and with it on turning PAUSE on and keeping the queue), `search-center-test` (the playing search line glides to the middle of the list), `queue-cap-test` (live arrivals beyond 100 calls; run the mock with `EVERY=120`), `live-jump-test` (LIVE FEED during a history replay, the QUEUE flag, the blinking Q:; run the mock with `EVERY=2000`, as for `history-noscroll-test`), `search-dock-test` (Search below or beside the display, covering it only with FILTER or COLUMNS open), `history-columns-test` (Settings > HISTORY COLUMNS), `guide-test` (Menu > USER'S GUIDE), `button-layout-test` and `layout-touch-test` (Settings > EDIT KEYS), `skip-hold-test` (SKIP NEXT held: +5 in the history and in search results), `night-mode-test` (HOLD TG held: Night mode), `speed-test` (Settings > PLAYBACK SPEED: under Volume, SPD at the right of the TAG line of the display (hidden behind NO LINK), kept after reload, calls playing shorter or longer and carrying on mid-call), `reset-test` also checks RESET sits at the bottom right, `history-empty-test` (the history is blank before any calls, in every key style, Night mode and backlight off), `backlight-off-test` (Settings > Screen backlight off), `iphone-test` (an iPhone stand-in in Chrome: no fullscreen or rotation lock, ROTATE's note, 16px typing boxes, volume and MUTE, the install tags), `rotate-auto-test` (ROTATE with Fullscreen off: locking where the browser allows it, going fullscreen for the lock where it doesn't, AUTO handing rotation back to the phone), `vol-keys-off-test` (simultaneous volume presses), `volume-curve-test` (even-sounding volume steps, key beeps following the volume and silent at 0), `mute-test` (MUTE on the display at volume 0, blinking, in day and Night mode and with the backlight off; Vol 1 to Vol 14 and Vol Max, bold and steady with no box, fitting beside the date down to 320px wide), `firefox-landscape-test` (1.1.0: turning to landscape and back with the resize events swallowed and with a stale window size, as Firefox on Android does in full screen: the landscape layout, no key over the display or the history, nothing off the screen; and the same with Chrome's normal events), `unit-tone-test` (1.1.0: a talkgroup's alert box opening silent with Off kept, the hold's release picking nothing, a real tap picking and playing a tone; UNIT NAMES naming a tone-only radio by the recorder's name, its call tag or "Unit 1234" without saving it), `reset-app-test` (1.1.0: Settings > RESET APP: its place, the box with CANCEL and RESET, CANCEL changing nothing, RESET clearing every saved choice and restarting on the main screen with first-install defaults, other storage left alone), `multi-tg-search-test` (1.1.0: Search with several talkgroups ticked: a quiet talkgroup's 5 calls over 5 days all shown, unchanged when a talkgroup with no calls is ticked too, merged newest first with a busy one, MORE carrying on in order with no repeats), `desktop-test` (1.1.0: the desktop layout at 1440x900 with a mouse: scanner on the left, history on the right, filling the window's width (2400px at most, centered on an ultrawide) at 1x; browser zoom at 125% and 150% making the display, keys, history, Search, Settings and Select TG text all that much larger; the divider: starting at 1x, dragging larger and smaller, stopping at 1x and where the keys still fit, End and reload, a shorter window shrinking it, arrow keys and Home, kept after reload, double-click back to automatic, in the backup, none on a phone; 7 history columns at first, any number allowed; Settings, its screens, Select TG and Search (FILTER open too) in the history's place with the display and every key still pressable, SELECT TG and ⚙ swapping screens, one Back closing; Search following a resize; the computer's own history columns with no limit (all 17 picked; Search's COLUMNS too), kept apart from the phone's 5; back to the phone layout below 1000px; desktop, not phone landscape, in a short window; a touch tablet and a phone unchanged), `keep-lock-test` (1.1.0: Firefox dropping the rotation lock in full screen: the lock made again when the screen turns against ROTATE, at most once a second, not when it turns the way ROTATE asks, not out of fullscreen), `tap-light-test` (1.1.0: a double tap on the display lights it for 5 s with no call playing; not a single tap, slow taps or a hold; not with Screen backlight off; still with Keys Locked; a call starting takes over with the 3 s afterglow), `back-test` (closing every screen, EDIT KEYS included, leaves no history entry behind, so one back leaves the app), `blotter-test` (Settings > BLOTTER URL: where it sits, refused addresses, the Blotter hint in every key style and Night mode, LIVE FEED held opening the page with mouse and touch with no opener or referrer, taps unchanged, and no hold with no address), `lock-keys-test` (PAUSE held: Lock Keys; every key tapped or held while locked only moves and gives the low beep, silent at volume 0; KEYS LOCKED in day, Night and backlight off; Settings, the history double-tap and EDIT KEYS still working; kept after reload; PAUSE held again unlocks), `search-hold-test` (a held Search line offers include, exclude, Call Details, MARK or UNMARK and Cancel. Bookmark changes survive Cancel and outside taps, sliding isn't a hold, the release taps nothing, double-tap and ▶ unchanged; the Talkgroups find box by ID and name, kept ticks, Enter, and the list above a phone keyboard; CLEAR under the find box: grayed out with nothing ticked, in view when the list scrolls, unticking hidden ones too, the list kept open and the filter count updated), `search-refresh-test` (Search reloads its results on every opening, filters kept, a playing result brought back into view), `slider-fill-test` (Settings sliders: the blue fill follows the knob on opening, dragging and VOL − / VOL +), `features-test` (1.1.0: alert tones from a held Select TG line, ALERT on the display and Settings > Alert tones; scan lists SAVE AS, *, UPDATE, RENAME, No list, SELECT TG held, DELETE; unit names from a tap on the displayed unit name, UNIT NAMES with ADD and DELETE, back closing only the box; BACKUP SETTINGS file name and contents, RESTORE SETTINGS, foreign and bad files; Key Beeps off), `app-fullscreen-test` (also: no AUTO on ROTATE in the installed app or with Fullscreen on, a saved AUTO becoming PORTRAIT, AUTO back with Fullscreen off; the installed app opening full screen: no fullscreen request on the first tap, ROTATE or Settings > Fullscreen, the rotation lock still made, the note under the setting; a browser tab unchanged), `remeasure-test` (the app's height is measured again on coming back into view, on fullscreen changes and on resizes, with a second pass a moment later; a left-over page scroll is undone; a focused typing box leaves the height alone; every key fits after the Blotter round trip), `press-look-test` (every key goes down while touched or held and back up when let go or slid off; the reboot turns PAUSE on only with LIVE FEED on), `radio-codes-test` (hold LIVE FEED to open Codes: with no radio-codes.txt, how to add one (where it goes, the format, a made-up example, keep a copy); with one, its sections and the links to them, two-column rows, smaller lines under a row, a header row, notes, a wider first column for long labels, markup shown as text and never run; an edited file read fresh on the next opening; an empty file, a removed file and no connection each saying so; read with no-store and passed by the service worker; it writes and removes its own made-up file in the app folder), `display-names-test` (display name taps, hold for Call Details and queue links), `quality-test` (signal meter placement, single and multiple sites, missing measurements and frame totals), `details-test` (a history line held opens its details: Call, Talkgroup, Units, System and Recording Quality in that order, your names, tone and flag, each radio with its key-up times, no replay button, the release playing nothing; a radio and SEARCH THIS TALKGROUP opening Search for their calls; DOWNLOAD saving the audio, and a message when the recorder no longer has it; a double tap still playing),
  `scroll-line-test`, `firefox-touch-test`, `ios-blotter-test` (1.2.0: with an iPhone user agent and swapped shortcuts, LIVE FEED held showing OPEN BLOTTER, a link with no opener or referrer, for 5 s; a tap on it opening the page; LIVE FEED unchanged; a tap on LIVE FEED not showing it), `idle-release-test` (mock on 8096, idle media release in the foreground and background, reconnect without playback, Live Feed, replay and Search), `description-line-test` (two-line word wrapping, truncation, resizing and full text in Call Details), `unit-list-search-test` (1.2.1, its own mock on 8093 with `PATCHES=1`: several units in the Unit box separated by commas, names and unit IDs mixed, digits alone still one unit ID, a quoted name with a comma (straight and curly quotes), part of a quoted name matching, empty entries skipped, names with no radio noted), `one-system-search-test` (1.2.1, two mocks of its own: `ONESYS=1` on 8092, where Search picks the only system at once, lists its talkgroups, doesn't count it in FILTER and keeps it after RESET; the usual three systems on 8091, unchanged), `site-search-test` (1.2.1, its own mock on 8090 with `SITES=1`: the Site list from the settings and from calls (an old site name), the same under All systems as with a system picked, filtering by site with and without a system, RESET), `flags-test` (1.2.2, on 8099 with `EVERY=4000`: the FLAG choice in the talkgroup and unit boxes (Off and 8 colors, saved, CANCEL and Off), the flag before the talkgroup and unit names on the display in the display's ink and still, the colored flags in the history (Talkgroup name and Unit names, a flagged radio with no name by its ID) and in Search's still and scrolling lines, the flag mark in Select TG, Settings > UNIT NAMES/FLAGS (its title, the flag icons, the options' order), the Status column, and talkgroup flags in the backup), `freq-label-test` (1.2.1, on 8099: FREQ where it fits, F on a 320-wide phone and a small phone sideways, nothing cut off), `keep-alive-test` (1.2.1, its own mock on 8094, out of view faked: the 20 Hz keep-alive tone at about -57 dBFS RMS only while out of view with LIVE FEED on, off in view and when idle, never with an iPhone user agent), `media-pause-test` (1.2.1, its own mock on 8095: the lock-screen pause and play working as PAUSE both ways, the lock-screen state following the PAUSE key, a separate Web Audio loop during PAUSE, both loops stopping during live audio, a second lock-screen Pause resuming playback, a pause within 2 s of leaving the screen ignored, the tone staying on while paused out of view), `patch-search-test` (1.2.0: patched calls, starting its own mock with `PATCHES=1` on 8097: a heard supergroup in Search's Talkgroups list with `recordUnknown` off and not in Select TG, Include patched calls finding a talkgroup's calls on supergroups (from the history and the store) and not another patch's, unticked and counted by FILTER, tags matching a patch's talkgroups, "Patch: …" names on the display and in the history, RESET ticking it again)) run with [Playwright](https://playwright.dev/) against the mock:
  ```bash
  npm install playwright && npx playwright install chromium
  node dev/search-test.mjs
  ```
  Set `CHROME=/path/to/chrome` to use an installed Chrome, or `URL=` to point at another address.
- `screenshots.mjs` (set `SPECTRUM_DEMO=1` for simulated speech-band frequencies and run the mock with `PATCHES=1` too since 1.2.0, for desktop.png's patched calls): retakes `main.png`, `signals.png`, `night-mode.png`, `desktop.png`, `select.png` and `talkgroup.png`
  against the mock (run it with `EVERY=1000 CYCLE=1` so a queue builds):
  `DOC_SHOTS=./docs node dev/screenshots.mjs ./trp-scannerpro/screenshots`. The main and night images show 12 and 20 keys. Only Night mode uses mixed key colors. The docs folder gets the unlit 16-key editor, Audio Filters, group editing, saved searches, result options, Search selection, downloads, landscape display, the voice mode picker and the silence scan warning.
- `make_icons.py`: draws the app icons (needs Python with Pillow).
- `queue-cap-engine-test.mjs`: the queue cap in the playback engine alone, no browser or mock:
  `node dev/queue-cap-engine-test.mjs`.
- `skip-hold-engine-test.mjs`: SKIP NEXT's hold (+5) in the engine alone: `node dev/skip-hold-engine-test.mjs`.
- `lists-alerts-engine-test.mjs`: scan lists (new talkgroups off while one is loaded) and alert tones in the engine alone: `node dev/lists-alerts-engine-test.mjs`.
- `loop-tone-test.mjs` (1.6.8): the silent loop that keeps the lock screen controls holds one steady, very low level with smooth fades at its ends, so it makes no tone or clicks. Starts its own mock on 8093.
- `speed-engine-test.mjs`: the pitch-keeping time-stretch alone (length, pitch and level at every speed, and how long a 60 s call takes): `node dev/speed-engine-test.mjs`.

### Queue and Search checks for 1.2.5

Run `node --test dev/*engine-test.mjs` for queue order, interrupted calls, pause,
stop, late refills, retry and overlap cases. For deterministic browser checks,
start the mock with `EVERY=600000` and run `node dev/backlog-test.mjs`,
`node dev/search-playback-test.mjs` and `node dev/reconnect-test.mjs`.
Use `EVERY=120` for `node dev/queue-cap-test.mjs` to exercise live arrivals.

### Playback and search regression checks

Run `node --test dev/reliability-engine-test.mjs` on Node 22 or newer. It uses
simulated time for retry and playback errors and feeds the scanner 100,000 recordings.

With the mock running, use `node dev/history-reuse-test.mjs` to check 100 replay
highlights, row reuse and a rename. `node dev/reconnect-test.mjs` interrupts a pending
query on the mock socket and checks that the next connection refills the queue once.
Use only the local mock for these tests. The existing multi-talkgroup test also checks
that independent requests overlap and that pagination stays in order.

Set `MOCK_HOST=localhost` to listen only on the local machine.
Set `CYCLE=1` on the mock for the details and tag/group tests. This cycles through Metro talkgroups
in order so the saved unit name and flag belong to the system being tested.

### Queue controls, saved searches and sleep timer

Run `node --test dev/queue-actions-engine-test.mjs` for queue limits, clear, jump,
skip, sleep and outstanding refills. With a local mock and Playwright, run
`node dev/listening-controls-test.mjs` for the queue, timer cancellation, simulated
sleep and the static fallback. `node dev/sleep-close-test.mjs` opens a real popup
and waits a full minute for it to close. `node dev/saved-searches-test.mjs` covers
relative dates, multiple filters, persistence, backup and restore.
Use `CYCLE=1` for the search refresh test so the mock sends Metro calls.
Run `node dev/queue-layout-test.mjs` with the mock to check the full history, queue
and saved-search controls at four phone sizes in portrait and landscape.

### Signal and backlight checks for 1.3.0

Run `node --test dev/signal-matches-test.mjs` for saved patterns, tolerances and diagnostics.
With the mock running at `EVERY=9999999`, run `dev/signals-test.mjs`, `dev/tg-backlight-test.mjs`
and `dev/quality-test.mjs` with Node for playback, settings, backup and receiver names.

### Checks for 1.3.1

Use the local mock with `EVERY=9999999`. Run each script with Node.

- `dev/shortcuts-signal-columns-test.mjs` checks startup colors, swapped shortcuts, signal names and separate outlines in History and both Search lines.
- `dev/saved-searches-test.mjs` checks time presets, gray dates and custom filters.
- `dev/listening-controls-test.mjs` covers the sleep countdown through 24 hours.
- `dev/vol-keys-off-test.mjs` checks that holding both volume buttons leaves volume unchanged and each button still works.
- `dev/keypad-test.mjs` covers required keys, gaps, optional actions, Settings shortcuts, layout switching and filter warnings. `dev/layout-names-test.mjs` checks renaming, deletion, cancellation and persistence.

### Checks for 1.5.0

- Run `node dev/default-layouts-test.mjs` with the standard mock to check the three protected layouts, key order and saved layout upgrades.
- Run `node dev/tg-group-edit-test.mjs` to check group editing, preserved names and listening states, and SELECT ALL in recording Search.
- Start the mock with `BULK=1 EVERY=9999999` for `node dev/search-order-test.mjs`. It checks 8,005 calls, both sort orders, merged talkgroups, date boundaries and equal timestamps.

### Checks for 1.4.1

With the local mock at `EVERY=9999999`, run these Playwright checks individually.

- `node dev/edit-keys-test.mjs` checks the KEY COLORS hold, tap, Back, Cancel and Save on mobile and desktop.
- `node dev/dedicated-keys-test.mjs` checks shortcut labels in both key groups, swapped actions and saved layouts.
- `node dev/keypad-expansion-test.mjs` checks 12, 16 and 20 positions, gaps, swapping at capacity and restoring a backup.
- `node dev/tg-filter-test.mjs` checks filtered system controls and system-wide counts.
- `node dev/column-priority-test.mjs` checks starred fields, spacing, saved choices and backup restoration.

### Checks for 1.3.3

Start the local mock with `EVERY=9999999` so only the test supplies new calls.

- `node dev/search-progress-test.mjs` checks the S counter, blinking, estimated playback time, pause, return to results and handoff to queued calls.
- `node dev/audio-download-test.mjs` uses a second loopback server to verify that canceled transfers close, repeated pauses reuse audio and interrupted loads retry on resume.

Run the column, History column and desktop checks with the usual mock settings to check defaults, limits and saved layouts.

### Checks for 1.5.4

Run the mock with `EVERY=9999999` and use a fresh browser profile. Use a temporary app copy for the Codes test, which writes a sample file.

- `dev/listening-test.mjs` checks the new keys, timer, stats, columns and bookmark actions.
- `dev/bookmark-cleanup-test.mjs` and `dev/bookmark-backup-test.mjs` check file availability, merging, older backups, large files and storage failures.
- `dev/search-playback-test.mjs` covers result navigation and the expanded and collapsed layouts. Restart the mock with `BULK=1` for `dev/search-order-test.mjs`, including searches across 6,000 nonmatching calls.
- `dev/tg-group-edit-test.mjs` covers tag edits. `dev/radio-codes-test.mjs` checks section navigation, hiding and desktop layout.

### Checks for 1.5.5

Run the mock with `EVERY=9999999` and a fresh browser profile per check.

- `search-systems-test.mjs` replaces configured systems and checks fallback, saved filters and local names.
- `combined-filters-test.mjs`, `search-exclusions-test.mjs` and `search-hold-test.mjs` cover multi-system selections, patched calls, picker controls and the first Play tap after closing Search result options.
- `search-enabled-test.mjs` checks both snapshot shortcuts with Scan Lists, no matches and large selections. `tg-sort-test.mjs` checks sorting, editing and backup restoration. `tg-filter-test.mjs` checks both bordered sections.
- `display-names-test.mjs` covers Group · Tag. Run `node --test dev/recording-test.mjs` for file metadata and format fallback. For `details-test.mjs`, restart the mock with `CYCLE=1 EVERY=2300`.

### Checks for 1.6.0

- Use `relink-test.mjs` with its local relay to exercise connection recovery. Run `backlight-hold-test.mjs` against a quiet mock to check lighting between calls.
- Use `signal-search-test.mjs` and `signals-test.mjs` for per-system ordering, reset, backups and playback priority. Run `search-hold-test.mjs` and `search-exclusions-test.mjs` for bookmark changes in Search.

- Run `node --test dev/recording-test.mjs dev/signal-matches-test.mjs` from the repo root for recording metadata and signal matching.
- With the mock recorder and `EVERY=9999999`, run `saved-searches-test.mjs` for rename, cancel, filter updates and backup. Use `row-order-test.mjs` and `reorder-options-test.mjs` for touch and mouse ordering.
- Check key colors and labels with `mixed-keys-test.mjs` and `key-hint-spacing-test.mjs`. Use `avoid-indicators-test.mjs`, `listening-test.mjs`, `silence-test.mjs` and `app-fullscreen-test.mjs` for playback controls and startup.
- Use `EVERY=1250` for `columns-test.mjs` and `history-columns-test.mjs` so new calls populate the lists.

### Checks for 1.5.7

Use the same mock setup below. Run `node --test dev/search-playback-engine-test.mjs dev/signal-matches-test.mjs` for replay eligibility and tone matching.

- `signal-search-test.mjs`, `signals-test.mjs` and `combined-filters-test.mjs` cover color swatches, scoped signal matches and Back navigation. `saved-searches-test.mjs` includes the rolling 30-day range.
- `bookmark-backup-test.mjs` covers custom paths. `search-download-test.mjs` checks the action row. `guide-test.mjs` checks guide navigation.
- `app-fullscreen-test.mjs` simulates Android system bars after leaving Search, Settings and Select TG. Confirm actual gesture behavior on a phone.
- Keep [the searchable guide](../docs/Users-Guide.md) in sync with the guide in `index.html`. Set `DOC_SHOTS=./docs` for the additional documentation captures.

### Checks for 1.5.6

Run the local checks from the repository root.

```sh
node --test dev/recording-test.mjs dev/signal-matches-test.mjs dev/silence-engine-test.mjs dev/search-playback-engine-test.mjs
```

Start the mock with `EVERY=9999999` and use a fresh browser context per test.

- `voice-mode-test.mjs` exercises simulated trunked and conventional records on phone and desktop layouts. It covers the LCD, Call Details, optional columns, combined filters and saved searches.
- `signal-diagnostics-test.mjs` opens Call Details from Search, checks the report and exercises clipboard and manual copy. `signals-test.mjs` checks signal display, color priority and restore.
- `silence-test.mjs` checks automatic skipping, manual playback and backup. `silent-scan-test.mjs` checks the warning, paging, quick and full scans, unavailable files and cancellation. Both use mock audio by default. Use the local mock only.
- `search-playback-test.mjs` and `search-progress-test.mjs` cover live collection during Search and the queue handoff. Run `guide-test.mjs` and `column-priority-test.mjs` for navigation and column preferences.

### Checks for 1.6.1

- Run `node --test dev/*-engine-test.mjs dev/player-cleanup-test.mjs` for playback order, transcript deadlines, queue controls and audio cleanup.
- With the mock recorder and `EVERY=9999999`, run `guide-test.mjs`, `transcripts-test.mjs`, `transcript-pages-test.mjs`, `transcript-wait-test.mjs`, `display-options-test.mjs`, `avoid-indicators-test.mjs`, `history-reuse-test.mjs` and `bookmark-backup-test.mjs`.
- Keep local backups and radio codes outside release packages. Use simulated calls for screenshots. Set `DOC_SHOTS` to the documentation image directory to include Display Options and Backup/Restore.

### Checks for 1.6.2

- Run the queue actions, queue cap, speed and Search playback engine tests with Node. With the mock recorder and `EVERY=9999999`, run `guide-test.mjs`, `settings-shortcuts-test.mjs`, `archive-test.mjs`, `display-options-test.mjs`, `listening-controls-test.mjs` and `queue-layout-test.mjs`.
- With `DOC_SHOTS` set, the screenshot script also captures startup and a guide search for the Transcribe plugin.

### Checks for 1.6.4

- Run the queue cap, queue actions, transcript wait, Search playback and silence engine tests with Node.
- With the mock recorder and `EVERY=9999999`, run `performance-test.mjs`, `silent-scan-test.mjs`, `mixed-keys-test.mjs` and `guide-test.mjs`. Use `BULK=1` for `search-cleanup-test.mjs`.
- Set `DOC_SHOTS` to capture App Performance and queue limits. Browser memory readings vary, so compare trends on the same device.

### Checks for 1.6.3

- Run the recording, signal matches, transcript wait, queue actions, queue cap and Search playback engine tests with Node.
- With the mock recorder and `EVERY=9999999`, check recorder status, lost frames, quality, voice mode, startup audio, transcript waiting, reverse History, History reuse, signal diagnostics and search, mixed keys, display options and the guide.
- Set `DOC_SHOTS` to include Recorder Status, Recording Quality and the Edit Keys color picker.

### v1.6.5 release checks

Run `node --test dev/{long-audio,player-cleanup,speed-engine,silence-engine,transcript-learning,transcript-wait-engine}-test.mjs` in Bash or Zsh. With the mock recorder running, use the keyboard, desktop-panel-keys, hide-keys, search-checkbox, guide and performance browser tests. Run radio-codes-test only against a disposable app copy with APP pointing to that folder with a trailing slash. Set DOC_SHOTS to a separate output directory for the documentation screenshots, including both hidden-key layouts.

### v1.6.6 release checks

Run `node --test dev/duplicates-engine-test.mjs` for the timing, preference, fallback and queue cases. With the mock recorder at `EVERY=9999999`, run `duplicates-test.mjs` for preferences, backup restore, History, Call Details, Search and App Performance. Use `search-playback-test.mjs` and `desktop-panel-keys-test.mjs` for desktop LIVE FEED and keyboard behavior. Use `landscape-display-test.mjs` to check upright desktop resizing and phone rotation.

### v1.7.1 display and group editing

With the mock recorder at `EVERY=9999999`, use `startup-layout-test.mjs` and `default-layouts-test.mjs` to check the first visible keypad, presets and saved layouts. Run `display-options-test.mjs`, `display-items-test.mjs` and `display-names-test.mjs` for startup labels, counter animation, key LEDs, ID sizes and backup settings. Use `tg-group-edit-test.mjs` to check group and tag holds, single taps and saved listening states.

### v1.7.2 audio filters and desktop shortcuts

`StreamPlayer` routes call audio through enabled Web Audio filters before the volume control. Since v1.7.4, the spectrum reads the last active filter or the source when both filters are off. Alert tones bypass both filters. Signal matching uses recorder metadata. Settings and backups store `highPass`, `highPassHz`, `lowPass`, `lowPassHz` and `heldAudioFilters`. A manual selection or reset clears the filters remembered by the hold action.

With the mock recorder at `EVERY=9999999`, run `audio-options-test.mjs` for cutoff controls, live routing, alert bypass, reset and backup restoration. Use `display-key-test.mjs` for both optional keys and off/restore behavior. Use `keyboard-test.mjs` and `desktop-panel-keys-test.mjs` for A (Audio Filters), D (Display Options), X (AVOID), Esc and keyboard focus. Run `guide-test.mjs` for navigation, search and table sizing.

### v1.7.3 multisite duplicates

`engine.js` compares each candidate with every group member. Same-TG matches require distinct sites (prefer IDs, otherwise compare names), millisecond starts within 250 ms and overlapping audio. Length differences over 1 s require 95% coverage of the shorter recording. Site selection precedes talkgroup preference. `recording.js` shares quality and frame totals with Call Details and Search. Skipped same-TG entries in `duplicateCalls` carry the played site for display, including late matches.

Run `node --test dev/duplicates-engine-test.mjs dev/recording-test.mjs` for overlap boundaries, incomplete metadata, quality ranking and replay. Run `dev/duplicates-test.mjs` against the mock with `EVERY=9999999` to check the Settings label, late site copies, History, Call Details, session count and replay from filtered Search.

### v1.7.4 playback and display

`Scanner._nextRecording()` previews History, Search and Live Feed without advancing a run. `StreamPlayer` keeps one speculative download or decoded buffer for calls up to 30 seconds. The 8 MiB limit applies to retained decoded preloads. Promotion reuses a pending transfer. A failed preload falls back to normal loading. App Performance counts used, discarded and failed preloads and includes the buffer in memory estimates.

`ts.recordingDelay` is backed up. The Audio Filters slider defaults to 500 ms and accepts 0–1,000 ms in 50 ms steps. Automatic playback measures from the previous end event. Preparation counts toward the gap. Catch Up bypasses the gap until manual speed input, interruption or completion. Speed keys step from the active rate.

The analyser taps the call before volume, separate from alerts. Both displays use the same 50 ms sampling interval. Desktop tab titles follow playback events independently of redraws, using hover and fine pointer detection without a minimum width.

Run `node --test dev/preload-test.mjs dev/player-cleanup-test.mjs dev/queue-actions-engine-test.mjs` for timing, fallback and cleanup. With the local mock at `EVERY=9999999`, use `recording-delay-test.mjs`, `audio-download-test.mjs`, `audio-options-test.mjs`, `catch-up-speed-test.mjs`, `audio-spectrum-test.mjs` and `tab-title-test.mjs` for browser checks.

### v1.7.5 receiver data and playback

TRP replaces the complete subscription list on each subscribe call. Keep product, active patch and optional spectrum topics together in `app.js`. The spectrum topic uses the running source index. `radio.js` releases the subscription on close, freeze or tab hide. The RF spectrum comes from the receiver. The audio spectrum still uses the Web Audio analyser.

Recorder Status listens for live status messages while open. Use TRP's `nowS` for elapsed recording time. Archive and warning requests run on open, reconnection or manual refresh. Site Activity pairs radio queries with the selected time range and ignores stale results.

`ts.encryption` stores seven controls. The same defaults and validation apply during startup, export and restore. Saved searches retain the encryption field even when regular Search hides the dropdown. For same-talkgroup copies on distinct sites, two transmission IDs require equality and 95% overlap of the longer audio span. If either ID is missing, use the v1.7.3 timing rules.

Run `node --test dev/encryption-engine-test.mjs dev/duplicates-engine-test.mjs` for playback and duplicate matching. With the v0.9.1 client and mock at `EVERY=9999999`, use `encryption-test.mjs`, `active-patches-test.mjs`, `radio-monitor-test.mjs`, `recorder-status-test.mjs`, `duplicates-test.mjs` and `hide-keys-test.mjs` for the related browser checks.
