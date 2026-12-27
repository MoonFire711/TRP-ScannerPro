import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: the lock screen's pause and play work as the PAUSE key, and its play/pause button follows
// PAUSE. A pause within 2 s of leaving the screen (Android's own, as the screen goes off) is
// ignored. While paused out of view, the keep-alive tone stays on. Starts its own mock (port 8095).
const here = import.meta.dirname;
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
  const pausedLoop = () => p.evaluate(async () => {
    const {scanner} = await import(document.querySelector('script[src*="app.js"]').src);
    const loop = scanner.player.pauseLoop;
    return !!loop?.loop && loop.buffer.duration === 30 && loop.context.state === "running";
  });
  ok("paused media element and separate Web Audio loop", await anchorPaused() && await pausedLoop());
  await press("pause"); await p.waitForTimeout(300);
  ok("a second Pause resumes", !(await paused()) && !(await anchorPaused()) && !(await pausedLoop()));
  await press("pause"); await p.waitForTimeout(300);
  await press("play"); await p.waitForTimeout(300);
  ok("lock-screen play turns PAUSE off", !(await paused()) && (await state()) === "playing", await state());
  ok("Play returns to just the media element", !(await anchorPaused()) && !(await pausedLoop()));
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
  await p.evaluate(async () => {
    const {scanner, rec} = await import(document.querySelector('script[src*="app.js"]').src);
    window.scanner = scanner;
    scanner.offer({...rec.history[0], path:"test-live"});
  });
  await p.waitForFunction(() => scanner.player.playing);
  // This test calls the handlers directly. Chrome itself drops the lock screen's Pause when the media
  // element is paused, so the element must keep playing during a call for the real button to work.
  ok("media element keeps playing during live audio", !(await anchorPaused()) && !(await pausedLoop()));
  await p.waitForFunction(() => scanner.position > 0.2);
  await press("pause");
  await p.waitForFunction(() => scanner.paused && !scanner.player.playing);
  const held = await p.evaluate(() => scanner.position);
  await p.evaluate(() => scanner.offer({...scanner.current.entry, path:"test-queued"}));
  await p.waitForTimeout(Number(process.env.PAUSE_MS ?? 32000));
  ok("paused call holds its position while new calls queue", await p.evaluate(pos =>
    !scanner.player.playing && scanner.position === pos && scanner.waitingCount === 1, held));
  ok("paused through a full loop with media controls", await paused() && await anchorPaused() && await pausedLoop() &&
    (await state()) === "paused" && await p.evaluate(() => !!window.__ms.play && !!navigator.mediaSession.metadata));
  await press("pause");
  await p.waitForFunction(() => scanner.player.playing);
  await p.waitForFunction(() => !document.getElementById("player").paused);
  ok("resuming live audio returns to the media element", !(await pausedLoop()));
  await p.waitForFunction(() => !scanner.current && !document.getElementById("player").paused);
  ok("loop returns between calls", (await state()) === "playing");
  ok("no page errors", !errs.length, errs.join(" | "));
} finally {
  await b.close();
  mock.kill();
}
