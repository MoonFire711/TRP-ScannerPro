import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({ viewport:{width:412,height:915},isMobile:true,hasTouch:true });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(4000);
  const key = act => '[data-act="'+act+'"]';
  const press = act => p.tap(key(act));
  const move = async (from, to) => {
    await press(from);
    assert(await p.isVisible(key(from)+".selected"));
    await p.tap(to);
  };
  const order = () => p.locator(".keys > .key").evaluateAll(keys=>keys.map(k=>k.dataset.act ?? null));
  const editor = async () => {
    await p.tap("#menuBtn");
    await p.tap("#layoutBtn");
    await p.waitForSelector("#layoutEditor");
  };
  const done = () => p.waitForFunction(()=>!history.state?.panel && document.getElementById("layoutEditor").hidden);
  const close = async id => {
    await p.tap('[data-close="'+id+'"]');
    await p.waitForFunction(()=>!history.state?.panel);
    assert(await p.isHidden("#menuPanel"));
  };
  const dismiss = async selector => {
    await p.tap("#sheet "+selector);
    await p.waitForFunction(()=>!history.state?.sheet);
  };
  const duplicate = async name => {
    await p.tap("#layoutSaveAs");
    await p.waitForSelector("#sheet [data-ok]");
    assert((await p.textContent("#sheetBody")).includes("“"+name+"”"));
    assert.equal(await p.locator("#layoutName").count(),0);
    await dismiss("[data-ok]");
  };
  const saveAs = async (name, more = false) => {
    await p.tap("#layoutSaveAs");
    await p.fill("#layoutName",name);
    await p.tap("[data-create]");
    await p.waitForSelector("#sheet [data-more]");
    assert((await p.textContent("#sheetBody")).includes(name));
    if (!more) {
      await p.tap("#sheet [data-finish]");
      await done();
      return;
    }
    await dismiss("[data-more]");
    assert(await p.isVisible("#layoutEditor"));
    assert.equal(await p.inputValue("#layoutChoice"),name);
  };
  const hold = async act => {
    const r = await p.locator(key(act)).boundingBox();
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await p.mouse.down(); await p.waitForTimeout(730); await p.mouse.up();
  };
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.evaluate(()=>localStorage.setItem("ts.speed","1.5"));
  await p.reload();
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  const drag = async (a,b) => {
    const from = await p.locator(a).boundingBox(), to = await p.locator(b).boundingBox();
    await p.mouse.move(from.x+from.width/2, from.y+from.height/2);
    await p.mouse.down();
    await p.waitForTimeout(500);
    await p.mouse.move(to.x+to.width/2, to.y+to.height/2,{steps:6});
    await p.mouse.up();
  };
  const original=await order();
  assert.equal(original.length,12);
  await editor();
  await duplicate("Default 12 key");
  await drag(key("speedUp"),key("volUp"));
  assert.equal((await order())[8],"speedUp");
  assert(await p.isVisible("#extraKeys "+key("volUp")));
  await drag(key("speedUp"),"#emptyTarget");
  assert.equal((await order())[8],null);
  await drag(key("volUp"),".keys .empty-slot");
  assert.deepEqual(await order(),original);
  for (const a of ["live","pause"]) {
    await move(a,"#emptyTarget");
    await move("speedUp",key(a));
    assert.deepEqual(await order(),original);
  }
  for (const a of ["select","search"]) await move(a,"#emptyTarget");
  await p.tap("#layoutSave");
  await done();
  await p.reload();
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  assert.deepEqual(await order(),original.map(a=>["select","search"].includes(a) ? null : a));
  for (const [id,panel] of [["settingsSearchBtn","searchPanel"],["settingsSelectBtn","selectPanel"]]) {
    await p.tap("#menuBtn");
    assert(await p.isVisible("#settingsSearchBtn + #settingsSelectBtn + #unitsBtn"));
    await p.tap("#"+id);
    await p.waitForSelector("#"+panel);
    assert(await p.isHidden("#menuPanel"));
    await close(panel);
  }
  await editor();
  await p.tap("#layoutDefault");
  await p.tap("#layoutSave");
  await done();
  await editor();
  assert.deepEqual(await order(),original);
  for (const [a,b] of [["speedUp","volUp"],["speedDown","volDown"],["signals","holdSys"],["units","holdTg"],
      ["codes","orient"],["keyBeep","avoid"],["guide","skip"]]) await move(a,key(b));
  await move("replay","#emptyTarget");
  const custom=await order();
  assert.equal(custom[6],null);
  assert.equal(custom[7],"guide");
  await saveAs("Travel", true);
  await duplicate("Travel");
  await move("guide",".keys .empty-slot");
  await p.tap("#layoutSaveAs");
  await p.waitForSelector("#layoutName");
  await dismiss("[data-cancel]");
  await p.tap("#layoutCancel");
  await done();
  assert.deepEqual(await order(),custom);
  await p.reload();
  await p.waitForSelector("#ver:not(:empty)", {state:"attached"});
  assert.deepEqual(await order(),custom);
  assert(await p.isHidden(".keys .empty-slot"));
  assert.equal(await p.inputValue("#speedSlider"),"1.6");
  for(const [act,count,want] of [["speedUp",3,"2"],["speedDown",8,"0.6"],["speedUp",2,"1"]]) {
    for(let i=0;i<count;i++)await press(act);
    assert.equal(await p.inputValue("#speedSlider"),want);
  }
  await press("keyBeep");
  assert(await p.isChecked("#beepsOpt"));
  await hold("keyBeep");
  assert(await p.isChecked("#alertsOpt"));
  assert(await p.isChecked("#beepsOpt"));
  assert(await p.isHidden("#codesHint"));
  for(const [a,id] of [["units","unitsPanel"],["guide","guidePanel"],["signals","signalsPanel"],["codes","codesPanel"]]){
    await press(a);
    await p.waitForSelector("#"+id);
    await close(id);
  }
  await p.context().route("https://blotter.example.test/**", r=>r.fulfill({body:"Test"}));
  await p.tap("#menuBtn");
  await p.fill("#blotterUrl","https://blotter.example.test/test");
  await p.locator("#blotterUrl").blur();
  await p.uncheck("#swapCodesBlotter");
  await close("menuPanel");
  assert(await p.isVisible("#codesHint"));
  const [tab]=await Promise.all([p.context().waitForEvent("page"),hold("codes")]);
  await tab.waitForURL("https://blotter.example.test/test");
  await tab.close();
  assert(await p.isHidden("#codesPanel"));
  await editor();
  await move("dayNight",".keys .empty-slot");
  await saveAs("Home",true);
  await move("dayNight","#emptyTarget");
  await duplicate("Travel");
  await p.tap("#layoutCancel");
  await done();
  assert.equal(await p.textContent(key("dayNight")+" small"),"Backlight");
  await press("dayNight");
  assert(await p.isChecked("#nightOpt"));
  await hold("dayNight");
  assert(await p.isChecked("#nightOpt"));
  assert(await p.isChecked("#backlightOffOpt"));
  await p.reload();
  await p.waitForSelector("#ver:not(:empty)", {state:"attached"});
  assert(await p.isVisible("body.night.backlight-off"));
  await p.tap("#menuBtn");
  assert(await p.isChecked("#nightOpt") && await p.isChecked("#backlightOffOpt"));
  await close("menuPanel");
  await hold("dayNight");
  assert(!await p.isChecked("#backlightOffOpt"));
  assert(await p.isChecked("#nightOpt"));
  await press("dayNight");
  assert(!await p.isChecked("#nightOpt"));
  await p.tap("#menuBtn");
  await p.click("#backupRestoreBtn");
  const [download] = await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const backupPath = await download.path();
  const saved = JSON.parse(fs.readFileSync(backupPath)).settings;
  assert.equal(saved.activeLayout,"Home");
  assert.deepEqual(saved.keyLayouts[0].order,custom);
  assert(!("volKeysOff" in saved));
  await p.selectOption("#quickLayout","Travel");
  assert.deepEqual(await order(),custom);
  await p.selectOption("#quickLayout","Default 12 key");
  assert.deepEqual(await order(),original);
  await close("menuPanel");
  await p.evaluate(async()=>{
    const {scanner}=await import(document.querySelector('script[src*="app.js"]').src);
    window.scanner=scanner;
    scanner.holdSys="metro"; scanner.holdTg="metro:1001"; scanner.avoided.add("metro:1002");
  });
  await editor();
  await move("holdSys","#emptyTarget");
  await move("avoid","#emptyTarget");
  await p.tap("#layoutSave");
  await p.waitForSelector("[data-confirm]");
  assert.match(await p.textContent("#sheetBody"),/HOLD SYS, AVOID/);
  await p.tap("#sheet [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  assert(await p.evaluate(()=>scanner.holdSys && scanner.avoided.size===1));
  await p.tap("#layoutSaveAs");
  await p.fill("#layoutName","Dispatch");
  await p.tap("[data-create]");
  await p.tap("[data-confirm]");
  await p.tap("#sheet [data-finish]");
  await done();
  assert(await p.evaluate(()=>!scanner.holdSys && scanner.holdTg && !scanner.avoided.size));
  await p.tap("#menuBtn");
  await p.selectOption("#quickLayout","Travel");
  await p.tap("[data-confirm]");
  await p.waitForFunction(()=>!history.state?.sheet);
  assert.deepEqual(await order(),custom);
  assert(await p.evaluate(()=>!scanner.holdTg));
  await p.tap("#layoutBtn");
  await p.tap("#layoutDelete");
  await p.tap("#sheet [data-delete]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.tap("#layoutSave");
  await done();
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.keyLayouts")).map(x=>x.name)),["Home","Dispatch"]);
  await p.tap("#menuBtn");
  p.once("dialog", dialog => dialog.accept());
  await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", backupPath)]);
  await p.waitForSelector("#ver:not(:empty)", {state:"attached"});
  assert.equal(await p.inputValue("#quickLayout"),"Home");
  await p.tap("#menuBtn");
  await p.selectOption("#quickLayout","Travel");
  assert.deepEqual(await order(),custom);
  assert.deepEqual(errors,[]);
  console.log("PASS required keys, gaps, shortcuts, save, load, switch, delete and filter confirmation");
} finally {await browser.close()}
