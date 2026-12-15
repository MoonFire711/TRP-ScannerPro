import { chromium } from "playwright";
// Volume 0: the display reads MUTE (blinking) where the volume bar goes, once no volume key is being
// pressed (the bar still shows while it changes). Kept after reload. Above 0 the same spot reads
// "Vol 1" to "Vol 14" or "Vol Max", bold and steady with no box (1.1.0). Same ink as the rest of the display
// in day and Night mode, lit or with Screen backlight off.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
ok("first run: full volume (15), reads Vol Max", (await p.inputValue("#volSlider")) === "15" && (await p.textContent("#vol")) === "Vol Max", await p.textContent("#vol"));
const lcdH = await p.evaluate(() => document.getElementById("lcd").getBoundingClientRect().height);
await p.evaluate(() => localStorage.setItem("ts.vol", "1")); await p.reload(); await p.waitForTimeout(800);
const vol = () => p.textContent("#vol");
ok("volume 1: Vol 1 at rest", (await vol()) === "Vol 1", await vol());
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
ok("then Vol 1: MUTE gone", (await vol()) === "Vol 1", await vol());
const st = await p.evaluate(() => { const e = document.getElementById("vol"), s = getComputedStyle(e), r = e.getBoundingClientRect(), w = document.getElementById("when").getBoundingClientRect(); return { anim: s.animationName, w: s.fontWeight, border: s.borderTopColor, bw: s.borderTopWidth, h: document.getElementById("lcd").getBoundingClientRect().height, gap: r.left - w.right }; });
ok("Vol N bold, no box, steady (no blink)", st.anim === "none" && Number(st.w) >= 800 && st.bw === "0px", JSON.stringify(st));
ok("display doesn't change height with Vol N", Math.abs(st.h - lcdH) < 1, `${st.h} vs ${lcdH}`);
await p.evaluate(() => localStorage.setItem("ts.vol", "14")); await p.reload(); await p.waitForTimeout(800);
ok("volume 14: Vol 14", (await vol()) === "Vol 14", await vol());
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(2200);
ok("VOL + to 15: Vol Max, no box", (await vol()) === "Vol Max" && (await p.evaluate(() => getComputedStyle(document.getElementById("vol")).borderTopWidth)) === "0px", await vol());
for (const w of [412, 360, 320]) {
  await p.setViewportSize({ width: w, height: 915 }); await p.evaluate(() => { document.getElementById("when").textContent = "12/31/2026 12:59:59 PM"; }); await p.waitForTimeout(200);
  const g = await p.evaluate(() => { const v = document.getElementById("vol").getBoundingClientRect(), wh = document.getElementById("when").getBoundingClientRect(), row = document.querySelector(".lcd-when").getBoundingClientRect(); return { gap: v.left - wh.right, out: v.right - row.right, top: Math.abs(v.top - wh.top) }; });
  ok(`Vol Max fits beside the date at ${w}px`, g.gap >= 0 && g.out <= 1, JSON.stringify(g));
}
await p.setViewportSize({ width: 412, height: 915 });
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.fill("#volSlider", "0"); await p.waitForTimeout(2200);
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
ok("Settings slider to 0: MUTE", (await vol()) === "MUTE", await vol());
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
