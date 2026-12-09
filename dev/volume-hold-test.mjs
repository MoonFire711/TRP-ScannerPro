import { chromium } from "playwright";
// VOL keys: a tap is one step, a hold repeats after 0.4 s until let go or at 0/15 (mouse and touch).
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const v = () => p.evaluate(() => Number(localStorage.getItem("ts.vol") ?? 12));
const box = async (act) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); return { x: bx.x+bx.width/2, y: bx.y+bx.height/2 }; };
console.log("start", await v());
await p.tap('[data-act="volDown"]'); await p.waitForTimeout(200); console.log("tap VOL−:", await v());
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(200); console.log("tap VOL+:", await v());
// mouse hold
let c = await box("volDown"); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(300); console.log("held 0.3 s (no repeat yet):", await v());
await p.waitForTimeout(400); console.log("held 0.7 s:", await v()); await p.waitForTimeout(400); const mid = await v(); await p.mouse.up(); await p.waitForTimeout(400); console.log("held 1.1 s then released:", mid, "after release:", await v());
await p.mouse.down(); await p.waitForTimeout(2500); await p.mouse.up(); await p.waitForTimeout(300); console.log("held to the bottom:", await v());
// touch hold via CDP
const cdp = await ctx.newCDPSession(p);
c = await box("volUp");
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c.x, y: c.y }] });
await p.waitForTimeout(1000);
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(300);
console.log("touch hold 1 s on VOL+:", await v());
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c.x, y: c.y }] });
await p.waitForTimeout(3000);
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(300);
console.log("touch hold to the top:", await v(), "| display:", await p.textContent("#vol"));
console.log(errs); await b.close();
