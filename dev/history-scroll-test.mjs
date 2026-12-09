import { chromium } from "playwright";
// During a history run the playing line is scrolled to the middle of the recently played list, then moves up near the top.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const where = () => p.evaluate(() => {
  const w = document.querySelector(".history-wrap"), r = document.querySelector("#history tr.now");
  if (!r) return null;
  const wr = w.getBoundingClientRect(), rr = r.getBoundingClientRect(), head = w.querySelector("thead").offsetHeight;
  const mid = wr.top + head + (w.clientHeight - head) / 2;
  return { row: Number(r.dataset.i), offMiddle: Math.round(rr.top + rr.height / 2 - mid), scrollTop: Math.round(w.scrollTop), live: document.querySelector('[data-act="live"] .led').className };
});
await p.tap('[data-act="live"]');
await p.waitForTimeout(55000);
console.log("played:", await p.$$eval("#history tr[data-i]", r => r.length));
const bx = await p.locator('[data-act="replay"]').boundingBox(); await p.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
let last = null;
for (let i = 0; i < 160; i++) {
  await p.waitForTimeout(250);
  const w = await where(); if (!w) continue;
  if (last === null || w.row !== last) { await p.waitForTimeout(700); const s = await where(); console.log(`row ${s.row}: ${s.offMiddle}px from middle, scrollTop ${s.scrollTop}, ${s.live}`); last = s.row; if (s.row === 4)  }
  if (w.live === "led on" && w.row === 0) break;
}
console.log(errs); await b.close();
