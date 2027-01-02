# TRP ScannerPro

Listen to live and recorded calls from [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro) on a phone, tablet or computer. ScannerPro runs inside TRP with listen-only access. Your choices never change what the recorder records.

**[User’s Guide](docs/Users-Guide.md)** · [Install](#install) · [Quick start](#quick-start) · [Screenshots](#screenshots) · [Release notes](CHANGELOG.md)

**New in v1.7.5** — Watch a live receiver spectrum and waterfall in RF Monitor. Choose which encrypted calls play or appear in History, compare site activity and see which duplicate recording played. [Read the release notes](CHANGELOG.md#175).

This progressive web app has been fun to build by nothing more than vibe coding.  I'm not a programmer, so this has been a fun learning project.  It's now at v1.7.5 and pretty feature rich with many bugs squashed!  Please report any obvious bugs and reproducible steps in an issue report and I'll do my best to fix things.  If there's some major feature you can't live without, send those my way as well for me to consider.  Thanks for your support!

<img src="trp-scannerpro/screenshots/main.png" width="310" alt="Default 12 key layout with a bookmarked Fire Dispatch call and green Station 7 backlight">

## Compatibility

- **Recorder** — TRP v0.6.5 or later with Interface API 1. Enable the call store for archive searches. ScannerPro prefers M4A when available and supports WAV.
- **Android** — Tested with Chrome and Firefox. Install from an HTTPS address for a fullscreen app. Plain HTTP creates a shortcut.
- **iPhone and iPad** — In Safari, use **Share → Add to Home Screen**. iOS may suspend playback when locked or in the background. Use Control Center for rotation lock.
- **Desktop** — With a mouse and a window at least 1000 pixels wide, the scanner and History sit side by side. Drag the divider to resize or double-click to reset.

## Install

Choose one method in TRP’s **Interfaces** page. Keep access set to **Listen**.

1. **Store** — Under **Find interfaces**, choose **TRP ScannerPro → Install**.
2. **GitHub** — For a release awaiting store review, choose **Install from GitHub** and enter `MoonFire711/TRP-ScannerPro`.
3. **Manual** — Unzip the [latest release](https://github.com/MoonFire711/TRP-ScannerPro/releases/latest), copy the folder containing `interface.json` to the server and use **Add a folder**. For v1.7.5, run the following from the directory containing the extracted folder.

   ```sh
   scp -r trp-scannerpro-1.7.5 you@your-server:~/trp-scannerpro
   ```

   Alternatively, register the folder with `trunk-pro interface add ~/trp-scannerpro --port 8081` and restart TRP.

Open the address shown by TRP, typically `http://<server-address>:8081/`. Restrict the port to your local network or VPN. Avoid public port forwarding. If using UFW, substitute your own subnet and port in `sudo ufw allow from 10.8.0.0/24 to any port 8081 proto tcp`.

**Updates** — Use **Settings → BACKUP/RESTORE → BACKUP SETTINGS** first. Keep separate copies of `radio-codes.txt` and any server backup outside the interface folder. Use **Update** on the interface card or replace the app files manually. Reload, verify the version at the bottom of Settings and copy the optional files back if needed.

## Quick start

- Tap **LIVE FEED** for new calls. **PAUSE** queues incoming calls. Tap **Q** to see what’s waiting. **CATCH UP** temporarily raises slower speeds to 1.4× and skips the gap between calls. Change speed to leave Catch Up and keep listening in queue order. **LIVE OFF** replaces Q when the feed is off.
- Open **SELECT TG** to choose talkgroups or save scan lists. Use **Show Groups** and **Show Tags** to hide either section. Tap **SEARCH ENABLED CALLS** to search recordings for that selection. Hold a talkgroup to edit its name, flag, tone or backlight. Hold a group or tag to set flags, tones or backlights in bulk.
- Double-tap a History row to replay it. Hold it for Call Details, bookmarks and downloads.
- In **SEARCH → FILTER**, choose a time range and narrow by system, site, voice mode, talkgroup, radio, group, tag or signal. Hold a result to bookmark it, open Call Details, or include or exclude its talkgroup.
- Tap the clock for seven seconds of light. Double-tap it to expand or restore the display. Desktop windows stay upright even when narrow.
- Use **Settings → EDIT KEYS** to arrange keys on a 12, 16 or 20 key layout. Mixed layouts use Unlit while arranging keys. Pick a color under **Additional Keys** to preview your saved mix, tap active keys to recolor them, then **SAVE**. Preview **Dim key colors** in Edit Keys or change it directly in Settings. It applies to every layout.
- Settings shows **SEARCH**, **SELECT TALKGROUPS** and **SIGNALS** only when their matching keys are hidden or absent.
- In **Settings → USER’S GUIDE**, type in **Find in guide** and use the arrows to step through matches. You can also [search the full guide](docs/Users-Guide.md) with Ctrl+F or ⌘F.
- Hold **SIGNALS** to find all calls with a signal. During Search playback, **REPLAY LAST** goes to the previous result.
- Hold **SCAN LISTS** to cycle saved lists and **No list**, which restores the selection you used before loading a list.
- Open **Settings → DISPLAY OPTIONS** or add the **DISPLAY** key. Choose from 23 **Main display items**. **Audio spectrum** replaces the meter or appears behind the text with **Background view**.
- In **Settings → DISPLAY OPTIONS**, check **Hide keys** for more History until reload. On phones, History stays below in portrait and moves to the right in landscape.

## Audio filters

Open **Settings → AUDIO FILTERS → Delay Between Recordings** to choose a minimum gap from 0 to 1,000 ms in 50 ms steps. The default is half a second. Loading time counts toward the gap. Manual playback, skipping and resuming add no delay. Holding **AUDIO FILTERS** leaves the gap unchanged. Backups include this setting.

ScannerPro automatically preloads one call ahead during continuous playback when the next recording has a known length of 30 seconds or less. This can reduce gaps on slow connections. Skipping or changing selections may use data for a recording you never hear. Check **Settings → APP PERFORMANCE** for preloads used, discarded and failed.

Open **Settings → AUDIO FILTERS** while a call plays. Both filters start off. For booming voices, enable **High-pass filter** and try 150 Hz. For hiss, enable **Low-pass filter** and try 2,500 Hz. Raise the high-pass cutoff to reduce more bass or lower the low-pass cutoff to soften more treble.

Add **AUDIO FILTERS** in **Settings → EDIT KEYS**. Tap it to adjust the sound. Hold it to turn the active filters off, then hold again to restore the same filters and cutoffs. The app saves these choices in backups. Both spectrum views reflect your filter changes, even at low volume. Recordings, downloads, signal matching and alert tones stay unchanged.

## Receiver and call activity

- Hold **DISPLAY**, press **R** on desktop or choose **Settings → DISPLAY OPTIONS → RF MONITOR** to see the receiver spectrum and waterfall. Tap **EXPAND** on desktop for a larger graph.
- Tap the connection light for live Recorder Status. Open **SITE ACTIVITY** in TG Stats or Call Details to compare sites. **UNITS** shows radio GPS coordinates when supplied. These features depend on the data available from TRP.
- In **Settings → ENCRYPTED CALLS**, choose automatic playback and History visibility. Tap **SEARCH** beside it for the Encryption filter. ScannerPro uses audio already available from TRP.

## Skip Duplicate Recordings

Enable **Settings → Skip Duplicate Recordings** to play one copy when a dispatch goes out on several talkgroups or several sites record the same talkgroup. Live Feed waits three seconds for copies. Time in the queue counts. Matching uses recording details and can occasionally group unrelated calls. ScannerPro never deletes recordings.

For each talkgroup, ScannerPro compares clean audio duration, bad and lost frames, then signal-to-noise ratio when available. To favor a talkgroup, hold it in **SELECT TG**, check **Prefer when duplicate recordings are detected** and save. After site selection, the longest preferred recording wins, or the longest recording if none are preferred. Ties go to the first received.

For multisite copies of a talkgroup, ScannerPro checks transmission IDs when available. Green **⧉** marks the selected copy and gray **⧉** marks skipped copies in History and Search. Hold a **⧉** row in History to see Call Details, including which site played for a same-talkgroup match. Tap **SEARCH** beside the setting to review or replay the last 100 skipped copies from both types of match this session. See the [User’s Guide](docs/Users-Guide.md#settings) for matching rules and fallback playback.

## Desktop keyboard shortcuts

The desktop browser tab shows the current talkgroup, including any custom name, even in narrow windows. It returns to **TRP ScannerPro** when playback pauses or ends.

For keyboard shortcuts, use a mouse and a window at least 1000 pixels wide. Shortcuts leave typing and focused controls alone.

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

Click the on-screen **LIVE FEED** key while Search is open and playing results to end Search playback and go to queued calls, then live audio. With idle Search or any other panel open, the first click returns to History without changing playback, pause or the queue. Click a panel’s own key again to close it.

Hiding keys in Display Options starts with the display on the left. Pressing K to hide keys starts with the display above History. Drag the divider to resize, use arrow keys when it has focus or double-click to reset. Backups include both divider sizes.

### Background playback

On Android use Home or switch apps to keep listening. Back on the main screen exits. If playback stops, try **Settings → Apps → your browser → Battery → Unrestricted**. This can increase battery use. In Firefox, allow audio and video autoplay for the site.

When you return, ScannerPro checks the recorder connection and retries interrupted downloads. With the call store enabled it can recover missed calls after a longer disconnect.

Lock-screen and headset buttons pause, resume, skip and replay. While active in the background, ScannerPro uses a quiet keep-alive tone on supported browsers. When idle, ScannerPro stops its silent loop and clears the media controls. It stays connected while visible. In the background it can disconnect when idle on supported recorder versions.

## Startup, transcripts and backups

- **Settings → Startup History** loads up to 100 recent calls from enabled talkgroups without playing them. **Start with LIVE FEED on** starts collecting calls after the recorder connects. If your browser requires a tap for audio, incoming calls queue until you tap. Both options default to off.
- **Settings → DISPLAY OPTIONS** controls screen fields and transcript playback. The recorder needs the TRP **Transcribe plugin** configured and enabled for those talkgroups. Read the full text in Call Details or add **Transcript** to History and Search. Each wait starts at the front of the queue. After three confirmed misses on a talkgroup, checks stop until a new transcript arrives. This works even with display and playback waiting turned off. Set **Minimum recording length** to match your plugin so shorter calls play immediately. Tap **SKIP NEXT** while waiting to hear that call immediately.
- Hold **AVOID** for timed options or choose **AVOID Talkgroup** in Call Details. Check remaining time under **AVOIDED TALKGROUPS** in SELECT TG. Tap a duplicate there to clear the avoid. Closing the app clears avoids.
- **Settings → BACKUP/RESTORE** downloads JSON or shares the same data as text. To offer a backup to other devices, place `scannerpro-backup.json` or `scannerpro-backup.txt` beside `index.html` on the recorder. **LOAD FROM SERVER** tries JSON first and uses text only when JSON is missing. Confirm to replace settings and merge bookmarks. Changes do not sync automatically.
- **Privacy** — Anyone who can read the server file can see the full backup, including bookmark details and any Blotter URL. Only host it where everyone with access is trusted.

## Screenshots

[View all screenshots](docs/Screenshots.md) · Examples use simulated calls.

| Audio spectrum in Background view | Night mode with 20 keys |
|---|---|
| ![Spectrum behind the recording details](docs/spectrum-background.png) | ![Night mode and mixed key colors](trp-scannerpro/screenshots/night-mode.png) |

![Desktop scanner with Search open](trp-scannerpro/screenshots/desktop.png)

## How the talkgroup file is used

ScannerPro combines recording metadata with each system’s talkgroup file in TRP
(**Setup → Systems → Talkgroups**, loaded from a Trunk Recorder style `talkgroups.csv` or pasted
from RadioReference). The app never changes that file. These are the columns it uses:

| `talkgroups.csv` column | In the app |
|---|---|
| `Decimal` | The TGID on the display, in the history and on each talkgroup in Select Talkgroups. |
| `Alpha Tag` | The talkgroup's name: the large line on the display, the TG Name column in History and Search, and the name on its Select Talkgroups key and in the Talkgroups filter. Without one, the app shows `TG <number>`, or for a patched call the names of the talkgroups patched into it (`Patch: Fire Dispatch + EMS Tac`). |
| `Category` | **Group** on the display, in Select Talkgroups and in the Groups/Tags/Signals filter. TRP also accepts a CSV header of `Group`. |
| `Tag` | **Tag** follows Group on the display. Select Talkgroups and the Groups/Tags/Signals filter use it for tag choices. |
| `Priority` | `-1` (or any negative number) means TRP ignores the talkgroup, so the app leaves it out of Select Talkgroups, the tag and group keys and the Search lists. |
| `Ignore` | TRP's own column (`x`, `yes`, `1`…): same as `Priority -1`. |
| `Mode` | Capital `E` flags an encrypted talkgroup. **Show Encrypted Talkgroups** controls visibility in Select TG. Playback depends on the audio TRP saved and your Encrypted Calls settings. |
| `Description` | Shown on the main display and in Call Details. A description stored with the call takes priority. |
| `Hex`, `Preferred Site`, `Preferred NAC` | Not used by the app. |

Other things to know:

- Empty Category or Tag cells add no key. When sorting by that field, unclassified talkgroups appear last.
- The same tag or group name on more than one system makes one key that covers all of them.
- Tag and group names must match exactly (letters, spaces and punctuation) to be counted as the
  same, though upper and lower case only change the sort order.
- With TRP’s `recordUnknown` enabled, ScannerPro lists unlisted IDs it hears under **UNKNOWN TALKGROUPS**. Use **Include Unknown Talkgroups** or the optional **UNKNOWN** key to toggle live and queued playback. Hold the key to search the archive. Saved scan lists still require manual updates.
- **PATCHED TALKGROUPS** shows temporary patch IDs even when `recordUnknown` is off. ScannerPro requests active patches only while SELECT TG is open. Without live patch reports it uses the last 30 minutes of recorder traffic.
- Tap a section heading to collapse or expand it. Filtering reveals matches without changing saved folds.
- Search lists configured systems, including disabled systems that may still have recordings.
- TRP sends a changed file (or a talkgroup edited on its page) to the app straight away. Select
  Talkgroups and Search show it the next time you open them.

## The codes file

Tap **CODES** or hold **BLOTTER** if the shortcuts are swapped. Without the dedicated key, hold **LIVE FEED** for Codes, or hold **ROTATE** if the shortcuts are swapped.
Unlock the keys first. The app ships without a codes file.

With two or more named sections, tap **REORDER**, drag the handles and tap **DONE**. Shortcuts and their text move together. Introductory text stays first and the file stays unchanged. Check **Show one section at a time** to switch sections. Otherwise, tap a shortcut to jump, hold to hide or hold a red shortcut to restore it. On desktop, **OPEN IN NEW TAB** opens just the formatted Codes in a separate tab.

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
- Preferences (volume, playback speed, key colors, talkgroup choices) stay in the phone's browser storage.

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
