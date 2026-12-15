import { chromium } from "playwright";
// Lock Keys: PAUSE held locks the 12 keys. While locked a key still moves when pressed but does
// nothing on a tap or a hold, and gives the low error beep (silent at volume 0); only holding PAUSE
// again unlocks. KEYS LOCKED shows on the display (day, Night, backlight off), the hint under PAUSE
// reads Unlock Keys, and the lock is kept after a restart. Settings and a double-tapped history
// line still work, and so does Button Layout.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
await p.addInitScript(() => {
  window.__beeps = [];
  const o = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { window.__beeps.push(this.frequency.value); return o.apply(this, a); };
});
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
const hold = async (act, ms = 900) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const beeps = () => p.evaluate(() => window.__beeps.splice(0));
const st = () => p.evaluate(() => ({
  flags: document.getElementById("flags").textContent, hint: document.getElementById("lockHint").textContent,
  toast: document.getElementById("toast").textContent, paused: !!document.querySelector('[data-act="pause"] .led.on'),
  live: document.querySelector('[data-act="live"] .led').className, vol: document.getElementById("volSlider").value,
  style: localStorage.getItem("ts.keyStyle"), night: localStorage.getItem("ts.night"), orient: document.getElementById("orientLabel").textContent,
  panels: [...document.querySelectorAll(".overlay.panel")].filter((x) => !x.hidden).map((x) => x.id).join(","), egg: !document.getElementById("lcdEgg").hidden,
}));

ok("hint under PAUSE: Lock Keys", (await st()).hint === "Lock Keys");
await p.tap('[data-act="live"]'); await p.waitForTimeout(10000); // sound on and a few calls in
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); // live off so the history stays put
await beeps();
await hold("pause");
let s = await st();
ok("PAUSE held: locked", /KEYS LOCKED/.test(s.flags) && s.hint === "Unlock Keys" && /hold PAUSE to unlock/.test(s.toast), JSON.stringify(s));
ok("locking didn't pause", !s.paused);
ok("locking gives the long-press beeps", (await beeps()).filter((f) => f > 1000).length === 2);
ok("KEYS LOCKED is first on the line", (await p.textContent("#flags .flag")) === "KEYS LOCKED");

// Every key: a tap does nothing but the low beep, and the key still moves.
const before = await st();
for (const act of ["live", "holdSys", "holdTg", "pause", "avoid", "select", "replay", "skip", "volUp", "orient", "search", "volDown"]) {
  const k = p.locator(`[data-act="${act}"]`);
  const bx = await k.boundingBox();
  const cdp = await p.context().newCDPSession(p);
  const pt = [{ x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
  await p.waitForTimeout(60);
  const moved = await k.evaluate((e) => e.classList.contains("pressed"));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.waitForTimeout(350);
  const bp = await beeps();
  ok(`${act} tapped: moves, low beep only`, moved && bp.length === 1 && bp[0] < 400, `moved=${moved} beeps=${bp}`);
}
s = await st();
ok("taps changed nothing", s.paused === before.paused && s.live === before.live && s.vol === before.vol && s.orient === before.orient && s.panels === "" && /KEYS LOCKED/.test(s.flags), JSON.stringify(s));

// Holds do nothing either (PAUSE's aside).
for (const act of ["holdTg", "orient", "avoid", "select", "volDown", "search"]) {
  await hold(act, act === "search" ? 2600 : 900);
  const bp = await beeps();
  s = await st();
  ok(`${act} held: nothing but the low beep`, bp.length === 1 && bp[0] < 400 && s.night === null && s.style === before.style && s.vol === "15" && !s.egg && s.panels === "", `beeps=${bp} ${JSON.stringify(s)}`);
}

// Settings and the history still work.
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("Settings opens", (await st()).panels === "menuPanel");
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(400);
const row = p.locator("#history tr[data-i]").nth(1);
const line = await row.evaluate((r) => r.cells[0].textContent);
await beeps();
await row.click(); await p.waitForTimeout(80); await row.click(); await p.waitForTimeout(600);
const played = await p.evaluate(() => document.querySelector("#history tr.now")?.cells[0].textContent);
ok("double-tapped history line plays", played === line && /REPLAY/.test((await st()).flags) && (await beeps()).every((f) => f > 1000), `${played} vs ${line}`);
await beeps();

// Kept after a restart.
await p.reload(); await p.waitForTimeout(800);
s = await st();
ok("still locked after a restart", /KEYS LOCKED/.test(s.flags) && s.hint === "Unlock Keys");

// Display look: the display's own ink in day, Night, backlight off.
for (const [night, off] of [[false, false], [true, false], [false, true], [true, true]]) {
  await p.evaluate(([n, o]) => { localStorage.setItem("ts.night", JSON.stringify(n)); localStorage.setItem("ts.backlightOff", JSON.stringify(o)); }, [night, off]);
  await p.reload(); await p.waitForTimeout(700);
  const l = await p.evaluate(() => { const f = document.querySelector("#flags .flag.locked"), w = document.getElementById("when"); const s = f && getComputedStyle(f); return { ok: !!f && s.color === getComputedStyle(w).color && s.borderTopColor === s.color && s.display !== "none", color: s?.color }; });
  ok(`KEYS LOCKED in the display's ink: ${night ? "Night" : "day"}${off ? ", backlight off" : ""}`, l.ok, l.color);
  if (process.env.SHOTS) await p.locator("#lcd").screenshot({ path: `${process.env.SHOTS}/locked-${night ? "night" : "day"}${off ? "-off" : ""}.png` });
}
await p.evaluate(() => { localStorage.removeItem("ts.night"); localStorage.removeItem("ts.backlightOff"); });
await p.reload(); await p.waitForTimeout(700);

// Volume 0: the locked beep is silent too.
await p.evaluate(() => localStorage.setItem("ts.vol", "0")); await p.reload(); await p.waitForTimeout(700);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); // sound on (a locked tap)
await beeps();
await p.tap('[data-act="skip"]'); await p.waitForTimeout(300);
ok("volume 0: no locked beep", (await beeps()).length === 0);
await p.evaluate(() => localStorage.setItem("ts.vol", "15")); await p.reload(); await p.waitForTimeout(700);

// Button Layout still works while locked, and the lock comes back after it.
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.click("#layoutBtn"); await p.waitForTimeout(400);
ok("Button Layout opens while locked", await p.evaluate(() => document.body.classList.contains("layout-edit")));
await p.click("#layoutCancel"); await p.waitForTimeout(400);
ok("lock still on after Button Layout", /KEYS LOCKED/.test((await st()).flags));

// Unlock: PAUSE held. Its release doesn't pause, and the keys work again.
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); await beeps();
await hold("pause");
s = await st();
ok("PAUSE held again: unlocked", !/KEYS LOCKED/.test(s.flags) && s.hint === "Lock Keys" && s.toast === "Keys unlocked" && !s.paused, JSON.stringify(s));
await beeps();
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300);
s = await st();
ok("PAUSE tap pauses again", s.paused && /PAUSED/.test(s.flags));
ok("with a normal beep", (await beeps()).every((f) => f > 1000));
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(300);
ok("VOL − works again", (await st()).vol === "14");
await p.reload(); await p.waitForTimeout(700);
ok("unlocked after a restart", !/KEYS LOCKED/.test((await st()).flags));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
