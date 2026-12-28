import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await chromium.launch({executablePath:process.env.CHROME});
try {
 const p=await b.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(4500);
 await p.goto(process.env.URL ?? "http://localhost:8099/");
 await p.waitForFunction(async()=>{window.app=await import(document.querySelector('script[src*="app.js"]').src);return app.rec.connected && app.rec.history.length});
 await p.click("#menuBtn");
 assert.doesNotMatch(await p.innerText("#about"),/call store|recording archive/i);
 await p.click('[data-close="menuPanel"]');
 await p.click('.keys [data-act="search"]');
 await p.waitForSelector("#results tr[data-i]");
 assert.doesNotMatch(await p.innerText("#searchStatus"),/archive/i);
 await p.evaluate(()=>app.rec.capabilities=[]);
 await p.click("#searchRefresh");
 await p.waitForFunction(()=>document.querySelector("#searchStatus").textContent.includes("Recording archive unavailable"));
 await p.evaluate(()=>app.rec.capabilities=["calls"]);
 await p.click("#searchRefresh");
 await p.waitForFunction(()=>/^\d+ results/.test(document.querySelector("#searchStatus").textContent) && !document.querySelector("#searchStatus").textContent.includes("unavailable"));
 console.log("PASS archive available, unavailable, restored and settings");
}finally{await b.close()}
