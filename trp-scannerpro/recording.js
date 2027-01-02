import { beginRequest } from "./performance.js?v=1.7.5-11";
export const callNumber = r => Number.isSafeInteger(r.call_num) && r.call_num >= 0 ? String(r.call_num) : "";

// The system that routed the call and the voice on it are separate fields.
// Keep the existing P25 filter values so saved searches continue to work.
export const voiceModes = new Map([
  ["p25", { label:"P25-I", mode:"Phase I (FDMA)", codec:"IMBE" }],
  ["p25_phase2", { label:"P25-II", mode:"Phase II (TDMA)", codec:"AMBE+2", slots:2 }],
  ["dmr", { label:"DMR", mode:"DMR", slots:2 }],
  ["nxdn48", { label:"NXDN48", mode:"NXDN 4800" }],
  ["nxdn96", { label:"NXDN96", mode:"NXDN 9600" }],
  ["provoice", { label:"ProVoice", mode:"ProVoice" }],
  ["fm", { label:"FM", mode:"Analog FM" }],
  ["am", { label:"AM", mode:"Analog AM" }],
  ["tetra", { label:"TETRA", mode:"TETRA", slots:4 }]
]);

export function recordedVoice(r) {
  if (r.voice_mode) return voiceModes.get(r.voice_mode) ?? null;
  if (r.system_type === "dmr" || r.system_type === "tetra") return voiceModes.get(r.system_type);
  if (r.system_type !== "p25") return null;
  switch (r.phase2_tdma) {
    case 1: case "1": case true: return voiceModes.get("p25_phase2");
    case 0: case "0": case false: return voiceModes.get("p25");
    default: return null;
  }
}

