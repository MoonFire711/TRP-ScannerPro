import test from "node:test";
import assert from "node:assert/strict";
import {Scanner} from "../trp-scannerpro/engine.js";
import {StreamPlayer} from "../trp-scannerpro/player.js";

const flush = () => new Promise(resolve=>setImmediate(resolve));
const entry = (path, extra={}) => ({path,record:{short_name:"metro",talkgroup:1,src:42,
  start_time_ms:10000,call_length_ms:3000,...extra}});
const sample = {duration:3,numberOfChannels:1,length:1,getChannelData:()=>[1]};
function setup(t) {
  t.mock.timers.enable({apis:["setTimeout","Date"],now:100000});
  const player = new StreamPlayer({},"");
  const loads=[], starts=[], signals=[];
  player.ctx={currentTime:0,createBufferSource:()=>({
    start(){ starts.push([player.audio.url,Date.now()]); }, connect(){},stop(){},disconnect(){}
  })};
  player.resume=()=>{};
  let load=()=>sample;
  player._loadAudio=async audio=>{
    loads.push(audio.url);
    signals.push(audio.controller.signal);
    return load(audio);
  };
  const s=new Scanner({player,urlFor:e=>e.path,store:null});
  s.recordingDelay=300;
  return {s,player,starts,signals,loads,load:fn=>load=fn,
    end:async()=>{player.src.onended();await flush();},
    tick:async n=>{t.mock.timers.tick(n);await flush();}};
}

test("Search prepares only the next playable row, then waits before the alert",async t=>{
  const {s,player,loads,starts,end,tick}=setup(t);
  s.leadFor=e=>e.path==="b"?{duration:0.2}:null;
  s.playSearchFrom([entry("a"),entry("secret",{encrypted:true,call_length_ms:0}),entry("b"),entry("c")],0);
  await flush();
  assert.deepEqual(loads,["a","b"]);
  assert.deepEqual(s.played.map(e=>e.path),["a"]);
  assert.equal(s.search.next,1);
  await end();
  await tick(299);
  assert.equal(starts.length,1);
  assert.equal(s.display.path,"a");
  await tick(1);
  assert.deepEqual(starts,[["a",100000],["b",100300],["b",100300]]);
  assert.equal(player.startCtx,0.2);
  assert.equal(player.preloads.used,1);
  assert.deepEqual(loads,["a","b","c"]);
  s.endSearchRun();
  assert.equal(player.ahead,null);
  assert.equal(player.preloads.discarded,1);
});

test("slow in-flight preload counts toward delay and never fetches twice",async t=>{
  const {s,load,loads,starts,end,tick}=setup(t);
  let finish;
  load(a=>a.url==="b"?new Promise(r=>finish=r):sample);
  s.playSearchFrom([entry("a"),entry("b")],0);
  await flush();await end();await tick(500);
  finish(sample);await flush();
  assert.deepEqual(starts,[["a",100000],["b",100500]]);
  assert.deepEqual(loads,["a","b"]);
});

test("failed speculative loads fall back both before and after promotion",async t=>{
  const {s,player,load,loads,end,tick}=setup(t);
  let reject;
  load(a=>{
    if (!a.speculative) return sample;
    if (a.url==="b") throw Error("temporary");
    return new Promise((_,r)=>reject=r);
  });
  s.playSearchFrom(["a","b","c"].map(p=>entry(p)),0);
  await flush();s.onChange();
  await end();await tick(300);await end();
  reject(Error("temporary"));await flush();await tick(300);
  assert.deepEqual(loads,["a","b","b","c","c"]);
  assert.equal(player.preloads.failed,2);
  assert.equal(s.display.path,"c");
});

test("pause, skip and manual replay bypass or cancel outstanding gaps",async t=>{
  const {s,player,starts,end,tick}=setup(t);
  s.playSearchFrom(["a","b","c","d"].map(p=>entry(p)),0);
  await flush();await end();await tick(50);
  s.togglePause();await tick(50);s.togglePause();await flush();
  assert.deepEqual(starts.at(-1),["b",100100]);
  await end();s.skip();await flush();
  assert.deepEqual(starts.at(-1),["d",100100]);
  await end();s.playHistory(1,{run:false});await flush();
  assert.deepEqual(starts.at(-1),["b",100100]);
  assert.equal(player.ahead,null);
  await tick(500);
  assert.equal(starts.length,4);
});

