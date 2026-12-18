// TRP ScannerPro: the playback engine.
//
// Everything here happens on the phone only. It decides which finished recordings
// get played, in what order, and keeps the queue, holds, avoids and talkgroup
// selection. It never sends anything to the recorder, so it can't affect recording.

export const tgKey = (system, talkgroup) => `${system}:${talkgroup}`;
export const entryKey = (e) => tgKey(e.record.short_name ?? "", e.record.talkgroup);

const PLAYED_KEEP = 100;
// The queue holds at most this many calls. Calls that come in while it's full aren't lost: the
// time the first one started is kept (overflowFrom), and as the queue empties it's topped up, oldest
// first, from the recorder's stored calls since then (through o.fetchSince). Until it has caught
// up, new calls join that way too, so the queue stays in time order.
export const QUEUE_MAX = 100;
// Keep room for the recent history and several thousand search results.
export const SEEN_MAX = 10000;
const startMs = (e) => e.record.start_time_ms ?? e.record.start_time * 1000;
// Age starts when a recording ends, so a long transmission can still play.
export function completedMs(e) {
  const r = e.record;
  return r.stop_time_ms || r.stop_time * 1000 || startMs(e) + (Number(r.call_length) || 0) * 1000;
}
const REPLAY_STEP_MS = 1500;

export class Scanner {
  /**
   * @param {object} o
   * @param {import("./player.js").StreamPlayer} o.player  the one stream every call plays through
   * @param {(entry) => string} o.urlFor  a recording's audio URL
   * @param {Storage} [o.store]  where the talkgroup selection is remembered
   * @param {() => void} [o.onChange]
   * @param {(msg: string) => void} [o.onError]
   * @param {(fromMs: number) => Promise<object[]>} [o.fetchSince]  stored calls that started at or after
   *   fromMs, oldest first (used to top the queue up after it was full)
   * @param {(entry) => AudioBuffer|null} [o.leadFor]  an alert tone to play just before this call, or null
   */
  constructor({ player, urlFor, store = globalThis.localStorage, onChange = () => {}, onError = () => {}, fetchSince = null, leadFor = null }) {
    Object.assign(this, { player, urlFor, store, onError, fetchSince, leadFor });
    // Every change: when there's something to play again, the stream is woken first (1.2.0), so
    // it happens inside the tap that asked (LIVE FEED, PAUSE, a replay or a search line).
    this.onChange = () => {
      if (!this.idle && this.player.asleep) this.player.wake();
      onChange();
    };
    this.overflowFrom = null; // ms: calls from this time on missed the full queue and wait to be fetched
    this._refilling = false;
    this._held = []; // calls that came in while a fetch was under way
    this.blocked = false; // a call is waiting for the first tap to start sound
    this.liveFeed = false;
    this.paused = false;
    this.holdSys = null; // a system's short name
    this.holdTg = null; // a tgKey
    this.avoided = new Set(); // tgKeys: this session only, never saved
    this.disabled = new Set(this._loadSelection()); // tgKeys turned off in Select Talkgroups (saved)
    // A scan list loaded (Select TG > LISTS): only these tgKeys are on, so talkgroups heard for the
    // first time come in off. null: no list, and only `disabled` are off (new talkgroups come in on).
    this.only = this._loadOnly();
    this.queue = []; // entries waiting, oldest first
    this.current = null; // { entry, from: "live" | "replay" | "search", queued?, resumeAt? }
    this.display = null; // the entry the screen shows (stays after it ends)
    this.played = []; // entries listened to, newest first
    this.endedAt = null; // seconds into `display` where it stopped (for the talk time after it ends)
    this._seen = new Set();
    this._recent = [];
    this._oldest = 0;
    this._retry = null;
    this._retryMs = 1000;
    this._generation = 0;
    this._playId = 0;
    this.maxAge = 0;
    this._discardBefore = 0;
    this._fresh = new WeakSet(); // calls that start the moment they arrive (nothing ahead of them)
    this._replayIdx = 0;
    this._replayAt = 0;
    this.search = null; // search playback: { list (oldest first), next (index to play next) }
    this.history = false; // playing on through `played` toward the newest (after going back with REPLAY LAST or a history line)

    player.addEventListener("ended", () => this._finished());
    player.addEventListener("playing", () => {
      if (this.blocked) {
        this.blocked = false;
        this.onChange();
      }
    });
    player.addEventListener("blocked", () => {
      this.blocked = true;
      this.onChange();
    });
    player.addEventListener("error", () => {
      if (!this.current) return;
      this.onError("Couldn't play that recording");
      const id = this._playId;
      setTimeout(() => {
        if (this._playId === id && !this.paused) this._finished();
      }, 400);
    });
  }

