import { recordingFile } from "./recording.js?v=1.6.5-34";

// Assemble a standard, uncompressed ZIP locally. Only fetch selected recordings,
// one at a time. Blob parts let the browser manage the completed files.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; ++i) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

function crc32(bytes) {
  let crc = -1;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

// Different date folders can contain the same basename. Keep names unique
// even on case-insensitive filesystems and when a numbered name already exists.
function batchNames() {
  const next = new Map();
  const key = name => name.normalize("NFC").toLowerCase();
  return name => {
    const original = key(name);
    let n = next.get(original) || 1;
    if (n === 1) {
      next.set(original, 2);
      return name;
    }
    const dot = name.lastIndexOf(".");
    let candidate;
    do {
      candidate = name.slice(0, dot) + "-" + n++ + name.slice(dot);
    } while (next.has(key(candidate)));
    next.set(original, n);
    next.set(key(candidate), 2);
    return candidate;
  };
}

async function archive(files, progress, cached) {
  const parts = [], directory = [];
  const encoder = new TextEncoder(), uniqueName = batchNames();
  const tooLarge = () => { throw new Error("ZIP too large. Select fewer recordings."); };
  if (files.length >= 65535) tooLarge();
  let offset = 0, size = 0;
  for (const [i, file] of files.entries()) {
    progress(i + 1);
    let audio;
    try {
      audio = cached?.[i] ?? await recordingFile(file);
    } catch {
      throw new Error("Recording " + (i + 1) + " unavailable. ZIP not saved.");
    }
    const name = encoder.encode(uniqueName(audio.name));
    if (name.length > 65535 || offset + size + audio.size + 76 + 2 * name.length >= 0xffffffff) tooLarge();
    const d = file.date;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true); // UTF-8
    local.setUint16(10, d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, true);
    local.setUint16(12, (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), true);
    local.setUint32(14, crc32(new Uint8Array(await audio.arrayBuffer())), true);
    local.setUint32(18, audio.size, true);
    local.setUint32(22, audio.size, true);
    local.setUint16(26, name.length, true);
    parts.push(local, name, audio);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(central, name);
    offset += 30 + name.length + audio.size;
    size += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}

export function saveFile(file) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function prepareCalls(files, progress, cached) {
  if (cached?.length === 1) return cached[0];
  if (files.length === 1) return recordingFile(files[0]);
  const zip = await archive(files, progress, cached);
  return new File([zip], "ScannerPro-recordings.zip", { type: zip.type });
}

// Chromium checks the extension and MIME type in the native share service
// even when canShare() accepted the payload. ZIP isn't on its allowlist.
const chromium = navigator.userAgentData?.brands?.some(b => b.brand === "Chromium") ||
  /(?:Chrome|Chromium)\//.test(navigator.userAgent);

function canShareType(name, type) {
  return navigator.canShare?.({ files: [new File(["x"], name, { type })] });
}

export function canShareAudio() {
  return navigator.share && (canShareType("call.m4a", "audio/x-m4a") ||
    canShareType("call.m4a", "audio/mp4") || canShareType("call.wav", "audio/wav"));
}

export async function prepareShare(files, progress) {
  if (files.length > 1 && !chromium && canShareType("calls.zip", "application/zip"))
    return [await prepareCalls(files, progress)];
  if (chromium && files.length > 10)
    throw new Error("Share up to 10 calls at once, or download the ZIP.");
  const attachments = [];
  for (const [i, info] of files.entries()) {
    progress(i + 1);
    const file = await recordingFile(info);
    attachments.push(file);
  }
  return attachments;
}

function shareAttachment(file, name) {
  const type = file.type === "audio/mp4" && (chromium || canShareType("call.m4a", "audio/x-m4a"))
    ? "audio/x-m4a" : file.type;
  if (type === file.type && name === file.name) return file;
  return new File([file], name, { type, lastModified: file.lastModified });
}

// Only pass attachments to the share sheet. Recording URLs can contain credentials.
export async function shareFiles(files, notify) {
  const uniqueName = batchNames();
  const payload = { files: files.map(file => shareAttachment(file, uniqueName(file.name))) };
  if (!navigator.canShare(payload)) {
    notify(files.length > 1 ? "Cannot share these files together. Download the ZIP." : "Cannot share this file. Use DOWNLOAD.");
    return false;
  }
  if (navigator.userActivation?.isActive === false) {
    notify("Ready. Tap SHARE to open the share menu.");
    return false;
  }
  try {
    await navigator.share(payload);
    return true;
  } catch (err) {
    if (err.name === "NotAllowedError") notify("Browser blocked file sharing. Use DOWNLOAD.");
    else if (err.name === "InvalidStateError") notify("Close the other share window and try again.");
    else if (err.name !== "AbortError") notify("Sharing failed (" + err.name + "). Use DOWNLOAD.");
    return false;
  }
}
