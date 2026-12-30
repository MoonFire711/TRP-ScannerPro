import test from "node:test";
import assert from "node:assert/strict";
import { Scanner } from "../trp-scannerpro/engine.js";

function setup(t,on=true) {
  t.mock.timers.enable({apis:["Date","setTimeout"],now:1000000});
  const starts=[];
  const player=Object.assign(new EventTarget(),{
    play(path){starts.push(path)},stop(){return 0}
  });
  const s=new Scanner({player,urlFor:e=>e.path,store:null});
  assert.equal(s.skipDuplicates,false);
  s.setSkipDuplicates(on);
  s.toggleLiveFeed();
  const offer=(tg,len=5000,offset=0,extra={},path=String(tg))=>s.offer({path,record:{
    short_name:"metro",talkgroup:tg,call_length_ms:len,start_time_ms:990000+offset,
    srcList:[{src:11}],...extra}});
  const emit=name=>player.dispatchEvent(new Event(name));
  return {s,starts,offer,emit,tick:ms=>t.mock.timers.tick(ms)};
}
test("off is immediate and independent",t=>{
  const {s,offer,starts,emit}=setup(t,false);
  offer(1);offer(2);emit("ended");
  assert.deepEqual(starts,["1","2"]);
  assert.equal(s.duplicateCount,0);
});
test("exact boundaries, tie order, preference, History, replay and queue order",t=>{
  const {s,offer,starts,emit,tick}=setup(t);
  s.preferredTgs=new Set(["metro:2","metro:3"]);
  offer(1,6000);offer(4,3000,6000);
  tick(1000);offer(2,5000,1500);offer(3,5000);
  assert.equal(s.waitingCount,2);
  tick(1999);assert.deepEqual(starts,[]);
  tick(1);assert.deepEqual(starts,["2"]);
  assert.equal(s.duplicateCount,0);
  emit("playing");
  assert.deepEqual(s.historyRows.map(e=>e.path),["2","1","3"]);
  assert.equal(s.duplicateCount,2);
  emit("ended");assert.deepEqual(starts,["2","4"]);
  emit("playing");emit("ended");
  s.playHistory(2,{run:false});
  assert.equal(starts.at(-1),"1");
});
test("longest preferred beats longer ordinary and shorter preferred",t=>{
  const {s,offer,starts,emit,tick}=setup(t);
  s.preferredTgs=new Set(["metro:2","metro:3"]);
  offer(1,6000);offer(2);offer(3,5500);
  tick(3000);emit("playing");emit("ended");s.replay();
  assert.deepEqual(starts,["3","3"]);
});
test("ordinary longest, silent and failed copies fall back without another wait",t=>{
  const {s,offer,starts,emit,tick}=setup(t);
  offer(1);offer(2,6000);offer(3,5500);
  tick(3000);emit("silent");emit("error");emit("playing");
  assert.deepEqual(starts,["2","3","1"]);
  assert.equal(s.duplicateCount,0);
  assert(s.silentCalls.has("2"));
  assert.equal(s.historyRows[0].path,"1");
});
test("protect distinct sources, systems, repeated TGs, patches, missing fields and nonoverlap",t=>{
  const {s,offer}=setup(t);
  offer(1);offer(2,6001);offer(3,4000,1501);
  offer(4,5000,0,{short_name:"other"});
  offer(5,5000,0,{srcList:[{src:22}]});
  offer(6,5000,0,{srcList:[]});
  offer(7,5000,0,{patched_talkgroups:[1,7]});
  offer(1,5000,0,{},"again");
  offer(8,400,20000);offer(9,400,20400);
  offer(10,5000,0,{start_time_ms:null});
  assert.equal(s.waitingCount,11);
});
test("paused calls age concurrently and changed selections promote eligible copies",t=>{
  const {s,offer,tick,starts,emit}=setup(t);
  s.togglePause();offer(1,5900);offer(2);offer(3,3000,8000);
  s.disabled.add("metro:1");s._filterQueue();
  tick(5000);s.togglePause();emit("playing");emit("ended");
  assert.deepEqual(starts,["2","3"]);
  assert.equal(s.duplicateCount,0);
});
test("late copy is skipped, unchecking flushes the wait and clear cancels it",t=>{
  const {s,offer,starts,emit,tick}=setup(t);
  offer(1);tick(3000);emit("playing");offer(2);emit("ended");
  assert.equal(s.duplicateCount,1);
  offer(3,5000,20000);s.setSkipDuplicates(false);emit("playing");emit("ended");
  s.setSkipDuplicates(true);offer(4);s.stopListening();tick(5000);
  assert.deepEqual(starts,["1","3"]);
});
test("skip count keeps growing while retained session rows stay bounded",t=>{
  const {s,offer,emit,tick}=setup(t);
  for(let i=0;i<120;i++){
    offer(1,5000,6000*i,{},i+"a");offer(2,5000,6000*i,{},i+"b");
    tick(3000);emit("playing");emit("ended");
  }
  assert.equal(s.duplicateCount,120);
  assert.equal(s.duplicateCalls.size,100);
  assert.equal(s.historyRows.length,100);
});

test("a preferred copy replaces a transcript wait without passing intervening calls",t=>{
  const {s,offer,tick,starts,emit}=setup(t);
  s.transcriptWaitMs=60000;
  s.needsTranscript=e=>e.record.talkgroup===1;
  s.preferredTgs.add("metro:2");
  offer(1);offer(3,4000,22000);
  tick(3000);
  assert.equal(s.transcriptWait.entry.path,"1");
  offer(2,4500);
  assert.deepEqual(starts,["2"]);
  emit("playing");emit("ended");
  assert.deepEqual(starts,["2","3"]);
  tick(60000);
  assert.equal(s.transcriptWait,null);
});

test("compact queue refill groups copies using original receipt times",async t=>{
  const {s,offer,tick,starts,emit}=setup(t);
  s.togglePause();
  s.fetchBatch=async entries=>entries.map(e=>({...e,record:{...e.record,src:11,call_length:5}}));
  for(let i=0;i<100;i++)offer(10,5000,6000*i,{},"ordinary"+i);
  offer(1,5000,610000);offer(2,5000,610000);
  s.preferredTgs.add("metro:2");
  tick(5000);
  s.togglePause();
  for(let i=0;i<100;i++){
    emit("playing");emit("ended");
    await Promise.resolve();
  }
  assert.equal(starts.at(-1),"2");
  emit("playing");emit("ended");
  assert.equal(s.duplicateCount,1);
  assert.equal(s.waitingCount,0);
});

test("no transitive merging, and turning off restores waiting copies",t=>{
  const {s,offer}=setup(t);
  offer(1);offer(2,5000,1300);offer(3,5000,1800);
  assert.equal(s.waitingCount,2);
  s.setSkipDuplicates(false);
  assert.equal(s.current.entry.path,"1");
  assert.deepEqual(s.queue.map(e=>e.path),["2","3"]);
});
