import { chromium } from "playwright";
// Settings > BLOTTER URL: the field sits between EDIT KEYS and USER'S GUIDE; only http(s)
// addresses are kept (in this browser only); with one set, LIVE FEED shows "Blotter" in every key
// style and holding it (mouse or touch) opens the page in a new tab with no opener or referrer.
// A tap on LIVE FEED still turns the live feed on and off; with no address there's no hint or hold.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const BLOTTER = "https://blotter.example.test/incidents?day=today";
await ctx.route("https://blotter.example.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>blotter</title>blotter" }));
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const opened = []; ctx.on("page", (pg) => opened.push(pg));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
await p.addInitScript(() => localStorage.setItem("ts.swapCodesBlotter","true"));
await p.goto(url); await p.waitForTimeout(800);
const live = '[data-act="live"]';
const liveOn = () => p.evaluate(() => /\bon\b/.test(document.querySelector('[data-act="live"] .led').className.replace(/^led/, "")));
const hint = () => p.evaluate(() => { const h = document.getElementById("blotterHint"); return h && !h.hidden && getComputedStyle(h).display !== "none"; });
const hold = async (ms = 900) => { const bx = await p.locator(live).boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(400); };
const cdp = await ctx.newCDPSession(p);
const touchHold = async (ms = 900) => {
  const bx = await p.locator(live).boundingBox(); const pt = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
  await p.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.waitForTimeout(400);
};
const setField = async (v) => {
  await p.click("#menuBtn"); await p.waitForTimeout(200);
  await p.fill("#blotterUrl", v); await p.press("#blotterUrl", "Enter"); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ val: document.getElementById("blotterUrl").value, bad: document.getElementById("blotterUrl").classList.contains("bad"), note: document.getElementById("blotterNote").textContent, saved: localStorage.getItem("ts.blotterUrl") }));
  await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
  return r;
};

// No address: no hint, and a hold works like a tap, as before.
ok("no address: no Blotter hint", !(await hint()));
const order = await p.$$eval("#menuPanel :is(#layoutBtn, #maxAge, #sleepMinutes, #blotterUrl, #guideBtn)", els => els.map(e => e.id));
ok("queue age and sleep timer between Edit Keys and Blotter URL", order.join() === "layoutBtn,maxAge,sleepMinutes,blotterUrl,guideBtn", order.join());
let before = await liveOn(); await hold(); let after = await liveOn();
ok("no address: holding LIVE FEED toggles it like a tap", before !== after && opened.length === 0, `${before}->${after}`);
await p.tap(live); await p.waitForTimeout(300);
ok("no address: tap toggles back", (await liveOn()) === before);

// Bad addresses are refused and nothing is kept.
for (const bad of ["javascript:alert(1)", "data:text/html,hi", "ftp://example.com/x", "file:///etc/passwd", "not a url at all"]) {
  const r = await setField(bad);
  ok(`refused: ${bad}`, r.bad && r.saved === null && !(await hint()), r.note);
}

// A good address (https:// added when left off).
let r = await setField("blotter.example.test/incidents?day=today");
ok("https:// added and saved", r.saved === JSON.stringify(BLOTTER) && r.val === BLOTTER && !r.bad, r.saved);
ok("Blotter hint shows", await hint());
ok("hint reads Blotter", (await p.textContent("#blotterHint")) === "Blotter");
r = await setField("javascript:alert(1)");
ok("a bad address later keeps the old one", r.bad && r.saved === JSON.stringify(BLOTTER) && (await hint()));

// Short press unchanged.
before = await liveOn(); await p.tap(live); await p.waitForTimeout(300);
ok("tap still toggles LIVE FEED", (await liveOn()) !== before && opened.length === 0);
await p.tap(live); await p.waitForTimeout(300);
ok("tap toggles back", (await liveOn()) === before);

