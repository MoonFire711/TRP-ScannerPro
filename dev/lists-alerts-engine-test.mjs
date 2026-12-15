// Scan lists and alert tones in the playback engine alone: node dev/lists-alerts-engine-test.mjs
// A loaded list plays only its talkgroups and new ones come in off; no list works as before;
// everything on leaves the list; it's all kept. An alert tone (leadFor) goes before a call that
// starts from the top, never on a resume, and marks the call for the display's ALERT flag.
import { Scanner } from "../trp-scannerpro/engine.js";
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const plays = [];
const player = new EventTarget(); Object.assign(player, { play(url, at, lead) { plays.push({ url, at, lead }); }, stop() { return 1.5; }, resume() {}, position: 0, duration: 0, playing: false, unlocked: true });
const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
let n = 0;
const call = (tg, extra = {}) => { n++; return { path: `c${n}`, record: { short_name: "s", talkgroup: tg, start_time_ms: 1e12 + n * 1000, start_time: 0, ...extra } }; };
const end = () => player.dispatchEvent(new Event("ended"));
const TONE = { tone: true };
const s = new Scanner({ player, urlFor: (e) => e.path, store, leadFor: (e) => (e.record.talkgroup === 7 ? TONE : null) });

ok("no list: a new talkgroup is on", s.isEnabled("s:99") && s.only === null);
s.setEnabled(["s:2"], false);
ok("no list: turning one off works as before", !s.isEnabled("s:2") && s.isEnabled("s:1"));
s.setSelection(["s:1", "s:7"]);
ok("list loaded: its talkgroups on", s.isEnabled("s:1") && s.isEnabled("s:7"));
ok("list loaded: others off, new ones too", !s.isEnabled("s:2") && !s.isEnabled("s:99"));
ok("list kept in storage", JSON.parse(mem.get("ts.only")).join() === "s:1,s:7");
s.setEnabled(["s:3"], true);
ok("list loaded: one turned on joins it", s.isEnabled("s:3") && s.only.has("s:3"));
s.setEnabled(["s:1"], false);
ok("list loaded: one turned off leaves it", !s.isEnabled("s:1"));
const s2 = new Scanner({ player, urlFor: () => "", store });
ok("after a restart: still loaded", s2.only && s2.only.has("s:7") && !s2.isEnabled("s:99"));
s.toggleLiveFeed();
s.offer(call(99));
ok("list loaded: a call from a new talkgroup doesn't play", !s.current);
s.offer(call(7));
ok("a call from a listed talkgroup plays", s.current?.entry.record.talkgroup === 7);
ok("alert: tone passed with the call, from the top", plays.at(-1).lead === TONE && plays.at(-1).at === 0);
ok("alert: the call is marked for the ALERT flag", s.current.alert === true);
s.togglePause(); s.togglePause();
ok("alert: no tone on a resume", plays.at(-1).lead === null && plays.at(-1).at === 1.5);
end();
s.offer(call(3));
ok("no alert on other talkgroups", plays.at(-1).lead === null && !s.current.alert);
end();
s.enableAll();
ok("everything on leaves the list", s.only === null && s.isEnabled("s:99") && mem.get("ts.only") === undefined);
s.setSelection(null, ["s:5"]);
ok("no list with some off: those off, new ones on", !s.isEnabled("s:5") && s.isEnabled("s:98"));
