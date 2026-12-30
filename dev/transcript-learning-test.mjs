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
