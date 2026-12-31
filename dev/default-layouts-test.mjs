import assert from "node:assert/strict";
import { chromium } from "playwright";

const layouts = {
  "Default 12 key": "live holdSys holdTg pause avoid select replay skip volUp orient search volDown",
  "Default 16 key": "live holdSys holdTg select pause avoid replay skip codes keyColors speedUp volUp orient search speedDown volDown",
  "Default 20 key": "live holdSys holdTg select pause keyColors dayNight avoid codes keyBeep replay skip settings signals speedUp volUp orient search speedDown volDown"
};
const names = Object.keys(layouts);
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const [width,height] of [[412,915],[640,320],[1440,900]]) {
    const touch = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    const click = selector => touch ? p.tap(selector) : p.click(selector);
    const ready = () => p.waitForSelector("#ver:not(:empty)", {state:"attached"});
    const options = id => p.locator(id+" option").allTextContents();
    const order = () => p.locator(".keys > .key").evaluateAll(keys=>keys.map(k=>k.dataset.act).join(" "));
    const done = () => p.waitForFunction(()=>!history.state?.panel);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await ready();
    assert.equal(await p.inputValue("#quickLayout"),names[0]);
    assert.equal(await order(),layouts[names[0]]);
    await click("#menuBtn");
    assert.deepEqual(await options("#quickLayout"),names);
    for(const name of names) {
      await p.selectOption("#quickLayout",name);
      assert.equal(await order(),layouts[name]);
      assert.equal(await p.locator(".keys").evaluate(k=>getComputedStyle(k).gridTemplateColumns.split(" ").length),name===names[0]?3:4);
    }
    await p.reload();await ready();
    assert.equal(await order(),layouts["Default 20 key"]);
    await click("#menuBtn");await click("#layoutBtn");
    assert.deepEqual(await options("#layoutChoice"),names);
    for (const name of names) {
      await p.selectOption("#layoutChoice",name);
      assert.equal(await order(),layouts[name]);
      assert(await p.isDisabled("#layoutDelete"));
      assert(await p.isDisabled("#layoutRename"));
    }
    await click('[data-act="skip"]');await click('[data-act="replay"]');
    await click("#layoutSave");await done();
    const changed = layouts["Default 20 key"].replace("replay skip","skip replay");
    assert.equal(await order(),changed);
    await click("#menuBtn");
    assert.deepEqual(await options("#quickLayout"),[...names,"Custom"]);
    assert.equal(await p.inputValue("#quickLayout"),"Custom");
    await p.selectOption("#quickLayout","Default 20 key");
    assert.equal(await order(),layouts["Default 20 key"]);
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.keyLayouts"))),[]);
    for (const name of names) {
      await p.evaluate(old=>localStorage.setItem("ts.activeLayout",JSON.stringify(old)),name.slice(0,-4));
      await p.reload();await ready();
      assert.equal(await p.inputValue("#quickLayout"),name);
      assert.equal(await order(),layouts[name]);
    }
    await p.evaluate(order=>{
      localStorage.setItem("ts.activeLayout",JSON.stringify("Default"));
      localStorage.setItem("ts.keyLayouts",JSON.stringify(["Car","Default 16 key","Default 16 key (saved)"].map(name=>({name,order}))));
    },changed.split(" "));
    await p.reload();await ready();
    assert.equal(await p.inputValue("#quickLayout"),"Default 12 key");
    await p.evaluate(()=>localStorage.setItem("ts.activeLayout",JSON.stringify("Default 16 key")));
    await p.reload();await ready();
    assert.equal(await p.inputValue("#quickLayout"),"Default 16 key (saved 2)");
    assert.equal(await order(),changed);
    assert.deepEqual(await options("#quickLayout"),[...names,"Custom","Car","Default 16 key (saved 2)","Default 16 key (saved)"]);
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"default orders, protection, editing and upgrade");
    await p.close();
  }
} finally {await browser.close();}
