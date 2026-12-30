import { chromium } from "playwright"; // npm install playwright
// Search > COLUMNS: the default lines match the old look; ticking, drag handles ordering, the 5-field cap on
// the still line, DEFAULTS, the scroll speed, saving across a reload, ✕/back returning to Search,
// Unit names, and ■ turning PAUSE on while LIVE FEED and the queue carry on.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const heads = () => p.$$eval("#resultsHead th", t => t.slice(1).map(x => x.textContent));
const ticked = (list) => p.$$eval(`#${list}Cols .col-row.on`, r => r.map(x => x.dataset.id));
const row = (list, id) => `#${list}Cols .col-row[data-id="${id}"]`;
const openCols = async () => { await p.click("#columnsBtn"); await p.waitForTimeout(200); };
const closeCols = async () => { await p.click('[data-close="columnsPanel"]'); await p.waitForTimeout(400); };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1200);
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="2"]', { state:"attached", timeout:15000 });
ok("default headings", (await heads()).join() === "Date,Time,TG Name,Unit names,Dur", (await heads()).join());
const nameCells = await p.evaluate(async()=>{
  const url = document.querySelector('script[src*="app.js"]').src;
  const {COL,cellHtml} = await import(url.replace("app.js","search.js"));
  return [undefined, "", "  ", "Dispatch"].map(talkgroup_tag=>{
    const r={short_name:"metro",talkgroup:987654,talkgroup_tag};
    return [COL.name.get(r),cellHtml(COL.name,r)];
  });
});
ok("TG Name uses the numeric TGID when unnamed",nameCells.every(([text,html],i)=>
  text===(i===3?"Dispatch":"987654") && text===html),JSON.stringify(nameCells));
await openCols();
ok("COLUMNS opens over Search", !(await p.$eval("#columnsPanel", x => x.hidden)) && await p.$eval("#searchPanel", x => x.hidden));
for (const list of ["still","strip"]) {
  const ids = await p.$$eval("#"+list+"Cols .col-row", rows => rows.map(r=>r.dataset.id).join());
  ok(list+" column order", ids === (list === "still" ? "date,time,name,unitNames,len,system" : "date,time,name,system,len,unitNames") + ",units,site,type,voice,tg,callNum,desc,transcript,tag,group,signal,freq,emergency,quality,badFrames,lostFrames,size,bookmark,timeSec", ids);
}
ok("still defaults", (await ticked("still")).join() === "date,time,name,unitNames,len");
ok("strip defaults", (await ticked("strip")).join() === "date,time,name,system,len,unitNames");
ok("still count 5 of 5", (await p.textContent("#stillCount")) === "5 of 5");
ok("6th still field disabled", await p.$eval(row("still","tg") + " input", i => i.disabled));
ok("NORMAL speed selected", await p.$eval('[data-speed="normal"]', k => k.classList.contains("sel")));
// still: drop Date, add TG, move TG to the front
await p.click(row("still","date") + " input");
await p.click(row("still","tg") + " input");
for (let i = 0; i < 4; i++) await p.locator(row("still","tg") + " .order-handle").press("ArrowUp");
ok("still reordered", (await ticked("still")).join() === "tg,time,name,unitNames,len", (await ticked("still")).join());
await p.locator(row("still","tg")+" .order-handle").press("ArrowUp");
ok("first handle stays at the top", (await ticked("still"))[0] === "tg");
// strip: add frequency and units, move units above system
await p.click(row("strip","freq") + " input"); await p.click(row("strip","units") + " input");
for (let i = 0; i < 4; i++) await p.locator(row("strip","units") + " .order-handle").press("ArrowUp");
ok("strip reordered", (await ticked("strip")).join() === "date,time,name,units,system,len,unitNames,freq", (await ticked("strip")).join());
await p.click('[data-speed="fast"]');
await closeCols();
ok("✕ returns to Search", !(await p.$eval("#searchPanel", x => x.hidden)) && await p.$eval("#columnsPanel", x => x.hidden));
ok("new headings", (await heads()).join() === "TGID,Time,TG Name,Unit names,Dur", (await heads()).join());
const cells = await p.$eval('#results tr[data-i="0"]', r => [...r.cells].slice(1).map(c => c.textContent));
ok("still cells follow", /^\d+$/.test(cells[0]) && /^\d\d:\d\d$/.test(cells[1]), cells.join(" | "));
await p.tap('#results tr[data-i="0"] button.play-btn'); await p.waitForTimeout(1200);
const strip = await p.$eval('#results tr.now .strip-run span', s => s.textContent);
ok("strip has units then system, two spaces between fields, ends in MHz", /U: \d+.*  (metro|county)  /.test(strip) && !/\S   \S/.test(strip) && /\d+\.\d{4,5} MHz$/.test(strip.trim()), strip);
const speed = await p.$eval('#results tr.now .strip-run', r => { const a = r.getAnimations()[0]; const w = r.firstElementChild.offsetWidth; return w / (a.effect.getTiming().duration / 1000); });
ok("fast is 75 px/s", Math.abs(speed - 75) < 1, speed.toFixed(1));
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(300);
// saved across a reload
await p.reload(); await p.waitForTimeout(1200);
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="2"]', { state:"attached", timeout:15000 });
ok("kept after reload", (await heads()).join() === "TGID,Time,TG Name,Unit names,Dur", (await heads()).join());
await openCols();
ok("FAST kept", await p.$eval('[data-speed="fast"]', k => k.classList.contains("sel")));
await p.goBack(); await p.waitForTimeout(400);
ok("back returns to Search", !(await p.$eval("#searchPanel", x => x.hidden)) && await p.$eval("#columnsPanel", x => x.hidden));
await openCols();
await p.click('[data-col-defaults="still"]'); await p.click('[data-col-defaults="strip"]'); await p.click('[data-speed="normal"]');
ok("DEFAULTS restore", (await ticked("still")).join() === "date,time,name,unitNames,len" && (await ticked("strip")).join() === "date,time,name,system,len,unitNames");
ok("a line keeps one field", await (async () => { for (const id of ["date","time","len","system","name"]) await p.click(row("strip",id) + " input"); return (await ticked("strip")).join() === "unitNames" && await p.$eval(row("strip","unitNames") + " input", i => i.disabled); })());
await p.click('[data-col-defaults="strip"]');
ok("defaults leave nothing saved", await p.evaluate(() => localStorage.getItem("ts.cols.still") === null && localStorage.getItem("ts.cols.strip") === null));
await closeCols();
await p.tap('#results tr[data-i="0"] button.play-btn'); await p.waitForTimeout(1200);
const speed2 = await p.$eval('#results tr.now .strip-run', r => { const a = r.getAnimations()[0]; const w = r.firstElementChild.offsetWidth; return w / (a.effect.getTiming().duration / 1000); });
ok("normal is 50 px/s", Math.abs(speed2 - 50) < 1, speed2.toFixed(1));
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(400);
ok("■ with LIVE FEED off: no PAUSE (1.2.0)", (await p.$eval('[data-act="pause"] .led', l => l.className)) === "led off");
// Unit names: the radio aliases, as under TGID on the display

