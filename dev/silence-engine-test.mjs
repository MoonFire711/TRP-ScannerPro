import test from "node:test";
import assert from "node:assert/strict";
import { Scanner } from "../trp-scannerpro/engine.js";
import { digitallySilent, StreamPlayer } from "../trp-scannerpro/player.js";

function buffer(channels=1) {
  const data = Array.from({length:channels},()=>new Float32Array(48000));
  return {numberOfChannels:channels, length:48000, duration:1, getChannelData:i=>data[i]};
}
test("only nonempty all-zero PCM across every channel is silent",()=>{
  const b = buffer(2);
  assert.ok(digitallySilent(b));
  b.getChannelData(1)[47999] = -1e-30;
  assert.equal(digitallySilent(b),false);
  assert.equal(digitallySilent({length:0}),false);
});

test("paused fetch reused, no alert or playback on resume for digital silence",async()=>{
  const player = new StreamPlayer({}, "");
  let resolve, loads=0, skips=0, starts=0;
  player.ctx = {createBufferSource(){starts++; throw Error("Unexpected playback");}};
  player._loadAudio = ()=>{loads++;return new Promise(r=>{resolve=r;});};
  player.addEventListener("silent",()=>skips++);
  const pending=player.play("quiet",0,{},true);
  player.stop({keepAudio:true});
  resolve(buffer());
  await pending;
  assert.equal(skips,0);
  await player.play("quiet",0,{},true);
  assert.deepEqual([loads,skips,starts,player.audio],[1,1,0,null]);
});

test("a stale silent download cannot finish another call",async()=>{
  const player = new StreamPlayer({}, "");
  player.ctx = {};
  let resolve, skips=0;
  player._loadAudio = ()=>new Promise(r=>{resolve=r;});
  player.addEventListener("silent",()=>skips++);
  const pending=player.play("quiet",0,null,true);
  player.stop();
  resolve(buffer());
  await pending;
  assert.equal(skips,0);
});

test("automatic silence does not replace the display and the local index stays bounded",()=>{
  const player=Object.assign(new EventTarget(),{play(){},stop(){return 0;}});
  const s=new Scanner({player,store:null,urlFor:e=>e.path});
  s.skipSilent=true;
  s.toggleLiveFeed();
  const call=id=>({path:"test/"+id,record:{talkgroup:1,short_name:"test",start_time_ms:Date.now()}});
  const first=call(0);
  s.offer(first);
  player.dispatchEvent(new Event("playing"));
  player.dispatchEvent(new Event("ended"));
  for(let i=1;i<=101;i++){
    s.offer(call(i));
    assert.equal(s.display,first);
    player.dispatchEvent(new Event("silent"));
  }
  assert.deepEqual(s.played,[first]);
  assert.equal(s.current,null);
  assert.equal(s.silentCalls.size,100);
  assert.ok(!s.silentCalls.has("test/1"));
  s.playSearchFrom([call(101)],0);
  player.dispatchEvent(Object.assign(new Event("playing"),{silent:false}));
  assert.ok(!s.silentCalls.has("test/101"));
});

test("archive results keep all matches while recent silence retains only the newest 100",()=>{
  const s=new Scanner({player:new EventTarget(),store:null,urlFor:e=>e.path});
  const found=new Map();
  for(let i=125;i>0;i--){
    const path="test/"+i;
    found.set(path,{path,record:{start_time_ms:i}});
  }
  s.rememberScan(found);
  assert.equal(s.lastSilentScan.size,125);
  assert.equal(s.silentCalls.size,100);
  assert.ok(s.silentCalls.has("test/125"));
  assert.ok(!s.silentCalls.has("test/25"));
  s.forgetSilence("test/125");
  assert.ok(!found.has("test/125"));
  assert.ok(!s.silentCalls.has("test/125"));
});
