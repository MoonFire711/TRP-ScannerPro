import { chromium } from "playwright";
// 1.1.0 Settings > RESET APP: below CLEAR BOOKMARKS and above REPORT AN ISSUE; a box warns what goes
// and offers CANCEL (nothing changes) or RESET (every "ts." entry goes, the app restarts as on a first
// install, on the main screen). Other sites' storage on the same address is left alone.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const seed = { vol: 7, night: true, keyStyle: "green", beeps: false, blotterUrl: "https://example.com/", scanLists: [{ name: "A", on: ["metro:2001"] }], unitNames: { "metro:12": { name: "Engine 7" } }, alertTgs: { "metro:2001": "chirp" }, disabled: ["metro:1001"], keyOrder: null, "cols.history": ["time", "name"] };
await p.evaluate((seed) => { for (const [k, v] of Object.entries(seed)) if (v !== null) localStorage.setItem(`ts.${k}`, JSON.stringify(v)); localStorage.setItem("other.app", "keep"); }, seed);
await p.reload(); await p.waitForTimeout(1000);
await p.click("#menuBtn"); await p.waitForTimeout(400);
const order = await p.evaluate(() => [...document.querySelectorAll("#menuPanel .guide-btn")].map((e) => e.id));
const i = order.indexOf("resetAppBtn");
ok("RESET APP below CLEAR BOOKMARKS, above REPORT AN ISSUE", i > 0 && order[i - 1] === "clearBookmarksBtn" && order[i + 1] === "issueBtn", order.join(","));
await p.click("#resetAppBtn"); await p.waitForTimeout(300);
const box = await p.evaluate(() => ({ shown: !document.getElementById("sheet").hidden, title: document.getElementById("sheetTitle").textContent, text: document.getElementById("sheetBody").textContent, btns: [...document.querySelectorAll("#sheetBody button")].map((x) => x.textContent) }));
ok("asks first: warning, backup hint, CANCEL and RESET", box.shown && /back to the way it was/.test(box.text) && /BACKUP SETTINGS/.test(box.text) && box.btns.join() === "CANCEL,RESET", JSON.stringify(box));
await p.click("#sheetBody [data-cancel]"); await p.waitForTimeout(300);
const kept = await p.evaluate(() => ({ sheet: document.getElementById("sheet").hidden, menu: !document.getElementById("menuPanel").hidden, vol: localStorage.getItem("ts.vol"), n: Object.keys(localStorage).filter((k) => k.startsWith("ts.")).length }));
ok("CANCEL: box closes, Settings still open, nothing changed", kept.sheet && kept.menu && kept.vol === "7" && kept.n >= 10, JSON.stringify(kept));
await p.click("#resetAppBtn"); await p.waitForTimeout(300);
await p.evaluate(async () => {
  const app = await import(document.querySelector('script[src*="app.js"]').src);
  const entry = app.rec.history[0];
  app.toggleBookmark(entry);
  app.scanner.playSearchFrom([entry],0,{autoplay:false});
});
await p.waitForTimeout(250);
await Promise.all([p.waitForEvent("load"), p.click("#sheetBody [data-reset]")]); await p.waitForTimeout(1200);
const after = await p.evaluate(() => ({ ts: Object.keys(localStorage).filter((k) => k.startsWith("ts.")).sort(), other: localStorage.getItem("other.app"), body: document.body.className, menu: !document.getElementById("menuPanel").hidden, vol: document.getElementById("volSlider").value, heads: document.querySelectorAll("#historyHead th").length }));
ok("RESET: every saved choice gone (only first-run defaults written again)", after.ts.every((k) => ["ts.keyStyle", "ts.vol", "ts.orient2", "ts.statsSince", "ts.stats", "ts.lastOpen"].includes(k) || /^ts\.stat/.test(k)), after.ts.join(","));
ok("RESET: first-install look (Backlight off keys, day, full volume, 5 history columns)", /keys-unlit/.test(after.body) && !/night/.test(after.body) && after.vol === "15" && after.heads === 5, JSON.stringify(after));
ok("RESET: opens on the main screen", !after.menu);
ok("RESET: other storage on the same address left alone", after.other === "keep");
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
