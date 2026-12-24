import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915} })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.click('[data-act="search"]'); await p.waitForTimeout(2000); await p.click("#filterToggle"); await p.waitForTimeout(200); // open the folded filters
const st = () => p.textContent("#searchStatus");
console.log("open:", await st(), "| submit btn:", await p.locator('#searchForm button[type=submit]').count());
await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(1200);
console.log("metro:", await st(), "| tg options:", await p.$$eval('#tgPick label', o=>o.map(x=>x.textContent.trim())));
await p.click('#tgPick summary'); await p.check('#tgPick input[value="2001"]'); await p.waitForTimeout(1200);
console.log("tg 2001:", await st(), await p.$$eval('#results tr', r=>[...new Set(r.map(x=>x.dataset.strip?.split("   ").at(-1)))]));
await p.check('#tgPick input[value="1001"]'); await p.waitForTimeout(1200);
console.log("tg 2001+1001:", await p.textContent('#tgPick summary'), "|", await st(), await p.$$eval('#results tr', r=>[...new Set(r.map(x=>x.dataset.strip?.split("   ").at(-1)))]));
await p.uncheck('#tgPick input[value="1001"]'); await p.click('#searchPanel h2'); await p.waitForTimeout(1200);
await p.fill('#searchForm [name=minLen]', '5'); await p.waitForTimeout(300); console.log("typing (before debounce):", await st());
await p.waitForTimeout(1500); console.log("minLen 5:", await st());
await p.click('#searchReset'); await p.waitForTimeout(1500); console.log("reset:", await st());
console.log(errs); await b.close();
