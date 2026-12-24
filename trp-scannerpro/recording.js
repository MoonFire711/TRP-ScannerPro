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
  const first = await fetch(url, options);
  const fallback = wavUrl(url);
  if (!missing(first) || fallback === url) return first;
  const second = await fetch(fallback, options);
  if (missing(second)) throw new RecordingMissing("HTTP " + second.status);
  return second;
}

export async function recordingExpired(url) {
  try {
    await fetchRecording(url, { method: "HEAD", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    return false;
  } catch (err) {
    return err instanceof RecordingMissing;
  }
}

export async function readRecording(url, signal) {
  const res = await fetchRecording(url, { cache: "no-store", signal });
  if (res.status !== 200) throw new Error("HTTP " + res.status);
  const data = await res.arrayBuffer();
  const format = formatOf(data);
  rememberMetadata(url, data.byteLength, format);
  return { data, format };
}

export async function decodeRecording(ctx, url, signal) {
  const { data, format } = await readRecording(url, signal);
  if (signal.aborted) return;
  try {
    return await ctx.decodeAudioData(data);
  } catch (err) {
    // Some browsers cannot decode AAC. Try a retained WAV once, without
    // restarting playback if the user has skipped or stopped this call.
    if (signal.aborted || format !== "m4a" || wavUrl(url) === url) throw err;
    const fallback = await readRecording(wavUrl(url), signal);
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