// Preserve zero codes and zero-based recorder slots. Ignore missing, negative
// and out-of-range values, including placeholder slots on non-TDMA calls.
function code(value, max) {
  if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
  return Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

export function radioFields(r) {
  const voice = recordedVoice(r);
  const fields = [];
  const add = (key, value) => {
    if (value != null && value !== "") fields.push([key, String(value)]);
  };
  add("Voice mode", voice?.mode ?? r.voice_mode);
  add("Audio type", r.audio_type);
  if (voice?.slots) {
    const slot = code(r.tdma_slot, voice.slots - 1);
    add("TDMA slot", slot);
    if (slot != null && (voice.label === "DMR" || voice.label === "TETRA")) add("Radio slot", slot + 1);
  }
  add("Voice codec", voice?.codec);
  if (typeof r.vocoder === "string" && r.vocoder.trim()) {
    const profiles = new Map([["fixed","Fixed-point (Legacy)"],["radio","Radio-like"],["standard","Standard"],["enhanced","Enhanced"],["mbelib","MBElib"]]);
    add("Vocoder", profiles.get(r.vocoder) ?? r.vocoder.trim());
  }
  if (/^[a-f0-9]{1,3}$/i.test(r.nac ?? "")) add("NAC", String(r.nac).toUpperCase());
  add("Color code", code(r.color_code, 15));
  add("RAN", code(r.ran, 63));
  if (r.system_type === "conventional") add("Over-the-air TGID", code(r.talkgroup_ota, Number.MAX_SAFE_INTEGER));
  if (r.tone_detected && ["ctcss","dcs","search"].includes(r.tone_mode)) {
    const tone = String(r.tone_detected);
    if (/^D[0-7]{3}[NI]?$/i.test(tone)) add("DCS", tone);
    else if (/^\d+(\.\d+)?$/.test(tone)) add("CTCSS", tone + " Hz");
    else add("Detected tone", tone);
    const fraction = r.tone_confidence;
    if (Number.isFinite(fraction) && fraction >= 0 && fraction <= 1) add("Tone coverage", Math.round(fraction * 100) + "%");
  }
  return fields;
}

// TRP can serve either format from the same URL. Inspect the bytes before
// naming a download, including when a proxy supplies a generic content type.
function formatOf(data) {
  const header = String.fromCharCode(...new Uint8Array(data, 0, Math.min(data.byteLength, 12)));
  if (header.slice(4, 8) === "ftyp") return "m4a";
  if (header.slice(8) === "WAVE") return "wav";
  throw new Error("Unrecognized recording format");
}

function wavUrl(url) {
  const path = url.split("?")[0];
  return path.endsWith(".m4a") ? path.slice(0, -4) + ".wav" + url.slice(path.length) : url;
}

// A failed decode, an expired login or a missing WAV alone says nothing about
// whether a bookmark is stale. Require direct negative answers for both files.
export class RecordingMissing extends Error {}
const missing = res => !res.redirected && (res.status === 404 || res.status === 410);
async function fetchRecording(url, options) {
  const finishRequest = options.method === "HEAD" ? beginRequest() : null;
  try {
    const first = await fetch(url, options);
    const fallback = wavUrl(url);
    if (!missing(first) || fallback === url) return first;
    const second = await fetch(fallback, options);
    if (missing(second)) throw new RecordingMissing("HTTP " + second.status);
    return second;
  } finally { finishRequest?.(); }
}

export async function recordingExpired(url) {
  try {
    await fetchRecording(url, { method: "HEAD", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    return false;
  } catch (err) {
    return err instanceof RecordingMissing;
  }
}

export async function readRecording(url, signal, onBytes) {
  const finishRequest = beginRequest(true);
  try {
    const res = await fetchRecording(url, { cache: "no-store", signal });
    if (res.status !== 200) throw new Error("HTTP " + res.status);
    const data = await res.arrayBuffer();
    onBytes?.(data.byteLength);
    const format = formatOf(data);
    rememberMetadata(url, data.byteLength, format);
    return { data, format };
  } finally { finishRequest(); }
}

export async function decodeRecording(ctx, url, signal, onBytes) {
  const { data, format } = await readRecording(url, signal, onBytes);
  if (signal.aborted) return;
  try {
    return await ctx.decodeAudioData(data);
  } catch (err) {
    // Some browsers cannot decode AAC. Try a retained WAV once, without
    // restarting playback if the user has skipped or stopped this call.
    if (signal.aborted || format !== "m4a" || wavUrl(url) === url) throw err;
    const fallback = await readRecording(wavUrl(url), signal, onBytes);
    if (signal.aborted || fallback.format !== "wav") throw err;
    return ctx.decodeAudioData(fallback.data);
  }
}

export async function recordingFile({ url, name }) {
  const { data, format } = await readRecording(url);
  return new File([data], name + "." + format, {
    type: format === "m4a" ? "audio/mp4" : "audio/wav"
  });
}

// Scan probes belong to their own abort controller, independent of visible cells.
export async function scanFileSize(url, signal) {
  const res = await fetchRecording(url, { method: "HEAD", cache: "no-store", signal });
  if (!res.ok || /text\/html/i.test(res.headers.get("content-type"))) throw new Error("No audio header");
  return Number(res.headers.get("content-length")) || 0;
}

// Share playback and header metadata between Call Details and visible Size cells.
const metadata = new Map();
const pending = new Map();
const visible = new Map();

function rememberMetadata(url, bytes, format) {
  if (!(bytes > 0)) return { size: "—", format };
  const size = bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + " MB" : Math.ceil(bytes / 1000) + " KB";
  if (metadata.size >= 1500) metadata.delete(metadata.keys().next().value);
  const info = { size, format };
  metadata.set(url, info);
  return info;
}
async function lookupMetadata(url) {
  const options = { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) };
  const res = await fetchRecording(url, options);
  const type = res.headers.get("content-type") || "";
  if (!res.ok || /text\/html/i.test(type)) return { size: "—" };
  const format = /wav/i.test(type) ? "wav" : /mp4|m4a/i.test(type) ? "m4a" : undefined;
  // A playback that finished during this request has identified the actual bytes.
  return metadata.get(url) ?? rememberMetadata(url, Number(res.headers.get("content-length")), format);
}
export async function recordingMetadata(url) {
  if (metadata.has(url)) return metadata.get(url);
  if (!pending.has(url)) {
    pending.set(url, lookupMetadata(url).catch(() => ({ size: "—" })).finally(() => {
      pending.delete(url);
      loadVisible();
    }));
  }
  return pending.get(url);
}
function loadVisible() {
  for (const [row, url] of visible) {
    if (pending.size >= 3) break;
    visible.delete(row);
    if (!row.isConnected) continue;
    recordingMetadata(url).then(({size}) => {
      if (row.isConnected) row.querySelectorAll(".audio-size").forEach(el => el.textContent = size);
    });
  }
}
export function watchSizes(body, entries, urlFor, enabled) {
  body.sizeObserver?.disconnect();
  for (const row of visible.keys()) if (!row.isConnected || row.parentElement === body) visible.delete(row);
  body.sizeObserver = null;
  if (!enabled) return;
  const observer = new IntersectionObserver(changes => {
    for (const {target, isIntersecting} of changes) {
      if (target.parentElement !== body || body.sizeObserver !== observer) continue;
      if (isIntersecting && target.querySelector(".audio-size")) visible.set(target, urlFor(entries[Number(target.dataset.i)]));
      else visible.delete(target);
    }
    loadVisible();
  });
  body.sizeObserver = observer;
  for (const row of body.querySelectorAll("tr[data-i]")) observer.observe(row);
}
export function refreshRowSize(row) {
  const observer = row.parentElement?.sizeObserver;
  observer?.unobserve(row);
  observer?.observe(row);
}

// Use the recorded site's copy, even when another site ranked first.
export function quality(r) {
  const copies = Array.isArray(r.copies) ? r.copies.filter(Boolean) : [];
  const only = copies.length === 1 ? copies[0] : null;
  const copy = copies.find(c => r.site_id != null && c.site_id === r.site_id)
    ?? copies.find(c => r.site && c.site === r.site && (r.site_id == null || c.site_id == null))
    ?? (only && (r.site_id == null || only.site_id == null) &&
        (!r.site || !only.site || r.site === only.site) ? only : null);
  const snr = r.snr ?? copy?.snr;
  const pct = r.clean_voice_pct;
  const clean = Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null;
  const grade = clean == null ? "" : clean >= 99 ? "Excellent" : clean >= 95 ? "Good"
    : clean >= 90 ? "Fair" : clean >= 80 ? "Poor" : "Very poor";
  return { copy, snr, clean, grade };
}

export function frameTotals(r, copy = quality(r).copy) {
  // Prefer the saved audio's intervals. Analog copies use zero placeholders.
  const intervals = Array.isArray(r.errorList) ? r.errorList.filter(x => x?.frames > 0) : [];
  const frames = intervals.length ? intervals : copy?.frames > 0 ? [copy] : [];
  const total = key => frames.length && frames.every(x => Number.isFinite(x[key]))
    ? frames.reduce((sum, x) => sum + x[key], 0) : "";
  return { frames: total("frames"), bad: total("bad_frames"), errors: total("error_count") };
}

// A missing count on older recordings is unknown. Never add duplicate sites.
export function lostFrames(r, copy) {
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  if (valid(r.lost_frames)) return r.lost_frames;
  const intervals = r.errorList;
  if (Array.isArray(intervals) && intervals.length && intervals.every(x => valid(x?.lost_frames)))
    return intervals.reduce((sum, x) => sum + x.lost_frames, 0);
  return valid(copy?.lost_frames) ? copy.lost_frames : undefined;
}

export function lostDuration(r, count) {
  if (count == null) return "";
  const mode = recordedVoice(r)?.label;
  const ms = mode === "TETRA" ? 30 :
    ["P25-I", "P25-II", "ProVoice", "DMR", "NXDN48", "NXDN96"].includes(mode) ? 20 : 0;
  return ms ? (count * ms / 1000).toFixed(2) + " s" : "";
}
