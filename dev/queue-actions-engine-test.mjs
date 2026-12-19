import assert from "node:assert/strict";
import { test } from "node:test";
import { Scanner } from "../trp-scannerpro/engine.js";

function make(fetchBatch) {
  const player = Object.assign(new EventTarget(), { rate: 1.25, play() {}, stop() { return 1; } });
  const s = new Scanner({ player, urlFor: (e) => e.path, store: null, fetchBatch });
  s.toggleLiveFeed();
  s.togglePause();
  return s;
}
const call = (id, age) => ({ path: String(id), record: {
  short_name: "s", talkgroup: 1, start_time_ms: Date.now() - (age + 5) * 1000,
  stop_time_ms: Date.now() - age * 1000, call_length: 5,
} });

test("age limits do not cut off current audio or affect history", () => {
  const s = make();
  s.offer(call(1, 900));
  s.offer(call(2, 31));
  s.offer(call(3, 28));
  s.catchUpQueue();
  assert.equal(s.current.entry.path, "1");
  assert.equal(s.player.rate, 1.25);
  s.maxAge = 30;
  s.pruneQueue();
  assert.deepEqual(s.queue.map(e => e.path), ["3"]);
  s.offer(call(4, 60));
  assert.equal(s.queue.length, 1);
  s.pruneQueue(Date.now() + 5000);
  assert.equal(s.queue.length, 0);
  assert.equal(s.current.entry.path, "1");
  assert.equal(s.played.length, 1);
});

test("last 30 seconds, clear, jump to live and sleep have different effects", () => {
  const s = make();
  for (const age of [60, 40, 25, 5]) s.offer(call(age, age));
  s.catchUpQueue(true);
  assert.equal(s.current.entry.path, "25");
  assert.equal(s.queue.length, 1);
  s.clearQueue();
  assert.equal(s.current.entry.path, "25");
  assert.equal(s.queue.length, 0);
  s.stopListening(true);
  assert.ok(s.liveFeed && !s.current);
  s.offer(call(9, 0));
  assert.equal(s.current.entry.path, "9");
  s.playSearchFrom([call(11, 120), call(12, 90)], 0);
  s.stopListening();
  assert.ok(s.idle);
  assert.equal(s.player.rate, 1.25);
});

test("stale overflow requests cannot repopulate a cleared queue", async () => {
  let finish;
  const s = make(() => new Promise(resolve => { finish = resolve; }));
  s._defer(call(1, 1));
  const refill = s._refill();
  s.clearQueue();
  finish([call(1, 1)]);
  await refill;
  assert.equal(s.queue.length, 0);
  assert.equal(s.waitingCount, 0);
});

test("skip filters a refill already in flight and resumes recent calls only", async () => {
  let finish;
  const s = make(() => new Promise(resolve => { finish = resolve; }));
  s._defer(call(1, 60));
  s._defer(call(2, 5));
  const refill = s._refill();
  s.catchUpQueue(true);
  finish([call(1, 60), call(2, 5)]);
  await refill;
  assert.equal(s.current.entry.path, "2");
  assert.equal(s.played.length, 1);
});
