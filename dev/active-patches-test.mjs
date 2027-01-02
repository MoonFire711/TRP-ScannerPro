// Run against the mock recorder with EVERY=9999999.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [], subscriptions = [];
  p.on("pageerror", e => errors.push(e.message));
  let send;
  await p.routeWebSocket(/.*/, socket => {
    send = msg => socket.send(JSON.stringify(msg));
    const server = socket.connectToServer();
    socket.onMessage(raw => {
      const msg = JSON.parse(raw);
      if (msg.type === "subscribe") subscriptions.push(msg.topics);
      server.send(raw);
    });
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  const open = () => p.tap('.keys [data-act="select"]');
  const close = () => p.tap('[data-close="selectPanel"]');
  const row = p.locator('.patched-head + .tg-grid [data-tg="metro:65001"]');
  for (let n=0; n<60 && subscriptions.at(-1)?.join() !== "product"; n++) await p.waitForTimeout(25);
  assert.deepEqual(subscriptions.at(-1),["product"]);
  await open();
  for (let n=0; n<60 && !subscriptions.at(-1)?.includes("decode:metro"); n++) await p.waitForTimeout(25);
  assert(subscriptions.at(-1).includes("decode:metro"));
  assert(subscriptions.at(-1).includes("product"));
  const report = members => send({type:"decodeDetail",system:"metro",patches:members ?
    [{supergroup:{talkgroup:65001},members:members.map(talkgroup=>({talkgroup}))}] : []});
  report([1001,2001]);
  await row.waitFor();
  assert.match(await row.innerText(),/Metro PD Dispatch/);
  const count = () => p.locator('.sys-block:has([data-sys-on="metro"]) h3 small').innerText().then(text=>parseInt(text));
  const before = await count();
  await p.uncheck("#playPatched");
  assert.equal(await count(), before-1);
  assert(await row.isDisabled());
  assert(await row.locator(".dot.off").isVisible());
  await p.check("#playPatched");
  assert.equal(await count(), before);
  assert(await row.isEnabled());
  assert(await row.locator(".dot.on").isVisible());
  await row.tap();
  assert(await p.evaluate(()=>!app.scanner.isEnabled("metro:65001") && !app.scanner.disabled.has("metro:65001")));
  await p.uncheck("#playPatched");
  await p.tap('[data-sys-on="metro"]');
  await p.check("#playPatched");
  assert(await row.locator(".dot.off").isVisible());
  report([2001,1001]);
  await row.locator(".dot.off").waitFor();
  report([1002,2001]);
  await row.locator(".dot.on").waitFor();
  assert.match(await row.innerText(),/Metro PD Tac 1/);
  await p.evaluate(()=>{
    let now = Date.now();
    Date.now = () => now;
    window.advance = ms => now += ms;
    window.absent = n => {
      for (let i=0;i<n;i++) {
        advance(1000);
        app.rec._emit("decodeDetail",{system:"metro",patches:[]});
      }
    };
  });
  await p.evaluate(()=>absent(28));
  assert(await row.isVisible());
  await close();
  await p.waitForTimeout(200);
  for (let n=0; n<60 && subscriptions.at(-1)?.join() !== "product"; n++) await p.waitForTimeout(25);
  assert.deepEqual(subscriptions.at(-1),["product"]);
  await p.evaluate(()=>advance(45000));
  await open();
  await row.waitFor();
  await p.evaluate(()=>{
    absent(20);
    app.rec.connected = false;
    app.rec._emit("connection",false);
    advance(1900000);
    absent(35);
  });
  assert(await row.isVisible());
  await p.evaluate(()=>{
    app.rec.connected = true;
    app.rec._emit("connection",true);
    absent(30);
  });
  assert(await row.isVisible());
  await p.evaluate(()=>absent(1));
  await row.waitFor({state:"detached"});
  await p.evaluate(()=>{
    window.call = {path:"metro/archived", record:{short_name:"metro", talkgroup:65001,
      start_time_ms:Date.now()-20000, patched_talkgroups:[65001,1001]}};
    app.learnPatches([call],true);
    app.drawTalkgroups();
  });
  assert(!await row.count());
  assert(await p.evaluate(()=>app.allTalkgroups(true,["metro"],true).get("metro").some(t=>t.talkgroup===65001)));
  await p.evaluate(()=>{advance(6000); app.learnPatches([call]);});
  await row.waitFor();
  await p.evaluate(()=>advance(1800000));
  await row.waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log("PASS patch subscription, reassignment, reconnect, absence grace period, archive separation and fallback expiry");
} finally {await browser.close()}
