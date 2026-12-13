import { chromium } from "playwright";
// SKIP NEXT held (+5): forward 5 in a history replay (clamped to the newest), forward 5 in search
// results (clamped to the last result), one call skipped (as a tap) while live calls play; a tap still skips one.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(800);
const hold = async (act, ms = 900) => { const bx = await p.locator(`[data-act="${act}"]`).boundingBox(); await p.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const histNow = () => p.evaluate(() => Number(document.querySelector("#history tr.now")?.dataset.i ?? -1));
// Search reloads its list each time it opens (newer calls on top), so a result is followed by its
// recording, as a line of the list as it was when playback started.
let orig = [];
const resNow = () => p.evaluate((orig) => orig.indexOf(document.querySelector("#results tr.now")?.dataset.path), orig);
// In portrait Search covers the keys, so (as on a phone) close it to hold SKIP NEXT; results play on.
const closeSearch = async () => { await p.click('[data-close="searchPanel"]'); await p.waitForTimeout(300); };
const openSearch = async () => { await p.tap('[data-act="search"]'); await p.waitForTimeout(500); };
const holdInSearch = async () => { await closeSearch(); await hold("skip"); const t = await toast(); await openSearch(); return t; };
const toast = () => p.evaluate(() => document.getElementById("toast").textContent);
ok("key shows the hint", (await p.textContent('[data-act="skip"] small.hold')) === "hold +5");
await p.tap('[data-act="live"]');
for (let i = 0; i < 6; i++) await p.waitForTimeout(3200);
// live call playing: the hold leaves it alone
const liveBefore = await p.textContent("#when");
await hold("skip");
const flags = await p.textContent("#flags");
ok("live: the hold skips one call, like a tap", ((await p.textContent("#when")) !== liveBefore || (await histNow()) === -1) && !/REPLAY|SEARCH/.test(flags), flags);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); // live off so the history stays put
const n = await p.$$eval("#history tr:not(.empty)", r => r.length);
await hold("replay"); const back = await histNow();
ok("REPLAY LAST hold went back", back === Math.min(10, n - 1), `line ${back} of ${n}`);
await hold("skip"); let at = await histNow();
ok("SKIP NEXT hold: 5 newer", at === Math.max(back - 5, 0), `line ${at}`);
await hold("skip"); at = await histNow();
ok("SKIP NEXT hold again: 5 newer or the newest", at === Math.max(back - 10, 0), `line ${at}`);
if (at > 0) { await hold("skip"); at = await histNow(); ok("clamped to the newest", at === 0, `line ${at}`); }
await hold("skip"); ok("at the newest: says so", /newest/.test(await toast()), await toast());
await p.tap('[data-act="live"]'); await p.waitForTimeout(300); await p.tap('[data-act="live"]'); await p.waitForTimeout(300); // stop
// search results
await p.tap('[data-act="search"]'); await p.waitForTimeout(1500);
const rows = await p.$$eval("#results tr[data-i]", r => r.length);
orig = await p.$$eval("#results tr[data-i]", r => r.map(x => x.dataset.path));
await p.locator('#results tr[data-i="12"] button.play-btn').click(); await p.waitForTimeout(600);
ok("search: playing line 12", (await resNow()) === 12);
await holdInSearch(); ok("search hold: 5 newer (line 7)", (await resNow()) === 7, `line ${await resNow()}`);
await holdInSearch(); ok("search hold: line 2", (await resNow()) === 2, `line ${await resNow()}`);
await holdInSearch(); ok("search hold: clamped to the newest result (line 0)", (await resNow()) === 0, `line ${await resNow()} of ${rows}`);
{ const t = await holdInSearch(); ok("at the last result: says so", /last result/.test(t), t); }
// a tap still skips one
await p.locator('#results tr[data-i="9"] button.play-btn').click(); await p.waitForTimeout(600);
orig = await p.$$eval("#results tr[data-i]", r => r.map(x => x.dataset.path));
await closeSearch(); await p.tap('[data-act="skip"]'); await p.waitForTimeout(400); await openSearch();
ok("tap still skips one result", (await resNow()) === 8, `line ${await resNow()}`);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
