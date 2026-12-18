// Node 22+ with mock timers. No browser or recorder needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Scanner, SEEN_MAX } from "../trp-scannerpro/engine.js";

const call = (id) => ({ path: String(id), record: { start_time_ms: id, short_name: "s", talkgroup: 1 } });
function scanner(fetchSince) {
  const player = Object.assign(new EventTarget(), { play() {}, stop() { return 0; } });
  return new Scanner({ player, store: null, urlFor: (e) => e.path, fetchSince });
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("a late error cannot end the next call, even after pause and resume", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = scanner();
  s.toggleLiveFeed();
  for (const i of [1, 2, 3]) s.offer(call(i));
  s.player.dispatchEvent(new Event("error"));
  s.skip();
  t.mock.timers.tick(400);
  assert.equal(s.current.entry.path, "2");
  s.player.dispatchEvent(new Event("error"));
  s.togglePause();
  s.togglePause();
  t.mock.timers.tick(400);
  assert.equal(s.current.entry.path, "2");
  s.player.dispatchEvent(new Event("error"));
  t.mock.timers.tick(400);
  assert.equal(s.current.entry.path, "3");
});

test("100,000 offers stay bounded and reconnect only plays new calls", () => {
  const s = scanner();
  for (let i = 0; i < 100000; i++) s.offer(call(i));
  assert.equal(s._seen.size, SEEN_MAX);
  assert.equal(s._recent.length, SEEN_MAX);
  s.toggleLiveFeed();
  s.catchUp(Array.from({ length: 500 }, (_, i) => call(100000 - i)));
  assert.equal(s.current.entry.path, "100000");
  assert.equal(s.queue.length, 0);
  s.offer(call(100001));
  s.prime(Array.from({ length: SEEN_MAX }, (_, i) => call(i)));
  s.offer(call(100000));
  s.offer(call(100001));
  assert.equal(s.queue.length, 1);
});

test("empty queue backs off, reconnect resumes, live off cancels retries", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let attempts = 0, offline = true;
  const s = scanner(async () => {
    attempts++;
    if (offline) throw Error("offline");
    return [call(1)];
  });
  s.toggleLiveFeed();
  s.overflowFrom = 1;
  s._kick();
  await flush();
  for (const seconds of [1, 2, 4, 8, 16, 30, 30]) {
    const n = attempts;
    s._kick();
    t.mock.timers.tick(seconds * 1000 - 1);
    assert.equal(attempts, n);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(attempts, n + 1);
  }
  offline = false;
  s.catchUp([]);
  s.reconnected();
  await flush();
  assert.equal(s.current.entry.path, "1");
  assert.equal(s._retryMs, 1000);
  offline = true;
  s.overflowFrom = 2;
  s.skip();
  await flush();
  s.toggleLiveFeed();
  const n = attempts;
  t.mock.timers.tick(60000);
  assert.equal(attempts, n);
  assert.equal(s.overflowFrom, null);
});
