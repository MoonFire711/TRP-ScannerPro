// TRP ScannerPro: the screen, keys and panels. The playback rules are in engine.js.
import { TrunkClient, escapeHtml as esc } from "/api/client.js";
import { Scanner, tgKey, entryKey } from "./engine.js?v=0.6.3";
import { StreamPlayer } from "./player.js?v=0.6.3";

const VERSION = "0.6.3";
// Key style preference: "glow" (backlit orange, default) or "classic" (the earlier oval keys).
const KEY_STYLES = ["orange", "green", "blue", "cyan", "red", "classic"];
function applyKeyStyle(v) {
  if (v === "glow") v = "orange"; // the name used before v0.6.3
  for (const c of KEY_STYLES) document.body.classList.toggle(`keys-${c}`, v === c);
}
const $ = (id) => document.getElementById(id);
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
applyKeyStyle(pref.get("keyStyle", "orange"));

// ---------- recorder link ----------
const rec = new TrunkClient({ historyLimit: 500 });
const player = new StreamPlayer($("player"), anchorWav());
const scanner = new Scanner({
  player,
  urlFor: (e) => rec.callUrl(e, "wav"),
  onChange: () => scheduleDraw(),
  onError: (m) => toast(m),
});

let primed = false;
rec.on("history", (m) => {
  if (!primed) {
    scanner.prime(m.entries);
    primed = true;
  } else scanner.catchUp(m.entries);
  for (const e of m.entries) learnTalkgroup(e);
});
rec.on("concluded", (m) => {
  learnTalkgroup(m.entry);
  scanner.offer(m.entry);
});
rec.on("change", () => scheduleDraw());

