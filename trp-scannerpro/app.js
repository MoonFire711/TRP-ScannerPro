// TRP ScannerPro: the screen, keys and panels. The playback rules are in engine.js.
import { TrunkClient, escapeHtml as esc } from "/api/client.js";
import { Scanner, tgKey, entryKey } from "./engine.js?v=1.2.2";
import { StreamPlayer } from "./player.js?v=1.2.2";

const VERSION = "1.2.2";
// Key style preference: a backlight color (orange is the default) or "unlit" (shown as "Backlight
// off": the same keys with no color).
// Desktop layout (a window 1000px or wider, driven by a mouse): the scanner on the left, the history
// and Search in a wide panel on the right, 1200px at most and centered. Phones, tablets and the
// installed Android app never match (no fine pointer that hovers), so they keep their layout.
const DESKTOP_MQ = matchMedia("(min-width: 1000px) and (hover: hover) and (pointer: fine)");
DESKTOP_MQ.addEventListener?.("change", () => remeasure());
const KEY_STYLES = ["orange", "green", "blue", "cyan", "red", "purple", "yellow", "unlit"];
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
function applyKeyStyle(v) {
  v = keyStyleOf(v);
  for (const c of KEY_STYLES) document.body.classList.toggle(`keys-${c}`, v === c);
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
const pref = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`ts.${k}`);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`ts.${k}`, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  },
};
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
// Display look: "" (as set by Night mode), "green" or "amber". Kept in this browser.
const RETRO = ["", "green", "amber"];
let retro = RETRO.includes(pref.get("retroLcd", "")) ? pref.get("retroLcd", "") : "";
function applyRetro() {
  document.body.classList.toggle("retro", !!retro);
  for (const c of RETRO.slice(1)) document.body.classList.toggle(`retro-${c}`, retro === c);
}
applyRetro();
function nextRetro() {
  retro = RETRO[(RETRO.indexOf(retro) + 1) % RETRO.length];
  if (retro) pref.set("retroLcd", retro);
  else {
    try { localStorage.removeItem("ts.retroLcd"); } catch { /* private mode */ }
  }
  applyRetro();
}
// Settings > Screen backlight off: the display doesn't light up while calls play.
let backlightOff = pref.get("backlightOff", false);
// body.backlight-off: the playing line in the history and Search takes the unlit display's color too.
document.body.classList.toggle("backlight-off", backlightOff);
function setBacklightOff(on) {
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
// Unit names set on this phone, and unit alerts: "system:unit ID" → { name?, alert? }. A name set
// here wins over the recording's own tag and the recorder's unit list.
let units = objPref("unitNames");
// Flags (1.2.2): a small flag on a pole before a talkgroup's or a radio's name, set in the same box
// as its alert tone. Colored in the history, the Search lines and the boxes; on the display it's
// drawn in the display's own ink, like the rest of its text. The colors match the key styles' but
// aren't tied to them. Talkgroup flags: tgKey → color (ts.tgFlags); a radio's is kept with its name.
const FLAGS = { orange: "Orange", green: "Green", blue: "Blue", cyan: "Cyan", red: "Red", purple: "Purple", yellow: "Yellow", white: "White" };
let tgFlags = objPref("tgFlags");
const flagOf = (v) => (Object.hasOwn(FLAGS, v) ? v : "");
const tgFlag = (sys, tg) => flagOf(tgFlags[tgKey(sys ?? "", tg)]);
const unitFlag = (sys, uid) => flagOf(myUnit(sys, uid)?.flag);
// A colored flag for a list cell or a box (no text, so a cell's text and its search are unchanged).
const flagHtml = (c) => (flagOf(c) ? `<i class="tflag f-${c}" role="img" aria-label="${FLAGS[c]} flag"></i>` : "");
function setTgFlag(k, c) {
  if (flagOf(c)) tgFlags[k] = c;
  else delete tgFlags[k];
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
  if (!name && !alert && !flag) delete units[k];
  else units[k] = { ...(name ? { name } : {}), ...(alert ? { alert } : {}), ...(flag ? { flag } : {}) };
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
  pref.set("tgNames", tgNames);
  scheduleDraw();
}
function setTgAlert(k, tone) {
  if (TONES[tone]) alertTgs[k] = tone;
  else delete alertTgs[k];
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
  src.start();
}

// ---------- recorder link ----------
const rec = new TrunkClient({ historyLimit: 500 });
const player = new StreamPlayer($("player"), anchorWav());
const scanner = new Scanner({
  player,
  urlFor: (e) => rec.callUrl(e, "wav"),
  onChange: () => {
    scheduleDraw();
    syncMsState(); // the lock screen's play/pause (1.2.1), drawn or not
    // In the background, drawing waits; letting go when the last call ends (1.2.0) doesn't.
    if (document.visibilityState === "hidden") checkIdle();
  },
  onError: (m) => toast(m),
  fetchSince: callsSince,
  leadFor: (e) => {
    const t = alertToneFor(e);
    return t ? toneBuffer(t) : null;
  },
});

let primed = false;
rec.on("history", (m) => {
  if (!primed) {
    scanner.prime(m.entries);
    primed = true;
  } else scanner.catchUp(m.entries);
  for (const e of m.entries) learnTalkgroup(e);
  learnUnits(m.entries);
  learnPatches(m.entries);
  if (!$("searchPanel").hidden) fillSites(); // their sites (1.2.1)
});
rec.on("concluded", (m) => {
  learnTalkgroup(m.entry);
  learnUnits([m.entry]);
  learnPatches([m.entry]);
  scanner.offer(m.entry);
});
rec.on("change", () => scheduleDraw());

// Talkgroups seen in recordings that the talkgroup file doesn't list (kept on this phone).
const heard = pref.get("heard", {});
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
function learnTalkgroup(e, onlyPatched = false) {
  const r = e.record;
  const k = entryKey(e);
  if (!r.short_name) return;
  const patched = isPatched(r);
  if (heard[k]) {
    if (patched && !heard[k].patched) {
      heard[k].patched = true;
      pref.set("heard", heard);
    }
    return;
  }
  if (onlyPatched && !patched) return;
  if (rec.talkgroups(r.short_name).has(r.talkgroup)) return;
  heard[k] = { system: r.short_name, talkgroup: r.talkgroup, alphaTag: r.talkgroup_tag || "", tag: r.talkgroup_group_tag || "", group: r.talkgroup_group || "", ...(patched ? { patched: true } : {}) };
  const keys = Object.keys(heard);
  if (keys.length > 3000) delete heard[keys[0]];
  pref.set("heard", heard);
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
const patchDir = objPref("patchDir");
const isPatched = (r) => (r?.patched_talkgroups?.length ?? 0) >= 2;
function learnPatches(entries, fromStore = false) {
  let changed = false;
  for (const e of entries) {
    const r = e.record;
    if (!isPatched(r) || !r.short_name) continue;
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
function tgName(r) {
  return myTgName(tgKey(r.short_name, r.talkgroup)) || r.talkgroup_tag || tgInfo(r.short_name, r.talkgroup)?.alphaTag || patchName(r) || `TG ${r.talkgroup}`;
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
function backlightOn() {
  const playing = !!scanner.current;
  if (backlightTimeout === "always") {
    wasPlaying = playing;
    return true;
  }
  const ms = Number(backlightTimeout) * 1000;
  if (wasPlaying && !playing && !scanner.queue.length && ms > 0) {
    afterglowUntil = Date.now() + ms;
    clearTimeout(afterglowTimer);
    afterglowTimer = setTimeout(() => {
      afterglowUntil = 0;
      draw();
    }, ms + 20);
  }
  if (playing) afterglowUntil = tapGlowUntil = 0;
  wasPlaying = playing;
  return playing || Date.now() < afterglowUntil || Date.now() < tapGlowUntil || Date.now() < nightMsgUntil;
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
// A double tap on the display while no call plays lights it for 5 s, to read it more easily (1.1.0).
// Not with Settings > Screen backlight off. A call starting meanwhile takes over: lit while it plays,
// then the usual 3 s afterglow. A hold (unit names) doesn't light it; Keys Locked doesn't stop it,
// since the display isn't a key.
const TAP_GLOW_MS = 5000;
let nightMsgUntil = 0; // see checkNight
let tapGlowUntil = 0;
let tapGlowTimer = null;
let lastLcdTap = 0;
function tapGlow(ev) {
  const now = performance.now();
  const second = now - lastLcdTap < 400;
  lastLcdTap = second ? 0 : now;
  if (!second || ev?.lcdRepaired) return;
  if (backlightOff || scanner.current || egg) return;
  tapGlowUntil = Date.now() + TAP_GLOW_MS;
  clearTimeout(tapGlowTimer);
  tapGlowTimer = setTimeout(() => {
    tapGlowUntil = 0;
    draw();
  }, TAP_GLOW_MS + 20);
  draw();
}
function draw() {
  const e = scanner.display;
  const r = e?.record;
  countStats();
  const lcd = $("lcd");
  // Settings > Screen backlight off: the display stays unlit while calls play (day and Night mode).
  const lightUp = backlightOn();
  lcd.classList.toggle("lit", lightUp && !backlightOff);
  lcd.classList.toggle("paused", !!scanner.current && scanner.paused);

  $("linkLed").classList.toggle("up", rec.connected);
  const askHide = !(scanner.blocked && (scanner.liveFeed || scanner.current));
  if ($("soundAsk").hidden !== askHide) {
    $("soundAsk").hidden = askHide;
    if (document.body.classList.contains("desktop")) layout(); // its row changes the size that fits
  }
  setText("link", !rec.connected ? "NO LINK" : rec.phase.phase !== "running" ? "REC IDLE" : "");
  // "+": the queue was full and more calls are waiting to be pulled in as it empties.
  const q = `Q:${scanner.queue.length}${scanner.overflowFrom != null ? "+" : ""}`;
  setText("queue", q);
  setText("searchQueue", q);
  // Q: blinks while queued calls are playing down; steady when it's empty or nothing plays from it.
  const draining = !!scanner.current?.queued && !scanner.paused && scanner.queue.length > 0;
  $("queue").classList.toggle("draining", draining);
  $("searchQueue").classList.toggle("draining", draining);
  // Search's LIVE FEED label (1.2.0), left of Q: green "Live Feed On", red "Live Feed Off".
  setText("searchLive", scanner.liveFeed ? "Live Feed On" : "Live Feed Off");
  $("searchLive").classList.toggle("on", scanner.liveFeed);

  if (r) {
    setText("system", systemLabel(r.short_name));
    $("system").classList.remove("app-name");
    setText("systype", SYSTYPE[r.system_type] ?? "");
    setText("tag", tgTag(r) || " ");
    setText("tgname", tgName(r));
    $("tgflag").hidden = !tgFlag(r.short_name, r.talkgroup);
    drawDesc(tgDesc(r));
    setText("tgid", String(r.talkgroup));
    setText("freq", r.freq ? `${hz.format(r.freq)} Hz` : "—");
    const d = startOf(r);
    const today = ymd(d) === ymd(new Date());
    setText("when", `REC ${today ? "" : ymd(d) + " "}${hms(d)}${r.site ? " · " + r.site : ""}`);
  } else {
    setText("system", `TRP ScannerPro v${VERSION}`);
    $("system").classList.add("app-name"); // the app's name keeps its own capitals
    setText("systype", "");
    setText("tag", "TAG");
    setText("tgname", "TALKGROUP");
    $("tgflag").hidden = true;
    drawDesc("");
    setText("tgid", "0");
    setText("freq", "0 Hz");
    setText("when", "");
  }
  drawTick();
  drawFlags();
  drawHistory();
  drawKeys();
}

// Things that move while a call plays: clock, talk time, unit.
function drawTick() {
  setText("clock", hms(new Date()));
  const r = scanner.display?.record;
  if (!r) {
    setText("talk", "0:00");
    setText("uid", "0");
    setText("unitname", "");
    $("unitflag").hidden = true;
    fitFreqLabel();
    return;
  }
  const t = scanner.position;
  const total = r.call_length ?? 0;
  setText("talk", `${dur(t)} / ${dur(total)}`);
  const u = currentUnit(r, t);
  setText("uid", u ? String(u.src) : "0");
  setText("unitname", u ? unitLabel(r.short_name, u) : "");
  $("unitflag").hidden = !(u && unitFlag(r.short_name, u.src));
  updatePosition(t, total);
  fitFreqLabel();
}
// The frequency's label (1.2.1): FREQ, or F when FREQ would leave the frequency or the talk time
// cut off (a narrow phone, a small one held sideways, a long call). Measured again only when the
// frequency, the talk time or the line's width changes.
let freqFitKey = "";
function fitFreqLabel() {
  const row = $("freqLabel").closest(".lcd-row");
  const key = `${$("freq").textContent}|${$("talk").textContent}|${row.clientWidth}`;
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
  if (scanner.current?.alert) f.push(["ALERT", "alert"]);
  if (r?.emergency) f.push(["EMERGENCY", "alert"]);
  if (r?.encrypted) f.push(["ENC"]);
  if (r?.patched_talkgroups?.length) f.push(["PATCH"]);
  if (stats.calls >= 1000 && stats.calls < 1100) f.push(["1000 CALLS"]);
  const html = f.map(([t, c]) => `<span class="flag ${c ?? ""}">${esc(t)}</span>`).join("");
  if ($("flags").innerHTML !== html) $("flags").innerHTML = html;
}

function drawHistory() {
  const now = scanner.current?.entry.path;
  // The fields picked under Settings > HISTORY COLUMNS (at first: time, system, TG, name, length).
  const ids = cols.history;
  const rows = scanner.played.slice(0, 100).map((e, i) => {
    const r = e.record;
    const d = startOf(r);
    return `<tr data-i="${i}" class="${e.path === now ? "now" : ""}">${ids.map((id) => `<td class="c-${id}">${cellHtml(COL[id], r, d)}</td>`).join("")}</tr>`;
  });
  while (rows.length < 3) rows.push(`<tr class="empty">${ids.map((id, k) => `<td class="c-${id}">${k ? "" : "-"}</td>`).join("")}</tr>`);
  const html = rows.join("");
  if ($("history").innerHTML !== html) $("history").innerHTML = html;
  const head = `<tr>${ids.map((id) => `<th class="c-${id}">${esc(COL[id].head)}</th>`).join("")}</tr>`;
  if ($("historyHead").innerHTML !== head) $("historyHead").innerHTML = head;
  followHistory();
}
// While calls from the history replay, each one that starts is scrolled to the middle of the
// list (newest at the top, so near the top the list can't scroll further and the line moves up
// instead). Only when a call starts: scrolling by hand in between is left alone. The first call
// after a run (the newest, at the top) brings the list back to the top.
let followed = { path: null, from: null, run: false };
function followHistory() {
  const cur = scanner.current;
  if (!cur || (cur.entry.path === followed.path && cur.from === followed.from)) return;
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
function led(act, on) {
  const el = document.querySelector(`[data-act="${act}"] .led`);
  if (el) el.className = `led ${on === "some" ? "some" : on ? "on" : "off"}`;
}
function drawKeys() {
  // LIVE FEED goes amber while PAUSE holds playback and new calls stack in the queue, while
  // calls from the history replay, and while search results play on with Search closed; green again once live or queued calls play.
  const waiting = scanner.paused || scanner.current?.from === "replay" || (scanner.current?.from === "search" && $("searchPanel").hidden);
  led("live", scanner.liveFeed && waiting ? "some" : scanner.liveFeed);
  led("holdSys", !!scanner.holdSys);
  led("holdTg", !!scanner.holdTg);
  led("pause", scanner.paused);
  const t = scanner.target;
  led("avoid", !!t && scanner.avoided.has(entryKey(t)));
  // SELECT TG: red while every talkgroup is on, yellow while some are turned off.
  led("select", talkgroupsOff() ? "some" : false);
  setText("orientLabel", { auto: "AUTO", portrait: "PORTRAIT", landscape: "LANDSCAPE" }[orient]);
}

setInterval(() => {
  drawTick();
  if (!$("searchPanel").hidden) markSearchPlaying();
}, 250);

// ---------- lifetime stats ----------
// Kept in this browser (ts.stats): calls heard (live, queued or search; history replays aren't
// counted again), time spent listening, emergencies, the longest call, and calls per talkgroup
// and per system. Shown by the Search easter egg.
const stats = Object.assign({ since: Date.now(), calls: 0, secs: 0, emerg: 0, longest: 0, tg: {}, sys: {} }, pref.get("stats", {}));
let statsCounted = null;
let statsDirty = false;
function countStats() {
  const c = scanner.current;
  if (!c || c.entry.path === statsCounted) return;
  statsCounted = c.entry.path;
  if (c.from === "replay") return;
  const r = c.entry.record;
  stats.calls++;
  if (r.emergency) stats.emerg++;
  stats.longest = Math.max(stats.longest, r.call_length ?? 0);
  const k = tgKey(r.short_name, r.talkgroup);
  const t = (stats.tg[k] ??= { n: 0, name: "" });
  t.n++;
  t.name = tgName(r);
  stats.sys[r.short_name] = (stats.sys[r.short_name] ?? 0) + 1;
  statsDirty = true;
}
function saveStats() {
  if (!statsDirty) return;
  statsDirty = false;
  pref.set("stats", stats);
}
setInterval(() => {
  if (scanner.current && !scanner.paused && player.playing) {
    stats.secs++;
    statsDirty = true;
  }
}, 1000);
setInterval(saveStats, 10000);
addEventListener("pagehide", saveStats);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && saveStats());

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
// Settings > Disable Volume Buttons: VOL − / VOL + grayed out and doing nothing; the slider still works.
let volKeysOff = pref.get("volKeysOff", false);
// The display's description line (1.2.0), under the talkgroup name: always there (empty when a
// talkgroup has none), so the display never changes height. Text too long for it scrolls slowly
// right to left, round and round, after a short stop at the start; it never wraps.
const DESC_PX_PER_S = 30;
let descShown = null;
let descWidth = 0;
let descAnim = null;
function drawDesc(text, force = false) {
  const box = $("tgdesc");
  const w = box.clientWidth;
  if (!force && text === descShown && w === descWidth) return;
  descShown = text;
  descWidth = w;
  descAnim?.cancel();
  descAnim = null;
  box.textContent = "";
  if (!text) return;
  const run = document.createElement("span");
  run.className = "desc-run";
  const a = document.createElement("span");
  a.textContent = text;
  run.append(a);
  box.append(run);
  if (!w || a.offsetWidth <= w) return; // fits: still
  a.className = "desc-gap"; // a gap before the text comes round again
  run.append(a.cloneNode(true)); // the second copy follows the first, so the loop has no jump
  const dist = a.offsetWidth;
  const scrollMs = (dist / DESC_PX_PER_S) * 1000;
  const holdMs = 2000; // read the start first
  const total = holdMs + scrollMs;
  descAnim = run.animate(
    [{ transform: "translateX(0)" }, { transform: "translateX(0)", offset: holdMs / total }, { transform: `translateX(-${dist}px)` }],
    { duration: total, iterations: Infinity, easing: "linear" },
  );
}
// The line's width changes (rotating, a window resized): measured again.
if ("ResizeObserver" in window) new ResizeObserver(() => drawDesc(descShown ?? "")).observe($("descRow"));
if ("ResizeObserver" in window) new ResizeObserver(() => fitFreqLabel()).observe($("freqLabel").closest(".lcd-row")); // FREQ or F (1.2.1)
document.body.classList.toggle("vol-keys-off", volKeysOff);
const isVolKey = (k) => k?.dataset.act === "volDown" || k?.dataset.act === "volUp";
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
// 0.5x to 2.0x in 0.25 steps, kept in this browser. Not 1.0x: "SPD 1.5x" at the top center of the display.
// The player keeps voices at their normal pitch (player.js).
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const fmtSpeed = (s) => `${s % 0.5 === 0 ? s.toFixed(1) : s.toFixed(2)}x`;
let speed = SPEEDS.includes(pref.get("speed", 1)) ? pref.get("speed", 1) : 1;
function setSpeed(s) {
  s = SPEEDS.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a), 1);
  speed = s;
  pref.set("speed", s);
  $("speedSlider").value = s;
  rangeFill($("speedSlider"));
  $("speedVal").textContent = s === 1 ? "1.0x normal" : fmtSpeed(s);
  // A call playing now carries on at the new speed. Wait a moment while the slider is moving,
  // so a drag doesn't restart the call at every step.
  clearTimeout(setSpeed.t);
  setSpeed.t = setTimeout(() => (player.rate = speed), 350);
  drawSpeed();
}
function drawSpeed() {
  setText("spd", speed === 1 ? "" : `SPD ${fmtSpeed(speed)}`);
}
player.rate = speed;
drawSpeed();
$("speedVal").textContent = speed === 1 ? "1.0x normal" : fmtSpeed(speed);
$("speedSlider").value = speed;
  rangeFill($("speedSlider"));
{
  const sl = $("speedSlider");
  sl.addEventListener("input", (e) => setSpeed(Number(e.target.value)));
}

// ---------- blotter (Settings > BLOTTER URL; LIVE FEED held opens it) ----------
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
let blotterPending = false; // LIVE FEED was held: open the blotter when it's let go
function drawBlotter() {
  $("blotterHint").hidden = !blotterUrl;
}
drawBlotter();
function openBlotter() {
  const url = blotterUrlOf(pref.get("blotterUrl", "")); // checked again as it opens
  if (!url) return;
  if (IS_IOS) {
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
  $("blotterNote").textContent = bad ? "That isn't a web address. Use one that starts with https:// or http://." : BLOTTER_NOTE;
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
    toast(url ? "Blotter set: hold LIVE FEED to open it" : "Blotter turned off");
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
const actions = {
  live: () => scanner.toggleLiveFeed(),
  holdSys: () => scanner.holdSystem(),
  holdTg: () => scanner.holdTalkgroup(),
  replay: () => scanner.replay(),
  skip: () => scanner.skip(),
  avoid: () => scanner.avoid(),
  pause: () => scanner.togglePause(),
  select: () => openPanel("selectPanel"),
  search: () => openPanel("searchPanel"),
  orient: () => cycleOrientation(),
  volDown: () => (setVol(vol - 1), true),
  volUp: () => (setVol(vol + 1), true),
};
// Long presses (0.6 s): AVOID clears every avoid, SELECT TG turns every talkgroup back on,
// HOLD SYS turns Screen backlight off on or off, HOLD TG turns Night mode on or off, REPLAY LAST goes 10 recordings back, SKIP NEXT 5 forward (history replay or search results; else one),
// ROTATE moves to the next key style. The tap that ends a long press does nothing else.
// Chrome: a 0.6 s timer. Firefox on Android cancels the pointer at its own long-press point
// (about 0.5 s) and fires "contextmenu" instead, so that counts as the long press too.
const holdActions = {
  // PAUSE held: Lock Keys on or off. While locked, the 12 keys still move when pressed but do
  // nothing and give the low error beep; only holding PAUSE again unlocks. Kept after a restart.
  pause() {
    setKeysLocked(!keysLocked);
    toast(keysLocked ? "Keys locked: hold PAUSE to unlock" : "Keys unlocked");
    return true;
  },
  // LIVE FEED held (only with a BLOTTER URL set): the blotter opens when the key is let go, since
  // browsers open a new tab only right after a touch or click. A tap still turns the live feed on/off.
  live() {
    if (!blotterUrl) return false;
    blotterPending = true;
    return true;
  },
  avoid() {
    const n = scanner.clearAllAvoids();
    toast(n ? `All avoids cleared (${n})` : "Nothing was avoided");
    return true;
  },
  select() {
    const n = talkgroupsOff();
    const list = loadedList(); // every talkgroup on also leaves a loaded scan list
    scanner.enableAll();
    if (list) {
      scanListName = null;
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
  // HOLD SYS held: Screen backlight off, on or off (the same as the Settings checkbox). A tap still
  // holds the system.
  holdSys() {
    setBacklightOff(!backlightOff);
    toast(backlightOff ? "Screen backlight off" : "Screen backlight on");
    return true;
  },
  // HOLD TG held: Night mode on or off (a tap still holds the talkgroup).
  holdTg() {
    const on = !pref.get("night", false);
    setNight(on);
    toast(on ? "Night mode on" : "Night mode off");
    return true;
  },
  // SKIP NEXT held: 5 recordings forward in the history replay or the search results, or to the
  // newest call / last result when fewer than 5 are left. With live or queued calls it's a plain
  // SKIP NEXT, as a long press was before 0.7.6.
  skip() {
    const r = scanner.skipAhead(5);
    if (r === "none") return scanner.skip();
    if (r === "end") toast(scanner.current?.from === "search" ? "Already at the last result" : "Already at the newest call");
    return r !== "end";
  },
  // ROTATE held: the next key style, saved as if picked in ⚙ Menu.
  orient() {
    const cur = pref.get("keyStyle", DEFAULT_KEY_STYLE);
    const v = KEY_STYLES[(KEY_STYLES.indexOf(keyStyleOf(cur)) + 1) % KEY_STYLES.length];
    pref.set("keyStyle", v);
    applyKeyStyle(v);
    $("keyStyleOpt").value = v;
    toast(`Keys: ${$("keyStyleOpt").selectedOptions[0]?.textContent ?? v}`);
    return true;
  },
};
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
  const ok = holdActions[holdKey.dataset.act]() !== false;
  beep(ok);
  if (ok) setTimeout(() => beep(true), 90);
  navigator.vibrate?.(40);
  scheduleDraw();
}
let holdStartedAt = 0;
function holdStart(ev) {
  const k = ev.currentTarget;
  if (k.dataset.act === "live" && !blotterUrl) return; // no blotter: LIVE FEED has no hold
  if (lockedOut(k)) return; // Lock Keys: no long presses but PAUSE's
  if (k === holdKey && performance.now() - holdStartedAt < 300) return; // pointerdown and touchstart for the same press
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
  if (blotterPending && ev?.currentTarget?.dataset.act === "live" && !layoutEditing) {
    blotterPending = false; // pointerup and touchend for the same release: open once
    openBlotter();
  }
}
for (const act of Object.keys(holdActions)) {
  const k = document.querySelector(`[data-act="${act}"]`);
  k.addEventListener("pointerdown", holdStart);
  k.addEventListener("touchstart", holdStart, { passive: true });
  k.addEventListener("pointerup", holdEnd);
  k.addEventListener("pointercancel", () => clearTimeout(holdTimer) /* Firefox: contextmenu follows */);
  k.addEventListener("touchend", holdEnd);
  k.addEventListener("contextmenu", (ev) => {
    if (act === "live" && !blotterUrl) return; // no blotter: as before 1.0.0
    ev.preventDefault(); // no long-press menu
    if (pairHeld && (act === "holdTg" || act === "orient")) return; // held together (below)
    if (lockedOut(k)) return; // Lock Keys
    holdKey = k;
    longPress();
  });
}

// HOLD TG and ROTATE held together: the display's look (off, green, amber). Neither key's own hold
// or tap happens then; each held alone is unchanged. Touch is followed by touch events (Firefox
// cancels the pointer at its long-press point), a mouse or pen by pointer events.
let pairHeld = false;
{
  const pair = ["holdTg", "orient"];
  const down = new Set();
  let timer = null;
  let swallow = new Set(); // their releases after the pair fired aren't taps
  const press = (act) => {
    down.add(act);
    if (!pair.every((a) => down.has(a))) return;
    pairHeld = true;
    clearTimeout(holdTimer); // neither key's own hold
    holdKey = null;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!pair.every((a) => down.has(a)) || keysLocked || layoutEditing) return;
      swallow = new Set(pair);
      swallowKey = null;
      nextRetro();
      beep(true);
      setTimeout(() => beep(true), 90);
      navigator.vibrate?.(40);
      scheduleDraw();
    }, 600);
  };
  const release = (act) => {
    down.delete(act);
    pairHeld = false;
    clearTimeout(timer);
  };
  for (const act of pair) {
    const k = document.querySelector(`[data-act="${act}"]`);
    k.addEventListener("touchstart", () => press(act), { passive: true });
    for (const e of ["touchend", "touchcancel"]) k.addEventListener(e, () => release(act));
    k.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && press(act));
    for (const e of ["pointerup", "pointercancel"]) k.addEventListener(e, (ev) => ev.pointerType !== "touch" && release(act));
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
  if (volKeysOff) return; // Settings > Disable Volume Buttons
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
for (const act of ["volDown", "volUp"]) {
  const k = document.querySelector(`[data-act="${act}"]`);
  // Touch ends with touchend: Firefox on Android cancels the pointer at its long-press point.
  k.addEventListener("pointerdown", volHoldStart);
  k.addEventListener("touchstart", volHoldStart, { passive: true });
  k.addEventListener("pointerup", volHoldEnd);
  for (const e of ["pointercancel", "pointerleave"]) k.addEventListener(e, (ev) => ev.pointerType === "mouse" && volHoldEnd());
  for (const e of ["touchend", "touchcancel"]) k.addEventListener(e, volHoldEnd);
  k.addEventListener("contextmenu", (ev) => ev.preventDefault()); // no long-press menu
}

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
    if (volKeysOff && isVolKey(k) && !document.body.classList.contains("layout-edit")) return; // turned off: no press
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
  if (volKeysOff && isVolKey(k)) {
    toast("Volume buttons are off (Settings)");
    return;
  }
  if (swallowKey) {
    const was = swallowKey;
    swallowKey = null;
    if (k === was) return; // the release after a long press is not a tap
  }
  // Lock Keys: the key moved, but does nothing; a low error beep instead (PAUSE included: only a
  // long press of PAUSE unlocks).
  if (keysLocked && !layoutEditing) {
    beep(false);
    return;
  }
  // While the boot screen / stats show, one tap on SEARCH closes them, and one tap on PAUSE closes
  // them and plays on (PAUSE off).
  if (egg && (k.dataset.act === "search" || k.dataset.act === "pause")) {
    closeEgg();
    if (k.dataset.act === "pause" && scanner.paused) scanner.togglePause();
    beep();
    scheduleDraw();
    return;
  }
  const ok = actions[k.dataset.act]?.() !== false;
  beep(ok);
  if (!ok) toast("No call to act on");
  scheduleDraw();
});

// ---------- panels ----------
function openPanel(id) {
  for (const other of panels) if (other !== id) $(other).hidden = true;
  if ($(id).hidden && history.state?.panel == null) history.pushState({ panel: id }, "");
  else if (history.state?.panel) history.replaceState({ panel: id }, "");
  $(id).hidden = false;
  if (id === "selectPanel") drawTalkgroups();
  if (id === "searchPanel") openSearch();
  dockSearch();
  if (id === "menuPanel") drawMenu();
  return true;
}
document.addEventListener("click", (ev) => {
  const c = ev.target.closest("[data-close]");
  if (c) {
    beep();
    if (history.state?.panel) history.back(); // closes it through popstate
    else $(c.dataset.close).hidden = true;
    dockSearch();
    scheduleDraw();
  }
});
$("menuBtn").onclick = () => (beep(), openPanel("menuPanel"));

// ---------- Select Talkgroups ----------
// What TRP is set to record, from the config it sends (listen access includes these):
// a system switched off records nothing; a talkgroup marked Ignore (priority -1) isn't recorded;
// an encrypted-mode talkgroup only with recordEncrypted; ones not in the file only with recordUnknown.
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
  if (/E/.test(t.mode ?? "") && !recordingRule(sys, "recordEncrypted", false)) return false;
  return true;
}

// withPatched (Search, 1.2.0): heard supergroups that carried a patch are listed even when the
// recorder doesn't record unknown talkgroups, as it records them while a listed talkgroup is patched in.
function allTalkgroups(recordedOnly = false, withPatched = false) {
  // alphaTag: the name shown (yours, when set); recorderTag: the recorder's own name.
  const out = new Map(); // system → [{ key, talkgroup, alphaTag, recorderTag, tag, group }]
  const named = (o) => ({ ...o, recorderTag: o.alphaTag, alphaTag: myTgName(o.key) || o.alphaTag });
  for (const sys of systemShortNames()) {
    if (recordedOnly && !systemRecords(sys)) continue;
    const list = [];
    const seen = new Set();
    for (const t of rec.talkgroups(sys).values()) {
      seen.add(t.talkgroup);
      if (recordedOnly && !talkgroupRecorded(sys, t)) continue;
      list.push(named({ key: tgKey(sys, t.talkgroup), talkgroup: t.talkgroup, alphaTag: t.alphaTag, tag: t.tag, group: t.group }));
    }
    const unknownOk = !recordedOnly || recordingRule(sys, "recordUnknown", true);
    for (const h of Object.values(heard)) {
      if ((unknownOk || (withPatched && h.patched)) && h.system === sys && !seen.has(h.talkgroup)) list.push(named({ key: tgKey(sys, h.talkgroup), talkgroup: h.talkgroup, alphaTag: h.alphaTag, tag: h.tag, group: h.group, heardOnly: true, patched: !!h.patched }));
    }
    list.sort((a, b) => (a.tag || "~").localeCompare(b.tag || "~") || (a.alphaTag || "").localeCompare(b.alphaTag || "") || a.talkgroup - b.talkgroup);
    if (list.length) out.set(sys, list);
  }
  return out;
}
function visibleTalkgroups() {
  const q = $("tgFilter").value.trim().toLowerCase();
  const all = allTalkgroups(true);
  if (!q) return all;
  for (const [sys, list] of all) {
    // The talkgroup's description is matched too (1.2.0), as in Search's talkgroup filter.
    const f = list.filter((t) => `${t.alphaTag} ${t.recorderTag} ${t.talkgroup} ${t.tag} ${t.group} ${sys} ${tgInfo(sys, t.talkgroup)?.description || ""}`.toLowerCase().includes(q));
    if (f.length) all.set(sys, f);
    else all.delete(sys);
  }
  return all;
}
// The tag and group keys above the systems: one per tag (talkgroup_group_tag) and per group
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
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  const all = [...sets.entries()];
  return [...all.filter(([, v]) => v.kind === "tag").sort((a, b) => byName(a[1], b[1])), ...all.filter(([, v]) => v.kind === "group").sort((a, b) => byName(a[1], b[1]))];
}
function drawTagGroupKeys(full) {
  const sets = tagGroupSets(full);
  if (!sets.length) return "";
  let html = `<div class="tg-sets"><div class="tag-head">Tags${sets.some(([, v]) => v.kind === "group") ? " and groups" : ""}</div><div class="set-grid">`;
  for (const [id, v] of sets) {
    const on = v.keys.filter((k) => scanner.isEnabled(k) && !scanner.avoided.has(k)).length;
    const light = on === v.keys.length ? "on" : on === 0 ? "off" : "some";
    html += `<button class="set-btn" data-set="${esc(id)}" title="${on} of ${v.keys.length} on"><i class="sys-led ${light}"></i><b>${esc(v.name)}</b><span>${v.kind === "group" ? "Group · " : ""}${on}/${v.keys.length} on</span></button>`;
  }
  return html + `</div></div>`;
}
// Systems folded away in Select Talkgroups (remembered on this phone).
const collapsed = new Set(pref.get("tgCollapsed", []));
function drawTalkgroups() {
  const all = visibleTalkgroups();
  if (!all.size) {
    $("tgList").innerHTML = `<p class="panel-note">No talkgroups yet. They appear here from the recorder's talkgroup files and as calls are heard.</p>`;
    return;
  }
  const full = allTalkgroups(true);
  const filtering = !!$("tgFilter").value.trim();
  let html = drawTagGroupKeys(full);
  for (const [sys, list] of all) {
    // The system's light: green all on, yellow some, red none (avoided ones count as off).
    const every = full.get(sys) ?? list;
    const on = every.filter((t) => scanner.isEnabled(t.key) && !scanner.avoided.has(t.key)).length;
    const light = on === every.length ? "on" : on === 0 ? "off" : "some";
    // Collapsed systems show only their bar; while the filter box has text, every match shows.
    const shut = collapsed.has(sys) && !filtering;
    html += `<div class="sys-block${shut ? " shut" : ""}"><div class="sys-head"><button class="chev" data-chev="${esc(sys)}" aria-expanded="${!shut}" aria-label="${shut ? "Show" : "Hide"} ${esc(systemLabel(sys))} talkgroups">▾</button><i class="sys-led ${light}" title="${on} of ${every.length} on"></i><h3>${esc(systemLabel(sys))}<small>${on}/${every.length} on</small></h3>
      <button class="small-key" data-sys-on="${esc(sys)}">ON</button><button class="small-key" data-sys-off="${esc(sys)}">OFF</button></div>`;
    if (shut) {
      html += `</div>`;
      continue;
    }
    let lastTag = null;
    for (const t of list) {
      if (t.tag !== lastTag) {
        if (lastTag !== null) html += `</div>`;
        html += `<div class="tag-head">${esc(t.tag || "No tag")}</div><div class="tg-grid">`;
        lastTag = t.tag;
      }
      const state = scanner.avoided.has(t.key) ? "avoid" : scanner.isEnabled(t.key) ? "on" : "off";
      html += `<button class="tg-btn" data-tg="${esc(t.key)}"><i class="dot ${state}"></i><b>${esc(t.alphaTag || `TG ${t.talkgroup}`)}</b><span>${t.talkgroup}${t.heardOnly ? " · heard" : ""}${state === "avoid" ? " · avoided" : ""}${t.alphaTag !== t.recorderTag ? ` · <i class="renamed" title="${esc(t.recorderTag ? `Recorder's name: ${t.recorderTag}` : "Your name")}">renamed</i>` : ""}${alertTgs[t.key] ? ` · <i class="bell" role="img" title="Alert tone: ${esc(TONES[alertTgs[t.key]] ?? "")}" aria-label="Alert tone: ${esc(TONES[alertTgs[t.key]] ?? "")}">🔔</i>` : ""}${flagOf(tgFlags[t.key]) ? ` · <i class="flagmark" title="${FLAGS[tgFlags[t.key]]} flag">${flagHtml(tgFlags[t.key])}</i>` : ""}</span></button>`;
    }
    html += `</div></div>`;
  }
  $("tgList").innerHTML = html;
  drawListName();
}
$("tgList").addEventListener("click", (ev) => {
  // A tap anywhere on a system's bar but its ON and OFF keys works its chevron.
  const head = ev.target.closest(".sys-head");
  const b = head && !ev.target.closest("[data-sys-on], [data-sys-off]") ? head.querySelector(".chev") : ev.target.closest("button");
  if (!b) return;
  if (b.dataset.chev) {
    const sys = b.dataset.chev;
    if (collapsed.has(sys)) collapsed.delete(sys);
    else collapsed.add(sys);
    pref.set("tgCollapsed", [...collapsed]); // no beep: folding isn't a scanner key
  } else if (b.dataset.tg) {
    const k = b.dataset.tg;
    if (scanner.avoided.has(k)) scanner.clearAvoid(k);
    else scanner.setEnabled([k], !scanner.isEnabled(k));
    beep(scanner.isEnabled(k));
  } else if (b.dataset.set) {
    // Green: all of the tag's (or group's) talkgroups go off. Yellow or red: all come on, and,
    // as a tap on an avoided talkgroup does, any avoided ones among them are let back.
    const v = new Map(tagGroupSets(allTalkgroups(true))).get(b.dataset.set);
    if (v) {
      const turnOn = !v.keys.every((k) => scanner.isEnabled(k) && !scanner.avoided.has(k));
      if (turnOn) for (const k of v.keys) if (scanner.avoided.has(k)) scanner.clearAvoid(k);
      scanner.setEnabled(v.keys, turnOn);
      beep(turnOn);
    }
  } else if (b.dataset.sysOn || b.dataset.sysOff) {
    const sys = b.dataset.sysOn || b.dataset.sysOff;
    const list = ($("tgFilter").value.trim() ? visibleTalkgroups() : allTalkgroups(true)).get(sys) ?? [];
    scanner.setEnabled(list.map((t) => t.key), !!b.dataset.sysOn);
    beep(!!b.dataset.sysOn);
  }
  drawTalkgroups();
});
$("tgFilter").addEventListener("input", drawTalkgroups);
$("tgAllOn").onclick = () => {
  scanner.setEnabled([...visibleTalkgroups().values()].flat().map((t) => t.key), true);
  beep();
  drawTalkgroups();
};
$("tgAllOff").onclick = () => {
  scanner.setEnabled([...visibleTalkgroups().values()].flat().map((t) => t.key), false);
  beep(false);
  drawTalkgroups();
};

// ---------- Search ----------
const form = $("searchForm");
const PAGE = 50;
let search = null; // { filters, cursor, done, rows, pending (asc: everything fetched, shown a page at a time) }

function fillSelect(sel, options, keep) {
  const prev = keep ? sel.value : "";
  sel.innerHTML = options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}
function fillSearchSelects() {
  const systems = systemShortNames();
  // Only one system (1.2.1): it's picked at once, with no "All systems" (the same thing), so its
  // talkgroups can be ticked straight away; RESET leaves it picked. Several: as before.
  fillSelect(form.system, [...(systems.length === 1 ? [] : [["", "All systems"]]), ...systems.map((s) => [s, systemLabel(s)])], true);
  const all = allTalkgroups(true, true); // only talkgroups the recorder records, as in SELECT TG, and patch supergroups (1.2.0)
  const sysSel = form.system.value;
  const tgs = sysSel ? all.get(sysSel) ?? [] : [];
  // Alphabetical by the name shown; numbers inside names sort naturally (Ops 2 before Ops 10).
  // The find box also matches each talkgroup's description and, when you've named it, the
  // recorder's name (1.2.0), neither shown in the list.
  const tgOpts = tgs
    .map((t) => [String(t.talkgroup), `${t.alphaTag || (t.patched ? "Patch" : "TG")} (${t.talkgroup})`, [t.recorderTag !== t.alphaTag ? t.recorderTag : "", tgInfo(sysSel, t.talkgroup)?.description || ""].filter(Boolean).join(" ")])
    .sort((x, y) => x[1].localeCompare(y[1], undefined, { numeric: true, sensitivity: "base" }));
  fillChecks($("tgPick"), "talkgroup", tgOpts, "talkgroup", sysSel ? "" : "Pick a system first");
  $("tgPick").classList.toggle("off", !sysSel);
  if (!sysSel) $("tgPick").open = false;
  const tags = new Set();
  const groups = new Set();
  for (const [sys, list] of all) {
    if (sysSel && sys !== sysSel) continue;
    for (const t of list) {
      if (t.tag) tags.add(t.tag);
      if (t.group) groups.add(t.group);
    }
  }
  const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  fillChecks($("tagPick"), "tag", [...tags].sort(byName).map((t) => [t, t]), "tag");
  fillChecks($("groupPick"), "group", [...groups].sort(byName).map((t) => [t, t]), "group");
  fillSites();
}
// Site (1.2.1): the system picked's sites (every system's, named with it, with All systems). Filled
// again whenever more calls are loaded (the recorder's recent calls, Search results), so the list
// is the same whichever system is picked.
function fillSites() {
  const sysSel = form.system.value;
  const sites = searchSites().filter((x) => !sysSel || x.sys === sysSel);
  const many = new Set(sites.map((x) => x.sys)).size > 1;
  const opts = [["", "All sites"], ...sites.map((x) => [JSON.stringify([x.sys, x.site]), many ? `${x.site} (${systemLabel(x.sys)})` : x.site])];
  const key = JSON.stringify(opts);
  if (key === form.site.dataset.opts) return; // the same list: left alone (a list open on the screen stays open)
  form.site.dataset.opts = key;
  fillSelect(form.site, opts, true);
}
// The sites Search offers (1.2.1): each system's sites from the recorder's settings (a site with no
// name is called by its system's short name, as its calls are), and any other site named on the
// calls this phone has seen. Sorted by system, then site.
function searchSites() {
  const out = new Map();
  const add = (sys, site) => {
    if (sys && site) out.set(JSON.stringify([sys, site]), { sys, site });
  };
  for (const s of rec.config?.systems ?? []) for (const x of s.sites ?? []) add(s.shortName, x.name || s.shortName);
  for (const e of [...rec.history, ...scanner.played, ...(search?.rows ?? [])]) add(e.record.short_name, e.record.site);
  const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  return [...out.values()].sort((a, b) => byName(a.sys, b.sys) || byName(a.site, b.site));
}
// Talkgroup, Tag and Group filters: a drop-down of checkboxes, any number ticked.
// options: [value, label, extra?] in the order shown; extra is more text the find box matches
// (the talkgroup's description). Ticks still offered are kept.
function fillChecks(box, name, options, noun, empty = "") {
  const keep = new Set([...box.querySelectorAll("input:checked")].map((c) => c.value));
  // The Talkgroups list starts with a box to find one by name or ID. It has no name, so it isn't a
  // filter itself and doesn't start a search; what's typed is kept while the list is redrawn.
  const find = box.dataset.find != null && !empty && options.length;
  const typed = box.querySelector(".multi-find")?.value ?? "";
  box.querySelector(".multi-list").innerHTML =
    (find ? `<div class="multi-head"><input type="search" class="multi-find" placeholder="Find: name, ID or description" autocomplete="off" enterkeyhint="done" aria-label="Find a ${noun}" value="${esc(typed)}"><button type="button" class="small-key multi-clear">CLEAR</button></div><span class="multi-none find-none" hidden>No match</span>` : "") +
    (empty
      ? `<span class="multi-none">${esc(empty)}</span>`
      : options.length
        ? options.map(([v, label, extra]) => `<label class="check"${extra ? ` data-find="${esc(extra)}"` : ""}><input type="checkbox" name="${name}" value="${esc(v)}" data-label="${esc(label)}"${keep.has(v) ? " checked" : ""}> ${esc(label)}</label>`).join("")
        : `<span class="multi-none">No ${noun}s in use</span>`);
  if (find) findInList(box);
  summarizeChecks(box, noun, empty);
}
// CLEAR, under the Talkgroups find box: unticks every talkgroup, hidden ones too. It's grayed out
// while none are ticked. The list stays open and what's typed in the find box is kept.
function clearChecks(box) {
  const on = [...box.querySelectorAll("input[type=checkbox]:checked")];
  if (!on.length) return;
  for (const c of on) c.checked = false;
  on[0].dispatchEvent(new Event("change", { bubbles: true })); // searches again, as a tick would
}
// Shows only the lines whose name, ID or description holds every word typed (any case). Ticked
// lines that are hidden stay ticked.
function findInList(box) {
  const words = (box.querySelector(".multi-find")?.value ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const l of box.querySelectorAll(".multi-list label.check")) {
    const text = `${l.textContent} ${l.dataset.find ?? ""}`.toLowerCase();
    const hit = words.every((w) => text.includes(w));
    l.hidden = !hit;
    shown += hit;
  }
  const none = box.querySelector(".find-none");
  if (none) none.hidden = shown > 0;
}
{
  const box = $("tgPick");
  box.addEventListener("input", (ev) => {
    if (!ev.target.classList.contains("multi-find")) return;
    ev.stopPropagation(); // not a filter: no search while typing
    findInList(box);
  });
  box.addEventListener("click", (ev) => {
    if (!ev.target.closest(".multi-clear")) return;
    beep();
    clearChecks(box);
  });
  box.addEventListener("keydown", (ev) => {
    if (ev.target.classList.contains("multi-find") && ev.key === "Enter") {
      ev.preventDefault(); // Enter (Done) just puts the keyboard away
      ev.target.blur();
    }
  });
  // Android keyboard: the find box sits at the top of the list and the list ends above the keyboard,
  // so the box and the lines under it stay in sight while typing.
  const list = box.querySelector(".multi-list");
  const fit = () => {
    const vv = window.visualViewport;
    if (!vv || document.activeElement?.classList.contains("multi-find") !== true) return list.style.removeProperty("max-height");
    const top = list.getBoundingClientRect().top;
    list.style.maxHeight = `${Math.max(120, Math.floor(vv.offsetTop + vv.height - top - 8))}px`;
  };
  box.addEventListener("focusin", (ev) => {
    if (!ev.target.classList.contains("multi-find")) return;
    box.querySelector("summary").scrollIntoView({ block: "nearest" });
    fit();
    setTimeout(fit, 350); // once the keyboard is up
  });
  box.addEventListener("focusout", () => setTimeout(fit, 0));
  window.visualViewport?.addEventListener("resize", fit);
  box.addEventListener("toggle", () => {
    if (box.open) return;
    const f = box.querySelector(".multi-find");
    if (f?.value) {
      f.value = ""; // closed: the whole list again next time
      findInList(box);
    }
  });
}
function summarizeChecks(box, noun, empty = "") {
  const on = [...box.querySelectorAll("input:checked")].map((c) => c.dataset.label);
  const clear = box.querySelector(".multi-clear");
  if (clear) clear.disabled = !on.length;
  box.querySelector("summary").textContent = empty || (!on.length ? `All ${noun}s` : on.length <= 2 ? on.join(", ") : `${on.length} ${noun}s`);
}
for (const [id, noun] of [["tgPick", "talkgroup"], ["tagPick", "tag"], ["groupPick", "group"]]) {
  $(id).addEventListener("change", () => summarizeChecks($(id), noun));
}
// Tapping anywhere else closes an open list.
document.addEventListener("click", (ev) => {
  for (const d of document.querySelectorAll("details.multi[open]")) if (!d.contains(ev.target)) d.open = false;
});
form.system.addEventListener("change", fillSearchSelects);

function openSearch() {
  showFilters(false); // Search opens with its filters folded away, so more lines fit
  fillSearchSelects();
  countFilters();
  // Every opening loads the results afresh, up to now, with the filters as they're set (before
  // this, the list from the first opening stayed until a filter changed). A result still playing
  // is moved to the middle of the new list again.
  // Except while a run through the results is still playing (1.2.0): the list stays as it was, so
  // it shows what will play; the first opening after the run ends (or ■) loads it afresh.
  lastMarked = null;
  if (scanner.search && search) drawResults();
  else runSearch();
}

function readFilters() {
  const fd = new FormData(form);
  const f = Object.fromEntries(fd);
  const ms = (v) => (v ? new Date(v).getTime() : undefined);
  return {
    system: f.system || undefined,
    // Every ticked talkgroup is asked of the call store (several: one query each, merged newest first).
    talkgroups: f.system ? fd.getAll("talkgroup").map(Number) : [],
    // Unit: only digits is a unit ID, as before; anything else is a radio's name (1.2.0), yours
    // or the recorder's, turned into the IDs of the radios it matches (unitsNamed) when searching.
    // Several, separated by commas (1.2.1), find calls from any of them; a name with a comma in it
    // goes in quotes. In a list, an entry of only digits is a unit ID (unitIds), the rest names.
    ...unitFilter(f.unit ?? ""),
    // Site (1.2.1): [system, site]. The call store can't filter by site, so it's done here, as for
    // tags (with no system picked, the site's system is asked for).
    site: f.site ? JSON.parse(f.site) : null,
    from: ms(f.from),
    to: ms(f.to),
    tags: fd.getAll("tag"),
    groups: fd.getAll("group"),
    minLen: f.minLen ? Number(f.minLen) : 0,
    emergency: !!f.emergency,
    encrypted: !!f.encrypted,
    // Include patched calls (1.2.0, ticked at first): a ticked talkgroup's calls made while it was
    // patched into another talkgroup (recorded on that supergroup) are found too.
    patched: !!f.patched,
    asc: f.sort === "asc",
  };
}
function matches(f, e) {
  const r = e.record;
  if (!tgHit(f, r)) return false;
  // Ticked tags and groups together: a call passes with any one of them (with Include patched
  // calls, a patched call passes with any of its talkgroups' tags and groups too).
  const tagOk = (tg) => {
    const x = tg === r.talkgroup ? r : { short_name: r.short_name, talkgroup: tg };
    return f.tags.includes(tgTag(x)) || f.groups.includes(tgGroup(x));
  };
  if ((f.tags.length || f.groups.length) && !patchMembers(f, r).some(tagOk)) return false;
  if (f.site && (r.short_name !== f.site[0] || (r.site ?? "") !== f.site[1])) return false;
  if (f.minLen && (r.call_length ?? 0) < f.minLen) return false;
  if (f.emergency && !r.emergency) return false;
  if (!f.encrypted && r.encrypted && !r.decrypted) return false;
  // Without a call store, the recent list is filtered here for everything.
  if (!rec.capabilities.includes("calls")) {
    if (f.system && r.short_name !== f.system) return false;
    if (f.unit != null && !(r.srcList ?? []).some((s) => s.src === f.unit)) return false;
    if (f.unitName && !unitNameHit(f, r)) return false;
    const t = r.start_time_ms ?? r.start_time * 1000;
    if (f.from != null && t < f.from) return false;
    if (f.to != null && t >= f.to) return false;
  }
  return true;
}

// The call's talkgroup, and with Include patched calls every talkgroup patched with it.
function patchMembers(f, r) {
  return f.patched && isPatched(r) ? [r.talkgroup, ...r.patched_talkgroups.filter((tg) => tg !== r.talkgroup)] : [r.talkgroup];
}
// No talkgroup ticked, or the call is on one of them (or, with Include patched calls, one of them
// was patched with it).
function tgHit(f, r) {
  return !f.talkgroups.length || patchMembers(f, r).some((tg) => f.talkgroups.includes(tg));
}

// ---- Unit filter by name ----
// The Unit box split into entries (1.2.1): commas separate them, except inside quotes ("…", or the
// curly quotes a phone keyboard types), which are taken off. Empty entries are dropped.
function unitEntries(text) {
  const out = [];
  let cur = "", quoted = false, inQuote = false;
  const push = () => {
    const t = cur.trim();
    if (t) out.push({ text: t, quoted });
    cur = "";
    quoted = false;
  };
  for (const ch of text) {
    if (ch === '"' || ch === "\u201c" || ch === "\u201d") {
      inQuote = !inQuote;
      quoted = true;
    } else if (ch === "," && !inQuote) push();
    else cur += ch;
  }
  push();
  return out;
}
// unit: one unit ID typed alone, as before 1.2.1. unitName: the box as typed (for messages);
// unitNames: the names in it; unitIds: the unit IDs in a list of several.
function unitFilter(text) {
  const all = unitEntries(text);
  if (all.length === 1 && !all[0].quoted && /^\d+$/.test(all[0].text)) return { unit: Number(all[0].text), unitName: "", unitNames: [], unitIds: [] };
  const ids = all.length > 1 ? all.filter((x) => !x.quoted && /^\d+$/.test(x.text)).map((x) => Number(x.text)) : [];
  const names = all.filter((x) => !(all.length > 1 && !x.quoted && /^\d+$/.test(x.text))).map((x) => x.text);
  return { unit: undefined, unitName: all.length ? text.trim() : "", unitNames: [...new Set(names)], unitIds: [...new Set(ids)] };
}
// The call store filters by unit ID only, so a name is turned into the IDs of the radios it
// matches. Known radios: the names set on this phone (Settings > UNIT NAMES), the recorder's unit
// names and talker aliases, the radios saved from calls seen (unitDir) and those in the recent
// calls. A radio matches when its names, together, hold every word typed (any case). A recorder
// unit name given as a pattern (/…/) covers radios not listed one by one, so it can't be searched.
const UNIT_NAME_MAX = 20; // radios searched at most for one name
const nameWords = (t) => t.toLowerCase().split(/\s+/).filter(Boolean);
function knownUnits() {
  const m = new Map(); // unitKey → { sys, uid, names }
  const add = (sys, uid, name) => {
    if (!(uid > 0)) return;
    const k = unitKey(sys, uid);
    let u = m.get(k);
    if (!u) m.set(k, (u = { sys, uid, names: new Set() }));
    if (name) u.names.add(name);
  };
  for (const [k, v] of Object.entries(units)) {
    const i = k.lastIndexOf(":");
    add(k.slice(0, i), Number(k.slice(i + 1)), v.name);
  }
  for (const [k, name] of Object.entries(unitDir)) {
    const i = k.lastIndexOf(":");
    add(k.slice(0, i), Number(k.slice(i + 1)), name);
  }
  for (const [sys, rows] of Object.entries(rec.unitNameRows ?? {})) for (const r of rows ?? []) if (/^\d+$/.test(String(r.unit))) add(sys, Number(r.unit), r.name);
  for (const [sys, list] of Object.entries(rec.aliases ?? {})) for (const [uid, alias] of Object.entries(list ?? {})) if (/^\d+$/.test(uid)) add(sys, Number(uid), alias);
  for (const e of [...rec.history, ...scanner.played]) for (const x of e.record.srcList ?? []) add(e.record.short_name, x.src, x.tag);
  for (const u of m.values()) {
    const n = rec.unitName(u.sys, u.uid);
    if (n) u.names.add(n);
  }
  return [...m.values()];
}
function unitsNamed(text, system) {
  const words = nameWords(text);
  return knownUnits()
    .filter((u) => (!system || u.sys === system) && u.names.size && words.every((w) => [...u.names].join(" ").toLowerCase().includes(w)))
    .sort((a, b) => a.sys.localeCompare(b.sys) || a.uid - b.uid);
}
// No known radio has the name: the newest calls in the call store (UNIT_SCAN_CALLS at most, in
// the system picked) are read once to learn the radios named in them. Once a session for each
// system (or all of them), as what's learned is saved.
const UNIT_SCAN_CALLS = 5000;
const unitScans = new Set();
// Include patched calls (1.2.0): the first search for a talkgroup in a system reads the same newest
// calls once to learn which supergroups its talkgroups were patched into (patchDir), so calls this
// app never saw are found too. Once a session for each system.
const patchScans = new Set();
async function scanUnits(system) {
  unitScans.add(system ?? "");
  patchScans.add(system ?? ""); // the same look teaches the patches (1.2.0)
  let cursor;
  for (let got = 0; got < UNIT_SCAN_CALLS; ) {
    const res = await rec.queryCalls({ limit: 500, ...(system ? { system } : {}), ...(cursor ? { cursor } : {}) });
    if (res.error) throw new Error(res.error);
    learnUnits(res.entries);
    learnPatches(res.entries, true);
    got += res.entries.length;
    cursor = res.next;
    if (!cursor || !res.entries.length) break;
  }
  saveUnitDir();
}
// Without a call store (the recent calls filtered here): a radio found by name, or one whose name
// on the call itself matches.
function unitNameHit(f, r) {
  const lists = f.unitNames.map(nameWords);
  const ids = new Set((f.units ?? []).map((u) => unitKey(u.sys, u.uid)));
  return (r.srcList ?? []).some((x) => ids.has(unitKey(r.short_name, x.src)) || f.unitIds.includes(x.src) || (x.tag && lists.some((words) => words.every((w) => x.tag.toLowerCase().includes(w)))));
}

// The recorder's stored calls that started at or after `from` (ms), for topping up the queue after
// it was full. Without a call store, the recent calls the recorder sent are all there is.
async function callsSince(from) {
  if (!rec.capabilities.includes("calls")) return rec.history.filter((e) => startMs(e) >= from);
  const out = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const res = await rec.queryCalls({ from, limit: 500, ...(cursor ? { cursor } : {}) });
    if (res.error) throw new Error(res.error);
    out.push(...res.entries);
    cursor = res.next;
    if (!cursor) break;
  }
  return out;
}

