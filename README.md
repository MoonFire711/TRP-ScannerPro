# TRP ScannerPro

A handheld-scanner style player for phones, made for [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro)
(built for v0.6.5, tested with v0.7.2). It runs as an **Interface** inside Trunk Recorder Pro, so there's nothing
extra to install on the server and no ads or outside services.

![Main screen](trp-scannerpro/screenshots/main.png)

Its layout and feature set take their lead from [Rdio Scanner](https://github.com/chuot/rdio-scanner)
by Chrystian Huot: live feed, hold, avoid, replay, talkgroup selection and search. TRP ScannerPro
shares no code with Rdio Scanner. It's a separate app written for Trunk Recorder Pro's interface API.

## Compatibility

TRP ScannerPro was originally built for **Trunk Recorder Pro v0.6.5** and is tested with **v0.7.2**. Trunk
Recorder Pro is still in active development, so a later release may change something this app
relies on. The app may be updated from time to time when that happens. If something stops working
after a Trunk Recorder Pro update, please [open an issue](https://github.com/MoonFire711/TRP-ScannerPro/issues).

### On a computer

On a computer (a browser window 1000 pixels or wider, used with a mouse), the app lays itself out
side by side: the display and keys on the left, and the history in a wide panel on the right.
The app fills the window's width (2400 pixels at most, centered on very wide screens) at its normal
size; use the browser's zoom (Ctrl or ⌘ with + or −) to make everything larger or smaller, text
included. Drag the divider between the scanner and the right-hand
panel to make the display and keys larger or smaller: never smaller than phone size, and never so
large that the keys run off the screen. Double-click it for the automatic size; with it selected
(Tab), the arrow keys work too. The size is saved, in the backup, and cleared by RESET APP. SEARCH, SELECT TG, Settings and its screens all open in that right-hand panel, so
the display and keys stay in view and can be used. The history and Search lines show more fields
at first (any number can be picked under HISTORY COLUMNS and COLUMNS, kept apart from the phone's
choices). A narrower window goes back to the phone layout. Phones and tablets always keep the phone
layout. ROTATE does nothing on a computer.

### iPhone and iPad

Built and tested on Android (Chrome and Firefox). On an iPhone or iPad, use Safari:

- **Install:** Safari → **Share** → **Add to Home Screen**. The app opens like any other, with its icon and name.
- **Works the same:** the keys, volume (VOL − / VOL +, the Settings slider and MUTE), playback speed, the queue, history, Search, Select Talkgroups, the Blotter, Night mode and the key styles.
- **Not available on iPhone:** fullscreen and the rotation lock (iOS doesn't let web apps do either). The Fullscreen setting isn't shown, and ROTATE says to use **Rotation Lock** in Control Center instead.
- **Screen off:** iOS pauses web apps when the screen locks or you switch apps, so calls stop until you come back. Turn on **Keep the screen on** in Settings (needs https://) to keep listening.
- **Ring/silent switch:** on iOS 17 and later, calls play with the switch on silent. On older iOS, the switch may mute them.
- No vibration on long presses (iPhone doesn't support it for web pages); the double beep still sounds.

## Features

- An LCD-style display: 24-hour clock, system, tag, talkgroup name, its description (scrolling
  when too long for the line), TGID, unit ID and name,
  frequency (FREQ, or F where the line is narrow), talk time and a Q:count of waiting calls. It lights up during a call and stays lit for
  3 seconds after the last one when nothing else is waiting (Settings > Backlight timeout: 0, 1, 3, 5,
  10 seconds or Always on). Double-tap it while nothing plays to
  light it for 5 seconds (not with Screen backlight off).
- A history of the last 100 calls. Double-tap a line to play from there on through the newer calls,
  then the queue, then live. With LIVE FEED off, a double-tap plays just that one call. **Hold** a
  line to see everything about the recording: the call, the talkgroup, the radios that talked (with
  when each keyed up) and the system, with a tap on a radio or SEARCH THIS TALKGROUP to search, and
  DOWNLOAD for the audio.
- Keys: LIVE FEED, HOLD SYS, HOLD TG, PAUSE, AVOID, SELECT TG, REPLAY LAST, SKIP NEXT, SEARCH,
  ROTATE, VOL − and VOL +, with red/green status lights (LIVE FEED shows amber while paused).
- A **Codes** screen (hold ROTATE and SEARCH together) that shows your own radio codes from a
  `radio-codes.txt` file you put in the app's folder on the recorder. See
  [The codes file](#the-codes-file).
- Key styles: Backlight off (the default: keys with no color), or glowing orange, green, blue, cyan, red, purple or yellow,
  chosen in ⚙ Settings. Every key moves down while it's touched or held, like a real button.
- **Lock Keys** (hold PAUSE): every key does nothing but give a low error beep, and the display
  shows KEYS LOCKED, until PAUSE is held again.
- **Night mode** (hold HOLD TG, which shows **Day / Night**, or ⚙ Settings > Night mode): the display glows red-amber, like an old dispatch-desk scanner.
- **Screen backlight off** (⚙ Settings, or hold HOLD SYS): the display stays unlit while calls play.
- **Playback speed** from 0.5x to 2.0x (⚙ Settings), with voices kept at their normal pitch.
- **Blotter** (⚙ Settings > BLOTTER URL, optional): hold LIVE FEED to open a web page of your choice,
  such as your local sheriff's incident blotter. The address is kept in your browser only. On an
  iPhone or iPad the hold shows an OPEN BLOTTER button to tap, as iOS opens a page only from a tap.
- **Alert tones and talkgroup names**: hold a talkgroup in Select Talkgroups to give it your own
  name (shown everywhere in place of the recorder's) or a chirp that plays just before its calls,
  like a scanner's priority alert. Radios get alerts by holding the display.
- **Scan lists**: save the talkgroups that are on under a name and switch between lists from
  Select Talkgroups > LISTS. New talkgroups come in off while a list is loaded.
- **Unit names**: hold the display to name the radio talking; Settings > UNIT NAMES/FLAGS lists them all.
- **Flags**: in the same boxes as the alert tones (a talkgroup held in Select Talkgroups, or the
  display held for the radio talking), pick a colored flag: orange, green, blue, cyan, red, purple,
  yellow or white. A small flag on a pole then sits before that talkgroup's or radio's name in the
  history and in Search's lines (in its color), and on the display (in the display's own ink), so
  flagged calls stand out at a glance.
- **Settings backup**: BACKUP SETTINGS / RESTORE SETTINGS in Settings, as a small .json file.
- **Reset**: RESET APP in Settings puts everything back to a first install, after asking.
- Select Talkgroups has a key for every tag and group in use, with a green/yellow/red light, to
  turn all of their talkgroups on or off at once.
- Search by date, system, talkgroups, tags, groups, unit, length, emergency and encrypted. Tick as
  many talkgroups, tags and groups as you like. Results update as you change the filters, and
  playback runs on through newer results, then the queue, then live. Download mode saves calls as
  WAV files. Hold a result line to add its talkgroup to the filters, or find a talkgroup by name
  or ID at the top of the Talkgroups list. ⚙ COLUMNS picks and orders the fields on each line and
  sets how fast the playing line scrolls.
- **Patches** (Harris dynamic patches, Motorola patches): a talkgroup's calls made while it was
  patched are found when you search for it, though TRP files them under the patch's supergroup,
  and a supergroup without a name is shown as the talkgroups in it ("Patch: Fire Dispatch + EMS Tac").
- Keeps playing with the screen off on Android (Chrome and Firefox), with next/previous and
  pause/play on the lock screen. What's playing shows as the talkgroup (title), the radio talking
  (artist, or the talkgroup's tag for a radio with no name) and the system (album). With LIVE FEED off and nothing left to play, it lets go of the audio (no media
  notification) and, in the background, disconnects from the recorder until you come back.
- Portrait lock and fullscreen on phones (fullscreen can be turned off in Settings; the app installed on the home screen always opens full screen). ROTATE cycles portrait and landscape, plus auto when the app isn't kept full screen.

| Select Talkgroups | Naming a unit (hold the display) |
|---|---|
| ![Select Talkgroups](trp-scannerpro/screenshots/select.png) | ![Naming a unit](trp-scannerpro/screenshots/unit-name.png) |

| Night mode | Glowing keys |
|---|---|
| ![Night mode](trp-scannerpro/screenshots/night-mode.png) | ![Glowing keys](trp-scannerpro/screenshots/glowing-keys.png) |

| On a computer: the desktop layout, with Search on the right finding a talkgroup's patched calls |
|---|
| ![Desktop layout](trp-scannerpro/screenshots/desktop.png) |

## Install

You need a running Trunk Recorder Pro (v0.6.5 or later) with its call store turned on, so that
Search can look back through recordings.

**Easiest: from TRP's interface store.** TRP ScannerPro is listed in Trunk Recorder Pro's
interface store ([TrunkRecorder/interfaces](https://github.com/TrunkRecorder/interfaces)), so there's
no folder to copy or add by hand. In TRP, open **Interfaces**, find **TRP ScannerPro** under
**Find interfaces**, and click **Install**. TRP downloads the reviewed release, checks it against
the store's checksum and serves it on the next free port (usually **8081**) with listen access. When
a newer version is listed, its card on the Interfaces page shows **Update to v…**. Then skip to
step 3 below.

**From GitHub:** to get a release before the store lists it, open **Interfaces → Install from
GitHub…** and enter `MoonFire711/TRP-ScannerPro`. TRP downloads the latest release, checks it
against the release's own checksums and serves it with listen access. Then skip to step 3.

**By hand (adding the folder yourself):**

1. **Download** the latest release from [Releases](https://github.com/MoonFire711/TRP-ScannerPro/releases)
   (or **Code → Download ZIP** on the [repository page](https://github.com/MoonFire711/TRP-ScannerPro)), and unzip it.
   Then **copy the `trp-scannerpro` folder** to the server, for example:
   ```bash
   scp -r trp-scannerpro you@your-server:~/trp-scannerpro
   ```
2. **Add it to TRP.** Open TRP's web page (port 8080) → **Interfaces** → **Add a folder…** →
   choose `~/trp-scannerpro`. TRP serves it on the next free port (usually **8081**). Leave its
   access on **Listen**: it never needs Control.
   (Command line alternative: `trunk-pro interface add ~/trp-scannerpro --port 8081`, then restart TRP.)
3. **Let your phone reach the port.** Keep it on your own network or VPN (for example WireGuard).
   If `ufw` is on, allow the port from that network only:
   ```bash
   sudo ufw allow from 10.8.0.0/24 to any port 8081 proto tcp   # use your own subnet
   ```
   Don't forward the port to the internet.
4. **On the phone**, open `http://<server-address>:8081/`, then use the browser menu →
   **Add to Home screen**.
5. **On Android**, set the browser's battery use to **Unrestricted** so playback continues with
   the screen off (see [Screen off](#using-it) below).

Over plain `http://` this makes a home-screen shortcut. Over HTTPS the same files install as a
full app with no changes.

**Updating:** installed from the store, click **Update to v…** on its card on the Interfaces page. Installed by hand, copy the new files over the old ones and reload the page. TRP reads interface files
from disk on every request, so no restart is needed. The version shows next to the name at the top.
An update may remove your `radio-codes.txt`, so keep a copy and put it back afterward.

## Using it

The app opens with **LIVE FEED off**. Your first tap turns on sound (and, on phones, fullscreen and
the portrait lock), which browsers only allow after a tap. If you leave fullscreen, the next tap
goes back to it. To stay out of fullscreen, turn off **Fullscreen** in Settings (remembered until you
turn it on again). In a browser tab the rotation lock needs fullscreen, so with Fullscreen off the
screen follows the phone's own rotation. Installed on the home screen, the app always opens full
screen by itself, with no fullscreen request (so Android shows no "swipe to exit" hint), and the
Fullscreen setting only applies in a browser tab. Talkgroups you turned off
stay off when the app opens again: SELECT TG's light shows yellow while any are off.

The keys are laid out like this by default. **⚙ Settings → BUTTON LAYOUT** rearranges them: hold a
key and drag it, rest over another key for half a second (or let go on it) to swap the two, then **SAVE**.
**DEFAULT** puts them back. The layout is saved in this browser on this device only.

| | | |
|---|---|---|
| LIVE FEED | HOLD SYS | HOLD TG |
| PAUSE | AVOID | SELECT TG |
| REPLAY LAST | SKIP NEXT | VOL + |
| ROTATE | SEARCH | VOL − |

| Key | What it does |
|---|---|
| LIVE FEED (light) | Green: new recordings are queued and played in order. Amber: LIVE FEED is on but new recordings are waiting, either because PAUSE is on (they stack up in the queue) because calls from the history are replaying, or because Search results are still playing after you closed Search. It turns green again once PAUSE is released or live and queued calls are playing again. Red: nothing new is queued unless PAUSE is on. Turned back on, calls stacked during PAUSE play first. During a replay from the history, a press goes straight to the queue, then live, instead of turning LIVE FEED off (it also ends a PAUSE); press again to turn it off. **Hold** LIVE FEED to open your **blotter** page in a new tab, once a BLOTTER URL is set in ⚙ Settings (the key then shows **Blotter**; with no address, a hold works like a tap). |
| HOLD SYS / HOLD TG (lights) | Only the system or talkgroup on screen plays. Other calls are dropped. Press again to release. **Hold** HOLD SYS (about half a second) to turn the **screen backlight** off or on (Screen backlight off in ⚙ Settings). **Hold** HOLD TG to turn **Night mode** on or off: the backlit display glows red-amber, like an old dispatch-desk scanner. The choice is remembered. |
| PAUSE (light) | Stops mid-call while the queue keeps filling. Press again to carry on where it stopped. **Hold** (about half a second) to **lock the keys**, so a pocket or a stray finger can't change anything: all 12 keys still move when pressed but do nothing, tapped or held, and give a low error beep. The display shows **KEYS LOCKED** and PAUSE reads **Unlock Keys**. Hold PAUSE again to unlock. Settings, the history (double-tap) and the phone's own media controls still work. The lock is kept if the app is closed and opened again. |
| SELECT TG (light) | Red: every talkgroup is on. Yellow: some are turned off. Turns talkgroups on or off for playback on this phone. Only talkgroups TRP records are listed. Choices are remembered. See [Select Talkgroups](#select-talkgroups) below. **Hold** (about half a second) to turn every talkgroup back on without opening the screen; this also leaves a loaded scan list. Avoids are left as they are. In the screen, **hold** a talkgroup to name it, give it an alert tone or flag it, and **LISTS** saves and loads scan lists. |
| AVOID (light) | Skips the talkgroup on screen until the app is closed. Press again to allow it. **Hold** (about half a second) to clear every avoid. |
| REPLAY LAST | Restarts the current call. Press again quickly to step one call further back each time. **Hold** to go 10 calls back (10 more for each hold, stopping at the oldest). Once you've gone back, playback carries on through the history in the order you first heard it, up to the newest call, then plays the queue, then live. See [Playing back the history](#playing-back-the-history). |
| SKIP NEXT | Ends the current call and plays the next one. **Hold** (about half a second): while the history plays back, go 5 calls forward toward the newest (5 more for each hold). While search results play, go 5 results further on. If fewer than 5 are left, it goes to the newest call or the last result. Playback carries on from there. With live or queued calls, a hold skips one call, like a tap. |
| SEARCH | Filters update the results as you change them, and each time Search opens the results reload with the newest calls (the filters stay set). See [Search](#search) below. ▶ or a double-tap plays a line, then (with **AUTOPLAY** ticked) the newer results. LIVE FEED is left as it is: when it's on, the queue and live follow; when it's off, playback stops. The playing line scrolls so you can read all of it. |
| ROTATE | PORTRAIT → LANDSCAPE → AUTO. AUTO is left out while the app is kept full screen (Fullscreen on in ⚙ Settings, and always in the installed app); a saved AUTO becomes PORTRAIT there. Phones only. With Fullscreen off in ⚙ Settings, browsers that only lock the rotation in fullscreen go fullscreen for PORTRAIT and LANDSCAPE (the setting stays off), and AUTO leaves that fullscreen again. The back gesture also leaves it, which ends the lock until ROTATE is pressed again. In the installed app, AUTO follows the phone, and the app opens in whatever direction the phone is held until a lock is made. **Hold** to change to the next key style (the same list as in ⚙ Settings). The choice is remembered. |
| VOL − / VOL + | 16 steps. The steps sound even (each is a little quieter than the one above), key beeps follow the volume, and the app starts at full volume (15). **Hold** to keep stepping until you let go or the volume reaches 0 or 15. Once no volume key is pressed, the volume bar's spot keeps the level in bold: **Vol 1** to **Vol 14**, or **Vol Max** at 15; at volume 0 it reads a blinking, boxed **MUTE**. |
| ⚙ Settings | Volume, **PLAYBACK SPEED** (0.5x to 2.0x in 0.25 steps, voices keep their pitch; SPD 1.5x shows at the top center of the display when it isn't 1.0x), key style (Backlight off at first: keys with no color; or seven glowing colors), then, in this order: **Backlight timeout**, **Screen backlight off** (the display stays unlit while calls play, day or Night mode, and the playing line in the history and Search takes its unlit color; HOLD SYS held toggles it), **Night mode** (unticked at first; HOLD TG held does the same), **Key Beeps off** (unticked at first: keys beep), **Disable Volume Buttons** (VOL − and VOL + grayed out and doing nothing; the volume slider still works; off at first), keep the screen on (HTTPS only), **Alert Tones off** (unticked at first; ticked silences every alert tone), Fullscreen on/off (phones; a FULLSCREEN button on a computer); then **UNIT NAMES/FLAGS** (every radio name, unit alert and flag set on this phone, with ADD by ID), version and connection info, a **USER'S GUIDE** to the keys, lights and screens, **HISTORY COLUMNS** to pick up to 5 fields (any number on a computer) for the history list and their order, **BUTTON LAYOUT** to rearrange the keys, **BLOTTER URL** (an http:// or https:// page that LIVE FEED's hold opens, kept in this browser only and never in the app's files; empty turns it off), **BACKUP SETTINGS** and **RESTORE SETTINGS** (every setting, Select TG choice, scan list, alert tone, unit name, flag and the BLOTTER URL, in a file named like `ScannerPro-backup-2026-12-15_0930.json`; restoring asks first, then restarts the app), **RESET APP** (everything set in the app on this device back to a first install: settings, Select TG choices and avoids, scan lists, alert tones, unit names, flags, the BLOTTER URL, button layout, columns and usage stats; asks first with RESET or CANCEL, then restarts; the recorder isn't touched), and, at the bottom, **REPORT AN ISSUE**, which opens this repository's GitHub Issues page. |

### Select Talkgroups

At the top, **Tags and groups** has one key for each tag and each group used by a talkgroup TRP
records, across all systems (group keys say "Group" under the name). Below them, each system has
its own bar with ON and OFF keys, then its talkgroups listed under their tags. Tap a system's bar
anywhere but its ON and OFF keys (the chevron ▾, the name, the light or the gray background) to
fold its talkgroups away behind the bar, and tap it again to bring them back. Folding makes no
beep. Folded systems stay folded the next time you open the screen, and their ON, OFF and
light still work. The filter box finds talkgroups by name (yours or TRP's), number, tag, group or
description. While there's text in it, every matching talkgroup shows, folded or not. Hold a talkgroup
to give it your own name, an alert tone or a flag, then **SAVE** (or **CANCEL**, or **CLEAR** to
remove all three), as in a radio's box; under its number it then shows **renamed**, a 🔔 and its
colored flag.

The light on a tag, group or system key shows its talkgroups: **green** all on, **yellow** some on,
**red** all off. An avoided talkgroup counts as off. Pressing a tag or group key turns all of its
talkgroups **off** when its light is green, and all of them **on** when it's yellow or red. Turning
them on also lets back any of them that were avoided, as tapping an avoided talkgroup does. A
talkgroup with both a tag and a group is changed by either key.

### The queue

The queue (Q on the display) holds up to 100 calls. When it's full, Q shows **Q:100+** and newer
calls wait on the recorder instead. As the queue plays down, it's topped up from the calls TRP
stored since it filled, oldest first, so nothing is skipped and everything plays in the order it
was recorded. Talkgroup choices, holds and avoids apply to those calls too. While calls that
waited in the queue are playing, the display shows a **QUEUE** flag and Q: blinks. Without TRP's call store
turned on, only the recent calls the recorder sends the app can be pulled in.

### History columns

**⚙ Settings → HISTORY COLUMNS** picks the fields of the history list under the display: up to 5,
from the same list as Search's COLUMNS (date, time, length, system, site, system type, talkgroup
name, TG number, description, tag, group, frequency, unit IDs, unit names, Status (EMERG/ENC)). Tick a field
to add it and use ▲▼ to set the order, left to right. **DEFAULTS** puts back time, name, unit names
and length (on a computer: time, name, system, tag, TG, unit names and length). The choice is saved in this browser and is used wherever the history shows, including
beside Search in landscape.

### Playing back the history

Going back with REPLAY LAST (quick repeated taps or a hold) or double-tapping a line in the
history (with LIVE FEED on) starts a run through the history: that call, then each newer one in the order you first
heard them, up to the newest. Then any Search results still to play, the queue and live carry on.
While it runs:

- The recently played list follows along: as each call starts, its highlighted line is scrolled
  to the middle of the list. Near the top (the newest calls) the list can't scroll further, so the
  line moves up to the top instead. You can scroll the list yourself at any time; it only moves
  again when the next call starts.
- With LIVE FEED off, double-tapping a history line plays only that call, LIVE FEED stays off, and
  the list stays where you scrolled it.
  Going back with REPLAY LAST still starts a run, but leaves LIVE FEED as it is (1.2.0).
- With LIVE FEED on, new recordings join the queue meanwhile, and its light shows amber until queued
  or live calls are playing again. With it off, nothing queues and playback stops after the newest call.
- SKIP NEXT goes to the next newer call in the history. Hold it to go 5 newer (or to the newest).
- PAUSE stops where you are; new calls keep queuing. Press again to carry on.
- AVOID skips the call playing and leaves out that talkgroup's other calls in the run. Calls from
  talkgroups turned off, or outside HOLD SYS / HOLD TG, are left out too.
- REPLAY LAST restarts the call playing, or steps further back with quick taps or a hold.
- LIVE FEED ends the run and goes straight to the queue, then live. LIVE FEED stays on (its light
  turns green), the queue is kept, and a PAUSE is ended too. Press it again to turn it off, which
  empties the queue as usual.

### Search

- **Site** shows only one site's calls. It lists the sites in TRP's settings plus any other site
  named on calls the app has loaded (an old site name, say); with All systems each is followed by
  its system. TRP's call store can't search by site, so the app asks for that site's system and
  keeps the site's calls, as it does for tags and groups (LOAD MORE reaches further back).
- **Talkgroups** lists the system's talkgroups once a **System** is picked (with only one system,
  it's picked for you and RESET keeps it). Tick any number of
  them. One talkgroup is looked up directly in TRP's call store. With several, the app pages
  through that system's calls and keeps the ticked ones, so a search of a large store can take a
  little longer.
- **Tags** and **Groups** are lists of checkboxes too. A call shows if it has any ticked tag or any
  ticked group. With a system picked, they list only that system's tags and groups.
- Talkgroups, tags and groups only list what TRP records, as in Select Talkgroups. Patch
  supergroups the app has seen are listed too, as **Patch (number)** when they have no name, even
  with TRP's `recordUnknown` off (TRP records a supergroup while a listed talkgroup is patched in).
- **Include patched calls** (ticked at first): a patched call is recorded on the patch's
  supergroup, and TRP's call store finds calls by that talkgroup only. With this ticked, searching
  a talkgroup also asks for the supergroups it has been patched into and keeps the calls whose patch
  included it (each call's `patched_talkgroups`). The app learns those supergroups from every call
  it sees, and the first such search in a system reads the newest 5,000 calls in the store once to
  learn more. A patch older than that, on a supergroup this phone never saw, isn't found. Ticked
  tags and groups also match the talkgroups in a patch. Unticked, only calls on the ticked
  talkgroups themselves show, as before 1.2.0; FILTER counts it as a filter then.
- **Unit ID or name**: a radio's ID (numbers only), or part of its name (yours, the recorder's, or
  the one on its calls). A name searches every radio that matches it, up to 20. The phone remembers
  radio names seen in calls, and reads the newest 5,000 calls in the store once when a name isn't
  known yet. Separate several units with commas (`Engine 7, Medic 1, 1234567`) to find calls from
  any of them; in a list, numbers only are a unit ID. A name with a comma in it goes in quotes
  (`"Smith, J"`); quotes only keep the comma in, and part of a name still matches. All together
  search up to 20 radios.
- **⟳** (next to AUTOPLAY) reloads the results with the newest calls without closing Search.
- **AUTOPLAY** (next to COLUMNS, ticked at first): ticked, a line plays and then the newer results;
  unticked, only that line.
- **Find a talkgroup**: the box at the top of the Talkgroups list shows only the talkgroups whose
  name (yours or the recorder's), ID or description has what you type, so you can tick or untick one quickly. Talkgroups already ticked
  stay ticked while hidden. Closing the list clears the box. While typing, the list ends above the
  keyboard. **CLEAR**, just under the box, unticks every talkgroup at once, hidden ones too.
- **Hold a result line** (about half a second) to filter by its talkgroup: the filters open, the
  line's system is picked and its talkgroup is ticked, added to any talkgroups already ticked in
  that system. Picking a different system clears the other system's talkgroups. Sliding the list
  isn't a hold.
- **Download mode** turns each ▶ into ⬇, which saves the call as a WAV file.
- Different filters narrow each other: with talkgroups ticked and a tag ticked, a call has to be
  one of those talkgroups and have that tag.
- **RESET**, at the bottom right below the filters, clears every filter.
- Search opens below the backlit display (beside it in landscape, with the history still under the
  display), so the call playing stays in view. Opening the filters, or the COLUMNS screen, covers
  the display until you close them.
- The filters fold away under **FILTER** (with a funnel icon) so more results fit on screen. Tap it
  to open or fold them. Search always opens with them folded, and while folded a yellow number on
  FILTER shows how many are set.
- ■ on the playing line stops it and turns PAUSE on. LIVE FEED stays on and the queue keeps
  filling. Release PAUSE to play the queue. Starting another line turns PAUSE off again.
- Each line that starts playing is scrolled to the middle of the results, as in the history.
- Each line shows the date, time (hh:mm), name, system and length. The playing line scrolls with
  the date, full time (hh:mm:ss), length, name, TG number and system.
- **⚙ COLUMNS** (next to FILTER) picks what the lines show. Tick fields for the **still line**
  (lines that aren't playing, up to 5; any number on a computer) and, separately, for the **scrolling line** (the one
  playing). ▲▼ move a ticked field earlier or later. The fields are date, time (hh:mm or
  hh:mm:ss), length, system, site, system type, talkgroup name, TG number, description, tag, group,
  frequency (MHz), the unit IDs and unit names (radio aliases) heard on the call, and Status (EMERG and ENC). **DEFAULTS** puts a
  line back to the lines described above. **Scroll speed** is Slow, Normal (the default) or Fast.
  The choices are kept in this browser.

The Android back button or back swipe closes Search, Select TG and Settings. On the main screen it
closes the app and stops playback, even with LIVE FEED on; use Home or switch to another app to keep
ScannerPro playing in the background. Encrypted calls with no
usable audio are skipped. Lock-screen and headset next/previous buttons work as SKIP and REPLAY.
The lock-screen (or headset) pause button works as PAUSE, and play carries on; the lock screen shows
play while PAUSE is on. Android also sends a pause when earphones are unplugged, a Bluetooth headset
drops off or another app starts playing, so those pause ScannerPro too. A pause Android sends by
itself as the screen goes off (within 2 seconds) is ignored.

**What's playing:** while a call plays, the lock screen and anywhere else the phone or computer
shows what's playing list the talkgroup's name as the title, the radio talking as the artist (its
name as the display shows it, following the call from radio to radio; the talkgroup's tag when the
radio has no name) and the system as the album.

**Idle:** with LIVE FEED off, PAUSE off, and no call, queue, history replay or search results left
to play, the app lets go of its audio once it's out of view (another app, the home screen, the
screen off), or as soon as the last call ends there: the silent
keep-alive audio pauses, Web Audio is suspended and the lock-screen card is cleared, so the phone
or computer no longer shows it as playing (and the lock-screen buttons go away until it plays
again). In the background it also disconnects from TRP and reconnects when it's back in view; TRP
sends its recent calls on connecting, so the history and Search catch up. The tap that turns LIVE
FEED on or plays a call wakes it all again. While the app is open it keeps its audio.

**Screen off (Android):** for playback to keep going with the screen off, set your browser's
battery use to **Unrestricted**: Android **Settings → Apps →** your browser (Chrome or Firefox)
**→ Battery → Unrestricted**. The exact menu names vary a little between phone makers. Without
this, Android may stop the browser a short while after the screen turns off.

**Keep-alive tone (Chrome on Android):** Chrome freezes a page that's out of view and hasn't made a
sound for about a minute, and it doesn't count sound below about -72 dBFS (the silent keep-alive
audio is about -90 dB). So while the app is out of view and not idle, it plays a 20 Hz tone at
about -57 dBFS through Web Audio: enough for Chrome, far too low and quiet to hear, and below what
phone speakers and earbuds reproduce. It stops when the app is back in view or idle, isn't on the
volume or MUTE, and never plays on iPhone. In Firefox, also allow
autoplay for the site: tap the icon left of the address → **Autoplay** → **Allow audio and video**.

## How the talkgroup file is used

Everything the app knows about talkgroups comes from the talkgroup file of each system in TRP
(**Setup → Systems → Talkgroups**, loaded from a Trunk Recorder style `talkgroups.csv` or pasted
from RadioReference). The app never changes that file. These are the columns it uses:

| `talkgroups.csv` column | In the app |
|---|---|
| `Decimal` | The TGID on the display, in the history and on each talkgroup in Select Talkgroups. |
| `Alpha Tag` | The talkgroup's name: the large line on the display, the Name column in the history and search results, and the name on its Select Talkgroups key and in the Talkgroups filter. Without one, the app shows `TG <number>`, or for a patched call the names of the talkgroups patched into it (`Patch: Fire Dispatch + EMS Tac`). |
| `Tag` | The line above the name on the display, the headings that talkgroups are sorted under in Select Talkgroups, the **tag keys** at the top of Select Talkgroups, and the **Tags** filter in Search. |
| `Category` | The app calls this **Group**: the **group keys** at the top of Select Talkgroups and the **Groups** filter in Search. A RadioReference paste or a CSV with a `Group` header is read by TRP as `Category`, so either works. |
| `Priority` | `-1` (or any negative number) means TRP ignores the talkgroup, so the app leaves it out of Select Talkgroups, the tag and group keys and the Search lists. |
| `Ignore` | TRP's own column (`x`, `yes`, `1`…): same as `Priority -1`. |
| `Mode` | A mode with a capital `E` (`E`, `DE`, `TE`) is encrypted, which TRP doesn't record unless `recordEncrypted` is on. Unless it is, the app leaves those talkgroups out too. `De` and `Te` (encrypted only sometimes) are recorded and listed. In Search, encrypted calls are hidden unless **Include encrypted** is ticked. |
| `Description`, `Hex`, `Preferred Site`, `Preferred NAC` | Not used by the app. |

Other things to know:

- Empty Tag or Category cells just mean no key for that talkgroup. Talkgroups without a tag are
  listed under **No tag**. If no talkgroup has a Category, no group keys appear and the Groups
  filter says "No groups in use".
- The same tag or group name on more than one system makes one key that covers all of them.
- Tag and group names must match exactly (letters, spaces and punctuation) to be counted as the
  same, though upper and lower case only change the sort order.
- Talkgroups not in the file are recorded only when TRP's `recordUnknown` is on. The app then adds
  each one it hears to Select Talkgroups, marked "heard", using the names the call carried.
  Except patch supergroups: TRP records one while a talkgroup in the file is patched into it, even
  with `recordUnknown` off. The app lists those in Search (not Select Talkgroups) once it has seen one.
- A system switched off in TRP's Setup isn't listed at all.
- TRP sends a changed file (or a talkgroup edited on its page) to the app straight away. Select
  Talkgroups and Search show it the next time you open them.

## The codes file

Holding **ROTATE** and **SEARCH** together (about half a second, either one first; touch screens
only, and not while the keys are locked) opens the **Codes** screen. The app ships with no codes:
it shows a plain text file named `radio-codes.txt` that you put in the app's folder in the
recorder's interfaces directory, next to `index.html`. With no file, the screen explains how to
add one. One item per line, with a Tab between the two columns:

| Line | Shows as |
|---|---|
| `# Title` | a section heading; with two or more, links to each sit at the top |
| `Code` Tab `Text` | a row in two columns |
| Tab `Text` | a smaller line under the row above |
| `!Label` Tab `Text` | a column header |
| anything else | a note (blank lines are skipped) |

```
# Sample Codes
10-4	Acknowledged
10-20	Location

# Sample Town Units
!Label	Agency
7Kilo	Sample Town Police
```

The file is fetched fresh each time the screen opens, never cached by the service worker, and
shown only as plain text. It's listed in `.gitignore`, so a copy in your working folder isn't
committed. Updating the app may remove it, so keep a copy.

## Security

- Listen-only access: the app can't change TRP's settings or recording.
- Everything from the recorder, and the codes file, is escaped before it's shown. No outside scripts, fonts, analytics
  or ads, and nothing is sent anywhere except to your own recorder.
- Preferences (volume, playback speed, key style, talkgroup choices) stay in the phone's browser storage.

## Releasing (for maintainers)

Pushing a tag `v<version>` that matches `trp-scannerpro/interface.json`'s version runs
`.github/workflows/release.yml` (TRP's interface template workflow). It builds the zip,
screenshots and `SHA256SUMS` that TRP's installer and interface store expect. Its release notes are that version's
section of [CHANGELOG.md](CHANGELOG.md).

## Development

The app has no build step: `trp-scannerpro/` is served as it is. `app.js` is the main file;
`search.js`, `layout.js`, `lists.js`, `settings.js`, `details.js` and `codes.js` hold Search, the screen layout
and rotation, scan lists and unit names, Settings, the box a history line opens when held, and the Codes screen; `engine.js` has the playback rules and `player.js` the
audio. Every file link carries `?v=` with the version (and a build mark when needed), the same in every file.

The [`dev`](dev) folder has a mock recorder and browser tests. See [dev/README.md](dev/README.md).

## Credits

- [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro): the recorder and the
  interface API this app runs on.
- [Rdio Scanner](https://github.com/chuot/rdio-scanner) by Chrystian Huot: the reference for the
  basic design and feature set.
- Built with Claude Opus 5.5 (Anthropic).

TRP ScannerPro is an independent project. It isn't affiliated with or endorsed by the Trunk
Recorder Pro or Rdio Scanner projects. Rdio Scanner is GPL-3.0 software. TRP ScannerPro contains
none of its code, images or text, so its own MIT license applies. Trunk Recorder Pro's `client.js`
(also GPL-3.0) isn't included here: the recorder serves it to the app at run time.

## License

[MIT](LICENSE). Anyone may use, copy, change and share it.
