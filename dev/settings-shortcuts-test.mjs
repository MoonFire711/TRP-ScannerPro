import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const width of [390, 1440]) {
    const p = await browser.newPage({viewport:{width,height:844},isMobile:width<1000,hasTouch:width<1000});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    const check = async (search, select, signals) => {
      for (const [id, visible] of Object.entries({settingsSearchBtn:search,settingsSelectBtn:select,signalsBtn:signals})) {
        assert.equal(await p.isVisible("#"+id),visible,id);
      }
    };
    await p.click("#menuBtn");
    await check(false,false,true);
    await p.selectOption("#quickLayout","Default 20 key");
    await check(false,false,false);
    await p.click("#layoutBtn");
    await p.click('.keys [data-act="search"]');
    await p.click("#emptyTarget");
    await p.click("#layoutSave");
    await p.waitForSelector("#layoutEditor",{state:"hidden"});
    await p.click("#menuBtn");
    await check(true,false,false);
    await p.click("#layoutBtn");
    await p.click('.keys [data-act="signals"]');
    await p.click("#emptyTarget");
    await p.click("#layoutCancel");
    await p.waitForSelector("#layoutEditor",{state:"hidden"});
    await p.click("#menuBtn");
    await check(true,false,false);
    await p.reload();
    await p.click("#menuBtn");
    await check(true,false,false);
    await p.selectOption("#quickLayout","Default 12 key");
    await check(false,false,true);
    await p.click("#signalsBtn");
    await p.waitForSelector("#signalsPanel");
    assert.deepEqual(errors,[]);
    console.log("PASS Settings shortcuts, layout switch, save, cancel and reload",width);
    await p.close();
  }
} finally { await browser.close(); }
