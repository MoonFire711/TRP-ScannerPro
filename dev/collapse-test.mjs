import { chromium } from "playwright"; // npm install playwright
// Folding systems away in Select Talkgroups: the chevron, the filter showing every match, remembered after a reload.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
const p = await ctx.newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1500);
await p.click('[data-act="select"]'); await p.waitForTimeout(500);
const st = () => p.$$eval(".sys-block", bs=>bs.map(x=>x.querySelector("h3").firstChild.textContent+":"+(x.classList.contains("shut")?"shut":"open")+":"+x.querySelectorAll(".tg-btn").length).join(" | "));
console.log("start:", await st());
await p.click('.chev[data-chev="county"]'); await p.waitForTimeout(200);
console.log("county folded:", await st());
await p.evaluate(()=>document.getElementById("tgList").scrollTop=0); await p.waitForTimeout(100);

await p.fill("#tgFilter","Ops 1"); await p.waitForTimeout(200); console.log("filtering:", await st());
await p.fill("#tgFilter",""); await p.waitForTimeout(200);
await p.click('[data-close="selectPanel"]'); await p.reload(); await p.waitForTimeout(1200);
await p.click('[data-act="select"]'); await p.waitForTimeout(500);
console.log("after reload:", await st());
await p.click('.sys-block.shut [data-sys-off]'); await p.waitForTimeout(200);
console.log("OFF on folded county:", await p.$eval('.sys-block.shut small', x=>x.textContent));
await p.click('.sys-block.shut [data-sys-on]'); await p.waitForTimeout(200);
await p.click('.chev[data-chev="county"]'); await p.waitForTimeout(200); console.log("unfolded:", await st());
console.log(errs); await b.close();
