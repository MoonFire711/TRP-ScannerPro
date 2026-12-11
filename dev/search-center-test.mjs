import { chromium } from "playwright"; // npm install playwright
// Search: the line that starts playing is scrolled to the middle of the results, as the history does,
// including each newer line the run moves on to. Near the top it can't scroll further. It glides:
// quickly when a line is started, more slowly as the run moves on.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const off = () => p.evaluate(() => {
  const w = document.querySelector("#searchPanel .panel-body"), r = document.querySelector("#results tr.now");
  if (!r) return null;
  const head = w.querySelector("thead").offsetHeight, wb = w.getBoundingClientRect(), rb = r.getBoundingClientRect();
  return { i: Number(r.dataset.i), off: Math.round(rb.top + rb.height / 2 - (wb.top + head + (w.clientHeight - head) / 2)), top: w.scrollTop };
});
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1200);
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="30"]', { state:"attached", timeout:15000 });
await p.$eval("#searchPanel .panel-body", w => w.scrollTop = 1400); await p.waitForTimeout(200);
await p.$eval("#searchPanel .panel-body", w => w.scrollTop = document.querySelector('#results tr[data-i="25"]').offsetTop - 40); await p.waitForTimeout(200); // the line near the top
const top0 = await p.$eval("#searchPanel .panel-body", w => w.scrollTop);
await p.tap('#results tr[data-i="25"] button.play-btn');
const tops = await p.evaluate(async () => { const w = document.querySelector("#searchPanel .panel-body"), out = []; const t0 = performance.now();
  while (performance.now() - t0 < 600) { out.push([Math.round(performance.now() - t0), w.scrollTop]); await new Promise(r => requestAnimationFrame(r)); } return out; });
const end = tops.at(-1)[1], doneAt = tops.find(([, y]) => Math.abs(y - end) < 1)[0];
ok("start: glides, not a jump", tops.some(([, y]) => Math.abs(y - top0) > 5 && Math.abs(y - end) > 5), `from ${top0} to ${end}`);
ok("start: quick (done in under 450 ms)", doneAt < 450, `${doneAt} ms`);
await p.waitForTimeout(400);
let s = await off(); ok("started line centered", s && s.i === 25 && Math.abs(s.off) <= 4, JSON.stringify(s));
await p.waitForFunction(() => document.querySelector("#results tr.now")?.dataset.i === "24", null, { timeout: 15000, polling: "raf" });
const tops2 = await p.evaluate(async () => { const w = document.querySelector("#searchPanel .panel-body"), out = []; const t0 = performance.now();
  while (performance.now() - t0 < 1000) { out.push([Math.round(performance.now() - t0), w.scrollTop]); await new Promise(r => requestAnimationFrame(r)); } return out; });
const end2 = tops2.at(-1)[1], done2 = tops2.find(([, y]) => Math.abs(y - end2) < 1)[0];
ok("next call: slower glide (500-900 ms)", done2 > 500 && done2 < 900, `${done2} ms`);
s = await off(); ok("next line centered too", s && s.i === 24 && Math.abs(s.off) <= 4, JSON.stringify(s));
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(400);
await p.tap('#results tr[data-i="1"] button.play-btn'); await p.waitForTimeout(1000);
s = await off(); ok("near the top: list at the top", s && s.top === 0, JSON.stringify(s));
await p.tap('#results tr.now button.play-btn');
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
