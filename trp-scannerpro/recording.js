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

export async function readRecording(url, signal) {
  const options = { cache: "no-store", signal };
  let res = await fetch(url, options);
  // Older servers may return a missing-file response instead of serving WAV.
  if (res.status === 404 && wavUrl(url) !== url) res = await fetch(wavUrl(url), options);
  if (res.status !== 200) throw new Error("HTTP " + res.status);
  const data = await res.arrayBuffer();
  return { data, format: formatOf(data) };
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
