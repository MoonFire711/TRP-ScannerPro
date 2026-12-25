# TRP ScannerPro

A handheld-scanner style player for phones, made for [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro)
(Interface API 1). It runs as an **Interface** inside Trunk Recorder Pro, so there's nothing
extra to install on the server and no ads or outside services.

**New in v1.5.6** · Filter calls by voice mode, inspect signal tones and scan for silent recordings. See the [release notes](CHANGELOG.md).

![Default 12 key layout with a bookmarked Fire Dispatch call and green Station 7 backlight](trp-scannerpro/screenshots/main.png)

Its layout and feature set take their lead from [Rdio Scanner](https://github.com/chuot/rdio-scanner)
by Chrystian Huot: live feed, hold, avoid, replay, talkgroup selection and search. TRP ScannerPro
shares no code with Rdio Scanner. It's a separate app written for Trunk Recorder Pro's interface API.

## Compatibility

ScannerPro uses **Interface API 1** with listen-only access. The original integration targeted TRP v0.6.5. Playback and downloads support TRP v0.8.1’s M4A and WAV handling. If a recorder update causes problems, please [open an issue](https://github.com/MoonFire711/TRP-ScannerPro/issues).

### On a computer

On a computer (a browser window 1000 pixels or wider, used with a mouse), the app lays itself out
side by side: the display and keys on the left, and the history in a wide panel on the right.
The app fills the window's width (2400 pixels at most, centered on very wide screens) at its normal
size; use the browser's zoom (Ctrl or ⌘ with + or −) to make everything larger or smaller, text
included. Drag the divider between the scanner and the right-hand
panel to make the display and keys larger or smaller: never smaller than phone size, and never so
large that the keys run off the screen. Double-click it for the automatic size; with it selected
(Tab), the arrow keys work too. The size is saved, in the backup, and cleared by RESET APP. SEARCH, SELECT TG, Settings and its screens all open in that right-hand panel, so
the display and keys stay in view and can be used. Desktop History and Search still lines each support all 22 fields
and keep their selections separate from the phone layout. A narrower window goes back to the phone layout. Phones and tablets always keep the phone
layout. On a computer, double-click the clock to toggle the expanded display. Tapping ROTATE does not rotate the window.

### iPhone and iPad

Built and tested on Android (Chrome and Firefox). On an iPhone or iPad, use Safari:

- **Install:** Safari → **Share** → **Add to Home Screen**. The app opens like any other, with its icon and name.
- **Works the same:** the keys, volume (VOL − / VOL +, the Settings slider and MUTE), playback speed, the queue, history, Search, Select Talkgroups, the Blotter, Night mode and the key styles.
- **On iPhone**, double-tap the clock to expand the display within the browser. Safari controls the browser bars and iOS controls device rotation. The Fullscreen setting isn't shown, and ROTATE says to use **Rotation Lock** in Control Center instead.
- **Screen off:** iOS pauses web apps when the screen locks or you switch apps, so calls stop until you come back. Turn on **Keep the screen on** in Settings (needs https://) to keep listening.
- **Ring/silent switch:** on iOS 17 and later, calls play with the switch on silent. On older iOS, the switch may mute them.
- No vibration on long presses (iPhone doesn't support it for web pages); the double beep still sounds.

## Features

- An LCD-style display: 24-hour clock, system, talkgroup name, its two-line description,
  TGID on the right, the bold unit name beside a larger UID directly below TGID,
  frequency (FREQ, or F where the line is narrow), talk time and a Q:count of waiting calls. It lights up during a call and stays lit for
  3 seconds after the last one when nothing else is waiting (Settings > Backlight timeout: 0, 1, 3, 5,
  10 seconds or Always on).
- Above the talkgroup name, **Group · Tag** scrolls if needed. A single name appears without a dot. Identical names appear once.
- At the bottom of **CALL**, **Audio file** shows the recorder’s filename with the extension when known. **File size** shows KB or MB, or a dash if unavailable.
- Under **SYSTEM**, check the voice mode, audio type and available radio details. These can include P25 NAC, DMR color code, NXDN RAN, analog CTCSS or DCS and the over-the-air TGID on conventional channels. Recorder TDMA slots start at 0. DMR and TETRA radio slots start at 1. Analog calls have no clean voice percentage.
- A history of the last 100 calls. Double-tap a line to play from there on through the newer calls,
  then the queue, then live. With LIVE FEED off, a double-tap plays just that one call. **Hold** a
  line to see everything about the recording: the call, the talkgroup, the radios that talked (with
  when each keyed up) and the system, with a tap on a radio or SEARCH THIS TALKGROUP to search, and
  **DOWNLOAD** or **SHARE** for the audio on supported devices.
- Default 12 key order: LIVE FEED, HOLD SYS, HOLD TG, PAUSE, AVOID, SELECT TG, REPLAY LAST, SKIP NEXT, VOL +, ROTATE, SEARCH and VOL −. The status lights use red, green and yellow.
- **Lock Keys** (hold PAUSE): every key does nothing but give a low error beep, and the display
  shows KEYS LOCKED, until PAUSE is held again.
- **Scan lists**: save the talkgroups that are on under a name and switch between lists from
  Select Talkgroups > LISTS. New talkgroups come in off while a list is loaded.
- **Select Talkgroups** has separate Groups and Tags sections. Sort within each system and tap **SEARCH ENABLED** to search a snapshot of what’s on.
- **Alert tones and talkgroup names**: tap the talkgroup name on the display or hold it in Select Talkgroups to give it your own
  name (shown everywhere in place of the recorder's) or a chirp that plays just before its calls,
  like a scanner's priority alert. Tap the unit name to set a radio alert.
- **Flags**: in either name editor, pick a colored flag: orange, green, blue, cyan, red, purple,
  yellow or white. A small flag on a pole then sits before that talkgroup's or radio's name in the
  history and in Search's lines (in its color), and on the display (in the display's own ink), so
  flagged calls stand out at a glance.
- **Search** across systems and sites. Include or exclude individual talkgroups, combine groups and tags, and filter by date, unit, length, emergency or bookmarks. Hold a result to open Call Details, search for its talkgroup or exclude it. Download or share selected recordings.
- **Patches** (Harris dynamic patches, Motorola patches): a talkgroup's calls made while it was
  patched are found when you search for it, though TRP files them under the patch's supergroup,
  and a supergroup without a name is shown as the talkgroups in it ("Patch: Fire Dispatch + EMS Tac").
- **Saved searches** store filters and recalculate relative time ranges when you run them.
- **Codes** displays your [radio-codes.txt](#the-codes-file). Hold LIVE FEED by default.
- **Playback speed** from 0.6× to 2.0× in 0.2× steps, with voices kept at their normal pitch.
- Key styles: Backlight off (the default: keys with no color), or glowing orange, green, blue, cyan, red, purple or yellow,
  chosen in ⚙ Settings or with KEY COLORS. Every key moves down while it's touched or held, like a real button.
- **Screen backlight off** (⚙ Settings, or hold DAY/NIGHT or the key labeled Backlight): disables automatic lighting during calls. Tap the clock for seven seconds of light.
- **Night mode** (tap DAY/NIGHT, hold the key labeled Day / Night or use Settings): the display glows red-amber, like an old dispatch-desk scanner.
- Portrait lock and fullscreen on phones (fullscreen can be turned off in Settings; the app installed on the home screen always opens full screen). ROTATE cycles portrait and landscape, plus auto when the app isn't kept full screen.
- **Unit names**: tap the bold unit name to edit it. Settings > UNIT NAMES/FLAGS lists them all.
- **Queue management** shows waiting calls and their age. Set a maximum age or leave it unlimited.
- **Sleep timer** counts down in HH:MM:SS, then stops playback and disconnects.
- **Blotter** opens a saved web address. Swap the Blotter and Codes shortcuts in Settings.
- **Settings backup** saves preferences and bookmarks in a JSON file. Audio stays on the recorder.
- **Reset**: RESET APP in Settings puts everything back to a first install, after asking.
- Keeps playing with the screen off on Android (Chrome and Firefox), with next/previous and
  pause/play on the lock screen. What's playing shows as the talkgroup (title), the radio talking
  (artist, or the talkgroup's tag for a radio with no name) and the system (album). With LIVE FEED off and nothing left to play, it lets go of the audio (no media
  notification) and, in the background, disconnects from the recorder until you come back.

| Select Talkgroups | Talkgroup settings |
|---|---|
| ![Select Talkgroups](trp-scannerpro/screenshots/select.png) | ![Talkgroup settings](trp-scannerpro/screenshots/talkgroup.png) |

| Default 20 key layout in Night mode | Signal settings |
|---|---|
| ![Night mode with 20 orange keys](trp-scannerpro/screenshots/night-mode.png) | ![Signal settings](trp-scannerpro/screenshots/signals.png) |

| On a computer: the desktop layout, with Search on the right finding a talkgroup's patched calls |
|---|
| ![Desktop layout](trp-scannerpro/screenshots/desktop.png) |

| Search → System / Site | Settings → Skip Silent Recordings → Search |
| --- | --- |
| ![Voice mode beside Clear](docs/voice-mode.png) | ![24-hour scan choices and data warning](docs/silent-scan.png) |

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
stay off when the app opens again.

### Recording quality

Tap the radio tower, bars or percentage at the top center between the clock and Q to see recording quality for the displayed call. The bars show the recorder's signal-to-noise ratio (SNR). The percentage shows how many digital voice frames decoded cleanly. It matches the clock color in every display mode. Tap it to see the voice quality rating. Empty bars mean SNR is unavailable. A dash means no clean voice measurement, including on analog calls. These readings belong to the recording, even during replay.

Hold a history line to find the same measurements under **Recording quality**, just below **System** in Call Details.
Available readings include voice quality, clean voice percentage, signal strength, noise floor, SNR, frequency error, voice frames, bad frames, corrected bit errors, site, radio source and receiver ID.

One bar means less than 5 dB, two start at 5 dB, three at 10 dB and four at 20 dB.
The voice rating uses the clean percentage. Excellent starts at 99%, Good at 95%, Fair at 90%
and Poor at 80%. Below 80% is Very poor. These are display guidelines. Corrected bit errors
can occur even when voice sounds clear. Bad frames are damaged voice frames, not a count of
network packets lost. The meter works with one site and requires no additional server requests.

### Full-screen landscape

- **Double-tap the clock or a blank area** of the main display in portrait or landscape. The display fills the screen in landscape, hiding the keypad and History. Playback continues.
- **Tap the clock or a blank area once** to light the display for seven seconds. This works in every layout, even with **Screen backlight off** checked, and leaves your settings unchanged.
- Tap the signal meter, talkgroup name, unit name, **Q** or **S** to use its usual shortcut. Hold the display for **Call Details**. Close the popup to return to the expanded display.
- **Double-tap the clock or a blank area again** or use the Back button or back gesture to return to the previous layout. If a popup is open, Back closes it first. Your **ROTATE** setting stays the same.
- In standard landscape, the icon, app name and version sit above the keypad beside the recorder light and Settings. This leaves more room for History below the display.

![Full-screen landscape display during a Fire Dispatch call](docs/landscape.png)

### Display shortcuts

Each launch picks one of 50 messages for the TGID line. The first recording replaces it with the talkgroup number.

- Dotted lines mark shortcuts. Tap **Q** for the live queue, **S** for Search playback, the meter for Recording Quality, or a talkgroup or unit name to edit it.
- Under **Radio source**, look for the receiver that recorded the call. ScannerPro uses the current name or label for the saved receiver ID. **Unknown** means the ID or name is unavailable. **Bad frames** counts damaged voice frames. It cannot tell you how much speech was missing.
- **Tap the talkgroup name** to edit its name, alert tone, flag and backlight. Holding a talkgroup in SELECT TG opens the same editor.
- **Talkgroup descriptions** wrap at word boundaries. If the text exceeds two lines, the second line ends with ... before TGID. Hold the display to read the full description under **Talkgroup** in Call Details.
- **Tap the bold unit name** to edit that radio’s name, alert tone and flag. An unnamed radio shows as **Unit** followed by its ID. You can also manage radios in Settings > UNIT NAMES/FLAGS.
- **Hold the display** for about half a second to open **Call Details** for the recording on screen. You can hold either name, too. Holding a history row opens the same details for that recording. A quick tap on the tower opens just Recording Quality.

Choose **SAVE** to apply a name, alert tone or flag. **CANCEL** leaves everything unchanged. **CLEAR** resets all choices for that talkgroup or unit, including any talkgroup backlight.

### The queue

**Q** shows the total number of calls waiting on the scanner and in Search. For example,
**Q:157** means 157 calls are waiting. The scanner keeps full details for up to 100 waiting calls
and remembers the rest by recording path, so overlapping calls keep their place. It looks in
recent history first and requests missing details from the recorder in batches. Without call
storage, older recordings may be unavailable. The **QUEUE** flag and blinking Q show the queue
playing down. Playback stays at your chosen speed.

- The time to the left of **Q** is the age of the oldest waiting recording, measured from when it finished. Tap **Q** on the scanner or in Search for the waiting count, estimated playback time at your chosen speed, oldest finish time, time behind and counts by talkgroup. Totals include calls beyond the first 100. The scanner skips recordings that are no longer available and displays a notice.
- **CATCH UP** ends replay or Search playback and resumes the queue at your selected speed.
- **SKIP TO LAST 30 SEC** keeps the most recent 30 seconds of calls.
- **CLEAR QUEUE** drops waiting calls and leaves the current recording alone.
- In the **Q** menu, **JUMP TO LIVE** asks you to confirm before stopping playback and clearing waiting calls. Live Feed then waits for the next call. Queue actions leave recordings on the recorder.

If the recorder stops answering, the scanner waits between retries, up to 30 seconds.
It tries again when the connection returns. Calls already in the queue can still play if their audio is accessible.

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
- With LIVE FEED on, new recordings join the queue. The light stays solid yellow until the last queued call finishes.
- LIVE FEED ends the run and goes straight to the queue, then live. LIVE FEED turns on and PAUSE ends. Press it again to turn it off, which
  empties the queue as usual.
- PAUSE stops where you are. Calls queue even with LIVE FEED off. Resuming with calls waiting turns LIVE FEED on.
- AVOID skips the call playing and leaves out that talkgroup's other calls in the run. Calls from
  talkgroups turned off, or outside HOLD SYS / HOLD TG, are left out too.
- REPLAY LAST restarts the call playing, or steps further back with quick taps or a hold.
- SKIP NEXT goes to the next newer call in the history. Hold it to go 5 newer (or to the newest).

### Edit Keys

<img src="docs/button-layout.png" width="310" alt="Default 16 key layout in Edit Keys with SETTINGS selected for placement">

- Choose **Default 12 key** (3 × 4), **Default 16 key** (4 × 4) or **Default 20 key** (4 × 5) under **Settings → Active layout**. New installations start with 12 keys. The three built-ins appear above your saved layouts and cannot be renamed or deleted.
- Open **Settings → EDIT KEYS** or hold **KEY COLORS** to customize a layout.
- **Additional Keys** appears above the keypad in portrait, to its left in phone landscape and to its right on desktop. **LIVE FEED** and **PAUSE** have dots in the corner. You can move them, but they must stay on the keypad.
- To add a key, drag it to **+ Add** or tap it and then tap **+ Add**. A checkmark and outline show your selection. Tap the same key again to cancel.
- **+ Add** fills the first gap. The keypad expands from 3 × 4 to 4 × 4 at the 13th key and to 4 × 5 at the 17th. At 20 keys, replace an existing key to use another.
- To swap keys, drag one onto another or tap them in sequence. If you replace an active key with one from Additional Keys, the old key moves there.
- To leave a gap, move a key to **Remove**. Empty trailing rows beyond the first 12 positions disappear. To hide the volume keys, remove them individually. The Settings volume slider still works.
- Removing **HOLD SYS**, **HOLD TG** or **AVOID** may leave a filter active. Review the warning and choose **CLEAR & SAVE** to clear only the affected filters, or cancel to keep them.
- **SAVE** updates a saved layout. Editing a built-in layout and saving creates or replaces **Custom**. Use **SAVE AS** to keep a separate favorite. If the arrangement already exists, the app shows its name.
- After naming a new layout, choose **YES** to create another or **NO** to return to the scanner. Switch layouts anytime under **Settings → Active layout**. Settings backups include your layouts.
- Select a saved layout to **RENAME** or **DELETE** it, then tap **SAVE**. Deleting Custom or the active layout returns to **Default 12 key**. Tapping **DEFAULT** and then **SAVE** also returns to 12 keys and clears Custom if it was active.
- **CANCEL** or Back discards unsaved changes.

#### Additional Keys

- **KEY COLORS** cycles through seven colors and unlit keys. Hold it for **Edit Keys**.
- **SETTINGS** opens the same menu as the gear icon. Hold it for the User’s Guide unless **USER'S GUIDE** is on the keypad.
- **CODES** opens Codes on a tap and Blotter on a hold. Check **Swap Codes and Blotter shortcuts** in Settings to put **BLOTTER** on top. Tap it for Blotter or hold it for Codes. Without a URL, the key always opens Codes on a tap.
- **DAY/NIGHT** switches display modes. Hold it to toggle **Screen backlight off**. It replaces the holds on **HOLD TG** and **HOLD SYS**.
- Adding CODES, DAY/NIGHT or USER'S GUIDE hides the shortcuts it replaces, even in Additional Keys. Moving it back restores those labels immediately.
- **SPD +** and **SPD −** change playback speed by 0.2× per tap, from 0.6× to 2.0×.
- **SIGNALS** opens signal settings. **EDIT UNITS** opens Unit Names/Flags. **USER'S GUIDE** opens the guide with one tap.
- **KEY BEEP** toggles key sounds. Hold it to mute or restore alert tones.
- **SLEEP** opens the timer. Hold to cancel it. When no signal name is showing, **Sleep HH:MM:SS** takes the second description line until the timer ends.
- **SCAN LISTS** opens the saved lists. Tap one to load it and close the picker. Hold the key to cycle through lists. Manage lists in **SELECT TG → LISTS**.
- **MARK** bookmarks the displayed call and changes to **UNMARK**. Hold either to open bookmarks in Search, newest first.
- **TG STATS** shows the displayed talkgroup’s last 24 hours of recordings and your listening activity. Without a call store, recorder totals cover recent calls only. Hold for **Today’s Stats** across all talkgroups since local midnight. History replays add listening time without increasing the call count.

### Keys

The **Default 12 key** layout starts with these keys.

| | | |
|---|---|---|
| LIVE FEED | HOLD SYS | HOLD TG |
| PAUSE | AVOID | SELECT TG |
| REPLAY LAST | SKIP NEXT | VOL + |
| ROTATE | SEARCH | VOL − |

| Key | What it does |
|---|---|
| LIVE FEED (light) | Tap to toggle Live Feed. Turning it off clears the queue. During Search playback, tap once if Live Feed is off to start collecting calls. Tap while Live Feed is on to leave Search for the queue or live audio. During history replay, tap to catch up immediately. Blinking yellow means Search playback, even with Live Feed off. Solid yellow means Live Feed is on but busy or paused. Green means caught up. Red means off. Hold for Codes, or Blotter if swapped in Settings. Adding CODES disables this hold. |
| HOLD SYS (light) | Keep only calls on the displayed system. Tap again to release. Hold to toggle Screen backlight off unless DAY/NIGHT is active. |
| HOLD TG (light) | Keep only calls on the displayed talkgroup. Tap again to release. Hold to toggle Night mode unless DAY/NIGHT is active. |
| PAUSE (light) | Green means paused. Red means PAUSE is off, even when nothing is playing. Pause or resume the current call, including Search and history. New calls queue while paused, even with LIVE FEED off. Resuming with calls waiting turns LIVE FEED on. If the queue is empty, resuming leaves LIVE FEED unchanged. **Hold** (about half a second) to **lock the keys**, so a pocket or a stray finger can't change anything: all keys still move when pressed but do nothing, tapped or held, and give a low error beep. The display shows **KEYS LOCKED** and PAUSE reads **Unlock Keys**. Hold PAUSE again to unlock. Settings, the history (double-tap) and the phone's own media controls still work. The lock is kept if the app is closed and opened again. |
| AVOID (light) | Skips the talkgroup on screen until the app is closed. Press again to allow it. **Hold** (about half a second) to clear every avoid. |
| SELECT TG (light) | **Red** means all on, **green** means some on and some off, and **blinking yellow** means all off. The light covers all selectable talkgroups, even when you filter the list. **Tap** to [choose talkgroups](#select-talkgroups) for playback on this device. **Hold** to turn all talkgroups on and leave the loaded scan list. Avoids stay in effect. |
| REPLAY LAST | Restarts the current call. Press again quickly to step one call further back each time. **Hold** to go 10 calls back (10 more for each hold, stopping at the oldest). Once you've gone back, playback carries on through the history in the order you first heard it, up to the newest call, then plays the queue, then live. See [Playing back the history](#playing-back-the-history). |
| SKIP NEXT | Tap to skip one recording. Hold to jump ahead five calls in History or Search, or to the last available call. During live or queued playback, a hold skips one call. |
| VOL + | **Tap** to raise the volume one step. **Hold** to keep raising it up to 15 (**Vol Max**). The app starts at 15. Key beeps follow the volume. |
| ROTATE | Tap to switch between portrait and landscape on supported phones. AUTO follows the phone and is available in a browser tab with Fullscreen off. Some browsers temporarily enter fullscreen to lock orientation. Back releases that lock. Hold for a configured Blotter, or Codes if swapped in Settings. Adding CODES disables this hold. |
| SEARCH | Open [Search](#search). Tap ▶ or double-tap a result to play it. AUTOPLAY continues with newer matches. Live Feed keeps queuing calls during playback. |
| VOL − | **Tap** to lower the volume one step. **Hold** to keep lowering it to 0. The steps sound evenly spaced. The bottom right of the display shows **Vol 1** through **Vol 14**, **Vol Max** at 15 or a blinking **MUTE** at 0. |
| ⚙ Settings | Open [Settings](#settings) using the gear at the top right. |

### Select Talkgroups

When the **LIVE FEED** light is red, active **HOLD SYS**, **HOLD TG** and **SELECT TG** lights turn solid yellow. Red lights stay red. Normal colors and blinking return when Live Feed resumes. Your selections stay in place.

- Leave **Patched Talkgroups Included** checked to hear patched calls. Uncheck it to stop a live patch, remove queued patches and skip future ones. Search keeps its own **Include patched calls** filter. History replay is unchanged.
- **Filter** by name, number, group, tag, system or description. Matching talkgroups appear even in folded systems. Groups and tags hide while you type.
- Use **Sort by** below the Groups and Tags sections. **A–Z** (default) sorts displayed names within each system. **GROUPS** and **TAGS** add headings, with **No Group** or **No Tag** last. Sorting also works while filtering and editing. Settings backups include this preference.
- Tap **SEARCH ENABLED** beside GROUP EDIT to open Search with the enabled talkgroups. It uses the full listening selection, including an active Scan List, even if you typed a filter here. Temporary HOLD and AVOID settings have no effect.
- Beside **Search results**, **ON** and **OFF** affect only matches in that system. Its count and light still cover the whole system. **ALL ON** and **ALL OFF** affect matches across systems. Clear the field or reopen Select Talkgroups to see everything.
- Tap **GROUP EDIT** to hide Groups and Tags. Tap talkgroups to check them without changing what you hear. Selections stay checked across filters and systems. Tap **EDIT** to open the shared settings.
- Choose an alert tone, flag or backlight, then tap **SAVE**. Only highlighted choices change. Tap a choice again to leave that setting alone. Names stay intact.
- **CLEAR** resets tones, flags and backlights when you tap **SAVE**. **CANCEL** or Back closes the editor without saving.
- While selecting talkgroups in **GROUP EDIT**, tap **CANCEL** or use Back to leave Group Edit. Back again closes Select Talkgroups.

<img src="docs/group-edit.png" width="310" alt="Setting a shared alert tone, flag and backlight for two talkgroups">

- Open **LISTS** and use **SAVE AS** to name the talkgroups currently on. Tap a saved list to load it. Newly heard talkgroups start off while a list is active.
- Changing which talkgroups are on switches to **No list**. Your current choices stay in place and newly heard talkgroups start on. Saved lists stay unchanged. To replace one with your current choices, tap **UPDATE** beside its name. This also loads it. Use **RENAME** or **DELETE** to manage lists.
- Hold a **tag** to edit every talkgroup under it. Choose an alert tone, flag or backlight and tap **SAVE**. Each choice replaces existing values across the tag. Untouched fields and names stay unchanged. **CLEAR** followed by **SAVE** removes all three settings.
- **Groups and tags** keys at the top turn all of their talkgroups off when their light is green, and all on when it's yellow or red.
- Groups appear when the recorder’s talkgroups.csv includes group names.
- Each system has ON and OFF keys. Tap a system's bar anywhere else to fold its talkgroups away; it stays folded next time.
- Tap a talkgroup to turn it on or off. If one is missing, check for a negative priority in the recorder’s talkgroups.csv.
- To change a talkgroup’s color, tap its name on the display or hold it in **SELECT TG**. Check the description under the name, choose one of eight **BACKLIGHT** colors and tap **SAVE**. A matching outline around the on/off button marks that choice in Select Talkgroups. Choose **Default** and save to remove just the color. The flag and alert tone are independent.
- **Hold a talkgroup** to edit its local name, alert tone, flag and backlight. Leave the name blank to use the recorder’s name. Choose Chirp, Double chirp or Warble to preview an alert. A bell marks the tone, which plays before calls you hear.
- Tap **SAVE** to keep your choices. **CLEAR** removes all four. **CANCEL**, Back or a tap outside discards unsaved changes.

The light on a tag, group or system key shows its talkgroups: **green** all on, **yellow** some on,
**red** all off. An avoided talkgroup counts as off. Pressing a tag or group key turns all of its
talkgroups **off** when its light is green, and all of them **on** when it's yellow or red. Turning
them on also lets back any of them that were avoided, as tapping an avoided talkgroup does. A
talkgroup with both a tag and a group is changed by either key.

### Signals and backlights

- A bell beside the TGID shows up to two signal names. **+2** means two more are listed. Hold the display or a history row and scroll to **Signals** at the bottom of Call Details to see the full list, including times and tone frequencies when available. The bell is for display only.
- Configure signals for each system in Trunk Recorder Pro. In ScannerPro, open **Settings → SIGNALS** below **UNIT NAMES/FLAGS**. Pick a color beside a signal to save it on this device. Choose **Default** to remove that override.
- In History and Search, a colored outline around a talkgroup or signal name matches its own **Backlight** setting. Each signal keeps its own outline, even when another color lights the display. Choose **Default** to remove an outline. Flags are independent.
- **Backlight priority** starts with the first signal that has a color, then the talkgroup color, then the normal day or Night mode backlight. **Screen backlight off** keeps the display dim until you tap it.
- The playing row in History follows the custom display color. When a signal flickers, the row stays steady. If the display switches to a talkgroup color, the row follows.
- After a call ends, the display keeps its last custom color as it dims. Tap the clock to relight it in that color. The next recording sets its own color using the same priority.
- To skip custom colors and signal flicker, check **Settings → Disable Custom Backlights** just below **Screen backlight off**. Your colors stay saved. Outlines remain visible in History, Search and Select Talkgroups.
- For a brief alert, check **Flicker signal color for 3 seconds**. The backlight pulses four times per second at the start of playback, then fades to the talkgroup or normal color. Leave it unchecked for a steady signal color throughout the call.
- Older calls can show newly configured signals when the recorder saved matching tone patterns. ScannerPro keeps recorded signal IDs and checks saved patterns against the current definitions for that system. It does not rescan audio or change the recording.
- Turn on **Settings → SIGNALS → Show signal diagnostics** (off by default). Open **Call Details** and scroll to **Signals**. Compare detected and configured frequencies, durations and allowed differences. Expand individual tones when available. Without a saved pattern, ScannerPro cannot check current signal rules against that call.
- Check how much extra tolerance a missed tone would need and watch for overlap with other signals. **COPY DIAGNOSTICS** includes the system, talkgroup, TGID and time. Review the text before sharing.

### Bookmarks

- Tap **MARK** in Call Details or use the optional **MARK** key. Tap **UNMARK** to remove a bookmark. In Search, hold the play, stop or download button to toggle a bookmark. Hold elsewhere on the row for Call Details or talkgroup filters.
- A bookmark appears beside the recording time. Marked Search rows have green outlines and green action buttons. History uses a green outline unless the Bookmark column is on.
- Hold **MARK** or choose **Search → FILTER → Bookmarks only** to play marked calls. Bookmarks store call details on this device. The audio stays on the recorder. ScannerPro checks daily when connected and removes confirmed missing recordings.

### Search

#### Search controls

- Search opens below the backlit display (beside it in landscape, with the history still under the
  display), so the call playing stays in view. Opening the filters, or the COLUMNS screen, covers
  the display until you close them.
- **SAVED** lists searches on this device. Tap a name to run it again with current dates, or tap DELETE to remove it.
- Tap **FILTER** to show or hide filters. The yellow number counts active filters. Hold **FILTER** to reset them even when hidden.
- Active filter values appear green. Checkboxes show their own state. With filters open, playback controls and progress move below **SAVE SEARCH** and **RESET**.
- **⚙ COLUMNS** sets scroll speed and the fields on each Search line. Use ▲▼ to reorder them. Phones and tablets allow five still fields. Desktop lists and the scrolling line allow all 22 fields.
- Enable **Voice mode** in History or Search columns to see how each call was transmitted. It is off by default and can appear alongside **System type**.
- **Quality** shows the percentage of clean voice frames. **Bad Frames** (Err) counts damaged frames. **Audio Size** shows the file size when available. **Emergency** (Emerg) replaces Status and shows a red beacon for emergency calls. **Bookmark** (Mark) identifies saved calls. These fields are also available in History.
- To see signal names, tick **Signal** on the still line, scrolling line or both. It starts off. If the still line is full on your phone, untick a field first. Calls without signals leave the field blank.
- **AUTOPLAY** plays newer results after the selected call. Untick it to play one call or to end a run after the current call. It starts on and remembers your choice.
- **⟳** refreshes results while playback continues. Results also update when you change filters or reopen Search. During a run, reopening keeps the playing list in view.
- Tap **PAUSE** or **RESUME** to control playback just like the main PAUSE key. Tap **Q** to manage the queue.
- After playing a result, tap **LAST** for the previous older call or **SKIP** for the next newer call in the loaded results. Hold LAST to go back 10 or SKIP to go forward 5. These work in either sort order. With **AUTOPLAY** off, only the selected call plays.
- Tap **Live Feed On** or **Live Feed Off** to switch live collection without interrupting Search. Turning it off clears the waiting queue, even while paused. Turn it on to collect new calls for playback after Search.
- During Search playback, tap the main **LIVE FEED** key once if Live Feed is off to collect new calls without interrupting Search. If Live Feed is already on, tapping the key ends Search playback and plays the queue, then live calls.

#### Filters

- Choose **Time range** below **From** and **To**. Presets fill both fields in gray using local time. **Today** starts at midnight. **Yesterday** runs from the previous midnight to today’s midnight. The other presets cover the last 15 minutes, 1, 6 or 24 hours, or 7 days.
- Choose **Custom / all dates** to clear and edit **From** and **To**. Leave both blank for all dates. Saved presets recalculate when you run them.
- If you move **From** past an existing **To**, ScannerPro sets To to the following day at the same local time.
- **System / Site** lists the recorder’s configured systems. Choose whole systems or individual sites across systems. **All sites** includes calls with no site name. **All systems** clears the restriction. A lone system is selected automatically. Site names can include older names found on loaded calls.
- Tap the field under **System / Site**. Below the find box, open **Voice mode** next to **CLEAR**. Choose P25 Phase I or II, DMR, NXDN48, NXDN96, ProVoice, FM, AM or TETRA. Choose **All voice modes** to include unidentified calls. The filter uses the recorded voice, so a Phase II system can return Phase I calls.
- **Groups / Tags** opens on Groups. Choose either tab to find names. A call can match any selected group or tag. Other filters narrow the results.
- In **Talkgroups**, choose **INCLUDE** or **EXCLUDE**. Find a talkgroup by system, name, TGID or description. No system selection is required. The same TGID on another system remains independent.
- Leave INCLUDE empty to search all talkgroups except those excluded. Selecting a talkgroup on one tab removes it from the other. An excluded talkgroup blocks the entire call, even as a patch member and even when **Include patched calls** is off.
- In either picker, type to narrow the list. **SELECT ALL** adds matching choices. **CLEAR** clears the active tab, including hidden matches in the selected systems. **Show selected only** hides unchecked items until you uncheck it or close the picker. On phones, typing expands the picker. Tap **DONE** or use Back to return.
- With the find box empty, tap **INCLUDE → USE ENABLED** to copy your listening selection. Like **SEARCH ENABLED**, this replaces both talkgroup tabs, respects System / Site and keeps other filters. If none are enabled in those systems, the search stays unchanged. Later Scan List changes do not update the copy. Neither shortcut creates a saved search.

<img src="docs/search-talkgroups.png" width="310" alt="Use Enabled shows the three selected talkgroups from the Fire &amp; EMS list">

- **Unit ID or name**: a radio's ID (numbers only), or part of its name (yours, the recorder's, or
  the one on its calls). A name searches every radio that matches it, up to 20. The phone remembers
  radio names seen in calls, and reads the newest 5,000 calls in the store once when a name isn't
  known yet. Separate several units with commas (`Engine 7, Medic 1, 1234567`) to find calls from
  any of them; in a list, numbers only are a unit ID. A name with a comma in it goes in quotes
  (`"Smith, J"`); quotes only keep the comma in, and part of a name still matches. All together
  search up to 20 radios.
- **Min length (s)** sets the shortest call to show. **Sort** sets the direction. With both dates blank, **Oldest first** starts at the earliest available match and **Newest first** starts at the latest.
- **Emergency only** limits results to emergency calls. Search excludes encrypted calls without decoded audio.
- Check **Bookmarks only** to filter marked calls by date, system or other criteria. Use **Download mode** to save selected files before the recorder deletes them.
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
- **SAVE SEARCH** stores the filters, including exclusions, under a name. Use the same name to replace a search. If a saved filter is unavailable, the current search stays unchanged. Settings backups include saved searches.
- **RESET** clears the filters and keeps the system selected if there is only one.

#### Download and share recordings

- ScannerPro prefers **M4A** for playback, downloads and sharing to reduce data use. If M4A is unavailable, it requests or receives **WAV**. Files keep their original format.
- Open **FILTER** and check **Download mode**. Tap a recording’s arrow to select it. A black checkmark confirms your choice. Tap it again to deselect. You can select calls without playing them.
- **DOWNLOAD** shows the selection count. Tap it to save one recording or a ZIP containing all selected recordings.
- **SHARE** opens the device’s share menu with the files attached. ScannerPro sends no recorder link and does not save a separate copy in Downloads. Chrome shares up to 10 recordings together. Other browsers may share a ZIP.
- If prompted, tap **SHARE** again when the files are ready. If SHARE is missing or blocked, use **DOWNLOAD** and share the saved file from your device’s file manager.
- After a download or successful share, the checks clear and Download mode stays on. Canceling a share keeps your selection. Folding **FILTER** or leaving Search turns Download mode off.

<img src="docs/search-downloads.png" width="310" alt="Two recordings selected for download or sharing and one bookmarked result outlined in green">

**Browser support.** Use HTTPS for direct sharing. Chrome on Android supports audio attachments. Firefox on Android users can download and share through Files. On iPhone, Safari shows SHARE when it reports file support. Available destinations depend on the device and file type.

**Recorder setup.** In TRP v0.8.1, enable **Keep .m4a** and confirm an encoder is available. Leave **Keep .wav** on to retain both formats. TRP encodes new recordings automatically. Requesting an older WAV does not convert it. See [TRP’s recording guide](https://github.com/TrunkRecorder/trunk-recorder-pro/blob/v0.8.1/docs/guides/recordings.md#m4a-files).

#### Results

- History and Search’s still line default to Date, Time, **TG Name**, Unit Names and Length (Dur). The scrolling line also includes System. Choose **TGID** to show talkgroup numbers.
- In **HISTORY COLUMNS** or Search’s **COLUMNS → Still line**, tap ☆ to prioritize a text field or ★ to remove priority. **TG Name** starts starred. You can star several fields. When space is tight, each gets twice the weight of an unstarred text field. Short fields give unused space back.
- Clear all stars for ordinary sizing. **DEFAULTS** resets the selected list. History and Search keep separate choices, with separate desktop settings. Backups include these choices.
- Tap **▶** or **double-tap** a line to play it. With Live Feed on, new calls queue during Search. With it off and no calls waiting, playback ends after Search. Live Feed, the queue and Search skip calls marked encrypted unless TRP marks them decrypted. If a listed recording has expired, its details can still appear even though playback fails.
- The Search screen shows whether Live Feed is on. While a result plays, the LIVE FEED key blinks yellow even if Search shows **Live Feed Off** in red. Pause the result and the PAUSE light turns green. The LIVE FEED light stops blinking and stays yellow if Live Feed is on or red if it’s off. Resume the result and the yellow light blinks again.
- Tap **■** to stop. With LIVE FEED on, that also turns **PAUSE** on, so nothing else plays and new calls keep stacking in the queue; tap PAUSE to play them. If you paused with LIVE FEED off and calls accumulated, Stop keeps them paused too. Starting another line releases PAUSE. Each line that starts playing is moved to the middle of the list. The playing line scrolls through your selected fields.
- **Hold a result row** away from its action button. Choose **CALL DETAILS** to inspect the recording without playing it or changing filters. Check the name, system and TGID before changing the search. **SEARCH THIS TALKGROUP** selects that system and replaces the included talkgroups with this one. **EXCLUDE THIS TALKGROUP** adds an exclusion without narrowing the system selection. **CANCEL** leaves the search unchanged.
- **LOAD MORE** continues in the selected order. Both directions show up to 500 results per page, or 50 when combining multiple searches, such as several talkgroups. Narrow filters can return shorter pages.
- If a batch has no matches, Search keeps checking and shows the number of calls examined. A site filter skips calls without that site name. A narrower date range can speed up **Oldest first** on large archives.
- Closing Search or changing filters keeps your playback position. Only results that start playing leave the live queue. Hold **SKIP NEXT** to jump ahead five results or to the last one. To return early, tap **S** and choose **JUMP TO QUEUE** or **JUMP TO LIVE**.

### Search playback

- Play a Search result, then tap **S** or its timer below **Q**. They replace the system type until Search playback ends. **S** blinks during playback and stays steady on pause.
- **S:3** means three playable results follow the current call. **S:0** means this is the last or only call. The timer estimates minutes and seconds left at your playback speed, including the rest of the current call. Only results loaded when you started playback count.
- **Search playback** shows your position in the list, the current and last recording times, playback speed, Autoplay status and the number of remaining calls by talkgroup.
- Tap **PAUSE** or **RESUME** to control playback. **RETURN TO SEARCH** opens the original results at the current call. **CLOSE** dismisses the menu without changing playback.
- With Live Feed on, new calls wait in **Q**. **JUMP TO QUEUE** ends Search and plays the oldest waiting call first. If the queue is empty, **JUMP TO LIVE** turns on Live Feed and waits for the next call. The button updates as calls arrive.
- If you let Search finish with Live Feed on, queued calls play automatically. If the menu is still open when the queue starts, it switches to **Playback queue**. There, **JUMP TO LIVE** asks before clearing waiting calls.

ScannerPro fetches audio one recording at a time. Pausing keeps the current audio in memory. Stopping, skipping or switching calls cancels an unfinished transfer.

### Settings

- **Volume** adjusts the sound from 0 (mute) to 15 (full volume).
- **PLAYBACK SPEED** and the **SPD +** and **SPD −** keys adjust speed from 0.6× to 2.0× in 0.2× steps. Normal speed is 1.0×. Older saved speeds round to the nearest step. The current call continues at the new speed with the same voice pitch. The TAG line shows speeds other than normal, such as **SPD 1.6x**. Your choice is saved.
- **Key style** starts unlit. Choose a style here or tap **KEY COLORS**.
- **Backlight timeout** keeps the display lit for 0, 1, 3, 5 or 10 seconds after a call, or choose Always on. The default is 3 seconds. Screen backlight off overrides it.
- **Screen backlight off** disables automatic lighting during calls. A single tap on the clock still lights the display for seven seconds. Hold **DAY/NIGHT** or, without that key, **HOLD SYS** to toggle the setting. History follows the dimmed custom color. Search uses the standard unlit color.
- **Disable Custom Backlights** is unchecked by default. Check it to use the normal day or Night mode backlight for every call. Uncheck it to restore your saved colors and flicker preference. Settings backups include this choice.
- **Night mode** gives the display a red-amber glow. Tap **DAY/NIGHT** or, without that key, hold **HOLD TG**.
- **Key Beeps off**: unticked at first, so keys beep; tick it to silence them.
- **Keep the screen on** (needs the app opened over https://).  It isn't available when the recorder serves the app over plain http://.
- **Alert Tones off**: unticked at first. Tick it to silence every alert tone without losing which talkgroups and units have one.
- **Fullscreen** hides the browser bars on supported phones. The installed app already opens full screen. On a computer, use the **FULLSCREEN** button. The double-tap gesture controls the scanner layout independently.
- **SEARCH** and **SELECT TALKGROUPS** open the same screens as the keypad, even if you remove those keys.
- **UNIT NAMES/FLAGS**: every radio name, unit alert and flag you've set, by system and ID, with EDIT and DELETE. **ADD** names or flags a unit by its ID, even one that isn't on the display.
- **SIGNALS** sets signal colors, flicker and diagnostics. See Signals and backlights above.
- **Skip Silent Recordings** is on by default. Live Feed, the queue and Search autoplay skip recordings with completely silent audio. Quiet speech still plays. Tap any result to play it manually. Call Details labels confirmed silence as **Digital Silence**.
- Tap **SEARCH** beside **Skip Silent Recordings** for up to 100 recent detections on this device. Detection works even with skipping off. With skipping on, autoplay is disabled for these results. Backups include the setting and omit the detection list.
- For calls missed while the app was closed, tap **SCAN LAST 24 HOURS**. Set Search filters first to narrow the scan. **QUICK SCAN** checks unusually small files and can miss WAV files or unknown sizes. **FULL SCAN** downloads every matching recording and can use hundreds of MB or more. Use Wi-Fi and keep ScannerPro open.
- The scan shows progress and audio downloaded. **CANCEL** keeps matches found so far. **RECENT** returns to recent detections. ScannerPro checks audio without playing it and keeps only recording information.
- Open **HISTORY COLUMNS** to pick up to five fields on a phone or any number on a computer. Tick **Signal** to show signal names. Use ▲▼ to reorder fields and **DEFAULTS** to restore the original columns.
- **EDIT KEYS** opens the keypad editor. You can also hold **KEY COLORS**. Switch saved layouts with **Active layout**.
- **Maximum queue age** defaults to Unlimited. With a limit of 10, 5, 3 or 1 minute, the scanner skips older waiting recordings, including calls waiting while paused. It leaves history and Search recordings available. The limit is included in settings backups.
- **Sleep timer** accepts 1 to 1,440 minutes. Tap **START** to see **HH:MM:SS** remaining (90 minutes starts at 01:30:00). Tap **RESTART** to start over or **CANCEL** to stop the timer. Reloading cancels it.
- At zero, playback and Live Feed stop, the queue clears and the scanner disconnects. If the browser prevents closing, a dark page appears. A suspended browser finishes shutdown when it wakes.
- Enter a web address under **BLOTTER URL**. The app adds https:// if omitted. Clear the field to turn off the link. If a hold on iPhone or iPad shows **OPEN BLOTTER**, tap it within five seconds.
- **Swap Codes and Blotter shortcuts** exchanges the long-press labels and actions on **LIVE FEED** (Codes) and **ROTATE** (Blotter). Adding the dedicated **CODES** key disables both holds. The checkbox then swaps tap and hold on that key.
- **USER'S GUIDE** opens the in-app guide. Tap a section in the contents to jump to it.
- **BACKUP SETTINGS** saves preferences, columns, layouts, colors, names, scan lists, saved searches and bookmarks in a JSON file. Audio and listening stats are excluded. Keep the file private because it contains call details and any saved Blotter URL.
- **RESTORE SETTINGS** accepts backups up to 20 MB. Check the bookmark count before confirming. The app replaces settings and merges bookmarks by recording path, keeping existing copies. Older backups leave bookmarks untouched. Connect to the same recorder so paths match.
- Use **CLEAR BOOKMARKS** above RESET APP to remove all bookmarks from this device after confirmation. Recordings and other settings stay intact.
- **RESET APP** clears this device’s settings, saved searches, names, lists, bookmarks and listening stats. Back up first. Confirm **RESET** to restart with defaults. Recordings on the server stay intact.
- **REPORT AN ISSUE** opens [GitHub Issues](https://github.com/MoonFire711/TRP-ScannerPro/issues).
- The information at the bottom shows the app and recorder versions, connection, access level, call store status and number of avoided talkgroups.

### History columns

In **Settings → HISTORY COLUMNS**, tick **Signal** to show signal names beside the talkgroup.
History and both Search lines have separate selections. Signal starts off in all three.
A phone shows up to five History fields. Untick one to make room if needed.
Use ▲▼ to reorder fields and ☆ to give a text column more room. TG Name starts starred. Backups include your selections and stars.

### Background playback and phone controls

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
| `Alpha Tag` | The talkgroup's name: the large line on the display, the TG Name column in History and Search, and the name on its Select Talkgroups key and in the Talkgroups filter. Without one, the app shows `TG <number>`, or for a patched call the names of the talkgroups patched into it (`Patch: Fire Dispatch + EMS Tac`). |
| `Category` | **Group** on the display, in Select Talkgroups and in the Groups / Tags filter. TRP also accepts a CSV header of `Group`. |
| `Tag` | **Tag** follows Group on the display. Select Talkgroups and the Groups / Tags filter use it for tag choices. |
| `Priority` | `-1` (or any negative number) means TRP ignores the talkgroup, so the app leaves it out of Select Talkgroups, the tag and group keys and the Search lists. |
| `Ignore` | TRP's own column (`x`, `yes`, `1`…): same as `Priority -1`. |
| `Mode` | A mode with a capital `E` (`E`, `DE`, `TE`) is encrypted, which TRP doesn't record unless `recordEncrypted` is on. Unless it is, the app leaves those talkgroups out too. `De` and `Te` (encrypted only sometimes) are recorded and listed. In Search, encrypted calls are hidden unless **Include encrypted** is ticked. |
| `Description`, `Hex`, `Preferred Site`, `Preferred NAC` | Not used by the app. |

Other things to know:

- Empty Category or Tag cells add no key. When sorting by that field, unclassified talkgroups appear last.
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

Tap **CODES** or hold **BLOTTER** if the shortcuts are swapped. Without the dedicated key, hold **LIVE FEED** for Codes, or hold **ROTATE** if the shortcuts are swapped.
Unlock the keys first. The app ships without a codes file.

With two or more named sections, check **Show one section at a time** and tap a heading at the top to switch sections. With the box clear, tap a heading to jump there or hold it to hide that section. Hold a red heading to restore it. ScannerPro remembers your choices. Desktop Codes uses two columns.

Create a plain text file named `radio-codes.txt` in the app's folder in the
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
  or ads, and no third-party data collection. Opening a configured Blotter link visits that site in a new tab.
- Preferences (volume, playback speed, key style, talkgroup choices) stay in the phone's browser storage.

## Releasing (for maintainers)

Pushing a tag `v<version>` that matches `trp-scannerpro/interface.json`'s version runs
`.github/workflows/release.yml` (TRP's interface template workflow). It packages the app, publishes the six committed screenshots and generates `SHA256SUMS`. Its release notes are that version's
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
- Built with Claude Opus 5.5 (Anthropic) and GPT-6.3 Astra (OpenAI).

TRP ScannerPro is an independent project. It isn't affiliated with or endorsed by the Trunk
Recorder Pro or Rdio Scanner projects. Rdio Scanner is GPL-3.0 software. TRP ScannerPro contains
none of its code, images or text, so its own MIT license applies. Trunk Recorder Pro's `client.js`
(also GPL-3.0) isn't included here: the recorder serves it to the app at run time.

## License

[MIT](LICENSE). Anyone may use, copy, change and share it.
