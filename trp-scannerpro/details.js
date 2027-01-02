// TRP ScannerPro: a line of the history held (1.2.3) opens a box with everything about that
// recording: the call, the talkgroup, the radios that talked and the system. A radio in it searches
// that radio's calls; SEARCH THIS TALKGROUP searches the talkgroup's; DOWNLOAD saves the
// audio (when the recorder still has it).
import { encryption, noAudio } from "./engine.js?v=1.7.5-11";
import { quality, frameTotals, callNumber, lostFrames, lostDuration, radioFields, recordingFile, recordingMetadata } from "./recording.js?v=1.7.5-11";
import { canShareAudio, saveFile, shareFiles } from "./downloads.js?v=1.7.5-11";
import { siteActivity } from "./radio.js?v=1.7.5-11";
import { escapeHtml as esc } from "/api/client.js";
import { transcript, expectsTranscript } from "./transcripts.js?v=1.7.5-11";
import { avoidStatus, openAvoidOptions, lookupTranscript } from "./app.js?v=1.7.5-11";
import {
  $, bookmarks, toggleBookmark, alertTgs, beep, dur, flagHtml, FLAGS, hms, isPatched, myTgName, myUnit, openPanel, rec, recordingInfo, recordingUrl,
  pref, scanner, startOf, systemLabel, SYSTYPE, tgDesc, tgFlag, tgGroup, tgInfo, tgName, tgTag, toast,
  TONES, unitFlag, ymd
} from "./app.js?v=1.7.5-11";
import { copyDiagnostics } from "./signal-diagnostics.js?v=1.7.5-11";
import { signalDetails } from "./signals.js?v=1.7.5-11";
import { tgKey } from "./engine.js?v=1.7.5-11";
import { clearAvoidButton, closeSheet, onHold, openSheet } from "./lists.js?v=1.7.5-11";
import { searchFor } from "./search.js?v=1.7.5-11";

const row = (label, value) => (value === "" || value == null ? "" : `<div class="dt-row"><span>${esc(label)}</span><b>${value}</b></div>`);
const yesNo = (v) => (v ? "Yes" : "No");
const mhz = (f) => `${(f / 1e6).toFixed(5).replace(/0$/, "")} MHz`;

// The radios that talked, in the order they first keyed up, each with every time it keyed up.
function talkers(r) {
  const list = r.srcList?.length ? r.srcList : r.src > 0 ? [{ src: r.src, pos: 0 }] : [];
  const by = new Map();
  for (const s of list) {
    if (!(s.src > 0)) continue;
    const u = by.get(s.src) ?? { src: s.src, tag: "", at: [] };
    if (s.tag && !u.tag) u.tag = s.tag;
    // Keep the last valid fix reported for this radio in this call.
    if (Number.isFinite(s.lat) && Math.abs(s.lat) <= 90 && Number.isFinite(s.lon) && Math.abs(s.lon) <= 180)
      u.gps = s.lat.toFixed(6) + ", " + s.lon.toFixed(6);
    u.at.push(dur(Math.max(0, Math.floor(s.pos ?? 0))));
    by.set(s.src, u);
  }
  return [...by.values()];
}

function drawQuality(r) {
  const btn = $("qualityBtn");
  btn.toggleAttribute("hidden", !r || (!$("displayQuality").checked && !btn.classList.contains("spectrum")));
  if (!r) return;
  const { snr, clean } = quality(r);
  const bars = Number.isFinite(snr) ? 1 + Number(snr >= 5) + Number(snr >= 10) + Number(snr >= 20) : 0;
  btn.querySelectorAll("i").forEach((bar, i) => bar.classList.toggle("filled", i < bars));
  const label = clean == null ? "—" : clean.toFixed(1).replace(/\.0$/, "") + "%";
  $("qualityPct").textContent = label;
  btn.setAttribute("aria-label", `Recording quality, SNR ${bars ? snr.toFixed(1) + " dB" : "unavailable"}, clean voice ${clean == null ? "unavailable" : label}`);
}

// Call copies store the receiver ID, not its position in the source list.
function radioSource(id) {
  if (!Number.isInteger(id)) return "Unknown";
  const configured = rec.config?.sources?.find(s => s.id === id);
  const active = rec.sources?.find(s => s.id === id);
  return configured?.name?.trim() || active?.label?.trim() || "Unknown";
}

