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
  offer(1);tick(3000);emit("playing");
  assert.equal(s.duplicateWinners.size,0);
  offer(2);emit("ended");
  assert.deepEqual([...s.duplicateWinners],["1"]);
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
  assert.equal(s.duplicateWinners.size,100);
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

test("multisite copies use the recorded site's clean audio and keep both History rows",t=>{
  const {s,offer,starts,tick,emit}=setup(t);
  const copies=[
    {site_id:1,clean_ms:8960,frames:448,bad_frames:0},
    {site_id:2,clean_ms:8960,frames:452,bad_frames:4}
  ];
  offer(1,9040,50,{site_id:2,site:"South",copies},"south");
  offer(1,8960,0,{site_id:1,site:"North",copies},"north");
  tick(3000);
  assert.deepEqual(starts,["north"]);
  assert.equal(s.duplicateCount,0);
  emit("playing");
  assert.deepEqual(s.historyRows.map(e=>e.path),["north","south"]);
  assert.equal(s.duplicateCalls.get("south").playedSite,"North");
  emit("ended");
  s.playHistory(1,{run:false});
  assert.equal(starts.at(-1),"south");
});

test("longer partial recording wins before playback, late site joins History",t=>{
  const {s,offer,starts,tick,emit}=setup(t);
  offer(1,4920,50,{site_id:2},"short");
  offer(1,8160,0,{site_id:1},"long");
  tick(3000);emit("playing");
  offer(1,8000,100,{site_id:3},"late");
  assert.deepEqual(starts,["long"]);
  assert.equal(s.duplicateCount,2);
  assert.equal(s.duplicateCalls.get("late").playedSite,"Site 1");
  assert.deepEqual(s.historyRows.map(e=>e.path),["long","late","short"]);
});

test("site and timing safeguards apply only to same-TG matches",t=>{
  const {s,offer}=setup(t);
  for(const [i,[offset,extra,count]] of [
    [250,{site_id:2},1], [251,{site_id:2},2], [0,{site_id:1,site:"Renamed"},2],
    [0,{},2], [0,{site_id:2,srcList:[{src:22}]},2],
    [0,{site_id:2,start_time_ms:null,start_time:990},2],
    [0,{site_id:2,short_name:"other"},2], [0,{site_id:2,patched_talkgroups:[1,2]},2],
    [0,{site_id:2,stop_time_ms:994749},2], [0,{site_id:2,stop_time_ms:994750},1]
  ].entries()){
    const before=s.waitingCount;
    offer(1,8000,0,{site_id:1,site:"North",src:i+1,srcList:[]},"a"+i);
    offer(1,5000,offset,{src:i+1,srcList:[],...extra},"b"+i);
    assert.equal(s.waitingCount-before,count,"case "+i);
  }
});

test("site quality respects clean duration, losses, SNR, length and arrival order",t=>{
  const {s,offer}=setup(t);
  for(const [i,[a,b,len,winner]] of [
    [{clean_voice_pct:90},{clean_voice_pct:100},4900,"b"],
    [{lost_frames:1,snr:30},{lost_frames:0,snr:10},5000,"b"],
    [{snr:5},{snr:10},4900,"b"],
    [{},{snr:10},4900,"a"],
    [{},{},5100,"b"], [{},{},5000,"a"]
  ].entries()){
    offer(1,5000,i*10000,{site:"North",...a},"a"+i);
    offer(1,len,i*10000,{site:"South",...b},"b"+i);
    assert.equal(s.queue[i].path,winner+i);
  }
});

test("TRP transmission IDs distinguish multisite copies, missing radios and unique audio",t=>{
  const {s,offer}=setup(t);
  const pair=(tg,extra={},offset=0)=>{
    const transmission_id="metro-"+tg+"-11-990000";
    offer(tg,10000,0,{srcList:[{src:tg}],site:"A",transmission_id},tg+"a");
    offer(tg,10000,offset,{srcList:[{src:tg}],site:"B",transmission_id,...extra},tg+"b");
  };
  pair(1,{srcList:[]},350);
  assert.equal(s.waitingCount,1);
  pair(2,{transmission_id:"different"});
  pair(3,{},4000);
  pair(4,{copies:[{site:"B",fate:"ownAudio"}]});
  assert.equal(s.waitingCount,7);
});
