import test from "node:test";
import assert from "node:assert/strict";
import { Scanner } from "../trp-scannerpro/engine.js";

function setup(t) {
  t.mock.timers.enable({apis:["Date","setTimeout"],now:1000000});
  const starts = [], ready = new Set();
  const player = Object.assign(new EventTarget(), {play(path){starts.push(path)},stop(){return 0}});
  const scanner = new Scanner({player,urlFor:e=>e.path,store:null});
  scanner.transcriptWaitMs = 30000;
  scanner.needsTranscript = e => !ready.has(e.path) && e.record.talkgroup === 1;
  scanner.toggleLiveFeed();
  const call = (path,tg=1) => ({path,record:{short_name:"test",talkgroup:tg,stop_time_ms:Date.now()}});
  return {s:scanner, call, ready, starts, end:()=>player.dispatchEvent(new Event("ended"))};
}

test("only the queue head waits and later ready calls cannot pass it",t=>{
  const {s,call,starts,ready,end}=setup(t);
  s.offer(call("a"));
  s.offer(call("b",2));
  s.offer(call("c"));
  ready.add("c");
  assert.deepEqual(starts,[]);
  assert.equal(s.waitingCount,3);
  assert.equal(s.played.length,0);
  assert.equal(s.display.path,"a");
  ready.add("a");
  s.refreshTranscriptWait();
  end(); end();
  assert.deepEqual(starts,["a","b","c"]);
});

test("each call gets a full timeout once next to play, even after lengthy playback",t=>{
  const {s,call,starts,end}=setup(t);
  s.transcriptWaitMs=60000;
  s.offer(call("a"));
  t.mock.timers.tick(5000);
  s.offer(call("b"));
  t.mock.timers.tick(55000);
  assert.deepEqual(starts,["a"]);
  t.mock.timers.tick(12000);
  end();
  assert.equal(s.transcriptWait.deadline,Date.now()+60000);
  t.mock.timers.tick(30000);
  s.refreshTranscriptWait();
  t.mock.timers.tick(29999);
  assert.deepEqual(starts,["a"]);
  t.mock.timers.tick(1);
  assert.deepEqual(starts,["a","b"]);
});

test("paused arrivals and reconnect backlog only start waiting when playable",t=>{
  const {s,call,starts,end,ready}=setup(t);
  s.togglePause();
  const older=call("older");
  older.record.stop_time_ms-=90000;
  s.catchUp([older]);
  s.offer(call("newer"));
  t.mock.timers.tick(40000);
  assert.equal(s.transcriptWait,null);
  s.togglePause();
  assert.equal(s.transcriptWait.deadline,Date.now()+30000);
  ready.add("newer");
  t.mock.timers.tick(30000);
  end();
  assert.deepEqual(starts,["older","newer"]);
  assert.equal(s.transcriptWait,null);
});

test("SKIP bypasses the wait first and skips audio second",t=>{
  const {s,call,starts}=setup(t);
  s.offer(call("a"));
  s.offer(call("b"));
  s.skip();
  assert.deepEqual(starts,["a"]);
  s.skip();
  assert.equal(s.transcriptWait.entry.path,"b");
  s.skip();
  assert.deepEqual(starts,["a","b"]);
});

test("History and Search interrupt the wait and never wait themselves",t=>{
  const {s,call,starts,end}=setup(t);
  s.played=[call("history")];
  s.offer(call("a"));
  s.playHistory(0);
  end();
  s.playSearchFrom([call("s1"),call("s2")],0);
  end(); end();
  assert.deepEqual(starts,["history","s1","s2"]);
  assert.equal(s.transcriptWait.entry.path,"a");
  s.clearQueue();
  s.offer(call("b"));
  s.toggleLiveFeed();
  t.mock.timers.tick(60000);
  assert.deepEqual(starts,["history","s1","s2"]);
  assert.equal(s.transcriptWait,null);
  assert.equal(s.waitingCount,0);
});

test("pause holds through expiry, filters remove the waiting call",t=>{
  const {s,call,starts}=setup(t);
  s.offer(call("a"));
  s.togglePause();
  t.mock.timers.tick(31000);
  assert.deepEqual(starts,[]);
  s.togglePause();
  assert.deepEqual(starts,["a"]);
  s.player.dispatchEvent(new Event("ended"));
  s.offer(call("b"));
  s.offer(call("c",2));
  s.avoid();
  assert.deepEqual(starts,["a","c"]);
});

test("minimum uses audio milliseconds and preserves order at the half-second boundary", t=>{
  const {s,call,starts,ready,end}=setup(t);
  s.transcriptMinMs=500;
  const checks=[];
  s.checkTranscript=e=>checks.push(e.path);
  for (const ms of [499,500,501,300]) {
    const e=call(String(ms));
    Object.assign(e.record,{call_length_ms:ms,call_length:1});
    s.offer(e);
  }
  assert.deepEqual(starts,["499"]);
  assert.deepEqual(checks,[]);
  end();
  assert.deepEqual(checks,["500"]);
  ready.add("500");
  s.refreshTranscriptWait();
  end();
  assert.deepEqual(checks,["500","501"]);
  s.transcriptMinMs=600;
  s.refreshTranscriptWait();
  end();
  assert.deepEqual(starts,["499","500","501","300"]);
});

test("older calls use seconds, unknown duration keeps normal waiting, Off removes the cutoff", t=>{
  const {s,call,starts,end}=setup(t);
  s.transcriptMinMs=500;
  const e=call("old");
  Object.assign(e.record,{call_length:0.42,call_length_ms:0});
  s.offer(e);
  s.offer(call("unknown"));
  end();
  assert.deepEqual(starts,["old"]);
  assert.equal(s.transcriptWait.entry.path,"unknown");
  s.transcriptMinMs=0;
  s.offer({...e,path:"tiny"});
  t.mock.timers.tick(1000);
  s.skip();
  end();
  assert.equal(s.transcriptWait.entry.path,"tiny");
});
