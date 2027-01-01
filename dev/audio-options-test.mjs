import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:640}, isMobile:true, hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  const ready = () => p.waitForFunction(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    window.player = app.scanner.player;
    return app.rec.connected;
  });
  const open = async () => {
    await p.tap("#menuBtn");
    assert.equal(await p.innerText("#audioOptionsBtn"),"AUDIO FILTERS");
    await p.tap("#audioOptionsBtn");
    await p.waitForSelector("#audioPanel");
  };
  const state = () => p.evaluate(() => ["highPass","lowPass"].map(id => {
    const range = document.getElementById(id+"Hz");
    return [document.getElementById(id).checked, range.valueAsNumber, range.disabled];
  }));
  const defaults = [[false,150,true],[false,2500,true]];
  const enabled = [[true,175,false],[true,2400,false]];
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await ready();
  await open();
  assert.deepEqual(await state(),defaults);
  assert(await p.$eval("#audioPanel .panel-body",el=>el.scrollWidth<=el.clientWidth));
  assert(await p.evaluate(()=>player.callInput===player.gain && !Object.keys(player.filters).length));
  await p.evaluate(()=>{
    player.wake();
    player.volume=0;
    player.buf=player.ctx.createBuffer(1,player.ctx.sampleRate*15,player.ctx.sampleRate);
    player.duration=player.buf.duration;
    player._start(player.token,0);
    window.original=player.src;
    window.analyser=player.ctx.createAnalyser();
    original.connect(analyser);
  });
  assert.equal(await p.innerText("#recordingDelayValue"),"500 ms");
  await p.press("#recordingDelay","Home");
  assert.equal(await p.innerText("#recordingDelayValue"),"0 ms");
  await p.press("#recordingDelay","ArrowRight");
  assert.equal(await p.innerText("#recordingDelayValue"),"50 ms");
  await p.press("#recordingDelay","End");
  assert.equal(await p.innerText("#recordingDelayValue"),"1000 ms");
  await p.fill("#recordingDelay","300");
  await p.check("#highPass");
  await p.press("#highPassHz","ArrowRight");
  await p.check("#lowPass");
  assert.equal(await p.innerText("#lowPassValue"),"2,500 Hz");
  await p.press("#lowPassHz","Home");
  assert.equal(await p.inputValue("#lowPassHz"),"500");
  await p.press("#lowPassHz","End");
  assert.equal(await p.inputValue("#lowPassHz"),"4000");
  await p.press("#lowPassHz","Home");
  await p.press("#lowPassHz","ArrowRight");
  assert.equal(await p.inputValue("#lowPassHz"),"600");
  await p.fill("#lowPassHz","2400");
  assert.deepEqual(await state(),enabled);
  await p.waitForFunction(()=>Math.abs(player.filters.lowpass.frequency.value-2400)<1);
  assert(await p.evaluate(()=>player.src===original && player.playing && player.position>0 &&
    player.callInput===player.filters.highpass && Math.abs(player.filters.highpass.frequency.value-175)<1));
  await p.uncheck("#highPass");
  assert(await p.evaluate(()=>player.callInput===player.filters.lowpass));
  await p.check("#highPass");
  await p.evaluate(()=>{ original.disconnect(analyser); player.stop(); });
  await p.tap("#audioPanel .close");
  await p.tap("#backupRestoreBtn");
  const [file]=await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
  const data=fs.readFileSync(await file.path());
  const {settings}=JSON.parse(data);
  assert.equal(settings.recordingDelay,300);
  assert.deepEqual([settings.highPass,settings.highPassHz,settings.lowPass,settings.lowPassHz],[true,175,true,2400]);
  await p.reload();
  await ready();
  await open();
  assert.deepEqual(await state(),enabled);
  assert(await p.evaluate(()=>player.callInput===player.filters.highpass));
  assert.equal(await p.inputValue("#recordingDelay"),"300");
  await p.tap("#resetAudioFilters");
  assert.equal(await p.inputValue("#recordingDelay"),"500");
  assert.deepEqual(await state(),defaults);
  assert(await p.evaluate(()=>player.callInput===player.gain));
  await p.goBack();
  await p.waitForSelector("#menuPanel");
  await p.click("#backupRestoreBtn");
  p.on("dialog",d=>d.accept());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",{name:"audio.json",mimeType:"application/json",buffer:data})]);
  await ready();
  assert.deepEqual(await state(),enabled);
  assert.equal(await p.inputValue("#recordingDelay"),"300");
  // Render a short alert and a call containing identical tones without playing them out loud.
  const levels=await p.evaluate(async()=>{
    const results=[];
    for (const hz of [75,1000,8000]) {
      const ctx=new OfflineAudioContext(1,48000,48000);
      const test=new player.constructor({},"");
      test.ctx=ctx;
      test.gain=ctx.createGain();
      test.gain.connect(ctx.destination);
      test.resume=()=>{};
      test.setCallFilters(150,2500);
      const tone=ctx.createBuffer(1,22500,48000);
      const x=tone.getChannelData(0);
      for(let i=0;i<x.length;i++) x[i]=0.5*Math.sin(2*Math.PI*hz*i/48000);
      test._loadAudio=async()=>tone;
      await test.play("sample",0,tone);
      const y=(await ctx.startRendering()).getChannelData(0);
      const rms=start=>Math.sqrt(y.slice(start,start+9600).reduce((sum,v)=>sum+v*v,0)/9600);
      results.push([rms(4800),rms(28800)]);
    }
    return results;
  });
  for(const [alert] of levels) assert(Math.abs(alert-0.354)<0.002);
  assert(levels[0][1]<0.1 && levels[1][1]>0.34 && levels[2][1]<0.1,JSON.stringify(levels));
  for (const [saved,expected] of [[4000,4000],[3750,2500],[8000,2500]]) {
    await p.evaluate(hz=>localStorage.setItem("ts.lowPassHz",JSON.stringify(hz)),saved);
    await p.reload();
    await ready();
    assert.deepEqual(await state(),[[true,175,false],[true,expected,false]]);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS filter controls, mid-call routing, spectrum connection, reset, restore and alert bypass",levels);
} finally { await browser.close(); }
