// TRP ScannerPro: the screen, keys and panels. The playback rules are in engine.js.
// Parts of the app are in their own files: search.js (Search, COLUMNS), layout.js (rotation, desktop
// layout, fitting the screen), lists.js (alert tones, flags, talkgroup names, scan lists, unit
// names) and settings.js (the menu, backup and restore, EDIT KEYS). What each part ran as the app
// loaded is in an init function that this file calls where that part used to be, so everything still
// runs in the same order.
import { TrunkClient, escapeHtml as esc } from "/api/client.js";
import { showSleep, cancelSleep, sleepActive, initPlaybackControls, showQueueAge, showSearchProgress } from "./playback-controls.js?v=1.7.5-11";
import { siteActivity, openMonitor, recorderDetails, archiveInfo } from "./radio.js?v=1.7.5-11";
import { Scanner, encryption, droppedEncrypted, noAudio, tgKey, entryKey, isPatched } from "./engine.js?v=1.7.5-11";
import { recordedVoice, RecordingMissing, recordingExpired, watchSizes } from "./recording.js?v=1.7.5-11";
import { StreamPlayer } from "./player.js?v=1.7.5-11";
import {
  queryCalls, searchFor, refreshBookmarks, queuedCalls, cellHtml, COL, cols, sizeColumns, fillSites, initSearch, markSearchPlaying, openSearch, releaseFinishedSearch, startMs
} from "./search.js?v=1.7.5-11";
import {
  applyOrientation, cycleOrientation, dockSearch, expandDisplay, leaveDisplay, initLayout, IS_IOS, layout, needsTapForLock,
  orient, remeasure
} from "./layout.js?v=1.7.5-11";
import {
  pickScanList, cycleLists, openSheet, closeSheet, sheetEscape, orderSheet, savedOrder, drawListName, setTalkgroupsEnabled, initLists, editTgGroup, onHold, prepareUnits, loadedList, saveLists, setScanListName, talkgroupsOff
} from "./lists.js?v=1.7.5-11";
import { drawQuality, initDetails, openDetails, refreshTranscript } from "./details.js?v=1.7.5-11";
import { transcript, connectTranscripts, transcriptTimedOut, expectsTranscript, learnTranscripts } from "./transcripts.js?v=1.7.5-11";
import { initPerformance, beginRequest } from "./performance.js?v=1.7.5-11";
import { markDuplicate, encryptionBadge, refreshSearchTranscript, search, stepSearch, toggleFilters } from "./search.js?v=1.7.5-11";
import { callSignals, initSignals, drawSignalSettings, playbackTint } from "./signals.js?v=1.7.5-11";
import { duration, pref } from "./ui-helpers.js?v=1.7.5-11";
import { initCodes, openCodes } from "./codes.js?v=1.7.5-11";
import {
  resetGuideSearch, drawMenu, toggleAudioFilters, initBackup, initButtonLayout, initMenu, layoutEditing, panels, startLayout
} from "./settings.js?v=1.7.5-11";

const VERSION = "1.7.5";
// Key style preference: a backlight color (orange is the default) or "unlit" (shown as "Backlight
// off": the same keys with no color).
// Desktop layout (a window 1000px or wider, driven by a mouse): the scanner on the left, the history
// and Search in a wide panel on the right, 1200px at most and centered. Phones, tablets and the
// installed Android app never match (no fine pointer that hovers), so they keep their layout.
const DESKTOP_MQ = matchMedia("(min-width: 1000px) and (hover: hover) and (pointer: fine)");
DESKTOP_MQ.addEventListener?.("change", () => remeasure());
// A narrow desktop window still has browser tabs.
const tabPointer = matchMedia("(hover: hover) and (pointer: fine)");
const appTitle = document.title;
// Shared order for KEY COLORS, Key colors and the Edit Keys color picker.
const KEY_STYLES = ["unlit", "orange", "green", "blue", "cyan", "red", "purple", "yellow", "mixed"];
// New installs start with Backlight off keys (1.1.0; it was glowing orange). Someone who already used
// the app without ever picking a style had orange by default: they keep it (saved just below).
const DEFAULT_KEY_STYLE = "unlit";
// Saved names from earlier versions: "glow" (before v0.6.3) is orange; "classic" (the oval keys,
// taken out in v0.7.7) is unlit.
function keyStyleOf(v) {
  if (v === "glow") return "orange";
  if (v === "classic") return "unlit";
  return KEY_STYLES.includes(v) ? v : DEFAULT_KEY_STYLE;
}
export function keyStyleLabel(style) {
  return style === "unlit" ? "Unlit" : style === "mixed" ? "Mixed" : "Glowing " + style;
}
function applyKeyStyle(v, mix = pref.get("keyMix", {})) {
  v = keyStyleOf(v);
  const control = $("keyStyleOpt");
  control.value = v;
  control.firstElementChild.dataset.keyColor = v;
  control.firstElementChild.textContent = keyStyleLabel(v);
  for (const c of KEY_STYLES) document.body.classList.toggle(`keys-${c}`, v === c);
  for (const key of document.querySelectorAll(".key[data-act]")) {
    if (v === "mixed") {
      const color = keyStyleOf(mix?.[key.dataset.act]);
      key.dataset.keyColor = color === "mixed" ? DEFAULT_KEY_STYLE : color;
    } else delete key.dataset.keyColor;
  }
}
const $ = (id) => document.getElementById(id);
// Settings sliders (Volume, PLAYBACK SPEED) are drawn by the app, not the browser: the blue fill
// runs to the middle of the knob and the gray track ends under the knob at full, so no gray shows
// past the end. (Chrome's own slider left a strip of gray past the knob at full.)
function rangeFill(el) {
  const min = Number(el.min || 0), max = Number(el.max || 100);
  const f = max > min ? (Number(el.value) - min) / (max - min) : 0;
  el.style.setProperty("--fill", String(Math.max(0, Math.min(1, f))));
}
document.addEventListener("input", (ev) => ev.target.matches?.('.menu input[type="range"]') && rangeFill(ev.target));
let keysLocked = pref.get("keysLocked", false) === true; // PAUSE held: Lock Keys (below)
{
  let had = false;
  try {
    had = Object.keys(localStorage).some((k) => k.startsWith("ts."));
  } catch {
    /* private mode */
  }
  // Saved either way, so the next opening (which finds saved settings) doesn't take a new user for an old one.
  if (pref.get("keyStyle", null) === null) pref.set("keyStyle", had ? "orange" : DEFAULT_KEY_STYLE); // used before 1.1.0: keeps its orange keys
  const v = keyStyleOf(pref.get("keyStyle", DEFAULT_KEY_STYLE));
  if (v !== pref.get("keyStyle", DEFAULT_KEY_STYLE)) pref.set("keyStyle", v); // an old name: keep the new one
  applyKeyStyle(v);
}
// Night mode (HOLD TG held, or Settings > Night mode): the red-amber backlight, kept in this browser.
document.body.classList.toggle("night", pref.get("night", false) === true);
function setNight(on) {
  pref.set("night", on);
  document.body.classList.toggle("night", on);
  const box = document.getElementById("nightOpt");
  if (box) box.checked = on;
}
const RETRO = ["green", "amber"];
let retro = "";
try { localStorage.removeItem("ts.retroLcd"); } catch { /* private mode */ }
function applyRetro() {
  document.body.classList.toggle("retro", !!retro);
  for (const c of RETRO) document.body.classList.toggle(`retro-${c}`, retro === c);
}
function toggleRetro(color) {
  retro = retro === color ? "" : color;
  applyRetro();
}
// Settings > Screen backlight off: the display doesn't light up while calls play.
let backlightOff = pref.get("backlightOff", false);
// body.backlight-off: the playing line in the history and Search takes the unlit display's color too.
document.body.classList.toggle("backlight-off", backlightOff);
function setBacklightOff(on) {
  if (on) {
    cancelTap();
    clearTimeout(tapGlowTimer);
    tapGlowUntil = 0;
  }
  backlightOff = on;
  pref.set("backlightOff", on);
  document.body.classList.toggle("backlight-off", on);
  const box = document.getElementById("backlightOffOpt");
  if (box) box.checked = on;
  const sel = document.getElementById("backlightTimeoutOpt");
  if (sel) sel.disabled = on; // nothing to time out while the display stays unlit
  scheduleDraw();
}

// ---------- alert tones and unit names (saved in this browser) ----------
// Alert tones: a short tone just before a call from a flagged talkgroup (Select TG, a line held)
// or radio (the unit name box) starts to play. Only calls that play sound: a talkgroup turned off,
// avoided or held away from stays silent. Settings > Alert tones silences them all.
const TONES = { chirp: "Chirp", double: "Double chirp", warble: "Warble" };
const objPref = (k) => {
  const v = pref.get(k, {});
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
};
let alertTgs = objPref("alertTgs"); // tgKey → tone
let historyRevision = 0;
// Bookmarks keep the recorder path and call metadata only. Resolve the audio URL
// with the current connection when the user plays or downloads the call.
function readStoredCalls(key) {
  const saved = pref.get(key, []);
  return new Map((Array.isArray(saved) ? saved : [])
    .filter(e => e?.record && typeof e.path === "string").map(e => [e.path, e]));
}
export let bookmarks = readStoredCalls("bookmarks");
function saveBookmarks(next, expired = []) {
  try {
    localStorage.setItem("ts.bookmarks", JSON.stringify([...next.values()]));
  } catch {
    toast("Could not save bookmarks. Check browser storage.");
    return false;
  }
  updateBookmarks(next, expired);
  return true;
}
function updateBookmarks(next, expired) {
  bookmarks = next;
  historyRevision++;
  refreshBookmarks(expired);
  const mark = $("sheetBody").querySelector("[data-bookmark]");
  if (mark) mark.textContent = bookmarks.has(mark.dataset.bookmark) ? "UNMARK" : "MARK";
  scheduleDraw();
}
// If another tab changes the list, its newer choices supersede an in-flight scan.
window.addEventListener("storage", ev => {
  if (ev.key === "ts.bookmarks" || ev.key === null) updateBookmarks(readStoredCalls("bookmarks"), []);
});
export function clearBookmarks() {
  return saveBookmarks(new Map());
}
export function toggleBookmark(e) {
  if (!e?.path || !e.record) return false;
  const next = new Map(bookmarks);
  const remove = next.delete(e.path);
  if (!remove) next.set(e.path, { path: e.path, record: e.record, ...(e.audio === false ? { audio:false } : {}) });
  if (saveBookmarks(next)) toast(remove ? "Bookmark removed" : "Recording bookmarked");
  return true;
}
function removeExpired(entries) {
  // A bookmark removed and re-added during the check is a new selection.
  const paths = entries.filter(e => bookmarks.get(e.path) === e).map(e => e.path);
  if (!paths.length) return;
  const next = new Map(bookmarks);
  for (const path of paths) next.delete(path);
  if (saveBookmarks(next, paths)) toast(paths.length === 1 ? "1 expired bookmark removed" : paths.length + " expired bookmarks removed");
}
let checkingBookmarks = false;
export async function checkBookmarks() {
  if (checkingBookmarks || !rec.connected || !bookmarks.size) return;
  const age = Date.now() - pref.get("bookmarksChecked", 0);
  if (age >= 0 && age < DAY) return;
  checkingBookmarks = true;
  try {
    const expired = [];
    // Check one at a time, then update storage and both lists just once.
    for (const entry of [...bookmarks.values()]) {
      if (!rec.connected) return;
      if (!noAudio(entry) && bookmarks.get(entry.path) === entry && await recordingExpired(recordingUrl(entry))) expired.push(entry);
    }
    if (!rec.connected) return;
    removeExpired(expired);
    pref.set("bookmarksChecked", Date.now());
  } finally {
    checkingBookmarks = false;
  }
}
// A local unit name wins over the recording’s tag and the recorder’s unit list.
let units = objPref("unitNames");
// Flags (1.2.2): a small flag on a pole before a talkgroup's or a radio's name, set in the same box
// as its alert tone. Colored in the history, the Search lines and the boxes; on the display it's
// drawn in the display's own ink, like the rest of its text. The colors match the key styles' but
// aren't tied to them. Talkgroup flags: tgKey → color (ts.tgFlags); a radio's is kept with its name.
const FLAGS = { orange: "Orange", green: "Green", blue: "Blue", cyan: "Cyan", red: "Red", purple: "Purple", yellow: "Yellow", white: "White" };
let tgFlags = objPref("tgFlags");
const tgBacklights = objPref("tgBacklights");
function tgBacklight(k) {
  const color = tgBacklights[k];
  return typeof color === "string" ? flagOf(color) : "";
}
function setTgBacklight(keys, color) {
  for (const k of Array.isArray(keys) ? keys : [keys]) {
    if (flagOf(color)) tgBacklights[k] = color;
    else delete tgBacklights[k];
  }
  historyRevision++;
  pref.set("tgBacklights", tgBacklights);
  scheduleDraw();
}
const flagOf = (v) => (Object.hasOwn(FLAGS, v) ? v : "");
const tgFlag = (sys, tg) => flagOf(tgFlags[tgKey(sys ?? "", tg)]);
const unitFlag = (sys, uid) => flagOf(myUnit(sys, uid)?.flag);
// A colored flag for a list cell or a box (no text, so a cell's text and its search are unchanged).
const flagHtml = (c) => (flagOf(c) ? `<i class="tflag f-${c}" role="img" aria-label="${FLAGS[c]} flag"></i>` : "");
function setTgFlag(keys, c) {
  for (const k of Array.isArray(keys) ? keys : [keys]) {
    if (flagOf(c)) tgFlags[k] = c;
    else delete tgFlags[k];
  }
  historyRevision++;
  pref.set("tgFlags", tgFlags);
  scheduleDraw();
}
let alertsOn = pref.get("alertsOn", true) !== false;
const unitKey = (sys, uid) => `${sys ?? ""}:${uid}`;
const myUnit = (sys, uid) => units[unitKey(sys, uid)];
function unitLabel(sys, u) {
  return myUnit(sys, u.src)?.name || u.tag || rec.unitName(sys, u.src) || "";
}
function setUnit(sys, uid, { name = "", alert = "", flag = "" }) {
  const k = unitKey(sys, uid);
  name = String(name).trim().slice(0, 40);
  if (!TONES[alert]) alert = "";
  flag = flagOf(flag);
  if (!name && !alert && !flag) {
    delete units[k];
    const order = pref.get("unitOrder", []);
    if (Array.isArray(order) && order.includes(k)) pref.set("unitOrder", order.filter(id => id !== k));
  } else units[k] = { ...(name ? { name } : {}), ...(alert ? { alert } : {}), ...(flag ? { flag } : {}) };
  historyRevision++;
  pref.set("unitNames", units);
  scheduleDraw();
}
// Talkgroup names set on this phone (1.2.0): tgKey → name, set by holding a talkgroup in Select TG.
// Like unit names, yours wins over the recorder's everywhere in the app; the recorder's is kept and
// still found by the search boxes. Never sent to the recorder.
let tgNames = objPref("tgNames");
const myTgName = (k) => tgNames[k] || "";
function setTgName(k, name) {
  name = String(name).trim().slice(0, 40);
  if (name) tgNames[k] = name;
  else delete tgNames[k];
  historyRevision++;
  pref.set("tgNames", tgNames);
  syncTabTitle();
  scheduleDraw();
}
function setTgAlert(keys, tone) {
  for (const k of Array.isArray(keys) ? keys : [keys]) {
    if (TONES[tone]) alertTgs[k] = tone;
    else delete alertTgs[k];
  }
  pref.set("alertTgs", alertTgs);
}
function alertToneFor(entry) {
  if (!alertsOn) return null;
  const r = entry.record;
  let tone = alertTgs[entryKey(entry)];
  if (!tone) {
    const ids = (r.srcList?.length ? r.srcList.map((x) => x.src) : [r.src]).filter((u) => u > 0);
    for (const id of ids) {
      tone = myUnit(r.short_name, id)?.alert;
      if (tone) break;
    }
  }
  return TONES[tone] ? tone : null;
}
// The tones, made once: a rising chirp, two short beeps, or a two-note warble, then a short gap.
const toneBufs = new Map();
function toneBuffer(tone) {
  const ctx = player.ctx;
  if (!ctx || !TONES[tone]) return null;
  if (toneBufs.has(tone)) return toneBufs.get(tone);
  const sr = ctx.sampleRate;
  const parts = {
    chirp: [[0.16, 1100, 2600]],
    double: [[0.09, 1800, 1800], [0.06, 0, 0], [0.09, 1800, 1800]],
    warble: Array.from({ length: 6 }, (_, i) => [0.075, i % 2 ? 1500 : 1000, i % 2 ? 1500 : 1000]),
  }[tone];
  const gap = 0.25;
  const len = parts.reduce((n, p) => n + p[0], 0) + gap;
  const buf = ctx.createBuffer(1, Math.ceil(len * sr), sr);
  const d = buf.getChannelData(0);
  let i = 0, ph = 0;
  for (const [secs, f0, f1] of parts) {
    const n = Math.round(secs * sr);
    const fade = Math.min(n / 2, Math.round(0.004 * sr));
    for (let j = 0; j < n; j++, i++) {
      if (!f0) continue;
      ph += (2 * Math.PI * (f0 + ((f1 - f0) * j) / n)) / sr;
      const env = Math.min(1, j / fade, (n - j) / fade);
      d[i] = 0.32 * env * Math.sin(ph);
    }
  }
  toneBufs.set(tone, buf);
  return buf;
}
// A sample of a tone (picking one), at the volume calls play at.
function playTone(tone) {
  const b = toneBuffer(tone);
  if (!b) return;
  const src = player.ctx.createBufferSource();
  src.buffer = b;
  src.connect(player.gain);
  src.onended = () => { src.onended = null; src.disconnect(); };
  src.start();
}

// ---------- recorder link ----------
const rec = new TrunkClient({ historyLimit: 500 });
const player = new StreamPlayer($("player"), anchorWav());
export const recordingUrl = e => rec.callUrl(e, "m4a");
function recordingInfo(e) {
  const r = e.record, date = startOf(r);
  // TRP paths omit the extension. recordingFile adds the actual audio format.
  const base = e.path?.split("/").pop() || r.talkgroup + "-" + ymd(date) + "_" + hms(date).replaceAll(":", "");
  const name = [r.short_name, base].filter(Boolean).join("-").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
  return { name, date, url: recordingUrl(e) };
}
let catchingUp = false;
let startLivePending = pref.get("startLive", false) === true;
const scanner = new Scanner({
  player,
  urlFor: recordingUrl,
  onChange: () => {
    releaseFinishedSearch();
    if (scanner.liveFeed) startLivePending = false; // A manual choice before the first connection wins.
    if (catchingUp && (!scanner.liveFeed || (scanner.current ? scanner.current.from !== "live" : !scanner.waitingCount))) {
      catchingUp = false;
      applyPlaybackSpeed();
    }
    scheduleDraw();
    syncTabTitle();
    syncMsState(); // the lock screen's play/pause (1.2.1), drawn or not
    if (scanner.idle || document.visibilityState === "hidden") checkIdle();
  },
  onError: (m) => toast(m),
  fetchBatch: queuedCalls,
  linked: () => rec.connected,
  leadFor: (e) => {
    const t = alertToneFor(e);
    return t ? toneBuffer(t) : null;
  },
});

scanner.isCatchingUp = () => catchingUp;
scanner.silentCalls = readStoredCalls("silentCalls");
scanner.skipDuplicates = pref.get("skipDuplicates", false) === true;
const preferred = pref.get("preferredTgs", []);
scanner.preferredTgs = new Set(Array.isArray(preferred) ? preferred.filter(k => typeof k === "string") : []);
scanner.skipSilent = pref.get("skipSilent", true) !== false;
scanner.onSilentSkip = e => {
  const minute = listeningMinute(e.record);
  minute.skipped = (minute.skipped ?? 0) + 1;
  statsDirty = true;
};

player.addEventListener("error", ev => {
  if (!(ev.detail instanceof RecordingMissing) || !rec.connected) return;
  scanner.forgetSilence(scanner.current?.entry.path);
  const mark = bookmarks.get(scanner.current?.entry.path);
  if (mark) removeExpired([mark]);
});

let primed = false;
let startupWindow;
async function fillStartup({ from, to }) {
  // Only metadata. Bound sparse selections just as we bound reconnect catch-up.
  let cursor;
  try {
    for (let page = 0; page < GAP_PAGES; page++) {
      const result = await queryCalls({ from, to: to + 1, limit: 500, cursor });
      if (result.error || !result.entries?.length) break;
      learnTranscripts(result.entries);
      const full = scanner.addStartup(result.entries, from, to);
      scheduleDraw();
      if (full || !result.next || cursor === result.next) break;
      cursor = result.next;
    }
  } catch { /* Keep the rows received before a disconnect. */ }
}

// On connecting, the recorder lists only its latest calls (300). After a longer time away, the ones
// between the last call known here and that list are asked for too, so the queue has no gap.
const GAP_PAGES = 10; // of 500 calls, newest first
let newestAt = 0; // start of the newest call known here
let gapFrom = 0; // where a gap not filled yet starts
const noteNewest = entries => {
  for (const e of entries) newestAt = Math.max(newestAt, +startOf(e.record) || 0);
};
async function fillGap(entries) {
  let older = [];
  try {
    const from = gapFrom - 120000; // calls can end, and arrive, out of order
    const to = Math.min(...entries.map(e => +startOf(e.record) || Infinity)) + 1;
    let cursor;
    for (let i = 0; i < GAP_PAGES && from < to; i++) {
      const res = await queryCalls({ from, to, limit: 500, ...(cursor ? { cursor } : {}) });
      if (res.error) throw new Error(res.error);
      older = older.concat(res.entries);
      cursor = res.next;
      if (!cursor) break;
    }
    gapFrom = 0;
  } catch {
    // Disconnected again: the next connection asks again.
  }
  scanner.catchUp([...entries, ...older]);
}
let listed = null; // the latest list, waiting for the connection to be ready for questions
rec.on("connection", (up) => {
  if (up && startupWindow) {
    if (rec.capabilities.includes("calls")) fillStartup(startupWindow);
    startupWindow = null;
  }
  const entries = listed;
  listed = null;
  if (!up || !entries) return;
  if (rec.capabilities.includes("calls")) fillGap(entries);
  else {
    gapFrom = 0;
    scanner.catchUp(entries);
  }
});
rec.on("history", (m) => {
  learnTranscripts(m.entries);
  const dropped = (m.dropped ?? []).map(droppedEncrypted).filter(Boolean);
  listed = null;
  if (!primed) {
    scanner.prime([...m.entries, ...dropped]);
    const minutes = pref.get("startupHistoryMin", 0);
    if ([5, 10, 15, 30, 45, 60].includes(minutes)) {
      const to = Date.now(), from = to - minutes * 60000;
      if (!scanner.addStartup([...m.entries, ...dropped], from, to) && (m.next || m.entries.length >= 300) &&
          m.entries.every(e => startMs(e) >= from)) startupWindow = { from, to };
      scheduleDraw();
    }
    primed = true;
  } else {
    if (scanner.liveFeed && scanner.encryption.showNoAudio && dropped.length) scanner.catchUp(dropped);
    if (!scanner.liveFeed) gapFrom = 0;
    else if (newestAt && scanner.allNew(m.entries)) gapFrom ||= newestAt;
    if (gapFrom && m.entries.length && !rec.connected) listed = m.entries;
    else scanner.catchUp(m.entries);
  }
  noteNewest(m.entries);
  for (const e of m.entries) learnTalkgroup(e);
  learnUnits(m.entries);
  learnPatches(m.entries);
  if (!$("searchPanel").hidden) fillSites(); // their sites (1.2.1)
});
rec.on("concluded", (m) => {
  learnTranscripts([m.entry]);
  noteNewest([m.entry]);
  learnTalkgroup(m.entry);
  learnUnits([m.entry]);
  learnPatches([m.entry]);
  scanner.offer(m.entry);
});
export const lookupTranscript = connectTranscripts(rec, queryCalls, matches => {
  refreshTranscript(matches);
  refreshSearchTranscript(matches);
  if (cols.history.includes("transcript")) {
    scanner.historyRows.forEach(entry => {
      if (!matches(entry)) return;
      const cell = historyRows?.get(entry)?.querySelector(".c-transcript");
      if (cell) cell.textContent = transcript(entry);
    });
  }
  if (matches(scanner.display)) scheduleDraw();
  if (matches(scanner.transcriptWait?.entry)) scanner.refreshTranscriptWait();
}, pref, scanner);
scanner.needsTranscript = e => expectsTranscript(e) && !transcript(e);
scanner.checkTranscript = lookupTranscript;
scanner.onTranscriptTimeout = e => { if (rec.connected) transcriptTimedOut(e); };
setInterval(() => {
  const wait = scanner.transcriptWait;
  if (!wait) return;
  if (Date.now() >= wait.deadline || transcript(wait.entry)) scanner.refreshTranscriptWait();
  else lookupTranscript(wait.entry);
}, 5000);
let transcriptEntry;
rec.on("change", () => scheduleDraw());

