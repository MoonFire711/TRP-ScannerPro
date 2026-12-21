import { chromium } from "playwright";
// Old saved preferences and two-finger presses must not disable either key.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => { localStorage.setItem("ts.vol", "8"); localStorage.setItem("ts.volKeysOff", "true"); }); await p.reload(); await p.waitForTimeout(800);
const vol = () => p.evaluate(() => JSON.parse(localStorage.getItem("ts.vol")));
ok("setting removed", !await p.locator("#volKeysOffOpt").count());
await p.tap('[data-act="volDown"]');
ok("old setting ignored", await vol() === 7);
const cdp = await p.context().newCDPSession(p);
async function holdBoth(first, ms) {
  const points = [];
  for (const act of [first, first === "volUp" ? "volDown" : "volUp"]) {
    const box = await p.locator('[data-act="' + act + '"]').boundingBox();
    points.push({id:points.length, x:box.x + box.width/2, y:box.y + box.height/2});
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:points});
    if (points.length === 1) await p.waitForTimeout(100);
  }
  await p.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
  await p.waitForTimeout(200);
}
for (const act of ["volDown", "volUp"]) {
  await holdBoth(act, 900);
  const before = await vol();
  ok("two-finger hold leaves volume unchanged", before === 7);
  await p.tap('[data-act="volDown"]');
  ok("volume down still works", await vol() === before - 1);
  await p.tap('[data-act="volUp"]');
  ok("volume up still works", await vol() === before);
}
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
