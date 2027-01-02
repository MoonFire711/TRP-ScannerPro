# TRP ScannerPro v1.7.5 — User’s Guide

TRP ScannerPro plays the calls your Trunk Recorder Pro records, like a handheld scanner. It only listens: nothing you do here changes what the recorder records.

## Getting started

- The display shows the app version beside the name until the first recording plays. You can always find it at the bottom of Settings. Your first tap enables audio. On supported Android browsers, it also hides the browser bars if **Fullscreen** is on.
- Tap **LIVE FEED** to start hearing new calls as they're recorded.
- A **long press** means holding a key for about half a second. To change key colors, use **Settings → Key colors** or add **KEY COLORS**.

## Display

- **Tap the clock or a blank area once** to light the display for seven seconds. This works in every layout, even with **Backlight off** checked, and leaves your settings unchanged.
- Each launch picks one of 50 messages for the TGID line. The first recording replaces it with the talkgroup number.
- The display shows the system, talkgroup name and description, TGID, unit name and UID, frequency, talk time and recording time. **FREQ** shortens to **F** on narrow screens.
- At startup, the saved keypad appears first. **TG DESCRIPTION**, **TGID 0**, **UNIT NAME**, **UID 0** and **REC TIME · SITE** mark the fields that the first call will fill. Display options also apply to these placeholders.
- Above the talkgroup name, **Group · Tag** scrolls if needed. A single name appears without a dot. Identical names appear once.
- Tap the light beside Settings to open **Recorder Status**. While it is open, TRP updates active calls and recordings by system, receiver health and site decode rates. **Recording uptime** starts when TRP begins recording. **Calls saved this run** counts recordings since that start, even if you opened ScannerPro later.
- Lost calls cover up to 200 reports from the last 30 minutes of this run. Tap **REFRESH** to recheck warnings and archive information. Available details depend on your recorder.
- Tap the signal meter for Recording Quality. The bars show the recording’s signal-to-noise ratio. The percentage shows how many digital voice frames decoded cleanly. Empty bars or a dash mean the corresponding measurement is unavailable.
- **LIVE OFF** replaces **Q** when live collection is off. Tap **Q** to open the queue when Live Feed is on. Turning Live Feed off clears waiting calls.
- The timer beside **Q** measures time since the oldest waiting call ended. Tap **Q** here or in Search for the count, estimated playback time at your speed, oldest finish, delay and totals by talkgroup, including calls beyond the first 100. ScannerPro skips unavailable calls and shows a notice.
- **CATCH UP** leaves replay or Search and plays the queue at 1.4× or your selected speed, whichever is faster. It skips the delay between recordings. Your previous speed and delay return when the queue empties.
- To leave Catch Up without losing your place, adjust **PLAYBACK SPEED**, tap **SPD + / SPD −** or use **↑ / ↓** on a desktop. The controls start from the speed you hear. For example, **SPD −** at 1.4× selects 1.2×. ScannerPro saves the new speed and restores your delay for the next call. Queue and Search time estimates exclude gaps.
- Queue and Search durations under an hour use minutes and seconds. Longer totals show days, hours, minutes and seconds. For example, **0:01:05:00** means one hour and five minutes.
- **SKIP TO LAST 30 SEC** keeps the most recent 30 seconds of calls.
- **CLEAR QUEUE** drops waiting calls and leaves the current recording alone.
- In the **Q** menu, **JUMP TO LIVE** asks you to confirm before stopping playback and clearing waiting calls. Live Feed then waits for the next call. Queue actions leave recordings on the recorder.
- Dotted lines mark shortcuts. Tap **Q** for the live queue, **S** for Search playback, the meter for Recording Quality, or a talkgroup or unit name to edit it.
- TRP 0.9.0 and later can report lost voice frames. Recording Quality estimates missing audio time for known digital modes. Expand the intervals to see where losses occurred. A high clean voice percentage can still accompany gaps.
- Under **Radio source**, look for the receiver that recorded the call. ScannerPro uses the current name or label for the saved receiver ID. **Unknown** means the ID or name is unavailable. **Bad frames** counts damaged voice frames. It cannot tell you how much speech was missing.
- **Tap the talkgroup name** to edit its name, alert tone, flag and backlight. Holding a talkgroup in SELECT TG opens the same editor.
- Up to two lines below the talkgroup name show the recorder’s **description**, if available. Hold the display for the full text in Call Details.
- **Tap the bold unit name** to edit that radio’s name, alert tone and flag. An unnamed radio shows as **Unit** followed by its ID. You can also manage radios in Settings > UNIT NAMES/FLAGS.
- **Hold the display** for about half a second to open **Call Details** for the recording on screen. You can hold either name, too. Holding a history row opens the same details for that recording. A quick tap on the tower opens just Recording Quality.
- The bottom line shows playback status, holds and the AVOID count. REPLAY means History, QUEUE means a waiting call and ALERT means an alert tone played. Watch for EMERGENCY, ENC (encrypted) and PATCH. Hold PAUSE to clear KEYS LOCKED.
- By default the display stays lit through playback and for three seconds afterward. Change **Backlight timeout** in **Settings → DISPLAY OPTIONS**.
- **Patches** use the supergroup’s TGID. For an unnamed supergroup, the display, History and Search show its members, such as **Patch: Fire Dispatch + EMS Tac**. Your names take priority. Unnamed members appear by number.
- **Flags:** a talkgroup or radio you've flagged shows a small flag on a pole right before its name: on the display in the display's own ink, and in the history and Search in the color you picked (orange, green, blue, cyan, red, purple, yellow or white), so flagged calls stand out.

If the recorder stops answering, the scanner waits between retries, up to 30 seconds. It tries again when the connection returns.

## Full-screen landscape

- **Double-tap the clock or a blank area** of the main display in portrait or landscape. The display fills the screen and hides the keypad and History. Phones turn to landscape. Desktop windows stay upright at any width. Playback continues.
- Tap the signal meter, talkgroup name, unit name, **Q** or **S** to use its usual shortcut. Hold the display for **Call Details**. Close the popup to return to the expanded display.
- **Double-tap the clock or a blank area again** or use the Back button or back gesture to return to the previous layout. If a popup is open, Back closes it first. Your **ROTATE** setting stays the same.
- In standard landscape, the icon and app name sit above the keypad beside the recorder light and Settings. This leaves more room for History below the display.

## History

