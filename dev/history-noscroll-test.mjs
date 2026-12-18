import { chromium } from "playwright";
// LIVE FEED off: a double-tapped history line plays without the list scrolling.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.tap('[data-act="live"]'); await p.waitForSelector('#history tr[data-i="12"]', { state: "attached", timeout: 90000 });
await p.tap('[data-act="live"]'); await p.waitForTimeout(3500); // LIVE FEED off
const wrap = ".history-wrap";
for (const [scroll, line] of [[0, 8], [120, 12]]) {
  await p.$eval(wrap, (w, y) => (w.scrollTop = y), scroll); await p.waitForTimeout(200);
  const row = p.locator(`#history tr[data-i="${line}"]`); await row.scrollIntoViewIfNeeded(); const before = await p.$eval(wrap, (w) => w.scrollTop);
  await row.click(); await p.waitForTimeout(80); await row.click(); await p.waitForTimeout(1200);
  const after = await p.$eval(wrap, (w) => w.scrollTop);
  console.log(`LIVE FEED off, double-tap line ${line + 1}: scrollTop ${before} -> ${after}`, "| playing line:", await p.$eval("#history tr.now", (r) => r.dataset.i));
  await p.waitForTimeout(3500);
}
console.log(errs); await b.close();
