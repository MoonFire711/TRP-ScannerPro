import { chromium } from "playwright";
// The installed app opens full screen by itself (manifest "display": "fullscreen"), so the page never
// asks for fullscreen there and Android shows no "swipe to exit" hint. Stood in for here by making
// matchMedia("(display-mode: fullscreen)") match. Checks: no fullscreen request on the first tap,
// on ROTATE, or on turning Settings > Fullscreen on; the rotation lock is still asked for; the note
// under the Fullscreen setting shows only there. In a plain tab, the first tap still goes fullscreen.
// ROTATE has no AUTO in the installed app or with Settings > Fullscreen on (a saved AUTO becomes PORTRAIT).
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const URL = process.env.URL ?? "http://localhost:8099/";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
let bad = 0; const is = (what, got, want) => { const ok = got === want; if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", what, "->", got); };
const spy = (appMode) => {
  window.__fsCalls = 0; window.__locks = [];
  const rf = Element.prototype.requestFullscreen;
  Element.prototype.requestFullscreen = function (...a) { window.__fsCalls++; return rf.apply(this, a); };
  if (screen.orientation) screen.orientation.lock = async (m) => { window.__locks.push(m); };
  if (appMode) {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/display-mode:\s*fullscreen/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q));
  }
};
const page = async (appMode) => {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: UA });
  await ctx.addInitScript(spy, appMode);
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(800);
  return p;
};
const st = (p) => p.evaluate(() => ({ fs: window.__fsCalls, locks: window.__locks.join(","), full: !!document.fullscreenElement }));

// Installed app (full screen by itself).
let p = await page(true);
is("app: manifest prefers portrait", await p.evaluate(async () => (await (await fetch("manifest.webmanifest")).json()).orientation), "portrait");
is("app: portrait lock before any tap", (await st(p)).locks, "portrait");
await p.evaluate(() => localStorage.setItem("ts.orient2", JSON.stringify("landscape")));
await p.reload();
await p.waitForFunction(() => window.__locks.length > 0, null, {timeout:5000});
is("app: fresh launch ignores previous landscape", (await st(p)).locks, "portrait");
is("app: portrait label before first tap", await p.textContent("#orientLabel"), "PORTRAIT");
await p.tap('[data-act="live"]'); await p.waitForTimeout(400);
let s = await st(p);
is("app: first tap asks for no fullscreen", s.fs, 0);
is("app: first tap keeps launch lock", s.locks, "portrait");
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
s = await st(p);
is("app: ROTATE asks for no fullscreen", s.fs, 0);
is("app: ROTATE locks to landscape", s.locks.split(",").pop(), "landscape");
await p.evaluate(() => {
  window.__locks = [];
  document.dispatchEvent(new Event("visibilitychange"));
});
is("app: resume keeps manual rotation", (await st(p)).locks, "landscape");
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
is("app: no AUTO, ROTATE goes back to portrait", (await st(p)).locks.split(",").pop() + " " + (await p.textContent("#orientLabel")), "portrait PORTRAIT");
await p.tap("#menuBtn"); await p.waitForTimeout(300);
await p.tap("#displayOptionsBtn");
is("app: note under Fullscreen shown", await p.isVisible("#fullscreenNote"), true);
await p.tap("#fullscreenOptRow"); await p.waitForTimeout(300); // off
await p.tap("#fullscreenOptRow"); await p.waitForTimeout(400); // on again
is("app: turning Fullscreen on asks for no fullscreen", (await st(p)).fs, 0);
// Simulate Android showing the bars around Back, then a lasting resize and rotation.
const height = () => p.locator("#app").evaluate(el => el.offsetHeight);
const resize = async (width, height) => {
  await p.setViewportSize({width,height});
  await p.waitForTimeout(100);
};
await p.evaluate(() => {
  // Playwright normally resizes screen and viewport together. Only the
  // viewport changes when Android displays its bars.
  Object.defineProperty(screen, "height", {configurable:true, value:915});
  window.heights = [];
  window.scannerObserver = new ResizeObserver(([entry]) => heights.push(entry.target.offsetHeight));
  scannerObserver.observe(document.querySelector("#app"));
});
await p.tap('[data-close="displayPanel"]'); await p.waitForSelector("#menuPanel");
await p.goBack();
await p.waitForSelector("#menuPanel", {state:"hidden"});
await p.tap('[data-act="search"]');
await p.tap("#filterToggle");
await p.tap("#locationPick summary");
await resize(412, 839);
await p.goBack();
await p.waitForSelector("#locationPick[open]",{state:"detached"});
is("app: Back leaves Search open", await p.isVisible("#searchForm"), true);
await p.goBack();
await p.waitForSelector("#searchPanel",{state:"hidden"});
const keysVisible = () => p.evaluate(() => {
  const keys = [...document.querySelectorAll("#app .keys .key")].filter(k => k.offsetHeight);
  return keys.length >= 12 && keys.every(k => k.getBoundingClientRect().bottom <= visualViewport.height);
});
is("app: keys clear Android bars after second Back", await keysVisible(), true);
is("app: Back keeps scanner height during the system bar flash", await height(), 915);
await p.waitForTimeout(4300);
is("app: no delayed shrink while bars remain", await height(), 915);
await resize(412, 880);
await resize(412, 915);
await p.waitForTimeout(550);
is("app: no intermediate resize as bars disappear", await p.evaluate(() => {
  scannerObserver.disconnect();
  return [...new Set(heights)].join(",");
}), "915");
is("app: transient height was discarded", await height(), 915);
const keypadBottom = () => p.locator("#app .keys").evaluate(el => el.getBoundingClientRect().bottom);
const originalBottom = await keypadBottom();
for (const [key, panel] of [["#menuBtn", "#menuPanel"], ['[data-act="select"]', "#selectPanel"]]) {
  await p.tap(key);
  await p.waitForSelector(panel);
  await resize(412, 839);
  await p.goBack();
  await p.waitForSelector(panel, {state:"hidden"});
  is("app: keys clear Android bars after leaving " + panel, await keysVisible(), true);
  await resize(412, 915);
  is("app: keys return to original position after leaving " + panel, await keypadBottom(), originalBottom);
}
await resize(412, 600);
is("app: smaller split window refits immediately", await height(), 600);
await resize(412, 915);
await p.evaluate(() => { delete screen.height; });
await resize(412, 839);
is("app: lasting resize accepted", await height(), 839);
await resize(412, 790);
await resize(915, 412);
is("app: rotation takes effect immediately", await height(), 412);
await p.evaluate(() => { Object.defineProperty(screen, "height", {configurable:true,value:412}); });
await resize(915,336);
is("app: landscape keys clear Android bars", await keysVisible(), true);
is("app: Back requested no browser fullscreen", (await st(p)).fs, 0);
is("app: no page errors", p.errs.join("; "), "");
await p.context().close();

