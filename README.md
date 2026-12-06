# TRP ScannerPro

A handheld-scanner style player for phones, made for [Trunk Recorder Pro](https://github.com/TrunkRecorder/trunk-recorder-pro)
(built for v0.6.5). It runs as an **Interface** inside Trunk Recorder Pro, so there's nothing
extra to install on the server and no ads or outside services.

![Main screen](trp-scannerpro/screenshots/main.png)

Its layout and feature set take their lead from [Rdio Scanner](https://github.com/chuot/rdio-scanner)
by Chrystian Huot: live feed, hold, avoid, replay, talkgroup selection and search. TRP ScannerPro
shares no code with Rdio Scanner. It's a separate app written for Trunk Recorder Pro's interface API.

## Compatibility

TRP ScannerPro was originally built for and tested with **Trunk Recorder Pro v0.6.5**. Trunk
Recorder Pro is still in active development, so a later release may change something this app
relies on. The app may be updated from time to time when that happens. If something stops working
after a Trunk Recorder Pro update, please [open an issue](https://github.com/MoonFire711/TRP-ScannerPro/issues).

## Features

- An LCD-style display: 24-hour clock, system, tag, talkgroup name, TGID, unit ID, frequency, talk
  time and a Q:count of waiting calls. It lights up during a call.
- A history of the last 50 calls. Double-tap a line to play it again.
- Keys: LIVE FEED, HOLD SYS, HOLD TG, REPLAY LAST, SKIP NEXT, AVOID, PAUSE, SELECT TG, SEARCH,
  ROTATE, VOL − and VOL +, with red/green status lights.
- Key styles: glowing orange (default), green, blue, cyan or red, or classic oval, chosen in ⚙ Menu.
- Search by date, system, talkgroup, tag, group, unit, length, emergency and encrypted. Results
  update as you change the filters, and playback runs on through newer results, then the queue,
  then live.
- Keeps playing with the screen off on Android (Chrome and Firefox), with next/previous on the
  lock screen.
- Portrait lock and fullscreen on phones. ROTATE cycles portrait, landscape and auto.

| Search | Classic keys |
|---|---|
| ![Search](trp-scannerpro/screenshots/search.png) | ![Classic keys](trp-scannerpro/screenshots/classic-keys.png) |

## Install

You need a running Trunk Recorder Pro (v0.6.5 or later) with its call store turned on, so that
Search can look back through recordings.

**Easiest:** in TRP's web page (port 8080), open **Interfaces → Install from GitHub…** and enter
`MoonFire711/TRP-ScannerPro`. TRP downloads the latest release, checks it and serves it on its own
port with listen access. Then skip to step 3.

**By hand:**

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

**Updating:** copy the new files over the old ones and reload the page. TRP reads interface files
from disk on every request, so no restart is needed. The version shows next to the name at the top.

## Using it

The app opens with **LIVE FEED off**. Your first tap turns on sound (and, on phones, fullscreen and
the portrait lock), which browsers only allow after a tap.

| Key | What it does |
|---|---|
| LIVE FEED (light) | Green: new recordings are queued and played in order. Red: nothing new is queued unless PAUSE is on. Turned back on, calls stacked during PAUSE play first. |
| HOLD SYS / HOLD TG (lights) | Only the system or talkgroup on screen plays. Other calls are dropped. Press again to release. |
| REPLAY LAST | Restarts the current call. Press again quickly to step further back. |
| SKIP NEXT | Ends the current call and plays the next one. |
| AVOID (light) | Skips the talkgroup on screen until the app is closed. Press again to allow it. Hold for about half a second to clear every avoid. |
| PAUSE (light) | Stops mid-call while the queue keeps filling. Press again to carry on where it stopped. |
| SELECT TG | Turns talkgroups on or off for playback on this phone. Only talkgroups TRP records are listed. Choices are remembered. |
| SEARCH | Filters update the results as you change them. ▶ or a double-tap plays a line, then newer results, then calls queued since Search opened, then live. The playing line scrolls so you can read all of it. |
| ROTATE | PORTRAIT → LANDSCAPE → AUTO. Phones only. |
| VOL − / VOL + | 16 steps. |
| ⚙ Menu | Volume, key style (five glowing colours or classic oval), key beeps, keep the screen on (HTTPS only), fullscreen, version and connection info. |

The Android back button or back swipe closes Search, Select TG and Menu. Encrypted calls with no
usable audio are skipped. Lock-screen and headset next/previous buttons work as SKIP and REPLAY.

**Screen off (Android):** for playback to keep going with the screen off, set your browser's
battery use to **Unrestricted**: Android **Settings → Apps →** your browser (Chrome or Firefox)
**→ Battery → Unrestricted**. The exact menu names vary a little between phone makers. Without
this, Android may stop the browser a short while after the screen turns off. In Firefox, also allow
autoplay for the site: tap the icon left of the address → **Autoplay** → **Allow audio and video**.

## Security

- Listen-only access: the app can't change TRP's settings or recording.
- Everything from the recorder is escaped before it's shown. No outside scripts, fonts, analytics
  or ads, and nothing is sent anywhere except to your own recorder.
- Preferences (volume, key style, talkgroup choices) stay in the phone's browser storage.

## Releasing (for maintainers)

Pushing a tag `v<version>` that matches `trp-scannerpro/interface.json`'s version runs
`.github/workflows/release.yml` (TRP's interface template workflow). It builds the zip,
screenshots and `SHA256SUMS` that TRP's installer and interface store expect.

## Development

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
