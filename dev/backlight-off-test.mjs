import { chromium } from "playwright";
// Settings > Screen backlight off (above Night mode since 1.2.3): checked, the display doesn't light up
// while calls play, in day or Night mode, and the playing line in the history takes the unlit
// display's color; unchecked (the default) it lights as before. Kept after reload. HOLD SYS held
// turns it on or off (checkbox kept in step); a tap still holds the system.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let fail = 0;
const check = (ok, msg) => (console.log(ok ? "ok  " : "FAIL", msg), ok || fail++);
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const st = () => p.evaluate(() => { const l = document.getElementById("lcd"); return { lit: l.classList.contains("lit"), playing: /\d:\d\d \//.test(document.getElementById("talk").textContent), bg: getComputedStyle(l).backgroundImage }; });
const waitPlaying = async () => { for (let i = 0; i < 80; i++) { if ((await st()).playing) return true; await p.waitForTimeout(200); } return false; };
// placement
await p.evaluate(() => (document.getElementById("displayPanel").hidden = false));
const order = await p.evaluate(() => { const c = document.getElementById("backlightOffOpt"), n = document.getElementById("nightOpt"); return !!(c.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) && n.getBoundingClientRect().top > c.getBoundingClientRect().bottom && c.closest("label").textContent.trim(); });
check(order === "Screen backlight off", `checkbox above Night mode (1.2.3), labelled: ${order}`);
check(!(await p.isChecked("#backlightOffOpt")), "off by default");
await p.evaluate(() => (document.getElementById("displayPanel").hidden = true));
// default: lights up
await p.tap('[data-act="live"]');
check(await waitPlaying(), "a call is playing");
let s = await st(); check(s.lit, "default: display lit while a call plays");
const litBg = s.bg;
// checked: stays dark, day mode
await p.evaluate(() => (document.getElementById("displayPanel").hidden = false));
await p.check("#backlightOffOpt"); await p.waitForTimeout(500);
await p.evaluate(() => (document.getElementById("displayPanel").hidden = true));
await waitPlaying(); s = await st();
check(s.playing && !s.lit && s.bg !== litBg, `backlight off: dark while a call plays ${JSON.stringify({ lit: s.lit, playing: s.playing })}`);
const rowLook = () => p.evaluate(() => { const td = document.querySelector("#history tr.now td"); const l = document.getElementById("lcd"); if (!td) return null; const a = getComputedStyle(td), b = getComputedStyle(l); return { bg: a.backgroundImage, ink: a.color, lcdInk: b.color, lit: l.classList.contains("lit") }; });
let row = await rowLook();
check(row && /140, 170, 190/.test(row.bg) && row.ink === row.lcdInk, `history playing line in the unlit display's color ${JSON.stringify(row)}`);
// night mode
await p.evaluate(() => { document.body.classList.add("night"); });
await waitPlaying(); s = await st();
check(s.playing && !s.lit, "backlight off, Night mode: dark while a call plays");
row = await rowLook();
check(row && /120, 52, 30/.test(row.bg) && row.ink === "rgb(42, 12, 4)", `Night mode: playing line in the unlit night color ${JSON.stringify(row)}`);
await p.evaluate(() => { document.body.classList.remove("night"); });
// kept after reload
await p.reload(); await p.waitForTimeout(800);
check(await p.evaluate(() => localStorage.getItem("ts.backlightOff")) === "true", "saved");
await p.tap('[data-act="live"]'); await waitPlaying(); s = await st();
check(s.playing && !s.lit, "after reload: still dark while a call plays");
await p.evaluate(() => (document.getElementById("displayPanel").hidden = false));
check(await p.isChecked("#backlightOffOpt"), "after reload: still checked");
await p.uncheck("#backlightOffOpt"); await p.waitForTimeout(300);
await p.evaluate(() => (document.getElementById("displayPanel").hidden = true));
await waitPlaying(); s = await st();
check(s.lit, "unchecked: lights up again");
row = await rowLook();
check(row && !/140, 170, 190/.test(row.bg), "unchecked: playing line bright again");
// HOLD SYS held (touch, 1 s): backlight off; again: on. The checkbox follows. A tap still holds the system.
const cdp = await p.context().newCDPSession(p);
const holdSys = async () => { const bx = await p.locator('.keys [data-act="holdSys"]').boundingBox(); const c = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }; await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [c] }); await p.waitForTimeout(1000); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(300); };
check((await p.textContent('.keys [data-act="holdSys"] small.hold')) === "Backlight", "HOLD SYS shows Backlight");
check((await p.textContent('.keys [data-act="holdTg"] small.hold')) === "Day / Night", "HOLD TG still shows Day / Night");
await holdSys();
await waitPlaying(); s = await st();
check(s.playing && !s.lit && await p.isChecked("#backlightOffOpt") && !/HOLD SYS/.test(await p.textContent("#flags")), `HOLD SYS held: backlight off, checkbox on, system not held ${await p.textContent("#flags")}`);
await holdSys();
await waitPlaying(); s = await st();
check(s.lit && !(await p.isChecked("#backlightOffOpt")), "HOLD SYS held again: backlight on, checkbox off");
await p.tap('.keys [data-act="holdSys"]'); await p.waitForTimeout(300);
check(/HOLD SYS/.test(await p.textContent("#flags")), "HOLD SYS tapped: holds the system");
check(errs.length === 0, `no page errors ${JSON.stringify(errs)}`);
console.log(fail ? `${fail} failed` : "all passed");
await b.close(); process.exit(fail ? 1 : 0);
