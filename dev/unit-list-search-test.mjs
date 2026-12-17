import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: several units in Search's Unit box, separated by commas, find calls from any of them. A
// name with a comma in it goes in quotes (straight or a phone's curly ones). In a list, an entry of
// only digits is a unit ID; alone, digits are a unit ID as before. Starts its own mock recorder
// (PATCHES=1, port 8093): regular calls have Unit 12 (1234567) and 7654321 talking, patch calls PD 41
// (1300001). 7654321 is named "Alpha, Bravo" on this phone (Metro only).
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, PATCHES: "1", EVERY: "3600000", PORT: "8093" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8093/");
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("ts.cols.still", JSON.stringify(["system", "tg", "unitNames"]));
    localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:7654321": { name: "Alpha, Bravo" } }));
  });
  await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  ok("Unit box hint mentions commas", /commas/.test(await p.getAttribute('#searchForm [name="unit"]', "placeholder")));
  const search = async (text) => {
    await p.fill('#searchForm [name="unit"]', text);
    await p.press('#searchForm [name="unit"]', "Enter");
    await p.waitForTimeout(2500);
    const rows = await p.$$eval("#results tr[data-i]", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((x) => x.textContent.trim()).filter(Boolean).filter((t) => !/^[▶■]$/.test(t))));
    return { rows, status: await p.textContent("#searchStatus") };
  };
  const tgs = (r) => [...new Set(r.rows.map((x) => x[1]))];
  const patchRows = (r) => r.rows.filter((x) => /^650/.test(x[1])).length;
  const regRows = (r) => r.rows.filter((x) => !/^650/.test(x[1])).length;

  let r = await search("Unit 12");
  ok("one name, as before: Unit 12's calls only (no patch calls)", r.rows.length > 0 && patchRows(r) === 0, `${r.rows.length} rows`);
  const unit12 = r.rows.length;
  r = await search("PD 41");
  ok("PD 41 alone: patch calls only", r.rows.length > 0 && regRows(r) === 0, `${r.rows.length} rows`);
  const pd41 = r.rows.length;
  r = await search("Unit 12, PD 41");
  ok("two names with a comma: calls from either", regRows(r) > 0 && patchRows(r) > 0, `${regRows(r)} + ${patchRows(r)}`);
  r = await search("1300001, Unit 12");
  ok("a unit ID and a name in one list: calls from either", regRows(r) > 0 && patchRows(r) > 0, `${regRows(r)} + ${patchRows(r)}`);
  r = await search("1300001");
  ok("digits alone: still one unit ID", r.rows.length === pd41 && regRows(r) === 0, `${r.rows.length} rows`);
  r = await search('"Alpha, Bravo"');
  ok('a quoted name with a comma: one radio (7654321, Metro only)', r.rows.length > 0 && r.rows.every((x) => x[0] === "metro") && patchRows(r) === 0, `${r.rows.length} rows ${tgs(r)}`);
  r = await search("\u201cAlpha, Bravo\u201d");
  ok("curly quotes from a phone keyboard work too", r.rows.length > 0 && r.rows.every((x) => x[0] === "metro"), `${r.rows.length} rows`);
  r = await search('"Alpha, B"');
  ok("quotes only group the text: part of a name still matches (Alpha, B finds Alpha, Bravo)", r.rows.length > 0 && r.rows.every((x) => x[0] === "metro"), `${r.rows.length} rows`);
  r = await search('"Zulu, Alpha"');
  ok("quoted, the comma is part of the name: no radio by that name", r.rows.length === 0 && /No radio named "Zulu, Alpha"/.test(r.status), r.status);
  r = await search("Zulu, Alpha");
  ok("unquoted, two names: Alpha found, Zulu noted as missing", r.rows.length > 0 && /no radio named "Zulu"/.test(r.status), r.status);
  r = await search("Zulu, Yankee");
  ok("no name found: the message names them all", r.rows.length === 0 && /No radio named "Zulu", "Yankee"/.test(r.status), r.status);
  r = await search("Unit 12, , ");
  ok("empty entries are skipped", r.rows.length === unit12, `${r.rows.length} rows`);
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
