import test from "node:test";
import assert from "node:assert/strict";
import {Scanner} from "../trp-scannerpro/engine.js";
import {callNumber} from "../trp-scannerpro/recording.js";
import * as api from "../trp-scannerpro/transcripts.js";

test("call numbers preserve zero and omit missing or invalid values", () => {
  assert.deepEqual([0,12345678,undefined,null,-1,2.5].map(call_num => callNumber({call_num})),
    ["0","12345678","","","",""]);
});

test("only verified live timeouts suspend a system's talkgroup until fresh evidence", async t => {
  t.mock.timers.enable({apis:["Date","setTimeout"],now:1700000000000});
  let saved = {"A:1":Date.now(),"B:1":Date.now()}, product;
  const pref = {get:()=>saved, set:(key,v)=>{saved=v}};
  const rec = {connected:true, capabilities:["calls"], on:(event,fn)=>{product=fn}};
  const lookup = api.connectTranscripts(rec, async ({path})=>{
    if (path === "failure") throw Error("network");
    return {entries:[{path}]};
  },()=>{},pref);
  const call = (path,short_name="A")=>({path,record:{short_name,talkgroup:1,transmission_id:path,stop_time_ms:Date.now()}});
  const old = call("archive");
  old.products=[{kind:"transcript",data:{text:"old"}}];
  const player = Object.assign(new EventTarget(), {play(){},stop(){return 0}});
  const s = new Scanner({player,urlFor:e=>e.path,store:null});
  s.transcriptWaitMs=15000;
  s.needsTranscript=api.expectsTranscript;
  s.checkTranscript=lookup;
  s.onTranscriptTimeout=api.transcriptTimedOut;
  s.toggleLiveFeed();
  for (const path of ["one","failure","two","three"]) {
    s.offer(call(path));
    assert.equal(s.transcriptWait?.entry.path,path);
    await Promise.resolve();
    t.mock.timers.tick(15000);
    assert.equal(s.current.entry.path,path);
    player.dispatchEvent(new Event("ended"));
  }
  t.mock.timers.tick(501);
  assert.equal(api.expectsTranscript(old),false);
  assert.equal(api.expectsTranscript(call("other","B")),true);
  s.offer(call("immediate"));
  assert.equal(s.current.entry.path,"immediate");
  const reload = await import("../trp-scannerpro/transcripts.js?reload");
  reload.connectTranscripts(rec,null,()=>{},pref);
  reload.learnTranscripts([old]);
  assert.equal(reload.expectsTranscript(old),false);
  product({call:old.record,transmission_id:"late",kind:"transcript",data:{text:"late"}});
  assert.equal(reload.expectsTranscript(old),true);
});

test("background monitoring caps checks, suspends after three verified misses and resumes on a live product", async t => {
  t.mock.timers.enable({apis:["Date","setTimeout"],now:1700000000000});
  const mod = await import("../trp-scannerpro/transcripts.js?background");
  const listeners = {}, requests = [];
  const rec = {connected:true, capabilities:["calls"], on:(name,fn)=>{listeners[name]=fn}};
  const scanner = new Scanner({player:new EventTarget(),urlFor:e=>e.path,store:null});
  scanner.transcriptMinMs=500;
  const call = (path,ms=500)=>({path,record:{short_name:"A",talkgroup:42,transmission_id:path,
    stop_time_ms:Date.now(),call_length_ms:ms}});
  const offer = e=>listeners.concluded({entry:e});
  const first=call("first");
  let suspended=false;
  const lookup = mod.connectTranscripts(rec,async ({path})=>{
    requests.push(path);
    if (path==="error") throw Error("network");
    return {entries:[{path}]};
  },matches=>{if(matches(first)) suspended=!mod.expectsTranscript(first)},
  {get:()=>({"A:42":Date.now()}),set(){}},scanner);
  const tick=async ms=>{t.mock.timers.tick(ms);await new Promise(resolve=>setImmediate(resolve))};
  offer(call("short",499));
  offer(first);
  offer(first);
  offer(call("error"));
  offer(call("second"));
  for(let i=0;i<100;i++) offer(call("busy"+i));
  await tick(59999);
  assert.deepEqual(requests,[]);
  await tick(1);
  assert.deepEqual(requests,["first","error","second"]);
  assert(mod.expectsTranscript(first));
  offer(call("third"));
  await tick(60000);
  assert(suspended);
  assert(!mod.expectsTranscript(first));
  offer(call("after"));
  await lookup(call("details"));
  await tick(60000);
  assert.equal(requests.length,4);
  const product = e=>listeners.product({call:e.record,transmission_id:e.path,kind:"transcript",data:{text:"Live"}});
  product(call("fresh"));
  assert(mod.expectsTranscript(first));
  offer(call("pending"));
  product(call("another"));
  await tick(60000);
  offer(call("disconnected"));
  listeners.connection(false);
  await tick(60000);
  scanner.transcriptWaitMs=15000;
  offer(call("playback"));
  await tick(60000);
  assert.equal(requests.length,4);
});
