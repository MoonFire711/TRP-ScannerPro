import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await b.newPage({ viewport:{width:360,height:740}, isMobile:true, hasTouch:true });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.on("dialog", d => d.accept());
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  const search = '[data-act="search"]';
  await p.tap(search);
  await p.tap("#filterToggle");
  const dateColors = () => p.locator('#searchForm input[type="datetime-local"]').evaluateAll(
    inputs => inputs.map(input => getComputedStyle(input).color));
  const customColors = await dateColors();
  const green = "rgb(83, 231, 155)";
  const color = sel => p.locator(sel).evaluate(el => getComputedStyle(el).color);
  assert.ok(await p.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const range = rect(".period-label");
    return ["from","to"].every(name => rect('[name="'+name+'"]').bottom <= range.top)
      && ["#locationPick","#tagPick","#tgPick"].every(sel => rect(sel).top >= range.bottom);
  }));
  await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2");
  await p.tap("#tgPick summary");
  await p.check('#tgPick input[value="1001"]');
  await p.check('#tgPick input[value="1002"]');
  await p.click("#searchPanel h2");
  await p.selectOption('[name="period"]', "60");
  await p.fill('[name="unit"]', "1234567");
  await p.check('[name="emergency"]');
  await p.uncheck('[name="patched"]');
  const dates = () => p.evaluate(() => {
    const form = document.querySelector('[name="period"]').form;
    return [form.from.value, form.to.value];
  });
  assert.ok(await p.isDisabled('[name="from"]'));
  assert.deepEqual(await dateColors(), Array(2).fill("rgb(150, 157, 166)"));
  assert.ok((await dates()).every(Boolean));
  await p.tap("#saveFilters");
  await p.fill("#presetName", "Dispatch & emergencies");
  await p.tap("#savePreset");
  await p.waitForTimeout(300);
  await p.tap("#searchReset");
  assert.ok(await p.isEnabled('[name="from"]'));
  assert.deepEqual(await dates(), ["",""]);
  assert.equal(await p.locator("#searchForm .filter-active").count(),0);
  // Restore the other filters even if an earlier version saved Include encrypted.
  assert.equal(await p.locator('#searchForm [name="encrypted"]').count(), 0);
  await p.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem("ts.savedSearches"));
    rows[0].fields.push(["encrypted", "on"]);
    localStorage.setItem("ts.savedSearches", JSON.stringify(rows));
  });
  await p.reload();
  await p.waitForFunction(async () => (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  await p.tap(search);
  await p.tap("#savedBtn");
  await p.tap("[data-load]");
  await p.waitForTimeout(600);
  assert.equal(await p.inputValue('[name="period"]'), "60");
  assert.ok((await dates()).every(Boolean));
  assert.equal(await p.inputValue('[name="unit"]'), "1234567");
  assert.equal(await p.locator("#tgPick input:checked").count(), 2);
  assert.ok(await p.isChecked('[name="emergency"]'));
  assert.ok(!await p.isChecked('[name="patched"]'));
  await p.evaluate(async () => {
    const {rec} = await import(document.querySelector('script[src*="app.js"]').src);
    const query = rec.queryCalls.bind(rec);
    rec.queryCalls = q => { window.lastQuery = q; return query(q); };
  });
  await p.tap("#filterToggle");
  for (const field of ["period","unit"]) assert.equal(await color('[name="'+field+'"]'),green);
  assert.equal(await color("#locationPick summary"),green);
  assert.equal(await color("#tgPick summary"),green);
  assert.notEqual(await color('[name="sort"]'),green);
  assert.notEqual(await color('label:has(> [name="emergency"])'),green);
  assert.deepEqual(await dateColors(), Array(2).fill("rgb(150, 157, 166)"));
  for (const range of ["today","yesterday","15","60","360","1440","10080","43200"]) {
    await p.evaluate(() => { window.lastQuery = null; });
    await p.selectOption('[name="period"]', range);
    await p.waitForFunction(() => !!window.lastQuery);
    assert.ok(await p.evaluate(range => {
      const q = window.lastQuery;
      const form = document.querySelector('[name="period"]').form;
      const start = new Date(form.from.value).getTime();
      const end = new Date(form.to.value).getTime();
      if (!form.from.disabled || !form.to.disabled || start !== Math.floor(q.from / 60000)*60000) return false;
      if (range === "yesterday" ? end !== q.to : Math.abs(Date.now()-end) > 63000) return false;
      const midnight = new Date().setHours(0,0,0,0);
      if (range === "today") return q.from === midnight;
      if (range === "yesterday") return q.to === midnight && q.from === new Date(midnight).setDate(new Date(midnight).getDate()-1);
      return Math.abs(Date.now() - q.from - Number(range)*60000) < 3000;
    }, range), range);
  }
  await p.selectOption('[name="period"]', "");
  assert.deepEqual(await dates(), ["",""]);
  assert.notEqual(await color('[name="period"]'),green);
  assert.equal(await p.locator("#searchForm .filter-active").count(),3);
  assert.deepEqual(await dateColors(), customColors);
  await p.fill('[name="from"]', "2026-01-01T10:15");
  assert.deepEqual(await dates(), ["2026-01-01T10:15",""]);
  await p.fill('[name="to"]', "2026-01-01T12:30");
  assert.deepEqual(await dates(), ["2026-01-01T10:15","2026-01-01T12:30"]);
  assert.deepEqual(await dateColors(), [green,green]);
  for (const [from, to] of [
    ["2026-01-01T11:15", "2026-01-01T12:30"],
    ["2026-01-01T12:30", "2026-01-01T12:30"],
    ["2026-01-01T12:31", "2026-01-02T12:31"],
    ["2026-03-07T14:05", "2026-03-08T14:05"],
    ["2026-12-31T23:59", "2027-01-01T23:59"],
    ["2028-02-28T07:30", "2028-02-29T07:30"]
  ]) {
    await p.fill('[name="from"]', from);
    assert.deepEqual(await dates(), [from, to]);
  }
  console.log("PASS From moves an earlier To to the next calendar day at the same time");
  console.log("PASS saved filters survive reload, reset, multiple talkgroups and all relative dates");
  await p.click('[data-close="searchPanel"]');
  await p.waitForTimeout(300);
  await p.tap("#menuBtn");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backupBtn")]);
  const backup = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  assert.equal(backup.settings.savedSearches[0].name, "Dispatch & emergencies");
  await p.click('[data-close="menuPanel"]');
  await p.waitForTimeout(300);
  await p.tap(search);
  await p.tap("#savedBtn");
  await p.tap("[data-remove]");
  assert.equal(await p.locator("[data-load]").count(), 0);
  assert.deepEqual(errors, []);
  await p.tap("#closeSaved");
  await p.waitForTimeout(300);
  await p.click('[data-close="searchPanel"]');
  await p.waitForTimeout(300);
  await p.tap("#menuBtn");
  await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", await dl.path())]);
  await p.waitForFunction(async () => (await import(document.querySelector('script[src*="app.js"]').src)).rec.connected);
  await p.tap(search);
  await p.tap("#savedBtn");
  assert.match(await p.innerText("[data-load]"), /Dispatch & emergencies/);
  assert.deepEqual(errors, []);
  console.log("PASS saved search backup, deletion and restore");
} finally { await b.close(); }