- History shows up to 100 calls, newest first by default. Enable **Settings → DISPLAY OPTIONS → Reverse history flow** to show new calls at the bottom. Scroll back to the bottom to resume following new calls. **Settings → Startup History** can include recent recordings when you open the app. New calls replace older entries. In **HISTORY COLUMNS**, star a field for more space. If five fields are already enabled on a phone or tablet, turn one off before adding another.
- Colored outlines show assigned backlights. A line through a talkgroup name means **AVOID** is active. If only the TGID is shown, the line crosses the number instead.
- **Double-tap** a row to play that call. With Live Feed on, playback continues through newer History entries, the queue and live calls. With Live Feed off, only the selected call plays. History includes talkgroups switched off in **SELECT TG**, including calls heard in Search. Holds and AVOID still apply.
- Hold a History row to open **Call Details**. Check the call number, timing, end reason, frequency, patches, unit IDs and when each radio keyed up. A recorder clock warning means the timestamps may be inaccurate.
- When TRP reports a location, **UNITS** lists GPS coordinates under the radio that sent them. Open **SITE ACTIVITY** in Call Details, **TG STATS** or the talkgroup editor to compare the last hour, 24 hours or 7 days. Check calls, airtime, encrypted percentage and current affiliations when available. Site share is based on airtime. A call may appear at multiple sites, including calls TRP heard without recording.
- **Call Details** shows the full transcript when TRP supplies one. For an expected transcript, the app checks every five seconds for one minute. If none arrives, tap **REFRESH** to start another minute of checks. To see transcript text in lists, enable **Transcript** in **HISTORY COLUMNS** or Search’s **⚙ COLUMNS**. These columns work independently of the main display setting.
- At the bottom of **CALL**, **Audio file** shows the recorder’s filename with the extension when known. **File size** shows KB or MB, or a dash if unavailable.
- Under **SYSTEM**, look for system and site IDs, voice mode, audio type and radio details such as P25 NAC, DMR color code, NXDN RAN, analog CTCSS or DCS and conventional over-the-air TGID. Recorder TDMA slots start at 0. DMR and TETRA radio slots start at 1.
- **Voice codec** identifies IMBE or AMBE+2 on P25 calls. **Vocoder** shows the decoder reported by TRP v0.8.6 or later, including Radio-like, Standard, Enhanced, MBElib and Fixed-point (Legacy).
- When TRP reports multiple receptions, expand **RECORDING COPIES** below Recording Quality. Compare sites, receivers, audio and clean audio duration, signal strength, SNR, frame errors and lost frames where available. **Recorded site** identifies the site for this recording. **Selection** explains how TRP ranked each copy. Swipe across the table for more sites.
- Tap a radio to find its calls, or choose **SEARCH THIS TALKGROUP**. **DOWNLOAD** saves the recording. On supported devices, **SHARE** opens the share menu with the audio attached. Tap **CLOSE**, Back or outside the box to dismiss it.
- **SKIP NEXT** advances one entry. Hold it to advance five. **AVOID** skips further calls from that talkgroup. History keeps the playing row centered.
- **REPLAY LAST** leaves Live Feed unchanged. During replay, tap **LIVE FEED** to catch up through the queue. Tap again to turn it off and empty the queue. Reopening the app clears History.

## Call Details

Hold a History row or hold a Search result and choose CALL DETAILS. The buttons below the timestamp act on that recording.

| Button | Action |
| --- | --- |
| AVOID Talkgroup | Skip this talkgroup for 5, 10 or 30 minutes, 1 hour or until the app closes. The choice applies to this recording’s system and talkgroup even if a different call is playing. Search playback ignores avoids. |
| CLEAR AVOID | Stop avoiding this talkgroup. Shown only while the avoid is active. |
| SEARCH THIS TALKGROUP | Find recordings for this talkgroup on the same system. |
| MARK / UNMARK | Add or remove a bookmark. |
| DOWNLOAD | Save the recording to your device. |
| SHARE | Send the audio file through a supported browser’s share menu. |
| CLOSE | Return to the previous screen. |

After choosing an avoid duration, tap CLEAR AVOID to undo it. Cancel or Esc returns to the same call without changing the avoid. Clear all avoided removes every active avoid.

## Bookmarks

- Tap **MARK** in Call Details or use the optional **MARK** key. Tap **UNMARK** to remove a bookmark. In Search, hold the play, stop or download button to toggle a bookmark. Hold elsewhere on the row for Call Details or talkgroup filters.
- A bookmark appears beside the recording time. Marked Search rows have green outlines and green action buttons. History uses a green outline unless the Bookmark column is on.
- Hold **MARK** or select **Search → FILTER → Bookmarks only**. Bookmarks store details on this device. Audio stays on the recorder. Daily checks remove confirmed missing recordings when connected. Backups support custom recorder filenames, including names containing #. Renaming or moving a file can break an existing bookmark.

## Keys

The keys are listed from left to right, one row at a time, in the Default 12 key layout. Use **Settings → EDIT KEYS** to rearrange them.

### LIVE FEED

From History, tap to toggle Live Feed. Turning it off clears the queue. When nothing is playing, paused or waiting, the silent loop stops and media controls clear. During Search playback, tap once if Live Feed is off to start collecting calls. Tap while Live Feed is on to leave Search for the queue or live audio. During history replay, tap to catch up immediately. Hold for Codes, or Blotter if swapped in Settings. Adding **CODES** disables this hold.

### HOLD SYS

**Tap:** play only the system on screen; calls from other systems are dropped. Tap again to release. **Hold:** toggle automatic lighting unless **DAY/NIGHT** is on the keypad.

### HOLD TG

**Tap:** play only the talkgroup on screen. Tap again to release. **Hold:** toggle Night mode unless **DAY/NIGHT** is on the keypad.

### PAUSE

Tap to pause or resume. With **LIVE FEED** on, new calls queue while paused. With it off, you can pause History or Search playback, but no new calls queue and PAUSE is unavailable when idle. Lock-screen controls follow PAUSE. Hold **PAUSE** to lock or unlock the keys. The lock survives reopening. Settings, History double-taps and phone media controls still work.

### AVOID

Tap **AVOID** to skip the displayed talkgroup until you close the app. Tap again to clear it. Hold **AVOID** for **Options** and choose 5, 10 or 30 minutes or 1 hour, or tap **Clear all avoided**. Search playback ignores avoids. Closing the app clears all avoids, including timers.

### SELECT TG

**Tap:** open Select Talkgroups screen to choose which talkgroups play. Choices are remembered. **Hold:** turn every talkgroup back on without opening the Select Talkgroup screen. This also leaves a loaded scan list.

### REPLAY LAST

During Search playback, tap to play the previous result, just like LAST in Search. Autoplay controls whether playback continues. Otherwise, tap to restart the current or last call and tap again within 1.5 seconds to step back. Hold to go back ten calls in History or to the oldest available.

### SKIP NEXT

While waiting for a transcript, tap to start that recording immediately. During playback, tap to advance one call. Hold to advance five in History or Search, or one during live or queued playback.

### VOL +

**Tap** to raise the volume one step. **Hold** to keep raising it up to 15 (**Vol Max**). The app starts at 15. Key beeps follow the volume.

### ROTATE

The installed Android app starts in portrait. Tap **ROTATE** for landscape or portrait. Browser tabs remember your choice and also offer AUTO when browser fullscreen is off. On iPhone, use Control Center. **Hold** to open Blotter, or Codes if swapped in Settings. Adding **CODES** disables this hold.

### SEARCH

**Tap:** open Search Recordings to find and play recorded calls.

### VOL −

**Tap** to lower the volume one step. **Hold** to keep lowering it to 0. The steps sound evenly spaced. The bottom right of the display shows **Vol 1** through **Vol 14**, **Vol Max** at 15 or a blinking **MUTE** at 0.

### ⚙

**Tap:** open Settings.

## Edit Keys

- Choose **Default 12 key** (3 × 4), **Default 16 key** (4 × 4) or **Default 20 key** (4 × 5) under **Settings → Key Layouts**. New installations start with 12 keys. The three built-ins appear above your saved layouts and cannot be renamed or deleted.
- Open **Settings → EDIT KEYS** or hold **KEY COLORS**. Choose **Arrange keys** in Additional Keys to move keys.
- Choose a color in Additional Keys to preview your saved mix. Tap active keys to apply it. Choose **Color: Unlit** to remove a key’s glow. In **Mixed** mode, **Arrange keys** temporarily shows all keys unlit. Your colors return when you exit.
- Tap **SAVE** to keep your mix. Colors follow each key across layouts. Choose one color under **Key colors** to recolor the keypad, or **Mixed** to return to your saved colors.
- **Additional Keys** appears above the keypad in portrait, to its left in phone landscape and to its right on desktop. **LIVE FEED** and **PAUSE** have dots in the corner. You can move them, but they must stay on the keypad.
- To add a key, drag it to **+ Add** or tap it and then tap **+ Add**. A checkmark and outline show your selection. Tap the same key again to cancel.
- **+ Add** fills the first gap. The keypad expands from 3 × 4 to 4 × 4 at the 13th key and to 4 × 5 at the 17th. At 20 keys, replace an existing key to use another.
- To swap keys, drag one onto another or tap them in sequence. Colors follow the keys when you rearrange them.
- To leave a gap, move a key to **Remove**. Empty bottom rows beyond 12 positions disappear after moving or removing keys. In portrait, History fills completely empty top rows. Edit Keys keeps those slots available. To hide the volume keys, remove them individually. The Settings volume slider still works.
- Removing **HOLD SYS**, **HOLD TG** or **AVOID** may leave a filter active. Review the warning and choose **CLEAR & SAVE** to clear only the affected filters, or cancel to keep them.
- **SAVE** updates a saved layout. Editing a built-in layout and saving creates or replaces **Custom**. Use **SAVE AS** to keep a separate favorite. If the arrangement already exists, the app shows its name.
- After naming a new layout, choose **YES** to create another or **NO** to return to the scanner. With two or more custom layouts, tap **⇅** beside the layout name, drag the handles, tap **DONE**, then **SAVE**. The three defaults stay at the top.
- Select a saved layout to **RENAME** or **DELETE** it, then tap **SAVE**. Deleting Custom or the active layout returns to **Default 12 key**. Tapping **DEFAULT** and then **SAVE** also returns to 12 keys and clears Custom if it was active.
- **CANCEL** or Back discards unsaved changes.