// Talkgroups seen in recordings that the talkgroup file doesn't list (kept on this phone).
const heard = pref.get("heard", {});
// The recorder directory is authoritative, including ignored rows and edits.
// Local aliases never make a TG known. Keep learned patch supergroups separate.
scanner.isUnknown = r => !!r.short_name && Number.isSafeInteger(r.talkgroup) && r.talkgroup > 0 &&
  !isPatched(r) && !currentPatches.has(tgKey(r.short_name, r.talkgroup)) &&
  !heard[tgKey(r.short_name, r.talkgroup)]?.patched &&
  !rec.talkgroups(r.short_name).has(r.talkgroup);

let pendingTgRefresh = false;
function refreshOpenTalkgroups() {
  if ($("selectPanel").hidden || pendingTgRefresh) return;
  pendingTgRefresh = true;
  requestAnimationFrame(() => {
    pendingTgRefresh = false;
    drawTalkgroups();
  });
}
rec.on("talkgroups", refreshOpenTalkgroups);
rec.on("talkgroupEdited", refreshOpenTalkgroups);
// Radios named in the calls this phone has seen (saved as ts.unitDir: unitKey → the name on the
// call), so Search can find a radio by name long after its calls left the recent list. Newest
// kept, UNIT_DIR_MAX at most (about 40 bytes each). Not in the backup; RESET APP clears it.
const UNIT_DIR_MAX = 5000;
const unitDir = objPref("unitDir");
let unitDirDirty = false;
function learnUnits(entries) {
  for (const e of entries) {
    for (const x of e.record?.srcList ?? []) {
      if (!(x.src > 0) || !x.tag) continue;
      const k = unitKey(e.record.short_name, x.src);
      if (unitDir[k] === x.tag) continue;
      delete unitDir[k]; // put back last: the newest are kept when trimming
      unitDir[k] = x.tag;
      unitDirDirty = true;
    }
  }
}
function saveUnitDir() {
  if (!unitDirDirty) return;
  // The app's storage was wiped while it was open (the browser's site data cleared; ts.keyStyle is
  // always saved at startup): nothing is written back, so the next opening is a first install.
  if (pref.get("keyStyle", null) === null) return void (unitDirDirty = false);
  const keys = Object.keys(unitDir);
  for (const k of keys.slice(0, Math.max(0, keys.length - UNIT_DIR_MAX))) delete unitDir[k];
  pref.set("unitDir", unitDir);
  unitDirDirty = false;
}
setInterval(saveUnitDir, 15000);
addEventListener("pagehide", saveUnitDir);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && saveUnitDir());
// A talkgroup not in the recorder's list, first heard: kept, so it can be picked in Select TG and
// Search. `patched` (1.2.0): it carried a patch (a Harris dynamic patch, a Motorola patch: the
// supergroup the patched talkgroups are granted on); those show in Search even when the recorder
// doesn't record unknown talkgroups, as it records a supergroup while a listed talkgroup is in it.
// `onlyPatched`: calls read from the call store (Search, its look through recent calls) teach only
// supergroups, so a search doesn't fill Select TG with every talkgroup it comes across.
const observedEncryption = new Map();
function learnTalkgroup(e, onlyPatched = false) {
  const r = e.record;
  const k = entryKey(e);
  if (!r.short_name) return;
  const kind = encryption(e);
  if (kind && !onlyPatched && (!observedEncryption.has(k) || startMs(e) > observedEncryption.get(k).time)) {
    observedEncryption.set(k, { kind, time: startMs(e) });
    if (observedEncryption.size > 3000) observedEncryption.delete(observedEncryption.keys().next().value);
    refreshOpenTalkgroups();
  }
  const patched = isPatched(r);
  if (heard[k]) {
    if (patched && !heard[k].patched) {
      heard[k].patched = true;
      historyRevision++;
      pref.set("heard", heard);
      refreshOpenTalkgroups();
    }
    return;
  }
  if (onlyPatched && !patched) return;
  if (rec.talkgroups(r.short_name).has(r.talkgroup)) return;
  heard[k] = { system: r.short_name, talkgroup: r.talkgroup, alphaTag: r.talkgroup_tag || "", tag: r.talkgroup_group_tag || "", group: r.talkgroup_group || "", ...(patched ? { patched: true } : {}) };
  const keys = Object.keys(heard);
  if (keys.length > 3000) delete heard[keys[0]];
  historyRevision++;
  pref.set("heard", heard);
  refreshOpenTalkgroups();
}

// ---------- patches (1.2.0) ----------
// A patched call is recorded on the patch's supergroup, often a talkgroup not in the recorder's
// list (Harris dynamic patches take one from a pool), and the call store finds calls by that
// talkgroup alone. Its record lists every talkgroup in the patch (patched_talkgroups, the
// supergroup included). So that Search can find a talkgroup's calls made while it was patched, the
// supergroups each talkgroup has been patched into are kept here, learned from every call this
// app sees: "system:talkgroup" → { supergroup: last seen (ms) }. Newest kept, PATCH_DIR_MAX
// talkgroups at most. Not in the backup; RESET APP clears it.
const PATCH_DIR_MAX = 3000;
// Keep current assignments separate from the historical patch index used by Search.
// Only live reports and recent recorder history can populate Select TG.
const currentPatches = new Map();
const patchReports = new Map();
const patchFallbackMs = 30 * 60_000;
let patchTopics = [], watchingSince = 0;
let spectrumSource = null;
// TRP replaces the entire subscription on every request, including reconnects.
function syncTopics() {
  const topics = ["product", ...patchTopics];
  if (spectrumSource != null) topics.push("spectrum:" + spectrumSource);
  rec.subscribe?.(topics);
}
syncTopics();
function watchSpectrum(index) {
  if (index === spectrumSource) return;
  spectrumSource = index;
  syncTopics();
}
scanner.isTemporaryPatch = key => currentPatches.has(key);

function clearPatchChoice(key) {
  scanner.patchChoices.delete(key);
  if (scanner.avoided.has(key)) scanner.clearAvoid(key);
  if (scanner.holdTg === key) scanner.holdTg = null;
}
function forgetPatch(key) {
  currentPatches.delete(key);
  clearPatchChoice(key);
  refreshOpenTalkgroups();
  scheduleDraw();
}
function trackPatch(system, talkgroup, members, at, reported = false) {
  if (!system || !Number.isSafeInteger(talkgroup) || talkgroup <= 0 ||
      rec.talkgroups(system).has(talkgroup) || !Number.isFinite(at)) return;
  const key = tgKey(system, talkgroup);
  const previous = currentPatches.get(key);
  if (!reported && (at < Date.now() - patchFallbackMs || at <= (previous?.at ?? 0) ||
      Date.now() - (patchReports.get(system) ?? 0) < 5000)) return;
  const ids = [...new Set(members.filter(id => Number.isSafeInteger(id) && id > 0 && id !== talkgroup))].sort((a,b) => a-b);
  const signature = ids.join(",");
  if (previous?.signature === signature) {
    previous.at = at;
    previous.missing = null;
    return;
  }
  if (previous) clearPatchChoice(key);
  currentPatches.set(key, {system, talkgroup, ids, signature, at, missing: null});
  refreshOpenTalkgroups();
  scheduleDraw();
}
function watchPatches() {
  const topics = $("selectPanel").hidden ? [] : (rec.config?.systems ?? [])
    .filter(s => s.enabled !== false && s.shortName).map(s => "decode:" + s.shortName);
  if (topics.join("\n") === patchTopics.join("\n")) return;
  patchTopics = topics;
  watchingSince = Date.now();
  patchReports.clear();
  syncTopics();
}
new MutationObserver(watchPatches).observe($("selectPanel"), {attributes:true, attributeFilter:["hidden"]});
rec.on("config", watchPatches);
rec.on("connection", up => {
  patchReports.clear();
  watchingSince = Date.now();
  if (up) watchPatches();
});
rec.on("decodeDetail", ({system, patches}) => {
  if (!patchTopics.includes("decode:" + system) || !rec.connected || !Array.isArray(patches)) return;
  const id = value => value?.talkgroup ?? value;
  if (patches.some(p => !Number.isSafeInteger(id(p?.supergroup)) || !Array.isArray(p.members))) return;
  const now = Date.now();
  const continuous = now - (patchReports.get(system) ?? 0) < 5000;
  patchReports.set(system, now);
  const present = new Set();
  for (const patch of patches) {
    const tg = id(patch.supergroup);
    present.add(tg);
    trackPatch(system, tg, patch.members.map(id), now, true);
  }
  // Count confirmed absence, never a closed panel, missing reports or disconnection.
  for (const [key, p] of currentPatches) {
    if (p.system !== system || present.has(p.talkgroup)) continue;
    if (!continuous || p.missing == null) p.missing = now;
    if (now - p.missing >= 30_000) forgetPatch(key);
  }
});
function expireOldPatches() {
  if (!rec.connected || !currentPatches.size) return;
  const now = Date.now();
  if (patchTopics.length && now - watchingSince < 5000) return;
  for (const [key, p] of currentPatches) {
    if (now - (patchReports.get(p.system) ?? 0) < 5000) continue;
    if (now - p.at >= patchFallbackMs) forgetPatch(key);
  }
}
setInterval(expireOldPatches, 5000);
function dropListedPatches() {
  for (const [key, p] of currentPatches) {
    if (rec.talkgroups(p.system).has(p.talkgroup)) forgetPatch(key);
  }
}
rec.on("talkgroups", dropListedPatches);
rec.on("talkgroupEdited", dropListedPatches);

const patchDir = objPref("patchDir");
function learnPatches(entries, fromStore = false) {
  let changed = false;
  for (const e of entries) {
    const r = e.record;
    if (!isPatched(r) || !r.short_name) continue;
    if (!fromStore) trackPatch(r.short_name, r.talkgroup, r.patched_talkgroups, startMs(e));
    learnTalkgroup(e, fromStore);
    const t = startMs(e) || Date.now();
    for (const tg of r.patched_talkgroups) {
      if (tg === r.talkgroup) continue;
      const k = tgKey(r.short_name, tg);
      const sgs = patchDir[k] ?? {};
      if ((sgs[r.talkgroup] ?? 0) >= t) continue;
      sgs[r.talkgroup] = t;
      delete patchDir[k]; // put back last: the newest are kept when trimming
      patchDir[k] = sgs;
      changed = true;
    }
  }
  if (!changed) return;
  const keys = Object.keys(patchDir);
  for (const k of keys.slice(0, Math.max(0, keys.length - PATCH_DIR_MAX))) delete patchDir[k];
  pref.set("patchDir", patchDir);
}
// The supergroups any of `talkgroups` (in `system`) has been patched into, the ticked ones left out.
function supergroupsOf(system, talkgroups) {
  const out = new Set();
  for (const tg of talkgroups) for (const sg of Object.keys(patchDir[tgKey(system, tg)] ?? {})) out.add(Number(sg));
  for (const tg of talkgroups) out.delete(tg);
  return [...out].sort((a, b) => a - b);
}
// A patched call's name when its own talkgroup has none (an unlisted supergroup): the talkgroups
// patched into it, by the names shown in the app (yours first), "Patch: UHP Dispatch + SL Fire 2".
// Talkgroups without a name show by number.
function patchName(r) {
  if (!isPatched(r)) return "";
  const names = r.patched_talkgroups
    .filter((tg) => tg !== r.talkgroup)
    .map((tg) => myTgName(tgKey(r.short_name, tg)) || tgInfo(r.short_name, tg)?.alphaTag || String(tg));
  return names.length ? `Patch: ${names.join(" + ")}` : "";
}

// ---------- names ----------
function systemShortNames() {
  const names = new Set();
  for (const s of rec.config?.systems ?? []) names.add(s.shortName);
  for (const s of rec.config?.conventional ?? []) names.add(s.shortName);
  for (const n of rec.status?.systemNames ?? []) if (n) names.add(n);
  for (const n of Object.keys(rec.talkgroupRows)) names.add(n);
  for (const h of Object.values(heard)) names.add(h.system);
  return [...names].filter(Boolean).sort();
}
function systemLabel(shortName) {
  const s = rec.config?.systems?.find((x) => x.shortName === shortName) ?? rec.config?.conventional?.find((x) => x.shortName === shortName);
  return s?.name || shortName || "";
}
function tgInfo(system, talkgroup) {
  const t = rec.talkgroups(system).get(talkgroup) ?? heard[tgKey(system, talkgroup)];
  return t ?? null;
}
function tgName(r, fallback = `TG ${r.talkgroup}`) {
  return myTgName(tgKey(r.short_name, r.talkgroup)) || String(r.talkgroup_tag ?? "").trim() ||
    String(tgInfo(r.short_name, r.talkgroup)?.alphaTag ?? "").trim() || patchName(r) || fallback;
}
// The talkgroup's description from the recorder's talkgroups file (1.2.0), for the display's line
// under the name and the Description column.
function tgDesc(r) {
  return r.talkgroup_description || tgInfo(r.short_name, r.talkgroup)?.description || "";
}
function tgTag(r) {
  return r.talkgroup_group_tag || tgInfo(r.short_name, r.talkgroup)?.tag || "";
}
function tgGroup(r) {
  return r.talkgroup_group || tgInfo(r.short_name, r.talkgroup)?.group || "";
}
const SYSTYPE = { p25: "P25", smartnet: "SmartNet", dmr: "DMR", nxdn: "NXDN", edacs: "EDACS", ltr: "LTR", tetra: "TETRA", conventional: "CONV" };

export function displayType(r) {
  const voice = recordedVoice(r);
  if (voice?.label.startsWith("P25-")) return voice.label;
  return SYSTYPE[r.system_type] ?? (r.system_type || voice?.label || "");
}

// ---------- formatting ----------
const pad = (n) => String(n).padStart(2, "0");
const hms = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mmdd = (d) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
const dur = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
};
const startOf = (r) => new Date(r.start_time_ms ?? r.start_time * 1000);
const hz = new Intl.NumberFormat("en-US");

// ---------- drawing ----------
let drawQueued = false;
function scheduleDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    draw();
  });
}

function setText(id, s) {
  const el = $(id);
  if (el.textContent !== s) el.textContent = s;
}

function currentUnit(r, t) {
  const list = r.srcList ?? [];
  if (!list.length) return null;
  let u = list[0];
  for (const s of list) if ((s.pos ?? 0) <= t + 0.05) u = s;
  return u;
}

// The backlight stays on after the last call ends, when nothing is queued to play next, for
// Settings > Backlight timeout (1.2.0): 0, 1, 3 (at first, as before), 5 or 10 s, or "always"
// (never goes out, even before the first call). A call starting in that time takes over; the timer
// then only clears itself. Screen backlight off still keeps the display unlit whatever this is.
const BACKLIGHT_TIMEOUTS = ["0", "1", "3", "5", "10", "always"];
let backlightTimeout = BACKLIGHT_TIMEOUTS.includes(pref.get("backlightTimeout", "3")) ? pref.get("backlightTimeout", "3") : "3";
let wasPlaying = false;
let afterglowUntil = 0;
let afterglowTimer = null;
let lightOn = false; // what backlightOn() last answered
function backlightOn() {
  const playing = !!scanner.current && !scanner.current.pending;
  if (backlightTimeout === "always") {
    wasPlaying = playing;
    return lightOn = true;
  }
  // Skip Silent Recordings checks the next call before it starts. A lit display stays lit through
  // that check, so it doesn't blink between calls. A dark one waits until the call can be heard.
  // wasPlaying keeps its value, so the timeout still runs if every call left is skipped.
  if (scanner.current?.pending && lightOn) return true;
  const ms = Number(backlightTimeout) * 1000;
  if (wasPlaying && !playing && !scanner.waitingCount && ms > 0) {
    afterglowUntil = Date.now() + ms;
    clearTimeout(afterglowTimer);
    afterglowTimer = setTimeout(() => {
      afterglowUntil = 0;
      draw();
    }, ms + 20);
  }
  if (playing) afterglowUntil = 0;
  wasPlaying = playing;
  return lightOn = playing || Date.now() < afterglowUntil || Date.now() < nightMsgUntil;
}
function setBacklightTimeout(v) {
  backlightTimeout = BACKLIGHT_TIMEOUTS.includes(v) ? v : "3";
  pref.set("backlightTimeout", backlightTimeout);
  // A shorter time than what's left of an afterglow takes effect now.
  if (backlightTimeout !== "always" && afterglowUntil) afterglowUntil = Math.min(afterglowUntil, Date.now() + Number(backlightTimeout) * 1000);
  draw();
}
$("backlightTimeoutOpt").value = backlightTimeout;
$("backlightTimeoutOpt").addEventListener("change", (e) => {
  setBacklightTimeout(e.target.value);
  beep();
});
// A manual light lasts seven seconds even when automatic lighting is disabled.
const TAP_GLOW_MS = 7000;
let nightMsgUntil = 0; // see checkNight
let tapGlowUntil = 0;
let tapGlowTimer, pendingTap, repairDisplay;
let tapCount = 0;
function cancelTap() {
  clearTimeout(pendingTap);
  tapCount = 0;
}
addEventListener("popstate", cancelTap, true);
function tapGlow(ev) {
  if (egg) return cancelTap();
  clearTimeout(pendingTap);
  if (++tapCount === 3) {
    tapCount = 0;
    repairDisplay = showImpact(ev);
    return;
  }
  if (tapCount === 2) {
    if (repairDisplay) {
      tapCount = 0;
      repairDisplay();
      repairDisplay = null;
      return;
    }
    pendingTap = setTimeout(() => {
      tapCount = 0;
      if (history.state?.lcdOnly) leaveDisplay();
      else expandDisplay();
    }, 300);
    return;
  }
  pendingTap = setTimeout(() => {
    tapCount = 0;
    tapGlowUntil = Date.now() + TAP_GLOW_MS;
    clearTimeout(tapGlowTimer);
    tapGlowTimer = setTimeout(draw, TAP_GLOW_MS + 20);
    draw();
  }, 350);
}

function draw() {
  const e = scanner.display;
  const r = e?.record;
  countStats();
  drawQuality(r);
  const marked = bookmarks.has(e?.path);
  $("when").classList.toggle("bookmarked", marked && $("displayBookmark").checked);
  setText("markLabel", marked ? "UNMARK" : "MARK");
  const showSleepTimer = sleepActive && $("displaySleep").checked;
  $("tgidLine").hidden = !$("displayTgid").checked;
  $("tgname").classList.toggle("avoided", !!e && scanner.avoided.has(entryKey(e)));
  const clearAvoid = $("sheetClearAvoid");
  if (clearAvoid) {
    clearAvoid.hidden = !scanner.avoided.has(clearAvoid.dataset.key);
    if ($("dtAvoid")) setText("dtAvoid", avoidStatus(clearAvoid.dataset.key));
  }
  $("tgname").disabled = r?.talkgroup == null;
  const lcd = $("lcd");
  // Settings > Screen backlight off: the display stays unlit while calls play (day and Night mode).
  const lightUp = backlightOn();
  lcd.classList.toggle("lit", (lightUp && !backlightOff) || Date.now() < tapGlowUntil);
  // Keep the color tied to the displayed call through afterglow, dimming and manual lighting.
  const signals = callSignals(r);
  const tint = playbackTint(signals, e ? tgBacklight(entryKey(e)) : "");
  // Signals take the shared row first. The timer keeps ticking behind them.
  const visibleSignals = $("displaySignals").checked ? signals : [];
  const reserved = visibleSignals.length > 0 || showSleepTimer;
  $("sleepLine").hidden = !showSleepTimer || visibleSignals.length > 0;
  $("descNext").hidden = reserved;
  $("descRow").classList.toggle("single-line", reserved);
  drawSignalLine(visibleSignals);
  // The signal can hand off to the talkgroup without changing the playing row.
  for (const target of [lcd, $("history")]) {
    if ((target.dataset.backlight || "") === tint) continue;
    if (tint) target.dataset.backlight = tint;
    else delete target.dataset.backlight;
  }
  lcd.classList.toggle("paused", !!scanner.current && scanner.paused);
  showCallMilestone();

  $("linkLed").classList.toggle("up", rec.connected);
  const askHide = !(scanner.blocked && (scanner.liveFeed || scanner.current)) &&
    !(scanner.liveFeed && scanner.waitingForAudio);
  if ($("soundAsk").hidden !== askHide) {
    $("soundAsk").hidden = askHide;
    if (document.body.classList.contains("desktop")) layout(); // its row changes the size that fits
  }
  setText("link", !rec.connected ? "NO LINK" : rec.phase.phase !== "running" ? "REC IDLE" : "");
  // "+": the queue was full and more calls are waiting to be pulled in as it empties.
  const q = `Q:${scanner.waitingCount}`;
  setText("queue", scanner.liveFeed ? q : "LIVE OFF");
  $("queue").classList.toggle("live-off", !scanner.liveFeed);
  showQueueAge();
  setText("searchQueue", q);
  // Q: blinks while queued calls are playing down; steady when it's empty or nothing plays from it.
  const draining = !!scanner.current?.queued && !scanner.paused && scanner.waitingCount > 0;
  $("queue").classList.toggle("draining", scanner.liveFeed && draining);
  $("searchQueue").classList.toggle("draining", draining);
  // S also identifies single-result playback and the last call in a run.
  $("searchCount").classList.toggle("draining", scanner.current?.from === "search" && !scanner.paused);
  // Match the Search label to the live key, even while the panel is hidden.
  $("searchPause").disabled = !scanner.canPause;
  $("searchPause").setAttribute("aria-pressed", String(scanner.paused));
  setText("searchPause", scanner.paused ? "RESUME" : "PAUSE");
  setText("searchLive", scanner.liveFeed ? "Live Feed On" : "Live Feed Off");
  $("searchLive").setAttribute("aria-pressed", String(scanner.liveFeed));
  $("searchLive").classList.toggle("on", scanner.liveFeed);
  $("searchLive").classList.toggle("waiting", scanner.liveWaiting);

  if (r) {
    setText("system", systemLabel(r.short_name));
    $("system").classList.remove("app-name");
    setText("systype", displayType(r));
    drawGroupTag(r);
    setText("tgname", tgName(r));
    $("tgflag").hidden = !$("displayTgName").checked || !tgFlag(r.short_name, r.talkgroup);
    setText("tgid", String(r.talkgroup));
    const show = $("showTranscripts").checked;
    if (show && !scanner.transcriptWait && transcriptEntry !== e && scanner.current?.from !== "live") lookupTranscript(e);
    transcriptEntry = show ? e : null;
    const words = show && transcript(e);
    if (!scanner.transcriptWait) drawDesc(words || ($("displayDescription").checked ? tgDesc(r) : ""), !!words);
    setText("freq", r.freq ? `${hz.format(r.freq)} Hz` : "—");
    const d = startOf(r);
    const today = ymd(d) === ymd(new Date());
    drawWhen(`REC ${today ? "" : ymd(d) + " "}${hms(d)}`, r.site);
  } else {
    setText("system", `TRP ScannerPro v${VERSION}`);
    $("system").classList.add("app-name"); // the app's name keeps its own capitals
    setText("systype", "");
    drawGroupTag(null);
    setText("tgname", "TALKGROUP");
    $("tgflag").hidden = true;
    drawDesc($("displayDescription").checked ? "TG DESCRIPTION" : "");
    setText("tgid", "0");
    setText("freq", "0 Hz");
    drawWhen("REC TIME", "SITE");
  }
  drawTick();
  drawFlags();
  drawHistory();
  drawKeys();
}

