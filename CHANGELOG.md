# Changelog

## [1.7.5]

- Open **RF MONITOR** from Display Options, hold the **DISPLAY** key or press **R** on desktop. Choose a receiver to see its live spectrum and waterfall, read dBFS levels and freeze the view. On desktop, **EXPAND** gives the spectrum more room. **K** hides the keys and places the display above full-width History.
- **Settings → ENCRYPTED CALLS** lets you choose whether to play decrypted recordings and available clear audio. You can show skipped calls and calls without audio in History, limit those entries and control talkgroup visibility and badges. Use the Search buttons in these settings for an Encryption filter. Backups include your choices, saved filters and columns.
- Tap the connection light for live **Recorder Status**. See recording uptime, calls saved this run, active and recording counts by system, site decode rates and receiver health. **REFRESH** rechecks archive details and warnings.
- Open **SITE ACTIVITY** in TG Stats, Call Details or the talkgroup editor to compare calls and airtime by site over an hour, a day or a week. **UNITS** in Call Details shows GPS coordinates when TRP supplies them. Available receiver and radio data depend on your TRP setup.
- **Skip Duplicate Recordings** uses transmission IDs when available to match recordings from multiple sites. In History and Search, green **⧉** marks the copy chosen for playback and gray **⧉** marks skipped copies.
- Fixed a subscription conflict so live transcripts, patch updates and RF Monitor can work together.

## [1.7.4]

- Choose **Settings → AUDIO FILTERS → Delay Between Recordings** to set a minimum gap of 0 to 1,000 ms in 50 ms steps. The default is 500 ms. Loading time counts toward the gap. Backups include your setting.
- ScannerPro automatically prepares one recording ahead during continuous playback for calls up to 30 seconds long. **APP PERFORMANCE** shows how many preloads were used, discarded or failed.
- **CATCH UP** skips the gap and uses at least 1.4× speed. Adjust the speed slider, use **SPD + / SPD −** or press **↑ / ↓** on desktop to leave Catch Up, save the new speed and restore the gap without losing your place.
- Both spectrum views reflect the high-pass and low-pass filters. Volume changes leave the spectrum unchanged.
- Desktop browser tabs show the current talkgroup, including custom names, and return to **TRP ScannerPro** when paused or between calls.

## [1.7.3]

- **Settings → Skip Duplicate Recordings** now covers the same talkgroup recorded at different sites on one system. Calls need the same first radio ID and start times within 250 milliseconds. If lengths differ by more than a second, at least 95% of the shorter recording must overlap the longer one.
- ScannerPro compares clean audio duration, bad and lost frames and signal-to-noise ratio when available to choose a site. The three-second wait and preferred talkgroup settings stay the same.
- Hold a **⧉** History row to see which site played for a same-talkgroup match. **SEARCH** beside the setting includes both multisite and multi-talkgroup duplicates for individual replay.

## [1.7.2]

- Open **Settings → AUDIO FILTERS** to reduce bass with a high-pass filter or soften treble with a low-pass filter. Both start off and adjust as you listen. Recordings and signal matching stay unchanged.
- Add the optional **AUDIO FILTERS** key to open the controls directly. Hold it to turn off the active filters. Hold again to restore the same filters and cutoffs. Backups include the filter settings and remembered selection.
- On desktop, **A** now opens or closes Audio Filters, **D** opens or closes Display Options and **X** replaces **A** for AVOID. **Esc** closes the current panel. Desktop shortcuts stay active in Audio Filters and Select Talkgroups, including all four playback and speed arrows. Focused inputs keep their usual keys. Space pauses or resumes without repeating the last keypad click.

## [1.7.1]

- The saved keypad now appears without a flash of the 12-key layout. Startup labels show where the talkgroup description, IDs, unit name, recording time and site will appear.
- In **Settings → DISPLAY OPTIONS**, check **Disable blinking Q & S** to keep both main counters steady or **Remove key LEDs** to hide the lights above the keys. Both options start unchecked and are included in backups.
- Hold a group in **SELECT TG** to edit alert tones, flags and backlights for all its talkgroups, just as you can with a tag. A tap still turns the group on or off.
- Unit names are larger. UID and TGID now use the same text size.
- Display Options now uses the labels **Backlight off**, **Audio spectrum** and **Disable custom backlights**.

## [1.7.0]

- Choose among 23 **Main display items** in **Settings → DISPLAY OPTIONS** or add the **DISPLAY OPTIONS** key. All items start checked. LIVE OFF, NO LINK and REC IDLE remain visible when applicable.
- Turn on **Audio Spectrum** for 16 animated frequency bars with peak markers. Tap the meter for Recording Quality. **Background view** puts the bars behind the text and restores the top meter if enabled.
- In **SELECT TG**, hide Groups or Tags independently. Both sections hide when you focus the filter. Use **SEARCH ENABLED CALLS** to search your listening selection.
- Search has more space between controls. AUTOPLAY and Refresh are beside the title. **SAVED SEARCHES** sits beside COLUMNS.
- Empty bottom keypad rows now disappear after rearranging keys, down to 12 positions. In portrait, History expands into empty top rows without moving the remaining keys.
- ScannerPro stops checking a talkgroup after three confirmed missing transcripts, even with playback waiting off. A new transcript restarts checks. Call Details shows **REFRESH** after one minute of automatic checks.
- Backups include display and talkgroup visibility preferences. Learned transcription status stays on the device.

## [1.6.8]

- Choose **AVOID Talkgroup** in Call Details for 5, 10 or 30 minutes, 1 hour or until the app closes. It targets the selected recording even when another call is playing. Cancel or press Esc to return to that recording’s details.
- Call Details puts Search, Mark, Download, Share (when supported) and Close beside the avoid controls under the timestamp.
- Removed a faint 4,000 Hz tone some listeners heard between calls while Live Feed was on. The 30-second loop still supports lock-screen controls.
- Look up desktop shortcuts, Call Details actions and additional keypad controls in the User’s Guide tables. The README links to the full screenshot gallery.

## [1.6.7]

- **Unknown talkgroups** have their own section in SELECT TG and a label on the display. They are included by default. Tap the optional **UNKNOWN** key to toggle live and queued playback or hold it to search the archive. Saved scan lists still require manual updates.
- **Patched talkgroups** show current members when TRP reports them. Temporary buttons reset when memberships change or patches expire. Turning off **Patched Talkgroups Included** disables these buttons and turns their lights red. Older recorders use a 30-minute inactivity limit.
- Fold sections in **SELECT TG** independently by system. Filtering reveals matching talkgroups. Backups include folded sections and playback preferences.
- **Search** can find unknown talkgroups and exclude patched calls even without a talkgroup selection. **Exclude patched calls** starts unchecked. Existing saved searches keep their previous choices. Active filters turn green.
- Search now waits for the recorder when opened during startup and retries an interrupted initial search after reconnection.

## [1.6.6]

- **Skip duplicate recordings** is off by default. Enable it in Settings to play one copy of a likely multi-talkgroup dispatch in Live Feed and the queue. The three-second comparison starts when the first eligible copy arrives. Matching uses timing and radio IDs, so occasional false matches are possible.
- Hold a talkgroup in **SELECT TG** to mark it preferred while skipping is enabled. ScannerPro chooses the longest preferred copy, otherwise the longest eligible copy. Ties go to the first received. If playback fails or the recording is silent, ScannerPro tries another eligible copy. Backups include both settings.
- **⧉** identifies skipped copies in History and Call Details. Tap **SEARCH** beside the setting to review up to 100 skipped copies this session. App Performance shows the total. History replay and regular Search still let you play individual recordings.
- **Desktop LIVE FEED** returns to History without interrupting playback or clearing the queue. If Search is open and playing results, the key ends Search playback and plays queued calls before live audio. Enter and phone controls are unchanged.
- Fixed the expanded display rotating sideways in narrow desktop windows.

## [1.6.5]

