import { chromium } from "playwright"; // npm install playwright
// Search keeps the backlit display in view: below it in portrait, beside it in landscape (with the
// history still under the display). FILTER open covers the display; folding it uncovers it again.
// COLUMNS is a page of its own; back from it, Search sits beside the display again.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
for (const [name, vp] of [["portrait", { width: 412, height: 915 }], ["landscape", { width: 915, height: 412 }]]) {
  const p = await (await b.newContext({ viewport: vp, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  // Is the display's middle the display itself (not covered by Search)?
  const lcdShows = () => p.evaluate(() => { const r = document.getElementById("lcd").getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!el?.closest("#lcd"); });
  const historyShows = () => p.evaluate(() => { const w = document.querySelector(".history-wrap"), r = w.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 60)); return !!el?.closest(".history-wrap"); });
  await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1000);
  await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="2"]', { state: "attached", timeout: 15000 });
  ok(`${name}: display shows above/beside Search`, await lcdShows());
  const sp = await p.$eval("#searchPanel", (e) => e.getBoundingClientRect().toJSON()), lcd = await p.$eval("#lcd", (e) => e.getBoundingClientRect().toJSON());
  ok(`${name}: Search doesn't overlap the display`, name === "portrait" ? sp.top >= lcd.bottom : sp.left >= lcd.right, JSON.stringify({ sp: [sp.left, sp.top], lcd: [lcd.right, lcd.bottom] }));
  if (name === "landscape") ok("landscape: history stays under the display", await historyShows());
  else ok("portrait: history is under Search", !(await historyShows()));
  await p.click("#filterToggle"); await p.waitForTimeout(200);
  ok(`${name}: FILTER open covers the display`, !(await lcdShows()));
  await p.click("#filterToggle"); await p.waitForTimeout(200);
  ok(`${name}: FILTER folded shows it again`, await lcdShows());
  await p.click("#columnsBtn"); await p.waitForTimeout(200);
  ok(`${name}: COLUMNS covers the display`, !(await lcdShows()));
  await p.goBack(); await p.waitForTimeout(300);
  ok(`${name}: back from COLUMNS, display shows`, await lcdShows() && !(await p.$eval("#searchPanel", (e) => e.hidden)));
  await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300);
  ok(`${name}: closed: keys back`, await p.evaluate(() => { const k = document.querySelector('[data-act="live"]').getBoundingClientRect(); return !!document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2)?.closest(".key"); }));
  ok(`${name}: no page errors`, !errs.length, errs.join("; "));
}
await b.close();
