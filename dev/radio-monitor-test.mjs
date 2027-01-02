import assert from "node:assert/strict";
import {chromium} from "playwright";
const b=await chromium.launch({executablePath:process.env.CHROME});
try {
  const p=await b.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  p.setDefaultTimeout(6000);
  await p.addInitScript(()=>localStorage.setItem("ts.keyOrder",JSON.stringify(
    ["live","pause","select","search","displayOptions","sleep","scanLists","stats","avoid","replay","skip","orient"])));
  await p.route("**/api/v1/storage",r=>r.fulfill({json:{calls:214,retentionDays:30}}));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(async()=>{
    const {rec,scanner}=app;
    const send=rec.send.bind(rec);
    window.requests=[];
    rec.send=m=>{
      if(m.type!=="radioQuery")return send(m);
      requests.push(m);
      const site={site:"North",top:true,share:62.5,affiliated:7,calls:38,secs:302,last:1700000000};
      const reply=m.what==="tg"?{row:{calls:46,secs:350,encPct:18},affiliated:[]}:{sites:[site]};
      queueMicrotask(()=>rec._emit("radioResult",{...m,...reply}));
    };
    rec.sources=[{index:0,id:42,label:"West SDR",centerHz:851000000,rateHz:2000000,dropped:77},
      {index:1,id:91,label:"East SDR",centerHz:851000000,rateHz:2000000}];
    rec.status={activeCalls:1,recording:1,systems:[{shortName:"metro",sites:[
      {name:"North",controlChannelHz:850750000,good:97,bad:3,identity:{rfss:2}}]}]};
    rec.calls=[{freqHz:851225000,alphaTag:"Dispatch"}];
    window.sample=source=>{
      const bins=Array.from({length:512},(_,i)=>-103+4*Math.sin(i*17)+42*Math.exp(-((i-314)**2)/9));
      rec._emit("spectrum",{source,centerHz:851000000,rateHz:2000000,bins});
    };
    const e=rec.history[0];
    const entry={...e,record:{...e.record,srcList:[{src:55,lat:0,lon:-91.125},{src:56,lat:400,lon:1}]}};
    scanner.display=entry;
    const url=new URL(document.querySelector('script[src*="app.js"]').src);
    const details=await import(new URL("details.js"+url.search,url));
    details.openDetails(entry);
  });
  const close=async()=>{await p.goBack();await p.waitForSelector("#sheet",{state:"hidden"})};
  const topics=()=>p.evaluate(()=>app.rec._topics);
  const coverage=async()=>{
    await p.tap(".coverage summary");
    await p.waitForSelector(".coverage meter");
    assert.match(await p.innerText(".coverage"),/North · Most active/);
    assert.match(await p.innerText(".coverage"),/62.5%/);
    await p.selectOption(".coverage select","168");
    assert.equal(await p.evaluate(()=>requests.at(-1).hours),168);
  };
  assert.deepEqual(await p.locator(".dt-gps").allTextContents(),["GPS · 0.000000, -91.125000"]);
  await coverage();await close();
  await p.tap('[data-act="stats"]');await coverage();await close();
  await p.tap('[data-act="select"]');
  await p.click('[data-tg="metro:1001"]',{delay:750});
  await coverage();await close();
  await p.tap("#selectPanel .close");
  await p.waitForSelector("#selectPanel",{state:"hidden"});
  await p.tap("#recorderStatusBtn");
  await p.waitForSelector("#archiveInfo .dt-row");
  const body=await p.innerText("#sheetBody");
  for(const text of ["97.0%","West SDR","214","850.75000 MHz"])assert(body.includes(text),text);
  await close();
  await p.evaluate(()=>{
    const {scanner,rec}=app;
    scanner.player.play=()=>scanner.player.dispatchEvent(new Event("playing"));
    scanner.player.stop=()=>0;
    scanner.playSearchFrom([rec.history[0]],0);
    window.playingCall=scanner.current;
  });
  const key='.keys [data-act="displayOptions"]';
  const cdp=await p.context().newCDPSession(p);
  const {x,y,width,height}=await p.locator(key).boundingBox();
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
  await p.waitForTimeout(750);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await p.waitForSelector("#rfView");
  assert(await p.isHidden("[data-expand]"));
  assert(await p.isHidden("#displayPanel"));
  assert.deepEqual(await topics(),["product","spectrum:0"]);
  await p.evaluate(()=>{for(let i=0;i<80;i++)sample(0)});
  assert.match(await p.innerText("#rfChannels"),/North CC.*Dispatch/s);
  assert(await p.evaluate(()=>rfFall.getContext("2d").getImageData(300,50,1,1).data[3]===255));
  assert.deepEqual(await p.locator("#rfDb span").allTextContents(),["-55","-70","-85","-100","-115"]);
  assert(await p.evaluate(()=>{
    const trace=rfTrace.getBoundingClientRect(), fall=rfFall.getBoundingClientRect();
    return trace.left===fall.left && trace.width===fall.width &&
      [...rfDb.children].every((el,i)=>{
        const box=el.getBoundingClientRect();
        return Math.abs(box.top+box.height/2-trace.top-i*trace.height/4)<1;
      });
  }));
  assert(await p.evaluate(()=>document.querySelector("#displayPanel .panel-body").firstElementChild.id==="rfMonitorBtn"));
  if(process.env.SHOTS)await p.screenshot({path:"rf.png"});
  await p.selectOption("#rfView select","1");
  assert.deepEqual(await topics(),["product","spectrum:1"]);
  await p.evaluate(()=>sample(0));
  assert.match(await p.innerText("#rfReadout"),/Waiting/);
  await p.evaluate(()=>sample(1));
  await p.tap("[data-freeze]");
  assert.deepEqual(await topics(),["product"]);
  await p.tap("[data-freeze]");
  assert.deepEqual(await topics(),["product","spectrum:1"]);
  await close();
  assert.deepEqual(await topics(),["product"]);
  await p.tap(key);await p.tap("#rfMonitorBtn");
  await p.tap("#rfView [data-done]");
  await p.waitForSelector("#rfView",{state:"detached"});
  assert(await p.isVisible("#displayPanel"));
  assert.deepEqual(await topics(),["product"]);
  assert(await p.evaluate(()=>app.scanner.current===playingCall && !!playingCall));
  const desk=await b.newPage({viewport:{width:1440,height:900}});
  desk.on("pageerror",e=>errors.push(e.message));
  desk.setDefaultTimeout(6000);
  await desk.goto(process.env.URL ?? "http://localhost:8099/");
  await desk.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await desk.evaluate(()=>{app.rec.sources=[{index:0,id:1,label:"West"}]});
  await desk.click("#menuBtn");
  await desk.click("#displayOptionsBtn");
  await desk.click("#rfMonitorBtn");
  const bounds=()=>desk.locator("#rfTrace").boundingBox();
  const normal=await bounds();
  assert(normal.width>1200 && normal.height>300,JSON.stringify(normal));
  await desk.click("[data-expand]");
  await desk.evaluate(()=>{
    for(let j=0;j<120;j++)app.rec._emit("spectrum",{source:0,centerHz:851000000,rateHz:2000000,
      bins:Array.from({length:512},(_,i)=>-103+4*Math.sin(i*17+j)+42*Math.exp(-((i-314)**2)/9))});
  });
  assert((await bounds()).height>440);
  const fall=await desk.locator("#rfFall").boundingBox();
  assert(fall.height>90 && fall.y+fall.height<=900,JSON.stringify(fall));
  if(process.env.SHOTS)await desk.screenshot({path:"rf-desktop.png"});
  await desk.click("[data-expand]");
  assert.equal((await bounds()).height,normal.height);
  assert.deepEqual(errors,[]);
  console.log("PASS GPS, three site views, receiver health, archive, key hold, source selection, waterfall and cleanup");
}finally{await b.close()}