- **Desktop shortcuts** control playback, panels, scan lists, bookmarks and display options. See the [keyboard reference](https://github.com/MoonFire711/TRP-ScannerPro#desktop-keyboard-shortcuts). Enter keeps Search open. Clicking LIVE FEED in Search returns to queued and live calls.
- **Hide keys** in Display Options gives History more room until reload. On desktop, press K to hide or show keys and R to move the display above or beside History. Resize either layout with the divider.
- **Codes** reorders shortcuts and their text together. Introductory text stays first. Desktop users can open formatted Codes in a separate tab without starting another scanner.
- Hold **SIGNALS** to search for any signal. During Search playback, **REPLAY LAST** plays the previous result. Long queue and Search times now show days, hours, minutes and seconds.
- History and Search offer an optional **Call number** column and show IDs for missing talkgroup and unit names. Downloads and shares keep recorder filenames prefixed by the system short name. Duplicate names get a suffix.
- **AVOIDED TALKGROUPS** updates while open. Tap a duplicate to clear the avoid or hold to edit. Cycling scan lists now includes **No list** to restore your earlier selection.
- Transcript waits stop after three full waits with successful checks but no transcript for a talkgroup. A new transcript reactivates waiting.
- Reduced temporary audio memory use at nonstandard speeds for recordings longer than 30 seconds. **App Performance** includes more playback diagnostics.

## [1.6.4]

- **Settings → APP PERFORMANCE** graphs the last hour of activity and lets you review up to five previous sessions. Inspect page elements, playback buffers, queue size and browser memory readings where available. **EXPORT DIAGNOSTICS** saves a JSON report without audio or call details.
- **Maximum queue size** limits waiting Live Feed calls to 250, 500, 1,000, 2,500 or 5,000. The oldest waiting calls drop out first. Unlimited remains the default. Backups include the limit.
- ScannerPro frees hidden lists and finished Search results and combines listening statistics by talkgroup and minute. Closing Search preserves active playback. Unanswered recording queries time out after 30 seconds per request.
- **LAST SCAN** reopens the latest 24-hour silence scan during the same session, even after resetting filters or switching to **RECENT**.
- **Arrange keys** temporarily shows the Mixed keypad unlit. Choose a color to preview the saved mix. Your keypad colors return when you leave the editor.

## [1.6.3]

- Tap the light beside Settings to see **Recorder Status**, including the connection, last recording, recent lost calls and warnings where available.
- **Recording Quality** shows lost voice frames separately from bad frames, including affected intervals and estimated missing audio when supported. Add **Lost Frames** to History or Search. Call Details uses the updated TRP decoder names.
- Saved signal matches take priority. For older recordings, ScannerPro checks saved tone patterns using TRP’s comparison precision.
- **Start with LIVE FEED on** waits for a recorder connection. If the browser blocks audio, incoming calls queue in order until you tap.
- In **Display Options**, enable **Reverse history flow** to show new calls at the bottom. Transcript waits now start when each call is ready to play. **Minimum recording length** skips the wait for shorter calls without skipping their audio.
- **Edit Keys** shows your keypad colors in both sections while arranging keys. Select a color to preview and edit your saved mix, then return to Arrange keys without losing edits. Preview **Dim key colors** in Edit Keys or switch it on in Settings. It dims every layout while preserving indicator lights.

## [1.6.2]

- **Find in guide** highlights matches as you type. Use the arrows to move between matches while the keyboard stays open. The guide also explains the TRP Transcribe plugin requirement.
- **CATCH UP** plays the queue at 1.4× or your preferred speed, whichever is faster. It restores your speed when catch-up ends. **LIVE OFF** no longer opens an empty queue.
- Settings hides **SEARCH**, **SELECT TALKGROUPS** and **SIGNALS** when their keys are active. Removing a key brings its shortcut back.
- The startup display shows the version until the first recording plays. Settings still shows the version and drops the session avoid count and routine archive status.
- Search warns when only recent calls are available because the recording archive is unavailable. The shortcut in Select Talkgroups now reads **SEARCH CALLS FOR ENABLED**.

## [1.6.1]

- **Transcripts** from TRP appear in Call Details and optional History and Search columns. Enable **Show transcripts on display** in **Settings → DISPLAY OPTIONS** to read them during playback. Fuller pages get more reading time.
- **Wait for transcripts before playback** gives recognized talkgroups 10–60 seconds from arrival. Live and queued calls stay in order. Tap **SKIP NEXT** to play the waiting call immediately. History and Search play without waiting.
- **Startup History** loads up to 100 recent calls from enabled talkgroups without playing them. **Start with LIVE FEED on** collects new calls at launch. Both default to off.
- **DISPLAY OPTIONS** groups screen settings and lets you hide the clock, frequency, TGID, UID or volume. Hiding TGID makes room for text. Find the app version at the bottom of Settings.
- **LIVE OFF** replaces Q when collection is off. PAUSE still works during History or Search playback. New calls queue only while Live Feed is on.
- Hold **AVOID** to avoid a talkgroup for 5, 10 or 30 minutes or 1 hour, or clear all avoids. Check remaining time in Select Talkgroups, Call Details and AVOID Options. All avoids end when the app closes.
- **Settings → BACKUP/RESTORE** groups local backups, sharing and restore. Share a .txt backup or download JSON. Load a full backup from the recorder using `scannerpro-backup.json` or, if absent, `scannerpro-backup.txt`. Keep a separate copy before updates.
- ScannerPro releases old History rows and completed audio sources sooner during extended listening.

## [1.6.0]

- Hold a result to open **Search result options**. **MARK** and **UNMARK** save immediately and leave the dialog open. Closing it keeps the change.
- **Saved searches** show names only. Hold a name to rename it in place with **SAVE** or **CANCEL**. **UPDATE** replaces the saved filters with your current filters after confirmation.
- **Mixed key colors** let you color individual keys. In Arrange keys, additional keys stay unlit while dragging and when first added. Moving an active key preserves its color. The **Key colors** menu shows color previews, with Unlit first. Long-press labels have more consistent spacing.
- **Signals** and Search share a custom order for each system. Drag signals to rearrange them or use **RESET ORDER** to restore TRP’s order. Backups include the order. Matching and backlight priority stay unchanged.
- **Drag handles** reorder saved searches, scan lists, Unit Names/Flags, systems, custom layouts, Codes shortcuts and History and Search columns. Backups include these choices.
- **SLEEP** offers eight presets from 5 minutes to 2 hours. Tap another preset to restart the countdown. The popup stays open.
- The **AVOID** light stays green while any talkgroup is avoided and returns to red when none remain. **AVOID** strikes through talkgroups on the display, in History and in Select Talkgroups. Search still plays avoided calls. Use **CLEAR AVOID** in Call Details or the talkgroup editor. Group and tag headings are larger and shaded.
- **Skip Silent Recordings** also hides confirmed silent calls from ordinary searches when enabled. The dedicated silent search still finds them.
- **Call Details** shows recording identifiers, end reason, clock warnings and vocoder information when available. Expand Recording Copies to compare reception across sites.
- **Signals** can match a single beep lasting at least 0.85 seconds to a long-tone rule when the frequency and talkgroup match. Recorder-supplied matches are preserved.
- **Playback and reconnection.** Lock-screen Pause works during live and queued calls. When idle, ScannerPro releases the media controls even with the app open. On return, it checks the recorder connection, retries interrupted playback and can recover missed calls from the call store.
- The display and History highlight stay steady while ScannerPro checks the next call for silence.
- The installed Android app requests portrait orientation on startup. Browser tabs retain their rotation settings.

## [1.5.7]

- **Search by signal.** Hold a signal name in Settings → SIGNALS for a fresh search on that system. In Search → FILTER → Groups/Tags/Signals, choose one or more signals by system and combine them with other filters. Older recordings can match through saved tone patterns.
- **Choose signal colors** from a dropdown with swatches. Tapping the name no longer edits the color.
- **Search the last 30 days** with a new Time range preset. RESET is now on the left and SAVE SEARCH on the right.
- **Replay History** even when a talkgroup is off in SELECT TG. The live feed and queue still honor your selection.
- **Restore bookmarks** for custom recorder filenames, including files in the recordings root and names containing a # character.
- **Android navigation.** Back closes an open filter before leaving Search. The installed app makes room for the bottom keys while Android shows its system bars.

## [1.5.6]

- **Skip silent recordings.** On by default for Live Feed, the queue and Search autoplay. You can still play any recording manually.
- **Find silent calls.** Tap SEARCH next to Skip Silent Recordings in Settings to review recent detections or scan the last 24 hours. Quick Scan checks unusually small files. Full Scan may download substantial audio. Both show progress and let you cancel.
- **Filter by voice mode** in Search → FILTER → System / Site. Add the optional Voice mode column to History and Search. Call Details shows P25 phase, slots, access codes, analog tones and over-the-air talkgroup IDs when available. Longer TGIDs now get more space.
- **Inspect a result without playing it.** Hold a Search row and choose CALL DETAILS. Signal diagnostics now compare detected frequencies, durations and tolerances with configured signals and let you copy the report.
- **Keep Search playing.** When Live Feed is off, tap LIVE FEED once to collect new calls during Search. Tap again to move to the queue or live calls.

## [1.5.5]

- **Include or exclude talkgroups across systems.** Hold a Search result to search for that talkgroup or exclude it. Exclusions also block patches containing the excluded talkgroup. Play responds on the first tap after closing the dialog.
- **Search what you listen to.** Tap SEARCH ENABLED in Select Talkgroups or USE ENABLED under Search → Talkgroups → Include. Both copy the current selection once, keep other filters and leave Scan Lists unchanged.
- **More room for results.** System / Site and Groups / Tags share a row. Select multiple sites across systems. Search uses configured systems when available, so removed systems no longer linger in the filters.
- **Review selections faster.** Find talkgroups by system, name, ID or description. On phones, typing expands the picker. Use Show selected only, SELECT ALL and CLEAR in Talkgroups and Groups / Tags. Checked items stay in place.
- **Sort Select Talkgroups** by A–Z (default), Groups or Tags within each system. The choice survives restarts and is included in backups. Groups and Tags have separate bordered sections.
- **See more about each call.** The main display shows Group · Tag and scrolls long names. Call Details shows the recorder’s audio filename and file size when available.

## [1.5.4]

- **Bookmark recordings** with MARK, Call Details or a long press on a Search play, stop or download button. Hold MARK to open bookmarks newest first. Search and History highlight marked calls. Expired recordings are removed from bookmarks automatically.
- **Back up bookmarks** with your settings. Restore merges bookmarks without duplicates and accepts files up to 20 MB. Audio stays on the recorder. CLEAR BOOKMARKS removes marks on this device.
- **Add optional keys** in Settings → EDIT KEYS. SLEEP opens or cancels the timer, SCAN LISTS switches saved lists, MARK toggles a bookmark and TG STATS shows 24 hours of talkgroup activity. Hold TG STATS for today’s listening across all talkgroups. The sleep countdown appears when no signal name is displayed.
- **Navigate Search results** with LAST and SKIP, even with Autoplay off. Hold to move back ten or ahead five. Controls and progress move below expanded filters. Active filter values turn green.
- **Search across gaps in recordings.** Both sort orders continue through empty batches and report progress, including when older recordings lack site names. Moving From past To sets To to the following day at the same time. The Include encrypted checkbox is gone.
- **Customize History and Search** with Quality, Bad Frames (Err), Audio Size and Bookmark columns. Emergency (Emerg) replaces Status and shows a red beacon for emergency calls.
- **Edit a tag** by holding it in Select Talkgroups. Apply tones, flags or backlights to all members. Changing which talkgroups are on switches to No list while preserving saved lists. Use UPDATE to replace a list with the current selection.
- **Browse radio codes** one section at a time or hold a heading to hide or restore that section. Desktop Codes uses two columns.
- RESET APP now discards pending listening statistics before restarting.

## [1.5.3]

- Select recordings in Search and tap **DOWNLOAD** to save one audio file or a ZIP of multiple recordings. Hiding the filters or leaving Search turns off download mode.
- Share files from Search or Call Details on supported browsers over HTTPS. Chrome on Android can share up to ten recordings as separate attachments. Use **DOWNLOAD** if sharing is unavailable.
- Playback, downloads and sharing prefer M4A to reduce data use and fall back to WAV when needed.
- Pause or resume playback and toggle Live Feed from Search. Turning Live Feed off clears the queue while Search playback continues. Hold **FILTER** to reset even with the filters hidden.
- Clear **Patched Talkgroups Included** in Select Talkgroups to exclude patched calls from Live Feed and the queue. Search has its own filter. Android Back now leaves Group Edit first.
- When Live Feed is off, active **HOLD SYS**, **HOLD TG** and **SELECT TG** lights turn solid yellow. Red lights stay red. Normal indications return when Live Feed resumes.

## [1.5.2]

- Reordered the keys on the **Default 20 key** layout.

## [1.5.1]

- The **SELECT TG** light is red when all talkgroups are on, green when some are on and some are off, and blinks yellow when all are off. Filtering the list does not change what the light counts.

## [1.5.0]

- **Three built-in keypads.** Choose **Default 12 key**, **Default 16 key** or **Default 20 key** in Settings → Active layout. New installations start with 12 keys. Saved layouts stay below the protected defaults. Edit a built-in layout and save it as Custom or a named favorite.
- **Group Edit in Select Talkgroups.** Check talkgroups across systems and filters, then tap **EDIT**. Apply a shared alert tone, flag or backlight without changing names, listening selections or any setting you leave unselected. **CLEAR** resets all three when you save.
- **Select All in recording Search.** Type in the Talkgroups filter and tap **SELECT ALL** to add every match. Earlier selections stay checked. **CLEAR** removes all checks, including hidden ones.
- **Oldest first** now covers the same date range as **Newest first**. The automatic 24-hour restriction and 5,000-result cutoff are gone. Both directions use the same page sizes for the initial search and **LOAD MORE**. Highly selective filters can produce shorter pages.

## [1.4.1]

- **Edit Keys** expands the keypad at 13 and 17 keys, up to 20. At capacity, swap keys to make room. Desktop puts active keys on the left. Phone landscape keeps them on the right.
- Tap **KEY COLORS** to cycle colors or hold it to edit keys. Tap **SETTINGS** for the menu or hold it for the guide unless **USER'S GUIDE** is on the keypad.
- Hold **LIVE FEED** for Codes or **ROTATE** for a configured Blotter. These replace the ROTATE + SEARCH shortcut and the ROTATE color shortcut. Swap them in Settings. With the dedicated **CODES** key, the swap controls its tap and hold instead. Shortcut labels update as you edit.
- **Select Talkgroups** hides tags and groups while filtering. System ON/OFF affects only matching talkgroups, while counts and lights still cover the whole system. Reopening clears the filter.
- **History and Search** let you star text columns for more room. TG Name starts starred. The default History and still Search columns now include Unit Names in place of System. The talkgroup number is labeled TGID. Backups include column priorities.
- One of 50 messages appears on the TGID line at startup until the first recording plays.

## [1.4.0]

### New in v1.4.0

- In **Settings → Button Layout**, drag a key or tap it and its destination. Swap keys, leave empty spaces or move keys to Additional Buttons. Only **LIVE FEED** and **PAUSE** must stay. The editor shows both groups side by side in landscape and on desktop.
- **SAVE AS** creates named layouts and identifies matching arrangements. Rename or delete saved layouts, including Custom. Switch with **Settings → Active layout**. Layouts are included in settings backups.
- Add **SPD +** and **SPD −** to change speed during playback. The keys and Settings slider run from 0.6× to 2.0× in 0.2× steps.
- Add **CODES** (hold for a configured Blotter), **SIGNALS**, **EDIT UNITS** or **GUIDE**. Tap **KEY BEEP** for key sounds or hold for alert tones. Tap **DAY/NIGHT** to switch modes or hold for the backlight setting.
- **SEARCH** and **SELECT TALKGROUPS** are always available in Settings. Removing **HOLD SYS**, **HOLD TG** or **AVOID** with an active filter prompts you before clearing the affected filters.
- To hide volume keys, remove either or both from the layout. This replaces the Disable Volume Buttons setting and two-key shortcut. The volume slider remains available.

### Also included for users upgrading from v1.3.3 — v1.3.4 display changes

- Tap the clock or a blank area once for seven seconds of light, even with **Screen backlight off** checked. Double-tap to fill the screen with the landscape display while playback continues. Double-tap again or use Back to restore the previous layout.
- The signal meter, talkgroup, unit, **Q**, **S** and Call Details still work in full-screen mode. Standard landscape moves the header above the keypad to make more room for History.
- The playing History row follows the custom backlight, including signal-to-talkgroup transitions. The display keeps its last custom color as it dims and when you relight it, until the next recording starts.

## [1.3.4]

- **Tap the clock or a blank area of the display once** to light it for seven seconds, even with **Screen backlight off** checked. This replaces the five-second double-tap shortcut.
- **Double-tap the same area** in portrait or landscape to fill the screen with the landscape display. The keypad and History hide while playback continues. Double-tap again or use Back to restore the previous layout.
- The signal meter, talkgroup and unit names, **Q** and **S** still open their usual controls. Hold the display for **Call Details**. Closing a popup returns you to the expanded display.
- In standard landscape, the app icon, name and version now sit above the keypad beside the recorder light and Settings. The display moves up to make more room for History. Holding **ROTATE** still cycles key colors.
- The playing row in History matches the custom display color. When a signal hands off to a talkgroup color, the row changes with it.
- After playback, the display keeps its last custom color as it dims. Tap once to relight it in that color. The next recording sets its own color.

## [1.3.3]

- Tap the blinking **S** below **Q** to open **Search playback**. See how many results follow the current recording, estimated time left at your speed, playback position, recording times, Autoplay status and counts by talkgroup.
- Pause or resume, return to the original results, or choose **JUMP TO QUEUE** to play waiting calls oldest first. With an empty queue, the button reads **JUMP TO LIVE**. When Search finishes, the system type returns.
- History and Search now label the talkgroup column **TG Name**. All three column menus use the same order. History and still results default to Date, Time, TG Name, System and Length. The scrolling line adds Unit Names. Saved layouts stay in place.
- **Call Details** now has a heading above the talkgroup name.
- Stopping, skipping or switching recordings cancels unfinished audio downloads.
- Pausing and resuming reuses the current recording in memory, including a download still in progress.

## [1.3.2]

- In Settings, check **Disable Custom Backlights** below **Screen backlight off** to use the normal day or Night mode backlight without talkgroup colors, signal colors or flicker.
- Your colors stay saved. History, Search and Select Talkgroups keep their colored outlines. Uncheck the option to restore custom lighting.
- The option starts unchecked and is included in settings backups.

## [1.3.1]

- Add **Signal** to History or either Search line. It starts off. Talkgroup and signal names each show an outline in their own assigned backlight color.
- Choose **Time range** below From and To. Presets show both local dates and times in gray. Choose **Custom / all dates** to edit them.
- Hold **VOL +** and **VOL −** together to disable or re-enable the on-screen volume keys.
- In Settings, turn on **Swap Codes and Blotter shortcuts** to hold **LIVE FEED** for Codes and **ROTATE + SEARCH** for Blotter.
- The sleep timer shows **HH:MM:SS** remaining. Enter the duration in minutes as before.
- Keys start unlit while the saved style loads, eliminating the orange flash.

## [1.3.0]

- Tap a talkgroup name or hold it in **SELECT TG** to choose a backlight color. The editor shows the description and uses more space on taller phones. A matching outline marks the talkgroup in the list.
- See signal names beside the TGID. Hold the display or a history row for the full list in **Call Details**, including times and frequencies when available.
- Under **Settings → Signals**, give signals their own colors. The first assigned signal color takes priority. Choose a steady color or four pulses per second for three seconds before returning to the talkgroup or normal backlight.
- Find newly configured signals in older calls using saved tone patterns. Optional diagnostics explain missing data, talkgroup filters and frequency differences. The recordings stay unchanged.
- **Recording Quality** now identifies the radio source when available. Dotted lines mark the queue, meter, talkgroup and unit shortcuts.
- Settings backups include talkgroup colors, signal colors, flicker and diagnostics.

## [1.2.5]

- The percentage beside the signal bars now matches the display text in every
  screen mode. Tap the meter to see the voice quality rating.
- Q and the queue summary include all known waiting calls, even above 100.
  Overlapping calls keep their place. Refills reuse recent recordings before
  requesting missing details in batches.
- Closing or reopening Search keeps your place, even when paused. Only
  results that start playing leave the live queue.
- The LIVE FEED key blinks yellow during Search playback, even when Search
  shows Live Feed Off in red. Pause a result and the blinking stops. The
  light stays yellow with Live Feed on or red with it off.
- Finish Search or tap LIVE FEED during playback to return to waiting calls,
  oldest first, at your selected speed. With Live Feed on, the light stays
  yellow through the last queued call, then turns green.
- PAUSE collects calls even with Live Feed off. Resuming turns Live Feed on
  if calls are waiting. With an empty queue, its setting stays the same.

## [1.2.4]

- The talkgroup description wraps onto a second line and ends with ... when needed.
  TGID sits above the larger UID, with the bold unit name beside UID.
- Tap a talkgroup or bold unit name on the display to edit its name, alert tone and flag.
  Hold the display to open the same Call Details as a held history row. Q still opens
  the queue without the dotted underline.
- Tap the tower between the clock and Q for the displayed recording's reception and voice decoding
  details. Hold a history line to see the same measurements in Call Details.
- Tap Q to see the age, estimated playback time and talkgroups in the queue. Resume waiting
  calls, skip to the last 30 seconds, clear the queue or jump to live. Speed stays under manual control.
- Settings adds an optional maximum queue age and a sleep timer that stops listening and
  disconnects. If the browser won't close, a dark page replaces the scanner.
- Save and reuse Search filters, including seven relative time ranges. Settings backups include
  saved searches and the maximum queue age.

- When a full queue needs more calls and the recorder disconnects or returns an error, the
  scanner waits between attempts (1 to 30 seconds) and retries when the connection returns.
- Skipping a recording that failed to play no longer cuts off the next recording.
- The scanner keeps a rolling list of 10,000 recording paths for duplicate detection during
  long sessions. The playback queue and visible history still hold up to 100 calls each.
- Search can request up to four groups of results at once when combining talkgroups or radios.
  Calls are still merged in time order and duplicates appear once.
- History reuses existing rows as calls arrive and moves the highlight during replay.
  Changing a name, flag or column refreshes the affected display.

## [1.2.3]

A history line held now shows everything about its recording, what's playing on the lock screen
names the radio talking and the system, the talkgroup box has CLEAR, CANCEL and SAVE like a
radio's, Settings has a new order and an Alert Tones off box, a Codes screen shows your own
radio codes from a file on the recorder, and the volume bar no longer runs off the display. Anything not listed below works as in 1.2.2.

### Added
- **Recording details.** **Hold** a line in the history (about half a second) to see everything
  about that recording in a box, in four parts. **Call:** date, start and end time, length,
  frequency, emergency and encrypted. **Talkgroup:** number (with hex), alpha tag, description,
  tag and group, the talkgroups patched with it, and your name, alert tone and flag when set.
  **Units:** each radio that talked, by ID, with the recorder's name, your name and flag, and the
  times it keyed up in the call. **System:** name, short name, site and type. Tap a radio to open
  Search for its calls, or **SEARCH THIS TALKGROUP** for the talkgroup's (Search's other filters
  are cleared, as with RESET). **DOWNLOAD** saves the audio; when the recorder has already
  deleted the call's audio, a message says so. CLOSE, back or a tap outside closes the box. A
  double tap still plays the line, and the release that ends the hold plays nothing.
