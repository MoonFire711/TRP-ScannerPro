// The queue cap, without a browser: node dev/queue-cap-engine-test.mjs
// Fills past 100 while paused, checks the missed calls are pulled in oldest first as it empties,
// that a call arriving during a fetch isn't lost, and that it catches up and queues normally again.
import { Scanner, QUEUE_MAX } from "../trp-scannerpro/engine.js";
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const player = new EventTarget(); Object.assign(player, { play() {}, stop() { return 0; }, resume() {}, position: 0, duration: 0, playing: false, unlocked: true });
const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
const all = []; // the recorder's call store
let n = 0;
const call = () => { n++; const e = { path: `c${n}`, record: { short_name: "s", talkgroup: 1, start_time_ms: 1e12 + n * 1000, start_time: 0 } }; all.push(e); return e; };
let fetches = 0, late = null;
const s = new Scanner({ player, urlFor: () => "", store, fetchSince: async (from) => {
  fetches++;
  const got = all.filter((e) => e.record.start_time_ms >= from);
  if (late === "now") { late = call(); s.offer(late); } // arrives while the fetch is under way
  await new Promise((r) => setTimeout(r, 5));
  return got;
} });
s.toggleLiveFeed(); s.togglePause();
for (let i = 0; i < 130; i++) s.offer(call());
ok("capped at 100", s.queue.length === QUEUE_MAX, s.queue.length);
ok("overflow remembered from call 101", s.overflowFrom === 1e12 + 101 * 1000);
for (let i = 0; i < 10; i++) s.skip();
await new Promise((r) => setTimeout(r, 50));
ok("topped up to 100", s.queue.length === QUEUE_MAX, s.queue.length);
ok("in time order with nothing skipped", s.queue.every((e, i) => e.path === `c${11 + i}`), `${s.queue[0].path}..${s.queue.at(-1).path}`);
ok("still catching up from call 111", s.overflowFrom === 1e12 + 111 * 1000);
late = "now";
for (let i = 0; i < 40; i++) s.skip();
await new Promise((r) => setTimeout(r, 80));
ok("caught up", s.overflowFrom === null, String(s.overflowFrom));
ok("a call arriving during the fetch is queued", s.queue.at(-1).path === late.path, s.queue.at(-1).path);
ok("all of them, in order", s.queue.every((e, i) => e.path === `c${51 + i}`), `${s.queue.length}: ${s.queue[0].path}..${s.queue.at(-1).path}`);
const next = call(); s.offer(next);
ok("then calls queue straight away", s.queue.at(-1) === next, s.queue.length);
ok("fetched only when there was room", fetches <= 6, fetches);
