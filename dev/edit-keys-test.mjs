import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const [width,height] of [[412,915],[640,320],[1440,900]]) {
    const mobile = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    const click = sel => mobile ? p.tap(sel) : p.click(sel);
    const colors = '[data-act="keyColors"]';
    const done = () => p.waitForFunction(()=>!history.state?.panel && document.getElementById("layoutEditor").hidden);
    const session = mobile ? await p.context().newCDPSession(p) : null;
    const hold = async () => {
      const r = await p.locator(colors).boundingBox();
      const x = r.x+r.width/2, y = r.y+r.height/2;
      if (mobile) await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      else { await p.mouse.move(x,y); await p.mouse.down(); }
      await p.waitForSelector("#layoutEditor");
      if (mobile) await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      else await p.mouse.up();
      assert.equal(await p.locator(".key.selected").count(),0);
      assert.equal(await p.getAttribute("#keyStyleOpt","value"),"orange");
    };
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await click("#menuBtn");
    assert.equal(await p.textContent("#layoutBtn"),"EDIT KEYS");
    await click("#layoutBtn");
    assert.equal(await p.textContent("#extraPanel h2"),"Additional Keys");
    assert.equal(await p.textContent(colors+" small"),"Edit Keys");
    await click(colors);
    await click("#addTarget");
    await click("#layoutSave");
    await done();
    await click(colors);
    await hold();
    await click(colors);
    await click("#emptyTarget");
    await p.goBack();
    await done();
    assert(await p.isVisible(".keys "+colors));
    await hold();
    await click("#layoutCancel");
    await done();
    // Only the desktop keypad remains accessible beside Search.
    if (!mobile) {
      await click('[data-act="search"]');
      await p.waitForSelector("#searchPanel");
    }
    await hold();
    assert(await p.isHidden("#searchPanel"));
    await click("#layoutSave");
    await done();
    await click(colors);
    assert.equal(await p.getAttribute("#keyStyleOpt","value"),"green");
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"Edit Keys via hold, Back, Cancel, Save and tap");
    await p.close();
  }
} finally { await browser.close(); }