await p.tap('#results tr[data-i="6"] button.play-btn'); await p.waitForTimeout(1200); // an older line, so the run lasts
const strip3 = await p.$eval('#results tr.now .strip-run span', s => s.textContent);
ok("strip has unit names", /Unit 12/.test(strip3), strip3);
ok("LIVE FEED stays off while search plays (1.2.0)", (await p.$eval('[data-act="live"] .led', l => l.className)) === "led some searching" && (await p.textContent("#searchLive")) === "Live Feed Off");
// The first LIVE FEED tap starts collecting calls. The second exits Search playback.
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
ok("LIVE FEED starts collecting during Search", /SEARCH/.test(await p.textContent("#flags")));
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
ok("Second LIVE FEED tap ends Search", !/SEARCH/.test(await p.textContent("#flags")));
await p.click('[data-act="search"]');
await p.tap('#results tr[data-i="6"] button.play-btn');
await p.waitForSelector("#results tr.now");
ok("LIVE FEED on: new Search run playing", (await p.textContent("#searchLive")) === "Live Feed On" && !!(await p.$("#results tr.now")));
// Wait for a queued call, without aiming the tap at a fixed track transition.
await p.waitForFunction(() => parseInt(document.getElementById("searchQueue").textContent.slice(2)) > 0);
const q0 = Number((await p.textContent("#searchQueue")).slice(2));
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(500);
const led = (a) => p.$eval(`[data-act="${a}"] .led`, l => l.className);
ok("■ turns PAUSE on", (await led("pause")) === "led on", await led("pause"));
ok("■ keeps LIVE FEED on", (await led("live")) !== "led off", await led("live"));
ok("■ keeps the queue", Number((await p.textContent("#searchQueue")).slice(2)) >= q0 && q0 > 0, `before ${q0}, after ${await p.textContent("#searchQueue")}`);
await p.waitForFunction((before) => parseInt(document.getElementById("searchQueue").textContent.slice(2)) > before, q0, { timeout: 10000 });
ok("nothing plays after ■, queue keeps building", !(await p.$("#results tr.now")) && Number((await p.textContent("#searchQueue")).slice(2)) > q0, await p.textContent("#searchQueue"));
await p.tap('#results tr[data-i="3"] button.play-btn'); await p.waitForTimeout(800);
ok("starting another line turns PAUSE off", (await led("pause")) === "led off" && !!(await p.$("#results tr.now")), await led("pause"));
await p.tap('#results tr.now button.play-btn'); await p.waitForTimeout(300);
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(400);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(800);
ok("PAUSE off plays the queue", (await led("pause")) === "led off" && /LIVE/.test(await p.textContent("#flags")), await p.textContent("#flags"));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