// Plain browser tab: as before.
p = await page(false);
await p.tap('[data-act="live"]'); await p.waitForTimeout(400);
s = await st(p);
is("tab: first tap goes fullscreen", s.fs === 1 && s.full, true);
await p.tap("#menuBtn"); await p.waitForTimeout(300);
await p.tap("#displayOptionsBtn");
is("tab: no note under Fullscreen", await p.isVisible("#fullscreenNote"), false);
is("tab: no page errors", p.errs.join("; "), "");
await p.context().close();

// A browser tab with Fullscreen on and AUTO saved from before: it becomes PORTRAIT, and ROTATE
// skips AUTO. With Fullscreen off, AUTO is back.
const ctx3 = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: UA });
await ctx3.addInitScript(spy, false);
p = await ctx3.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
await p.goto(URL); await p.evaluate(() => localStorage.setItem("ts.orient2", '"auto"')); await p.reload(); await p.waitForTimeout(800);
is("tab, Fullscreen on: saved AUTO shows PORTRAIT", await p.textContent("#orientLabel"), "PORTRAIT");
is("tab, Fullscreen on: saved as portrait", await p.evaluate(() => localStorage.getItem("ts.orient2")), '"portrait"');
await p.tap('[data-act="live"]'); await p.waitForTimeout(400);
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
is("tab, Fullscreen on: LANDSCAPE then PORTRAIT, no AUTO", await p.textContent("#orientLabel"), "PORTRAIT");
await p.tap("#menuBtn"); await p.waitForTimeout(300);
await p.tap("#displayOptionsBtn");
await p.tap("#fullscreenOptRow"); await p.waitForTimeout(400); // off
await p.tap('[data-close="displayPanel"]'); await p.waitForSelector("#menuPanel");
await p.tap('[data-close="menuPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
is("tab, Fullscreen off: AUTO is back", await p.textContent("#orientLabel"), "AUTO");
await p.tap("#menuBtn"); await p.waitForTimeout(300);
await p.tap("#displayOptionsBtn");
await p.tap("#fullscreenOptRow"); await p.waitForTimeout(400); // on again
await p.tap('[data-close="displayPanel"]'); await p.waitForSelector("#menuPanel");
await p.tap('[data-close="menuPanel"]'); await p.waitForTimeout(300);
is("tab, Fullscreen turned on with AUTO: back to PORTRAIT", await p.textContent("#orientLabel"), "PORTRAIT");
is("tab 2: no page errors", p.errs.join("; "), "");
await b.close();
console.log(bad ? `${bad} FAILED` : "ALL PASS");
process.exitCode = bad ? 1 : 0;