async function fetchMatches(f, cursor, want, maxPages) {
  // Pages through the recorder's call store (server filters: system, talkgroup, unit, time),
  // keeping what also passes the filters it doesn't have (tag, group, length, …).
  const out = [];
  let scanned = 0;
  if (!rec.capabilities.includes("calls")) {
    return { rows: rec.history.filter((e) => matches(f, e)), next: undefined, scanned: rec.history.length, local: true };
  }
  if (f.talkgroups.length > 1 || f.units || f.sgs?.length) return fetchMulti(f, cursor, want, maxPages);
  for (let page = 0; page < maxPages; page++) {
    const q = { limit: 500 };
    for (const k of ["system", "unit", "from", "to"]) if (f[k] != null) q[k] = f[k];
    if (q.system == null && f.site) q.system = f.site[0]; // Site (1.2.1): its system
    if (f.talkgroups.length === 1) q.talkgroup = f.talkgroups[0];
    if (cursor) q.cursor = cursor;
    const res = await rec.queryCalls(q);
    if (res.error) throw new Error(res.error);
    scanned += res.entries.length;
    for (const e of res.entries) if (matches(f, e)) out.push(e);
    cursor = res.next;
    if (!cursor || out.length >= want) break;
  }
  return { rows: out, next: cursor, scanned };
}

