import { chromium } from "playwright";
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
// Back in view: a link that still works is kept, a dead one is replaced at once (also one the browser
// still calls open), and the queue is kept and plays. Starts its own mock behind a small relay that
// can hold back or refuse connections.
const here = import.meta.dirname;
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const PORT = Number(process.env.PORT ?? 8101), BACK = PORT + 1;
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, EVERY: "3600000", PORT: String(BACK) }, stdio: "ignore" });
let refuse = false, links = [];
const relay = net.createServer((a) => {
  if (refuse) return a.destroy();
  const b = net.connect(BACK, "127.0.0.1");
  const l = { a, b, held: false, wait: [] };
  links.push(l);
  a.on("data", (d) => (l.held ? l.wait.push(d) : b.write(d)));
  b.on("data", (d) => l.held || a.write(d));
  for (const s of [a, b]) { s.on("error", () => {}); s.on("close", () => { a.destroy(); b.destroy(); }); }
}).listen(PORT);
const hold = () => links.forEach((l) => (l.held = true));
const release = () => links.forEach((l) => { l.held = false; l.wait.splice(0).forEach((d) => l.b.write(d)); });
const cut = () => links.splice(0).forEach((l) => l.a.destroy());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  let opened = 0;
  p.on("websocket", () => opened++);
  await p.addInitScript(() => {
    window.__hidden = false;
    Object.defineProperty(document, "visibilityState", { get: () => (window.__hidden ? "hidden" : "visible") });
    Object.defineProperty(document, "hidden", { get: () => window.__hidden });
  });
  const hide = (h) => p.evaluate((h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); }, h);
  await p.goto(`http://localhost:${PORT}/`); await sleep(1500);
  await p.click("#lcd"); await p.click('[data-act="live"]'); await p.click('[data-act="pause"]');
  await p.evaluate(async () => {
    const { scanner, rec } = await import(document.querySelector('script[src*="app.js"]').src);
    Object.assign(window, { scanner, rec });
    for (let i = 0; i < 4; i++) scanner.offer({ ...rec.history[i % 3], path: rec.history[i % 3].path + "#" + i });
  });
  const st = () => p.evaluate(() => ({ up: rec.connected, waiting: scanner.waitingCount, live: scanner.liveFeed, paused: scanner.paused, playing: scanner.player.playing }));
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return Date.now() - t; await sleep(100); } return -1; };
  let s = await st();
  ok("paused with four calls waiting", s.paused && s.live && s.waiting === 4, JSON.stringify(s));

  let n = opened;
  await hide(true); await sleep(500); await hide(false); await sleep(7000);
  ok("a working link is kept", opened === n && (await st()).up, opened - n);

  await hide(true); hold(); await hide(false); await sleep(3500); release(); await sleep(4000);
  ok("a slow link (3.5 s to answer) is kept", opened === n && (await st()).up, opened - n);

  await hide(true); hold(); await hide(false);
  let ms = await until(async () => opened > n && (await st()).up, 12000);
  s = await st();
  ok("a dead link that looks open is replaced", ms > 0 && opened === n + 1, `${ms} ms, ${opened - n} new`);
  ok("queue, PAUSE and LIVE FEED kept", s.waiting === 4 && s.paused && s.live, JSON.stringify(s));

  refuse = true; await hide(true); cut();
  await until(async () => !(await st()).up, 3000);
  await sleep(4000); // well into client.js's longer waits between tries
  refuse = false; n = opened; await hide(false);
  ms = await until(async () => (await st()).up, 6000);
  await sleep(6000);
  ok("a link that's gone: connected again at once", ms >= 0 && ms < 1200, `${ms} ms`);
  ok("by one new link only", opened === n + 1, opened - n);

  refuse = true; await hide(true); cut(); await hide(false);
  await p.click('[data-act="pause"]'); await sleep(5000);
  s = await st();
  ok("played with the recorder out of reach: the call is held, none lost", !s.playing && s.waiting === 3 && await p.evaluate(() => !!scanner.current), JSON.stringify(s));
  refuse = false;
  ms = await until(async () => (await st()).playing, 9000);
  ok("it plays once the recorder is back", ms >= 0 && (await st()).waiting === 3, `${ms} ms`);
  ms = await until(async () => (await st()).waiting === 0, 20000);
  ok("the rest of the queue plays", ms >= 0);
  ok("no page errors", !errs.length, errs.join(" | "));
} finally {
  await b.close();
  mock.kill();
  relay.close(); cut();
}