function drawWhen(timestamp, site) {
  const parts = [];
  if ($("displayTimestamp").checked) parts.push(timestamp);
  if ($("displaySite").checked && site) parts.push(site);
  setText("when", parts.join(" · "));
}

// Things that move while a call plays: clock, talk time, unit.
function drawTick() {
  showSearchProgress();
  setText("clock", hms(new Date()));
  if (scanner.transcriptWait) {
    const seconds = Math.max(0, Math.ceil((scanner.transcriptWait.deadline - Date.now()) / 1000));
    drawDesc(`Waiting for transcript… ${seconds}s`);
  }
  const r = scanner.display?.record;
  if (!r) {
    setText("talk", "0:00");
    setText("uid", "0");
    setText("unitname", "UNIT NAME");
    $("unitname").disabled = true;
    $("unitflag").hidden = true;
    fitFreqLabel();
    return;
  }
  const t = scanner.position;
  const total = r.call_length ?? 0;
  setText("talk", `${dur(t)} / ${dur(total)}`);
  const u = currentUnit(r, t) ?? (r.src > 0 ? { src: r.src } : null);
  setText("uid", u ? String(u.src) : "0");
  const label = u ? unitLabel(r.short_name, u) : "";
  const canEdit = u?.src > 0;
  if ($("unitname").disabled === canEdit) $("unitname").disabled = !canEdit;
  setText("unitname", label || (canEdit ? `Unit ${u.src}` : ""));
  $("unitflag").hidden = !$("displayUnitName").checked || !(u && unitFlag(r.short_name, u.src));
  updatePosition(t, total);
  fitFreqLabel();
}
// The frequency's label (1.2.1): FREQ, or F when FREQ would leave the frequency or the talk time
// cut off (a narrow phone, a small one held sideways, a long call). Measured again only when the
// frequency, the talk time or the line's width changes.
let freqFitKey = "";
function fitFreqLabel() {
  const row = $("freqLabel").closest(".lcd-row");
  const key = `${$("freq").textContent}|${$("talk").textContent}|${$("talk").hidden}|${$("freqLine").hidden}|${row.clientWidth}`;
  if (key === freqFitKey) return;
  freqFitKey = key;
  const label = $("freqLabel");
  const [f, t] = row.children;
  label.textContent = "FREQ";
  if (f.scrollWidth > f.clientWidth + 1 || t.scrollWidth > t.clientWidth + 1) label.textContent = "F";
}

function drawFlags() {
  const r = scanner.display?.record;
  const f = [];
  if (keysLocked) f.push(["KEYS LOCKED", "locked"]);
  if (scanner.liveFeed) f.push(["LIVE"]);
  if (scanner.paused) f.push(["PAUSED"]);
  if (scanner.holdSys) f.push([`HOLD SYS ${scanner.holdSys}`]);
  if (scanner.holdTg) f.push([`HOLD TG ${scanner.holdTg.split(":").pop()}`]);
  if (scanner.avoided.size) f.push([`AVOID ${scanner.avoided.size}`]);
  if (scanner.current?.from === "replay") f.push(["REPLAY"]);
  if (scanner.current?.from === "search") f.push(["SEARCH"]);
  if (scanner.current?.queued) f.push(["QUEUE"]);
  if (scanner.current?.alert && !scanner.current.pending) f.push(["ALERT", "alert"]);
  if (r?.emergency) f.push(["EMERGENCY", "alert"]);
  if (r && scanner.encryption.indicators && (r.encrypted || r.decrypted)) {
    const kind = encryption(scanner.display);
    f.push([kind, "enc-" + kind]);
  }
  if (r?.patched_talkgroups?.length) f.push(["PATCH"]);
  const html = f.map(([t, c]) => `<span class="flag ${c ?? ""}">${esc(t)}</span>`).join("");
  if ($("flags").innerHTML !== html) $("flags").innerHTML = html;
}

// The engine replaces played on insertion. Metadata and column edits also change cell text.
// On replay only the highlighted row changes. Keep the other DOM nodes (and scroll) intact.
let historyView, historyEntries, historyRows, historyAvoids = new Set();
let playingPath = null; // the highlighted call
const historyWrap = document.querySelector(".history-wrap");
let historyReversed = false, pinnedToBottom = true;
historyWrap.addEventListener("scroll", () => {
  if (historyReversed && historyWrap.clientHeight)
    pinnedToBottom = historyWrap.scrollHeight - historyWrap.clientHeight - historyWrap.scrollTop <= 2;
}, {passive:true});
function followBottom() {
  if (historyReversed && pinnedToBottom && !historyWrap._glide)
    historyWrap.scrollTop = historyWrap.scrollHeight;
}
if (typeof ResizeObserver !== "undefined") new ResizeObserver(followBottom).observe(historyWrap);

function drawHistory() {
  const reverse = $("reverseHistory").checked;
  const switched = reverse !== historyReversed;
  if (switched) {
    historyWrap._glide?.stop();
    historyReversed = reverse;
    pinnedToBottom = true;
    $("history").parentElement.classList.toggle("reversed", reverse);
    historyEntries = null;
    if (!reverse) historyWrap.scrollTop = 0;
  }
  const inputs = [cols.history.join(","), historyRevision, scanner.encryption.indicators, rec.talkgroupRows,
    rec.talkgroupEdits, rec.unitNameRows, cols.history.includes("signal") && rec.config];
  if (!historyView || inputs.some((value, i) => value !== historyView[i])) {
    historyView = inputs;
    historyRows = null;
    historyEntries = null;
  }
  const body = $("history");
  // AVOID can change without a new call. Reuse the rows and update their classes.
  if (historyEntries !== scanner.historyRows || historyAvoids.size !== scanner.avoided.size ||
      [...historyAvoids].some(key => !scanner.avoided.has(key))) {
    historyAvoids = new Set(scanner.avoided);
    syncHistoryRows(body, cols.history);
    sizeColumns("history");
    watchSizes(body, scanner.historyRows, recordingUrl, cols.history.includes("size"));
    historyEntries = scanner.historyRows;
    followBottom();
  }
  // Like the backlight, the highlight stays put while the next call is checked for silence.
  if (!scanner.current?.pending) playingPath = scanner.current?.entry.path ?? null;
  const index = playingPath == null ? -1 : scanner.historyRows.findIndex((e) => e.path === playingPath);
  const old = body.querySelector("tr.now");
  const next = index < 0 ? null : historyRows.get(scanner.historyRows[index]);
  if (old !== next) {
    old?.classList.remove("now");
    next?.classList.add("now");
  }
  if (switched && scanner.history) followed.path = null;
  followHistory();
}

function syncHistoryRows(body, ids) {
  // Reuse cells for unchanged entries. data-i always points into the current playback list.
  const head = `<tr>${ids.map((id) => `<th class="c-${id}">${esc(COL[id].head)}</th>`).join("")}</tr>`;
  const header = $("historyHead");
  if (header.dataset.columns !== ids.join()) {
    header.innerHTML = head;
    header.dataset.columns = ids.join();
  }
  // The recorder can retain 500 entry objects. Keep DOM rows only for the current list.
  const previous = historyRows;
  historyRows = new Map();
  const rows = scanner.historyRows.map((e, i) => {
    let row = previous?.get(e);
    if (!row) {
      const d = startOf(e.record);
      row = document.createElement("tr");
      row.classList.toggle("marked", bookmarks.has(e.path) && !ids.includes("bookmark"));
      row.innerHTML = ids.map((id) => `<td class="c-${id}">${cellHtml(COL[id], e.record, d, e, ids)}</td>`).join("");
    }
    historyRows.set(e, row);
    markDuplicate(row, e.path);
    row.classList.toggle("encryption-skip", !!e.skippedEncryption);
    row.classList.toggle("avoided", scanner.avoided.has(entryKey(e)));
    row.dataset.i = i;
    return row;
  });
  while (!historyReversed && rows.length < 3) {
    const empty = document.createElement("tr");
    empty.className = "empty";
    empty.innerHTML = ids.map((id, k) => `<td class="c-${id}">${k ? "" : "-"}</td>`).join("");
    rows.push(empty);
  }
  if (historyReversed) {
    rows.reverse();
    // Evict old rows first so a full list can append without moving 99 retained rows.
    if (previous) for (const [entry, row] of previous) if (!historyRows.has(entry)) row.remove();
  }
  rows.forEach((row, i) => {
    if (body.children[i] !== row) body.insertBefore(row, body.children[i] ?? null);
  });
  while (body.children.length > rows.length) body.lastElementChild.remove();
}
// Center replayed calls in either direction without disturbing manual scrolling between calls.
let followed = { path: null, from: null, run: false };
function followHistory() {
  const cur = scanner.current;
  if (!cur || cur.pending || (cur.entry.path === followed.path && cur.from === followed.from)) return;
  // Only a run through the history moves the list: a single call replayed (a double-tap with
  // LIVE FEED off, or REPLAY LAST restarting the last call) leaves it where it is.
  const wasRun = followed.run;
  const run = cur.from === "replay" && scanner.history;
  followed = { path: cur.entry.path, from: cur.from, run };
  if (!run && !wasRun) return;
  // Starting a run scrolls quickly; each next call of the run scrolls more slowly.
  centerRow(document.querySelector(".history-wrap"), $("history").querySelector("tr.now"), run && !wasRun ? SCROLL_FAST_MS : SCROLL_NEXT_MS);
}
// Scrolls a list so `row` sits in the middle of it, below the sticky headings. Near the ends the
// list can't scroll further, so the line sits higher or lower instead. Used by the history and
// by Search's results.
// It glides there over `ms` (eased, timed here so it's the same in every browser): quickly when
// playback starts on a line, more slowly as each next call starts. Touching or scrolling the list
// stops the glide where it is.
const SCROLL_FAST_MS = 280;
const SCROLL_NEXT_MS = 700;
function centerRow(wrap, row, ms = SCROLL_FAST_MS) {
  if (!row || !wrap) return;
  const head = wrap.querySelector("thead")?.offsetHeight ?? 0;
  const rowTop = row.getBoundingClientRect().top - wrap.getBoundingClientRect().top + wrap.scrollTop;
  const middle = rowTop - head - (wrap.clientHeight - head - row.offsetHeight) / 2;
  glide(wrap, Math.min(Math.max(0, middle), wrap.scrollHeight - wrap.clientHeight), ms);
}
function glide(wrap, to, ms) {
  wrap._glide?.stop();
  const from = wrap.scrollTop;
  if (Math.abs(to - from) < 1) return;
  const t0 = performance.now();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2); // ease in and out
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const e of ["wheel", "touchstart", "pointerdown"]) wrap.removeEventListener(e, stop);
    if (wrap._glide === g) wrap._glide = null;
  };
  const g = { stop };
  wrap._glide = g;
  for (const e of ["wheel", "touchstart", "pointerdown"]) wrap.addEventListener(e, stop, { passive: true });
  const step = (now) => {
    const x = Math.min(1, (now - t0) / ms);
    wrap.scrollTop = from + (to - from) * ease(x);
    if (x < 1) raf = requestAnimationFrame(step);
    else stop();
  };
  raf = requestAnimationFrame(step);
}

// on: true (green), false (red) or "some" (amber, as in Select Talkgroups).
function led(act, on, blink = false) {
  const el = document.querySelector(`[data-act="${act}"] .led`);
  if (el) el.className = blink ? "led some searching" : `led ${on === "some" ? "some" : on ? "on" : "off"}`;
}
function drawKeys() {
  const searching = scanner.current?.from === "search" && !scanner.paused;
  led("live", scanner.liveWaiting ? "some" : scanner.liveFeed, searching);
  // Only a red LIVE FEED light puts the active filter indicators on standby.
  const standby = !scanner.liveFeed && !searching;
  const activeColor = standby ? "some" : true;
  led("holdSys", scanner.holdSys && activeColor);
  led("holdTg", scanner.holdTg && activeColor);
  led("pause", scanner.paused);
  led("avoid", scanner.avoided.size > 0);
  led("unknown", scanner.playUnknown);
  drawSelectLight(standby);
  setText("orientLabel", { auto: "AUTO", portrait: "PORTRAIT", landscape: "LANDSCAPE" }[orient]);
}

setInterval(() => {
  drawTick();
  if (!$("searchPanel").hidden) markSearchPlaying();
}, 250);

// ---------- lifetime stats ----------
// Kept in this browser (ts.stats): calls heard (live, queued or search; history replays aren't
// counted again), time spent listening, emergencies, the longest call, and calls per talkgroup
// and per system. Shown by SEARCH held 3 s.
const stats = Object.assign({ since: Date.now(), calls: 0, secs: 0, emerg: 0, longest: 0, tg: {}, sys: {} }, pref.get("stats", {}));
// Retain minute totals, not a second list of the recordings played. The short
// press follows a rolling day; Today's Stats starts at local midnight.
const DAY = 86400000;
let listening = pref.get("listening", []);
// Older versions started a new row on every talkgroup change, even in one minute.
function compactListening() {
  const before = listening.length;
  trimListening(Date.now());
  const minute = new Map();
  let at;
  listening = listening.filter(row => {
    if (row.at !== at) {
      minute.clear();
      at = row.at;
    }
    const prior = minute.get(row.key);
    if (!prior) {
      minute.set(row.key, row);
      return true;
    }
    for (const field of ["calls", "secs", "emerg", "skipped"]) {
      prior[field] = (prior[field] ?? 0) + (row[field] ?? 0);
    }
    prior.longest = Math.max(prior.longest, row.longest);
    return false;
  });
  return listening.length !== before;
}
function trimListening(now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const cutoff = Math.min(midnight, now - DAY);
  listening = listening.filter(x => x.at >= cutoff && x.at <= now);
}
function listeningMinute(r) {
  const at = Math.floor(Date.now() / 60000) * 60000;
  const key = tgKey(r.short_name, r.talkgroup);
  for (let i = listening.length - 1; i >= 0 && listening[i].at === at; i--) {
    if (listening[i].key === key) return listening[i];
  }
  const item = { at, key, sys: r.short_name, name: tgName(r), calls: 0, secs: 0, emerg: 0, longest: 0 };
  listening.push(item);
  return item;
}
const statsRows = rows => rows.map(([label,value]) =>
  `<div class="dt-row"><span>${label}</span><b>${esc(String(value))}</b></div>`).join("");
function showListening(r) {
  const now = Date.now();
  trimListening(now);
  const since = r ? now - DAY : new Date(now).setHours(0,0,0,0);
  const key = r && tgKey(r.short_name, r.talkgroup);
  const totals = new Map(), systems = new Set();
  let calls = 0, secs = 0, emerg = 0, longest = 0, skipped = 0;
  for (const item of listening) {
    if (item.at < since || (r && item.key !== key)) continue;
    skipped += item.skipped ?? 0;
    if (!item.calls && !item.secs) continue;
    calls += item.calls;
    secs += item.secs;
    emerg += item.emerg;
    longest = Math.max(longest, item.longest);
    systems.add(item.sys);
    const tg = totals.get(item.key) ?? { name: item.name, calls: 0 };
    tg.calls += item.calls;
    totals.set(item.key, tg);
  }
  const elapsed = [Math.floor(secs / 3600), Math.floor(secs / 60) % 60, secs % 60].map(pad).join(":");
  const rows = [["Calls heard", calls], ["Listening time", elapsed], ["Emergency calls", emerg], ["Longest call", dur(longest)]];
  if (!r) {
    const busiest = [...totals.values()].sort((a,b) => b.calls - a.calls)[0];
    rows.unshift(["Date", ymd(new Date(now))]);
    rows.push(["Silent Calls Skipped", skipped], ["Systems", systems.size], ["Talkgroups", totals.size],
      ["Most heard", busiest?.calls ? busiest.name + " (" + busiest.calls + ")" : "—"]);
  }
  const heading = r ? `<h4 class="dt-head">${esc(tgName(r))}</h4>
    <p class="sub">${esc(systemLabel(r.short_name))} · TGID ${esc(String(r.talkgroup))} · Last 24 hours</p>
    <div id="tgRecorded">Checking recorder…</div><div id="tgCoverage"></div><h4 class="dt-head">Your listening</h4>` : "";
  openSheet(r ? "Talkgroup Stats" : "Today's Stats", heading + statsRows(rows) +
    '<p class="sub">History replays add listening time without increasing the call count.</p><div class="row-btns"><button class="small-key" data-done>CLOSE</button></div>',
    ev => { if (ev.target.closest("[data-done]")) closeSheet(); });
  if (r) {
    recordedStats($("tgRecorded"), r, since, now);
    siteActivity($("tgCoverage"),rec,r.short_name,r.talkgroup);
  }
}
function showTalkgroupStats() {
  const r = scanner.display?.record;
  if (!r) return false;
  showListening(r);
}
async function recordedStats(box, r, from, to) {
  const radios = new Set();
  let count = 0, seconds = 0, last = 0;
  const add = e => {
    const call = e.record;
    if (call.short_name !== r.short_name || call.talkgroup !== r.talkgroup || startMs(e) < from || startMs(e) > to) return;
    count++;
    seconds += Number(call.call_length) || 0;
    last = Math.max(last, startMs(e));
    for (const u of call.srcList?.length ? call.srcList : [call]) if (u.src > 0) radios.add(u.src);
  };
  const store = rec.capabilities.includes("calls");
  try {
    if (store) {
      const seen = new Set();
      let cursor;
      do {
        const page = await queryCalls({ system: r.short_name, talkgroup: r.talkgroup, from, to, limit: 500, cursor });
        if (!box.isConnected || $("sheet").hidden) return;
        if (page.error || seen.has(page.next)) throw new Error("No stats");
        page.entries.forEach(add);
        cursor = page.next;
        seen.add(cursor);
      } while (cursor);
    } else rec.history.forEach(add);
    box.innerHTML = `<h4 class="dt-head">${store ? "Recorder" : "Recent calls only"}</h4>` +
      statsRows([["Recorded calls", count], ["Airtime", duration(seconds)], ["Radio IDs", radios.size],
        ["Last recorded", last ? mmdd(new Date(last)) + " " + hms(new Date(last)) : "—"]]);
  } catch {
    box.textContent = "Recorder statistics unavailable";
  }
}
let statsCounted = null;
let statsDirty = compactListening();
function countStats() {
  const c = scanner.current;
  if (!c || c.pending || c.entry.path === statsCounted) return;
  statsCounted = c.entry.path;
  if (c.from === "replay") return;
  const r = c.entry.record;
  const minute = listeningMinute(r);
  minute.calls++;
  if (r.emergency) minute.emerg++;
  minute.longest = Math.max(minute.longest, r.call_length ?? 0);
  stats.calls++;
  if (r.emergency) stats.emerg++;
  stats.longest = Math.max(stats.longest, r.call_length ?? 0);
  const k = tgKey(r.short_name, r.talkgroup);
  const t = (stats.tg[k] ??= { n: 0, name: "" });
  t.n++;
  t.name = tgName(r);
  stats.sys[r.short_name] = (stats.sys[r.short_name] ?? 0) + 1;
  if (stats.calls === 1000) stats.milestonePending = true;
  statsDirty = true;
}
function saveStats() {
  if (scanner.silenceDirty) {
    pref.set("silentCalls", [...scanner.silentCalls.values()]);
    scanner.silenceDirty = false;
  }
  if (!statsDirty) return;
  statsDirty = false;
  pref.set("stats", stats);
  trimListening(Date.now());
  pref.set("listening", listening);
}
setInterval(() => {
  if (scanner.current && !scanner.paused && player.playing) {
    stats.secs++;
    listeningMinute(scanner.current.entry.record).secs++;
    statsDirty = true;
  }
}, 1000);
setInterval(saveStats, 10000);
addEventListener("pagehide", saveStats);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && saveStats());

