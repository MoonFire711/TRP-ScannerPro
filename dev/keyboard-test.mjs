import assert from "node:assert/strict";
import { chromium } from "playwright";
const b = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await b.newPage({viewport:{width:1300,height:800}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  const press=k=>p.keyboard.press(k);
  const ready=()=>p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  const status=()=>p.evaluate(()=>[app.scanner.liveFeed,app.scanner.paused,Number(document.querySelector("#speedSlider").value)]);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  await press("f");
  await p.waitForSelector("body.lcd-only");
  await press("f");
  await p.waitForSelector("body.desktop");
  assert(await p.isVisible("#app .keys"));
  await press("Enter");
  assert.deepEqual(await status(),[true,false,1]);
  await press("p");
  assert.deepEqual(await status(),[true,true,1]);
  await press("Space");
  await press("ArrowUp");
  assert.deepEqual(await status(),[true,false,1.2]);
  const toast = await p.locator("#toast.show").boundingBox();
  assert(Math.abs(toast.x+toast.width/2-650)<2 && Math.abs(toast.y+toast.height/2-400)<2);
  assert(await p.$eval("#toast",el=>parseFloat(getComputedStyle(el).fontSize)>=24));
  await press("ArrowDown");
  await press("NumpadEnter");
  assert.deepEqual(await status(),[false,false,1]);
  await p.evaluate(()=>{
    window.calls=[];
    app.scanner.replay=()=>calls.push("last");
    app.scanner.skip=()=>calls.push("next");
  });
  await press("ArrowLeft");
  await press("ArrowRight");
  await press("Shift+ArrowLeft");
  await p.focus("#deskSplit");
  await press("ArrowRight");
  assert.deepEqual(await p.evaluate(()=>calls),["last","next"]);
  await p.focus("#menuBtn");
  await press("Enter");
  await p.waitForSelector("#menuPanel");
  await press("ArrowUp");
  assert.deepEqual(await status(),[false,false,1]);
  await p.click("#blotterUrl");
  await p.keyboard.type("p p");
  assert.equal(await p.inputValue("#blotterUrl"),"p p");
  await p.evaluate(()=>{
    localStorage.setItem("ts.hideKeys","true");
    localStorage.setItem("ts.scanLists",JSON.stringify([{name:"First",on:["metro:1001"]},{name:"Second",on:["county:501"]}]));
    localStorage.setItem("ts.swapCodesBlotter","true");
    localStorage.setItem("ts.blotterUrl",JSON.stringify("https://example.invalid/"));
  });
  await p.reload(); await ready();
  assert(await p.isVisible("#app .keys"));
  await p.evaluate(()=>{ app.scanner.display=app.rec.history[0]; });
  for (const hidden of [true,false,true]) {
    await press("k");
    assert.equal(await p.isHidden("#app .keys"),hidden);
    assert.equal(await p.isChecked("#hideKeys"),hidden);
    assert.equal(await p.evaluate(()=>localStorage.getItem("ts.hideKeys")),null);
  }
  for (const night of [true,false]) {
    await press("n");
    assert.equal(await p.isChecked("#nightOpt"),night);
    assert.equal(await p.evaluate(()=>document.body.classList.contains("night")),night);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.night"))),night);
  }
  const home = async()=>{
    await press("h");
    await p.waitForFunction(()=>!history.state?.sheet &&
      !document.querySelector(".panel:not([hidden]), #sheet:not([hidden]), #layoutEditor:not([hidden])"));
    assert(await p.isVisible(".history-wrap"));
    assert(!await p.evaluate(()=>app.scanner.holdTg));
  };
  await home();
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  await p.waitForSelector("#sheet");
  await home();
  await p.click("#menuBtn");
  await p.click("#displayOptionsBtn");
  await home();
  await press("t");
  await p.click("#tgGroupEdit");
  await home();
  for (const expected of [true,false]) {
    await press("m");
    assert.equal(await p.evaluate(()=>app.bookmarks.has(app.scanner.display.path)),expected);

  }
  for (const expected of [1,0]) {
    await press("x");
    assert.equal(await p.evaluate(()=>app.scanner.avoided.size),expected);
  }
  await p.evaluate(()=>app.scanner.setEnabled(["metro:1002"],false));
  for (const expected of ["First","Second","","First"]) {
    await press("l");
    assert.equal(await p.textContent("#listName"),expected);
    if (!expected) assert.deepEqual(await p.evaluate(()=>[app.scanner.only,...app.scanner.disabled]),[null,"metro:1002"]);
  }
  for (const [key,id] of [["a","#audioPanel"],["d","#displayPanel"],["c","#codesPanel"],["t","#selectPanel"],["s","#searchPanel"]]) {
    await press(key);
    await p.waitForSelector(id);
    await press(key);
    await p.waitForSelector(id,{state:"hidden"});
  }
  await press("t");
  await p.click("#tgGroupEdit");
  await press("Escape");
  await p.waitForFunction(()=>document.querySelector("#tgGroupEdit").textContent.includes("GROUP EDIT"));
  assert(await p.isVisible("#selectPanel"));
  await press("Escape");
  await p.waitForSelector("#selectPanel",{state:"hidden"});
  await p.click("#menuBtn");
  await p.click("#audioOptionsBtn");
  await p.waitForSelector("#audioPanel");
  await p.focus("#highPass");
  await press("Escape");
  await p.waitForSelector("#menuPanel");
  await p.click("#displayOptionsBtn");
  await press("Escape");
  await p.waitForSelector("#menuPanel");
  await press("Escape");
  await p.waitForSelector("#menuPanel",{state:"hidden"});
  await p.click("#menuBtn");
  await p.click("#settingsSearchBtn");
  for (const open of [true,false,true]) {
    await press("f");
    assert.equal(await p.isVisible("#searchForm"),open);
    assert.equal(await p.getAttribute("#filterToggle","aria-expanded"),String(open));
  }
  const unit = p.locator('#searchForm input[name="unit"]');
  await unit.focus();
  await press("s");
  await press("f");
  await press("h"); await press("k"); await press("n");
  await p.keyboard.type("adx");
  assert.equal(await unit.inputValue(),"sfhknadx");
  assert(await unit.isVisible());
  assert(await p.isVisible("#searchPanel"));
  await unit.fill("");
  await p.click("#locationPick summary");
  await press("Escape");
  assert(!await p.$eval("#locationPick",el=>el.open));
  assert(await p.isVisible("#searchPanel"));
  await press("Escape");
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  await press("Escape");
  assert.equal(await p.evaluate(()=>history.state?.panel),undefined);
  await press("f");
  assert(await p.isHidden("#searchPanel"));
  assert(await p.isHidden("#searchForm"));
  await p.waitForSelector("body.lcd-only");
  assert(await p.isHidden(".history-wrap"));
  await press("f");
  await p.waitForSelector("body.desktop");
  assert(await p.isVisible(".history-wrap"));
  assert(await p.isHidden("#app .keys"));
  await p.keyboard.down("Enter"); await p.keyboard.down("Enter"); await p.keyboard.up("Enter");
  assert.deepEqual(await status(),[true,false,1]);
  await press("Space");
  assert.deepEqual(await status(),[true,true,1]);
  await press("s");
  await p.waitForSelector("#searchPanel");
  await home();
  assert.deepEqual(await status(),[true,true,1]);
  await p.evaluate(()=>localStorage.setItem("ts.keysLocked","true"));
  await p.reload(); await ready();
  await press("Enter"); await press("ArrowUp");
  assert.deepEqual(await status(),[false,false,1]);
  await p.evaluate(()=>localStorage.clear());
  await p.setViewportSize({width:420,height:800});
  await p.reload(); await ready();
  await press("Enter"); await press("ArrowUp");
  assert.deepEqual(await status(),[false,false,1]);
  assert.equal(await p.$eval("#toast",el=>getComputedStyle(el).fontSize),"13px");
  await p.click("#menuBtn");
  await press("Escape");
  assert(await p.isVisible("#menuPanel"));
  assert.deepEqual(errors,[]);
  console.log("PASS M N C H K A L T S F, keyboard playback, focused controls, hidden keys, key lock, repeat and phone layout");
} finally { await b.close(); }
