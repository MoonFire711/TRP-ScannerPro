import { chromium } from "playwright";
import assert from "node:assert/strict";
// Deterministic batch and pagination checks using the actual browser client.
const b = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await b.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  const stats = await p.evaluate(async () => {
    const {scanner:s,rec,draw} = app;
    const base = Date.now() - 400000;
    const calls = Array.from({length:175}, (_,i) => ({path:"r"+i, record:{
      start_time_ms:base+(i===101 ? 98 : i)*1000, stop_time_ms:base+(i+2)*1000, call_length:2,
      short_name:"metro", talkgroup:i<100?1001:2001
    }}));
    const queries = [];
    rec.queryCalls = async q => {
      queries.push([(q.from-base)/1000,q.to-base,q.cursor]);
      const found = calls.filter(e=>e.record.start_time_ms>=q.from && e.record.start_time_ms<q.to).reverse();
      if (q.from===base+98000 && !q.cursor) return {entries:found.slice(0,10),next:"older"};
      return {entries:q.cursor ? found.slice(10) : found};
    };
    s.toggleLiveFeed();
    s.togglePause();
    for(const c of calls) s.offer(c);
    draw();
    window.advance = async n => {
      for(let i=0;i<n;i++) s.skip();
      while(s._refilling) await new Promise(r=>setTimeout(r,5));
      draw();
    };
    window.queries = queries;
    return [s.waitingCount,s.queue.length,queries.length];
  });
  assert.deepEqual(stats,[175,100,0]);
  await p.tap("#queueBtn");
  assert.deepEqual(await p.locator("#queueTotals b").allTextContents().then(x=>x.slice(0,2)),["175","5:50"]);
  assert.deepEqual(await p.locator("#queueGroups b").allTextContents(),["100","75"]);
  await p.tap("#closeQueue");
  await p.evaluate(()=>advance(24));
  assert.equal(await p.evaluate(()=>queries.length),0);
  await p.evaluate(()=>advance(1));
  assert.deepEqual(await p.evaluate(()=>queries),[[98,124001,undefined],[98,124001,"older"]]);
  await p.evaluate(()=>advance(50));
  assert.deepEqual(await p.evaluate(()=>queries.slice(2)),[[125,149001,undefined],[150,174001,undefined]]);
  assert.deepEqual(await p.evaluate(()=>app.scanner.queue.map(e=>e.path)),Array.from({length:100},(_,i)=>"r"+(75+i)));
  assert.equal(await p.textContent("#queue"),"Q:100");
  assert.deepEqual(errors,[]);
  console.log("PASS 175 calls, two talkgroups, correct duration, exact overlap retrieval, pagination and bounded requests");
} finally { await b.close(); }
