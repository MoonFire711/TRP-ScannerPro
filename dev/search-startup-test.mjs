// Run against the mock recorder with EVERY=9999999.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME} : {});
try {
  for (const mode of ["archive", "closed", "recent", "interrupted"]) {
    const p = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
    p.setDefaultTimeout(7000);
    const errors = [], queries = [];
    p.on("pageerror", e => errors.push(e.message));
    let greet, interrupted = false;
    await p.routeWebSocket(/.*/, socket => {
      const server = socket.connectToServer();
      socket.onMessage(raw => {
        const m = JSON.parse(raw);
        if (m.type === "callsQuery" && m.limit === 500) {
          queries.push(m);
          if (mode === "interrupted" && !interrupted) {
            interrupted = true;
            socket.close();
            return;
          }
        }
        server.send(raw);
      });
      server.onMessage(raw => {
        const msg = JSON.parse(raw);
        if (msg.type !== "hello" || interrupted) return socket.send(raw);
        if (mode === "recent") msg.capabilities = [];
        greet = () => socket.send(JSON.stringify(msg));
      });
    });
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async()=>{
      window.app = await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.history.length && !app.rec.connected;
    });
    await p.tap('.keys [data-act="search"]');
    await p.waitForFunction(()=>document.querySelector("#searchStatus").textContent.includes("Waiting for recorder"));
    if (mode === "archive") {
      await p.tap("#filterToggle");
      await p.fill('[name="minLen"]',"3");
      await p.waitForTimeout(700);
    }
    if (mode === "closed") {
      await p.tap('[data-close="searchPanel"]');
      await p.waitForSelector("#searchPanel",{state:"hidden"});
    }
    assert.equal(queries.length,0);
    greet();
    if (mode !== "closed") await p.waitForSelector("#results tr[data-i]");
    await p.waitForFunction(()=>app.rec.connected);
    await p.waitForTimeout(300);
    if (mode === "recent") assert.match(await p.textContent("#searchStatus"),/recent calls only/);
    if (mode === "archive") assert.equal(await p.inputValue('[name="minLen"]'),"3");
    assert.equal(queries.length,mode === "archive" ? 1 : mode === "interrupted" ? 2 : 0);
    assert.deepEqual(errors,[]);
    console.log("PASS",mode);
    await p.close();
  }
} finally {await browser.close();}
