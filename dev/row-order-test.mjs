import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mobile of [true,false]) {
    const p = await browser.newPage({viewport:mobile?{width:320,height:640}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
    const cdp = await p.context().newCDPSession(p);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    const click = sel=>mobile?p.tap(sel):p.click(sel);
    const key = act=>click('.keys [data-act="'+act+'"]');
    const stored = name=>p.evaluate(n=>JSON.parse(localStorage.getItem("ts."+n)),name);
    const openLists = async()=>{await key("select"); await click("#tgLists");};
    const openSearches = async()=>{
      await key("search");
      if (!await p.isVisible("#saveFilters")) await click("#filterToggle");
      await click("#saveFilters");
    };
    const drag = async(from,to,cancel=false)=>{
      const handles = p.locator(".order-handle:visible");
      const a = await handles.nth(from).boundingBox();
      const b = await handles.nth(to).boundingBox();
      const x=a.x+a.width/2, y=a.y+a.height/2, end=b.y+b.height/2;
      const touch=(type,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:y==null?[]:[{x,y}]});
      if(mobile) {
        await touch("touchStart",y);
        await touch("touchMove",end);
        await touch(cancel?"touchCancel":"touchEnd");
      } else {
        await p.mouse.move(x,y);
        await p.mouse.down();
        await p.mouse.move(x,end,{steps:5});
        if(cancel) await p.keyboard.press("Escape");
        await p.mouse.up();
      }
      await p.waitForSelector(".moving",{state:"detached"});
    };
    const ready = ()=>p.waitForFunction(async()=>(await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.evaluate(()=>{
      const set=(name,v)=>localStorage.setItem("ts."+name,JSON.stringify(v));
      set("keyOrder",["live","pause","select","search","mark","sleep","scanLists","stats","avoid","replay","skip","orient"]);
      const names=["First","Second","Third"];
      set("scanLists", names.map((name,i)=>({name,on:["metro:"+(1001+i)]})));
      set("savedSearches",names.map((name,i)=>({name,fields:[["unit",""+(100+i)]]})));
      set("only",["metro:1001"]);
      set("scanListName","First");
    });
    await p.reload(); await ready();
    const checkWidth=()=>p.locator("#sheetOrder").evaluate(el=>el.scrollWidth<=el.clientWidth);
    await openLists();
    assert(await checkWidth());
    await p.fill("#listNew","Draft");
    await drag(0,2,true);
    assert.equal((await stored("scanLists"))[0].name,"First");
    await drag(0,2);
    assert.equal(await p.inputValue("#listNew"),"Draft");
    assert.deepEqual((await stored("scanLists")).map(x=>x.name),["Second","Third","First"]);
    assert.equal(await stored("scanListName"),"First");
    assert.equal(await p.innerText('.loaded [data-load="2"] b'),"First");
    await click('[data-load="0"]');
    assert.equal(await stored("scanListName"),"Second");
    await click("#sheet [data-done]");
    await p.waitForFunction(()=>!history.state?.sheet);
    await click('[data-close="selectPanel"]');
    await p.waitForFunction(()=>!history.state?.panel);
    await p.reload(); await ready();
    await key("scanLists");
    assert.equal(await p.locator(".order-handle").count(),0);
    assert.deepEqual(await p.locator(".list-row b").allTextContents(),["Second","Third","First"]);
    await click('[data-load="2"]');
    await p.waitForFunction(()=>!history.state?.sheet);
    const scanKey=p.locator('.keys [data-act="scanLists"]');
    await scanKey.dispatchEvent("touchstart",{touches:[{identifier:1,clientX:20,clientY:20}]});
    await p.waitForFunction(()=>document.querySelector("#listName").textContent==="Second");
    await scanKey.dispatchEvent("touchend",{touches:[]});
    await openSearches();
    assert(await checkWidth());
    await p.fill("#presetName","Draft");
    await drag(2,0);
    assert.equal(await p.inputValue("#presetName"),"Draft");
    assert.deepEqual((await stored("savedSearches")).map(x=>x.name),["Third","First","Second"]);
    await p.locator(".order-handle").first().press("ArrowDown");
    assert.equal(await p.innerText('[data-update="1"]'),"UPDATE");
    const beforeRename = await stored("savedSearches");
    await p.click('[data-load="1"]', {delay:750});
    assert(await checkWidth());
    const input = p.locator(".saved-row input");
    for (const invalid of ["   ", " first "]) {
      await input.fill(invalid);
      await click('[data-update="1"]');
      assert.deepEqual(await stored("savedSearches"), beforeRename);
    }
    await input.fill("Renamed");
    await click('[data-update="1"]');
    beforeRename[1].name = "Renamed";
    assert.deepEqual(await stored("savedSearches"), beforeRename);
    await click('[data-load="1"]');
    assert.equal(await p.inputValue('[name="unit"]'),"102");
    await p.reload(); await ready();
    await openSearches();
    assert.equal(await p.innerText('[data-load="1"]'),"Renamed");
    if (mobile) {
      await click("#closeSaved");
      await p.waitForFunction(()=>!history.state?.sheet);
      await p.evaluate(()=>localStorage.setItem("ts.savedSearches",JSON.stringify(
        Array.from({length:18},(_,i)=>({name:"Preset "+i,fields:[]})))));
      await click("#saveFilters");
      const a = await p.locator(".order-handle").first().boundingBox();
      const sheet = await p.locator("#sheet .sheet").boundingBox();
      const x = a.x+a.width/2;
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y:a.y+20}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:sheet.y+sheet.height-6}]});
      await p.waitForFunction(()=>{
        const s=document.querySelector("#sheet .sheet");
        return s.scrollTop+s.clientHeight>=s.scrollHeight-1;
      });
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      assert.equal((await stored("savedSearches")).at(-1).name,"Preset 0");
    }
    await p.evaluate(()=>localStorage.setItem("ts.unitNames",JSON.stringify({
      "metro:42": {name:"Engine",alert:"chirp"}, "county:42":{name:"Medic"}, "metro:5":{flag:"red"}
    })));
    const openUnits = async () => {
      await p.reload(); await ready();
      await click("#menuBtn"); await click("#unitsBtn");
      await p.waitForSelector("#unitList .order-handle");
    };
    const unitIds = ()=>p.locator("#unitList .pick").evaluateAll(rows=>rows.map(r=>r.dataset.edit));
    await openUnits();
    assert.deepEqual(await unitIds(),["county:42","metro:5","metro:42"]);
    assert(await p.locator("#unitList").evaluate(el=>el.scrollWidth<=el.clientWidth));
    await drag(2,0);
    const unitOrder = ["metro:42","county:42","metro:5"];
    assert.deepEqual(await unitIds(),unitOrder);
    assert.deepEqual(await stored("unitOrder"),unitOrder);
    assert.deepEqual(await p.locator("#unitList [data-del]").evaluateAll(rows=>rows.map(r=>r.dataset.del)),unitOrder);
    await openUnits();
    assert.deepEqual(await unitIds(),unitOrder);
    await click('#unitList .small-key[data-edit="metro:42"]');
    assert.equal(await p.inputValue("#unitNameBox"),"Engine");
    await p.fill("#unitNameBox","Engine 42");
    await click("#sheet [data-save]");
    await p.waitForFunction(()=>!history.state?.sheet);
    assert.deepEqual(await unitIds(),unitOrder);
    assert.equal((await stored("unitNames"))["metro:42"].alert,"chirp");
    await p.reload(); await ready(); await click("#menuBtn");
    await p.click("#backupRestoreBtn");
    const [file] = await Promise.all([p.waitForEvent("download"), click("#backupBtn")]);
    await p.click("#sheet [data-cancel]");
    const backup = await file.path();
    assert.deepEqual(JSON.parse(fs.readFileSync(backup,"utf8")).settings.unitOrder,unitOrder);
    await click("#unitsBtn");
    p.once("dialog",d=>d.accept());
    await click('#unitList [data-del="county:42"]');
    assert.deepEqual(await stored("unitOrder"),["metro:42","metro:5"]);
    assert.equal((await stored("unitNames"))["metro:42"].name,"Engine 42");
    await p.reload(); await ready(); await click("#menuBtn");
    p.once("dialog",d=>d.accept());
    await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",backup)]);
    await ready(); await click("#menuBtn"); await click("#unitsBtn");
    assert.deepEqual(await unitIds(),unitOrder);
    console.log("PASS unit order, edit, delete and restore", mobile?"touch":"mouse");
    assert.deepEqual(errors,[]);
    console.log("PASS reorder",mobile?"touch":"mouse");
    await p.close();
  }
} finally {await browser.close();}
