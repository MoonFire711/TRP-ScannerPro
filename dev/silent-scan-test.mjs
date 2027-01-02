// Run with the local mock recorder. No live recorder or archive needed.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:700},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [], gets = [];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  await p.route("**/calls/**",async route=>{
    const path = new URL(route.request().url()).pathname;
    if (route.request().method()==="HEAD") return route.fulfill({headers:{"content-length":path.includes("/quiet")?"1690":"50000"}});
    gets.push(path);
    if (path.includes("/missing")) return route.fulfill({status:404});
    if (!/\/(quiet|large)/.test(path)) return route.continue();
    if (process.env.SILENT_FILE && path.includes("/quiet")) return route.fulfill({path:process.env.SILENT_FILE,contentType:"audio/mp4"});
    const wav = await (await route.fetch()).body();
    assert.equal(wav.toString("ascii",36,40),"data");
    wav.fill(0,44);
    return route.fulfill({body:wav,contentType:"audio/wav"});
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    const make=(id,offset=1000,encrypted=0)=>({path:"metro/"+id,record:{
      ...app.rec.history[0].record,short_name:"metro",talkgroup:1001,encrypted,decrypted:0,
      call_length_ms:encrypted?0:3060,call_length:encrypted?0:3,start_time_ms:Date.now()-offset}});
    window.qs=[];
    app.rec.queryCalls=async q=>{
      qs.push(q);
      return q.cursor ? {entries:[make("quiet"),make("large",2000),make("missing")]} :
        {entries:[make("old",90000000),make("locked",1000,1),make("quiet"),make("normal")],next:"more"};
    };
  });
  await p.tap("#menuBtn");
  await p.tap("#silentSearchBtn");
  await p.tap("#scanDay");
  assert.match(await p.innerText(".scan-warning"),/large.*Wi-Fi/);
  await p.tap("#sheet [data-cancel]");
  assert.equal(await p.evaluate(()=>qs.length),0);
  assert.equal(gets.length,0);
  const scan=async mode=>{
    await p.tap("#scanDay");
    await p.tap('[data-scan="'+mode+'"]');
  };
  const wait=async text=>p.waitForFunction(t=>document.querySelector("#scanSummary").textContent.includes(t),text);
  await scan("quick");
  await wait("Quick scan complete");
  assert.equal(gets.length,1);
  assert.match(gets[0],/quiet/);
  assert.equal(await p.locator("#results tr").first().getAttribute("data-path"),"metro/quiet");
  assert.deepEqual(await p.evaluate(()=>qs.map(q=>q.to-q.from)),[86400000,86400000]);
  await scan("full");
  await wait("Full scan complete");
  assert.match(await p.innerText("#scanSummary"),/3 decoded.*2 silent.*1 unavailable/);
  assert.equal(await p.locator("#results tr").count(),2);
  assert.equal(gets.some(path=>/old|locked/.test(path)),false);
  assert.equal(await p.evaluate(()=>app.scanner.played.length),0);
  await p.tap("#recentSilent");
  await wait("Last 100");
  assert.equal(await p.innerText("#recentSilent"),"LAST SCAN");
  const downloads = gets.length;
  await p.tap("#recentSilent");
  await wait("Full scan complete");
  assert.equal(gets.length, downloads);
  assert.equal(await p.locator("#results tr").count(),2);
  await p.evaluate(()=>{
    const fetchAudio=window.fetch;
    window.pending=window.aborts=0;
    window.fetch=(url,opts)=>{
      if (!String(url).includes("/calls/")) return fetchAudio(url,opts);
      window.pending++;
      return new Promise((_,reject)=>opts.signal.addEventListener("abort",()=>{
        window.aborts++;
        reject(opts.signal.reason);
      }));
    };
  });
  await scan("full");
  await p.waitForFunction(()=>window.pending===2);
  await p.tap("#sheet [data-cancel]");
  await wait("cancelled");
  assert.deepEqual(await p.evaluate(()=>[window.pending,window.aborts]),[2,2]);
  await p.evaluate(()=>app.rec.queryCalls=()=>new Promise(()=>{}));
  await scan("quick");
  await p.goBack();
  await wait("Quick scan cancelled");
  assert.deepEqual(errors,[]);
  console.log("PASS archive silence scan");
} finally { await browser.close(); }
