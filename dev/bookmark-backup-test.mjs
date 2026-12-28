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
    assert.match(download.suggestedFilename(), /\.json$/);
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
  await p.click("#backupRestoreBtn");
  assert.deepEqual(await p.locator(".backup-actions button").allTextContents(),
    ["BACKUP SETTINGS","SHARE SETTINGS","RESTORE SETTINGS","LOAD FROM SERVER"]);
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.click("#backupRestoreBtn");
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.click("#restoreBtn")]);
  await chooser.setFiles([]);
  const file = await save();
  await p.evaluate(() => {
    window.probes = [];
    navigator.canShare = ({files}) => {
      window.probes.push(files.map(f => [f.name, f.type]));
      return true;
    };
    navigator.share = async ({files:[f]}) => {
      window.shared = {name:f.name, mimeType:f.type, text:await f.text()};
    };
  });
  await p.click("#shareSettingsBtn");
  await p.waitForFunction(() => window.shared);
  const shared = await p.evaluate(() => window.shared);
  assert.match(shared.name, /ScannerPro-backup-[^.]+\.txt$/);
  assert.equal(shared.mimeType, "text/plain");
  assert.deepEqual(JSON.parse(shared.text).settings, file.settings);
  assert.deepEqual(await p.evaluate(() => window.probes), [[[shared.name, "text/plain"]]]);
  await p.evaluate(() => { navigator.canShare = () => false; });
  const [manual] = await Promise.all([p.waitForEvent("download"), p.click("#shareSettingsBtn")]);
  assert.match(manual.suggestedFilename(), /\.txt$/);
  assert.deepEqual(JSON.parse(fs.readFileSync(await manual.path(), "utf8")).settings, file.settings);
  await p.evaluate(() => localStorage.setItem("ts.vol", "4"));
  let reply = {status:404}, loads = 0;
  await p.route("**/scannerpro-backup.json", route => {
    loads++;
    return route.fulfill(reply);
  });
  let textLoads = 0;
  await p.route("**/scannerpro-backup.txt", route => {
    textLoads++;
    return route.fulfill(textLoads === 1 ? {status:404} : {status:200, contentType:"text/plain", body:shared.text});
  });
  const loadServer = async () => {
    await p.click("#loadServerBtn");
    await p.waitForFunction(() => !document.querySelector("#loadServerBtn")?.disabled);
  };
  await loadServer();
  assert.equal(await p.innerText("#sheetTitle"), "No server backup found");
  const setup = await p.innerText("#sheetBody");
  for (const step of ["BACKUP SETTINGS", "SHARE SETTINGS", "scannerpro-backup.json",
    "scannerpro-backup.txt", "index.html", "LOAD FROM SERVER"]) assert.ok(setup.includes(step));
  await p.waitForTimeout(3500);
  assert.ok(await p.isVisible("#sheet"));
  await p.click("#sheet [data-ok]");
  await p.waitForSelector("#loadServerBtn");
  await p.click("#sheet [data-cancel]");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.click("#backupRestoreBtn");
  await Promise.all([p.waitForEvent("load"), p.click("#loadServerBtn")]);
  await ready();
  assert.match(message, /Server scannerpro-backup\.txt/);
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.vol")), "8");
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  await p.evaluate(() => localStorage.setItem("ts.vol", "4"));
  reply = {status:403};
  await loadServer();
  assert.match(await p.innerText("#toast"), /Cannot load scannerpro-backup\.json/);
  reply = {status:200, body:"<html>missing</html>"};
  await loadServer();
  assert.match(await p.innerText("#toast"), /isn't a TRP/);
  reply = {status:200, body:" ".repeat(20_000_001)};
  await loadServer();
  assert.match(await p.innerText("#toast"), /20 MB/);
  reply = {status:200, json:file};
  cancel = true;
  await loadServer();
  assert.match(message, /Server scannerpro-backup\.json/);
  assert.match(message, /4 bookmarks/);
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.vol")), "4");
  cancel = false;
  reply = {status:200, json:{...file, settings:{...file.settings, vol:6}}};
  await Promise.all([p.waitForEvent("load"), p.click("#loadServerBtn")]);
  await ready();
  assert.equal(loads, 7);
  assert.equal(textLoads, 2);
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.vol")), "6");
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  console.log("PASS server JSON priority, TXT fallback, missing, invalid, oversized, canceled, refreshed and restored");
  await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", {
    name:shared.name, mimeType:shared.mimeType, buffer:Buffer.from(shared.text)
  })]);
  await ready();
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.vol")), "8");
  await p.click("#menuBtn");
  await p.click("#backupRestoreBtn");
  console.log("PASS Chrome shares TXT, restores settings and downloads JSON");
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
  await p.click("#backupRestoreBtn");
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