  // ---- what may play ----

  allowed(e) {
    const r = e.record;
    if (r.encrypted && !r.decrypted) return false;
    const k = entryKey(e);
    if (!this.isEnabled(k) || this.avoided.has(k)) return false;
    if (this.holdSys && r.short_name !== this.holdSys) return false;
    if (this.holdTg && k !== this.holdTg) return false;
    return true;
  }

  /** The call the hold / avoid keys act on: the one playing, else the one on screen. */
  get target() {
    return this.current?.entry ?? this.display;
  }

  get playing() {
    return !!this.current && !this.paused;
  }

  /** Nothing playing or waiting to play, and nothing will start without a tap (1.2.0): LIVE FEED
   *  off, PAUSE off, no call (paused or not), no queue, no history or search run still going. */
  get idle() {
    return !this.liveFeed && !this.paused && !this.current && !this.queue.length && !this.history && !(this.search && this.search.next < this.search.list.length);
  }

  // ---- recordings arriving ----

  // Ring buffer keeps eviction constant-time during continuous operation.
  _remember(path) {
    if (this._seen.has(path)) return;
    if (this._recent.length === SEEN_MAX) this._seen.delete(this._recent[this._oldest]);
    this._recent[this._oldest] = path;
    this._oldest = (this._oldest + 1) % SEEN_MAX;
    this._seen.add(path);
  }

  /** The recordings there were when the app opened: none of them is queued. */
  prime(entries) {
    for (const e of entries) this._remember(e.path);
  }

  /** After a reconnect: offer the recordings made while the link was down, oldest first. */
  catchUp(entries) {
    const missed = entries.filter((e) => !this._seen.has(e.path));
    missed.sort((a, b) => (a.record.start_time_ms ?? a.record.start_time * 1000) - (b.record.start_time_ms ?? b.record.start_time * 1000));
    for (const e of missed) this.offer(e, false);
    this._kick();
    this.onChange();
  }

  /** A recording just finished on the recorder. */
  offer(e, kick = true) {
    if (this._seen.has(e.path)) return;
    this._remember(e.path);
    // Live Feed off: nothing is queued, unless Pause is on (then calls stack up).
    if (!this.liveFeed && !this.paused) return;
    if (!this.allowed(e) || (this.maxAge && completedMs(e) < Date.now() - this.maxAge * 1000)) return;
    if (this.overflowFrom != null || this.queue.length >= QUEUE_MAX) {
      // Full, or still catching up after it was: this call is fetched in its turn later.
      if (this.overflowFrom == null) this.overflowFrom = startMs(e);
      if (this._refilling) this._held.push(e); // may be newer than what the fetch under way returns
      this._refill();
      if (kick) this.onChange();
      return;
    }
    // A long pause or a large search can outlast the rolling cache.
    if (this._recent.length === SEEN_MAX && (this.current?.entry.path === e.path ||
        this.queue.some((q) => q.path === e.path) || this.played.some((q) => q.path === e.path))) return;
    if (kick && !this.current && !this.paused && !this.queue.length && !this.history && !this.search) this._fresh.add(e);
    this.queue.push(e);
    if (kick) {
      this._kick();
      this.onChange();
    }
  }

  // The age cap applies only to waiting live calls, never history or Search.
  pruneQueue(now = Date.now()) {
    if (!this.maxAge) return;
    const cutoff = now - this.maxAge * 1000;
    if (!this.queue.some((e) => completedMs(e) < cutoff)) return;
    this.queue = this.queue.filter((e) => completedMs(e) >= cutoff);
    this._refill();
    this.onChange();
  }

  clearQueue() {
    this.queue = [];
    this.overflowFrom = null;
    this._held = [];
    this._discardBefore = 0;
    this._generation++;
    this._clearRetry();
    this.onChange();
  }

