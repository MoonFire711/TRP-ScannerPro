import { chromium } from "playwright";
// Search RESET clears every filter: dates, system, talkgroup / tag / group ticks (even after the
// lists were redrawn, e.g. by picking a system or reopening Search), unit, length, sort, checkboxes.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const state = () => p.evaluate(() => { const f = document.getElementById("searchForm");
  return { from: f.from.value, to: f.to.value, system: new FormData(f).get("system"), unit: f.unit.value, minLen: f.minLen.value, sort: f.sort.value,
    emergency: f.emergency.checked, bookmarks: f.bookmarks.checked, download: f.download.checked,
    ticked: [...f.querySelectorAll('input[name="talkgroup"]:checked, input[name="tag"]:checked, input[name="group"]:checked')].map(c => c.name + ":" + c.value),
    labels: ["tgPick","tagPick","locationPick"].map(id => document.querySelector(`#${id} summary`).textContent),
    options: { tags: f.querySelectorAll('input[name="tag"]').length, groups: f.querySelectorAll('input[name="group"]').length } }; });
const tick = async (id, n) => { await p.click(`#${id} summary`); for (let i = 0; i < n; i++) await p.locator(`#${id} .tg-options input[type="checkbox"]:visible`).nth(i).check(); await p.click("#searchPanel .panel-head h2"); };
const fill = async () => {
  await p.fill('[name="from"]', "2026-12-01T00:00"); await p.fill('[name="to"]', "2026-12-31T00:00");
  await tick("tagPick", 2); await p.click("#tagPick summary"); await p.click('[data-tab="tag"]');
  await p.locator('[name="tag"]').first().check(); await p.click("#searchPanel h2");
  await p.click("#locationPick summary"); await p.check('#locationPick [value="county"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(300); // redraws the tag and group lists
  await tick("tgPick", 2);
  await p.fill('[name="unit"]', "1234567"); await p.fill('[name="minLen"]', "3");
  await p.selectOption('[name="sort"]', "asc");
  await p.check('[name="emergency"]'); await p.check('[name="bookmarks"]'); await p.check('[name="download"]');
  await p.waitForTimeout(400);
};
let bad = 0;
const check = (when, s) => {
  const ok = !s.from && !s.to && !s.system && !s.unit && !s.minLen && s.sort === "desc" && !s.emergency && !s.bookmarks && !s.download && !s.ticked.length
    && s.labels[0] === "All talkgroups" && s.labels[1] === "All groups/tags" && s.labels[2] === "All systems";
  if (!ok) bad++; console.log(when, ok ? "PASS" : "FAIL", JSON.stringify(s));
};
await p.tap('[data-act="search"]'); await p.waitForTimeout(1200); await p.click("#filterToggle"); await p.waitForTimeout(200); // open the folded filters
await fill(); const before = await state(); console.log("filled:", JSON.stringify(before));
if (before.options.groups < 2 || before.options.tags < 2) { console.log("FAIL: mock data needs at least 2 tags and 2 groups"); bad++; }
await p.click("#searchReset"); await p.waitForTimeout(600); check("after RESET:", await state());
// Again after closing and reopening Search (the lists are redrawn on open).
await fill(); await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="search"]'); await p.waitForTimeout(800); await p.click("#filterToggle"); await p.waitForTimeout(200); // open the folded filters
await p.click("#searchReset"); await p.waitForTimeout(600); check("after reopen + RESET:", await state());
// RESET sits at the bottom right, below every filter (v0.7.7).
{ const pos = await p.evaluate(() => { const f = document.getElementById("searchForm"), r = document.getElementById("searchReset").getBoundingClientRect();
    const lowest = Math.max(...[...f.querySelectorAll(":scope > label, :scope > .multi-field")].map((e) => e.getBoundingClientRect().bottom)); const fr = f.getBoundingClientRect();
    return { right: Math.abs(r.right - fr.right) < 2, below: r.top >= lowest - 1 }; });
  const ok = pos.right && pos.below; if (!ok) bad++; console.log("RESET at the bottom right:", ok ? "PASS" : "FAIL", JSON.stringify(pos)); }
// Results go back to the unfiltered list.
console.log("results rows:", await p.locator("#results tr").count());
console.log(errs.length ? "page errors: " + errs : "no page errors"); console.log(bad ? `${bad} FAILED` : "ALL PASS");
await b.close();
