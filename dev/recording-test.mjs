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

test("expiry needs two explicit missing responses, never a failed request or missing WAV alone", async t => {
  const { recordingExpired, RecordingMissing } = await import("../trp-scannerpro/recording.js");
  let statuses;
  const request = t.mock.method(globalThis, "fetch", async (u, options) => {
    assert.equal(options.method, "HEAD");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(u, statuses.length === 2 ? url : wav);
    const status = statuses.shift();
    if (!status) throw Error("offline");
    return new Response(null,{status});
  });
  for (const [first,second,expired] of [[200,404,false],[404,200,false],[404,410,true],[410,404,true],
    [404,401,false],[403,404,false],[404,500,false],[405,404,false],[0,404,false],[404,0,false]]) {
    statuses = [first,second];
    assert.equal(await recordingExpired(url),expired);
    assert.equal(statuses.length,first===404 || first===410 ? 0 : 1);
  }
  request.mock.mockImplementation(async () => new Response(null,{status:404}));
  const signal = new AbortController().signal;
  await assert.rejects(decodeRecording({},url,signal),RecordingMissing);
  await assert.rejects(decodeRecording({},wav,signal),e=>!(e instanceof RecordingMissing));
  request.mock.mockImplementation(async u => u === url ? response("m4a") : new Response(null,{status:404}));
  await assert.rejects(decodeRecording({decodeAudioData(){throw Error("codec");}},url,signal),
    e=>!(e instanceof RecordingMissing));
});

test("Call Details shares metadata with playback and makes only header requests for unplayed calls", async t => {
  const { recordingMetadata, readRecording } = await import("../trp-scannerpro/recording.js");
  const played = "https://example.test/calls/played.m4a";
  const request = t.mock.method(globalThis, "fetch", async () => response("wav"));
  await readRecording(played);
  assert.deepEqual(await recordingMetadata(played), {size:"1 KB",format:"wav"});
  assert.equal(request.mock.callCount(),1);
  request.mock.mockImplementation(async (u, options) => {
    assert.equal(options.method,"HEAD");
    if (u.endsWith("fallback.m4a")) return new Response(null,{status:404});
    if (u.endsWith("gone.m4a")) return new Response(null,{status:403});
    return new Response(null,{headers:{
      "Content-Type":u.endsWith(".wav") ? "audio/wav" : "audio/mp4",
      "Content-Length":"125000"
    }});
  });
  const path = "https://example.test/calls/";
  for (const name of ["standard","fallback"]) {
    const info = await recordingMetadata(path+name+".m4a");
    assert.deepEqual(info, {size:"125 KB",format:name==="standard" ? "m4a" : "wav"});
  }
  assert.deepEqual(await recordingMetadata(path+"gone.m4a"), {size:"—"});
  assert.equal(request.mock.callCount(),5);
});
