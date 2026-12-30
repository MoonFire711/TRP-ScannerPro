import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
// 1.6.8: the loop that holds the lock-screen controls is one steady level (about -90 dB), not a tone,
// with smooth fades at its ends for the gap Chrome leaves as it loops. Reads the file the app
// really plays. Starts its own mock (port 8093).
const here = import.meta.dirname;
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, EVERY: "3600000", PORT: "8093" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
try {
  const p = await (await b.newContext()).newPage();
  await p.goto("http://localhost:8093/"); await p.waitForTimeout(1000);
  await p.click("#lcd"); await p.waitForTimeout(300);
  await p.click('[data-act="live"]'); await p.waitForTimeout(700);
  const el = await p.evaluate(() => { const e = document.getElementById("player"); return { playing: !e.paused, loop: e.loop, secs: e.duration }; });
  ok("LIVE FEED on: the loop plays, 30 s, looping", el.playing && el.loop && el.secs === 30, JSON.stringify(el));
  const wav = Buffer.from(await p.evaluate(async () => [...new Uint8Array(await (await fetch(document.getElementById("player").src)).arrayBuffer())]));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, wav);
  const rate = wav.readUInt32LE(24), n = (wav.length - 44) / 3;
  ok("8 kHz, 24-bit mono, 30 s", rate === 8000 && n === 240000 && wav.readUInt16LE(34) === 24 && wav.readUInt32LE(40) === n * 3);
  const x = Array.from({ length: n }, (_, i) => wav.readIntLE(44 + i * 3, 3) / 256); // in 16-bit steps
  const mid = x.slice(rate / 2, n - rate / 2);
  ok("one steady level between the fades, never all-zero", mid.every((v) => v === 1));
  const db = 20 * Math.log10(Math.sqrt(x.reduce((t, v) => t + v * v, 0) / n) / 32768);
  ok("same level as before, about -90 dB", Math.abs(db + 90.3) < 0.3, db.toFixed(1));
  ok("starts and ends at zero", x[0] === 0 && x[n - 1] === 0);
  const jump = x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);
  ok("no step anywhere bigger than 1/200 of the level", jump <= 1 / 200, jump.toFixed(4));
} finally {
  await b.close();
  mock.kill();
}