function qualityHtml(r) {
  const { copy, snr, clean, grade } = quality(r);
  const totals = frameTotals(r, copy);
  const measure = (n, unit) => Number.isFinite(n) ? n.toFixed(1) + " " + unit : "";
  const lost = lostFrames(r, copy);
  const duration = lostDuration(r, lost);
  const gaps = lost > 0 && Array.isArray(r.errorList) ? r.errorList.filter(x =>
    x?.lost_frames > 0 && Number.isSafeInteger(x.lost_frames) && Number.isFinite(x.pos) && x.pos >= 0) : [];
  const rows = [
    row("Voice quality", grade),
    row("Clean voice", clean == null ? "" : clean.toFixed(1) + "%"),
    row("Signal strength", measure(r.signal ?? copy?.signal, "dBFS")),
    row("Noise floor", measure(r.noise, "dBFS")),
    row("Signal-to-noise", measure(snr, "dB")),
    row("Frequency error", r.freq_error ? measure(r.freq_error, "Hz") : ""),
    row("Voice frames", totals.frames),
    row("Bad frames", totals.bad),
    row("Lost frames", lost),
    row("Estimated audio lost", duration),
    lost > 0 ? '<p class="dt-loss">Missing voice frames can cause gaps even when clean voice is high.</p>' : "",
    gaps.length ? '<details class="dt-loss"><summary>Intervals with lost frames</summary>' +
      gaps.map(x => row(dur(x.pos) + (x.len > 0 && Number.isFinite(x.len) ? " – " + dur(x.pos + x.len) : ""),
        x.lost_frames + " lost")).join("") + "</details>" : "",
    row("Corrected bit errors", totals.errors)
  ].join("");
  return (rows || '<p class="dt-dim">No reception measurements for this recording.</p>')
    + row("Recording site", esc(r.site || copy?.site || ""))
    + row("Radio source", esc(radioSource(copy?.source_id)))
    + row("Receiver ID", Number.isInteger(copy?.source_id) ? copy.source_id : "");
}

function showQuality(ev) {
  ev.stopPropagation();
  const r = scanner.display?.record;
  if (!r) return;
  beep();
  openSheet("RECORDING QUALITY", `<p class="sub">${esc(tgName(r))} · ${esc(hms(startOf(r)))}</p>
    ${qualityHtml(r)}
    <div class="row-btns"><button type="button" class="small-key" data-close-quality>CLOSE</button></div>`,
    event => { if (event.target.closest("[data-close-quality]")) closeSheet(); });
}

const endReasons = new Map([
  ["terminator","Terminator"], ["squelch","Squelch closed"], ["nextTransmission","Next transmission"],
  ["timeout","Timeout"], ["tooLong","Length limit"], ["reassigned","Reassigned"], ["moved","Moved"],
  ["released","Released"], ["stopped","Stopped"], ["decoderFailed","Decoder failed"]
]);
const copyReasons = new Map([
  ["only","Only copy"], ["preferred","Preferred site"], ["mostAudio","Most clean audio"],
  ["fewestErrors","Fewest errors"], ["earliest","Heard first"], ["ownAudio","Unique audio"], ["duplicate","Duplicate"]
]);
const positiveId = id => Number.isSafeInteger(id) && id > 0 ? id : "";

function copiesHtml(r) {
  const copies = Array.isArray(r.copies) ? r.copies.filter(c => c && typeof c === "object") : [];
  if (copies.length < 2) return "";
  const {copy} = quality(r);
  const seconds = ms => Number.isFinite(ms) && ms >= 0 ? (ms / 1000).toFixed(2) : "";
  const level = n => Number.isFinite(n) ? n.toFixed(1) : "";
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : "";
  const metric = (label, read) => {
    const values = copies.map(read);
    if (values.every(v => v === "")) return "";
    return `<tr><th scope="row">${esc(label)}</th>${values.map(v =>
      `<td>${v === "" ? "—" : esc(String(v))}</td>`).join("")}</tr>`;
  };
  const heads = copies.map((c,i) => {
    const site = c.site || (positiveId(c.site_id) ? "Site " + c.site_id : "Copy " + (i+1));
    return `<th scope="col">${esc(site)}${c === copy ? "<small>Recorded site</small>" : ""}</th>`;
  }).join("");
  return `<details class="dt-copies"><summary>RECORDING COPIES (${copies.length})</summary>
    <div tabindex="0" role="region" aria-label="Compare recording copies"><table>
    <thead><tr><th scope="col">Site</th>${heads}</tr></thead><tbody>
    ${metric("Selection", c => copyReasons.get(c.fate) ?? c.fate ?? "")}
    ${metric("Radio source", c => positiveId(c.source_id) ? radioSource(c.source_id) : "")}
    ${metric("Receiver ID", c => positiveId(c.source_id))}
    ${metric("Audio (s)", c => seconds(c.audio_ms))}
    ${metric("Clean (s)", c => seconds(c.clean_ms))}
    ${metric("Signal (dBFS)", c => level(c.signal))}
    ${metric("SNR (dB)", c => level(c.snr))}
    ${metric("Voice frames", c => c.frames > 0 ? count(c.frames) : "")}
    ${metric("Bad frames", c => c.frames > 0 ? count(c.bad_frames) : "")}
    ${metric("Lost frames", c => count(c.lost_frames))}
    ${metric("Corrected bit errors", c => c.frames > 0 ? count(c.error_count) : "")}
    </tbody></table></div></details>`;
}

