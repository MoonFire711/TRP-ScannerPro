import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  for (const [width,height] of [[320,568],[412,915],[915,412],[1440,900]]) {
    const p = await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForSelector("#ver:not(:empty)");
    const open = () => p.click('[data-act="select"]');
    const filter = text => p.fill("#tgFilter",text);
    const enabled = id => p.locator('[data-tg="'+id+'"] .dot.on').count();
    const light = (state, animation = "none") => p.waitForFunction(([state, animation]) => {
      const led = document.querySelector('[data-act="select"] .led');
      return led.classList.contains(state) && getComputedStyle(led).animationName === animation;
    }, [state, animation]);
    await light("off");
    const tags = p.locator(".tg-sets");
    const labels = p.locator(".sys-results");
    await open();
    await tags.waitFor();
    assert.deepEqual(await tags.locator("legend").allTextContents(),["Groups","Tags"]);
    for (const [i,kind] of ["group","tag"].entries()) {
      const section = tags.locator("fieldset").nth(i);
      assert(await section.evaluate(el=>getComputedStyle(el).borderTopStyle==="solid" && el.scrollWidth<=el.clientWidth));
      const keys = await section.locator("button").evaluateAll(nodes=>nodes.map(n=>n.dataset.set));
      assert(keys.length && keys.every(k=>k.startsWith(kind+":")));
    }
    const total = await p.locator('[data-tg^="metro:"]').count();
    await filter("dispatch");
    assert.equal(await tags.count(),0);
    assert.deepEqual(await labels.allTextContents(),["Search results","Search results"]);
    assert(await p.locator(".sys-head").evaluateAll(bars=>bars.every(bar=>
      bar.scrollWidth<=bar.clientWidth && bar.querySelector(".sys-results + [data-sys-on] + [data-sys-off]"))));
    const metro = p.locator('.sys-head:has([data-sys-on="metro"])');
    await metro.locator("[data-sys-off]").click();
    assert.equal(await metro.locator("small").textContent(),`${total-2}/${total} on`);
    assert(await metro.locator(".sys-led.some").isVisible());
    assert.equal(await enabled("county:501"),1);
    await light("some");
    await filter(" ");
    assert.equal(await labels.count(),0);
    assert(await tags.isVisible());
    assert.equal(await enabled("metro:1002"),1);
    await filter("1001");
    await metro.locator("[data-sys-on]").click();
    assert.equal(await metro.locator("small").textContent(),`${total-1}/${total} on`);
    assert(await metro.locator(".sys-led.some").isVisible());
    await filter("nothing-matches-this");
    assert.equal(await p.textContent("#tgSystems"),"No matching talkgroups.");
    await p.click('[data-close="selectPanel"]');
    await p.waitForSelector("#selectPanel",{state:"hidden"});
    await p.click("#menuBtn");
    await p.click("#settingsSelectBtn");
    assert.equal(await p.inputValue("#tgFilter"),"");
    assert.equal(await enabled("metro:1001"),1);
    assert.equal(await enabled("metro:2001"),0);
    assert(await tags.isVisible());
    await filter("1001");
    await p.goBack();
    await p.waitForSelector("#selectPanel",{state:"hidden"});
    await open();
    assert.equal(await p.inputValue("#tgFilter"),"");
    assert.equal(await labels.count(),0);
    await p.click("#tgAllOff");
    await p.click('[data-close="selectPanel"]');
    await light("some");
    await p.click('[data-act="live"]');
    await light("some", "blink");
    await p.reload();
    await p.waitForSelector("#ver:not(:empty)");
    await light("some");
    await p.click('[data-act="live"]');
    await light("some", "blink");
    await open();
    await p.click('[data-tg="metro:1001"]');
    await light("on");
    await p.click("#tgAllOn");
    await light("off");
    assert.deepEqual(errors,[]);
    console.log("PASS",width);
    await p.close();
  }
} finally { await browser.close(); }