- **Codes screen.** Hold **ROTATE** and **SEARCH** together (about half a second, either one first;
  touch screens only, not while the keys are locked) to open a reference card of radio codes. The
  app comes with no codes: it shows a plain text file named `radio-codes.txt` that you put in the
  app's folder on the recorder, next to `index.html`, so you can list the codes used where you
  live. Lines starting with `#` start sections (with links at the top), a Tab splits a line into
  two columns, a line starting with a Tab adds a smaller line under the row above, `!` makes a
  column header, and other lines are notes. With no file, the screen explains how to add one. The
  file is read fresh each time, never cached and shown only as text. An update may remove it, so
  keep a copy.

### Changed
- **What's playing.** While a call plays, the lock screen and anywhere else the phone shows what's
  playing list the talkgroup's name as the title (as before), the radio talking as the artist and
  the system as the album. The artist is the radio's name as the display shows it (yours or the
  recorder's) and changes as different radios talk; a radio with no name gives the talkgroup's tag.
  Before, the artist was the system and tag and the album was TRP ScannerPro.
- **The talkgroup box** (hold a talkgroup in Select Talkgroups) works like a radio's box, with
  **CLEAR**, **CANCEL** and **SAVE** in place of DONE. The name, alert tone and flag you pick are
  kept when you tap SAVE; CANCEL, back or a tap outside the box leave the talkgroup as it was, and
  CLEAR removes your name, tone and flag. Before, each choice was kept as soon as it was picked.
