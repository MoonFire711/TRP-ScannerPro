import { chromium } from "playwright";
// 1.1.0: Firefox on Android can drop the rotation lock while the app is full screen, and the app then
// turns with the phone. When the screen turns against ROTATE while full screen, the lock is made
// again (at most once a second); not when it turns the way ROTATE asks, not out of fullscreen.
// The browser's lock and the screen's turn are stubbed.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const UA = "Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0";
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: UA })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(() => {
  window.__locks = []; window.__type = "portrait-primary";
  const so = screen.orientation;
  so.lock = (m) => { window.__locks.push(m); return document.fullscreenElement ? Promise.resolve() : Promise.reject(new DOMException("needs fullscreen", "SecurityError")); };
  so.unlock = () => window.__locks.push("unlock");
  Object.defineProperty(so, "type", { get: () => window.__type, configurable: true });
  window.__turn = (t) => { window.__type = t; so.dispatchEvent(new Event("change")); };
});
await p.goto(process.env.URL ?? "http://localhost:8099/");
await p.evaluate(() => { localStorage.setItem("ts.fullscreen", "true"); localStorage.setItem("ts.orient2", '"landscape"'); });
await p.reload(); await p.waitForTimeout(700);
const locks = () => p.evaluate(() => window.__locks.splice(0));
await p.tap(".face"); await p.waitForTimeout(600);
let l = await locks();
ok("first tap: full screen and locked to landscape", l.at(-1) === "landscape" && (await p.evaluate(() => !!document.fullscreenElement)), JSON.stringify(l));
await p.evaluate(() => window.__turn("landscape-primary")); await p.waitForTimeout(200);
ok("turning to landscape (as asked): no new lock", !(await locks()).length);
await p.waitForTimeout(1100);
await p.evaluate(() => window.__turn("portrait-primary")); await p.waitForTimeout(200);
l = await locks();
ok("lock dropped, turned to portrait: locked to landscape again", JSON.stringify(l) === '["landscape"]', JSON.stringify(l));
await p.evaluate(() => { window.__turn("landscape-primary"); window.__turn("portrait-primary"); }); await p.waitForTimeout(200);
ok("again within a second: not asked again", !(await locks()).length);
await p.waitForTimeout(1100);
await p.evaluate(() => window.__turn("portrait-secondary")); await p.waitForTimeout(200);
ok("a second later: locked again", JSON.stringify(await locks()) === '["landscape"]');
await p.evaluate(() => window.__turn("landscape-secondary")); await p.waitForTimeout(1200);
await p.tap('[data-act="orient"]'); await p.waitForTimeout(600); // to PORTRAIT (no AUTO while full screen)
l = await locks();
ok("ROTATE to PORTRAIT: locked to portrait", l.at(-1) === "portrait", JSON.stringify(l));
await p.waitForTimeout(1100);
await p.evaluate(() => window.__turn("landscape-primary")); await p.waitForTimeout(200);
ok("PORTRAIT, turned to landscape: locked to portrait again", JSON.stringify(await locks()) === '["portrait"]');
await p.evaluate(() => document.exitFullscreen()); await p.waitForTimeout(1200);
await locks();
await p.evaluate(() => window.__turn("portrait-primary")); await p.waitForTimeout(100); await p.evaluate(() => window.__turn("landscape-primary")); await p.waitForTimeout(200);
ok("out of fullscreen (back gesture): no lock asked until the next tap", !(await locks()).length);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
