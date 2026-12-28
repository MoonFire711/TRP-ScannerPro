import {chromium} from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({executablePath:process.env.CHROME});
try {
  const p = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(5500);
  await p.addInitScript(()=>localStorage.setItem("ts.startLive","true"));
  let connect, requests=0;
  await p.routeWebSocket(/.*/, socket=>{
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
  await p.tap("#recorderStatusBtn");
  await p.waitForSelector("#recWarnings p");
  const text=await p.innerText("#sheetBody");
  assert.match(text,/Source 4 · Dropping samples/);
  assert.match(text,/Lost calls \(30 min\)\s*2/);
  assert.match(text,/Running/);
  assert.match(text,/0.7.2-mock/);
  await p.tap("#sheet [data-refresh]");
  await p.waitForFunction(()=>document.querySelector("#recWarnings").textContent==="Warnings unavailable");
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.tap('[data-act="live"]');
  assert(!await p.evaluate(()=>app.scanner.liveFeed));
  await p.evaluate(()=>{app.rec._emit("connection",false);app.rec._emit("connection",true);});
  assert(!await p.evaluate(()=>app.scanner.liveFeed));
  assert.deepEqual(errors,[]);
  console.log("PASS delayed connection, status, warnings, back and reconnect");
} finally {await browser.close()}
