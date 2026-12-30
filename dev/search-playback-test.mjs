// Drive actual Search buttons. Use manual end events so a call cannot end between taps.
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
    window.starts = [];
    scanner.player.play = (url,at) => {
      starts.push([scanner.current.entry.path,at]);
      scanner.player.dispatchEvent(new Event("playing"));
    };
    scanner.player.stop = () => 1;
    window.arrival = path => scanner.offer({...rec.history[0],path});
  });
  const key = act => p.tap('[data-act="'+act+'"]');
  const close = async () => {
    await p.tap('[data-close="searchPanel"]');
    await p.waitForSelector("#searchPanel",{state:"hidden"});
  };
  const open = async () => {
    await key("search");
    await p.waitForSelector('#results tr[data-i="3"]');
  };
  const row = '#results tr[data-i="3"] button.play-btn';
  const expect = async (live,paused,source,count) => {
    await p.waitForFunction(([light,pause,from,n]) => {
      const {scanner:s} = app;
      const led = act => document.querySelector('[data-act="'+act+'"] .led').className;
      const label = document.querySelector("#searchLive");
      const blinking = from === "search" && !pause;
      const animation = getComputedStyle(document.querySelector('[data-act="live"] .led')).animationName;
      return animation === (blinking ? "blink" : "none") &&
        led("live")===(blinking ? "led some searching" : "led "+light) && led("pause")==="led "+(pause?"on":"off") &&
        (s.current?.from ?? null)===from && label.classList.contains("waiting")===(light==="some") &&
        label.textContent===(light==="off"?"Live Feed Off":"Live Feed On") &&
        document.getElementById("queue").textContent===(s.liveFeed?"Q:"+n:"LIVE OFF") &&
        document.getElementById("searchQueue").textContent==="Q:"+n;
    },[live,paused,source,count]);
  };
  const stop = async () => {
    await p.waitForSelector('#results tr.now button[aria-label="Stop"]');
    await p.tap('#results tr.now button.play-btn');
  };
  await open();
  await p.uncheck("#autoplay");
  await p.tap(row);
  await expect("off",false,"search",0);
  await close();
  await key("pause");

  await expect("off",true,"search",0);
  await open();
  await expect("off",true,"search",0);
  await stop();
  await expect("off",false,null,0);
  await p.check("#autoplay");
  await p.tap(row);
  await close();
  const beforeLive = await p.evaluate(()=>[app.scanner.current.entry.path,app.scanner.search.next,starts.length]);
  await key("live");
  await expect("some",false,"search",0);
  assert.deepEqual(await p.evaluate(()=>[app.scanner.current.entry.path,app.scanner.search.next,starts.length]),beforeLive);
  await key("live");
  await expect("on",false,null,0);
  await open();
  await p.tap(row);
  await close();
  await p.evaluate(()=>arrival("waiting"));
  await expect("some",false,"search",1);
  await key("pause");
  await open();
  await expect("some",true,"search",1);
  await close();
  await key("pause");
  await expect("some",false,"search",1);
  assert.equal(await p.evaluate(()=>starts.at(-1)[1]),1);
  await open();
  await expect("some",false,"search",1);
  assert.equal(await p.evaluate(()=>starts.length),4);
  await stop();
  await expect("some",true,null,1);
  await p.tap(row);
  await expect("some",false,"search",1);
  await close();
  await key("live");
  await expect("some",false,"live",0);
  assert.equal(await p.evaluate(()=>app.scanner.current.entry.path),"waiting");
  await key("pause");
  await p.evaluate(()=>arrival("discard"));
  await expect("some",true,"live",1);
  await key("live");
  await expect("off",false,null,0);
  await open();
  await p.uncheck("#autoplay");
  await p.tap(row);
  await p.evaluate(()=>app.scanner.player.dispatchEvent(new Event("ended")));
  await expect("off",false,null,0);
  await close();
  await key("pause");
  await p.evaluate(()=>arrival("ignored"));
  await expect("off",false,null,0);
  await key("live");
  await key("pause");
  await p.evaluate(()=>arrival("oldest"));
  await expect("some",true,null,1);
  await key("pause");
  await expect("some",false,"live",0);
  await open();
  await p.tap(row);
  await close();
  await p.evaluate(()=>arrival("newer"));
  await expect("some",false,"search",2);
  const finish = () => p.evaluate(()=>app.scanner.player.dispatchEvent(new Event("ended")));
  await finish();
  await expect("some",false,"live",1);
  assert.equal(await p.evaluate(()=>starts.at(-1)[0]),"oldest");
  await finish();
  await expect("some",false,"live",0);
  assert.equal(await p.evaluate(()=>starts.at(-1)[0]),"newer");
  await finish();
  await expect("on",false,null,0);
  await p.evaluate(()=>arrival("fresh"));
  await expect("on",false,"live",0);
  await open();
  for (const [width,height] of [[320,568],[390,844],[412,915],[430,932],[844,390],[1440,900]]) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(250);
    assert(await p.evaluate(()=>{
      const bar=document.querySelector(".search-bar");
      const [last,skip,pause]=["searchLast","searchSkip","searchPause"].map(id=>document.getElementById(id).getBoundingClientRect());
      const live=document.getElementById("searchLive").getBoundingClientRect();
      const count=document.getElementById("searchStatus"), original=count.textContent;
      const fits = text => {
        count.textContent=text;
        const rect=count.getBoundingClientRect();
        const keys=bar.querySelector(".search-controls").getBoundingClientRect();
        const space=bar.querySelector(".search-summary").getBoundingClientRect().width;
        const range=document.createRange();
        range.selectNodeContents(count);
        const sameLine=rect.top<keys.bottom && rect.bottom>keys.top;
        return range.getBoundingClientRect().width+keys.width+6<=space ? sameLine : rect.top>=keys.bottom;
      };
      const wrapped= fits("1 result") && fits("500 results so far") && fits("10000 results so far (recent calls only)");
      count.textContent=original;
      if (!wrapped) return false;
      return live.left>=pause.right && live.left-pause.right<=12 && live.top<pause.bottom &&
        last.right<=skip.left && skip.right<=pause.left && last.top===pause.top &&
        bar.scrollWidth<=bar.clientWidth+1 && pause.right<=innerWidth;
    }),"Search playback buttons at "+width);
    await p.click("#filterToggle");
    assert(await p.evaluate(()=>{
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const status = document.getElementById("searchStatus");
      const original = status.textContent;
      status.textContent = "Searching… 250,000 calls checked";
      const summary = rect(".search-summary");
      const inside = ["searchStatus","searchLast","searchSkip","searchPause","searchLive","searchQueue"].every(id=>{
        const r = rect("#"+id);
        return r.width>0 && r.height>0 && r.left>=summary.left-1 && r.right<=summary.right+1 &&
          r.top>=summary.top-1 && r.bottom<=summary.bottom+1;
      });
      const positioned = summary.top>=rect(".search-buttons").bottom &&
        summary.bottom<=rect("#searchPanel > .panel-body").top;
      status.textContent = original;
      return inside && positioned;
    }),"Expanded controls below Save and Reset at "+width);
    await p.click("#filterToggle");
    assert(await p.isVisible(".search-bar .search-summary"));
  }
  await p.setViewportSize({width:390,height:844});
  await p.waitForTimeout(300);
  const hold = sel => p.locator(sel).click({delay:750});
  await p.check("#autoplay");
  await p.tap('#results tr[data-i="12"] .play-btn');
  const current = () => p.evaluate(()=>app.scanner.current.entry.path);
  const result = i => p.locator('#results tr[data-i="'+i+'"]').getAttribute("data-path");
  await p.tap("#searchSkip");
  assert.equal(await current(),await result(11));
  await hold("#searchSkip");
  assert.equal(await current(),await result(6));
  const playing = async i => {
    const path = await result(i);
    await p.waitForFunction(path => document.querySelector("#results tr.now")?.dataset.path===path,path);
    assert.equal(await current(),path);
    assert.equal(await p.evaluate(()=>app.scanner.current.from),"search");
  };
  const previous = await result(7);
  await close();
  await key("replay");
  assert.equal(await current(),previous);
  await open();
  await playing(7);
  await finish();
  await playing(6);
  await hold("#searchLast");
  await playing(16);
  await p.uncheck("#autoplay");
  await p.tap("#searchLast");
  await playing(17);
  await close();
  await hold('[data-act="replay"]');
  await open();
  await playing(27);
  await p.tap('#results tr[data-i="16"] .play-btn');
  await close();
  await key("replay");
  await open();
  await playing(17);
  assert(await p.evaluate(()=>!app.scanner.search));
  await finish();
  assert.notEqual(await p.evaluate(()=>app.scanner.current?.from),"search");
  await p.tap("#searchSkip");
  await playing(16);
  assert(await p.evaluate(()=>!app.scanner.search));
  await hold("#searchSkip");
  await playing(11);
  await p.tap("#filterToggle");
  await p.selectOption('[name="sort"]',"asc");
  await p.waitForFunction(()=>document.querySelector("#results tr.now")?.dataset.i!=="11" && document.querySelector("#results tr.now"));
  await p.tap("#filterToggle");
  await p.tap('#results tr[data-i="0"] .play-btn');
  await p.tap("#searchLast");
  await playing(0);
  await close();
  await key("replay");
  await open();
  await playing(0);
  await p.tap("#searchSkip");
  await playing(1);
  await p.check("#autoplay");
  await p.tap("#searchLast");
  await playing(0);
  await finish();
  await playing(1);
  assert(await p.isVisible("#searchPanel"));
  console.log("PASS LAST and SKIP tap, hold and sizing");
  assert.deepEqual(errors,[]);
  console.log("PASS close/reopen playing and paused, Stop, single play, autoplay, resumed position, Live Feed lights and queue");

  const desktop = await browser.newPage({viewport:{width:1440,height:900}});
  desktop.setDefaultTimeout(6000);
  await desktop.goto(p.url().split("#")[0]);
  await desktop.click('body.desktop [data-act="search"]');
  await desktop.waitForSelector("#results tr");
  await desktop.click("#filterToggle");
  const summary = await desktop.locator("#searchPanel > .search-summary").boundingBox();
  const buttons = await desktop.locator(".search-buttons").boundingBox();
  const results = await desktop.locator("#searchPanel > .panel-body").boundingBox();
  assert(summary.y >= buttons.y + buttons.height - 1 && summary.y + summary.height <= results.y + 1);
  await desktop.click("#filterToggle");
  assert(await desktop.isVisible(".search-bar .search-summary"));
  console.log("PASS desktop expanded and collapsed Search controls");
  const desktopKey = act => desktop.locator('.keys [data-act="'+act+'"]');
  const closed = id => desktop.waitForSelector("#"+id,{state:"hidden"});
  await desktop.evaluate(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    const {scanner} = app;
    scanner.player.play = () => scanner.player.dispatchEvent(new Event("playing"));
    scanner.player.stop = () => 1;
    window.finishCall = () => scanner.player.dispatchEvent(new Event("ended"));
  });
  await desktop.click("#results .play-btn");
  await desktopKey("search").click();
  await closed("searchPanel");
  const state = () => desktop.evaluate(() => {
    const s = app.scanner;
    return [s.liveFeed, s.current?.from, s.waitingCount];
  });
  assert.deepEqual(await state(), [false, "search", 0]);
  // With panels closed, the first press collects while Search keeps playing.
  await desktopKey("live").click();
  assert.deepEqual(await state(), [true, "search", 0]);
  const offer = path => desktop.evaluate(path => app.scanner.offer({...app.rec.history[0],path}),path);
  const home = async panel => {
    const before = await state();
    await desktop.evaluate(()=>window.previousCall = app.scanner.current);
    await desktopKey("live").click();
    await closed(panel);
    assert.deepEqual(await state(),before);
    assert(await desktop.evaluate(()=>app.scanner.current === window.previousCall));
  };
  await offer("first");
  await offer("second");
  await desktop.click("#menuBtn");
  await home("menuPanel");
  assert.deepEqual(await state(),[true,"search",2]);
  const leaveSearch = async () => {
    await desktopKey("live").click();
    await closed("searchPanel");
    assert.equal(await desktop.evaluate(()=>app.scanner.search),null);
  };
  await desktopKey("search").click();
  await leaveSearch();
  assert.deepEqual(await state(),[true,"live",1]);
  assert.equal(await desktop.evaluate(()=>app.scanner.current.entry.path),"first");
  await desktop.click("#menuBtn");
  await home("menuPanel");
  await desktop.evaluate(()=>finishCall());
  assert.equal(await desktop.evaluate(()=>app.scanner.current.entry.path),"second");
  await desktop.evaluate(()=>finishCall());
  await desktopKey("pause").click();
  await offer("paused");
  await desktopKey("search").click();
  await home("searchPanel");
  assert(await desktop.evaluate(()=>app.scanner.paused && app.scanner.waitingCount===1));
  await desktopKey("pause").click();
  assert.equal(await desktop.evaluate(()=>app.scanner.current.entry.path),"paused");
  await desktop.evaluate(()=>finishCall());
  await offer("live");
  await desktopKey("select").click();
  await home("selectPanel");
  assert.equal(await desktop.evaluate(()=>app.scanner.current.entry.path),"live");
  await desktopKey("live").click();
  await desktopKey("search").click();
  await desktop.click('#results tr[data-i="3"] .play-btn');
  assert.deepEqual(await state(),[false,"search",0]);
  await leaveSearch();
  assert.deepEqual(await state(),[true,undefined,0]);
  await desktopKey("search").click();
  await home("searchPanel");
  await desktopKey("live").click();
  assert.deepEqual(await state(),[false,undefined,0]);
  console.log("PASS desktop LIVE FEED jumps from active Search only, preserving playback behind other panels");
  await desktop.evaluate(()=>localStorage.setItem("ts.activeLayout",JSON.stringify("Default 20 key")));
  await desktop.reload();
  await desktop.waitForSelector("body.desktop");
  for (const act of ["search","select","signals","codes"]) {
    await desktopKey(act).click();
    await desktop.waitForSelector("#"+act+"Panel");
    if (act==="select") await desktop.click("#tgGroupEdit");
    await desktopKey(act).click();
    await closed(act+"Panel");
    assert.equal(await desktop.evaluate(()=>history.state?.panel),undefined);
  }
  await desktopKey("select").click();
  await desktopKey("search").click();
  await closed("selectPanel");
  await desktop.waitForSelector("#searchPanel");
  await desktopKey("search").click();
  await closed("searchPanel");
  await desktop.evaluate(()=>{
    localStorage.setItem("ts.activeLayout",JSON.stringify("Custom"));
    localStorage.setItem("ts.keyOrder",JSON.stringify(["live","pause","search","select","guide","units","settings","signals","codes","skip","replay","orient"]));
  });
  await desktop.reload();
  await desktop.waitForSelector("body.desktop");
  const cog = desktop.locator("#menuBtn");
  for (const [key,id] of [[desktopKey("units"),"unitsPanel"],[desktopKey("guide"),"guidePanel"],
      [desktopKey("settings"),"menuPanel"],[cog,"menuPanel"]]) {
    await key.click();
    await desktop.waitForSelector("#"+id);
    await key.click();
    await closed(id);
  }
  await cog.click();
  await desktopKey("settings").click();
  await closed("menuPanel");
  await desktopKey("settings").click();
  await cog.click();
  await closed("menuPanel");
  console.log("PASS desktop panel toggles, switching panels and continuing Search playback");
} finally { await browser.close(); }
