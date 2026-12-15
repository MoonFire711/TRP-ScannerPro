import { chromium } from "playwright";
// The app's height is measured again whenever the page comes back into view (visibilitychange,
// pageshow, window focus), on fullscreen changes and on window or visual viewport resizes, and once
// more a little later, so a height taken while the browser's toolbars were still moving (coming
// back from the Blotter page, leaving fullscreen) can't leave the bottom keys off the screen.
// A typing box with focus leaves the height alone, and the layout itself is unchanged.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const BLOTTER = "https://blotter.example.test/";
await ctx.route("https://blotter.example.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>blotter</title>blotter" }));
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let bad = 0; const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) bad++; };
const url = process.env.URL ?? "http://localhost:8099/";
await p.goto(url); await p.waitForTimeout(800);

// Where the lowest key ends, the window height and the app's measured height.
const fit = () => p.evaluate(() => ({
  bottom: Math.max(...[...document.querySelectorAll(".keys .key")].map((k) => k.getBoundingClientRect().bottom)),
  appBottom: document.getElementById("app").getBoundingClientRect().bottom,
  h: innerHeight,
  appH: getComputedStyle(document.documentElement).getPropertyValue("--app-h").trim(),
  scrollY,
}));
const fits = (f) => f.bottom <= f.h + 0.5 && f.appBottom <= f.h + 0.5;
// A stale height, as if taken while a toolbar was still sliding away.
const spoil = () => p.evaluate(() => { document.documentElement.style.setProperty("--app-h", `${innerHeight + 140}px`); });

let f = await fit();
ok("at start: --app-h is the window height", f.appH === `${f.h}px`, f.appH);
ok("at start: every key on screen", fits(f), JSON.stringify(f));

for (const [name, fire] of [
  ["visibilitychange (visible)", () => document.dispatchEvent(new Event("visibilitychange"))],
  ["pageshow", () => dispatchEvent(new Event("pageshow"))],
  ["window focus", () => dispatchEvent(new Event("focus"))],
  ["fullscreenchange", () => document.dispatchEvent(new Event("fullscreenchange"))],
  ["visual viewport resize", () => visualViewport.dispatchEvent(new Event("resize"))],
  ["window resize", () => dispatchEvent(new Event("resize"))],
]) {
  await spoil();
  ok(`${name}: stale height pushes the keys off (test setup)`, !fits(await fit()));
  await p.evaluate(`(${fire})()`); await p.waitForTimeout(50);
  ok(`${name}: re-measured at once, every key on screen`, fits(await fit()), JSON.stringify(await fit()));
}

// The later pass: the height goes stale again just after the first measure (toolbar still moving).
await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
await p.waitForTimeout(30); await spoil();
ok("second pass: stale right after the first measure", !fits(await fit()));
await p.waitForTimeout(900);
ok("second pass: put right a moment later", fits(await fit()), JSON.stringify(await fit()));

// A scroll left over on the page is undone.
await spoil(); await p.evaluate(() => { scrollTo(0, 100); });
await p.evaluate(() => dispatchEvent(new Event("pageshow"))); await p.waitForTimeout(50);
f = await fit();
ok("left-over page scroll put back to the top", f.scrollY === 0 && fits(f), JSON.stringify(f));

// Window really changes size (toolbar shown): the app follows.
await p.setViewportSize({ width: 412, height: 840 }); await p.waitForTimeout(300);
f = await fit();
ok("shorter window: app follows", f.appH === "840px" && fits(f), JSON.stringify(f));
await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(300);
f = await fit();
ok("taller again: app follows", f.appH === "915px" && fits(f), JSON.stringify(f));

// Landscape uses the same height.
await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(300);
f = await fit();
ok("landscape: --app-h follows and the keys fit", f.appH === "412px" && fits(f) && (await p.evaluate(() => document.body.classList.contains("landscape"))), JSON.stringify(f));
await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(300);

// A typing box with focus: the height is left alone (the keyboard doesn't squeeze the app).
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.focus("#blotterUrl");
const before = (await fit()).appH;
await p.evaluate(() => { visualViewport.dispatchEvent(new Event("resize")); dispatchEvent(new Event("focus")); });
await p.waitForTimeout(900);
ok("typing: height untouched while the box has focus", (await fit()).appH === before, before);
await p.fill("#blotterUrl", BLOTTER); await p.press("#blotterUrl", "Enter"); await p.waitForTimeout(500);
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(400);
ok("typing done: every key on screen", fits(await fit()));

// The Blotter round trip: LIVE FEED held opens the page; coming back the keys all fit.
const opened = new Promise((r) => ctx.once("page", r));
const bx = await p.locator('[data-act="live"]').boundingBox();
await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up();
const bl = await opened; await bl.waitForLoadState(); await bl.bringToFront();
await spoil();
await bl.close(); await p.bringToFront();
await p.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); dispatchEvent(new Event("focus")); });
await p.waitForTimeout(900);
ok("back from the Blotter: every key on screen", fits(await fit()), JSON.stringify(await fit()));

console.log(errs.length ? "page errors: " + errs : "no page errors"); if (errs.length) bad++;
console.log(bad ? `${bad} FAILED` : "ALL PASS");
await b.close();
process.exitCode = bad ? 1 : 0;
