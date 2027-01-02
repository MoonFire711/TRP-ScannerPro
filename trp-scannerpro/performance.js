import { duration } from "./ui-helpers.js?v=1.7.5-11";
// Keep numeric samples only. No recorder metadata or references to completed calls.
const STORAGE = "ts.performance", ARCHIVE = STORAGE + ".older";
let requests = 0, downloads = 0;
// Count app operations through body consumption, without intercepting browser fetch.
export function beginRequest(audio = false) {
  requests++;
  if (audio) downloads++;
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    requests--;
    if (audio) downloads--;
  };
}

const browsers = ["Edge", "Opera", "Firefox", "Chrome", "Safari", "Other"];
const systems = ["Android", "iOS/iPadOS", "ChromeOS", "Windows", "macOS", "Linux", "Other"];
const launches = ["Browser discard", "Reload", "Back/forward", "Navigation", "Unknown"];
const lifecycle = {
  visible: "Last seen on screen",
  hidden: "Last seen in background",
  pagehide: "Page exit recorded",
  cached: "Page cached by browser"
};
const playbackStates = ["Paused", "Playing", "Listening", "Idle"];
function environment() {
  const ua = navigator.userAgent;
  const browser = [/Edg(e|A|iOS)?\//, /OPR\//, /Firefox|FxiOS/, /Chrome|CriOS/, /Safari/].findIndex(r => r.test(ua));
  const os = [/Android/, /iPhone|iPad|iPod/, /CrOS/, /Windows/, /Macintosh/, /Linux/].findIndex(r => r.test(ua));
  const nav = performance.getEntriesByType("navigation")[0]?.type;
  return {
    browser: browsers[browser] ?? "Other",
    os: os === 4 && navigator.maxTouchPoints > 1 ? "iOS/iPadOS" : systems[os] ?? "Other",
    launch: document.wasDiscarded === true ? launches[0] :
      nav === "reload" ? launches[1] : nav === "back_forward" ? launches[2] : nav === "navigate" ? launches[3] : "Unknown"
  };
}
function audioBytes(buffer) {
  return buffer ? buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT : 0;
}
function audioUsage(player) {
  let speedBytes = 0;
  for (const buffer of player.stretched.values()) speedBytes += audioBytes(buffer);
  const decodedBytes = player.audio?.decodedBytes ?? audioBytes(player.buf);
  const audioTotal = decodedBytes + (player.ahead?.decodedBytes || 0) + speedBytes + (player.processingBytes || 0) + audioBytes(player.pauseLoop?.buffer) + audioBytes(player.leadSrc?.buffer);
  const audioSources = Number(!!player.src) + Number(!!player.leadSrc) + Number(!!player.pauseLoop);
  return {decodedBytes, speedBytes, audioTotal, audioSources,
    preloadUsed:player.preloads?.used ?? 0, preloadDiscarded:player.preloads?.discarded ?? 0,
    preloadFailed:player.preloads?.failed ?? 0};
}
const LIMIT = 121, WINDOW = 3600;
const metrics = {
  memory: "Memory", queue: "Queued calls", history: "History rows",
  results: "Search results", bookmarks: "Bookmarks", played: "Calls played", duplicates: "Skipped duplicates",
  preloadUsed: "Preloads used", preloadDiscarded: "Preloads discarded", preloadFailed: "Preloads failed",
  decodedBytes: "Decoded call", speedBytes: "Speed conversion", audioTotal: "Player buffers",
  peakWorkspace: "Peak speed workspace", peakAudio: "Peak player buffers", audioSources: "Active player sources", elements: "Page elements",
  downloads: "Recording downloads", requests: "Network requests", longestMs: "Longest call played"
};
const sections = {
  display:"Main display", keypad:"Keypad", history:"History", results:"Search results",
  talkgroups:"Select Talkgroups", menus:"Settings and other menus", other:"Other elements"
};

// Count each subtree once, including its root and hidden descendants. The keypad
// moves into the editor during layout changes. Results stay inside Search.
function elementCounts() {
  const size = node => node ? 1 + node.getElementsByTagName("*").length : 0;
  const byId = id => document.getElementById(id);
  const view = size(byId("perfView"));
  const elements = document.getElementsByTagName("*").length - view;
  const keypad = document.querySelector("nav.keys");
  const editor = byId("layoutEditor");
  const results = size(byId("results").closest("table"));
  let menus = size(editor) + size(byId("sheet")) - view - results;
  if (editor.contains(keypad)) menus -= size(keypad);
  for (const panel of document.body.children) {
    if (panel.classList.contains("panel") && panel.id !== "selectPanel") menus += size(panel);
  }
  const breakdown = {
    display:size(byId("lcd")), keypad:size(keypad), history:size(byId("history").closest(".history-wrap")),
    results, talkgroups:size(byId("selectPanel")), menus
  };
  breakdown.other = elements - Object.values(breakdown).reduce((sum,n) => sum+n, 0);
  return {elements, breakdown};
}
const sources = {page: "Estimated page memory", heap: "JavaScript heap only", rounded: "Likely rounded heap", none: "Memory unavailable"};
const valid = n => Number.isSafeInteger(n) && n >= 0;
const mb = n => n == null ? "—" : (n / 1048576).toFixed(1) + " MiB";
// Chromium memory_info.cc reports 100 geometric buckets in its coarse mode.
// Check all three raw fields. A flat graph or a displayed 9.5 MiB alone is inconclusive.
const heapBounds = [];
for (let edge = 1e7; heapBounds.length < 100; edge = Math.fround(edge * Math.fround(400 ** .01))) {
  const unit = 10 ** (Math.floor(Math.log10(edge)) - 2);
  heapBounds.push(Math.floor(edge / unit) * unit);
}
function likelyRounded(info) {
  const {usedJSHeapSize:used, totalJSHeapSize:total, jsHeapSizeLimit:limit} = info;
  return used <= total && total <= limit && [used,total,limit].every(n => heapBounds.includes(n));
}
function heapRange(bytes) {
  const i = heapBounds.indexOf(bytes);
  if (i < 0) return mb(bytes);
  if (i === 0) return "≤ " + mb(bytes);
  const low = mb(heapBounds[i-1]);
  // The final bucket also receives any values above it.
  return i === heapBounds.length - 1 ? "> " + low : low.replace(" MiB","") + "–" + mb(bytes);
}
function useAudio(session) {
  return session.source === "none" || session.source === "rounded";
}
function format(key, n) {
  if (!valid(n)) return "—";
  if (key === "longestMs") return (n / 1000).toFixed(1) + " s";
  if (["memory","decodedBytes","speedBytes","audioTotal","peakWorkspace","peakAudio"].includes(key)) return mb(n);
  return n.toLocaleString();
}
// Whitelist fields read back from browser storage before displaying or exporting.
function readSession(data) {
  try {
    if (!data || !Array.isArray(data.samples) || !data.samples.length ||
        !Object.hasOwn(sources, data.source) || typeof data.source !== "string" ||
        typeof data.version !== "string" || !/^\d+\.\d+\.\d+$/.test(data.version)) return null;
    const samples = data.samples.slice(-LIMIT).map(row => {
      const copy = {};
      for (const key of ["seconds", ...Object.keys(metrics)]) {
        if (!valid(row[key]) && (row[key] != null || key === "seconds")) throw Error();
        copy[key] = row[key] ?? null;
      }
      const parts = Object.keys(sections).map(k => [k, row.breakdown?.[k]]);
      if (parts.every(([,n]) => valid(n)) && parts.reduce((sum,[,n]) => sum+n,0) === copy.elements)
        copy.breakdown = Object.fromEntries(parts);
      return copy;
    });
    const date = valid(data.started) ? new Date(data.started) : null;
    const timestamp = date && Number.isFinite(date.getTime())
      ? date.toLocaleString(undefined, {dateStyle:"short", timeStyle:"short"}) : "";
    return {timestamp, started:timestamp ? data.started : null, session:{
      version:data.version, source:data.source, peak:valid(data.peak) ? data.peak : null, samples,
      browser:browsers.includes(data.browser) ? data.browser : "Unknown",
      os:systems.includes(data.os) ? data.os : "Unknown",
      lastEvent:typeof data.lastEvent === "string" && Object.hasOwn(lifecycle, data.lastEvent) ? data.lastEvent : null,
      lastPlayback:playbackStates.includes(data.lastPlayback) ? data.lastPlayback : null,
      launch:launches.includes(data.launch) ? data.launch : "Unknown"
    }};
  } catch { return null; }
}

function savedSessions() {
  const read = key => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const older = read(ARCHIVE);
  const sessions = [read(STORAGE), ...(Array.isArray(older) ? older.slice(0,5) : [])].map(readSession).filter(Boolean);
  return sessions.filter((item,i) => sessions.findIndex(x => x.started === item.started) === i).slice(0,5);
}

export function initPerformance({version, openSheet, closeSheet, player, current, counts, playback}) {
  const saved = savedSessions();
  let archived = false;
  const started = Date.now(), seen = new WeakSet();
  const live = {version, ...environment(), source:"none", peak:null, samples:[]};
  let peakAudio = 0, peakWorkspace = 0, longestMs = 0;
  // Observe allocations synchronously so short calls between samples still set peaks.
  player.onBufferChange = () => {
    peakWorkspace = Math.max(peakWorkspace, player.processingBytes || 0);
    peakAudio = Math.max(peakAudio, audioUsage(player).audioTotal);
  };
  function activity() {
    return {...counts(), played, ...audioUsage(player), peakAudio, peakWorkspace, longestMs, downloads, requests,
      ...elementCounts()};
  }
  let played = 0, stopped = false, measuring = false, storageOK = true;
  let usePage = window.crossOriginIsolated && typeof performance.measureUserAgentSpecificMemory === "function";
  let selected = live, metric = "audioTotal", manualMetric = false, uiTimer;
  const el = id => document.getElementById(id);
  const seconds = () => Math.max(0, Math.floor((Date.now() - started) / 1000));
  player.addEventListener("playing", () => {
    const call = current();
    if (call && !seen.has(call)) {
      seen.add(call);
      played++;
      longestMs = Math.max(longestMs, Math.round((player.duration || 0) * 1000));
    }
  });
  // An absent pagehide is a clue only. A suspended tab or another open
  // scanner can also leave behind a session without an exit notification.
  let pageAway = false;
  function noteLifecycle(ev) {
    // Chrome may fire visibilitychange after pagehide. Preserve the exit
    // marker until this document actually returns from the browser cache.
    if (ev?.type === "pageshow") pageAway = false;
    if (pageAway) return;
    if (ev?.type === "pagehide") pageAway = true;
    live.lastEvent = ev?.type === "pagehide" ? (ev.persisted ? "cached" : "pagehide") :
      document.hidden ? "hidden" : "visible";
    live.lastPlayback = playback?.() ?? null;
  }
  function onLifecycle(ev) {
    if (stopped || !archived) return;
    try {
      // Don't overwrite a newer tab or resurrect a cleared session.
      const stored = JSON.parse(localStorage.getItem(STORAGE));
      if (stored?.started !== started) return;
      noteLifecycle(ev);
      stored.lastEvent = live.lastEvent;
      stored.lastPlayback = live.lastPlayback;
      localStorage.setItem(STORAGE, JSON.stringify(stored));
    } catch { storageOK = false; }
  }
  function persist() {
    if (stopped) return;
    // Keep the local start time out of exported diagnostics.
    try {
      // Rotate once, then update only the active session on each sample.
      if (!archived) {
        if (saved.length) localStorage.setItem(ARCHIVE, JSON.stringify(saved.map(s => ({...s.session, started:s.started}))));
        archived = true;
      }
      noteLifecycle();
      localStorage.setItem(STORAGE, JSON.stringify({...live, started}));
      storageOK = true;
    }
    catch { storageOK = false; }
  }
  function record(memory, source) {
    if (stopped) return;
    const priorSource = live.source;
    if (valid(memory)) {
      live.source = source;
      live.peak = Math.max(live.peak ?? 0, memory);
    } else memory = null;
    const now = seconds();
    const rows = live.samples;
    while (rows.length && (rows.length >= LIMIT || rows[0].seconds < now - WINDOW)) rows.shift();
    rows.push({seconds:now, memory, ...activity()});
    // Leave the last session available through rapid reloads.
    if (now >= 30) persist();
    if (el("perfView") && selected === live) {
      if (priorSource !== live.source && !manualMetric) metric = defaultMetric();
      render();
    }
  }
  async function sample() {
    if (stopped) return;
    // Page measurement may wait for garbage collection. Never queue more requests
    // or mix page estimates with heap-only measurements in the same series.
    if (usePage) {
      if (measuring) return record(null);
      measuring = true;
      try {
        const {bytes} = await performance.measureUserAgentSpecificMemory();
        if (!valid(bytes)) throw Error();
        return record(bytes, "page");
      } catch {
        if (live.source === "page") return record(null);
        usePage = false;
      } finally { measuring = false; }
    }
    let heap, rounded = false;
    try {
      const info = performance.memory;
      heap = info?.usedJSHeapSize;
      if (valid(heap)) rounded = likelyRounded(info);
    } catch { /* unavailable */ }
    record(heap, rounded ? "rounded" : "heap");
  }
  function snapshot() {
    const row = live.samples.at(-1);
    noteLifecycle();
    return {...live, current:{seconds:seconds(), ...activity()}, lastMemoryBytes:row?.memory ?? null};
  }
  function download() {
    const report = {app:"TRP ScannerPro", memoryUnit:"bytes", intervalSeconds:30, currentSession:snapshot(), previousSession:saved[0]?.session ?? null, olderSessions:saved.slice(1).map(s => s.session)};
    const a = document.createElement("a");
    a.download = "ScannerPro-diagnostics.json";
    a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type:"application/json"}));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function graph(rows, now) {
    const from = Math.max(0, now - WINDOW);
    const points = rows.filter(r => r.seconds >= from && valid(r[metric]));
    const high = Math.max(0, ...points.map(r => r[metric]));
    const span = Math.max(30, now - from);
    const xy = points.map(r => [4 + 312 * (r.seconds - from) / span, 72 - 66 * r[metric] / (high || 1)]);
    const label = metric === "memory" && selected.source === "rounded" ? heapRange(high) : format(metric, high);
    let path = "";
    xy.forEach(([x,y],i) => {
      path += (i && points[i].seconds - points[i-1].seconds <= 65 ? "L" : "M") + x + " " + y;
    });
    el("perfGraph").innerHTML = '<path d="M4 6H316M4 39H316M4 72H316" stroke="#39444e"/>' +
      '<path d="'+path+'" stroke="#65d6bc" stroke-width="2" fill="none"/>' +
      xy.map(([x,y]) => '<circle cx="'+x+'" cy="'+y+'" r="'+(xy.length < 3 ? 3 : 1.3)+'" fill="#65d6bc"/>').join("");
    el("perfRange").textContent = points.length ? duration(from) + " – " + duration(now) + " · High " + label : "Waiting for a sample";
  }
  function render(updateGraph = true) {
    const rows = selected.samples, last = rows.at(-1);
    const now = selected === live ? seconds() : last.seconds;
    const values = selected === live ? activity() : last;
    el("perfTime").textContent = duration(now);
    for (const key of Object.keys(metrics).slice(1)) {
      const cell = el("perf-"+key), value = format(key, values[key]);
      if (cell.textContent !== value) cell.textContent = value;
    }
    const parts = values.breakdown;
    el("perfParts").hidden = !parts;
    el("perfPartsNote").textContent = parts ? "Includes hidden sections. Excludes this performance view." :
      "This session has no section counts.";
    if (parts) for (const key of Object.keys(sections)) {
      const cell = el("perfPart-"+key), value = parts[key].toLocaleString();
      if (cell.textContent !== value) cell.textContent = value;
    }
    const audio = useAudio(selected);
    el("perfMemory").textContent = mb(audio ? values.audioTotal : last?.memory);
    el("perfPeak").textContent = mb(audio ? values.peakAudio : selected.peak);
    if (!updateGraph) return;
    el("perfMemoryLabel").textContent = audio ? "Audio buffers" : "Memory";
    el("perfPeakLabel").textContent = audio ? "Peak audio" : "Peak";
    el("perfMetric").value = metric;
    el("perfSource").textContent = selected.source === "none" && measuring && selected === live ? "Measuring page memory…" : sources[selected.source];
    if (selected.source === "rounded") el("perfSource").textContent += " · " + heapRange(last?.memory);
    const interrupted = selected.lastEvent === "visible" || selected.lastEvent === "hidden";
    const ending = selected === live || !selected.lastEvent ? "" :
      " · " + lifecycle[selected.lastEvent] + (selected.lastPlayback ? " · " + selected.lastPlayback : "") +
      (interrupted ? " · No exit recorded (possible interruption)" : "");
    el("perfLaunch").textContent = "Session start: " + selected.launch + ending;
    for (const option of el("perfMetric").options) {
      option.disabled = selected !== live && !valid(last[option.value]);
    }
    el("perfMetric").options[0].textContent = selected.source === "rounded" ? "Memory (rounded heap)" : "Memory";
    el("perfMetric").options[0].disabled = selected.source === "none";
    el("perfNote").textContent = (selected.source === "rounded" ? "The browser may round heap readings and reuse them for 20 minutes. " :
      selected.source === "heap" ? "Heap excludes some browser and audio memory. " :
      selected.source === "none" ? "Activity counts are available without a memory reading. " : "Page memory is an estimate. ") +
      "Up to one hour, sampled every 30 seconds. Background activity may leave gaps." +
      (storageOK ? "" : " Session storage unavailable.");
    graph(rows, last?.seconds ?? now);
  }
  function defaultMetric() {
    if (!useAudio(selected)) return "memory";
    return selected === live || valid(selected.samples.at(-1)?.audioTotal) ? "audioTotal" : "queue";
  }
  function switchSession() {
    selected = saved[el("perfSession").selectedIndex - 1]?.session ?? live;
    manualMetric = false;
    metric = defaultMetric();
    render();
  }
  el("performanceBtn").onclick = () => {
    openSheet("APP PERFORMANCE", `
      <div id="perfView">
        <select id="perfSession" aria-label="Session"><option value="current">Current session</option>
        </select>
        <div class="perf-summary"><div>Duration<strong id="perfTime"></strong></div><div><span id="perfMemoryLabel">Memory</span><strong id="perfMemory"></strong></div><div><span id="perfPeakLabel">Peak</span><strong id="perfPeak"></strong></div></div>
        <div id="perfSource"></div><div id="perfLaunch"></div>
        <div class="perf-readings">${Object.entries(metrics).slice(1).map(([key,title]) =>
          key === "elements" ? `<details id="perfElements">
            <summary>Page elements <b id="perf-elements"></b></summary>
            <dl id="perfParts">${Object.entries(sections).map(([id,label]) =>
              '<dt>'+label+'</dt><dd id="perfPart-'+id+'"></dd>').join("")}</dl>
            <p id="perfPartsNote"></p>
          </details>` : '<div>'+title+'<b id="perf-'+key+'"></b></div>').join("")}</div>
        <select id="perfMetric" aria-label="Graph metric">${Object.entries(metrics).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join("")}</select>
        <svg id="perfGraph" viewBox="0 0 320 78" aria-hidden="true"></svg>
        <div id="perfRange"></div><p id="perfNote"></p>
        <details><summary>About these readings</summary>
          <p>Player buffers estimate decoded audio, the current speed copy, the pause loop and alerts. Peak includes temporary speed processing arrays and short calls between samples. Browser and decoder memory are excluded. Sources count active playback, alert and pause buffer nodes.</p>
          <p>Requests include recording downloads, metadata checks and recorder queries. The persistent connection is excluded. An unrecorded exit can indicate an interruption, a suspended page or another open tab. It does not confirm a crash.</p>
          <p>Export includes this session and up to five prior sessions with browser and OS family. No start dates, URLs or call details.</p>
        </details>
        <div class="row-btns"><button class="small-key" id="perfExport">EXPORT DIAGNOSTICS</button><button class="small-key" data-cancel>CLOSE</button></div>
      </div>`, ev => {
        if (ev.target.closest("#perfExport")) download();
        if (ev.target.closest("[data-cancel]")) closeSheet();
      });
    saved.forEach(({timestamp, session},i) => {
      const label = i === 0 ? "Last saved session" : "Session " + (i+1) + " back";
      el("perfSession").add(new Option(label + (timestamp ? " · " + timestamp : ""), i ? "older"+i : "previous"));
    });
    el("perfSession").onchange = switchSession;
    el("perfMetric").onchange = e => { manualMetric = true; metric = e.target.value; render(); };
    switchSession();
    clearInterval(uiTimer);
    uiTimer = setInterval(() => {
      if (!el("perfView")) clearInterval(uiTimer);
      else if (selected === live && !document.hidden) render(false);
    }, 1000);
  };
  addEventListener("pagehide", onLifecycle);
  addEventListener("pageshow", onLifecycle);
  document.addEventListener("visibilitychange", onLifecycle);
  sample();
  const timer = setInterval(sample, 30000);
  return () => {
    stopped = true;
    removeEventListener("pagehide", onLifecycle);
    removeEventListener("pageshow", onLifecycle);
    document.removeEventListener("visibilitychange", onLifecycle);
    player.onBufferChange = null;
    clearInterval(timer);
    clearInterval(uiTimer);
  };
}