**Additional Keys**

| Key | Tap | Hold |
| --- | --- | --- |
| AUDIO FILTERS | Open Audio Filters. | Turn active filters off or restore the same filters and cutoffs. |
| CODES | Open Codes. | Open Blotter if configured. |
| DAY/NIGHT | Switch display modes. | Toggle Backlight off. |
| DISPLAY | Open Display Options. | Open RF Monitor. |
| EDIT UNITS | Open Unit Names/Flags. | — |
| KEY BEEP | Toggle key sounds. | Mute or restore alert tones. |
| KEY COLORS | Cycle through Key colors in menu order. | Open Edit Keys. |
| MARK / UNMARK | Toggle a bookmark. | Show bookmarks in Search, newest first. |
| SCAN LISTS | Choose a list. | Cycle in saved order, including No list. |
| SETTINGS | Open Settings. | Open the guide unless USER’S GUIDE is on the keypad. |
| SIGNALS | Open signal settings. | Search for any signal. |
| SLEEP | Set or restart the sleep timer. | Cancel the timer. |
| SPD + / SPD − | Change speed by 0.2×, from 0.6× to 2.0×. | — |
| TG STATS | Show the talkgroup’s last 24 hours. | Show today’s listening across all talkgroups. |
| UNKNOWN | Include or skip unknown talkgroups in Live Feed and the queue. | Search unknown calls. |
| USER’S GUIDE | Open this guide. | — |

Add keys in Settings → Edit Keys. Adding CODES, DAY/NIGHT or USER’S GUIDE hides the shortcuts it replaces. Removing the key restores them. DAY/NIGHT replaces the holds on HOLD TG and HOLD SYS.

Swap Codes and Blotter shortcuts reverses the CODES actions when a Blotter URL is set. KEY COLORS includes a saved mix after yellow, then returns to Unlit. The UNKNOWN light is green when included and red when skipped.

SLEEP presets start immediately for 5, 10, 15, 20, 30 or 45 minutes, 1 hour or 2 hours. For a custom timer, enter minutes and tap START. CLOSE leaves the timer running. Sleep HH:MM:SS appears on the second description line unless a signal takes priority.

Edit lists in SELECT TG → SCAN LISTS. No list restores the selection you had before loading a list.

TG STATS includes recordings and listening activity. Without the call store, recorder totals cover recent calls only. Today’s Stats starts at local midnight. History replays add listening time without increasing the call count.

## Lights

| Light | Red | Green | Yellow |
|---|---|---|---|
| Dot by ⚙ | Not connected to the recorder | Connected |  |
| LIVE FEED | Off | Caught up and ready for or playing live calls | Blinking during Search playback, even with Live Feed off. Solid with Live Feed on while playing queued calls, paused, replaying history or loading the queue |
| HOLD SYS, HOLD TG | Not holding | Holding | Holding while LIVE FEED is red |
| PAUSE | Off, even when idle | Paused |  |
| AVOID | No talkgroups avoided | One or more talkgroups avoided |  |
| UNKNOWN | Skipped | Included |  |
| SELECT TG | All talkgroups on | Some on, some off | Blinks when all are off. Solid yellow for any off while LIVE FEED is red |

When the **LIVE FEED** light is red, active **HOLD SYS**, **HOLD TG** and **SELECT TG** lights turn solid yellow. Red lights stay red. Normal colors and blinking return when Live Feed resumes. Your selections stay in place.

In the Select Talkgroups screen, each talkgroup's dot is green (on), red (off) or blinking amber (avoided). Group, tag and system lights are green (all on), yellow (some on) or red (all off).

## Select Talkgroups

- When TRP records unknown talkgroups, unlisted IDs heard on each system appear under **UNKNOWN TALKGROUPS**. The display shows **Unknown Talkgroup** on the group line. A local name does not change how ScannerPro classifies the ID.
- Leave **Include Unknown Talkgroups** checked to hear them. Uncheck to stop the current unknown live call and skip queued and incoming unknown calls. History and Search still play them. Update saved scan lists manually to include new IDs.
- **Show Groups** and **Show Tags** start checked. Uncheck either to hide its shortcuts without changing which calls play. Backups include these choices, the inclusion switches, learned IDs and folded sections. Temporary patch selections are excluded.
- Leave **Include Patched Talkgroups** checked to hear patched calls. Uncheck it to stop live patches, clear queued patches and disable patch buttons. Their lights turn red. Recheck to restore individual selections for active patches. Search keeps its own **Exclude patched calls** filter. History replay is unchanged.
- Unlisted patch IDs appear under PATCHED TALKGROUPS above UNKNOWN TALKGROUPS. Tap a patch to switch it on or off temporarily. The switch resets when its members change or the patch expires. Temporary IDs cannot be customized or saved in scan lists.
- While Select TG is open, ScannerPro checks current patches and removes an ID after TRP reports it absent for 30 seconds. Without live patch reports, entries expire 30 minutes after the last transmission. Searching older recordings never reactivates a patch.
- **Filter** by name, number, group, tag, system or description. Matching talkgroups appear even in folded systems and sections. Groups and Tags hide as soon as you focus the filter. Clear the text and tap outside to bring them back.
- Under **Sort by**, choose **A–Z** (default), **GROUPS** or **TAGS**. Shaded headings divide groups and tags. Unassigned talkgroups appear last. Tap any section heading to fold or expand it without changing playback. ScannerPro remembers folded sections for each system.
- With multiple systems, tap **REORDER SYSTEMS** below the sort controls. Drag the handles and tap **DONE**. This changes the display order only.
- Tap **SEARCH ENABLED CALLS** beside GROUP EDIT to open Search with the enabled talkgroups. It uses the full listening selection, including an active Scan List, even if you typed a filter here. Temporary HOLD and AVOID settings have no effect.
- Beside **Search results**, **ON** and **OFF** affect only matches in that system. Its count and light still cover the whole system. **ALL ON** and **ALL OFF** affect matches across systems. Clear the field or reopen Select Talkgroups to see everything. Desktop shortcuts stay active in Select Talkgroups, including Left and Right for playback and Up and Down for speed. Click the heading to leave the filter field and use the playback shortcuts.
- Tap **GROUP EDIT** to hide Groups and Tags. Tap talkgroups to check them without changing what you hear. Selections stay checked across filters and systems. Tap **EDIT** to open the shared settings.
- Choose an alert tone, flag or backlight, then tap **SAVE**. Only highlighted choices change. Tap a choice again to leave that setting alone. Names stay intact.
- **CLEAR** resets tones, flags and backlights when you tap **SAVE**. **CANCEL** or Back closes the editor without saving.
- While selecting talkgroups in **GROUP EDIT**, tap **CANCEL** or use Back to leave Group Edit. Back again closes Select Talkgroups.
- Open **SCAN LISTS** (**LISTS** on narrow phones) and use **SAVE AS** to name the talkgroups currently on. Tap a name to load the list. Newly heard talkgroups start off while a list is active. Drag the handles to change the list order without changing what you hear.
- Manually changing which talkgroups are on switches to **No list**. Your current choices stay in place and newly heard talkgroups start on. Saved lists stay unchanged. To replace one with your current choices, tap **UPDATE** beside its name. This also loads it. Use **RENAME** or **DELETE** to manage lists.
- Hold a **group** or **tag** to edit all its talkgroups across systems, including disabled ones. Choose an alert tone, flag or backlight and tap **SAVE**. Names, listening states and unselected settings stay unchanged. **CLEAR** followed by **SAVE** removes all three settings.
- **Groups and tags** keys at the top turn all of their talkgroups off when their light is green, and all on when it's yellow or red.
- Groups appear when the recorder’s talkgroups.csv includes group names.
- Each system has ON and OFF keys. Tap a system's bar anywhere else to fold its talkgroups away; it stays folded next time.
- Tap a talkgroup to switch it on or off. A crossed-out name and blinking amber dot indicate an avoided talkgroup. Tap it to clear the avoid. If a talkgroup is missing, check for a negative priority in the recorder’s talkgroups.csv.
- **AVOIDED TALKGROUPS** updates above each system’s list. Tap a duplicate to clear its avoid without changing whether the talkgroup is on. Hold either copy to edit. Use the regular entry to switch it on or off. The countdown shows time remaining or **Until closed**.
- For an avoided talkgroup, **CLEAR AVOID** appears in its editor and in **Call Details**. It clears that avoid immediately, leaves the window open and preserves unsaved edits. Search results omit the strikethrough.
- Tap the displayed talkgroup name or hold it in **SELECT TG**. Choose a **BACKLIGHT** color and tap **SAVE**. Its toggle gains a matching outline. Save **Default** to remove the color without changing the flag or tone.
- **Hold a talkgroup** to edit its local name, alert tone, flag and backlight. Leave the name blank to use the recorder’s name. Choose Chirp, Double chirp or Warble to preview an alert. A bell marks the tone, which plays before calls you hear.
- Tap **SAVE** to keep your choices. **CLEAR** resets the fields shown, including any visible duplicate preference. **CANCEL**, Back or a tap outside discards unsaved changes.

