import { chromium } from "playwright"; // npm install playwright
// Search: filters fold under FILTER (folded each time Search opens, a count shows how many are set);
// the playing line adds System and moves Unit Names after Length.
// The SELECT TG light: red with every talkgroup on, yellow with some off while live is off, and no startup bar.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1200);
const light = () => p.$eval('[data-act="select"] .led', l => l.className);
ok("select light red with all on", (await light()) === "led off", await light());
ok("no startup talkgroup bar", !(await p.$("#tgAsk")));
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="2"]', { state:"attached", timeout:15000 });
ok("filters folded on open", await p.$eval("#searchForm", f => f.hidden));
ok("no count with no filters", await p.$eval("#filterCount", c => c.hidden));
const row = await p.$eval('#results tr[data-i="0"]', r => [...r.cells].map(c => c.textContent));
ok("still line: 6 cells, hh:mm", row.length === 6 && /^\d\d:\d\d$/.test(row[2]), row.join(" | "));
ok("header has no TGID", !(await p.$eval(".results thead", t => [...t.querySelectorAll("th")].map(x=>x.textContent))).includes("TGID"));
await p.tap('#results tr[data-i="0"] button.play-btn'); await p.waitForTimeout(1200);
const strip = await p.$eval('#results tr.now .strip-run span', s => s.textContent);
const fields = strip.trim().split(/\s{2,}/);
ok("playing line: date, time, TG name, system, length, unit names",
  /^(metro|county)$/.test(fields[3]) &&
  JSON.stringify(fields) === JSON.stringify([row[1], row[2], row[3], fields[3], row[5], row[4]]), strip);
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(500);
const back = await p.$eval('#results tr[data-i="0"]', r => [...r.cells].map(c => c.textContent));
ok("stopped line back to hh:mm", back.length === 6 && /^\d\d:\d\d$/.test(back[2]), back.join(" | "));
await p.click("#filterToggle"); await p.waitForTimeout(200);
ok("FILTER opens", !(await p.$eval("#searchForm", f => f.hidden)));
await p.check('input[name="emergency"]'); await p.fill('input[name="minLen"]', "2"); await p.waitForTimeout(300);
ok("count shows 2", (await p.textContent("#filterCount")) === "2" && !(await p.$eval("#filterCount", c => c.hidden)));
await p.click("#filterToggle"); await p.waitForTimeout(200);
ok("FILTER folds", await p.$eval("#searchForm", f => f.hidden));
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="search"]'); await p.waitForTimeout(500);
ok("folded again on reopen, count kept", (await p.$eval("#searchForm", f => f.hidden)) && (await p.textContent("#filterCount")) === "2");
await p.click("#filterToggle"); await p.click("#searchReset"); await p.waitForTimeout(300);
ok("RESET clears the count", await p.$eval("#filterCount", c => c.hidden));
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300);
await p.click('[data-act="select"]'); await p.waitForTimeout(500);
await p.locator(".tg-btn").first().click(); await p.waitForTimeout(200);
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
ok("select light yellow with one off and live off", (await light()) === "led some", await light());
await p.reload(); await p.waitForTimeout(1200);
ok("still yellow after reopening the app", (await light()) === "led some", await light());
const bx = await p.locator('[data-act="select"]').boundingBox(); await p.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(300);
ok("hold SELECT TG: red again", (await light()) === "led off", await light());
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
