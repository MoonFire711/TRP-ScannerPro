// Local mock. Optionally substitute a known silent M4A without adding it to the repo.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:700},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6500);
  const errors = [], gets = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/calls/**",async route=>{
    const path = new URL(route.request().url()).pathname;
    if (route.request().method()==="GET") gets.push(path);
    if (!path.includes("/quiet")) return route.continue();
    if (process.env.SILENT_FILE) return route.fulfill({path:process.env.SILENT_FILE,contentType:"audio/mp4"});
    const wav = await (await route.fetch()).body();
    assert.equal(wav.toString("ascii",36,40),"data");
    wav.fill(0,44);
    return route.fulfill({body:wav,contentType:"audio/wav"});
  });
  const ready = ()=>p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  await p.evaluate(()=>{
    localStorage.setItem("ts.keyOrder",JSON.stringify(["live","pause","select","search","mark","sleep","scanLists","stats","avoid","replay","skip","orient"]));
    localStorage.setItem("ts.tgBacklights",JSON.stringify({"metro:2001":"red"}));
    localStorage.setItem("ts.alertTgs",JSON.stringify({"metro:2001":"chirp"}));
  });
  await p.reload();
  await ready();
  await p.tap("#menuBtn");
  assert.ok(await p.isChecked("#skipSilentOpt"));
  assert.ok(await p.locator(".silent-setting:has(#skipSilentOpt)").evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.tap('[data-close="menuPanel"]');
  await p.tap('[data-act="live"]');
  await p.evaluate(()=>{
    const s=app.scanner;
    window.example=(id,quiet=true)=>({path:"metro/"+(quiet?"quiet":"normal")+id,record:{
      ...app.rec.history[0].record,short_name:"metro",talkgroup:quiet?2001:1001,encrypted:0,
      start_time_ms:Date.now()+id*1000,stop_time_ms:Date.now()+id*1000+3000,call_length:3}});
    window.played=[];
    s.player.addEventListener("playing",()=>played.push(s.current.entry.path));
    s.offer(example(1));
    s.offer(example(2));
    s.offer(example(3,false));
  });
  await p.waitForFunction(()=>window.played.length>0);
  assert.deepEqual(await p.evaluate(()=>[played,app.scanner.played.map(e=>e.path),app.scanner.silentCalls.size]),
    [["metro/normal3"],["metro/normal3"],2]);
  assert.equal(gets.length,3);
  assert.equal(await p.getAttribute("#lcd","data-backlight"),null);
  await p.evaluate(()=>app.scanner.skip());
  await p.locator('[data-act="stats"]').click({delay:750});
  assert.match(await p.innerText("#sheetBody"),/Silent Calls Skipped\s+2/);
  assert.match(await p.innerText("#sheetBody"),/Calls heard\s+1/);
  await p.tap("#sheet [data-done]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.tap("#menuBtn");
  await p.tap("#silentSearchBtn");
  await p.waitForSelector("#results tr");
  assert.equal(await p.innerText("#searchStatus"),"2 confirmed silent calls");
  assert.equal(await p.locator("#results tr").first().getAttribute("data-path"),"metro/quiet2");
  assert.equal(gets.length,3);
  await p.locator("#results tr td").nth(2).click({delay:750});
  await p.tap("#sheet [data-call-details]");
  assert.match(await p.innerText("#sheetBody"),/Digital Silence/);
  await p.tap("[data-close-details]");
  await p.waitForFunction(()=>!history.state?.sheet);
  assert.ok(await p.isDisabled("#autoplay"));
  const beforePlay=gets.length;
  await p.tap('#results tr[data-i="1"] .play-btn');
  await p.waitForFunction(()=>played.includes("metro/quiet1"));
  await p.waitForFunction(()=>app.scanner.current===null);
  assert.deepEqual(await p.evaluate(()=>played),["metro/normal3","metro/quiet1"]);
  assert.equal(gets.length,beforePlay+1);
  await p.tap("#filterToggle");
  // A scan can contain more paths than the persistent recent list.
  await p.evaluate(()=>{
    app.scanner.lastSilentScan = new Map([["metro/quiet8",example(8)]]);
    app.rec.queryCalls = async () => ({entries:[example(8),example(7,false),example(6),example(5,false),example(1)]});
  });
  const beforeSearch = gets.length;
  await p.uncheck('[name="silent"]');
  await p.waitForFunction(()=>document.querySelectorAll("#results tr").length>2);
  const paths = () => p.locator("#results tr").evaluateAll(rows=>rows.map(r=>r.dataset.path).sort());
  assert.deepEqual(await paths(),["metro/normal5","metro/normal7","metro/quiet6"]);
  assert.equal(gets.length,beforeSearch);
  assert.ok(await p.isChecked("#autoplay"));
  await p.tap("#filterToggle");
  await p.tap('#results tr[data-path="metro/normal5"] .play-btn');
  await p.waitForFunction(()=>played.includes("metro/normal5"));
  await p.evaluate(()=>app.scanner.skip());
  await p.waitForFunction(()=>played.includes("metro/normal7"));
  assert.equal(await p.evaluate(()=>played.includes("metro/quiet6")),false);
  await p.waitForFunction(()=>document.querySelectorAll("#results tr").length===2);
  assert.deepEqual(await paths(),["metro/normal5","metro/normal7"]);
  assert.match(await p.innerText("#searchStatus"),/^2 results/);
  await p.evaluate(()=>app.scanner.skip());
  await p.tap('[data-close="searchPanel"]');
  await p.tap("#menuBtn");
  await p.uncheck("#skipSilentOpt");
  await p.tap('[data-close="menuPanel"]');
  await p.tap('[data-act="search"]');
  await p.waitForFunction(()=>document.querySelectorAll("#results tr").length===5);
  assert.equal((await paths()).filter(path=>path.includes("quiet")).length,3);
  await p.tap('[data-close="searchPanel"]');
  await p.tap("#menuBtn");
  await p.click("#backupRestoreBtn");
  const [download] = await Promise.all([p.waitForEvent("download"),p.tap("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const file=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
  assert.equal(file.settings.skipSilent,false);
  assert.ok(!("silentCalls" in file.settings));
  await p.evaluate(()=>app.scanner.offer(example(4)));
  await p.waitForFunction(()=>played.includes("metro/quiet4"));
  await p.check("#skipSilentOpt");
  p.on("dialog",d=>d.accept());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",await download.path())]);
  await ready();
  assert.equal(await p.evaluate(()=>app.scanner.skipSilent),false);
  assert.equal(await p.evaluate(()=>app.scanner.silentCalls.size),4);
  assert.deepEqual(errors,[]);
  console.log("PASS automatic skip, history, stats, manual playback, Search, off, backup and restore");
} finally {await browser.close()}
