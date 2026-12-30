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
      sys.signals = !["metro","county"].includes(sys.shortName) ? [] : [{id:"a",name:"Fire <7>",pattern:"long",tonesHz:[660]},{id:"b",name:"Medic"}];
    }
    const entries = ["metro","county","metro"].map((short_name,i) => ({path:String(i),record:{
      ...rec.history[0].record,short_name,signals:[i === 2 ? "b" : "a"]
    }}));
    // Retrospective matching for a pre-0.8.4 recording with no saved signal.
    entries[0].record.signals=[];
    entries[0].record.tone_patterns=[{pattern:"beep",tones:[659.87],lengths:[0.98],len:0.98,origin:"audio"}];
    rec.queryCalls = async () => ({entries});
  });
  await p.tap("#menuBtn");
  await p.tap("#signalsBtn");
  const name = p.locator('#signalList b[data-system="metro"][data-signal="a"]');
  const order = sys => p.locator('#signalList b[data-system="'+sys+'"]').evaluateAll(rows=>rows.map(r=>r.dataset.signal));
  const handles = p.locator(".signal-rows").first().locator(".order-handle");
  const cdp = await p.context().newCDPSession(p);
  await handles.last().scrollIntoViewIfNeeded();
  const [a,b] = await Promise.all([handles.first().boundingBox(),handles.last().boundingBox()]);
  const point = rect => [{x:rect.x+16,y:rect.y+18}];
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:point(b)});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:point(a)});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  assert.deepEqual(await order("metro"),["b","a"]);
  assert.deepEqual(await order("county"),["a","b"]);
  await p.locator(".signal-rows").last().locator(".order-handle").first().press("ArrowDown");
  await p.locator(".signal-heading button").last().tap();
  assert.deepEqual(await order("metro"),["b","a"]);
  assert.deepEqual(await order("county"),["a","b"]);
  await p.evaluate(() => app.rec.config.systems[0].signals.unshift({id:"c",name:"Alpha"}));
  await p.tap('[data-close="signalsPanel"]');
  await p.tap("#signalsBtn");
  assert.deepEqual(await order("metro"),["b","a","c"]);
  assert.deepEqual(await p.evaluate(()=>app.rec.config.systems[0].signals.map(d=>d.id)),["c","a","b"]);
  assert(await p.locator("#signalList").evaluate(el=>el.scrollWidth<=el.clientWidth));
  console.log("PASS touch reorder, system isolation, reset and new signals");
  await name.tap();
  assert.equal(await p.locator(".signal-palette").count(),0);
  await name.locator("..").locator(".signal-color").tap();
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
  const searchOrder = () => p.locator('#tagPick input[name="signal"]:not([value="any"])').evaluateAll(inputs=>inputs.map(i=>JSON.parse(i.value)).filter(([sys])=>sys==="metro").map(([,id])=>id));
  assert.deepEqual(await searchOrder(),["b","a","c"]);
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
  await p.tap("#tagPick [data-done]");
  await p.tap('[data-close="searchPanel"]');
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  await p.waitForSelector("#menuPanel");
  await p.selectOption("#quickLayout","Default 20 key");
  await p.tap('[data-close="menuPanel"]');
  await p.waitForSelector("#menuPanel",{state:"hidden"});
  await p.evaluate(async()=>{
    const {entries}=await app.rec.queryCalls({});
    entries.push({path:"3",record:{...entries[1].record,signals:[]}},
      {path:"4",record:{...entries[1].record,signals:["retired"]}});
  });
  const key=p.locator('.keys [data-act="signals"]');
  assert.equal(await key.locator("small").innerText(),"Search Signals");
  assert(await key.evaluate(k => k.scrollWidth <= k.clientWidth + 1), "Search Signals fits the 20-key layout");
  await key.tap();
  await p.waitForSelector("#signalsPanel");
  await p.tap('[data-close="signalsPanel"]');
  await p.waitForSelector("#signalsPanel",{state:"hidden"});
  await key.click({delay:750});
  await p.waitForSelector("#searchPanel");
  await results(["0","1","2","4"]);
  await p.tap("#filterToggle");
  assert.equal(await p.textContent("#tagPick summary"),"Any signal");
  await p.tap("#tagPick summary");
  await p.locator('.signal-system input[value=' + JSON.stringify(JSON.stringify(["metro","b"])) + ']').check();
  await results(["2"]);
  await p.locator('#tagPick input[value="any"]').check();
  await results(["0","1","2","4"]);
  await p.tap("#tagPick .multi-clear");
  await results(["0","1","2","3","4"]);
  console.log("PASS SIGNALS tap, hold, any signal, retired IDs and clear");
  assert.deepEqual(errors,[]);
  console.log("PASS signal colors, shortcut and multi-system filtering");
} finally { await browser.close(); }
