import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// Idle releases the media session even in view. Only a hidden idle app should disconnect.
const here = import.meta.dirname;
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, EVERY: "4000", PORT: "8096" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  // Watch the audio contexts' state, and let the test hide the page.
  await ctx.addInitScript(() => {
    const AC = window.AudioContext;
    window.__ctxs = [];
    window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__ctxs.push(this); } };
    window.__hidden = false;
    Object.defineProperty(document, "visibilityState", { get: () => (window.__hidden ? "hidden" : "visible") });
    Object.defineProperty(document, "hidden", { get: () => window.__hidden });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  const sockets = { open: 0, closed: 0 };
  p.on("websocket", (ws) => { sockets.open++; ws.on("close", () => sockets.closed++); });
  await p.goto("http://localhost:8096/");
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await sleep(1200);
  const canPark = await p.evaluate(async () => {
    const {rec} = await import(document.querySelector('script[src*="app.js"]').src);
    return typeof rec._connect === "function" && "_closed" in rec;
  });
  sockets.open = 1; sockets.closed = 0; // the reload's
  const st = () => p.evaluate(() => ({ anchor: document.getElementById("player").paused ? "paused" : "playing", src: !!document.getElementById("player").getAttribute("src"), ctx: window.__ctxs[0]?.state ?? "none", ms: navigator.mediaSession?.playbackState, link: document.getElementById("link")?.textContent ?? "" }));
  const hide = async (h) => { await p.evaluate((h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); }, h); };

  await p.evaluate(() => {
    window.loopStarts = 0;
    document.getElementById("player").addEventListener("play", () => window.loopStarts++);
  });
  const released = s => s.anchor === "paused" && !s.src && s.ms === "none";
  await p.tap("#lcd"); await sleep(600);
  let s = await st();
  ok("first idle tap never starts the loop", released(s) && await p.evaluate(()=>!window.loopStarts), JSON.stringify(s));
  await sleep(6500);
  s = await st();
  ok("open and idle: media released, connected, ready for key tones", released(s) && s.ctx === "running" && sockets.closed === 0, JSON.stringify(s));

  await hide(true); await sleep(1500);
  s = await st();
  ok("left the app while idle: anchor paused and unloaded, Web Audio suspended, lock-screen card cleared", s.anchor === "paused" && !s.src && s.ctx === "suspended" && s.ms === "none", JSON.stringify(s));
  await sleep(1500);
  ok("disconnects only on clients supporting park", sockets.closed === Number(canPark), JSON.stringify(sockets));
  await sleep(5000);
  ok("no reconnect while away", sockets.open === 1, JSON.stringify(sockets));
  await hide(false); await sleep(2000);
  s = await st();
  ok("back in view: reconnects without starting media", sockets.open === 1 + Number(canPark) && s.link === "" && released(s), `${JSON.stringify(sockets)} ${JSON.stringify(s)}`);

  await p.tap('[data-act="live"]'); await sleep(300);
  s = await st();
  ok("LIVE FEED on: playing", s.anchor === "playing" && s.src && s.ctx === "running", JSON.stringify(s));
  const closedBefore = sockets.closed;
  await hide(true); await sleep(5000);
  s = await st();
  ok("LIVE FEED on in the background: stays awake and connected", s.src && s.ms === "playing" && s.ctx === "running" && sockets.closed === closedBefore, `${JSON.stringify(s)} ${JSON.stringify(sockets)}`);
  await hide(false);
  await p.tap('[data-act="live"]'); await sleep(6500);
  s = await st();
  ok("LIVE FEED off while visible releases media and stays connected", released(s) && sockets.closed === closedBefore, JSON.stringify(s));

  // A replay still playing when the app goes to the background: keep going, let go as soon as it ends.
  await p.tap('[data-act="replay"]'); await sleep(400);
  await hide(true); await sleep(500);
  ok("replay playing in the background: still awake", (await st()).anchor === "playing");
  let ended = 0;
  for (let i = 0; i < 80; i++) { await sleep(250); if ((await p.evaluate(() => document.getElementById("flags").textContent)).includes("REPLAY")) ended = 0; else if (!ended) ended = Date.now(); if (ended && (await st()).anchor === "paused") break; }
  s = await st();
  ok("replay ending in the background: asleep within about a second of it ending", s.anchor === "paused" && s.ms === "none" && Date.now() - ended < 2500, `${JSON.stringify(s)} ${Date.now() - ended} ms`);
  await hide(false); await sleep(1500);
  s = await st();
  ok("back in view after replay: no loop", released(s), JSON.stringify(s));

  await p.tap('[data-act="search"]'); await sleep(2000);
  await p.uncheck("#autoplay");
  await p.tap('#results tr[data-i="1"] button.play-btn'); await sleep(400);
  s = await st();
  ok("a search result plays", s.anchor === "playing" && s.ctx === "running", JSON.stringify(s));
  await hide(true); await sleep(800);
  ok("search result playing in the background: still awake", (await st()).anchor === "playing");
  for (let i = 0; i < 40 && (await st()).anchor !== "paused"; i++) await sleep(500);
  s = await st();
  ok("asleep once the search playback ends in the background", s.anchor === "paused" && s.ms === "none", JSON.stringify(s));
  await hide(false); await sleep(800);
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
