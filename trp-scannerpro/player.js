import { decodeRecording } from "./recording.js?v=1.7.5-11";

// TRP ScannerPro: one long-lived audio stream for every call.
//
// Firefox on Android (and sometimes Chrome) won't let a page start a *new* sound while the
// screen is off: changing an <audio> element's file and pressing play counts as new.
// So, from the first tap:
//  - one <audio> element (the "anchor") loops an inaudible file while listening.
//    It keeps the browser's media session alive: the lock-screen / always-on-display controls,
//    and Android treating the page as playing media.
//  - each call is fetched, decoded and played through Web Audio, which needs no new start.
// While the app is idle (1.2.0: LIVE FEED off and nothing playing or waiting to play), sleep()
// unloads the anchor and, when hidden, suspends Web Audio, so the phone no longer shows the app as playing media.
// resume() then does nothing; wake() (from a tap, or a call starting) starts both again.
//
// Keep-alive tone (1.2.1): Chrome on Android freezes a page that's out of view and hasn't made a
// sound for about a minute (from Chrome 139), and it counts only sound above about -72 dBFS; the
// anchor (about -90 dB) doesn't count. Frozen, the app stopped playing between calls and the calls
// piled up in the queue. keepAlive(true) plays a 20 Hz tone at about -57 dBFS through Web Audio:
// above Chrome's line, but far too low and too quiet for anyone to hear (20 Hz must be around
// 75 dB SPL to be heard) and below what phone speakers and earbuds reproduce. The app turns it on
// only while it's out of view and not idle, and sleep() turns it off. It's not on the volume.
//
// Playback speed (0.6x to 2x, Settings > Speed): Web Audio can only speed a sound up by raising
// its pitch, so a call played at another speed is first time-stretched (timeStretch below), which
// changes its length but keeps voices at their normal pitch. At 1x the call plays untouched.

const KEEP_HZ = 20;
const KEEP_LEVEL = 0.002; // peak: about -54 dBFS, -57 dBFS RMS (Chrome's line is -72)

// Inspect decoded samples before volume, speed changes or any alert. No threshold:
// even a single nonzero sample in the last channel must preserve the recording.
export function digitallySilent(buf) {
  if (!buf.length || !buf.numberOfChannels) return false;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c);
    for (let i = 0; i < data.length; i++) if (data[i] !== 0) return false;
  }
  return true;
}

export class StreamPlayer extends EventTarget {
  constructor(element, anchorSrc) {
    super();
    this.el = element;
    this.anchorSrc = anchorSrc;
    this.ctx = null;
    this.gain = null;
    this.cutoffs = { highpass: 0, lowpass: 0 };
    this.filters = {};
    this.callInput = null;
    this.leadSrc = null;
    this.src = null; // the AudioBufferSourceNode playing now
    this.token = 0; // bumps on every play/stop, so a late fetch can't start an old call
    this.startCtx = 0; // ctx.currentTime when the call started
    this.offset = 0; // seconds into the call it started at
    this.duration = 0;
    this.playing = false;
    this.lastPos = 0;
    this._volume = 1;
    this._rate = 1; // playback speed
    this.speedNow = 1; // the speed the call playing now started at
    this.audio = null; // only the current call, including a download paused before playback
    this.ahead = null;
    this.preloads = { used: 0, discarded: 0, failed: 0 };
    this.buf = null; // the call as decoded (1x)
    this.stretched = new Map(); // at most one converted speed for the current call
    this.processingBytes = 0;
    this.asleep = false; // sleep() unloads the anchor until wake()
    this.anchorHeld = false; // the anchor is paused for the app's PAUSE
    this.pauseLoop = null;
    this.keepGain = null; // the keep-alive tone's level (1.2.1): 0 when off
    this.keeping = false;
  }

