// TRP ScannerPro: the playback engine.
//
// Everything here happens on the phone only. It decides which finished recordings
// get played, in what order, and keeps the queue, holds, avoids and talkgroup
// selection. It never sends anything to the recorder, so it can't affect recording.

import { quality, frameTotals, lostFrames } from "./recording.js?v=1.7.5-11";

export const isPatched = (r) => (r?.patched_talkgroups?.length ?? 0) >= 2;
export const tgKey = (system, talkgroup) => `${system}:${talkgroup}`;
export const entryKey = (e) => tgKey(e.record.short_name ?? "", e.record.talkgroup);

const PLAYED_KEEP = 100;
export const encryptionDefaults = {
  playDecrypted: true, playMixed: true, showSkipped: false, showNoAudio: false,
  showTalkgroups: true, indicators: true, limit: 25
};

// TRP measures saved audio after dropping encrypted transmissions. An audio
// flag alone only describes file retention. Prefer unrounded milliseconds.
export function encryption(e) {
  const r = e.record;
  if (r.decrypted) return "DEC";
  if (!r.encrypted) return "";
  return e.audio !== false && (r.call_length_ms ?? r.call_length) > 0 ? "MIX" : "ENC";
}
export function noAudio(e) {
  return e.audio === false || encryption(e) === "ENC" ||
    (!!e.record.decrypted && (e.record.call_length_ms ?? e.record.call_length) === 0);
}
export function droppedEncrypted(m) {
  if (m.stage !== "notSaved" || m.why !== "encrypted") return null;
  return { path: "dropped:" + [m.system, m.startTime, m.callNum].join(":"), dropped: true, audio: false,
    record: { short_name: m.system, site: m.site, talkgroup: m.talkgroup, talkgroup_tag: m.alphaTag,
      call_num: m.callNum, start_time: m.startTime, stop_time: m.startTime + m.lengthS,
      freq: m.freqHz, encrypted: 1, call_length: 0, signal: m.signal, noise: m.noise } };
}
// Only the first 100 waiting calls need full playback records. Fetch the next
// batch when 25 slots are free, not after each call.
export const QUEUE_MAX = 100;
const REFILL_BATCH = 25;
// Keep room for the recent history and several thousand search results.
export const SEEN_MAX = 10000;
const startMs = (e) => e.record.start_time_ms ?? e.record.start_time * 1000;
// Age starts when a recording ends, so a long transmission can still play.
export function completedMs(e) {
  const r = e.record;
  return r.stop_time_ms || r.stop_time * 1000 || startMs(e) + (Number(r.call_length) || 0) * 1000;
}
const REPLAY_STEP_MS = 1500;
const COPY_WAIT_MS = 3000;

// Multi-select dispatches may have no patch marker. Match recorded audio spans,
// never arrival times. Missing or ambiguous identifiers must not suppress a call.
function signature(e) {
  const r = e.record;
  const unit = r.srcList?.length ? r.srcList[0]?.src : r.src;
  const transmission = typeof r.transmission_id === "string" ? r.transmission_id.trim() : "";
  const knownUnit = Number.isSafeInteger(unit) && unit > 0;
  const start = startMs(e);
  const length = r.call_length_ms ?? Math.round(r.call_length * 1000);
  if (!r.short_name || !Number.isSafeInteger(r.talkgroup) || r.talkgroup <= 0 ||
      (!knownUnit && !transmission) || !Number.isFinite(start) || start <= 0 ||
      !Number.isFinite(length) || length <= 0 || e.patched || r.patched_talkgroups?.length) return null;
  // A precise stop may precede the nominal audio end (e.g. padded audio).
  const end = r.stop_time_ms > start ? Math.min(start + length, r.stop_time_ms) : start + length;
  const siteId = Number.isSafeInteger(r.site_id) && r.site_id > 0 ? r.site_id : null;
  const site = typeof r.site === "string" ? r.site.trim() : "";
  if (r.copies?.length && quality(r).copy?.fate === "ownAudio") return null;
  return {system:r.short_name, tg:r.talkgroup, unit:knownUnit ? unit : null, transmission, start, end, length, siteId, site,
    precise:Number.isSafeInteger(r.start_time_ms)};
}

function sameDispatch(a,b) {
  if (!a || !b || a.system !== b.system) return false;
  const overlap = Math.min(a.end,b.end) - Math.max(a.start,b.start);
  if (overlap <= 0) return false;
  const delta = Math.abs(a.start - b.start);
  const similar = Math.abs(a.length - b.length) <= 1000;
  const sameUnit = a.unit != null && a.unit === b.unit;
  // Cross-talkgroup dispatches have distinct TRP transmission IDs.
  if (a.tg !== b.tg) return sameUnit && delta <= 1500 && similar;

  const different = a.siteId && b.siteId ? a.siteId !== b.siteId :
    a.site && b.site && a.site.toLowerCase() !== b.site.toLowerCase();
  if (!different) return false;
  if (a.transmission && b.transmission) {
    // The ID identifies the transmission, not necessarily the audio span.
    // Keep distinct sections even when they share the same ID.
    return a.transmission === b.transmission && overlap >= 0.95 * Math.max(a.length,b.length);
  }
  return sameUnit && a.precise && b.precise && delta <= 250 &&
    (similar || overlap >= 0.95 * Math.min(a.length,b.length));
}

function siteMetrics(e) {
  const r = e.record;
  const {copy,clean,snr} = quality(r);
  const length = signature(e).length;
  const cleanMs = Number.isFinite(copy?.clean_ms) && copy.clean_ms >= 0 ? copy.clean_ms :
    clean == null ? undefined : Math.round(length * clean / 100);
  return {e, cleanMs, bad:frameTotals(r,copy).bad, lost:lostFrames(r,copy), snr, length};
}

function bestSite(entries) {
  if (entries.length === 1) return entries[0];
  let pool = entries.map(siteMetrics);
  // Compare only readings shared by all remaining candidates. Unknown loss isn't zero.
  function prefer(score) {
    const values = pool.map(score);
    if (!values.every(Number.isFinite)) return;
    const best = Math.max(...values);
    pool = pool.filter((_,i) => values[i] === best);
  }
  prefer(m => m.cleanMs);
  const bad = pool.every(m => Number.isFinite(m.bad));
  const lost = pool.every(m => Number.isFinite(m.lost));
  prefer(m => -((bad ? m.bad : 0) + (lost ? m.lost : 0)));
  prefer(m => m.snr);
  prefer(m => m.length);
  return pool[0].e;
}

