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
      short_name:"metro",talkgroup:tg,srcList:[{src:1234}],patched_talkgroups:[],start_time_ms:Date.now()-6000,
      call_length_ms:tg===2001?5500:5000,encrypted:0}});
  });
  await p.waitForSelector("#history tr.duplicate");
  assert.equal(await p.evaluate(()=>app.scanner.current.entry.record.talkgroup),1001);
  await p.click("#history tr.duplicate",{delay:800});
  await p.waitForSelector("#sheet");
  assert.match(await p.innerText("#sheet"),/Skipped duplicate/);
  await p.evaluate(()=>history.back());
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#menuBtn");
  await p.tap("#performanceBtn");
  await p.waitForSelector("#perf-duplicates");
  assert.equal(await p.innerText("#perf-duplicates"),"1");
  await p.evaluate(()=>history.back());
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#duplicateSearchBtn");
  await p.waitForSelector("#results .play-btn");
  assert.equal(await p.locator("#results tr[data-i]").count(),1);
  assert.equal(await p.locator("#results tr[data-i]").first().getAttribute("data-path"),"metro/test2001");
  await p.tap("#results .play-btn");
  await p.waitForFunction(()=>app.scanner.current?.entry.path==="metro/test2001");
  assert.deepEqual(errors,[]);
  console.log("PASS duplicate settings, preferred TG, restore, History, Call Details, diagnostics and Search");
} finally {await browser.close()}
