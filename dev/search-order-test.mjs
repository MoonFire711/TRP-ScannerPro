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
  assert.equal(await p.textContent("#searchStatus"),"500 results so far");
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
  await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2");
  await p.check('[name="excludePatched"]');
  await p.click("#tgPick summary");
  for(const tg of [1001,1002]) await p.check('#tgPick [value="'+tg+'"]');
  await p.click("#searchPanel .panel-head h2");
  await wait(50);
  await p.click("#filterToggle");
  await more(100);
  assert.deepEqual(await rows(),expected.slice(0,100));
  console.log("PASS merged ascending talkgroups, 50 at a time");

  // The oldest 6,000 calls fail either Site or Tag. Both are checked locally.
  await p.evaluate(()=>{
    const base = Date.now() - 86400000;
    const calls = Array.from({length:6650},(_,i)=>{
      const dispatch = i>=6000 || i%2===0;
      return {path:"site"+i,record:{...app.rec.history[0].record, short_name:"metro",
        site:i>=6000 || !dispatch ? "Site 1" : "Elsewhere", talkgroup:dispatch?1001:1002,
        talkgroup_group_tag:dispatch?"Law Dispatch":"Law Tac", start_time_ms:base+i*10000}};
    }).reverse();
    app.rec.queryCalls = async ({system,from=0,to=Infinity,limit,cursor})=>{
      if (system!=="metro") throw new Error("Missing system");
      const rows = calls.filter(e=>e.record.start_time_ms>=from && e.record.start_time_ms<to);
      const start = Number(cursor||0), end = start+limit;
      return {entries:rows.slice(start,end),next:end<rows.length?String(end):undefined};
    };
  });
  for (const sort of ["asc","desc"]) {
    await p.evaluate(sort=>{
      const f=document.querySelector("#searchForm");
      f.reset();
      f.querySelector('[data-system="metro"] [data-site="Site 1"]').click();
      document.querySelector('#tagPick [value="Law Dispatch"]').checked=true;
      f.sort.value=sort;
      f.requestSubmit();
    },sort);
    await wait(500);
    await more(650);
    // In descending order a partial batch can leave older calls to rule out.
    if (await p.isVisible("#searchMore")) {
      await p.click("#searchMore");
      await p.waitForSelector("#searchMore",{state:"hidden"});
    }
    const paths=Array.from({length:650},(_,i)=>"site"+(6000+i));
    assert.deepEqual(await rows(),sort==="asc"?paths:paths.reverse());
    assert(await p.isHidden("#searchMore"));
  }
  console.log("PASS both orders with blank dates and 6,000 nonmatching calls before site and tag matches");

  await p.evaluate(()=>{
    const f=document.querySelector("#searchForm");
    f.sort.value="asc";
    f.emergency.checked=true;
    const query=app.rec.queryCalls;
    window.sparseQuery=query;
    app.rec.queryCalls=async q=>{
      const page=await query(q);
      for (const e of page.entries) e.record.emergency=0;
      return page;
    };
    f.requestSubmit();
  });
  await p.waitForFunction(()=>document.querySelector("#searchStatus").textContent==="0 results");
  assert(await p.isHidden("#searchMore"));
  assert.deepEqual(await rows(),[]);
  await p.evaluate(()=>{
    const query=app.rec.queryCalls;
    app.rec.queryCalls=async q=>{
      if (document.querySelector("#searchStatus").textContent.includes("calls checked")) {
        await new Promise(resolve=>window.resumeOldQuery=resolve);
      }
      return query(q);
    };
    document.querySelector("#searchForm").requestSubmit();
  });
  await p.waitForFunction(()=>!!window.resumeOldQuery);
  await p.evaluate(()=>{
    app.rec.queryCalls=window.sparseQuery;
    const f=document.querySelector("#searchForm");
    f.emergency.checked=false;
    f.sort.value="desc";
    f.requestSubmit();
  });
  await wait(500);
  await p.evaluate(()=>window.resumeOldQuery());
  await p.waitForTimeout(150);
  assert.equal((await rows())[0],"site6649");
  assert.equal(await p.textContent("#searchStatus"),"500 results so far");
  console.log("PASS no matches and filter changes during extended searches");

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
