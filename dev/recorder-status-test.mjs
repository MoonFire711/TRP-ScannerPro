import {chromium} from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({executablePath:process.env.CHROME});
try {
  const p = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(5500);
  await p.addInitScript(()=>localStorage.setItem("ts.startLive","true"));
  let connect, send, requests=0, archives=0;
  await p.route("**/api/v1/storage",r=>{archives++;return r.fulfill({json:{calls:123}})});
  await p.routeWebSocket(/.*/, socket=>{
    send=m=>socket.send(JSON.stringify(m));
    connect=()=>{
      const server=socket.connectToServer();
      server.onMessage(raw=>{
        const msg=JSON.parse(raw);
        if(msg.type==="history") msg.dropped=[{startTime:Date.now()/1000-15},{startTime:1}];
        socket.send(JSON.stringify(msg));
        if(msg.type==="hello") socket.send(JSON.stringify({type:"callDropped",startTime:Date.now()/1000}));
      });
    };
  });
  await p.route("**/api/v1/problems",r=>++requests===1 ?
    r.fulfill({json:{problems:[{about:{of:"source",id:4},level:"warning",what:{kind:"dropping"}}]}}) :
    r.fulfill({status:404}));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return !!app.scanner;
  });
  await p.waitForTimeout(350);
  assert(!await p.evaluate(()=>app.scanner.liveFeed));
  await p.tap("#linkLed");
  assert.match(await p.innerText("#sheetBody"),/Disconnected/);
  await p.tap("#sheet [data-done]");
  await p.waitForFunction(()=>!history.state?.sheet);
  connect();
  await p.waitForFunction(()=>app.rec.connected && app.scanner.liveFeed);
  assert.equal(requests,0);
  const listeners=()=>p.evaluate(()=>app.rec._handlers.get("status")?.size??0);
  const baseline=await listeners();
  await p.tap("#recorderStatusBtn");
  await p.waitForSelector("#recWarnings p");
  const text=await p.innerText("#sheetBody");
  assert.match(text,/Source 4 · Dropping samples/);
  assert.match(text,/Lost calls \(30 min\)\s*2/);
  assert.match(text,/Running/);
  assert.match(text,/0.7.2-mock/);
  await p.waitForSelector("#archiveInfo .dt-row");
  for(const n of [0,1]){
    const counts={activeCalls:n+2,recording:n,callsConcluded:55+n};
    send({type:"status",status:{nowS:90060.5+n,...counts,activeCalls:18,recording:9,systems:[{shortName:"metro",...counts,
      sites:[{name:"North",good:95+n,bad:5-n}]}]},sources:[{index:0,id:1,label:"West",dropped:12+n}],calls:[]});
    await p.waitForFunction(n=>runStats.textContent.includes("25:01:0"+n),n);
    const rows=await p.locator("#runStats .dt-row").allTextContents();
    assert.deepEqual(rows.filter(row=>/^(Active calls|Recording now)/.test(row)),
      ["Active calls"+(n+2),"Recording now"+n]);
    for(const row of ["Calls saved this run"+(55+n),
      "Decode rate"+(95+n)+".0%","Lost samples"+(12+n)])assert(rows.includes(row),row);
  }
  assert.deepEqual([requests,archives],[1,1]);
  await p.tap("#sheet [data-refresh]");
  await p.waitForFunction(()=>document.querySelector("#recWarnings").textContent==="Warnings unavailable");
  await p.waitForSelector("#archiveInfo .dt-row");
  assert.deepEqual([requests,archives],[2,2]);
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  assert.equal(await listeners(),baseline);
  await p.tap('[data-act="live"]');
  assert(!await p.evaluate(()=>app.scanner.liveFeed));
  await p.evaluate(()=>{app.rec._emit("connection",false);app.rec._emit("connection",true);});
  assert(!await p.evaluate(()=>app.scanner.liveFeed));
  assert.deepEqual(errors,[]);
  console.log("PASS delayed connection, status, warnings, back and reconnect");
} finally {await browser.close()}
