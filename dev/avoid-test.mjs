import { chromium } from "playwright"; // npm install playwright
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 } })).newPage();
const errs=[]; p.on("pageerror", e => errs.push(e.message));
const flags = () => p.textContent("#flags");
await p.goto((process.env.URL ?? "http://localhost:8099/")); await p.waitForTimeout(800);
await p.click('[data-act="live"]');
await p.waitForFunction(() => document.getElementById("lcd").classList.contains("lit"), null, { timeout: 15000 });
await p.click('[data-act="avoid"]'); await p.waitForTimeout(6000);
await p.waitForFunction(() => document.getElementById("lcd").classList.contains("lit"), null, { timeout: 15000 });
await p.click('[data-act="avoid"]'); await p.waitForTimeout(300);
console.log("after 2 avoids:", await flags());
const box = await p.locator('[data-act="avoid"]').boundingBox();
await p.mouse.move(box.x + box.width/2, box.y + box.height/2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(300);
console.log("after long press:", await flags(), "| toast:", await p.textContent("#toast"));
await p.click('[data-act="search"]'); await p.waitForTimeout(800);
console.log("search Q:", await p.textContent("#searchQueue"), "main Q:", await p.textContent("#queue"));
await p.screenshot({ path: "./searchq.png" });
console.log(errs); await b.close();