// Hold (mouse): opens the blotter, LIVE FEED unchanged.
await hold();
ok("hold (mouse) opens one new tab", opened.length === 1, String(opened.length));
ok("LIVE FEED unchanged by the hold", (await liveOn()) === before);
if (opened[0]) {
  await opened[0].waitForLoadState().catch(() => {});
  const info = await opened[0].evaluate(() => ({ href: location.href, opener: window.opener, ref: document.referrer }));
  ok("opened the saved address", info.href === BLOTTER, info.href);
  ok("no opener and no referrer", info.opener === null && info.ref === "", JSON.stringify(info));
  ok("toast says so", /blotter/i.test(await p.textContent("#toast")));
}

// Hold (touch): opens on release too.
await opened[0]?.close(); await p.bringToFront();
await touchHold();
ok("hold (touch) opens a new tab", opened.length === 2, String(opened.length));
await opened[1]?.close(); await p.bringToFront(); await p.waitForTimeout(300);
ok("LIVE FEED unchanged by the touch hold", (await liveOn()) === before);
await p.tap(live); await p.waitForTimeout(300);
ok("tap after a hold still toggles", (await liveOn()) !== before && opened.length === 2);
await p.tap(live); await p.waitForTimeout(300);

// Kept after reload; the hint matches HOLD SYS's Backlight hint in every key style and Night mode.
await p.reload(); await p.waitForTimeout(800);
ok("kept after reload", await hint());
const look = () => p.evaluate(() => {
  const a = getComputedStyle(document.getElementById("blotterHint")), h = getComputedStyle(document.querySelector('[data-act="holdSys"] small.hold'));
  const ka = document.querySelector('[data-act="live"]').getBoundingClientRect(), kh = document.querySelector('[data-act="holdSys"]').getBoundingClientRect();
  const ra = document.getElementById("blotterHint").getBoundingClientRect(), rh = document.querySelector('[data-act="holdSys"] small.hold').getBoundingClientRect();
  return { same: a.color === h.color && a.fontSize === h.fontSize && a.opacity === h.opacity && Math.abs((ka.bottom - ra.bottom) - (kh.bottom - rh.bottom)) < 1, color: a.color };
});
for (const style of ["orange", "green", "blue", "cyan", "red", "purple", "yellow", "unlit"]) {
  await p.evaluate((v) => { localStorage.setItem("ts.keyStyle", JSON.stringify(v)); }, style);
  for (const night of [false, true]) {
    await p.evaluate((n) => localStorage.setItem("ts.night", JSON.stringify(n)), night);
    await p.reload(); await p.waitForTimeout(500);
    const l = await look();
    ok(`hint looks like Backlight: ${style}${night ? " + night" : ""}`, l.same && (await hint()), l.color);
  }
}
if (process.env.SHOTS) {
  for (const [style, night, bl, w] of [["orange", false, false, 412], ["unlit", false, false, 412], ["orange", true, false, 412], ["orange", false, true, 412], ["orange", false, false, 360]]) {
    await p.evaluate(([s, n, l]) => { localStorage.setItem("ts.keyStyle", JSON.stringify(s)); localStorage.setItem("ts.night", JSON.stringify(n)); localStorage.setItem("ts.backlightOff", JSON.stringify(l)); }, [style, night, bl]);
    await p.setViewportSize({ width: w, height: w === 360 ? 740 : 915 });
    await p.reload(); await p.waitForTimeout(600);
    await p.locator(".keys").screenshot({ path: `${process.env.SHOTS}/keys-${style}${night ? "-night" : ""}${bl ? "-backlightoff" : ""}-${w}.png` });
  }
  await p.setViewportSize({ width: 412, height: 915 });
  await p.evaluate(() => { localStorage.setItem("ts.keyStyle", '"orange"'); localStorage.setItem("ts.night", "false"); localStorage.setItem("ts.backlightOff", "false"); });
  await p.reload(); await p.waitForTimeout(600);
  await p.click("#menuBtn"); await p.waitForTimeout(300);
  await p.locator("#blotterUrl").scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${process.env.SHOTS}/settings.png` });
  await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
}

// Phones: with the box focused and the keyboard covering it, it sits just above the keyboard, with
// room to scroll; the room goes away when it loses focus. The keyboard is stood in for by shrinking
// the visual viewport (300px), also with the page slid up by the browser (offsetTop, as Chrome on
// Android does), which put the box far above the top of the screen in 1.1.0. A box already in view
// above the keyboard isn't moved.
const fakeKeyboard = (kb, slid) => p.evaluate(([kb, slid]) => {
  const vv = window.visualViewport;
  const h = innerHeight - kb;
  Object.defineProperty(vv, "height", { configurable: true, get: () => h });
  Object.defineProperty(vv, "offsetTop", { configurable: true, get: () => slid });
  vv.dispatchEvent(new Event("resize"));
  vv.dispatchEvent(new Event("scroll"));
}, [kb, slid]);
const noKeyboard = () => p.evaluate(() => { delete window.visualViewport.height; delete window.visualViewport.offsetTop; });
for (const h of [915, 600]) for (const slid of [0, 200]) {
  await p.setViewportSize({ width: 412, height: h });
  await p.click("#menuBtn"); await p.waitForTimeout(300);
  const body = '#menuPanel .panel-body';
  // The box low on the screen, where the keyboard will cover it.
  await p.evaluate((b) => { const el = document.querySelector(b), r = document.querySelector(".blotter-row"); el.scrollTop += r.getBoundingClientRect().bottom - (innerHeight - 20); }, body);
  await p.focus("#blotterUrl"); await p.waitForTimeout(100);
  await fakeKeyboard(300, slid); await p.waitForTimeout(700);
  const f = await p.evaluate((b) => { const r = document.querySelector(".blotter-row").getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), pad: document.querySelector(b).style.paddingBottom }; }, body);
  const shownBottom = slid + h - 300;
  ok(`focused (${h}px tall, page slid ${slid}px): box fully on screen above the keyboard, room below`,
    f.bottom <= shownBottom && f.top >= slid && parseInt(f.pad) >= 300, JSON.stringify({ ...f, shownBottom }));
  await p.evaluate(() => document.getElementById("blotterUrl").blur()); await p.waitForTimeout(200);
  await noKeyboard();
  ok(`blurred (${h}px tall, slid ${slid}px): room removed`, (await p.evaluate((b) => document.querySelector(b).style.paddingBottom, body)) === "");
  await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
}
{
  await p.setViewportSize({ width: 412, height: 915 });
  await p.click("#menuBtn"); await p.waitForTimeout(300);
  const body = '#menuPanel .panel-body';
  await p.evaluate((b) => { const el = document.querySelector(b), r = document.querySelector(".blotter-row"); el.scrollTop += r.getBoundingClientRect().top - 200; }, body);
  const before = await p.evaluate(() => Math.round(document.querySelector(".blotter-row").getBoundingClientRect().top));
  await p.focus("#blotterUrl"); await fakeKeyboard(300, 0); await p.waitForTimeout(700);
  const after = await p.evaluate(() => Math.round(document.querySelector(".blotter-row").getBoundingClientRect().top));
  ok("focused, already above the keyboard: not moved", Math.abs(after - before) <= 1, `${before} -> ${after}`);
  await p.evaluate(() => document.getElementById("blotterUrl").blur()); await noKeyboard();
  await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
}
await p.setViewportSize({ width: 412, height: 915 });

// Emptied: no hint, and a hold is a tap again.
r = await setField("");
ok("emptied: removed from this browser", r.saved === null && !(await hint()), String(r.saved));
const n = opened.length; before = await liveOn(); await hold(); after = await liveOn();
ok("emptied: holding LIVE FEED toggles it like a tap", before !== after && opened.length === n);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
