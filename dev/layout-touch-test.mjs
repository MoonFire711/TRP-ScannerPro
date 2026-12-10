import { chromium } from "playwright";
// Touch drag, Firefox style: the pointer is cancelled at ~0.5 s (with contextmenu), the touch carries on.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => localStorage.removeItem("ts.keyOrder")); await p.reload(); await p.waitForTimeout(800);
await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#layoutBtn"); await p.waitForTimeout(300);
const order = () => p.$$eval(".keys > .key", ks => ks.map(k => k.dataset.act).join(","));
const before = await order();
const res = await p.evaluate(async () => {
  const k = document.querySelector('[data-act="live"]'), t = document.querySelector('[data-act="search"]');
  const a = k.getBoundingClientRect(), z = t.getBoundingClientRect();
  const touch = (x, y) => new Touch({ identifier: 1, target: k, clientX: x, clientY: y });
  const send = (type, x, y) => k.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [touch(x, y)], changedTouches: [touch(x, y)] }));
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  let x = a.x + a.width/2, y = a.y + a.height/2;
  send("touchstart", x, y);
  k.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: x, clientY: y }));
  await wait(500);
  k.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerType: "touch" }));
  k.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  const tx = z.x + z.width/2, ty = z.y + z.height/2;
  for (let i = 1; i <= 10; i++) { send("touchmove", x + (tx - x) * i / 10, y + (ty - y) * i / 10); await wait(20); }
  await wait(800);
  send("touchend", tx, ty);
  await wait(400);
  return { live: document.querySelector('[data-act="live"] .led').className };
});
const after = await order();
console.log(after.startsWith("search") && after.split(",")[10] === "live" ? "PASS" : "FAIL", "touch drag with Firefox-style cancel swaps", after, "| LIVE FEED not pressed:", res.live === "led off");
console.log(errs.length ? "FAIL errors " + errs : "PASS no page errors");
await b.close();