function encryptionDetails(e) {
  const r = e.record;
  if (!encryption(e)) return "";
  const history = scanner.historyRows.find(item => item.path === e.path);
  const status = scanner.current?.entry.path === e.path ? (scanner.paused ? "Paused" : "Playing")
    : history?.skippedEncryption || scanner.duplicateCalls.has(e.path) ? "Skipped"
    : scanner.played.some(item => item.path === e.path) ? "Played"
    : noAudio(e) ? "Unavailable" : scanner.autoPlayable(e) ? "Available" : "Manual only";
  const id = value => Number.isSafeInteger(value) && value >= 0 ? String(value) : "";
  return `<h4 class="dt-head">ENCRYPTION</h4>
    ${row("Encrypted", yesNo(r.encrypted))}
    ${row("Decrypted", yesNo(r.decrypted))}
    ${row("Audio available", yesNo(!noAudio(e)))}
    ${row("Playback", status)}
    ${row("Algorithm ID", id(r.algid))}
    ${row("Key ID", id(r.key_id))}`;
}

function detailsHtml(e) {
  const r = e.record;
  const sys = r.short_name;
  const key = tgKey(sys ?? "", r.talkgroup);
  const start = startOf(r);
  const len = Number(r.call_length) || 0;
  const end = r.stop_time ? new Date(r.stop_time * 1000) : new Date(start.getTime() + len * 1000);
  const day = start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const tone = alertTgs[key];
  const flag = tgFlag(sys, r.talkgroup);
  const patched = isPatched(r)
    ? r.patched_talkgroups.filter((t) => t !== r.talkgroup)
      .map((t) => esc(`${myTgName(tgKey(sys, t)) || tgInfo(sys, t)?.alphaTag || "TG"} (${t})`)).join("<br>")
    : "";
  const units = talkers(r).map((u) => {
    const mine = myUnit(sys, u.src);
    const theirs = u.tag || rec.unitName(sys, u.src) || "";
    const f = unitFlag(sys, u.src);
    return `<button type="button" class="dt-unit" data-unit="${u.src}">
      <span class="dt-unit-id">${flagHtml(f)}${u.src}</span>
      <span class="dt-unit-names">${mine?.name ? `<b>${esc(mine.name)}</b> (your name)<br>` : ""}${theirs ? esc(theirs) : mine?.name ? "" : "No name from the recorder"}</span>
      <span class="dt-unit-at">${esc(u.at.join(", "))}</span>
      ${u.gps ? `<span class="dt-gps">GPS · ${u.gps}</span>` : ""}
    </button>`;
  }).join("");
  const site = r.site || "";
  const skipped = scanner.duplicateCalls.get(e.path);
  const type = r.system_type ? SYSTYPE[r.system_type] ?? String(r.system_type).toUpperCase() : "";
  return `<p class="dt-talkgroup">${esc(tgName(r))}<span id="dtAvoid">${avoidStatus(key)}</span></p>
    <p class="sub">${esc(ymd(start))} ${esc(hms(start))} · tap a radio to search its calls</p>
    <div class="row-btns dt-actions">
      <button type="button" class="small-key" data-avoid-options>AVOID Talkgroup</button>
      ${clearAvoidButton(key)}
      <button type="button" class="small-key" data-search-tg>SEARCH THIS TALKGROUP</button>
      ${e.dropped ? "" : `<button type="button" class="small-key" data-bookmark="${esc(e.path)}">${bookmarks.has(e.path) ? "UNMARK" : "MARK"}</button>`}
      ${noAudio(e) ? "" : '<button type="button" class="small-key" data-download>DOWNLOAD</button>'}
      ${!noAudio(e) && canShareAudio() ? '<button type="button" class="small-key" data-share>SHARE</button>' : ""}
      <button type="button" class="small-key" data-close-details>CLOSE</button>
    </div>
    <h4 class="dt-head">CALL</h4>
    ${row("Call number", callNumber(r))}
    ${skipped ? row("Live Feed", "⧉ Skipped duplicate") : ""}
    ${skipped?.playedSite ? row("Reason", "Same talkgroup recorded at multiple sites")
      + row("Played recording from", esc(skipped.playedSite)) : ""}
    ${row("Date", esc(day))}
    ${r.clock_off === true || r.clock_off === 1 ? '<p class="dt-clock-warning">Recorder clock warning. Call times may be inaccurate.</p>' : ""}
    ${row("Start", esc(hms(start)))}
    ${row("End", esc(hms(end)))}
    ${row("Length", esc(dur(len)))}
    ${row("End reason", typeof r.end_reason === "string" ? esc(endReasons.get(r.end_reason) ?? r.end_reason) : "")}
    ${row("Frequency", r.freq ? esc(mhz(r.freq)) : "")}
    ${row("Emergency", yesNo(r.emergency))}
    ${!encryption(e) ? row("Encrypted", "No") : ""}
    ${(scanner.silentCalls.has(e.path) || scanner.lastSilentScan?.has(e.path)) ? row("Audio", "Digital Silence") : ""}
    ${row("Audio file", '<span id="callFilename">…</span>')}
    ${row("File size", '<span id="callFilesize">…</span>')}
    ${encryptionDetails(e)}
    <section id="callTranscript" hidden></section>
    <h4 class="dt-head">TALKGROUP</h4>
    ${row("Number", `${esc(String(r.talkgroup))} <span class="dt-dim">(hex ${Number(r.talkgroup).toString(16).toUpperCase()})</span>`)}
    ${row("Alpha tag", esc(r.talkgroup_tag || tgInfo(sys, r.talkgroup)?.alphaTag || ""))}
    ${row("Description", esc(tgDesc(r)))}
    ${row("Tag", esc(tgTag(r)))}
    ${row("Group", esc(tgGroup(r)))}
    <div id="callCoverage"></div>
    ${row("Patched with", patched)}
    ${row("Your name", esc(myTgName(key) || ""))}
    ${row("Alert tone", tone ? esc(TONES[tone] ?? tone) : "")}
    ${row("Flag", flag ? `${flagHtml(flag)}${esc(FLAGS[flag])}` : "")}
    <h4 class="dt-head">UNITS</h4>
    ${units || `<p class="dt-dim">No radio IDs on this call.</p>`}
    <h4 class="dt-head">SYSTEM</h4>
    ${row("Name", esc(systemLabel(sys)))}
    ${row("Short name", esc(sys ?? ""))}
    ${row("System ID", positiveId(r.system_id))}
    ${row("Site", esc(site))}
    ${row("Site ID", positiveId(r.site_id))}
    ${row("Type", esc(type))}
    ${radioFields(r).map(([label,value]) => row(label, esc(value))).join("")}
    <h4 class="dt-head">RECORDING QUALITY</h4>
    ${qualityHtml(r)}
    ${copiesHtml(r)}
    ${signalDetails(r)}`;
}

