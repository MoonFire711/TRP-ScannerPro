import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({executablePath:process.env.CHROME,
  args:["--autoplay-policy=document-user-activation-required"]});
try {
  const p = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const requests=[];
  p.on("request",r=>{if(r.url().includes("/calls/")) requests.push(r.url());});
  await p.addInitScript(()=>localStorage.setItem("ts.startLive","true"));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.scanner.liveFeed;
  });
  await p.waitForSelector("#soundAsk");
  assert.equal(await p.innerText("#soundAsk"),"Your browser requires a tap to enable audio.");
  await p.evaluate(()=>{
    const {scanner,rec}=app;
    for (let i=1;i<=3;i++) rec._emit("concluded",{entry:{...rec.history[0],path:"metro/"+i+".wav"}});
    window.started=[];
    scanner.player.addEventListener("playing",()=>started.push(scanner.current.entry.path));
  });
  await p.waitForTimeout(250);
  assert.deepEqual(await p.evaluate(()=>[app.scanner.waitingCount,app.scanner.current,started]),[3,null,[]]);
  assert.deepEqual(requests,[]);
  await p.tap("#soundAsk");
  await p.waitForSelector("#soundAsk",{state:"hidden"});
  await p.waitForFunction(()=>started.length===3,null,{timeout:16000});
  assert.deepEqual(await p.evaluate(()=>started),["metro/1.wav","metro/2.wav","metro/3.wav"]);
  console.log("PASS blocked autoplay collects all calls without downloads and one tap starts ordered playback");
} finally {await browser.close()}
