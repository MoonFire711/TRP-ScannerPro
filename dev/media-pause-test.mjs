import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: the lock screen's pause and play work as the PAUSE key, and its play/pause button follows
// PAUSE. A pause within 2 s of leaving the screen (Android's own, as the screen goes off) is
// ignored. While paused out of view, the keep-alive tone stays on. Starts its own mock (port 8095).
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, EVERY: "3600000", PORT: "8095" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => {
    window.__hidden = false;
    Object.defineProperty(document, "visibilityState", { get: () => (window.__hidden ? "hidden" : "visible") });
    window.__setHidden = (h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); };
    window.__ms = {};
    const set = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
    navigator.mediaSession.setActionHandler = (a, fn) => { window.__ms[a] = fn; return set(a, fn); };
    const conn = OscillatorNode.prototype.connect;
    OscillatorNode.prototype.connect = function (n, ...a) { if (n instanceof GainNode && this.frequency.value === 20) window.__keepGain = n; return conn.call(this, n, ...a); };
  });
  await p.goto("http://localhost:8095/");
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await p.waitForTimeout(1500);
  await p.click("#lcd"); await p.waitForTimeout(300);
  await p.click('[data-act="live"]'); await p.waitForTimeout(500);
  const paused = () => p.evaluate(() => /PAUSED/.test(document.getElementById("flags").textContent));
  const state = () => p.evaluate(() => navigator.mediaSession.playbackState);
  const press = (a) => p.evaluate((a) => window.__ms[a]?.({ action: a }), a);
  ok("starts playing, not paused", !(await paused()) && (await state()) === "playing", await state());
  await press("pause"); await p.waitForTimeout(300);
  ok("lock-screen pause turns PAUSE on", await paused());
  ok("lock screen shows paused", (await state()) === "paused", await state());
  const anchorPaused = () => p.evaluate(() => document.getElementById("player").paused);
  await p.waitForTimeout(600); // past the app's own restart of a paused anchor (300 ms)
  ok("the hidden loop pauses too, so Android shows ▶", await anchorPaused());
  await press("pause"); await p.waitForTimeout(300);
  ok("a second pause carries on (a lock screen still showing ⏸)", !(await paused()) && !(await anchorPaused()));
  await press("pause"); await p.waitForTimeout(300);
  await press("play"); await p.waitForTimeout(300);
  ok("lock-screen play turns PAUSE off", !(await paused()) && (await state()) === "playing", await state());
  ok("the hidden loop plays again", !(await anchorPaused()));
  await p.click('[data-act="pause"]'); await p.waitForTimeout(300);
  ok("the PAUSE key: lock screen shows paused", (await state()) === "paused", await state());
  await p.click('[data-act="pause"]'); await p.waitForTimeout(300);
  ok("PAUSE key again: lock screen shows playing", (await state()) === "playing", await state());
  await p.evaluate(() => window.__setHidden(true)); await press("pause"); await p.waitForTimeout(300);
  ok("pause just as the screen goes off: ignored", !(await paused()));
  await p.waitForTimeout(2200);
  await press("pause"); await p.waitForTimeout(1500);
  ok("pause later, screen off: PAUSE on", await paused());
  const g = await p.evaluate(() => window.__keepGain?.gain.value ?? 0);
  ok("paused out of view: keep-alive tone stays on", g > 0.0015, g);
  await press("play"); await p.waitForTimeout(300);
  ok("play, screen off: PAUSE off", !(await paused()));
  await p.evaluate(() => window.__setHidden(false));
  ok("no page errors", !errs.length, errs.join(" | "));
} finally {
  await b.close();
  mock.kill();
}
