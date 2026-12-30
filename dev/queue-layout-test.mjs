import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  for (const [width,height] of [[320,568],[360,740],[740,360],[412,915]]) {
    const p = await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(6000);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async () => {
      const {rec} = await import(document.querySelector('script[src*="app.js"]').src);
      return rec.connected && rec.history.length;
    });
    const ok = await p.evaluate(async () => {
      const {scanner,rec,draw} = await import(document.querySelector('script[src*="app.js"]').src);
      scanner.toggleLiveFeed();
      scanner.togglePause();
      const record = {...rec.history[0].record, stop_time_ms:Date.now()-90061000};
      for (let i=0; i<1174; i++) scanner.offer({record,path:String(i)});
      scanner.played = scanner.queue.slice();
      draw();
      const bounds = sel => document.querySelector(sel).getBoundingClientRect();
      const history = bounds(".history-wrap"), keys = bounds(".keys");
      return document.getElementById("queue").textContent === "Q:1174" &&
        (history.bottom <= keys.top + 1 || history.right <= keys.left + 1) &&
        document.getElementById("queueAge").textContent.startsWith("1:01:01:") &&
        ["#queueAge","#queue"].every(id=>bounds(id).left >= bounds("#qualityBtn").right &&
          bounds(id).right <= bounds("#lcd").right && bounds(id).bottom <= bounds(".lcd-top").bottom+1) &&
        (bounds("#queueAge").right <= bounds("#queue").left || bounds("#queueAge").top >= bounds("#queue").bottom-1);
    });
    assert.ok(ok, "history and controls fit " + width);
    await p.tap("#queueBtn");
    await p.tap("#closeQueue");
    await p.waitForTimeout(300);
    await p.tap('[data-act="search"]');
    await p.tap("#filterToggle");
    await p.tap("#saveFilters");
    await p.waitForSelector("#presetName");
    console.log("PASS queue, full history and save controls at", width, height);
    await p.close();
  }
} finally { await b.close(); }
