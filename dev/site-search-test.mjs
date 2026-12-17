import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
// 1.2.1: Search's Site filter. It lists the sites in the recorder's settings and on calls seen
// (named with their system under All systems); the call store can't filter by site, so the app
// does, asking only for the site's system. Starts its own mock recorder (SITES=1, port 8090):
// Metro has sites North, South and West (West never heard) and calls from "Old Name", a site no
// longer in the settings; County one site with no name. The list is the same under All systems
// as with a system picked.
const here = path.dirname(new URL(import.meta.url).pathname);
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, SITES: "1", EVERY: "3600000", PORT: "8090" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8090/");
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.cols.still", JSON.stringify(["system", "site", "tg"])); });
  await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  const labels = () => p.$$eval('#searchForm [name="site"] option', (o) => o.map((x) => x.textContent));
  const rows = () => p.$$eval("#results tr[data-i]", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((x) => x.textContent.trim()).filter((t) => t && !/^[▶■]$/.test(t))));
  const pickSite = async (label) => {
    const v = await p.$$eval('#searchForm [name="site"] option', (o, l) => o.find((x) => x.textContent === l)?.value, label);
    await p.selectOption('#searchForm [name="site"]', v); await p.waitForTimeout(2500);
  };
  let l = await labels();
  ok("All systems: All sites first, every system's sites named with it (West from the settings, County's unnamed site by its short name)",
    l[0] === "All sites" && ["North (Metro P25)", "South (Metro P25)", "West (Metro P25)", "county (County)"].every((x) => l.includes(x)), l.join(", "));
  ok("a site named only on calls seen (renamed since) is listed too, once the calls are loaded", l.includes("Old Name (Metro P25)"), l.join(", "));
  await pickSite("county (County)");
  let r = await rows();
  ok("a site with All systems: only that site's calls", r.length > 0 && r.every((x) => x[0] === "county" && x[1] === "county"), `${r.length} rows`);
  ok("FILTER counts it", (await p.textContent("#filterCount")) === "1");
  await p.selectOption('#searchForm [name="system"]', "metro"); await p.waitForTimeout(1500);
  l = await labels();
  ok("a system picked: its sites only, without the system's name (the same as under All systems); the County site let go", l.join(",") === "All sites,North,Old Name,South,West" && (await p.inputValue('#searchForm [name="site"]')) === "", l.join(", "));
  await pickSite("North");
  r = await rows();
  ok("North: only North's calls", r.length > 0 && r.every((x) => x[0] === "metro" && x[1] === "North"), `${r.length} rows`);
  await pickSite("West");
  r = await rows();
  ok("a site with no calls: no results", r.length === 0, `${r.length} rows`);
  await p.click("#searchReset"); await p.waitForTimeout(1500);
  ok("RESET: back to All sites", (await p.inputValue('#searchForm [name="site"]')) === "" && (await p.isHidden("#filterCount")));
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