// Search opens once the box's own entry has left the back history, so the back gesture then
// closes Search and comes back here, as from any panel.
function thenSearch(what) {
  const go = () => searchFor(what) && openPanel("searchPanel");
  closeSheet(); // its entry leaves the history a moment later (history.back)
  let tries = 0;
  const wait = () => (history.state?.sheet && ++tries < 50 ? setTimeout(wait, 20) : go());
  setTimeout(wait, 0);
}

export function refreshTranscript(matches) {
  const section = $("callTranscript");
  if (!section?.entry || !matches(section.entry)) return;
  const text = transcript(section.entry);
  clearTimeout(section.timer);
  section.hidden = !text && !expectsTranscript(section.entry);
  if (section.hidden) return;
  if (!section.firstChild) section.innerHTML = '<h4 class="dt-head">TRANSCRIPT</h4><div style="overflow-wrap:anywhere"></div><button class="small-key" data-refresh-transcript hidden>REFRESH</button>';
  const timedOut = Date.now() >= section.retryUntil;
  section.querySelector("div").textContent = text || (timedOut ? "No transcript available yet." : "Waiting for transcription…");
  section.querySelector("button").hidden = !!text || !timedOut;
  if (!text && !timedOut) section.timer = setTimeout(() => {
    if (!section.isConnected) return;
    lookupTranscript(section.entry);
    refreshTranscript(e => e === section.entry);
  }, 5000);
}