export class Scanner {
  /**
   * @param {object} o
   * @param {import("./player.js").StreamPlayer} o.player  the one stream every call plays through
   * @param {(entry) => string} o.urlFor  a recording's audio URL
   * @param {Storage} [o.store]  where the talkgroup selection is remembered
   * @param {() => void} [o.onChange]
   * @param {(msg: string) => void} [o.onError]
   * @param {(batch: object[], cancelled: () => boolean) => Promise<object[]>} [o.fetchBatch]
   *   Resolve the requested recording paths from recent history or the call store.
   * @param {() => boolean} [o.linked]  whether the recorder is connected now
   * @param {(entry) => AudioBuffer|null} [o.leadFor]  an alert tone to play just before this call, or null
   */
  constructor({ player, urlFor, store = globalThis.localStorage, onChange = () => {}, onError = () => {}, fetchBatch = null, leadFor = null, linked = () => true }) {
    Object.assign(this, { player, urlFor, store, onError, fetchBatch, leadFor, linked });
    // Every change: when there's something to play again, the stream is woken first (1.2.0), so
    // it happens inside the tap that asked (LIVE FEED, PAUSE, a replay or a search line).
    this.recordingDelay = 0;
    this.lastEnd = null;
    this.onChange = () => {
      this._syncPreload();
      if (!this.idle && this.player.asleep) this.player.wake();
      onChange();
    };
    this._overflow = new Map(); // path -> compact reference, in arrival order
    this._refilling = false;
    this._oldestOverflow = Infinity;
    this.waitingForAudio = false; // Collect live calls while autoplay is suspended.
    this.blocked = false; // a call is waiting for the first tap to start sound
    this.liveFeed = false;
    this.playPatched = true;
    this.playUnknown = true;
    this.isUnknown = () => false; // Supplied by the recorder directory in app.js.
    this.encryption = { ...encryptionDefaults };
    this.skipSilent = false;
    this.skipDuplicates = false;
    this.preferredTgs = new Set();
    this.duplicateCalls = new Map();
    this.duplicateWinners = new Set();
    this.duplicateCount = 0;
    this._groups = new WeakMap(); // queue representative -> copies in arrival order
    this._arrivals = new WeakMap();
    this._recentDispatches = [];
    this._copyTimer = null;
    this.silentCalls = new Map(); // Local metadata only. No audio buffers.
    this.paused = false;
    this.holdSys = null; // a system's short name
    this.holdTg = null; // a tgKey
    this.avoidUntil = new Map();
    this.avoided = new Set(); // tgKeys: this session only, never saved
    this.disabled = new Set(this._loadSelection()); // tgKeys turned off in Select Talkgroups (saved)
    // A scan list loaded (Select TG > LISTS): only these tgKeys are on, so talkgroups heard for the
    // first time come in off. null: no list, and only `disabled` are off (new talkgroups come in on).
    this.patchChoices = new Map(); // temporary switches never enter persisted selections
    this.isTemporaryPatch = () => false;
    this.only = this._loadOnly();
    this.queue = []; // entries waiting, oldest first
    this.transcriptWait = null;
    this.transcriptWaitMs = 0;
    this.transcriptMinMs = 0;
    this.transcriptWaitStarts = new WeakMap();
    this.current = null; // { entry, from: "live" | "replay" | "search", queued?, resumeAt? }
    this.display = null; // the entry the screen shows (stays after it ends)
    this.played = []; // newest played entry first, skipped copies immediately behind it
    this.startupRows = []; // display and explicit replay only, never the live deduplication list
    this.endedAt = null; // seconds into `display` where it stopped (for the talk time after it ends)
    this._seen = new Set();
    this._recent = [];
    this._oldest = 0;
    this._retry = null;
    this._retryMs = 1000;
    this._generation = 0;
    this._playId = 0;
    this.maxAge = 0;
    this.maxQueueSize = 0;
    this._fresh = new WeakSet(); // calls that start the moment they arrive (nothing ahead of them)
    this._replayIdx = 0;
    this._replayAt = 0;
    this.search = null; // search playback: { list (oldest first), next (index to play next) }
    this.history = false; // playing on through `played` toward the newest (after going back with REPLAY LAST or a history line)

    player.addEventListener("ended", () => {
      this.lastEnd = Date.now();
      this._finished();
    });
    player.addEventListener("silent", () => {
      const cur = this.current;
      if (!cur?.pending || this.paused) return;
      this._rememberSilence(cur.entry);
      this._retryCopy(cur);
      this.current = null;
      this.blocked = false;
      this.onSilentSkip?.(cur.entry);
      this._kick();
      this.onChange();
    });
    player.addEventListener("playing", event => {
      const cur = this.current;
      if (cur) {
        cur.tries = 0;
        if (event.silent === true) this._rememberSilence(cur.entry);
        if (event.silent === false) this.forgetSilence(cur.entry.path);
      }
      if (!cur?.pending && !this.blocked) this._syncPreload();
      if (cur?.pending || this.blocked) {
        this.blocked = false;
        if (cur?.pending) this._present(cur);
        this.onChange();
      }
    });
    player.addEventListener("blocked", () => {
      this.blocked = true;
      this.onChange();
    });
    player.addEventListener("error", (event) => {
      const cur = this.current;
      if (!cur) return;
      const id = this._playId;
      // The recorder couldn't be reached (fetch rejects with a TypeError), as just after unlocking
      // the phone: keep the call and try again, instead of losing the queue one by one.
      // While connected, give up on it after three tries.
      if (event.detail instanceof TypeError && (!this.linked() || (cur.tries ?? 0) < 3)) {
        if (!cur.tries) this.onError("Waiting for the recorder");
        cur.tries = (cur.tries ?? 0) + 1;
        cur.resumeAt = this.player.position;
        setTimeout(() => {
          if (this._playId === id && this.current === cur && !this.paused) this._play(cur);
        }, Math.min(15000, 3000 * cur.tries));
        return;
      }
      if (this._retryCopy(cur)) {
        this.current = null;
        this._kick();
        this.onChange();
        return;
      }
      this.onError("Couldn't play that recording");
      setTimeout(() => {
        if (this._playId === id && !this.paused) this._finished();
      }, 400);
    });
  }

