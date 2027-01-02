// TRP signal definitions belong to one system. Recordings refer to them by ID.
import { diagnosticHtml } from "./signal-diagnostics.js?v=1.7.5-11";
import { signalMatches } from "./signal-matches.js?v=1.7.5-11";
import { escapeHtml as esc } from "/api/client.js";
import { onHold, enableRowOrder, applySavedOrder } from "./lists.js?v=1.7.5-11";
import { searchFor } from "./search.js?v=1.7.5-11";
import { $, beep, openPanel, dur, FLAGS, flagOf, pref, rec, scanner, scheduleDraw, systemConfig, toast, unitLabel } from "./app.js?v=1.7.5-11";

let colors, flashOnly;
export const signalKey = (sys, id) => JSON.stringify([sys, id]);
function colorFor(sys, id) {
  const color = colors[signalKey(sys, id)];
  return typeof color === "string" ? flagOf(color) : "";
}
export const signalName = def => def.name?.trim() || def.id;

// TRP replaces the configuration on change. Reuse matches during screen redraws,
// but read today's names and user colors independently of the match results.
let lastRecord, lastDefs, lastMatches;
export function callSignals(record) {
  if (!record || (!record.signals?.length && !record.tone_patterns?.length)) return [];
  const sys = record.short_name;
  const defs = systemConfig(sys)?.signals;
  if (record !== lastRecord || defs !== lastDefs) {
    lastMatches = signalMatches(record, defs ?? []);
    lastRecord = record;
    lastDefs = defs;
  }
  return Array.from(lastMatches, ([id, patterns]) => {
    const def = defs?.find(d => d.id === id);
    return { id, name: def ? signalName(def) : id, color: colorFor(sys, id), patterns };
  });
}

export function signalDetails(record) {
  const signals = callSignals(record);
  const diagnostics = $("signalDiagnostics").checked
    ? diagnosticHtml(record, systemConfig(record.short_name)?.signals ?? [], src => {
      if (!(src > 0)) return "";
      const unit = record.srcList?.find(u => u.src === src) ?? {src};
      const name = unitLabel(record.short_name, unit);
      return name ? name + " (" + src + ")" : "UID " + src;
    }) : "";
  if (!signals.length) return diagnostics;
  return '<h4 class="dt-head">SIGNALS</h4>' + signals.map(({name, patterns}) => {
    const matches = patterns.map(p => {
      const tones = Array.isArray(p.tones) ? p.tones.filter(Number.isFinite) : [];
      const kind = {two_tone:"Two-tone", hi_low:"Hi-low", morse:"Morse", digits:"Digits", long:"Long tone",
        pulsed:"Pulsed", sequence:"Sequence", beep:"Beep", other:"Other"}[p.pattern] || p.pattern;
      const pattern = [kind, p.format, tones.length ? tones.join(" → ") + " Hz" : ""]
        .filter(Boolean).join(" · ");
      return `<div class="dt-row"><span>${Number.isFinite(p.pos) ? esc(dur(p.pos)) : ""}</span><b>${esc(pattern || p.text || "")}</b></div>`;
    }).join("");
    return `<div class="dt-signal"><strong>${esc(name)}</strong>${matches}</div>`;
  }).join("") + diagnostics;
}

// Keep the flash tied to one playback, even across pauses and redraws.
let started, flashing, timer, showFlashColor = false;
function playbackStarted() {
  const current = scanner.current;
  if (!current || current === started) return;
  started = current;
  clearTimeout(timer);
  flashing = null;
  if ($("disableCustomBacklights").checked || !flashOnly || !callSignals(current.entry.record).some(s => s.color)) return;
  const begin = () => {
    if (scanner.current !== current || scanner.paused || !flashOnly) return;
    flashing = current;
    scheduleDraw();
    timer = setTimeout(() => {
      flashing = null;
      scheduleDraw();
    }, 3000);
  };
  // The audio player may schedule the recording after a local alert tone.
  const player = scanner.player;
  const delay = player.ctx ? player.startCtx - player.ctx.currentTime : 0;
  if (delay > 0) timer = setTimeout(begin, delay * 1000);
  else begin();
}

export function playbackTint(signals, talkgroupColor) {
  const current = scanner.current?.pending ? null : scanner.current;
  const flash = !!current && current === flashing && flashOnly;
  // A short recording can finish before the initial flicker hands off to the talkgroup.
  if (current) showFlashColor = flash;
  if ($("disableCustomBacklights").checked) return "";
  const color = !flashOnly || showFlashColor ? signals.find(s => s.color)?.color : "";
  $("lcd").classList.toggle("signal-flash", flash && !!color);
  return color || talkgroupColor;
}

// Native option styling varies across phones. Use the LCD palette for every choice.
function closeColors() {
  const palette = $("signalList").querySelector(".signal-palette");
  if (!palette) return;
  const trigger = palette.previousElementSibling.querySelector(".signal-color");
  trigger.setAttribute("aria-expanded", "false");
  palette.remove();
  return trigger;
}