function openDetails(e) {
  if (!e?.record) return;
  let audio;
  openSheet("Call Details", detailsHtml(e), async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const r = e.record;
    if (b.matches("[data-avoid-options]")) {
      beep();
      openAvoidOptions(e, () => openDetails(e));
    } else if (b.matches("[data-refresh-transcript]")) {
      const section = $("callTranscript");
      section.retryUntil = Date.now() + 60000;
      refreshTranscript(entry => entry === e);
      b.disabled = true;
      try { await lookupTranscript(e, true); }
      finally { b.disabled = false; }
    } else if (b.matches("[data-copy-diag]")) {
      const context = [systemLabel(r.short_name), tgName(r), "TGID " + r.talkgroup,
        ymd(startOf(r)), hms(startOf(r))].join(" · ");
      const copied = await copyDiagnostics(b, context);
      if (b.isConnected) toast(copied ? "Diagnostics copied" : "Use Copy on the selected text");
    } else if (b.dataset.unit) {
      beep();
      thenSearch({ system: r.short_name, unit: b.dataset.unit });
    } else if (b.dataset.searchTg !== undefined) {
      beep();
      thenSearch({ system: r.short_name, talkgroup: r.talkgroup });
    } else if (b.hasAttribute("data-bookmark")) {
      beep();
      toggleBookmark(e);
    } else if (b.matches("[data-download], [data-share]")) {
      beep();
      b.disabled = true;
      try {
        audio ??= recordingFile(recordingInfo(e));
        const file = await audio;
        if (b.hasAttribute("data-share")) {
          if (b.isConnected) await shareFiles([file], toast);
        } else saveFile(file);
      } catch {
        audio = null;
        toast("The recorder could not provide this call's audio");
      } finally {
        b.disabled = false;
      }
    } else if (b.dataset.closeDetails !== undefined) {
      beep(false);
      closeSheet();
    }
  });
  $("sheetBody").closest(".sheet").scrollTop = 0;
  siteActivity($("callCoverage"),rec,e.record.short_name,e.record.talkgroup);
  const filename = $("callFilename"), filesize = $("callFilesize");
  if (noAudio(e)) {
    filename.textContent = e.dropped ? "Not saved" : "Unavailable";
    filesize.textContent = "—";
    return;
  }
  $("callTranscript").entry = e;
  $("callTranscript").retryUntil = Date.now() + 60000;
  refreshTranscript(() => true);
  lookupTranscript(e);
  const base = e.path?.split("/").pop();
  filename.textContent = base || "—";
  if (!base) {
    filesize.textContent = "—";
    return;
  }
  recordingMetadata(recordingUrl(e)).then(({format, size}) => {
    if (!filename.isConnected) return;
    filename.textContent = format ? base + "." + format : base;
    filesize.textContent = size;
  });
}

