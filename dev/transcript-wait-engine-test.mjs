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

test("deadline starts at arrival including time spent behind another call",t=>{
  const {s,call,starts,end}=setup(t);
  s.offer(call("a"));
  t.mock.timers.tick(5000);
  s.offer(call("b"));
  t.mock.timers.tick(25000);
  assert.deepEqual(starts,["a"]);
  end();
  t.mock.timers.tick(5000);
  assert.deepEqual(starts,["a","b"]);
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
