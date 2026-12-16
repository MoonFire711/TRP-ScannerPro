// Held SKIP NEXT (+5), without a browser: node dev/skip-hold-engine-test.mjs
// History replay: 5 newer calls, clamped to the newest, the run carries on. Search results: 5 further
// on, clamped to the last playable result, encrypted results passed over. Live/queue: nothing moves.
import { Scanner } from "../trp-scannerpro/engine.js";
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const player = new EventTarget(); Object.assign(player, { play() {}, stop() { return 0; }, resume() {}, position: 0, duration: 0, playing: false, unlocked: true });
const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
let n = 0;
const call = (extra = {}) => { n++; return { path: `c${n}`, record: { short_name: "s", talkgroup: 1, start_time_ms: 1e12 + n * 1000, start_time: 0, ...extra } }; };
const end = () => player.dispatchEvent(new Event("ended"));
const s = new Scanner({ player, urlFor: () => "", store });
const playing = () => s.current?.entry.path;

ok("nothing playing: no jump", s.skipAhead(5) === "none");
// 20 calls heard live: played[0] = c20 (newest) ... played[19] = c1
s.toggleLiveFeed();
for (let i = 0; i < 20; i++) { s.offer(call()); end(); }
ok("20 calls in the history", s.played.length === 20 && s.played[0].path === "c20");

// live: Hold +5 changes nothing
s.offer(call()); // c21 plays live
const qa = call(), qb = call(); s.offer(qa); s.offer(qb);
const before = [playing(), s.queue.map((e) => e.path).join()];
ok("live call: no jump", s.skipAhead(5) === "none");
ok("live call and queue left as they were", playing() === before[0] && s.queue.map((e) => e.path).join() === before[1], `${playing()} | ${s.queue.map((e) => e.path)}`);
s.toggleLiveFeed(); // off: queue emptied, playback stopped
ok("live feed off, nothing playing", !s.current);

// history: go back 15 (played[15]), then +5 twice, then clamp
s.replayBack(15);
const p = (i) => s.played[i].path;
ok("replayBack(15) plays played[15]", playing() === p(15), playing());
ok("hold +5 from the history", s.skipAhead(5) === "history" && playing() === p(10), playing());
ok("hold +5 again", s.skipAhead(5) === "history" && playing() === p(5), playing());
ok("the run still carries on (history on; LIVE FEED left off, 1.2.0)", s.history && !s.liveFeed);
end(); ok("run plays the next newer call", playing() === p(4), playing());
ok("fewer than 5 left: goes to the newest", s.skipAhead(5) === "history" && playing() === p(0), playing());
ok("at the newest: nothing more", s.skipAhead(5) === "end" && playing() === p(0));
ok("history unchanged by jumping", s.played.length === 21);

// search results, oldest first: r0..r11, r9 encrypted
s.toggleLiveFeed(); s.toggleLiveFeed();
const list = Array.from({ length: 12 }, (_, i) => call(i === 9 ? { encrypted: 1 } : {}));
s.playSearchFrom(list, 1);
ok("search plays r1", playing() === list[1].path);
ok("hold +5 in search results", s.skipAhead(5) === "search" && playing() === list[6].path, playing());
end(); ok("results carry on from there", playing() === list[7].path, playing());
ok("fewer than 5 left: the last result", s.skipAhead(5) === "search" && playing() === list[11].path, playing());
ok("at the last result: nothing more", s.skipAhead(5) === "end" && playing() === list[11].path);
s.playSearchFrom(list, 4);
ok("encrypted target passed over: r8 instead of r9", s.skipAhead(5) === "search" && playing() === list[8].path, playing());
end(); ok("then on past the encrypted one", playing() === list[10].path, playing());