// Several talkgroups ticked, or a unit name matching radios: the call store is asked for each
// talkgroup and radio (it takes one of each at a time), and their calls are merged, newest first.
// A call heard in more than one of these lists is shown once. Before 1.1.0 the system's calls were paged through and
// the ticked talkgroups picked out, so a talkgroup with older calls could show only its newest few
// until MORE was pressed many times. `state` carries each talkgroup's place for MORE.
async function fetchMulti(f, state, want, maxPages) {
  // With Include patched calls, the supergroups the ticked talkgroups were patched into are asked
  // for too; their calls pass only while a ticked talkgroup was in the patch (matches).
  const tgs = f.talkgroups.length ? [...f.talkgroups, ...(f.sgs ?? [])] : [undefined];
  const us = f.units ?? [undefined];
  const st = state ?? { seen: new Set(), lanes: tgs.flatMap((tg) => us.map((u) => ({ tg, u, buf: [], cursor: undefined, done: false }))) };
  const out = [];
  let scanned = 0, pages = 0;
  const budget = maxPages * st.lanes.length; // as many pages for each talkgroup as one would get
  const fill = async (lane) => {
    while (!lane.buf.length && !lane.done && pages < budget) {
      const q = { limit: 500 };
      if (lane.tg != null) q.talkgroup = lane.tg;
      for (const k of ["system", "unit", "from", "to"]) if (f[k] != null) q[k] = f[k];
      if (q.system == null && f.site) q.system = f.site[0]; // Site (1.2.1): its system
      if (lane.u) Object.assign(q, lane.u.sys ? { system: lane.u.sys, unit: lane.u.uid } : { unit: lane.u.uid });
      if (lane.cursor) q.cursor = lane.cursor;
      const res = await rec.queryCalls(q);
      if (res.error) throw new Error(res.error);
      pages++;
      scanned += res.entries.length;
      for (const e of res.entries) if (matches(f, e)) lane.buf.push(e);
      lane.cursor = res.next;
      if (!res.next) lane.done = true;
    }
  };
  while (out.length < want) {
    for (const lane of st.lanes) await fill(lane);
    // The newest call at the head of any talkgroup's list goes next; a list still waiting for its
    // next page (out of pages for now) stops the merge, so the order is never wrong.
    if (st.lanes.some((l) => !l.buf.length && !l.done)) break;
    const open = st.lanes.filter((l) => l.buf.length);
    if (!open.length) break;
    const lane = open.reduce((a, b) => (startMs(b.buf[0]) > startMs(a.buf[0]) ? b : a));
    const e = lane.buf.shift();
    if (st.seen.has(e.path)) continue;
    st.seen.add(e.path);
    out.push(e);
  }
  const more = st.lanes.some((l) => l.buf.length || !l.done);
  return { rows: out, next: more ? st : undefined, scanned };
}

