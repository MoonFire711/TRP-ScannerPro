// TRP ScannerPro: one long-lived audio stream for every call.
//
// Firefox on Android (and sometimes Chrome) won't let a page start a *new* sound while the
// screen is off: changing an <audio> element's file and pressing play counts as new.
// So, from the first tap:
//  - one <audio> element (the "anchor") loops an inaudible file and never changes or stops.
//    It keeps the browser's media session alive: the lock-screen / always-on-display controls,
//    and Android treating the page as playing media.
//  - each call is fetched, decoded and played through Web Audio, which needs no new start.

export class StreamPlayer extends EventTarget {
  constructor(element, anchorSrc) {
    super();
    this.el = element;
    this.anchorSrc = anchorSrc;
    this.ctx = null;
    this.gain = null;
    this.src = null; // the AudioBufferSourceNode playing now
    this.token = 0; // bumps on every play/stop, so a late fetch can't start an old call
    this.startCtx = 0; // ctx.currentTime when the call started
    this.offset = 0; // seconds into the call it started at
    this.duration = 0;
    this.playing = false;
    this.lastPos = 0;
    this._volume = 1;
  }

  /** True once a tap has started the stream. */
  get unlocked() {
    return !!this.ctx;
  }

  /** Must run inside a tap: makes the stream and starts the element on it. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this._volume;
      this.gain.connect(this.ctx.destination);
      this.el.loop = true;
      this.el.src = this.anchorSrc;
    }
    return this.resume();
  }

  /** Wake the stream (after the system paused it, or the screen came back). */
  resume() {
    if (!this.ctx) return Promise.resolve(false);
    const a = this.ctx.state !== "running" ? this.ctx.resume() : Promise.resolve();
    const b = this.el.paused ? this.el.play() : Promise.resolve();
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

  /** Seconds into the call playing (or where it stopped). */
  get position() {
    if (!this.playing) return this.lastPos;
    return Math.min(this.duration, this.offset + (this.ctx.currentTime - this.startCtx));
  }

  /** Fetch, decode and play `url` from `at` seconds. Fires "ended" or "error". */
  async play(url, at = 0) {
    this.stop();
    const token = ++this.token;
    this.lastPos = at;
    if (!this.ctx) {
      this.dispatchEvent(new Event("blocked"));
      return;
    }
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      if (token !== this.token) return;
      const buf = await this.ctx.decodeAudioData(data);
      if (token !== this.token) return;
      this.resume();
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.gain);
      src.onended = () => {
        if (token !== this.token) return; // stopped or replaced
        this.playing = false;
        this.lastPos = this.duration;
        this.src = null;
        this.dispatchEvent(new Event("ended"));
      };
      this.duration = buf.duration;
      this.offset = Math.min(at, Math.max(0, buf.duration - 0.05));
      this.startCtx = this.ctx.currentTime;
      src.start(0, this.offset);
      this.src = src;
      this.playing = true;
      this.dispatchEvent(new Event("playing"));
    } catch (err) {
      if (token !== this.token) return;
      this.playing = false;
      this.dispatchEvent(Object.assign(new Event("error"), { detail: err }));
    }
  }

  /** Stop the call playing; returns where it was. */
  stop() {
    const pos = this.position;
    this.token++;
    if (this.src) {
      try {
        this.src.onended = null;
        this.src.stop();
      } catch {
        /* already stopped */
      }
      this.src = null;
    }
    this.playing = false;
    this.lastPos = pos;
    return pos;
  }
}
