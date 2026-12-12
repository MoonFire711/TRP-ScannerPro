import { chromium } from "playwright";
// Back on Android: closing a screen any way (✕, SAVE, CANCEL, back) takes its history entry away
// too, so on the main screen a single back leaves the app. Each step should end where it started.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1000);
await p.tap(".face"); await p.waitForTimeout(300);
const where = () => p.evaluate(() => ({ i: navigation?.currentEntry?.index ?? null, state: history.state }));
const home = await where();
const tap = async (sel) => { await p.tap(sel); await p.waitForTimeout(350); };
const back = async () => { await p.goBack().catch(() => {}); await p.waitForTimeout(350); };
const check = async (name) => { const w = await where(); ok(name, w.i === home.i && w.state === null, JSON.stringify(w)); };
const steps = [
  ["Settings, ✕", async () => { await tap("#menuBtn"); await tap('[data-close="menuPanel"]'); }],
  ["Settings, back", async () => { await tap("#menuBtn"); await back(); }],
  ["Search, ✕", async () => { await tap('[data-act="search"]'); await tap('[data-close="searchPanel"]'); }],
  ["Select Talkgroups, ✕", async () => { await tap('[data-act="select"]'); await tap('[data-close="selectPanel"]'); }],
  ["User's Guide, ✕, ✕", async () => { await tap("#menuBtn"); await tap("#guideBtn"); await tap('[data-close="guidePanel"]'); await tap('[data-close="menuPanel"]'); }],
  ["User's Guide, back, back", async () => { await tap("#menuBtn"); await tap("#guideBtn"); await back(); await back(); }],
  ["HISTORY COLUMNS, ✕, ✕", async () => { await tap("#menuBtn"); await tap("#historyColsBtn"); await tap('[data-close="historyColsPanel"]'); await tap('[data-close="menuPanel"]'); }],
  ["Search COLUMNS, ✕, ✕", async () => { await tap('[data-act="search"]'); await tap("#columnsBtn"); await tap('[data-close="columnsPanel"]'); await tap('[data-close="searchPanel"]'); }],
  ["BUTTON LAYOUT, SAVE", async () => { await tap("#menuBtn"); await tap("#layoutBtn"); await p.click("#layoutSave"); await p.waitForTimeout(350); }],
  ["BUTTON LAYOUT, CANCEL", async () => { await tap("#menuBtn"); await tap("#layoutBtn"); await p.click("#layoutCancel"); await p.waitForTimeout(350); }],
  ["BUTTON LAYOUT, back", async () => { await tap("#menuBtn"); await tap("#layoutBtn"); await back(); }],
];
for (const [name, run] of steps) { await run(); await check(`${name}: back at the main screen's own entry`); }
ok("BUTTON LAYOUT closed after back", !(await p.evaluate(() => document.body.classList.contains("layout-edit"))));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
