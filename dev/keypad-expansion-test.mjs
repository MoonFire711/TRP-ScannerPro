import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  for (const [width,height] of [[412,915],[640,320],[1440,900]]) {
    const touch = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    const click = sel => touch ? p.tap(sel) : p.click(sel);
    const key = name => '[data-act="'+name+'"]';
    const editor = async () => { await click("#menuBtn"); await click("#layoutBtn"); };
    const done = () => p.waitForFunction(()=>!history.state?.panel && document.getElementById("layoutEditor").hidden);
    const order = () => p.locator(".keys > .key").evaluateAll(keys=>keys.map(k=>k.dataset.act ?? null));
    const check = async (count,slots) => {
      const ids = await order();
      const orientation = await p.locator("#orientLabel").boundingBox();
      const hint = await p.locator("#orientHint").boundingBox();
      const rotate = await p.locator("#orientKey").boundingBox();
      assert(hint.y >= orientation.y + orientation.height + 2);
      assert(hint.y + hint.height <= rotate.y + rotate.height + 1);
      const hintVisible = !ids.includes("guide") && (ids.includes("settings") || await p.isVisible("#extraKeys"));
      assert.equal(await p.isVisible(key("settings")+" .hold"),hintVisible);
      assert.equal(await p.textContent(key("guide")),"USER'S GUIDE");
      if (hintVisible) {
        const el = p.locator(key("settings")+" .hold");
        assert.equal(await el.textContent(),"User's Guide");
        assert(await el.evaluate(e=>e.scrollWidth <= e.clientWidth && e.clientHeight <= 10));
      }
      assert.equal(ids.length,slots);
      assert.equal(new Set(ids.filter(Boolean)).size,count);
      assert.equal(await p.locator(".keys").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length),slots>12?4:3);
      assert(await p.locator(".keys").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
    };
    const remove = async name => { await click(key(name)); await click("#emptyTarget"); };
    const add = async name => { await click(key(name)); await click("#addTarget"); };
    const drag = async name => {
      const a = await p.locator(key(name)).boundingBox(), t = await p.locator("#addTarget").boundingBox();
      await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
      await p.mouse.down();
      await p.waitForTimeout(500);
      await p.mouse.move(t.x+t.width/2,t.y+t.height/2,{steps:5});
      await p.mouse.up();
    };
    await p.addInitScript(() => localStorage.setItem("ts.blotterUrl",JSON.stringify("https://blotter.example.test/")));
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForSelector("#ver:not(:empty)", {state:"attached"});
    await editor();
    const original = await order();
    await remove("volUp");
    await add("volUp");
    assert.deepEqual(await order(),original);
    const extra = ["settings","speedDown","guide","signals","units","speedUp","keyBeep","dayNight"];
    for (const [i,name] of extra.entries()) {
      await (!touch && i%4===0 ? drag : add)(name);
      await check(13+i,i<4?16:20);
      assert.deepEqual((await order()).filter(Boolean),original.concat(extra.slice(0,i+1)));
    }
    assert(await p.isHidden("#addTarget"));
    await click(key("keyColors"));
    await click(key("volDown"));
    await check(20,20);
    assert(await p.isVisible('#extraKeys [data-act="volDown"]'));
    assert(await p.isHidden("#addTarget"));
    await click(key("volDown"));
    await click(key("keyColors"));
    assert.deepEqual(await order(),original.concat(extra));
    await click("#layoutSaveAs");
    await p.fill("#layoutName","All keys");
    await click("[data-create]");
    await click("[data-finish]");
    await done();
    await p.reload();
    await p.waitForSelector(".keys.five-rows");
    await check(20,20);
    await click(key("settings"));
    await p.waitForSelector("#menuPanel");
    assert.equal(await p.inputValue("#quickLayout"),"All keys");
    await click("#layoutBtn");
    await remove("search");
    await check(19,20);
    assert.equal((await order())[original.indexOf("search")],null);
    await add("search");
    for (const name of extra.slice(4)) await remove(name);
    await check(16,16);
    await remove("signals");
    await click("#layoutCancel");
    await done();
    await check(20,20);
    await editor();
    // Empty four interior positions, then move the bottom row into them.
    for (const name of extra.slice(0,4)) await remove(name);
    await check(16,20);
    for (const [i,name] of extra.slice(4).entries()) {
      await click(key(name));
      await click(".keys .empty-slot");
      await check(16,i<3?20:16);
    }
    assert.deepEqual(await order(),original.concat(extra.slice(4)));
    await click("#layoutCancel");
    await done();
    await check(20,20);
    await click("#menuBtn");
    await p.selectOption("#quickLayout","Default 12 key");
    await check(12,12);
    await p.selectOption("#quickLayout","All keys");
    await check(20,20);
    await p.click("#backupRestoreBtn");
    const [file] = await Promise.all([p.waitForEvent("download"),click("#backupBtn")]);
    await p.click("#sheet [data-cancel]");
    const backup = await file.path();
    await p.evaluate(()=>localStorage.clear());
    p.once("dialog",d=>d.accept());
    await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",backup)]);
    await p.waitForSelector(".keys.five-rows");
    await check(20,20);
    await editor();
    for (const name of extra.slice(1)) await remove(name);
    await check(13,16);
    await click("#layoutSave");
    await done();
    // Older builds could save a fifth row of gaps after rearranging keys.
    await p.evaluate(()=>{
      const layouts=JSON.parse(localStorage.getItem("ts.keyLayouts"));
      layouts.find(item=>item.name==="All keys").order.push(null,null,null,null);
      localStorage.setItem("ts.keyLayouts",JSON.stringify(layouts));
    });
    await p.reload();
    await p.waitForSelector(".keys.wide-keys");
    await check(13,16);
    const settings = p.locator(key("settings"));
    await settings.hover();
    await p.mouse.down();
    await p.waitForTimeout(750);
    await p.mouse.up();
    await p.waitForSelector("#guidePanel");
    assert(await p.isHidden("#menuPanel"));
    await click('[data-close="guidePanel"]');
    await done();
    await editor();
    await click("#layoutSaveAs");
    await p.waitForSelector("#sheet [data-ok]");
    assert.match(await p.textContent("#sheet"),/already saved as.*All keys/);
    await click("#sheet [data-ok]");
    await remove(extra[0]);
    await check(12,12);
    assert.deepEqual(await order(),original);
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"expansion, gaps, restore, shrink");
    await p.close();
  }
} finally { await browser.close(); }
