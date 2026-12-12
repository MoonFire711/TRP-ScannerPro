import { chromium } from "playwright";
// Retakes the store screenshots in trp-scannerpro/screenshots/ (412x915 at 2x, like a phone) against
// the mock recorder started with EVERY=1000, so a queue builds up. Pass the folder to write to:
//   EVERY=1000 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/client.js
//   node dev/screenshots.mjs ./trp-scannerpro/screenshots
// main.png, night-mode.png, backlight-off-keys.png and search.png. select.png isn't retaken here.
const out = process.argv[2] ?? "./trp-scannerpro/screenshots";
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300); // the first tap turns on sound
await p.tap('[data-act="live"]');
await p.waitForTimeout(Number(process.env.WAIT ?? 30000)); // let the queue fill
// Shoot when the playing call shows 0:01 of 0:03.
const atOne = async () => {
  for (let i = 0; i < 200; i++) {
    if (/0:01\s*\/\s*0:03/.test(await p.evaluate(() => document.querySelector(".face")?.textContent ?? ""))) return;
    await p.waitForTimeout(50);
  }
};
const shot = async (name) => { await p.waitForTimeout(3500); /* let color changes finish */ await atOne(); await p.screenshot({ path: `${out}/${name}` }); console.log("wrote", name); };
const style = async (v) => { await p.evaluate((v) => { localStorage.setItem("ts.keyStyle", JSON.stringify(v)); for (const c of [...document.body.classList]) if (c.startsWith("keys-")) document.body.classList.remove(c); document.body.classList.add(`keys-${v}`); }, v); };
const night = async (on) => { await p.evaluate((on) => { localStorage.setItem("ts.night", JSON.stringify(on)); document.body.classList.toggle("night", on); }, on); };
await style("orange"); await night(false);
await shot("main.png");
await night(true); await shot("night-mode.png"); await night(false);
await style("unlit"); await shot("backlight-off-keys.png"); await style("orange");
// Search below the display, with two filters set (folded) and a result playing.
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="4"]', { state: "attached", timeout: 15000 });
await p.click("#filterToggle"); await p.waitForTimeout(200);
await p.selectOption('select[name="system"]', { label: "metro" }).catch(() => p.selectOption('select[name="system"]', { index: 1 }));
await p.fill('input[name="minLen"]', "2"); await p.waitForTimeout(600);
await p.click("#filterToggle"); await p.waitForTimeout(800);
await p.tap('#results tr[data-i="3"] button.play-btn'); await p.waitForTimeout(400);
await shot("search.png");
await b.close();
