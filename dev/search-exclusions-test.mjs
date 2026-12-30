// Against the local mock. Give both systems the same dispatch name and ID.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e=>errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    const rec = app.rec;
    const original = rec.talkgroups.bind(rec);
    rec.talkgroups = sys => {
      const rows = new Map(original(sys));
      rows.set(1001,{...original("metro").get(1001),alphaTag:"Dispatch"});
      return rows;
    };
    const make = (path,short_name,talkgroup,patched_talkgroups) => ({path,record:{
      ...rec.history[0].record,short_name,talkgroup,patched_talkgroups,
      talkgroup_tag:talkgroup===1001?"Dispatch":"Other",start_time_ms:Date.now()-path.length*1000
    }});
    const entries = [make("metro/a","metro",1001),make("county/b","county",1001),
      make("metro/pch","metro",65012,[1001,2001,65012]),make("metro/fire","metro",2001),
      make("county/other","county",501)];
    window.queries=[];
    rec.queryCalls = async q=>{
      queries.push(q);
      return {entries:entries.filter(e=>(!q.system||q.system===e.record.short_name) &&
        (!q.talkgroup||q.talkgroup===e.record.talkgroup))};
    };
    app.learnPatches(entries,true);
    for (const e of entries) app.toggleBookmark(e);
  });
  const tap = s => p.tap(s);
  const pick = key => tap('#tgPick input[data-key="'+key+'"]');
  const system = async name => {
    await tap("#locationPick summary");
    await tap(name ? '#locationPick [name="system"][value="'+name+'"]' : "#locationPick .all-systems");
    await tap("#searchPanel h2");
  };
  const results = async paths=>{
    await p.waitForTimeout(380);
    const actual=await p.locator("#results tr[data-path]").evaluateAll(rows=>rows.map(r=>r.dataset.path));
    assert.deepEqual(actual.sort(),paths.split(" ").filter(Boolean).sort());
  };
  const hold = path=>p.locator('#results tr[data-path="'+path+'"] td').nth(2).click({delay:750});
  const header = "#searchPanel .panel-head h2";
  const summary="#tgPick summary";
  const include='#tgPick [data-mode="talkgroup"]', exclude='#tgPick [data-mode="exclude"]';
  await tap('[data-act="search"]');
  await results("metro/a county/b metro/pch metro/fire county/other");
  await hold("metro/a");
  assert.match(await p.textContent("#sheetBody"),/Dispatch.*Metro P25 · TGID 1001/s);
  await tap("#sheet [data-exclude]");
  await results("county/b metro/fire county/other");
  assert(await p.isHidden("#searchForm"));
  assert.equal(await p.evaluate(()=>new FormData(document.querySelector("#searchForm")).get("system") || ""),"");
  assert.equal(await p.textContent(summary),"All except 1");
  assert.equal(await p.textContent("#filterCount"),"1");
  assert.equal(await p.evaluate(()=>queries.some(q=>q.talkgroup!=null)),false);
  await hold("county/other");
  await tap("#sheet [data-exclude]");
  await results("county/b metro/fire");
  await tap("#filterToggle");
  await p.check('[name="excludePatched"]');
  await results("county/b metro/fire");
  await p.check('[name="bookmarks"]');
  await results("county/b metro/fire");
  await hold("county/b");
  await tap("#sheet [data-bookmark]");
  await results("metro/fire");
  assert.equal(await p.textContent("#sheet [data-bookmark]"), "MARK");
  await tap("#sheet [data-bookmark]");
  await results("county/b metro/fire");
  assert.equal(await p.textContent("#sheet [data-bookmark]"), "UNMARK");
  await tap("#sheet [data-cancel]");
  await p.waitForSelector("#sheet", {state:"hidden"});
  console.log("PASS bookmark toggles keep the original recording when the row disappears");
  await p.uncheck('[name="bookmarks"]');
  await system("county");
  await results("county/b");
  await system("");
  await results("county/b metro/fire");
  console.log("PASS cumulative exclusions, duplicate TGIDs, patch veto, bookmarks and system changes");

  await tap(summary);
  assert.equal(await p.locator("#tgPick .tg-system").count(),2);
  await tap(include);
  await pick("metro:2001");
  await pick("county:1001");
  await results("county/b metro/fire");
  assert.equal(await p.textContent(summary),"2 selected · 2 excluded");
  await tap(header);
  await p.uncheck('[name="excludePatched"]');
  await results("county/b metro/fire");
  await tap("#saveFilters");
  await p.fill("#presetName","Two systems");
  await tap("#savePreset");
  await p.waitForTimeout(250);
  await tap("#searchReset");
  await results("metro/a county/b metro/pch metro/fire county/other");
  await tap("#savedBtn");
  await tap("#sheet [data-load]");
  await results("county/b metro/fire");
  await tap("#filterToggle");
  await tap(summary);
  await tap(exclude);
  await pick("county:1001");
  await results("metro/fire");
  assert.equal(await p.textContent(summary),"1 selected · 3 excluded");
  await tap("#tgPick .multi-clear");
  await results("metro/fire metro/pch");
  assert.equal(await p.textContent(summary),"1 selected");
  await tap(header);
  await tap("#tagPick summary");
  await tap("#tagPick [data-tab=tag]");
  await p.locator("#tagPick input[name=tag]").first().check();
  await p.locator("#tagPick input[name=tag]").nth(1).check();
  await tap("#tagPick .multi-clear");
  assert.equal(await p.locator("#tagPick input:checked").count(),0);
  assert.equal(await p.textContent("#tagPick summary"),"All");
  await results("metro/fire metro/pch");
  console.log("PASS cross-system include, saved filters, exclusive tabs, tag and tab CLEAR");
  await tap(header);
  await tap("#searchReset");
  await tap(summary);
  await tap(exclude);
  await p.fill("#tgPick .multi-find","county dispatch 1001");
  assert.equal(await p.locator("#tgPick .tg-options label:visible").count(),1);
  await tap("#tgPick .multi-select");
  await tap("#tgPick [data-done]");
  await results("metro/a metro/pch metro/fire county/other");
  assert(await p.isVisible("#searchForm"));
  await hold("metro/fire");
  await tap("#sheet [data-include]");
  await results("metro/fire metro/pch");
  assert.equal(await p.inputValue('#locationPick [name="system"]:checked'),"metro");
  assert.deepEqual(errors,[]);
  console.log("PASS system name search, SELECT ALL, Done and Search this talkgroup");
} finally {await browser.close();}