  // ---- what may play ----

  setPlayPatched(on) {
    this.playPatched = on;
    this._refreshLiveFilters(on);
  }

  setPlayUnknown(on) {
    this.playUnknown = on;
    this._refreshLiveFilters(on);
  }

  _refreshLiveFilters(on) {
    if (!on) {
      this._filterQueue();
      if (this.current?.from === "live" && !this.allowed(this.current.entry)) {
        this._stop();
        this._kick();
      }
    }
    this.onChange();
  }

  autoPlayable(e) {
    if (noAudio(e)) return false;
    const kind = encryption(e);
    return kind === "DEC" ? this.encryption.playDecrypted : kind !== "MIX" || this.encryption.playMixed;
  }

  setEncryption(options) {
    const previous = this.encryption;
    this.encryption = options;
    if (previous.playDecrypted !== options.playDecrypted || previous.playMixed !== options.playMixed) {
      // Keep the current call playing. Move newly excluded waiting calls
      // into History in arrival order, including compact overflow entries.
      const skipped = [];
      this._keepWaiting(e => {
        if (this.autoPlayable(e)) return true;
        const row = this._activity(e);
        if (row && this._selected(e)) {
          skipped.push(row);
          if (skipped.length > PLAYED_KEEP) skipped.shift();
        }
        return false;
      });
      if (skipped.length) this.played = skipped.reverse().concat(this.played);
      this._refill();
    }
    this._trimEncryptedHistory();
    this.onChange();
  }

  // These rows are activity only. Never make them queue entries or change
  // which recording an in-progress replay will continue from.
  _activity(e) {
    if (!encryption(e)) return null;
    const reason = noAudio(e) ? "showNoAudio" : "showSkipped";
    return this.encryption[reason] ? { ...e, skippedEncryption: reason } : null;
  }

  _trimEncryptedHistory() {
    const anchor = this.current?.from === "replay" ? this.current.entry : null;
    let left = this.encryption.limit || PLAYED_KEEP;
    const keep = e => !e.skippedEncryption || (this.encryption[e.skippedEncryption] && left-- > 0);
    this.played = this.played.filter(keep).slice(0, PLAYED_KEEP);
    this.startupRows = this.startupRows.filter(keep);
    if (anchor) {
      const index = this.historyRows.indexOf(anchor);
      this._replayIdx = index < 0 ? this.historyRows.length : index;
    }
  }

  allowed(e, live = true) {
    return !e.skippedEncryption && this.autoPlayable(e) && this._selected(e, live);
  }

  _selected(e, live = true) {
    if (live) {
      if (e.patched || isPatched(e.record)) {
        if (!this.playPatched) return false;
      } else if (!this.playUnknown && this.isUnknown(e.record)) return false;
    }
    const r = e.record;
    const k = entryKey(e);
    // History may include calls heard through Search outside the live selection.
    if (live && !this.isEnabled(k)) return false;
    if (this.avoided.has(k)) return false;
    if (this.holdSys && r.short_name !== this.holdSys) return false;
    if (this.holdTg && k !== this.holdTg) return false;
    return true;
  }

  /** The call the hold / avoid keys act on: the one playing, else the one on screen. */
  get target() {
    return this.display;
  }

  get display() { return this.transcriptWait?.entry ?? this.lastDisplay; }
  set display(entry) { this.lastDisplay = entry; }

  _cancelTranscriptWait() {
    clearTimeout(this.transcriptWait?.timer);
    this.transcriptWait = null;
  }

  refreshTranscriptWait() {
    if (!this.transcriptWait) return;
    this._cancelTranscriptWait();
    this._kick();
    this.onChange();
  }

  meetsTranscriptMinimum(entry) {
    // Match TRP's audio_ms(): the audio length, not the time between grants.
    const {call_length_ms: ms, call_length: seconds} = entry.record;
    const length = Number.isFinite(ms) && ms > 0 ? ms :
      Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : null;
    return length == null || length >= this.transcriptMinMs;
  }

  // Keep the head in the normal queue, subject to all the same filters and clear actions.
  _awaitTranscript(entry) {
    if (!this.transcriptWaitMs || !this.needsTranscript?.(entry) || !this.meetsTranscriptMinimum(entry)) return false;
    const now = Date.now();
    // Start once at the first playback opportunity. Polls, pauses and
    // interruptions must not grant another full timeout to the same call.
    if (!this.transcriptWaitStarts.has(entry)) this.transcriptWaitStarts.set(entry, now);
    const since = this.transcriptWaitStarts.get(entry);
    const deadline = since + this.transcriptWaitMs;
    if (!(deadline > now)) {
      this.onTranscriptTimeout?.(entry);
      return false;
    }
    if (this.transcriptWait?.entry !== entry) {
      this._cancelTranscriptWait();
      const wait = this.transcriptWait = { entry, deadline };
      wait.timer = setTimeout(() => this.refreshTranscriptWait(), deadline - now);
      this.checkTranscript?.(entry);
    }
    return true;
  }

  get playing() {
    return !!this.current && !this.paused;
  }

