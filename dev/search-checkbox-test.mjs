import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mobile of [true,false]) {
    const p = await browser.newPage({viewport:mobile ? {width:390,height:844} : {width:1440,height:900},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(5000);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.click('[data-act="search"]');
    await p.click("#filterToggle");
    for (const name of ["emergency","patched","bookmarks","download"]) {
      const input = p.locator('#searchForm input[name="'+name+'"]');
      const before = await input.isChecked();
      const {x,y,width,height} = await input.locator("..").boundingBox();
      const hit = dx => mobile ? p.touchscreen.tap(x+dx,y+height/2) : p.mouse.click(x+dx,y+height/2);
      await hit(width+14);
      assert.equal(await input.isChecked(),before,name+" blank area");
      await hit(width-6);
      assert.equal(await input.isChecked(),!before,name+" text");
      if (mobile) await input.tap(); else await input.click();
      assert.equal(await input.isChecked(),before,name+" checkbox");
    }
    console.log("PASS",mobile?"touch":"mouse","Search checkbox, label and blank space");
    await p.close();
  }
} finally {await browser.close();}
