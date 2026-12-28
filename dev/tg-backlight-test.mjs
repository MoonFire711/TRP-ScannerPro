import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(process.env.URL || "http://localhost:8099/");
  await p.addStyleTag({ content: "#lcd { transition: none }" });
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(() => {
    const {scanner, rec} = app;
    scanner.player.play = () => {};
    scanner.player.stop = () => 0;
    window.call = (sys, tg) => {
      const entry = {path: sys + "/" + tg, record: {...rec.history[0].record, short_name: sys, talkgroup: tg, talkgroup_description: "Dispatch <East> & West"}};
      scanner.playSearchFrom([entry], 0, {autoplay: false});
      app.draw();
    };
    window.call("metro", 1001);
  });
  const bg = () => p.locator("#lcd").evaluate(el => getComputedStyle(el).backgroundColor);
  const rowBg = () => p.locator("#history tr.now td").evaluateAll(cells =>
    [...new Set(cells.map(cell => getComputedStyle(cell).backgroundColor))]);
  const original = await bg();
  const originalRow = await rowBg();
  const choose = color => p.tap('#sheet [data-backlight="' + color + '"]');
  const edit = async () => {
    await p.tap("#tgname");
    await p.waitForSelector(".sheet-tg");
  };
  const finish = async action => {
    await p.tap("#sheet [data-" + action + "]");
    await p.waitForFunction(() => !history.state?.sheet && document.querySelector("#sheet").hidden);
  };
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("ts.tgBacklights") || "{}")["metro:1001"]);
  await edit();
  assert.equal(await p.textContent(".sheet-tg > :first-child"), "Dispatch <East> & West");
  // Measure before clicking anything that could auto-scroll the dialog.
  for (const [width, height] of [[412, 915], [393, 852], [360, 800], [320, 640], [800, 360], [360, 740]]) {
    await p.setViewportSize({ width, height });
    const box = await p.locator(".sheet").evaluate(el => {
      const {top, bottom} = el.getBoundingClientRect();
      const save = el.querySelector("[data-save]").getBoundingClientRect();
      return { top, bottom, saveBottom: save.bottom, overflow: el.scrollHeight - el.clientHeight };
    });
    assert.ok(box.top >= 10 && box.bottom <= height - 10, "dialog stays inside the screen");
    if (height >= 740) {
      assert.equal(box.overflow, 0, "editor fits at " + height);
      assert.ok(box.saveBottom <= box.bottom, "SAVE visible at " + height);
    } else {
      assert.ok(box.overflow > 0);
      await p.locator("[data-save]").scrollIntoViewIfNeeded();
      assert.ok(await p.locator("[data-save]").evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
      await p.locator(".sheet").evaluate(el => el.scrollTop = 0);
    }
  }
  const colors = await p.locator("#sheet [data-backlight]").evaluateAll(nodes => nodes.map(n => n.dataset.backlight));
  assert.deepEqual(colors, ["", "orange", "green", "blue", "cyan", "red", "purple", "yellow", "white"]);
  await choose("red");
  await finish("cancel");
  assert.equal(await saved(), undefined);
  const palette = new Set();
  for (const color of colors.slice(1)) {
    await edit();
    await choose(color);
    assert.equal(await p.locator("#sheet [aria-pressed=true]").getAttribute("data-backlight"), color);
    await finish("save");
    await p.waitForSelector('#lcd[data-backlight="' + color + '"]');
    assert.equal(await saved(), color);
    palette.add(await bg());
    assert.deepEqual(await rowBg(), [await bg()]);
  }
  assert.equal(palette.size, 8);
  assert.ok(!palette.has(original));
  await edit();
  await choose("");
  await finish("save");
  await p.waitForSelector("#lcd:not([data-backlight])");
  assert.equal(await bg(), original);
  assert.deepEqual(await rowBg(), originalRow);
  await edit();
  await choose("purple");
  await finish("save");
  await p.waitForSelector('#lcd[data-backlight="purple"]');
  const purple = await bg();
  await p.tap('[data-act="pause"]');
  assert.equal(await bg(), purple);
  await p.evaluate(() => app.setNight(true));
  assert.equal(await bg(), purple);
  assert.deepEqual(await rowBg(), [purple]);
  await p.evaluate(() => app.setBacklightOff(true));
  await p.waitForSelector("#lcd:not(.lit)");
  assert.notEqual(await bg(), purple);
  assert.deepEqual(await rowBg(), [await bg()]);
  await p.evaluate(() => app.setBacklightOff(false));
  await p.waitForSelector("#lcd.lit");
  assert.equal(await bg(), purple);
  await p.evaluate(() => window.call("county", 1001));
  const night = await bg();
  assert.notEqual(night, purple);
  assert.notDeepEqual(await rowBg(), [purple]);
  await p.evaluate(() => window.call("metro", 1001));
  assert.equal(await bg(), purple);
  await p.evaluate(() => app.scanner.player.dispatchEvent(new Event("ended")));
  await p.waitForSelector('#lcd.lit[data-backlight="purple"]');
  assert.equal(await bg(), purple);
  await p.waitForSelector('#lcd:not(.lit)[data-backlight="purple"]');
  assert.deepEqual(await rowBg(), []);
  const dim = await bg();
  assert.notEqual(dim, purple);
  await p.tap("#clock");
  await p.waitForSelector('#lcd.lit[data-backlight="purple"]');
  assert.equal(await bg(), purple);
  await p.evaluate(() => window.call("county", 1001));
  assert.equal(await bg(), night);
  await p.evaluate(() => window.call("metro", 1001));
  await p.tap("#menuBtn");
  await p.click("#backupRestoreBtn");
  const [download] = await Promise.all([p.waitForEvent("download"), p.click("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const file = await download.path();
  assert.equal(JSON.parse(fs.readFileSync(file)).settings.tgBacklights["metro:1001"], "purple");
  await p.click('[data-close="menuPanel"]');
  await edit();
  await finish("clear");
  assert.equal(await saved(), undefined);
  await p.tap("#menuBtn");
  p.once("dialog", dialog => dialog.accept());
  await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", file)]);
  assert.equal(await saved(), "purple");
  await p.tap('[data-act="select"]');
  const button = p.locator('.tg-btn[data-tg="metro:1001"]');
  const border = () => button.evaluate(el => getComputedStyle(el).borderTopColor);
  assert.equal(await border(), purple);
  assert.notEqual(await button.evaluate(el => getComputedStyle(el).boxShadow), "none");
  assert.equal(await p.locator(".tg-btn[data-backlight]").count(), 1);
  await button.tap();
  await button.locator(".dot.off").waitFor();
  assert.equal(await border(), purple);
  await p.fill("#tgFilter", "1001");
  assert.equal(await border(), purple);
  await button.scrollIntoViewIfNeeded();
  await button.hover();
  await p.mouse.down();
  await p.waitForSelector(".sheet-tg");
  await p.mouse.up();
  assert.equal(await p.textContent(".sheet-tg > :first-child"), "Patrol dispatch for all districts");
  await choose("");
  await finish("save");
  assert.equal(await button.getAttribute("data-backlight"), null);
  assert.equal(await button.evaluate(el => getComputedStyle(el).boxShadow), "none");
  console.log("PASS saved backlight border, toggle, filtering and Default");
  assert.deepEqual(errors, []);
  console.log("PASS palette, save/cancel/default/clear, pause, day/night, backlight off, system isolation, end of call, backup and restore");
} finally {
  await browser.close();
}
