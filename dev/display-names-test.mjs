import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(process.env.URL || "http://localhost:8099/");
  await p.waitForFunction(() => document.querySelector("#ver").textContent);
  const show = (tg, src, tag) => p.evaluate(async ({tg,src,tag}) => {
    const {scanner, draw} = await import(document.querySelector('script[src*="app.js"]').src);
    scanner.display = {path:"test"+tg,record:{short_name:"metro",talkgroup:tg,start_time:1770000000,
      call_length:5,srcList:src ? [{src,tag,pos:0}] : []}};
    draw();
  }, {tg,src,tag});
  const finish = async action => {
    await p.tap("#sheet [data-"+action+"]");
    await p.waitForFunction(() => !history.state?.sheet);
  };
  assert.ok(await p.isDisabled("#tgname"));
  await p.waitForFunction(async () => {
    const {rec} = await import(document.querySelector('script[src*="app.js"]').src);
    return rec.talkgroups("metro").has(1001);
  });
  await p.evaluate(async () => {
    const {rec} = await import(document.querySelector('script[src*="app.js"]').src);
    const original = rec.talkgroups.bind(rec);
    rec.talkgroups = sys => sys === "metro" ? new Map(original(sys)).set(98001, {talkgroup:98001}) : original(sys);
  });
  const groupTag = (group,tag) => p.evaluate(async ([group,tag])=>{
    const {scanner,draw} = await import(document.querySelector('script[src*="app.js"]').src);
    scanner.display = {path:"label",record:{short_name:"metro",talkgroup:98001,start_time:1770000000,
      call_length:5,talkgroup_group:group,talkgroup_group_tag:tag}};
    draw();
    return document.querySelector("#tag").textContent;
  },[group,tag]);
  assert.equal(await groupTag("Police","Law Dispatch"),"Police · Law Dispatch");
  assert.equal(await groupTag("Police",""),"Police");
  assert.equal(await groupTag("","Law Dispatch"),"Law Dispatch");
  assert.equal(await groupTag("Police"," police "),"Police");
  assert.equal(await groupTag("",""),"");
  await groupTag("County Emergency Communications","North District Fire Dispatch");
  await p.waitForFunction(()=>document.querySelector("#tag").getAnimations().length===1);
  await show(1001,321,"Radio");
  assert.equal(await p.locator("#tag").evaluate(el=>el.getAnimations().length),0);
  await p.tap("#tgname");
  assert.equal(await p.getAttribute(".sheet-tg","data-tg"),"metro:1001");
  await p.fill("#tgNameBox","City Dispatch");
  await p.tap('#sheet [data-tone="chirp"]');
  await p.tap('#sheet [data-flag="blue"]');
  await finish("save");
  await p.waitForFunction(() => document.querySelector("#tgname").textContent === "City Dispatch");
  assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem("ts.alertTgs"))["metro:1001"] === "chirp" &&
    JSON.parse(localStorage.getItem("ts.tgFlags"))["metro:1001"] === "blue"));
  await p.tap("#unitname");
  assert.equal(await p.textContent("#sheetTitle"), "Unit 321");
  await p.fill("#unitNameBox","Very long radio name for narrow phones");
  await p.tap('#sheet [data-flag="red"]');
  await finish("save");
  await p.waitForFunction(() => document.querySelector("#unitname").textContent.startsWith("Very long"));
  assert.ok(await p.$eval("#unitname", el => Number(getComputedStyle(el).fontWeight) >= 700 &&
    el.getBoundingClientRect().right <= el.parentElement.getBoundingClientRect().right + 1 &&
    getComputedStyle(el).textOverflow === "ellipsis"));
  const cdp = await p.context().newCDPSession(p);
  const hold = async (selector, change) => {
    const {x,y,width,height} = await p.locator(selector).boundingBox();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
    await p.waitForTimeout(100);
    if (change) await change();
    await p.waitForTimeout(650);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await p.waitForTimeout(300);
  };
  await hold("#tgname", () => show(1002,987,""));
  assert.equal(await p.textContent("#sheetTitle"),"Call Details");
  assert.equal(await p.textContent("#sheetBody > .dt-talkgroup:first-child"),"City Dispatch");
  assert.equal(await p.locator("#sheetBody .dt-head").count(),5);
  await finish("close-details");
  assert.equal(await p.textContent("#unitname"),"Unit 987");
  await p.tap("#unitname");
  assert.equal(await p.textContent("#sheetTitle"),"Unit 987");
  await finish("cancel");
  for (const selector of ["#unitname","#clock"]) {
    await hold(selector);
    assert.ok(await p.isVisible("#sheetBody .dt-head"));
    assert.equal(await p.locator("#unitNameBox").count(),0);
    await finish("close-details");
  }
  await p.tap("#qualityBtn");
  await p.waitForSelector("[data-close-quality]");
  await finish("close-quality");
  await hold("#clock");
  await finish("close-details");
  for (const [width,height] of [[320,640],[390,844],[740,360],[1440,900]]) {
    await show(65535,16777215,"Long unit name ".repeat(4));
    await p.setViewportSize({width,height});
    await p.waitForTimeout(350);
    const result = await p.evaluate(() => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const tg = rect("tgid"), uid = rect("uid"), name = rect("unitname");
      const visible = id => {
        const row = document.getElementById(id).parentElement;
        const box = row.getBoundingClientRect();
        return row.scrollWidth <= row.clientWidth + 1 && box.right <= rect("lcd").right &&
          box.left >= rect("lcd").left && box.bottom <= rect("lcd").bottom;
      };
      return {below: uid.top >= tg.bottom - 1, aligned: Math.abs(uid.right - tg.right) < 1,
        readable: visible("uid") && visible("tgid"), unitWidth: name.width, clear: name.right <= document.getElementById("uid").parentElement.getBoundingClientRect().left + 1 &&
          name.top < uid.bottom && name.bottom > uid.top,
        sizes: ["tgidLine","tgid","uidLine","uid","unitname"].map(id=>getComputedStyle(document.getElementById(id)).fontSize)};
    });
    assert.deepEqual(result.sizes,["14px","14px","14px","14px","16px"]);
    assert.ok(result.aligned && result.clear && result.below && result.readable && result.unitWidth > 80, JSON.stringify({width,result}));
    // Tap the visible name at its actual position beside the UID, even when ellipsized.
    const nameBox = await p.locator("#unitname").boundingBox();
    await p.touchscreen.tap(nameBox.x + nameBox.width / 2, nameBox.y + nameBox.height / 2);
    await p.waitForSelector("#unitNameBox");
    assert.equal(await p.textContent("#sheetTitle"),"Unit 16777215");
    assert.ok(await p.isVisible("#sheet [data-tone=chirp]"));
    assert.ok(await p.isVisible("#sheet [data-flag=blue]"));
    await p.fill("#unitNameBox","Engine " + width);
    await finish("save");
    await p.waitForFunction(w => document.getElementById("unitname").textContent === "Engine " + w, width);
    assert.equal(await p.textContent("#uid"),"16777215");
    await p.tap("#unitname");
    assert.equal(await p.inputValue("#unitNameBox"),"Engine " + width);
    await finish("clear");
    console.log("PASS unit editor tap, save, reopen and clear at",width);
  }
  await show(1002);
  assert.ok(await p.isDisabled("#unitname"));
  for (const selector of ["#queue","#searchQueue"]) {
    assert.equal(await p.$eval(selector, el => getComputedStyle(el).textDecorationLine),"none");
  }
  await p.tap('.keys [data-act="live"]');
  await p.tap("#queueBtn");
  await p.waitForSelector("#queueTotals");
  assert.deepEqual(errors,[]);
  console.log("PASS both editors, saved preferences, narrow screen, call change during hold, unnamed and missing unit, Q");
} finally { await browser.close(); }
