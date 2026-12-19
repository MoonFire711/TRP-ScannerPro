// Drop a mock socket with a call-store query pending. No real recorder required.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
  await page.goto(process.env.URL ?? "http://localhost:8099/");
  await page.waitForFunction(async () => {
    const { rec } = await import(document.querySelector('script[src*="app.js"]').src);
    return rec.connected && rec.history.length > 0;
  });
  await page.evaluate(async () => {
    const { rec, scanner } = await import(document.querySelector('script[src*="app.js"]').src);
    const query = rec.queryCalls.bind(rec);
    window.queries = 0;
    rec.queryCalls = (q) => {
      if (++window.queries > 1) return query(q);
      rec._ws.close();
      return new Promise(() => {});
    };
    scanner.toggleLiveFeed();
    scanner.togglePause();
    const stored = (await query({limit: 10})).entries.find(e => !rec.history.some(x => x.path === e.path));
    scanner._defer(stored);
    scanner._refill();
  });
  await page.waitForFunction(() => window.queries >= 2, null, { timeout: 10000 });
  await page.waitForFunction(async () => {
    const { scanner } = await import(document.querySelector('script[src*="app.js"]').src);
    return scanner.queue.length > 0 && scanner._overflow.size === 0;
  });
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => window.queries), 2);
  console.log("PASS disconnect released pending query and reconnect refilled once");
} finally {
  await browser.close();
}
