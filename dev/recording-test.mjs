// Format selection and fallback without a recorder or browser codec.
import assert from "node:assert/strict";
import test from "node:test";
import { recordingFile, decodeRecording } from "../trp-scannerpro/recording.js";

const url = "https://example.test/calls/recording.1.m4a?key=example.m4a";
const wav = "https://example.test/calls/recording.1.wav?key=example.m4a";
const header = { m4a: "....ftypM4A ", wav: "RIFF....WAVE" };
const response = format => new Response(header[format], { headers: { "Content-Type": "application/octet-stream" } });

for (const format of ["m4a", "wav"]) {
  test("M4A request returning " + format + " uses actual type in one transfer", async t => {
    const fetch = t.mock.method(globalThis, "fetch", async () => response(format));
    const file = await recordingFile({ url, name:"call" });
    assert.equal(file.name, "call." + format);
    assert.equal(file.type, format === "wav" ? "audio/wav" : "audio/mp4");
    assert.equal(await file.text(), header[format]);
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("missing M4A on older server retries WAV without changing query parameters", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async u => u === url ? new Response(null, {status:404}) : response("wav"));
  assert.equal((await recordingFile({url,name:"call"})).name,"call.wav");
  assert.deepEqual(fetch.mock.calls.map(c => c.arguments[0]), [url,wav]);
});

test("an unavailable recording or login page is never saved as audio", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("<html>Login</html>"));
  await assert.rejects(recordingFile({url,name:"call"}), /Unrecognized/);
  assert.equal(fetch.mock.callCount(),1);
});

test("cancel during AAC decoding prevents a WAV retry", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => response("m4a"));
  const controller = new AbortController();
  const ctx = { decodeAudioData() { controller.abort(); throw Error("cancelled"); } };
  await assert.rejects(decodeRecording(ctx,url,controller.signal), /cancelled/);
  assert.equal(fetch.mock.callCount(),1);
});
