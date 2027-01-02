// Playback queue and one-shot sleep timer.
import { escapeHtml as esc } from "/api/client.js";
import { returnToSearch } from "./search.js?v=1.7.5-11";
import { duration } from "./ui-helpers.js?v=1.7.5-11";
import { entryKey } from "./engine.js?v=1.7.5-11";
import { $, catchUpFaster, playbackSpeed, beep, hms, keysLocked, pref, scanner, scheduleDraw, speed, startOf, mmdd, ymd, systemLabel, tgName, toast } from "./app.js?v=1.7.5-11";
import { openSheet, closeSheet } from "./lists.js?v=1.7.5-11";

function setText(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}

const row = (title, value) => `<div class="dt-row"><span>${esc(title)}</span><b>${esc(String(value))}</b></div>`;
function groupRows(groups) {
  return [...groups.values()].sort((a,b) => b.count - a.count).map(g => row(g.name + " · " + systemLabel(g.system), g.count)).join("");
}

export function showQueueAge() {
  const oldest = scanner.oldestWaiting;
  const age = Number.isFinite(oldest) ? duration((Date.now() - oldest) / 1000) : "";
  setText("queueAge", scanner.liveFeed ? age : "");
  $("queueBtn").hidden = scanner.liveFeed && !$("displayQueue").checked;
  $("queueBtn").disabled = !scanner.liveFeed;
  const label = !scanner.liveFeed ? "Live off" : "Playback queue, " + scanner.waitingCount +
    (age ? ", oldest waiting " + age : "");
  if ($("queueBtn").getAttribute("aria-label") !== label) $("queueBtn").setAttribute("aria-label", label);
  if (!$("queueTotals")) return;
  const groups = new Map();
  let seconds = 0;
  for (const e of scanner.waitingEntries()) {
    seconds += Number(e.record.call_length) || 0;
    const key = entryKey(e);
    const item = groups.get(key) ?? { name: tgName(e.record), system: e.record.short_name, count: 0 };
    item.count++;
    groups.set(key, item);
  }
  const html = row("Waiting recordings", scanner.waitingCount) +
    row("Estimated playback", duration(Math.ceil(seconds / playbackSpeed()))) +
    row("Oldest finished", age ? hms(new Date(oldest)) : "—") + row("Time behind", age || "—") +
    (groups.size ? '<div class="dt-head">WAITING BY TALKGROUP</div>' : "");
  const groupHtml = groupRows(groups);
  const list = $("queueGroups");
  if (list.innerHTML !== groupHtml) list.innerHTML = groupHtml;
  const totals = $("queueTotals");
  if (totals.innerHTML !== html) totals.innerHTML = html;
  $("catchQueue").disabled = $("clearQueue").disabled = !scanner.waitingCount;
}

function openQueue(event) {
  event.stopPropagation();
  if (event.currentTarget === $("queueBtn") && !scanner.liveFeed) return;
  if (keysLocked) return beep(false);
  beep();
  showQueueSheet();
}

function showQueueSheet() {
  openSheet("Playback queue", `<div id="queueTotals"></div><div class="queue-groups" id="queueGroups"></div>
    <p class="panel-note">Catch Up exits replay or Search and plays the queue at 1.4× or your selected speed, whichever is faster. Changing speed ends Catch Up and restores the delay between calls. Clear Queue leaves the current call playing.</p>
    <div class="choices">
      <button id="catchQueue" class="small-key">CATCH UP</button>
      <button id="recentQueue" class="small-key">SKIP TO LAST 30 SEC</button>
      <button id="clearQueue" class="small-key danger">CLEAR QUEUE</button>
      <button id="jumpQueue" class="small-key">JUMP TO LIVE</button>
    </div><div class="row-btns"><button id="closeQueue" class="small-key">CLOSE</button></div>`, (ev) => {
    switch (ev.target.closest("button")?.id) {
      case "catchQueue":
        catchUpFaster();
        toast("Playing queue at " + playbackSpeed() + "×");
        break;
      case "recentQueue":
        if (!confirm("End replay or Search and skip calls older than 30 seconds?")) return;
        scanner.catchUpQueue(true);
        break;
      case "clearQueue":
        if (!confirm("Clear all waiting calls on this device?")) return;
        scanner.clearQueue();
        break;
      case "jumpQueue":
        if (!confirm("End playback, clear waiting calls and listen for the next live call?")) return;
        scanner.stopListening(true);
        break;
      case "closeQueue": break;
      default: return;
    }
    closeSheet();
  });
  showQueueAge();
}

