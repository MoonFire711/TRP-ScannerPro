import test from "node:test";
import assert from "node:assert/strict";
import {StreamPlayer, timeStretch} from "../trp-scannerpro/player.js";

function signal(length) {
  let seed = 711;
  return Float32Array.from({length}, (_,i) => i % 11239 < 500 ? 0 :
    (seed = Math.imul(seed,1664525) + 1013904223 | 0) / 2147483648);
}

test("five-second processing boundaries preserve the one-pass waveform at every speed", () => {
  const sr = 8000;
  const input = signal(30*sr+1);
  for (const rate of [0.6,0.8,1.2,1.4,1.6,1.8,2]) {
    let shortBytes, longBytes;
    const [whole] = timeStretch([input.subarray(0,30*sr)],sr,rate,null,b=>shortBytes=b);
    const [sections] = timeStretch([input],sr,rate,null,b=>longBytes=b);
    assert(longBytes < shortBytes/5);
    // The last slice can see the additional sample. Compare all earlier boundaries.
    const end = Math.floor(29.9*sr/rate);
    assert.deepEqual(sections.subarray(0,end), whole.subarray(0,end));
  }
});

test("long call stays one source through internal boundaries with bounded speed cache", async () => {
  const player = new StreamPlayer({}, "");
  const buffer = (n,length,sr) => {
    const data = Array.from({length:n},()=>new Float32Array(length));
    return {length,numberOfChannels:n,sampleRate:sr,duration:length/sr,getChannelData:i=>data[i]};
  };
  const original = buffer(1,117840*48,48000);
  original.getChannelData(0).set(signal(original.length));
  let loads=0, ends=0, peak=0, starts=0;
  player.ctx = {
    currentTime:0, createBuffer:buffer,
    createBufferSource:()=>({connect(){},disconnect(){},stop(){},start(){starts++;}})
  };
  player.resume=()=>{};
  player._loadAudio=async()=>{loads++;return original;};
  player.onBufferChange=()=>{peak=Math.max(peak,player.processingBytes);};
  player.addEventListener("ended",()=>ends++);
  player.rate=1.2;
  await player.play("one",0,{duration:0.5});
  assert.equal(starts,2); // one alert and one uninterrupted recording
  assert.equal(player.startCtx,0.5);
  assert(peak>0 && peak<1.1*1024*1024);
  assert.equal(player.processingBytes,0);
  const first=player.src.buffer;
  player.ctx.currentTime=30.5;
  assert.equal(player.position,36);
  const at=player.stop({keepAudio:true});
  await player.play("one",at);
  assert.equal(player.src.buffer,first);
  assert.equal(player.position,36);
  for (const rate of [2,0.6,1,1.4]) {
    player.rate=rate;
    assert.equal(player.stretched.size,rate===1?0:1);
    assert.equal(player.position,36);
    if (rate===1) assert.equal(player.src.buffer,original);
  }
  assert.equal(ends,0);
  player.src.onended();
  assert.equal(ends,1);
  assert.equal(loads,1);
  assert.equal(player.stretched.size,0);
  assert.equal(player.buf,null);
});
