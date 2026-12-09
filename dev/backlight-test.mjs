import { chromium } from "playwright"; // npm install playwright
// The display stays lit 3 s after the last call when nothing else is queued.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.tap('[data-act="live"]');
await p.waitForFunction(() => document.getElementById("lcd").classList.contains("lit"), null, { timeout: 15000 });
await p.tap('[data-act="live"]'); // live off: nothing new is queued
const t0 = Date.now(); let log = [];
// talk time text "0:01 / 0:03" tells when the call ends
let ended = null;
while (Date.now() - t0 < 12000) {
  const s = await p.evaluate(() => ({ lit: document.getElementById("lcd").classList.contains("lit"), q: document.getElementById("queue").textContent, tt: document.getElementById("talktime")?.textContent ?? document.querySelector(".talk")?.textContent }));
  log.push([Date.now()-t0, s.lit, s.q, s.tt]);
  if (!s.lit) break;
  await p.waitForTimeout(100);
}
console.log(log.filter((x,i)=>i%5===0 || i===log.length-1).map(x=>x.join(" ")).join("\n"));
console.log(errs); await b.close();