// Search playback uses a fixed list, even if more results are loaded later.
// Index playable calls once so updating the clock never scans the result list.
let indexedRun, indexedEncryption, upcoming, secondsLeft, playable;
function searchSummary() {
  const current = scanner.current;
  const run = scanner.search;
  if (indexedRun !== run || indexedEncryption !== scanner.encryption) {
    indexedEncryption = scanner.encryption;
    groupedFor = null;
    indexedRun = run;
    upcoming = secondsLeft = null;
    if (run) {
      upcoming = new Uint32Array(run.list.length + 1);
      secondsLeft = new Float64Array(run.list.length + 1);
      playable = [];
      for (let i = run.list.length - 1; i >= 0; i--) {
        const e = run.list[i], r = e.record;
        const audible = scanner.autoPlayable(e) || e === current?.entry;
        if (audible) playable.push(e);
        upcoming[i] = playable.length;
        secondsLeft[i] = secondsLeft[i + 1] + (audible ? Number(r.call_length) || 0 : 0);
      }
    } else playable = null;
  }
  if (current?.from !== "search") return null;
  const count = run ? upcoming[run.next] : 0;
  const remaining = Math.max(0, (current.entry.record.call_length || 0) - scanner.position);
  const time = duration(Math.ceil((remaining + (run ? secondsLeft[run.next] : 0)) / speed));
  return { count, time };
}

function recordingTime(entry) {
  const date = startOf(entry.record);
  if (!Number.isFinite(+date)) return "—";
  return (ymd(date) === ymd(new Date()) ? "" : mmdd(date) + " ") + hms(date);
}

let groupedFor;
export function showSearchProgress() {
  const info = searchSummary();
  const button = $("searchProgress");
  button.hidden = !info || !$("displaySearch").checked;
  $("systype").hidden = !button.hidden || !$("displaySystemType").checked;
  if (!info) {
    groupedFor = null;
    if ($("searchTotals")) {
      // If Search finishes with its details open, follow playback into Q.
      if (scanner.current?.queued) showQueueSheet();
      else closeSheet();
    }
    return;
  }
  const { count, time } = info;
  setText("searchTime", time);
  setText("searchCount", "S:" + count);
  const label = "Search playback, " + count + " waiting, " + time + " remaining";
  if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
  if (!$("searchTotals")) return;
  const current = scanner.current.entry;
  const total = playable?.length ?? 1;
  setText("searchPosition", (total - count) + " of " + total);
  setText("searchRemaining", String(count));
  setText("searchEstimate", time);
  setText("searchSpeed", speed + "×");
  setText("searchCurrentTime", recordingTime(current));
  setText("searchLastTime", recordingTime(count ? playable[0] : current));
  setText("searchAuto", scanner.search ? "On" : "Off");
  setText("searchProgressPause", scanner.paused ? "RESUME" : "PAUSE");
  setText("searchJump", scanner.waitingCount ? "JUMP TO QUEUE" : "JUMP TO LIVE");
  if (groupedFor === scanner.current) return;
  groupedFor = scanner.current;
  const groups = new Map();
  for (let i = count - 1; i >= 0; i--) {
    const e = playable[i], key = entryKey(e);
    const group = groups.get(key) ?? { name: tgName(e.record), system: e.record.short_name, count: 0 };
    group.count++;
    groups.set(key, group);
  }
  $("searchGroups").innerHTML = groupRows(groups);
  $("searchGroupHeading").hidden = !count;
}

function openSearchProgress(event) {
  event.stopPropagation();
  if (keysLocked) return beep(false);
  if (scanner.current?.from !== "search") return;
  beep();
  groupedFor = null;
  const fields = [
    ["searchPosition", "Currently playing"], ["searchRemaining", "Recordings remaining"],
    ["searchEstimate", "Estimated time left"], ["searchSpeed", "Playback speed"],
    ["searchCurrentTime", "Current recording"], ["searchLastTime", "Last recording"],
    ["searchAuto", "Autoplay"]
  ];
  openSheet("Search playback", `<div id="searchTotals">
    ${fields.map(([id, name]) => `<div class="dt-row"><span>${name}</span><b id="${id}"></b></div>`).join("")}
    <div id="searchGroupHeading" class="dt-head">REMAINING BY TALKGROUP</div>
    <div id="searchGroups" class="queue-groups"></div>
    </div>
    <div class="choices">
      <button id="searchProgressPause" class="small-key"></button>
      <button id="searchReturn" class="small-key">RETURN TO SEARCH</button>
      <button id="searchJump" class="small-key"></button>
      <button id="searchDismiss" class="small-key">CLOSE</button>
    </div>`, ev => {
    const id = ev.target.closest("button")?.id;
    if (!id) return;
    if (id === "searchDismiss" || scanner.current?.from !== "search") return closeSheet();
    if (id === "searchProgressPause") {
      scanner.togglePause();
      showSearchProgress();
    } else if (id === "searchReturn") {
      closeSheet(false, returnToSearch);
    } else if (id === "searchJump") {
      // Live Feed from Search always resumes waiting calls before new arrivals.
      closeSheet();
      scanner.jumpFromPlayback();
    }
  });
  showSearchProgress();
}

