import { chromium } from "playwright";
// Search reloads its results every time it opens: calls recorded while it was closed show at the
// top, with the filters still applied, and the filters stay as they were. A result still playing
// is brought back into view.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
const top = () => p.evaluate(() => document.querySelector("#results tr[data-i]")?.dataset.path ?? null);
const count = () => p.$$eval("#results tr[data-i]", (r) => r.length);
const newest = () => p.evaluate(() => document.querySelector("#history tr[data-i]") ? true : false);
await p.tap('[data-act="live"]'); await p.waitForTimeout(500); // sound on, live feed on so calls arrive
await p.tap('[data-act="search"]'); await p.waitForTimeout(2000);
const t1 = await top(), n1 = await count();
ok("results on first opening", !!t1 && n1 > 0, `${n1}`);
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(9000); // a couple of calls are recorded
await p.tap('[data-act="search"]'); await p.waitForTimeout(2000);
const t2 = await top();
ok("reopened: newer calls at the top", t2 && t2 !== t1, `${t1} -> ${t2}`);
// With a filter: system set, then closed and reopened later: still filtered, and fresh.
await p.click("#filterToggle"); await p.waitForTimeout(200);
await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(1500);
const sys = await p.evaluate(()=>new FormData(document.querySelector("#searchForm")).get("system") || "");
const before = await top();
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(12000);
await p.tap('[data-act="search"]'); await p.waitForTimeout(2000);
ok("filter kept after reopening", (await p.evaluate(()=>new FormData(document.querySelector("#searchForm")).get("system") || "")) === sys && !(await p.evaluate(() => document.getElementById("filterCount").hidden)));
const rowsSys = await p.$$eval("#results tr[data-i]", (r) => r.map((x) => x.dataset.path));
ok("reopened with a filter: still only that system", rowsSys.length > 0 && rowsSys.every((x) => x.includes(sys)), `${sys} ${rowsSys.slice(0, 3)}`);
ok("reopened with a filter: fresh", (await top()) !== before, `${before} -> ${await top()}`);
// A result playing: reopened, the playing line is in view again.
await p.locator('#results tr[data-i="20"] button.play-btn').click(); await p.waitForTimeout(800);
await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(6000);
await p.tap('[data-act="search"]'); await p.waitForTimeout(3000);
const vis = await p.evaluate(() => { const tr = document.querySelector("#results tr.now"); const body = document.querySelector("#searchPanel .panel-body").getBoundingClientRect(); if (!tr) return null; const r = tr.getBoundingClientRect(); return r.top >= body.top && r.bottom <= body.bottom; });
ok("reopened while a result plays: its line is in view", vis === true, String(vis));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