async function runSearch(more = false) {
  const status = $("searchStatus");
  let s0 = search;
  try {
    if (!more) {
      const f = readFilters();
      let note = "";
      if (f.asc && f.from == null) {
        f.from = Date.now() - 24 * 3600 * 1000;
        note = " · oldest first without a From date covers the last 24 hours";
      }
      search = { f, note, cursor: undefined, rows: [], pending: [], done: false };
      s0 = search;
      $("results").innerHTML = "";
      const store = rec.capabilities.includes("calls");
      if (f.unitName) {
        // Unit names: the radios they match, at most UNIT_NAME_MAX in all (fewer with several
        // talkgroups ticked, as each radio is asked for in each talkgroup). Several names
        // (1.2.1): a radio matching any of them; unit IDs in the list are asked for as they are.
        const named = () => f.unitNames.map((n) => ({ n, found: unitsNamed(n, f.system) }));
        let per = named();
        if (per.some((x) => !x.found.length) && store && !unitScans.has(f.system ?? "") && !unitScans.has("")) {
          status.textContent = "Looking through recent calls for radios with that name…";
          $("searchMore").disabled = true;
          await scanUnits(f.system);
          if (s0 !== search) return; // the filters changed meanwhile
          per = named();
        }
        const byKey = new Map();
        for (const u of [...f.unitIds.map((uid) => ({ sys: f.system, uid })), ...per.flatMap((x) => x.found)]) byKey.set(unitKey(u.sys ?? "", u.uid), u);
        const found = [...byKey.values()];
        const missing = per.filter((x) => !x.found.length).map((x) => x.n);
        if (missing.length && found.length) search.note += ` · no radio named ${missing.map((n) => `"${n}"`).join(", ")}`;
        const max = Math.max(1, Math.min(UNIT_NAME_MAX, Math.floor(40 / Math.max(1, f.talkgroups.length))));
        if (store && found.length > max) search.note += ` · ${f.unitNames.length + f.unitIds.length > 1 ? "the units match" : "the name matches"} ${found.length} radios; searching the first ${max}`;
        f.units = store ? found.slice(0, max) : found; // the recent calls are all filtered here: no limit needed
      }
      if (f.patched && f.talkgroups.length && store) {
        if (!patchScans.has(f.system) && !patchScans.has("")) {
          status.textContent = "Looking through recent calls for patches…";
          $("searchMore").disabled = true;
          await scanUnits(f.system);
          if (s0 !== search) return; // the filters changed meanwhile
        }
        f.sgs = supergroupsOf(f.system, f.talkgroups);
      }
      if (f.unitName && store && !f.units.length) {
        // No known radio has that name: nothing to ask the call store for.
        search.done = true;
        drawResults();
        const names = f.unitNames.map((n) => `"${n}"`).join(", ");
        status.textContent = `No radio named ${names} in your unit names, the recorder's or recent calls. Search by unit ID, or name the radio in Settings > UNIT NAMES/FLAGS.`;
        return;
      }
    }
    status.textContent = "Searching…";
    $("searchMore").disabled = true;
    const s = search;
    if (s.f.asc) {
      if (!more) {
        const got = await fetchMatches(s.f, undefined, 5000, 40);
        s.pending = got.rows.reverse();
        s.capped = !!got.next;
      }
      const page = s.pending.splice(0, PAGE);
      s.rows.push(...page);
      s.done = !s.pending.length;
    } else {
      const got = await fetchMatches(s.f, s.cursor, PAGE, 10);
      s.rows.push(...got.rows);
      learnUnits(got.rows);
      learnPatches(got.rows, true);
      s.cursor = got.next;
      s.done = !got.next;
      s.local = got.local;
    }
    if (s !== search) return; // the filters changed while this was loading
    drawResults();
    status.textContent = `${s.rows.length} recording${s.rows.length === 1 ? "" : "s"}${s.done ? "" : " so far"}${s.capped ? " (first 5,000 of the range)" : ""}${s.local ? " (recent calls only: the recorder's call store isn't open)" : ""}${s.note}`;
  } catch (err) {
    if (s0 === search) status.textContent = `Search failed: ${err.message}`;
  } finally {
    $("searchMore").disabled = false;
  }
}

function drawResults() {
  fillSites(); // sites named on these results (1.2.1)
  const dl = form.download.checked;
  $("results").innerHTML = search.rows
    .map((e, i) => {
      const r = e.record;
      const d = startOf(r);
      const btn = dl
        ? `<a class="play-btn" href="${esc(rec.callUrl(e, "wav"))}" download="${esc(`${r.short_name}-${r.talkgroup}-${ymd(d)}_${hms(d).replaceAll(":", "")}.wav`)}" aria-label="Download">⬇</a>`
        : `<button class="play-btn" data-i="${i}" aria-label="Play">▶</button>`;
      // The still line and the playing line's scrolling text each show the fields picked under COLUMNS.
      // The strip is HTML since 1.2.2 (its flags); each field escaped.
      const strip = cols.strip
        .map((id) => COL[id])
        .map((c) => (c.strip ? esc(c.strip(r, d) ?? "") : cellHtml(c, r, d)))
        .filter((v) => v !== "")
        .join("  "); // two spaces between fields; the wider gap before it repeats is the strip's own padding
      const cells = cols.still.map((id) => `<td>${cellHtml(COL[id], r, d)}</td>`).join("");
      return `<tr data-i="${i}" data-path="${esc(e.path)}" data-strip="${esc(strip)}"><td>${btn}</td>${cells}</tr>`;
    })
    .join("");
  $("resultsHead").innerHTML = `<tr><th></th>${cols.still.map((id) => `<th>${esc(COL[id].head)}</th>`).join("")}</tr>`;
  $("searchMore").hidden = search.done;
  markSearchPlaying();
}
let lastMarked = null;
let searchStarted = false; // set when a line is started by hand, until it's been scrolled to
function markSearchPlaying() {
  const now = scanner.current?.from === "search" ? scanner.current.entry.path : null;
  for (const tr of $("results").rows) {
    const on = tr.dataset.path === now;
    // Each search call that starts is scrolled to the middle of the results, as the history does.
    // Quickly when playback starts on a line (▶ or a double-tap), more slowly as the run moves on.
    if (on && now !== lastMarked) centerRow($("searchPanel").querySelector(".panel-body"), tr, searchStarted ? SCROLL_FAST_MS : SCROLL_NEXT_MS);
    tr.classList.toggle("now", on);
    if (on) startRowScroll(tr);
    else stopRowScroll(tr);
    const b = tr.querySelector("button.play-btn");
    if (b) b.textContent = on ? "■" : "▶";
  }
  lastMarked = now;
  if (now) searchStarted = false;
}
// The playing search line scrolls as one strip, right to left, so the whole line can be read.
// Only the stop button stays put. The row's own cells are kept and put back when it stops.
// Search > COLUMNS > Scroll speed (saved): pixels a second.
const SCROLL_SPEEDS = { slow: 30, normal: 50, fast: 75 };
let scrollSpeed = SCROLL_SPEEDS[pref.get("scrollSpeed", "normal")] ? pref.get("scrollSpeed", "normal") : "normal";
function startRowScroll(tr) {
  if (tr._scrollCells) return;
  const cells = [...tr.cells].slice(1);
  const html = tr.dataset.strip ?? cells.map((td) => esc(td.textContent)).join("   ");
  const width = tr.clientWidth;
  if (!width) return; // panel hidden: try again on the next tick
  tr._scrollCells = cells;
  for (const td of cells) td.remove();
  const td = document.createElement("td");
  td.colSpan = cells.length;
  td.className = "strip-cell";
  const box = document.createElement("div");
  box.className = "strip";
  const run = document.createElement("span");
  run.className = "strip-run";
  const a = document.createElement("span");
  a.innerHTML = html; // built by drawResults from escaped fields and the app's own flag tags
  const b = a.cloneNode(true); // second copy follows the first so the loop has no gap
  run.append(a, b);
  box.append(run);
  td.append(box, "\u00a0"); // the space keeps the row height
  tr.append(td);
  const dist = a.offsetWidth;
  if (dist) {
    tr._scrollAnim = run.animate(
      [{ transform: "translateX(0)" }, { transform: `translateX(-${dist}px)` }],
      { duration: (dist / SCROLL_SPEEDS[scrollSpeed]) * 1000, iterations: Infinity, easing: "linear" },
    );
  }
}
function stopRowScroll(tr) {
  if (!tr._scrollCells) return;
  tr._scrollAnim?.cancel();
  tr.querySelector(".strip-cell")?.remove();
  tr.append(...tr._scrollCells);
  tr._scrollCells = null;
  tr._scrollAnim = null;
}
const startMs = (e) => e.record.start_time_ms ?? e.record.start_time * 1000;
function playSearchRow(i) {
  const e = search.rows[i];
  if (!e) return;
  // An encrypted call that wasn't decrypted has no audio to hear: it isn't started (a run through
  // the results passes over these too).
  if (e.record.encrypted && !e.record.decrypted) {
    beep(false);
    toast("Encrypted call: there's no audio to play");
    return;
  }
  // Oldest first, so playback runs forward in time from the line picked to the newest result.
  const list = [...search.rows].sort((a, b) => startMs(a) - startMs(b) || a.path.localeCompare(b.path));
  const start = list.indexOf(e);
  searchStarted = true;
  scanner.playSearchFrom(list, start, { autoplay });
  beep();
  markSearchPlaying();
}
// Search > AUTOPLAY (saved, on at first): on, a line plays and then the newer results; off, just
// the line picked. Unticked during a run, the run ends once the call playing is over.
let autoplay = pref.get("autoplay", true) !== false;
$("autoplay").checked = autoplay;
$("autoplay").addEventListener("change", (ev) => {
  autoplay = ev.target.checked;
  pref.set("autoplay", autoplay);
  if (!autoplay) scanner.endSearchRun();
  beep();
});
let lastResultTap = { i: -1, t: 0 };
// A result line held (0.6 s, without sliding the list): FILTER opens, the line's system is picked
// and its talkgroup ticked, added to any already ticked in that system. The release that ends the
// hold is not a tap, so it doesn't count toward a double-tap.
function filterByRow(i) {
  const r = search?.rows[i]?.record;
  if (!r) return false;
  if (form.system.value !== r.short_name) {
    form.system.value = r.short_name;
    fillSearchSelects();
  }
  const c = [...$("tgPick").querySelectorAll('input[name="talkgroup"]')].find((x) => x.value === String(r.talkgroup));
  if (!c) {
    toast("That talkgroup isn't in the Talkgroups list");
    return false;
  }
  const had = c.checked;
  c.checked = true;
  summarizeChecks($("tgPick"), "talkgroup");
  countFilters();
  showFilters(true);
  $("searchForm").scrollIntoView?.({ block: "nearest" });
  toast(had ? `Already in the filter: ${c.dataset.label}` : `Added to the filter: ${c.dataset.label}`);
  if (!had) searchSoon(150);
  return true;
}
{
  const HOLD_MS = 600;
  let timer = null;
  let at = null; // where the press started
  let row = null;
  let fired = false;
  let swallow = null;
  // The click that follows the release comes at once, or not at all: a tap after that is a tap.
  const released = () => setTimeout(() => (swallow = null), 300);
  const fire = () => {
    timer = null;
    if (!row) return;
    fired = true;
    swallow = row;
    lastResultTap = { i: -1, t: 0 };
    const ok = filterByRow(Number(row.dataset.i));
    beep(ok);
    if (ok) navigator.vibrate?.(40);
  };
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    row = null;
  };
  const start = (ev, x, y) => {
    const tr = ev.target.closest?.("tr[data-i]");
    if (!tr || ev.target.closest(".play-btn")) return; // the ▶ / ⬇ button keeps its own press
    clearTimeout(timer);
    row = tr;
    at = { x, y };
    fired = false;
    swallow = null;
    timer = setTimeout(fire, HOLD_MS);
  };
  const move = (x, y) => {
    if (timer && Math.hypot(x - at.x, y - at.y) > 10) cancel(); // sliding the list, not holding
  };
  const res = $("results");
  res.addEventListener("touchstart", (ev) => ev.touches.length === 1 ? start(ev, ev.touches[0].clientX, ev.touches[0].clientY) : cancel(), { passive: true });
  res.addEventListener("touchmove", (ev) => move(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
  for (const e of ["touchend", "touchcancel"]) res.addEventListener(e, (ev) => {
    if (timer) cancel();
    // FILTER just opened and moved the lines down: the finger now lies over the form, so the
    // release mustn't tap whatever is under it there.
    else if (fired) {
      if (ev.cancelable) ev.preventDefault();
      released();
    }
  });
  res.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && ev.button === 0 && start(ev, ev.clientX, ev.clientY));
  res.addEventListener("pointermove", (ev) => ev.pointerType !== "touch" && move(ev.clientX, ev.clientY));
  res.addEventListener("pointerup", (ev) => {
    if (ev.pointerType === "touch") return;
    if (timer) cancel();
    else if (fired) released();
  });
  $("searchPanel").querySelector(".panel-body").addEventListener("scroll", () => timer && cancel(), { passive: true });
  // Firefox on Android ends the touch at its own long-press point and sends "contextmenu": that
  // counts as the hold. Elsewhere it's just the browser's menu, which a line doesn't need.
  res.addEventListener("contextmenu", (ev) => {
    if (!ev.target.closest("tr[data-i]") || ev.target.closest(".play-btn")) return;
    ev.preventDefault();
    if (timer && !fired) {
      clearTimeout(timer);
      fire();
    }
  });
  // The release after a hold: not a tap, on the line or on whatever the opened FILTER put under it.
  document.addEventListener("click", (ev) => {
    if (!swallow) return;
    swallow = null;
    ev.stopImmediatePropagation();
    ev.preventDefault();
  }, { capture: true });
}
$("results").addEventListener("click", (ev) => {
  const b = ev.target.closest("button.play-btn");
  if (b) {
    const e = search.rows[Number(b.dataset.i)];
    if (scanner.current?.from === "search" && scanner.current.entry.path === e.path) {
      scanner.stopSearchPlayback();
      beep();
      markSearchPlaying();
    } else playSearchRow(Number(b.dataset.i));
    return;
  }
  // Double-tap a line to play it.
  const tr = ev.target.closest("tr[data-i]");
  if (!tr || form.download.checked) return;
  const i = Number(tr.dataset.i);
  const now = Date.now();
  if (lastResultTap.i === i && now - lastResultTap.t < 450) {
    playSearchRow(i);
    lastResultTap = { i: -1, t: 0 };
  } else lastResultTap = { i, t: now };
});
// Results follow the filters as they change: no Search button. Typing waits for a pause.
let searchTimer = null;
function searchSoon(ms) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch(false), ms);
}
form.addEventListener("submit", (ev) => {
  ev.preventDefault(); // Enter on the keyboard: search now
  searchSoon(0);
});
form.addEventListener("input", (ev) => {
  if (ev.target.name === "download" || !ev.target.name) return; // not a filter (the talkgroup find box)
  const typing = ev.target.type === "number" || ev.target.type === "text";
  searchSoon(typing ? 600 : 250);
});
form.addEventListener("change", (ev) => {
  if (ev.target.name === "download" || !ev.target.name) return;
  searchSoon(ev.target.type === "number" ? 600 : 150);
});
form.download.addEventListener("change", () => search && drawResults());
// FILTER folds the whole form (From through RESET) away. While folded, the button shows how many
// filters are set, so a filtered list is never mistaken for everything.
function showFilters(open) {
  form.hidden = !open;
  dockSearch();
  $("filterToggle").setAttribute("aria-expanded", String(open));
  $("filterToggle").classList.toggle("open", open);
}
function countFilters() {
  const set = new Set();
  const onlySystem = form.system.options.length === 1; // picked by itself: not a filter you set (1.2.1)
  for (const [k, v] of new FormData(form)) if (v !== "" && !(k === "sort" && v === "desc") && k !== "patched" && !(k === "system" && onlySystem)) set.add(k);
  if (!form.patched.checked) set.add("patched"); // ticked at first: unticked is the filter
  const n = set.size;
  $("filterCount").hidden = !n;
  $("filterCount").textContent = n;
}
$("filterToggle").onclick = () => {
  beep();
  showFilters(form.hidden);
};
form.addEventListener("input", countFilters);
form.addEventListener("change", countFilters);
$("searchReset").onclick = () => {
  form.reset();
  // The Talkgroup, Tag and Group checkboxes are redrawn with ticks kept, so form.reset() alone
  // would put them back: untick them all here.
  for (const c of form.querySelectorAll('input[name="talkgroup"], input[name="tag"], input[name="group"]')) c.checked = false;
  fillSearchSelects();
  for (const d of document.querySelectorAll("details.multi")) d.open = false;
  countFilters();
  beep();
  searchSoon(0);
};
$("searchMore").onclick = () => (beep(), runSearch(true));
// ⟳ (1.2.0): load the results afresh, up to now, with the filters as they're set; even while
// results play (they carry on to the end), as it's asked for.
$("searchRefresh").onclick = () => {
  beep();
  lastMarked = null;
  searchSoon(0);
};

