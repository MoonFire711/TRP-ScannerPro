import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915} })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.click('[data-act="search"]'); await p.waitForTimeout(2000);
const st = () => p.textContent("#searchStatus");
console.log("open:", await st(), "| submit btn:", await p.locator('#searchForm button[type=submit]').count());
await p.selectOption('#searchForm [name=system]', 'metro'); await p.waitForTimeout(1200);
console.log("metro:", await st(), "| tg options:", await p.$$eval('#searchForm [name=talkgroup] option', o=>o.map(x=>x.textContent)));
await p.selectOption('#searchForm [name=talkgroup]', '2001'); await p.waitForTimeout(1200);
console.log("tg 2001:", await st(), await p.$$eval('#results tr', r=>[...new Set(r.map(x=>x.cells[5]?.textContent))]));
await p.fill('#searchForm [name=minLen]', '5'); await p.waitForTimeout(300); console.log("typing (before debounce):", await st());
await p.waitForTimeout(1500); console.log("minLen 5:", await st());
await p.click('#searchReset'); await p.waitForTimeout(1500); console.log("reset:", await st());
console.log(errs); await b.close();
