// The display and the highlighted history row must stay lit from one call to the next while Skip Silent Recordings checks the next
// one (1.6.0). Slow downloads make the check long enough to see. Run the mock with EVERY=600000.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  args: ["--autoplay-policy=no-user-gesture-required"],
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
});
const errors = [];
let failed = 0;
async function check(name, { timeout = "3", silent = [], run, dark = 0, settle = true }) {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(t => localStorage.setItem("ts.backlightTimeout", JSON.stringify(t)), timeout);
  await page.route("**/calls/**", async route => {
    await new Promise(r => setTimeout(r, 250));
    if (silent.some(s => route.request().url().includes(s))) {
      const res = await route.fetch();
      const body = await res.body();
      body.fill(0, 44);
      return route.fulfill({ response: res, body });
    }
    return route.continue();
  });
  await page.goto(process.env.URL ?? "http://localhost:8099/");
  await page.waitForFunction(async () => {
    const { rec } = await import(document.querySelector('script[src*="app.js"]').src);
    return rec.connected && rec.history.length > 0;
  });
  await page.mouse.click(200, 5); // unlock audio
  const result = await page.evaluate(async ({ run, settle }) => {
    const { scanner, rec } = await import(document.querySelector('script[src*="app.js"]').src);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const lcd = document.getElementById("lcd");
    const log = [];
    const t0 = performance.now();
    const note = what => log.push(`${Math.round(performance.now() - t0)}ms ${what}`);
    let lit = lcd.classList.contains("lit"), offs = 0;
    new MutationObserver(() => {
      const now = lcd.classList.contains("lit");
      if (now === lit) return;
      lit = now;
      if (!now) offs++;
      note(now ? "light ON" : "light OFF");
    }).observe(lcd, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(m => { if (m.some(x => x.addedNodes.length)) note("history row added"); })
      .observe(document.getElementById("history"), { childList: true });
    // The highlighted row may only go dark when nothing is playing or being checked.
    const rows = document.getElementById("history");
    let marked = !!rows.querySelector("tr.now"), blinks = 0;
    new MutationObserver(() => {
      const now = !!rows.querySelector("tr.now");
      if (now === marked) return;
      marked = now;
      if (!now && scanner.current) blinks++;
      note(now ? "row highlight ON" : "row highlight OFF");
    }).observe(rows, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    const entry = i => ({ ...rec.history[0], path: `metro/2026/12/5/1001-hold-${i}`,
      record: { ...rec.history[0].record, start_time_ms: Date.now() - 1000 * (10 - i), stop_time: Math.floor(Date.now() / 1000), call_length: 3 } });
    const calls = [0, 1, 2, 3].map(entry);
    await scanner.start();
    const until = async f => { const end = Date.now() + 25000; while (!f()) { if (Date.now() > end) throw Error("timed out"); await wait(20); } };
    await (new Function("scanner", "calls", "wait", "until", `return (async () => {${run}})()`))(scanner, calls, wait, until);
    const during = offs;
    const litAtEnd = lcd.classList.contains("lit");
    if (settle) await wait(3600);
    return { during, blinks, marked, litAtEnd, litLater: lcd.classList.contains("lit"), log };
  }, { run, settle });
  await context.close();
  const ok = result.during === dark && !result.blinks && !result.marked && (!settle || !result.litLater);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: light went out ${result.during} time(s), history row blinked ${result.blinks} time(s) during playback${settle ? `, ${result.litLater ? "still lit" : "dark"} after the timeout` : ""}`);
  if (!ok || process.env.VERBOSE) console.log("   " + result.log.join("\n   "));
}
const collect = `scanner.toggleLiveFeed(); if (!scanner.liveFeed) throw Error("live off"); scanner.togglePause(); for (const c of calls) scanner.offer(c); scanner.togglePause();`;
const ended = `await until(() => scanner.played[0]?.path === calls.at(-1).path && !scanner.current);`;
await Promise.all([
  check("queue", { run: collect + ended }),
  check("queue, backlight timeout 0", { timeout: "0", run: collect + ended + "await wait(50);", dark: 1 }),
  check("queue with silent calls between", { silent: ["hold-1", "hold-2"], run: collect + ended }),
  check("queue ending in silent calls", { silent: ["hold-2", "hold-3"], run: collect + "await until(() => scanner.played.length === 2 && !scanner.current && !scanner.waitingCount);" }),
  check("search autoplay", { run: `scanner.playSearchFrom(calls, 0);` + ended }),
  check("search autoplay, backlight timeout 0", { timeout: "0", run: `scanner.playSearchFrom(calls, 0);` + ended + "await wait(50);", dark: 1 }),
  check("search autoplay with calls queued", { run: `scanner.toggleLiveFeed(); scanner.playSearchFrom(calls.slice(0, 3), 0); scanner.offer(calls[3]);` + ended }),
  check("live call during the afterglow", { run: `scanner.toggleLiveFeed(); scanner.offer(calls[0]); await until(() => scanner.played.length && !scanner.current); await wait(2900); scanner.offer(calls[3]); await until(() => scanner.played.length === 2 && !scanner.current);` }),
  check("silent live call while dark stays dark", { silent: ["hold-0"], run: `scanner.toggleLiveFeed(); scanner.offer(calls[0]); await until(() => !scanner.current); if (document.getElementById("lcd").classList.contains("lit")) throw Error("lit by a silent call");` }),
  check("replay run", { run: `scanner.played = [...calls].reverse(); scanner.playHistory(3); await until(() => !scanner.current);` }),
]);
assert.deepEqual(errors, []);
await browser.close();
process.exit(failed ? 1 : 0);
