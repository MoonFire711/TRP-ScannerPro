import { chromium } from "playwright";
// Settings sliders (Volume, PLAYBACK SPEED): the blue fill follows the knob (set on opening, while
// dragging and from VOL − / VOL +), reaching the knob's middle, so at full no gray shows past it.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.speed", "2"); }); await p.reload(); await p.waitForTimeout(800);
await p.click("#menuBtn"); await p.waitForTimeout(400);
const fill = (id) => p.evaluate((id) => getComputedStyle(document.getElementById(id)).getPropertyValue("--fill").trim(), id);
ok("full volume: fill 1", (await fill("volSlider")) === "1", await fill("volSlider"));
ok("2.0x: fill 1", (await fill("speedSlider")) === "1", await fill("speedSlider"));
await p.fill("#speedSlider", "1"); await p.waitForTimeout(200);
ok("speed dragged to 1.0x: fill 1/3", Math.abs(Number(await fill("speedSlider")) - 1 / 3) < 0.01, await fill("speedSlider"));
await p.fill("#volSlider", "0"); await p.waitForTimeout(200);
ok("volume to 0: fill 0", (await fill("volSlider")) === "0");
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(400);
await p.tap('[data-act="volUp"]'); await p.tap('[data-act="volUp"]'); await p.waitForTimeout(300);
await p.click("#menuBtn"); await p.waitForTimeout(400);
ok("VOL + twice: fill follows", Math.abs(Number(await fill("volSlider")) - 2 / 15) < 0.01, await fill("volSlider"));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
