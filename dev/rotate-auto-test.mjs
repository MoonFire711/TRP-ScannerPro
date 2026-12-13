import { chromium } from "playwright";
// ROTATE with Settings > Fullscreen off, on a phone. The browser's rotation lock is stubbed.
// 1) A browser that locks without fullscreen (some installed apps): PORTRAIT/LANDSCAPE just lock,
//    AUTO locks to "any" (follows the phone; unlocking would go back to the manifest's portrait).
// 2) A browser that locks only in fullscreen: PORTRAIT/LANDSCAPE go fullscreen for the lock, AUTO
//    leaves that fullscreen, and the Fullscreen setting stays off throughout.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
async function run(needsFull) {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: UA })).newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript((needsFull) => {
    window.__locks = [];
    const so = screen.orientation;
    so.lock = (m) => { window.__locks.push(m); return needsFull && !document.fullscreenElement ? Promise.reject(new DOMException("needs fullscreen", "SecurityError")) : Promise.resolve(); };
    so.unlock = () => window.__locks.push("unlock");
  }, needsFull);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.evaluate(() => { localStorage.setItem("ts.fullscreen", "false"); localStorage.setItem("ts.orient2", '"portrait"'); });
  await p.reload(); await p.waitForTimeout(700);
  const T = needsFull ? "[needs fullscreen]" : "[locks without]";
  const st = () => p.evaluate(() => ({ full: !!document.fullscreenElement, locks: window.__locks.splice(0), setting: localStorage.getItem("ts.fullscreen") }));
  await p.tap(".face"); await p.waitForTimeout(400);
  let s = await st();
  ok(`${T} first tap: no fullscreen`, !s.full, JSON.stringify(s));
  await p.tap('[data-act="orient"]'); await p.waitForTimeout(600);
  s = await st();
  ok(`${T} ROTATE to LANDSCAPE: locked`, s.locks.at(-1) === "landscape" && /Locked to landscape/.test(await p.textContent("#toast")), JSON.stringify(s));
  ok(`${T} fullscreen only where needed`, s.full === needsFull, JSON.stringify(s));
  await p.tap('[data-act="orient"]'); await p.waitForTimeout(600);
  s = await st();
  ok(`${T} ROTATE to AUTO: follows the phone, out of fullscreen`, !s.full && (s.locks.includes("any")), JSON.stringify(s));
  await p.tap('[data-act="orient"]'); await p.waitForTimeout(600);
  s = await st();
  ok(`${T} ROTATE to PORTRAIT: locked`, s.locks.at(-1) === "portrait" && s.full === needsFull, JSON.stringify(s));
  if (needsFull) {
    await p.evaluate(() => document.exitFullscreen()); await p.waitForTimeout(400); // the back gesture
    await p.tap('[data-act="pause"]'); await p.waitForTimeout(400);
    ok(`${T} after leaving fullscreen, other taps don't go fullscreen`, !(await st()).full);
  }
  ok(`${T} Fullscreen setting still off`, (await st()).setting === "false");
  ok(`${T} no page errors`, !errs.length, errs.join("; "));
}
await run(false);
await run(true);
await b.close();
