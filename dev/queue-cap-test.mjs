import { chromium } from "playwright"; // npm install playwright
// The queue holds 100 calls. Past that, Q shows "100+" and nothing is lost: as the queue empties it's
// topped up from the recorder's stored calls, oldest first. Run the mock with calls coming fast:
//   EVERY=120 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/client.js
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const q = () => p.textContent("#queue");
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
await p.tap('[data-act="pause"]'); // stack calls up
await p.waitForFunction(() => document.getElementById("queue").textContent === "Q:100+", null, { timeout: 60000 });
ok("queue stops at 100 and shows +", (await q()) === "Q:100+");
await p.waitForTimeout(3000);
ok("still 100+ as more come in", (await q()) === "Q:100+", await q());
for (let i = 0; i < 10; i++) { await p.tap('[data-act="skip"]'); await p.waitForTimeout(80); } // drops the next queued call while paused
await p.waitForTimeout(1500);
ok("topped back up from stored calls", (await q()) === "Q:100+", await q());
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
