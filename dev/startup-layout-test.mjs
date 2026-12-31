import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const custom = ["pause","live",null,"select","avoid","holdTg","replay","skip","search","settings","orient","codes"];
  for (const [name,count] of [["Default 20 key",20],["Default 16 key",16],["Custom",12],["Favorite",12],["",12]]) {
    const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
    p.setDefaultTimeout(5000);
    await p.addInitScript(({name,custom})=>{
      if (name) localStorage.setItem("ts.activeLayout",JSON.stringify(name));
      if (name==="Custom") localStorage.setItem("ts.keyOrder",JSON.stringify(custom));
      if (name==="Favorite") localStorage.setItem("ts.keyLayouts",JSON.stringify([{name,order:custom}]));
      function frame() {
        const keys=document.querySelector("#app .keys");
        if (keys?.checkVisibility({visibilityProperty:true,opacityProperty:true})) {
          window.firstKeys=Array.from(keys.children,k=>k.dataset.act??null);
        } else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    },{name,custom});
    let resume;
    const gate = new Promise(resolve=>resume=resolve);
    await p.route("**/app.js?*",async route=>{await gate; await route.continue()});
    await p.goto(process.env.URL ?? "http://localhost:8099/",{waitUntil:"commit"});
    await p.waitForSelector("#app .keys",{state:"attached"});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const early=await p.evaluate(()=>window.firstKeys);
    resume();
    await p.waitForSelector("#ver:not(:empty)",{state:"attached"});
    await p.waitForFunction(()=>window.firstKeys);
    const first=await p.evaluate(()=>window.firstKeys);
    console.log(name||"new user","early",early?.length,"first",first.length);
    assert.equal(early,undefined);
    assert.equal(first.length,count);
    if(name==="Custom"||name==="Favorite") assert.deepEqual(first,custom);
    await p.close();
  }
  console.log("PASS first visible keypad matches saved settings");
} finally {await browser.close()}
