// Use the mock recorder with EVERY high. Never touch the user's stored calls.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(7000);
  const errors=[], requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  let deleted = false;
  await p.route("**/calls/**", async route => {
    const req = route.request();
    const file = new URL(req.url()).pathname.split("/").pop();
    requests.push(req.method()+" "+file);
    const name = file.split(".")[0];
    if (file==="old.wav") await p.evaluate(()=>{
      const mark = app.bookmarks.get("metro/renewed");
      app.toggleBookmark(mark);
      app.toggleBookmark(mark);
      app.toggleBookmark({path:"metro/new",record:mark.record});
    });
    if (name==="offline") return route.abort();
    const status = name==="auth" ? 403 : name==="busy" ? 503 :
      (name==="wav" && file.endsWith(".wav")) || (name==="play" && !deleted) ? 200 : 404;
    await route.fulfill({status,body:""});
  });
  const load = async () => {
    await p.waitForFunction(async()=>{
      window.app=await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.connected && app.rec.history.length;
    });
  };
  await p.goto(process.env.URL??"http://localhost:8099/");
  await load();
  await p.evaluate(()=>{
    const e=app.rec.history[0];
    const rows=["gone","expired","wav","auth","busy","offline","play"].map((name,i)=>({
      path:"metro/"+name,record:{...e.record,start_time_ms:Date.now()-10000+i*1000}
    }));
    localStorage.setItem("ts.bookmarks",JSON.stringify(rows));
  });
  await p.reload();
  await load();
  await p.waitForFunction(()=>localStorage.getItem("ts.bookmarksChecked")!==null);
  const paths=()=>p.evaluate(()=>[...app.bookmarks.keys()]);
  assert.deepEqual(await paths(),["metro/wav","metro/auth","metro/busy","metro/offline","metro/play"]);
  assert.match(await p.textContent("#toast"),/2 expired bookmarks removed/);
  assert(requests.every(x=>x.startsWith("HEAD ")));
  assert.equal(requests.length,10);
  await p.reload();
  await load();
  await p.tap('[data-act="search"]');
  await p.tap("#filterToggle");
  await p.check('[name="bookmarks"]');
  await p.waitForFunction(()=>document.querySelectorAll("#results tr").length===5);
  assert.equal(requests.length,10);
  console.log("PASS daily cleanup, reload, fallback and temporary errors");
  deleted=true;
  await p.tap("#filterToggle");
  await p.tap('#results tr[data-path="metro/play"] .play-btn');
  await p.waitForFunction(()=>!app.bookmarks.has("metro/play"));
  assert.deepEqual(requests.slice(-2),["GET play.m4a","GET play.wav"]);
  assert.equal(await p.locator("#results tr").count(),4);
  assert.match(await p.textContent("#toast"),/1 expired bookmark removed/);
  assert.equal(await p.textContent("#markLabel"),"MARK");
  await p.evaluate(()=>app.scanner.stopSearchPlayback());
  console.log("PASS playback removes a missing bookmark without extra requests");
  await p.goBack();
  await p.waitForSelector("#searchPanel",{state:"hidden"});
  await p.evaluate(()=>{
    localStorage.setItem("ts.bookmarksChecked",String(Date.now()-86400001));
    app.toggleBookmark({path:"metro/renewed",record:app.rec.history[0].record});
    app.toggleBookmark({path:"metro/old",record:app.rec.history[0].record});
  });
  await p.tap('[data-act="search"]');
  await p.waitForFunction(()=>!app.bookmarks.has("metro/old"));
  assert.deepEqual(await paths(),["metro/wav","metro/auth","metro/busy","metro/offline","metro/renewed","metro/new"]);
  assert.equal(requests.filter(x=>x==="HEAD old.m4a").length,1);
  assert.deepEqual(errors,[]);
  console.log("PASS overdue check preserves new and re-added bookmarks");
} finally { await browser.close(); }