// Include listeners who still had the old badge when they upgraded.
function showCallMilestone() {
  if (stats.milestoneShown || document.hidden) return;
  if (!stats.milestonePending && !(stats.calls >= 1000 && stats.calls < 1100)) return;
  stats.milestoneShown = true;
  delete stats.milestonePending;
  statsDirty = true;
  saveStats();

  const message = "Congratulations! You've listened to your first 1000 calls.";
  const screen = document.createElement("div");
  screen.id = "callMilestone";
  // Sample a fresh LCD so a transition or flicker cannot freeze a half-lit color.
  const lcd = $("lcd");
  screen.className = lcd.classList.contains("lit") ? "lcd lit" : "lcd";
  if (lcd.dataset.backlight) screen.dataset.backlight = lcd.dataset.backlight;
  lcd.append(screen);
  const look = getComputedStyle(screen);
  const { backgroundColor, backgroundImage, color, textShadow, boxShadow } = look;
  screen.className = "";
  delete screen.dataset.backlight;
  Object.assign(screen.style, { backgroundColor, backgroundImage, color, textShadow, boxShadow });
  screen.setAttribute("role", "status");
  const line = document.createElement("div");
  screen.setAttribute("aria-label", message);
  line.setAttribute("aria-hidden", "true");
  const typed = document.createElement("span");
  line.append(typed);
  screen.append(line);

  // Catch the whole tap, including presses that would otherwise start a key hold.
  const close = document.createElement("button");
  close.id = "dismissMilestone";
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss congratulations");
  let timer, fade;
  function dismiss() {
    clearTimeout(timer);
    fade?.cancel();
    screen.remove();
    close.remove();
  }
  close.onclick = dismiss;
  document.body.append(close);

  // Reserve the untyped letters so centered words stay still as they appear.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let i = reduced ? message.length : 0;
  function type() {
    typed.textContent = message.slice(0, i);
    line.dataset.rest = message.slice(i);
    if (i === message.length) {
      timer = setTimeout(() => {
        if (reduced) return dismiss();
        fade = screen.animate([{opacity: 1}, {opacity: 0}], {duration: 900, easing: "ease-in", fill: "forwards"});
        fade.onfinish = dismiss;
      }, 10000);
      return;
    }
    const prev = message[i - 1];
    const delay = !i ? 500 : prev === "!" ? 650 : 70 + Math.random() * 135 + (prev === " " ? Math.random() * 180 : 0);
    i++;
    timer = setTimeout(type, delay);
  }
  type();
}
document.addEventListener("visibilitychange", showCallMilestone);

// ---------- Search held 3 s: retro boot screen, then the stats ----------
// PAUSE goes on as it starts. A tap on SEARCH or back closes it, turning PAUSE off again
// (only if the boot screen turned it on); a tap on PAUSE closes it and turns PAUSE off. Releasing after the hold doesn't open Search.
const EGG_HOLD_MS = 3000;
let egg = null; // { pausedByEgg, timers }
function eggLine(html, cls = "") {
  const d = document.createElement("div");
  d.className = cls;
  d.innerHTML = html;
  $("lcdEgg").append(d);
}
const eggRow = (a, b) => `<span>${esc(a)}</span><b>${esc(String(b))}</b>`;
function fmtHours(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${pad(m)}m` : `${m}m ${pad(s % 60)}s`;
}
function openEgg() {
  if (egg) return;
  saveStats();
  // PAUSE goes on only while LIVE FEED is on (so live calls stack in the queue instead of
  // playing under the boot screen); with LIVE FEED off it stays as it was. Closing undoes only
  // a PAUSE turned on here.
  const pausedByEgg = scanner.liveFeed && !scanner.paused;
  if (pausedByEgg) scanner.togglePause();
  egg = { pausedByEgg, timers: [] };
  history.pushState({ ...(history.state ?? {}), egg: true }, "");
  const box = $("lcdEgg");
  box.innerHTML = "";
  box.hidden = false;
  const lcd = $("lcd");
  lcd.classList.add("egg", "booting");
  const tgs = (rec.config?.systems ?? []).reduce((n, s) => n + rec.talkgroups(s.shortName).size, 0) || null;
  const boot = [
    [`<span class="eg-head">TRP SCANNERPRO BIOS v${VERSION}</span>`],
    [eggRow("MEMORY TEST", "640K OK")],
    [eggRow("ROM CHECKSUM", "OK")],
    [eggRow("TRUNK DECODER", "OK")],
    [eggRow("CONTROL CHANNEL", rec.connected ? "LOCKED" : "NO LINK")],
    [eggRow("TALKGROUP TABLE", tgs ?? "OK")],
    [eggRow("AUDIO DAC", "OK")],
    [`<span class="eg-cursor">BOOT COMPLETE </span>`],
  ];
  const at = (ms, fn) => egg.timers.push(setTimeout(fn, ms));
  at(700, () => lcd.classList.remove("booting"));
  const BOOT_LINE_MS = 640; // one self-test line every 0.64 s (the stats come in faster)
  const BOOT_DONE_WAIT_MS = 1000; // an extra second before BOOT COMPLETE
  const last = boot.length - 1;
  boot.forEach(([h], i) => at(700 + i * BOOT_LINE_MS + (i === last ? BOOT_DONE_WAIT_MS : 0), () => (eggLine(h, i && i < last ? "eg-row" : ""), beepTick())));
  const statsAt = 700 + boot.length * BOOT_LINE_MS + BOOT_DONE_WAIT_MS + 900;
  at(statsAt, showStats);
}
function beepTick() {
  if (!beeps || !actx) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = 1800;
    g.gain.value = 0.03 * volGain();
    o.connect(g).connect(actx.destination);
    o.start();
    o.stop(actx.currentTime + 0.02);
  } catch {
    /* no sound yet */
  }
}
function showStats() {
  if (!egg) return;
  const box = $("lcdEgg");
  box.innerHTML = "";
  const top = (o, f) => Object.entries(o).sort((a, b) => f(b[1]) - f(a[1]))[0];
  const tg = top(stats.tg, (t) => t.n);
  const sys = top(stats.sys, (n) => n);
  const rows = [
    [`<span class="eg-head">LIFETIME STATS</span>`, ""],
    [eggRow("Calls heard", stats.calls.toLocaleString()), "eg-row"],
    [eggRow("Listening time", fmtHours(stats.secs)), "eg-row"],
    [eggRow("Busiest TG", tg ? `${tg[1].name} (${tg[1].n})` : "—"), "eg-row"],
    [eggRow("Busiest system", sys ? `${systemLabel(sys[0])} (${sys[1]})` : "—"), "eg-row"],
    [eggRow("Emergencies", stats.emerg), "eg-row"],
    [eggRow("Longest call", dur(stats.longest)), "eg-row"],
    [eggRow("Since", ymd(new Date(stats.since))), "eg-row"],
    [`TAP SEARCH TO EXIT`, "eg-foot"],
  ];
  rows.forEach(([h, c], i) => egg.timers.push(setTimeout(() => (eggLine(h, c), beepTick()), i * 220)));
}
function closeEgg(fromBack = false) {
  if (!egg) return;
  for (const t of egg.timers) clearTimeout(t);
  const { pausedByEgg } = egg;
  egg = null;
  $("lcdEgg").hidden = true;
  $("lcdEgg").innerHTML = "";
  $("lcd").classList.remove("egg", "booting");
  if (pausedByEgg && scanner.paused) scanner.togglePause();
  if (!fromBack && history.state?.egg) history.back(); // its history entry goes too (popstate finds egg already closed)
  scheduleDraw();
}
{
  const k = document.querySelector('[data-act="search"]');
  let timer = null;
  let downAt = 0;
  const start = (ev) => {
    if (ev.type === "pointerdown" && ev.pointerType === "touch") return; // touch uses touch events (Firefox cancels the pointer)
    if (performance.now() - downAt < 300) return;
    downAt = performance.now();
    // A phone may send no click when a long press ends, so the hold's "ignore the next tap" would
    // still be waiting and eat this tap: a new press always starts fresh.
    if (swallowKey === k) swallowKey = null;
    clearTimeout(timer);
    if (egg) return; // a tap closes it (the click)
    if (lockedOut(k)) return; // Lock Keys: no boot screen
    timer = setTimeout(() => {
      timer = null;
      swallowKey = k; // the release that ends the hold doesn't open Search
      openEgg();
      beep(true);
      navigator.vibrate?.(60);
    }, EGG_HOLD_MS);
  };
  const end = () => {
    clearTimeout(timer);
    timer = null;
    downAt = 0;
  };
  k.addEventListener("pointerdown", start);
  k.addEventListener("touchstart", start, { passive: true });
  k.addEventListener("pointerup", (ev) => ev.pointerType !== "touch" && end());
  k.addEventListener("pointerleave", (ev) => ev.pointerType === "mouse" && end());
  for (const e of ["touchend", "touchcancel"]) k.addEventListener(e, end);
  k.addEventListener("contextmenu", (ev) => ev.preventDefault()); // no long-press menu
}

// ---------- key beeps ----------
let actx = null;
let beeps = pref.get("beeps", true);
function beep(ok = true) {
  if (!beeps || !actx) return;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = "square";
  o.frequency.value = ok ? 1650 : 330;
  g.gain.value = 0.04 * volGain(); // follows the volume, silent at 0
  if (!g.gain.value) return;
  o.connect(g).connect(actx.destination);
  const t = actx.currentTime;
  o.start(t);
  o.stop(t + (ok ? 0.04 : 0.16));
}

// ---------- volume ----------
let vol = pref.get("vol", 15); // full volume until changed (12 before 1.0.0; a saved volume is kept)
// The 16 steps are even steps to the ear: 2.5 dB each below full, and 0 is silent. (Before 1.0.0
// the steps were even in signal level, so the top two thirds all sounded loud and the last few
// steps fell off fast.) Key beeps follow the same volume.
function volGain(v = vol) {
  return v <= 0 ? 0 : Math.pow(10, (-(15 - v) * 2.5) / 20);
}
// Wrap whole words into the two available widths. Only the second row shares space with TGID.
let descShown, descWidth;
let signalNames = [];
function drawSignalLine(signals) {
  if (signals.length === signalNames.length && signals.every((s, i) => s.name === signalNames[i])) return;
  signalNames = signals.map(s => s.name);
  const line = $("signalLine");
  line.hidden = !signals.length;
  line.title = signalNames.join(", ");
  fitSignalNames();
}
function fitSignalNames() {
  const names = $("signalNames");
  let count = Math.min(signalNames.length, 2);
  while (true) {
    setText("signalNames", signalNames.slice(0, count).join(", "));
    setText("signalMore", signalNames.length > count ? "+" + (signalNames.length - count) : "");
    if (count < 2 || names.scrollWidth <= names.clientWidth) break;
    count--;
  }
}
// Keep the status and speed fixed while a long group/tag pair scrolls.
let tagScroll;
function fitGroupTag() {
  tagScroll?.cancel();
  const label = $("tag");
  const distance = label.offsetWidth - label.parentElement.clientWidth;
  if (distance <= 0 || !label.parentElement.clientWidth) return;
  const duration = Math.max(1600, distance * 32) + 2000;
  const pause = 1000 / duration;
  tagScroll = label.animate([
    { transform: "translateX(0)", offset: pause },
    { transform: `translateX(-${distance}px)`, offset: 1 - pause },
    { transform: `translateX(-${distance}px)`, offset: 1 }
  ], { duration, iterations: Infinity, direction: "alternate" });
}
function drawGroupTag(record) {
  const group = !$("displayGroup").checked ? "" : record ? tgGroup(record).trim() : "GROUP";
  const tag = !$("displayTag").checked ? "" : record ? tgTag(record).trim() : "TAG";
  const text = record && scanner.isUnknown(record) ? ($("displayGroup").checked ? "Unknown Talkgroup" : "") :
    group && tag && group.toUpperCase() !== tag.toUpperCase()
    ? group + " · " + tag : group || tag;
  if ($("tag").textContent === text) return;
  setText("tag", text);
  fitGroupTag();
}

const descMeasure = document.createElement("canvas").getContext("2d");
let showingTranscript = false;
let paging, pageTimer;

// Fill the visible LCD rows in order. Only split a word if it cannot fit on an empty line.
function transcriptPages(text, widths, offset) {
  const pages = [];
  function line(width) {
    while (text[offset] === " ") offset++;
    const start = offset;
    let space = -1;
    while (offset < text.length) {
      if (text[offset] === " ") space = offset;
      const next = offset + (text.codePointAt(offset) > 0xffff ? 2 : 1);
      if (descMeasure.measureText(text.slice(start, next)).width > width - 1) {
        if (space > start) offset = space;
        else if (offset === start) offset = next;
        break;
      }
      offset = next;
    }
    return text.slice(start, offset);
  }
  while (offset < text.length) {
    pages.push({ offset, top: line(widths[0]), bottom: widths[1] > 0 ? line(widths[1]) : "" });
  }
  // Share a quarter of the time equally so even a one-word ending is readable.
  // Allocate the rest by the amount of text on each page.
  const total = pages.reduce((sum, page) => sum + page.top.length + page.bottom.length, 0);
  let chars = 0;
  pages.forEach((page, i) => {
    chars += page.top.length + page.bottom.length;
    page.endFraction = 0.25 * (i + 1) / pages.length + 0.75 * chars / total;
  });
  return pages;
}

// Use the audio clock so pause, buffering, alert tones and speed changes don't consume pages.
function advanceTranscript() {
  clearTimeout(pageTimer);
  const state = paging;
  if (!state || state.entry !== scanner.display) return;
  const { pages, start, current } = state;
  let index, delay;
  if (!current) {
    // The recorder finished transcribing after playback. Read on while this call stays up.
    index = Math.min(pages.length - 1, state.index + 1);
    delay = 3000;
  } else if (scanner.current !== current) {
    index = pages.length - 1;
  } else {
    if (scanner.paused && state.index >= 0) return;
    if (player.playing) state.duration = player.duration;
    const duration = state.duration - start;
    const elapsed = Math.max(0, scanner.position - start);
    const progress = duration > 0 ? elapsed / duration : 0;
    index = Math.max(0, state.index);
    while (index > 0 && progress < pages[index - 1].endFraction) index--;
    while (index + 1 < pages.length && progress >= pages[index].endFraction) index++;
    delay = duration > 0 ? (pages[index].endFraction * duration - elapsed) * 1000 / player.speedNow : 200;
  }
  if (index !== state.index) {
    state.index = index;
    setText("tgdesc", pages[index].top);
    setText("descNext", pages[index].bottom);
  }
  if (index < pages.length - 1 && !(current && scanner.paused)) {
    pageTimer = setTimeout(advanceTranscript, Math.max(16, current ? Math.min(200, delay) : delay));
  }
}

function drawDesc(text, isTranscript = false) {
  const first = $("tgdesc"), second = $("descNext");
  const widths = [first.clientWidth, second.hidden ? -1 : second.clientWidth];
  const current = scanner.current?.entry === scanner.display && !scanner.current?.pending ? scanner.current : null;
  const style = getComputedStyle(first);
  const font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
  const key = widths.join(",") + isTranscript + font;
  const same = isTranscript && paging && paging.entry === scanner.display && text === descShown &&
    (!current || paging.current === current);
  showingTranscript = isTranscript;
  if (text === descShown && key === descWidth && (!isTranscript || same)) {
    if (same && paging.current) advanceTranscript();
    return;
  }
  const offset = same ? paging.pages[paging.index].offset : 0;
  clearTimeout(pageTimer);
  paging = null;
  descShown = text;
  descWidth = key;
  if (!text || !widths[0] || !widths[1]) {
    first.textContent = second.textContent = "";
    return;
  }
  descMeasure.font = font;
  if (isTranscript) {
    const pages = transcriptPages(text.replace(/\s+/g, " ").trim(), widths, offset);
    paging = { entry: scanner.display, current, pages, index: -1, start: scanner.position,
      duration: scanner.display.record.call_length };
    advanceTranscript();
    return;
  }
  if (second.hidden) {
    first.textContent = text;
    second.textContent = "";
    return;
  }
  const words = text.match(/\S+/g) || [];
  let index = 0;
  function fit(width, suffix = "") {
    let line = "";
    while (index < words.length) {
      const trial = line ? line + " " + words[index] : words[index];
      if (descMeasure.measureText(trial + suffix).width > width - 1) break;
      line = trial;
      index++;
    }
    return line + suffix;
  }
  first.textContent = fit(widths[0]);
  const next = index;
  let tail = fit(widths[1]);
  if (index < words.length) {
    index = next;
    tail = fit(widths[1], "...");
  }
  second.textContent = tail;
}
if ("ResizeObserver" in window) {
  const resizeTag = new ResizeObserver(fitGroupTag);
  resizeTag.observe($("tag"));
  resizeTag.observe($("tag").parentElement);
  const resizeDesc = new ResizeObserver(() => drawDesc(descShown ?? "", showingTranscript));
  resizeDesc.observe($("tgdesc"));
  resizeDesc.observe($("descNext"));
  new ResizeObserver(fitSignalNames).observe($("signalLine"));
}
if ("ResizeObserver" in window) new ResizeObserver(() => fitFreqLabel()).observe($("freqLabel").closest(".lcd-row")); // FREQ or F (1.2.1)
// While the volume is being changed the display shows the bar; then the same spot keeps the level,
// bold and boxed: "Vol 1" to "Vol 14", "Vol Max" at 15, steady. At volume 0 it reads MUTE instead,
// blinking slowly like the Q: count while the queue plays down. (Before 1.1.0 it went blank above 0.)
function volIdle() {
  $("vol").classList.add("idle");
  $("vol").classList.toggle("mute", vol === 0);
  return vol === 0 ? "MUTE" : vol === 15 ? "Vol Max" : `Vol ${vol}`;
}
function setVol(v, show = true) {
  vol = Math.max(0, Math.min(15, v));
  scanner.setVolume(volGain());
  pref.set("vol", vol);
  $("volSlider").value = vol;
  rangeFill($("volSlider"));
  if (show) {
    $("vol").classList.remove("mute", "idle");
    setText("vol", `VOL ${"█".repeat(vol)}${"░".repeat(15 - vol)} ${vol}`);
    clearTimeout(setVol.t);
    setVol.t = setTimeout(() => setText("vol", volIdle()), 1800);
  } else setText("vol", volIdle()); // on opening
}
setVol(vol, false);

// ---------- playback speed (Settings > PLAYBACK SPEED) ----------
// Round old quarter-step preferences to the nearest fifth, including after a restore.
function speedStep(value) {
  return Number.isFinite(value) ? Math.max(3, Math.min(10, Math.round(value * 5))) / 5 : 1;
}
const fmtSpeed = s => `${s.toFixed(1)}x`;
const savedSpeed = pref.get("speed", 1);
let speed = speedStep(savedSpeed);
if (speed !== savedSpeed) pref.set("speed", speed);
function stepSpeed(direction) {
  setSpeed(playbackSpeed() + direction / 5);
  toast(speed === 1 ? "1.0x normal" : `Playback speed ${fmtSpeed(speed)}`);
}
function setSpeed(s) {
  // Manual input takes over from the temporary queue speed and restores normal gaps.
  const override = catchingUp;
  catchingUp = false;
  s = speedStep(s);
  speed = s;
  pref.set("speed", s);
  // A call playing now carries on at the new speed. Wait a moment while the slider is moving,
  // so a drag doesn't restart the call at every step.
  clearTimeout(setSpeed.t);
  if (override) return applyPlaybackSpeed();
  setSpeed.t = setTimeout(applyPlaybackSpeed, 350);
  drawSpeed();
}
export function playbackSpeed() {
  return catchingUp ? Math.max(1.4, speed) : speed;
}
function applyPlaybackSpeed() {
  player.rate = playbackSpeed();
  drawSpeed();
}
export function catchUpFaster() {
  scanner.catchUpQueue();
  catchingUp = !!(scanner.liveFeed && (scanner.current?.from === "live" || scanner.waitingCount));
  applyPlaybackSpeed();
}
function drawSpeed() {
  const rate = playbackSpeed();
  setText("spd", rate === 1 ? "" : `SPD ${fmtSpeed(rate)}`);
  $("speedSlider").value = rate;
  rangeFill($("speedSlider"));
  $("speedVal").textContent = rate === 1 ? "1.0x normal" : fmtSpeed(rate);
}
player.rate = speed;
drawSpeed();
{
  const sl = $("speedSlider");
  sl.addEventListener("input", (e) => setSpeed(Number(e.target.value)));
}

// ---------- blotter (Settings > BLOTTER URL and long-press shortcuts) ----------
// The address is kept in this browser only (localStorage), never in the app's files, so each
// listener can set their own. Only http:// and https:// addresses are taken. It opens in a new tab
// with no link back to the app and no referrer (the recorder's address isn't sent to the site).
// With no address, LIVE FEED has no hold and no hint, exactly as before 1.0.0.
function blotterUrlOf(v) {
  if (typeof v !== "string") return "";
  v = v.trim();
  if (!v || /\s/.test(v)) return ""; // a web address has no spaces
  if (!v.includes("://")) v = `https://${v}`; // "example.gov/blotter" means https://
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname && !u.hostname.includes("%") ? u.href : "";
  } catch {
    return "";
  }
}
let blotterUrl = blotterUrlOf(pref.get("blotterUrl", ""));
let blotterPending = false; // A Blotter shortcut was held: open the blotter when it's let go
let swapCodesBlotter = pref.get("swapCodesBlotter", false) === true;
$("swapCodesBlotter").checked = swapCodesBlotter;
$("swapCodesBlotter").onchange = e => {
  swapCodesBlotter = e.target.checked;
  pref.set("swapCodesBlotter", swapCodesBlotter);
  drawBlotter();
  drawBlotterField($("blotterUrl").classList.contains("bad"));
};
// Use the actual grid, including during layout previews and after Cancel.
const replacedHolds = new Set();
function refreshKeyShortcuts() {
  for (const [act, id] of [["search", "settingsSearchBtn"], ["select", "settingsSelectBtn"], ["signals", "signalsBtn"]]) {
    $(id).hidden = !$("hideKeys").checked && !!document.querySelector(`.keys [data-act="${act}"]`);
  }
  replacedHolds.clear();
  for (const [act, dedicated] of Object.entries({ live: "codes", holdSys: "dayNight", holdTg: "dayNight", orient: "codes", settings: "guide" })) {
    if (document.querySelector(`.keys [data-act="${dedicated}"]`)) replacedHolds.add(act);
  }
  for (const act of ["holdSys", "holdTg", "settings"]) {
    document.querySelector(`[data-act="${act}"] .hold`).hidden = replacedHolds.has(act);
  }
  drawBlotter();
  drawBlotterField($("blotterUrl").classList.contains("bad"));
}
function blotterOnTap() {
  return replacedHolds.has("live") && swapCodesBlotter && !!blotterUrl;
}
function drawBlotter() {
  $("codesLabel").textContent = blotterOnTap() ? "BLOTTER" : "CODES";
  $("codesHint").textContent = blotterOnTap() ? "Codes" : "Blotter";
  for (const [act, id] of [["live", "blotterHint"], ["orient", "orientHint"]]) {
    const shortcut = holdShortcut(act);
    $(id).textContent = shortcut;
    $(id).hidden = !shortcut;
  }
  $("codesHint").hidden = !blotterUrl;
}
function holdShortcut(act) {
  if (replacedHolds.has(act)) return "";
  if (act === (swapCodesBlotter ? "orient" : "live")) return "Codes";
  return blotterUrl ? "Blotter" : "";
}
function holdCodesOrBlotter(act) {
  if (holdShortcut(act) === "Codes") panelKey("codesPanel");
  else blotterPending = true; // Open on release for the browser's user gesture.
}
drawBlotter();
function openBlotter(fromTap = false) {
  const url = blotterUrlOf(pref.get("blotterUrl", "")); // checked again as it opens
  if (!url) return toast("Set a Blotter URL in Settings first");
  if (IS_IOS && !fromTap) {
    // iPhone and iPad (1.2.0): iOS opens a new page only from a real tap on a link, never from the
    // end of a long press, so the hold shows OPEN BLOTTER (a link to the address) for 5 seconds and
    // a tap on it opens the page in Safari.
    const go = $("blotterGo");
    go.href = url;
    go.hidden = false;
    clearTimeout(go.t);
    go.t = setTimeout(() => (go.hidden = true), 5000);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
  toast("Opening the blotter");
}
$("blotterGo").addEventListener("click", () => {
  const go = $("blotterGo");
  clearTimeout(go.t);
  setTimeout(() => (go.hidden = true), 0); // after the browser has followed the link
});
const BLOTTER_NOTE = $("blotterNote").textContent;
function drawBlotterField(bad = false) {
  $("blotterUrl").classList.toggle("bad", bad);
  $("blotterNote").classList.toggle("bad", bad);
  $("blotterNote").textContent = bad ? "That isn't a web address. Use one that starts with https:// or http://."
    : blotterOnTap() ? "Tap BLOTTER to open this page. Hold BLOTTER for Codes. Clear the address to turn off the link."
    : replacedHolds.has("live") && !blotterUrl ? "Tap CODES for Codes. Enter a web address to enable Blotter."
    : replacedHolds.has("live") ? "Tap CODES for Codes. Hold CODES to open the Blotter. Leave the address empty to turn off the link."
    : swapCodesBlotter ? "Hold LIVE FEED to open this page. Hold ROTATE for Codes. Leave the address empty to turn off the link."
    : BLOTTER_NOTE;
}
{
  const inp = $("blotterUrl");
  inp.value = blotterUrl;
  inp.addEventListener("change", () => {
    const raw = inp.value.trim();
    const url = blotterUrlOf(raw);
    if (raw && !url) return drawBlotterField(true); // nothing saved; the old address stays
    blotterUrl = url;
    if (url) pref.set("blotterUrl", url);
    else {
      try { localStorage.removeItem("ts.blotterUrl"); } catch { /* private mode */ }
    }
    inp.value = url;
    drawBlotterField(false);
    drawBlotter();
    const shortcut = replacedHolds.has("live") ? "CODES" : swapCodesBlotter ? "LIVE FEED" : "ROTATE";
    const gesture = blotterOnTap() ? "tap BLOTTER" : `hold ${shortcut}`;
    toast(url ? `Blotter set: ${gesture} to open it` : "Blotter turned off");
  });
  inp.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") inp.blur(); // saves through "change"
  });
  // Phones: the on-screen keyboard covers the bottom of the screen without making Settings shorter,
  // so the box (low in the list) could end up under it with no way to scroll it back. While the box
  // has focus, Settings gets extra room at the bottom (at least the keyboard's height) and, if the
  // box is under the keyboard (or off the top), the list scrolls so it sits just above the keyboard.
  // When it loses focus the room goes away. Nothing else in the layout changes.
  // The place is worked out from the part of the page actually showing (the visual viewport), and
  // the scroll is instant: Chrome on Android can slide the whole page up by itself to show the box
  // while the keyboard opens, and a smooth scroll to a fixed place running at the same time put the
  // box far above the top of the screen (1.1.0, with the longer Settings list).
  const body = $("menuPanel").querySelector(".panel-body");
  const row = inp.closest(".blotter-row");
  const vv = window.visualViewport;
  const lift = () => {
    if (document.activeElement !== inp) return;
    const shownTop = vv ? vv.offsetTop : 0;
    const shownBottom = vv ? vv.offsetTop + vv.height : innerHeight;
    const covered = Math.max(0, innerHeight - shownBottom);
    body.style.paddingBottom = `${Math.round(Math.max(covered, innerHeight * 0.5))}px`;
    const r = row.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    const lo = Math.max(shownTop + 8, b.top); // the highest it may sit
    const hi = shownBottom - 8 - r.height; // just above the keyboard
    if (r.top >= lo && r.top <= hi) return; // already in full view: left where it is
    // Under the keyboard: just above it. Above the screen: back down into view.
    const want = Math.max(r.top > hi ? hi : lo, lo);
    const top = body.scrollTop + r.top - want;
    if (Math.abs(top - body.scrollTop) >= 1) body.scrollTop = Math.max(0, top);
  };
  let liftTimers = [];
  const liftSoon = () => {
    liftTimers.forEach(clearTimeout);
    // Again as the keyboard opens and once more when it has settled.
    liftTimers = [120, 400].map((ms) => setTimeout(lift, ms));
  };
  inp.addEventListener("focus", () => {
    lift();
    liftSoon();
  });
  inp.addEventListener("blur", () => {
    liftTimers.forEach(clearTimeout);
    body.style.paddingBottom = "";
  });
  vv?.addEventListener("resize", liftSoon);
  vv?.addEventListener("scroll", liftSoon);
}

