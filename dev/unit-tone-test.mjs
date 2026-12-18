import { chromium } from "playwright";
// 1.1.0: a talkgroup's alert box opens silent (no beep that could pass for a tone) and keeps the
// talkgroup's own choice (Off stays Off, whatever tone a radio on it has). A box opened by a hold
// takes no click until a new press starts in it. UNIT NAMES shows a radio that has only a tone by its
// own name (the recorder's, the tag it had on a call, or "Unit 1234"), without saving that as a name.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.addInitScript(() => {
  window.__snd = 0;
  for (const m of ["createOscillator", "createBufferSource"]) {
    const f = AudioContext.prototype[m];
    AudioContext.prototype[m] = function (...a) { window.__snd++; return f.apply(this, a); };
  }
});
await p.goto(process.env.URL ?? "http://localhost:8099/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { alert: "chirp" }, "metro:999": { alert: "double" } })); });
await p.reload(); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300); // sound on
// hear a call or two (radio 1234567 carries the tag "Unit 12"), then LIVE FEED off again: no calls
await p.tap('[data-act="live"]'); await p.waitForFunction(() => /1234567|7654321/.test(document.getElementById("uid").textContent), null, { timeout: 20000 });
await p.tap('[data-act="live"]'); await p.tap('[data-act="pause"]'); await p.waitForTimeout(500);
// UNIT NAMES
await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#unitsBtn"); await p.waitForTimeout(400);
const list = await p.textContent("#unitList");
const theirs = await p.evaluate(() => [...document.querySelectorAll("#unitList .pick b")].map((x) => x.firstChild.textContent.trim()));
ok("tone only: listed by its own name, never (no name)", !/\(no name\)/.test(list) && theirs.includes("Unit 999") && theirs.includes("Unit 12") && theirs.every((t) => t.length), JSON.stringify(theirs));
const stored = await p.evaluate(() => JSON.parse(localStorage.getItem("ts.unitNames")));
ok("that name isn't saved as yours", !stored["metro:1234567"].name && !stored["metro:999"].name, JSON.stringify(stored));
await p.goBack(); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
// a talkgroup's alert box
await p.tap('[data-act="select"]'); await p.waitForTimeout(800);
const [k, x, y] = await p.$eval('.tg-btn[data-tg^="metro:"]', (e) => { e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return [e.dataset.tg, r.left + r.width / 2, r.top + r.height / 2]; });
await p.waitForTimeout(200);
const cdp = await ctx.newCDPSession(p);
const before = await p.evaluate(() => window.__snd);
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await p.waitForTimeout(900);
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(400);
const box = await p.evaluate(() => ({ open: !document.getElementById("sheet").hidden, on: document.querySelector("#sheetBody .choice.on")?.textContent, snd: window.__snd }));
ok("talkgroup held: its box opens with Off chosen", box.open && box.on === "Off", JSON.stringify(box));
ok("opens silent: no beep or tone", box.snd === before, `${before} -> ${box.snd}`);
await p.evaluate(() => document.querySelector('#sheetBody [data-tone="chirp"]').click()); await p.waitForTimeout(200);
ok("a click with no new press in the box (the hold's release) picks nothing", !(await p.evaluate(() => localStorage.getItem("ts.alertTgs"))) && (await p.evaluate(() => window.__snd)) === before);
await p.tap('#sheetBody [data-tone="warble"]'); await p.waitForTimeout(300);
const picked = await p.evaluate(() => ({ on: document.querySelector("#sheetBody .choice.on")?.textContent, snd: window.__snd }));
ok("a real tap on Warble picks it and plays it", picked.on === "Warble" && picked.snd > before, JSON.stringify(picked));
await p.tap("#sheetBody [data-save]"); await p.waitForTimeout(300);
const after = await p.evaluate((k) => ({ set: JSON.parse(localStorage.getItem("ts.alertTgs") ?? "{}")[k], closed: document.getElementById("sheet").hidden }), k);
ok("SAVE keeps it and closes the box", after.set === "warble" && after.closed, JSON.stringify(after));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
