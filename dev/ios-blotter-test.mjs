import { chromium } from "playwright";
// 1.2.0: LIVE FEED held on an iPhone or iPad with a BLOTTER URL set. iOS opens a new page only from
// a real tap on a link, so the hold shows OPEN BLOTTER (a link, new page, no opener or referrer)
// for 5 seconds; a tap on it opens the page. Chrome stands in for Safari with an iPhone user agent.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA });
const BLOTTER = "https://blotter.example.test/incidents";
await ctx.route("https://blotter.example.test/**", (r) => r.fulfill({ contentType: "text/html", body: "blotter" }));
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const pages = []; ctx.on("page", (pg) => pages.push(pg));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.addInitScript(() => localStorage.setItem("ts.swapCodesBlotter","true"));
await p.goto(process.env.URL ?? "http://localhost:8099/");
await p.evaluate((u) => localStorage.setItem("ts.blotterUrl", JSON.stringify(u)), BLOTTER);
await p.reload(); await p.waitForTimeout(1000);
const liveOn = () => p.evaluate(() => /\bon\b/.test(document.querySelector('[data-act="live"] .led').className.replace(/^led/, "")));
const go = () => p.evaluate(() => { const a = document.getElementById("blotterGo"); return { shown: !a.hidden && getComputedStyle(a).display !== "none", href: a.href, target: a.target, rel: a.rel }; });
const cdp = await ctx.newCDPSession(p);
const touchHold = async (ms) => {
  const bx = await p.locator('[data-act="live"]').boundingBox(); const pt = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
  await p.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.waitForTimeout(500);
};
await p.tap(".face"); await p.waitForTimeout(300); // the first tap, as on a phone
const before = await liveOn();
await touchHold(900);
let g = await go();
ok("held: OPEN BLOTTER shows, linking to the address in a new page with no opener or referrer", g.shown && g.href === BLOTTER && g.target === "_blank" && /noopener/.test(g.rel) && /noreferrer/.test(g.rel), JSON.stringify(g));
ok("nothing opened by the hold itself", pages.length === 0, String(pages.length));
ok("LIVE FEED unchanged by the hold", (await liveOn()) === before);
await p.tap("#blotterGo"); await p.waitForTimeout(800);
ok("a tap on it opens the page", pages.length === 1 && pages[0].url() === BLOTTER, pages.map((x) => x.url()).join(","));
ok("and it goes away", !(await go()).shown);
ok("LIVE FEED still unchanged", (await liveOn()) === before);
await touchHold(900);
ok("held again: shown", (await go()).shown);
await p.waitForTimeout(5200);
ok("gone by itself after 5 seconds, nothing opened", !(await go()).shown && pages.length === 1);
await touchHold(80);
ok("a tap on LIVE FEED: no OPEN BLOTTER, LIVE FEED turns on/off as before", !(await go()).shown && (await liveOn()) !== before);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
