# Changelog

## [0.7.3]

### Changed
- History: keeps the last 100 calls (was 50).
- Search: result lines show the talkgroup name before its number.
- Keys: SELECT TG's hint reads "hold to reset". REPLAY LAST's "hold +10" sits at the same height
  as the other keys' hints.
- Keys: SELECT TG has a light: red while every talkgroup is on, yellow while some are turned off.
  It replaces the bar that asked, when the app opened, whether to turn them all back on.
- Search: the filters, from From to RESET, fold away under a **FILTER** button so more results fit
  on screen. Search opens with them folded, and a number on FILTER shows how many are set.
- Search: still lines show the time as hh:mm and leave out the TG number. The playing line's
  scrolling text has the full hh:mm:ss time and the TG number.
- Menu: a **USER'S GUIDE** button opens a scrollable guide to the app: what each key does on a
  press and a hold, what each light means, the display, history, Select Talkgroups, Search, the
  Menu and some tips. ✕ or back returns to the Menu.
- Settings: **BUTTON LAYOUT** lets you rearrange the keys. The main screen grays out except the
  keys; hold a key to pick it up and drag it. Resting over another key for half a second slides that key
  into the empty place, and letting go over a key swaps them. **SAVE** keeps the layout (in this
  browser only), **DEFAULT** slides every key back to its usual place, and CANCEL or back leaves it
  as it was. Each key keeps its light and its tap and hold actions wherever it goes.
- Settings (⚙): the screen's title reads SETTINGS instead of MENU. BUTTON LAYOUT, USER'S GUIDE and
  a new **REPORT AN ISSUE** button (it opens the app's GitHub Issues page in a new tab) are stacked
  one above the other, before the version and connection details. The about text is shorter.
- Keys: VOL + now sits where SEARCH was (third row, right), VOL − below it (bottom right), and
  SEARCH between ROTATE and VOL − (bottom row, middle). What each key does is unchanged.

### Fixed
- Keys: on narrow phones, SELECT TG no longer wraps onto two lines and runs into its hint.

## [0.7.2]

### Changed
- Menu: the EXIT FULLSCREEN button on phones is now a **Fullscreen** setting, on by default. Off leaves
  fullscreen and stops taps from going back into it, until you turn it on again, and it's
  remembered. On a computer, the FULLSCREEN button stays as it was.

## [0.7.1]

### Fixed
- Search: RESET now clears the Tags, Groups and Talkgroups checkboxes too, along with every other
  filter. Before, ticked tags and groups stayed ticked after RESET.

## [0.7.0]

A big update to how the scanner feels in the hand: quicker talkgroup control, multi-pick search
filters, a reworked key layout with long-press shortcuts, and playback that carries on through
your history.

### Select Talkgroups
- A row of keys for every tag and group (the talkgroup file's `Tag` and `Category`) above the
  systems, with a green / yellow / red light. One press turns all of their talkgroups on or off.
- System bars are a lighter gray. Tap a bar anywhere but ON / OFF to fold that system's
  talkgroups away (remembered; no beep).

### Search
- Talkgroups, Tags and Groups are checkbox lists: pick as many as you like. Tags and groups match
  as either/or.

### Keys
- New layout: PAUSE, AVOID, SELECT TG on the second row; REPLAY LAST, SKIP NEXT, SEARCH on the
  third.
- Long presses: AVOID clears every avoid, SELECT TG turns every talkgroup back on, REPLAY LAST goes
  10 calls back, ROTATE changes the key style, VOL − / VOL + repeat. Hints under the key names.
- Purple and yellow key styles.

### Playback
- After going back with REPLAY LAST or double-tapping a history line, playback carries on through
  the history to the newest call, then the queue and live. The history list scrolls along.
  With LIVE FEED off, double-tapping a history line plays just that one call, and the list doesn't
  move.
- LIVE FEED's light is amber while paused, while history calls replay, and while search results
  play on after Search is closed.
- The display stays lit for 3 seconds after the last call.

### Docs
- How each `talkgroups.csv` column is used (Group in the app is the `Category` column).
- Installing from TRP's interface store.
