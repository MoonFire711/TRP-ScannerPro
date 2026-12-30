import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const desktop = await browser.newPage({viewport:{width:520,height:900}});
  desktop.setDefaultTimeout(5000);
  await desktop.goto(process.env.URL ?? "http://localhost:8099/");
  await desktop.waitForFunction(async()=> (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  await desktop.dblclick("#clock");
  await desktop.waitForSelector("body.lcd-only");
  for (const [width,height] of [[520,900],[1300,800],[1050,1200],[420,880]]) {
    await desktop.setViewportSize({width,height});
    await desktop.waitForFunction(()=>{
      const rect=document.querySelector("#lcd").getBoundingClientRect();
      return Math.abs(rect.width-innerWidth+16)<2 && Math.abs(rect.height-innerHeight+16)<2;
    });
    assert.equal(await desktop.locator("#app").evaluate(el=>getComputedStyle(el).transform),"none");
  }
  await desktop.dblclick("#clock");
  await desktop.waitForSelector("body:not(.lcd-only) .keys");
  await desktop.close();
  console.log("PASS upright desktop LCD on entry, resize and exit");
  const p = await browser.newPage({viewport:{width:915,height:412},isMobile:true,hasTouch:true,
    userAgent:"Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"});
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem("ts.swapCodesBlotter","true"));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.evaluate(()=>{localStorage.setItem("ts.fullscreen","false");localStorage.setItem("ts.backlightOff","true");});
  await p.reload();
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  const cdp=await p.context().newCDPSession(p);
  const hold=async selector=>{
    const {x,y,width,height}=await p.locator(selector).boundingBox();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
    await p.waitForTimeout(780);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await p.waitForTimeout(180);
  };
  const toggle=async()=>{await p.tap("#clock"); await p.tap("#clock");};
  const enter=async()=>{
    await toggle();
    await p.waitForSelector("body.lcd-only");
    assert(await p.isHidden(".history-wrap") && await p.isHidden(".keys"));
    assert.equal(await p.evaluate(()=>localStorage.getItem("ts.keyStyle")),style);
  };
  const initial=await p.evaluate(()=>localStorage.getItem("ts.keyStyle"));
  await hold("#orientKey");
  await p.waitForSelector("#codesPanel");
  await p.goBack();
  await p.waitForSelector("#codesPanel",{state:"hidden"});
  const style=await p.evaluate(()=>localStorage.getItem("ts.keyStyle"));
  assert.equal(initial,style);
  assert(await p.isVisible(".keys"));
  const back=()=>p.evaluate(()=>history.back());
  const normal=()=>p.waitForSelector("body:not(.lcd-only) .keys");
  const lit=async()=>p.evaluate(()=>document.getElementById("lcd").classList.contains("lit"));
  await enter();
  assert(!await lit());
  await p.tap("#clock");
  await p.waitForTimeout(500);
  assert(await lit());
  if(process.env.SHOTS) {
    await p.waitForTimeout(400);
    await p.screenshot({path:process.env.SHOTS+"/glow.png"});
  }
  await p.waitForTimeout(5500);
  assert(await lit());
  await p.waitForTimeout(1600);
  assert(!await lit());
  assert.equal(await p.evaluate(()=>localStorage.getItem("ts.backlightOff")),"true");
  await p.tap("#clock"); await p.tap("#clock");
  await normal();
  assert(!await lit());
  await p.evaluate(()=>{localStorage.setItem("ts.backlightOff","false")});
  await p.reload();
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await enter();
  await p.evaluate(()=>{
    const s=app.scanner;
    s.player.play=()=>{};
    s.toggleLiveFeed();
    s.playSearchFrom(app.rec.history.slice(0,4),0);
  });
  await p.waitForSelector("#searchProgress");
  await p.waitForTimeout(500);
  for (const [width,height] of [[915,412],[640,320],[844,390],[1024,768]]) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(300);
    if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/wide-"+width+".png"});
    const box=await p.evaluate(()=>{
      const lcd=document.getElementById("lcd");
      const {width,height,left,top}=lcd.getBoundingClientRect();
      const style=getComputedStyle(lcd);
      return {width,height,left,top,overflow:lcd.scrollHeight-lcd.clientHeight,
        border:style.borderTopWidth,radius:style.borderTopLeftRadius};
    });
    console.log(width,box);
    assert(parseFloat(box.border)>0 && box.radius==="12px");
    assert(Math.abs(box.left-8)<1 && Math.abs(box.top-8)<1);
    assert(Math.abs(box.width-(width-16))<2 && Math.abs(box.height-(height-16))<2 && box.overflow<2);
  }
  await p.setViewportSize({width:915,height:412});
  await p.waitForTimeout(300);
  for(const [button,field,close] of [
    ["#tgname","#tgNameBox","[data-cancel]"],["#unitname","#unitNameBox",null],
    ["#qualityBtn","[data-close-quality]","[data-close-quality]"],["#queueBtn","#queueTotals",null],
    ["#searchProgress","#searchTotals","#searchDismiss"]]){
    await p.tap(button);
    await p.waitForSelector(field);
    if(close) await p.tap("#sheet "+close); else await back();
    await p.waitForFunction(()=>document.getElementById("sheet").hidden && !history.state?.sheet);
    assert(await p.isVisible("body.lcd-only #lcd"));
  }
  await hold("#clock"); await p.waitForSelector("[data-close-details]");
  await back();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap("#searchProgress"); await p.tap("#searchReturn");
  await p.waitForSelector("#searchPanel");
  await back();
  await p.waitForSelector("body.lcd-only #lcd");
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  await back(); await normal();
  // Some browsers consume Back themselves when leaving browser fullscreen.
  await p.evaluate(()=>document.documentElement.requestFullscreen());
  await enter();
  await p.evaluate(()=>document.exitFullscreen());
  await normal();
  await p.setViewportSize({width:412,height:915});
  await p.waitForSelector("body:not(.landscape)");
  await enter();
  await p.waitForSelector("body.lcd-sideways");
  if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/sideways.png"});
  const lcd=await p.locator("#lcd").boundingBox();
  assert(Math.abs(lcd.x-8)<1 && Math.abs(lcd.y-8)<1);
  assert(Math.abs(lcd.width-(412-16))<2 && Math.abs(lcd.height-(915-16))<2);
  await p.tap("#tgname");
  await p.waitForSelector("#tgNameBox");
  await p.tap("#sheet [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await toggle(); await normal();
  assert(!await p.evaluate(()=>document.body.classList.contains("landscape")));
  await p.waitForFunction(()=>!history.state?.lcdOnly);
  await hold("#orientKey");
  await p.waitForSelector("#codesPanel");
  await p.goBack();
  await p.waitForSelector("#codesPanel",{state:"hidden"});
  assert.equal(await p.evaluate(()=>localStorage.getItem("ts.keyStyle")),style);
  assert.deepEqual(errors,[]);
  console.log("PASS LCD sizing, gestures, temporary lighting, popups, Search, Back and portrait shortcut");
} finally { await browser.close(); }
