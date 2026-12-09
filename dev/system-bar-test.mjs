import { chromium } from "playwright"; // npm install playwright
// A tap anywhere on a system bar (but ON/OFF) folds it, silently; ON and OFF still work and beep.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
await p.addInitScript(() => { window.__beeps = 0; const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__beeps++; return o.apply(this, a); }; });
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1200);
await p.click('[data-act="select"]'); await p.waitForTimeout(400);
const shut = () => p.$eval('.sys-block:has([data-chev="county"])', x=>x.classList.contains("shut"));
const n = () => p.evaluate(() => window.__beeps);
const head = '.sys-block:has([data-chev="county"]) .sys-head';
for (const [what, sel, pos] of [["name", head+" h3", null], ["count text", head+" h3 small", null], ["light", head+" .sys-led", null], ["gray background", head, {x: 300, y: 6}], ["chevron", head+" .chev", null]]) {
  const a = await n(); await p.click(sel, pos ? { position: pos } : {}); await p.waitForTimeout(150);
  console.log(what, "-> shut:", await shut(), "beeps:", (await n()) - a);
}
const before = await shut();
let a = await n(); await p.click(head+" [data-sys-off]"); await p.waitForTimeout(150);
console.log("OFF -> shut unchanged:", (await shut()) === before, "count:", await p.$eval(head+" small", x=>x.textContent), "beeps:", (await n()) - a);
await p.click(head+" [data-sys-on]"); await p.waitForTimeout(150);
console.log("ON -> count:", await p.$eval(head+" small", x=>x.textContent), "shut unchanged:", (await shut()) === before);
console.log(errs); await b.close();