  // A playing <audio> can make Chrome show Pause even when Media Session
  // requests Play. Run the silent loop separately while the scanner is paused.
  // Never pause it while a call plays: Chrome ignores the lock screen's Pause
  // when no <audio> is playing (Web Audio doesn't count).
  syncAnchor(paused) {
    if (!this.ctx || this.asleep) return;
    if (paused && !this.pauseLoop) {
      const loop = this.ctx.createBufferSource();
      loop.buffer = this.ctx.createBuffer(1, 8000 * 30, 8000);
      loop.loop = true;
      loop.connect(this.ctx.destination);
      loop.start();
      this.pauseLoop = loop;
      this.onBufferChange?.();
    } else if (!paused) this.stopPauseLoop();
    if (paused === this.anchorHeld) return;
    this.anchorHeld = paused;
    if (paused) this.el.pause();
    else this.resume();
  }

  stopPauseLoop() {
    if (!this.pauseLoop) return;
    this.pauseLoop.stop();
    this.pauseLoop.disconnect();
    this.pauseLoop = null;
  }

  /** The keep-alive tone (1.2.1) on or off. Needs the stream started (a tap). */
  keepAlive(on) {
    on = !!on && !!this.ctx && !this.asleep;
    if (on === this.keeping) return;
    this.keeping = on;
    if (!this.ctx) return;
    if (!this.keepGain) {
      const osc = this.ctx.createOscillator();
      osc.frequency.value = KEEP_HZ;
      this.keepGain = this.ctx.createGain();
      this.keepGain.gain.value = 0;
      osc.connect(this.keepGain);
      this.keepGain.connect(this.ctx.destination); // straight out: not on the volume or MUTE
      osc.start();
    }
    // A slow fade in and out, so it starts and stops without a click.
    this.keepGain.gain.setTargetAtTime(on ? KEEP_LEVEL : 0, this.ctx.currentTime, 0.1);
  }

  /** Release media while idle. Keep foreground key beeps and tone previews available. */
  sleep(suspend = true) {
    this.preload(null);
    this.stopPauseLoop();
    this.anchorHeld = false;
    if (!this.ctx) return;
    this.keepAlive(false);
    if (!this.asleep) {
      this.asleep = true;
      this.dispatchEvent(new Event("sleep"));
    }
    if (!this.el.paused) this.el.pause();
    // Unloaded, not just paused: iOS keeps a paused element's Now Playing card (lock screen and
    // Control Center) until its source goes.
    if (this.el.getAttribute("src")) {
      this.el.removeAttribute("src");
      this.el.load();
    }
    if (suspend && this.ctx.state === "running") this.ctx.suspend().catch(() => {});
  }

  /** Start the stream again after sleep() (inside a tap, so the browser allows it). */
  wake() {
    if (this.ctx && !this.el.getAttribute("src")) this.el.src = this.anchorSrc; // unloaded by sleep()
    if (this.asleep) {
      this.asleep = false;
      this.dispatchEvent(new Event("wake"));
    }
    return this.resume();
  }

  /** While asleep: Web Audio alone, for a key beep (the anchor and the media session stay off). */
  wakeBeeps() {
    if (this.ctx && this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }

  /** True once a tap has started the stream. */
  get unlocked() {
    return !!this.ctx;
  }

  /** Must run inside a tap: makes the stream and starts the element on it. */
  unlock(idle = false) {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this._volume;
      this.gain.connect(this.ctx.destination);
      this._routeCalls();
      this.el.loop = true;
      if (idle) this.sleep(false);
      else this.el.src = this.anchorSrc;
    }
    return this.resume();
  }