## Signals and backlights

- A bell beside the TGID shows up to two signal names. **+2** means two more are listed. Hold the display or a history row and scroll to **Signals** at the bottom of Call Details to see the full list, including times and tone frequencies when available. The bell is for display only.
- Configure signals in Trunk Recorder Pro. Open **SIGNALS** from the keypad or Settings and tap the color dropdown beside a name. Choose a swatch to save the color locally or **Default** to clear it.
- Drag the handles to reorder signals within a system. Search uses the same order. New signals appear last in a custom list. **RESET ORDER** restores that system’s TRP order. Sorting does not change matching or backlight priority.
- Hold a signal name to start a fresh Search for that signal on its system. This replaces the current filters. Identical names on other systems stay separate.
- History and Search outline each signal and talkgroup in its own color, regardless of which lights the display. Flags are independent.
- **Backlight priority** starts with the first signal that has a color, then the talkgroup color, then the normal day or Night mode backlight. **Backlight off** keeps the display dim until you tap it.
- The playing row in History follows the custom display color. The display and highlight stay steady while the next recording is checked for silence. When a signal flickers, the row stays steady. If the display switches to a talkgroup color, the row follows.
- After a call ends, the display keeps its last custom color as it dims. Tap the clock to relight it in that color. The next recording sets its own color using the same priority.
- To skip custom colors and signal flicker, check **Settings → DISPLAY OPTIONS → Disable custom backlights** just below **Backlight off**. Your colors stay saved. Outlines remain visible in History, Search and Select Talkgroups.
- **Flicker signal color for 3 seconds** pulses four times per second, then fades to the talkgroup or normal color. Leave it off for a steady signal color.
- ScannerPro lists TRP’s saved signal matches first, then checks saved tone patterns against current signal rules. It cannot recover a missing pattern from audio.
- As in TRP v0.8.4 and later, an individual beep lasting at least 0.85 seconds can also match a long tone signal with the right frequency and talkgroup. Diagnostics explain the match. Repeated beeps are not added together.
- Enable **SIGNALS → Show signal diagnostics** (off by default). In **Call Details → Signals**, compare frequencies, durations and tolerances. Expand tones for details. Current rules require saved patterns.
- Check how much extra tolerance a missed tone would need and watch for overlap with other signals. **COPY DIAGNOSTICS** includes the system, talkgroup, TGID and time. Review the text before sharing.

## Search

**Search controls**

- If you open Search before TRP connects, **Waiting for recorder…** appears. Set your filters while you wait. Results load automatically when the recorder connects.
- Search opens below the display (beside it in landscape, with the history still under the display), so you can watch the call playing while you search. Opening FILTER or COLUMNS covers the display until you close them. If Search warns that the recording archive is unavailable, results are limited to recent calls.
- **SAVED SEARCHES** lists searches on this device. Tap a name to run it again with current dates, or tap DELETE to remove it.
- Tap **FILTER** to show or hide filters. The yellow number counts active filters. Hold **FILTER** to reset them even when hidden.
- Active filter values turn green, including Emergency only and Bookmarks only when checked. Expand filters to move playback controls and progress below **RESET** on the left and **SAVE SEARCH** on the right.
- **⚙ COLUMNS** sets scroll speed and the fields on each Search line. Drag the handles beside checked fields to reorder them. Phones and tablets allow five still fields. Desktop lists and the scrolling line allow all 25 fields.
- Enable **Voice mode** in History or Search columns to see how each call was transmitted. It is off by default and can appear alongside **System type**.
- **Quality** shows the percentage of clean voice frames. **Bad Frames** (Err) counts damaged frames. Lost Frames (Lost) counts missing frames when TRP reports them. **Audio Size** shows the file size when available. **Emergency** (Emerg) replaces Status and shows a red beacon for emergency calls. **Bookmark** (Mark) identifies saved calls. These fields are also available in History.
- History and Search’s still line default to Date, Time, **TG Name**, Unit Names and Length (Dur). The scrolling line also includes System. Choose **TGID** to show talkgroup numbers.
- Missing names show the TGID or the unit ID (for example, **UID:1234567**). Enable **Call number** in History or Search to see **Call #** when the recorder supplies it.
- In **HISTORY COLUMNS** or Search’s **COLUMNS → Still line**, tap ☆ to prioritize a text field or ★ to remove priority. **TG Name** starts starred. You can star several fields. When space is tight, each gets twice the weight of an unstarred text field. Short fields give unused space back.
- Clear all stars for ordinary sizing. **DEFAULTS** resets the selected list. History and Search keep separate choices, with separate desktop settings. Backups include these choices.
- To see signal names, tick **Signal** on the still line, scrolling line or both. It starts off. If the still line is full on your phone, untick a field first. Calls without signals leave the field blank.
- **AUTOPLAY** plays newer results after the selected call. Untick it to play one call or to end a run after the current call. It starts on and remembers your choice.
- **⟳** refreshes results while playback continues. Results also update when you change filters or reopen Search. During a run, reopening keeps the playing list in view.
- Tap **PAUSE** or **RESUME** to control playback just like the main PAUSE key. Tap **Q** to manage the queue.
- After playing a result, tap **LAST** for the previous older call or **SKIP** for the next newer call in the loaded results. Hold LAST to go back 10 or SKIP to go forward 5. These work in either sort order. With **AUTOPLAY** off, only the selected call plays.
- Tap **Live Feed On** or **Live Feed Off** to switch live collection without interrupting Search. Turning it off clears the waiting queue, even while paused. Turn it on to collect new calls for playback after Search.
- With the Search panel closed during Search playback, tap the main **LIVE FEED** key once if Live Feed is off to collect new calls without interrupting Search. If Live Feed is already on, tapping the key ends Search playback and plays the queue, then live calls.

