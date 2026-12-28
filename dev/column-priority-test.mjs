import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const b = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await b.newPage({viewport:{width:360,height:800}});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  const star = (list,id) => p.locator(`#${list}Cols [data-id="${id}"] .col-star`);
  const close = async panel => {
    await p.click(`[data-close="${panel}"]`);
    await p.waitForSelector("#"+panel,{state:"hidden"});
  };
  const history = async () => { await p.click("#menuBtn"); await p.click("#historyColsBtn"); };
  const sizes = id => p.locator("#"+id+" th").evaluateAll(ths=>ths.map(t=>t.offsetWidth));
  const checkGap = async selector => {
    const gaps = await p.locator(selector).evaluateAll(cells=>cells.map(td=>getComputedStyle(td).paddingInlineStart));
    assert(gaps.length && gaps.every(v=>v==="6px"),gaps.join());
  };
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.history.length>0;
  });
  await p.evaluate(()=>{
    const e=app.rec.history[0];
    window.sample=(name,unit)=>{
      app.scanner.played=[{...e,record:{...e.record,talkgroup_tag:name,srcList:[{src:123,tag:unit}]}}];
      app.drawHistory();
    };
    sample("A".repeat(45),"B".repeat(45));
  });
  const before=await sizes("historyHead");
  assert(before[2]>before[3]*1.6,before.join());
  await checkGap("#history tr:first-child td");
  // At 360px the Unit names heading itself needs all of its share.
  await p.setViewportSize({width:450,height:800});
  await p.waitForFunction(()=>document.querySelector("#historyHead .c-name").offsetWidth>160);
  const wide=await sizes("historyHead");
  await p.evaluate(()=>sample("A".repeat(45),"B"));
  assert((await sizes("historyHead"))[2]>wide[2]);
  await p.evaluate(()=>sample("A".repeat(45),"B".repeat(45)));
  await history();
  assert.equal(await star("history","name").getAttribute("aria-pressed"),"true");
  assert.equal(await star("history","time").count(),0);
  await star("history","unitNames").click();
  const both=await sizes("historyHead");
  assert(Math.abs(both[2]-both[3])<=1);
  await star("history","name").click();
  const reversed=await sizes("historyHead");
  assert(reversed[3]>reversed[2]*1.6);
  await close("historyColsPanel");
  await close("menuPanel");
  await p.click('[data-act="search"]');
  await p.waitForSelector("#results tr");
  await checkGap("#results tr:first-child td:not(:first-child)");
  const still=await sizes("resultsHead");
  assert(still[3]>still[4],still.join());
  await p.click("#columnsBtn");
  assert.equal(await star("still","name").getAttribute("aria-pressed"),"true");
  assert.equal(await p.locator("#stripCols .col-star").count(),0);
  await star("still","name").click();
  await close("columnsPanel");
  assert(!await p.locator(".results.weighted").count());
  await close("searchPanel");
  await p.reload();
  await history();
  assert.equal(await star("history","unitNames").getAttribute("aria-pressed"),"true");
  await close("historyColsPanel");
  await close("menuPanel");
  await p.setViewportSize({width:1320,height:900});
  await p.reload();
  await history();
  assert.equal(await star("history","unitNames").getAttribute("aria-pressed"),"false");
  await star("history","unitNames").click();
  await close("historyColsPanel");
  await close("menuPanel");
  await p.click('[data-act="search"]');
  await p.click("#columnsBtn");
  await star("still","unitNames").click();
  await close("columnsPanel");
  await close("searchPanel");
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  const [download]=await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const path=await download.path();
  const {settings}=JSON.parse(await fs.readFile(path,"utf8"));
  const expected={"cols.history.priority":["unitNames"],"cols.still.priority":[],
    "cols.desk.history.priority":["name","unitNames"],"cols.desk.still.priority":["name","unitNames"]};
  for (const [k,v] of Object.entries(expected)) assert.deepEqual(settings[k],v);
  await p.evaluate(()=>localStorage.clear());
  p.once("dialog",d=>d.accept());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",path)]);
  for (const [k,v] of Object.entries(expected))
    assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem("ts."+key)),k),v);
  await history();
  await p.click('[data-col-defaults="history"]');
  assert.equal(await star("history","unitNames").getAttribute("aria-pressed"),"false");
  assert.equal(await star("history","name").getAttribute("aria-pressed"),"true");
  assert.deepEqual(errors,[]);
  console.log("PASS widths, gaps, default, multiple stars, separate choices, backup and restore");
} finally { await b.close(); }
