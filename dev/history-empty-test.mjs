import { chromium } from "playwright";
// Before any calls are heard, the history under the display is blank: its placeholder rows draw no
// lines or text, in every key style, in Night mode and with Screen backlight off.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
let fail = 0;
const check = (ok, msg) => (console.log(ok ? "ok  " : "FAIL", msg), ok || fail++);
const errs = [];
const look = (p) => p.evaluate(() => {
  const rows = [...document.querySelectorAll("#history tr")];
  const visible = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return true; const a = m[1].split(",").map(Number); return a.length < 4 || a[3] > 0; };
  return { rows: rows.length, empty: rows.filter((r) => r.classList.contains("empty")).length,
    lines: rows.flatMap((r) => [...r.cells]).filter((td) => { const s = getComputedStyle(td); return parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none" && visible(s.borderTopColor); }).length,
    text: rows.flatMap((r) => [...r.cells]).filter((td) => td.textContent && visible(getComputedStyle(td).color)).length };
});
for (const style of ["orange", "green", "blue", "cyan", "red", "purple", "yellow", "unlit"]) for (const night of [false, true]) for (const off of [false, true]) {
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(([s, n, o]) => { localStorage.setItem("ts.keyStyle", JSON.stringify(s)); localStorage.setItem("ts.night", JSON.stringify(n)); localStorage.setItem("ts.backlightOff", JSON.stringify(o)); }, [style, night, off]);
  await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(500);
  const l = await look(p);
  check(l.rows === l.empty && l.lines === 0 && l.text === 0, `${style}${night ? " night" : ""}${off ? " backlight-off" : ""}: blank ${JSON.stringify(l)}`);
  await p.close();
}
// once calls play, real lines still have their separators
{
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.clear());
  await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(500);
  await p.tap('[data-act="live"]');
  for (let i = 0; i < 100; i++) { await p.waitForTimeout(200); if ((await p.locator("#history tr:not(.empty)").count()) >= 3) break; }
  const n = await p.evaluate(() => [...document.querySelectorAll("#history tr:not(.empty)")].slice(1).filter((r) => getComputedStyle(r.cells[0]).borderTopColor !== "rgba(0, 0, 0, 0)").length);
  check(n >= 2, `calls heard: their lines keep the separators (${n})`);
}
check(errs.length === 0, `no page errors ${JSON.stringify(errs)}`);
console.log(fail ? `${fail} failed` : "all passed");
await b.close(); process.exit(fail ? 1 : 0);
