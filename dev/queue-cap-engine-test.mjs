import { test } from "node:test";
import assert from "node:assert/strict";
import { Scanner, QUEUE_MAX } from "../trp-scannerpro/engine.js";

function make(fetchBatch) {
  const player = Object.assign(new EventTarget(), { play() {}, stop() { return 0; } });
  const s = new Scanner({ player, store: null, urlFor: e => e.path, fetchBatch });
  s.toggleLiveFeed();
  s.togglePause();
  return s;
}
const base = 1700000000000;
const call = (id, start = id, end = id + 1) => ({ path: String(id), record: {
  short_name: "s", talkgroup: 1, start_time_ms: base + start * 1000,
  stop_time_ms: base + end * 1000, call_length: end - start, srcList: [{ src: id }]
} });
const flush = () => new Promise(resolve => setImmediate(resolve));
const fill = s => { for (let i = 1; i <= QUEUE_MAX; i++) s.offer(call(i)); };

test("out-of-order starts, equal timestamps and arrivals during refill play once in arrival order", async () => {
  const overflow = [call(101,105,108),call(102,101,115),call(103,101,116),call(104,116,117)];
  let requests = 0;
  const s = make(async batch => {
    requests++;
    if (requests === 1) s.offer(overflow[3]);
    return [call(99), ...overflow.toReversed(), call(999), overflow[0]];
  });
  fill(s);
  assert.equal(s.waitingCount,100);
  for (const e of overflow.slice(0,3)) s.offer(e);
  s.offer(overflow[0]);
  assert.equal(s.waitingCount,103);
  assert.equal(s.queue.length,100);
  assert.equal(s._overflow.get("102").record.srcList,undefined);
  for (let i = 0; i < 24; i++) s.skip();
  assert.equal(requests,0);
  s.skip();
  await flush();
  assert.equal(s.waitingCount,79);
  assert.deepEqual([...s.waitingEntries()].slice(-4).map(e => e.path),["101","102","103","104"]);
  s.togglePause();
  for (let i = 26; i <= 104; i++) {
    assert.equal(s.current.entry.path,String(i));
    assert.equal(s.current.entry.record.srcList[0].src,i);
    s.skip();
    await flush();
  }
  assert.equal(s.waitingCount,0);
  assert.equal(s.current,null);
  assert.equal(requests,2);
  s.offer(call(105));
  assert.equal(s.current.entry.path,"105");
});

test("10,150 calls drain in 402 bounded batches without duplicates or repeated backlog downloads", async () => {
  let requests = 0, returned = 0, largest = 0;
  const s = make(async batch => {
    requests++;
    largest = Math.max(largest,batch.length);
    returned += batch.length;
    return batch.map(e => call(Number(e.path))).reverse();
  });
  for (let i=1; i<=10150; i++) s.offer(call(i));
  s.offer(call(101));
  assert.equal(s.waitingCount,10150);
  assert.equal(s.queue.length,100);
  assert.equal(requests,0);
  s.togglePause();
  for (let i=1; i<=10150; i++) {
    assert.equal(s.current.entry.path,String(i));
    assert.ok(s.queue.length <= QUEUE_MAX);
    assert.equal(s.waitingCount,10150-i);
    s.skip();
    if (i%25===0) await flush();
  }
  assert.deepEqual({requests,returned,largest},{requests:402,returned:10050,largest:25});
});

test("age limits, disabled talkgroups and expired recordings update both parts of the queue", async () => {
  const s = make(async batch => batch.filter(e=>e.path!=="125"));
  const warnings = [];
  s.onError = message => warnings.push(message);
  fill(s);
  for (let i=101;i<=125;i++) {
    const e = call(i);
    e.record.talkgroup = i%2 ? 2 : 3;
    s.offer(e);
  }
  s.setEnabled(["s:3"],false);
  assert.equal(s.waitingCount,113);
  s.maxAge = 30;
  const now = Date.now;
  try {
    Date.now = () => base + 142000;
    s.pruneQueue();
    assert.equal(s.oldestWaiting,base + 112000);
    assert.equal(s.waitingCount,8);
    await flush();
    assert.equal(s.waitingCount,7);
    assert.equal(warnings.length,1);
  } finally { Date.now = now; }
});

test("Search excludes its results and returns interrupted live playback without exceeding 100", async () => {
  const s = make(async batch => batch);
  fill(s);
  s.togglePause();
  for (let i=101;i<=135;i++) s.offer(call(i));
  s.playSearchFrom([call(120)],0);
  assert.equal(s.queue.length,100);
  assert.equal(s.waitingCount,134);
  assert.deepEqual([...s.waitingEntries()].map(e=>e.path),
    Array.from({length:135},(_,i)=>String(i+1)).filter(path=>path!=="120"));
  s.stopListening();
  assert.equal(s.waitingCount,0);
});

test("a paused Live Feed backlog beyond 100 resumes in order and keeps accepting calls", async () => {
  const s = make(async batch => batch);
  s.stopListening();
  s.toggleLiveFeed();
  s.togglePause();
  for (let i = 1; i <= 132; i++) s.offer(call(i));
  assert.equal(s.liveFeed, true);
  assert.equal(s.waitingCount, 132);
  s.togglePause();
  assert.equal(s.liveFeed, true);
  s.offer(call(133));
  for (let i = 1; i <= 133; i++) {
    assert.equal(s.current.entry.path, String(i));
    assert.equal(s.liveWaiting, true);
    s.player.dispatchEvent(new Event("ended"));
    await flush();
  }
  assert.equal(s.waitingCount, 0);
  assert.equal(s.liveWaiting, false);
});

test("optional queue limit retains newest waiting calls across both buffers", async () => {
  let finish;
  const s = make(() => new Promise(resolve => { finish = resolve; }));
  assert.equal(s.maxQueueSize, 0);
  for (let i = 1; i <= 600; i++) s.offer(call(i));
  assert.equal(s.waitingCount, 600);
  s.setQueueLimit(500);
  assert.equal(s.waitingCount, 500);
  const firstRequest = finish;
  s.setQueueLimit(250);
  s.offer(call(601));
  firstRequest(Array.from({length: 100}, (_, i) => call(101 + i)));
  await flush();
  assert.deepEqual([...s.waitingEntries()].map(e => e.path),
    Array.from({length: 250}, (_, i) => String(352 + i)));
  assert.equal(s.oldestWaiting, base + 353000);
  s.setQueueLimit(0);
  s.offer(call(602));
  assert.equal(s.waitingCount, 251);
});

test("size limit leaves current call playing and drops the oldest waiting call", () => {
  const s = make();
  s.setQueueLimit(250);
  s.togglePause();
  for (let i = 1; i <= 252; i++) s.offer(call(i));
  assert.equal(s.current.entry.path, "1");
  assert.equal(s.waitingCount, 250);
  assert.equal(s.queue[0].path, "3");
});
