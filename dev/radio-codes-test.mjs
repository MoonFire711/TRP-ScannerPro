import { chromium } from "playwright";
import fs from "node:fs";
// The Codes screen (ROTATE + SEARCH held together) shows radio-codes.txt from beside index.html, or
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
const ids = { orient: 1, search: 2 };
const touch = (acts, type) => p.evaluate(([acts, type, ids]) => { for (const a of acts) { const k = document.querySelector(`[data-act="${a}"]`); const t = new Touch({ identifier: ids[a], target: k, clientX: 1, clientY: 1 }); k.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === "touchstart" ? [t] : [], changedTouches: [t] })); if (type === "touchend") k.click(); } }, [acts, type, ids]);
const open = async () => { await touch(["orient"], "touchstart"); await p.waitForTimeout(80); await touch(["search"], "touchstart"); await p.waitForTimeout(900); await touch(["orient", "search"], "touchend"); await p.waitForTimeout(600); };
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
await close();
ok("file: back still closes the page", !(await look()).open);

// 3. Edited, one section, no heading: read fresh, no links.
fs.writeFileSync(FILE, "X1\tChanged\n");
await open(); s = await look();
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
ok("read with no-store", /fetch\(FILE, \{ cache: "no-store" \}\)/.test(fs.readFileSync(APP + "codes.js", "utf8")) && /const FILE = "radio-codes\.txt"/.test(fs.readFileSync(APP + "codes.js", "utf8")));
ok("service worker passes radio-codes.txt straight to the server", /pathname\.endsWith\("\/radio-codes\.txt"\)\) return;/.test(fs.readFileSync(APP + "sw.js", "utf8")));
ok("no page errors", errs.length === 0, errs.join(" | "));
await b.close();
process.exitCode = bad ? 1 : 0;
