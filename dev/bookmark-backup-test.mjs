import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
  p.setDefaultTimeout(8000);
  const errors = [], requests = [];
  p.on("pageerror", e => errors.push(e.message));
  let message, cancel = false;
  p.on("dialog", d => {
    message = d.message();
    return cancel ? d.dismiss() : d.accept();
  });
  await p.route("**/calls/**", route => {
    requests.push(route.request().method());
    return route.fulfill({status:route.request().url().includes("/gone.") ? 404 : 200, body:""});
  });
  const ready = () => p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  const paths = () => p.evaluate(() => [...app.bookmarks.keys()]);
  const save = async () => {
    const [download] = await Promise.all([p.waitForEvent("download"), p.click("#backupBtn")]);
    return JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  };
  const restore = async file => {
    const input = {name:"backup.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify(file))};
    const load = cancel ? Promise.resolve() : p.waitForEvent("load");
    await Promise.all([load, p.setInputFiles("#restoreFile", input)]);
    await ready();
  };
  await p.evaluate(() => {
    const record = app.rec.history[0].record;
    for (const path of ["metro/one","metro/two","metro/gone","Dispatch #1-call_27"]) app.toggleBookmark({path,record});
    localStorage.setItem("ts.vol","8");
  });
  await p.click("#menuBtn");
  const file = await save();
  assert.equal(file.settings.bookmarks.length,4);
  assert.deepEqual(Object.keys(file.settings.bookmarks[0]).sort(),["path","record"]);
  assert(!("bookmarksChecked" in file.settings));
  await p.evaluate(() => {
    app.clearBookmarks();
    const record = {...app.rec.history[0].record, talkgroup_tag:"Local"};
    for (const path of ["metro/two","metro/three"]) app.toggleBookmark({path,record});
    localStorage.setItem("ts.bookmarksChecked",Date.now());
  });
  const invalid = ["", ".", "..", "../invalid", "/absolute", "a//b", "a/../b", "a?query", "a\\b", "https://other"];
  file.settings.bookmarks.push(file.settings.bookmarks[0],null,
    ...invalid.map(path=>({path,record:file.settings.bookmarks[0].record})));
  cancel = true;
  await restore(file);
  assert.match(message,/4 bookmarks/);
  assert.deepEqual(await paths(),["metro/two","metro/three"]);
  cancel = false;
  await restore(file);
  await p.waitForFunction(() => !app.bookmarks.has("metro/gone") && localStorage.getItem("ts.bookmarksChecked"));
  assert.deepEqual(await paths(),["metro/two","metro/three","metro/one","Dispatch #1-call_27"]);
  assert.equal(await p.evaluate(() => app.bookmarks.get("metro/two").record.talkgroup_tag),"Local");
  const url = await p.evaluate(()=>app.recordingUrl(app.bookmarks.get("Dispatch #1-call_27")));
  assert.ok(url.endsWith("/calls/Dispatch%20%231-call_27.m4a"));
  assert(requests.length && requests.every(method => method === "HEAD"));
  console.log("PASS backup, confirmation, cancel, merge, duplicates, invalid entries and expiry without audio");
  delete file.settings.bookmarks;
  await restore(file);
  assert.deepEqual(await paths(),["metro/two","metro/three","metro/one","Dispatch #1-call_27"]);
  console.log("PASS older backup preserves bookmarks");
  await p.evaluate(() => {
    const record = {...app.rec.history[0].record, talkgroup_description:"x".repeat(2100000)};
    app.toggleBookmark({path:"metro/large",record});
  });
  await p.click("#menuBtn");
  const large = await save();
  assert(JSON.stringify(large).length > 2000000);
  await p.evaluate(() => app.clearBookmarks());
  // Simulate quota exhaustion on the final write, after settings were replaced.
  await p.evaluate(() => {
    localStorage.setItem("ts.vol","3");
    localStorage.setItem("ts.bookmarksChecked","123");
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "ts.bookmarks") throw new DOMException("Full","QuotaExceededError");
      return write.call(this,key,value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = write; };
  });
  await p.setInputFiles("#restoreFile", {name:"large.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify(large))});
  await p.waitForFunction(() => document.querySelector("#toast").textContent.includes("Restore failed"));
  assert.deepEqual(await p.evaluate(() => [localStorage["ts.vol"],localStorage["ts.bookmarksChecked"],localStorage["ts.bookmarks"]]),["3","123","[]"]);
  await p.evaluate(() => window.restoreStorage());
  console.log("PASS storage failure preserves previous settings and bookmarks");
  await restore(large);
  assert.equal((await paths()).length,5);
  assert.deepEqual(errors,[]);
  console.log("PASS restore above 2 MB");
} finally {
  await browser.close();
}
