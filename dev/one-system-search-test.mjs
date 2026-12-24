import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: with only one system on the recorder, Search picks it at once (no "All systems"), so its
// talkgroups can be ticked straight away; it isn't counted by FILTER, and RESET leaves it picked.
// With several systems nothing changes. Starts two mock recorders: ONESYS=1 on 8092 and the usual
// three systems on 8091.
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const start = (port, env) => spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, ...env, EVERY: "3600000", PORT: String(port) }, stdio: "ignore" });
const mocks = [start(8092, { ONESYS: "1" }), start(8091, {})];
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
const open = async (port) => {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${port}/`);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.cols.still", JSON.stringify(["system", "tg", "name"])); });
  await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  return p;
};
const sys = p => p.$$eval("#locationPick [name=system]", nodes=>({value:nodes.find(n=>n.checked)?.value || "",options:nodes.map(n=>n.value)}));
const tgCount = (p) => p.$$eval('#tgPick input[name="talkgroup"]', (l) => l.length);
const filterCount = async (p) => ((await p.isHidden("#filterCount")) ? 0 : Number(await p.textContent("#filterCount")));
try {
  const p = await open(8092);
  let s = await sys(p);
  ok("one system: picked at once, no All systems", s.value === "metro" && s.options.length === 1, JSON.stringify(s));
  ok("its talkgroups are there to tick straight away", (await tgCount(p)) > 0, String(await tgCount(p)));
  ok("not counted by FILTER", (await filterCount(p)) === 0);
  await p.click("#tgPick summary"); await p.waitForTimeout(200);
  await p.locator('#tgPick input[name="talkgroup"][value="1001"]').click();
  await p.click("#searchPanel .panel-head h2"); await p.waitForTimeout(2500);
  const rows = await p.$$eval("#results tr[data-i]", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((x) => x.textContent.trim()).filter((t) => t && !/^[▶■]$/.test(t))));
  ok("ticking a talkgroup finds its calls", rows.length > 0 && rows.every((r) => r[1] === "1001"), `${rows.length} rows`);
  ok("FILTER counts the talkgroup only", (await filterCount(p)) === 1);
  await p.click("#searchReset"); await p.waitForTimeout(800);
  s = await sys(p);
  ok("RESET: the system stays picked, talkgroups unticked, FILTER clear", s.value === "metro" && (await p.$$eval('#tgPick input[name="talkgroup"]:checked', (l) => l.length)) === 0 && (await filterCount(p)) === 0, JSON.stringify(s));

  const q = await open(8091);
  s = await sys(q);
  ok("several systems: as before, All systems first and picked", s.value === "" && s.options.length > 1, JSON.stringify(s));
  ok("several systems: all systems show talkgroups", (await tgCount(q)) > 0 && await q.locator("#tgPick .tg-system").count() === 2);
  await q.click("#locationPick summary"); await q.check('#locationPick [name="system"][value="metro"]'); await q.click("#searchPanel h2"); await q.waitForTimeout(800);
  ok("several systems: picking one is counted by FILTER, as before", (await filterCount(q)) === 1);
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  for (const m of mocks) m.kill();
}
