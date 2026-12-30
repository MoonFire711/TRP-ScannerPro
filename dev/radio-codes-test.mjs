import { chromium } from "playwright";
import fs from "node:fs";
// The Codes screen (hold LIVE FEED) shows radio-codes.txt from beside index.html, or
// how to add one when it's missing. Run with the mock serving ./trp-scannerpro (APP= points at the
// app folder otherwise); the test writes and removes its own made-up radio-codes.txt there.
const APP = process.env.APP ?? new globalThis.URL("../trp-scannerpro/", import.meta.url).pathname;
const FILE = APP + "radio-codes.txt";
if (fs.existsSync(FILE)) { console.log("FAIL", "a radio-codes.txt is already in", APP, "(move it away first)"); process.exit(1); }
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => { errs.push("dialog " + d.message()); d.dismiss(); });
let bad = 0; const ok = (n, c, i = "") => { console.log(c ? "PASS" : "FAIL", n, i); if (!c) bad++; };
const SHOTS = process.env.SHOTS; const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
const ADDR = process.env.URL ?? "http://localhost:8099/";
await p.goto(ADDR); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
const ids = { live: 1 };
const touch = (acts, type) => p.evaluate(([acts, type, ids]) => { for (const a of acts) { const k = document.querySelector(`[data-act="${a}"]`); const t = new Touch({ identifier: ids[a], target: k, clientX: 1, clientY: 1 }); k.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === "touchstart" ? [t] : [], changedTouches: [t] })); if (type === "touchend") k.click(); } }, [acts, type, ids]);
const open = async () => { await touch(["live"], "touchstart"); await p.waitForTimeout(900); await touch(["live"], "touchend"); await p.waitForTimeout(600); };
const close = async () => { await p.goBack(); await p.waitForTimeout(400); };
const look = () => p.evaluate(() => { const panel = document.getElementById("codesPanel"); const body = panel.querySelector(".panel-body"); return { open: !panel.hidden, html: body.innerHTML, text: body.innerText, toc: [...panel.querySelectorAll(".cd-toc a")].map((a) => a.textContent), help: !!body.querySelector(".cd-help"), rows: body.querySelectorAll(".cd-row:not(.cd-head)").length, imgs: panel.querySelectorAll("img, script").length, pwned: !!window.__pwned }; });

