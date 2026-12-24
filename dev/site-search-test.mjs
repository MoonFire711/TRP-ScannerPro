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
  const show = () => p.click("#locationPick summary");
  const rows = () => p.$$eval("#results tr[data-i]", trs => trs.map(tr => [...tr.cells].slice(1).map(x=>x.textContent.trim())));
  const site = (sys,name) => '#locationPick [data-system="'+sys+'"] [data-site="'+name+'"]';
  const choose = async selector => {await p.click(selector); await p.waitForTimeout(500);};
  const initial = await rows();
  await show();
  for (const name of ["North","South","West","Old Name"]) ok("Metro offers "+name, await p.isVisible(site("metro",name)));
  await choose(site("county","county"));
  let r = await rows();
  ok("only county", r.length>0 && r.every(x=>x[0]==="county"));
  await choose(site("metro","North"));
  r=await rows();
  ok("multiple systems and sites",r.some(x=>x[0]==="county") && r.some(x=>x[1]==="North") && r.every(x=>x[0]==="county" || x[1]==="North"));
  await choose(site("metro","Old Name"));
  ok("two sites in Metro and County site", (await rows()).some(x=>x[1]==="Old Name") && await p.isChecked(site("metro","North")));
  await choose('#locationPick [value="metro"]');
  r=await rows();
  ok("whole system replaces specific sites", r.length===initial.length && !await p.isChecked(site("metro","North")) && !await p.isChecked(site("metro","Old Name")));
  await choose("#locationPick .multi-clear");
  await choose(site("metro","West"));
  ok("a site with no calls", (await rows()).length===0);
  await p.click("#searchPanel h2");
  await choose("#searchReset");
  ok("RESET: all systems",await p.isHidden("#filterCount") && await p.isChecked("#locationPick .all-systems input"));
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
