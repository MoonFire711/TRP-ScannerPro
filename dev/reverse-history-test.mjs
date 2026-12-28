import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({executablePath:process.env.CHROME});
try {
  for(const [width,height] of [[390,844],[640,320],[1440,900]]) {
    const p=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const load=async()=>{
      await p.goto(process.env.URL??"http://localhost:8099/");
      await p.waitForFunction(async()=>{
        window.app=await import(document.querySelector('script[src*="app.js"]').src);
        return app.rec.connected && app.rec.history.length>0;
      });
      await p.evaluate(()=>{
        window.s=app.scanner;
        s.player.play=()=>{};
        s.player.stop=()=>0;
        window.call=i=>({...app.rec.history[0],path:"test"+i});
        window.wrap=document.querySelector(".history-wrap");
        window.rows=document.querySelector("#history");
      });
    };
    const metrics=()=>p.evaluate(()=>{
      const top=wrap.getBoundingClientRect().top;
      const items=rows.querySelectorAll("[data-i]");
      const last=items[items.length-1].getBoundingClientRect();
      return {first:items[0].dataset.i,last:items[items.length-1].dataset.i,
        gap:Math.round(wrap.getBoundingClientRect().bottom-last.bottom),
        header:Math.round(rows.previousElementSibling.querySelector("th").getBoundingClientRect().top-top),
        rowHeight:last.height,scroll:wrap.scrollTop};
    });
    const set=async checked=>{
      await p.click("#menuBtn");
      await p.click("#displayOptionsBtn");
      assert.equal(await p.isChecked("#reverseHistory"),!checked);
      await p.setChecked("#reverseHistory",checked);
      await p.click("#displayPanel .close");
      await p.click("#menuPanel .close");
      await p.waitForTimeout(200);
    };
    await load();
    await set(true);
    await load();
    assert(await p.isChecked("#reverseHistory"));
    await p.evaluate(()=>{s.played=[call(1)];app.drawHistory()});
    await p.waitForTimeout(200);
    const one=await metrics();
    console.log(width,one);
    assert(Math.abs(one.header)<=2 && Math.abs(one.gap)<=2 && one.rowHeight<50 && one.scroll<=1);
    await p.evaluate(()=>{s.played=Array.from({length:100},(_,i)=>call(i));app.drawHistory()});
    await p.waitForTimeout(150);
    const many=await metrics();
    assert.equal(many.first,"99");
    assert.equal(many.last,"0");
    assert(Math.abs(many.gap)<=2 && many.scroll>0);
    await p.evaluate(()=>{
      window.kept=rows.lastElementChild;
      s.played=[call(101),...s.played.slice(0,99)];
      app.drawHistory();
    });
    await p.waitForTimeout(100);
    assert(Math.abs((await metrics()).gap)<=2);
    assert(await p.evaluate(()=>rows.lastElementChild.previousElementSibling===kept));
    await p.evaluate(()=>{wrap.scrollTop=75});
    await p.waitForTimeout(120);
    await p.evaluate(()=>{s.played=[call(100),...s.played.slice(0,99)];app.drawHistory()});
    await p.waitForTimeout(100);
    assert((await metrics()).gap < -100);
    await p.evaluate(()=>{wrap.scrollTop=wrap.scrollHeight});
    await p.waitForTimeout(150);
    await p.locator('#history tr[data-i="1"]').dblclick();
    await p.waitForFunction(()=>s.current?.entry.path==="test101");
    assert.equal(await p.getAttribute("#history tr.now","data-i"),"1");
    await p.evaluate(()=>{s.player.dispatchEvent(new Event("ended"));s.toggleLiveFeed();s.playHistory(50);});
    await p.waitForTimeout(800);
    const y=await p.evaluate(()=>wrap.scrollTop);
    await p.evaluate(()=>s.player.dispatchEvent(new Event("ended")));
    await p.waitForTimeout(900);
    assert((await metrics()).scroll>y);
    assert.equal(await p.getAttribute("#history tr.now","data-i"),"49");
    await p.evaluate(()=>s.stopListening());
    await set(false);
    assert.equal((await metrics()).first,"0");
    assert((await metrics()).scroll<=1);
    assert.deepEqual(errors,[]);
    console.log("PASS reverse History",width);
    await p.close();
  }
} finally {await browser.close()}
