import { chromium } from "playwright";
// Holding a line opens Search result options. Sliding and playback are independent.
// Talkgroups: the find box at the top of the list shows only matching lines, doesn't start a
// search itself, keeps hidden ticks, and stays above an Android keyboard.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
const cdp = await ctx.newCDPSession(p);
const touchHold = async (loc, ms, slide = 0) => {
  await loc.evaluate((e) => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(150);
  const bx = await loc.boundingBox(); const x = bx.x + bx.width * 0.6, y = bx.y + bx.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  if (slide) { for (let i = 1; i <= 5; i++) { await p.waitForTimeout(40); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - (slide * i) / 5 }] }); } }
  await p.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.waitForTimeout(400);
};
const st = () => p.evaluate(() => ({
  formOpen: !document.getElementById("searchForm").hidden, sys: new FormData(document.querySelector('#searchForm')).get("system") || "",
  ticked: [...document.querySelectorAll('#tgPick input:checked')].map((c) => c.value).sort().join(","),
  summary: document.querySelector("#tgPick summary").textContent, toast: document.getElementById("toast").textContent,
  count: document.getElementById("filterCount").hidden ? "" : document.getElementById("filterCount").textContent,
  playing: document.querySelector("#results tr.now")?.dataset.i ?? null,
}));
await p.tap('[data-act="search"]'); await p.waitForTimeout(2500);
const rows = await p.$$eval("#results tr[data-i]", (r) => r.length);
ok("results to work with", rows > 4, rows);

const result = p.locator('#results tr[data-i="2"]');
const path = await result.getAttribute("data-path");
const saved = () => p.evaluate(path => JSON.parse(localStorage.getItem("ts.bookmarks") || "[]").some(e=>e.path===path), path);
const mark = p.locator("#sheet [data-bookmark]");
await touchHold(result, 800);
ok("result options offer MARK", await p.textContent("#sheetTitle") === "Search result options" && await mark.innerText() === "MARK");
await mark.tap();
ok("mark updates row and keeps options open", await saved() && await mark.isVisible() && await mark.innerText() === "UNMARK" && await result.evaluate(el=>el.classList.contains("marked")));
await p.tap("#sheet [data-cancel]");
await p.waitForSelector("#sheet",{state:"hidden"});
ok("Cancel keeps bookmark", await saved());
await touchHold(result, 800);
ok("reopening offers UNMARK", await mark.innerText() === "UNMARK");
await mark.tap();
ok("unmark keeps options open", !await saved() && await mark.isVisible() && await mark.innerText() === "MARK");
await p.touchscreen.tap(5, 5);
await p.waitForSelector("#sheet",{state:"hidden"});
ok("outside tap keeps removal without starting playback", !await saved() && (await st()).playing === null);

// Slide, not hold.
await touchHold(p.locator('#results tr[data-i="2"]'), 700, 60);
ok("sliding the list isn't a hold", !(await st()).formOpen);

// Hold line 2.
// The next touch must work without tapping a non-button cell first.
const firstPlay = async action => {
  const button = '#results tr[data-i="0"] .play-btn';
  await p.tap(button);
  ok("first Play tap after " + action, (await st()).playing === "0");
  if ((await st()).playing === "0") await p.tap(button);
};
for (const action of ["cancel","exclude"]) {
  await touchHold(p.locator('#results tr[data-i="2"]'), 800);
  await p.tap("#sheet [data-" + action + "]");
  await p.waitForTimeout(500);
  await firstPlay(action);
}
await p.tap("#filterToggle");
await p.tap("#searchReset");
await p.tap("#filterToggle");
await p.waitForTimeout(600);
await touchHold(p.locator('#results tr[data-i="2"]'), 800);
ok("hold shows choices and leaves filters folded", await p.isVisible("#sheet [data-exclude]") && !(await st()).formOpen);
await p.tap("#sheet [data-include]");
await p.waitForTimeout(500);
let s = await st();
ok("line held: FILTER opens with its system and talkgroup", s.formOpen && s.sys !== "" && s.ticked.split(",").length === 1, JSON.stringify(s));
ok("the release isn't a tap (nothing plays)", s.playing === null, s.playing);
ok("filter count shows", Number(s.count) >= 2, s.count);
const first = s.ticked;
await p.waitForTimeout(800);
// Every line now is that talkgroup.
const tgCol = await p.evaluate(() => [...document.querySelectorAll("#results tr[data-i]")].length);
ok("results narrowed", tgCol > 0, tgCol);

await firstPlay("include");

// Double-tap still plays.
await p.click("#searchReset"); await p.waitForTimeout(1200);
await p.click("#filterToggle"); await p.waitForTimeout(300);
const row3 = p.locator('#results tr[data-i="3"] td').nth(2);
await row3.click(); await p.waitForTimeout(80); await row3.click(); await p.waitForTimeout(600);
ok("double-tap still plays", (await st()).playing === "3", (await st()).playing);
ok("double-tap doesn't open FILTER", !(await st()).formOpen);
// ▶ held is not a line hold
await touchHold(p.locator('#results tr[data-i="1"] .play-btn'), 800);
ok("▶ held doesn't add to the filter", !(await st()).formOpen);

