// Chrome may accept canShare() and then reject ZIP or audio/mp4 in the
// native share service. Simulate that check without opening an OS share sheet.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const b = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  let downloads = 0, requests = 0;
  p.on("download", () => downloads++);
  await p.route("**/calls/**", route => {
    ++requests;
    const wav = requests === 3;
    return route.fulfill({contentType:wav ? "audio/wav" : "audio/mp4",
      body:wav ? "RIFF....WAVEfixture" : "....ftypM4A fixture"});
  });
  await p.addInitScript(() => {
    window.shares = [];
    window.activeTap = true;
    Object.defineProperty(navigator,"userActivation",{get:()=>({isActive:window.activeTap})});
    Object.defineProperty(navigator,"canShare",{value:()=>true});
    Object.defineProperty(navigator,"share",{value:async payload => {
      if (payload.files.some(f=>!["audio/x-m4a","audio/wav"].includes(f.type)))
        throw new DOMException("Denied","NotAllowedError");
      window.shares.push(payload);
      if (window.shares.length === 1) throw new DOMException("Canceled","AbortError");
    }});
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.tap('[data-act="search"]');
  await p.tap("#filterToggle");
  await p.check('[name="download"]');
  const pick = p.locator(".download-pick");
  const share = p.locator("#shareCalls");
  const save = p.locator("#downloadCalls");
  assert(await share.isHidden());
  await pick.first().tap();
  await share.tap();
  await p.waitForFunction(() => window.shares.length === 1 && !document.querySelector("#shareCalls").disabled);
  assert.equal(await save.textContent(),"DOWNLOAD (1)");
  await share.tap();
  await share.waitFor({state:"hidden"});
  assert.equal(requests,1);
  await pick.first().tap();
  await pick.nth(1).tap();
  await p.evaluate(() => window.activeTap = false);
  await share.tap();
  await p.waitForFunction(() => document.querySelector("#toast").textContent.includes("Ready."));
  assert.equal(await save.textContent(),"DOWNLOAD (2)");
  assert.equal(requests,3);
  await p.evaluate(() => window.activeTap = true);
  await share.tap();
  await share.waitFor({state:"hidden"});
  assert.equal(requests,3);
  assert.equal(await p.locator('.download-pick[aria-pressed="true"]').count(),0);
  assert(await p.isChecked('[name="download"]'));
  const shares = await p.evaluate(async () => Promise.all(window.shares.map(async payload => ({
    keys:Object.keys(payload), files:await Promise.all(payload.files.map(async f=>[f.type, f.name.split(".").pop(), await f.text()]))
  }))));
  const m4a = ["audio/x-m4a","m4a","....ftypM4A fixture"];
  const wav = ["audio/wav","wav","RIFF....WAVEfixture"];
  assert.deepEqual(shares,[[m4a],[m4a],[m4a,wav]].map(files=>({keys:["files"],files})));
  for(let i=0;i<11;i++) await pick.nth(i).tap();
  await share.tap();
  assert.match(await p.textContent("#toast"),/up to 10/);
  assert.equal(requests,3);
  assert.equal(downloads,0);
  const names = await p.evaluate(async () => {
    const url = document.querySelector('script[src*="app.js"]').src;
    const {recordingInfo} = await import(url);
    const {shareFiles} = await import(url.replace("app.js","downloads.js"));
    const files = ["one/Call 12", "two/Call 12-2", "three/Call 12", "four/call 12", "five/Call 12"].map((path,i) => {
      const info = recordingInfo({path, record:{short_name:i===4?"South":"North",start_time:1}});
      return new File(["data"], info.name + ".m4a", {type:"audio/mp4"});
    });
    await shareFiles(files, () => {});
    return window.shares.at(-1).files.map(f=>f.name);
  });
  assert.deepEqual(names, ["North-Call 12.m4a","North-Call 12-2.m4a","North-Call 12-3.m4a","North-call 12-4.m4a","South-Call 12.m4a"]);
  console.log("PASS Chromium file types, multi-file sharing, expired tap, cancel, retry, limit and no downloads");
} finally { await b.close(); }
