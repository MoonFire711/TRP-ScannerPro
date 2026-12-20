import { chromium } from "playwright";
// Settings > Disable Volume Buttons (under Key Beeps off): VOL − / VOL + grayed out in every key style,
// taps and holds don't change the volume, the keys don't press down; the Settings slider still
// works (bar and MUTE on the display too); kept after reload; BUTTON LAYOUT can still move them.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => localStorage.setItem("ts.vol", "8")); await p.reload(); await p.waitForTimeout(800);
const vol = () => p.evaluate(() => JSON.parse(localStorage.getItem("ts.vol")));
const look = (act) => p.evaluate((a) => { const s = getComputedStyle(document.querySelector(`[data-act="${a}"]`)); return { f: s.filter, o: s.opacity }; }, act);
const hold = async (act, ms = 1200) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
await p.click("#menuBtn"); await p.waitForTimeout(300);
const order = await p.evaluate(() => [...document.querySelectorAll(".menu > label")].map((l) => l.textContent.trim()));
ok("checkbox right below Key Beeps off", order[order.indexOf("Key Beeps off") + 1] === "Disable Volume Buttons", order.join(" | "));
ok("off by default", !(await p.isChecked("#volKeysOffOpt")));
ok("keys normal when off", (await look("volUp")).o === "1");
await p.check("#volKeysOffOpt"); await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
for (const style of ["orange", "green", "unlit"]) {
  await p.evaluate((v) => { for (const c of [...document.body.classList]) if (c.startsWith("keys-")) document.body.classList.remove(c); document.body.classList.add(`keys-${v}`); }, style);
  const l = await look("volDown"), u = await look("volUp"), other = await look("pause");
  ok(`grayed out: ${style}`, /grayscale/.test(l.f) && /grayscale/.test(u.f) && Number(l.o) < 1 && other.o === "1", JSON.stringify(l));
}
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(300);
ok("tap VOL + does nothing", (await vol()) === 8 && (await p.textContent("#vol")) === "Vol 8", await p.textContent("#toast"));
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(300);
ok("tap VOL − does nothing", (await vol()) === 8);
await hold("volDown");
ok("hold VOL − does nothing", (await vol()) === 8);
const bx = await p.locator('[data-act="volUp"]').boundingBox();
await p.mouse.move(bx.x + 20, bx.y + 20); await p.mouse.down(); await p.waitForTimeout(150);
ok("no press-down look", !(await p.evaluate(() => document.querySelector('[data-act="volUp"]').classList.contains("pressed"))));
await p.mouse.up(); await p.waitForTimeout(300);
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.fill("#volSlider", "0"); await p.waitForTimeout(300);
ok("slider still sets the volume, bar on the display", (await vol()) === 0 && /^VOL/.test(await p.textContent("#vol")));
await p.waitForTimeout(2000);
ok("then MUTE", (await p.textContent("#vol")) === "MUTE");
await p.fill("#volSlider", "6"); await p.waitForTimeout(200);
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
await p.reload(); await p.waitForTimeout(800);
ok("kept after reload", (await p.evaluate(() => document.body.classList.contains("vol-keys-off"))) && /grayscale/.test((await look("volUp")).f));
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("checkbox shows checked", await p.isChecked("#volKeysOffOpt"));
await p.uncheck("#volKeysOffOpt"); await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(300);
ok("unchecked: VOL + works again, keys normal", (await vol()) === 7 && (await look("volUp")).o === "1");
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
await holdBoth("volDown", 200);
ok("brief two-key press leaves volume buttons enabled", !(await p.isChecked("#volKeysOffOpt")) && await vol() === 7);
await holdBoth("volUp", 1400);
ok("both held disable once without changing volume", await p.isChecked("#volKeysOffOpt") && await vol() === 7 && (await look("volDown")).o !== "1");
await p.reload();
await p.waitForTimeout(800);
ok("shortcut persists after reload", (await look("volUp")).o !== "1");
await holdBoth("volDown", 850);
ok("disabled buttons can re-enable themselves", !(await p.isChecked("#volKeysOffOpt")) && await vol() === 7 && (await look("volUp")).o === "1");
await p.tap('[data-act="volDown"]');
ok("first tap after enabling works", await vol() === 6);
await hold("volUp", 700);
ok("single key still repeats", await vol() > 7);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