**Filters**

- **Time range** fills **From** and **To** in gray using local time. **Today** starts at midnight. **Yesterday** covers the previous calendar day. Rolling ranges cover 15 minutes, 1, 6 or 24 hours, 7 days or **Last 30 days**.
- Choose **Custom / all dates** to clear and edit **From** and **To**. Leave both blank for all dates. Saved presets recalculate when you run them.
- If you move **From** past an existing **To**, ScannerPro sets To to the following day at the same local time.
- In **System / Site**, choose systems or individual sites. **All sites** includes unnamed sites. **All systems** removes the restriction. A lone system is selected automatically. Loaded calls can supply older site names.
- Open **System / Site → Voice mode** beside **CLEAR** to filter by the recorded voice. A Phase II system can carry Phase I calls. **All voice modes** includes unidentified calls.
- In **Groups/Tags/Signals**, calls can match any selected group or tag. Open **SIGNALS** to find names grouped by system. Select one or more signals to require a match to at least one of them in addition to your other filters. **CLEAR** removes choices on the current tab.
- In **Talkgroups**, choose **INCLUDE** or **EXCLUDE**. Find a talkgroup by system, name, TGID or description. No system selection is required. The same TGID on another system remains independent.
- In **Talkgroups**, check **Unknown talkgroups only** to show unlisted IDs and find recordings whose talkgroup ID is absent from that system’s current directory. Search checks the archive even when the picker is empty. Identified patches are excluded. Uncheck to restore previous talkgroup selections.
- Leave INCLUDE empty to search all talkgroups except those excluded. Selecting a talkgroup on one tab removes it from the other. Excluding any member of a patch blocks the entire call.
- In Talkgroups or Groups/Tags/Signals, type to narrow the list. **SELECT ALL** adds matches. **CLEAR** includes hidden selections on that tab. **Show selected only** hides unchecked items until you close the list.
- Tap an open filter again to close it. On phones, typing expands the list and adds **DONE**. Android Back closes an open filter before leaving Search.
- With the find box empty, **INCLUDE → USE ENABLED** copies your listening selection. Like **SEARCH ENABLED CALLS**, it replaces both talkgroup tabs within System / Site and keeps other filters. Empty selections change nothing. This snapshot neither follows later edits nor saves a search.
- In **Unit ID or name**, enter an ID or part of a local or recorded name. Separate entries with commas, such as *Medic 1, 1234567*. Use quotes around names containing commas, such as *"Smith, J"*. Digits alone mean an ID. Names can match up to 20 radios.
- **Min length (s)** sets the shortest call to show. **Sort** sets the direction. With both dates blank, **Oldest first** starts at the earliest available match and **Newest first** starts at the latest.
- **Emergency only** limits results to emergency calls. Regular searches omit calls without playable audio.
- Open **SEARCH** beside **Settings → ENCRYPTED CALLS** or tap **SEARCH ENCRYPTED CALLS** inside that panel to show the **Encryption** filter. Choose clear, decrypted, mixed or unavailable calls, all encrypted calls or all calls. Saved searches retain this filter and show it in the results summary even when the control is hidden.
- Check **Bookmarks only** to filter marked calls by date, system or other criteria. Use **Download mode** to save selected files before the recorder deletes them.
- **Exclude patched calls** starts unchecked. Check it to hide all patched recordings. The label turns green. When unchecked, a search for a talkgroup also finds calls filed under its patches. ScannerPro remembers patches it sees and checks the newest 5,000 calls on the first talkgroup search in a system. Older patches can be missed. Unnamed patches appear as **Patch (number)**.
- Open **SAVED SEARCHES** or **SAVE SEARCH** to name and save your filters, including exclusions. Tap a saved name to run it. If a saved filter is unavailable, the current search stays unchanged.
- Hold a saved name to rename it. Tap **SAVE** to keep the new name or **CANCEL** to discard it. The filters and list position stay the same.
- Tap **UPDATE** beside a name and confirm to replace its filters with your current choices. Drag the handles to reorder saved searches. Changes to the order save immediately.
- **RESET** clears the filters and keeps the system selected if there is only one.

**Download and share recordings**

- ScannerPro prefers **M4A** for playback, downloads and sharing to reduce data use. If M4A is unavailable, it requests or receives **WAV**. Files keep their original format.
- Open **FILTER** and check **Download mode**. Tap a recording’s arrow to select it. A black checkmark confirms your choice. Tap it again to deselect. You can select calls without playing them.
- **DOWNLOAD** shows the selection count. Tap it to save one recording or a ZIP containing all selected recordings.
- Downloads and shares keep the recorder filename with the system short name and a dash in front. Only duplicate filenames in a batch get a suffix such as **-2**.
- **SHARE** opens the device’s share menu with the files attached. ScannerPro sends no recorder link and does not save a separate copy in Downloads. Chrome shares up to 10 recordings together. Other browsers may share a ZIP.
- If prompted, tap **SHARE** again when the files are ready. If SHARE is missing or blocked, use **DOWNLOAD** and share the saved file from your device’s file manager.
- After a download or successful share, the checks clear and Download mode stays on. Canceling a share keeps your selection. Folding **FILTER** or leaving Search turns Download mode off.

**Results**

- Tap **▶** or double-tap a row to play. With Live Feed on, new calls queue. You can manually play a recording skipped by your encryption settings if it has audio. Calls without audio can still show details.
- During Search playback, LIVE FEED blinks yellow even if collection is off. When paused, PAUSE turns green and LIVE FEED shows solid yellow (on) or red (off).
- Tap **■** to stop. With Live Feed on, incoming calls queue until you resume. Tap **PAUSE** or play another row to resume. The active row centers and scrolls through your chosen fields.
- Hold a row away from its action button to open **Search result options**. **MARK** or **UNMARK** saves immediately and keeps the dialog open. Tap **CANCEL** or outside to close it without undoing the change.
- **CALL DETAILS** leaves playback and filters alone. **SEARCH THIS TALKGROUP** sets the system and replaces included talkgroups. **EXCLUDE THIS TALKGROUP** adds an exclusion without narrowing systems. Check the system and TGID before choosing.
- **LOAD MORE** continues in the selected order. Both directions show up to 500 results per page, or 50 when combining multiple searches, such as several talkgroups. Narrow filters can return shorter pages.
- If a batch has no matches, Search keeps checking and shows the number of calls examined. A site filter skips calls without that site name. A narrower date range can speed up **Oldest first** on large archives.
- Closing Search or changing filters keeps your playback position. Only results that start playing leave the live queue. Hold **SKIP NEXT** to jump ahead five results or to the last one. To return early, tap **S** and choose **JUMP TO QUEUE** or **JUMP TO LIVE**.

## Search playback

- Play a Search result, then tap **S** or its timer below **Q**. They replace the system type until Search playback ends. **S** blinks by default during playback and stays steady on pause.
- **S:3** means three playable results follow the current call. **S:0** means this is the last or only call. The timer estimates time left at your playback speed, including the rest of the current call. Only results loaded when you started playback count.
- **Search playback** shows your position in the list, the current and last recording times, playback speed, Autoplay status and the number of remaining calls by talkgroup.
- Tap **PAUSE** or **RESUME** to control playback. **RETURN TO SEARCH** opens the original results at the current call. **CLOSE** dismisses the menu without changing playback.
- With Live Feed on, new calls wait in **Q**. **JUMP TO QUEUE** ends Search and plays the oldest waiting call first. If the queue is empty, **JUMP TO LIVE** turns on Live Feed and waits for the next call. The button updates as calls arrive.
- If you let Search finish with Live Feed on, queued calls play automatically. If the menu is still open when the queue starts, it switches to **Playback queue**. There, **JUMP TO LIVE** asks before clearing waiting calls.

