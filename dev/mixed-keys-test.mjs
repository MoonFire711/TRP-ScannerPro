import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const [width,height] of [[360,740],[640,320],[1440,900]]) {
    const mobile = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    const tap = sel => mobile ? p.tap(sel) : p.click(sel);
    const edit = async () => { await tap("#menuBtn"); await tap("#layoutBtn"); };
    const close = async sel => {
      await tap(sel);
      await p.waitForFunction(()=>!history.state?.panel && document.getElementById("layoutEditor").hidden);
    };
    const key = act => '.keys .key[data-act="'+act+'"]';
    const ink = act => p.locator(key(act)).evaluate(el=>getComputedStyle(el).color);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await tap("#menuBtn");
    assert(await p.isVisible("#layoutBtn + #quickLayoutRow + #keyStyleRow #keyStyleOpt"));
    assert.match(await p.innerText("#keyStyleRow"), /^Key colors/);
    let menuOrder;
    const chooseStyle = async style => {
      await tap("#keyStyleOpt");
      assert.equal(await p.textContent("#sheetTitle"), "Key colors");
      assert.equal(await p.innerText(".key-styles button:first-child"),"Unlit");
      menuOrder = await p.locator(".key-styles button").evaluateAll(keys => keys.map(k => k.value));
      const choice = '.key-styles button[value="'+style+'"]';
      const face = selector => p.locator(selector).evaluate(el=>{
        const css=getComputedStyle(el);
        return [css.color,css.backgroundImage];
      });
      const expected = await face(choice+" span");
      if (style === "mixed") assert.match(expected[1],/^linear-gradient/);
      await tap(choice);
      await p.waitForFunction(()=>!history.state?.sheet);
      assert.deepEqual(await face("#keyStyleOpt span"),expected);
      if (style !== "mixed") assert.equal(expected[0],await ink("live"));
    };
    const links = () => p.locator("#about a").evaluateAll(nodes=>nodes.map(el=>{
      const css = getComputedStyle(el);
      return [css.color, css.backgroundImage];
    }));
    await chooseStyle("unlit");
    const gray = await links();
    assert.deepEqual(gray, Array(2).fill([await ink("live"),"none"]));
    await chooseStyle("mixed");
    assert.deepEqual(await links(),gray);
    await chooseStyle("blue");
    assert.deepEqual(await links(),Array(2).fill([await ink("live"),"none"]));
    await tap("#layoutBtn");
    assert.equal(await p.inputValue("#keyPaint"),"");
    assert.equal(await p.textContent("#keyPaint optgroup option:first-child"),"Color: Unlit");
    assert.deepEqual(await p.locator("#keyPaint optgroup option").evaluateAll(opts => opts.map(o => o.value)),
      menuOrder.filter(style => style !== "mixed"));
    const checkExtras = async () => {
      const colors = await p.locator("#extraKeys .key").evaluateAll(keys =>
        [...new Set(keys.map(k => getComputedStyle(k).color + "/" + getComputedStyle(k).textShadow))]);
      assert.deepEqual(colors, ["rgb(185, 189, 196)/rgb(0, 0, 0) 0px 1px 1px"]);
    };
    const preview = async color => {
      const active = () => p.locator(".keys .key").evaluateAll(keys=>keys.map(k=>getComputedStyle(k).color));
      const before = await active();
      await p.selectOption("#keyPaint",color);
      assert.deepEqual(await active(),before);
      const expected = await p.locator("#keyPaint").evaluate(el=>getComputedStyle(el).color);
      const colors = await p.locator("#extraKeys .key").evaluateAll(keys =>
        [...new Set(keys.map(k=>getComputedStyle(k).color))]);
      assert.deepEqual(colors,[expected]);
    };
    const unlit = "rgb(185, 189, 196)";
    const blue = await ink("live");
    await checkExtras();
    await preview("red");
    await tap(key("live"));
    await tap(key("pause"));
    const red = await ink("live");
    assert.notEqual(red,blue);
    assert.equal(await ink("pause"),red);
    assert.equal(await ink("search"),blue);
    await p.selectOption("#keyPaint","unlit");
    await tap(key("search"));
    await p.selectOption("#keyPaint","");
    await checkExtras();
    await tap(key("holdSys"));
    await tap("#emptyTarget");
    await p.waitForSelector('#extraKeys [data-act="holdSys"]');
    await checkExtras();
    await tap('#extraKeys [data-act="holdSys"]');
    await tap(".keys .empty-slot");
    assert.equal(await ink("holdSys"),unlit);
    await preview("blue");
    await tap(key("holdSys"));
    assert.equal(await ink("holdSys"),blue);
    await p.selectOption("#keyPaint","");
    await tap(key("live"));
    await tap(key("pause"));
    await close("#layoutSave");
    assert.equal(await ink("live"),red);
    await p.reload();
    assert.equal(await ink("pause"),red);
    await edit();
    await checkExtras();
    await tap(key("search"));
    await tap("#emptyTarget");
    for (const color of ["orange","green","blue","cyan","red","purple","yellow","unlit"]) await preview(color);
    await preview("green");
    await tap(key("live"));
    await close("#layoutCancel");
    assert.equal(await ink("live"),red);
    await tap("#menuBtn");
    await p.selectOption("#quickLayout","Default 20 key");
    assert.equal(await ink("live"),red);
    await chooseStyle("orange");
    assert.equal(await ink("live"),await ink("holdSys"));
    const orange = await ink("pause");
    await tap("#layoutBtn");
    const face = sel => p.locator(sel).evaluate(el=>{
      const css = getComputedStyle(el);
      return [css.color, css.borderColor, css.boxShadow, css.textShadow, css.background,
        getComputedStyle(el.querySelector(".hold")).color];
    });
    const sleep = '#extraKeys [data-act="sleep"]';
    const unlitFace = await face(sleep);
    const source = await p.locator(sleep).boundingBox();
    const target = await p.locator(key("holdSys")).boundingBox();
    const start = {x:source.x+source.width/2,y:source.y+source.height/2};
    const end = {x:target.x+target.width/2,y:target.y+target.height/2};
    const cdp = await p.context().newCDPSession(p);
    const touch = (type,point)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:point?[point]:[]});
    if (mobile) await touch("touchStart",start);
    else { await p.mouse.move(start.x,start.y); await p.mouse.down(); }
    await p.waitForSelector(sleep+".dragging");
    assert.deepEqual(await face(".key.dragging"),unlitFace);
    if (mobile) await touch("touchMove",end);
    else await p.mouse.move(end.x,end.y);
    await p.waitForSelector(".swap-target");
    assert.deepEqual(await face(".key.dragging"),unlitFace);
    if (mobile) await touch("touchEnd");
    else await p.mouse.up();
    assert.equal(await ink("sleep"),unlit);
    assert.equal(await ink("pause"),orange);
    await preview("red");
    await tap(key("live"));
    assert.equal(await ink("pause"),orange);
    assert.equal(await ink("live"),red);
    await close("#layoutCancel");
    await tap("#menuBtn");
    await chooseStyle("mixed");
    assert.equal(await ink("live"),red);
    await p.click("#backupRestoreBtn");
    const [dl] = await Promise.all([p.waitForEvent("download"),tap("#backupBtn")]);
    await p.click("#sheet [data-cancel]");
    const backup = JSON.parse(fs.readFileSync(await dl.path(),"utf8"));
    assert.equal(backup.settings.keyMix.live,"red");
    assert.equal(backup.settings.keyMix.search,"unlit");
    await chooseStyle("unlit");
    await close('[data-close="menuPanel"]');
    for (const style of [...menuOrder.slice(1), menuOrder[0]]) {
      await tap(key("keyColors"));
      assert.equal(await p.getAttribute("#keyStyleOpt","value"),style);
      if (style === "mixed") assert.equal(await ink("live"),red);
    }
    assert.equal(await ink("live"),unlit);
    await tap("#menuBtn");
    await p.evaluate(() => localStorage.removeItem("ts.keyMix"));
    p.once("dialog", d => d.accept());
    await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",await dl.path())]);
    assert.equal(await ink("live"),red);
    assert.equal(await ink("holdSys"),blue);
    await edit();
    await tap(key("holdSys"));
    await tap('#extraKeys [data-act="sleep"]');
    assert.equal(await ink("sleep"),unlit);
    await close("#layoutSave");
    await p.reload();
    assert.equal(await ink("sleep"),unlit);
    assert.equal(await ink("live"),red);
    await tap("#menuBtn");
    await p.selectOption("#quickLayout","Default 12 key");
    await chooseStyle("orange");
    await tap("#layoutBtn");
    await tap('#extraKeys [data-act="sleep"]');
    await tap("#addTarget");
    assert.equal(await ink("sleep"),unlit);
    await close("#layoutSave");
    await p.reload();
    assert.equal(await ink("sleep"),unlit);
    assert.equal(await ink("pause"),orange);
    assert.equal(await p.getAttribute("#keyStyleOpt","value"),"mixed");
    await edit();
    // An orange active key returned to Additional Keys must remain unlit even
    // when held in place and released without choosing a destination.
    await tap(key("holdSys"));
    await tap("#emptyTarget");
    const extra = '#extraKeys [data-act="holdSys"]';
    const faceBefore = await face(extra);
    assert.equal(faceBefore[0],unlit);
    const rect = await p.locator(extra).boundingBox();
    const center = {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    if (mobile) await touch("touchStart",center);
    else { await p.mouse.move(center.x,center.y); await p.mouse.down(); }
    await p.waitForSelector(extra+".dragging");
    assert.deepEqual(await face(extra),faceBefore);
    if (mobile) await touch("touchEnd");
    else await p.mouse.up();
    assert.deepEqual(await face(extra),faceBefore);
    assert.equal(await p.locator(".dragging").count(),0);
    await close("#layoutCancel");
    assert.deepEqual(errors,[]);
    console.log("PASS mixed keys",width);
    await p.close();
  }
} finally { await browser.close(); }
