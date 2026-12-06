import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
const errs=[]; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type()==="error" && errs.push(m.text()));
const st = () => p.evaluate(() => ({ q: document.getElementById("queue").textContent, flags: document.getElementById("flags").textContent, now: [...document.querySelectorAll("#results tr.now")].map(r => r.dataset.i).join(","), live: document.querySelector('[data-act="live"] .led').className }));
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.click('[data-act="search"]'); await p.waitForTimeout(9000); // live feed off; ~2 calls arrive
const tr = p.locator('#results tr[data-i="2"]'); await tr.locator("td").nth(2).click(); await p.waitForTimeout(80); await tr.locator("td").nth(2).click(); await p.waitForTimeout(500);
console.log("double-tapped row 2", await st());
for (let i = 0; i < 8; i++) { await p.waitForTimeout(2500); console.log(i, await st()); }
// switch line keeps queue
const before = (await st()).q;
await p.click('#results tr[data-i="5"] button.play-btn'); await p.waitForTimeout(500); console.log("switched to row 5; queue before", before, "after", await st());
await p.click('[data-close="searchPanel"]');
for (let i = 0; i < 10; i++) { await p.waitForTimeout(3000); console.log("main", i, await st(), await p.textContent("#tgname")); }
console.log(errs); await b.close();
