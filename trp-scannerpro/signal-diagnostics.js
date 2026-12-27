// Call Details only. The copy action uses the same rows, even in closed panels.
import { escapeHtml as esc } from "/api/client.js";
import { signalDiagnostics } from "./signal-matches.js?v=1.6.0-40";

const finite = Number.isFinite;
const fixed = n => n.toFixed(2);
const signed = n => (n > 0 ? "+" : "") + fixed(n);
const duration = n => finite(n) ? fixed(n) + " s" : "";
const hz = n => finite(n) && n > 0 ? n + " Hz" : "—";
const position = n => {
  if (!finite(n)) return "";
  const ticks = Math.round(n * 100);
  return String(Math.floor(ticks / 6000)).padStart(2,"0") + ":" + fixed(ticks % 6000 / 100).padStart(5,"0");
};
const method = origin => origin === "frame" ? "Digital frame" : origin === "audio" ? "Audio" : "Unknown";
const kind = p => ({
  two_tone:"Two-tone", hi_low:"Hi-low", long:"Long tone", pulsed:"Pulsed", sequence:"Sequence",
  beep:"Beep", digits:p.knox ? "KNOX" : "DTMF", morse:"Morse"
})[p.pattern] || p.pattern || "Unknown pattern";
const join = parts => parts.filter(Boolean).join(" · ");
const note = (text, state = "") => text ? `<div data-diag-line class="diag-note ${state}">${esc(String(text))}</div>` : "";
const row = (label, value, state = "") => value === "" || value == null ? "" :
  `<div data-diag-line class="diag-row ${state}"><span>${esc(label)}</span> <b>${esc(String(value))}</b></div>`;
const nameOfTone = (p,i) => "Tone " + (p.pattern === "two_tone" ? (i ? "B" : "A") : i+1);

function comparison(p, c) {
  const frame = p.origin === "frame";
  let html = row(c.pass ? "Current match" : "Closest signal", c.name, c.pass ? "match" : "");
  if (p.pattern === "beep" && c.def.pattern === "long") {
    html += note("TRP 0.8.4 and later also check beeps of at least 0.85 s against long tone signals.");
  }
  html += row("Base tolerance", frame ? "±(15.7 Hz + 0.50%)" : "±1.50%") +
    row("Configured extra", fixed(c.extra) + "%");
  c.tones.forEach(({hz:target,heard,delta,base,limit,pass},i)=>{
    const diff = heard - target;
    const state = pass ? "pass" : "miss";
    html += '<div class="diag-tone">' + row(nameOfTone(p,i), pass ? "✓ Pass" : "✕ Fail", state) +
      row("Detected", hz(heard)) + row("Configured", hz(target)) +
      row("Difference", signed(diff) + " Hz") + row("Deviation", signed(diff / target * 100) + "%") +
      (frame ? row("Base allowance", "±" + fixed(base) + " Hz") : "") +
      row("Total tolerance", "±" + fixed(limit) + " Hz (" + fixed(100 * limit / target) + "%)") +
      (!pass ? row("Outside by", fixed(delta-limit) + " Hz", "miss") : "") +
      row("Duration", duration(p.lengths?.[i])) + "</div>";
  });
  if (!c.reversed) {
    html += row("Minimum extra needed",fixed(c.required)+"%", c.pass ? "" : "near");
    if (!c.pass) html += note("Total Extra tolerance setting for this pattern, rounded up. Check other calls before changing TRP.");
  }
  return html;
}

function patternCard(item, index, source) {
  const {pattern:p, state, recorded, comparisons, names} = item;
  const tones = Array.isArray(p.tones) ? p.tones : [];
  const code = typeof p.digits === "string" ? p.digits : "";
  const heading = join([position(p.pos), kind(p), p.format]);
  const frequencies = tones.length ? tones.map(hz).join(" → ") : "";
  const status = state === "match" ? "Current match" : state === "near" ? "Near match" : "No match";
  let html = `<details class="diag-card"${index === 0 ? " open" : ""}><summary><b data-diag-line>${esc(heading)}</b>` +
    note(join([frequencies, code]) || p.text || "No frequencies saved") +
    (recorded.length ? note("Recorder match · " + recorded.join(", "), "pass") : "") +
    note(status + (names ? " · " + names.join(", ") : ""),state) + "</summary>";
  html += row("Detection", method(p.origin)) + row("Duration", duration(p.len)) +
    row("Transmitting unit", source(p.src)) + row("Cycles",p.cycles) +
    (finite(p.level) ? row("Level", p.level+" dBm0") : "");
  if (tones.length && !p.origin && comparisons.length) html += note("Origin unavailable. Using audio tolerance.");
  if (Array.isArray(p.lengths) && !comparisons.length) {
    html += row(p.pattern === "morse" ? "Dot length" : "Tone lengths", p.lengths.map(duration).join(" + "));
  }
  html += note(item.message, state) + note(item.filtered,"near");
  if (names?.length > 1) html += note("Multiple configured signals match this pattern.","near");
  for (const c of comparisons) html += comparison(p,c);
  if (item.shared?.length) html += note("If the same extra setting is applied to these signals, they also match this recording: " + item.shared.join(", "), "near");
  if (item.overlap?.length) html += note("At that setting the frequency ranges overlap with " + item.overlap.join(", ") + ". Other calls could match both.", "near");
  return html + "</details>";
}

function individualTone(t, source) {
  const value = typeof t === "object" ? t.value : t;
  const label = t.type === "dtmf" || t.type === "knox" ? t.type.toUpperCase() + " " + (value ?? "—")
    : t.type === "call_progress" ? (value || "—") + " Hz" : hz(Number(value));
  return '<div class="diag-tone">' + row(position(t.pos) || "Tone", label) +
    note(join([duration(t.len), method(t.origin), finite(t.level) ? t.level + " dBm0" : "", source(t.src)])) + "</div>";
}

export function diagnosticHtml(record, defs, source) {
  const report = signalDiagnostics(record, defs);
  let html = '<section class="signal-report"><h4 class="dt-head">SIGNAL DIAGNOSTICS</h4>';
  if (report.recorded.length) html += note("Recorder match · " + report.recorded.join(", "),"pass");
  html += note(report.message);
  report.patterns.forEach((item,i) => { html += patternCard(item,i,source); });
  if (report.individual.length) {
    html += `<details class="diag-card"${report.patterns.length ? "" : " open"}><summary data-diag-line>Individual tones (${report.individual.length})</summary>`;
    for (const tone of report.individual) html += individualTone(tone,source);
    html += "</details>";
  }
  return html + '<button type="button" class="small-key" data-copy-diag>COPY DIAGNOSTICS</button></section>';
}

export async function copyDiagnostics(button, context) {
  const panel = button.closest(".signal-report");
  const lines = [...panel.querySelectorAll("[data-diag-line]")].map(el=>el.textContent.trim());
  const text = [context, ...lines].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!button.isConnected) return false;
    // HTTP and restricted webviews can deny clipboard access. Allow manual copy.
    const area = panel.querySelector("textarea") || document.createElement("textarea");
    area.readOnly = true;
    area.setAttribute("aria-label","Signal diagnostics to copy");
    area.value = text;
    panel.append(area);
    area.focus();
    area.select();
    return false;
  }
}
