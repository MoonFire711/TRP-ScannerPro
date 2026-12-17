import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: the keep-alive tone. Out of view with LIVE FEED on, the app plays a 20 Hz tone at about
// -57 dBFS (above Chrome's -72 dBFS "audible" line) so Chrome on Android doesn't freeze it between
// calls; in view, or idle out of view, it's off. Never on iPhone. "Out of view" is faked by
// overriding document.visibilityState. Starts its own mock recorder (port 8094).
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, EVERY: "3600000", PORT: "8094" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const init = () => {
  window.__hidden = false;
  Object.defineProperty(document, "visibilityState", { get: () => (window.__hidden ? "hidden" : "visible") });
  Object.defineProperty(document, "hidden", { get: () => window.__hidden });
  window.__setHidden = (h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); };
  window.__osc = [];
  const make = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () { const o = make.call(this); window.__osc.push(o); return o; };
  const conn = OscillatorNode.prototype.connect;
  OscillatorNode.prototype.connect = function (n, ...a) { if (n instanceof GainNode && this.frequency.value === 20) window.__keepGain = n; return conn.call(this, n, ...a); };
};
const level = (p) => p.evaluate(() => window.__keepGain?.gain.value ?? 0);
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(init);
  await p.goto("http://localhost:8094/");
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await p.waitForTimeout(1500);
  await p.click("#lcd"); await p.waitForTimeout(300); // the first tap starts the stream
  await p.click('[data-act="live"]'); await p.waitForTimeout(500);
  ok("in view, LIVE FEED on: no tone", (await level(p)) === 0, await level(p));
  await p.evaluate(() => window.__setHidden(true)); await p.waitForTimeout(1500);
  const v = await level(p);
  ok("out of view, LIVE FEED on: tone at about -54 dBFS peak", Math.abs(v - 0.002) < 0.0002, v);
  ok("it's a 20 Hz tone", (await p.evaluate(() => window.__osc.map((o) => o.frequency.value))).includes(20));
  ok("louder than Chrome's line (-72 dBFS RMS)", 20 * Math.log10(v / Math.SQRT2) > -72, `${(20 * Math.log10(v / Math.SQRT2)).toFixed(1)} dBFS RMS`);
  await p.evaluate(() => window.__setHidden(false)); await p.waitForTimeout(1500);
  ok("back in view: tone off", (await level(p)) < 0.00001, await level(p));
  await p.click('[data-act="live"]'); await p.waitForTimeout(300); // LIVE FEED off: idle
  await p.evaluate(() => window.__setHidden(true)); await p.waitForTimeout(1500);
  ok("out of view and idle: no tone", (await level(p)) < 0.00001, await level(p));
  await p.evaluate(() => window.__setHidden(false)); await p.waitForTimeout(800);

  const i = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" })).newPage();
  i.on("pageerror", (e) => errs.push(e.message));
  await i.addInitScript(init);
  await i.goto("http://localhost:8094/"); await i.waitForTimeout(1500);
  await i.click("#lcd"); await i.waitForTimeout(300);
  await i.click('[data-act="live"]'); await i.waitForTimeout(500);
  await i.evaluate(() => window.__setHidden(true)); await i.waitForTimeout(1500);
  ok("iPhone, out of view, LIVE FEED on: no tone", (await level(i)) === 0, await level(i));
  ok("no page errors", !errs.length, errs.join(" | "));
} finally {
  await b.close();
  mock.kill();
}