export let showSleep, cancelSleep, sleepActive = false;
export function initPlaybackControls(expire) {
  $("searchProgress").onclick = openSearchProgress;
  $("queueBtn").onclick = $("searchQueue").onclick = openQueue;
  const limit = $("maxAge");
  const saved = pref.get("maxAge", 0);
  scanner.maxAge = [...limit.options].some(option => Number(option.value) === saved) ? saved : 0;
  limit.value = String(scanner.maxAge);
  limit.onchange = () => {
    const value = Number(limit.value);
    if (value && (!scanner.maxAge || value < scanner.maxAge) &&
        !confirm("Skip waiting calls older than " + limit.selectedOptions[0].textContent + " now and on future listens?")) {
      limit.value = String(scanner.maxAge);
      return;
    }
    scanner.maxAge = value;
    pref.set("maxAge", value);
    scanner.pruneQueue();
  };

  const size = $("maxQueueSize");
  const savedSize = pref.get("maxQueueSize", 0);
  scanner.setQueueLimit([...size.options].some(o => Number(o.value) === savedSize) ? savedSize : 0);
  size.value = String(scanner.maxQueueSize);
  size.onchange = () => {
    const value = Number(size.value);
    const excess = scanner.waitingCount - value;
    if (value && excess > 0 && !confirm("Skip the oldest " + excess + " waiting call" + (excess === 1 ? "" : "s") + " now?")) {
      size.value = String(scanner.maxQueueSize);
      return;
    }
    scanner.setQueueLimit(value);
    pref.set("maxQueueSize", value);
  };

  // Wall time includes time spent suspended by a mobile browser.
  let deadline = 0, timer;
  function tick() {
    const remaining = deadline - Date.now();
    if (deadline && remaining <= 0) {
      deadline = 0;
      clearTimeout(timer);
      expire();
      return;
    }
    if (deadline) {
      const seconds = Math.ceil(remaining / 1000);
      const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
      const time = parts.map(n => String(n).padStart(2, "0")).join(":");
      setText("sleepLeft", time + " left");
      setText("sleepLine", "Sleep " + time);
      if ($("quickSleepLeft")) setText("quickSleepLeft", $("sleepLeft").textContent);
    }
    scanner.pruneQueue();
    if (!document.hidden) showQueueAge();
  }
  function arm(minutes) {
    clearTimeout(timer);
    deadline = minutes ? Date.now() + minutes * 60000 : 0;
    if (deadline) timer = setTimeout(tick, minutes * 60000);
    $("sleepCancel").hidden = !deadline;
    setText("sleepStart", deadline ? "RESTART" : "START");
    sleepActive = !!deadline;
    if (!deadline) {
      setText("sleepLeft", "Off");
      setText("sleepLine", "");
    }
    if ($("quickMinutes")) {
      $("quickMinutes").value = $("sleepMinutes").value;
      $("quickCancel").hidden = !deadline;
      setText("quickStart", deadline ? "RESTART" : "START");
      if (!deadline) setText("quickSleepLeft", "Off");
    }
    tick();
    scheduleDraw();
  }
  function start(n) {
    if (!Number.isInteger(n) || n < 1 || n > 1440) {
      toast("Enter 1 to 1440 whole minutes");
      return false;
    }
    $("sleepMinutes").value = n;
    arm(n);
    toast("Sleep timer started");
    return true;
  }
  $("sleepStart").onclick = () => start($("sleepMinutes").valueAsNumber);
  cancelSleep = () => {
    if (!deadline) return toast("Sleep timer is off");
    arm(0);
    toast("Sleep timer canceled");
  };
  $("sleepCancel").onclick = cancelSleep;
  showSleep = () => {
    const presets = [5, 10, 15, 20, 30, 45, 60, 120].map(n =>
      `<button type="button" class="small-key" data-minutes="${n}">${n % 60 === 0 ? n / 60 + " hr" : n + " min"}</button>`).join("");
    openSheet("Sleep timer", `<p id="quickSleepLeft">${esc($("sleepLeft").textContent)}</p>
      <div class="sleep-presets">${presets}</div>
      <label class="field" for="quickMinutes">Minutes</label>
      <div class="quick-sleep-input">
        <input id="quickMinutes" type="number" inputmode="numeric" min="1" max="1440" step="1">
        <button class="small-key" id="quickStart" data-start>${deadline ? "RESTART" : "START"}</button>
      </div>
      <div class="row-btns">
        <button class="small-key" id="quickCancel" data-cancel ${deadline ? "" : "hidden"}>CANCEL TIMER</button>
        <button class="small-key" data-close-sleep>CLOSE</button>
      </div>`, ev => {
      const preset = ev.target.closest("[data-minutes]");
      if (preset) start(Number(preset.dataset.minutes));
      else if (ev.target.closest("[data-start]")) start($("quickMinutes").valueAsNumber);
      else if (ev.target.closest("[data-cancel]")) cancelSleep();
      else if (ev.target.closest("[data-close-sleep]")) closeSheet();
    });
    $("quickMinutes").value = $("sleepMinutes").value;
  };
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("pageshow", tick);
  setInterval(tick, 1000);
}
