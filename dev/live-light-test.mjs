import { chromium } from "playwright";
// LIVE FEED light: green, amber while PAUSE stacks calls, green again after.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const L = () => p.evaluate(() => ({ live: document.querySelector('[data-act="live"] .led').className, pause: document.querySelector('[data-act="pause"] .led').className, q: document.getElementById("queue").textContent, color: getComputedStyle(document.querySelector('[data-act="live"] .led')).backgroundColor }));
console.log("start (live off):", await L());
await p.tap('[data-act="live"]'); await p.waitForTimeout(500); console.log("live on:", await L());
await p.tap('[data-act="pause"]'); await p.waitForTimeout(7000); console.log("paused 7 s:", await L());

await p.tap('[data-act="pause"]'); await p.waitForTimeout(300); console.log("unpaused:", await L());
await p.tap('[data-act="live"]'); await p.tap('[data-act="pause"]'); await p.waitForTimeout(300); console.log("live off + paused:", await L());
await p.tap('[data-act="pause"]');
console.log(errs); await b.close();