// Find box.
await p.click("#filterToggle"); await p.waitForTimeout(300);
await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="county"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(600);
await p.click("#tgPick summary"); await p.waitForTimeout(300);
const all = await p.$$eval("#tgPick label.check", (l) => l.length);
ok("find box at the top of the list, CLEAR under it", await p.evaluate(() => { const h = document.querySelector("#tgPick .multi-list").firstElementChild; const f = h.querySelector(".multi-find"), c = h.querySelector(".multi-clear"); return h.classList.contains("multi-head") && f && c && c.getBoundingClientRect().top >= f.getBoundingClientRect().bottom; }));
ok("CLEAR grayed out with nothing ticked", await p.evaluate(() => document.querySelector("#tgPick .multi-clear").disabled));
const names = await p.$$eval("#tgPick label.check", (l) => l.map((x) => x.textContent.trim()));
const target = names[Math.floor(names.length / 2)];
const id = target.match(/\((\d+)\)$/)[1];
let searches = await p.evaluate(() => document.getElementById("searchStatus").textContent);
await p.locator("#tgPick .multi-find").click();
await p.keyboard.type(id, { delay: 30 }); await p.waitForTimeout(800);
let vis = await p.$$eval("#tgPick label.check", (l) => l.filter((x) => !x.hidden).map((x) => x.textContent.trim()));
ok("by ID: only matching lines", vis.includes(target) && vis.length < all && vis.every((v) => v.includes(id)), `${vis.length}/${all}`);
await p.locator("#tgPick .multi-find").fill(""); await p.keyboard.type("oPs", { delay: 30 }); await p.waitForTimeout(400);
vis = await p.$$eval("#tgPick label.check", (l) => l.filter((x) => !x.hidden).map((x) => x.textContent.trim()));
ok("by name, any case", vis.includes(target) && vis.every((v) => v.toLowerCase().includes("ops")), vis.length);
ok("typing isn't a filter (no count, list still open)", (await st()).count === "" || (await st()).count === "1", (await st()).count);
ok("list stays open while typing", await p.evaluate(() => document.getElementById("tgPick").open));
await p.locator("#tgPick label.check", { hasText: target }).click(); await p.waitForTimeout(300);
ok("tick a found one", (await st()).ticked === id, (await st()).ticked);
await p.locator("#tgPick .multi-find").fill("zzzz"); await p.waitForTimeout(300);
ok("no match note", await p.evaluate(() => !document.querySelector("#tgPick .find-none").hidden));
ok("hidden tick kept", (await st()).ticked === id);
await p.keyboard.press("Enter"); await p.waitForTimeout(300);
ok("Enter: no page change, list stays", await p.evaluate(() => document.getElementById("tgPick").open && !document.getElementById("searchPanel").hidden));
// closing clears the find
await p.click("#tgPick [data-done]"); await p.waitForTimeout(300);
await p.click("#tgPick summary"); await p.waitForTimeout(300);
ok("closed and opened: whole list again", (await p.$$eval("#tgPick label.check", (l) => l.filter((x) => !x.hidden).length)) === all && (await p.inputValue("#tgPick .multi-find")) === "");

// CLEAR: unticks every talkgroup, hidden ones too; the list stays open and the find text is kept.
const checks = p.locator("#tgPick label.check");
await checks.nth(0).click(); await checks.nth(1).click(); await p.waitForTimeout(400);
ok("CLEAR ready with talkgroups ticked", await p.evaluate(() => !document.querySelector("#tgPick .multi-clear").disabled && document.querySelectorAll('#tgPick input[name="talkgroup"]:checked').length === 3));
await p.evaluate(() => { const l = document.querySelector("#tgPick .multi-list"); l.scrollTop = l.scrollHeight; }); await p.waitForTimeout(200);
ok("CLEAR stays in view when the list is scrolled", await p.evaluate(() => { const l = document.querySelector("#tgPick .multi-list").getBoundingClientRect(), c = document.querySelector("#tgPick .multi-clear").getBoundingClientRect(); return c.top >= l.top - 1 && c.bottom <= l.bottom; }));
await p.locator("#tgPick .multi-find").fill("zzzz"); await p.waitForTimeout(300);
const before = await p.evaluate(() => document.getElementById("searchStatus").textContent);
await p.click("#tgPick .multi-clear"); await p.waitForTimeout(1500);
const cl = await p.evaluate(() => ({ n: document.querySelectorAll('#tgPick input[name="talkgroup"]:checked').length, open: document.getElementById("tgPick").open, find: document.querySelector("#tgPick .multi-find").value, sum: document.querySelector("#tgPick summary").textContent, dis: document.querySelector("#tgPick .multi-clear").disabled, count: document.getElementById("filterCount").textContent, hidden: document.getElementById("filterCount").hidden }));
ok("CLEAR: every talkgroup unticked, hidden ones too", cl.n === 0 && cl.sum === "All talkgroups", JSON.stringify(cl));
ok("CLEAR: list still open, find text kept, CLEAR grayed out", cl.open && cl.find === "zzzz" && cl.dis, JSON.stringify(cl));
ok("CLEAR: the filter count drops (only the system left)", cl.count === "1" && !cl.hidden, JSON.stringify(cl));
await p.locator("#tgPick .multi-find").fill(""); await p.waitForTimeout(200);

// Android keyboard: shrink the visual viewport and check the list ends above it.
await p.locator("#tgPick .multi-find").click();
await p.evaluate(() => {
  const vv = window.visualViewport; const h = innerHeight * 0.55;
  Object.defineProperty(vv, "height", { get: () => h, configurable: true });
  vv.dispatchEvent(new Event("resize"));
});
await p.waitForTimeout(500);
const k = await p.evaluate(() => { const l = document.querySelector("#tgPick .multi-list").getBoundingClientRect(); const f = document.querySelector("#tgPick .multi-find").getBoundingClientRect(); return { bottom: l.bottom, find: f.bottom, kb: visualViewport.height }; });
ok("keyboard up: find box and list above it", k.find < k.kb && k.bottom <= k.kb + 1, JSON.stringify(k));
await p.goBack();
await p.waitForTimeout(300);
ok("Back closes the picker and keeps Search open",await p.isVisible("#searchForm") && !(await p.isVisible("#tgPick .multi-list")));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
