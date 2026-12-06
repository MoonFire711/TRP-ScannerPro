import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, deviceScaleFactor:2, reducedMotion:"reduce" })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.click('[data-act="search"]'); await p.waitForTimeout(2500);
const w0 = await p.evaluate(()=>document.getElementById("results").scrollWidth);
await p.click('#results tr[data-i="3"] button.play-btn'); await p.waitForTimeout(500);
const tx = () => p.evaluate(()=>{const r=document.querySelector("#results .strip-run"); return r && [r.textContent.slice(0,60), getComputedStyle(r).transform, document.getElementById("results").scrollWidth]});
console.log("w0", w0, "t0", await tx()); await p.locator('#results tr.now').screenshot({path:"./strip1.png"});
await p.waitForTimeout(3000); console.log("t3", await tx()); await p.locator('#results tr.now').screenshot({path:"./strip2.png"});
await p.screenshot({path:"./strip-full.png"});
await p.waitForTimeout(4000);
console.log("later:", await p.evaluate(()=>({now:[...document.querySelectorAll("#results tr.now")].map(r=>r.dataset.i), strips:document.querySelectorAll("#results .strip").length, row3:document.querySelector('#results tr[data-i="3"]').cells.length})));
console.log(errs); await b.close();
