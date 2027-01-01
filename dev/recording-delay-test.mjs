import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem("ts.recordingDelay","300"));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    const app=await import(document.querySelector('script[src*="app.js"]').src);
    window.s=app.scanner;
    window.rec=app.rec;
    return rec.connected && rec.history.length;
  });
  await p.tap("#lcd");
  await p.evaluate(()=>{
    const player=s.player;
    window.events=[];
    for(const kind of ["playing","ended"])
      player.addEventListener(kind,()=>events.push([kind,performance.now()]));
    s.playSearchFrom(["first","second","third"].map(name=>({
      path:"metro/"+name+".wav",record:{...rec.history[0].record,encrypted:0,call_length:3}
    })),0);
  });
  await p.waitForFunction(()=>s.player.ahead?.decodedBytes>0);
  assert.equal(await p.evaluate(()=>s.played.length),1);
  await p.waitForFunction(()=>events.length===6,null,{timeout:20000});
  const {events,used,empty}=await p.evaluate(()=>({
    events:window.events,used:s.player.preloads.used,empty:!s.current && !s.player.ahead && !s.player.audio
  }));
  assert.deepEqual(events.map(e=>e[0]),["playing","ended","playing","ended","playing","ended"]);
  const gaps=[2,4].map(i=>Math.round(events[i][1]-events[i-1][1]));
  assert(gaps.every(ms=>ms>=295 && ms<600),JSON.stringify(gaps));
  assert.equal(used,2);
  assert(empty);
  assert.deepEqual(errors,[]);
  console.log("PASS two preloads used, released on completion, measured gaps (ms)",gaps);
} finally {await browser.close()}
