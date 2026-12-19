import { chromium } from "playwright"; // npm install playwright
// LIVE FEED during a replay from the history: leaves the history and plays the queue, then live.
// LIVE FEED stays on (green), the queue is kept, REPLAY gives way to QUEUE, and Q: blinks while the
// queue plays down. Pressed again, LIVE FEED turns off as usual. During a paused replay, PAUSE turns off too.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const st = () => p.evaluate(() => ({ flags: document.getElementById("flags").textContent, q: document.getElementById("queue").textContent,
  blink: document.getElementById("queue").classList.contains("draining"), live: document.querySelector('[data-act="live"] .led').className, now: !!document.querySelector("#history tr.now") }));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.tap('[data-act="live"]'); await p.waitForTimeout(20000); // fill the history
const r = p.locator('#history tr[data-i="5"]'); await r.scrollIntoViewIfNeeded(); await r.dblclick(); await p.waitForTimeout(7000); // a run; calls queue meanwhile
let s = await st();
ok("history run: REPLAY, light amber, queue building", /REPLAY/.test(s.flags) && s.live === "led some" && Number(s.q.slice(2)) >= 2, JSON.stringify(s));
await p.tap('[data-act="live"]'); await p.waitForTimeout(500);
s = await st();
ok("LIVE FEED jumps to the queue: stays on, light yellow", s.live === "led some" && /LIVE/.test(s.flags), JSON.stringify(s));
ok("QUEUE flag instead of REPLAY", /QUEUE/.test(s.flags) && !/REPLAY/.test(s.flags), s.flags);
ok("Q: blinks while the queue plays down", s.blink, s.q);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300);
ok("steady while paused (nothing playing down)", !(await st()).blink);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300);
await p.tap('[data-act="live"]'); await p.waitForTimeout(400);
s = await st();
ok("pressed again (outside a replay): LIVE FEED off", s.live === "led off" && s.q === "Q:0", JSON.stringify(s));
// The same during a paused replay: PAUSE turns off too, and the queue plays.
await p.tap('[data-act="live"]'); await p.waitForTimeout(8000); // on again; calls come in
const r2 = p.locator('#history tr[data-i="5"]'); await r2.scrollIntoViewIfNeeded(); await r2.dblclick(); await p.waitForTimeout(4000);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(3000);
s = await st();
ok("paused replay: PAUSED and REPLAY", /PAUSED/.test(s.flags) && /REPLAY/.test(s.flags), s.flags);
await p.tap('[data-act="live"]'); await p.waitForTimeout(600);
s = await st();
const pause = await p.$eval('[data-act="pause"] .led', l => l.className);
ok("LIVE FEED: PAUSE off, queue plays, light yellow", pause === "led off" && !/PAUSED|REPLAY/.test(s.flags) && /QUEUE/.test(s.flags) && s.live === "led some", JSON.stringify(s) + " pause " + pause);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
