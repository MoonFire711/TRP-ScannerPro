import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mobile of [false,true]) {
    const p=await browser.newPage({viewport:{width:mobile?390:1400,height:850},isMobile:mobile,hasTouch:mobile});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(6500);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async()=>{
      window.app=await import(document.querySelector('script[src*="app.js"]').src);
      window.s=app.scanner;
      return app.rec.connected && app.rec.history.length;
    });
    const title=async name=>assert.equal(await p.title(),name && !mobile ? name+" — TRP ScannerPro":"TRP ScannerPro");
    await title();
    await p.click("#lcd");
    await p.evaluate(()=>{
      window.call=(id,name)=>({path:"metro/"+id+".wav",record:{
        ...app.rec.history[0].record,short_name:"metro",talkgroup:id,talkgroup_tag:name,encrypted:0,patched_talkgroups:[]
      }});
      s.recordingDelay=400;
      s.toggleLiveFeed();
      s.offer(call(1001,"Police & Fire"));
      s.offer(call(2001,"Dispatch"));
    });
    await p.waitForFunction(()=>s.player.playing && s.player.ahead?.decodedBytes);
    await title("Police & Fire");
    await p.evaluate(()=>app.setTgName("metro:1001","Local <East>"));
    await title("Local <East>");
    await p.evaluate(()=>s.togglePause());
    await title();
    if(!mobile) await p.setViewportSize({width:800,height:850});
    await p.evaluate(()=>s.togglePause());
    await p.waitForFunction(()=>s.player.playing);
    await title("Local <East>");
    await p.waitForFunction(()=>!!s.player.finishDelay);
    await title();
    await p.waitForFunction(()=>s.player.playing);
    await title("Dispatch");
    await p.evaluate(()=>s.playHistory(1,{run:false}));
    await p.waitForFunction(()=>s.player.playing);
    await title("Local <East>");
    await p.evaluate(()=>s.playSearchFrom([call(999999,"")],0));
    await p.waitForFunction(()=>s.player.playing);
    await title("TG 999999");
    await p.waitForFunction(()=>!s.current);
    await title();
    assert.deepEqual(errors,[]);
    await p.close();
    console.log("PASS",mobile?"mobile title unchanged":"desktop playback titles, rename, pause, gap, replay and Search");
  }
} finally {await browser.close()}
