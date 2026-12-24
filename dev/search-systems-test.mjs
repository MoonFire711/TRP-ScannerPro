// Run against the mock recorder. Replace its systems while Search stays open.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e=>errors.push(e.message));
  const stored = {
    "ts.heard": {"retired:77":{system:"retired",talkgroup:77,alphaTag:"Old",tag:"Old tag",group:"Old group"}},
    "ts.tgNames": {"metro:1001":"My Dispatch"},
    "ts.savedSearches": [{name:"Old dispatch",fields:[["talkgroup","metro:1001"]]}]
  };
  await p.addInitScript(data=>{
    for (const [k,v] of Object.entries(data)) localStorage.setItem(k,JSON.stringify(v));
  },stored);
  let client, initial;
  await p.routeWebSocket(/.*/, socket=>{
    client = socket;
    const server = socket.connectToServer();
    server.onMessage(raw=>{
      if (typeof raw === "string") {
        const msg = JSON.parse(raw);
        if (msg.type === "config") initial = msg.config;
      }
      socket.send(raw);
    });
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>app.rec.status = {...app.rec.status,systemNames:["outdated"]});
  await p.tap('[data-act="search"]');
  await p.tap("#filterToggle");
  const checkSystems = async expected => {
    await p.waitForFunction(names=>JSON.stringify([...document.querySelectorAll('#locationPick [name=system]')].map(c=>c.value))===JSON.stringify(names),expected);
  };
  let version=1;
  const configure = async (config,expected)=>{
    client.send(JSON.stringify({type:"config",version:++version,config}));
    await checkSystems(expected);
  };
  await checkSystems(["county","metro","offsys"]);
  await p.tap("#locationPick summary");
  await p.tap('#locationPick [value="metro"]');
  await p.tap("#searchPanel h2");
  await p.tap("#tgPick summary");
  await p.tap('#tgPick [data-key="metro:1001"]');
  await p.tap("#searchPanel h2");
  const replacement = {shortName:"new",name:"Replacement",sites:[{name:"New site"}]};
  await configure({systems:[replacement]},["new"]);
  assert.equal(await p.textContent("#locationPick summary"),"Replacement");
  assert.deepEqual(await p.locator("#locationPick [data-site]").evaluateAll(ns=>ns.map(n=>n.dataset.site)),["New site"]);
  assert.equal(await p.locator("#tgPick .tg-options input, #tagPick .tg-options input").count(),0);
  assert(await p.isHidden("#filterCount"));
  assert.deepEqual(await p.evaluate(()=>[...new FormData(document.querySelector("#searchForm"))].filter(([k])=>["system","site","talkgroup","exclude"].includes(k))),[["system","new"]]);
  await p.tap("#savedBtn");
  await p.tap("[data-load]");
  await p.waitForFunction(()=>document.querySelector("#toast").textContent.includes("unavailable"));
  await p.goBack();
  await p.waitForSelector("#sheet",{state:"hidden"});
  await configure({systems:[],conventional:[replacement]},["new"]);
  await configure({systems:[],conventional:[]},[]);
  await configure({conventional:[{shortName:"analog"}]},["analog"]);
  await configure({},["county","metro","outdated","retired"]);
  await configure(initial,["county","metro","offsys"]);
  assert.match(await p.textContent("#tgPick .tg-options"),/My Dispatch/);
  for (const [key,value] of Object.entries(stored)) {
    const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    for (const k of Object.keys(value)) assert.deepEqual(saved[k],value[k]);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS configured systems, live replacement, stale filters, empty config, conventional, fallback and preserved preferences");
} finally { await browser.close(); }
