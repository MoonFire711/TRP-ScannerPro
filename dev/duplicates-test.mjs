import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6500);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  p.on("dialog",d=>d.accept());
  const ready=()=>p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  const edit=async()=>{
    await p.tap('.keys [data-act="select"]');
    await p.click('.tg-btn[data-tg="metro:1001"]',{delay:800});
    await p.waitForSelector("#tgNameBox");
  };
  const done=async id=>{
    await p.tap('#sheet [data-'+id+']');
    await p.waitForFunction(()=>!history.state?.sheet);
    await p.tap('[data-close="selectPanel"]');
  };
  await edit();
  assert.equal(await p.locator("#preferTg").count(),0);
  await done("cancel");
  await p.tap("#menuBtn");
  assert.equal(await p.locator("label:has(#skipDuplicatesOpt)").innerText(),"Skip Duplicate Recordings");
  assert(!await p.isChecked("#skipDuplicatesOpt"));
  await p.check("#skipDuplicatesOpt");
  assert(await p.locator(".silent-setting:has(#skipDuplicatesOpt)").evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.tap('[data-close="menuPanel"]');
  await edit();
  await p.check("#preferTg");
  await done("save");
  await p.tap("#menuBtn");
  await p.tap("#backupRestoreBtn");
  const [download]=await Promise.all([p.waitForEvent("download"),p.tap("#backupBtn")]);
  const file=fs.readFileSync(await download.path());
  const {settings}=JSON.parse(file);
  assert.deepEqual(settings.preferredTgs,["metro:1001"]);
  assert.equal(settings.skipDuplicates,true);
  await p.evaluate(()=>localStorage.clear());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",{name:"backup.json",mimeType:"application/json",buffer:file})]);
  await ready();
  assert(await p.evaluate(()=>app.scanner.skipDuplicates && app.scanner.preferredTgs.has("metro:1001")));
  await p.tap('.keys [data-act="live"]');
  await p.evaluate(()=>{
    const s=app.scanner;
    s.player.play=()=>s.player.dispatchEvent(new Event("playing"));
    for (const tg of [2001,1001]) s.offer({path:"metro/test"+tg,record:{...app.rec.history[0].record,
      short_name:"metro",site:"North <East>",site_id:1,talkgroup:tg,srcList:[{src:1234}],patched_talkgroups:[],start_time_ms:Date.now()-6000,
      call_length_ms:tg===2001?5500:5000,encrypted:0}});
  });
  await p.waitForSelector("#history tr.duplicate");
  const iconColors = () => p.locator("#history tr[data-i]").evaluateAll(rows =>
    rows.map(row=>getComputedStyle(row.cells[0],"::before").color));
  assert.deepEqual(await iconColors(),["rgb(101, 227, 151)","rgb(180, 186, 194)"]);
  assert.equal(await p.evaluate(()=>app.scanner.current.entry.record.talkgroup),1001);
  await p.click("#history tr.duplicate",{delay:800});
  await p.waitForSelector("#sheet");
  assert.match(await p.innerText("#sheet"),/Skipped duplicate/);
  await p.evaluate(()=>history.back());
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#menuBtn");
  await p.tap('[data-close="menuPanel"]');
  await p.evaluate(()=>{
    const s=app.scanner;
    s.offer({path:"metro/south",record:{...s.current.entry.record,site_id:2,site:"South",
      start_time_ms:s.current.entry.record.start_time_ms+50}});
  });
  await p.waitForFunction(()=>document.querySelectorAll("#history tr.duplicate").length===2);
  assert.equal(await p.locator("#history tr.duplicate").count(),2);
  assert.deepEqual(await iconColors(),["rgb(101, 227, 151)","rgb(180, 186, 194)","rgb(180, 186, 194)"]);
  await p.click('#history tr.duplicate[data-i="1"]',{delay:800});
  await p.waitForSelector("#sheet");
  assert.match(await p.innerText("#sheet"),/Same talkgroup recorded at multiple sites/);
  assert.match(await p.innerText("#sheet"),/North <East>/);
  await p.evaluate(()=>history.back());
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#menuBtn");
  await p.tap("#performanceBtn");
  await p.waitForSelector("#perf-duplicates");
  assert.equal(await p.innerText("#perf-duplicates"),"2");
  await p.evaluate(()=>history.back());
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#duplicateSearchBtn");
  await p.waitForSelector("#results .play-btn");
  assert.equal(await p.locator("#results tr[data-i]").count(),2);
  assert.equal(await p.locator('#results tr[data-path="metro/test2001"]').count(),1);
  const badge = path => p.locator('#results tr[data-path="'+path+'"] td:first-child').evaluate(cell=>{
    const style = getComputedStyle(cell,"::before");
    return [style.content,style.color];
  });
  const gray = ['"⧉"',"rgb(180, 186, 194)"];
  assert.deepEqual(await badge("metro/south"),gray);
  assert.equal(await p.locator("#results .duplicate-winner").count(),0);
  await p.evaluate(()=>{
    const s=app.scanner;
    const winner=s.current.entry;
    window.late={path:"metro/late",record:{...winner.record,site:"West",site_id:3}};
    app.rec.queryCalls=async()=>({entries:[winner,s.duplicateCalls.get("metro/south"),late]});
  });
  await p.tap("#filterToggle");
  await p.tap("#searchReset");
  await p.waitForSelector('#results tr[data-path="metro/late"]');
  assert.deepEqual(await badge("metro/test1001"),['"⧉"',"rgb(101, 227, 151)"]);
  assert.deepEqual(await badge("metro/south"),gray);
  assert.equal((await badge("metro/late"))[0],"none");
  await p.evaluate(()=>app.scanner.offer(late));
  await p.waitForSelector('#results tr.duplicate[data-path="metro/late"]');
  assert.deepEqual(await badge("metro/late"),gray);
  await p.tap("#filterToggle");
  await p.tap('#results tr[data-path="metro/south"] .play-btn');
  await p.waitForFunction(()=>app.scanner.current?.entry.path==="metro/south");
  assert.deepEqual(await badge("metro/south"),gray);
  assert.deepEqual(errors,[]);
  console.log("PASS duplicate settings, preferred TG, restore, History, Call Details, diagnostics and Search");
} finally {await browser.close()}
