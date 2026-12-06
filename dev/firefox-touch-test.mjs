import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch:true, isMobile:true })).newPage();
const errs=[]; p.on("pageerror", e => errs.push(e.message));
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.tap('[data-act="live"]');
await p.waitForFunction(() => document.getElementById("lcd").classList.contains("lit"), null, { timeout: 15000 });
await p.tap('[data-act="avoid"]'); await p.waitForTimeout(300);
console.log("after avoid:", await p.textContent("#flags"));
// Firefox-style: pointerdown, pointercancel at 450ms, contextmenu, no pointerup
const r = await p.evaluate(async () => {
  const k = document.querySelector('[data-act="avoid"]');
  const o = { bubbles:true, cancelable:true, pointerId:9, pointerType:"touch", isPrimary:true };
  k.dispatchEvent(new PointerEvent("pointerdown", o));
  await new Promise(r=>setTimeout(r,450));
  k.dispatchEvent(new PointerEvent("pointercancel", o));
  const cm = new MouseEvent("contextmenu", { bubbles:true, cancelable:true });
  k.dispatchEvent(cm);
  return cm.defaultPrevented;
});
await p.waitForTimeout(300);
console.log("contextmenu prevented:", r, "flags:", await p.textContent("#flags"), "toast:", await p.textContent("#toast"));
// double-tap a search row via touch
await p.tap('[data-act="search"]'); await p.waitForTimeout(500);
await p.waitForSelector('#results tr[data-i="3"]',{state:'attached',timeout:15000}); await p.waitForTimeout(800);
const row = p.locator('#results tr[data-i="3"] td').nth(2);
await row.tap(); await p.waitForTimeout(150); await row.tap(); await p.waitForTimeout(1500);
console.log("after dbl-tap: flags", await p.textContent("#flags"), "now rows:", await p.locator('#results tr.now').count());
console.log("touch-action body:", await p.evaluate(()=>getComputedStyle(document.body).touchAction));
console.log(errs); await b.close();