// ---------- Search > COLUMNS ----------
// The fields a search line can show. get() gives the still line's cell; strip() (when set) the text
// for the playing line's scrolling strip, where there are no column headings.
const unitIds = (r) => [...new Set((r.srcList?.length ? r.srcList.map((s) => s.src) : [r.src]).filter((u) => u > 0))];
// The names (aliases) of the radios heard on a call, as the display shows them under TGID: the tag
// the recording carries, or the recorder's unit list. Units with no name are left out.
const unitNames = (r) => {
  const list = r.srcList?.length ? r.srcList : [{ src: r.src }];
  const names = list.filter((u) => u.src > 0).map((u) => unitLabel(r.short_name, u));
  return [...new Set(names.filter(Boolean))];
};
// The Unit names cell with flags (1.2.2): each flagged radio's flag before its name, and a flagged
// radio with no name shown by its unit ID, so its flag isn't lost.
function unitNamesHtml(r) {
  const list = r.srcList?.length ? r.srcList : [{ src: r.src }];
  const seen = new Set();
  const out = [];
  for (const u of list) {
    if (!(u.src > 0)) continue;
    const f = unitFlag(r.short_name, u.src);
    const name = unitLabel(r.short_name, u) || (f ? String(u.src) : "");
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(flagHtml(f) + esc(name));
  }
  return out.join(", ");
}
const mhz = (f) => (f / 1e6).toFixed(5).replace(/0$/, "");
const COLUMNS = [
  { id: "date", label: "Date (mm/dd)", head: "Date", get: (r, d) => mmdd(d) },
  { id: "time", label: "Time (hh:mm)", head: "Time", get: (r, d) => hm(d) },
  { id: "timeSec", label: "Time (hh:mm:ss)", head: "Time", get: (r, d) => hms(d) },
  { id: "len", label: "Length", head: "Dur", get: (r) => dur(r.call_length) },
  { id: "system", label: "System", head: "System", get: (r) => r.short_name },
  { id: "site", label: "Site", head: "Site", get: (r) => (r.site ?? "") === "" ? "" : String(r.site) },
  { id: "type", label: "System type", head: "Type", get: (r) => SYSTYPE[r.system_type] ?? r.system_type ?? "" },
  { id: "name", label: "Talkgroup name (alpha tag)", head: "Name", get: (r) => tgName(r), html: (r) => flagHtml(tgFlag(r.short_name, r.talkgroup)) + esc(tgName(r)) },
  { id: "tg", label: "TG number", head: "TG", get: (r) => String(r.talkgroup) },
  { id: "desc", label: "Description", head: "Desc", get: (r) => tgDesc(r) },
  { id: "tag", label: "Tag", head: "Tag", get: (r) => tgTag(r) },
  { id: "group", label: "Group", head: "Group", get: (r) => tgGroup(r) },
  { id: "freq", label: "Frequency (MHz)", head: "MHz", get: (r) => (r.freq ? mhz(r.freq) : ""), strip: (r) => (r.freq ? `${mhz(r.freq)} MHz` : "") },
  { id: "unitNames", label: "Unit names", head: "Unit names", get: (r) => unitNames(r).join(", "), html: unitNamesHtml },
  { id: "units", label: "Unit IDs", head: "Units", get: (r) => unitIds(r).join(", "), strip: (r) => (unitIds(r).length ? `U: ${unitIds(r).join(", ")}` : "") },
  { id: "flags", label: "Status (EMERG / ENC)", head: "Status", get: (r) => [r.emergency && "EMERG", r.encrypted && "ENC"].filter(Boolean).join(" ") },
];
const COL = Object.fromEntries(COLUMNS.map((c) => [c.id, c]));
// A cell's HTML: html() where a field has one (flags), else its text, escaped.
const cellHtml = (c, r, d) => (c.html ? c.html(r, d) : esc(String(c.get(r, d) ?? "")));
// A computer (a window 1000px or wider, with a mouse) has room for more: any number of fields in
// the history and in Search, and more
// shown at first. Taken when the app opens; phones and tablets keep 5 and the defaults below.
const DESK_COLS = DESKTOP_MQ.matches;
// On a computer there's no limit: every field can be picked, for the history and Search's still line.
const STILL_MAX = DESK_COLS ? COLUMNS.length : 5; // Search's still line
const HIST_MAX = DESK_COLS ? COLUMNS.length : 5; // the history list
// The defaults are the lines as they were before COLUMNS.
const COL_DEFAULTS = DESK_COLS
  ? {
      still: ["date", "time", "len", "system", "tag", "name", "tg", "unitNames"],
      strip: ["date", "timeSec", "len", "name", "tg", "system"], // shared with phones; new order in 1.2.2
      history: ["time", "name", "system", "tag", "tg", "unitNames", "len"],
    }
  : {
      // 1.2.2: new still and strip orders. Anyone on the defaults (nothing saved) gets these.
      still: ["date", "time", "name", "system", "len"],
      strip: ["date", "timeSec", "len", "name", "tg", "system"],
      history: ["time", "name", "unitNames", "len"], // the history list on the main screen (Settings > HISTORY COLUMNS); Name second since 1.1.0; Unit names in place of System and TG since 1.2.2
    };
const COL_MAX = { still: STILL_MAX, history: HIST_MAX, strip: Infinity };
// A computer keeps its own history and still-line choices (ts.cols.desk.*), apart from the phone's,
// so picking 8 there never touches the 5 on a phone using the same backup. The strip is shared.
const colKey = (list) => (DESK_COLS && list !== "strip" ? `cols.desk.${list}` : `cols.${list}`);
function savedCols(list) {
  const v = pref.get(colKey(list), null);
  let ids = Array.isArray(v) ? [...new Set(v.filter((id) => COL[id]))] : [];
  ids = ids.slice(0, COL_MAX[list]);
  return ids.length ? ids : [...COL_DEFAULTS[list]];
}
const cols = { still: savedCols("still"), strip: savedCols("strip"), history: savedCols("history") };
function saveCols(list) {
  const same = cols[list].join() === COL_DEFAULTS[list].join();
  if (same) {
    try { localStorage.removeItem(`ts.${colKey(list)}`); } catch { /* private mode */ }
  } else pref.set(colKey(list), cols[list]);
}
// Each list: the ticked fields in their order (▲▼ move them), then the unticked ones.
function drawColumns(lists = ["still", "strip"]) {
  for (const list of lists) {
    const on = cols[list];
    const order = [...on, ...COLUMNS.map((c) => c.id).filter((id) => !on.includes(id))];
    $(`${list}Cols`).innerHTML = order
      .map((id) => {
        const i = on.indexOf(id);
        const ticked = i >= 0;
        const full = !ticked && on.length >= COL_MAX[list];
        const last = ticked && on.length === 1; // a line keeps at least one field
        return `<li class="col-row${ticked ? " on" : ""}" data-id="${id}">
          <label><input type="checkbox" ${ticked ? "checked" : ""} ${full || last ? "disabled" : ""}><span>${esc(COL[id].label)}</span></label>
          <button type="button" class="small-key arrow" data-move="-1" aria-label="Move up" ${!ticked || i === 0 ? "disabled" : ""}>▲</button><button type="button" class="small-key arrow" data-move="1" aria-label="Move down" ${!ticked || i === on.length - 1 ? "disabled" : ""}>▼</button>
        </li>`;
      })
      .join("");
  }
  $("stillCount").textContent = `${cols.still.length} of ${STILL_MAX}`;
  $("historyCount").textContent = `${cols.history.length} of ${COL_MAX.history}`;
  for (const k of document.querySelectorAll("[data-speed]")) {
    const sel = k.dataset.speed === scrollSpeed;
    k.classList.toggle("sel", sel);
    k.setAttribute("aria-pressed", String(sel));
  }
}
// COLUMNS opens on top of Search; ✕ or back returns to Search.
$("columnsBtn").onclick = () => {
  beep();
  history.replaceState({ panel: "searchPanel", columns: true }, "");
  history.pushState({ panel: "columnsPanel" }, "");
  drawColumns();
  $("searchPanel").hidden = true;
  dockSearch();
  $("columnsPanel").hidden = false;
  $("columnsPanel").querySelector(".panel-body").scrollTop = 0;
};
function colsChange(ev) {
  const box = ev.target.closest('input[type="checkbox"]');
  if (!box) return;
  const list = box.closest(".col-list").dataset.list;
  const id = box.closest(".col-row").dataset.id;
  const on = cols[list];
  if (box.checked && !on.includes(id) && on.length < COL_MAX[list]) on.push(id);
  else if (!box.checked && on.length > 1) on.splice(on.indexOf(id), 1);
  saveCols(list);
  beep();
  redrawCols(list);
}
// Search Columns lists still and strip; History Columns lists history.
function redrawCols(list) {
  if (list === "history") {
    drawColumns(["history"]);
    drawHistory();
  } else drawColumns();
}
function colsClick(ev) {
  const mv = ev.target.closest("[data-move]");
  const def = ev.target.closest("[data-col-defaults]");
  const sp = ev.target.closest("[data-speed]");
  if (mv) {
    const list = mv.closest(".col-list").dataset.list;
    const on = cols[list];
    const i = on.indexOf(mv.closest(".col-row").dataset.id);
    const j = i + Number(mv.dataset.move);
    if (i < 0 || j < 0 || j >= on.length) return;
    [on[i], on[j]] = [on[j], on[i]];
    saveCols(list);
  } else if (def) {
    cols[def.dataset.colDefaults] = [...COL_DEFAULTS[def.dataset.colDefaults]];
    saveCols(def.dataset.colDefaults);
  } else if (sp) {
    scrollSpeed = sp.dataset.speed;
    pref.set("scrollSpeed", scrollSpeed);
  } else return;
  beep();
  redrawCols(mv?.closest(".col-list").dataset.list ?? def?.dataset.colDefaults ?? "still");
}
for (const id of ["columnsPanel", "historyColsPanel"]) {
  $(id).addEventListener("change", colsChange);
  $(id).addEventListener("click", colsClick);
}
// Settings > HISTORY COLUMNS: a page of its own, on top of Settings; ✕ or back returns to Settings.
$("historyColsBtn").onclick = () => {
  beep();
  history.replaceState({ panel: "menuPanel", histCols: true }, "");
  history.pushState({ panel: "historyColsPanel" }, "");
  drawColumns(["history"]);
  $("menuPanel").hidden = true;
  $("historyColsPanel").hidden = false;
  $("historyColsPanel").querySelector(".panel-body").scrollTop = 0;
};

