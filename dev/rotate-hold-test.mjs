import { chromium } from "playwright";
// Holding ROTATE cycles the key styles; a tap still rotates.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const hold = async (act, ms = 900) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); await p.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const st = () => p.evaluate(() => ({ body: document.body.className, label: document.querySelector('[data-act="orient"]').textContent, toast: document.getElementById("toast").textContent, saved: localStorage.getItem("ts.keyStyle") }));
console.log("start", await st());
for (let i = 0; i < 9; i++) { await hold("orient"); const s = await st(); console.log("hold", i+1, s.body, "|", s.label, "|", s.toast, "| saved", s.saved); }
await p.tap('[data-act="orient"]'); await p.waitForTimeout(300); console.log("tap rotates:", (await st()).label, (await st()).body);
await p.reload(); await p.waitForTimeout(600); console.log("after reload:", (await st()).body);
await p.click("#menuBtn"); console.log("menu shows:", await p.$eval("#keyStyleOpt", s=>s.value));
console.log(errs); await b.close();
