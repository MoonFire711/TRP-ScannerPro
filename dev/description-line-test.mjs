import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.0: the talkgroup's description on a line under its name, always there (no Settings tick).
// A short one sits still; one too long for the line scrolls right to left, round and round; the
// display never changes height and the line never wraps. Starts its own mock recorder (port 8094,
// a call every 3 s, LONGDESC=1: Metro Fire Dispatch gets a long description).
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, LONGDESC: "1", EVERY: "3000", PORT: "8094" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (n, c, i = "") => { console.log(c ? "PASS" : "FAIL", n, i); if (!c) process.exitCode = 1; };
try {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8094/");
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await p.waitForTimeout(1500);
  const lcd = async () => (await p.locator("#lcd").boundingBox()).height;
  const st = () => p.evaluate(() => { const r = document.querySelector("#tgdesc .desc-run"); return { tg: document.getElementById("tgid").textContent, text: document.getElementById("tgdesc").textContent, copies: r ? r.children.length : 0, anim: r ? r.getAnimations().length : 0, tx: r ? getComputedStyle(r).transform : "" }; });
  ok("the line is always there", await p.locator("#descRow").isVisible());
  const idle = await st();
  ok("nothing playing: the line is empty", idle.text === "", JSON.stringify(idle));
  await p.tap("#menuBtn"); await p.waitForTimeout(300);
  ok("no Settings tick for it", (await p.locator("#descOpt").count()) === 0);
  await p.goBack(); await p.waitForTimeout(400);
  const h0 = await lcd();
  await p.tap(".face"); await p.tap('[data-act="live"]');
  let short = null, long = null;
  for (let i = 0; i < 240 && !(short && long); i++) {
    await p.waitForTimeout(500);
    const s = await st();
    if (s.tg === "1001" && !short) short = { ...s, h: await lcd() };
    if (s.tg === "2001" && !long) { await p.waitForTimeout(2600); long = { ...(await st()), h: await lcd() }; }
  }
  ok("short description: shown, still", short && short.text === "Patrol dispatch for all districts" && short.copies === 1 && short.anim === 0, JSON.stringify(short));
  ok("long description: scrolling left after the stop at the start (two copies, no jump)", long && long.copies === 2 && long.anim === 1 && /matrix\(1, 0, 0, 1, -\d/.test(long.tx), JSON.stringify(long));
  ok("display height never changes", [short, long].every((x) => x && Math.abs(x.h - h0) < 0.5), `${h0} ${short?.h} ${long?.h}`);
  ok("never wraps (one line high)", (await p.locator("#descRow").boundingBox()).height < 22);
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