- **Settings order.** Backlight timeout now sits right under Key style, and the options run
  Backlight timeout, Screen backlight off, Night mode, Key Beeps off, Disable Volume Buttons, Keep
  the screen on, Alert Tones off, Fullscreen. Backlight timeout's first choice reads just "0 seconds", so
  the box is narrower and sits next to its name on one line.
- **Alert Tones off.** The Settings box that was "Alert tones" (ticked at first) is now
  **Alert Tones off**, unticked at first, like Key Beeps off. Tick it to silence every alert tone
  without losing which talkgroups and units have one. Your current choice carries over: if you had
  Alert tones unticked, Alert Tones off shows ticked. Backups from earlier versions restore the same way.

### Fixed
- **Volume bar cut off.** Playing a call from an earlier day (its REC line has the date) or with a
  long site name, the volume bar pushed its end and level number off the right side of the
  display. The bar now always shows whole; while it's up, the REC line ends in "…" where it runs
  out of room, and is whole again when the bar goes.
- **Updates not reaching a phone.** A phone that had opened the app before could keep using old
  copies of its files after an update. The app now asks the recorder for fresh files each time it
  opens, so an update shows up as soon as the new files are in place.

### Internal
- `app.js` is split into smaller files: `search.js` (Search and COLUMNS), `layout.js` (rotation,
  the desktop layout, fitting the screen), `lists.js` (alert tones, flags, talkgroup names, scan
  lists, unit names) and `settings.js` (Settings, backup and restore, BUTTON LAYOUT). The code is
  unchanged and runs in the same order. The service worker caches the new files. The recording
  details box is in `details.js` and the Codes screen in `codes.js`. `radio-codes.txt` is in
  `.gitignore` and never cached by the service worker.

