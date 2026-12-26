// Run against the local mock recorder.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mobile of [true, false]) {
    const p = await browser.newPage({viewport:mobile ? {width:390,height:844} : {width:1440,height:900}, isMobile:mobile, hasTouch:mobile});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", e=>errors.push(e.message));
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async()=>{
      window.app = await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.connected && app.rec.history.length;
    });
    await p.evaluate(()=>{
      const rec = app.rec;
      const make = (path,short_name,talkgroup,site,talkgroup_group_tag,talkgroup_group) => ({path,record:{
        ...rec.history[0].record,short_name,talkgroup,site,talkgroup_group_tag,talkgroup_group
      }});
      const entries = [make("a","metro",1001,"East","Law Dispatch","Police"),
        make("b","metro",2001,"","Fire Dispatch","Fire"),
        make("c","county",501,"East","EMS Dispatch","EMS"),
        make("d","county",502,"West","Public Works","Services")];
      rec.queryCalls = async q=>({entries:entries.filter(e=>!q.system || q.system===e.record.short_name)});
      localStorage.setItem("ts.savedSearches",JSON.stringify([{name:"Legacy",fields:[
        ["system","metro"],["site",JSON.stringify(["metro","East"])],["talkgroup","1001"],["sort","desc"]
      ]}]));
    });
    const results = async expected => {
      await p.waitForTimeout(420);
      const paths = await p.locator("#results tr[data-path]").evaluateAll(rows=>rows.map(r=>r.dataset.path));
      assert.deepEqual(paths.sort(), [...expected]);
    };
    await p.click('[data-act="search"]');
    await p.click("#filterToggle");
    await results("abcd");
    await p.click("#locationPick summary");
    await p.click('[data-system="metro"] [data-site="East"]');
    await results("a");
    await p.click('[data-system="county"] [data-site="East"]');
    await results("ac");
    await p.click('#locationPick [name="system"][value="metro"]');
    await results("abc");
    await p.click("#searchPanel h2");
    await p.click("#saveFilters");
    await p.fill("#presetName","Mixed");
    await p.click("#savePreset");
    await p.waitForTimeout(300);
    await p.click("#searchReset");
    await results("abcd");
    await p.click("#tagPick summary");
    assert.equal(await p.getAttribute("#tagPick [data-tab]:first-child","data-tab"),"group");
    assert.equal(await p.getAttribute("#tagPick [data-tab=group]","aria-pressed"),"true");
    await p.click("#tagPick [data-tab=tag]");
    await p.fill("#tagPick .multi-find","Law");
    assert.equal(await p.isVisible("#searchPanel.tg-expanded"),mobile);
    await p.click("#tagPick .multi-select");
    await results("a");
    await p.click('#tagPick [data-tab="group"]');
    await p.click('#tagPick [value="Services"]');
    await results("ad");
    assert.equal(await p.textContent("#tagPick summary"),"1 group · 2 tags");
    await p.click("#tagPick .multi-clear");
    await results("a");
    assert.equal(await p.locator(".filter-active #tagPick").count(),1);
    if (mobile) await p.click("#tagPick [data-done]");
    else await p.click("#searchPanel h2");
    await p.waitForTimeout(300);
    for (const [name,expected] of [["Mixed","abc"],["Legacy","a"]]) {
      await p.click("#savedBtn");
      await p.locator("[data-load]").filter({hasText:name}).click();
      await results(expected);
    }
    if (await p.isHidden("#searchForm")) await p.click("#filterToggle");
    await p.click("#searchReset");
    for (const [box,tab,other] of [["#tagPick","[data-tab=tag]","[data-tab=group]"],["#tgPick","[data-mode=exclude]","[data-mode=talkgroup]"]]) {
      await p.click(box+" summary");
      const only = p.locator(box+" .only-selected input");
      const visible = p.locator(box+" .tg-options input:visible");
      const fields = () => p.evaluate(()=>[...new FormData(document.querySelector("#searchForm"))]);
      // Compare rendered positions, since CSS can reorder rows without changing the DOM.
      const positions = () => visible.evaluateAll(inputs => inputs.map(input => {
        const list = input.closest(".tg-options");
        return Math.round(input.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop);
      }));
      const original = await positions();
      await visible.nth(1).check();
      assert.deepEqual(await positions(),original);
      await visible.nth(0).check();
      const before = await fields();
      await only.check();
      assert.deepEqual(await fields(),before);
      assert.equal(await visible.count(),2);
      await visible.first().uncheck();
      assert.equal(await visible.count(),1);
      await p.click(box+" "+tab);
      assert.equal(await visible.count(),0);
      await only.uncheck();
      const alternate = await positions();
      await visible.last().check();
      assert.deepEqual(await positions(),alternate);
      await visible.last().uncheck();
      assert.deepEqual(await positions(),alternate);
      await visible.last().check();
      await only.check();
      assert.equal(await visible.count(),1);
      await p.click(box+" .multi-clear");
      assert.equal(await visible.count(),0);
      await p.click(box+" "+other);
      assert.equal(await visible.count(),1);
      await p.click("#searchPanel h2");
      await p.waitForFunction(id=>!document.querySelector(id+" .only-selected input").checked,box);
      await p.click("#searchReset");
    }
    if (mobile) {
      const pickers = ["locationPick","tagPick","tgPick"];
      await p.tap("#tgPick summary");
      await p.tap("#searchPanel h2");
      await p.goBack();
      await p.waitForSelector("#searchPanel",{state:"hidden"});
      await p.tap('[data-act="search"]');
      await p.tap("#filterToggle");
      for (const id of pickers) {
        await p.tap("#"+id+" summary");
        await p.waitForSelector("#"+id+"[open]");
        assert.equal(await p.isVisible("#searchPanel.tg-expanded"),false);
        await p.goBack();
        await p.waitForSelector("#"+id+"[open]",{state:"detached"});
        assert.ok(await p.isVisible("#searchForm"));
      }
      await p.tap("#tagPick summary");
      await p.tap("#tagPick .multi-find");
      await p.waitForSelector("#searchPanel.tg-expanded");
      await p.goBack();
      await p.waitForSelector("#tagPick[open]",{state:"detached"});
      assert.ok(await p.isVisible("#searchForm"));
      await p.goBack();
      await p.waitForSelector("#searchPanel",{state:"hidden"});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS combined filters",mobile ? "phone" : "desktop");
    await p.close();
  }
} finally { await browser.close(); }
