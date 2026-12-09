# Changelog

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
