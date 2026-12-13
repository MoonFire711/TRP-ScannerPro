import { chromium } from "playwright";
// iPhone, as far as Chrome can stand in for Safari: an iPhone user agent, no page fullscreen, and
// a rotation lock that always refuses. The app opens with no errors; Fullscreen isn't offered;
// ROTATE explains instead of failing; typing boxes are 16px (no zoom) and selectable; the volume
// keys and MUTE work (Web Audio gain, which iOS honors); the install tags are there.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(() => {
  for (const k of ["fullscreenEnabled", "webkitFullscreenEnabled"]) Object.defineProperty(Document.prototype, k, { get: () => false, configurable: true });
  Element.prototype.requestFullscreen = undefined;
  Element.prototype.webkitRequestFullscreen = undefined;
  if (screen.orientation) screen.orientation.lock = () => Promise.reject(new DOMException("no", "NotSupportedError"));
  window.__vibrate = !!navigator.vibrate; delete Navigator.prototype.vibrate;
});
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(900);
ok("body marked ios", await p.evaluate(() => document.body.classList.contains("ios")));
await p.tap(".face"); await p.waitForTimeout(400);
ok("first tap: no fullscreen attempt errors, not fullscreen", !(await p.evaluate(() => !!document.fullscreenElement)));
const before = await p.textContent('[data-act="orient"]');
await p.tap('[data-act="orient"]'); await p.waitForTimeout(400);
ok("ROTATE explains Rotation Lock", /Control Center/.test(await p.textContent("#toast")), await p.textContent("#toast"));
ok("ROTATE label unchanged", (await p.textContent('[data-act="orient"]')) === before);
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("Fullscreen option and button hidden", (await p.evaluate(() => document.getElementById("fullscreenOptRow").hidden && document.getElementById("fullscreenBtn").hidden)));
const box = await p.evaluate(() => { const s = getComputedStyle(document.getElementById("blotterUrl")); return { fs: s.fontSize, sel: s.webkitUserSelect || s.userSelect }; });
ok("typing box 16px and selectable", box.fs === "16px" && box.sel !== "none", JSON.stringify(box));
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(300);
ok("VOL − works (no vibrate on iPhone)", /^VOL/.test(await p.textContent("#vol")));
await p.evaluate(() => localStorage.setItem("ts.vol", "0")); await p.reload(); await p.waitForTimeout(800);
ok("MUTE shows", (await p.textContent("#vol")) === "MUTE");
const metas = await p.evaluate(() => ({ capable: !!document.querySelector('meta[name="apple-mobile-web-app-capable"]'), bar: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content, icon: !!document.querySelector('link[rel="apple-touch-icon"]'), title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content }));
ok("iPhone install tags", metas.capable && metas.bar === "black" && metas.icon && metas.title === "TRP ScannerPro", JSON.stringify(metas));
await p.tap(".face"); await p.waitForTimeout(300);
const bx = await p.locator('[data-act="avoid"]').boundingBox();
await p.mouse.move(bx.x + 20, bx.y + 20); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(300);
ok("a long press still works (no vibrate)", /avoid/i.test(await p.textContent("#toast")), await p.textContent("#toast"));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