  // Zero bypasses a filter. Changing the cutoff keeps the current source and its playback position.
  setCallFilters(highpass, lowpass) {
    const reroute = !!highpass !== !!this.cutoffs.highpass || !!lowpass !== !!this.cutoffs.lowpass;
    this.cutoffs = { highpass, lowpass };
    if (!this.ctx) return;
    if (reroute) return this._routeCalls();
    for (const [type, hz] of Object.entries(this.cutoffs)) {
      if (hz) this.filters[type].frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.01);
    }
  }

  // Tap the last active call filter before volume and alerts. No extra processing
  // node is needed, and moving a cutoff leaves the connection intact.
  setSpectrumAnalyser(analyser) {
    const output = this.cutoffs.lowpass ? this.filters.lowpass :
      this.cutoffs.highpass ? this.filters.highpass : this.src;
    if (this.spectrumTap) this.spectrumTap.disconnect(this.spectrumAnalyser);
    this.spectrumAnalyser = analyser;
    this.spectrumTap = analyser && this.src ? output : null;
    this.spectrumTap?.connect(analyser);
  }

  _routeCalls() {
    const analyser = this.spectrumAnalyser;
    if (analyser) this.setSpectrumAnalyser(null);
    if (this.src) this.src.disconnect(this.callInput);
    for (const filter of Object.values(this.filters)) filter.disconnect();
    this.callInput = this.gain;
    // Build backwards from the volume control. Alerts connect directly to gain.
    for (const type of ["lowpass", "highpass"]) {
      const hz = this.cutoffs[type];
      if (!hz) continue;
      const filter = this.filters[type] ??= this.ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = -3.0103; // Butterworth response, Web Audio uses dB for these filter types.
      filter.frequency.cancelScheduledValues(0);
      filter.frequency.value = hz;
      filter.connect(this.callInput);
      this.callInput = filter;
    }
    if (this.src) this.src.connect(this.callInput);
    if (analyser) this.setSpectrumAnalyser(analyser);
  }

  /** Wake the stream (after the system paused it, or the screen came back). */
  resume() {
    if (!this.ctx || this.asleep) return Promise.resolve(false);
    const a = this.ctx.state !== "running" ? this.ctx.resume() : Promise.resolve();
    const b = this.el.paused && !this.anchorHeld ? this.el.play() : Promise.resolve();
    return Promise.all([a, b]).then(
      () => true,
      () => false
    );
  }

  get running() {
    return !!this.ctx && this.ctx.state === "running" && !this.el.paused;
  }

  set volume(v) {
    this._volume = v;
    if (this.gain) this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  get rate() {
    return this._rate;
  }

  /** Playback speed. A call playing now carries on from the same spot at the new speed. */
  set rate(r) {
    r = Number(r) || 1;
    if (r === this._rate) return;
    const pos = this.playing ? this.position : null;
    this._rate = r;
    if (!this.stretched.has(r)) this.stretched.clear();
    if (pos === null || !this.buf || !this.src) return;
    const leadEnd = this.startCtx;
    this._releaseSource("src");
    try {
      this._start(this.token, pos, leadEnd);
    } catch (err) {
      this.stop();
      this.dispatchEvent(Object.assign(new Event("error"), {detail:err}));
    }
  }

  // A source is single-use. Pause and speed changes can still reuse its decoded audio.
  _releaseSource(key, ended = false) {
    const source = this[key];
    if (!source) return;
    if (key === "src" && this.spectrumAnalyser) this.setSpectrumAnalyser(null);
    this[key] = null;
    source.onended = null;
    if (!ended) {
      try { source.stop(); } catch { /* not started or already stopped */ }
    }
    source.disconnect();
    if (key === "src") this.dispatchEvent(new Event("sourcechange"));
  }

  /** Seconds into the call playing (or where it stopped), in the call's own time (1x). */
  get position() {
    if (!this.playing) return this.lastPos;
    return Math.min(this.duration, this.offset + Math.max(0, this.ctx.currentTime - this.startCtx) * this.speedNow);
  }

  // Fill the final AudioBuffer directly. A single scheduled source keeps playback
  // continuous even if the browser suspends JavaScript while the phone is locked.
  _bufferFor(rate) {
    const cached = this.stretched.get(rate);
    if (cached) return cached;
    this.stretched.clear();
    if (rate === 1) return this.buf;
    const {numberOfChannels, sampleRate, length} = this.buf;
    const channels = Array.from({length:numberOfChannels}, (_, i) => this.buf.getChannelData(i));
    const output = this.ctx.createBuffer(numberOfChannels, Math.max(1, Math.round(length / rate)), sampleRate);
    const dest = channels.map((_, i) => output.getChannelData(i));
    this.stretched.set(rate, output);
    try {
      timeStretch(channels, sampleRate, rate, dest, bytes => {
        this.processingBytes = bytes;
        this.onBufferChange?.();
      });
    } catch (err) {
      this.stretched.clear();
      throw err;
    } finally {
      this.processingBytes = 0;
    }
    return output;
  }

  /** Start at the original call position, after any scheduled alert. */
  _start(token, at, earliest = 0) {
    const rate = this._rate;
    const src = this.ctx.createBufferSource();
    src.buffer = this._bufferFor(rate);
    this.src = src;
    this.onBufferChange?.();
    src.connect(this.callInput ?? this.gain);
    src.onended = () => {
      if (token !== this.token || this.src !== src) return; // stopped or replaced
      this.playing = false;
      this.lastPos = this.duration;
      this._releaseSource("src", true);
      this._releaseSource("leadSrc");
      this._releaseAudio();
      this.dispatchEvent(new Event("ended"));
    };
    this.offset = Math.min(at, Math.max(0, this.duration - 0.05));
    this.speedNow = rate;
    this.startCtx = Math.max(this.ctx.currentTime, earliest);
    src.start(this.startCtx, Math.min(this.offset / rate, Math.max(0, src.buffer.duration - 0.05)));
    this.playing = true;
    this.dispatchEvent(new Event("sourcechange"));
  }

  _releaseAudio() {
    this.audio?.controller?.abort();
    this.audio = null;
    this.buf = null;
    this.stretched.clear();
  }

  // A speculative request never owns a source or sends playback events.
  // Keep a failed URL until the choice changes so redraws cannot retry it.
  preload(url) {
    if (this.ahead?.url === url) return;
    const old = this.ahead;
    this.ahead = null;
    if (old && !old.failed) {
      old.controller?.abort();
      this.preloads.discarded++;
    }
    if (!url || !this.ctx || this.asleep || !this.playing) return;
    const audio = this.ahead = { url, speculative:true, controller:new AbortController() };
    audio.ready = this._loadAudio(audio).then(buf => {
      if (!buf || (this.ahead !== audio && this.audio !== audio)) return null;
      // Once promoted, the normal player owns the buffer. Otherwise bound
      // retained memory even when recorder duration or channel data was wrong.
      if (this.ahead === audio && (buf.duration > 30 || audio.decodedBytes > 8 * 1024 * 1024)) {
        this.ahead = {url, failed:true};
        this.preloads.discarded++;
        return null;
      }
      audio.silent = digitallySilent(buf);
      return buf;
    }).catch(() => {
      if (this.ahead === audio || this.audio === audio) {
        audio.failed = true;
        this.preloads.failed++;
      }
      return null;
    });
  }

  // Stopping or skipping must release a pending wait as well as invalidate its token.
  endDelay() {
    this.earliestMs = 0;
    this.finishDelay?.();
  }

  async _loadAudio(audio) {
    const { signal } = audio.controller;
    try {
      const decoded = await decodeRecording(this.ctx, audio.url, signal);
      if (decoded && (this.audio === audio || this.ahead === audio)) {
        audio.decodedBytes = decoded.length * decoded.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
        this.onBufferChange?.();
      }
      return decoded;
    } catch (err) {
      // A failed load during PAUSE must be retried on resume.
      if (this.audio === audio && !audio.speculative) this.audio = null;
      throw err;
    } finally {
      audio.controller = null;
    }
  }

  /**
   * Fetch, decode and play `url` from `at` seconds. Fires "ended", "silent" or "error". `lead`: an alert
   * tone (AudioBuffer) played first, at the same volume; the call starts as it ends.
   */
  async play(url, at = 0, lead = null, skipSilent = false, earliestMs = 0) {
    if (this.asleep) this.wake(); // before any wait, so it's still inside the tap that asked
    const next = this.ahead;
    if (next?.url === url) this.ahead = null;
    this.stop({ keepAudio: this.audio?.url === url });
    if (!this.audio && next?.url === url && !next.failed) this.audio = next;
    const token = ++this.token;
    this.earliestMs = earliestMs;
    this.lastPos = at;
    if (!this.ctx) {
      this.dispatchEvent(new Event("blocked"));
      return;
    }
    try {
      // PAUSE and resume share one download and decode, even on a slow connection.
      let buf;
      if (this.audio?.speculative) {
        const audio = this.audio;
        buf = await audio.ready;
        if (token !== this.token) return;
        if (buf) {
          audio.speculative = false;
          this.preloads.used++;
        } else this.audio = null; // retry once via the normal loading and error path
      }
      if (!this.audio) {
        this.audio = { url, controller: new AbortController() };
        this.audio.ready = this._loadAudio(this.audio);
      }
      buf ??= await this.audio.ready;
      if (token !== this.token) return;
      // Search also indexes manual plays and calls heard with skipping off.
      this.audio.silent ??= digitallySilent(buf);
      if (skipSilent && this.audio.silent) {
        this._releaseAudio();
        this.dispatchEvent(new Event("silent"));
        return;
      }
      const remaining = this.earliestMs - Date.now();
      if (remaining > 0) {
        await new Promise(resolve => {
          const timer = setTimeout(() => this.endDelay(), remaining);
          this.finishDelay = () => {
            clearTimeout(timer);
            this.finishDelay = null;
            resolve();
          };
        });
        if (token !== this.token) return;
      }
      this.resume();
      this.buf = buf;
      this.duration = buf.duration;
      // Finish processing before the alert starts, so a slow conversion
      // cannot leave silence between the alert and the voice.
      let earliest = 0;
      if (lead) {
        this._bufferFor(this._rate);
        const t = this.ctx.createBufferSource();
        t.buffer = lead;
        this.leadSrc = t;
        t.onended = () => {
          if (this.leadSrc === t) this._releaseSource("leadSrc", true);
        };
        t.connect(this.gain);
        const when = this.ctx.currentTime;
        t.start(when);
        earliest = when + lead.duration;
      }
      this._start(token, at, earliest);
      this.dispatchEvent(Object.assign(new Event("playing"), { silent: this.audio.silent }));
    } catch (err) {
      if (token !== this.token) return;
      this.stop();
      this.dispatchEvent(Object.assign(new Event("error"), { detail: err }));
    }
  }

  /** Stop the call playing; returns where it was. */
  stop({ keepAudio = false, keepAhead = false } = {}) {
    const pos = this.position;
    this.token++;
    this.endDelay();
    if (!keepAhead) this.preload(null);
    this._releaseSource("leadSrc");
    this._releaseSource("src");
    this.playing = false;
    this.lastPos = pos;
    if (!keepAudio) this._releaseAudio();
    return pos;
  }
}

