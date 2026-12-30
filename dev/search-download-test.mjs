import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror",e => errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await p.evaluate(() => {
    app.scanner.player.play = () => {};
    app.scanner.player.stop = () => 1;
  });
  const open = () => p.tap('[data-act="search"]');
  await open();
  await p.tap('#results tr[data-i="3"] .play-btn');
  await p.tap("#searchLive");
  await p.waitForSelector("#searchLive.waiting");
  await p.evaluate(() => app.scanner.offer({...app.rec.history[0],path:"waiting"}));
  await p.tap("#searchPause");
  await p.waitForSelector('#searchPause[aria-pressed="true"]');
  await p.tap("#searchLive");
  assert.deepEqual(await p.evaluate(() => {
    const s = app.scanner;
    return [s.paused,s.liveFeed,s.waitingCount,s.current.from];
  }),[true,false,0,"search"]);
  await p.tap("#searchPause");
  await p.tap("#filterToggle");
  const mode = p.locator('[name="download"]');
  const pick = p.locator(".download-pick");
  const save = p.locator("#downloadCalls");
  const download = async () => {
    const [d] = await Promise.all([p.waitForEvent("download"),save.tap()]);
    await save.waitFor({state:"hidden"});
    assert(await mode.isChecked());
    assert.equal(await p.locator('.download-pick[aria-pressed="true"]').count(),0);
    return d;
  };
  const outerKeys = () => p.locator("#saveFilters, #searchReset").evaluateAll(buttons =>
    buttons.map(b => [b.offsetLeft, b.offsetWidth, b.offsetHeight, getComputedStyle(b).fontSize]));
  await mode.check();
  const original = await outerKeys();
  assert.deepEqual(await p.locator(".search-buttons > *").evaluateAll(nodes => nodes.map(n => n.id)),
    ["searchReset", "recordingActions", "saveFilters"]);
  assert.ok(original[0][0] < original[1][0]);
  assert(await save.isHidden());
  await pick.first().tap();
  assert.equal(await pick.first().textContent(),"✓");
  assert.deepEqual(await outerKeys(),original);
  await pick.first().tap();
  assert(await save.isHidden());
  await pick.nth(3).tap();
  const wav = await download();
  assert.match(wav.suggestedFilename(),/^[^0-9].*-\d+-\d+-\d+\.wav$/);
  assert.equal((await readFile(await wav.path())).toString("ascii",0,4),"RIFF");
  await pick.first().tap();
  await pick.nth(3).tap();
  await p.waitForTimeout(350);
  assert.equal(await save.textContent(),"DOWNLOAD (2)");
  // A missing recording must not silently produce an incomplete archive.
  await p.route("**/calls/**", route => route.fulfill({status:404}), {times:2});
  await save.tap();
  await p.waitForFunction(() => document.getElementById("toast").textContent.includes("ZIP not saved"));
  assert.equal(await save.textContent(),"DOWNLOAD (2)");
  assert.equal(await p.locator('.download-pick[aria-pressed="true"]').count(),2);
  const zip = await download();
  assert.match(zip.suggestedFilename(),/\.zip$/);
  execFileSync("python3",["-c",`
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 assert len(set(z.namelist()))==2 and z.testzip() is None
 assert all(n.endswith(".wav") and z.read(n).startswith(b"RIFF") for n in z.namelist())
 assert z.namelist()[1]==sys.argv[3]
 assert z.read(z.namelist()[1])==open(sys.argv[2],"rb").read()
`,await zip.path(),await wav.path(),wav.suggestedFilename()]);
  await pick.first().tap();
  await p.tap("#filterToggle");
  assert(!await mode.isChecked());
  assert(await save.isHidden());
  await p.tap("#filterToggle");
  await mode.check();
  await pick.first().tap();
  await p.goBack();
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  assert(!await mode.isChecked());
  await open();
  await p.tap("#filterToggle");
  await p.fill('[name="minLen"]',"2");
  await p.tap("#filterToggle");
  await p.locator("#filterToggle").click({delay:750});
  assert(await p.isHidden("#searchForm"));
  assert.equal(await p.inputValue('[name="minLen"]'),"");
  assert(await p.isHidden("#filterCount"));
  assert.deepEqual(errors,[]);
  console.log("PASS Search controls, WAV, ZIP contents, selection cleanup and folded reset");
} finally {
  await browser.close();
}