// Talkgroups seen in recordings that the talkgroup file doesn't list (kept on this phone).
const heard = pref.get("heard", {});
function learnTalkgroup(e) {
  const r = e.record;
  const k = entryKey(e);
  if (heard[k] || !r.short_name) return;
  if (rec.talkgroups(r.short_name).has(r.talkgroup)) return;
  heard[k] = { system: r.short_name, talkgroup: r.talkgroup, alphaTag: r.talkgroup_tag || "", tag: r.talkgroup_group_tag || "", group: r.talkgroup_group || "" };
  const keys = Object.keys(heard);
  if (keys.length > 3000) delete heard[keys[0]];
  pref.set("heard", heard);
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
  return r.talkgroup_tag || tgInfo(r.short_name, r.talkgroup)?.alphaTag || `TG ${r.talkgroup}`;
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

function draw() {
  const e = scanner.display;
  const r = e?.record;
  const lcd = $("lcd");
  lcd.classList.toggle("lit", !!scanner.current);
  lcd.classList.toggle("paused", !!scanner.current && scanner.paused);

  $("linkLed").classList.toggle("up", rec.connected);
  $("soundAsk").hidden = !(scanner.blocked && (scanner.liveFeed || scanner.current));
  setText("link", !rec.connected ? "NO LINK" : rec.phase.phase !== "running" ? "REC IDLE" : "");
  setText("queue", `Q:${scanner.queue.length}`);
  setText("searchQueue", `Q:${scanner.queue.length}`);

  if (r) {
    setText("system", systemLabel(r.short_name));
    $("system").classList.remove("app-name");
    setText("systype", SYSTYPE[r.system_type] ?? "");
    setText("tag", tgTag(r) || " ");
    setText("tgname", tgName(r));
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
    return;
  }
  const t = scanner.position;
  const total = r.call_length ?? 0;
  setText("talk", `${dur(t)} / ${dur(total)}`);
  const u = currentUnit(r, t);
  setText("uid", u ? String(u.src) : "0");
  setText("unitname", u ? u.tag || rec.unitName(r.short_name, u.src) || "" : "");
  updatePosition(t, total);
}

function drawFlags() {
  const r = scanner.display?.record;
  const f = [];
  if (scanner.liveFeed) f.push(["LIVE"]);
  if (scanner.paused) f.push(["PAUSED"]);
  if (scanner.holdSys) f.push([`HOLD SYS ${scanner.holdSys}`]);
  if (scanner.holdTg) f.push([`HOLD TG ${scanner.holdTg.split(":").pop()}`]);
  if (scanner.avoided.size) f.push([`AVOID ${scanner.avoided.size}`]);
  if (scanner.current?.from === "replay") f.push(["REPLAY"]);
  if (scanner.current?.from === "search") f.push(["SEARCH"]);
  if (r?.emergency) f.push(["EMERGENCY", "alert"]);
  if (r?.encrypted) f.push(["ENC"]);
  if (r?.patched_talkgroups?.length) f.push(["PATCH"]);
  const html = f.map(([t, c]) => `<span class="flag ${c ?? ""}">${esc(t)}</span>`).join("");
  if ($("flags").innerHTML !== html) $("flags").innerHTML = html;
}

function drawHistory() {
  const now = scanner.current?.entry.path;
  const rows = scanner.played.slice(0, 50).map((e, i) => {
    const r = e.record;
    return `<tr data-i="${i}" class="${e.path === now ? "now" : ""}"><td>${hm(startOf(r))}</td><td>${esc(r.short_name)}</td><td>${r.talkgroup}</td><td>${esc(tgName(r))}</td><td>${dur(r.call_length)}</td></tr>`;
  });
  while (rows.length < 3) rows.push(`<tr class="empty"><td>-</td><td></td><td></td><td></td><td></td></tr>`);
  const html = rows.join("");
  if ($("history").innerHTML !== html) $("history").innerHTML = html;
}

function led(act, on) {
  const el = document.querySelector(`[data-act="${act}"] .led`);
  if (el) el.className = `led ${on ? "on" : "off"}`;
}
function drawKeys() {
  led("live", scanner.liveFeed);
  led("holdSys", !!scanner.holdSys);
  led("holdTg", !!scanner.holdTg);
  led("pause", scanner.paused);
  const t = scanner.target;
  led("avoid", !!t && scanner.avoided.has(entryKey(t)));
  setText("orientLabel", { auto: "AUTO", portrait: "PORTRAIT", landscape: "LANDSCAPE" }[orient]);
}

setInterval(() => {
  drawTick();
  if (!$("searchPanel").hidden) markSearchPlaying();
}, 250);

// ---------- key beeps ----------
let actx = null;
let beeps = pref.get("beeps", true);
function beep(ok = true) {
  if (!beeps || !actx) return;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = "square";
  o.frequency.value = ok ? 1650 : 330;
  g.gain.value = 0.04;
  o.connect(g).connect(actx.destination);
  const t = actx.currentTime;
  o.start(t);
  o.stop(t + (ok ? 0.04 : 0.16));
}

// ---------- volume ----------
let vol = pref.get("vol", 12);
function setVol(v, show = true) {
  vol = Math.max(0, Math.min(15, v));
  scanner.setVolume(vol / 15);
  pref.set("vol", vol);
  $("volSlider").value = vol;
  if (show) {
    setText("vol", `VOL ${"█".repeat(vol)}${"░".repeat(15 - vol)} ${vol}`);
    clearTimeout(setVol.t);
    setVol.t = setTimeout(() => setText("vol", ""), 1800);
  }
}
setVol(vol, false);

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
// Long press on AVOID clears every avoid; the tap that ends it does nothing else.
// Chrome: a 0.6 s timer. Firefox on Android cancels the pointer at its own long-press point
// (about 0.5 s) and fires "contextmenu" instead, so that counts as the long press too.
let avoidHold = null;
let swallowClick = false;
let holdFired = false;
const avoidKey = document.querySelector('[data-act="avoid"]');
function avoidLongPress() {
  if (holdFired) return;
  holdFired = true;
  clearTimeout(avoidHold);
  swallowClick = true;
  const n = scanner.clearAllAvoids();
  beep(true);
  setTimeout(() => beep(true), 90);
  toast(n ? `All avoids cleared (${n})` : "Nothing was avoided");
  navigator.vibrate?.(40);
}
let holdStartedAt = 0;
function holdStart() {
  if (performance.now() - holdStartedAt < 300) return; // pointerdown and touchstart for the same press
  holdStartedAt = performance.now();
  holdFired = false;
  swallowClick = false;
  clearTimeout(avoidHold);
  avoidHold = setTimeout(avoidLongPress, 600);
}
function holdEnd() {
  clearTimeout(avoidHold);
  holdStartedAt = 0;
}
avoidKey.addEventListener("pointerdown", holdStart);
avoidKey.addEventListener("touchstart", holdStart, { passive: true });
avoidKey.addEventListener("pointerup", holdEnd);
avoidKey.addEventListener("touchend", holdEnd);
avoidKey.addEventListener("contextmenu", (ev) => {
  ev.preventDefault(); // no long-press menu
  avoidLongPress();
});

document.querySelector(".keys").addEventListener("click", (ev) => {
  const k = ev.target.closest(".key");
  if (!k) return;
  if (swallowClick) {
    swallowClick = false;
    if (k === avoidKey) return; // the release after a long press is not a tap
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
  if (id === "menuPanel") drawMenu();
  return true;
}
document.addEventListener("click", (ev) => {
  const c = ev.target.closest("[data-close]");
  if (c) {
    beep();
    if (history.state?.panel) history.back(); // closes it through popstate
    else $(c.dataset.close).hidden = true;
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

function allTalkgroups(recordedOnly = false) {
  const out = new Map(); // system → [{ key, talkgroup, alphaTag, tag }]
  for (const sys of systemShortNames()) {
    if (recordedOnly && !systemRecords(sys)) continue;
    const list = [];
    const seen = new Set();
    for (const t of rec.talkgroups(sys).values()) {
      seen.add(t.talkgroup);
      if (recordedOnly && !talkgroupRecorded(sys, t)) continue;
      list.push({ key: tgKey(sys, t.talkgroup), talkgroup: t.talkgroup, alphaTag: t.alphaTag, tag: t.tag, group: t.group });
    }
    const unknownOk = !recordedOnly || recordingRule(sys, "recordUnknown", true);
    for (const h of Object.values(heard)) {
      if (unknownOk && h.system === sys && !seen.has(h.talkgroup)) list.push({ key: tgKey(sys, h.talkgroup), talkgroup: h.talkgroup, alphaTag: h.alphaTag, tag: h.tag, group: h.group, heardOnly: true });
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
    const f = list.filter((t) => `${t.alphaTag} ${t.talkgroup} ${t.tag} ${t.group} ${sys}`.toLowerCase().includes(q));
    if (f.length) all.set(sys, f);
    else all.delete(sys);
  }
  return all;
}
function drawTalkgroups() {
  const all = visibleTalkgroups();
  if (!all.size) {
    $("tgList").innerHTML = `<p class="panel-note">No talkgroups yet. They appear here from the recorder's talkgroup files and as calls are heard.</p>`;
    return;
  }
  let html = "";
  const full = allTalkgroups(true);
  for (const [sys, list] of all) {
    // The system's light: green all on, yellow some, red none (avoided ones count as off).
    const every = full.get(sys) ?? list;
    const on = every.filter((t) => scanner.isEnabled(t.key) && !scanner.avoided.has(t.key)).length;
    const light = on === every.length ? "on" : on === 0 ? "off" : "some";
    html += `<div class="sys-block"><div class="sys-head"><i class="sys-led ${light}" title="${on} of ${every.length} on"></i><h3>${esc(systemLabel(sys))}<small>${on}/${every.length} on</small></h3>
      <button class="small-key" data-sys-on="${esc(sys)}">ON</button><button class="small-key" data-sys-off="${esc(sys)}">OFF</button></div>`;
    let lastTag = null;
    for (const t of list) {
      if (t.tag !== lastTag) {
        if (lastTag !== null) html += `</div>`;
        html += `<div class="tag-head">${esc(t.tag || "No tag")}</div><div class="tg-grid">`;
        lastTag = t.tag;
      }
      const state = scanner.avoided.has(t.key) ? "avoid" : scanner.isEnabled(t.key) ? "on" : "off";
      html += `<button class="tg-btn" data-tg="${esc(t.key)}"><i class="dot ${state}"></i><b>${esc(t.alphaTag || `TG ${t.talkgroup}`)}</b><span>${t.talkgroup}${t.heardOnly ? " · heard" : ""}${state === "avoid" ? " · avoided" : ""}</span></button>`;
    }
    html += `</div></div>`;
  }
  $("tgList").innerHTML = html;
}
$("tgList").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (b.dataset.tg) {
    const k = b.dataset.tg;
    if (scanner.avoided.has(k)) scanner.clearAvoid(k);
    else scanner.setEnabled([k], !scanner.isEnabled(k));
    beep(scanner.isEnabled(k));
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
  fillSelect(form.system, [["", "All systems"], ...systems.map((s) => [s, systemLabel(s)])], true);
  const all = allTalkgroups(true); // only talkgroups the recorder records, as in SELECT TG
  const sysSel = form.system.value;
  const tgs = sysSel ? all.get(sysSel) ?? [] : [];
  // Alphabetical by the name shown; numbers inside names sort naturally (Ops 2 before Ops 10).
  const tgOpts = tgs
    .map((t) => [String(t.talkgroup), `${t.alphaTag || "TG"} (${t.talkgroup})`])
    .sort((x, y) => x[1].localeCompare(y[1], undefined, { numeric: true, sensitivity: "base" }));
  fillSelect(form.talkgroup, [["", sysSel ? "All talkgroups" : "Pick a system first"], ...tgOpts], true);
  form.talkgroup.disabled = !sysSel;
  const tags = new Set();
  const groups = new Set();
  for (const [sys, list] of all) {
    if (sysSel && sys !== sysSel) continue;
    for (const t of list) {
      if (t.tag) tags.add(t.tag);
      if (t.group) groups.add(t.group);
    }
  }
  fillSelect(form.tag, [["", "All tags"], ...[...tags].sort().map((t) => [t, t])], true);
  fillSelect(form.group, [["", "All groups"], ...[...groups].sort().map((t) => [t, t])], true);
}
form.system.addEventListener("change", fillSearchSelects);

// When Search was opened: recordings made after this join the queue if you play from Search.
let searchOpenedAt = 0;
function openSearch() {
  if (!scanner.search) searchOpenedAt = Date.now();
  fillSearchSelects();
  if (!search) runSearch();
}

function readFilters() {
  const f = Object.fromEntries(new FormData(form));
  const ms = (v) => (v ? new Date(v).getTime() : undefined);
  return {
    system: f.system || undefined,
    talkgroup: f.talkgroup ? Number(f.talkgroup) : undefined,
    unit: f.unit ? Number(f.unit) : undefined,
    from: ms(f.from),
    to: ms(f.to),
    tag: f.tag || "",
    group: f.group || "",
    minLen: f.minLen ? Number(f.minLen) : 0,
    emergency: !!f.emergency,
    encrypted: !!f.encrypted,
    asc: f.sort === "asc",
  };
}
function matches(f, e) {
  const r = e.record;
  if (f.tag && tgTag(r) !== f.tag) return false;
  if (f.group && tgGroup(r) !== f.group) return false;
  if (f.minLen && (r.call_length ?? 0) < f.minLen) return false;
  if (f.emergency && !r.emergency) return false;
  if (!f.encrypted && r.encrypted && !r.decrypted) return false;
  // Without a call store, the recent list is filtered here for everything.
  if (!rec.capabilities.includes("calls")) {
    if (f.system && r.short_name !== f.system) return false;
    if (f.talkgroup != null && r.talkgroup !== f.talkgroup) return false;
    if (f.unit != null && !(r.srcList ?? []).some((s) => s.src === f.unit)) return false;
    const t = r.start_time_ms ?? r.start_time * 1000;
    if (f.from != null && t < f.from) return false;
    if (f.to != null && t >= f.to) return false;
  }
  return true;
}

async function fetchMatches(f, cursor, want, maxPages) {
  // Pages through the recorder's call store (server filters: system, talkgroup, unit, time),
  // keeping what also passes the filters it doesn't have (tag, group, length, …).
  const out = [];
  let scanned = 0;
  if (!rec.capabilities.includes("calls")) {
    return { rows: rec.history.filter((e) => matches(f, e)), next: undefined, scanned: rec.history.length, local: true };
  }
  for (let page = 0; page < maxPages; page++) {
    const q = { limit: 500 };
    for (const k of ["system", "talkgroup", "unit", "from", "to"]) if (f[k] != null) q[k] = f[k];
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
  const dl = form.download.checked;
  $("results").innerHTML = search.rows
    .map((e, i) => {
      const r = e.record;
      const d = startOf(r);
      const btn = dl
        ? `<a class="play-btn" href="${esc(rec.callUrl(e, "wav"))}" download="${esc(`${r.short_name}-${r.talkgroup}-${ymd(d)}_${hms(d).replaceAll(":", "")}.wav`)}" aria-label="Download">⬇</a>`
        : `<button class="play-btn" data-i="${i}" aria-label="Play">▶</button>`;
      return `<tr data-i="${i}" data-path="${esc(e.path)}"><td>${btn}</td><td>${mmdd(d)}</td><td>${hms(d)}</td><td>${dur(r.call_length)}</td><td>${esc(r.short_name)}</td><td>${r.talkgroup}</td><td>${esc(tgName(r))}</td></tr>`;
    })
    .join("");
  $("searchMore").hidden = search.done;
  markSearchPlaying();
}
let lastMarked = null;
function markSearchPlaying() {
  const now = scanner.current?.from === "search" ? scanner.current.entry.path : null;
  for (const tr of $("results").rows) {
    const on = tr.dataset.path === now;
    if (on && now !== lastMarked) tr.scrollIntoView({ block: "nearest", behavior: "smooth" });
    tr.classList.toggle("now", on);
    if (on) startRowScroll(tr);
    else stopRowScroll(tr);
    const b = tr.querySelector("button.play-btn");
    if (b) b.textContent = on ? "■" : "▶";
  }
  lastMarked = now;
}
// The playing search line scrolls as one strip, right to left, so the whole line can be read.
// Only the stop button stays put. The row's own cells are kept and put back when it stops.
const SCROLL_PX_PER_SEC = 30; // fairly slow
function startRowScroll(tr) {
  if (tr._scrollCells) return;
  const cells = [...tr.cells].slice(1);
  const text = cells.map((td) => td.textContent).join("   ");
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
  a.textContent = text;
  const b = a.cloneNode(true); // second copy follows the first so the loop has no gap
  run.append(a, b);
  box.append(run);
  td.append(box, "\u00a0"); // the space keeps the row height
  tr.append(td);
  const dist = a.offsetWidth;
  if (dist) {
    tr._scrollAnim = run.animate(
      [{ transform: "translateX(0)" }, { transform: `translateX(-${dist}px)` }],
      { duration: (dist / SCROLL_PX_PER_SEC) * 1000, iterations: Infinity, easing: "linear" },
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
  // Oldest first, so playback runs forward in time from the line picked to the newest result.
  const list = [...search.rows].sort((a, b) => startMs(a) - startMs(b) || a.path.localeCompare(b.path));
  const start = list.indexOf(e);
  const backfill = rec.history.filter((h) => startMs(h) >= searchOpenedAt);
  scanner.playSearchFrom(list, start, backfill);
  beep();
  markSearchPlaying();
}
let lastResultTap = { i: -1, t: 0 };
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
  if (ev.target.name === "download") return;
  const typing = ev.target.type === "number" || ev.target.type === "text";
  searchSoon(typing ? 600 : 250);
});
form.addEventListener("change", (ev) => {
  if (ev.target.name === "download") return;
  searchSoon(ev.target.type === "number" ? 600 : 150);
});
form.download.addEventListener("change", () => search && drawResults());
$("searchReset").onclick = () => {
  form.reset();
  fillSearchSelects();
  beep();
  searchSoon(0);
};
$("searchMore").onclick = () => (beep(), runSearch(true));

// ---------- orientation ----------
// Portrait lock by default. ROTATE cycles PORTRAIT → LANDSCAPE → AUTO (follows the phone).
// Browsers lock only in fullscreen, and fullscreen needs a tap: so the lock is made on the first
// tap (and again after the app comes back, since leaving it ends fullscreen).
let orient = pref.get("orient2", "portrait");
// Fullscreen and the rotation lock are for phones only, never a desktop browser.
const IS_PHONE = navigator.userAgentData?.mobile ?? /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
let needsTapForLock = IS_PHONE;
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
  const full = document.fullscreenElement
    ? Promise.resolve()
    : el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: "hide" })
      : el.webkitRequestFullscreen
        ? Promise.resolve(el.webkitRequestFullscreen())
        : Promise.reject(new Error("no fullscreen"));
  return full
    .then(() => {
      if (orient !== "auto") return lockNow(orient);
      try {
        screen.orientation?.unlock?.();
      } catch {
        /* not locked */
      }
    })
    .then(() => true)
    .catch(() => {
      needsTapForLock = true;
      return false;
    })
    .finally(layout);
}
function layout() {
  // The layout follows the screen as it actually is, so nothing overlaps even if a lock fails.
  const landscape = innerWidth > innerHeight && Math.min(innerWidth, innerHeight) < 700;
  document.body.classList.toggle("landscape", landscape);
  scheduleDraw();
}
function cycleOrientation() {
  orient = { portrait: "landscape", landscape: "auto", auto: "portrait" }[orient];
  pref.set("orient2", orient);
  if (!IS_PHONE) {
    toast("Rotation lock works on phones only");
    return true;
  }
  applyOrientation().then((ok) => toast(orient === "auto" ? "Rotation unlocked: follows the phone" : ok ? `Locked to ${orient}` : "This browser won't lock rotation here"));
  return true;
}
addEventListener("resize", layout);
screen.orientation?.addEventListener?.("change", layout);
document.addEventListener("fullscreenchange", () => {
  // Leaving fullscreen (back gesture, switching apps) ends the lock: make it again on the next tap.
  if (!document.fullscreenElement && IS_PHONE) needsTapForLock = true;
  layout();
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
if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  const h = (fn) => () => (fn(), scheduleDraw());
  try {
    // Android sends "pause" by itself (screen off, audio focus): it must never turn on the
    // app's PAUSE. Only the PAUSE key does that; here the player just carries on.
    ms.setActionHandler("play", h(() => scanner.nudge()));
    ms.setActionHandler("pause", h(() => scanner.nudge()));
    ms.setActionHandler("stop", h(() => scanner.nudge()));
    ms.setActionHandler("nexttrack", h(() => scanner.skip()));
    ms.setActionHandler("previoustrack", h(() => scanner.replay()));
  } catch {
    /* an action this browser doesn't know */
  }
}
let lastMeta = null;
function updateMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const r = scanner.display?.record;
  const key = r ? `${r.short_name}:${r.talkgroup}:${r.start_time}` : "";
  if (key === lastMeta) return;
  lastMeta = key;
  navigator.mediaSession.playbackState = "playing";
  navigator.mediaSession.metadata = new MediaMetadata({
    title: r ? tgName(r) : "TRP ScannerPro",
    artist: r ? `${systemLabel(r.short_name)}${tgTag(r) ? " · " + tgTag(r) : ""}` : "",
    album: "TRP ScannerPro",
    artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }],
  });
}
let lastPos = 0;
function updatePosition(t, total) {
  updateMediaSession();
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  if (Math.abs(t - lastPos) < 1 && t !== 0) return;
  lastPos = t;
  try {
    if (scanner.current && total > 0) navigator.mediaSession.setPositionState({ duration: total, position: Math.min(t, total), playbackRate: 1 });
  } catch {
    /* duration not known yet */
  }
}

// ---------- menu ----------
function drawMenu() {
  $("volSlider").value = vol;
  $("beepsOpt").checked = beeps;
  $("awakeOpt").checked = awake;
  const canAwake = "wakeLock" in navigator && isSecureContext;
  $("awakeOpt").disabled = !canAwake;
  $("awakeNote").textContent = canAwake ? "" : "Keeping the screen on needs the app opened over https://. Not available on this address.";
  $("fullscreenBtn").textContent = document.fullscreenElement ? "EXIT FULLSCREEN" : "FULLSCREEN";
  $("about").innerHTML = `TRP ScannerPro v${VERSION}<br>Recorder ${esc(rec.version ?? "—")} · ${rec.connected ? "connected" : "not connected"} · ${esc(rec.access ?? "")} access<br>Call store: ${rec.capabilities.includes("calls") ? "open" : "not open (search covers recent calls only)"}<br>Avoided this session: ${scanner.avoided.size}<br><br>Layout and features inspired by <a href="https://github.com/chuot/rdio-scanner" target="_blank" rel="noopener">Rdio Scanner</a>. Made for <a href="https://github.com/TrunkRecorder/trunk-recorder-pro" target="_blank" rel="noopener">Trunk Recorder Pro</a>. Built with Claude Opus 5.5. MIT license.<br><a href="https://github.com/MoonFire711/TRP-ScannerPro" target="_blank" rel="noopener">Source and updates on GitHub</a>`;
}
$("volSlider").addEventListener("input", (e) => setVol(Number(e.target.value)));
{
  const saved = pref.get("keyStyle", "orange");
  $("keyStyleOpt").value = saved === "glow" ? "orange" : saved;
}
$("keyStyleOpt").addEventListener("change", (e) => {
  const v = KEY_STYLES.includes(e.target.value) ? e.target.value : "orange";
  pref.set("keyStyle", v);
  applyKeyStyle(v);
});
$("beepsOpt").addEventListener("change", (e) => (beeps = e.target.checked, pref.set("beeps", beeps)));
$("awakeOpt").addEventListener("change", (e) => (awake = e.target.checked, pref.set("awake", awake), updateWakeLock()));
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

// ---------- opening ----------
// The app opens straight into the scanner with LIVE FEED off. The first tap (on LIVE FEED or
// anything else) is what browsers need before they allow sound and the portrait lock.
function firstTouch(ev) {
  // Fullscreen first: it must be the first thing a tap asks for.
  if (needsTapForLock && !ev?.target?.closest?.('[data-act="orient"]')) applyOrientation(); // ROTATE makes its own
  if (!player.unlocked) scanner.start();
  actx = player.ctx; // key beeps share the stream's audio context
  scanner.nudge();
  updateWakeLock();
}
document.addEventListener("click", firstTouch, true);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") scanner.nudge();
});

// Talkgroups turned off last time: asked in a bar, not a pop-up. Ignored, the selection stays.
function showTalkgroupQuestion() {
  const off = scanner.disabled.size;
  if (!off) return;
  $("tgAskText").textContent = `${off} talkgroup${off === 1 ? " is" : "s are"} off from last time.`;
  $("tgAsk").hidden = false;
  setTimeout(() => ($("tgAsk").hidden = true), 30000);
}
$("tgAsk").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-ask]");
  if (!b) return;
  if (b.dataset.ask === "all") {
    scanner.enableAll();
    toast("All talkgroups on");
  }
  beep();
  $("tgAsk").hidden = true;
});

// History: slide to scroll; double-tap a line to play it.
let lastTap = { i: -1, t: 0 };
$("history").addEventListener("click", (ev) => {
  const tr = ev.target.closest("tr[data-i]");
  if (!tr) return;
  const i = Number(tr.dataset.i);
  const now = Date.now();
  if (lastTap.i === i && now - lastTap.t < 450) {
    const e = scanner.played[i];
    if (e) {
      scanner.playEntry(e);
      beep();
    }
    lastTap = { i: -1, t: 0 };
  } else lastTap = { i, t: now };
});

// Back button / back swipe closes the panel that's open, instead of leaving the app.
const panels = ["searchPanel", "selectPanel", "menuPanel"];
addEventListener("popstate", () => {
  for (const id of panels) $(id).hidden = true;
  if (history.state?.panel) history.replaceState(null, "");
});

$("ver").textContent = `v${VERSION}`;
showTalkgroupQuestion();
layout();
draw();

// ---------- installable app (only on https://; plain http works as a home-screen shortcut) ----------
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
