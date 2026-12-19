import { chromium } from "playwright";
// History run: REPLAY LAST taps, a double-tapped history line, SKIP/AVOID/PAUSE/LIVE FEED during the run, LIVE FEED amber.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const st = () => p.evaluate(() => ({ rec: document.getElementById("when").textContent.replace(" · Site 1","").replace("REC ",""), name: document.getElementById("tgname").textContent, q: document.getElementById("queue").textContent, live: document.querySelector('[data-act="live"] .led').className.replace("led ","") }));
const histRecs = () => p.$$eval("#history tr", r => r.map(x => x.cells[0].textContent));
await p.tap('[data-act="live"]');
await p.waitForTimeout(16000);
const order = (await p.evaluate(() => [...document.querySelectorAll("#history tr")].map(x => x.cells[3].textContent)));
console.log("history (newest first):", order.slice(0,6).join(" | "));
// three quick taps: back 2 from the current
for (let i = 0; i < 3; i++) { await p.tap('[data-act="replay"]'); await p.waitForTimeout(150); }
const seen = []; let last = "";
for (let i = 0; i < 60; i++) { const s = await st(); const k = s.rec + " " + s.name; if (k !== last) { seen.push(`${s.name} @${s.rec} ${s.q} light:${s.live}`); last = k; } if (s.live === "on" && seen.length > 3) break; await p.waitForTimeout(250); }
console.log("REPLAY x3 run:\n  " + seen.join("\n  "));
// double-tap history line 4, then SKIP once
await p.waitForTimeout(2000);
const names = await p.evaluate(() => [...document.querySelectorAll("#history tr")].map(x => x.cells[3].textContent));
const row = p.locator('#history tr').nth(4);
await row.click(); await p.waitForTimeout(80); await row.click(); await p.waitForTimeout(500);
let s = await st(); console.log("double-tap line 5 (expected", names[4] + "):", s.name, s.q, s.live);
await p.tap('[data-act="skip"]'); await p.waitForTimeout(400); s = await st(); console.log("SKIP -> next newer (expected", names[3] + "):", s.name, s.q, s.live);
await p.tap('[data-act="avoid"]'); await p.waitForTimeout(400); s = await st(); console.log("AVOID -> skips to (expected", names[2], "unless same TG):", s.name, s.live);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(3500); s = await st(); console.log("PAUSE 3.5 s:", s.name, s.q, s.live);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300); s = await st(); console.log("unpause:", s.name, s.q, s.live);
await p.tap('[data-act="live"]'); await p.waitForTimeout(400); s = await st(); console.log("LIVE FEED during the run jumps to the queue (expected solid yellow):", s.name, s.q, s.live);
await p.tap('[data-act="live"]'); await p.waitForTimeout(400); s = await st(); console.log("LIVE FEED again turns it off:", s.name, s.q, s.live, await p.evaluate(()=>document.getElementById("lcd").classList.contains("lit")));
console.log(errs); await b.close();
