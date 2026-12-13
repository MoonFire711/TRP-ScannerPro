import { chromium } from "playwright";
// Volume 0: the display reads MUTE where the volume bar goes, once no volume key is being pressed
// (the bar still shows while it changes). Kept after reload; gone when the volume goes up. Same
// ink as the rest of the display in day and Night mode, lit or with Screen backlight off.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
ok("first run: full volume (15)", (await p.inputValue("#volSlider")) === "15" && (await p.textContent("#vol")) === "");
const lcdH = await p.evaluate(() => document.getElementById("lcd").getBoundingClientRect().height);
await p.evaluate(() => localStorage.setItem("ts.vol", "1")); await p.reload(); await p.waitForTimeout(800);
const vol = () => p.textContent("#vol");
ok("volume 1: blank at rest", (await vol()) === "", await vol());
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(300);
ok("VOL − to 0: the bar shows while changing", /^VOL ░+ 0$/.test(await vol()), await vol());
await p.waitForTimeout(2000);
ok("then MUTE", (await vol()) === "MUTE", await vol());
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(300);
ok("VOL − at 0: the bar again", /^VOL/.test(await vol()), await vol());
await p.waitForTimeout(2000);
ok("then MUTE again", (await vol()) === "MUTE");
await p.reload(); await p.waitForTimeout(800);
ok("MUTE kept after reload", (await vol()) === "MUTE", await vol());
const m = await p.evaluate(() => { const s = getComputedStyle(document.getElementById("vol")); return { anim: s.animationName, dur: s.animationDuration, w: s.fontWeight, border: s.borderTopWidth, h: document.getElementById("lcd").getBoundingClientRect().height }; });
const q = await p.evaluate(() => { const e = document.querySelector(".queue"); e.classList.add("draining"); const s = getComputedStyle(e); const r = { anim: s.animationName, dur: s.animationDuration, timing: s.animationTimingFunction }; e.classList.remove("draining"); return r; });
ok("MUTE bold and boxed", Number(m.w) >= 800 && m.border !== "0px", JSON.stringify(m));
ok("MUTE blinks like the draining Q:", m.anim === q.anim && m.dur === q.dur, `${m.anim} ${m.dur} vs ${q.anim} ${q.dur}`);
ok("display doesn't change height", Math.abs(m.h - lcdH) < 1, `${m.h} vs ${lcdH}`);
const look = () => p.evaluate(() => { const v = getComputedStyle(document.getElementById("vol")), w = getComputedStyle(document.getElementById("when")); return { same: v.color === w.color && v.visibility !== "hidden" && v.display !== "none", color: v.color }; });
for (const [night, off] of [[false, false], [true, false], [false, true], [true, true]]) {
  await p.evaluate(([n, o]) => { localStorage.setItem("ts.night", JSON.stringify(n)); localStorage.setItem("ts.backlightOff", JSON.stringify(o)); }, [night, off]);
  await p.reload(); await p.waitForTimeout(700);
  const l = await look();
  ok(`MUTE in the display's ink: ${night ? "Night" : "day"}${off ? ", backlight off" : ""}`, (await vol()) === "MUTE" && l.same, l.color);
  if (process.env.SHOTS) await p.locator("#lcd").screenshot({ path: `${process.env.SHOTS}/mute-${night ? "night" : "day"}${off ? "-off" : ""}.png` });
}
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(300);
ok("VOL + to 1: the bar", /^VOL █░+ 1$/.test(await vol()), await vol());
ok("the bar doesn't blink", await p.evaluate(() => getComputedStyle(document.getElementById("vol")).animationName === "none"));
await p.waitForTimeout(2000);
ok("then blank: MUTE gone", (await vol()) === "");
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.fill("#volSlider", "0"); await p.waitForTimeout(2200);
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
ok("Settings slider to 0: MUTE", (await vol()) === "MUTE", await vol());
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
