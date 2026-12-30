# TRP ScannerPro

Listen to live and recorded calls from [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro) on a phone, tablet or computer. ScannerPro runs inside TRP with listen-only access. Your choices never change what the recorder records.

**[User’s Guide](docs/Users-Guide.md)** · [Install](#install) · [Quick start](#quick-start) · [Screenshots](#screenshots) · [Release notes](CHANGELOG.md)

**New in v1.6.7** — Monitor unknown talkgroups, see active patches and fold sections in SELECT TG. Search can find unknown talkgroups or exclude patched calls, and loads automatically when TRP connects.

This progressive web app has been fun to build by nothing more than vibe coding.  I'm not a programmer, so this has been a fun learning project.  After 3 weeks of working on it, it's now at v1.6.7 and pretty feature rich with many bugs squashed!  Please report any obvious bugs and reproducible steps in an issue report and I'll do my best to fix things.  If there's some major feature you can't live without, send those my way as well for me to consider.  Thanks for your support!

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
3. **Manual** — Unzip the [latest release](https://github.com/MoonFire711/TRP-ScannerPro/releases/latest), copy the folder containing `interface.json` to the server and use **Add a folder**. For v1.6.7, run the following from the directory containing the extracted folder.

   ```sh
   scp -r trp-scannerpro-1.6.7 you@your-server:~/trp-scannerpro
   ```

   Alternatively, register the folder with `trunk-pro interface add ~/trp-scannerpro --port 8081` and restart TRP.

Open the address shown by TRP, typically `http://<server-address>:8081/`. Restrict the port to your local network or VPN. Avoid public port forwarding. If using UFW, substitute your own subnet and port in `sudo ufw allow from 10.8.0.0/24 to any port 8081 proto tcp`.

**Updates** — Use **Settings → BACKUP/RESTORE → BACKUP SETTINGS** first. Keep separate copies of `radio-codes.txt` and any server backup outside the interface folder. Use **Update** on the interface card or replace the app files manually. Reload, verify the version at the bottom of Settings and copy the optional files back if needed.

## Quick start

- Tap **LIVE FEED** for new calls. **PAUSE** queues incoming calls. Tap **Q** to see what’s waiting. **CATCH UP** temporarily raises slower speeds to 1.4×. **LIVE OFF** replaces Q when the feed is off.
- Open **SELECT TG** to choose talkgroups or save scan lists. Tap **SEARCH CALLS FOR ENABLED** to search recordings for that selection. Hold a talkgroup to edit its name, flag, tone or backlight.
- Double-tap a History row to replay it. Hold it for Call Details, bookmarks and downloads.
- In **SEARCH → FILTER**, choose a time range and narrow by system, site, voice mode, talkgroup, radio, group, tag or signal. Hold a result to bookmark it, open Call Details, or include or exclude its talkgroup.
- Tap the clock for seven seconds of light. Double-tap it to expand or restore the display. Desktop windows stay upright even when narrow.
- Use **Settings → EDIT KEYS** to arrange keys on a 12, 16 or 20 key layout. Mixed layouts use Unlit while arranging keys. Pick a color under **Additional Keys** to preview your saved mix, tap active keys to recolor them, then **SAVE**. Preview **Dim key colors** in Edit Keys or change it directly in Settings. It applies to every layout.
- Settings shows **SEARCH**, **SELECT TALKGROUPS** and **SIGNALS** only when their matching keys are hidden or absent.
- In **Settings → USER’S GUIDE**, type in **Find in guide** and use the arrows to step through matches. You can also [search the full guide](docs/Users-Guide.md) with Ctrl+F or ⌘F.
- Hold **SIGNALS** to find all calls with a signal. During Search playback, **REPLAY LAST** goes to the previous result.
- Hold **SCAN LISTS** to cycle saved lists and **No list**, which restores the selection you used before loading a list.
- In **Settings → DISPLAY OPTIONS**, check **Hide keys** for more History until reload. On phones, History stays below in portrait and moves to the right in landscape.

## Skip duplicate recordings

Enable **Settings → Skip duplicate recordings** to compare incoming Live Feed calls for three seconds. Time already spent in the queue counts. Matching uses recording details and can occasionally group unrelated calls. ScannerPro never deletes recordings.

Hold a talkgroup in **SELECT TG**, check **Prefer when duplicate recordings are detected** and save. The longest preferred copy wins. With no preferred match, the longest copy wins. Ties go to the first received.

Look for **⧉** in History or Call Details. Tap **SEARCH** beside the setting to review the last 100 skipped copies this session. See the [User’s Guide](docs/Users-Guide.md) for matching rules and fallback playback.

## Desktop keyboard shortcuts

Use a mouse and a window at least 1000 pixels wide. Shortcuts leave typing and focused controls alone.

| Key | Action |
| --- | --- |
| Enter / Return | LIVE FEED. In Search, toggle collection without interrupting Search playback. Turning it off clears the queue. |
| P or Space | Pause or resume |
| ← / → | Replay last / skip next |
| ↑ / ↓ | Increase / decrease speed by 0.2× |
| S / T / C | Toggle or switch between Search, Select Talkgroups and Codes |
| Esc / H | Back one level / return to History |
| F | Toggle filters in Search or switch the main display in and out of full screen elsewhere |
| K / R | Hide or show keys / move the display above or left of History while keys are hidden |
| N | Toggle night mode |
| M / A | Mark or unmark the call / avoid or unavoid its talkgroup |
| L | Cycle scan lists, including No list |

Click the on-screen **LIVE FEED** key while Search is open and playing results to end Search playback and go to queued calls, then live audio. With idle Search or any other panel open, the first click returns to History without changing playback, pause or the queue. Click a panel’s own key again to close it.

Each time you hide keys, the display starts on the left. Drag the divider to resize, use arrow keys when it has focus or double-click to reset. Backups include both divider sizes.

### Background playback

On Android use Home or switch apps to keep listening. Back on the main screen exits. If playback stops, try **Settings → Apps → your browser → Battery → Unrestricted**. This can increase battery use. In Firefox, allow audio and video autoplay for the site.

When you return, ScannerPro checks the recorder connection and retries interrupted downloads. With the call store enabled it can recover missed calls after a longer disconnect.

Lock-screen and headset buttons pause, resume, skip and replay. While active in the background, ScannerPro uses a quiet keep-alive tone on supported browsers. When idle, ScannerPro stops its silent loop and clears the media controls. It stays connected while visible. In the background it can disconnect when idle on supported recorder versions.

## Startup, transcripts and backups

- **Settings → Startup History** loads up to 100 recent calls from enabled talkgroups without playing them. **Start with LIVE FEED on** starts collecting calls after the recorder connects. If your browser requires a tap for audio, incoming calls queue until you tap. Both options default to off.
- **Settings → DISPLAY OPTIONS** controls screen fields and transcript playback. The recorder needs the TRP **Transcribe plugin** configured and enabled for those talkgroups. Read the full text in Call Details or add **Transcript** to History and Search. Each wait starts at the front of the queue. After three full waits with successful checks but no transcript for a talkgroup, waits stop until a new transcript appears. Set **Minimum recording length** to match your plugin so shorter calls play immediately. Tap **SKIP NEXT** while waiting to hear that call immediately.
- Hold **AVOID** for timed options. Check remaining time under **AVOIDED TALKGROUPS** in SELECT TG. Tap a duplicate there to clear the avoid. Closing the app clears avoids.
- **Settings → BACKUP/RESTORE** downloads JSON or shares the same data as text. To offer a backup to other devices, place `scannerpro-backup.json` or `scannerpro-backup.txt` beside `index.html` on the recorder. **LOAD FROM SERVER** tries JSON first and uses text only when JSON is missing. Confirm to replace settings and merge bookmarks. Changes do not sync automatically.
- **Privacy** — Anyone who can read the server file can see the full backup, including bookmark details and any Blotter URL. Only host it where everyone with access is trusted.

## Screenshots

All examples use simulated calls.

| Recorder status | Recording quality | Key colors |
|---|---|---|
| ![Connection, last recording and warnings](docs/recorder-status.png) | ![Lost frames and estimated audio gaps](docs/recording-quality.png) | ![Color choices in Edit Keys](docs/key-colors.png) |

| App performance | Live Feed queue limits |
|---|---|
| ![Page element counts and activity graph](docs/performance.png) | ![Maximum queue age and size in Settings](docs/queue-limits.png) |

| Startup display | Find in guide |
|---|---|
| ![Version and LIVE OFF at startup](docs/startup.png) | ![Finding the Transcribe plugin requirement](docs/guide-search.png) |

| Display and transcript options | Backup and restore |
|---|---|
| ![Display options](docs/display-options.png) | ![Backup and restore choices](docs/backup-restore.png) |

| Skip duplicate recordings | Select Talkgroups | Preferred talkgroup |
|---|---|---|
| ![Duplicate setting and Search shortcut](docs/duplicates.png) | ![Select Talkgroups](trp-scannerpro/screenshots/select.png) | ![Preferred copy in the talkgroup editor](trp-scannerpro/screenshots/talkgroup.png) |

| Mixed colors on the Default 20 key layout | Signal settings |
|---|---|
| ![Night mode with 20 mixed-color keys](trp-scannerpro/screenshots/night-mode.png) | ![Signal order and backlight swatches](trp-scannerpro/screenshots/signals.png) |

| On a computer: the desktop layout, with Search on the right finding a talkgroup's patched calls |
|---|
| ![Desktop layout](trp-scannerpro/screenshots/desktop.png) |

| Search result options | Saved searches |
|---|---|
| ![Mark a recording, open details or filter by talkgroup](docs/result-options.png) | ![Reorder saved searches and update filters](docs/saved-searches.png) |

| Search → System / Site | Settings → Skip Silent Recordings → Search |
| --- | --- |
| ![Voice mode beside Clear](docs/voice-mode.png) | ![24-hour scan choices and data warning](docs/silent-scan.png) |

| Signal search | Enabled talkgroups | Download and share |
|---|---|---|
| ![Signal filter and last 30 days](docs/search-signals.png) | ![Talkgroups filter](docs/search-talkgroups.png) | ![Selected recordings](docs/search-downloads.png) |

| Edit Keys | Group Edit |
|---|---|
| ![Default 16 key layout](docs/button-layout.png) | ![Editing two talkgroups](docs/group-edit.png) |

### More room for History with keys hidden

![Desktop display above History](docs/desktop-history.png)

![Landscape phone with History on the right](docs/landscape-history.png)

### Full-screen display

![Expanded landscape display](docs/landscape.png)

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
| `Mode` | A mode with a capital `E` (`E`, `DE`, `TE`) is encrypted, which TRP doesn't record unless `recordEncrypted` is on. Unless it is, the app leaves those talkgroups out too. `De` and `Te` (encrypted only sometimes) are recorded and listed. Search skips encrypted calls unless TRP marks them decrypted. |
| `Description` | Shown on the main display and in Call Details. A description stored with the call takes priority. |
| `Hex`, `Preferred Site`, `Preferred NAC` | Not used by the app. |

Other things to know:

- Empty Category or Tag cells add no key. When sorting by that field, unclassified talkgroups appear last.
- The same tag or group name on more than one system makes one key that covers all of them.
- Tag and group names must match exactly (letters, spaces and punctuation) to be counted as the
  same, though upper and lower case only change the sort order.
- With TRP’s `recordUnknown` enabled, ScannerPro lists unlisted IDs it hears under **UNKNOWN TALKGROUPS**. Use **Unknown Talkgroups Included** or the optional **UNKNOWN** key to toggle live and queued playback. Hold the key to search the archive. Saved scan lists still require manual updates.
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