## Audio filters

- Open **Settings → AUDIO FILTERS**, tap the optional **AUDIO FILTERS** key or press **A** on a desktop. Both filters start off. Check either filter to enable its slider. You can use both together.
- For booming voices or low rumble, enable **High-pass filter**. Start at **150 Hz** and raise the cutoff to reduce more bass. If voices sound thin, lower it. The range is 50 to 500 Hz in 25 Hz steps.
- For hiss or harsh voices, enable **Low-pass filter**. Start at **2,500 Hz** and lower the cutoff to soften high frequencies. If speech sounds muffled, raise it. The range is 500 to 4,000 Hz in 100 Hz steps.
- Adjust the filters during Live Feed, queue, History or Search playback. Both spectrum views show the filtered sound. Raise the high-pass cutoff to reduce bars on the left or lower the low-pass cutoff to reduce bars on the right. Volume changes leave the bars unchanged. Filters leave recordings, downloads, signal matching, alerts and key beeps unchanged.
- Use **Delay Between Recordings** to separate calls during automatic playback. The default is **500 ms** (half a second). Choose 0 to 1,000 ms in 50 ms steps. Set it to **0 ms** for the shortest possible gap.
- The gap starts when a recording ends. Time spent waiting for the next call or loading its audio counts toward the gap. Slow downloads, duplicate checks and transcript waits can take longer. Alert tones follow the gap. Manual play, skip, replay and resume add no delay.
- ScannerPro automatically prepares one recording ahead during continuous playback, including History and Search Autoplay. It only preloads calls with a known length of 30 seconds or less. Changing what plays next can use data for a copy you never hear. If preparation fails, ScannerPro tries again when the call is due.
- To compare the sound with and without filters, add **AUDIO FILTERS** in **Settings → EDIT KEYS**. Hold the key until **Audio filters off** appears. Hold it again to see **Audio filters restored** and hear the same filters at the same cutoffs. If there is nothing to switch off or restore, the screen shows **No audio filters enabled**.
- While the filters are off, both boxes are unchecked. Checking a filter replaces the remembered selection. Holding **AUDIO FILTERS** leaves the delay alone. **RESET TO DEFAULTS** turns both filters off, restores the starting cutoffs, clears the remembered selection and resets the delay to 500 ms.
- ScannerPro remembers the delay, filter choices and cutoffs across reloads and includes them in backups, even when you used the key to turn the filters off.
- Tap **✕**, use Back or press **Esc** on a desktop to close Audio Filters. If you opened it from Settings, you return there. Desktop shortcuts stay active in Audio Filters, including Left and Right for playback and Up and Down for speed. Click the panel heading to leave a slider.

## Settings

