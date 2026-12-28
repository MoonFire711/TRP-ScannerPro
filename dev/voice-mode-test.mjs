// Run with the local mock. Mix current, older and unidentified calls on one system.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const mobile of [true,false]) {
    const p=await browser.newPage({viewport:mobile?{width:320,height:700}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript(()=>{
      for(const k of ["history","still","desk.history","desk.still","strip"])
        localStorage.setItem("ts.cols."+k,JSON.stringify(["name","tg","voice","type"]));
    });
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await p.waitForFunction(async()=>{
      window.app=await import(document.querySelector('script[src*="app.js"]').src);
      return app.rec.connected && app.rec.history.length;
    });
    await p.evaluate(()=>{
      const {rec,scanner}=app;
      const make=(id,mode,flag,slot,type="p25")=>({path:"metro/"+id,record:{
        ...rec.history[0].record,short_name:"metro",talkgroup:1001,site:id===2?"East":"West",
        system_type:type,voice_mode:mode,phase2_tdma:flag,tdma_slot:slot,encrypted:0
      }});
      window.calls=[make(1,"p25",0,0),make(2,"p25_phase2",1,0),make(3,null,1,1),make(4,null,null,0),make(5,"dmr",0,1,"dmr")];
      for (const [system,mode] of [["smartnet","fm"],["edacs","provoice"],["nxdn","nxdn48"],
        ["conventional","nxdn96"],["conventional","am"],["ltr","fm"],["tetra","tetra"],["conventional","dmr"]]) {
        const e=make(calls.length+1,mode,0,mode==="tetra"?3:0,system);
        if(system==="conventional") {
          delete e.record.site;
          Object.assign(e.record,{short_name:"local",talkgroup:1543251,srcList:[],src:0,site_id:null,clean_voice_pct:null});
        }
        calls.push(e);
      }
      rec.config.conventional=[{shortName:"local",name:"Local",channels:[{freqHz:154325000,mode:"am",name:"Test",talkgroup:1543251}]}];
      Object.assign(calls[0].record,{call_num:123,clock_off:true,end_reason:"terminator",system_id:4,site_id:2,
        vocoder:"fixed",copies:[
          {site_id:1,site:"East",source_id:8,fate:"duplicate",audio_ms:2990,clean_ms:2970,frames:149,bad_frames:1,lost_frames:8,error_count:12,snr:21.3,signal:-43.4},
          {site_id:2,site:"West",source_id:3,fate:"mostAudio",audio_ms:3000,clean_ms:3000,frames:150,bad_frames:0,lost_frames:0,error_count:2,signal:-55.8}
        ]});
      Object.assign(calls[1].record,{site_id:0,system_id:0,clock_off:false,copies:[{site:"East"}]});
      Object.assign(calls[12].record,{talkgroup_ota:44,color_code:0});
      rec.queryCalls=async()=>({entries:calls});
      scanner.player.play=()=>scanner.player.dispatchEvent(new Event("playing"));
      scanner.player.stop=()=>0;
      scanner.toggleLiveFeed();
    });
    const all=["P25-I","P25-II","P25-II","P25","DMR","SmartNet","EDACS","NXDN","CONV","CONV","LTR","TETRA","CONV"];
    const voices=["P25-I","P25-II","P25-II","","DMR","FM","ProVoice","NXDN48","NXDN96","AM","FM","TETRA","DMR"];
    for (const [i,label] of all.entries()) {
      await p.evaluate(i=>{app.scanner.skip();app.scanner.offer(calls[i]);app.draw();},i);
      assert.equal(await p.innerText("#systype"),label);
      const cell=p.locator("#history tr.now .c-type");
      assert.equal(await cell.innerText(),label);
      assert.ok(await cell.evaluate(n=>n.scrollWidth<=n.clientWidth));
      assert.equal(await p.innerText("#history tr.now .c-voice"),voices[i]);
      assert.ok(await p.locator("#history tr.now .c-tg, #history tr.now .c-voice").evaluateAll(cells=>cells.every(c=>c.scrollWidth<=c.clientWidth)));
      await cell.click({delay:750});
      await p.waitForSelector("[data-close-details]");
      const rows=await p.locator("#sheetBody .dt-row").evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.firstElementChild.textContent,n.lastElementChild.textContent])));
      assert.equal(rows["Voice mode"],["Phase I (FDMA)","Phase II (TDMA)","Phase II (TDMA)",undefined,"DMR","Analog FM","ProVoice","NXDN 4800","NXDN 9600","Analog AM","Analog FM","TETRA","DMR"][i]);
      assert.equal(rows["Voice codec"],["IMBE","AMBE+2","AMBE+2"][i]);
      assert.equal(rows.Vocoder,i===0?"Fixed-point (Legacy)":undefined);
      assert.equal(await p.locator(".dt-clock-warning").count(), i===0?1:0);
      assert.equal(await p.locator(".dt-copies").count(), i===0?1:0);
      if(i===0) {
        assert.equal(rows["Call number"],"123");
        assert.equal(rows["End reason"],"Terminator");
        assert.equal(rows["System ID"],"4");
        assert.equal(rows["Site ID"],"2");
        assert.equal(rows["Receiver ID"],"3");
        assert(await p.isHidden(".dt-copies table"));
        await p.click(".dt-copies summary");
        assert(await p.isVisible(".dt-copies table"));
        assert.equal(await p.textContent(".dt-copies th:has(small)"),"WestRecorded site");
        const metrics=await p.locator(".dt-copies tbody tr").evaluateAll(trs=>Object.fromEntries(
          trs.map(tr=>[tr.cells[0].textContent,[...tr.cells].slice(1).map(td=>td.textContent)])));
        assert.deepEqual(metrics.Selection,["Duplicate","Most clean audio"]);
        assert.deepEqual(metrics["Clean (s)"],["2.97","3.00"]);
        assert.deepEqual(metrics["Lost frames"],["8","0"]);
        assert.deepEqual(metrics["Bad frames"],["1","0"]);
        assert.deepEqual(metrics["SNR (dB)"],["21.3","—"]);
        assert(await p.locator("#sheet .sheet").evaluate(el=>el.scrollWidth<=el.clientWidth));
      } else if(i===1) {
        assert.equal(rows["Site ID"],undefined);
        assert.equal(rows["System ID"],undefined);
      }
      assert.equal(rows["TDMA slot"],({1:"0",2:"1",4:"1",11:"3",12:"0"})[i]);
      if (i===12) {
        assert.equal(rows["Over-the-air TGID"],"44");
        assert.equal(rows["Color code"],"0");
        assert.equal(rows["Radio slot"],"1");
        assert.equal(rows["Site"],undefined);
      }
      await p.click("[data-close-details]");
      await p.waitForFunction(()=>!history.state?.sheet);
    }
    await p.evaluate(()=>app.scanner.stopListening());
    await p.click('[data-act="search"]');
    await p.click("#filterToggle");
    const results=async labels=>{
      await p.waitForTimeout(350);
      assert.deepEqual(await p.locator("#results tr td:last-child").allTextContents(),labels);
      assert.deepEqual(await p.locator("#results tr").evaluateAll(rows=>rows.map(row=>row.dataset.strip.split("  ").at(-1))),labels);
      assert.ok(await p.locator("#results tr td:last-child").evaluateAll(cells=>cells.every(c=>c.scrollWidth<=c.clientWidth)));
    };

    await results(all);
    await p.click("#locationPick summary");
    const field='#locationPick [name="voiceMode"]';
    for(const mode of new Set(voices.slice(4))) {
      await p.selectOption(field,mode);
      await results(all.filter((_,i)=>voices[i]===mode));
      assert.deepEqual(await p.locator("#results tr td:nth-child(4)").allTextContents(),voices.filter(x=>x===mode));
      assert.ok(await p.locator("#results tr td:nth-child(3), #results tr td:nth-child(4)").evaluateAll(cells=>cells.every(c=>c.scrollWidth<=c.clientWidth)));
    }
    await p.selectOption(field,"P25-I");
    await results(["P25-I"]);
    assert.ok(await p.isVisible(".filter-active #locationPick"));
    await p.selectOption(field,"P25-II");
    await results(["P25-II","P25-II"]);
    await p.click('#locationPick [data-site="East"]');
    await results(["P25-II"]);
    await p.click("#searchPanel h2");
    await p.click("#saveFilters");
    await p.fill("#presetName","Phase test");
    await p.click("#savePreset");
    await p.waitForFunction(()=>!history.state?.sheet);
    await p.click("#searchReset");
    await results(all);
    await p.click("#savedBtn");
    await p.locator("[data-load]").filter({hasText:"Phase test"}).click();
    await results(["P25-II"]);
    if(await p.isHidden("#searchForm")) await p.click("#filterToggle");
    await p.click("#locationPick summary");
    assert.equal(await p.inputValue(field),"P25-II");
    await p.click("#locationPick .multi-clear");
    await results(all);
    assert.deepEqual(errors,[]);
    console.log("PASS mixed-system details, display, both columns, combined filters, reset and saved search",mobile?"phone":"desktop");
    await p.close();
  }
} finally {await browser.close();}
