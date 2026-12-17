import { chromium } from "playwright"; // npm install playwright
// Tag and group keys in Select Talkgroups (lights, toggling, avoids) and the multi-select Tags/Groups filters in Search.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message)); p.on("console", m=>m.type()==="error"&&errs.push(m.text()));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
await p.click('[data-act="live"]');
for (let i=0;i<10;i++){ await p.waitForFunction(() => document.getElementById("lcd").classList.contains("lit"), null, { timeout: 15000 }); const n=await p.textContent("#tgname"); if(!/Ops/.test(n)) break; await p.waitForTimeout(3000);} 
await p.click('[data-act="avoid"]'); await p.waitForTimeout(300);
console.log("avoided:", await p.textContent("#tgname"), await p.textContent("#flags"));
await p.click('[data-act="select"]'); await p.waitForTimeout(500);
const sets = () => p.$$eval(".set-btn", bs=>bs.map(x=>`${x.querySelector("b").textContent}[${x.querySelector(".sys-led").className.split(" ")[1]} ${x.querySelector("span").textContent}]`).join("  "));
console.log(await sets());
const av = await p.$$eval(".tg-btn", bs=>bs.filter(x=>x.querySelector(".dot.avoid")).map(x=>x.textContent)); console.log("avoided btn", av);
// turn off two Operations talkgroups -> yellow
const ops = p.locator(".tg-btn", { hasText: "Ops 3" }); await ops.first().click();
await p.locator(".tg-btn", { hasText: "Ops 7" }).first().click(); await p.waitForTimeout(200);
console.log(await sets());
await p.locator(".tg-btn", { hasText: "Fire Dispatch" }).first().click(); await p.waitForTimeout(200); 
// press a set that includes the avoided tg twice
const avoidedSetIds = await p.evaluate(()=>[...document.querySelectorAll(".set-btn")].filter(b=>b.querySelector(".sys-led.some")).map(b=>b.dataset.set)); console.log("yellow sets", avoidedSetIds);
const redTag = await p.evaluate(()=>[...document.querySelectorAll(".set-btn")].find(b=>b.dataset.set.startsWith("tag:")&&b.dataset.set!=="tag:Fire Dispatch"&&b.querySelector(".sys-led.off"))?.dataset.set);
for (const id of [redTag,"tag:Operations"]) { for (let k=0;k<2;k++){ await p.click(`.set-btn[data-set="${id}"]`); await p.waitForTimeout(150); console.log(id, "press", k+1, await p.$eval(`.set-btn[data-set="${id}"]`, x=>x.querySelector(".sys-led").className+" "+x.querySelector("span").textContent)); } }
console.log("flags after:", await p.evaluate(()=>document.getElementById("flags").textContent)); await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
// search
await p.click('[data-act="search"]'); await p.waitForTimeout(2000); await p.click("#filterToggle"); await p.waitForTimeout(200); // open the folded filters
const st = () => p.textContent("#searchStatus");
const tagsCol = () => p.$$eval('#results tr[data-i]', r=>[...new Set(r.map(x=>x.cells[5]?.textContent))].join(", "));
console.log("open:", await st());
await p.click("#tagPick summary"); await p.waitForTimeout(200);
console.log("tag options:", await p.$$eval("#tagPick input", i=>i.map(x=>x.value)));
await p.check('#tagPick input[value="Fire Dispatch"]'); await p.check('#tagPick input[value="Law Dispatch"]'); await p.waitForTimeout(1200);
console.log("2 tags:", await p.textContent("#tagPick summary"), "|", await st(), "|", await tagsCol());

// 1.2.1: Groups sits right under Tags now, so the open Tags list covers it; tap elsewhere to close it.
await p.click("#searchPanel h2"); await p.waitForTimeout(200);
await p.click("#groupPick summary"); await p.waitForTimeout(200);
console.log("tag list closed?", !(await p.$eval("#tagPick", d=>d.open)));
await p.check('#groupPick input[value="Services"]'); await p.waitForTimeout(1200);
console.log("+group Services:", await p.textContent("#groupPick summary"), "|", await st(), "|", await tagsCol());
await p.click("#searchPanel h2"); await p.waitForTimeout(200);

await p.click("#searchReset"); await p.waitForTimeout(1200);
console.log("reset:", await p.textContent("#tagPick summary"), await p.textContent("#groupPick summary"), await st());
console.log(errs); await b.close();
