import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.1.0: Search with several talkgroups ticked. Before, the system's calls were paged through and
// the ticked talkgroups picked out, so ticking a second talkgroup (even one with no calls) could
// cut a quiet talkgroup's results down to the newest few. Each talkgroup is now asked for on its
// own and the results merged, newest first.
// Starts its own mock recorder (BULK=1, port 8098): Metro PD Dispatch has 8000 calls over ~3 days,
// Metro PD Tac 1 has 5 (today and one a day for 4 days before), Metro Fire Tac has none.
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, BULK: "1", EVERY: "3600000", PORT: "8098" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8098/");
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.cols.still", JSON.stringify(["date", "timeSec", "name"])); });
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(1500);
  const tick = async (tg, on = true) => {
    await p.click("#tgPick summary"); await p.waitForTimeout(200);
    const c = p.locator(`#tgPick input[name="talkgroup"][value="${tg}"]`);
    if ((await c.isChecked()) !== on) await c.click();
    await p.click("#searchPanel .panel-head h2"); await p.waitForTimeout(2500); // closes the list; the search runs
  };
  const rows = () => p.$$eval("#results tr[data-i]", (trs) => trs.map((tr) => { const td = [...tr.querySelectorAll("td")].map((x) => x.textContent.trim()).filter(Boolean); return td.slice(-3); }));
  const key = (r) => { const [mm, dd] = r[0].split("/").map(Number); return mm * 1e8 + dd * 1e6 + Number(r[1].replace(/:/g, "")); };
  const desc = (rs) => rs.every((r, i) => i === 0 || key(rs[i - 1]) >= key(r));
  const status = () => p.textContent("#searchStatus");

  await tick(1002);
  let one = await rows();
  ok("one quiet talkgroup: all 5 of its calls, today's and 4 older days", one.length === 5 && one.every((r) => r[2] === "Metro PD Tac 1") && new Set(one.map((r) => r[0])).size === 5, JSON.stringify(one));

  // Hold each response briefly so simultaneous requests are observable even on localhost.
  await p.evaluate(async () => {
    const { rec } = await import(document.querySelector('script[src*="app.js"]').src);
    const query = rec.queryCalls.bind(rec);
    let active = 0;
    window.peakQueries = 0;
    rec.queryCalls = async (q) => {
      window.peakQueries = Math.max(window.peakQueries, ++active);
      try {
        const [result] = await Promise.all([query(q), new Promise((resolve) => setTimeout(resolve, 60))]);
        return result;
      } finally { active--; }
    };
  });
  await tick(2002);
  ok("independent requests overlap", await p.evaluate(() => window.peakQueries === 2));
  let two = await rows();
  ok("a second talkgroup with no calls ticked too: the same 5 calls, not fewer", JSON.stringify(two) === JSON.stringify(one), `${await status()} ${JSON.stringify(two)}`);
  ok("and the list is complete (no MORE)", await p.evaluate(() => document.getElementById("searchMore").hidden));

  await tick(2002, false); await tick(1001);
  let busy = await rows();
  ok("with a busy talkgroup ticked too: 50 at a time, newest first, today's Tac 1 call on top", busy.length === 50 && busy[0][2] === "Metro PD Tac 1" && busy.slice(1).every((r) => r[2] === "Metro PD Dispatch") && desc(busy), `${busy.length} ${JSON.stringify(busy.slice(0, 3))}`);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  for (let i = 0; i < 2; i++) { await p.click("#searchMore"); await p.waitForTimeout(1500); }
  busy = await rows();
  ok("MORE carries on in order with no repeats", busy.length === 150 && desc(busy) && new Set(busy.map((r) => r.join("|"))).size === 150, busy.length);
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