// A parallel tap after the call filters excludes alerts, key sounds and the
// media-session loop. Never insert the analyser into the playback path.
function initSpectrum(player) {
  const option = $("audioSpectrum"), button = $("qualityBtn");
  const background = $("spectrumBackground"), lcd = $("lcd");
  let dispose;
  function enable() {
    const watermark = background.checked;
    const host = watermark ? lcd : button;
    const canvas = document.createElement("canvas");
    canvas.width = 158;
    const steps = watermark ? 20 : 7, bottom = steps * 3;
    canvas.height = bottom + 2;
    canvas.setAttribute("aria-hidden", "true");
    const ink = canvas.getContext("2d");
    if (!ink) return;
    let resize, fit;
    if (watermark) {
      canvas.className = "spectrum-watermark";
      lcd.classList.add("spectrum-background");
      // Use local coordinates even when fullscreen zooms or rotates the LCD.
      const row = $("tgname").parentElement;
      resize = new ResizeObserver(schedule);
      resize.observe(lcd);
      for (const line of lcd.querySelectorAll(".lcd-row")) resize.observe(line);
      fit = () => {
        canvas.style.height = Math.max(0, lcd.clientHeight - row.offsetTop - row.offsetHeight - 2) + "px";
      };
    } else button.classList.add("spectrum");
    host.append(canvas);
    const peaks = new Uint8Array(16), hold = new Uint8Array(16);
    let analyser, bins, edges, source, timer, frame;

    function paint() {
      if (player.ctx.currentTime < player.startCtx) return;
      analyser.getByteFrequencyData(bins);
      ink.clearRect(0, 0, canvas.width, canvas.height);
      ink.fillStyle = getComputedStyle(button).color;
      for (let i = 0; i < peaks.length; i++) {
        let level = 0;
        for (let j = edges[i]; j < edges[i+1]; j++) level = Math.max(level, bins[j]);
        const bars = Math.round(level * steps / 255);
        if (bars >= peaks[i]) {
          peaks[i] = bars;
          hold[i] = 3;
        } else if (hold[i]) hold[i]--;
        else peaks[i]--;
        const x = i * 10;
        for (let n = 0; n < bars; n++) ink.fillRect(x, bottom - n * 3, 8, 2);
        if (peaks[i]) ink.fillRect(x + 1, bottom - peaks[i] * 3, 6, 1);
      }
    }

    function stop() {
      clearInterval(timer);
      if (source) player.setSpectrumAnalyser(null);
      source = null;
      peaks.fill(0);
      hold.fill(0);
      ink.clearRect(0, 0, canvas.width, canvas.height);
    }

    function sync() {
      frame = 0;
      fit?.();
      const box = canvas.getBoundingClientRect();
      const visible = !document.hidden && box.width && box.height && host.contains(
        document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      const next = visible && player.playing ? player.src : null;
      if (source === next) return;
      stop();
      if (!next) return;
      if (!analyser) {
        analyser = player.ctx.createAnalyser();
        analyser.fftSize = player.ctx.sampleRate > 64000 ? 4096 : 2048;
        analyser.minDecibels = -78;
        analyser.maxDecibels = -18;
        analyser.smoothingTimeConstant = 0.35;
        bins = new Uint8Array(analyser.frequencyBinCount);
        // Logarithmic bands from 100 Hz to 4 kHz, adjusted to the device sample rate.
        edges = Array.from({length: 17}, (_, i) =>
          Math.round(100 * 40 ** (i / 16) * analyser.fftSize / player.ctx.sampleRate));
      }
      player.setSpectrumAnalyser(analyser);
      source = next;
      timer = setInterval(paint, 50);
    }
    function schedule() {
      if (document.hidden) stop();
      else if (!frame) frame = requestAnimationFrame(sync);
    }
    const observer = new MutationObserver(schedule);
    for (const el of document.querySelectorAll(".overlay, #sheet, #qualityBtn"))
      observer.observe(el, {attributes: true, attributeFilter: ["hidden"]});
    player.addEventListener("sourcechange", schedule);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer.disconnect();
      resize?.disconnect();
      player.removeEventListener("sourcechange", schedule);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      stop();
      canvas.remove();
      lcd.classList.remove("spectrum-background");
      button.classList.remove("spectrum");
    };
  }
  option.checked = pref.get("audioSpectrum", false) === true;
  background.checked = pref.get("spectrumBackground", false) === true;
  function update() {
    $("spectrumBackgroundRow").hidden = !option.checked;
    dispose?.();
    dispose = option.checked ? enable() : null;
    drawQuality(scanner.display?.record);
  }
  for (const box of [option, background]) box.onchange = () => {
    pref.set(box.id, box.checked);
    update();
  };
  update();
}

function initDetails() {
  initSpectrum(scanner.player);
  $("qualityBtn").addEventListener("click", showQuality);
  const box = $("history");
  // The history can redraw during a hold. Keep the original call only with its row.
  const held = new WeakMap();
  const keep = (ev) => {
    const tr = ev.target.closest?.("tr[data-i]");
    if (tr) held.set(tr, scanner.historyRows[Number(tr.dataset.i)]);
  };
  box.addEventListener("touchstart", keep, { capture: true, passive: true });
  box.addEventListener("pointerdown", keep, { capture: true, passive: true });
  onHold(box, "tr[data-i]", tr => openDetails(held.get(tr)), document.querySelector(".history-wrap"));
}

export { drawQuality, initDetails, openDetails };
