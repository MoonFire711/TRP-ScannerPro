import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(6500);
  await p.addInitScript(()=>localStorage.setItem("ts.activeLayout",JSON.stringify("Default 16 key")));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  const ready=()=>p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    window.s=app.scanner;
    return app.rec.connected && app.rec.history.length;
  });
  await ready();
  await p.click("#lcd");
  await p.evaluate(()=>{
    s.toggleLiveFeed();
    s.togglePause();
    window.starts=[];
    window.gaps=[];
    let ended;
    s.player.addEventListener("ended",()=>ended=performance.now());
    s.player.addEventListener("playing",()=>{
      starts.push(s.current.entry.path);
      if(ended) gaps.push(performance.now()-ended);
    });
    for(let i=0;i<5;i++) s.offer({...app.rec.history[0],path:"metro/"+i+".wav"});
  });
  const catchUp=async()=>{
    await p.click("#queueBtn");
    await p.click("#catchQueue");
    await p.waitForSelector("#sheet",{state:"hidden"});
    await p.waitForFunction(()=>s.player.playing && s.isCatchingUp());
    assert.equal(await p.inputValue("#speedSlider"),"1.4");
  };
  const check=async rate=>{
    assert.deepEqual(await p.evaluate(()=>[s.isCatchingUp(),s.player.rate,app.speed,Number(localStorage.getItem("ts.speed"))]),
      [false,rate,rate,rate]);
  };
  await catchUp();
  await p.keyboard.press("ArrowDown");
  await check(1.2);
  await p.waitForFunction(()=>starts.length>=2);
  assert.deepEqual(await p.evaluate(()=>starts.slice(0,2)),["metro/0.wav","metro/1.wav"]);
  assert(await p.evaluate(()=>gaps[0]>=495 && gaps[0]<900));
  await catchUp();
  await p.click("#menuBtn");
  assert.equal(await p.inputValue("#speedSlider"),"1.4");
  await p.fill("#speedSlider","0.8");
  await check(0.8);
  await p.click("#menuPanel .close");
  await catchUp();
  await p.click('.keys [data-act="speedUp"]');
  await check(1.6);
  assert(await p.evaluate(()=>s.liveFeed && s.waitingCount>0));
  await p.evaluate(()=>localStorage.setItem("ts.recordingDelay","0"));
  await p.reload();
  await ready();
  assert.deepEqual(await p.evaluate(()=>[s.recordingDelay,s.player.rate]),[0,1.6]);
  assert.deepEqual(errors,[]);
  console.log("PASS Catch Up override, active slider, default gap, queue order and saved zero delay");
} finally {await browser.close()}