## [1.2.2]

Colored flags for talkgroups and radios, new default columns, Settings in a new order, and the
EMERG / ENC column renamed Status. Anything not listed below works as in 1.2.1.

### Added
- **Flags.** The boxes that set a talkgroup's name and alert tone (hold it in Select Talkgroups)
  and a radio's name and alert tone (hold the display) have a new **FLAG** choice under ALERT TONE:
  Off, or orange, green, blue, cyan, red, purple, yellow or white (the key styles' colors, but
  picked on their own). A flagged talkgroup or radio gets a small flag on a pole right before its
  name: in its color in the history and in Search's still and scrolling lines, and in the
  display's own ink on the display's talkgroup and unit lines. No extra column is needed: the flag
  goes in the Talkgroup name and Unit names fields. A flagged radio with no name at all shows by
  its unit ID in the Unit names field. Flags are in the backup and cleared by RESET APP.
- **Marks in Select Talkgroups.** A flagged talkgroup shows its colored flag under its name, next to
  the 🔔 of an alert tone and "renamed".
- **Flags in Settings > UNIT NAMES/FLAGS.** Each radio's flag shows after its name; a radio with only
  a flag set is listed too.

### Changed
- **Default columns (phones and tablets).** Search's still line: date, time, name, system, length.
  The scrolling line (also on a computer): date, time (hh:mm:ss), length, name, TG number, system.
  The history: time, name, unit names, length. Anyone who never changed their columns gets the new
  ones; columns you picked yourself are kept. A computer's own still-line and history defaults are
  unchanged.
- **Status column.** The "EMERG / ENC flags" field is now called **Status (EMERG / ENC)**, headed
  Status, so it isn't confused with the new flags. Saved choices keep it.
- **Settings order.** The options now run Key Beeps off, Disable Volume Buttons, Night mode, Screen
  backlight off, Backlight timeout, Keep the screen on, Fullscreen, Alert tones. UNIT NAMES is now
  **UNIT NAMES/FLAGS** (and its page Unit Names/Flags).
- **Select Talkgroups marks.** The alert-tone mark is now the 🔔 alone, without the tone's name.
- Wording: Select Talkgroups' note says a held talkgroup can be named, given an alert tone or
  flagged; the Alert tones note says "radios you've given one" instead of "flagged".

## [1.2.1]

Search can take several units and filter by site, picks the only system by itself, and the
display labels the frequency FREQ. The lock screen's pause button works as PAUSE, and Chrome on
Android no longer stops the app between calls in the background. Anything not listed below works
as in 1.2.0.

### Added
- **Several units in the Unit box.** Units separated by commas find calls from any of them, such
  as `Engine 7, Medic 1, 1234567`; in a list, an entry of numbers only is a unit ID (one number
  alone is a unit ID, as before). A name with a comma in it goes in quotes, straight or a phone's
  curly ones, such as `"Smith, J"`. Quotes only keep the comma in: part of a name still matches,
  so `"Smith, J"` finds "Smith, John". A name with no radio is noted above the results. All the
  names together search up to 20 radios, as one name did.
- **Site filter in Search.** Pick a site to see only its calls. The list has the sites in TRP's
  settings plus any site named on calls the app has loaded (an old site name, say), the same
  under All systems (where each is followed by its system) as with a system picked. TRP's call
  store can't search by site, so the app asks for the site's system and keeps that site's calls,
  as for tags and groups.

- **Lock-screen pause and play.** The lock screen's (or a headset's) pause button now works as
  PAUSE: the call stops and new calls keep stacking in the queue, and the lock screen shows play;
  play carries on. Before, pause did nothing. Unplugging earphones, a Bluetooth headset dropping
  off or another app starting to play also pause it now, as Android sends the same pause. A pause
  Android sends by itself as the screen goes off (within 2 seconds of it) is still ignored.

### Changed
- **Search with one system.** When the recorder has only one system, Search picks it at once (no
  All systems, which would be the same), so its talkgroups can be ticked straight away. It isn't
  counted by FILTER and RESET keeps it. With several systems nothing changes.
- **FREQ label.** The display's frequency is labeled FREQ instead of F, wherever the line has
  room; on a 320-wide phone or a small phone held sideways it stays F, so nothing is cut off.
- **Unit and Groups filters swapped.** In Search's filters, Unit ID or name now comes right after
  Tags, and Groups after it. The Tags and Groups lists, in the right-hand column, open from
  their right edge, so they aren't cut off on a 320-wide phone.

### Fixed
- **Playback stopping in the background (Chrome on Android).** With LIVE FEED on and the screen
  off, or another app in front, playback stopped after a few calls and new calls piled up in the
  queue until the app was opened again. Chrome freezes a page that's out of view and hasn't made a
  sound for about a minute (from Chrome 139), and the silent keep-alive audio is too quiet for it to
  count. Now, while the app is out of view and not idle, it also plays a 20 Hz tone at about
  -57 dBFS: loud enough for Chrome, far too low and quiet to hear. It stops in view or idle, and
  never plays on iPhone.

## [1.2.0]

Search playback that follows your LIVE FEED choice, an AUTOPLAY switch, searching by radio and
talkgroup names, finding a talkgroup's patched calls, your own talkgroup names, a backlight
timeout, and REPLAY LAST leaving LIVE FEED alone. Anything not listed below works as in 1.1.0.

### Added
- **Talkgroup description on the display.** A smaller line under the talkgroup name shows its
  description from TRP's talkgroups file (empty when it has none). A description too long for the
  line scrolls slowly from right to left, round and round, after a short stop at the start. The
  display is one line taller than in 1.1.0 and never changes size for the description.
- **Backlight timeout** (Settings, above Screen backlight off): how long the display stays lit
  after a call ends: 0, 1, 3 (at first, as before), 5 or 10 seconds, or Always on. In the backup.
  Greyed out while Screen backlight off is ticked; the double-tap light (5 s) is unchanged.
- **Live Feed On / Live Feed Off** (Search, left of Q:), in green or red, shows whether LIVE FEED is on.
- **⟳** (Search, next to AUTOPLAY) reloads the results with the newest calls without closing Search.
  Results already playing carry on to the end.
- **AUTOPLAY** (Search, next to COLUMNS; ticked at first and remembered, in the backup). Ticked, a
  line plays and then the newer results; unticked, only the line picked. Unticking it while results
  play stops them once the call playing ends.
- **Unit ID or name.** The Unit filter takes a radio's ID (numbers only, as before) or part of its
  name: your unit name, the recorder's unit name or talker alias, or the name on its calls. Every
  matching radio is searched (20 at most, fewer with several talkgroups ticked). The phone keeps
  the radio names it sees in calls (5,000 radios at most, not in the backup; RESET APP clears them),
  and when a name isn't known yet, the newest 5,000 calls in the call store are read once to learn
  more. The box now opens the full keyboard.