// ---------- keys ----------
function toggleNight() {
  const on = !document.body.classList.contains("night");
  setNight(on);
  toast(on ? "Night mode on" : "Night mode off");
}
function toggleBacklight() {
  setBacklightOff(!backlightOff);
  toast(backlightOff ? "Screen backlight off" : "Screen backlight on");
}
const actions = {
  dayNight: toggleNight,
  keyColors: cycleKeyStyle,
  sleep: () => showSleep(),
  filtersOrDisplay() {
    if (!$("searchPanel").hidden) return toggleFilters();
    cancelTap();
    if (history.state?.lcdOnly) leaveDisplay();
    else expandDisplay();
  },
  scanLists: pickScanList,
  cycleLists,
  openCodes: () => panelKey("codesPanel"),
  mark: () => toggleBookmark(scanner.display),
  stats: showTalkgroupStats,
  settings: () => panelKey("menuPanel"),
  audioFilters: () => panelKey("audioPanel"),
  displayOptions: () => panelKey("displayPanel"),
  searchLive: () => scanner.toggleSearchLive(),
  live: () => {
    const collecting = !scanner.liveFeed && scanner.current?.from === "search";
    const changed = scanner.toggleLiveFeed();
    if (collecting) toast("Live Feed on · Search continues");
    return changed;
  },
  holdSys: () => scanner.holdSystem(),
  holdTg: () => scanner.holdTalkgroup(),
  replay: () => scanner.replay(),
  skip: () => scanner.skip(),
  avoid: () => {
    const changed = scanner.avoid();
    if (changed) drawTalkgroups();
    return changed;
  },
  pause: () => scanner.togglePause(),
  select: () => panelKey("selectPanel"),
  search: () => panelKey("searchPanel"),
  orient: () => cycleOrientation(),
  volDown: () => (setVol(vol - 1), true),
  volUp: () => (setVol(vol + 1), true),
  speedUp: () => stepSpeed(1),
  speedDown: () => stepSpeed(-1),
  codes: () => blotterOnTap() ? openBlotter(true) : panelKey("codesPanel"),
  signals: () => panelKey("signalsPanel"),
  unknown: () => {
    playUnknown.click();
    toast(scanner.playUnknown ? "Unknown talkgroups included" : "Unknown talkgroups excluded");
    return true;
  },
  units: () => panelKey("unitsPanel"),
  guide: () => panelKey("guidePanel"),
  keyBeep() {
    setBeeps(!beeps);
    toast(beeps ? "Key beeps on" : "Key beeps off");
  },
};
// Capture the selected recording so a later transmission cannot change the target.
export function openAvoidOptions(target, onReturn) {
  openSheet("AVOID Talkgroup", `
    <p class="sub">${target ? esc(tgName(target.record)) : "No talkgroup on display"}</p>
    ${target ? `<div id="avoidTime" data-key="${esc(entryKey(target))}">${avoidStatus(entryKey(target))}</div>` : ""}
    <div class="choices">${[5,10,30,60].map(m => `<button class="choice" data-minutes="${m}" ${target ? "" : "disabled"}>${m === 60 ? "1 hr" : m + " min"}</button>`).join("")}</div>
    ${onReturn ? '<button class="choice" data-minutes="0">Until app closes</button>' : ""}
    <div class="row-btns"><button class="small-key" data-clear-avoids>Clear all avoided</button>
    <button class="small-key" data-cancel>Cancel</button></div>`, ev => {
    const button = ev.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-clear-avoids")) {
      const n = scanner.clearAllAvoids();
      toast(n ? `All avoids cleared (${n})` : "Nothing was avoided");
    } else if (target && button.dataset.minutes) {
      scanner.setAvoid(entryKey(target), Number(button.dataset.minutes));
      toast(tgName(target.record) + (button.dataset.minutes === "0" ? " avoided until app closes" : " avoided for " + button.textContent));
    }
    if (!$("selectPanel").hidden) drawTalkgroups();
    if (onReturn) onReturn();
    else closeSheet();
  }, onReturn);
  return true;
}

// Long presses (0.6 s): AVOID opens options, SELECT TG turns every talkgroup back on,
// HOLD SYS turns Screen backlight off on or off, HOLD TG turns Night mode on or off, REPLAY LAST goes 10 recordings back, SKIP NEXT 5 forward (history replay or search results; else one),
// The tap that ends a long press does nothing else.
// Chrome: a 0.6 s timer. Firefox on Android cancels the pointer at its own long-press point
// (about 0.5 s) and fires "contextmenu" instead, so that counts as the long press too.
const holdActions = {
  speedUp: () => toggleRetro("green"),
  speedDown: () => toggleRetro("amber"),
  // PAUSE held: Lock Keys on or off. While locked, the keys still move when pressed but do
  // nothing and give the low error beep; only holding PAUSE again unlocks. Kept after a restart.
  pause() {
    setKeysLocked(!keysLocked);
    toast(keysLocked ? "Keys locked: hold PAUSE to unlock" : "Keys unlocked");
    return true;
  },
  live: () => holdCodesOrBlotter("live"),
  orient: () => holdCodesOrBlotter("orient"),
  codes() {
    if (blotterOnTap()) panelKey("codesPanel");
    else blotterPending = true;
    return true;
  },
  keyBeep() {
    setAlertsOn(!alertsOn);
    toast(alertsOn ? "Alert tones on" : "Alert tones off");
    return true;
  },
  avoid: () => openAvoidOptions(scanner.target),
  select() {
    const n = talkgroupsOff();
    const list = loadedList(); // every talkgroup on also leaves a loaded scan list
    scanner.enableAll();
    if (list) {
      setScanListName(null);
      saveLists();
    }
    if (!$("selectPanel").hidden) drawTalkgroups();
    toast((n ? `All talkgroups on (${n} turned back on)` : "All talkgroups were already on") + (list ? `; left the list ${list.name}` : ""));
    return true;
  },
  replay() {
    const ok = scanner.replayBack(10);
    if (!ok) toast("Nothing played yet");
    return ok;
  },
  holdSys: toggleBacklight,
  holdTg: toggleNight,
  dayNight: toggleBacklight,
  // SKIP NEXT held: 5 recordings forward in the history replay or the search results, or to the
  // newest call / last result when fewer than 5 are left. With live or queued calls it's a plain
  // SKIP NEXT, as a long press was before 0.7.6.
  skip() {
    const r = scanner.skipAhead(5);
    if (r === "none") return scanner.skip();
    if (r === "end") toast(scanner.current?.from === "search" ? "Already at the last result" : "Already at the newest call");
    return r !== "end";
  },
  audioFilters: () => toggleAudioFilters(),
  displayOptions: () => openMonitor(rec, watchSpectrum),
  keyColors: startLayout,
  sleep: () => cancelSleep(),
  scanLists: cycleLists,
  mark: () => searchFor({ bookmarks: true }) && openPanel("searchPanel"),
  stats: () => showListening(null),
  unknown: () => searchFor({ unknownOnly: true }) && openPanel("searchPanel"),
  signals: () => searchFor({ anySignal: true }) && openPanel("searchPanel"),
  settings: actions.guide,
};
function cycleKeyStyle() {
  const cur = pref.get("keyStyle", DEFAULT_KEY_STYLE);
  // Keep the original cycle until a custom mix exists.
  const styles = pref.get("keyMix", null) || cur === "mixed" ? KEY_STYLES : KEY_STYLES.filter(c => c !== "mixed");
  const v = styles[(styles.indexOf(keyStyleOf(cur)) + 1) % styles.length];
  pref.set("keyStyle", v);
  applyKeyStyle(v);
  toast(`Keys: ${keyStyleLabel(v)}`);
  return true;
}
// ---------- Lock Keys ----------
// (keysLocked is read near the top, since the display draws it.)
function setKeysLocked(on) {
  keysLocked = on;
  pref.set("keysLocked", on);
  document.body.classList.toggle("keys-locked", on);
  $("lockHint").textContent = on ? "Unlock Keys" : "Lock Keys";
  scheduleDraw();
}
document.body.classList.toggle("keys-locked", keysLocked);
$("lockHint").textContent = keysLocked ? "Unlock Keys" : "Lock Keys";
const lockedOut = (k) => keysLocked && !layoutEditing && k?.dataset.act !== "pause";
let holdTimer = null;
let holdKey = null;
let swallowKey = null;
let holdFired = false;
function longPress() {
  if (holdFired || !holdKey) return;
  if (lockedOut(holdKey)) return;
  holdFired = true;
  clearTimeout(holdTimer);
  swallowKey = holdKey;
  // Consume the release too, so a retired hold never triggers the ordinary tap.
  if (replacedHolds.has(holdKey.dataset.act)) return;
  runHold(holdKey.dataset.act);
  navigator.vibrate?.(40);
}
function runHold(act) {
  if (act === "replay" && scanner.current?.from === "search") return stepSearch(-10, true);
  const ok = holdActions[act]() !== false;
  beep(ok);
  if (ok) setTimeout(() => beep(true), 90);
  scheduleDraw();
}
let holdStartedAt = 0;
function handlesHold(act) {
  if (replacedHolds.has(act)) return true;
  if (act === "codes") return !!blotterUrl;
  if (act === "live" || act === "orient") return !!holdShortcut(act);
  return true;
}
function holdStart(ev) {
  const k = ev.currentTarget;
  if (!handlesHold(k.dataset.act)) return;
  if (lockedOut(k)) return; // Lock Keys: no long presses but PAUSE's
  if (holdStartedAt > 0 && k === holdKey && performance.now() - holdStartedAt < 300) return; // pointerdown and touchstart for the same press
  holdStartedAt = performance.now();
  blotterPending = false;
  holdKey = k;
  holdFired = false;
  swallowKey = null;
  clearTimeout(holdTimer);
  holdTimer = setTimeout(longPress, 600);
}
function holdEnd(ev) {
  clearTimeout(holdTimer);
  holdStartedAt = 0;
  if (blotterPending && ["live", "orient", "codes"].includes(ev?.currentTarget?.dataset.act) && !layoutEditing) {
    blotterPending = false; // pointerup and touchend for the same release: open once
    openBlotter();
  }
}
for (const act of Object.keys(holdActions)) {
  const k = document.querySelector(`[data-act="${act}"]`);
  const timerOnly = ["holdTg", "orient", "speedUp", "speedDown"].includes(act);
  // For these keys touchstart/end own the timer. Android can send contextmenu
  // and cancel the pointer before the hold timer fires.
  k.addEventListener("pointerdown", ev => {
    if (!timerOnly || ev.pointerType !== "touch") holdStart(ev);
  });
  k.addEventListener("touchstart", holdStart, { passive: true });
  k.addEventListener("pointerup", holdEnd);
  k.addEventListener("pointercancel", ev => {
    if (!timerOnly || ev.pointerType !== "touch") clearTimeout(holdTimer);
  });
  if (timerOnly) k.addEventListener("touchcancel", () => {
    clearTimeout(holdTimer);
    blotterPending = false;
  });
  k.addEventListener("touchend", holdEnd);
  k.addEventListener("contextmenu", (ev) => {
    if (timerOnly) {
      ev.preventDefault();
      return;
    }
    if (!handlesHold(act)) return;
    ev.preventDefault(); // no long-press menu
    if (lockedOut(k)) return; // Lock Keys
    holdKey = k;
    longPress();
  });
}

// Touch is followed by touch events (Firefox cancels the pointer at its long-press point), a mouse
// or pen by pointer events.
function bindVolumePair(pair) {
  const down = new Set();
  let timer = null;
  let swallow = new Set(); // their releases after the pair fired aren't taps
  const press = (act) => {
    swallow.delete(act); // A multi-touch release may never issue a click. Keep the next tap.
    down.add(act);
    if (!pair.every((a) => down.has(a))) return;
    volHoldEnd();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!pair.every((a) => down.has(a)) || keysLocked || layoutEditing) return;
      swallow = new Set(pair);
      swallowKey = null;
      if (runner) return;
      startRunner();
      beep(true);
      setTimeout(() => beep(true), 90);
      navigator.vibrate?.(40);
      scheduleDraw();
    }, 600);
  };
  const release = (act) => {
    if (!down.delete(act)) return;
    clearTimeout(timer);
  };
  window.addEventListener("blur", () => {
    down.clear();
    clearTimeout(timer);
    volHoldEnd();
  });
  for (const act of pair) {
    const k = document.querySelector(`[data-act="${act}"]`);
    k.addEventListener("touchstart", () => press(act), { passive: true });
    for (const e of ["touchend", "touchcancel"]) k.addEventListener(e, () => release(act));
    let pointer;
    k.addEventListener("pointerdown", ev => {
      if (ev.pointerType === "touch") return;
      pointer = ev.pointerId;
      press(act);
    });
    for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, ev => {
      if (ev.pointerId !== pointer) return;
      pointer = undefined;
      release(act);
    }, true);
    k.addEventListener("click", (ev) => {
      if (!swallow.delete(act)) return;
      ev.stopImmediatePropagation();
    }, true);
  }
}


// VOL − / VOL + held: after 0.4 s the volume keeps stepping every 0.1 s until the key is let go
// or it reaches 0 or 15. A tap is still one step (the click below).
let volRepeat = null;
let volHeldAt = 0;
function volHoldStart(ev) {
  const k = ev.currentTarget;
  if (swallowKey === k) swallowKey = null;
  if (ev.touches?.length > 1) return volHoldEnd();
  if (lockedOut(k)) return; // Lock Keys: no repeating
  if (performance.now() - volHeldAt < 300) return; // pointerdown and touchstart for the same press
  volHeldAt = performance.now();
  const step = k.dataset.act === "volUp" ? 1 : -1;
  clearInterval(volRepeat);
  clearTimeout(volRepeat);
  volRepeat = setTimeout(() => {
    swallowKey = k; // the release that ends a hold is not a tap
    const tick = () => {
      const before = vol;
      setVol(vol + step);
      if (vol === before) clearInterval(volRepeat); // at 0 or 15
    };
    tick();
    volRepeat = setInterval(tick, 100);
  }, 400);
}
function volHoldEnd() {
  volHeldAt = 0;
  clearTimeout(volRepeat);
  clearInterval(volRepeat);
  volRepeat = null;
}
const volumeKeys = ["volDown", "volUp"];
for (const act of volumeKeys) {
  const k = document.querySelector(`[data-act="${act}"]`);
  // Touch ends with touchend: Firefox on Android cancels the pointer at its long-press point.
  k.addEventListener("pointerdown", volHoldStart);
  k.addEventListener("touchstart", volHoldStart, { passive: true });
  k.addEventListener("pointerup", volHoldEnd);
  for (const e of ["pointercancel", "pointerleave"]) k.addEventListener(e, (ev) => ev.pointerType === "mouse" && volHoldEnd());
  for (const e of ["touchend", "touchcancel"]) k.addEventListener(e, volHoldEnd);
  k.addEventListener("contextmenu", (ev) => ev.preventDefault()); // no long-press menu
}

bindVolumePair(volumeKeys);

// The pressed look of every key follows the finger (or mouse button), not the browser's :active:
// phones drop :active during a long press (so a held key looked let go) and can leave it on
// after a quick tap (so a key looked stuck down). A key goes down on touch/press, stays down
// while held (long presses too), and comes back up the moment it's let go or the finger slides
// off it. A very quick tap still shows the motion: the key stays down at least 90 ms.
{
  document.body.classList.add("js-press");
  const MIN_DOWN_MS = 90;
  let down = null;
  let downAt = 0;
  let upTimer = null;
  const up = (k) => k.classList.remove("pressed");
  const release = () => {
    if (!down) return;
    const k = down;
    down = null;
    const wait = MIN_DOWN_MS - (performance.now() - downAt);
    if (wait > 0) upTimer = setTimeout(() => up(k), wait);
    else up(k);
  };
  const press = (ev) => {
    const k = ev.target.closest?.(".key");
    if (!k) return;
    if (down === k) return; // pointerdown and touchstart for the same press
    if (down) up(down);
    clearTimeout(upTimer);
    for (const o of document.querySelectorAll(".key.pressed")) if (o !== k) up(o);
    down = k;
    downAt = performance.now();
    k.classList.add("pressed");
  };
  const keys = document.querySelector(".keys");
  keys.addEventListener("touchstart", press, { passive: true });
  keys.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && press(ev));
  // Let go anywhere (a finger lifting elsewhere doesn't let go of a key another finger holds).
  const touchUp = (ev) => {
    if (down && [...ev.touches].some((t) => down.contains(t.target))) return;
    release();
  };
  for (const e of ["touchend", "touchcancel"]) document.addEventListener(e, touchUp, true);
  document.addEventListener("pointerup", (ev) => ev.pointerType !== "touch" && release(), true);
  // A touch pointercancel isn't a release: Firefox sends it at its long-press point while the
  // finger is still down. Touch events still say where the finger is.
  document.addEventListener("pointercancel", (ev) => ev.pointerType !== "touch" && release(), true);
  // Slid off the key: up (touch keeps targeting the key it started on, so check what's under it).
  document.addEventListener(
    "touchmove",
    (ev) => {
      if (!down) return;
      const t = [...ev.touches].find((t) => down.contains(t.target));
      if (!t) return;
      const under = document.elementFromPoint(t.clientX, t.clientY);
      if (!down.contains(under)) release();
    },
    { passive: true, capture: true }
  );
  keys.addEventListener("pointerout", (ev) => {
    if (ev.pointerType !== "touch" && down && down.contains(ev.target) && !down.contains(ev.relatedTarget)) release();
  });
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);
}

document.querySelector(".keys").addEventListener("click", (ev) => {
  const k = ev.target.closest(".key");
  if (!k) return;
  if (swallowKey) {
    const was = swallowKey;
    swallowKey = null;
    if (k === was) return; // the release after a long press is not a tap
  }
  runTap(k.dataset.act, true);
});

