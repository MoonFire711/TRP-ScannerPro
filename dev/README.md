# Development tools

Not needed on the server. These let you try the app without a real recorder.

- `mock-recorder.mjs`: a small fake Trunk Recorder Pro. It serves the app, sends made-up calls
  every few seconds over the interface WebSocket and answers call searches. Run it with the path
  to the app folder and to TRP's `client.js` (in the Trunk Recorder Pro source under
  `docs/api/client.js`):
  ```bash
  EVERY=4000 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/trunk-recorder-pro/docs/api/client.js
  ```
  Then open http://localhost:8099/.
- `*-test.mjs`: browser tests (`search-test` run-on playback, `live-filter-test` the search filters,
  `tag-group-test` the tag and group keys and multi-select filters, `collapse-test` and `system-bar-test` folding systems, `avoid-test`, `backlight-test`, `live-light-test`, `hold-keys-test`, `history-run-test`, `history-single-test`, `history-scroll-test`, `history-noscroll-test`, `rotate-hold-test`, `volume-hold-test`, `reset-test` (Search RESET clears every filter), `fullscreen-test` (Menu Fullscreen on/off), `search-view-test` (FILTER folding, still and playing search lines, the SELECT TG light), `columns-test` (Search > COLUMNS: fields, order, the 5-field cap, DEFAULTS, scroll speed, unit names, ■ turning PAUSE on and keeping LIVE FEED and the queue), `search-center-test` (the playing search line glides to the middle of the list), `queue-cap-test` (the 100-call queue; run the mock with `EVERY=120`), `live-jump-test` (LIVE FEED during a history replay, the QUEUE flag, the blinking Q:), `search-dock-test` (Search below or beside the display, covering it only with FILTER or COLUMNS open), `history-columns-test` (Settings > HISTORY COLUMNS), `guide-test` (Menu > USER'S GUIDE), `button-layout-test` and `layout-touch-test` (Settings > BUTTON LAYOUT), `skip-hold-test` (SKIP NEXT held: +5 in the history and in search results), `night-mode-test` (HOLD TG held: Night mode), `speed-test` (Settings > PLAYBACK SPEED: under Volume, SPD at the top center of the display (hidden behind NO LINK), kept after reload, calls playing shorter or longer and carrying on mid-call), `reset-test` also checks RESET sits at the bottom right, `history-empty-test` (the history is blank before any calls, in every key style, Night mode and backlight off), `backlight-off-test` (Settings > Screen backlight off), `iphone-test` (an iPhone stand-in in Chrome: no fullscreen or rotation lock, ROTATE's note, 16px typing boxes, volume and MUTE, the install tags), `rotate-auto-test` (ROTATE with Fullscreen off: locking where the browser allows it, going fullscreen for the lock where it doesn't, AUTO handing rotation back to the phone), `vol-keys-off-test` (Settings > Disable Volume Buttons), `volume-curve-test` (even-sounding volume steps, key beeps following the volume and silent at 0), `mute-test` (MUTE on the display at volume 0, in day and Night mode and with the backlight off), `back-test` (closing every screen, BUTTON LAYOUT included, leaves no history entry behind, so one back leaves the app), `blotter-test` (Settings > BLOTTER URL: where it sits, refused addresses, the Blotter hint in every key style and Night mode, LIVE FEED held opening the page with mouse and touch with no opener or referrer, taps unchanged, and no hold with no address), `lock-keys-test` (PAUSE held: Lock Keys; every key tapped or held while locked only moves and gives the low beep, silent at volume 0; KEYS LOCKED in day, Night and backlight off; Settings, the history double-tap and BUTTON LAYOUT still working; kept after reload; PAUSE held again unlocks), `search-hold-test` (a held Search line adds its talkgroup to the filters, sliding isn't a hold, the release taps nothing, double-tap and ▶ unchanged; the Talkgroups find box by ID and name, kept ticks, Enter, and the list above a phone keyboard), `search-refresh-test` (Search reloads its results on every opening, filters kept, a playing result brought back into view), `slider-fill-test` (Settings sliders: the blue fill follows the knob on opening, dragging and VOL − / VOL +), `press-look-test` (every key goes down while touched or held and back up when let go or slid off; the reboot turns PAUSE on only with LIVE FEED on),
  `scroll-line-test`, `firefox-touch-test`) run with [Playwright](https://playwright.dev/) against the mock:
  ```bash
  npm install playwright && npx playwright install chromium
  node dev/search-test.mjs
  ```
  Set `CHROME=/path/to/chrome` to use an installed Chrome, or `URL=` to point at another address.
- `screenshots.mjs`: retakes `main.png`, `night-mode.png`, `backlight-off-keys.png` and `search.png`
  against the mock (run it with `EVERY=1000` so a queue builds):
  `node dev/screenshots.mjs ./trp-scannerpro/screenshots`. `select.png` isn't retaken by it.
- `make_icons.py`: draws the app icons (needs Python with Pillow).
- `queue-cap-engine-test.mjs`: the queue cap in the playback engine alone, no browser or mock:
  `node dev/queue-cap-engine-test.mjs`.
- `skip-hold-engine-test.mjs`: SKIP NEXT's hold (+5) in the engine alone: `node dev/skip-hold-engine-test.mjs`.
- `speed-engine-test.mjs`: the pitch-keeping time-stretch alone (length, pitch and level at every speed, and how long a 60 s call takes): `node dev/speed-engine-test.mjs`.