- **Talkgroup names of your own.** Holding a talkgroup in Select TG now also offers a NAME box
  (showing the recorder's name in gray). Your name replaces the recorder's everywhere in the app:
  display, history, Search lines and filters, Select TG (sorted by it), the lock screen. Emptying
  the box puts the recorder's name back. Kept on this phone, in the backup, cleared by RESET APP;
  never sent to the recorder. After a rename the list is scrolled so that talkgroup is in the
  middle again. A renamed talkgroup shows **renamed** (in yellow, like a tone's bell) after its
  number in Select TG.
- The Talkgroups find box in Search, and the Select TG filter, also match descriptions (Search)
  and the recorder's name of a talkgroup you've renamed.
- **Include patched calls** (Search filters, ticked at first). TRP records a patched call (a Harris
  dynamic patch, a Motorola patch) on the patch's supergroup, often a talkgroup not in
  talkgroups.csv, and its call store finds calls by that talkgroup only, so searching a talkgroup
  missed its calls made while patched. Now the supergroups each talkgroup was patched into are
  asked for too, keeping only the calls whose patch included it (the call's `patched_talkgroups`).
  The phone learns those supergroups from every call it sees (3,000 talkgroups at most, not in the
  backup; RESET APP clears them), and the first such search in a system reads the newest 5,000
  calls in the store once to learn more. Ticked tags and groups match a patch's talkgroups too.
  Unticked, Search works as before; FILTER counts it as a filter then. RESET ticks it again.
- **Patch names.** A patched call whose talkgroup has no name (an unlisted supergroup) is named
  after the talkgroups patched into it, "Patch: Metro PD Dispatch + Metro Fire Dispatch" (your names
  first, numbers for talkgroups without one), on the display, in the history, in Search and on the
  lock screen, in place of "TG 65012". A supergroup that has a name keeps it.

### Changed
- **Select Talkgroups filter matches descriptions.** The filter box now also finds a talkgroup by
  its description from the talkgroups file, as Search's talkgroup filter does.
- **REPLAY LAST no longer turns LIVE FEED on.** Going back (quick taps or a hold) still plays on
  through the history to the newest call, but with LIVE FEED off nothing queues meanwhile and
  playback stops there. Tapping LIVE FEED during a history replay turns it on and goes straight to
  live, as it did while on.
- **Search no longer changes LIVE FEED.** Before, playing a result turned LIVE FEED on, and calls
  recorded since Search opened joined the queue. Now LIVE FEED stays as it was: when on, calls queue
  while results play and the queue and live follow them; when off, playback stops after the
  results (or the one line).
- Turning LIVE FEED off while results play empties the queue but no longer stops the results.
- **■** on the playing line turns PAUSE on only while LIVE FEED is on; with it off it just stops.
- On a phone, Search's status line sits under FILTER, COLUMNS, AUTOPLAY and ⟳, with the Live Feed
  label and Q: beside it.
- Screenshots retaken on 1.2.0; Select Talkgroups shows a renamed talkgroup.
- While search results are still playing, reopening Search keeps the list that's playing instead of
  reloading it; the first opening after they finish (or ■) reloads as usual.
- Search's Talkgroups list now has the patch supergroups the app has seen (as **Patch (number)**
  when they have no name) even when TRP's `recordUnknown` is off. Before, heard talkgroups were left
  out then, though TRP records a supergroup while a listed talkgroup is patched in. Select TG is
  unchanged.
- Screenshots: desktop.png shows Search finding Metro PD Dispatch's patched calls, one playing.
- **Letting go when idle.** Before, from the first tap until the page was closed, the app kept a
  silent sound looping (so calls could start with the screen off), told the phone it was always
  playing and restarted the sound if the phone paused it, so a phone showed it as playing media
  even with LIVE FEED off. Now, with LIVE FEED off, PAUSE off and no call, queue, history replay
  or search results left to play, it lets go once it's out of view (or as soon as the last call
  ends if it was still playing there): the silent sound is unloaded, Web
  Audio is suspended, and the lock-screen card and its buttons are cleared (on iPhone, the Now
  Playing player goes; Android may take 10 to 15 seconds to remove its notification). Coming back to
  the app wakes it again. While the app is open nothing is let go. While idle
  the lock-screen and headset buttons do nothing (open the app); with LIVE FEED on nothing changes.
- **Disconnecting in the background when idle.** Idle and out of view (another app, another tab,
  the screen off), the app disconnects from the recorder, and reconnects as soon as it's back in
  view (NO LINK can show for a moment). TRP sends its recent calls on connecting, so the history and
  Search catch up; with LIVE FEED off nothing is queued from them, as before.
- **Guide: Back on Android.** A Tip now says that on Android, Back on the main screen closes the
  app and stops playback, even with LIVE FEED on; Home or switching to another app keeps ScannerPro
  playing in the background.

### Fixed
- iPhone and iPad: holding LIVE FEED with a BLOTTER URL set showed "Opening the blotter" but opened
  nothing, as iOS opens a new page only from a real tap on a link. There the hold now shows an
  **OPEN BLOTTER** button for 5 seconds; a tap on it opens the page in Safari (from the app on the
  Home Screen too). Android and computers still open it with the hold alone.
- REPLAY LAST tapped on a search result played that call twice (once as the replay, then again as
  a result). It now carries on to the next result.
- ▶ (or a double-tap) on an encrypted call that wasn't decrypted tried to play it. It now says
  there's no audio to play.

## [1.1.0]

Alert tones, scan lists, unit names and a settings backup. Anything not listed below works as
in 1.0.0.

### Added
- **Alert tones.** In Select Talkgroups, **hold** a talkgroup (about half a second) to pick an
  alert tone: Chirp, Double chirp, Warble or Off (each plays as you pick it). The tone plays just
  before that talkgroup's calls, at the call's volume (silent at MUTE, and with Key Beeps off it
  still sounds), and the display shows **ALERT**. Only calls that play sound: a talkgroup turned
  off, avoided or held away from stays silent. A bell marks the talkgroup. A tap on the line still
  turns it on or off. Radios can have an alert too (see Unit names). Settings: **Alert tones**,
  ticked at first, silences them all without losing the choices. A call with a tone starts about
  half a second later; resuming a paused call doesn't play it again.
- **Scan lists.** Select Talkgroups > **LISTS**: **SAVE AS** keeps the talkgroups that are on
  under a name and loads it; tap a list to load it. The loaded list's name shows in the heading,
  with a * once it's changed (**UPDATE** saves the change). While a list is loaded, talkgroups
  heard for the first time come in **off**. **No list** keeps what's on and lets new talkgroups
  come in on again, as does holding SELECT TG. RENAME and DELETE (asks first) too.
- **Unit names.** **Hold the display** (about half a second) while a call is on it to name the
  radio talking and give it an alert tone. Your name wins over the recording's tag and the
  recorder's name, on the display, in the history and in Search. Names are kept per system.
  Settings > **UNIT NAMES** (at the top of the Settings buttons) lists them all, with EDIT, DELETE
  and **ADD** by system and ID for a radio that isn't on the display.
- **Settings backup.** Settings > **BACKUP SETTINGS** saves a small text file named like
  `ScannerPro-backup-2026-12-15_0930.json` (local date and time) with every setting, the Select TG
  choices, scan lists, alert tones, unit names and the BLOTTER URL (not the usage stats).
  **RESTORE SETTINGS** loads one back, on this or another phone: it shows what's in the file and
  asks first, takes only settings it knows with values of the right kind, checks the BLOTTER URL
  the same way as the Settings box, refuses other files, then restarts the app. Nothing is sent
  anywhere.
- **Desktop layout.** On a computer (a browser window 1000 pixels or wider, used with a mouse), the
  display and keys sit on the left and the history fills a wide panel on the right. The app fills
  the window's width (2400 pixels at most, centered on ultrawide screens) at its normal size; the
  browser's zoom makes everything larger or smaller, text included. A **divider** between the scanner and the right-hand panel resizes
  the display and keys by dragging (from phone size, where they start, no smaller, no larger than keeps every key on
  screen and the panel 480 pixels wide); double-click it for the automatic size, or use the arrow
  keys with it selected. The size is saved, in BACKUP SETTINGS, and cleared by RESET APP. SEARCH (FILTER open too), SELECT TG, Settings and its screens
  all open in that right-hand panel, so the display and keys stay in view and can be used. The history and Search lines show more fields
  at first (history: time, name, system, tag, TG, unit names, length; Search: date, time, length,
  system, tag, name, TG, unit names), and
  any number can be picked under HISTORY COLUMNS and COLUMNS (5 on phones); in a narrow panel long fields are shortened with …, and Search scrolls sideways. A computer keeps its own
  column choices, apart from the phone's, so one never changes the other; both are in the settings
  backup. A narrower window goes back to the phone layout. Phones, tablets and the installed Android
  app never get it (they have no mouse pointer), so they look exactly as before.
- The alert boxes (a talkgroup held in Select TG, or the display held) open without a beep, so the
  only sound in them is a tone you pick, and a box opened by a hold ignores the release of that
  hold. UNIT NAMES lists a radio that has only a tone by its own name (the recorder's, the tag it
  had on a recent call, or "Unit 1234") instead of "(no name)"; that name isn't saved as yours.
- **RESET APP** in Settings, below RESTORE SETTINGS: puts the app back the way it was when first
  installed. Every setting, Select TG choice and avoid, scan list, alert tone, unit name, the
  BLOTTER URL, the button layout, the columns and the usage stats go. A box says so, suggests
  BACKUP SETTINGS first, and offers CANCEL or RESET; RESET restarts the app on the main screen.
  Only this app's own saved data goes; the recordings on the recorder aren't touched.
- **CLEAR** in Search's Talkgroups list, just under the find box: unticks every talkgroup at once,
  hidden ones too. It's grayed out while none are ticked; the list stays open.
- **Double-tap the display** while no call plays to light it for 5 seconds, to read it more easily.
  It does nothing with Screen backlight off. If a call starts in those 5 seconds, the usual
  lighting takes over: lit during the call, then 3 seconds after the last one. A single tap or a
  hold (unit names) doesn't light it, and Keys Locked doesn't stop it (the display isn't a key).
- The back gesture closes the alert, scan list or unit name box without closing the screen under it.
- Screenshots: all retaken on 1.1.0 (Select Talkgroups now shows a scan list and an alert tone),
  plus a new one of naming a unit (6 in all, about 2 MB together).

### Changed
- Tested with Trunk Recorder Pro **v0.7.2** (nothing in it changes what the app uses); the README
  says so, and the dev mock recorder now reports 0.7.2 and sends v0.7's appRestart field.
- Settings: **Key beeps** is now **Key Beeps off**: ticked means no key beeps. It's unticked at
  first, so keys beep as before; a saved choice carries over unchanged.
- ROTATE: **AUTO** is left out while the app is kept full screen (Settings > Fullscreen ticked,
  and always in the app installed on the home screen), so ROTATE goes PORTRAIT and LANDSCAPE only
  there. A saved AUTO becomes PORTRAIT. With Fullscreen off in a browser tab, AUTO is back.
- HOLD TG's hint now reads **Day / Night** (was Night), and Settings has a **Night mode** checkbox
  right under Screen backlight off: unticked at first (day), in step with HOLD TG's hold both ways,
  and kept in the settings backup.
- New installs start with the **Backlight off** keys instead of glowing orange. Anyone who already
  used the app keeps the keys they have, including orange if they never picked a style. ROTATE's
  hold and Settings > Key style still change it.
- Screenshots: the main screen now shows the Backlight off keys; `backlight-off-keys.png` is
  replaced by `glowing-keys.png` (glowing orange), and `search.png` by `desktop.png` (the desktop
  layout with Search on the right).
- History: the talkgroup name is now the second column by default, right after the time (time,
  name, system, TG, length; the same five as before). HISTORY COLUMNS lists it second and DEFAULTS
  puts it there. A history column order you already saved is kept.
- Volume: once the volume bar clears, its spot now keeps the level in bold, steady and with no
  box: **Vol 1** to **Vol 14**, or **Vol Max** at 15 (it used to go blank). Volume 0 still reads a
  blinking, boxed **MUTE**.
- Hold SELECT TG also leaves a loaded scan list (it turns every talkgroup on, as before).
- The app installed on the home screen now opens **full screen** by itself (the manifest's
  display is "fullscreen" instead of "standalone"). The page no longer asks for fullscreen on the
  first tap there, so Android doesn't show its "swipe to exit full screen" hint (Android may still
  show it the very first time). The phone's status bar (clock, battery) stays hidden in the
  installed app, and Settings > Fullscreen no longer brings it back there; a note under the setting
  says so. In a browser tab nothing changes. Phones
  that already have the app installed pick this up when Chrome updates the installed app, or at
  once if it's removed from the home screen and installed again.

### Fixed
- Settings > BLOTTER URL on Android: tapping the box opened the keyboard and the box could end up
  far above the top of the screen (the longer Settings list made it likely: Chrome slid the page
  up to show the box while the app was also scrolling the list). Now, if the keyboard covers the
  box, the list scrolls just enough to put it right above the keyboard, worked out from the part
  of the screen actually showing. A box already in view above the keyboard stays where it is.
- Search with two or more talkgroups ticked could show far fewer results than with one: ticking a
  second talkgroup (even one with no calls) could cut a quiet talkgroup's results down to its
  newest few, with the rest only behind many presses of MORE. The system's calls were paged
  through and the ticked talkgroups picked out; now each ticked talkgroup is asked for on its own
  and the results are merged, newest first. (This was there since 0.6.)
- The app's height is now measured again whenever it comes back into view (returning from the
  Blotter page or another app or tab), on going in or out of fullscreen, and when the browser's
  window or toolbars change size, then once more a moment later when the toolbars have settled.
  Before, a height taken while a toolbar was still moving could leave the bottom row of keys
  partly off the screen. A page scroll left over from the toolbars is undone too. While a typing
  box has focus the height is left alone, so the on-screen keyboard works as before. Nothing else
  in the layout changes.