const desktopShortcuts = new Map([
  ["Enter", "live"], ["p", "pause"], [" ", "pause"],
  ["m", "mark"], ["n", "dayNight"], ["c", "openCodes"], ["h", "history"], ["k", "hideKeys"], ["r", "rfMonitor"], ["x", "avoid"],
  ["a", "audioFilters"], ["d", "displayOptions"],
  ["l", "cycleLists"], ["t", "select"], ["s", "search"], ["f", "filtersOrDisplay"],
  ["ArrowUp", "speedUp"], ["ArrowDown", "speedDown"],
  ["ArrowLeft", "replay"], ["ArrowRight", "skip"],
]);
const playbackShortcuts = new Set(["live", "pause", "dayNight", "mark"]);
const scannerShortcutPanels = new Set(["searchPanel", "audioPanel", "selectPanel"]);
const panelShortcuts = new Set(["search", "openCodes", "select", "audioFilters", "displayOptions"]);
// Track the pointer target before focus changes. A button can trigger a second
// programmatic click on a different control without moving keyboard focus.
let pointerButton = null;
document.addEventListener("pointerdown", ev => {
  pointerButton = ev.target.closest("button");
}, true);
document.addEventListener("focusin", ev => {
  if (ev.target !== pointerButton) pointerButton = null;
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Tab") pointerButton = null;
}, true);

// Let each overlay's normal Back handler clean up before dismissing the next.
// Stop at the scanner, even if this tab has earlier browser history.
let returningToHistory = false;
function returnToHistory() {
  const state = history.state;
  returningToHistory = !!(state?.sheet || state?.panel || state?.egg || state?.lcdOnly) &&
    (layoutEditing || egg || !$("sheet").hidden || document.body.classList.contains("lcd-only") ||
      panels.some(id => !$(id).hidden));
  if (!returningToHistory) return false;
  cancelGroupEdit();
  history.back();
  return true;
}
addEventListener("popstate", ev => {
  if (!returningToHistory) return;
  if (!ev.state) returningToHistory = false;
  else setTimeout(returnToHistory, 0);
}, true);

document.addEventListener("keydown", ev => {
  if (!DESKTOP_MQ.matches || ev.defaultPrevented || ev.isComposing ||
      ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
  if (ev.key === "Escape") {
    const state = history.state;
    if (!state?.sheet && !state?.panel && !state?.lcdOnly && !state?.egg) return;
    ev.preventDefault();
    if (ev.repeat) return;
    if (state.sheet && sheetEscape) return sheetEscape();
    // A desktop filter shares Search's history entry. Close just the picker.
    const picker = document.querySelector("#searchPanel:not([hidden]) details.multi[open]");
    if (picker && !state.sheet) {
      picker.open = false;
      picker.querySelector("summary")?.focus({preventScroll:true});
    } else {
      // A just-hidden control can still receive the next key before the next frame.
      if (ev.target.closest(".panel, #sheet, #layoutEditor")) ev.target.blur();
      history.back();
    }
    return;
  }
  const act = desktopShortcuts.get(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
  if (!act) return;
  if (act === "history" || act === "hideKeys" || act === "rfMonitor") {
    if (ev.target.isContentEditable || ev.target.closest("textarea, select, input:not([type=checkbox],[type=radio],[type=range])")) return;
    ev.preventDefault();
    if (ev.repeat || returningToHistory || keysLocked) return;
    if (act === "history") {
      if (ev.target.closest(".panel, #sheet, #layoutEditor")) ev.target.blur();
      returnToHistory();
    } else if (!layoutEditing && $("sheet").hidden) {
      if (act === "rfMonitor") openMonitor(rec, watchSpectrum);
      else if ($("hideKeys").checked) $("hideKeys").click();
      else {
        // K selects the stacked layout in one pass. The Settings checkbox still defaults to left.
        $("hideKeys").checked = true;
        $("displayPosition").value = "above";
        $("displayPosition").dispatchEvent(new Event("change"));
      }
    }
    return;
  }
  const playback = playbackShortcuts.has(act);
  if (!playback && (layoutEditing || !$("sheet").hidden)) return;
  const target = ev.target;
  // Typing, native dropdowns and keyboard-driven button presses take priority.
  if (target.isContentEditable || target.closest("textarea, select, input:not([type=checkbox],[type=radio],[type=range])")) return;
  if (ev.key === "Enter" || ev.key === " ") {
    if (target.closest("input, summary, a, [role=button], [role=slider], #deskSplit")) return;
    const button = target.closest("button");
    if (button && (button !== pointerButton || button.closest("#sheet, #layoutEditor"))) return;
    if (ev.key === "Enter" && button?.closest("form")) return;
  }
  if (!playback && !panelShortcuts.has(act)) {
    if (target.closest("input, summary, #deskSplit, .order-handle, [role=slider]")) return;
    if (act !== "filtersOrDisplay" && panels.some(id => !scannerShortcutPanels.has(id) && !$(id).hidden)) return;
  }
  ev.preventDefault();
  if (ev.repeat || returningToHistory || keysLocked) return;
  firstTouch(ev);
  // Keyboard Enter in Search mirrors the panel's live toggle, even during playback.
  runTap(act === "live" && !$("searchPanel").hidden ? "searchLive" : act);
});

function runTap(act, fromKeypad = false) {
  // Lock Keys: the key moved, but does nothing; a low error beep instead (PAUSE included: only a
  // long press of PAUSE unlocks).
  if (keysLocked && !layoutEditing) {
    beep(false);
    return;
  }
  // Only the on-screen desktop key doubles as Home. Enter still controls playback.
  if (fromKeypad && act === "live" && document.body.classList.contains("desktop")) {
    if (returningToHistory) return;
    // Jump only when the visible panel owns the current Search playback.
    const leaveSearch = !$("searchPanel").hidden && $("sheet").hidden && scanner.current?.from === "search";
    if (returnToHistory()) {
      if (leaveSearch) scanner.jumpFromPlayback();
      beep();
      return;
    }
  }
  // While the boot screen / stats show, one tap on SEARCH closes them, and one tap on PAUSE closes
  // them and plays on (PAUSE off).
  if (egg && (act === "search" || act === "pause")) {
    closeEgg();
    if (act === "pause" && scanner.paused) scanner.togglePause();
    beep();
    scheduleDraw();
    return;
  }
  if (act === "replay" && scanner.current?.from === "search") return stepSearch(-1, true);
  const ok = actions[act]?.() !== false;
  beep(ok);
  if (!ok) toast("No call to act on");
  scheduleDraw();
}

const RUN_TOP = ["....#####.......", "...#######......", "...#########....", "...##oooo....#..", "...#ooo#o....#..", "....ooooo...###.", ".....ooo....#o#.", "....#####...#o#.", "...#######oo###.", "...###o###..###.", "...#######......", "....#####......."];
const RUN_LEGS = [
  ["....##..##......", "...##....##.....", "..##......##....", ".###......###..."],
  ["....####........", ".....##.........", ".....###........", "....####........"],
  ["....##.##.......", "....##..##......", "...##....##.....", "..###.....###..."],
];
const CLIMB = [
  ["..oo...####..oo.", "..##..######.##.", "..##..######.##.", "..##...####..##.", "...###.oooo.###.", "....##########..", "....##########..", ".....########...", ".....########...", ".....###oo###...", ".....########...", ".....###..###...", ".....##....##...", "....##.....##...", "....#.......##..", "...##..........."],
  [".oo....####...oo", ".##...######..##", ".##...######..##", ".##....####...##", "..###..oooo.###.", "....##########..", "....##########..", ".....########...", ".....########...", ".....###oo###...", ".....########...", ".....###..###...", ".....##....##...", ".....##.....##..", "....##.......#..", "............##.."],
];
// The tower: 21 x 44, drawn as lines (legs, rungs and cross braces) so it reads at any height.
const TOWER_W = 21, TOWER_H = 44;
function towerLines() {
  const c = 10.5, top = 6, bot = 43.5;
  const half = (y) => 1.5 + ((y - top) / (bot - top)) * 8; // half-width at height y
  const L = [[c, 0, c, top], [c - 2.5, 1.6, c + 2.5, 1.6], [c - 3.5, top, c + 3.5, top]]; // mast, its crossbar, the platform
  L.push([c - half(top), top, c - half(bot), bot], [c + half(top), top, c + half(bot), bot]);
  const rungs = [6, 12, 18.5, 25.5, 33, 43.5];
  for (let i = 0; i < rungs.length; i++) {
    const y = rungs[i];
    L.push([c - half(y), y, c + half(y), y]);
    if (i) {
      const y0 = rungs[i - 1];
      L.push([c - half(y0), y0, c + half(y), y], [c + half(y0), y0, c - half(y), y]);
    }
  }
  return L.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join("");
}
const TOWER_RADIO = ["..#", "..#", "###", "#o#", "#o#", "###"]; // sits on the platform, right of the mast
const pixels = (rows, dimOpacity = ".55") => {
  let px = "";
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== ".") px += `<rect x="${x}" y="${y}" width="1.02" height="1.02"${c === "o" ? ` opacity="${dimOpacity}"` : ""}/>`;
  }));
  return px;
};
const svgOf = (w, h, px) => `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" fill="currentColor" shape-rendering="crispEdges">${px}</svg>`;
// Walking: legs 0-2; with or without what's in its hand (the right-hand columns).
function walkerSvg(i, holding) {
  const top = holding ? RUN_TOP : RUN_TOP.map((r) => r.slice(0, 12).padEnd(16, "."));
  const rows = [...top, ...RUN_LEGS[i]].map((r) => [...r]);
  if (i === 1) rows[8][2] = "#";
  return svgOf(16, 16, pixels(rows.map((r) => r.join(""))));
}
function towerSvg(withRadio) {
  let px = `<g opacity=".55" stroke="currentColor" stroke-width=".9" stroke-linecap="square">${towerLines()}</g>`;
  if (withRadio) px += `<g transform="translate(13 0)">${pixels(TOWER_RADIO)}</g>`;
  return `<svg viewBox="0 0 ${TOWER_W} ${TOWER_H}" width="100%" height="100%" fill="currentColor">${px}</svg>`;
}
let runner = null; // { els, raf }
function startRunner() {
  const lcd = $("lcd");
  const el = document.createElement("div");
  el.className = "lcd-runner";
  const tower = document.createElement("div");
  tower.className = "lcd-tower";
  lcd.append(tower, el);
  document.body.classList.add("retro", "retro-amber", "runner-on");
  document.body.classList.remove("retro-green");
  lcd.classList.add("runner-lit");
  const W = lcd.clientWidth, H = lcd.clientHeight;
  // The tower: the middle of the display, about its full height.
  const th = H - 8, tw = Math.round((th * TOWER_W) / TOWER_H);
  tower.style.width = `${tw}px`;
  tower.style.height = `${th}px`;
  tower.style.left = `${Math.round((W - tw) / 2)}px`;
  tower.innerHTML = towerSvg(true);
  const size = Math.round(Math.min(64, Math.max(36, H * 0.22)));
  el.style.width = el.style.height = `${size}px`;
  const empty = [0, 1, 2, 1].map((i) => walkerSvg(i, false));
  const full = [0, 1, 2, 1].map((i) => walkerSvg(i, true));
  const climb = CLIMB.map((c) => svgOf(16, 16, pixels(c)));
  const mid = (W - size) / 2;
  const topY = -(th - size * 0.9); // hands at the platform
  const IN = 1800, UP = 2200, GRAB = 400, DOWN = 1800, OUT = 1800;
  const total = IN + UP + GRAB + DOWN + OUT;
  const t0 = performance.now();
  let shown = "", radioOn = true;
  const show = (svg) => svg !== shown && (el.innerHTML = shown = svg);
  const step = (now) => {
    const t = now - t0;
    let x = mid, y = 0;
    if (t < IN) {
      x = -size + ((mid + size) * t) / IN;
      show(empty[Math.floor(t / 110) % 4]);
    } else if (t < IN + UP) {
      y = (topY * (t - IN)) / UP;
      show(climb[Math.floor(t / 180) % 2]);
    } else if (t < IN + UP + GRAB) {
      y = topY;
      if (radioOn) {
        tower.innerHTML = towerSvg(false);
        radioOn = false;
      }
    } else if (t < IN + UP + GRAB + DOWN) {
      y = topY * (1 - (t - IN - UP - GRAB) / DOWN);
      show(climb[Math.floor(t / 180) % 2]);
    } else {
      x = mid + ((W - mid) * (t - IN - UP - GRAB - DOWN)) / OUT;
      show(full[Math.floor(t / 110) % 4]);
    }
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (t < total) runner.raf = requestAnimationFrame(step);
    else endRunner();
  };
  runner = { els: [el, tower], raf: requestAnimationFrame(step) };
}
function endRunner() {
  if (!runner) return;
  cancelAnimationFrame(runner.raf);
  for (const e of runner.els) e.remove();
  runner = null;
  $("lcd").classList.remove("runner-lit");
  document.body.classList.remove("runner-on");
  applyRetro();
}

// ---------- panels ----------
function openPanel(id) {
  for (const other of panels) if (other !== id) $(other).hidden = true;
  if ($(id).hidden && history.state?.panel == null) history.pushState({ panel: id }, "");
  else if (history.state?.panel) history.replaceState({ panel: id }, "");
  $(id).hidden = false;
  if (id === "selectPanel") {
    $("tgFilter").value = "";
    foldedMatches.clear();
    setGroupEdit(false);
    $("tgList").scrollTop = 0;
  }
  if (id === "searchPanel") openSearch();
  dockSearch();
  if (id === "menuPanel" || id === "displayPanel") drawMenu();
  if (id === "unitsPanel") prepareUnits();
  if (id === "signalsPanel") drawSignalSettings();
  if (id === "guidePanel") resetGuideSearch();
  if (id === "signalsPanel" || id === "guidePanel" || id === "displayPanel" || id === "audioPanel") $(id).querySelector(".panel-body").scrollTop = 0;
  return true;
}
// Only keypad actions and the settings cog toggle a docked panel. Internal navigation can still
// open an already visible panel, for example to show a different search.
function panelKey(id) {
  if (document.body.classList.contains("desktop") && !$(id).hidden) {
    closePanel(id);
    return true;
  }
  return id === "codesPanel" ? openCodes() : openPanel(id);
}
function closePanel(id) {
  if (id === "selectPanel") cancelGroupEdit();
  if (history.state?.panel) history.back();
  else $(id).hidden = true;
  dockSearch();
  scheduleDraw();
}
document.addEventListener("click", (ev) => {
  const c = ev.target.closest("[data-close]");
  if (c) {
    beep();
    closePanel(c.dataset.close);
  }
});
// Keep only the timestamps TRP supplies, capped like its greeting. A missing
// dropped list on older recorders is different from a reported empty list.
$("rfMonitorBtn").onclick = () => openMonitor(rec, watchSpectrum);
let recentLosses = null;
rec.on("history", m => {
  recentLosses = Array.isArray(m.dropped) ? m.dropped.slice(0, 200) : null;
});
rec.on("callDropped", m => {
  const entry = droppedEncrypted(m);
  if (entry) scanner.offer(entry);
  (recentLosses ??= []).unshift(m);
  if (recentLosses.length > 200) recentLosses.pop();
});

async function recorderWarnings(target) {
  const finishRequest = beginRequest();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch("/api/v1/problems", {cache:"no-store", signal:controller.signal});
    if (!response.ok) throw new Error();
    const {problems} = await response.json();
    if (!Array.isArray(problems)) throw new Error();
    const labels = {dropping:"Dropping samples", radioError:"Radio error", gainLow:"Low gain",
      noControlChannel:"No control channel", controlLost:"Control channel lost", controlPoor:"Poor control channel",
      noRecorder:"No recorder available", unwritable:"Cannot write recordings", diskFull:"Disk full",
      outOfBand:"Frequency out of band", noCodec:"Missing voice codec", cpuBusy:"High CPU usage"};
    const readable = value => String(value).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,s=>s.toUpperCase());
    target.textContent = problems.length ? "" : "None reported";
    for (const {about,what,level} of problems) {
      const line = document.createElement("p");
      const source = about?.of ? readable(about.of) + (typeof about.id === "number" ? " " + about.id : "") : "Recorder";
      line.textContent = source + " · " + (labels[what.kind] || readable(what.kind)) +
        (Number.isFinite(what.usedPct) ? " (" + what.usedPct + "% used)" : "");
      if (level !== "info") line.className = "dt-loss";
      target.append(line);
    }
  } catch {
    target.textContent = "Warnings unavailable";
  } finally {
    finishRequest();
    clearTimeout(timer);
  }
}

function showRecorderStatus() {
  openSheet("RECORDER STATUS", `
    <div id="recSummary"></div>
    <section id="warningSection"><h4 class="dt-head">RECORDER WARNINGS</h4><div id="recWarnings" class="dt-dim"></div></section>
    <div id="runStats"></div>
    <section id="archiveSection"><h4 class="dt-head">RECORDING ARCHIVE</h4><div id="archiveInfo"></div></section>
    <div class="row-btns"><button class="small-key" data-refresh>REFRESH</button><button class="small-key" data-done>CLOSE</button></div>`, ev => {
    if (ev.target.closest("[data-done]")) closeSheet();
    if (ev.target.closest("[data-refresh]")) refreshReports();
  });
  const summary = $("recSummary"), stats = $("runStats");
  const warnings = $("warningSection"), archive = $("archiveSection");
  const row = (label,value) => `<div class="dt-row"><span>${label}</span><b>${esc(String(value))}</b></div>`;
  // Replace only the report targets so an older request cannot overwrite a refresh.
  function refreshReports() {
    if (!summary.isConnected || !rec.connected) return;
    for (const [section,load] of [[warnings,recorderWarnings],[archive,archiveInfo]]) {
      if (section.hidden) continue;
      const target = section.lastElementChild.cloneNode(false);
      target.textContent = "Checking…";
      section.lastElementChild.replaceWith(target);
      load(target);
    }
  }
  let previousSummary, previousStats, connected = false;
  function update() {
    if (!summary.isConnected) return;
    const now = Date.now(), last = new Date(newestAt);
    const losses = recentLosses?.filter(m => m.startTime >= now / 1000 - 1800);
    const phase = rec.phase?.phase || "unknown";
    const online = rec.connected;
    const top = [
      row("Connection", online ? "Connected" : "Disconnected"),
      rec.version && row("TRP version", rec.version),
      row("Recorder", online ? phase[0].toUpperCase() + phase.slice(1) : "Unknown"),
      online && rec.phase?.error && row("Error", rec.phase.error),
      online && rec.phase?.restartNeeded && row("Restart required", "Yes"),
      row("Last recording seen", newestAt ? ymd(last) + " " + hms(last) : "None"),
      newestAt > 0 && row("Last call started", duration((now-newestAt)/1000) + " ago"),
      online && losses && row("Lost calls (30 min)", losses.length === 200 ? "200+" : losses.length)
    ].filter(Boolean).join("");
    const details = online ? recorderDetails(rec, losses) : "";
    if (top !== previousSummary) summary.innerHTML = previousSummary = top;
    if (details !== previousStats) stats.innerHTML = previousStats = details;
    warnings.hidden = !online;
    archive.hidden = !online || !rec.capabilities.includes("calls");
    if (online && !connected) refreshReports();
    connected = online;
  }
  const off = ["status","state","connection","callDropped","concluded","history"].map(type => rec.on(type,update));
  const observer = new MutationObserver(()=>{
    if (summary.isConnected) return;
    observer.disconnect();
    off.forEach(remove=>remove());
  });
  observer.observe($("sheetBody"),{childList:true});
  update();
}
$("recorderStatusBtn").onclick = () => (beep(), showRecorderStatus());

$("menuBtn").onclick = () => (beep(), actions.settings());

for (const [id, action] of [
  ["settingsSearchBtn", actions.search], ["settingsSelectBtn", actions.select],
  ["duplicateSearchBtn", () => searchFor({ duplicates: true }) && actions.search()],
  ["encryptionSearchBtn", () => searchFor({ encryptedCalls: true }) && actions.search()],
  ["panelEncryptionSearch", () => searchFor({ encryptedCalls: true }) && actions.search()],
  ["silentSearchBtn", () => searchFor({ silent: true }) && actions.search()]
]) {
  $(id).onclick = () => {
    beep();
    action();
    scheduleDraw();
  };
}

// ---------- Select Talkgroups ----------
// What TRP is set to record, from the config it sends (listen access includes these):
// a system switched off records nothing; a talkgroup marked Ignore (priority -1) isn't recorded;
// Encrypted-mode talkgroups can have decrypted recordings even with recordEncrypted off.
function systemConfig(sys) {
  return rec.config?.systems?.find((x) => x.shortName === sys) ?? rec.config?.conventional?.find((x) => x.shortName === sys) ?? null;
}
function recordingRule(sys, name, dflt) {
  return systemConfig(sys)?.recording?.[name] ?? rec.config?.recording?.[name] ?? dflt;
}
function systemRecords(sys) {
  return systemConfig(sys)?.enabled !== false;
}
function talkgroupRecorded(sys, t) {
  if (t.ignore) return false;
  if (/E/.test(t.mode ?? "") && !scanner.encryption.showTalkgroups) return false;
  return true;
}

// The patch master switch masks individual choices without changing them.
function selectedForLive(t, sys) {
  return (!t.patched || scanner.playPatched) && scanner.isEnabled(tgKey(sys, t.talkgroup));
}
function drawSelectLight(standby) {
  if (!scanner.only && !scanner.disabled.size && !scanner.patchChoices.size && (scanner.playPatched || !currentPatches.size)) return led("select", false);
  // Use the full selection across systems, without sorting names on every redraw.
  let on = false, off = false;
  for (const sys of systemShortNames()) {
    for (const t of systemTalkgroups(sys, true)) {
      if (selectedForLive(t, sys)) on = true;
      else off = true;
      if (on && off) return led("select", standby ? "some" : true);
    }
  }
  led("select", off ? "some" : false, off && !standby);
}

// List heard patch supergroups in Select TG and Search even when the
// recorder doesn't record unknown talkgroups, as it records them while a listed talkgroup is patched in.
function* systemTalkgroups(sys, recordedOnly, archive = false) {
  if (recordedOnly && !systemRecords(sys)) return;
  const known = rec.talkgroups(sys);
  for (const t of known.values()) {
    if (!recordedOnly || talkgroupRecorded(sys, t)) yield t;
  }
  const unknownOk = !recordedOnly || recordingRule(sys, "recordUnknown", true);
  for (const h of Object.values(heard)) {
    if (h.system !== sys || known.has(h.talkgroup) || currentPatches.has(tgKey(sys, h.talkgroup))) continue;
    if (h.patched ? archive : unknownOk) {
      yield { ...h, heardOnly: true, patched: !!h.patched };
    }
  }
  for (const p of currentPatches.values()) {
    if (p.system !== sys || known.has(p.talkgroup)) continue;
    const members = p.ids.map(id => myTgName(tgKey(sys,id)) || known.get(id)?.alphaTag || id).join(" + ");
    yield {talkgroup:p.talkgroup, heardOnly:true, patched:true, alphaTag:archive ? "" : members};
  }
}