// ---------- orientation ----------
// Portrait lock by default. ROTATE cycles PORTRAIT → LANDSCAPE → AUTO (follows the phone).
// Browsers lock only in fullscreen, and fullscreen needs a tap: so the lock is made on the first
// tap (and again after the app comes back, since leaving it ends fullscreen).
let orient = pref.get("orient2", "portrait");
// Fullscreen and the rotation lock are for phones only, never a desktop browser.
const IS_PHONE = navigator.userAgentData?.mobile ?? /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
// iPhone / iPad (an iPad's Safari says "Macintosh", but has a touch screen). iOS has no rotation lock
// for web pages, and on iPhone no fullscreen for the page: those are left out there, with a note.
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
document.body.classList.toggle("ios", IS_IOS);
// Whether this browser can put the page in fullscreen at all (Android: yes; iPhone: no).
const CAN_FULL = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
// Menu > Fullscreen (phones, saved): on, a tap goes fullscreen (and back, after leaving it); off,
// taps never do, and only the rotation lock is tried (installed apps allow it without fullscreen).
let fullscreenOn = pref.get("fullscreen", true) && CAN_FULL; // the saved choice is left as it is
let needsTapForLock = IS_PHONE;
// The installed app opens full screen by itself (the manifest's "display": "fullscreen"), with no
// fullscreen request from the page, so Android shows no "swipe to exit" hint. There, taps never ask
// for fullscreen; the rotation lock still works, since installed apps may lock without it. In a
// browser tab the page's own fullscreen also matches this media query, hence the second check.
const appFull = () => matchMedia("(display-mode: fullscreen)").matches && !document.fullscreenElement;
// ROTATE's AUTO only where the app isn't kept full screen: with Settings > Fullscreen ticked, or in
// the installed app (always full screen), ROTATE goes PORTRAIT → LANDSCAPE only. A saved AUTO
// becomes PORTRAIT there.
const autoOk = () => !IS_PHONE || !(fullscreenOn || appFull());
function dropAuto() {
  if (orient !== "auto" || autoOk()) return;
  orient = "portrait";
  pref.set("orient2", orient);
}
dropAuto();
// AUTO: follow the phone. Unlocking alone goes back to the app's default, and an installed app's
// default is the manifest's portrait, so AUTO stayed portrait there. A lock to "any" turns the
// rotation back over to the phone; where no lock is allowed, unlocking is all there is.
async function followPhone() {
  try {
    await screen.orientation.lock("any");
  } catch {
    try {
      screen.orientation?.unlock?.();
    } catch {
      /* not locked */
    }
  }
}
async function lockNow(mode) {
  try {
    await screen.orientation.lock(mode);
  } catch (err) {
    // Some browsers refuse a new lock over an old one: release, then once more.
    try {
      screen.orientation.unlock();
    } catch {
      /* not locked */
    }
    await screen.orientation.lock(mode);
  }
}
function applyOrientation() {
  // Called inside a tap, before anything else in it, so the browser still counts the tap.
  // On a phone: fullscreen (hides the address bar), then the lock unless ROTATE is on AUTO.
  needsTapForLock = false;
  if (!IS_PHONE) {
    layout();
    return Promise.resolve(false);
  }
  const el = document.documentElement;
  const full = document.fullscreenElement || appFull() || !fullscreenOn
    ? Promise.resolve()
    : el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: "hide" })
      : el.webkitRequestFullscreen
        ? Promise.resolve(el.webkitRequestFullscreen())
        : Promise.reject(new Error("no fullscreen"));
  return full
    .then(() => {
      if (orient !== "auto") return lockNow(orient);
      return followPhone();
    })
    .then(() => true)
    .catch(() => {
      // Fullscreen off: a lock refused without fullscreen stays refused, so don't ask on every tap.
      needsTapForLock = fullscreenOn;
      return false;
    })
    .finally(layout);
}
let deskZoom = 1;
function layout() {
  // The layout follows the screen as it actually is, so nothing overlaps even if a lock fails.
  // Firefox on Android can keep innerWidth and innerHeight from before a turn while the visual
  // viewport already has the new size, so that's used when it can be: not zoomed in, and no typing
  // box open (the phone keyboard shrinks the visual viewport, not the window). Elsewhere they agree.
  const vv = window.visualViewport;
  const useVV = vv && Math.abs(vv.scale - 1) < 0.01 && vv.width > 0 && vv.height > 0 && !typing();
  const w = useVV ? vv.width : innerWidth, h = useVV ? vv.height : innerHeight;
  const desktop = DESKTOP_MQ.matches;
  const landscape = !desktop && w > h && Math.min(w, h) < 700;
  document.body.classList.toggle("desktop", desktop);
  // Desktop: the app fills the window's width (8px margins), up to 2400px on ultrawide screens, where
  // it stays centered. It's drawn at its normal size; the browser's own zoom makes it larger or
  // smaller, and the divider sizes the display and keys. (--desk-z stays 1: it was an automatic
  // zoom, taken out in favor of the browser's.)
  const cw = document.documentElement.clientWidth;
  const deskW = Math.min(cw - 16, 2400);
  deskZoom = 1;
  document.documentElement.style.setProperty("--desk-z", String(deskZoom));
  document.documentElement.style.setProperty("--desk-w", `${(deskW / deskZoom).toFixed(2)}px`);
  document.body.classList.toggle("landscape", landscape);
  applyScan();
  dockSearch();
  scheduleDraw();
}
// Desktop: the divider between the scanner and the right-hand panel sizes the display and keys.
// scanPref is the size picked (1 = handheld size; null = automatic: 1x, the same as the rest of the app).
// It's kept within what fits: at least 1x so it stays readable, and no larger than lets every key
// stay on screen and leaves the right-hand panel 480px of room. --scan-k scales the display and keys
// on top of the app's zoom.
let scanPref = pref.get("deskScan", null);
let scanNow = 1;
function scanLimits() {
  const root = document.documentElement;
  const k = Number(root.style.getPropertyValue("--scan-k")) || 1;
  const s = deskZoom * k;
  const top = $("lcd").getBoundingClientRect().top;
  const keys = [...document.querySelectorAll(".keys .key")];
  const bottom = keys.length ? Math.max(...keys.map((x) => x.getBoundingClientRect().bottom)) : top;
  const perScale = (bottom - top) / s; // the display, the sound line and the keys at 1x
  const byHeight = (root.clientHeight - 10 - top) / perScale;
  const app = $("app").getBoundingClientRect();
  const byWidth = (app.width - (24 + 18 + 480) * deskZoom) / 440;
  return { min: 1, max: Math.max(1, Math.floor(Math.min(byHeight, byWidth) * 100) / 100) };
}
function applyScan() {
  const root = document.documentElement, split = $("deskSplit");
  if (!document.body.classList.contains("desktop")) {
    root.style.removeProperty("--scan-k");
    return;
  }
  const want = typeof scanPref === "number" && Number.isFinite(scanPref) ? scanPref : deskZoom;
  // Twice: the first pass measures the scanner at its old size, the second checks the new one.
  for (let i = 0; i < 2; i++) {
    const { min, max } = scanLimits();
    scanNow = Math.min(max, Math.max(min, want));
    root.style.setProperty("--scan-k", (scanNow / deskZoom).toFixed(4));
    split.setAttribute("aria-valuemin", String(Math.round(min * 100)));
    split.setAttribute("aria-valuemax", String(Math.round(max * 100)));
  }
  split.setAttribute("aria-valuenow", String(Math.round(scanNow * 100)));
  split.setAttribute("aria-valuetext", scanPref == null ? `${Math.round(scanNow * 100)}% (automatic)` : `${Math.round(scanNow * 100)}%`);
}
function setScan(v, save) {
  scanPref = v;
  applyScan();
  if (v != null) scanPref = scanNow; // kept as it's shown, within what fits
  if (save) {
    if (scanPref == null) {
      try { localStorage.removeItem("ts.deskScan"); } catch {}
    } else pref.set("deskScan", Math.round(scanPref * 100) / 100);
  }
  dockSearch();
  scheduleDraw();
}
{
  const split = $("deskSplit");
  let drag = null;
  split.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    drag = { x: ev.clientX, s: scanNow };
    split.setPointerCapture(ev.pointerId);
    split.classList.add("dragging");
    document.body.classList.add("split-dragging");
  });
  split.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    setScan(drag.s + (ev.clientX - drag.x) / 440, false); // the scanner is 440px wide at 1x
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    split.classList.remove("dragging");
    document.body.classList.remove("split-dragging");
    setScan(scanPref, true);
  };
  split.addEventListener("pointerup", end);
  split.addEventListener("pointercancel", end);
  split.addEventListener("lostpointercapture", end);
  split.addEventListener("dblclick", () => setScan(null, true)); // back to the automatic size
  split.addEventListener("keydown", (ev) => {
    const step = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05 }[ev.key];
    if (step) setScan(scanNow + step, true);
    else if (ev.key === "Home") setScan(1, true);
    else if (ev.key === "End") setScan(99, true);
    else if (ev.key === "Enter" || ev.key === "Delete" || ev.key === "Backspace") setScan(null, true);
    else return;
    ev.preventDefault();
  });
}
// Search sits below the backlit display (beside it in landscape, where the history stays under the
// display), so the call playing stays in view. The display is covered only while the filters are
// open (and by the COLUMNS screen, which is a page of its own). The keys are under Search as before.
function dockSearch() {
  const open = !$("searchPanel").hidden;
  const docked = open && form.hidden;
  document.body.classList.toggle("search-docked", docked);
  const s = document.body.style;
  if (document.body.classList.contains("desktop")) {
    // Desktop: Search, Select TG, Settings and the other screens all open in the history's place in
    // the right-hand panel, so the display and keys stay in view and can be used.
    // The screens are drawn at the same zoom as the app, so their place is given in zoomed pixels.
    const h = document.querySelector(".history-wrap").getBoundingClientRect();
    const z = deskZoom;
    s.setProperty("--dock-top", `${(h.top / z).toFixed(2)}px`);
    s.setProperty("--dock-left", `${(h.left / z).toFixed(2)}px`);
    s.setProperty("--dock-right", `${((document.documentElement.clientWidth - h.right) / z).toFixed(2)}px`);
    s.setProperty("--dock-bottom", `${((document.documentElement.clientHeight - h.bottom) / z).toFixed(2)}px`);
    return;
  }
  if (!docked) return;
  const lcd = $("lcd").getBoundingClientRect();
  if (document.body.classList.contains("landscape")) {
    s.setProperty("--dock-top", `${Math.round(lcd.top)}px`);
    s.setProperty("--dock-left", `${Math.round(lcd.right + 10)}px`);
  } else {
    s.setProperty("--dock-top", `${Math.round(lcd.bottom + 8)}px`);
    s.setProperty("--dock-left", "0px");
  }
}
function cycleOrientation() {
  if (IS_IOS) {
    toast("iPhone doesn't let web apps lock rotation: use Rotation Lock in Control Center");
    return true;
  }
  orient = { portrait: "landscape", landscape: "auto", auto: "portrait" }[orient];
  if (orient === "auto" && !autoOk()) orient = "portrait";
  pref.set("orient2", orient);
  if (!IS_PHONE) {
    toast("Rotation lock works on phones only");
    return true;
  }
  (fullscreenOn ? applyOrientation() : rotateWithoutFullscreen()).then((ok) => toast(orient === "auto" ? "Rotation unlocked: follows the phone" : ok ? `Locked to ${orient}` : "This browser won't lock rotation here"));
  return true;
}
// Keeping the lock (1.1.0). Firefox on Android can drop a page's lock while it's full screen (its own
// media handling sets the rotation again, for one), and the app then turned with the phone though
// ROTATE said PORTRAIT or LANDSCAPE. So when the screen turns to the other way than ROTATE asks
// while the app is full screen, the lock is made again. At most once a second, so a browser that
// keeps refusing it isn't asked over and over. Where the lock holds (Chrome) this never comes up.
let relockAt = 0;
function keepLock() {
  if (!IS_PHONE || orient === "auto" || needsTapForLock) return;
  if (!(document.fullscreenElement || appFull())) return;
  const type = screen.orientation?.type ?? "";
  if (!type || type.startsWith(orient)) return;
  if (Date.now() - relockAt < 1000) return;
  relockAt = Date.now();
  lockNow(orient).catch(() => {}).finally(layout);
}
screen.orientation?.addEventListener?.("change", keepLock);
// ROTATE with Settings > Fullscreen off. Where the browser locks rotation without fullscreen (some
// installed apps), it just locks. Where it needs fullscreen, this ROTATE press goes fullscreen for
// the lock (the Fullscreen setting itself stays off), and turning ROTATE to AUTO leaves the
// fullscreen that ROTATE started. The back gesture also leaves it, which ends the lock until ROTATE
// is pressed again.
let rotateFull = false; // in fullscreen because ROTATE asked for it
async function rotateWithoutFullscreen() {
  if (orient === "auto") {
    await followPhone();
    if (rotateFull && document.fullscreenElement) {
      rotateFull = false;
      try {
        await document.exitFullscreen();
      } catch {
        /* already out */
      }
    }
    layout();
    return true;
  }
  try {
    await lockNow(orient);
    return true;
  } catch {
    // Refused without fullscreen: go fullscreen (the tap still counts), then lock.
    if (document.fullscreenElement || appFull()) return false; // already full screen: the lock itself was refused
    try {
      const el = document.documentElement;
      await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : Promise.resolve(el.webkitRequestFullscreen?.()));
      rotateFull = !!document.fullscreenElement;
      await lockNow(orient);
      return true;
    } catch {
      return false;
    } finally {
      layout();
    }
  }
}
// ---------- fitting the screen ----------
// The app is as tall as the window measured here (100dvh in the CSS is only the fallback). Coming
// back from another tab or app (the Blotter page, a call, the home screen) or going in or out of
// fullscreen, the browser's toolbars can still be sliding when the first event comes, and a height
// taken then could leave the bottom keys partly off the screen. So the height is taken again on
// every way back and once more a little later, when the toolbars have settled. While a typing box
// has focus nothing is changed, so the on-screen keyboard doesn't squeeze the app (the boxes make
// their own room as before).
function typing() {
  const a = document.activeElement;
  return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["range", "checkbox", "radio", "button"].includes(a.type)));
}
function fitHeight() {
  if (typing()) return;
  const vv = window.visualViewport;
  let h = innerHeight;
  // Not zoomed in: the visual viewport is the truest height, and it's never stale when innerHeight is.
  if (vv && Math.abs(vv.scale - 1) < 0.01 && vv.height > 0) h = Math.min(h, vv.height);
  h = Math.round(h);
  if (h > 0) document.documentElement.style.setProperty("--app-h", `${h}px`);
  // The page itself never scrolls; a scroll left over from the toolbars would push the keys down.
  if (scrollX || scrollY) scrollTo(0, 0);
}
let refitTimers = [];
function remeasure() {
  fitHeight();
  layout();
  refitTimers.forEach(clearTimeout);
  refitTimers = [250, 800, 1600].map((ms) =>
    setTimeout(() => {
      fitHeight();
      layout();
    }, ms)
  );
}
addEventListener("resize", remeasure);
screen.orientation?.addEventListener?.("change", remeasure);
window.visualViewport?.addEventListener("resize", () => {
  if (!typing()) remeasure();
});
addEventListener("focus", remeasure);
addEventListener("pageshow", remeasure);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") remeasure();
});
document.addEventListener("fullscreenchange", () => {
  // Leaving fullscreen (back gesture, switching apps) ends the lock: make it again on the next tap.
  if (!document.fullscreenElement && IS_PHONE && fullscreenOn) needsTapForLock = true;
  if (!document.fullscreenElement) rotateFull = false;
  remeasure();
});
document.addEventListener("webkitfullscreenchange", remeasure);
// Firefox on Android, full screen, turned to landscape: its resize and orientation events can come
// before the window has its new size, and none comes after, so the app kept the portrait layout in
// a landscape window and the keys sat over the display (1.1.0). The page's own size changing is
// watched as well, whatever the events say, and so is the orientation media query.
if (window.ResizeObserver) {
  let seen = "";
  new ResizeObserver(() => {
    const now = `${document.documentElement.clientWidth}x${document.documentElement.clientHeight}`;
    if (now === seen) return;
    seen = now;
    remeasure();
  }).observe(document.documentElement);
}
matchMedia("(orientation: landscape)").addEventListener?.("change", remeasure);
// A typing box closing: the keyboard is going away, so measure once it has.
document.addEventListener("focusout", (ev) => {
  const t = ev.target;
  if (t?.tagName === "TEXTAREA" || (t?.tagName === "INPUT" && !["range", "checkbox", "radio", "button"].includes(t.type))) setTimeout(() => !typing() && remeasure(), 300);
});

// ---------- background, lock screen, screen on ----------
// The anchor started on the first tap holds the lock-screen controls (player.js). If Android
// pauses it (screen off, another app's sound), it's started again at once.
function anchorWav() {
  // 30 s at 8 kHz, 16-bit mono, alternating ±1: about -90 dB, nothing anyone can hear, but not
  // the all-zero "silence" some browsers drop their media controls for. 30 s, because Chrome
  // only shows lock-screen controls for media at least 5 s long.
  const n = 8000 * 30;
  const b = new Uint8Array(44 + n * 2);
  const v = new DataView(b.buffer);
  const s = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i % 2 ? 1 : -1, true);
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
  // A pause while already paused carries on, as play does, in case a lock screen still shows ⏸.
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
  if (!("mediaSession" in navigator) || player.asleep) return; // idle: the card stays cleared (1.2.0)
  const r = scanner.display?.record;
  const key = r ? `${r.short_name}:${r.talkgroup}:${r.start_time}` : "";
  syncMsState();
  if (key === lastMeta) return;
  lastMeta = key;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: r ? tgName(r) : "TRP ScannerPro",
    artist: r ? `${systemLabel(r.short_name)}${tgTag(r) ? " · " + tgTag(r) : ""}` : "",
    album: "TRP ScannerPro",
    artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }],
  });
}
// The lock screen's play/pause button follows the app's PAUSE (1.2.1): paused shows ▶.
function syncMsState() {
  if (!("mediaSession" in navigator) || player.asleep) return;
  const want = scanner.paused ? "paused" : "playing";
  if (navigator.mediaSession.playbackState !== want) navigator.mediaSession.playbackState = want;
  player.holdAnchor(scanner.paused); // so Android's lock screen shows ▶ while paused
}
let lastPos = 0;
function updatePosition(t, total) {
  updateMediaSession();
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  if (Math.abs(t - lastPos) < 1 && t !== 0) return;
  lastPos = t;
  try {
    if (scanner.current && total > 0) navigator.mediaSession.setPositionState({ duration: total, position: Math.min(t, total), playbackRate: speed });
  } catch {
    /* duration not known yet */
  }
}

// ---------- menu ----------
function drawMenu() {
  $("volSlider").value = vol;
  rangeFill($("volSlider"));
  $("speedSlider").value = speed;
  rangeFill($("speedSlider"));
  $("beepsOpt").checked = !beeps; // "Key Beeps off": ticked means no beeps
  $("alertsOpt").checked = alertsOn;
  $("volKeysOffOpt").checked = volKeysOff;
  $("awakeOpt").checked = awake;
  $("backlightOffOpt").checked = backlightOff;
  $("backlightTimeoutOpt").value = backlightTimeout;
  $("backlightTimeoutOpt").disabled = backlightOff;
  $("nightOpt").checked = pref.get("night", false) === true;
  $("blotterUrl").value = blotterUrl;
  drawBlotterField(false);
  const canAwake = "wakeLock" in navigator && isSecureContext;
  $("awakeOpt").disabled = !canAwake;
  $("awakeNote").textContent = canAwake ? "" : "Keeping the screen on needs the app opened over https://. Not available on this address.";
  // Phones: a saved On/Off setting. Desktop: a button, since taps never go fullscreen there.
  $("fullscreenOptRow").hidden = !IS_PHONE || !CAN_FULL;
  $("fullscreenOpt").checked = fullscreenOn;
  $("fullscreenNote").hidden = !(IS_PHONE && CAN_FULL && appFull());
  $("fullscreenBtn").hidden = IS_PHONE || !CAN_FULL;
  $("fullscreenBtn").textContent = document.fullscreenElement ? "EXIT FULLSCREEN" : "FULLSCREEN";
  $("about").innerHTML = `TRP ScannerPro v${VERSION}<br>Recorder ${esc(rec.version ?? "—")} · ${rec.connected ? "connected" : "not connected"} · ${esc(rec.access ?? "")} access<br>Call store: ${rec.capabilities.includes("calls") ? "open" : "not open (search covers recent calls only)"}<br>Avoided this session: ${scanner.avoided.size}<br><br>Made for <a href="https://github.com/TrunkRecorder/trunk-recorder-pro" target="_blank" rel="noopener">Trunk Recorder Pro</a>. MIT license.<br><a href="https://github.com/MoonFire711/TRP-ScannerPro" target="_blank" rel="noopener">Source and updates on GitHub</a>`;
}
$("volSlider").addEventListener("input", (e) => setVol(Number(e.target.value)));
{
  const saved = pref.get("keyStyle", DEFAULT_KEY_STYLE);
  $("keyStyleOpt").value = keyStyleOf(saved);
}
$("keyStyleOpt").addEventListener("change", (e) => {
  const v = KEY_STYLES.includes(e.target.value) ? e.target.value : DEFAULT_KEY_STYLE;
  pref.set("keyStyle", v);
  applyKeyStyle(v);
});
$("beepsOpt").addEventListener("change", (e) => (beeps = !e.target.checked, pref.set("beeps", beeps)));
$("volKeysOffOpt").addEventListener("change", (e) => {
  volKeysOff = e.target.checked;
  pref.set("volKeysOff", volKeysOff);
  document.body.classList.toggle("vol-keys-off", volKeysOff);
});
$("awakeOpt").addEventListener("change", (e) => (awake = e.target.checked, pref.set("awake", awake), updateWakeLock()));
$("backlightOffOpt").checked = backlightOff;
$("backlightTimeoutOpt").disabled = backlightOff;
$("backlightOffOpt").addEventListener("change", (e) => setBacklightOff(e.target.checked));
$("nightOpt").addEventListener("change", (e) => setNight(e.target.checked));
$("fullscreenOpt").addEventListener("change", async (e) => {
  fullscreenOn = e.target.checked;
  pref.set("fullscreen", fullscreenOn);
  if (fullscreenOn) {
    dropAuto(); // AUTO isn't offered while Fullscreen is on
    scheduleDraw();
    // This tap counts: go fullscreen and lock now.
    if (!(await applyOrientation())) toast("This browser won't go fullscreen here");
  } else {
    needsTapForLock = false;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* already out */
    }
    // Keep ROTATE's lock where the browser allows it without fullscreen (an installed app).
    (orient === "auto" ? followPhone() : lockNow(orient)).catch(() => {});
    layout();
  }
});
$("fullscreenBtn").onclick = async () => {
  beep();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    toast("This browser won't go fullscreen here");
  }
  drawMenu();
};

// ---------- toast ----------
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- (no notes on this one) ----------
// Three quick taps on the display: cracked glass over a broken LCD, from where it was tapped.
// Two quick taps put it back. Calls, the backlight and everything else carry on as usual.
{
  const lcd = $("lcd");
  let taps = [];
  let cracked = null;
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
      const pts = [[px, py]];
      while (d < far) {
        const step = 8 + rnd() * 22;
        a += (rnd() - 0.5) * 0.5;
        px += Math.cos(a) * step;
        py += Math.sin(a) * step;
        d += step;
        pts.push([px, py]);
        if (pts.length === 2) rings[0].push([px, py]);
        if (pts.length === 4) rings[1].push([px, py]);
        // now and then a branch splits off
        if (rnd() < 0.12 && d > 20) {
          let ba = a + (rnd() < 0.5 ? 1 : -1) * (0.4 + rnd() * 0.6), bx = px, by = py;
          const b = [[bx, by]];
          for (let j = 0, n = 2 + Math.floor(rnd() * 4); j < n; j++) {
            ba += (rnd() - 0.5) * 0.5;
            bx += Math.cos(ba) * (6 + rnd() * 14);
            by += Math.sin(ba) * (6 + rnd() * 14);
            b.push([bx, by]);
          }
          lines.push([b, 0.8]);
        }
        if (d > far * (0.35 + rnd() * 0.65) && i % 3 === 2) break; // some cracks stop short
      }
      lines.push([pts, 1.3]);
    }
    for (const r of rings) if (r.length > 2) lines.push([[...r, r[0]], 0.9]);
    const path = (pts) => "M" + pts.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L");
    // The LCD behind: a dark bleed spreading from the hit, a smaller one off to the side, and a few
    // columns of dead and stuck pixels running the full height.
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
        <filter id="rough" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="${Math.floor(rnd() * 999)}"/><feDisplacementMap in="SourceGraphic" scale="38"/></filter>
      </defs>
      <g filter="url(#rough)">${blobs.map(([cx, cy, rx, ry, rot]) => `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(0)} ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="url(#ink)"/>`).join("")}</g>
      ${cols.map(([cx, cw, c, o]) => `<rect x="${cx}" y="0" width="${cw}" height="${h}" fill="${c}" opacity="${o.toFixed(2)}"/>`).join("")}
      <circle cx="${x}" cy="${y}" r="${(5 + rnd() * 4).toFixed(1)}" fill="rgba(0,0,0,.75)"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${lines.map(([p, sw]) => `<path d="${path(p)}" stroke="rgba(255,255,255,.35)" stroke-width="${(sw + 0.8).toFixed(1)}" transform="translate(.7 .7)"/>`).join("")}
        ${lines.map(([p, sw]) => `<path d="${path(p)}" stroke="rgba(0,0,0,.92)" stroke-width="${sw}"/>`).join("")}
      </g>`;
    // Ids are per crack, so a second display (none now) couldn't borrow them.
    const id = `c${Math.floor(rnd() * 1e9)}`;
    svg.innerHTML = svg.innerHTML.replaceAll('id="ink"', `id="${id}i"`).replaceAll("url(#ink)", `url(#${id}i)`).replaceAll('id="rough"', `id="${id}r"`).replaceAll("url(#rough)", `url(#${id}r)`);
    return svg;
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
  lcd.addEventListener("click", (ev) => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 700);
    taps.push(now);
    if (cracked && taps.length >= 2 && now - taps.at(-2) < 400) {
      cracked.remove();
      cracked = null;
      taps = [];
      ev.lcdRepaired = true; // not a double tap for the backlight
      return;
    }
    if (!cracked && taps.length >= 3 && now - taps.at(-3) < 700) {
      const r = lcd.getBoundingClientRect();
      const bw = lcd.clientLeft, bt = lcd.clientTop; // inside the border
      cracked = crack(Math.max(4, Math.min(lcd.clientWidth - 4, ev.clientX - r.left - bw)), Math.max(4, Math.min(lcd.clientHeight - 4, ev.clientY - r.top - bt)));
      lcd.append(cracked);
      crunch();
      taps = [];
    }
  });
}

