// Playback queue and one-shot sleep timer. No changes to the recorder or playback speed.
import { escapeHtml as esc } from "/api/client.js";
import { entryKey } from "./engine.js?v=1.3.2-1";
import { $, beep, dur, hms, keysLocked, pref, scanner, speed, systemLabel, tgName, toast } from "./app.js?v=1.3.2-1";
import { openSheet, closeSheet } from "./lists.js?v=1.3.2-1";

function setText(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}

export function showQueueAge() {
  const oldest = scanner.oldestWaiting;
  const age = Number.isFinite(oldest) ? dur((Date.now() - oldest) / 1000) : "";
  setText("queueAge", age);
  const label = "Playback queue, " + scanner.waitingCount +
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
  const row = (title, value) => `<div class="dt-row"><span>${esc(title)}</span><b>${esc(String(value))}</b></div>`;
  const html = row("Waiting recordings", scanner.waitingCount) +
    row("Estimated playback", dur(Math.ceil(seconds / speed))) +
    row("Oldest finished", age ? hms(new Date(oldest)) : "—") + row("Time behind", age || "—") +
    (groups.size ? '<div class="dt-head">WAITING BY TALKGROUP</div>' : "");
  const groupRows = [...groups.values()].sort((a,b) => b.count - a.count).map(g => row(g.name + " · " + systemLabel(g.system), g.count)).join("");
  const list = $("queueGroups");
  if (list.innerHTML !== groupRows) list.innerHTML = groupRows;
  const totals = $("queueTotals");
  if (totals.innerHTML !== html) totals.innerHTML = html;
  $("catchQueue").disabled = $("clearQueue").disabled = !scanner.waitingCount;
}

function openQueue(event) {
  event.stopPropagation();
  if (keysLocked) return beep(false);
  beep();
  openSheet("Playback queue", `<div id="queueTotals"></div><div class="queue-groups" id="queueGroups"></div>
    <p class="panel-note">Catch Up exits replay or Search and resumes the queue at your selected speed. Clear Queue leaves the current call playing.</p>
    <div class="choices">
      <button id="catchQueue" class="small-key">CATCH UP</button>
      <button id="recentQueue" class="small-key">SKIP TO LAST 30 SEC</button>
      <button id="clearQueue" class="small-key danger">CLEAR QUEUE</button>
      <button id="jumpQueue" class="small-key">JUMP TO LIVE</button>
    </div><div class="row-btns"><button id="closeQueue" class="small-key">CLOSE</button></div>`, (ev) => {
    switch (ev.target.closest("button")?.id) {
      case "catchQueue":
        scanner.catchUpQueue();
        toast("Playing queue at " + speed + "×");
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

export function initPlaybackControls(expire) {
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
      setText("sleepLeft", parts.map(n => String(n).padStart(2, "0")).join(":") + " left");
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
    if (!deadline) setText("sleepLeft", "Off");
    tick();
  }
  $("sleepStart").onclick = () => {
    const n = $("sleepMinutes").valueAsNumber;
    if (!Number.isInteger(n) || n < 1 || n > 1440) return toast("Enter 1 to 1440 whole minutes");
    arm(n);
    toast("Sleep timer started");
  };
  $("sleepCancel").onclick = () => arm(0);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("pageshow", tick);
  setInterval(tick, 1000);
}
