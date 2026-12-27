import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const [width,height] of [[412,915],[360,740],[640,320],[915,412],[1440,900]]) {
    const mobile = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(5000);
    await p.addInitScript(()=>localStorage.setItem("ts.swapCodesBlotter","true"));
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    const check = async label => {
      const hints = await p.locator(".key small.hold:visible").evaluateAll(items=>items.map(h=>{
        const k = h.parentElement, key = k.getBoundingClientRect(), hint = h.getBoundingClientRect();
        const style = getComputedStyle(h);
        return {act:k.dataset.act, position:style.position, gap:style.marginTop,
          overflow:Math.max(key.left-hint.left,hint.right-key.right,hint.bottom-key.bottom,k.scrollHeight-k.clientHeight)};
      }));
      assert(hints.length >= 5);
      assert.equal(new Set(hints.map(h=>h.gap)).size,1);
      for (const h of hints) assert(h.position==="static" && parseFloat(h.gap)>=2 && h.overflow<=1,
        width+" "+label+" "+JSON.stringify(h));
    };
    await p.click("#menuBtn");
    for (const count of [12,16,20]) {
      await p.selectOption("#quickLayout","Default "+count+" key");
      for (const color of ["unlit","orange","green","blue","cyan","red","purple","yellow","mixed"]) {
        await p.click("#keyStyleOpt");
        const choice = p.locator('.key-styles button[value="'+color+'"]');
        const ink = await choice.locator("span").evaluate(el=>getComputedStyle(el).color);
        await choice.click();
        await p.waitForFunction(()=>!history.state?.sheet);
        if (color !== "mixed") assert.equal(ink,await p.locator(".keys .key").first().evaluate(el=>getComputedStyle(el).color));
        await check(count+" "+color);
      }
    }
    await p.click("#layoutBtn");
    for (const count of [12,16,20]) {
      await p.selectOption("#layoutChoice","Default "+count+" key");
      await check("editor "+count);
    }
    await p.close();
  }
  console.log("Key hints passed");
} finally { await browser.close(); }
