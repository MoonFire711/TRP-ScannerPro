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
    scanner.player.play = (url,at) => starts.push([scanner.current.entry.path,at]);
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
        ["queue","searchQueue"].every(id=>document.getElementById(id).textContent==="Q:"+n);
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
  await p.evaluate(()=>arrival("oldest"));
  await expect("off",true,null,1);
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
  assert.deepEqual(errors,[]);
  console.log("PASS close/reopen playing and paused, Stop, single play, autoplay, resumed position, Live Feed lights and queue");
} finally { await browser.close(); }
