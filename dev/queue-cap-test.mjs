// Run the mock with EVERY=120. Exercise real concluded events while paused.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await p.tap('[data-act="live"]');
  await p.tap('[data-act="pause"]');
  await p.waitForFunction(() => app.scanner.waitingCount >= 130);
  const before = await p.evaluate(() => {
    const { scanner, rec, draw } = app;
    const query = rec.queryCalls.bind(rec);
    window.queries = 0;
    rec.queryCalls = q => { window.queries++; return query(q); };
    draw();
    return [scanner.waitingCount,scanner.queue.length,document.getElementById("queue").textContent,
      document.getElementById("searchQueue").textContent];
  });
  assert.deepEqual(before.slice(1),[100,"Q:"+before[0],"Q:"+before[0]]);
  await p.evaluate(() => { for(let i=0;i<26;i++) app.scanner.skip(); });
  await p.waitForFunction(() => app.scanner.queue.length >= 99 && app.scanner._overflow.size > 0);
  assert.equal(await p.evaluate(() => window.queries),0);
  await p.tap("#queueBtn");
  const totals = await p.evaluate(() => {
    const {scanner,draw} = app;
    draw();
    return [scanner.waitingCount, document.querySelector("#queueTotals b").textContent,
      [...document.querySelectorAll("#queueGroups b")].reduce((n,b)=>n+Number(b.textContent),0)];
  });
  assert.deepEqual(totals,[totals[0],String(totals[0]),totals[0]]);
  await p.tap("#clearQueue");
  assert.deepEqual(errors,[]);
  console.log("PASS live arrivals, both counters, 100 full records, queue totals, recent-history refill without queries");
} finally { await browser.close(); }
