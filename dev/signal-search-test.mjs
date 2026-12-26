import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(() => {
    const {rec} = app;
    for (const sys of rec.config.systems) {
      sys.signals = !["metro","county"].includes(sys.shortName) ? [] : [{id:"a",name:"Fire <7>"},{id:"b",name:"Medic"}];
    }
    const entries = ["metro","county","metro"].map((short_name,i) => ({path:String(i),record:{
      ...rec.history[0].record,short_name,signals:[i === 2 ? "b" : "a"]
    }}));
    rec.queryCalls = async () => ({entries});
  });
  await p.tap("#menuBtn");
  await p.tap("#signalsBtn");
  const name = p.locator("#signalList b").first();
  await name.tap();
  assert.equal(await p.locator(".signal-palette").count(),0);
  await p.locator(".signal-color").first().tap();
  assert.equal(await p.locator(".signal-palette button").evaluateAll(buttons =>
    new Set(buttons.map(b=>getComputedStyle(b,"::before").backgroundColor)).size),9);
  await p.locator(".signal-palette [data-backlight=red]").tap();
  await name.click({delay:750});
  const results = async expected => {
    await p.waitForTimeout(450);
    assert.deepEqual(await p.locator("#results tr[data-path]").evaluateAll(rows=>rows.map(r=>r.dataset.path).sort()),expected);
  };
  await p.waitForSelector("#searchPanel");
  await results(["0"]);
  await p.tap("#filterToggle");
  assert.equal(await p.textContent("#tagPick summary"),"Fire <7>");
  await p.tap("#tagPick summary");
  assert.equal(await p.getAttribute("#tagPick [data-tab=signal]","aria-pressed"),"true");
  assert.ok(await p.locator("#tagPick .tg-tabs").evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.tap("#tagPick .multi-find");
  await p.tap("#tagPick [data-done]");
  await p.waitForSelector("#tagPick[open]",{state:"hidden"});
  await p.tap("#searchReset");
  await results(["0","1","2"]);
  await p.tap("#tagPick summary");
  await p.tap("#tagPick [data-tab=signal]");
  await p.fill("#tagPick .multi-find","Fire");
  assert.equal(await p.locator(".signal-system:visible").count(),2);
  await p.tap("#tagPick .multi-select");
  await results(["0","1"]);
  await p.tap("#tagPick .multi-clear");
  await results(["0","1","2"]);
  assert.deepEqual(errors,[]);
  console.log("PASS signal colors, shortcut and multi-system filtering");
} finally { await browser.close(); }