test("history walks eligible rows without consuming them or skipping manual silence",async t=>{
  const {s,player,load,loads,end,tick}=setup(t);
  s.skipSilent=true;
  load(a=>a.url==="a"?{...sample,getChannelData:()=>[0]}:sample);
  s.played=[entry("a"),entry("b",{encrypted:true,call_length_ms:0}),entry("c")];
  s.playHistory(2);await flush();
  assert.deepEqual(loads,["c","a"]);
  await end();await tick(300);
  assert.equal(s.display.path,"a");
  assert.equal(player.playing,true);
});

test("live idle time counts, Catch Up bypasses delay, clearing frees the next call",async t=>{
  const {s,player,starts,end,tick,signals}=setup(t);
  s.toggleLiveFeed();s.offer(entry("a"));await flush();await end();await tick(200);
  s.offer(entry("b"));await flush();await tick(100);
  assert.deepEqual(starts.at(-1),["b",100300]);
  s.offer(entry("c"));await flush();s.clearQueue();
  assert.equal(signals.at(-1).aborted,true);
  assert.equal(player.ahead,null);
  s.offer(entry("d"));s.isCatchingUp=()=>true;
  await end();
  assert.deepEqual(starts.at(-1),["d",100300]);
  s.isCatchingUp=()=>false;
  await end();await tick(1000);s.offer(entry("e"));await flush();
  assert.deepEqual(starts.at(-1),["e",101300]);
});

test("new duplicate winner replaces preload without committing or shortening comparison",async t=>{
  const {s,player,signals,starts,loads,end,tick}=setup(t);
  s.toggleLiveFeed();s.offer(entry("first",{start_time_ms:1000}));await flush();
  s.setSkipDuplicates(true);
  s.offer(entry("south",{site_id:2,snr:1}));await flush();
  s.offer(entry("north",{site_id:1,snr:15}));await flush();
  assert.equal(signals[1].aborted,true);
  assert.deepEqual(loads,["first","south","north"]);
  assert.equal(s.duplicateCount,0);
  await end();await tick(2999);
  assert.equal(starts.length,1);
  assert.equal(player.ahead.url,"north");
  await tick(1);
  assert.deepEqual(starts.at(-1),["north",103000]);
  assert.equal(s.duplicateCount,1);
  assert.equal(player.preloads.used,1);
});

test("unknown and long recordings are not prefetched, oversized buffers are discarded",async t=>{
  const {s,player,loads,load}=setup(t);
  s.toggleLiveFeed();s.offer(entry("a"));await flush();
  for (const ms of [null,0,30001]) {
    s.offer(entry("long"+ms,{call_length_ms:ms}));await flush();
    assert.equal(player.ahead,null);s.clearQueue();
  }
  load(a=>{a.decodedBytes=9000000;return sample;});
  s.offer(entry("large",{call_length_ms:30000}));await flush();
  assert.equal(player.ahead.ready,undefined);
  assert.deepEqual(loads,["a","large"]);
  assert.equal(player.preloads.discarded,1);
});

test("Catch Up drops a pending delay even during an outstanding transfer",async t=>{
  const {s,load,starts,end,tick}=setup(t);
  let finish;
  load(a=>a.url==="b"?new Promise(r=>finish=r):sample);
  s.toggleLiveFeed();s.offer(entry("a"));s.offer(entry("b"));
  await flush();await end();await tick(50);
  s.catchUpQueue();
  finish(sample);await flush();
  assert.deepEqual(starts.at(-1),["b",100050]);
});

test("preloaded silence has no effects until selected and never adds another gap",async t=>{
  const {s,load,starts,end,tick}=setup(t);
  s.skipSilent=true;
  load(a=>a.url==="b"?{...sample,getChannelData:()=>[0]}:sample);
  s.playSearchFrom(["a","b","c"].map(p=>entry(p)),0);
  await flush();
  assert.equal(s.silentCalls.size,0);
  await end();await tick(300);
  assert(s.silentCalls.has("b"));
  assert.deepEqual(starts,[["a",100000],["c",100300]]);
});
