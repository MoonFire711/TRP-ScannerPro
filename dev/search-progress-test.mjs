import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await p.evaluate(() => {
    const {scanner,rec} = app;
    scanner.player.play = (url,at) => {
      scanner.player.lastPos = at;
      scanner.player.dispatchEvent(new Event("playing"));
    };
    scanner.player.stop = () => scanner.player.lastPos;
    window.arrival = path => scanner.offer({...rec.history[0],path});
    window.run = () => {
      const e = rec.history[0];
      scanner.playSearchFrom([10,100,20,30].map((call_length,i) => ({
        ...e, path:"result"+i, audio:i!==1, record:{...e.record,call_length,encrypted:i===1,decrypted:false}
      })),0);
    };
  });
  const finish = () => p.evaluate(()=>app.scanner.player.dispatchEvent(new Event("ended")));
  const expect = (id,value) => p.waitForFunction(([id,v])=>document.getElementById(id)?.textContent===v,[id,value]);
  const expectBlink = (search, queue = false) => p.waitForFunction(([s,q]) => {
    const animation = id => getComputedStyle(document.getElementById(id)).animationName;
    return animation("searchCount") === (s ? "q-blink" : "none") &&
      animation("queue") === (q ? "q-blink" : "none") && animation("searchTime") === "none";
  }, [search,queue]);
  const details = () => p.tap("#searchProgress");
  const close = () => p.tap('[data-close="searchPanel"]');
  const row = '#results tr[data-i="3"]';
  await p.tap('[data-act="search"]');
  await p.check("#autoplay");
  await p.tap(row+" button.play-btn");
  await close();
  await details();
  await p.tap("#searchProgressPause");
  await expect("searchProgressPause","RESUME");
  await expectBlink(false);
  await p.tap("#searchProgressPause");
  await expectBlink(true);
  await p.tap("#searchProgressPause");
  await expectBlink(false);
  await p.tap("#searchReturn");
  await p.waitForSelector(row+".now");
  assert(await p.evaluate(()=>app.scanner.paused));
  await close();
  await details();
  await expect("searchJump","JUMP TO LIVE");
  await p.tap("#searchJump");
  assert(await p.evaluate(()=>app.scanner.liveFeed && !app.scanner.current && !app.scanner.paused));
  await p.evaluate(()=>run());
  await expect("searchCount","S:2");
  await expect("searchTime","1:00");
  await expectBlink(true);
  for (const width of [320,412]) {
    await p.setViewportSize({width,height:844});
    assert(await p.evaluate(()=>{
      const b = document.getElementById("searchProgress").getBoundingClientRect();
      return b.width>0 && b.right<=innerWidth && document.getElementById("systype").hidden;
    }));
    if (process.env.SHOTS) await p.screenshot({path:"search-"+width+".png"});
  }
  await p.evaluate(()=>{
    const slider = document.getElementById("speedSlider");
    slider.value = 2;
    slider.dispatchEvent(new Event("input"));
    app.scanner.player.lastPos = 4;
  });
  await expect("searchTime","0:28");
  await finish();
  await expect("searchCount","S:1");
  await details();
  await expect("searchPosition","2 of 3");
  await expect("searchEstimate","0:25");
  await p.tap("#searchProgressPause");
  await expect("searchJump","JUMP TO LIVE");
  await p.evaluate(()=>{arrival("oldest"); arrival("newest");});
  await expect("searchJump","JUMP TO QUEUE");
  if (process.env.SHOTS) await p.screenshot({path:"details.png"});
  await p.tap("#searchJump");
  const playing = () => p.evaluate(()=>[app.scanner.current.entry.path,app.scanner.waitingCount]);
  assert.deepEqual(await playing(),["oldest",1]);
  await expectBlink(false,true);
  await p.waitForSelector("#searchProgress",{state:"hidden"});
  assert(await p.evaluate(()=>!document.getElementById("systype").hidden));
  await finish();
  assert.deepEqual(await playing(),["newest",0]);
  await finish();
  await p.evaluate(()=>{run();arrival("waiting");});
  await details();
  await finish();
  await finish();
  await expect("searchRemaining","0");
  await expectBlink(true);
  await finish();
  await expect("jumpQueue","JUMP TO LIVE");
  assert.deepEqual(await playing(),["waiting",0]);
  await p.tap("#closeQueue");
  await p.waitForFunction(()=>!history.state?.sheet);
  await finish();
  await p.setViewportSize({width:320,height:568});
  await p.evaluate(()=>{
    const slider = document.getElementById("speedSlider");
    slider.value = 1;
    slider.dispatchEvent(new Event("input"));
  });
  for (const [seconds,expected] of [[3599,"59:59"],[3600,"0:01:00:00"],[86399,"0:23:59:59"],[86400,"1:00:00:00"],[183845,"2:03:04:05"]]) {
    await p.evaluate(seconds=>{
      const e = app.rec.history[0];
      app.scanner.playSearchFrom([seconds-1,1].map((call_length,i)=>({
        path:"long"+i,record:{...e.record,call_length}
      })),0);
      app.scanner.player.lastPos = 0;
      app.draw();
    },seconds);
    await expect("searchTime",expected);
  }
  await details();
  await expect("searchEstimate","2:03:04:05");
  await p.tap("#searchDismiss");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.evaluate(()=>{
    const {rec,scanner,draw}=app;
    const now = Date.now();
    Date.now = () => now;
    const record = {...rec.history[0].record,stop_time_ms:now-90061000,call_length:90};
    for(let i=0;i<1100;i++) scanner.offer({record,path:"queue"+i},false);
    draw();
  });
  await expect("queueAge","1:01:01:01");
  await p.tap("#queueBtn");
  await p.waitForSelector("#queueTotals");
  assert.match(await p.innerText("#queueTotals"),/1:03:30:00/);
  assert.match(await p.innerText("#queueTotals"),/1:01:01:01/);
  console.log("PASS day and hour boundaries, queue age and playback estimates");
  assert.deepEqual(errors,[]);
  console.log("PASS S timer, position, return, pause, dynamic jump, queue order and handoff");
} finally { await browser.close(); }
