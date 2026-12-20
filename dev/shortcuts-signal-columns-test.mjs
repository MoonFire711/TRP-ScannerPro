import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const ctx = await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
  await ctx.route("https://blotter.example.test/**", r => r.fulfill({body:"Sample blotter"}));
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(8000);
  const url = process.env.URL ?? "http://localhost:8099/";
  const hold = async (...keys) => {
    const cdp = await ctx.newCDPSession(p);
    const points = await Promise.all(keys.map(async (key,id) => {
      const b = await p.locator('[data-act="'+key+'"]').boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id};
    }));
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
    await p.waitForTimeout(800);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cdp.detach();
  };
  const close = async panel => {
    await p.tap('[data-close="'+panel+'"]');
    await p.waitForSelector("#"+panel,{state:"hidden"});
  };
  let resume;
  const gate = new Promise(resolve => resume=resolve);
  await p.route(/\/app\.js\?/, async r => { await gate; await r.continue(); });
  await p.goto(url,{waitUntil:"commit"});
  await p.waitForSelector(".key");
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).getPropertyValue("--k").trim()),"92, 96, 102");
  resume();
  await p.waitForLoadState();
  const ready = () => p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await ready();
  assert.ok(await p.isHidden("#blotterHint"));
  await p.tap("#menuBtn");
  assert.equal(await p.isChecked("#swapCodesBlotter"),false);
  await p.check("#swapCodesBlotter");
  await close("menuPanel");
  assert.equal(await p.innerText("#blotterHint"),"Codes");
  await hold("live");
  await p.waitForSelector("#codesPanel");
  await close("codesPanel");
  await p.tap("#menuBtn");
  await p.fill("#blotterUrl","https://blotter.example.test/");
  await p.locator("#blotterUrl").blur();
  await p.selectOption("#keyStyleOpt","blue");
  await p.tap("#historyColsBtn");
  const field = (list,id="signal") => "#"+list+'Cols [data-id="'+id+'"] input';
  assert.equal(await p.isChecked(field("history")),false);
  await p.check(field("history"));
  await close("historyColsPanel");
  await close("menuPanel");
  await p.reload();
  await ready();
  assert.ok(await p.isVisible("body.keys-blue"));
  assert.equal(await p.innerText("#blotterHint"),"Codes");
  const popup = ctx.waitForEvent("page",{timeout:5000});
  await hold("orient","search");
  const tab = await popup;
  await tab.waitForLoadState();
  assert.equal(tab.url(),"https://blotter.example.test/");
  await tab.close();
  assert.ok(await p.isHidden("#searchPanel"));
  assert.ok(await p.isHidden("#codesPanel"));
  await p.evaluate(() => {
    const {scanner,rec} = app;
    rec.config.systems[0].signals = [{id:"a",name:"Fire <7>"},{id:"b",name:"Medic",pattern:"long",tonesHz:[700]}];
    const record = {short_name:"metro",talkgroup:2001,start_time:1770000000,call_length:5,signals:["a"],
      tone_patterns:[{pattern:"long",tones:[700]}]};
    scanner.played = [{path:"sample",record}];
    app.draw();
    const query = rec.queryCalls.bind(rec);
    rec.queryCalls = async q => {
      const res = await query(q);
      res.entries[0].record=record;
      return res;
    };
  });
  assert.equal(await p.textContent("#history .c-signal"),"Fire <7>, Medic");
  const colors = async (first, second) => {
    await p.tap("#menuBtn");
    await p.tap("#signalsBtn");
    const selects = p.locator("#signalList select");
    await selects.nth(0).selectOption(first);
    await selects.nth(1).selectOption(second);
    await close("signalsPanel");
    await close("menuPanel");
  };
  const outlines = selector => p.locator(selector+" .outlined-name").evaluateAll(names =>
    names.map(el => [el.textContent, getComputedStyle(el).borderTopColor]));
  const fire = ["Fire <7>", "rgb(255, 115, 115)"];
  const medic = ["Medic", "rgb(82, 223, 239)"];
  assert.deepEqual(await outlines("#history"), []);
  await colors("red","cyan");
  assert.deepEqual(await outlines("#history"), [fire, medic]);
  await colors("","cyan");
  assert.deepEqual(await outlines("#history"), [medic]);
  assert.equal(await p.textContent("#history .c-signal"),"Fire <7>, Medic");
  await colors("red","cyan");
  const group = ["Dispatch <East>", "rgb(101, 222, 139)"];
  await p.evaluate(() => {
    app.setTgName("metro:2001","Dispatch <East>");
    app.setTgFlag("metro:2001","blue");
    app.setTgBacklight("metro:2001","green");
    app.draw();
  });
  assert.deepEqual(await outlines("#history"), [group, fire, medic]);
  assert.ok(await p.isVisible("#history .c-name .tflag.f-blue + .outlined-name"));
  await p.evaluate(() => { app.setTgBacklight("metro:2001",""); app.draw(); });
  assert.deepEqual(await outlines("#history"), [fire, medic]);
  await p.evaluate(() => app.setTgBacklight("metro:2001","green"));
  await p.tap("#menuBtn");
  await p.check("#disableCustomBacklights");
  await close("menuPanel");
  assert.deepEqual(await outlines("#history"), [group, fire, medic]);
  await p.tap('[data-act="search"]');
  await p.waitForSelector("#results tr[data-i]");
  await p.tap("#columnsBtn");
  for (const list of ["still","strip"]) assert.equal(await p.isChecked(field(list)),false);
  await p.uncheck(field("still","system"));
  for (const list of ["still","strip"]) await p.check(field(list));
  await close("columnsPanel");
  await p.waitForFunction(() => document.querySelector("#resultsHead").textContent.includes("Signal"));
  assert.match(await p.textContent("#results"),/Fire <7>, Medic/);
  assert.deepEqual(await outlines("#results tr:first-child"), [group, fire, medic]);
  await p.tap("#results tr:first-child button.play-btn");
  await p.waitForSelector("#results .strip-run .outlined-name");
  assert.deepEqual(await outlines("#results .strip-run > span:first-child"), [group, fire, medic]);
  assert.equal(await p.getAttribute("#lcd","data-backlight"), null);
  assert.deepEqual(errors,[]);
  console.log("PASS unlit startup, saved key style, swapped holds and optional Signal columns");
} finally { await browser.close(); }