function toggleColors(row, trigger, id) {
  if (closeColors() === trigger) return;
  const palette = document.createElement("div");
  palette.className = "signal-palette";
  for (const [value, label] of Object.entries({"": "Default", ...FLAGS})) {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.dataset.backlight = value;
    choice.textContent = label;
    choice.setAttribute("aria-pressed", value === row.dataset.backlight);
    choice.onclick = () => {
      if (value) colors[id] = value;
      else delete colors[id];
      row.dataset.backlight = value;
      trigger.textContent = label;
      pref.set("signalBacklights", colors);
      trigger.dispatchEvent(new Event("change", {bubbles:true}));
      closeColors().focus({preventScroll:true});
      scheduleDraw();
    };
    palette.append(choice);
  }
  trigger.setAttribute("aria-expanded", "true");
  row.after(palette);
  palette.scrollIntoView({block:"nearest"});
}

// Display only. Never reorder the recorder definitions used for matching and playback.
function signalOrders() {
  const saved = pref.get("signalOrder", {});
  return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
}

export function orderedSignals(sys, defs) {
  const saved = signalOrders()[sys];
  if (!Array.isArray(saved)) return defs;
  const byId = new Map(defs.map(d => [d.id, d]));
  return applySavedOrder(saved, byId.keys()).map(id => byId.get(id));
}

function saveSignalOrder(sys, ids) {
  const next = { ...signalOrders(), [sys]: ids };
  if (!ids) delete next[sys];
  pref.set("signalOrder", next);
  if (JSON.stringify(signalOrders()) === JSON.stringify(next)) return true;
  toast("Could not save on this device");
  return false;
}

export function drawSignalSettings() {
  const systems = [...(rec.config?.systems ?? []), ...(rec.config?.conventional ?? [])];
  const list = $("signalList");
  list.replaceChildren();
  for (const sys of systems) {
    if (!sys.signals?.length) continue;
    const header = document.createElement("div");
    header.className = "signal-heading";
    const heading = document.createElement("h3");
    heading.textContent = sys.name || sys.shortName;
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "small-key";
    reset.textContent = "RESET ORDER";
    reset.setAttribute("aria-label", "Reset order for " + heading.textContent);
    reset.hidden = !Array.isArray(signalOrders()[sys.shortName]);
    reset.onclick = () => {
      if (saveSignalOrder(sys.shortName, null)) drawSignalSettings();
    };
    header.append(heading, reset);
    const group = document.createElement("div");
    group.className = "signal-rows";
    list.append(header, group);
    const defs = orderedSignals(sys.shortName, sys.signals);
    for (const def of defs) {
      const row = document.createElement("div");
      row.className = "list-row";
      const name = document.createElement("b");
      name.textContent = signalName(def);
      name.dataset.system = sys.shortName;
      name.dataset.signal = def.id;
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "signal-color";
      trigger.setAttribute("aria-expanded", "false");
      row.dataset.backlight = colorFor(sys.shortName, def.id);
      trigger.textContent = FLAGS[row.dataset.backlight] || "Default";
      trigger.onclick = () => toggleColors(row, trigger, signalKey(sys.shortName, def.id));
      row.append(name, trigger);
      group.append(row);
    }
    enableRowOrder(defs.slice(), next => {
      if (!saveSignalOrder(sys.shortName, next.map(d => d.id))) return false;
      reset.hidden = false;
    }, group, signalName);
  }
  $("signalHint").hidden = !list.childElementCount;
  if (!list.childElementCount) {
    list.textContent = rec.config ? "No signals configured. Add signals to a system in Trunk Recorder Pro." : "Waiting for the recorder’s signal list…";
  }
}

export function initSignals() {
  const list = $("signalList");
  // Close an expanded palette before measuring the rows for dragging.
  for (const event of ["pointerdown", "keydown"]) list.addEventListener(event, ev => {
    if (ev.target.closest(".order-handle")) closeColors();
  }, true);
  onHold(list, "b", name => {
    closeColors();
    if (searchFor({system:name.dataset.system, signal:name.dataset.signal})) openPanel("searchPanel");
  }, list.closest(".panel-body"));
  $("signalsPanel").addEventListener("click", e => {
    if (!e.target.closest(".signal-color, .signal-palette")) closeColors();
  });
  list.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const trigger = closeColors();
    if (trigger) {
      e.preventDefault();
      trigger.focus();
    }
  });
  const saved = pref.get("signalBacklights", {});
  colors = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  const disable = $("disableCustomBacklights");
  disable.checked = pref.get("disableCustomBacklights", false) === true;
  disable.onchange = () => {
    pref.set("disableCustomBacklights", disable.checked);
    if (disable.checked) {
      clearTimeout(timer);
      flashing = null;
      $("lcd").classList.remove("signal-flash");
    }
    scheduleDraw();
  };
  flashOnly = pref.get("signalFlash", false) === true;
  scanner.player.addEventListener("playing", playbackStarted);
  $("signalDiagnostics").checked = pref.get("signalDiagnostics", false) === true;
  $("signalDiagnostics").onchange = e => pref.set("signalDiagnostics", e.target.checked);
  $("signalFlash").checked = flashOnly;
  $("signalFlash").onchange = e => {
    flashOnly = e.target.checked;
    pref.set("signalFlash", flashOnly);
    scheduleDraw();
  };
  $("signalsBtn").onclick = () => {
    beep();
    history.replaceState({ panel: "menuPanel", signals: true }, "");
    history.pushState({ panel: "signalsPanel" }, "");
    $("menuPanel").hidden = true;
    $("signalsPanel").hidden = false;
    drawSignalSettings();
    $("signalsPanel").querySelector(".panel-body").scrollTop = 0;
  };
  rec.on("config", () => { if (!$("signalsPanel").hidden) drawSignalSettings(); });
}