/**
 * Time-stretch audio without changing its pitch (WSOLA: overlapping 30 ms slices of the call,
 * each nudged up to 8 ms to line up with the one before, so voices stay smooth).
 * @param {Float32Array[]} chans  one array per channel
 * @param {number} sr  sample rate
 * @param {number} rate  speed: 2 = twice as fast (half as long), 0.5 = half speed
 * @param {Float32Array[]} [dest] zeroed output channels
 * @param {(bytes:number)=>void} [onWorkspace] temporary typed-array allocation
 * @returns {Float32Array[]}
 */
export function timeStretch(chans, sr, rate, dest, onWorkspace) {
  const len = chans[0].length;
  const outLen = Math.max(1, Math.round(len / rate));
  const N = Math.max(16, Math.round(0.03 * sr) & ~1); // slice length
  const Hs = N / 2; // slices land every half slice (Hann windows add up to 1)
  const Ha = Hs * rate; // and are taken from every Ha samples of the call
  const tol = Math.max(1, Math.round(0.008 * sr));
  const D = Math.max(1, Math.round(sr / 4000)); // coarse search on every D-th sample
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  // Half-overlap repeats the same weights every hop after the first.
  const norm = new Float32Array(Hs);
  for (let i = 0; i < Hs; i++) norm[i] = win[i + Hs] + win[i];

  // A rolling guide spans five seconds of INPUT on long, speed-adjusted
  // calls. Keep the WSOLA phase, overlap and previous alignment across
  // boundaries. Padding includes both searches and the preceding slice.
  const span = rate !== 1 && len > 30 * sr ? 5 * sr : len;
  const pad = tol + N + D;
  // Below 1x, the previous slice's natural continuation can run up to
  // one extra hop beyond the right edge of the next alignment search.
  const extra = span < len && rate < 1 ? Hs : 0;
  const guide = new Float32Array(span + 2 * pad + extra);
  const coarse = new Float32Array(Math.ceil(guide.length / D));
  let mono, lowr;
  onWorkspace?.(win.byteLength + norm.byteLength + guide.byteLength + coarse.byteLength);
  const Nd = Math.floor(N / D);
  const out = dest ?? chans.map(() => new Float32Array(outLen));
  let prev = 0, origin = -Infinity;
  for (let k = 0, o = 0; o < outLen; k++, o += Hs) {
    const ideal = Math.round(k * Ha);
    if (ideal >= origin + span) {
      // Align down to keep the 4 kHz guide on the original sample grid.
      origin = Math.floor(ideal / D) * D;
      const start = Math.max(0, origin - pad);
      const end = Math.min(len, origin + span + pad + extra);
      mono = guide.subarray(0, len - origin + 2 * pad);
      lowr = coarse.subarray(0, Math.ceil(mono.length / D));
      mono.fill(0);
      for (const c of chans) {
        for (let i = start, j = start - origin + pad; i < end; i++, j++) mono[j] += c[i] / chans.length;
      }
      for (let i = 0, j = 0; i < mono.length; i += D, j++) lowr[j] = mono[i];
    }
    let src = ideal;
    if (k > 0) {
      const want = prev + Hs + pad - origin; // what would follow the last slice naturally (padded index)
      const lo = Math.max(-tol, -ideal);
      // coarse: every D-th lag on the 4 kHz copy
      let best = 0,
        bestV = -Infinity;
      const w0 = Math.round(want / D);
      for (let d = lo; d <= tol; d += D) {
        const b0 = Math.round((ideal + d + pad - origin) / D);
        let v = 0;
        for (let i = 0; i < Nd; i++) v += lowr[w0 + i] * lowr[b0 + i];
        if (v > bestV) (bestV = v), (best = d);
      }
      // fine: each lag next to the coarse pick, on every 4th sample at the full rate
      if (D > 1) {
        const c0 = best;
        bestV = -Infinity;
        for (let d = Math.max(lo, c0 - D + 1); d <= Math.min(tol, c0 + D - 1); d++) {
          const b0 = ideal + d + pad - origin;
          let v = 0;
          for (let i = 0; i < N; i += 4) v += mono[want + i] * mono[b0 + i];
          if (v > bestV) (bestV = v), (best = d);
        }
      }
      src = ideal + best;
    }
    const count = Math.min(N, outLen - o, len - src);
    for (let c = 0; c < chans.length; c++) {
      const x = chans[c], y = out[c];
      for (let i = 0; i < count; i++) y[o + i] += x[src + i] * win[i];
      // Only the first half is final. The following slice will add to the tail.
      const weights = k ? norm : win;
      for (let i = 0; i < Hs && o + i < outLen; i++) {
        if (weights[i] > 1e-3) y[o + i] /= Math.max(weights[i], 0.5);
      }
    }
    prev = src;
  }
  return out;
}