// ---------- 1.1.0: alert tones, scan lists, unit names, settings backup ----------

// A press held 0.6 s on `sel` inside `box` calls onHold(element). Sliding (scrolling) isn't a
// hold, and the release after a hold taps nothing. Firefox on Android ends the touch at its own
// long-press point and sends "contextmenu": that counts as the hold too.
function onHold(box, sel, fn, scroller = null) {
  const HOLD_MS = 600;
  let timer = null, at = null, el = null, fired = false, swallow = false;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    el = null;
  };
  const fire = () => {
    timer = null;
    if (!el) return;
    fired = true;
    swallow = true;
    navigator.vibrate?.(40);
    fn(el);
  };
  const start = (ev, x, y) => {
    const t = ev.target.closest?.(sel);
    if (!t || !box.contains(t)) return;
    clearTimeout(timer);
    el = t;
    at = { x, y };
    fired = false;
    swallow = false;
    timer = setTimeout(fire, HOLD_MS);
  };
  const move = (x, y) => timer && Math.hypot(x - at.x, y - at.y) > 10 && cancel();
  const released = () => setTimeout(() => (swallow = false), 300);
  box.addEventListener("touchstart", (ev) => (ev.touches.length === 1 ? start(ev, ev.touches[0].clientX, ev.touches[0].clientY) : cancel()), { passive: true });
  box.addEventListener("touchmove", (ev) => move(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
  for (const e of ["touchend", "touchcancel"]) box.addEventListener(e, (ev) => {
    if (timer) cancel();
    else if (fired) {
      if (ev.cancelable) ev.preventDefault();
      released();
    }
  });
  box.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && ev.button === 0 && start(ev, ev.clientX, ev.clientY));
  box.addEventListener("pointermove", (ev) => ev.pointerType !== "touch" && move(ev.clientX, ev.clientY));
  box.addEventListener("pointerup", (ev) => {
    if (ev.pointerType === "touch") return;
    if (timer) cancel();
    else if (fired) released();
  });
  scroller?.addEventListener("scroll", () => timer && cancel(), { passive: true });
  box.addEventListener("contextmenu", (ev) => {
    if (!ev.target.closest?.(sel)) return;
    ev.preventDefault();
    if (timer && !fired) {
      clearTimeout(timer);
      fire();
    }
  });
  document.addEventListener("click", (ev) => {
    if (!swallow || !box.contains(ev.target)) return;
    swallow = false;
    ev.stopImmediatePropagation();
    ev.preventDefault();
  }, { capture: true });
}

// The small box: one at a time, over whatever is open. ✕-less: its own buttons close it, and so do
// a tap outside it and the back gesture (which leaves the screen under it open).
let sheetState = null;
let sheetPop = false; // the box closed by its own button: the back that takes its entry away does nothing else
// A box opened by a hold appears under the finger (or mouse) still pressing: the release that ends
// the hold mustn't press whatever button of the box is under it (a tone, say). So the box takes no
// click until a new press starts in it (or a key, for the keyboard).
let sheetArmed = false;
for (const t of ["pointerdown", "touchstart", "keydown"]) $("sheet").addEventListener(t, () => (sheetArmed = true), { capture: true, passive: true });
function openSheet(title, html, onClick) {
  $("sheetTitle").textContent = title;
  $("sheetBody").innerHTML = html;
  sheetArmed = false;
  $("sheet").onclick = (ev) => {
    if (!sheetArmed) return;
    if (ev.target === $("sheet")) return closeSheet();
    onClick?.(ev);
  };
  if ($("sheet").hidden) {
    sheetState = history.state;
    history.pushState({ ...(history.state ?? {}), sheet: true }, "");
  }
  $("sheet").hidden = false;
}
function closeSheet(fromBack = false) {
  if ($("sheet").hidden) return;
  $("sheet").hidden = true;
  $("sheetBody").innerHTML = "";
  if (tgRenamed) afterTgRename();
  if (!fromBack && history.state?.sheet) {
    sheetPop = true;
    history.back();
  }
}
// Back with the box open closes only the box (runs before the panels' own back handling).
addEventListener("popstate", (ev) => {
  if (sheetPop) {
    sheetPop = false;
    ev.stopImmediatePropagation();
    return;
  }
  if ($("sheet").hidden) return;
  ev.stopImmediatePropagation();
  closeSheet(true);
  history.replaceState(sheetState, "");
}, { capture: true });

const toneChoices = (cur) =>
  `<div class="choices">${[["", "Off"], ...Object.entries(TONES)].map(([v, t]) => `<button type="button" class="choice${(cur || "") === v ? " on" : ""}" data-tone="${v}">${t}</button>`).join("")}</div>`;
// The flag choices (1.2.2): Off and the colors, each with its flag.
const flagChoices = (cur) =>
  `<div class="choices flag-choices">${[["", "Off"], ...Object.entries(FLAGS)].map(([v, t]) => `<button type="button" class="choice${flagOf(cur) === v ? " on" : ""}" data-flag="${v}">${flagHtml(v)}${t}</button>`).join("")}</div>`;
const markFlag = (v) => $("sheetBody").querySelectorAll("[data-flag]").forEach((b) => b.classList.toggle("on", b.dataset.flag === v));
const markTone = (v) => $("sheetBody").querySelectorAll("[data-tone]").forEach((b) => b.classList.toggle("on", b.dataset.tone === v));

// Select TG: a talkgroup held names it (1.2.0) and picks its alert tone.
function tgByKey(k) {
  for (const list of allTalkgroups(false).values()) for (const t of list) if (t.key === k) return t;
  return null;
}
function pickTgAlert(btn) {
  const k = btn.dataset.tg;
  const t = tgByKey(k);
  const theirs = t?.recorderTag || "";
  const name = t?.alphaTag || `TG ${k.split(":").pop()}`;
  // No beep as it opens (the hold buzzes): the only sound in this box is a tone picked in it, so a
  // beep can't be taken for a tone that's set (1.1.0). The NAME box isn't focused, so no keyboard
  // comes up; what's typed is kept as it's typed, and an empty box puts the recorder's name back.
  openSheet(name, `<div class="sheet-tg" data-tg="${esc(k)}"><p class="sub">${esc(systemLabel(k.split(":")[0]))} · TG ${esc(k.split(":").pop())}${theirs ? ` · recorder's name: ${esc(theirs)}` : ""}</p>
    <label class="field" for="tgNameBox">NAME</label><input type="text" id="tgNameBox" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(myTgName(k))}" placeholder="${esc(theirs || "Name this talkgroup")}">
    <label class="field">ALERT TONE</label><p class="sub">A tone plays just before its calls.</p>${toneChoices(alertTgs[k])}
    <label class="field">FLAG</label><p class="sub">A flag before its name in the history and Search, and on the display.</p>${flagChoices(tgFlags[k])}<div class="row-btns"><button type="button" class="small-key" data-done>DONE</button></div></div>`, (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.done !== undefined) return closeSheet();
    if (b.dataset.flag !== undefined) {
      setTgFlag(k, b.dataset.flag);
      markFlag(flagOf(b.dataset.flag));
      beep(!!b.dataset.flag);
      drawTalkgroups(); // the line's flag mark (1.2.2), like its bell
      return;
    }
    if (b.dataset.tone === undefined) return;
    setTgAlert(k, b.dataset.tone);
    markTone(b.dataset.tone);
    if (b.dataset.tone) playTone(b.dataset.tone);
    else beep(false);
    drawTalkgroups();
  });
}
onHold($("tgList"), ".tg-btn", pickTgAlert, $("tgList"));
$("sheetBody").addEventListener("input", (ev) => {
  if (ev.target.id !== "tgNameBox") return;
  const k = ev.target.closest(".sheet-tg")?.dataset.tg;
  if (!k) return;
  setTgName(k, ev.target.value);
  tgRenamed = k; // the list is redrawn when the box closes, not while typing (it may move the line)
});
// A talkgroup renamed: once its box closes (DONE, back or a tap outside), the list is redrawn in
// the new order and scrolled so that talkgroup sits in the middle of it again.
let tgRenamed = null;
function afterTgRename() {
  const k = tgRenamed;
  tgRenamed = null;
  if (!k || $("selectPanel").hidden) return;
  drawTalkgroups();
  const btn = [...$("tgList").querySelectorAll(".tg-btn")].find((b) => b.dataset.tg === k);
  centerRow($("tgList"), btn);
}
$("sheetBody").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && ev.target.id === "tgNameBox") ev.target.blur();
});
$("alertsOpt").addEventListener("change", (e) => {
  alertsOn = e.target.checked;
  pref.set("alertsOn", alertsOn);
});

// ---- scan lists (Select TG > LISTS) ----
// A list is a name and the talkgroups on in it. Loading one turns exactly those on; while it's
// loaded, talkgroups heard for the first time come in off. Nothing is saved into a list unless
// SAVE AS or UPDATE is pressed; a list changed since it was loaded shows a *.
let scanLists = (Array.isArray(pref.get("scanLists", [])) ? pref.get("scanLists", []) : []).filter((l) => l && typeof l.name === "string" && Array.isArray(l.on));
let scanListName = pref.get("scanListName", null);
const knownKeys = () => [...allTalkgroups(true).values()].flat().map((t) => t.key);
function talkgroupsOff() {
  if (!scanner.only) return scanner.disabled.size;
  return knownKeys().filter((k) => !scanner.only.has(k)).length;
}
function saveLists() {
  pref.set("scanLists", scanLists);
  pref.set("scanListName", scanListName);
}
function loadedList() {
  if (!scanner.only) return null; // ALL ON (or SELECT TG held) left the list
  return scanLists.find((l) => l.name === scanListName) ?? null;
}
function listChanged(l) {
  const on = new Set(l.on);
  return on.size !== scanner.only.size || [...on].some((k) => !scanner.only.has(k));
}
function drawListName() {
  const l = loadedList();
  $("listName").textContent = l ? `${l.name}${listChanged(l) ? " *" : ""}` : "";
}
function currentOn() {
  return scanner.only ? [...scanner.only] : knownKeys().filter((k) => scanner.isEnabled(k));
}
function drawLists() {
  const l = loadedList();
  const rows = scanLists
    .map((x, i) => {
      const here = x === l;
      return `<div class="list-row${here ? " loaded" : ""}"><button type="button" class="pick" data-load="${i}"><b>${esc(x.name)}${here && listChanged(x) ? " *" : ""}</b><span>${x.on.length} talkgroups${here ? " · loaded" : ""}</span></button><button type="button" class="small-key" data-update="${i}">UPDATE</button><button type="button" class="small-key" data-rename="${i}">RENAME</button><button type="button" class="small-key" data-del="${i}">DELETE</button></div>`;
    })
    .join("");
  const none = `<div class="list-row${l ? "" : " loaded"}"><button type="button" class="pick" data-none><b>No list</b><span>${l ? "Keep these talkgroups on; new ones come in on" : "Loaded · new talkgroups come in on"}</span></button></div>`;
  return `<p class="sub">Tap a list to load it. While one is loaded, talkgroups heard for the first time come in off.</p>${rows || `<p class="sub">No lists yet.</p>`}${none}<div class="save-as"><input type="text" id="listNew" maxlength="30" placeholder="New list name" autocomplete="off" enterkeyhint="done"><button type="button" class="small-key" data-save>SAVE AS</button></div><div class="row-btns"><button type="button" class="small-key" data-done>DONE</button></div>`;
}
function listsChanged() {
  saveLists();
  drawListName();
  if (!$("selectPanel").hidden) drawTalkgroups();
  $("sheetBody").innerHTML = drawLists();
}
function openLists() {
  beep();
  openSheet("Scan lists", drawLists(), (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.done !== undefined) return closeSheet();
    if (d.load !== undefined) {
      const x = scanLists[Number(d.load)];
      scanner.setSelection(x.on);
      scanListName = x.name;
      beep();
      toast(`Scan list: ${x.name}`);
    } else if (d.none !== undefined) {
      const on = new Set(currentOn());
      scanner.setSelection(null, knownKeys().filter((k) => !on.has(k)));
      scanListName = null;
      beep();
      toast("No scan list: new talkgroups come in on");
    } else if (d.update !== undefined) {
      const x = scanLists[Number(d.update)];
      x.on = currentOn();
      if (!scanner.only) scanner.setSelection(x.on);
      scanListName = x.name;
      beep();
      toast(`Saved into ${x.name}`);
    } else if (d.rename !== undefined) {
      const x = scanLists[Number(d.rename)];
      const name = prompt("New name for this list", x.name)?.trim().slice(0, 30);
      if (!name || name === x.name) return;
      if (scanLists.some((y) => y.name === name)) return toast("There's already a list with that name");
      if (scanListName === x.name) scanListName = name;
      x.name = name;
      beep();
    } else if (d.del !== undefined) {
      const x = scanLists[Number(d.del)];
      if (!confirm(`Delete the list "${x.name}"? The talkgroups on now stay on.`)) return;
      scanLists.splice(Number(d.del), 1);
      if (scanListName === x.name) {
        const on = new Set(currentOn());
        scanner.setSelection(null, knownKeys().filter((k) => !on.has(k)));
        scanListName = null;
      }
      beep(false);
    } else if (d.save !== undefined) {
      const name = $("listNew").value.trim().slice(0, 30);
      if (!name) return toast("Type a name for the list first");
      const on = currentOn();
      const have = scanLists.find((y) => y.name === name);
      if (have && !confirm(`Replace the list "${name}" with the talkgroups on now?`)) return;
      if (have) have.on = on;
      else scanLists.push({ name, on });
      scanner.setSelection(on);
      scanListName = name;
      beep();
      toast(`Saved and loaded: ${name}`);
    } else return;
    listsChanged();
  });
  $("sheetBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "listNew") ev.target.blur();
  });
}
$("tgLists").onclick = openLists;

// ---- unit names ----
function editUnit(sys, uid) {
  const u = myUnit(sys, uid) ?? {};
  const theirs = rec.unitName(sys, uid) || "";
  let tone = u.alert ?? "";
  let flag = flagOf(u.flag);
  openSheet(`Unit ${uid}`, `<p class="sub">${esc(systemLabel(sys))}${theirs ? ` · recorder's name: ${esc(theirs)}` : " · no name from the recorder"}</p>
    <label class="field" for="unitNameBox">NAME</label><input type="text" id="unitNameBox" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(u.name ?? "")}" placeholder="${esc(theirs || "Name this radio")}">
    <label class="field">ALERT TONE</label>${toneChoices(tone)}
    <label class="field">FLAG</label>${flagChoices(flag)}
    <div class="row-btns"><button type="button" class="small-key" data-clear>CLEAR</button><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key" data-save>SAVE</button></div>`, (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.tone !== undefined) {
      tone = b.dataset.tone;
      markTone(tone);
      if (tone) playTone(tone);
      else beep(false);
    } else if (b.dataset.flag !== undefined) {
      flag = flagOf(b.dataset.flag);
      markFlag(flag);
      beep(!!flag);
    } else if (b.dataset.cancel !== undefined) closeSheet();
    else if (b.dataset.clear !== undefined) {
      setUnit(sys, uid, {});
      beep(false);
      toast(`Unit ${uid}: your name, alert and flag removed`);
      closeSheet();
      drawUnits();
    } else if (b.dataset.save !== undefined) {
      setUnit(sys, uid, { name: $("unitNameBox").value, alert: tone, flag });
      beep();
      toast(myUnit(sys, uid) ? `Unit ${uid} saved` : `Unit ${uid}: nothing set`);
      closeSheet();
      drawUnits();
    }
  });
  $("sheetBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "unitNameBox") ev.target.blur();
  });
}
$("lcd").addEventListener("click", tapGlow); // a hold's release click is swallowed by onHold
// The display held: name the unit talking (the one on the display's unit line).
onHold($("lcd"), "#lcd", () => {
  if (egg) return;
  if (keysLocked) return beep(false);
  const r = scanner.display?.record;
  const u = r && (currentUnit(r, scanner.position) ?? { src: r.src });
  if (!u || !(u.src > 0)) {
    beep(false);
    toast("No radio ID on the display");
    return;
  }
  editUnit(r.short_name ?? "", u.src); // no beep: see pickTgAlert
});
// Settings > UNIT NAMES: every name and unit alert set on this phone, by system and ID.
// A radio with only a tone set shows its own name: the recorder's, else the tag it had on a recent
// call (as the display showed it), else "Unit 1234". That's for the list only, and isn't saved as a
// name of yours (1.1.0).
function ownUnitName(sys, uid) {
  const theirs = rec.unitName(sys, uid);
  if (theirs) return theirs;
  for (let i = rec.history.length - 1; i >= 0; i--) {
    const r = rec.history[i]?.record ?? rec.history[i];
    if (r?.short_name !== sys) continue;
    const tag = r.srcList?.find((x) => x.src === uid && x.tag)?.tag;
    if (tag) return tag;
  }
  return `Unit ${uid}`;
}
function drawUnits() {
  if ($("unitsPanel").hidden) return;
  const all = Object.entries(units)
    .map(([k, v]) => {
      const i = k.lastIndexOf(":");
      return { sys: k.slice(0, i), uid: Number(k.slice(i + 1)), ...v };
    })
    .sort((a, b) => a.sys.localeCompare(b.sys) || a.uid - b.uid);
  $("unitList").innerHTML = all.length
    ? all.map((u) => `<div class="list-row"><button type="button" class="pick" data-edit="${esc(unitKey(u.sys, u.uid))}"><b>${esc(u.name || ownUnitName(u.sys, u.uid))} <small>${u.alert ? `🔔 ${esc(TONES[u.alert] ?? "")}` : ""}${flagOf(u.flag) ? `${u.alert ? " " : ""}<i class="flagmark" title="${FLAGS[u.flag]} flag">${flagHtml(u.flag)}</i>` : ""}</small></b><span>${esc(systemLabel(u.sys))} · ${u.uid}</span></button><button type="button" class="small-key" data-edit="${esc(unitKey(u.sys, u.uid))}">EDIT</button><button type="button" class="small-key" data-del="${esc(unitKey(u.sys, u.uid))}">DELETE</button></div>`).join("")
    : `<p class="panel-note">No unit names yet.</p>`;
}
$("unitList").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  const k = b.dataset.edit ?? b.dataset.del;
  const i = k.lastIndexOf(":");
  const sys = k.slice(0, i), uid = Number(k.slice(i + 1));
  if (b.dataset.edit) {
    beep();
    editUnit(sys, uid);
  } else if (confirm(`Remove your name${units[k]?.alert ? " and alert" : ""} for unit ${uid}?`)) {
    setUnit(sys, uid, {});
    beep(false);
    drawUnits();
  }
});
$("unitAddBtn").onclick = () => {
  const uid = Number($("unitAddId").value.trim());
  if (!Number.isInteger(uid) || uid <= 0) {
    beep(false);
    return toast("Type the unit's ID (a number)");
  }
  $("unitAddId").value = "";
  beep();
  editUnit($("unitAddSys").value, uid);
};
$("unitAddId").addEventListener("keydown", (ev) => ev.key === "Enter" && $("unitAddBtn").click());
// A page of its own, on top of Settings; ✕ or back returns to Settings.
$("unitsBtn").onclick = () => {
  beep();
  history.replaceState({ panel: "menuPanel", units: true }, "");
  history.pushState({ panel: "unitsPanel" }, "");
  const sys = systemShortNames();
  $("unitAddSys").innerHTML = sys.map((s) => `<option value="${esc(s)}">${esc(systemLabel(s))}</option>`).join("");
  $("menuPanel").hidden = true;
  $("unitsPanel").hidden = false;
  $("unitsPanel").querySelector(".panel-body").scrollTop = 0;
  drawUnits();
};

