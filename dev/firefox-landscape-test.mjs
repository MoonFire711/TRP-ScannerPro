import { chromium } from "playwright";
// Firefox on Android, full screen, turned to landscape: its resize and orientation events come before
// the window has its new size (and none after), so the keys sat over the display and the history.
// Here every resize-type event is swallowed, the way they'd be useless in Firefox, and the window is
// turned: the app must still change to the landscape layout with nothing overlapping, and back.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const errs = [];
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
const check = (p) => p.evaluate(() => {
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  const keys = [...document.querySelectorAll(".keys .key")].map((k) => k.getBoundingClientRect());
  const lcd = r("#lcd"), hist = r(".history-wrap");
  const hit = (a, c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1;
  return { landscape: document.body.classList.contains("landscape"), overLcd: keys.some((k) => hit(k, lcd)), overHist: keys.some((k) => hit(k, hist)), offScreen: keys.some((k) => k.bottom > document.documentElement.clientHeight + 1 || k.right > document.documentElement.clientWidth + 1), appH: getComputedStyle(document.documentElement).getPropertyValue("--app-h") };
});
for (const mode of ["chrome", "noevents", "stale"]) {
  const swallow = mode !== "chrome";
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  if (swallow) await p.addInitScript(() => {
    const stop = (e) => e.stopImmediatePropagation();
    for (const t of ["resize", "orientationchange"]) addEventListener(t, stop, true);
    window.visualViewport?.addEventListener("resize", stop, true);
    const so = screen.orientation; if (so) so.addEventListener = () => {};
  });
  // and innerWidth / innerHeight stuck at the portrait size while the visual viewport moves on
  if (mode === "stale") await p.addInitScript(() => {
    for (const [k, v] of [["innerWidth", 412], ["innerHeight", 915]]) Object.defineProperty(window, k, { get: () => v, configurable: true });
  });
  const tag = { chrome: "normal events (Chrome)", noevents: "no resize events (Firefox)", stale: "stale window size (Firefox)" }[mode];
  await p.goto(url); await p.waitForTimeout(1200);
  let s = await check(p);
  ok(`${tag}: portrait at start`, !s.landscape && !s.overLcd && !s.overHist && !s.offScreen, JSON.stringify(s));
  await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(2200);
  s = await check(p);
  ok(`${tag}: turned to landscape, keys beside the display`, s.landscape && !s.overLcd && !s.overHist && !s.offScreen, JSON.stringify(s));
  await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(2200);
  s = await check(p);
  ok(`${tag}: back to portrait`, !s.landscape && !s.overLcd && !s.overHist && !s.offScreen, JSON.stringify(s));
  await p.close();
}
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
