import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  const ready = () => p.waitForSelector("#ver:not(:empty)",{state:"attached"});
  await ready();
  for (const count of [12,16,20]) {
    await p.tap("#menuBtn");
    await p.selectOption("#quickLayout","Default "+count+" key");
    await p.tap("#menuPanel .close");
    await p.waitForSelector("#menuPanel",{state:"hidden"});
    const slots = p.locator(".keys > .key");
    const original = await slots.evaluateAll(keys=>keys.map(k=>k.dataset.act));
    const columns = count===12 ? 3 : 4;
    const height = async () => (await p.locator(".history-wrap").boundingBox()).height;
    const before = await height();
    const bottom = await slots.last().boundingBox();
    const pitch = (await slots.nth(columns).boundingBox()).y - (await slots.first().boundingBox()).y;
    for (const gaps of [columns-1, columns, columns*2]) {
      const order = Array(gaps).fill(null).concat(original.slice(0,count-gaps-1), original.at(-1));
      await p.evaluate(order=>{
        localStorage.setItem("ts.keyOrder",JSON.stringify(order));
        localStorage.setItem("ts.activeLayout",JSON.stringify("Custom"));
      },order);
      await p.reload();
      await ready();
      assert.equal(await slots.count(),count);
      assert(Math.abs(await height()-before-Math.floor(gaps/columns)*pitch)<2);
      assert.deepEqual(await slots.last().boundingBox(),bottom);
    }
    await p.tap("#menuBtn");
    await p.tap("#layoutBtn");
    assert.equal(await p.locator(".keys .empty-slot:visible").count(),columns*2);
    await p.tap("#layoutCancel");
    await p.waitForFunction(()=>!history.state?.panel);
    console.log("PASS History expands by whole leading rows only",count);
  }
} finally {await browser.close()}
