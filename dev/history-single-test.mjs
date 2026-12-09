import { chromium } from "playwright";
// LIVE FEED off: a double-tapped history line plays only that call; on: it starts a history run.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const st = () => p.evaluate(() => ({ name: document.getElementById("tgname").textContent, rec: document.getElementById("when").textContent.replace(" · Site 1",""), q: document.getElementById("queue").textContent, live: document.querySelector('[data-act="live"] .led').className.replace("led ",""), lit: document.getElementById("lcd").classList.contains("lit") }));
await p.tap('[data-act="live"]'); await p.waitForTimeout(16000);
await p.tap('[data-act="live"]'); await p.waitForTimeout(4000); // LIVE FEED off, let the current call end
const names = await p.evaluate(() => [...document.querySelectorAll("#history tr")].map(x => x.cells[0].textContent + " " + x.cells[3].textContent));
const row = p.locator('#history tr').nth(3);
await row.click(); await p.waitForTimeout(80); await row.click(); await p.waitForTimeout(600);
let s = await st(); console.log("LIVE FEED off, double-tap line 4 (", names[3], "):", s.name, s.rec, s.q, "light:", s.live);
const seen = [s.rec];
for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); const t = await st(); if (t.rec !== seen.at(-1)) seen.push(t.rec); }
s = await st(); console.log("10 s later: calls heard", seen.length, "| LIVE FEED", s.live, "| Q", s.q, "| lit", s.lit);
// with LIVE FEED on, the run still works
await p.tap('[data-act="live"]'); await p.waitForTimeout(500);
const r2 = p.locator('#history tr').nth(3); await r2.click(); await p.waitForTimeout(80); await r2.click(); await p.waitForTimeout(400);
const run = []; for (let i = 0; i < 60; i++) { const t = await st(); if (!run.length || run.at(-1).split(" ")[1] !== t.rec.split(" ")[1]) run.push(t.rec + " " + t.live); if (t.live === "on") break; await p.waitForTimeout(250); }
console.log("LIVE FEED on, double-tap line 4 runs:", run.join(" → "));
console.log(errs); await b.close();
