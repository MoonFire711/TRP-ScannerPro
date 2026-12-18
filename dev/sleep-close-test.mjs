// A real one-minute timer in a script-opened tab. No mock clock or replacement close().
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const host = await browser.newPage();
  const [p] = await Promise.all([host.waitForEvent("popup"), host.evaluate(url => { window.open(url); }, process.env.URL ?? "http://localhost:8099/")]);
  await p.waitForSelector("#menuBtn");
  await p.click('[data-act="live"]');
  await p.click("#menuBtn");
  await p.fill("#sleepMinutes", "1");
  const start = Date.now();
  const closed = p.waitForEvent("close", {timeout: 75000});
  await p.click("#sleepStart");
  await closed;
  assert.ok(Date.now() - start >= 59000);
  console.log("PASS actual browser tab closed after one minute");
} finally { await browser.close(); }
