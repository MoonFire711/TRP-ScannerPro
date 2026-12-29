// Use the mock recorder with BULK=1 and a long EVERY interval.
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.goto(process.env.URL ?? "http://localhost:8099/");
  await page.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await page.evaluate(async () => {
    window.resultsModule = await import(document.querySelector('script[src*="app.js"]').src.replace("app.js","search.js"));
    window.scanner = app.scanner;
    scanner.player.play = () => scanner.player.dispatchEvent(new Event("playing"));
    scanner.player.stop = () => 1;
  });
  const open = async n => {
    await page.tap('.keys [data-act="search"]');
    await page.waitForFunction(n => document.querySelector("#results").rows.length === n,n);
  };
  const close = async retained => {
    await page.goBack();
    await page.waitForSelector("#searchPanel",{state:"hidden"});
    await page.waitForFunction(()=>!document.querySelector("#results").rows.length);
    assert.equal(await page.evaluate(()=>resultsModule.search?.rows.length ?? 0),retained);
    assert.equal(await page.evaluate(()=>document.querySelector("#results").sizeObserver),null);
  };
  const more = async () => {
    await page.tap("#searchMore");
    await page.waitForFunction(()=>document.querySelector("#results").rows.length===1000);
  };
  await open(500);
  await more();
  const elementCount = () => page.evaluate(()=>document.querySelectorAll("table.results *").length+1);
  const before = await elementCount();
  await close(0);
  console.log("Search table elements",before,"to",await elementCount());
  await open(500);
  await more();
  await page.check("#autoplay");
  await page.tap('#results tr[data-i="800"] .play-btn');
  await close(1000);
  await page.evaluate(()=>scanner.player.dispatchEvent(new Event("ended")));
  const playing = await page.evaluate(()=>scanner.current.entry.path);
  await open(1000);
  await page.waitForFunction(path=>document.querySelector("#results .now")?.dataset.path===path, playing);
  await close(1000);
  await page.evaluate(()=>scanner.stopSearchPlayback());
  await page.waitForFunction(()=>resultsModule.search===null);
  await open(500);
  await page.uncheck("#autoplay");
  await page.tap('#results tr[data-i="3"] .play-btn');
  await close(500);
  await page.evaluate(()=>scanner.player.dispatchEvent(new Event("ended")));
  await page.waitForFunction(()=>resultsModule.search===null);
  // A delayed response after closing must not repopulate the hidden table.
  await page.evaluate(()=>{
    app.rec.queryCalls = () => new Promise(resolve=>window.finish=()=>resolve({entries:app.rec.history.slice(0,2)}));
  });
  await page.tap('.keys [data-act="search"]');
  await page.waitForFunction(()=>!!window.finish);
  await close(0);
  await page.evaluate(async()=>{finish();await new Promise(resolve=>setTimeout(resolve,50));});
  assert.equal(await page.locator("#results tr").count(),0);
  assert.deepEqual(errors,[]);
  console.log("PASS idle cleanup, autoplay resume, single call, playback end and delayed response");
} finally { await browser.close(); }
