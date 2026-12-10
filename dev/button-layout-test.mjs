import { chromium } from "playwright"; // npm install playwright
// Settings > BUTTON LAYOUT: hold-and-drag keys, hover 1 s to swap, drop to swap, SAVE keeps it
// (after a reload too), CANCEL and back put it back, DEFAULT slides back; moved keys still work.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
const p = await ctx.newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const order = () => p.$$eval(".keys > .key", ks => ks.map(k => k.dataset.act).join(","));
const center = async (act) => { const r = await p.locator(`[data-act="${act}"]`).boundingBox(); return [r.x + r.width/2, r.y + r.height/2]; };
const shot = async (n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => localStorage.removeItem("ts.keyOrder")); await p.reload(); await p.waitForTimeout(1000);
const DEF = await order();
const openEditor = async () => { await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#layoutBtn"); await p.waitForTimeout(300); };
await openEditor();
ok("editor on, Settings closed", await p.evaluate(() => document.body.classList.contains("layout-edit") && document.getElementById("menuPanel").hidden));
await shot("layout-editor");
// keys do nothing in the editor
const live0 = await p.$eval('[data-act="live"] .led', l => l.className);
await p.click('[data-act="live"]'); await p.waitForTimeout(300);
ok("a tap in the editor doesn't press the key", (await p.$eval('[data-act="live"] .led', l => l.className)) === live0);
// hold LIVE FEED, drag over SEARCH, rest 0.5 s: they swap while still holding
let [x, y] = await center("live"); const [sx, sy] = await center("search");
await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(550);
for (let i = 1; i <= 10; i++) { await p.mouse.move(x + (sx - x) * i / 10, y + (sy - y) * i / 10); await p.waitForTimeout(20); }
await p.waitForTimeout(150); await shot("layout-dragging");
ok("not swapped before 0.5 s", (await order()) === DEF);
await p.waitForTimeout(550);
const swapped = await order();
ok("hover 0.5 s swaps", swapped.split(",").indexOf("search") === 0 && swapped.split(",").indexOf("live") === DEF.split(",").indexOf("search"), swapped);
await p.mouse.up(); await p.waitForTimeout(400);
ok("drop keeps the swap", (await order()) === swapped);
// quick drag-and-drop over PAUSE swaps at once
[x, y] = await center("volDown"); const [px, py] = await center("pause");
await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(550);
for (let i = 1; i <= 8; i++) { await p.mouse.move(x + (px - x) * i / 8, y + (py - y) * i / 8); await p.waitForTimeout(20); }
await p.mouse.up(); await p.waitForTimeout(400);
const two = await order();
ok("drop on a key swaps", two.split(",").indexOf("volDown") === DEF.split(",").indexOf("pause"), two);
await p.click("#layoutSave"); await p.waitForTimeout(400);
ok("SAVE leaves the editor", !(await p.evaluate(() => document.body.classList.contains("layout-edit"))));
await p.reload(); await p.waitForTimeout(1000);
ok("saved layout after reopening", (await order()) === two);
await shot("layout-saved");
// moved keys still work: LIVE FEED tap, VOL − tap, SELECT TG hold
const v0 = await p.evaluate(() => JSON.parse(localStorage.getItem("ts.vol") ?? "null"));
await p.click('[data-act="live"]'); await p.waitForTimeout(300);
ok("moved LIVE FEED still works", (await p.$eval('[data-act="live"] .led', l => l.className)) !== "led off");
await p.click('[data-act="volDown"]'); await p.waitForTimeout(200);
const v1 = await p.evaluate(() => JSON.parse(localStorage.getItem("ts.vol") ?? "null"));
ok("moved VOL − still works", v1 !== v0, `${v0} -> ${v1}`);
await p.click('[data-act="live"]'); await p.waitForTimeout(200);
// CANCEL puts it back
await openEditor();
[x, y] = await center("skip"); const [hx, hy] = await center("holdTg");
await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(550); await p.mouse.move(hx, hy, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
await p.click("#layoutCancel"); await p.waitForTimeout(300);
ok("CANCEL undoes changes", (await order()) === two);
// back also cancels
await openEditor();
await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(550); await p.mouse.move(hx, hy, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
await p.goBack(); await p.waitForTimeout(400);
ok("back undoes changes and leaves the editor", (await order()) === two && !(await p.evaluate(() => document.body.classList.contains("layout-edit"))));
// DEFAULT then SAVE
await openEditor(); await p.click("#layoutDefault"); await p.waitForTimeout(150); await shot("layout-default-sliding"); await p.waitForTimeout(500);
ok("DEFAULT puts keys back", (await order()) === DEF);
await p.click("#layoutSave"); await p.reload(); await p.waitForTimeout(900);
ok("default saved", (await order()) === DEF && (await p.evaluate(() => localStorage.getItem("ts.keyOrder"))) === null);
// a tap that isn't a hold doesn't pick a key up
await openEditor(); [x, y] = await center("live");
await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(100); await p.mouse.move(sx, sy, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
ok("a quick drag doesn't move a key", (await order()) === DEF);
await p.click("#layoutCancel");
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
