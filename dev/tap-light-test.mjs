import { chromium } from "playwright";
// 1.1.0: a double tap on the display while no call plays lights it for 5 s. A single tap or a hold
// doesn't. Not with Settings > Screen backlight off. Keys Locked doesn't stop it. A call starting
// meanwhile takes over (lit while it plays, then the usual 3 s afterglow).
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
const lit = () => p.evaluate(() => document.getElementById("lcd").classList.contains("lit"));
const tapAt = (x = 200, y = 60) => p.evaluate(([x, y]) => { const r = document.getElementById("lcd").getBoundingClientRect(); return [r.left + x, r.top + y]; }, [x, y]).then(([cx, cy]) => p.touchscreen.tap(cx, cy));
const dbl = async () => { await tapAt(); await p.waitForTimeout(120); await tapAt(); };
const load = async (prefs = {}) => {
  await p.goto(url); await p.evaluate((pr) => { localStorage.clear(); for (const [k, v] of Object.entries(pr)) localStorage.setItem(`ts.${k}`, JSON.stringify(v)); }, prefs);
  await p.reload(); await p.waitForTimeout(1500);
};
await load();
ok("not lit at rest", !(await lit()));
await tapAt(); await p.waitForTimeout(700);
ok("single tap: stays dark", !(await lit()));
await tapAt(); await p.waitForTimeout(450); await tapAt(); await p.waitForTimeout(300);
ok("two slow taps: stays dark", !(await lit()));
await p.waitForTimeout(600);
await dbl(); await p.waitForTimeout(200);
const t0 = Date.now();
ok("double tap: lit", await lit());
await p.waitForTimeout(4300);
ok("still lit at ~4.5 s", await lit());
await p.waitForTimeout(1000);
ok("dark again after 5 s", !(await lit()), `${Date.now() - t0} ms`);
// a hold isn't a tap
const [hx, hy] = await p.evaluate(() => { const r = document.getElementById("lcd").getBoundingClientRect(); return [r.left + 200, r.top + 60]; });
const cdp = await p.context().newCDPSession(p);
const touch = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: hx, y: hy }] });
await touch("touchStart"); await p.waitForTimeout(800); await touch("touchEnd"); await p.waitForTimeout(150);
await tapAt(); await p.waitForTimeout(300);
ok("hold then a tap: not a double tap", !(await lit()));
await p.waitForTimeout(2500);
// Keys Locked
await load({ keysLocked: true });
await dbl(); await p.waitForTimeout(200);
ok("Keys Locked: double tap still lights the display", await lit());
// Screen backlight off
await load({ backlightOff: true });
await dbl(); await p.waitForTimeout(200);
ok("Screen backlight off: double tap does nothing", !(await lit()));
// triple tap cracks the glass (lit too); two taps put it back and don't count as a light
await load();
await tapAt(); await p.waitForTimeout(100); await tapAt(); await p.waitForTimeout(100); await tapAt(); await p.waitForTimeout(200);
ok("triple tap: cracked glass", await p.evaluate(() => !!document.querySelector("#lcd svg")));
await p.waitForTimeout(5500);
await dbl(); await p.waitForTimeout(200);
ok("double tap on cracked glass: repaired, stays dark", !(await p.evaluate(() => !!document.querySelector("#lcd svg"))) && !(await lit()));
// a call starting during the 5 s takes over
await p.waitForTimeout(800);
await p.tap(".face"); await dbl(); await p.waitForTimeout(100);
ok("lit before the call", await lit());
await p.tap('[data-act="live"]');
await p.waitForFunction(() => document.getElementById("talk").textContent !== "0:00", null, { timeout: 20000 });
await p.tap('[data-act="live"]'); // live off: nothing new is queued
const st = Date.now(); let wasPlay = Date.now();
let lastTalk = "";
while (Date.now() - st < 60000) {
  const s = await p.evaluate(() => ({ lit: document.getElementById("lcd").classList.contains("lit"), talk: document.getElementById("talk").textContent }));
  if (s.talk !== lastTalk) { lastTalk = s.talk; wasPlay = Date.now(); }
  if (!s.lit) break;
  await p.waitForTimeout(100);
}
const after = Date.now() - wasPlay;
ok("after the call: dark again on the 3 s afterglow", !(await lit()) && after > 2000 && after < 4600, `${after} ms after the talk time stopped`);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
