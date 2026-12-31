// Run against the mock recorder with a small, deliberately unsorted catalog.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  const open=()=>p.tap('[data-act="select"]');
  const sort=mode=>p.tap('#tgSort [value="'+mode+'"]');
  const mode=()=>p.getAttribute('#tgSort [aria-pressed="true"]',"value");
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  await p.evaluate(()=>{
    const original=app.rec.talkgroups.bind(app.rec);
    app.rec.talkgroups=sys=>sys!=="metro" ? original(sys) : new Map([
      [1,{talkgroup:1,alphaTag:"Zulu",group:"North",tag:"Law"}],
      [2,{talkgroup:2,alphaTag:"Dispatch 10",group:"South",tag:"Fire"}],
      [3,{talkgroup:3,alphaTag:"Alpha",group:"",tag:""}],
      [4,{talkgroup:4,alphaTag:"Dispatch 2",group:"South",tag:"Fire"}]
    ]);
    app.scanner.setSelection(["metro:2","county:501"]);
  });
  await open();
  const metro=p.locator('.sys-block:has([data-chev="metro"])');
  const names=()=>metro.locator(".tg-btn b").allTextContents();
  const headings=()=>metro.locator(".tag-head").allTextContents();
  const categories=()=>p.locator("#tgCategories legend").allTextContents();
  assert(await p.isChecked("#showGroups") && await p.isChecked("#showTags"));
  assert.deepEqual(await categories(),["Groups","Tags"]);
  await p.tap("#tgFilter");
  assert(await p.isHidden("#tgCategories"));
  await p.fill("#tgFilter","dispatch");
  await p.locator("#tgFilter").blur();
  assert(await p.isHidden("#tgCategories legend"));
  await p.fill("#tgFilter","");
  assert(await p.isHidden("#tgCategories"));
  await p.tap("#selectPanel h2");
  assert(await p.isVisible("#tgCategories"));
  assert.deepEqual(await categories(),["Groups","Tags"]);
  assert(await p.locator(".select-tg-controls").evaluate(el=>el.scrollWidth<=el.clientWidth));
  for (const [left,right] of [["showGroups","playPatched"],["showTags","playUnknown"]]) {
    const a=await p.locator("#"+left).boundingBox(), b=await p.locator("#"+right).boundingBox();
    assert(a.x < b.x && Math.abs(a.y-b.y)<1);
  }
  await p.uncheck("#showGroups");
  assert.deepEqual(await categories(),["Tags"]);
  await p.uncheck("#showTags");
  assert.deepEqual(await categories(),[]);
  await p.check("#showGroups");
  assert.deepEqual(await categories(),["Groups"]);
  assert(await p.isChecked("#playPatched") && await p.isChecked("#playUnknown"));
  assert.equal(await mode(),"az");
  assert.deepEqual(await headings(),[]);
  assert.deepEqual(await names(),["Alpha","Dispatch 2","Dispatch 10","Zulu"]);
  await sort("group");
  assert.deepEqual(await headings(),["North","South","No Group"]);
  assert.deepEqual(await names(),["Zulu","Dispatch 2","Dispatch 10","Alpha"]);
  const north = metro.locator(".tag-head").filter({hasText:"North"});
  const zulu = metro.locator('[data-tg="metro:1"]');
  await north.tap();
  assert(await zulu.isHidden());
  assert(await p.isVisible('[data-tg="metro:2"]'));
  await p.fill("#tgFilter","zulu");
  assert(await zulu.isVisible());
  await north.tap();
  assert(await zulu.isHidden());
  await p.fill("#tgFilter","");
  assert(await zulu.isHidden());
  await p.tap("#tgGroupEdit");
  await p.tap('[data-tg="metro:2"]');
  await sort("tag");
  assert.deepEqual(await headings(),["Fire","Law","No Tag"]);
  assert.deepEqual(await names(),["Dispatch 2","Dispatch 10","Zulu","Alpha"]);
  assert(await p.isChecked('[data-tg="metro:2"] input'));
  await metro.locator(".tag-head").filter({hasText:"Fire"}).tap();
  assert(await p.isHidden('[data-tg="metro:2"]'));
  await p.fill("#tgFilter","dispatch");
  assert(await p.isVisible('[data-tg="metro:2"] input:checked'));
  await sort("az");
  assert.deepEqual(await names(),["Dispatch 2","Dispatch 10"]);
  assert(await p.isChecked('[data-tg="metro:2"] input'));
  await sort("group");
  assert.deepEqual(await p.evaluate(()=>[...app.scanner.only]),["metro:2","county:501"]);
  await p.reload();
  await ready();
  await open();
  assert.equal(await mode(),"group");
  assert(!await p.isChecked("#showTags"));
  await p.tap('[data-close="selectPanel"]');
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  const [download]=await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const file=fs.readFileSync(await download.path());
  assert.equal(JSON.parse(file).settings.tgSort,"group");
  assert.equal(JSON.parse(file).settings.showTags,false);
  await p.evaluate(()=>localStorage.removeItem("ts.showTags"));
  const folds=JSON.parse(file).settings.tgFoldedSections;
  assert.equal(folds.length,2);
  await p.evaluate(()=>localStorage.removeItem("ts.tgFoldedSections"));
  await p.evaluate(()=>localStorage.setItem("ts.tgSort",'"tag"'));
  p.on("dialog",d=>d.accept());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",{name:"test.json",mimeType:"application/json",buffer:file})]);
  await ready();
  await open();
  assert.equal(await mode(),"group");
  assert(!await p.isChecked("#showTags"));
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ts.tgFoldedSections"))),folds);
  assert.deepEqual(errors,[]);
  console.log("PASS A–Z, Groups, Tags, uncategorized last, Group Edit, filtering, live selection, reload, backup and restore");
} finally {await browser.close();}