// 1. No file: how to add one.
await open();
let s = await look();
ok("no file: the page opens with how to add one", s.open && s.help && /No radio-codes\.txt found/i.test(s.text), s.text.slice(0, 80));
ok("no file: where it goes", /named radio-codes\.txt/i.test(s.text) && /interfaces directory/.test(s.text) && /index\.html/.test(s.text));
ok("no file: the format and a made-up example", /# Title/.test(s.text) && /column header/.test(s.text) && /Sample Town Police/.test(s.text) && /10-4\tAcknowledged/.test(await p.textContent(".cd-example")));
ok("no file: keep a copy, an update may replace it", /Keep a copy/.test(s.text));
ok("no file: no links at the top", s.toc.length === 0);
await shot("codes-help");
await close();
ok("back closes it", !(await look()).open);

// 2. A file: sections, links, rows, sub-lines, a header, notes, markup kept as text.
fs.writeFileSync(FILE, "\uFEFF# Sample Codes\r\n10-1\tSignal Weak\r\n10-50\tSample Accident\r\n\tAlpha = Minor\r\n\tBravo = Major\r\n\r\n# Sample Town Units\r\nThese are made-up labels for testing:\r\n!Label\tAgency / Unit\r\n7Kilo\tSample Town Police\r\nBadge # only\tState Patrol (1–3 digits)\r\nOscar\tA & B <b>bold</b> <img src=x onerror=\"window.__pwned=1\">\r\n  \r\nLast line note\t\r\n");
await open();
s = await look();
ok("file: no help, the file's contents", !s.help && /Signal Weak/.test(s.text));
ok("file: a link per section at the top", JSON.stringify(s.toc) === JSON.stringify(["Sample Codes", "Sample Town Units"]), JSON.stringify(s.toc));
ok("file: headings, the BOM gone", /<h3 id="cd-s0">Sample Codes<\/h3>/.test(s.html) && /<h3 id="cd-s1">Sample Town Units<\/h3>/.test(s.html));
ok("file: rows in two columns", /<b>10-1<\/b><span>Signal Weak<\/span>/.test(s.html) && /<b>7Kilo<\/b><span>Sample Town Police<\/span>/.test(s.html) && s.rows === 5, String(s.rows));
ok("file: tab-first lines under the row above", /<b>10-50<\/b><span>Sample Accident<span class="cd-sub"><span>Alpha = Minor<\/span><span>Bravo = Major<\/span><\/span>/.test(s.html));
ok("file: ! makes a header row", /cd-row cd-head"><b>Label<\/b><span>Agency \/ Unit<\/span>/.test(s.html) && (s.html.match(/cd-head/g) ?? []).length === 1);
ok("file: other lines are notes", /<p class="panel-note">These are made-up labels for testing:<\/p>/.test(s.html) && /<p class="panel-note">Last line note<\/p>/.test(s.html));
ok("file: long labels get the wider column, only there", /<section class="cd-sec cd-wide"><h3 id="cd-s1">/.test(s.html) && /<section class="cd-sec"><h3 id="cd-s0">/.test(s.html));
ok("file: markup shown as text, never run", s.imgs === 0 && !s.pwned && s.text.includes("A & B <b>bold</b> <img src=x"));
const hist0 = await p.evaluate(() => history.length);
await p.click('.cd-toc a[href="#cd-s1"]'); await p.waitForTimeout(400);
const vis = await p.evaluate(() => { const r = document.getElementById("cd-s1").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; });
ok("file: a link scrolls to its section, no history entry", vis && (await p.evaluate(() => history.length)) === hist0);
await shot("codes-file");
const mode = p.getByLabel("Show one section at a time");
const visible = p.locator(".cd-sec:visible");
ok("continuous view by default", !await mode.isChecked() && await visible.count() === 2);
const firstLink = p.locator(".cd-toc a").first();
const holdLink = async () => {
  await firstLink.dispatchEvent("touchstart", { touches: [{identifier: 1, clientX: 40, clientY: 90}] });
  await p.waitForTimeout(700);
  await firstLink.dispatchEvent("touchend", { touches: [] });
};
await holdLink();
ok("holding hides only one section and turns its link red", await visible.count() === 1 &&
  await firstLink.evaluate(el => getComputedStyle(el).color === "rgb(255, 146, 146)") && (await visible.innerText()).includes("7Kilo"));
await firstLink.tap();
ok("short tap keeps a hidden section hidden", await visible.count() === 1);
await holdLink();
ok("second hold restores section", await visible.count() === 2 && await firstLink.getAttribute("aria-expanded") === "true");
await holdLink();
await mode.check();
ok("single view has no hidden links", await p.locator(".cd-hidden").count() === 0);
ok("single view follows last link", await visible.count() === 1 && (await visible.innerText()).includes("7Kilo"));
await p.click('.cd-toc a[href="#cd-s0"]');
ok("first section only", await visible.count() === 1 && (await visible.innerText()).includes("Signal Weak"));
await p.click('.cd-toc a[href="#cd-s1"]');
ok("selected link highlighted, no history entry", await p.locator(".cd-toc [aria-current]").innerText() === "Sample Town Units" && await p.evaluate(() => history.length) === hist0);
const download = p.waitForEvent("download");
await p.evaluate(() => document.getElementById("backupRestoreBtn").click());
await p.click("#backupBtn");
await p.click("#sheet [data-cancel]");
const backup = JSON.parse(fs.readFileSync(await (await download).path(), "utf8"));
ok("backup stores mode and section", backup.settings.codesSingle === true && backup.settings.codesSection === 1 && JSON.stringify(backup.settings.codesHidden) === "[0]");
await close();
fs.writeFileSync(FILE, "# First\nA\tExample\n# Second\n" + "B\tLong list\n".repeat(100));
await open();
ok("reopens on second section", await mode.isChecked() && await visible.count() === 1 && (await visible.innerText()).includes("Long list"));
const pinned = await p.evaluate(() => {
  const nav = document.querySelector(".cd-toc"), pages = document.querySelector(".cd-pages");
  const top = nav.getBoundingClientRect().top;
  pages.scrollTop = 500;
  return pages.scrollTop > 0 && nav.getBoundingClientRect().top === top && top > 0;
});
ok("section links stay visible", pinned);
ok("phone keeps one column", await visible.evaluate(el => el.scrollWidth <= el.clientWidth &&
  el.querySelector(".cd-row").offsetLeft === el.lastElementChild.offsetLeft));

// Desktop uses the same file, with two columns under each full-width heading.
const desktop = await b.newPage({ viewport: { width: 1440, height: 900 } });
await desktop.goto(ADDR);
await desktop.waitForSelector("body.desktop");
await desktop.locator('[data-act="live"]').first().click({ delay: 900 });
await desktop.waitForSelector("#cd-s1");
const columns = () => desktop.locator(".cd-sec").last().evaluate(section => {
  const rows = [...section.querySelectorAll(".cd-row")];
  const first = rows[0].getBoundingClientRect(), last = rows.at(-1).getBoundingClientRect();
  return last.left > first.right && section.querySelector("h3").getBoundingClientRect().width > 2 * first.width &&
    rows.every(row => row.getClientRects().length === 1) && section.scrollWidth <= section.clientWidth;
});
ok("desktop continuous view uses two columns", await columns());
const second = desktop.locator(".cd-toc a").last();
await second.click({ delay: 750 });
ok("desktop hold hides without scrolling", await desktop.locator(".cd-sec:visible").count() === 1 && await second.getAttribute("aria-expanded") === "false");
await second.click({ delay: 750 });
ok("desktop hold restores columns", await columns() && await desktop.locator(".cd-sec:visible").count() === 2);
await desktop.getByLabel("Show one section at a time").check();
await desktop.click('.cd-toc a[href="#cd-s1"]');
ok("desktop single section uses two columns", await columns());
ok("phone has no separate tab control", !await p.isVisible("#codesTab"));
const [tab] = await Promise.all([desktop.context().waitForEvent("page"),desktop.click("#codesTab")]);
await tab.waitForSelector("#cd-s1");
ok("Codes tab opens independently with saved selection", await tab.evaluate(() =>
  !window.opener && !document.querySelector(".keys") && document.querySelector(".cd-sec:not([hidden]) h3").id === "cd-s1" &&
  !performance.getEntriesByType("resource").some(r=>/\/(app|player|engine)\.js/.test(r.name))));
await tab.click('.cd-toc a[href="#cd-s0"]');
ok("tab navigates independently", await tab.isVisible("#cd-s0") && await desktop.isVisible("#cd-s1"));
await tab.close();
await desktop.setViewportSize({ width: 850, height: 800 });
await desktop.waitForSelector("body:not(.desktop)");
ok("narrow window returns to one column", !await columns());
await desktop.close();
await p.click('.cd-toc a[href="#cd-s0"]');
ok("switching resets scroll", await p.locator(".cd-pages").evaluate(el => el.scrollTop === 0));
await mode.uncheck();
ok("hidden choices survive mode changes and reopening", await visible.count() === 1 && await firstLink.getAttribute("aria-expanded") === "false");
await holdLink();
ok("all sections return", await visible.count() === 2 && await p.locator(".cd-toc [aria-current]").count() === 0);
await mode.check();
await close();
ok("file: back still closes the page", !(await look()).open);

// 3. Edited, one section, no heading: read fresh, no links.
fs.writeFileSync(FILE, "X1\tChanged\n");
await open(); s = await look();
ok("no checkbox for one section", await mode.count() === 0);
ok("edited file: the new text on the next opening, one part has no links", /Changed/.test(s.text) && !/Signal Weak/.test(s.text) && s.toc.length === 0 && !s.help);
await close();

// 4. Empty, then removed.
fs.writeFileSync(FILE, "\n \n");
await open(); s = await look();
ok("empty file: says so, with how to fill it", s.help && /radio-codes\.txt is empty/i.test(s.text));
await close();
fs.unlinkSync(FILE);
await open(); s = await look();
ok("file removed: the help again", s.help && /No radio-codes\.txt found/i.test(s.text));
await close();

// 5. Can't reach the recorder.
await p.route("**/radio-codes.txt", (r) => r.abort());
await open(); s = await look();
ok("recorder out of reach: says so, with the help", s.help && /Couldn.t reach the recorder/i.test(s.text));
await close(); await p.unroute("**/radio-codes.txt");

// 6. Read with no-store, and never kept by the service worker.
ok("read with no-store", /fetch\(FILE, \{ cache: "no-store"(?:, signal: controller.signal)? \}\)/.test(fs.readFileSync(APP + "codes.js", "utf8")) && /const FILE = "radio-codes\.txt"/.test(fs.readFileSync(APP + "codes.js", "utf8")));
ok("service worker passes radio-codes.txt straight to the server", /pathname\.endsWith\("\/radio-codes\.txt"\)\) return;/.test(fs.readFileSync(APP + "sw.js", "utf8")));
ok("no page errors", errs.length === 0, errs.join(" | "));
await b.close();
process.exitCode = bad ? 1 : 0;
