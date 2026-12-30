import { chromium } from "playwright";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
// 1.2.0: patched calls. A patch is recorded on its supergroup, a talkgroup not in the list (a
// Harris dynamic patch), so the call store files it there. Starts its own mock recorder
// (PATCHES=1, port 8097, unknown talkgroups not recorded): supergroup 65012 carries Metro PD
// Dispatch (1001) + Metro Fire Dispatch (2001) in the recent history and once more in the store,
// later Metro PD Tac 1 (1002) + Ops 5; 65020 (1001 + Ops 2) is only far back in the store.
const here = path.dirname(fileURLToPath(import.meta.url));
const client = process.env.CLIENT ?? path.join(os.homedir(), "work/trp/client.js");
const mock = spawn(process.execPath, [path.join(here, "mock-recorder.mjs"), path.join(here, "../trp-scannerpro"), client], { env: { ...process.env, PATCHES: "1", EVERY: "3600000", PORT: "8097" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const errs = [];
try {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8097/");
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.cols.still", JSON.stringify(["timeSec", "tg", "name"])); });
  await p.reload(); await p.waitForTimeout(1500);

  // Learned from the recent history: 65012 as a heard supergroup that carried a patch; 65020 not yet.
  const heard = await p.evaluate(() => JSON.parse(localStorage.getItem("ts.heard") ?? "{}"));
  ok("the history's patch call taught supergroup 65012 (marked patched), not 65020", heard["metro:65012"]?.patched === true && !heard["metro:65020"], JSON.stringify(heard));

  // Patch supergroups are shown even with unknown recording off.
  await p.click('[data-act="select"]').catch(() => {}); await p.waitForTimeout(600);
  ok("Select TG lists the patch without unknown recording", await p.isVisible('.patched-head + .tg-grid [data-tg="metro:65012"]'));
  await p.goBack().catch(() => {}); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('[data-close="tgPanel"], [data-close="selectPanel"]')?.click());
  await p.waitForTimeout(400);

  await p.click('[data-act="search"]'); await p.waitForTimeout(1500);
  await p.click("#filterToggle"); await p.waitForTimeout(300);
  ok("Exclude patched calls is unchecked at first and isn't counted as a filter", (!await p.isChecked('#searchForm [name="excludePatched"]')) && (await p.isHidden("#filterCount")));
  const patched = p.locator('#searchForm [name="excludePatched"]');
  const patches = p.locator('#results tr[data-path*="/65012-"]');
  const green = (input = patched) => input.evaluate(input => getComputedStyle(input.closest("label")).color === "rgb(83, 231, 155)");
  for (const name of ["emergency", "bookmarks"]) {
    const input = p.locator('#searchForm [name="'+name+'"]');
    await input.check();
    ok(name + " turns green when checked", await green(input));
    await input.uncheck();
    ok(name + " returns to normal when unchecked", !await green(input));
  }
  await patches.first().waitFor();
  await patched.check();
  await patches.first().waitFor({state:"detached"});
  await p.waitForSelector("#results tr[data-i]");
  ok("No TG selection: checking removes patches and turns the label green", await green() && !await patches.count());
  await patched.uncheck();
  await patches.first().waitFor();
  ok("Unchecking restores patches and the default label color", !await green());
  await p.click("#locationPick summary"); await p.check('#locationPick [name="system"][value="metro"]'); await p.click("#searchPanel h2"); await p.waitForTimeout(1500);
  const labels = await p.$$eval("#tgPick label.check", (ls) => ls.map((l) => l.textContent.trim()));
  // Option 1: the supergroup heard in the history is listed though unknown talkgroups aren't recorded.
  ok("Talkgroups list has the heard supergroup as Patch (65012)", labels.includes("Patch (65012)"), labels.filter((l) => /Patch|650/.test(l)).join(","));

  const tick = async (tg, on = true) => {
    await p.click("#tgPick summary"); await p.waitForTimeout(200);
    const c = p.locator(`#tgPick input[name="talkgroup"][value="${tg}"]`);
    if ((await c.isChecked()) !== on) await c.click();
    await p.click("#searchPanel .panel-head h2"); await p.waitForTimeout(2500);
  };
  const rows = () => p.$$eval("#results tr[data-i]", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((x) => x.textContent.trim()).filter(Boolean).slice(-2)));

  // Option 2: Metro PD Dispatch with patches included.
  await tick(1001);
  let r = await rows();
  const sgRows = (rs) => rs.filter((x) => x[0] === "65012" || x[0] === "65020");
  ok("1001 finds its own calls and its patched ones: 65012 x2 (not the 1002 patch) and 65020 from the store",
    sgRows(r).length === 3 && sgRows(r).filter((x) => x[0] === "65020").length === 1 && r.every((x) => x[0] === "1001" || /^Patch: .*Metro PD Dispatch/.test(x[1])), JSON.stringify(sgRows(r)));
  ok("the far-back supergroup joined the Talkgroups list after the look through the store",
    (await p.$$eval("#tgPick label.check", (ls) => ls.map((l) => l.textContent.trim()))).includes("Patch (65020)"));
  const own = r.filter((x) => x[0] === "1001").length;

  await p.click('#searchForm [name="excludePatched"]'); await p.waitForTimeout(2500);
  r = await rows();
  ok("checked: only 1001's own calls", r.length === own && r.every((x) => x[0] === "1001"), `${r.length} vs ${own}`);
  ok("and the FILTER count includes it (system, talkgroup, patched)", (await p.textContent("#filterCount")) === "3", await p.textContent("#filterCount"));
  await p.click('#searchForm [name="excludePatched"]'); await p.waitForTimeout(2500);

  // A tag of a patched talkgroup finds the patch call (no talkgroup ticked).
  await tick(1001, false);
  await p.click("#tagPick summary"); await p.click("#tagPick [data-tab=tag]"); await p.waitForTimeout(200);
  await p.click('#tagPick input[value="Fire Dispatch"]'); await p.click("#searchPanel .panel-head h2"); await p.waitForTimeout(2500);
  r = await rows();
  ok("tag Fire Dispatch: also the patches Metro Fire Dispatch was in", sgRows(r).length === 2 && sgRows(r).every((x) => x[0] === "65012"), JSON.stringify(sgRows(r)));
  await p.click('#tagPick summary'); await p.click('#tagPick input[value="Fire Dispatch"]'); await p.click("#searchPanel .panel-head h2"); await p.waitForTimeout(1500);

  // Picking the supergroup itself: every call on it, whatever it carried.
  await tick(65012);
  r = await rows();
  ok("65012 picked: all 3 of its calls, both patches", r.length === 3 && r.some((x) => x[1].includes("Metro PD Tac 1")), JSON.stringify(r));

  // The display names the playing patch call.
  await p.click('#results tr[data-i="0"] button.play-btn'); await p.waitForTimeout(800);
  const name = await p.textContent("#tgname"), flags = await p.textContent("#flags");
  ok("display: Patch: name, TGID 65012 and the PATCH flag", name.startsWith("Patch: ") && (await p.textContent("#tgid")) === "65012" && flags.includes("PATCH"), `${name} | ${flags}`);

  // The history names it the same way.
  const hist = await p.$$eval("#history tr[data-i]", (xs) => xs.map((x) => x.textContent));
  ok("history names the patch call after its talkgroups", hist.some((t) => t.includes("Patch: Metro PD Dispatch + Metro Fire Dispatch")), JSON.stringify(hist));

  // RESET clears it again.
  await p.click('#searchForm [name="excludePatched"]'); await p.click("#searchReset"); await p.waitForTimeout(800);
  ok("RESET clears Exclude patched calls", !await p.isChecked('#searchForm [name="excludePatched"]'));
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
  mock.kill();
}
