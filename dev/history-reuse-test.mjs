// Check actual DOM identity as well as displayed data. Uses mock calls without playing audio.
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
  const result = await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    const { scanner, drawHistory, setTgName, rec } = app;
    const body = document.getElementById("history");
    const sample = rec.history[0];
    if (!sample) throw Error("Mock recorder needs history");
    const entry = (i) => ({ ...sample, path: "mock" + i });
    scanner.played = Array.from({ length: 100 }, (_, i) => entry(i));
    drawHistory();
    const rows = [...body.children];
    for (let i = 0; i < 100; i++) {
      scanner.current = { from: "replay", entry: scanner.played[i] };
      drawHistory();
      if (body.querySelector("tr.now") !== rows[i]) throw Error("Wrong replay highlight");
    }
    const evicted = scanner.played[99];
    scanner.current = null;
    scanner.played = [entry(101), ...scanner.played.slice(0, 99)];
    drawHistory();
    const kept = rows.filter((row, i) => row === body.children[i + 1] && row.dataset.i === String(i + 1)).length;
    // Simulate the recorder retaining the old entry after its row leaves History.
    scanner.played = [evicted, ...scanner.played.slice(0, 99)];
    drawHistory();
    if (body.firstElementChild === rows[99]) throw Error("Evicted row was still cached");
    const { short_name, talkgroup } = sample.record;
    setTgName(short_name + ":" + talkgroup, "Test rename");
    drawHistory();
    return [kept, body.children.length, body.querySelector(".c-name").textContent, body.querySelectorAll(".now").length];
  });
  assert.deepEqual(result, [99, 100, "Test rename", 0]);
  console.log("PASS 100 replay highlights, 99 rows reused on insertion, alias refreshed");
} finally {
  await browser.close();
}
