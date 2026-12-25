// TRP signal definitions belong to one system. Recordings refer to them by ID.
import { diagnosticHtml } from "./signal-diagnostics.js?v=1.5.6-6";
import { signalMatches } from "./signal-matches.js?v=1.5.6-6";
import { escapeHtml as esc } from "/api/client.js";
import { $, beep, dur, FLAGS, flagOf, pref, rec, scanner, scheduleDraw, systemConfig, unitLabel } from "./app.js?v=1.5.6-6";

let colors, flashOnly;
const key = (sys, id) => JSON.stringify([sys, id]);
function colorFor(sys, id) {
  const color = colors[key(sys, id)];
  return typeof color === "string" ? flagOf(color) : "";
}
const signalName = def => def.name?.trim() || def.id;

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

export function drawSignalSettings() {
  const systems = [...(rec.config?.systems ?? []), ...(rec.config?.conventional ?? [])];
  const list = $("signalList");
  list.replaceChildren();
  for (const sys of systems) {
    if (!sys.signals?.length) continue;
    const heading = document.createElement("h3");
    heading.textContent = sys.name || sys.shortName;
    list.append(heading);
    for (const def of sys.signals) {
      const row = document.createElement("label");
      row.className = "list-row";
      const name = document.createElement("b");
      name.textContent = signalName(def);
      const select = document.createElement("select");
      select.add(new Option("Default", ""));
      for (const [value, label] of Object.entries(FLAGS)) select.add(new Option(label, value));
      select.value = colorFor(sys.shortName, def.id);
      row.dataset.backlight = select.value;
      select.onchange = () => {
        const k = key(sys.shortName, def.id);
        if (select.value) colors[k] = select.value;
        else delete colors[k];
        row.dataset.backlight = select.value;
        pref.set("signalBacklights", colors);
        scheduleDraw();
      };
      row.append(name, select);
      list.append(row);
    }
  }
  if (!list.childElementCount) {
    list.textContent = rec.config ? "No signals configured. Add signals to a system in Trunk Recorder Pro." : "Waiting for the recorder’s signal list…";
  }
}

export function initSignals() {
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
