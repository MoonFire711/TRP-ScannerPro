import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app=await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    window.player=app.scanner.player;
    app.scanner.display=app.rec.history[0];
    app.draw();
    window.samples=0;
    const read=AnalyserNode.prototype.getByteFrequencyData;
    AnalyserNode.prototype.getByteFrequencyData=function(b){samples++;read.call(this,b)};
    window.tone=hz=>{
      player.stop();
      player.wake();
      player.volume=0;
      const rate=player.ctx.sampleRate;
      player.buf=player.ctx.createBuffer(1,rate*8,rate);
      player.duration=player.buf.duration;
      const data=player.buf.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=.12*Math.sin(2*Math.PI*i*hz/rate);
      player._start(player.token,0);
    };
    window.bars=()=>{
      const c=document.querySelector("#qualityBtn canvas");
      const data=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      return Array.from({length:16},(_,i)=>Array.from({length:8},(_,j)=>data[(j*3*c.width+i*10+2)*4+3]).filter(Boolean).length);
    };
  });
  const options=async()=>{
    await p.tap("#menuBtn");
    await p.tap("#displayOptionsBtn");
  };
  const close=async()=>{
    await p.tap("#displayPanel .close");
    await p.tap("#menuPanel .close");
    await p.waitForSelector("#menuPanel",{state:"hidden"});
  };
  await options();
  assert(!await p.isChecked("#audioSpectrum"));
  assert(await p.isHidden("#spectrumBackground"));
  await p.check("#audioSpectrum");
  assert(await p.isVisible("#spectrumBackground"));
  assert(!await p.isChecked("#spectrumBackground"));
  await close();
  assert(await p.isHidden("#qualityPct"));
  const hint = () => p.$eval("#qualityBtn", el => getComputedStyle(el,"::after").content);
  assert.equal(await hint(),"none");
  assert.equal(await p.$eval("#qualityBtn canvas", el=>el.clientHeight),23);
  for (const width of [320,360,390,430,844]) {
    await p.setViewportSize({width,height:844});
    assert(await p.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect();
      const m=box("qualityBtn");
      return m.width<=172 && m.left>=box("clock").right && m.right<=box("queueBtn").left &&
        document.querySelector("#clock").scrollWidth<=box("clock").width+1;
    }), "meter fits "+width);
  }
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>tone(320));
  await p.waitForFunction(()=>bars()[5]>3);
  await p.evaluate(()=>tone(2400));
  await p.waitForFunction(()=>bars()[13]>3 && bars()[5]===0);
  // Measure the drawn bars while muted. Moving the cutoff or bypassing the
  // filters must reuse both the playing source and the existing analyser.
  await p.evaluate(()=>{
    window.original=player.src;
    window.meter=player.spectrumAnalyser;
    player.setCallFilters(0,500);
  });
  await p.waitForFunction(()=>bars()[13]<=4);
  await p.evaluate(()=>player.setCallFilters(500,4000));
  await p.waitForFunction(()=>bars()[13]>3);
  await p.evaluate(()=>{
    for (let i=0;i<20;i++) {
      player.setCallFilters(0,0);
      player.setCallFilters(500,500);
    }
    player.setCallFilters(0,0);
  });
  await p.waitForFunction(()=>bars()[13]>3);
  assert(await p.evaluate(()=>player.src===original && player.spectrumAnalyser===meter &&
    player.spectrumTap===original && player.gain.gain.value<0.001));
  await p.evaluate(()=>{player.rate=1.4});
  await p.waitForFunction(()=>bars()[13]>3);
  await p.tap("#qualityBtn");
  await p.waitForSelector("[data-close-quality]");
  const stopped=async()=>{
    await p.waitForTimeout(150);
    const n=await p.evaluate(()=>samples);
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(()=>samples),n);
  };
  await stopped();
  await p.tap("[data-close-quality]");
  await p.waitForFunction(()=>bars()[13]>3);
  await p.evaluate(()=>player.stop());
  await stopped();
  assert(await p.evaluate(()=>bars().every(n=>n===0)));
  await options();
  await p.check("#spectrumBackground");
  await close();
  assert(await p.isVisible("#qualityPct"));
  assert.notEqual(await hint(),"none");
  assert.equal(await p.locator("#lcd canvas").count(),1);
  await p.evaluate(()=>tone(320));
  await p.waitForFunction(()=>{
    const c=document.querySelector(".spectrum-watermark");
    return c.getContext("2d").getImageData(52,c.height-2,1,1).data[3]>0;
  });
  await p.evaluate(()=>{
    tone(125);
    window.heightAtBass=()=>{
      const c=document.querySelector(".spectrum-watermark");
      const data=c.getContext("2d").getImageData(12,0,1,c.height).data;
      return Array.from({length:20},(_,i)=>data[(c.height-2-3*i)*4+3]).filter(Boolean).length;
    };
  });
  await p.waitForFunction(()=>heightAtBass()>=15);
  await p.evaluate(()=>player.setCallFilters(500,0));
  await p.waitForFunction(()=>heightAtBass()<=11);
  await p.evaluate(()=>player.setCallFilters(50,0));
  await p.waitForFunction(()=>heightAtBass()>=15);
  for(const width of [320,390,844]) {
    await p.setViewportSize({width,height:844});
    await p.waitForFunction(()=>{
      const lcd=document.querySelector("#lcd"), c=lcd.querySelector(".spectrum-watermark");
      const row=document.querySelector("#tgname").parentElement;
      return c.offsetWidth===lcd.clientWidth && c.offsetTop+c.offsetHeight===lcd.clientHeight &&
        Math.abs(c.offsetTop-row.offsetTop-row.offsetHeight-2)<=1 && getComputedStyle(c).pointerEvents==="none";
    });
  }
  await p.tap("#qualityBtn");
  await p.waitForSelector("[data-close-quality]");
  await stopped();
  await p.tap("[data-close-quality]");
  await options();
  await p.uncheck("#audioSpectrum");
  assert(await p.isHidden("#spectrumBackground"));
  assert.equal(await p.locator(".spectrum-watermark").count(),0);
  assert(await p.evaluate(()=>!player.spectrumTap && !player.spectrumAnalyser));
  await close();
  assert.equal(await p.locator("#qualityBtn canvas").count(),0);
  assert(await p.isVisible("#qualityPct"));
  assert.notEqual(await hint(),"none");
  await p.tap("#qualityBtn");
  await p.waitForSelector("[data-close-quality]");
  assert.deepEqual(errors,[]);
  console.log("PASS spectrum layout, frequency response, speed change, shortcut, idle and disabled");
} finally {await browser.close()}
