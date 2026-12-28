// Use a local mock only. Exercise narrow and standard phone sizes, then test the timer.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const url = process.env.URL ?? "http://localhost:8099/";
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  p.setDefaultTimeout(7000);
  p.on("pageerror", e => errors.push(e.message));
  p.on("dialog", d => d.accept());
  await p.goto(url);
  await p.waitForFunction(async () => (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  await p.evaluate(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    const { scanner, rec } = app;
    scanner.toggleLiveFeed();
    scanner.togglePause();
    for (const i of [90, 20, 2]) {
      const sample = rec.history[0];
      scanner.offer({ ...sample, path: "test" + i, record: { ...sample.record, stop_time_ms: Date.now() - i * 1000 } });
    }
  });
  await p.waitForSelector("#queueAge:not(:empty)");
  await p.tap("#queueBtn");
  await p.waitForSelector("#queueTotals");
  assert.match(await p.innerText("#queueTotals"), /Estimated playback/);
  assert.match(await p.innerText("#queueTotals"), /WAITING BY TALKGROUP/);
  await p.tap("#catchQueue");
  await p.waitForTimeout(250);
  assert.ok(await p.evaluate(() => !app.scanner.paused && app.scanner.player.rate === 1.4 && app.speed === 1));
  await p.tap("#queueBtn");
  await p.tap("#recentQueue");
  await p.waitForTimeout(250);
  assert.equal(await p.evaluate(() => app.scanner.current.entry.path), "test20");
  await p.tap("#queueBtn");
  await p.tap("#clearQueue");
  assert.equal(await p.evaluate(() => app.scanner.queue.length), 0);
  await p.waitForTimeout(300);
  await p.tap("#queueBtn");
  await p.tap("#jumpQueue");
  assert.ok(await p.evaluate(() => app.scanner.liveFeed && !app.scanner.paused));
  await p.waitForTimeout(300);
  assert.ok(await p.evaluate(() => app.scanner.player.rate === app.speed));
  for (const speed of [0.8, 1.4, 1.8]) {
    await p.evaluate(speed => {
      const {scanner, rec} = app;
      const slider = document.getElementById("speedSlider");
      slider.value = speed;
      slider.dispatchEvent(new Event("input"));
      scanner.togglePause();
      scanner.offer({...rec.history[0], path:"speed-"+speed});
    }, speed);
    await p.tap("#queueBtn");
    await p.tap("#catchQueue");
    await p.waitForTimeout(450);
    assert.equal(await p.evaluate(()=>app.scanner.player.rate), Math.max(speed, 1.4));
    assert.equal(await p.evaluate(()=>app.speed), speed);
    await p.waitForFunction(()=>!app.scanner.current);
    assert.equal(await p.evaluate(()=>app.scanner.player.rate), speed);
  }
  await p.tap("#menuBtn");
  assert.deepEqual(await p.locator("#maxAge option").allTextContents(),
    ["Unlimited", "10 minutes", "5 minutes", "3 minutes", "1 minute"]);
  await p.selectOption("#maxAge", "60");
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.maxAge")), "60");
  console.log("PASS queue sheet, skip, clear, jump and max age");
  for (const [minutes, display] of [["1440","24:00:00"], ["90","01:30:00"], ["1","00:01:00"]]) {
    await p.fill("#sleepMinutes", minutes);
    await p.tap("#sleepStart");
    assert.equal(await p.textContent("#sleepLeft"), display + " left");
  }
  await p.waitForFunction(() => document.querySelector("#sleepLeft").textContent === "00:00:59 left");
  await p.tap("#sleepCancel");
  assert.equal(await p.textContent("#sleepLeft"), "Off");
  await p.tap("#sleepStart");
  // Model a suspended browser returning after the deadline. Simulate a refused close.
  await p.evaluate(() => {
    let disconnected = false;
    const closeSocket = WebSocket.prototype.close;
    WebSocket.prototype.close = function (...args) {
      const result = closeSocket.apply(this, args);
      disconnected = this.readyState >= WebSocket.CLOSING;
      return result;
    };
    window.close = () => sessionStorage.setItem("atClose", JSON.stringify({
      idle: app.scanner.idle, active: app.scanner.liveFeed, disconnected, asleep: app.scanner.player.asleep
    }));
    const now = Date.now();
    Date.now = () => now + 61000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForURL("**/sleep.html");
  assert.deepEqual(await p.evaluate(() => JSON.parse(sessionStorage.atClose)),
    { idle:true, active:false, disconnected:true, asleep:true });
  assert.equal(await p.locator("script").count(), 0);
  await p.click("a");
  await p.waitForSelector("#menuBtn");
  assert.equal(await p.inputValue("#maxAge"), "60");
  assert.equal(await p.textContent("#sleepLeft"), "Off");
  assert.deepEqual(errors, []);
  console.log("PASS timer cancel, expiry, Live Feed off, player asleep, disconnect and static fallback");
} finally { await browser.close(); }
