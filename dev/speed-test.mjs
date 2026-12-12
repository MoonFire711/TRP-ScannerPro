import { chromium } from "playwright";
// Settings > PLAYBACK SPEED: under Volume, 0.5x to 2.0x in 0.25 steps, kept in this browser, a speed
// "SPD 1.5x" at the top center of the display when not 1.0x, the playing call
// speeding up (talk time) without starting over. Run against the mock (see dev/README.md).
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let fail = 0;
const check = (ok, msg) => (console.log(ok ? "ok  " : "FAIL", msg), ok || fail++);
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.tap("body"); await p.waitForTimeout(300); // turn on sound
const saved = () => p.evaluate(() => localStorage.getItem("ts.speed"));
const flags = () => p.textContent("#flags");
const spd = () => p.textContent("#spd");
check((await spd()) === "" && !(await p.isVisible("#spd")), `nothing at the top at normal speed: "${await spd()}"`);
// open Settings
await p.evaluate(() => { document.getElementById("menuPanel").hidden = false; });
const order = await p.evaluate(() => { const v = document.getElementById("volSlider"), s = document.getElementById("speedSlider"); return !!(v.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING) && s.getBoundingClientRect().top > v.getBoundingClientRect().bottom; });
check(order, "PLAYBACK SPEED is below Volume");
check((await p.textContent(".speed-row label")).startsWith("PLAYBACK SPEED"), "labelled PLAYBACK SPEED");
const attrs = await p.evaluate(() => { const s = document.getElementById("speedSlider"); return [s.min, s.max, s.step, s.value]; });
check(attrs.join() === "0.5,2,0.25,1", `range 0.5 to 2, step 0.25, at 1: ${attrs}`);
check((await p.textContent("#speedVal")) === "1.0x normal", "shows 1.0x normal");
const setVal = (v) => p.evaluate((v) => { const s = document.getElementById("speedSlider"); s.value = v; s.dispatchEvent(new Event("input", { bubbles: true })); }, v);
await setVal(1.5); await p.waitForTimeout(500);
check((await saved()) === "1.5", `saved 1.5: ${await saved()}`);
check((await spd()) === "SPD 1.5x", `top of the display: "${await spd()}"`);
check(!/\dx/.test(await flags()), `not with the flags at the bottom: "${await flags()}"`);
{ const g = await p.evaluate(() => { const s = document.getElementById("spd"), r = s.getBoundingClientRect(), row = s.closest(".lcd-row").getBoundingClientRect(), cs = getComputedStyle(s); return { mid: Math.abs((r.left + r.right) / 2 - (row.left + row.right) / 2), top: s.closest(".lcd-top") !== null, border: cs.borderTopStyle }; });
  check(g.top && g.mid < 3 && g.border === "none", `centered in the top row, no border ${JSON.stringify(g)}`); }
check((await p.textContent("#speedVal")) === "1.5x", "value reads 1.5x");
await setVal(0.75); await p.waitForTimeout(500);
check((await spd()) === "SPD 0.75x", `top: "${await spd()}"`);
// a slider move keeps the new speed
await setVal(1.25); await p.waitForTimeout(500);
check((await saved()) === "1.25", "a slider move keeps 1.25");
// NO LINK / REC IDLE takes the top center; SPD hides until it clears
await p.evaluate(() => { document.getElementById("link").textContent = "NO LINK"; });
check(!(await p.isVisible("#spd")), "NO LINK showing: SPD hidden");
await p.evaluate(() => { document.getElementById("link").textContent = ""; });
check(await p.isVisible("#spd"), "link back: SPD shows again");
// kept after reload
await p.reload(); await p.waitForTimeout(800);
check((await spd()) === "SPD 1.25x", `after reload: "${await spd()}"`);
check((await p.inputValue("#speedSlider")) === "1.25", "after reload: slider at 1.25");
// What the player starts: every call's sound (buffer length) and where in it, logged by a hook.
await p.evaluate(() => {
  window.__starts = [];
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, off) {
    if (this.buffer && this.buffer.duration > 0.5) window.__starts.push({ len: this.buffer.duration, off: off ?? 0 });
    return orig.apply(this, arguments);
  };
});
await p.tap('[data-act="live"]'); // calls (3 s each in the mock) play as they arrive
const starts = () => p.evaluate(() => window.__starts);
await p.waitForTimeout(9000);
let s = await starts();
check(s.length > 0 && s.every((x) => Math.abs(x.len - 3 / 1.25) < 0.05), `1.25x: each 3 s call plays in 2.4 s ${JSON.stringify(s)}`);
// change speed mid-call: carries on from the same spot, no restart from 0
await p.evaluate(() => { document.getElementById("menuPanel").hidden = false; window.__starts = []; });
const waitPlaying = async () => { for (let i = 0; i < 80; i++) { if (/\d:0[1-2] \//.test(await p.textContent("#talk"))) return; await p.waitForTimeout(50); } };
await waitPlaying();
await setVal(2); await p.waitForTimeout(600);
s = await starts();
check(s.some((x) => Math.abs(x.len - 1.5) < 0.05 && x.off > 0.05), `2x mid-call: same call, from where it was ${JSON.stringify(s)}`);
await p.evaluate(() => { window.__starts = []; });
await p.waitForTimeout(6000);
s = await starts();
check(s.length > 0 && s.every((x) => Math.abs(x.len - 1.5) < 0.05), `2x: next calls play in 1.5 s ${JSON.stringify(s)}`);
await setVal(0.5); await p.waitForTimeout(400);
await p.evaluate(() => { window.__starts = []; }); await p.waitForTimeout(9000);
s = await starts();
check(s.length > 0 && s.every((x) => Math.abs(x.len - 6) < 0.05 || x.off > 0), `0.5x: calls play in 6 s ${JSON.stringify(s)}`);
await setVal(1); await p.waitForTimeout(400);
await p.evaluate(() => { window.__starts = []; }); await p.waitForTimeout(9000);
s = await starts();
check(s.length > 0 && s.every((x) => Math.abs(x.len - 3) < 0.05 || x.off > 0), `back to 1x: calls play untouched (3 s) ${JSON.stringify(s)}`);
check(errs.length === 0, `no page errors ${JSON.stringify(errs)}`);
console.log(fail ? `${fail} failed` : "all passed");
await b.close(); process.exit(fail ? 1 : 0);