function allTalkgroups(recordedOnly = false, systems = systemShortNames(), archive = false) {
  // alphaTag: the name shown (yours, when set); recorderTag: the recorder's own name.
  const out = new Map(); // system → [{ key, talkgroup, alphaTag, recorderTag, tag, group }]
  const named = (o) => ({ ...o, recorderTag: o.alphaTag, alphaTag: o.patched ? o.alphaTag : myTgName(o.key) || o.alphaTag });
  for (const sys of systems) {
    const list = [];
    for (const t of systemTalkgroups(sys, recordedOnly, archive)) {
      list.push(named({ key: tgKey(sys, t.talkgroup), talkgroup: t.talkgroup, alphaTag: t.alphaTag, tag: t.tag, group: t.group,
        encryption: observedEncryption.get(tgKey(sys, t.talkgroup))?.kind || (/E/.test(t.mode ?? "") ? "ENC" : ""),
        ...(t.heardOnly ? { heardOnly: true, patched: t.patched } : {}) }));
    }
    list.sort((a, b) => (a.tag || "~").localeCompare(b.tag || "~") || (a.alphaTag || "").localeCompare(b.alphaTag || "") || a.talkgroup - b.talkgroup);
    if (list.length) out.set(sys, list);
  }
  return out;
}
function visibleTalkgroups(full = allTalkgroups(true)) {
  const q = $("tgFilter").value.trim().toLowerCase();
  if (!q) return full;
  const all = new Map(full);
  for (const [sys, list] of all) {
    // The talkgroup's description is matched too (1.2.0), as in Search's talkgroup filter.
    const f = list.filter((t) => `${t.alphaTag} ${t.recorderTag} ${t.talkgroup} ${t.tag} ${t.group} ${sys} ${tgInfo(sys, t.talkgroup)?.description || ""}`.toLowerCase().includes(q));
    if (f.length) all.set(sys, f);
    else all.delete(sys);
  }
  return all;
}
// The group and tag keys above the systems: one per tag (talkgroup_group_tag) and per group
// (Category) used by a recorded talkgroup, across every system. Same lights as a system.
function tagGroupSets(full) {
  const sets = new Map(); // "tag:Fire" / "group:EMS" → { kind, name, keys[] }
  for (const list of full.values()) {
    for (const t of list) {
      for (const kind of ["tag", "group"]) {
        const name = (t[kind] ?? "").trim();
        if (!name) continue;
        const id = `${kind}:${name}`;
        if (!sets.has(id)) sets.set(id, { kind, name, keys: [] });
        sets.get(id).keys.push(t.key);
      }
    }
  }
  return sets;
}
function talkgroupSet(button) {
  return tagGroupSets(allTalkgroups(true)).get(button.dataset.set);
}
const categoryOptions = {group: $("showGroups"), tag: $("showTags")};
for (const option of Object.values(categoryOptions)) {
  option.checked = pref.get(option.id, true) !== false;
  option.onchange = () => {
    pref.set(option.id, option.checked);
    drawTalkgroups();
  };
}
function drawTagGroupKeys(full) {
  if (!categoryOptions.group.checked && !categoryOptions.tag.checked) return "";
  const sets = tagGroupSets(full);
  if (!sets.size) return "";
  let html = '<div class="tg-sets">';
  for (const [kind, title] of [["group", "Groups"], ["tag", "Tags"]]) {
    if (!categoryOptions[kind].checked) continue;
    const items = [...sets.values()].filter(v => v.kind === kind);
    if (!items.length) continue;
    items.sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    html += `<fieldset><legend>${title}</legend><div class="set-grid">`;
    for (const {name, keys} of items) {
      const on = keys.filter(k => scanner.isEnabled(k) && !scanner.avoided.has(k)).length;
      const light = on === keys.length ? "on" : on === 0 ? "off" : "some";
      html += `<button class="set-btn" data-set="${kind}:${esc(name)}" title="${on} of ${keys.length} on"><i class="sys-led ${light}"></i><b>${esc(name)}</b><span>${on}/${keys.length} on</span></button>`;
    }
    html += "</div></fieldset>";
  }
  return html + "</div>";
}
// A separate selection, keyed by system and talkgroup, survives filtering and folding.
let editingTgs = null;
function drawGroupSelection() {
  const count = editingTgs?.size ?? 0;
  $("tgEdit").hidden = !count;
  $("tgSelected").textContent = count ? `${count} selected` : "Select talkgroups to edit.";
}
function cancelGroupEdit() {
  if (!editingTgs || $("selectPanel").hidden) return false;
  setGroupEdit(false);
  return true;
}
function setGroupEdit(active) {
  editingTgs = active ? new Set() : null;
  $("selectPanel").classList.toggle("group-edit", active);
  $("tgGroupEdit").textContent = active ? "CANCEL" : "GROUP EDIT";
  $("tgHelp").hidden = active;
  $("tgSelected").hidden = !active;
  drawGroupSelection();
  drawTalkgroups();
}
const playUnknown = $("playUnknown");
playUnknown.checked = scanner.playUnknown = pref.get("playUnknown", true) !== false;
playUnknown.onchange = () => {
  pref.set("playUnknown", playUnknown.checked);
  scanner.setPlayUnknown(playUnknown.checked);
};
const playPatched = $("playPatched");
playPatched.checked = scanner.playPatched = pref.get("playPatched", true) !== false;
playPatched.onchange = () => {
  pref.set("playPatched", playPatched.checked);
  scanner.setPlayPatched(playPatched.checked);
  drawTalkgroups();
};
$("tgGroupEdit").onclick = () => setGroupEdit(!editingTgs);
$("tgEdit").onclick = () => {
  if (editingTgs?.size) editTgGroup([...editingTgs], () => setGroupEdit(false));
};
onHold($("tgList"), "button[data-set]", button => {
  const set = talkgroupSet(button);
  if (set?.keys.length) editTgGroup(set.keys, drawTalkgroups, set.name);
}, $("tgList"));
$("tgList").addEventListener("change", ev => {
  if (!editingTgs || !ev.target.matches('input[type="checkbox"]')) return;
  const key = ev.target.closest(".tg-btn").dataset.tg;
  if (ev.target.checked) editingTgs.add(key);
  else editingTgs.delete(key);
  for (const copy of $("tgSystems").querySelectorAll(".tg-btn input")) {
    if (copy.closest(".tg-btn").dataset.tg === key) copy.checked = ev.target.checked;
  }
  drawGroupSelection();
});

// Systems folded away in Select Talkgroups (remembered on this phone).
const collapsed = new Set(pref.get("tgCollapsed", []));
const foldedSections = new Set(pref.get("tgFoldedSections", []));
// Searching reveals matches without changing the normal section layout.
const foldedMatches = new Set();
// Sort only the rendered list. Selection, scan lists and playback are independent.
const tgCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const tgSort = $("tgSort");
const savedSort = pref.get("tgSort", "az");
let tgOrder = ["group", "tag"].includes(savedSort) ? savedSort : "az";
const patchedSection = Symbol("patched");
const unknownSection = Symbol("unknown");
const tgCategory = t => t.patched ? patchedSection : t.heardOnly ? unknownSection :
  tgOrder === "az" ? "" : (t[tgOrder] ?? "").trim();
function compareTalkgroups(a, b) {
  const left = tgCategory(a), right = tgCategory(b);
  if (left !== right) {
    if (left === unknownSection || right === unknownSection) return left === unknownSection ? 1 : -1;
    if (left === patchedSection || right === patchedSection) return left === patchedSection ? 1 : -1;
    if (!left || !right) return left ? -1 : 1;
    return tgCollator.compare(left, right) || left.localeCompare(right);
  }
  return tgCollator.compare(a.alphaTag || `TG ${a.talkgroup}`, b.alphaTag || `TG ${b.talkgroup}`) ||
    a.talkgroup - b.talkgroup;
}
function avoidTime(key) {
  if (!scanner.avoided.has(key)) return "";
  const end = scanner.avoidUntil.get(key);
  if (end == null) return "Until closed";
  return dur(Math.ceil((end - Date.now()) / 1000)).padStart(5, "0");
}
export function avoidStatus(key) {
  const time = avoidTime(key);
  return time ? "AVOIDED " + time : "";
}
function expireAvoids() {
  const expired = scanner.expireAvoids();
  if (!$("selectPanel").hidden) {
    if (expired) drawTalkgroups();
    else if (scanner.avoidUntil.size) {
      for (const label of $("tgSystems").querySelectorAll(".avoid-time")) {
        const time = avoidTime(label.parentElement.dataset.tg);
        if (label.textContent !== time) label.textContent = time;
      }
    }
  }
  const options = $("avoidTime");
  if (options) setText("avoidTime", avoidStatus(options.dataset.key));
  if ($("dtAvoid")) setText("dtAvoid", avoidStatus($("sheetClearAvoid").dataset.key));
}
setInterval(expireAvoids, 1000);
document.addEventListener("visibilitychange", expireAvoids);
function drawTalkgroups() {
  if ($("selectPanel").hidden) return;
  const filtering = !!$("tgFilter").value.trim();
  const full = allTalkgroups(true);
  const systems = savedOrder("tgSystemOrder", full.keys());
  $("systemOrder").hidden = systems.length < 2;
  $("systemOrder").onclick = () => orderSheet("System order", systems, systemLabel, next => {
    pref.set("tgSystemOrder", next);
    drawTalkgroups();
  });
  const all = visibleTalkgroups(new Map(systems.map(sys => [sys, full.get(sys)])));
  for (const button of tgSort.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", button.value === tgOrder);
  }
  $("tgCategories").innerHTML = filtering || editingTgs ? "" : drawTagGroupKeys(all);
  if (!all.size) {
    const message = filtering ? "No matching talkgroups." : "No talkgroups yet. They appear here from the recorder's talkgroup files and as calls are heard.";
    $("tgSystems").innerHTML = `<p class="panel-note">${message}</p>`;
    return;
  }
  let html = "";
  for (const [sys, list] of all) {
    // The light and count always cover the whole system, even when ON/OFF targets matches.
    const system = full.get(sys);
    const on = system.filter((t) => selectedForLive(t, sys) && !scanner.avoided.has(t.key)).length;
    const light = on === system.length ? "on" : on === 0 ? "off" : "some";
    // Collapsed systems show only their bar; while the filter box has text, every match shows.
    const shut = collapsed.has(sys) && !filtering;
    html += `<div class="sys-block${shut ? " shut" : ""}"><div class="sys-head"><button class="chev" data-chev="${esc(sys)}" aria-expanded="${!shut}" aria-label="${shut ? "Show" : "Hide"} ${esc(systemLabel(sys))} talkgroups">▾</button><i class="sys-led ${light}" title="${on} of ${system.length} on"></i><h3>${esc(systemLabel(sys))}<small>${on}/${system.length} on</small></h3>
      ${filtering ? '<span class="sys-results">Search results</span>' : ""}
      <button class="small-key" data-sys-on="${esc(sys)}">ON</button><button class="small-key" data-sys-off="${esc(sys)}">OFF</button></div>`;
    if (shut) {
      html += `</div>`;
      continue;
    }
    function talkgroupButton(t, showTime = false) {
      const enabled = selectedForLive(t, sys);
      const blocked = t.patched && !scanner.playPatched;
      const state = blocked ? "off" : scanner.avoided.has(t.key) ? "avoid" : enabled ? "on" : "off";
      if (t.patched) {
        const name = t.alphaTag || "Patch " + t.talkgroup;
        return `<button class="tg-btn" data-tg="${esc(t.key)}" data-temporary title="${esc(name)}"${editingTgs || blocked ? " disabled" : ""}><i class="dot ${state}"></i><b>${esc(name)}</b><span>${t.talkgroup} · temporary</span></button>`;
      }
      const tint = tgBacklight(t.key);
      const backlight = tint ? ` data-backlight="${tint}" aria-description="Backlight: ${FLAGS[tint]}"` : "";
      const tag = editingTgs ? "label" : "button";
      const check = editingTgs ? `<input type="checkbox"${editingTgs.has(t.key) ? " checked" : ""}>` : "";
      return `<${tag} class="tg-btn" data-tg="${esc(t.key)}"${backlight}><i class="dot ${state}"></i><b>${esc(t.alphaTag || (t.patched ? `Patch ${t.talkgroup}` : `TG ${t.talkgroup}`))}</b>${showTime ? `<span class="avoid-time">${avoidTime(t.key)}</span>` : ""}<span>${scanner.encryption.indicators ? encryptionBadge(t.encryption) : ""}${t.talkgroup}${t.heardOnly ? " · heard" : ""}${state === "avoid" ? (enabled ? " · avoided" : " · off · avoided") : ""}${t.alphaTag !== t.recorderTag ? ` · <i class="renamed" title="${esc(t.recorderTag ? `Recorder's name: ${t.recorderTag}` : "Your name")}">renamed</i>` : ""}${alertTgs[t.key] ? ` · <i class="bell" role="img" title="Alert tone: ${esc(TONES[alertTgs[t.key]] ?? "")}" aria-label="Alert tone: ${esc(TONES[alertTgs[t.key]] ?? "")}">🔔</i>` : ""}${flagOf(tgFlags[t.key]) ? ` · <i class="flagmark" title="${FLAGS[tgFlags[t.key]]} flag">${flagHtml(tgFlags[t.key])}</i>` : ""}</span>${check}</${tag}>`;
    }
    function heading(kind, title, category = "") {
      const key = JSON.stringify([sys, kind, category]);
      const folded = (filtering ? foldedMatches : foldedSections).has(key);
      return `<button type="button" class="tag-head${kind === "group" || kind === "tag" ? "" : " " + kind + "-head"}" data-section="${esc(key)}" aria-expanded="${!folded}">${esc(title)}</button>`;
    }
    const avoided = list.filter(t => scanner.avoided.has(t.key)).sort(compareTalkgroups);
    if (avoided.length) {
      html += `${heading("avoided", "AVOIDED TALKGROUPS")}<div class="tg-grid avoided-grid">${avoided.map(t => talkgroupButton(t, true)).join("")}</div>`;
    }
    let lastCategory = null;
    for (const t of list.sort(compareTalkgroups)) {
      const category = tgCategory(t);
      if (category !== lastCategory) {
        if (lastCategory !== null) html += "</div>";
        if (category === patchedSection) {
          html += heading("patched", "PATCHED TALKGROUPS");
        } else if (category === unknownSection) {
          html += heading("unknown", "UNKNOWN TALKGROUPS");
        } else if (tgOrder !== "az") {
          const title = category || (tgOrder === "group" ? "No Group" : "No Tag");
          html += heading(tgOrder, title, category);
        }
        html += '<div class="tg-grid">';
        lastCategory = category;
      }
      html += talkgroupButton(t);
    }
    html += `</div></div>`;
  }
  $("tgSystems").innerHTML = html;
  drawListName();
}
$("tgList").addEventListener("click", (ev) => {
  // A tap anywhere on a system's bar but its ON and OFF keys works its chevron.
  const head = ev.target.closest(".sys-head");
  const b = head && !ev.target.closest("[data-sys-on], [data-sys-off]") ? head.querySelector(".chev") : ev.target.closest("button");
  if (!b) return;
  if (b.id === "systemOrder") return;
  if (b.dataset.section) {
    const folds = $("tgFilter").value.trim() ? foldedMatches : foldedSections;
    const key = b.dataset.section;
    if (folds.has(key)) folds.delete(key);
    else folds.add(key);
    b.setAttribute("aria-expanded", String(!folds.has(key)));
    if (folds === foldedSections) pref.set("tgFoldedSections", [...folds]);
    return;
  }
  if (tgSort.contains(b)) {
    if (tgOrder === b.value) return;
    tgOrder = b.value;
    pref.set("tgSort", tgOrder);
  } else if (b.dataset.chev) {
    const sys = b.dataset.chev;
    if (collapsed.has(sys)) collapsed.delete(sys);
    else collapsed.add(sys);
    pref.set("tgCollapsed", [...collapsed]); // no beep: folding isn't a scanner key
  } else if (b.dataset.tg) {
    const k = b.dataset.tg;
    // The shortcut never changes the underlying selection or active scan list.
    if (editingTgs) return;
    if (b.closest(".avoided-grid")) scanner.clearAvoid(k);
    else setTalkgroupsEnabled([k], !scanner.isEnabled(k));
    beep(scanner.isEnabled(k));
  } else if (b.dataset.set) {
    // Green: all of the tag's (or group's) talkgroups go off. Yellow or red: all come on, and,
    // and turning the group on clears its avoids.
    const v = talkgroupSet(b);
    if (v) {
      const turnOn = !v.keys.every((k) => scanner.isEnabled(k) && !scanner.avoided.has(k));
      if (turnOn) for (const k of v.keys) if (scanner.avoided.has(k)) scanner.clearAvoid(k);
      setTalkgroupsEnabled(v.keys, turnOn);
      beep(turnOn);
    }
  } else if (b.dataset.sysOn || b.dataset.sysOff) {
    const sys = b.dataset.sysOn || b.dataset.sysOff;
    const list = visibleTalkgroups().get(sys) ?? [];
    setTalkgroupsEnabled(list.map((t) => t.key), !!b.dataset.sysOn);
    beep(!!b.dataset.sysOn);
  }
  drawTalkgroups();
});
$("tgFilter").addEventListener("input", () => {
  foldedMatches.clear();
  drawTalkgroups();
});
$("tgAllOn").onclick = () => {
  setTalkgroupsEnabled([...visibleTalkgroups().values()].flat().map((t) => t.key), true);
  beep();
  drawTalkgroups();
};
$("tgAllOff").onclick = () => {
  setTalkgroupsEnabled([...visibleTalkgroups().values()].flat().map((t) => t.key), false);
  beep(false);
  drawTalkgroups();
};

// ---------- Search (search.js) ----------
initSearch();
initPlaybackControls(expireSleepTimer);

// ---------- orientation (layout.js) ----------
initLayout();
// ---------- background, lock screen, screen on ----------
// The anchor started when listening holds the lock-screen controls (player.js). If Android
// pauses it (screen off, another app's sound), it's started again at once.
function anchorWav() {
  // 30 s at 8 kHz, 24-bit mono: one steady level of 1/32768 (about -90 dB), not a tone. The level
  // isn't the all-zero "silence" some browsers drop their media controls for, and a level that
  // never changes makes no sound. (Before 1.6.8 it swapped sign on every sample: a 4,000 Hz tone a
  // user could hear. Any wave this quiet is only steps between two values, and a phone's speaker
  // can turn those steps into clicks.) It fades in and out over half a second, because Chrome
  // leaves a short gap each time it loops; the fade needs 24 bits. 30 s, because Chrome only shows
  // lock-screen controls for media at least 5 s long.
  const rate = 8000, n = rate * 30, fade = rate / 2;
  const b = new Uint8Array(44 + n * 3);
  const v = new DataView(b.buffer);
  const s = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 3, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 3, true); v.setUint16(32, 3, true); v.setUint16(34, 24, true); s(36, "data"); v.setUint32(40, n * 3, true);
  for (let i = 0; i < n; i++) {
    const edge = Math.min(1, i / fade, (n - 1 - i) / fade);
    v.setUint16(44 + i * 3, Math.round(128 - 128 * Math.cos(Math.PI * edge)), true); // 0 to 256; the top byte stays 0
  }
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}
$("player").addEventListener("pause", () => setTimeout(() => scanner.nudge(), 300));

let wakeLock = null;
let awake = pref.get("awake", false);
async function updateWakeLock() {
  if (!("wakeLock" in navigator) || !isSecureContext) return;
  if (awake && !wakeLock && document.visibilityState === "visible") {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    } catch {
      wakeLock = null;
    }
  } else if (!awake && wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
}
document.addEventListener("visibilitychange", updateWakeLock);

// Lock-screen, headset and car buttons.
let msActions = [];
let hiddenAt = 0; // when the app last left the screen (screen off, another app, Home)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") hiddenAt = Date.now();
});
if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  const h = (fn) => () => (fn(), scheduleDraw());
  // Pause and play (1.2.1) work as the PAUSE key: pause stops the call and new calls keep
  // stacking in the queue; play carries on. Android can send "pause" by itself as the screen goes
  // off or the app goes out of view, which must not turn PAUSE on: a pause within 2 s of leaving
  // the screen is taken as that, and the player just carries on, as every pause did before.
  // A pause from a headset, another app taking the sound, or unplugged earphones does pause.
  // One at a time, so an action a browser doesn't know (Safari) doesn't stop the others.
  // Some lock screens keep sending Pause for both presses of their toggle.
  const msPause = () => {
    if (Date.now() - hiddenAt < 2000) return scanner.nudge();
    scanner.togglePause();
  };
  const msPlay = () => (scanner.paused ? scanner.togglePause() : scanner.nudge());
  msActions = [["play", msPlay], ["pause", msPause], ["stop", () => scanner.nudge()], ["nexttrack", () => scanner.skip()], ["previoustrack", () => scanner.replay()]].map(([a, fn]) => [a, h(fn)]);
  setMsActions(true);
}
// The buttons are taken off while the app is idle (1.2.0): iOS keeps showing its player while a
// page has any, and put back when it plays again.
function setMsActions(on) {
  for (const [a, fn] of msActions) {
    try {
      navigator.mediaSession.setActionHandler(a, on ? fn : null);
    } catch {
      /* an action this browser doesn't know */
    }
  }
}
// iPhone (iOS 17+): play as media, so calls are heard with the ring/silent switch on silent.
// Other browsers don't have navigator.audioSession and skip this.
try {
  if ("audioSession" in navigator) navigator.audioSession.type = "playback";
} catch {
  /* not settable here */
}
let lastMeta = null;
function updateMediaSession() {
  if (!("mediaSession" in navigator) || !player.unlocked || player.asleep) return; // idle: the card stays cleared (1.2.0)
  const r = scanner.display?.record;
  // Artist: the name of the radio talking, as the display shows it, following it through the call;
  // a radio with no name gives the talkgroup's tag. Album: the system.
  const u = r ? currentUnit(r, scanner.position) : null;
  const unitName = u ? unitLabel(r.short_name, u) : "";
  const key = r ? `${r.short_name}:${r.talkgroup}:${r.start_time}:${unitName}` : "";
  syncMsState();
  if (key === lastMeta) return;
  lastMeta = key;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: r ? tgName(r) : "TRP ScannerPro",
    artist: r ? unitName || tgTag(r) || "" : "",
    album: r ? systemLabel(r.short_name) : "TRP ScannerPro",
    artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }],
  });
}
// The lock screen's play/pause button follows the app's PAUSE (1.2.1): paused shows ▶.
// Wait for actual playback, including when a paused call resumes asynchronously.
// Only PAUSE pauses the anchor: with it paused during a call, Chrome drops the lock screen's Pause.
player.addEventListener("playing", syncMsState);

// Hidden tabs may suspend display redraws. Use playback events and the actual
// playing entry so a preload, transcript wait or previous LCD row cannot label a tab.
function syncTabTitle() {
  const record = tabPointer.matches && player.playing && scanner.current?.entry.record;
  const title = record ? tgName(record) + " — " + appTitle : appTitle;
  if (document.title !== title) document.title = title;
}
player.addEventListener("playing", syncTabTitle);
tabPointer.addEventListener?.("change", syncTabTitle);

