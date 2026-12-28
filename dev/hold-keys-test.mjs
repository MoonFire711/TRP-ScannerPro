import { chromium } from "playwright";
// Long presses: REPLAY LAST +10, SELECT TG all on, AVOID clear; LIVE FEED amber while search results play with Search closed.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
await p.addInitScript(() => { window.__beeps = 0; const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__beeps++; return o.apply(this, a); }; });
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const hold = async (act, ms = 900) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); await p.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const now = () => p.evaluate(() => ({ name: document.getElementById("tgname").textContent, rec: document.getElementById("when").textContent, flags: document.getElementById("flags").textContent, toast: document.getElementById("toast").textContent, panel: !document.getElementById("selectPanel").hidden, live: document.querySelector('[data-act="live"] .led').className }));
await p.tap('[data-act="live"]');
for (let i = 0; i < 6; i++) { await p.waitForTimeout(3200); }
const hist = await p.$$eval("#history tr", r => r.map(x => x.cells[0].textContent + " " + x.cells[3].textContent));
console.log("played so far:", hist.length);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); // live off so the history stays put
const histRec = await p.$$eval("#history tr", r => r.map(x => x.cells[3].textContent));
await hold("replay"); let s = await now(); console.log("hold REPLAY:", s.name, s.rec, "| toast:", s.toast, "| expected line 11:", histRec[10] ?? histRec.at(-1));
await hold("replay"); s = await now(); console.log("hold REPLAY again:", s.name, s.rec, "| expected line 21 or oldest:", histRec[20] ?? histRec.at(-1));
let a = await p.evaluate(() => window.__beeps); await p.tap('[data-act="replay"]'); await p.waitForTimeout(300); console.log("tap REPLAY still works, beeps:", (await p.evaluate(() => window.__beeps)) - a, (await now()).name);
// SELECT TG: turn two off, then hold
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
await p.locator(".tg-btn").nth(0).click(); await p.locator(".tg-btn").nth(1).click();
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
await hold("select"); s = await now(); console.log("hold SELECT TG:", s.toast, "| panel opened?", s.panel);
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
console.log("after hold, systems:", await p.$$eval(".sys-head small", x => x.map(y => y.textContent).join(", ")));
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
// AVOID options clear all
await hold("avoid"); await p.click("[data-clear-avoids]"); s = await now(); console.log("hold AVOID:", s.toast);
// search: play a result then close search
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
await p.tap('[data-act="search"]'); await p.waitForTimeout(1500);
await p.locator('#results tr[data-i="8"] button.play-btn').click(); await p.waitForTimeout(600);
console.log("search open, playing result:", (await now()).live);
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(400);
console.log("search closed, results playing:", (await now()).live);
for (let i = 0; i < 14; i++) { await p.waitForTimeout(2500); const n = await now(); console.log(" t+" + (i+1)*2.5 + "s", n.live, n.name, n.rec); if (n.live === "led on") break; }
console.log(errs); await b.close();