- **Volume** adjusts the sound from 0 (mute) to 15 (full volume).
- **Start with LIVE FEED on** begins collecting new calls after the recorder first connects on launch. It defaults to off. If your browser requires a tap for audio, eligible calls queue until you tap. The usual queue limits apply.
- **Startup History** defaults to Off. Choose the last 5, 10, 15, 30, 45 or 60 minutes to load up to 100 recent calls from enabled talkgroups on the next launch. They do not play automatically. Double-tap a row to listen.
- **PLAYBACK SPEED** and **SPD + / SPD −** adjust playback from 0.6× to 2.0× in 0.2× steps without changing pitch. The display shows speeds other than 1.0×. Older settings round to the nearest step.
- **Key colors** below **Key Layouts** defaults to **Unlit**. Tap the color name to choose one color for the keypad or **Mixed** for individual colors. Use **EDIT KEYS** to set those colors. Turn on Dim key colors to reduce brightness across all layouts and Edit Keys previews. Unlit keys and indicator lights stay unchanged. In Edit Keys, preview the same setting below Additional Keys. SAVE applies it to all layouts. CANCEL or Back discards the preview.
- Open **Settings → DISPLAY OPTIONS** or tap the optional **DISPLAY** key. Close to return to Settings or, when opened with the key, to the scanner.
- Tap **RF MONITOR** at the top of Display Options, hold **DISPLAY** or press **R** on desktop. Choose a receiver that supplies spectrum data. The graph shows signal level in dBFS at each frequency in MHz. Read the scale on the left. The waterfall puts the newest readings at the top. The legend identifies control channels and active calls.
- Tap **FREEZE** to inspect a signal and **RESUME** to continue. On desktop, **EXPAND** gives the spectrum more height while keeping the waterfall visible. **RESTORE** returns to the original split. Closing RF Monitor stops spectrum updates. Listening continues throughout.
- **Main display items** lists 23 controls in screen order, all checked by default. Uncheck an item to hide it. Hiding a name also hides its flag. Hiding TGID gives descriptions and transcripts more room. Group and Tag, REC Timestamp and Site can each appear alone.
- **Queue** and **Search** control the Q and S counters. Hiding S leaves room for System Type. **Lower Labels** controls the status labels along the bottom, including PAUSED and EMERGENCY. **LIVE OFF**, **NO LINK** and **REC IDLE** still appear when applicable.
- Check **Disable blinking Q & S** to keep the main display’s queue and Search counters steady during playback. The queue counter inside Search is unchanged. The option starts unchecked.
- Enable **Audio spectrum** to replace the top meter with 16 bars and floating peaks. Low frequencies are on the left. Tap the spectrum for Recording Quality. The compact spectrum remains visible even if Signal & Quality is unchecked.
- With Audio spectrum enabled, check **Background view** to move the bars behind the text below the talkgroup name. The top meter returns if **Signal & Quality** is checked. Both spectrum options start off.
- Signal Names take priority over the Sleep Countdown, then the second description or transcript line. Hiding either item frees that space. The transcript setting works even if Talkgroup Description is hidden.
- Check **Hide keys** to give History more room until you reload. On phones, History stays below the display in portrait and moves to its right in landscape. On desktop, choose **Left of History** or **Above History** under **Main display**.
- Check **Remove key LEDs** to hide the red, green and yellow lights above the keys. Key actions and the lights in Select Talkgroups stay the same. This option starts unchecked.
- To generate transcripts, the recorder owner must install, configure and enable the **Transcribe plugin** in Trunk Recorder Pro for the talkgroups you want to follow. ScannerPro only displays transcripts supplied by TRP.
- Enable **Show transcripts on display** to replace the description with text supplied by TRP. Long transcripts advance in pages during playback. Fuller pages get more reading time. Without a transcript, the description appears only if Talkgroup Description is checked.
- Enable **Wait for transcripts before playback** to delay live and queued calls on talkgroups where ScannerPro has seen a transcript in the past week. Set **Maximum transcript wait** from 10 to 60 seconds (default 30). Both transcript options start off.
- **Minimum recording length** (default 1 second) skips the wait for shorter calls without skipping playback. Choose 0.1–0.9 seconds, 1–60 whole seconds or Off. A call exactly at the minimum still qualifies for waiting.
- Each call gets its own wait when it reaches the front of the queue and is ready to play. Calls stay in order. Playback starts immediately if the transcript is ready, otherwise when it arrives or the timer expires. Tap **SKIP NEXT** during the countdown to play immediately. History and Search play without waiting.
- After three confirmed misses on the same system and talkgroup, automatic checks and waits stop. A fresh transcript restarts them. Failed lookups and calls below the minimum do not count.
- With playback waiting off, even if transcripts are hidden, ScannerPro monitors up to three new calls per learned talkgroup. If no transcript arrives within 60 seconds, it checks each recording once without delaying playback. Learned status stays on this device and expires after a week without an update.
- **Backlight timeout** keeps the display lit for 0, 1, 3, 5 or 10 seconds after a call, or choose Always on. The default is 3 seconds. Backlight off overrides it.
- **Backlight off** disables automatic lighting during calls. A single tap on the clock still lights the display for seven seconds. Hold **DAY/NIGHT** or, without that key, **HOLD SYS** to toggle the setting. History follows the dimmed custom color. Search uses the standard unlit color.
- **Disable custom backlights** is unchecked by default. Check it to use the normal day or Night mode backlight for every call. Uncheck it to restore your saved colors and flicker preference. Settings backups include this choice.
- **Night mode** gives the display a red-amber glow. Tap **DAY/NIGHT** or, without that key, hold **HOLD TG**.
- **Key Beeps off**: unticked at first, so keys beep; tick it to silence them.
- **Keep the screen on** (needs the app opened over https://).  It isn't available when the recorder serves the app over plain http://.
- **Alert Tones off**: unticked at first. Tick it to silence every alert tone without losing which talkgroups and units have one.
- **Fullscreen** hides the browser bars on supported phones. The installed app already opens full screen. On a computer, use the **FULLSCREEN** button. The double-tap gesture controls the scanner layout independently.
- **SEARCH**, **SELECT TALKGROUPS** and **SIGNALS** appear in Settings only when their corresponding keys are hidden or missing from the active keypad.
- **UNIT NAMES/FLAGS** lists saved radios by system and ID. Drag the handles to reorder them. The order saves immediately and is included in backups. **ADD** names or flags a unit by its ID, even one that isn't on the display.
- **SIGNALS** sets signal colors, flicker and diagnostics. See Signals and backlights above.
- **Skip Silent Recordings** starts on. Automatic playback skips completely silent audio. Regular searches hide calls already confirmed silent on this device. Recordings the app hasn’t checked yet can still appear. Quiet speech still plays.
- Tap **SEARCH** beside **Skip Silent Recordings** to see up to 100 recent detections with **Confirmed silent only** selected. Tap a result to play it manually. Autoplay is disabled for these results while skipping is on. **Call Details** labels them **Digital Silence**. Detection continues when skipping is off.
- Open **Settings → ENCRYPTED CALLS** to choose what plays automatically. **DEC** means TRP reported decryption. **MIX** means TRP flagged encryption and saved some audio without reporting decryption. **ENC** marks encrypted calls without playable audio. ScannerPro plays the audio TRP provides.
- **Play Decrypted Recordings** and **Play Available Clear Audio** start on. Turn either off to skip that type in Live Feed and the queue. Turn on **Show Skipped Encrypted Calls** or **Show Encrypted Calls Without Audio** to include those entries in History when TRP reports them. Both start off. The default limit is 25 skipped entries. **Unlimited** still respects the overall History limit.
- Use **Show Encrypted Talkgroups** for the Select TG list and **Show Encryption Indicators** for badges. Both start on. You can also add the **Encryption** column to History or Search. Backups include these settings, your columns and saved searches.
- Enable **Settings → Skip Duplicate Recordings** if you hear one dispatch on several talkgroups or the same talkgroup from multiple sites. It starts off. Live Feed waits **3 seconds** from the first eligible copy’s arrival. Time already spent in the queue counts.
- ScannerPro compares overlapping calls on the same system. Patched calls stay separate. When both sites report a transmission ID for the same talkgroup, the IDs must match and at least 95% of the longer recording must overlap. This works even without a radio ID. For the following timing checks, both calls need the same first radio ID. Timing matches are estimates.
- **Different talkgroups** can match if they start within 1.5 seconds of each other and their lengths differ by at most 1 second.
- **Same talkgroup, different sites** — If either transmission ID is missing, ScannerPro needs distinct sites and precise start times within 250 milliseconds of each other. Lengths can differ by up to 1 second. For a larger difference, at least 95% of the shorter recording must overlap the longer one.
- For each talkgroup, ScannerPro favors the site with the most clean audio, then the fewest bad and lost frames, then the highest signal-to-noise ratio. It compares only measurements available for all remaining copies. If still tied, the longer recording wins, then the first received.
- To favor a talkgroup, hold it in **SELECT TG**, check **Prefer when duplicate recordings are detected** and tap **SAVE**. This option appears only while skipping is enabled. Turning skipping off keeps preferences. Backups include both settings.
- After site selection, the longest preferred talkgroup recording wins. If none are preferred, the longest wins. Ties go to the first received. Holds, avoids and scan lists still apply. If the selected copy is silent and silence skipping is on, or the audio is unavailable, ScannerPro tries another eligible copy. Late copies cannot replace audio already playing.
- In History and Search, a green **⧉** marks the copy chosen for playback. A gray **⧉** marks a skipped copy. These marks reflect matches ScannerPro detected this session. Hold a skipped History row for Call Details to see which site played. You can replay individual copies. Only the played copy triggers alerts and counts toward listening statistics.
- Tap **SEARCH** beside the setting to review the last 100 skipped copies from both types of match. Uncheck **Skipped duplicates only** to return to regular results. **APP PERFORMANCE → Skipped duplicates** shows the session total. Restarting clears the review list and starts a new count.
- For calls missed while the app was closed, tap **SCAN LAST 24 HOURS**. Set Search filters first to narrow the scan. **QUICK SCAN** checks unusually small files and can miss WAV files or unknown sizes. **FULL SCAN** downloads every matching recording and can use hundreds of MB or more. Use Wi-Fi and keep ScannerPro open.
- The scan shows progress and data downloaded. **CANCEL** keeps matches found so far. Tap **RECENT** for recent detections or **LAST SCAN** to reopen the latest scan in this session without downloading audio again. Only recording information is kept.
- Open **HISTORY COLUMNS** and drag the handles beside checked fields. Choose up to five fields on a phone or all 25 on a computer. **DEFAULTS** restores the original columns.
- **EDIT KEYS** opens the keypad editor. You can also hold **KEY COLORS**. Switch saved layouts with **Key Layouts**.
- **Maximum queue age** skips waiting calls older than 1, 3, 5 or 10 minutes, including while paused.
- **Maximum queue size** keeps the newest 250, 500, 1,000, 2,500 or 5,000 waiting calls. When full, the oldest waiting call drops out first. Lowering the limit asks for confirmation if calls would be dropped immediately.
- Both limits default to **Unlimited**, apply only to waiting Live Feed calls and are included in settings backups.
- **Settings → APP PERFORMANCE** graphs the last hour at 30-second intervals. Select the current session or up to five earlier sessions. Memory readings depend on the browser.
- **Preloads used** counts recordings that used a prepared or already downloading copy. **Preloads discarded** counts canceled or oversized copies. **Preloads failed** counts unsuccessful attempts to prepare audio. A failed preload can still play on retry.
- **EXPORT DIAGNOSTICS** saves session measurements without audio, transcripts or recording names. A missing exit record alone cannot confirm a crash.
- **Sleep timer** accepts 1 to 1,440 minutes. Tap **START** to see **HH:MM:SS** remaining (90 minutes starts at 01:30:00). Tap **RESTART** to start over or **CANCEL** to stop the timer. Reloading cancels it.
- At zero, playback and Live Feed stop, the queue clears and the scanner disconnects. If the browser prevents closing, a dark page appears. A suspended browser finishes shutdown when it wakes.
- Enter a web address under **BLOTTER URL**. The app adds https:// if omitted. Clear the field to turn off the link. If a hold on iPhone or iPad shows **OPEN BLOTTER**, tap it within five seconds.
- **Swap Codes and Blotter shortcuts** exchanges the long-press labels and actions on **LIVE FEED** (Codes) and **ROTATE** (Blotter). Adding the dedicated **CODES** key disables both holds. The checkbox then swaps tap and hold on that key.
- **USER'S GUIDE** opens this guide. Tap a section in the contents or type in **Find in guide** to jump to highlighted text. Use the left and right arrows for previous and next matches, or press Shift+Enter and Enter. Navigation wraps at either end.
- Open **BACKUP/RESTORE** in Settings to save, share or load settings. Backups include audio filters, display options and startup settings. They exclude active avoids and timers.
- **BACKUP SETTINGS** saves preferences, colors, layouts, columns, names, scan lists, saved searches, bookmarks and custom ordering. It includes display choices but excludes learned transcription status, audio, listening stats, silent detections and the codes file. Keep the JSON private because it includes call details and any Blotter URL.
- **SHARE SETTINGS** sends the same backup as a .txt file. If your browser cannot share files, download it and attach it manually. **RESTORE SETTINGS** accepts both .txt and .json backups.
- **RESTORE SETTINGS** accepts backups up to 20 MB. Check the bookmark count before confirming. The app replaces settings and merges bookmarks by recording path, keeping existing copies. Older backups leave bookmarks untouched. Connect to the same recorder so paths match.
- **LOAD FROM SERVER** imports a full backup on demand. Rename a **BACKUP SETTINGS** file to **scannerpro-backup.json** or a **SHARE SETTINGS** file to **scannerpro-backup.txt**. Place it beside **index.html** in ScannerPro’s folder on the recorder. ScannerPro tries scannerpro-backup.txt only if scannerpro-backup.json is missing. Anyone with access to that file can read the entire backup, including bookmarks and any Blotter URL.
- On each receiving device, tap **LOAD FROM SERVER**, review the summary and confirm to replace settings, merge bookmarks and restart. Changes do not sync automatically. **Keep a separate copy** of your settings file and radio-codes.txt outside the interface folder. Updates may replace the folder. Copy the files back if needed.
- Use **CLEAR BOOKMARKS** above RESET APP to remove all bookmarks from this device after confirmation. Recordings and other settings stay intact.
- **RESET APP** clears this device’s settings, saved searches, names, lists, bookmarks and listening stats. Back up first. Confirm **RESET** to restart with defaults. Recordings on the server stay intact.
- **REPORT AN ISSUE** opens ScannerPro’s GitHub Issues page.
- The information at the bottom shows the app and recorder versions, connection and access level.

## Codes screen

Tap **CODES** or hold **BLOTTER** if the shortcuts are swapped. Without the dedicated key, hold **LIVE FEED** for Codes, or hold **ROTATE** if the shortcuts are swapped. Tap ✕ or Back to close. Add your own **radio-codes.txt** beside index.html in ScannerPro’s folder on the recorder. If the file is missing, the screen shows setup instructions.

With two or more named sections, tap **REORDER**, drag the handles and tap **DONE**. Shortcuts and their text move together. Introductory text stays first and the file stays unchanged. Check **Show one section at a time** to switch sections. Otherwise, tap a shortcut to jump, hold to hide or hold a red shortcut to restore it. On desktop, **OPEN IN NEW TAB** opens just the formatted Codes in a separate tab.

One item per line, with a **Tab** between the two columns:

- **# Title** starts a section. With two or more, links to each sit at the top.
- **Code** Tab **Text** is a row in two columns (10-4 Tab Acknowledged).
- A line that starts with a Tab adds a smaller line under the row above.
- **!Label** Tab **Text** is a column header.
- Any other line is a note. Blank lines are skipped.

The file is read fresh each time the screen opens, isn't kept on the phone, and is shown only as plain text. Updating the app (from the store, or by copying a new folder over the old one) may remove it, so keep a copy.

## Tips

- Android Back closes the current filter or screen. Android may briefly show system bars. The installed app makes room for the keys while the bars are visible.
- Back on the main screen exits and stops playback, even with Live Feed on. Use Home or switch apps to keep listening.
- When you return, ScannerPro checks the connection. If you see “Waiting for the recorder”, leave the queue in place. Playback retries automatically. With the call store enabled, ScannerPro can also recover missed calls after a longer outage.
- The media card shows the talkgroup as title, current radio as artist and system as album. The talkgroup tag substitutes for an unnamed radio.
- Lock-screen and headset next/previous buttons work as SKIP NEXT and REPLAY LAST, while the app is playing or LIVE FEED is on.
- Lock-screen and headset play/pause follow **PAUSE**. Disconnecting headphones or Bluetooth, or starting other audio, can pause playback.
- With the screen off or another app in front, ScannerPro keeps playing new calls as they come in while LIVE FEED is on.
- If Android stops playback, try **Settings → Apps → your browser → Battery → Unrestricted**. This can use more battery.
- Use **Install app** or **Add to Home screen** in the browser menu. On iPhone use Safari’s Share menu.
- Your talkgroup choices, volume, playback speed, key colors and settings are saved on this phone only.

## Desktop keyboard shortcuts

Desktop shortcuts work with a mouse in windows at least 1000 pixels wide. Text fields and focused controls keep their usual keys. Use A, C, D, S and T to switch directly between panels. Press the same key again to close its panel.

| Key | Action |
| --- | --- |
| Enter / Return | Toggle Live Feed. In Search, keep results playing. Turning Live Feed off clears the queue. |
| P or Space | Pause or resume playback. |
| ← | Restart the History call. Press again within 1.5 seconds to go back one call. In Search, play the previous result. |
| → | Skip to the next call. |
| ↑ | Increase playback speed by 0.2×. |
| ↓ | Decrease playback speed by 0.2×. |
| A | Open or close Audio Filters. |
| C | Open or close Codes. |
| D | Open or close Display Options. |
| F | Show or hide filters in Search. Elsewhere, enter or leave full-screen display mode. |
| H | Return to History without interrupting playback. |
| K | Hide the keys and place the display above full-width History. Press again to restore the keys. |
| L | Cycle through scan lists, including No list. |
| M | Mark or unmark the displayed recording. |
| N | Switch between day and night modes. |
| R | Open RF Monitor. |
| S | Open or close Search. |
| T | Open or close Select Talkgroups. |
| X | Avoid the displayed talkgroup or clear its avoid. |
| Esc | Go back one level. From AVOID Talkgroup, return to Call Details if you opened it there. |

Clicking LIVE FEED while Search is open and playing results ends Search playback and returns to the queue or live audio. With idle Search or another panel open, the first click returns to History without changing playback, pause or the queue.

Hiding keys in Display Options starts with the display on the left. Pressing K to hide keys starts with the display above History. Drag the divider, use its arrow keys or double-click to reset. Backups include both divider sizes.

- The desktop browser tab shows the current talkgroup followed by **TRP ScannerPro**, even in a narrow window. It uses your custom name when available. Pausing or waiting between calls restores **TRP ScannerPro**.
- Click the matching on-screen key again to close Search, Select Talkgroups, Signals, Codes, Settings, Audio Filters, Display Options, Unit Names/Flags or the guide. The gear also toggles Settings.
- Desktop History and Search still lines have separate saved layouts with up to 25 fields each. Drag the divider to make room for long names.
- A narrower window goes back to the phone layout. Phones and tablets always keep it. Tapping ROTATE does nothing on a computer.

## iPhone and iPad

- **Install:** Safari → **Share** → **Add to Home Screen**.
- On iPhone, double-tap the clock to expand the display within the available browser space. Use **Rotation Lock** in Control Center for device rotation. Browser fullscreen, rotation lock from the app and long-press vibration are unavailable.
- iOS pauses web apps when the screen locks or you switch apps, so calls stop until you come back. **Keep the screen on** helps (needs https://).
- On iOS 17 and later, calls play with the ring/silent switch on silent.
