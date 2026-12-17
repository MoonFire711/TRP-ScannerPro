import { chromium } from "playwright";
// Retakes the store screenshots in trp-scannerpro/screenshots/ (412x915 at 2x, like a phone) against
// the mock recorder started with EVERY=1000, so a queue builds up, and PATCHES=1, so there are
// patched calls to find (1.2.0). Pass the folder to write to:
//   EVERY=1000 PATCHES=1 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/client.js
//   node dev/screenshots.mjs ./trp-scannerpro/screenshots
// main.png, glowing-keys.png, night-mode.png (since 1.2.2 with flags on two talkgroups and a radio),
// select.png (a scan list loaded, alert tones and flags set and a talkgroup renamed),
// unit-name.png (the display held: naming the radio talking, with a tone and a flag) and desktop.png (1440x900 with a
// mouse: the desktop layout with Search on the right; it replaced search.png in 1.1.0; since 1.2.0
// Search has Metro PD Dispatch ticked and plays one of its patched calls).
const out = process.argv[2] ?? "./trp-scannerpro/screenshots";
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(600);
// 1.2.2: flags on Metro PD Dispatch (red) and County EMS (green), and on Unit 12 (blue) in Metro,
// so the display, the history and Select TG show them.
await p.evaluate(() => {
  localStorage.setItem("ts.tgFlags", JSON.stringify({ "metro:1001": "red", "county:501": "green", "metro:2001": "orange" }));
  localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { flag: "blue" } }));
});
await p.reload(); await p.waitForTimeout(1200);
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
// Select Talkgroups with a scan list loaded and two talkgroups with alert tones.
await p.evaluate(() => {
  localStorage.setItem("ts.alertTgs", JSON.stringify({ "metro:2001": "chirp", "county:501": "double" }));
  localStorage.setItem("ts.tgNames", JSON.stringify({ "metro:2002": "Fireground" })); // 1.2.0: a talkgroup of yours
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
await p.fill("#unitNameBox", "Engine 7"); await p.click('#sheet [data-tone="chirp"]'); await p.click('#sheet [data-flag="blue"]'); await p.evaluate(() => document.activeElement?.blur());
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/unit-name.png` }); console.log("wrote unit-name.png");
await ctx.close();
// The desktop layout: the scanner on the left, Search (Metro PD Dispatch ticked, with its patched
// calls: Include patched calls is ticked at first) on the right, a patched call playing.
const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await d.goto(process.env.URL ?? "http://localhost:8099/"); await d.waitForTimeout(600);
await d.evaluate(() => { localStorage.setItem("ts.tgFlags", JSON.stringify({ "metro:1001": "red" })); localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { flag: "blue" } })); }); // 1.2.2: flags in Search
await d.reload(); await d.waitForTimeout(1200);
await d.click(".face .lcd"); await d.waitForTimeout(300);
await d.click('[data-act="live"]'); await d.waitForTimeout(Number(process.env.WAIT ?? 30000) / 2);
await d.click('[data-act="search"]'); await d.waitForSelector('#results tr[data-i="4"]', { state: "attached", timeout: 15000 });
await d.click("#filterToggle"); await d.waitForTimeout(200);
await d.selectOption('select[name="system"]', "metro");
await d.waitForTimeout(800);
await d.click("#tgPick summary"); await d.click('#tgPick input[name="talkgroup"][value="1001"]'); await d.click("#searchStatus"); await d.waitForTimeout(3000);
await d.click("#filterToggle"); await d.waitForTimeout(800);
await d.locator("#results tr[data-i]", { hasText: "Patch:" }).first().locator("button.play-btn").click(); await d.waitForTimeout(400);
for (let i = 0; i < 200 && !/0:01\s*\/\s*0:04/.test(await d.evaluate(() => document.querySelector(".face")?.textContent ?? "")); i++) await d.waitForTimeout(50);
await d.screenshot({ path: `${out}/desktop.png` }); console.log("wrote desktop.png");
await b.close();
