import { chromium } from "playwright";
// 1.1.0 desktop layout: a window 1000px or wider with a mouse puts the scanner (display and keys) on
// the left and the history (or Search) in a wide panel on the right, filling the window's width
// (2400px at most, centered), at its normal size (the browser's zoom and the divider do the rest). More columns at first, and no limit on how many in the history and in Search. A narrow window, or a phone/tablet (touch, no hover),
// keeps the phone layout and its 5 columns.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const url = process.env.URL ?? "http://localhost:8099/";
const errs = [];
const geo = (p) => p.evaluate(() => {
  const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width) }; };
  return { desktop: document.body.classList.contains("desktop"), landscape: document.body.classList.contains("landscape"), app: r("#app"), lcd: r("#lcd"), keys: r(".keys"), hist: r(".history-wrap"), heads: [...document.querySelectorAll("#historyHead th")].length, vw: document.documentElement.clientWidth, z: Number(getComputedStyle(document.documentElement).getPropertyValue("--desk-z") || 1) };
});
const inPanel = (p, id) => p.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(), h = document.querySelector(".history-wrap").getBoundingClientRect(); return [r.left - h.left, r.right - h.right, r.top - h.top, r.bottom - h.bottom].every((d) => Math.abs(d) <= 1.5); }, id);
const keysFree = (p) => p.evaluate(() => { const hit = (el) => { const b = el.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); }; const l = document.getElementById("lcd"); return !!hit(l)?.closest("#lcd") && [...document.querySelectorAll(".keys .key")].every((k) => hit(k)?.closest(".keys")); });
// desktop
{
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  let g = await geo(p);
  ok("1440x900 with a mouse: desktop layout", g.desktop && !g.landscape, JSON.stringify(g));
  ok("drawn at its normal size (1x; the browser's zoom does the rest)", g.z === 1, g.z);
  ok("fills the window's width with 8px margins", Math.abs(g.app.l - 8) <= 1 && Math.abs(g.app.r - (g.vw - 8)) <= 1, JSON.stringify(g.app));
  ok("display and keys on the left, the history taking the rest of the width", g.keys.r <= g.hist.l && g.lcd.r <= g.hist.l && g.hist.r >= g.app.r - 16 * g.z, JSON.stringify({ lcd: g.lcd, keys: g.keys, hist: g.hist }));
  ok("history on the right, wide and full height", g.hist.w >= 600 && g.hist.t <= g.lcd.t + 1 && g.hist.b >= g.keys.b - 1, JSON.stringify(g.hist));
  ok("more history columns at first (7)", g.heads === 7, g.heads);
  await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#historyColsBtn"); await p.waitForTimeout(300);
  ok("HISTORY COLUMNS: every field can be picked here (no limit)", /^7 of 17$/.test(await p.textContent("#historyCount")), await p.textContent("#historyCount"));
  ok("Search's COLUMNS: no limit here either", /^8 of 17$/.test(await p.textContent("#stillCount")), await p.textContent("#stillCount"));
  const set = await p.evaluate(() => { const r = document.getElementById("historyColsPanel").getBoundingClientRect(); return { l: Math.round(r.left), w: Math.round(r.width) }; });
  ok("Settings screens open in the history's place on the right", await inPanel(p, "historyColsPanel"), JSON.stringify(set));
  await p.keyboard.press("Escape").catch(() => {}); await p.goBack(); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
  // Select TG, Settings and the guide: in the right-hand panel, with the display and every key free to use
  await p.click('[data-act="select"]'); await p.waitForTimeout(400);
  ok("Select TG opens in the history's place on the right", await inPanel(p, "selectPanel"));
  ok("display and every key still in view and pressable with Select TG open", await keysFree(p));
  await p.click("#menuBtn"); await p.waitForTimeout(400);
  ok("the ⚙ key with Select TG open: Settings takes its place, in the same panel", (await p.evaluate(() => document.getElementById("selectPanel").hidden && !document.getElementById("menuPanel").hidden)) && await inPanel(p, "menuPanel"));
  ok("display and every key still in view with Settings open", await keysFree(p));
  await p.click('[data-act="select"]'); await p.waitForTimeout(400);
  ok("SELECT TG with Settings open: Select TG in its place", await p.evaluate(() => !document.getElementById("selectPanel").hidden && document.getElementById("menuPanel").hidden));
  await p.goBack(); await p.waitForTimeout(400);
  ok("one Back closes it, back to the history", await p.evaluate(() => document.querySelectorAll(".overlay.panel:not([hidden])").length === 0));
  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  const s = await p.evaluate(() => { const r = document.getElementById("searchPanel").getBoundingClientRect(), h = document.querySelector(".history-wrap").getBoundingClientRect(); return { docked: document.body.classList.contains("search-docked"), dl: Math.round(r.left - h.left), dr: Math.round(r.right - h.right), dt: Math.round(r.top - h.top), db: Math.round(r.bottom - h.bottom), heads: document.querySelectorAll("#searchPanel thead th").length }; });
  ok("Search takes the history's place on the right", s.docked && Math.abs(s.dl) <= 1 && Math.abs(s.dr) <= 1 && Math.abs(s.dt) <= 1 && Math.abs(s.db) <= 1, JSON.stringify(s));
  const lcdSeen = await p.evaluate(() => { const l = document.getElementById("lcd").getBoundingClientRect(); const e = document.elementFromPoint(l.left + 20, l.top + 20); return !!e?.closest("#lcd"); });
  ok("display and keys stay in view beside Search", lcdSeen && (await p.evaluate(() => !!document.elementFromPoint(document.querySelector('[data-act="live"]').getBoundingClientRect().left + 10, document.querySelector('[data-act="live"]').getBoundingClientRect().top + 10)?.closest(".keys"))));
  await p.click("#filterToggle"); await p.waitForTimeout(400);
  ok("Search with FILTER open stays in the right-hand panel too, keys free", await inPanel(p, "searchPanel") && await keysFree(p));
  await p.click("#filterToggle"); await p.waitForTimeout(400);
  await p.setViewportSize({ width: 1920, height: 1000 }); await p.waitForTimeout(1200);
  const s2 = await p.evaluate(() => { const r = document.getElementById("searchPanel").getBoundingClientRect(), h = document.querySelector(".history-wrap").getBoundingClientRect(); return { dl: Math.round(r.left - h.left), dr: Math.round(r.right - h.right) }; });
  ok("wider window: Search follows the panel", Math.abs(s2.dl) <= 1 && Math.abs(s2.dr) <= 1, JSON.stringify(s2));
  g = await geo(p);
  const keysFit = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].every((k) => k.getBoundingClientRect().bottom <= innerHeight));
  ok("1920x1000: 1x, the full width, every key on screen", g.z === 1 && Math.abs(g.app.w - 1904) <= 2 && keysFit, JSON.stringify({ z: g.z, app: g.app }));
  await p.setViewportSize({ width: 3440, height: 1350 }); await p.waitForTimeout(1200);
  g = await geo(p);
  const keysFitU = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].every((k) => k.getBoundingClientRect().bottom <= innerHeight));
  ok("ultrawide 3440x1350: 2400px across at most, centered, every key on screen", Math.abs(g.app.w - 2400) <= 2 && Math.abs(g.app.l - (g.vw - g.app.r)) <= 1 && keysFitU, JSON.stringify({ z: g.z, app: g.app }));
  await p.setViewportSize({ width: 1920, height: 700 }); await p.waitForTimeout(1200);
  g = await geo(p);
  const keysFit2 = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].every((k) => k.getBoundingClientRect().bottom <= innerHeight));
  ok("a short window (1920x700): every key still fits, still the full width", g.z === 1 && keysFit2 && Math.abs(g.app.w - 1904) <= 2, JSON.stringify({ z: g.z, app: g.app }));
  await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(1200);
  g = await geo(p);
  const keysFit3 = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].every((k) => k.getBoundingClientRect().bottom <= innerHeight));
  ok("1366x768: 1x, every key on screen, the full width", g.z === 1 && keysFit3 && Math.abs(g.app.w - 1350) <= 2, JSON.stringify({ z: g.z, app: g.app }));
  await p.setViewportSize({ width: 900, height: 900 }); await p.waitForTimeout(1200);
  g = await geo(p);
  ok("narrowed below 1000px: the phone layout again, at 1x", !g.desktop && g.z === 1 && g.keys.t >= g.hist.b - 1, JSON.stringify(g));
  await p.setViewportSize({ width: 1300, height: 650 }); await p.waitForTimeout(1200);
  g = await geo(p);
  ok("short desktop window: desktop, not the phone landscape", g.desktop && !g.landscape, JSON.stringify(g));
  await p.close();
}
// The divider between the scanner and the right-hand panel: drag to size the display and keys.
{
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const st = () => p.evaluate(() => { const sp = document.getElementById("deskSplit"), l = document.getElementById("lcd").getBoundingClientRect(), h = document.querySelector(".history-wrap").getBoundingClientRect(); const z = Number(getComputedStyle(document.documentElement).getPropertyValue("--desk-z")); return { now: +sp.getAttribute("aria-valuenow"), min: +sp.getAttribute("aria-valuemin"), max: +sp.getAttribute("aria-valuemax"), lcdW: l.width, histW: h.width, z, keysBottom: Math.max(...[...document.querySelectorAll(".keys .key")].map((k) => k.getBoundingClientRect().bottom)), saved: localStorage.getItem("ts.deskScan") }; });
  const dragBy = async (dx) => { const r = await p.locator("#deskSplit").boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300); };
  let a = await st();
  ok("divider between the scanner and the right-hand panel, handheld size (1x) at first", await p.isVisible("#deskSplit") && a.now === 100 && a.saved === null, JSON.stringify(a));
  await dragBy(150); let s2 = await st();
  ok("dragged right: the display and keys larger, the history narrower, the size saved", s2.lcdW > a.lcdW + 100 && s2.histW < a.histW - 100 && Math.abs(Number(s2.saved) * 100 - s2.now) <= 1 && s2.now > 100, JSON.stringify(s2));
  await dragBy(-60); const s3 = await st();
  ok("dragged back left: smaller again", s3.now < s2.now && s3.lcdW < s2.lcdW, `${s2.now} -> ${s3.now}`);
  await dragBy(-1000); s2 = await st();
  ok("dragged far left: stops at handheld size (1x), still readable", s2.now === 100 && s2.min === 100, JSON.stringify(s2));
  await dragBy(2000); s2 = await st();
  ok("dragged far right: stops where every key still fits and the right panel keeps room", s2.now === s2.max && s2.keysBottom <= 900 && s2.histW >= 480 * s2.z - 2, JSON.stringify(s2));
  await p.setViewportSize({ width: 1440, height: 760 }); await p.waitForTimeout(800); s2 = await st();
  ok("a shorter window: made smaller again so every key fits", s2.keysBottom <= 760 && s2.now <= s2.max, JSON.stringify(s2));
  await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(800);
  await p.focus("#deskSplit"); await p.keyboard.press("Home"); const k0 = (await st()).now; await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(200);
  ok("arrow keys on the divider: 5% a press", (await st()).now === k0 + 10, `${k0} -> ${(await st()).now}`);
  await p.keyboard.press("End"); await p.waitForTimeout(200);
  const kept = (await st()).now; await p.reload(); await p.waitForTimeout(1200);
  ok("End: the largest that fits, kept after reload (within what fits then)", Math.abs((await st()).now - kept) <= 2 && kept > 100 && (await st()).now === (await st()).max, `${kept} ${(await st()).now}`);
  // Browser zoom 125% on a 1440x900 window is a 1152x720 page: the largest size shrinks to fit.
  await p.setViewportSize({ width: 1152, height: 720 }); await p.waitForTimeout(800); s2 = await st();
  ok("browser zoom 125% (a 1152x720 page): every key fits, the panel keeps room", s2.keysBottom <= 720 && s2.histW >= 478 && s2.now <= s2.max, JSON.stringify(s2));
  await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(800);
  await p.click('[data-act="select"]'); await p.waitForTimeout(400);
  ok("Select TG still in the history's place at the new size", await inPanel(p, "selectPanel"));
  await p.goBack(); await p.waitForTimeout(300);
  await p.dblclick("#deskSplit"); await p.waitForTimeout(300); s2 = await st();
  ok("double-click: back to the automatic size (1x), nothing saved", s2.saved === null && s2.now === 100, JSON.stringify(s2));
  ok("the size is in the settings backup", await p.evaluate(async () => /deskScan: "number\?"/.test(await (await fetch("settings.js")).text())));
  await p.close();
  const ph = await (await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })).newPage();
  await ph.goto(url); await ph.waitForTimeout(1000);
  ok("phone: no divider", !(await ph.isVisible("#deskSplit")));
  await ph.close();
}
// Browser zoom (125% and 150%) on a 1600x1000 window: the page gets fewer, larger CSS pixels. The text
// on the right (history, Search, Settings, Select TG) has to grow on screen just as the display and keys do.
{
  const sizes = {};
  for (const f of [1, 1.25, 1.5]) {
    const ctx = await b.newContext({ viewport: { width: Math.round(1600 / f), height: Math.round(1000 / f) }, deviceScaleFactor: f });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
    const px = (sel) => p.evaluate(([sel, f]) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) * f : 0; }, [sel, f]);
    const one = { desktop: await p.evaluate(() => document.body.classList.contains("desktop")), lcd: await px("#tgname"), key: await px(".keys .key"), history: await px("#historyHead th") };
    await p.click('[data-act="select"]'); await p.waitForTimeout(400); one.select = await px("#selectPanel .panel-head h2");
    await p.click("#menuBtn"); await p.waitForTimeout(400); one.settings = await px("#menuPanel label");
    await p.click('[data-act="search"]'); await p.waitForTimeout(1200); one.search = await px("#searchPanel thead th");
    one.keysFit = await p.evaluate(() => [...document.querySelectorAll(".keys .key")].every((k) => k.getBoundingClientRect().bottom <= innerHeight));
    sizes[f] = one; await ctx.close();
  }
  for (const f of [1.25, 1.5]) {
    const a = sizes[1], z = sizes[f];
    const grew = ["lcd", "key", "history", "select", "settings", "search"].every((k) => a[k] > 0 && Math.abs(z[k] / a[k] - f) < 0.03);
    ok(`browser zoom ${f * 100}%: the display, keys, history, Search, Settings and Select TG text all ${f}x larger on screen, every key on screen`, z.desktop && grew && z.keysFit, JSON.stringify({ at100: a, now: z }));
  }
}
// desktop and phone column choices are kept apart (same browser storage, e.g. from a backup)
{
  const ctxD = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctxD.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.cols.history", JSON.stringify(["time", "name", "len"])); }); await p.reload(); await p.waitForTimeout(1000);
  ok("desktop ignores the phone's history columns (7 at first)", (await p.evaluate(() => document.querySelectorAll("#historyHead th").length)) === 7);
  await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#historyColsBtn"); await p.waitForTimeout(300);
  while (await p.locator('#historyCols .col-row:not(.on) input').count()) { await p.locator('#historyCols .col-row:not(.on) input').first().click(); await p.waitForTimeout(100); } // every field
  const st = await p.evaluate(() => ({ count: document.getElementById("historyCount").textContent, desk: JSON.parse(localStorage.getItem("ts.cols.desk.history")), phone: JSON.parse(localStorage.getItem("ts.cols.history")), full: [...document.querySelectorAll("#historyCols .col-row:not(.on) input")].every((i) => i.disabled) }));
  ok("desktop: all 17 fields picked, saved as the desktop's own; the phone's list untouched", st.count === "17 of 17" && st.desk?.length === 17 && st.desk.includes("signal") && JSON.stringify(st.phone) === '["time","name","len"]' && st.full, JSON.stringify(st));
  const saved = await p.evaluate(() => ({ h: localStorage.getItem("ts.cols.desk.history"), p: localStorage.getItem("ts.cols.history") }));
  await ctxD.close();
  const ctxP = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const q = await ctxP.newPage(); q.on("pageerror", (e) => errs.push(e.message));
  await q.goto(url); await q.evaluate((s) => { localStorage.clear(); localStorage.setItem("ts.cols.desk.history", s.h); localStorage.setItem("ts.cols.history", s.p); }, saved); await q.reload(); await q.waitForTimeout(1000);
  ok("phone with both lists stored: its own 3 columns, at most 5", (await q.evaluate(() => document.querySelectorAll("#historyHead th").length)) === 3);
  await q.click("#menuBtn"); await q.waitForTimeout(300); await q.click("#historyColsBtn"); await q.waitForTimeout(300);
  ok("phone HISTORY COLUMNS still counts to 5", /^3 of 5$/.test(await q.textContent("#historyCount")), await q.textContent("#historyCount"));
  await ctxP.close();
}
// a tablet: wide but touch, no mouse
{
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true })).newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const g = await geo(p);
  ok("touch tablet 1280x800: no desktop layout, 4 default history columns", !g.desktop && g.heads === 4, JSON.stringify(g));
  await p.close();
}
// a phone
{
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const g = await geo(p);
  ok("phone: the phone layout as before", !g.desktop && !g.landscape && g.heads === 4 && g.keys.t >= g.hist.b - 1 && g.app.w === 412, JSON.stringify(g));
  await p.close();
}
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
