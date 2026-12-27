import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e=>errors.push(e.message));
  await p.addInitScript(()=>{
    for (const list of ["history","still","strip"]) {
      localStorage.setItem("ts.cols."+list,JSON.stringify(list==="strip"?["tg"]:["name","tg"]));
    }
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(async()=>{
    const {scanner,rec}=app;
    const src=document.querySelector('script[src*="app.js"]').src;
    window.details=await import(src.replace("app.js","details.js"));
    window.columns=(await import(src.replace("app.js","search.js"))).cols;
    scanner.player.play=()=>{};
    scanner.player.stop=()=>1;
    const record={short_name:"metro",talkgroup:1001,start_time:1770000000,call_length:5};
    const first={path:"first",record};
    scanner.display=first;
    scanner.played=[first,{path:"other",record:{...record,short_name:"county"}}];
    scanner.setEnabled(["county:1001"],false);
    app.setTgBacklight("metro:1001","green");
    app.toggleBookmark(first);
    const query=rec.queryCalls.bind(rec);
    rec.queryCalls=async q=>{
      const res=await query(q);
      res.entries[0].record=record;
      return res;
    };
    app.draw();
  });
  const struck = sel=>p.locator(sel).first().evaluate(el=>getComputedStyle(el).textDecorationLine==="line-through");
  const key = act=>p.tap('.keys [data-act="'+act+'"]');
  const avoidLight = () => p.getAttribute('.keys [data-act="avoid"] .led', "class");
  assert.equal(await avoidLight(), "led off");
  await key("avoid");
  await p.waitForSelector("#tgname.avoided");
  assert.equal(await avoidLight(), "led on");
  assert(await struck("#tgname"));
  assert(await struck("#history tr.marked .c-name .outlined-name"));
  assert(!await struck("#history tr:first-child .c-tg"));
  assert(!await struck("#history tr:nth-child(2) .c-name"));
  await p.evaluate(()=>{ columns.history=["tg"]; app.draw(); });
  assert(await struck("#history .c-tg"));
  const clear = "#sheetClearAvoid";
  await p.evaluate(()=>{
    app.scanner.avoided.add("county:501");
    details.openDetails(app.scanner.display);
  });
  assert.equal(await p.innerText("#dtAvoid"),"AVOIDED");
  await p.tap(clear);
  await p.waitForSelector(clear,{state:"hidden"});
  assert.equal(await p.textContent("#dtAvoid"),"");
  assert.deepEqual(await p.evaluate(()=>[...app.scanner.avoided]),["county:501"]);
  await p.waitForSelector("#tgname.avoided",{state:"detached"});
  assert.equal(await avoidLight(), "led on");
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await key("avoid");
  await key("select");
  const tg='.tg-btn[data-tg="metro:1001"]';
  assert(await struck(tg+" b"));
  const cdp = await p.context().newCDPSession(p);
  const edit = async () => {
    await p.locator(tg).scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    const b = await p.locator(tg).boundingBox();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    await p.waitForSelector("#tgNameBox");
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  };
  await edit();
  await p.fill("#tgNameBox","Pending edit");
  await p.tap(clear);
  await p.waitForSelector(clear,{state:"hidden"});
  assert.equal(await p.inputValue("#tgNameBox"),"Pending edit");
  assert.deepEqual(await p.evaluate(()=>[...app.scanner.avoided]),["county:501"]);
  await p.waitForSelector("#tgname.avoided",{state:"detached"});
  assert(!await struck(tg+" b"));
  assert(!await struck("#history .c-tg"));
  await p.tap(".sheet-tg [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await edit();
  assert(await p.isHidden(clear));
  assert.equal(await p.inputValue("#tgNameBox"),"");
  await p.tap(".sheet-tg [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.goBack();
  await p.waitForSelector("#selectPanel",{state:"hidden"});
  await key("avoid");
  await key("search");
  const row="#results tr:first-child";
  assert(!await struck(row+" .outlined-name"));
  await p.tap(row+" .play-btn");
  assert(!await struck(row+" .strip-run > span"));
  assert(await p.evaluate(()=>app.scanner.avoided.has("metro:1001")));
  await p.evaluate(()=>app.scanner.clearAvoid("county:501"));
  assert.equal(await avoidLight(), "led on");
  await p.evaluate(()=>app.scanner.clearAllAvoids());
  await p.waitForSelector('.keys [data-act="avoid"] .led.off', {state:"attached"});
  assert.equal(await avoidLight(), "led off");
  assert.deepEqual(errors,[]);
  console.log("PASS avoided names, TGID fallback, system isolation, details and clearing");
} finally { await browser.close(); }
