import { chromium } from "playwright";
// Every key shows the pressed motion while touched or held (taps, long presses), and comes back up
// as soon as it's let go or the finger slides off it; nothing stays down after quick taps.
// Also: the retro reboot (SEARCH held 3 s) turns PAUSE on only while LIVE FEED is on.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let fail = 0;
const check = (ok, msg) => (console.log(ok ? "ok  " : "FAIL", msg), ok || fail++);
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const cdp = await ctx.newCDPSession(p);
const sel = (act) => `.keys [data-act="${act}"]`;
const look = (act) => p.evaluate((s) => { const k = document.querySelector(s); return { pressed: k.classList.contains("pressed"), moved: getComputedStyle(k).transform !== "none" }; }, sel(act));
const center = async (act) => { const bx = await p.locator(sel(act)).boundingBox(); return { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }; };
const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
const tidy = () => p.evaluate(() => { for (const o of document.querySelectorAll(".overlay")) o.hidden = true; });
const anyDown = () => p.evaluate(() => [...document.querySelectorAll(".key.pressed")].map((k) => k.dataset.act));
const acts = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].map((k) => k.dataset.act));
console.log("keys:", acts.join(", "));
for (const act of acts) {
  await tidy();
  // tap
  let c = await center(act);
  await touch("touchStart", [c]); await p.waitForTimeout(40);
  const during = await look(act);
  await touch("touchEnd", []); await p.waitForTimeout(250);
  const after = await look(act);
  check(during.pressed && during.moved && !after.pressed && !after.moved, `${act} tap: down while touched, back up after ${JSON.stringify({ during, after })}`);
  await tidy();
  // hold (1 s: past every long-press point, short of the 3 s reboot)
  c = await center(act);
  await touch("touchStart", [c]); await p.waitForTimeout(1000);
  const held = await look(act);
  await touch("touchEnd", []); await p.waitForTimeout(250);
  const let_go = await look(act);
  check(held.pressed && held.moved && !let_go.pressed && !let_go.moved, `${act} hold: down the whole hold, back up when let go ${JSON.stringify({ held, let_go })}`);
  // PAUSE held locks the keys (1.0.0): hold it again to unlock before the next key.
  if (act === "pause") { await touch("touchStart", [c]); await p.waitForTimeout(1000); await touch("touchEnd", []); await p.waitForTimeout(250);
    // the tap above paused, and a hold no longer works like a second tap: tap again to unpause
    if (await p.evaluate(() => /PAUSED/.test(document.getElementById("flags").textContent))) { await touch("touchStart", [c]); await p.waitForTimeout(40); await touch("touchEnd", []); await p.waitForTimeout(250); } }
}
await tidy();
// HOLD TG and HOLD SYS tapped quickly, again and again: nothing stays down
for (let i = 0; i < 6; i++) for (const act of ["holdTg", "holdSys"]) { const c = await center(act); await touch("touchStart", [c]); await p.waitForTimeout(15 + i * 10); await touch("touchEnd", []); await p.waitForTimeout(60); }
await p.waitForTimeout(250);
check((await anyDown()).length === 0, `quick taps on HOLD TG / HOLD SYS: none left down ${JSON.stringify(await anyDown())}`);
// sliding off a key lets it up while the finger is still down
{
  const c = await center("pause"), far = await center("live");
  await touch("touchStart", [c]); await p.waitForTimeout(60);
  const a = await look("pause");
  await touch("touchMove", [{ x: far.x, y: far.y - 150 }]); await p.waitForTimeout(250);
  const off = await look("pause");
  await touch("touchEnd", []); await p.waitForTimeout(100);
  check(a.pressed && !off.pressed && !off.moved, `slide off PAUSE: up while the finger is elsewhere ${JSON.stringify({ a, off })}`);
}
// mouse: down, held, up; and leaving the key
{
  const c = await center("avoid");
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(800);
  const held = await look("avoid");
  await p.mouse.up(); await p.waitForTimeout(250);
  const up = await look("avoid");
  check(held.pressed && !up.pressed && !up.moved, `mouse hold AVOID: down, then up ${JSON.stringify({ held, up })}`);
  await tidy();
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(60);
  await p.mouse.move(c.x, c.y - 300); await p.waitForTimeout(250);
  const off = await look("avoid");
  await p.mouse.up(); await p.waitForTimeout(100);
  check(!off.pressed, "mouse leaves AVOID while pressed: up");
}
// the reboot: PAUSE only with LIVE FEED on
await tidy();
const flags = () => p.textContent("#flags");
const holdSearch = async () => { const c = await center("search"); await touch("touchStart", [c]); await p.waitForTimeout(3300); await touch("touchEnd", []); await p.waitForTimeout(300); };
const tapKey = async (act) => { await p.tap(sel(act)); await p.waitForTimeout(300); };
const isLive = () => p.evaluate(() => /LIVE/.test(document.getElementById("flags").textContent));
if (await isLive()) await tapKey("live");
await holdSearch();
check(await p.evaluate(() => document.getElementById("lcd").classList.contains("egg")), "SEARCH held 3 s: reboot screen");
check(!/PAUSED/.test(await flags()), `LIVE FEED off: PAUSE stays off "${await flags()}"`);
await tapKey("search");
check(!/PAUSED/.test(await flags()), `closed: PAUSE still off "${await flags()}"`);
await tapKey("live");
await holdSearch();
check(/PAUSED/.test(await flags()), `LIVE FEED on: PAUSE on "${await flags()}"`);
await tapKey("search");
check(!/PAUSED/.test(await flags()) && /LIVE/.test(await flags()), `closed: PAUSE off again, LIVE on "${await flags()}"`);
// already paused with LIVE FEED on: closing leaves the user's PAUSE on
await tapKey("pause");
await holdSearch(); await tapKey("search");
check(/PAUSED/.test(await flags()), `paused before: still paused after "${await flags()}"`);
check(errs.length === 0, `no page errors ${JSON.stringify(errs)}`);
console.log(fail ? `${fail} failed` : "all passed");
await b.close(); process.exit(fail ? 1 : 0);
