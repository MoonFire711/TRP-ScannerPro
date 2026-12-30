import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mode of ["heap","none","page","denied","rounded","higher","precise"]) {
    const p = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.addInitScript(mode=>{
      // Simulate a tab that never reported its exit.
      if(mode==="precise") addEventListener("pagehide", e=>e.stopImmediatePropagation(), true);
      if(mode==="denied") Object.defineProperty(document,"wasDiscarded",{value:true});
      const set = window.setInterval, now = Date.now;
      let delta=0;
      Date.now=()=>now()+delta;
      window.setInterval=(fn,ms,...args)=>{
        if (ms===30000 && fn.name==="sample") window.tick=async()=>{delta+=ms;await fn();};
        return set(fn,ms,...args);
      };
      Object.defineProperty(window,"crossOriginIsolated",{value:mode==="page" || mode==="denied"});
      performance.measureUserAgentSpecificMemory=async()=>{
        if(mode==="denied") throw Error();
        return {bytes:24*1048576};
      };
      Object.defineProperty(performance,"memory",{get:()=>{
        if (mode==="none") return undefined;
        if (["rounded","higher","precise"].includes(mode)) return {
          usedJSHeapSize:mode==="higher"?10600000:10000000,
          totalJSHeapSize:mode==="precise"?16777216:11200000, jsHeapSizeLimit:3760000000
        };
        return {usedJSHeapSize:(delta===30000?18:12)*1048576};
      }});
      localStorage.setItem("ts.blotterUrl",JSON.stringify("https://private.example/"));
    },mode);
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    const open=async()=>{
      await p.tap("#menuBtn");
      await p.tap("#performanceBtn");
      await p.waitForSelector("#perfView");
    };
    await open();
    await p.evaluate(async()=>{await tick();await tick();});
    const rounded=["rounded","higher"].includes(mode);
    const audio=rounded || mode==="none";
    const expected=mode==="page"?"24.0 MiB":audio?"0.0 MiB":mode==="precise"?"9.5 MiB":"12.0 MiB";
    assert.equal(await p.textContent("#perfMemoryLabel"),audio?"Audio buffers":"Memory");
    assert.equal(await p.textContent("#perfPeakLabel"),audio?"Peak audio":"Peak");
    assert.equal(await p.textContent("#perfMemory"),expected);
    assert.equal(await p.textContent("#perfPeak"),expected==="12.0 MiB"?"18.0 MiB":expected);
    assert.equal(await p.inputValue("#perfMetric"),audio?"audioTotal":"memory");
    assert.equal(await p.locator("#perfGraph circle").count(),3);
    assert(await p.locator("#perfView").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/"+mode+".png"});
    if(rounded) {
      const range=mode==="rounded"?"≤ 9.5 MiB":"9.5–10.1 MiB";
      assert((await p.innerText("#perfSource")).includes(range));
      await p.selectOption("#perfMetric","memory");
      await p.evaluate(()=>tick());
      assert.equal(await p.inputValue("#perfMetric"),"memory");
      assert((await p.innerText("#perfRange")).includes(range));
      assert.match(await p.innerText("#perfNote"),/20 minutes/);
    }
    await p.tap("#perfElements summary");
    assert(await p.isVisible("#perfParts"));
    const parts = () => p.evaluate(() => {
      const value = node => Number(node.textContent.replace(/[^0-9]/g,""));
      const cells = [...document.querySelectorAll("#perfParts dd")];
      return [value(document.getElementById("perf-elements")), ...cells.map(value)];
    });
    const before = await parts();
    assert.equal(before.length,8);
    assert.equal(before[0],before.slice(1).reduce((a,b)=>a+b,0));
    if(mode==="heap") {
      await p.evaluate(async()=>{
        const roots=["#lcd","nav.keys","#history","#results","#selectPanel","#menuPanel","body"];
        roots.forEach((selector,i)=>{
          const parent=document.querySelector(selector);
          const node=document.createElement(parent.tagName==="TBODY"?"tr":"span");
          node.hidden=true;
          node.className="diagnostic-probe";
          for(let j=0;j<i;j++) node.append(document.createElement("span"));
          parent.append(node);
        });
        await tick();
      });
      assert.deepEqual((await parts()).map((v,i)=>v-before[i]),[28,1,2,3,4,5,6,7]);
      await p.evaluate(async()=>{document.querySelectorAll(".diagnostic-probe").forEach(n=>n.remove());await tick();});
      assert.deepEqual(await parts(),before);
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/sections.png"});
    }
    await p.selectOption("#perfMetric","played");
    await p.goBack();
    await p.waitForSelector("#perfView",{state:"detached"});
    assert(await p.isVisible("#menuPanel"));
    await p.evaluate(async()=>{
      const {scanner,rec}=await import(document.querySelector('script[src*="app.js"]').src);
      scanner.current={entry:rec.history[0]};
      scanner.player.dispatchEvent(new Event("playing"));
      scanner.player.dispatchEvent(new Event("playing"));
      scanner.current=null;
      for(let i=0;i<125;i++) await tick();
    });
    const label = await p.evaluate(legacy => {
      const data = JSON.parse(localStorage.getItem("ts.performance"));
      if (legacy) {
        delete data.started;
        delete data.lastEvent;
        delete data.lastPlayback;
        for (const row of data.samples) { delete row.peakAudio; delete row.breakdown; }
        localStorage.setItem("ts.performance", JSON.stringify(data));
        return "Last saved session";
      }
      return "Last saved session · " + new Date(data.started).toLocaleString(undefined, {dateStyle:"short", timeStyle:"short"});
    },mode==="none");
    await p.reload();
    await open();
    await p.selectOption("#perfSession","previous");
    assert.equal(await p.textContent("#perfSession option:checked"),label);
    assert.equal(await p.textContent("#perf-played"),"1");
    assert.equal(await p.inputValue("#perfMetric"),audio?"audioTotal":"memory");
    assert.equal(await p.textContent("#perfMemory"),expected);
    const [file]=await Promise.all([p.waitForEvent("download"),p.tap("#perfExport")]);
    const raw=fs.readFileSync(await file.path(),"utf8");
    assert(!/private|metro|path|\.wav|blotter/i.test(raw));
    const data=JSON.parse(raw);
    assert(!/started|timestamp/.test(raw));
    if(rounded) {
      assert.equal(data.previousSession.source,"rounded");
      assert.equal(data.previousSession.samples.at(-1).memory,mode==="higher"?10600000:10000000);
    }
    assert(data.previousSession.samples.length<=121);
    assert(data.previousSession.samples.length>=119);
    assert.equal(data.currentSession.current.played,0);
    assert.equal(data.currentSession.browser,"Chrome");
    assert(!JSON.stringify(data).includes("Mozilla/"));
    assert.equal(data.currentSession.launch,mode==="denied" ? "Browser discard" : "Reload");
    assert(data.previousSession.samples.at(-1).elements>0);
    const sessionText = await p.textContent("#perfLaunch");
    if (mode==="precise") {
      assert.match(sessionText,/possible interruption/);
      assert(["visible","hidden"].includes(data.previousSession.lastEvent));
    } else if(mode==="none") {
      assert.equal(data.previousSession.lastEvent,null);
      assert.doesNotMatch(sessionText,/possible interruption/);
    } else {
      assert.equal(data.previousSession.lastEvent,"pagehide");
      assert.match(sessionText,/Page exit recorded/);
    }
    await p.tap("#perfElements summary");
    assert.equal(await p.isVisible("#perfParts"),mode!=="none");
    for(const row of [data.currentSession.current,...data.previousSession.samples]) {
      if(row.breakdown) assert.equal(Object.values(row.breakdown).reduce((a,b)=>a+b,0),row.elements);
    }
    if(mode!=="none") assert(data.previousSession.samples.at(-1).breakdown.talkgroups>0);
    if (mode==="none") assert.equal(await p.innerText("#perf-peakAudio"),"—");
    if (mode==="heap") {
      for (let i=0;i<6;i++) {
        await p.evaluate(()=>tick());
        await p.reload();
      }
      await open();
      assert.equal(await p.locator("#perfSession option").count(),6);
      await p.selectOption("#perfSession","older4");
      assert.equal(await p.textContent("#perf-played"),"0");
      const [exported]=await Promise.all([p.waitForEvent("download"),p.tap("#perfExport")]);
      const history=JSON.parse(fs.readFileSync(await exported.path(),"utf8"));
      assert.equal(history.olderSessions.length,4);
      assert(!/started|timestamp/.test(JSON.stringify(history)));
    }
    assert.deepEqual(errors,[]);
    await p.close();
    console.log("PASS",mode);
  }
} finally { await browser.close(); }