  // Stop all runs and invalidate pending refills. Jump to live waits for the next call.
  stopListening(live = false) {
    this._stop();
    this.blocked = this.paused = this.history = false;
    this.search = null;
    this.liveFeed = live;
    this.clearQueue();
  }

  // Leave replay or Search and play the waiting queue at the user's selected speed.
  catchUpQueue(recentOnly = false) {
    if (recentOnly) {
      this._discardBefore = Date.now() - 30000;
      this.queue = this.queue.filter((e) => completedMs(e) >= this._discardBefore);
    }
    this.history = this.paused = false;
    this.search = null;
    if (this.current && (this.current.from !== "live" ||
        (recentOnly && completedMs(this.current.entry) < this._discardBefore))) {
      this._stop();
    } else if (this.current?.resumeAt != null) this._play(this.current);
    this._refill();
    this._kick();
    this.onChange();
  }

  // ---- keys ----

  toggleLiveFeed() {
    // During a replay from the history (paused or not): leave the history, turn PAUSE off and go
    // straight to the queue, then live. LIVE FEED stays on and the queue is kept. Pressed again,
    // it turns off.
    if (this.liveFeed && (this.current?.from === "replay" || this.history)) {
      this.history = false;
      this.paused = false;
      this._stop();
      this._kick();
      this.onChange();
      return true;
    }
    // LIVE FEED off during a replay from the history (REPLAY LAST no longer turns it on, 1.2.0): it
    // turns on and goes straight to live, as a tap does while it's on.
    if (!this.liveFeed && (this.current?.from === "replay" || this.history)) {
      this.history = false;
      this.paused = false;
      this._stop();
      this.liveFeed = true;
      this._kick();
      this.onChange();
      return true;
    }
    if (this.liveFeed) {
      this.liveFeed = false;
      if (!this.paused) {
        this.queue = [];
        this.overflowFrom = null;
        this._generation++;
        this._clearRetry();
        // ...and a run through the history.
        if (this.history) {
          this.history = false;
          if (this.current?.from === "replay") this._stop();
        }
        // A run through search results plays on: Search doesn't depend on LIVE FEED (1.2.0).
        if (this.current?.from === "live") this._stop();
      }
    } else {
      // Calls stacked while paused play first; then each new recording.
      this.liveFeed = true;
      this._kick();
    }
    this.onChange();
    return true;
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) {
      if (this.current) this.current.resumeAt = this.player.stop(); // remember where it stopped
    } else if (this.current) {
      this._play(this.current);
    } else {
      this._kick();
    }
    this.onChange();
    return true;
  }

  skip() {
    if (!this.current) {
      if (!this.queue.length) return false;
      // Nothing playing but calls waiting (paused): drop the next one.
      this.queue.shift();
      this._refill();
      this.onChange();
      return true;
    }
    this._stop();
    this._kick();
    this.onChange();
    return true;
  }

  /** Replay: restarts the call playing (or the last one). Pressed again quickly, one further back each time. */
  replay() {
    const now = Date.now();
    const stepping = now - this._replayAt < REPLAY_STEP_MS;
    this._replayAt = now;
    const here = this.current?.from === "replay" ? this._replayIdx : 0;
    let idx = stepping ? this._replayIdx + 1 : here;
    if (idx >= this.played.length) idx = this.played.length - 1;
    if (idx < 0) return false;
    this.playHistory(idx);
    return true;
  }

  /** Held REPLAY LAST: `n` recordings further back in the played list than the one playing now (or the last one), stopping at the oldest. */
  replayBack(n) {
    if (!this.played.length) return false;
    const base = this.current?.from === "replay" ? this._replayIdx : 0;
    const idx = Math.min(base + n, this.played.length - 1);
    this._replayAt = Date.now();
    this.playHistory(idx);
    return true;
  }

  /**
   * Held SKIP NEXT: `n` recordings forward. During a replay from the history, `n` newer calls in
   * the played list (stopping at the newest), and the run carries on from there. While search
   * results play, `n` results further on (stopping at the last one that can be played), and the
   * results carry on from there. Live and queued calls aren't moved here (the app skips one instead).
   * Returns "history" or "search" when it jumped, "end" when already at the newest call or the
   * last result, "none" when neither a history replay nor search results are playing.
   */
  skipAhead(n) {
    const cur = this.current;
    if (cur?.from === "replay") {
      if (this._replayIdx <= 0) return "end";
      this._replayAt = 0; // a REPLAY LAST tap right after isn't a step further back
      this.playHistory(Math.max(this._replayIdx - n, 0));
      return "history";
    }
    if (cur?.from === "search" && this.search) {
      const { list } = this.search;
      const here = this.search.next - 1;
      const ok = (i) => !(list[i].record.encrypted && !list[i].record.decrypted);
      let to = Math.min(here + n, list.length - 1);
      while (to > here && !ok(to)) to--; // encrypted results are passed over, as when results play on
      if (to <= here) return "end";
      this.search.next = to + 1;
      this._start(list[to], "search");
      return "search";
    }
    return "none";
  }

  /**
   * Play `played[idx]` (REPLAY LAST, its hold, or a double-tapped history line), then on through
   * the history in the order it was first heard, up to the newest; then search results still to
   * play, the queue and live. LIVE FEED is left as it is (1.2.0; before, a run turned it on): when
   * it's off, nothing queues meanwhile and playback stops after the newest call (and any search
   * results still to play). `run: false`: just that one call.
   */
  playHistory(idx, { run = true } = {}) {
    const e = this.played[idx];
    if (!e) return false;
    // A live call cut short needn't be queued again: it's the newest in the history, so a run
    // comes back to it (and idx 0 is that call itself, restarted).
    // A search call cut short is the newest in the history (played[0]), so a run comes back to it.
    // Only a single older call replayed (run: false) needs it played again afterward. Before 1.2.0
    // it was always played again, so REPLAY LAST on a search call played it twice.
    if (idx > 0 && !run && this.current?.from === "search" && this.search) this.search.next = Math.max(0, this.search.next - 1);
    this.history = run && idx > 0;
    this._replayIdx = idx;
    this._start(e, "replay");
    return true;
  }

  /** Where the call on screen is, in seconds. */
  get position() {
    if (this.current) return this.current.resumeAt ?? this.player.position;
    return this.endedAt ?? 0;
  }

  /** The first tap: start the stream, and anything that was waiting for it. */
  start() {
    return this.player.unlock().then(() => this.nudge());
  }

  /** Make the player do what it should be doing now (after a block, a tap, the screen coming on). */
  nudge() {
    if (this.player.asleep && !this.idle) this.player.wake();
    else this.player.resume(); // asleep and idle: stays asleep
    if (this.current && !this.paused && !this.player.playing && this.player.unlocked && this.blocked) this._play(this.current);
  }

  setVolume(v) {
    this.player.volume = v;
  }

  holdSystem() {
    if (this.holdSys) {
      this.holdSys = null;
    } else {
      const t = this.target;
      if (!t) return false;
      this.holdSys = t.record.short_name;
      this._filterQueue();
    }
    this.onChange();
    return true;
  }

  holdTalkgroup() {
    if (this.holdTg) {
      this.holdTg = null;
    } else {
      const t = this.target;
      if (!t) return false;
      this.holdTg = entryKey(t);
      this._filterQueue();
    }
    this.onChange();
    return true;
  }

  /** Avoid the talkgroup on screen until the app is closed; pressed on an avoided one, lets it back. */
  avoid() {
    const t = this.target;
    if (!t) return false;
    const k = entryKey(t);
    if (this.avoided.has(k)) {
      this.avoided.delete(k);
    } else {
      this.avoided.add(k);
      if (this.holdTg === k) this.holdTg = null;
      this._filterQueue();
      const skipIt = this.current?.from === "live" || (this.current?.from === "replay" && this.history);
      if (this.current && entryKey(this.current.entry) === k && skipIt) {
        this._stop();
        this._kick();
      }
    }
    this.onChange();
    return true;
  }

  clearAvoid(k) {
    this.avoided.delete(k);
    this.onChange();
  }

  /** Long press on AVOID: every avoided talkgroup comes back. */
  clearAllAvoids() {
    const n = this.avoided.size;
    this.avoided.clear();
    this.onChange();
    return n;
  }

  // ---- Select Talkgroups ----

  isEnabled(k) {
    return this.only ? this.only.has(k) : !this.disabled.has(k);
  }

  setEnabled(keys, on) {
    for (const k of keys) {
      if (on) {
        this.disabled.delete(k);
        this.only?.add(k);
        this.avoided.delete(k);
      } else {
        this.disabled.add(k);
        this.only?.delete(k);
      }
    }
    this._saveSelection();
    this._filterQueue();
    if (this.current?.from === "live" && !this.allowed(this.current.entry)) {
      this._stop();
      this._kick();
    }
    this.onChange();
  }

  enableAll() {
    this.disabled.clear();
    this.only = null; // every talkgroup on also leaves a loaded scan list
    this._saveSelection();
    this.onChange();
  }

  /**
   * Load a scan list: only `on` (tgKeys) play, and talkgroups heard for the first time come in off.
   * With `on` null: no list; `off` (tgKeys) are turned off and new talkgroups come in on, as usual.
   */
  setSelection(on, off = []) {
    this.only = on ? new Set(on) : null;
    this.disabled = new Set(on ? [] : off);
    this._saveSelection();
    this._filterQueue();
    if (this.current?.from === "live" && !this.allowed(this.current.entry)) {
      this._stop();
      this._kick();
    }
    this.onChange();
  }

  // ---- Search ----

  /**
   * Play search results from `list[start]` on, oldest to newest (`list` is the results oldest
   * first). With `autoplay` off, only `list[start]`. LIVE FEED is left as it is (1.2.0): when
   * it's on, calls queue meanwhile and the queue, then live, follow the results; when it's off,
   * playback stops after them. Starting from another line keeps the queue as it is.
   */
  playSearchFrom(list, start, { autoplay = true } = {}) {
    this.paused = false; // starting a line ends a PAUSE (such as the one ■ turns on)
    this.queue = this.queue.filter((e) => !list.some((x) => x.path === e.path)); // played as results instead
    if (this.current?.from === "live") this.queue.unshift(this.current.entry);
    this.search = autoplay ? { list, next: start + 1 } : null;
    for (const e of list) this._remember(e.path);
    this._start(list[start], "search");
    return true;
  }

  /** ■ on the playing search line: stop the run through search results. With LIVE FEED on, PAUSE
   *  turns on too, so nothing else starts: the queue is kept, new calls keep stacking up, and
   *  releasing PAUSE plays them. With LIVE FEED off it just stops. */
  stopSearchPlayback() {
    this.search = null;
    if (this.current?.from === "search") this._stop();
    if (this.liveFeed) this.paused = true;
    this.onChange();
  }

  /** Search's AUTOPLAY unticked: a run through the results ends after the call playing. */
  endSearchRun() {
    if (!this.search) return;
    this.search = null;
    this.onChange();
  }

  // ---- inside ----

  _kick() {
    if (this.paused || this.current) return;
    // A run through the history comes first: the next newer call heard, until the newest.
    while (this.history) {
      const next = this._replayIdx - 1;
      if (next < 0 || next >= this.played.length) {
        this.history = false;
        break;
      }
      this._replayIdx = next;
      const e = this.played[next];
      if (!this.allowed(e)) continue; // avoided, turned off or outside a hold since
      this._start(e, "replay");
      return;
    }
    // A run through search results comes first: the next newer result, until the newest.
    while (this.search) {
      const { list, next } = this.search;
      if (next >= list.length) {
        this.search = null;
        break;
      }
      this.search.next = next + 1;
      const r = list[next].record;
      if (r.encrypted && !r.decrypted) continue;
      this._start(list[next], "search");
      return;
    }
    while (this.queue.length) {
      const e = this.queue.shift();
      if (this.maxAge && completedMs(e) < Date.now() - this.maxAge * 1000) continue;
      if (this.allowed(e)) {
        this._start(e, "live");
        this.current.queued = !this._fresh.has(e);
        this._refill();
        return;
      }
    }
    this._refill();
  }

  // TRP sends history before hello. Wait until the socket accepts queries.
  reconnected() {
    this._clearRetry();
    this._refill();
  }

  _clearRetry() {
    clearTimeout(this._retry);
    this._retry = null;
    this._retryMs = 1000;
  }

  /** Room in the queue again after it was full: fetch the calls it missed, oldest first. */
  async _refill() {
    if (this.overflowFrom == null || this._refilling || this.queue.length >= QUEUE_MAX || !this.fetchSince) return;
    if (!this.liveFeed && !this.paused) {
      this._clearRetry();
      this.overflowFrom = null; // LIVE FEED went off: nothing is queued now
      return;
    }
    if (this._retry !== null) return;
    const generation = this._generation;
    this._refilling = true;
    this._held = [];
    const from = this.overflowFrom;
    try {
      const got = [...(await this.fetchSince(from)), ...this._held];
      if (generation !== this._generation || this.overflowFrom !== from) return; // cleared or reset meanwhile
      const have = new Set([...this.queue, ...this.played].map((e) => e.path));
      if (this.current) have.add(this.current.entry.path);
      const missed = [...new Map(got.map((e) => [e.path, e])).values()]
        .filter((e) => startMs(e) >= from && !have.has(e.path))
        .sort((a, b) => startMs(a) - startMs(b));
      const room = QUEUE_MAX - this.queue.length;
      const take = [];
      let rest = null;
      const cutoff = Math.max(this._discardBefore, this.maxAge ? Date.now() - this.maxAge * 1000 : 0);
      for (const e of missed) {
        if (cutoff && completedMs(e) < cutoff) continue;
        this._remember(e.path);
        if (!this.allowed(e)) continue;
        if (take.length >= room) {
          rest = e;
          break;
        }
        take.push(e);
      }
      this._clearRetry();
      this.queue.push(...take);
      // More than there was room for: carry on from the first one left over. Otherwise caught up.
      this.overflowFrom = rest ? startMs(rest) : null;
    } catch {
      if (generation === this._generation && this.overflowFrom === from && (this.liveFeed || this.paused)) {
        this._retry = setTimeout(() => {
          this._retry = null;
          this._refill();
        }, this._retryMs);
        this._retryMs = Math.min(30000, this._retryMs * 2);
      }
      return; // _kick would immediately retry an empty queue
    } finally {
      this._refilling = false;
      this._held = [];
      if (generation !== this._generation) this._refill();
    }
    this._kick();
    this.onChange();
  }

  _start(e, from) {
    this.current = { entry: e, from };
    this.display = e;
    this.endedAt = null;
    if (from !== "replay") {
      this.played = [e, ...this.played.filter((p) => p.path !== e.path)].slice(0, PLAYED_KEEP);
      this._replayIdx = 0;
    }
    this._play(this.current);
    this.onChange();
  }

  _play(cur) {
    this._playId++;
    const at = cur.resumeAt ?? 0;
    cur.resumeAt = undefined;
    // An alert tone (flagged talkgroup or unit) plays just before a call that starts from the top.
    const lead = at === 0 && this.leadFor ? this.leadFor(cur.entry) : null;
    if (lead) cur.alert = true;
    this.player.play(this.urlFor(cur.entry), at, lead);
  }

  _stop() {
    if (!this.current) return;
    this.endedAt = this.player.stop();
    this.current = null;
  }

  _finished() {
    if (!this.current) return;
    this.endedAt = this.player.duration || this.player.position;
    this.current = null;
    this._kick();
    this.onChange();
  }

  _filterQueue() {
    this.queue = this.queue.filter((e) => this.allowed(e));
    this._refill();
  }

  _loadSelection() {
    try {
      return JSON.parse(this.store?.getItem("ts.disabled") ?? "[]");
    } catch {
      return [];
    }
  }

  _loadOnly() {
    try {
      const v = JSON.parse(this.store?.getItem("ts.only") ?? "null");
      return Array.isArray(v) ? new Set(v) : null;
    } catch {
      return null;
    }
  }

  _saveSelection() {
    try {
      this.store?.setItem("ts.disabled", JSON.stringify([...this.disabled]));
      if (this.only) this.store?.setItem("ts.only", JSON.stringify([...this.only]));
      else this.store?.removeItem("ts.only");
    } catch {
      /* private mode: kept for this session only */
    }
  }
}
