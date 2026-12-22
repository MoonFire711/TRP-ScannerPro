// Run against the mock with BULK=1 and EVERY=9999999.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  const expected = await p.evaluate(async()=>{
    const calls = [];
    let cursor;
    do {
      const page = await app.rec.queryCalls({cursor,limit:500});
      calls.push(...page.entries.map(e=>e.path));
      cursor = page.next;
    } while(cursor);
    return calls;
  });
  assert.equal(expected.length,8005);
  const rows = () => p.locator("#results tr[data-path]").evaluateAll(rs=>rs.map(r=>r.dataset.path));
  const wait = n => p.waitForFunction(n=>document.querySelectorAll("#results tr[data-path]").length===n &&
    !document.querySelector("#searchMore").disabled,n);
  const more = async n => { await p.click("#searchMore"); await wait(n); };
  await p.click('[data-act="search"]');
  await wait(500);
  assert.deepEqual(await rows(),expected.slice(0,500));
  await more(1000);
  assert.deepEqual(await rows(),expected.slice(0,1000));
  await p.click("#filterToggle");
  await p.selectOption('[name="sort"]',"asc");
  await wait(500);
  expected.reverse();
  assert.deepEqual(await rows(),expected.slice(0,500));
  await p.click("#filterToggle");
  for(let i=1000;i<=8500;i+=500) {
    const count=Math.min(i,expected.length);
    await more(count);
    assert.deepEqual(await rows(),expected.slice(0,count));
  }
  assert(await p.isHidden("#searchMore"));
  console.log("PASS all 8005 calls in order, 500 at a time and final five");
  await p.click("#filterToggle");
  await p.selectOption('#searchForm [name="system"]',"metro");
  await p.uncheck('[name="patched"]');
  await p.click("#tgPick summary");
  for(const tg of [1001,1002]) await p.check('#tgPick [value="'+tg+'"]');
  await p.click("#searchStatus");
  await wait(50);
  await p.click("#filterToggle");
  await more(100);
  assert.deepEqual(await rows(),expected.slice(0,100));
  console.log("PASS merged ascending talkgroups, 50 at a time");

  // Force a page boundary inside a single timestamp and put calls immediately
  // outside the selected dates. Only half of the remaining calls match locally.
  await p.evaluate(()=>{
    const base = new Date("2026-01-01T00:00").getTime();
    const calls = Array.from({length:2402},(_,i)=>{
      const t = i===0 ? base-1 : i===2401 ? base+3600000 : i<=1100 ? base : base+i*1000;
      return {path:"call"+i,record:{...app.rec.history[0].record,start_time_ms:t,call_length:i%2?1:5}};
    }).reverse();
    app.rec.queryCalls = async ({from,to,limit,cursor})=>{
      const rows = calls.filter(e=>e.record.start_time_ms>=from && e.record.start_time_ms<to);
      const start = Number(cursor||0), end = start+limit;
      return {entries:rows.slice(start,end),next:end<rows.length?String(end):undefined};
    };
  });
  for (const sort of ["asc","desc"]) {
    await p.evaluate(sort=>{
      const f=document.querySelector("#searchForm");
      f.reset();
      f.from.value="2026-01-01T00:00";
      f.to.value="2026-01-01T01:00";
      f.minLen.value="5";
      f.sort.value=sort;
      f.requestSubmit();
    },sort);
    await wait(500);
    await more(1000);
    await more(1200);
    assert(await p.isHidden("#searchMore"));
    const paths=Array.from({length:1200},(_,i)=>"call"+(i+1)*2);
    assert.deepEqual(await rows(),sort==="asc"?paths:paths.reverse());
  }
  assert.deepEqual(errors,[]);
  console.log("PASS identical timestamps, local filters, date boundaries and final partial pages");
} finally {await browser.close();}
