// Run against the local mock. Exercise both shortcuts without writing any saved searches.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const width of [320,390,412,1440]) {
    const mobile = width < 1000;
    const p = await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    const tap = s => mobile ? p.tap(s) : p.click(s);
    const fields = () => p.evaluate(()=>[...new FormData(document.querySelector("#searchForm"))]);
    const included = async () => (await fields()).filter(([k])=>k==="talkgroup").map(([,v])=>v).sort();
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async()=>{
      window.app=await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.connected && app.rec.history.length;
    });
    await p.evaluate(()=>{
      app.scanner.setSelection(["metro:1001","county:501"]);
      app.scanner.holdSys="metro";
      app.scanner.avoided.add("county:501");
    });
    await tap('[data-act="select"]');
    await tap("#tgGroupEdit");
    assert(await p.isHidden("#tgSearchEnabled"));
    await tap("#tgGroupEdit");
    const bounds = await p.locator("#tgSearchEnabled, #tgGroupEdit").evaluateAll(bs=>bs.map(b=>b.getBoundingClientRect().toJSON()));
    assert(Math.abs(bounds[0].top-bounds[1].top) <= 2); // key depression
    assert(bounds[1].right<=width);
    await p.fill("#tgFilter","Fire");
    await tap("#tgSearchEnabled");
    await p.waitForSelector("#results tr[data-i]");
    assert.deepEqual(await included(),["county:501","metro:1001"]);
    const paths=await p.locator("#results tr[data-path]").evaluateAll(rows=>rows.map(r=>r.dataset.path));
    assert(paths.every(path=>/^(metro.*\/1001-|county.*\/501-)/.test(path)));
    assert.deepEqual(await p.evaluate(()=>[...app.scanner.only]),["metro:1001","county:501"]);
    await p.evaluate(()=>app.scanner.setSelection(["metro:2001","county:502"]));
    await tap("#filterToggle");
    assert.deepEqual(await included(),["county:501","metro:1001"]);
    await tap("#locationPick summary");
    await tap('#locationPick [data-system="metro"] [data-site="Site 1"]');
    await tap("#searchPanel h2");
    await p.fill('[name="unit"]',"1234567");
    await p.check('[name="excludePatched"]');
    await tap("#tgPick summary");
    await tap('#tgPick [data-mode="exclude"]');
    assert(await p.isHidden("#useEnabled"));
    await tap('#tgPick [data-key="metro:2001"]');
    await tap('#tgPick [data-mode="talkgroup"]');
    const other = async ()=>(await fields()).filter(([k])=>!["talkgroup","exclude"].includes(k));
    const before = await other();
    assert(await p.locator("#useEnabled").evaluate(b=>b.getBoundingClientRect().left>=b.previousElementSibling.getBoundingClientRect().right));
    await tap("#useEnabled");
    assert.deepEqual(await included(),["metro:2001"]);
    assert.deepEqual(await other(),before);
    assert(!(await fields()).some(([k])=>k==="exclude"));
    await tap("#tgPick .only-selected");
    assert.equal(await p.locator("#tgPick .tg-options input:visible").count(),1);
    await p.evaluate(()=>app.scanner.setSelection([]));
    await tap("#useEnabled");
    assert.match(await p.textContent("#toast"),/No enabled/);
    assert.deepEqual(await included(),["metro:2001"]);
    await p.fill("#tgPick .multi-find","Fire");
    assert(await p.isHidden("#useEnabled") && await p.isVisible("#tgPick .multi-select"));
    if (mobile) await tap("#tgPick [data-done]");
    else await tap("#searchPanel h2");
    await p.waitForTimeout(250);
    await tap('[data-close="searchPanel"]');
    await tap('[data-act="select"]');
    await tap("#tgSearchEnabled");
    assert(await p.isVisible("#selectPanel"));
    await tap("#tgAllOn");
    await tap("#tgSearchEnabled");
    await p.waitForSelector("#results tr[data-i]");
    assert((await included()).every(k=>k.startsWith("metro:")));
    await tap("#filterToggle");
    await tap("#searchReset");
    await tap("#tgPick summary");
    await tap("#useEnabled");
    assert((await included()).length > 40);
    await p.waitForSelector("#results tr[data-i]");
    assert.equal(await p.evaluate(()=>localStorage.getItem("ts.savedSearches")),null);
    assert.deepEqual(errors,[]);
    console.log("PASS enabled talkgroup snapshots",width);
    await p.close();
  }
} finally {await browser.close();}
