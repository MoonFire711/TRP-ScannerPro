import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  const key = k=>p.keyboard.press(k);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    const scanner=app.scanner;
    scanner.player.play=()=>{};
    scanner.player.stop=()=>1;
    scanner.display=app.rec.history[0];
  });
  const state=()=>p.evaluate(()=> {
    const s=app.scanner;
    return [s.liveFeed,s.paused,document.body.classList.contains("night"),app.bookmarks.has(s.display.path)];
  });
  const controls=async id=>{
    await key("Enter");
    assert.deepEqual(await state(),[true,false,false,false],id);
    await key("Space");
    assert.deepEqual(await state(),[true,true,false,false],id);
    await key("p");
    await key("n");
    await key("m");
    assert.deepEqual(await state(),[true,false,true,true],id);
    await key("m");
    await key("n");
    await key("NumpadEnter");
    assert.deepEqual(await state(),[false,false,false,false],id);
    assert(await p.isVisible(id),id);
  };
  await p.click('.keys [data-act="search"]');
  await controls("#searchPanel");
  await p.click('#results tr[data-i="0"] .play-btn');
  const path=()=>p.evaluate(()=>app.scanner.current?.entry.path);
  const playing=await path();
  assert(playing);
  await controls("#searchPanel");
  assert.equal(await path(),playing);
  assert.equal(await p.evaluate(()=>app.scanner.current.from),"search");
  console.log("PASS Enter and Space after mouse clicks preserve Search and its playing result");
  for(const [k,id] of [["c","#codesPanel"],["t","#selectPanel"],["c","#codesPanel"],
                      ["s","#searchPanel"],["t","#selectPanel"],["s","#searchPanel"]]){
    await key(k);
    await p.waitForSelector(id);
    assert.equal(await p.locator(".overlay.panel:visible").count(),1);
  }
  await key("s");
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  await p.evaluate(()=>app.scanner.stopSearchPlayback());
  for(const [k,id] of [["t","#selectPanel"],["c","#codesPanel"]]){
    await key(k);
    await p.waitForSelector(id);
    await controls(id);
  }
  await key("t");
  await p.fill("#tgFilter","");
  await p.keyboard.type("mnp cts");
  assert.equal(await p.inputValue("#tgFilter"),"mnp cts");
  assert.deepEqual(await state(),[false,false,false,false]);
  await key("Escape");
  await p.waitForSelector("#selectPanel",{state:"hidden"});
  await p.click("#menuBtn");
  await controls("#menuPanel");
  await p.click("#displayOptionsBtn");
  await controls("#displayPanel");
  await p.focus("#nightOpt");
  await key("Space");
  assert(await p.isChecked("#nightOpt"));
  assert.deepEqual(await state(),[false,false,true,false]);
  assert.deepEqual(errors,[]);
  console.log("PASS cross-panel shortcuts, Night, Mark, Live, Pause and keyboard editing");
} finally {await browser.close()}