// ---- Settings backup (BACKUP SETTINGS / RESTORE SETTINGS) ----
// One .json file with every setting kept in this browser (the ts.* entries), except the usage
// stats. Restore takes only the settings it knows, each checked, and asks before replacing.
const BACKUP_KEYS = {
  awake: "boolean", backlightOff: "boolean", beeps: "boolean", alertsOn: "boolean", fullscreen: "boolean", keysLocked: "boolean", night: "boolean", volKeysOff: "boolean",
  vol: "number", speed: "number", backlightTimeout: "string", keyStyle: "string", orient2: "string", scrollSpeed: "string", blotterUrl: "string", scanListName: "string?",
  keyOrder: "array", tgCollapsed: "array", disabled: "array", only: "array?", scanLists: "array", "cols.still": "array", "cols.strip": "array", "cols.history": "array", "cols.desk.still": "array", "cols.desk.history": "array", deskScan: "number?",
  heard: "object", retroLcd: "string", alertTgs: "object", unitNames: "object", tgNames: "object", tgFlags: "object", autoplay: "boolean",
};
const typeOk = (v, t) => {
  if (t.endsWith("?") && v === null) return true;
  t = t.replace("?", "");
  if (t === "array") return Array.isArray(v);
  if (t === "object") return !!v && typeof v === "object" && !Array.isArray(v);
  if (t === "number") return typeof v === "number" && Number.isFinite(v);
  return typeof v === t;
};
$("backupBtn").onclick = () => {
  beep();
  const settings = {};
  for (const k of Object.keys(BACKUP_KEYS)) {
    try {
      const raw = localStorage.getItem(`ts.${k}`);
      if (raw !== null) settings[k] = JSON.parse(raw);
    } catch {
      /* unreadable: left out */
    }
  }
  const d = new Date();
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`; // local time, no colons
  const file = { app: "TRP ScannerPro", kind: "settings", version: VERSION, saved: d.toISOString(), settings };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  a.download = `ScannerPro-backup-${stamp}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast("Settings saved to a file");
};
$("restoreBtn").onclick = () => {
  beep();
  $("restoreFile").value = "";
  $("restoreFile").click();
};
$("restoreFile").addEventListener("change", async () => {
  const f = $("restoreFile").files?.[0];
  $("restoreFile").value = ""; // the same file can be picked again
  if (!f) return;
  let data = null;
  try {
    if (f.size > 2_000_000) throw new Error("too big");
    data = JSON.parse(await f.text());
  } catch {
    data = null;
  }
  if (!data || data.app !== "TRP ScannerPro" || data.kind !== "settings" || !typeOk(data.settings, "object")) {
    beep(false);
    toast("That isn't a TRP ScannerPro settings file");
    return;
  }
  const take = {};
  for (const [k, v] of Object.entries(data.settings)) {
    if (!Object.hasOwn(BACKUP_KEYS, k) || !typeOk(v, BACKUP_KEYS[k])) continue;
    if (k === "blotterUrl") {
      const u = blotterUrlOf(v);
      if (v && !u) continue; // the same check as the Settings box
      take[k] = u;
    } else take[k] = v;
  }
  const n = Object.keys(take).length;
  if (!n) {
    beep(false);
    toast("Nothing in that file this app can use");
    return;
  }
  const what = [
    `${n} settings`,
    take.scanLists?.length ? `${take.scanLists.length} scan lists` : "",
    take.unitNames ? `${Object.keys(take.unitNames).length} unit names` : "",
    take.tgNames ? `${Object.keys(take.tgNames).length} talkgroup names` : "",
    take.tgFlags ? `${Object.keys(take.tgFlags).length} talkgroup flags` : "",
    take.disabled || take.only ? "Select TG choices" : "",
  ].filter(Boolean).join(", ");
  if (!confirm(`Restore from ${data.saved ? new Date(data.saved).toLocaleString() : "this file"}?\n\n${what}.\n\nReplace my settings? The app will restart.`)) return;
  for (const k of Object.keys(BACKUP_KEYS)) {
    try {
      localStorage.removeItem(`ts.${k}`);
    } catch {
      /* private mode */
    }
  }
  for (const [k, v] of Object.entries(take)) pref.set(k, v);
  location.reload();
});

// Settings > RESET APP (1.1.0): everything this app keeps in the browser goes (every "ts." entry:
// settings, Select TG choices, avoids, scan lists, alert tones, unit names, the BLOTTER URL, button
// layout, columns, usage stats), after a box that says so and offers RESET or CANCEL. Then the app
// starts again as on a first install, on the main screen. The recorder's recordings aren't touched.
function resetApp() {
  unitDirDirty = false; // the saved radio names aren't written back as the page closes
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith("ts.")) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* private mode */
  }
  location.replace(location.pathname + location.search); // a fresh start on the main screen
}
$("resetAppBtn").onclick = () => {
  beep();
  openSheet(
    "Reset the app?",
    `<p class="sub">Everything you've set in this app on this ${IS_PHONE ? "phone" : "device"} goes back to the way it was when first installed: all settings, Select TG choices and avoids, scan lists, alert tones, unit names, the BLOTTER URL, the button layout, the columns and the usage stats. This can't be undone, so tap BACKUP SETTINGS first if you may want them back. The recordings on the recorder aren't touched. The app restarts.</p><div class="row-btns"><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key danger" data-reset>RESET</button></div>`,
    (ev) => {
      if (ev.target.closest("[data-cancel]")) {
        beep();
        closeSheet();
      } else if (ev.target.closest("[data-reset]")) {
        beep();
        resetApp();
      }
    }
  );
};

// ---------- opening ----------
// The app opens straight into the scanner with LIVE FEED off. The first tap (on LIVE FEED or
// anything else) is what browsers need before they allow sound and the portrait lock.
function firstTouch(ev) {
  // Fullscreen first: it must be the first thing a tap asks for.
  if (needsTapForLock && !ev?.target?.closest?.('[data-act="orient"], #fullscreenOptRow')) applyOrientation(); // ROTATE and Fullscreen make their own
  if (!player.unlocked) scanner.start();
  actx = player.ctx; // key beeps share the stream's audio context
  lastTouch = Date.now();
  if (player.asleep) player.wakeBeeps(); // idle: Web Audio alone, for the key beep
  scanner.nudge();
  updateWakeLock();
}
document.addEventListener("click", firstTouch, true);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") scanner.nudge();
});

// ---------- idle (1.2.0) ----------
// With LIVE FEED off and nothing playing or waiting to play (scanner.idle), the app lets go of its
// audio while it's out of view (another app, Home, Back, the screen off): at once when it goes, or
// as soon as the last call ends if it was still playing there. The stream sleeps (the silent anchor
// unloaded, Web Audio suspended), the lock-screen card and its buttons are cleared and the app
// disconnects from the recorder, so the phone no longer shows it as playing. Back in view, it
// reconnects (the recorder sends its recent calls again, so the history and Search catch up; with
// LIVE FEED off nothing is queued from them, as before) and the stream starts again, so while the
// app is open everything is as it was before 1.2.0. A tap that plays something, or turns LIVE FEED
// or PAUSE on, also wakes it (the engine does, inside that tap).
// (A first build let go after 5 s idle with the app open too; pausing and restarting the stream
// while open made Android close the Home Screen app on Back with LIVE FEED on afterwards.)
let lastTouch = 0;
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
});
function checkIdle() {
  if (!player.unlocked) return;
  const hidden = document.visibilityState === "hidden";
  if (hidden && scanner.idle) {
    player.sleep();
    park();
  } else if (!hidden || !scanner.idle) {
    unpark();
    if (player.asleep && (!hidden || !scanner.idle)) player.wake();
  }
  // Out of view and not idle (LIVE FEED on, or something playing or waiting): the keep-alive tone,
  // so Chrome on Android doesn't freeze the app between calls (1.2.1). Not on iPhone, which has no
  // such freezing (it pauses web apps out of view whatever they play).
  player.keepAlive(hidden && !scanner.idle && !IS_IOS);
}
setInterval(checkIdle, 1000);
// 12:00 AM with the app on screen: the backlight flickers, then a line for 10 s. Once a night;
// not with Screen backlight off or over the boot screen. A tap on the display ends it.
let nightDone = "";
let nightTimers = [];
function endNight() {
  for (const t of nightTimers) clearTimeout(t);
  nightTimers = [];
  $("lcd").classList.remove("glitch");
  $("lcdMsg").hidden = true;
  nightMsgUntil = 0;
  draw();
}
function checkNight() {
  const d = new Date();
  if (d.getHours() !== 0 || d.getMinutes() !== 0 || nightDone === ymd(d)) return;
  if (document.visibilityState !== "visible" || backlightOff || egg) return;
  nightDone = ymd(d);
  const GLITCH_MS = 2400, SHOW_MS = 10000;
  nightMsgUntil = Date.now() + GLITCH_MS + SHOW_MS + 100;
  $("lcd").classList.add("glitch");
  draw();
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
  nightTimers.push(setTimeout(endNight, GLITCH_MS + SHOW_MS));
}
setInterval(checkNight, 1000);
$("lcd").addEventListener("click", () => {
  if (nightTimers.length) endNight();
});
document.addEventListener("visibilitychange", checkIdle);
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
let lastTap = { i: -1, t: 0 };
$("history").addEventListener("click", (ev) => {
  const tr = ev.target.closest("tr[data-i]");
  if (!tr) return;
  const i = Number(tr.dataset.i);
  const now = Date.now();
  if (lastTap.i === i && now - lastTap.t < 450) {
    // LIVE FEED on: then on through the newer lines, the queue and live. Off: that one call only.
    if (scanner.playHistory(i, { run: scanner.liveFeed })) beep();
    lastTap = { i: -1, t: 0 };
  } else lastTap = { i, t: now };
});

// Back button / back swipe closes the panel that's open, instead of leaving the app.
// ---------- Button Layout ----------
// The keys' order is the grid's order. A custom order is saved in this browser only (localStorage),
// as a list of the keys' data-act names; each key keeps its own tap, hold and light wherever it sits.
const keysNav = document.querySelector(".keys");
const keyEls = () => [...keysNav.querySelectorAll(":scope > .key")];
const DEFAULT_ORDER = keyEls().map((k) => k.dataset.act);
function applyKeyOrder(order) {
  const byAct = new Map(keyEls().map((k) => [k.dataset.act, k]));
  for (const a of order) keysNav.append(byAct.get(a));
}
function savedKeyOrder() {
  const o = pref.get("keyOrder", null);
  const ok = Array.isArray(o) && o.length === DEFAULT_ORDER.length && DEFAULT_ORDER.every((a) => o.includes(a));
  return ok ? o : DEFAULT_ORDER;
}
applyKeyOrder(savedKeyOrder());

let layoutEditing = false;
let layoutBefore = null; // the order when editing started, put back by CANCEL or back
// Slide every key from where it was to where the DOM now puts it (FLIP).
function slideKeys(change, ms = 260, skip = null) {
  const before = new Map(keyEls().map((k) => [k, k.getBoundingClientRect()]));
  change();
  for (const k of keyEls()) {
    if (k === skip) continue;
    const a = before.get(k), b = k.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (dx || dy) k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ms, easing: "ease-out" });
  }
}
function startLayout() {
  beep();
  $("menuPanel").hidden = true;
  history.replaceState({ panel: "layout" }, ""); // back (or CANCEL / SAVE) leaves the editor
  layoutBefore = keyEls().map((k) => k.dataset.act);
  layoutEditing = true;
  document.body.classList.add("layout-edit");
}
function endLayout(save) {
  if (!layoutEditing) return;
  dropDrag(false);
  layoutEditing = false;
  document.body.classList.remove("layout-edit");
  const order = keyEls().map((k) => k.dataset.act);
  if (save) {
    if (order.join() === DEFAULT_ORDER.join()) {
      try { localStorage.removeItem("ts.keyOrder"); } catch { /* private mode */ }
    } else pref.set("keyOrder", order);
    toast("Button layout saved");
  } else applyKeyOrder(layoutBefore);
  // SAVE or CANCEL: take the editor's history entry away too, the same as ✕ does for the panels.
  // (Before 1.0.0 it was left behind, so the next back did nothing and a second back was needed to
  // leave the app.) When back ended the editor, the entry is already gone.
  if (history.state?.panel === "layout") history.back();
  scheduleDraw();
}
$("layoutBtn").onclick = startLayout;
$("layoutSave").onclick = () => (beep(true), endLayout(true));
$("layoutCancel").onclick = () => (beep(), endLayout(false));
$("layoutDefault").onclick = () => {
  beep();
  dropDrag(false);
  slideKeys(() => applyKeyOrder(DEFAULT_ORDER), 450);
};

// Dragging: hold a key (0.4 s) to pick it up; it follows the finger. Resting over another key
// for half a second slides that key into the picked-up key's place; letting go over a key swaps them at
// once; letting go anywhere else puts the key back in its place.
const LIFT_MS = 400, HOVER_MS = 500;
let drag = null; // { key, id, x0, y0, liftTimer, lifted, over, hoverTimer }
function slotOf(k) { return { x: k.offsetLeft, y: k.offsetTop }; }
function keyUnder(x, y) {
  return keyEls().find((k) => {
    if (k === drag?.key) return false;
    const r = k.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}
function swapWith(other) {
  const k = drag.key;
  slideKeys(() => {
    const mark = document.createElement("i");
    k.replaceWith(mark);
    other.replaceWith(k);
    mark.replaceWith(other);
  }, 260, k);
  navigator.vibrate?.(15);
}
function followPointer(x, y) {
  const s = slotOf(drag.key);
  drag.key.style.transform = `translate(${x - drag.grabX - s.x}px, ${y - drag.grabY - s.y}px) scale(1.06)`;
}
function dropDrag(swap = true) {
  if (!drag) return;
  clearTimeout(drag.liftTimer);
  clearTimeout(drag.hoverTimer);
  const { key, lifted, over } = drag;
  if (lifted) {
    if (swap && over) swapWith(over);
    const from = key.style.transform;
    key.style.transform = "";
    key.classList.remove("dragging");
    if (from) key.animate([{ transform: from }, { transform: "none" }], { duration: 200, easing: "ease-out" });
  }
  drag = null;
}
const navPoint = (cx, cy) => {
  const r = keysNav.getBoundingClientRect();
  return { x: cx - r.left, y: cy - r.top };
};
function dragStart(key, cx, cy) {
  if (!key || drag) return;
  const p = navPoint(cx, cy), s = slotOf(key);
  drag = { key, grabX: p.x - s.x, grabY: p.y - s.y, startX: cx, startY: cy, lifted: false, over: null };
  drag.liftTimer = setTimeout(() => {
    if (!drag) return;
    drag.lifted = true;
    key.classList.add("dragging");
    beep();
    navigator.vibrate?.(30);
  }, LIFT_MS);
}
function dragMove(cx, cy) {
  if (!drag) return;
  if (!drag.lifted) {
    // Moving well before the hold time is up isn't a hold: forget it.
    if (Math.hypot(cx - drag.startX, cy - drag.startY) > 12) dropDrag(false);
    return;
  }
  const p = navPoint(cx, cy);
  followPointer(p.x, p.y);
  const over = keyUnder(cx, cy) ?? null;
  if (over === drag.over) return;
  drag.over?.classList.remove("swap-target");
  clearTimeout(drag.hoverTimer);
  drag.over = over;
  if (!over) return;
  over.classList.add("swap-target");
  drag.hoverTimer = setTimeout(() => {
    if (!drag || drag.over !== over) return;
    over.classList.remove("swap-target");
    swapWith(over);
    drag.over = null;
    followPointer(p.x, p.y); // its new place moved under the finger
  }, HOVER_MS);
}
// Touch uses touch events: Firefox on Android cancels the pointer at its own long-press point,
// but the touch carries on. A mouse or pen uses pointer events.
const inBar = (ev) => !!ev.target.closest?.("#layoutBar");
for (const type of ["click", "contextmenu"]) {
  keysNav.addEventListener(type, (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation(); // while editing, the keys do nothing else
    ev.preventDefault();
  }, { capture: true });
}
keysNav.addEventListener("touchstart", (ev) => {
  if (!layoutEditing || inBar(ev)) return;
  ev.stopPropagation();
  const t = ev.changedTouches[0];
  dragStart(ev.target.closest(".key"), t.clientX, t.clientY);
}, { capture: true, passive: true });
keysNav.addEventListener("touchmove", (ev) => {
  if (!layoutEditing || !drag) return;
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault(); // no scrolling while a key is held
  const t = ev.touches[0];
  dragMove(t.clientX, t.clientY);
}, { capture: true, passive: false });
for (const type of ["touchend", "touchcancel"]) {
  keysNav.addEventListener(type, (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    dropDrag(type === "touchend");
  }, { capture: true });
}
keysNav.addEventListener("pointerdown", (ev) => {
  if (!layoutEditing || inBar(ev)) return;
  ev.stopPropagation();
  if (ev.pointerType === "touch") return;
  const key = ev.target.closest(".key");
  key?.setPointerCapture?.(ev.pointerId);
  dragStart(key, ev.clientX, ev.clientY);
}, { capture: true });
keysNav.addEventListener("pointermove", (ev) => {
  if (!layoutEditing || ev.pointerType === "touch") return;
  dragMove(ev.clientX, ev.clientY);
}, { capture: true });
for (const type of ["pointerup", "pointercancel"]) {
  keysNav.addEventListener(type, (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    if (ev.pointerType !== "touch") dropDrag(type === "pointerup");
  }, { capture: true });
}

const panels = ["searchPanel", "selectPanel", "menuPanel", "guidePanel", "columnsPanel", "historyColsPanel", "unitsPanel"];
addEventListener("popstate", () => {
  if (egg) {
    closeEgg(true); // back closes the boot screen / stats, and nothing else
    return;
  }
  if (layoutEditing) endLayout(false); // back cancels Button Layout
  for (const id of panels) $(id).hidden = true;
  // Back from the User's Guide returns to the Menu it was opened from.
  if (history.state?.panel === "menuPanel" && (history.state.guide || history.state.histCols || history.state.units)) {
    history.replaceState({ panel: "menuPanel" }, "");
    $("menuPanel").hidden = false;
    drawMenu();
  } else if (history.state?.panel === "searchPanel" && history.state.columns) {
    // Back from COLUMNS returns to Search, with its lines redrawn in the new columns.
    history.replaceState({ panel: "searchPanel" }, "");
    $("searchPanel").hidden = false;
    dockSearch();
    if (search) drawResults();
  } else if (history.state?.panel) history.replaceState(null, "");
  dockSearch();
  scheduleDraw(); // LIVE FEED's light depends on whether Search is open
});
// Menu > USER'S GUIDE: a page of its own, on top of the Menu; ✕ or back returns to the Menu.
$("guideBtn").onclick = () => {
  beep();
  history.replaceState({ panel: "menuPanel", guide: true }, "");
  history.pushState({ panel: "guidePanel" }, "");
  $("menuPanel").hidden = true;
  $("guidePanel").hidden = false;
  $("guidePanel").querySelector(".panel-body").scrollTop = 0;
};
// The guide's contents links scroll within the page, without changing the address or history.
$("guidePanel").addEventListener("click", (ev) => {
  const a = ev.target.closest('a[href^="#g-"]');
  if (!a) return;
  ev.preventDefault();
  $(a.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
});

$("ver").textContent = `v${VERSION}`;
fitHeight();
layout();
draw();

// ---------- installable app (only on https://; plain http works as a home-screen shortcut) ----------
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