- Firefox on Android, full screen: turning the phone to landscape could leave the portrait layout
  in a landscape window, with the keys drawn over the display and the history. Firefox can report
  the turn before the window has its new size, so the app now also watches the page's own size and
  the orientation, measures once more 1.6 s after a change, and decides portrait or landscape from
  the visible area. Chrome works as before.
- Firefox on Android, full screen: ROTATE set to PORTRAIT or LANDSCAPE could stop holding, and the
  app turned with the phone (Firefox can drop a page's rotation lock, for one when its own media
  handling sets the rotation). When the screen turns against ROTATE while the app is full screen,
  the lock is now made again (at most once a second). Chrome, where the lock holds, is unchanged.

## [1.0.0]

The first full release. Anything not listed below works as in 0.7.7.

### Added
- Settings: **BLOTTER URL**, a box between BUTTON LAYOUT and USER'S GUIDE, for the address of a web
  page you want close at hand, such as a local sheriff's incident blotter. Only http:// and
  https:// addresses are taken (https:// is added when left off); anything else is refused with a
  note and nothing is saved. The address is kept in this browser only (localStorage), never in the
  app's files. Empty the box to turn it off.
- LIVE FEED: with a blotter address set, the key shows **Blotter**, in the same style as the other
  keys' hints in every key style and in Night mode, and a **hold** opens the page in a new tab when
  the key is let go. The page opens with no link back to the app and no referrer, so the
  recorder's address isn't sent to the site. With no address there's no hint and no hold: LIVE
  FEED works exactly as before. A tap still turns the live feed on or off.
- On phones, tapping the BLOTTER URL box moves it near the top of Settings so the on-screen
  keyboard doesn't cover it, with room to scroll while typing. The room goes away when the keyboard
  closes.
- Settings: **Disable Volume Buttons**, a checkbox under Key beeps. Checked, VOL − and VOL + are
  grayed out (in every key style), and taps or holds on them don't change the volume or press them
  down; a tap shows a short note. The volume slider in Settings still works. Off at first, and kept
  in this browser. BUTTON LAYOUT can still move the two keys.
- Display: at volume 0 it reads **MUTE** where the volume bar goes (bottom right), once no volume
  key is being pressed: bold, in a box like the flags, and blinking slowly like the Q: count while
  the queue plays down. While the volume changes, the bar shows as before. It goes away when the
  volume goes up, and follows the display's colors in day and Night mode and with the backlight off.
- PAUSE: **hold** to **lock the keys** (the key shows **Lock Keys**). While locked, all 12 keys still
  move down when pressed but do nothing, tapped or held, and give a low error beep instead (it
  follows the volume and the Key beeps setting). The display shows **KEYS LOCKED**, first among the
  flags and in the display's own colors in day and Night mode and with the backlight off, and PAUSE
  shows **Unlock Keys**. Hold PAUSE again to unlock; a tap on PAUSE doesn't. Settings, double-tapping
  the history, BUTTON LAYOUT and the phone's own media controls still work. The lock is kept in this
  browser, so it's still on after the app is closed and opened again. Before 1.0.0, holding PAUSE
  worked like a tap.
- Search: **hold a result line** (about half a second) to filter by its talkgroup. The filters open,
  the line's system is picked and its talkgroup ticked, added to any talkgroups already ticked in
  that system (picking another system clears the first system's talkgroups, as before). A short
  note says what was added. Sliding the list isn't a hold, the release doesn't tap whatever the
  opened filters put under the finger, and ▶ / ⬇ and double-tap work as before.
- Search: a **find box** at the top of the Talkgroups list shows only the talkgroups whose name or
  ID has what's typed (any case, every word), so one can be ticked or unticked quickly. Ticks stay
  while hidden, typing doesn't start a search, Enter just closes the keyboard, and closing the list
  clears the box. On phones the list ends above the on-screen keyboard while typing.

### Changed
- Screenshots: retaken on 1.0.0 (main screen, Search, Night mode and Backlight off keys) so the
  version at the top reads v1.0.0 and PAUSE shows its Lock Keys hint. They show the app with no
  blotter set and the keys unlocked. Select Talkgroups is unchanged.
- Volume starts at full (15) for new users; it was 12. A volume already saved is kept.
- Volume steps now sound even: each step is 2.5 dB quieter than the one above, and 0 is silent.
  Before, the steps were even in signal level, so most of the range sounded loud and the last few
  steps fell off fast. A saved volume keeps its number but sounds quieter than before below 15.
- Key beeps follow the volume: quieter as it goes down, and none at 0 (they were always the same
  loudness before).
- ROTATE with Fullscreen off in Settings: browsers that lock the rotation only in fullscreen now go
  fullscreen when ROTATE is pressed to PORTRAIT or LANDSCAPE, so the lock takes (before, nothing
  happened). The Fullscreen setting stays off, and pressing ROTATE to AUTO leaves that fullscreen.
- The installed app's orientation (in its manifest) is now **any** instead of portrait, so AUTO
  follows the phone after leaving fullscreen. The installed app now opens in whatever direction the
  phone is held, until a PORTRAIT or LANDSCAPE lock is made. Reinstall the app to pick this up.
- iPhone and iPad: the Fullscreen setting isn't shown (iOS can't put a page in fullscreen), ROTATE
  says to use Rotation Lock in Control Center (iOS has no rotation lock for web apps), typing boxes
  don't zoom the page or refuse text, calls play with the ring/silent switch on silent (iOS 17+),
  and the lock-screen buttons are set up one by one so one Safari doesn't know can't stop the rest.
  The status bar is black when added to the Home Screen. Nothing changes on Android.

