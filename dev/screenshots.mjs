import { chromium } from "playwright";
// Retakes the store screenshots in trp-scannerpro/screenshots/ (412x915 at 2x, like a phone) against
// the mock recorder started with EVERY=1000, so a queue builds up. Pass the folder to write to:
//   EVERY=1000 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/client.js
//   node dev/screenshots.mjs ./trp-scannerpro/screenshots
// main.png, glowing-keys.png, night-mode.png, search.png, select.png (a scan list loaded and
// alert tones set) and unit-name.png (the display held: naming the radio talking).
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
// main.png in the default key style (Backlight off); glowing-keys.png and Night mode in glowing orange.
await style("unlit"); await night(false);
await shot("main.png");
await style("orange"); await shot("glowing-keys.png");
await night(true); await shot("night-mode.png"); await night(false);
await style("unlit");
// Search below the display, with two filters set (folded) and a result playing.
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="4"]', { state: "attached", timeout: 15000 });
await p.click("#filterToggle"); await p.waitForTimeout(200);
await p.selectOption('select[name="system"]', { label: "metro" }).catch(() => p.selectOption('select[name="system"]', { index: 1 }));
await p.fill('input[name="minLen"]', "2"); await p.waitForTimeout(600);
await p.click("#filterToggle"); await p.waitForTimeout(800);
await p.tap('#results tr[data-i="3"] button.play-btn'); await p.waitForTimeout(400);
await shot("search.png");
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(400);
// Select Talkgroups with a scan list loaded and two talkgroups with alert tones.
await p.evaluate(() => {
  localStorage.setItem("ts.alertTgs", JSON.stringify({ "metro:2001": "chirp", "county:501": "double" }));
  localStorage.setItem("ts.scanLists", JSON.stringify([{ name: "Fire & EMS", on: ["metro:2001", "metro:2002", "county:501"] }]));
  localStorage.setItem("ts.scanListName", JSON.stringify("Fire & EMS"));
  localStorage.setItem("ts.only", JSON.stringify(["metro:2001", "metro:2002", "county:501"]));
});
await p.reload(); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300);
await p.tap('[data-act="select"]'); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('.tg-btn[data-tg="metro:2001"]')?.closest(".sys-block")?.scrollIntoView({ block: "start" }));
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/select.png` }); console.log("wrote select.png");
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(400);
// The display held while a call plays: the unit name box, filled in.
await p.tap('[data-act="live"]');
for (let i = 0; i < 80 && (await p.textContent("#uid")) !== "1234567"; i++) await p.waitForTimeout(250);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(400);
const bx = await p.locator("#lcd").boundingBox();
await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(400);
await p.fill("#unitNameBox", "Engine 7"); await p.click('#sheet [data-tone="chirp"]'); await p.evaluate(() => document.activeElement?.blur());
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/unit-name.png` }); console.log("wrote unit-name.png");
await b.close();
