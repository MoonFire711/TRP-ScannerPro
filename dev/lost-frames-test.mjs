import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CHROME});
try {
  const p=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  await p.addInitScript(()=>{
    for(const line of ["history","still","strip"])
      localStorage.setItem("ts.cols."+line,JSON.stringify(["name","lostFrames","badFrames"]));
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length>=3;
  });
  await p.evaluate(()=>{
    const {scanner,rec}=app;
    const entries=rec.history.slice(0,3).map((e,i)=>({...e,record:{...e.record,lost_frames:[14,0,undefined][i]}}));
    rec.queryCalls=async()=>({entries});
    scanner.player.play=()=>scanner.player.dispatchEvent(new Event("playing"));
    scanner.player.stop=()=>0;
    scanner.toggleLiveFeed();
    scanner.offer({...entries[0],path:"fresh"});
    app.draw();
  });
  assert.equal(await p.innerText("#history tr.now .c-lostFrames"),"14");
  await p.tap('[data-act="search"]');
  await p.waitForSelector("#results tr[data-i]");
  assert.equal(await p.innerText("#resultsHead .c-lostFrames"),"Lost");
  assert.deepEqual(await p.locator("#results tr[data-i] td:nth-child(3)").allTextContents(),["14","0","—"]);
  console.log("PASS Lost in History and Search, zero and unknown");
} finally {await browser.close()}
