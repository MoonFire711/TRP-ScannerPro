import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const desktop of [true,false]) {
    const viewport = desktop ? {width:1440,height:900} : {width:390,height:844};
    const p = await browser.newPage({viewport,isMobile:!desktop,hasTouch:!desktop});
    p.setDefaultTimeout(4500);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const box = s=>p.locator(s).boundingBox();
    const options = async()=>{
      await p.click("#menuBtn");
      await p.click("#displayOptionsBtn");
    };
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForSelector("#app .keys");
    const before = await box(".history-wrap");
    const monitor=async()=>{
      await p.keyboard.press("r");
      await p.waitForSelector("#rfView");
      await p.keyboard.press("Escape");
      await p.waitForSelector("#rfView",{state:"detached"});
    };
    if (desktop) {
      await monitor();
      await p.keyboard.press("k");
      await p.waitForSelector("body.display-above");
      assert(await p.isHidden("#app .keys"));
      const history=await box(".history-wrap"), display=await box("#lcd");
      assert(history.width>1300 && history.y>=display.y+display.height);
      await monitor();
      assert.equal(await p.inputValue("#displayPosition"),"above");
      await p.keyboard.press("k");
      assert(await p.isVisible("#app .keys"));
    } else {
      await p.keyboard.press("r");
      assert(await p.isHidden("#rfView"));
    }
    assert.equal(await p.inputValue("#displayPosition"),"left");
    await options();
    assert(!await p.isChecked("#hideKeys"));
    assert(await p.isHidden("#displayPosition"));
    await p.check("#hideKeys");
    assert(await p.isHidden("#app .keys"));
    assert.equal(await p.isVisible("#displayPosition"),desktop);
    if (desktop) {
      assert.equal(await p.inputValue("#displayPosition"),"left");
      const split = p.locator("#deskSplit");
      await split.press("ArrowRight");
      const left = await box("#lcd");
      await p.selectOption("#displayPosition","above");
      assert.equal(await split.getAttribute("aria-orientation"),"horizontal");
      const bar = await split.boundingBox();
      const top = await box("#lcd");
      assert(top.width > left.width && bar.width > 1300);
      const x=bar.x+bar.width/2,y=bar.y+bar.height/2;
      await p.mouse.move(x,y);
      await p.mouse.down();
      await p.mouse.move(x,y+100,{steps:5});
      await p.mouse.up();
      const resized = await box("#lcd");
      assert(Math.abs(resized.height-top.height-100)<6,JSON.stringify({top,resized}));
      const h=await box(".history-wrap"),panel=await box("#displayPanel");
      assert(h.y>resized.y+resized.height && Math.abs(h.y-panel.y)<2 && h.height>200);
      await split.press("ArrowUp");
      assert((await box("#lcd")).height<resized.height);
      await split.press("ArrowDown");
      await p.selectOption("#displayPosition","left");
      assert.equal((await box("#lcd")).width,left.width);
      await p.selectOption("#displayPosition","above");
      assert(Math.abs((await box("#lcd")).height-resized.height)<3);
      await p.reload();
      await p.waitForSelector("#app .keys");
      await options();
      assert(!await p.isChecked("#hideKeys"));
      await p.check("#hideKeys");
      assert.equal(await p.inputValue("#displayPosition"),"left");
      assert.equal((await box("#lcd")).width,left.width);
      for (const shortcut of [false,true]) {
        await p.selectOption("#displayPosition","above");
        if (shortcut) {
          await p.focus("#hideKeys");
          await p.keyboard.press("k");
          await p.keyboard.press("k");
        } else {
          await p.uncheck("#hideKeys");
          await p.check("#hideKeys");
        }
        assert(await p.isChecked("#hideKeys"));
        assert.equal(await p.inputValue("#displayPosition"),shortcut?"above":"left");
        assert.equal(await split.getAttribute("aria-orientation"),shortcut?"horizontal":"vertical");
      }
      await p.selectOption("#displayPosition","above");
      await p.waitForSelector("body.display-above");
      assert(Math.abs((await box("#lcd")).height-resized.height)<3);
    } else {
      assert((await box(".history-wrap")).height>before.height+100);
      for (const [width,height] of [[844,390],[667,375],[932,430],[568,320]]) {
        await p.setViewportSize({width,height});
        await p.waitForSelector("body.landscape");
        await p.waitForFunction(w=>Math.abs(parseFloat(document.body.style.getPropertyValue("--compact-lcd"))-Math.min(1,w*0.5/340))<0.001,width);
        const h=await box(".history-wrap"), l=await box("#lcd");
        assert(Math.abs(l.width-width*0.5)<2 && Math.abs(l.y+l.height/2-height/2)<3,JSON.stringify({width,height,l}));
        assert(h.x>=l.x+l.width && h.width>width*.42 && h.height>height-90 && h.x+h.width<=width,JSON.stringify({h,l}));
        assert(await p.$eval("#lcd",el=>el.scrollWidth<=el.clientWidth+1));
      }
      await p.setViewportSize(viewport);
      await p.reload();
      await p.waitForSelector("#app .keys");
      await options();
      assert(!await p.isChecked("#hideKeys"));
      await p.check("#hideKeys");
      await p.waitForSelector("body.hide-keys");
    }
    await p.click("#displayPanel .close");
    await p.waitForSelector("#menuPanel");
    for (const id of ["settingsSearchBtn","settingsSelectBtn","signalsBtn"]) assert(await p.isVisible("#"+id));
    await p.click("#backupRestoreBtn");
    const [backup] = await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
    await p.click("#sheet [data-cancel]");
    const {settings} = JSON.parse(await readFile(await backup.path(),"utf8"));
    assert(!("hideKeys" in settings));
    if (desktop) {
      assert(!("displayPosition" in settings));
      assert(settings.deskScanAbove>1 && settings.deskScanLeft>1);
    }
    await p.click("#layoutBtn");
    await p.waitForSelector("#activePanel .key");
    await p.click("#layoutCancel");
    await p.waitForSelector("#layoutEditor",{state:"hidden"});
    assert(await p.isHidden("#app .keys"));
    if (!await p.isVisible("#menuPanel")) await p.click("#menuBtn");
    await p.click("#displayOptionsBtn");
    await p.uncheck("#hideKeys");
    assert(await p.isVisible("#app .keys"));
    assert(await p.isHidden("#displayPosition"));
    await p.click("#displayPanel .close");
    await p.waitForSelector("#menuPanel");
    assert(await p.isHidden("#settingsSearchBtn"));
    assert.deepEqual(errors,[]);
    console.log("PASS",desktop?"desktop left default and saved divider sizes":"phone portrait and landscape","shortcuts and editor");
    await p.close();
  }
} finally {await browser.close();}
