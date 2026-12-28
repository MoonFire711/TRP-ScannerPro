// Format selection and fallback without a recorder or browser codec.
import assert from "node:assert/strict";
import test from "node:test";
import { recordingFile, decodeRecording, radioFields, recordedVoice } from "../trp-scannerpro/recording.js";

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

test("recorded voice mode takes priority and slots alone never identify P25 phase",()=>{
  const base = {system_type:"p25",tdma_slot:0};
  assert.equal(recordedVoice({...base,voice_mode:"p25_phase2",phase2_tdma:0}).label,"P25-II");
  assert.equal(recordedVoice({...base,voice_mode:"p25",phase2_tdma:1}).label,"P25-I");
  assert.equal(recordedVoice({...base,phase2_tdma:0}).label,"P25-I");
  assert.equal(recordedVoice({...base,phase2_tdma:1}).label,"P25-II");
  for (const phase2_tdma of [undefined,null,"",2]) assert.equal(recordedVoice({...base,phase2_tdma}),null);
  assert.equal(recordedVoice({system_type:"dmr",phase2_tdma:0,tdma_slot:1}).label,"DMR");
  assert.equal(recordedVoice({system_type:"conventional",voice_mode:"p25"}).label,"P25-I");
});

test("radio identifiers preserve valid zeros and omit placeholders",()=>{
  const fields = r => Object.fromEntries(radioFields(r));
  assert.deepEqual(fields({system_type:"conventional",voice_mode:"dmr",tdma_slot:"0",color_code:0,
    ran:-1,nac:"",talkgroup_ota:19}),{"Voice mode":"DMR","TDMA slot":"0","Radio slot":"1","Color code":"0","Over-the-air TGID":"19"});
  assert.deepEqual(fields({system_type:"nxdn",voice_mode:"nxdn96",ran:0,tdma_slot:0}),
    {"Voice mode":"NXDN 9600",RAN:"0"});
  assert.deepEqual(fields({system_type:"tetra",tdma_slot:3}),{"Voice mode":"TETRA","TDMA slot":"3","Radio slot":"4"});
  assert.deepEqual(fields({system_type:"conventional",phase2_tdma:0,tdma_slot:0,ran:-1,color_code:-1,nac:""}),{});
  assert.deepEqual(fields({system_type:"p25",voice_mode:"p25",tdma_slot:0,nac:"00a"}),
    {"Voice mode":"Phase I (FDMA)","Voice codec":"IMBE",NAC:"00A"});
  assert.deepEqual(fields({voice_mode:"dmr",tdma_slot:2,color_code:16,ran:64}),{"Voice mode":"DMR"});
  assert.deepEqual(fields({voice_mode:"future",system_type:"p25",phase2_tdma:1}),{"Voice mode":"future"});
});

test("analog tone search distinguishes CTCSS and DCS without inferring modulation from analog",()=>{
  const r={system_type:"conventional",audio_type:"analog",tone_mode:"search",tone_confidence:0.875};
  assert.deepEqual(Object.fromEntries(radioFields({...r,tone_detected:"D023N"})),
    {"Audio type":"analog",DCS:"D023N","Tone coverage":"88%"});
  assert.deepEqual(Object.fromEntries(radioFields({...r,voice_mode:"fm",tone_detected:"151.4"})),
    {"Voice mode":"Analog FM","Audio type":"analog",CTCSS:"151.4 Hz","Tone coverage":"88%"});
  assert.equal(recordedVoice({...r,phase2_tdma:0}),null);
});

test("codec and reported vocoder are independent",()=>{
  for (const [vocoder, name] of [["fixed","Fixed-point (Legacy)"],["radio","Radio-like"],["standard","Standard"],["enhanced","Enhanced"],["mbelib","MBElib"],["future","future"]]) {
    const fields=Object.fromEntries(radioFields({voice_mode:"p25",vocoder}));
    assert.equal(fields["Voice codec"],"IMBE");
    assert.equal(fields.Vocoder,name);
  }
  assert.equal(Object.fromEntries(radioFields({voice_mode:"p25_phase2"})).Vocoder,undefined);
});

import { lostDuration, lostFrames } from "../trp-scannerpro/recording.js";
test("missing voice counts are distinct from zero and exclude duplicate sites",()=>{
  assert.equal(lostFrames({lost_frames:0},{lost_frames:7}),0);
  assert.equal(lostFrames({errorList:[{lost_frames:4},{lost_frames:10}]}),14);
  assert.equal(lostFrames({errorList:[{lost_frames:4},{}]}),undefined);
  assert.equal(lostFrames({}, {lost_frames:5}),5);
  assert.equal(lostFrames({lost_frames:null}),undefined);
  for(const voice_mode of ["p25","p25_phase2","dmr","nxdn48","nxdn96","provoice"])
    assert.equal(lostDuration({voice_mode},14),"0.28 s");
  assert.equal(lostDuration({voice_mode:"tetra"},14),"0.42 s");
  assert.equal(lostDuration({voice_mode:"future"},14),"");
});
