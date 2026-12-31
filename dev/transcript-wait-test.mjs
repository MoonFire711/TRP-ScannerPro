import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  assert.equal(await p.isChecked("#waitTranscripts"),false);
  assert.equal(await p.inputValue("#transcriptTimeout"),"30");
  assert(await p.isHidden("#transcriptMin"));
  await p.check("#showTranscripts");
  await p.check("#waitTranscripts");
  assert(await p.isVisible("#transcriptMin"));
  assert.equal(await p.inputValue("#transcriptMin"),"1");
  assert.deepEqual(await p.locator("#transcriptMin option").evaluateAll(o=>o.map(x=>Number(x.value))),
    [...Array.from({length:10},(_,i)=>i/10),...Array.from({length:60},(_,i)=>i+1)]);
  await p.selectOption("#transcriptMin","0.5");
  await p.selectOption("#transcriptTimeout","15");
  await p.tap("#displayPanel .close");
  await p.tap("#menuPanel .close");
  await p.waitForSelector("#menuPanel",{state:"hidden"});
  await p.evaluate(async()=>{
    const {scanner:s,rec}=app;
    const url = document.querySelector('script[src*="app.js"]').src;
    window.details = await import(url.replace("app.js","details.js"));
    window.starts=[]; window.checks=[];
    s.player.play=url=>starts.push(url);
    s.player.stop=()=>0;
    s.skipSilent=false;
    window.entry = path=>({path,record:{...rec.history[0].record,transmission_id:path,stop_time_ms:Date.now()}});
    window.product = (path,text)=>({kind:"transcript",transmission_id:path,call:{...entry(path).record,path},data:{text}});
    rec.queryCalls=async ({path})=>{
      checks.push(path);
      const e=entry(path);
      if (window.available===path) e.products=[product(path,"Fallback text")];
      return {entries:[e]};
    };
    rec._emit("product",product("past","Evidence"));
    s.toggleLiveFeed();
    s.offer(entry("first"));
    s.offer(entry("second"));
    rec._emit("product",product("second","Second"));
    details.openDetails(s.display);
  });
  await p.waitForFunction(()=>document.querySelector("#tgdesc").textContent.includes("Waiting"));
  assert.match(await p.textContent("#callTranscript"),/Waiting for transcription/);
  assert.deepEqual(await p.evaluate(()=>[starts,checks]),[[],["first"]]);
  await p.evaluate(()=>app.rec._emit("product",product("first","First")));
  await p.waitForFunction(()=>document.querySelector("#tgdesc").textContent==="First");
  assert.equal(await p.textContent("#callTranscript div"),"First");
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.evaluate(()=>{
    const s=app.scanner;
    s.player.dispatchEvent(new Event("ended"));
    s.player.dispatchEvent(new Event("ended"));
    s.offer(entry("third"));
    window.available="third";
  });
  await p.waitForFunction(()=>document.querySelector("#tgdesc").textContent==="Fallback text");
  assert.equal(await p.evaluate(()=>starts.length),3);
  await p.evaluate(()=>{
    const s=app.scanner;
    s.player.dispatchEvent(new Event("ended"));
    s.offer(entry("fourth"));
    details.openDetails(s.display);
    window.available="fourth";
  });
  const refresh = p.locator("[data-refresh-transcript]");
  assert(await refresh.isHidden());
  await p.evaluate(()=>{
    const section = document.querySelector("#callTranscript");
    section.retryUntil = Date.now();
    details.refreshTranscript(() => true);
  });
  const status = p.locator("#callTranscript div");
  assert.equal(await status.textContent(),"No transcript available yet.");
  const msg = await status.boundingBox(), button = await refresh.boundingBox();
  assert(button.x >= msg.x + msg.width && button.y < msg.y + msg.height && button.y + button.height > msg.y);
  await refresh.tap();
  assert(await refresh.isHidden());
  await p.waitForFunction(()=>document.querySelector("#callTranscript div").textContent==="Fallback text");
  assert.equal(await p.evaluate(()=>starts.length),4);
  await p.reload();
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  const restored = await p.evaluate(()=>{
    const {scanner:s,rec}=app;
    const record = rec.history[0].record;
    const starts=[];
    s.player.play=url=>starts.push(url);
    s.skipSilent=false;
    s.toggleLiveFeed();
    s.offer({path:"other",record:{...record,short_name:"another-system"}});
    s.offer({path:"learned",record});
    s.player.dispatchEvent(new Event("ended"));
    return [s.transcriptWaitMs,s.transcriptMinMs,starts.length,s.transcriptWait?.entry.path];
  });
  assert.deepEqual(restored,[15000,500,1,"learned"]);
  assert.deepEqual(errors,[]);
  console.log("PASS learned talkgroup, waiting LCD, no premature play, ordered release, automatic and manual fallback");
} finally {await browser.close()}
