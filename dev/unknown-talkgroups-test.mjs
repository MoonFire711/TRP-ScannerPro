import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
// Run with EVERY=9999999. Remove one recent and one archive-only TG from the mock directory.
const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  p.on("dialog",d=>d.accept());
  let send;
  await p.routeWebSocket(/.*/, socket=>{
    send=msg=>socket.send(JSON.stringify(msg));
    const server=socket.connectToServer();
    server.onMessage(raw=>{
      const m=JSON.parse(raw);
      if(m.type==="talkgroups" && m.system==="metro")
        m.talkgroups=m.talkgroups.filter(t=>![1001,1002].includes(t.number));
      if(m.type==="history") m.entries.push({path:"metro/patch",record:{...m.entries[0].record,short_name:"metro",talkgroup:65000,patched_talkgroups:[1001,65000]}});
      send(m);
    });
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.evaluate(()=>{
    localStorage.setItem("ts.keyOrder",JSON.stringify(["live","pause","select","search","unknown","avoid","holdSys","holdTg","volUp","volDown","replay","skip"]));
    localStorage.setItem("ts.tgNames",JSON.stringify({"metro:1001":"Local alias"}));
  });
  const ready=()=>p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.reload();await ready();
  const key='.keys [data-act="unknown"]';
  await p.waitForSelector(key+' .led.on');
  await p.tap('.keys [data-act="select"]');
  assert(await p.isChecked("#playUnknown"));
  for(const order of ["az","group","tag"]){
    await p.tap('#tgSort [value="'+order+'"]');
    const group=p.locator('.unknown-head + .tg-grid');
    assert(await p.isVisible('.patched-head + .tg-grid [data-tg="metro:65000"]'));
    assert(await p.isVisible('.patched-head + .tg-grid + .unknown-head'));
    for (const kind of ["patched","unknown"]) {
      const heading=p.locator("."+kind+"-head");
      const grid=p.locator("."+kind+"-head + .tg-grid");
      await heading.tap();
      assert(await grid.isHidden());
      await heading.tap();
      assert(await grid.isVisible());
    }
    assert.deepEqual(await group.locator(".tg-btn").evaluateAll(btns=>btns.map(b=>b.dataset.tg)),["metro:1001"]);
    assert(await group.evaluate(el=>!el.nextElementSibling || el.parentElement.querySelector(".tg-grid:last-of-type")===el));
  }
  await p.tap('[data-close="selectPanel"]');
  await p.tap('.keys [data-act="live"]');
  await p.evaluate(()=>{
    const s=app.scanner;
    s.player.play=()=>s.player.dispatchEvent(new Event("playing"));
    s.player.stop=()=>0;
    window.offer=tg=>s.offer({path:"metro/live"+tg,record:{...app.rec.history[0].record,short_name:"metro",talkgroup:tg,patched_talkgroups:[]}});
    offer(1001);offer(9911);offer(65000);
  });
  await p.waitForFunction(()=>document.querySelector("#tag").textContent==="Unknown Talkgroup");
  await p.tap(key);
  await p.waitForSelector(key+" .led.off");
  assert.deepEqual(await p.evaluate(()=>[app.scanner.current.entry.record.talkgroup,app.scanner.waitingCount]),[65000,0]);
  await p.tap('.keys [data-act="select"]');
  assert(!await p.isChecked("#playUnknown"));
  send({type:"concluded",entry:{path:"metro/new",record:{short_name:"metro",talkgroup:9912,start_time:Math.floor(Date.now()/1000),call_length:2}}});
  await p.waitForSelector('.unknown-head + .tg-grid [data-tg="metro:9912"]');
  assert.equal(await p.evaluate(()=>app.scanner.waitingCount),0);
  await p.check("#playUnknown");
  await p.waitForSelector(key+" .led.on",{state:"attached"});
  await p.uncheck("#playUnknown");
  await p.tap('[data-close="selectPanel"]');
  await p.click(key,{delay:830});
  await p.waitForSelector("#results tr[data-i]");
  assert(await p.isChecked('[name="unknownOnly"]'));
  const paths=await p.locator("#results tr[data-i]").evaluateAll(rows=>rows.map(r=>r.dataset.path));
  assert(paths.some(v=>v.includes("/1001-")) && paths.some(v=>v.includes("/1002-")));
  assert(paths.every(v=>/\/100[12]-/.test(v)),paths);
  assert(!await p.evaluate(()=>app.scanner.playUnknown));
  if (!await p.isVisible("#tgPick summary")) await p.tap("#filterToggle");
  await p.tap("#tgPick summary");
  const ids = () => p.locator("#tgPick .tg-options input").evaluateAll(nodes=>nodes.map(n=>n.dataset.key));
  assert.deepEqual((await ids()).sort(),["metro:1001","metro:9912"]);
  const known = p.locator('#tgPick input[data-key="county:501"]');
  await p.uncheck('[name="unknownOnly"]');
  await known.check();
  await p.check('[name="unknownOnly"]');
  assert.equal(await known.count(),0);
  assert.equal(await p.textContent("#tgPick summary"),"Unknown only");
  await p.uncheck('[name="unknownOnly"]');
  assert(await known.isChecked());
  await known.uncheck();
  await p.check('[name="unknownOnly"]');
  await p.tap("#tgPick summary");
  await p.waitForTimeout(350);
  await p.tap("#results .play-btn");
  await p.waitForFunction(()=>app.scanner.current?.from==="search");
  await p.tap('[data-close="searchPanel"]');
  await p.tap("#menuBtn");await p.tap("#backupRestoreBtn");
  const [download]=await Promise.all([p.waitForEvent("download"),p.tap("#backupBtn")]);
  const file=fs.readFileSync(await download.path());
  assert.equal(JSON.parse(file).settings.playUnknown,false);
  await p.evaluate(()=>localStorage.clear());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",{name:"backup.json",mimeType:"application/json",buffer:file})]);
  await ready();
  assert(!await p.evaluate(()=>app.scanner.playUnknown));
  await p.waitForSelector(key+" .led.off");
  await p.evaluate(()=>app.scanner.setSelection(["metro:1001"]));
  await p.tap(key);
  assert.deepEqual(await p.evaluate(()=>{
    const s=app.scanner;
    const allowed=(talkgroup,live=true)=>s.allowed({record:{short_name:"metro",talkgroup}},live);
    return [[...s.only],allowed(1001),allowed(9912),allowed(9912,false)];
  }),[["metro:1001"],true,false,true]);
  assert.deepEqual(errors,[]);
  console.log("PASS unknown groups, labels, key, queue filtering, patch separation, archive and backup");
} finally {await browser.close()}
