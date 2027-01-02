// Run with the mock recorder and EVERY=9999999.
import fs from "node:fs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({executablePath:process.env.CHROME});
try {
  const p = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("dialog", d=>d.accept());
  p.on("pageerror", e => {errors.push(e.message);console.error(e.message);});
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    const r = app.rec.history[0].record;
    window.rows = ["dec","lock","mix","clear"].map((path,i)=>({path,record:{...r,short_name:"metro",
      start_time_ms:Date.now()-i*1000,talkgroup:1500,encrypted:i!==3,decrypted:i===0,algid:84,key_id:77,
      call_length_ms:i===1?0:3000,call_length:i===1?0:3}}));
    app.rec.queryCalls = async()=>({entries:rows});
  });
  const close = async id=>{
    await p.tap('[data-close="'+id+'"]');
    await p.waitForSelector("#"+id,{state:"hidden"});
  };
  const result = names=>p.waitForFunction(want=>[...document.querySelectorAll("#results tr")]
    .map(r=>r.dataset.path).join(",")===want,names);
  const filter = '[name="encryption"]';
  const normal = async()=>{
    await p.tap('[data-act="search"]');
    await result("dec,mix,clear");
    await p.tap("#filterToggle");
    assert.equal(await p.isVisible(filter),false);
    assert.equal(await p.inputValue(filter),"");
  };
  await normal();
  await close("searchPanel");
  await p.tap("#menuBtn");
  await p.tap("#encryptionOptionsBtn");
  if (process.env.SHOTS) await p.screenshot({path:"controls.png"});
  await p.uncheck('[data-encryption="playDecrypted"]');
  await p.check('[data-encryption="showSkipped"]');
  await p.check('[data-encryption="showNoAudio"]');
  await p.selectOption('[data-encryption="limit"]',"10");
  const saved = await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.encryption")));
  assert.equal(saved.limit,10);
  await p.tap("#panelEncryptionSearch");
  await result("dec,lock,mix");
  await p.tap("#filterToggle");
  assert.equal(await p.inputValue(filter),"encrypted");
  assert(await p.isVisible(filter));
  if (process.env.SHOTS) await p.screenshot({path:"filter.png"});
  assert(await p.evaluate(()=>document.querySelector("#searchForm").scrollWidth<=document.querySelector("#searchForm").clientWidth+1));
  for (const [value,names] of [["all","dec,lock,mix,clear"],["clear","clear"],["DEC","dec"],["MIX","mix"],["unavailable","lock"]]) {
    await p.selectOption(filter,value);
    await result(names);
  }
  await p.tap("#saveFilters");
  await p.fill("#presetName","Unavailable calls");
  await p.tap("#savePreset");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#filterToggle");
  await p.tap("#results .no-audio");
  assert.match(await p.innerText("#sheetBody"),/Algorithm ID\s*84/);
  assert.equal(await p.locator("#sheetBody [data-download]").count(),0);
  await p.tap("[data-close-details]");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await close("searchPanel");
  if (await p.isVisible("#menuPanel")) await close("menuPanel");
  await normal();
  await p.tap("#savedBtn");
  await p.tap("[data-load]");
  await result("lock");
  await p.tap("#filterToggle");
  assert.equal(await p.isVisible(filter),false);
  assert.match(await p.innerText("#searchStatus"), /Encrypted without audio/);
  await close("searchPanel");
  await p.tap("#menuBtn");
  await p.tap("#backupRestoreBtn");
  const [download] = await Promise.all([p.waitForEvent("download"),p.tap("#backupBtn")]);
  const backup = JSON.parse(fs.readFileSync(await download.path(),"utf8"));
  assert.deepEqual(backup.settings.encryption,saved);
  await p.tap("#sheet [data-cancel]");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#encryptionSearchBtn");
  await result("dec,lock,mix");
  await p.tap("#filterToggle");
  assert(await p.isVisible(filter));
  await p.tap("#searchReset");
  await result("dec,mix,clear");
  assert.equal(await p.inputValue(filter),"");
  await close("searchPanel");
  await p.tap('[data-act="live"]');
  await p.evaluate(()=>{
    const s = app.scanner;
    s.player.play=()=>s.player.dispatchEvent(new Event("playing"));
    s.player.stop=()=>0;
    rows.slice(0,3).forEach(e=>s.offer(e));
    app.draw();
  });
  assert.equal(await p.locator("#history .encryption-skip").count(),2);
  assert.equal(await p.evaluate(()=>app.scanner.waitingCount),0);
  assert.match(await p.innerText("#flags"),/MIX/);
  await p.tap('#history tr[data-i="1"]');
  await p.tap('#history tr[data-i="1"]');
  assert.equal(await p.evaluate(()=>app.scanner.current.entry.path),"mix");
  await p.tap('#history tr[data-i="2"]');
  await p.tap('#history tr[data-i="2"]');
  await p.waitForFunction(()=>app.scanner.current.entry.path==="dec");
  await p.waitForFunction(()=>document.querySelectorAll("#history .encryption-skip").length === 1);
  await p.reload();
  await p.waitForFunction(async()=> (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  await p.tap("#menuBtn");
  await p.tap("#encryptionOptionsBtn");
  assert.equal(await p.isChecked('[data-encryption="playDecrypted"]'),false);
  await p.tap("#resetEncryption");
  assert(await p.isChecked('[data-encryption="playDecrypted"]'));
  assert.equal(await p.isChecked('[data-encryption="showNoAudio"]'),false);
  await close("encryptionPanel");
  assert(await p.isVisible("#menuPanel"));
  await close("menuPanel");
  await p.tap('[data-act="select"]');
  await p.waitForSelector('[data-tg="metro:1500"] .enc-ENC');
  await close("selectPanel");
  await p.tap("#menuBtn");
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",await download.path())]);
  await p.waitForFunction(async()=> (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.encryption"))),saved);
  const restore = async file=>{
    await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",{
      name:"settings.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(file))
    })]);
    await p.waitForFunction(async()=>{
      window.app=await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.connected;
    });
  };
  const exportFile = async()=>{
    await p.tap("#menuBtn");
    await p.tap("#backupRestoreBtn");
    const [file]=await Promise.all([p.waitForEvent("download"),p.tap("#backupBtn")]);
    return JSON.parse(fs.readFileSync(await file.path(),"utf8"));
  };
  const defaults={playDecrypted:true,playMixed:true,showSkipped:false,showNoAudio:false,
    showTalkgroups:true,indicators:true,limit:25};
  const custom={...saved,playMixed:false,showTalkgroups:false,indicators:false,limit:0};
  const columns=["time","name","encryption"];
  const columnKeys=["cols.history","cols.still","cols.desk.history","cols.desk.still"];
  await p.tap("#menuBtn");
  await p.tap("#encryptionOptionsBtn");
  for(const key of ["playMixed","showTalkgroups","indicators"])await p.uncheck('[data-encryption="'+key+'"]');
  await p.selectOption('[data-encryption="limit"]',"0");
  await close("encryptionPanel");
  await close("menuPanel");
  await p.evaluate(({columnKeys,columns})=>{
    for(const key of columnKeys)localStorage.setItem("ts."+key,JSON.stringify(columns));
  },{columnKeys,columns});
  const full=await exportFile();
  assert.deepEqual(full.settings.encryption,custom);
  assert(full.settings.savedSearches[0].fields.some(([k,v])=>k==="encryption" && v==="unavailable"));
  await restore({...backup,version:"1.7.4",settings:{skipDuplicates:true}});
  assert.deepEqual(await p.evaluate(()=>app.scanner.encryption),defaults);
  await restore(full);
  assert.deepEqual(await p.evaluate(()=>app.scanner.encryption),custom);
  const again=await exportFile();
  for(const key of columnKeys)assert.deepEqual(again.settings[key],columns);
  assert.deepEqual(again.settings.savedSearches,full.settings.savedSearches);
  assert.deepEqual(again.settings.encryption,custom);
  await restore({...backup,settings:{encryption:{playMixed:false,limit:-1,indicators:"no",unknown:true}}});
  const partial={...defaults,playMixed:false};
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.encryption"))),partial);
  await p.evaluate(()=>localStorage.setItem("ts.encryption",'{"playMixed":false}'));
  assert.deepEqual((await exportFile()).settings.encryption,partial);
  console.log("PASS all encryption preferences, saved filter, history/search columns, older and partial backups");
  assert.deepEqual(errors,[]);
  console.log("PASS encryption controls, both Settings shortcuts, phone filters, reset, details, selection, History and manual replay");
} finally { await browser.close(); }