  /** Nothing playing or waiting to play, and nothing will start without a tap (1.2.0): LIVE FEED
   *  off, PAUSE off, no call (paused or not), no queue, no history or search run still going. */
  get idle() {
    return !this.liveFeed && !this.paused && !this.current && !this.waitingCount && !this.history && !(this.search && this.search.next < this.search.list.length);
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

  get historyRows() {
    if (!this.startupRows.length) return this.played;
    if (this._mergedPlayed !== this.played) {
      this._mergedPlayed = this.played;
      const heard = new Set(this.played.map(e => e.path));
      this.startupRows = this.startupRows.filter(e => !heard.has(e.path)).slice(0, PLAYED_KEEP - this.played.length);
      if (!this.startupRows.length) {
        this._mergedPlayed = this._mergedHistory = null;
        return this.played;
      }
      this._mergedHistory = this.played.concat(this.startupRows);
    }
    return this._mergedHistory;
  }

  addStartup(entries, cutoff, until) {
    const paths = new Set(this.historyRows.map(e => e.path));
    let left = (this.encryption.limit || PLAYED_KEEP) - this.historyRows.filter(e => e.skippedEncryption).length;
    for (const e of entries.slice().sort((a,b) => startMs(b) - startMs(a))) {
      if (paths.size >= PLAYED_KEEP) break;
      if (!e.path || paths.has(e.path) || !(startMs(e) >= cutoff && startMs(e) <= until) ||
          !this._selected(e) || (this.skipSilent && this.silentCalls.has(e.path))) continue;
      const row = this.autoPlayable(e) ? e : this._activity(e);
      if (!row || (row.skippedEncryption && left-- <= 0)) continue;
      paths.add(e.path);
      this.startupRows.push(row);
      this._mergedPlayed = null;
    }
    return paths.size >= PLAYED_KEEP;
  }

  /** Whether none of these is known: more calls may have been missed than the recorder just listed. */
  allNew(entries) {
    return entries.length > 0 && !entries.some((e) => this._seen.has(e.path));
  }

  /** After a reconnect: offer the recordings made while the link was down, oldest first. */
  catchUp(entries) {
    const missed = entries.filter((e) => !this._seen.has(e.path));
    missed.sort((a, b) => completedMs(a) - completedMs(b) || startMs(a) - startMs(b));
    for (const e of missed) this.offer(e, false);
    this._kick();
    this.onChange();
  }

  setSkipDuplicates(on) {
    if (this.skipDuplicates === on) return;
    this.skipDuplicates = on;
    clearTimeout(this._copyTimer);
    this._recentDispatches = [];
    // Rebuild only the full playback buffer. Compact overflow groups on refill.
    const entries = this.queue.flatMap(e => this._copies(e));
    if (!on && this.current?.pending && this._groups.has(this.current.entry)) {
      const current = this.current.entry;
      entries.unshift(...this._copies(current).filter(e => e !== current));
      this._groups.delete(current);
    }
    this.queue = [];
    this._cancelTranscriptWait();
    for (const e of entries) {
      this._groups.delete(e);
      this._enqueue(e);
    }
    this._trimQueueSize();
    this._kick();
    this.onChange();
  }

  _copies(e) { return this._groups.get(e) ?? [e]; }

  _choose(copies) {
    // Never sort the source array: its order breaks exact ties.
    if (copies.length === 1) {
      this._groups.delete(copies[0]);
      return copies[0];
    }
    const byTg = new Map();
    for (const e of copies) {
      const key = entryKey(e);
      if (!byTg.has(key)) byTg.set(key, []);
      byTg.get(key).push(e);
    }
    const finalists = new Set(Array.from(byTg.values(), bestSite));
    const winner = copies.filter(e => finalists.has(e)).reduce((best,e) => {
      const preferred = this.preferredTgs.has(entryKey(e));
      if (preferred !== this.preferredTgs.has(entryKey(best))) return preferred ? e : best;
      return signature(e).length > signature(best).length ? e : best;
    });
    this._groups.set(winner, copies);
    return winner;
  }

  _enqueue(e, received = Date.now()) {
    if (this.skipDuplicates) {
      this._arrivals.set(e, received);
      const sig = signature(e);
      if (sig) {
        const i = this.queue.findIndex(q => this._copies(q).every(other => sameDispatch(sig, signature(other))));
        if (i >= 0) {
          const first = this.queue[i];
          const copies = this._copies(first);
          this._groups.delete(first);
          copies.push(e);
          const winner = this.queue[i] = this._choose(copies);
          if (this._fresh.has(first)) this._fresh.add(winner);
          if (this.transcriptWait?.entry === first && winner !== first) this._cancelTranscriptWait();
          return;
        }
      }
    }
    if (this.queue.length >= QUEUE_MAX) this._defer(e);
    else this.queue.push(e);
  }

  _waitForCopies(e) {
    const first = this._copies(e)[0];
    const remaining = this._arrivals.get(first) + COPY_WAIT_MS - Date.now();
    if (!(remaining > 0)) return false;
    clearTimeout(this._copyTimer);
    this._copyTimer = setTimeout(() => {
      this._copyTimer = null;
      this._kick();
      this.onChange();
    }, remaining);
    return true;
  }

  _eligible(e) {
    return (!this.maxAge || completedMs(e) >= Date.now() - this.maxAge * 1000) && this.allowed(e);
  }

  _retryCopy(cur) {
    if (!cur.pending || cur.from !== "live" || !this.skipDuplicates || !this.liveFeed) return false;
    const others = this._copies(cur.entry).filter(e => e !== cur.entry && this._eligible(e));
    if (!others.length) return false;
    this._groups.delete(cur.entry);
    this._arrivals.set(others[0], Date.now() - COPY_WAIT_MS);
    this.queue.unshift(this._choose(others));
    return true;
  }

  _rememberDuplicates(entries, winner, playedPath) {
    if (!entries.length) return;
    // Track the original choice independently of later manual playback.
    this.duplicateWinners.add(playedPath);
    if (this.duplicateWinners.size > PLAYED_KEEP)
      this.duplicateWinners.delete(this.duplicateWinners.values().next().value);
    for (const e of entries) {
      this.duplicateCount++;
      const playedSite = winner.tg === e.record.talkgroup ? winner.site || "Site " + winner.siteId : "";
      this.duplicateCalls.set(e.path, playedSite ? {...e, playedSite} : e);
      if (this.duplicateCalls.size > PLAYED_KEEP) this.duplicateCalls.delete(this.duplicateCalls.keys().next().value);
    }
  }

  // Only a successful audio start establishes a winner. Retain small signatures
  // for copies whose recorder notification arrives after playback started.
  _commitDispatch(e) {
    const copies = this._copies(e);
    this._groups.delete(e);
    const winner = signature(e);
    if (winner) {
      this._recentDispatches.unshift({path:e.path, winner, signatures:copies.map(signature)});
      this._recentDispatches.length = Math.min(PLAYED_KEEP, this._recentDispatches.length);
    }
    const skipped = copies.filter(other => other !== e && this._eligible(other));
    this._rememberDuplicates(skipped, winner, e.path);
    return skipped;
  }

  _lateCopy(e) {
    const copies = this._copies(e);
    const signatures = copies.map(signature);
    if (!signatures[0]) return false;
    const group = this._recentDispatches.find(g =>
      signatures.every(c => g.signatures.every(sig => sameDispatch(c, sig))));
    if (!group) return false;
    group.signatures.push(...signatures);
    this._groups.delete(e);
    this._rememberDuplicates(copies, group.winner, group.path);
    const rows = this.played.slice();
    const i = rows.findIndex(row => row.path === group.path);
    rows.splice(i < 0 ? 1 : i + 1, 0, ...copies);
    this.played = rows.slice(0, PLAYED_KEEP);
    return true;
  }

  /** A recording just finished on the recorder. */
  offer(e, kick = true) {
    if (this._seen.has(e.path) || this._overflow.has(e.path)) return;
    this._remember(e.path);
    if (!this.liveFeed) return;
    if (!this._selected(e) || (this.maxAge && completedMs(e) < Date.now() - this.maxAge * 1000)) return;
    if (!this.autoPlayable(e)) {
      const activity = this._activity(e);
      if (activity && !this.played.some(p => p.path === e.path)) {
        this.played = [activity, ...this.played];
        this._trimEncryptedHistory();
        if (kick) this.onChange();
      }
      return;
    }
    // A long pause or a large search can outlast the rolling cache.
    if (this._recent.length === SEEN_MAX && (this.current?.entry.path === e.path ||
        this.queue.some(q => this._copies(q).some(copy => copy.path === e.path)) || this.played.some((q) => q.path === e.path))) return;
    if (kick && !this.waitingForAudio && !this.current && !this.paused && !this.waitingCount && !this.history && !this.search) this._fresh.add(e);
    // Once a copy has started, a late notification can be recorded immediately.
    if (this.skipDuplicates && this.current?.from === "live" && !this.current.pending && this._lateCopy(e)) {
      if (kick) this.onChange();
      return;
    }
    if (this._overflow.size) this._defer(e);
    else this._enqueue(e);
    this._trimQueueSize();
    if (this._overflow.size) this._refill();
    if (kick) {
      this._kick();
      this.onChange();
    }
  }

  // Drop in playback order, including compact entries beyond the playback buffer.
  _trimQueueSize() {
    if (!this.maxQueueSize || this.waitingCount <= this.maxQueueSize) return false;
    const excess = this.waitingCount - this.maxQueueSize;
    this.queue.splice(0, excess);
    while (this.waitingCount > this.maxQueueSize) {
      this._removeDeferred(this._overflow.values().next().value);
    }
    if (this.transcriptWait && this.queue[0] !== this.transcriptWait.entry) this._cancelTranscriptWait();
    return true;
  }

  setQueueLimit(limit) {
    this.maxQueueSize = limit;
    if (this._trimQueueSize()) {
      this._kick();
      this._refill();
      this.onChange();
    }
  }

  get waitingCount() {
    return this.queue.length + this._overflow.size;
  }

  *waitingEntries() {
    yield* this.queue;
    yield* this._overflow.values();
  }

  // No unit lists, error intervals or audio in overflow. A path uniquely identifies
  // a recording even when several calls overlap or have identical start times.
  _defer(e) {
    if (this._groups.has(e)) {
      const copies = this._groups.get(e);
      this._groups.delete(e);
      for (const copy of copies) this._defer(copy);
      return;
    }
    const { short_name, talkgroup, talkgroup_tag, call_length } = e.record;
    const stop_time_ms = completedMs(e);
    this._overflow.set(e.path, { received: this._arrivals.get(e) ?? Date.now(), path: e.path, patched: isPatched(e.record), record: {
      short_name, talkgroup, talkgroup_tag, call_length, encrypted: e.record.encrypted,
      decrypted: e.record.decrypted, call_length_ms: e.record.call_length_ms, start_time_ms: startMs(e), stop_time_ms
    } });
    if (this._overflow.size === 1 || this._oldestOverflow !== Infinity) {
      this._oldestOverflow = Math.min(this._oldestOverflow, stop_time_ms);
    }
  }

  get oldestWaiting() {
    // Recalculate only after removing the oldest overflow record.
    if (this._oldestOverflow === Infinity && this._overflow.size) {
      for (const e of this._overflow.values()) this._oldestOverflow = Math.min(this._oldestOverflow, completedMs(e));
    }
    let oldest = this._oldestOverflow;
    for (const e of this.queue) oldest = Math.min(oldest, completedMs(e));
    return oldest;
  }

  _removeDeferred(e) {
    this._overflow.delete(e.path);
    if (completedMs(e) === this._oldestOverflow) this._oldestOverflow = Infinity;
  }

  _keepWaiting(keep) {
    this.queue = this.queue.flatMap(e => {
      if (!this._groups.has(e)) return keep(e) ? [e] : [];
      const copies = this._copies(e).filter(keep);
      this._groups.delete(e);
      return copies.length ? [this._choose(copies)] : [];
    });
    for (const e of this._overflow.values()) if (!keep(e)) this._removeDeferred(e);
    if (!this._overflow.size) this._clearRetry();
    if (this.transcriptWait && this.queue[0] !== this.transcriptWait.entry) this.refreshTranscriptWait();
  }

  // The age cap applies only to waiting live calls, never history or Search.
  pruneQueue(now = Date.now()) {
    if (!this.maxAge) return;
    const cutoff = now - this.maxAge * 1000;
    if (this.oldestWaiting >= cutoff) return;
    this._keepWaiting(e => completedMs(e) >= cutoff);
    this._refill();
    this.onChange();
  }

  _resetWaiting() {
    clearTimeout(this._copyTimer);
    this._recentDispatches = [];
    this._cancelTranscriptWait();
    this.queue = [];
    this._overflow.clear();
    this._oldestOverflow = Infinity;
    this._generation++;
    this._clearRetry();
  }

  clearQueue() {
    this._resetWaiting();
    this.onChange();
  }

  // Stop all runs and invalidate pending refills. Jump to live waits for the next call.
  stopListening(live = false) {
    this.lastEnd = null;
    this._stop();
    this.blocked = this.paused = this.history = false;
    this.search = null;
    this.liveFeed = live;
    this.clearQueue();
  }

  // Leave replay or Search and play the waiting queue at the user's selected speed.
  catchUpQueue(recentOnly = false) {
    this.lastEnd = null;
    this.player.endDelay?.();
    const cutoff = Date.now() - 30000;
    if (recentOnly) this._keepWaiting(e => completedMs(e) >= cutoff);
    this.history = false;
    this.paused = false;
    this.search = null;
    if (this.current && (this.current.from !== "live" ||
        (recentOnly && completedMs(this.current.entry) < cutoff))) {
      this._stop();
    } else if (this.current?.resumeAt != null) this._play(this.current);
    this._refill();
    this._kick();
    this.onChange();
  }

  // ---- keys ----

  // Opening or closing the Search panel alone never changes the live indicator.
  get liveWaiting() {
    return this.liveFeed && (this.paused || this.current?.queued || this.current?.from === "replay" ||
      this.current?.from === "search" || (!this.current && this.waitingCount > 0));
  }

  // The Search label controls live collection without interrupting a recording.
  toggleSearchLive() {
    if (!this.search && !this.history && this.current?.from !== "search" && this.current?.from !== "replay")
      return this.toggleLiveFeed();
    this.liveFeed = !this.liveFeed;
    if (!this.liveFeed) this.clearQueue();
    else this.onChange();
    return true;
  }

  // The Search progress menu's explicit jump always takes effect immediately.
  jumpFromPlayback() {
    this.liveFeed = true;
    this.catchUpQueue();
  }

  toggleLiveFeed() {
    // First enable collection without restarting a playing or paused result.
    // Once collecting, the next tap leaves Search for the oldest waiting call.
    if (!this.liveFeed && this.current?.from === "search") return this.toggleSearchLive();
    if (this.current?.from === "replay" || this.history ||
        this.current?.from === "search" || this.search) {
      this.jumpFromPlayback();
    } else if (this.liveFeed) {
      this.stopListening();
    } else {
      this.liveFeed = true;
      this._kick();
      this.onChange();
    }
    return true;
  }

  // Live Feed alone controls collection. Offline PAUSE needs an actual recording.
  get canPause() {
    return this.liveFeed || this.current?.from === "search" || this.current?.from === "replay";
  }

  togglePause() {
    if (!this.canPause) return false;
    if (this.paused) {
      this.lastEnd = null;
      this.paused = false;
      if (this.current) this._play(this.current);
      else this._kick();
    } else {
      this.paused = true;
      if (this.current) this.current.resumeAt = this.player.stop({ keepAudio: true });
    }
    this.onChange();
    return true;
  }

  skip() {
    this.lastEnd = null;
    if (this.transcriptWait) {
      this.paused = false;
      this._kick(true);
      this.onChange();
      return true;
    }
    if (!this.current) {
      if (!this.waitingCount) return false;
      // Nothing playing but calls waiting (paused): drop the next one.
      if (this.queue.length) this.queue.shift();
      else this._removeDeferred(this._overflow.values().next().value);
      this._refill();
      this.onChange();
      return true;
    }
    this._stop({ keepAhead:true });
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
    const rows = this.current?.from === "replay" ? this.historyRows : this.played;
    if (idx >= rows.length) idx = rows.length - 1;
    while (idx < rows.length && idx >= 0 && (rows[idx].skippedEncryption || noAudio(rows[idx]))) idx++;
    if (idx < 0 || idx >= rows.length) return false;
    this.playHistory(idx);
    return true;
  }

  /** Held REPLAY LAST: `n` recordings further back in the played list than the one playing now (or the last one), stopping at the oldest. */
  replayBack(n) {
    const rows = this.current?.from === "replay" ? this.historyRows : this.played;
    if (!rows.length) return false;
    const base = this.current?.from === "replay" ? this._replayIdx : 0;
    const targets = [];
    for (let i = base; i < rows.length; i++) {
      if (!rows[i].skippedEncryption && !noAudio(rows[i])) targets.push(i);
    }
    if (!targets.length) return false;
    const idx = targets[Math.min(n, targets.length - 1)];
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
      const targets = [];
      for (let i = 0; i < this._replayIdx; i++) {
        if (this.allowed(this.historyRows[i], false)) targets.push(i);
      }
      if (!targets.length) return "end";
      this.playHistory(targets[Math.max(targets.length - n, 0)]);
      return "history";
    }
    if (cur?.from === "search" && this.search) {
      const { list } = this.search;
      const here = this.search.next - 1;
      const ok = (i) => this.autoPlayable(list[i]);
      let to = Math.min(here + n, list.length - 1);
      while (to > here && !ok(to)) to--; // encrypted results are passed over, as when results play on
      if (to <= here) return "end";
      this.paused = false;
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
    const e = this.historyRows[idx];
    if (!e || noAudio(e)) return false;
    // During the silence check the call isn't in history yet. Resume it
    // after replay, or return to that search result when the run continues.
    if (this.current?.pending && this.current.from === "live") this._requeueLive();
    // A live call cut short needn't be queued again: it's the newest in the history, so a run
    // comes back to it (and idx 0 is that call itself, restarted).
    // A search call cut short is the newest in the history (played[0]), so a run comes back to it.
    // Only a single older call replayed (run: false) needs it played again afterward. Before 1.2.0
    // it was always played again, so REPLAY LAST on a search call played it twice.
    if ((this.current?.pending || (idx > 0 && !run)) && this.current?.from === "search" && this.search) this.search.next = Math.max(0, this.search.next - 1);
    this.paused = false;
    this.history = run && idx > 0;
    this._replayIdx = idx;
    this._start(e, "replay");
    return true;
  }

  /** Where the call on screen is, in seconds. */
  get position() {
    if (this.transcriptWait) return 0;
    if (this.current && !this.current.pending) return this.current.resumeAt ?? this.player.position;
    return this.endedAt ?? 0;
  }

  /** The first tap: start the stream, and anything that was waiting for it. */
  start() {
    return this.player.unlock(this.idle).then(() => this.nudge());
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
    if (this.avoided.has(k)) this.clearAvoid(k);
    else this.setAvoid(k);
    return true;
  }

  setAvoid(k, minutes = 0) {
    this.avoided.add(k);
    if (minutes) this.avoidUntil.set(k, Date.now() + minutes * 60000);
    else this.avoidUntil.delete(k);
    if (this.holdTg === k) this.holdTg = null;
    this._filterQueue();
    const skipIt = this.current?.from === "live" || (this.current?.from === "replay" && this.history);
    if (this.current && entryKey(this.current.entry) === k && skipIt) {
      this._stop();
      this._kick();
    }
    this.onChange();
  }

  expireAvoids(now = Date.now()) {
    let changed = false;
    for (const [key, end] of this.avoidUntil) {
      if (end > now) continue;
      this.avoidUntil.delete(key);
      this.avoided.delete(key);
      changed = true;
    }
    if (changed) this.onChange();
    return changed;
  }

  clearAvoid(k) {
    this.avoidUntil.delete(k);
    this.avoided.delete(k);
    this.onChange();
  }

  clearAllAvoids() {
    const n = this.avoided.size;
    this.avoidUntil.clear();
    this.avoided.clear();
    this.onChange();
    return n;
  }

  // ---- Select Talkgroups ----

  isEnabled(k) {
    if (this.patchChoices.has(k)) return this.patchChoices.get(k);
    return this.only ? this.only.has(k) : !this.disabled.has(k);
  }

  setEnabled(keys, on) {
    for (const k of keys) {
      if (this.isTemporaryPatch(k)) {
        if (!this.playPatched) continue; // bulk ON/OFF skips disabled patch buttons
        this.patchChoices.set(k, on);
        if (on) {
          this.avoidUntil.delete(k);
          this.avoided.delete(k);
        }
        continue;
      }
      if (on) {
        this.disabled.delete(k);
        this.only?.add(k);
        this.avoidUntil.delete(k);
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
    this.patchChoices.clear();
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
    this.patchChoices.clear();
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
    if (!list[start] || noAudio(list[start])) return false;
    this.paused = false; // starting a line ends a PAUSE (such as the one ■ turns on)
    this.history = false;
    if (this.current?.from === "live" && this.current.entry.path !== list[start].path) this._requeueLive();
    this.search = autoplay ? { list, next: start + 1 } : null;
    this._start(list[start], "search");
    return true;
  }

  /** ■ on the playing search line: stop the run through search results. With LIVE FEED on, PAUSE
   *  turns on too, so nothing else starts: the queue is kept, new calls keep stacking up, and
   *  releasing PAUSE plays them. With Live Feed off, stopping ends the pause too. */
  stopSearchPlayback() {
    this.search = null;
    if (this.current?.from === "search") this._stop();
    this.paused = this.liveFeed;
    this.onChange();
  }

  /** Search's AUTOPLAY unticked: a run through the results ends after the call playing. */
  endSearchRun() {
    if (!this.search) return;
    this.search = null;
    this.onChange();
  }

  audioReady() {
    if (!this.waitingForAudio) return;
    this.waitingForAudio = false;
    this._kick();
    this.onChange();
  }

  // ---- inside ----

  // Peek without consuming rows, starting timers, or committing duplicate groups.
  _nextRecording() {
    if (this.history) {
      const rows = this.historyRows;
      for (let i = this._replayIdx - 1; i >= 0; i--)
        if (rows[i] && this.allowed(rows[i], false)) return rows[i];
    }
    if (this.search) {
      const {list, next} = this.search;
      for (let i = next; i < list.length; i++) {
        if (this.autoPlayable(list[i])) return list[i];
      }
    }
    if (this.liveFeed && !this.waitingForAudio) return this.queue.find(e => this._eligible(e));
  }

  _syncPreload() {
    const p = this.player;
    if (!p.preload) return;
    // Keep an existing request during the duplicate or transcript wait.
    const active = !this.paused && !this.blocked && (p.playing || (!this.current && p.ahead));
    const next = active && this._nextRecording();
    const r = next?.record;
    const ms = r && (r.call_length_ms ?? r.call_length * 1000);
    p.preload(ms > 0 && ms <= 30000 ? this.urlFor(next) : null);
  }

  _kick(bypassTranscript = false) {
    if (this.paused || this.current) return;
    // A run through the history comes first: the next newer call heard, until the newest.
    while (this.history) {
      const next = this._replayIdx - 1;
      if (next < 0 || next >= this.historyRows.length) {
        this.history = false;
        break;
      }
      this._replayIdx = next;
      const e = this.historyRows[next];
      if (!this.allowed(e, false)) continue; // avoided, encrypted or outside a hold
      this._start(e, "replay", true);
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
      if (!this.autoPlayable(list[next])) continue;
      this._start(list[next], "search", true);
      return;
    }
    if (!this.liveFeed || this.waitingForAudio) return;
    while (this.queue.length) {
      let e = this.queue[0];
      if (this._groups.has(e)) {
        const copies = this._copies(e).filter(c => this._eligible(c));
        this._groups.delete(e);
        if (copies.length) e = this.queue[0] = this._choose(copies);
      }
      if (!this._eligible(e)) {
        this.queue.shift();
        this._cancelTranscriptWait();
        continue;
      }
      if (this.skipDuplicates) {
        if (this._lateCopy(e)) {
          this.queue.shift();
          this._cancelTranscriptWait();
          this._refill();
          continue;
        }
        if (this._waitForCopies(e)) return;
      }
      if (!bypassTranscript && this._awaitTranscript(e)) return;
      this.queue.shift();
      this._start(e, "live", true);
      this._refill();
      return;
    }
    this._refill();
  }

  // TRP sends history before hello. Wait until the socket accepts queries.
  reconnected() {
    const cur = this.current;
    if (cur?.tries) {
      cur.tries = 0;
      if (!this.paused && !this.player.playing) this._play(cur); // held until the recorder was back
    }
    this._clearRetry();
    this._refill();
  }

  _clearRetry() {
    clearTimeout(this._retry);
    this._retry = null;
    this._retryMs = 1000;
  }

  async _refill() {
    const room = QUEUE_MAX - this.queue.length;
    if (!this.liveFeed || room < REFILL_BATCH || !this._overflow.size || !this.fetchBatch ||
        this._refilling || this._retry !== null) return;
    const batch = [];
    for (const e of this._overflow.values()) {
      batch.push(e);
      if (batch.length === REFILL_BATCH) break;
    }
    const generation = this._generation;
    const cancelled = () => generation !== this._generation;
    this._refilling = true;
    try {
      const got = await this.fetchBatch(batch, cancelled);
      if (cancelled()) return;
      const byPath = new Map(got.map(e => [e.path, e]));
      const cutoff = this.maxAge ? Date.now() - this.maxAge * 1000 : -Infinity;
      let missing = 0;
      for (const ref of batch) {
        // Skip entries removed by a filter, Search, Skip or an age limit during the request.
        if (this._overflow.get(ref.path) !== ref) continue;
        if (this.queue.length === QUEUE_MAX) break;
        this._removeDeferred(ref);
        const e = byPath.get(ref.path);
        if (!e) missing++;
        else if (completedMs(e) >= cutoff && this.allowed(e)) {
          this._enqueue(e, ref.received);
        }
      }
      if (missing) this.onError(missing === 1 ? "1 queued call no longer available" : missing + " queued calls no longer available");
      this._clearRetry();
    } catch {
      if (!cancelled() && this._overflow.size) {
        this._retry = setTimeout(() => {
          this._retry = null;
          this._refill();
        }, this._retryMs);
        this._retryMs = Math.min(30000, this._retryMs * 2);
      }
      return;
    } finally {
      this._refilling = false;
      if (cancelled()) this._refill();
    }
    this._kick();
    this._refill();
    this.onChange();
  }

  _requeueLive() {
    this.queue.unshift(this.current.entry);
    if (this.queue.length > QUEUE_MAX) {
      // Resume the interrupted live call first without exceeding the buffer.
      const pending = this._overflow;
      const oldest = this._oldestOverflow;
      this._overflow = new Map();
      this._defer(this.queue.pop());
      for (const [path, e] of pending) this._overflow.set(path, e);
      if (pending.size) this._oldestOverflow = oldest === Infinity ? Infinity : Math.min(oldest, this._oldestOverflow);
    }
    this._trimQueueSize();
  }

  _rememberSilence({path, record}) {
    this.silentCalls.delete(path);
    this.silentCalls.set(path, {path, record});
    if (this.silentCalls.size > PLAYED_KEEP) this.silentCalls.delete(this.silentCalls.keys().next().value);
    this.silenceDirty = true;
  }

  rememberScan(found) {
    this.lastSilentScan = found;
    if (!found.size) return;
    // Pages arrive newest first. Keep the newest calls when saving locally.
    const merged = new Map([...this.silentCalls, ...found]);
    this.silentCalls = new Map([...merged].sort((a,b) => startMs(a[1])-startMs(b[1])).slice(-PLAYED_KEEP));
    this.silenceDirty = true;
  }

  forgetSilence(path) {
    this.lastSilentScan?.delete(path);
    if (this.silentCalls.delete(path)) this.silenceDirty = true;
  }

  _start(e, from, automatic = false) {
    this._cancelTranscriptWait();
    // A result in the list may never play (single play, stop, skip or a new
    // selection). Only remove the call whose playback actually starts.
    if (from === "search") {
      const pending = this._overflow.get(e.path);
      if (pending) this._removeDeferred(pending);
      const i = this.queue.findIndex(q => this._copies(q).some(copy => copy.path === e.path));
      if (i >= 0) {
        const q = this.queue[i];
        const remaining = this._copies(q).filter(copy => copy.path !== e.path);
        this._groups.delete(q);
        if (remaining.length) this.queue[i] = this._choose(remaining);
        else this.queue.splice(i, 1);
      }
      this._remember(e.path);
    }
    // Only automatically advanced calls wait for the silence decision. A tap
    // always plays, including the first Search selection with AUTOPLAY on.
    if (!automatic) this.lastEnd = null;
    const now = Date.now();
    const earliest = this.lastEnd == null || (from === "live" && this.isCatchingUp?.())
      ? 0 : Math.min(now, this.lastEnd) + this.recordingDelay;
    const check = automatic && from !== "replay" && (this.skipSilent || (from === "live" && this.skipDuplicates));
    this.current = { entry:e, from, earliest, pending:check || earliest > now };
    if (from === "live") this.current.queued = !this._fresh.delete(e);
    if (!this.current.pending) this._present(this.current);
    this._play(this.current);
    if (from === "search") this._refill();
    this.onChange();
  }

  _present(cur) {
    cur.pending = false;
    const { entry: e, from } = cur;
    this.display = e;
    this.endedAt = null;
    if (from === "replay" && e.skippedEncryption) {
      delete e.skippedEncryption;
      this.played = this.played.slice();
    }
    if (from !== "replay") {
      const skipped = from === "live" && this.skipDuplicates ? this._commitDispatch(e) : [];
      const paths = skipped.length ? new Set(skipped.map(item => item.path)) : null;
      const previous = this.played.filter(p => p.path !== e.path && !paths?.has(p.path));
      this.played = [e, ...skipped, ...previous].slice(0, PLAYED_KEEP);
      this._replayIdx = 0;
    }
  }

  _play(cur) {
    this._playId++;
    const at = cur.resumeAt ?? 0;
    cur.resumeAt = undefined;
    // An alert tone (flagged talkgroup or unit) plays just before a call that starts from the top.
    const lead = at === 0 && this.leadFor ? this.leadFor(cur.entry) : null;
    if (lead) cur.alert = true;
    const earliest = cur.earliest;
    cur.earliest = 0;
    this.player.play(this.urlFor(cur.entry), at, lead,
      cur.from !== "replay" && cur.pending && (this.skipSilent || this._groups.has(cur.entry)), earliest);
  }

  _stop(options) {
    if (!this.current) return;
    const at = this.player.stop(options);
    if (!this.current.pending) this.endedAt = at;
    this.current = null;
    if (!this.liveFeed) this.paused = false;
  }

  _finished() {
    if (!this.current || this.paused) return;
    if (!this.current.pending) this.endedAt = this.player.duration || this.player.position;
    this.current = null;
    this._kick();
    this.onChange();
  }

  _filterQueue() {
    this._keepWaiting(e => this.allowed(e));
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