### Fixed
- Search: reopening Search showed the list from the first time it was opened, without the calls
  recorded since. Every opening now reloads the results up to that moment, with the filters as they
  are set (all calls when none are), and a result still playing is moved back into view.
- Settings: the gray track of the Volume and PLAYBACK SPEED sliders reached past the blue fill, so
  at full volume or 2.0x a strip of gray showed beyond the knob (Chrome on Android). The sliders are
  now drawn by the app: the blue fill runs to the middle of the knob and the track ends under it, in
  Chrome, Firefox and Safari. Their range and steps are unchanged.
- Back on Android: after Settings > BUTTON LAYOUT (SAVE, CANCEL or back), the next back did nothing
  and a second back was needed to leave the app. The editor's history entry is now taken away when
  it closes, as the other screens already did.
- Firefox on Android: "Add app to Home screen" could make a shortcut without the TRP ScannerPro
  icon. The page now also lists its large icons (192 and 512 pixels) for browsers that read them
  from the page instead of the manifest.
- ROTATE in the installed app with Fullscreen off: AUTO stayed in portrait instead of following the
  phone, because unlocking goes back to the manifest's portrait. AUTO now hands rotation back to the
  phone (where the browser refuses that, it unlocks as before).

## [0.7.7]

### Added
- Settings: **PLAYBACK SPEED**, a slider under Volume, plays calls from **0.5x** (half speed) to
  **2.0x** (twice as fast) in 0.25 steps, with 1.0x marked as normal. Voices keep their normal pitch:
  a call at another speed is time-stretched before it plays. A call playing now carries on from the
  same spot at the new speed. When the speed isn't normal, the top of the display shows it in the
  middle, such as **SPD 1.5x** (NO LINK or REC IDLE takes that spot while showing). The speed is kept
  in this browser. At 1.0x calls play exactly as before.
- Settings: **Screen backlight off**, a checkbox under Keep the screen on. Checked, the display
  doesn't light up while calls play, in day or Night mode, and the playing line in the history and
  Search takes the unlit display's color instead of the bright highlight. Off at first, and kept in
  this browser.
- HOLD SYS: **hold** to turn the screen backlight off or on (the same setting). The key shows
  **Backlight**.

### Changed
- Key style: **Classic oval** is replaced by **Backlight off**, the same keys as the glowing styles
  (shape, press motion, hints) with no color, like a scanner with its key backlight turned off.
  Anyone who had Classic oval picked gets Backlight off. ROTATE's hold cycles through it as before.
  The screenshot `classic-keys.png` is now `backlight-off-keys.png`.
- Screenshots: all retaken for 0.7.7 (orange keys, Search, Select Talkgroups, Backlight off keys),
  plus a new one of Night mode (`night-mode.png`).
- Search: the filters' **RESET** button now sits at the bottom right, below all the filters (it was
  at the bottom left). It works the same.

- A long press on HOLD SYS now turns the screen backlight off or on; before, it held the system
  like a tap. A tap still holds the system.

### Fixed
- Keys: every key now shows its pressed motion for as long as it's touched or held, long presses
  included (a held HOLD TG, for Night mode, looked let go), and comes back up as soon as it's let go
  or the finger slides off it. Before, a quick tap on HOLD TG or HOLD SYS could leave the key looking
  stuck down.
- The history under the display is blank until calls are heard: it showed two faint lines across
  the empty list when the app opened.
- The retro reboot (SEARCH held 3 s) turns PAUSE on only while LIVE FEED is on. With LIVE FEED off,
  PAUSE stays off. Closing it still turns off only a PAUSE it turned on.

## [0.7.6]

### Added
- SKIP NEXT: **hold** (about half a second) to jump **5 recordings forward**, the opposite of
  REPLAY LAST's hold. While the history plays back it goes 5 newer calls (5 more for each hold),
  and while search results play it goes 5 results further on. If fewer than 5 are left, it goes to
  the newest call or the last result; already there, it says so. Playback carries on from there.
  The key shows **hold +5**.
- HOLD TG: **hold** to turn **Night mode** on or off. The backlit display (and the playing line in
  the history and Search) glows red-amber, like an old dispatch-desk scanner. The key shows
  **Night**, and the choice is kept in this browser.

### Changed
- A long press on SKIP NEXT with live or queued calls playing still skips one call, as before; in a
  history replay or search results it now jumps 5 instead of 1.
- A long press on HOLD TG now turns Night mode on or off; before, it held the talkgroup like a tap.
  A tap still holds the talkgroup.

## [0.7.5]

### Added
- Settings: a **HISTORY COLUMNS** button, above BUTTON LAYOUT, opens History Columns, where you
  pick up to 5 fields for the history list under the display and put them in order with ▲▼. The
  fields are the same as in Search Columns. **DEFAULTS** puts back time, system, TG, name and
  length, the list as it was. The choice is kept in this browser, and the history beside Search in
  landscape uses it too.

### Changed
- Search no longer covers the backlit display. In portrait it opens below the display, and in
  landscape beside it, with the history still under the display, so you can watch the call playing
  while you search. The display is covered only while the filters are open (FILTER) and on the
  COLUMNS screen. The keys stay under Search as before.

## [0.7.4]

### Added
- Search: a **⚙ COLUMNS** button next to FILTER opens Search Columns, where you pick the fields on
  the still lines (up to 5) and, separately, on the playing line's scrolling text, and put them in
  order with ▲▼. Fields: date, time (hh:mm or hh:mm:ss), length, system, site, system type,
  talkgroup name, TG number, description, tag, group, frequency (MHz), unit IDs, unit names (the
  radio aliases shown under TGID on the display) and the EMERG and ENC flags. Each line has a
  **DEFAULTS** key, and the defaults are the lines as they were in 0.7.3. The choices are kept in
  this browser.
- Search Columns: a **Scroll speed** choice of Slow, Normal or Fast for the playing line.

### Changed
- Search: the playing line scrolls faster by default: Normal is 50 pixels a second (it was 30,
  which is now Slow). Fast is 75.
- Search: ■ on the playing line now also turns PAUSE on, so playback stops there. LIVE FEED stays
  on and new calls keep stacking in the queue; release PAUSE to play them. Before, the queue and
  live carried on playing after the search results were stopped.
- Search: starting a line (▶ or a double-tap) turns PAUSE off, so after the search results the
  queue and live play on.
- Queue: holds up to 100 calls. Calls that come in while it's full aren't lost: Q shows **100+**,
  and as the queue empties it's topped up, oldest first, from the calls the recorder stored since
  it filled (with talkgroup choices, holds and avoids applied). Before, it had no limit.
- LIVE FEED during a replay from the history no longer turns LIVE FEED off and empties the queue.
  It leaves the history and plays the queue, then live; LIVE FEED stays on (its light turns
  green), and a PAUSE is ended too. Pressed again, LIVE FEED turns off as before.
- Display: a **QUEUE** flag shows while a call that waited in the queue plays, and the Q: count
  blinks while queued calls are playing down.
- Search: each line that starts playing is scrolled to the middle of the results, as the history
  on the main screen does (near the top of the list it can't scroll further). Before, the list
  scrolled only as far as needed to show the line.
- History and Search: the list glides to the playing line instead of jumping: quickly (about a
  quarter second) when you start playback on a line, more slowly (about 0.7 s) as each next call
  starts. Touching or scrolling the list stops the glide.
- Search: the fields on the playing line's scrolling text sit closer together (two spaces instead
  of three). The wider gap before the text repeats is unchanged.

### Fixed
- Search: the playing line no longer draws over the column headings when it scrolls up under them.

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