function syncMsState() {
  if (!scanner.idle) player.syncAnchor(scanner.paused);
  if (!("mediaSession" in navigator) || !player.unlocked || player.asleep) return;
  const want = scanner.paused ? "paused" : "playing";
  if (navigator.mediaSession.playbackState !== want) navigator.mediaSession.playbackState = want;
}
let lastPos = 0;
function updatePosition(t, total) {
  updateMediaSession();
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  if (Math.abs(t - lastPos) < 1 && t !== 0) return;
  lastPos = t;
  try {
    if (scanner.current && total > 0) navigator.mediaSession.setPositionState({ duration: total, position: Math.min(t, total), playbackRate: playbackSpeed() });
  } catch {
    /* duration not known yet */
  }
}

// ---------- menu (settings.js) ----------
initSignals();
$("signalList").addEventListener("change", () => {
  if (cols.history.includes("signal")) historyRevision++;
});
initMenu(player);

// These screens rebuild from saved state on open. Keep the wrappers and
// delegated handlers, and leave temporarily covered panels intact.
for (const [id, containers] of Object.entries({
  selectPanel: ["tgCategories", "tgSystems"],
  unitsPanel: ["unitList", "unitAddSys"],
  signalsPanel: ["signalList"],
  columnsPanel: ["stillCols", "stripCols"],
  historyColsPanel: ["historyCols"]
})) {
  const panel = $(id);
  new MutationObserver(() => {
    if (!panel.hidden || history.state?.lcdOnly) return;
    if (id === "selectPanel") $("systemOrder").onclick = null;
    for (const name of containers) $(name).replaceChildren();
  }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
}
const stopDiagnostics = initPerformance({
  version: VERSION, openSheet, closeSheet, player, current: () => scanner.current,
  playback: () => scanner.paused ? "Paused" : player.playing ? "Playing" : scanner.liveFeed ? "Listening" : "Idle",
  counts: () => ({
    duplicates: scanner.duplicateCount, history: scanner.historyRows.length, queue: scanner.waitingCount,
    results: search?.rows.length ?? 0, bookmarks: bookmarks.size
  })
});
$("startLive").addEventListener("change", () => { if (!$("startLive").checked) startLivePending = false; });
rec.on("connection", up => {
  if (!up || !startLivePending) return;
  startLivePending = false;
  if (!pref.get("startLive", false) || scanner.liveFeed) return;
  scanner.waitingForAudio = true;
  scanner.toggleSearchLive();
  scheduleDraw();
  // An AudioContext can exist while Safari still requires a gesture. Wait
  // for actual Web Audio playback capability before taking a call off Q.
  const ready = () => {
    if (player.ctx?.state !== "running") return;
    player.ctx.removeEventListener("statechange", ready);
    scanner.audioReady();
  };
  scanner.start().then(ready).catch(scheduleDraw);
  player.ctx?.addEventListener("statechange", ready);
  ready();
});
// ---------- toast ----------
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- (no notes on this one) ----------
function showImpact(ev) {
  const lcd = $("lcd");
  const NS = "http://www.w3.org/2000/svg";
  function rng(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  function crack(x, y) {
    const w = lcd.clientWidth, h = lcd.clientHeight;
    const rnd = rng((Math.floor(x * 31 + y * 17 + Date.now()) % 2147483646) + 1);
    const far = Math.hypot(w, h);
    const lines = [];
    const rays = 7 + Math.floor(rnd() * 4);
    const rings = [[], []];
    for (let i = 0; i < rays; i++) {
      const base = (i / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.6;
      let a = base, px = x, py = y, d = 0;
      const pts = [[px, py]], branches = [];
      while (d < far) {
        const step = 8 + rnd() * 22;
        a += (rnd() - 0.5) * 0.5;
        px += Math.cos(a) * step;
        py += Math.sin(a) * step;
        d += step;
        pts.push([px, py]);
        if (pts.length === 2) rings[0].push([px, py]);
        if (pts.length === 4) rings[1].push([px, py]);
        if (px < 0 || px > w || py < 0 || py > h) break;
        if (rnd() < 0.12 && d > 20) {
          let ba = a + (rnd() < 0.5 ? 1 : -1) * (0.4 + rnd() * 0.6), bx = px, by = py;
          const b = [[bx, by]];
          for (let j = 0, n = 2 + Math.floor(rnd() * 4); j < n; j++) {
            ba += (rnd() - 0.5) * 0.5;
            bx += Math.cos(ba) * (6 + rnd() * 14);
            by += Math.sin(ba) * (6 + rnd() * 14);
            b.push([bx, by]);
          }
          branches.push([b, d]);
        }
        if (d > far * (0.35 + rnd() * 0.65) && i % 3 === 2) break;
      }
      const delay = 100 + rnd() * 200;
      const duration = 1300 + rnd() * 270 - delay;
      for (const [branch, at] of branches) {
        const end = delay + duration * (1 - at / d);
        const span = Math.min(end, 240 + rnd() * 180);
        lines.push([branch, 0.8, end - span, span]);
      }
      lines.push([pts, 1.3, delay, duration]);
    }
    for (const r of rings) if (r.length > 2) lines.push([[...r, r[0]], 0.9, 600 + rnd() * 160, 350 + rnd() * 140]);
    const path = (pts) => "M" + pts.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L");
    const blobs = [];
    const R = Math.min(w, h) * (0.45 + rnd() * 0.15);
    blobs.push([x, y, R * 1.25, R * 0.85, rnd() * 180]);
    blobs.push([x + (rnd() - 0.5) * R, y + (rnd() - 0.5) * R * 0.6, R * 0.6, R * 0.4, rnd() * 180]);
    const side = x + (x < w / 2 ? 1 : -1) * w * (0.25 + rnd() * 0.15);
    blobs.push([side, h * (0.2 + rnd() * 0.6), R * 0.45, R * 0.3, rnd() * 180]);
    const cols = [];
    const colors = ["#ff2bd6", "#00e5ff", "#f5f5f5", "#000", "#7a2bff", "#000"];
    for (let i = 0, n = 4 + Math.floor(rnd() * 3); i < n; i++) {
      cols.push([Math.round(x + (rnd() - 0.5) * w * 0.5), 1 + Math.floor(rnd() * 3), colors[Math.floor(rnd() * colors.length)], 0.55 + rnd() * 0.4]);
    }
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "lcd-crack");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `
      <defs>
        <radialGradient id="ink"><stop offset="0" stop-color="#000" stop-opacity=".97"/><stop offset=".55" stop-color="#05060a" stop-opacity=".9"/><stop offset=".8" stop-color="#1a1030" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
        <filter id="rough" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="${Math.floor(rnd() * 999)}" result="noise"/>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="38" result="stain"/>
          <feComposite in="noise" in2="stain" operator="arithmetic" k2=".55" k3=".45"/>
          <feComponentTransfer result="patches"><feFuncA type="linear" slope="5" intercept="1">
            <animate attributeName="intercept" begin="indefinite" dur="1.35s" values="1;0;-3.2;-5" keyTimes="0;.12;.85;1" fill="freeze"/>
          </feFuncA></feComponentTransfer>
          <feComposite in="stain" in2="patches" operator="in"/>
        </filter>
      </defs>
      <g filter="url(#rough)">${blobs.map(([cx, cy, rx, ry, rot]) => `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(0)} ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="url(#ink)"/>`).join("")}</g>
      ${cols.map(([cx, cw, c, o]) => `<rect x="${cx}" y="0" width="${cw}" height="${h}" fill="${c}" opacity="${o.toFixed(2)}"/>`).join("")}
      <circle cx="${x}" cy="${y}" r="${(5 + rnd() * 4).toFixed(1)}" fill="rgba(0,0,0,.75)"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${lines.map(([p, sw]) => `<path d="${path(p)}" stroke="rgba(255,255,255,.35)" stroke-width="${(sw + 0.8).toFixed(1)}" transform="translate(.7 .7)"/>`).join("")}
        ${lines.map(([p, sw]) => `<path d="${path(p)}" stroke="rgba(0,0,0,.92)" stroke-width="${sw}"/>`).join("")}
      </g>`;
    const id = `c${Math.floor(rnd() * 1e9)}`;
    svg.innerHTML = svg.innerHTML.replaceAll('id="ink"', `id="${id}i"`).replaceAll("url(#ink)", `url(#${id}i)`).replaceAll('id="rough"', `id="${id}r"`).replaceAll("url(#rough)", `url(#${id}r)`);
    return { overlay: svg, lines };
  }
  function crunch() {
    navigator.vibrate?.([30, 20, 60]);
    if (!actx || !volGain()) return;
    const n = Math.floor(actx.sampleRate * 0.18);
    const buf = actx.createBuffer(1, n, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * (Math.random() < 0.3 ? 1 : 0.4);
    const src = actx.createBufferSource();
    const f = actx.createBiquadFilter();
    const g = actx.createGain();
    src.buffer = buf;
    f.type = "highpass";
    f.frequency.value = 1800;
    g.gain.value = 0.25 * volGain();
    src.connect(f).connect(g).connect(actx.destination);
    src.start();
  }
  const r = lcd.getBoundingClientRect();
  const sideways = document.body.classList.contains("lcd-sideways");
  const u = sideways ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
  const v = sideways ? (r.right - ev.clientX) / r.width : (ev.clientY - r.top) / r.height;
  const w = lcd.clientWidth, h = lcd.clientHeight;
  const x = Math.max(4, Math.min(w - 4, u * lcd.offsetWidth - lcd.clientLeft));
  const y = Math.max(4, Math.min(h - 4, v * lcd.offsetHeight - lcd.clientTop));
  const { overlay, lines } = crack(x, y);
  lcd.append(overlay);
  crunch();
  return () => {
    const paths = overlay.querySelectorAll("path");
    const count = paths.length / 2;
    for (let i = 0; i < count; i++) {
      const path = paths[i + count];
      const [, , delay, duration] = lines[i];
      for (const stroke of [paths[i], path]) {
        stroke.setAttribute("pathLength", "1");
        stroke.setAttribute("stroke-dasharray", "1 1");
        stroke.animate([
          { strokeDashoffset: "0", opacity: 1 },
          { strokeDashoffset: ".82", opacity: .88, offset: .82 },
          { strokeDashoffset: "1", opacity: 0 }
        ], { delay, duration, fill: "forwards" });
      }
    }
    overlay.querySelector("animate").beginElement();
    overlay.querySelectorAll("ellipse").forEach((spot, i) => {
      spot.animate({ opacity: [1, .85, 0] }, {
        delay: 380 - i * 155 + Math.random() * 80, duration: 1050, fill: "forwards"
      });
    });
    for (const column of overlay.querySelectorAll("rect")) {
      const alpha = Number(column.getAttribute("opacity"));
      column.animate({ opacity: [alpha, .1, alpha * .85, .04, alpha * .5, 0] }, {
        delay: 60 + Math.random() * 720, duration: 280 + Math.random() * 240, fill: "forwards"
      });
    }
    const impact = overlay.querySelector("circle");
    impact.style.transformOrigin = `${x}px ${y}px`;
    const finish = impact.animate({ opacity: [1, 0], transform: ["scale(1)", "scale(.15)"] },
      { delay: 1540, duration: 260, easing: "ease-in", fill: "forwards" });
    finish.onfinish = finish.oncancel = () => overlay.remove();
  };
}

// ---------- 1.1.0: alert tones, scan lists, unit names, settings backup (lists.js) ----------
initLists(openDetails);
// ---------- a history line held: the recording's details (details.js, 1.2.3) ----------
initDetails();
initCodes({ openPanel, panels, orderSheet });
// ---------- Settings backup (BACKUP SETTINGS / RESTORE SETTINGS) (settings.js) ----------
initBackup();
// ---------- opening ----------
// A browser may require a first tap for audio even when live collection starts automatically.
function firstTouch(ev) {
  // Fullscreen first: it must be the first thing a tap asks for.
  if (needsTapForLock && !ev?.target?.closest?.('[data-act="orient"], #fullscreenOptRow, #shareCalls, [data-share]')) applyOrientation(); // Sharing needs the tap for its own dialog.
  if (!player.unlocked) scanner.start();
  actx = player.ctx; // key beeps share the stream's audio context
  if (player.asleep) player.wakeBeeps(); // idle: Web Audio alone, for the key beep
  scanner.nudge();
  updateWakeLock();
}
document.addEventListener("click", firstTouch, true);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") scanner.nudge();
});

// Release the media session whenever idle. Only disconnect the recorder and
// suspend Web Audio when hidden, so visible controls and alerts keep working.
// Disconnecting uses client.js's own reconnecting: _closed stops it, _connect() starts it again.
// A client.js without them (a different recorder version) just stays connected.
const canPark = typeof rec._connect === "function" && "_closed" in rec;
let parked = false;
function park() {
  if (!canPark || parked) return;
  parked = true;
  rec._closed = true;
  rec._ws?.close();
}
function unpark() {
  if (!parked) return;
  parked = false;
  rec._closed = false;
  if (!rec._ws) rec._connect(); // still closing: its onclose reconnects by itself
}
// A reconnect already on its way when the app parked (the link had dropped just before) closes again.
rec.on("connection", (up) => {
  if (up && parked) rec._ws?.close();
  else if (up) {
    scanner.reconnected();
    checkBookmarks();
  }
});
// Back in view (the phone unlocked): connect again at once if the link is gone, and leave a working
// one alone. Android can cut the link while the phone is locked, and the browser may still call it
// open, so an open link is asked for one call. Only one that stays silent is replaced.
// client.js keeps its socket on itself, or on `_conn` from TRP 0.8.2.
const link = rec._conn ?? rec;
const canRelink = typeof link._connect === "function" && "_ws" in link && "_retryMs" in link;
const LINK_WAIT_MS = 5000;
let heardAt = 0; // when the recorder last sent anything
let linkTimer;
rec.on("message", () => (heardAt = Date.now()));
if (canRelink) {
  // A retry already on its way must not open a second link beside a new one.
  const connect = link._connect;
  link._connect = function () {
    if (!this._ws) connect.call(this);
  };
}
function checkLink(wait = LINK_WAIT_MS) {
  clearTimeout(linkTimer);
  if (!canRelink || link._closed || document.visibilityState === "hidden") return;
  const ws = link._ws;
  if (!ws) {
    // Waiting to try again: try now.
    link._retryMs = 500;
    link._connect();
    linkTimer = setTimeout(checkLink, wait, Math.min(20000, wait * 2));
    return;
  }
  const asked = Date.now();
  const open = ws.readyState === WebSocket.OPEN;
  const canAsk = open && rec.connected && rec.capabilities.includes("calls");
  let answered = false;
  if (canAsk) queryCalls({ limit: 1 }).then(() => (answered = true), () => {});
  linkTimer = setTimeout(() => {
    if (link._ws !== ws) return link._ws || checkLink(wait);
    // Messages in the first second may be old ones, delivered late.
    if (answered || heardAt > asked + 1000) return;
    // Opened meanwhile, or the page itself was stopped: that says nothing yet, so ask again.
    if ((!open && ws.readyState === WebSocket.OPEN) || Date.now() - asked > wait + 2000) return checkLink(wait);
    if (open && !canAsk && rec.connected) return; // no way to ask this recorder: leave it alone
    dropLink(ws);
    linkTimer = setTimeout(checkLink, 1000, Math.min(20000, wait * 2));
  }, wait);
}
// Closed the way client.js would see it, without waiting for a dead link to say so.
function dropLink(ws) {
  const closed = ws.onclose;
  ws.onopen = ws.onmessage = ws.onclose = null;
  ws.close();
  link._retryMs = 500;
  closed?.call(ws, {});
  link._connect();
}
function checkIdle() {
  if (!player.unlocked) return;
  const hidden = document.visibilityState === "hidden";
  if (hidden && scanner.idle) park();
  else unpark();
  if (scanner.idle) player.sleep(hidden);
  else if (player.asleep) player.wake();
  // Out of view and not idle (LIVE FEED on, or something playing or waiting): the keep-alive tone,
  // so Chrome on Android doesn't freeze the app between calls (1.2.1). Not on iPhone, which has no
  // such freezing (it pauses web apps out of view whatever they play).
  player.keepAlive(hidden && !scanner.idle && !IS_IOS);
}
setInterval(checkIdle, 1000);
let nightDone = "";
let nightTimers = [];
function nightLook(on) {
  if (!on) return applyRetro();
  document.body.classList.add("retro", "retro-green");
  document.body.classList.remove("retro-amber");
}
function endNight() {
  for (const t of nightTimers) clearTimeout(t);
  nightTimers = [];
  $("lcd").classList.remove("glitch", "glitch-out");
  $("lcdMsg").hidden = true;
  nightLook(false);
  nightMsgUntil = 0;
  draw();
}
function checkNight() {
  const d = new Date();
  if (d.getHours() !== 0 || d.getMinutes() !== 0 || nightDone === ymd(d)) return;
  if (document.visibilityState !== "visible" || backlightOff || egg) return;
  nightDone = ymd(d);
  const GLITCH_MS = 2400, SHOW_MS = 10000, OUT_MS = 1000;
  nightMsgUntil = Date.now() + GLITCH_MS + SHOW_MS + OUT_MS + 100;
  $("lcd").classList.add("glitch");
  draw();
  nightTimers.push(setTimeout(() => nightLook(true), 1260));
  nightTimers.push(setTimeout(() => {
    $("lcd").classList.remove("glitch");
    // typed out a letter at a time, unevenly, with a block cursor after it
    const text = "\u2026IS ANYONE OUT THERE?";
    const box = $("lcdMsg");
    box.innerHTML = `<span class="msg-line" style="width:${text.length + 1}ch"><span class="msg-text"></span><span class="msg-cursor"></span></span>`; // starts where the whole line will sit
    box.hidden = false;
    let at = 400;
    for (let i = 1; i <= text.length; i++) {
      at += (text[i - 1] === " " ? 230 : 120) + Math.random() * 60; // a little uneven, like a person
      if (i === 1) at += 450; // a pause after the dots
      nightTimers.push(setTimeout(() => (box.querySelector(".msg-text").textContent = text.slice(0, i)), at));
    }
  }, GLITCH_MS));
  nightTimers.push(setTimeout(() => $("lcd").classList.add("glitch-out"), GLITCH_MS + SHOW_MS));
  nightTimers.push(setTimeout(endNight, GLITCH_MS + SHOW_MS + OUT_MS));
}
setInterval(checkNight, 1000);
$("lcd").addEventListener("click", () => {
  if (nightTimers.length) endNight();
});
document.addEventListener("visibilitychange", checkIdle);
document.addEventListener("visibilitychange", () => checkLink());
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkBookmarks(); });
setInterval(checkBookmarks, 60000);
player.addEventListener("sleep", () => {
  // iPhone: back to the default audio session, so the phone has nothing of the app's to show.
  try {
    if ("audioSession" in navigator) navigator.audioSession.type = "auto";
  } catch {
    /* not settable here */
  }
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.playbackState = "none";
  navigator.mediaSession.metadata = null;
  setMsActions(false);
  lastMeta = null; // set again when it wakes
});
player.addEventListener("wake", () => {
  try {
    if ("audioSession" in navigator) navigator.audioSession.type = "playback"; // calls play with the silent switch on
  } catch {
    /* not settable here */
  }
  if (!("mediaSession" in navigator)) return;
  setMsActions(true);
  lastMeta = null;
  updateMediaSession();
});

// History: slide to scroll; double-tap a line to play it.
let lastTap = { entry: null, t: 0 };
$("history").addEventListener("click", (ev) => {
  const tr = ev.target.closest("tr[data-i]");
  if (!tr) return;
  const i = Number(tr.dataset.i);
  const now = Date.now();
  const entry = scanner.historyRows[i];
  if (entry && lastTap.entry === entry && now - lastTap.t < 450) {
    // LIVE FEED on: then on through the newer lines, the queue and live. Off: that one call only.
    if (noAudio(entry)) toast("No audio available for this call");
    else if (scanner.playHistory(i, { run: scanner.liveFeed })) beep();
    lastTap = { entry: null, t: 0 };
  } else lastTap = { entry, t: now };
});

// Back button / back swipe closes the panel that's open, instead of leaving the app.
// ---------- Edit Keys (settings.js) ----------
initButtonLayout();
$("app").classList.remove("starting");
// ---------- installable app (only on https://; plain http works as a home-screen shortcut) ----------
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// For the files split out of app.js, which can't assign to its variables.
function setAlertsOn(v) {
  alertsOn = v;
  pref.set("alertsOn", v);
  $("alertsOpt").checked = !v;
}

// For the files split out of app.js, which can't assign to its variables.
function discardPendingSaves() {
  stopDiagnostics();
  scanner.silenceDirty = unitDirDirty = statsDirty = false;
}
function setBeeps(v) {
  beeps = v;
  pref.set("beeps", v);
  $("beepsOpt").checked = !v;
}
function setAwake(v) {
  return (awake = v);
}

// For the files split out of app.js (search.js and the others), which use these.
export {
  $, cancelGroupEdit, alertsOn, alertTgs, allTalkgroups, applyKeyStyle, awake, backlightOff, backlightTimeout, beep,
  beeps, blotterUrl, blotterUrlOf, centerRow, closeEgg, currentUnit, DEFAULT_KEY_STYLE, DESKTOP_MQ,
  dockSearch, draw, drawBlotterField, refreshKeyShortcuts, drawHistory, drawTalkgroups, dur, egg, flagHtml, flagOf,
  FLAGS, hm, hms, isPatched, KEY_STYLES, keysLocked, keyStyleOf, learnPatches, learnUnits, mmdd,
  myTgName, myUnit, openPanel, playTone, pref, rangeFill, rec, recordingInfo, saveUnitDir, scanner, scheduleDraw,
  SCROLL_FAST_MS, SCROLL_NEXT_MS, setAlertsOn, setAwake, setBacklightOff, setBeeps, setNight,
  tgBacklight, setTgBacklight, setTgAlert, setTgFlag, setTgName, setUnit, discardPendingSaves, setVol, speed,
  startOf, supergroupsOf, systemConfig, systemLabel, systemShortNames, SYSTYPE, tapGlow, tgDesc, tgFlag, tgFlags,
  tgGroup, tgInfo, tgName, tgTag, toast, TONES, unitDir, unitDirDirty, unitFlag, unitKey,
  unitLabel, units, updateWakeLock, VERSION, vol, ymd
};

// A tab opened by the user often cannot close itself. Unload the entire app in
// that case so timers, audio and the recorder connection all stop.
function expireSleepTimer() {
  scanner.stopListening();
  player.sleep();
  // Sleep expiry ends this session permanently, unlike background parking.
  if (typeof rec.close === "function") rec.close();
  else park();
  awake = false; // only this session, preserve the saved screen preference
  updateWakeLock();
  window.close();
  if (!window.closed) location.replace("sleep.html");
}
