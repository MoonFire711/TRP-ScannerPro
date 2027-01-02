import { chromium } from "playwright";
// Retakes the store screenshots in trp-scannerpro/screenshots/ (412x915 at 2x, like a phone) against
// the mock recorder started with EVERY=1000, so a queue builds up, and PATCHES=1, so there are
// patched calls to find (1.2.0). Pass the folder to write to:
//   SPECTRUM_DEMO=1 CYCLE=1 EVERY=1000 PATCHES=1 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/client.js
//   node dev/screenshots.mjs ./trp-scannerpro/screenshots
const out = process.argv[2] ?? "./trp-scannerpro/screenshots";
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.routeWebSocket(/.*/, socket => {
  const server = socket.connectToServer();
  server.onMessage(raw => {
    if (typeof raw !== "string") return socket.send(raw);
    const msg = JSON.parse(raw);
    if (msg.type === "hello") msg.version = "0.9.1";
    if (msg.type === "history") msg.dropped = [];
    if (msg.type === "config") msg.config.systems[0].signals = [
      {id:"s7",name:"Station 7",pattern:"two_tone",tonesHz:[788.5,879]},
      {id:"s12",name:"Station 12",pattern:"two_tone",tonesHz:[600,800]},
      {id:"ems",name:"Medic 4",pattern:"long",tonesHz:[700]}
    ];
    if (msg.type === "concluded" && msg.entry.record.talkgroup === 2001) msg.entry.record.signals = ["s7"];
    socket.send(JSON.stringify(msg));
  });
});
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(600);
// 1.2.2: flags on Metro PD Dispatch (red) and County EMS (green), and on Unit 12 (blue) in Metro,
// so the display, the history and Select TG show them.
await p.evaluate(() => {
  localStorage.setItem("ts.keyStyle", JSON.stringify("unlit"));
  localStorage.setItem("ts.keyMix", JSON.stringify({
    live:"green",holdSys:"cyan",holdTg:"cyan",select:"green",pause:"orange",avoid:"red",keyColors:"purple",dayNight:"purple",
    codes:"yellow",keyBeep:"yellow",replay:"blue",skip:"blue",settings:"yellow",signals:"yellow",speedUp:"cyan",speedDown:"cyan",
    volUp:"green",volDown:"green",orient:"orange",search:"orange"
  }));
  localStorage.setItem("ts.savedSearches", JSON.stringify([
    {name:"Fire dispatch",fields:[["talkgroup","2001"]]}, {name:"County EMS",fields:[["system","county"]]}, {name:"Last hour",fields:[["period","60"]]}
  ]));
  localStorage.setItem("ts.cols.history", JSON.stringify(["time","name","signal","len"]));
  localStorage.setItem("ts.tgBacklights", JSON.stringify({"metro:2001":"cyan","metro:1001":"yellow"}));
  localStorage.setItem("ts.tgNames", JSON.stringify({"metro:2001":"Fire Dispatch","metro:1001":"PD Dispatch"}));
  localStorage.setItem("ts.signalBacklights", JSON.stringify({
    '["metro","s7"]':"green", '["metro","s12"]':"cyan", '["metro","ems"]':"orange"
  }));
  localStorage.setItem("ts.tgFlags", JSON.stringify({ "metro:1001": "red", "county:501": "green", "metro:2001": "orange" }));
  localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { flag: "blue" } }));
});
await p.reload(); await p.waitForTimeout(1200);
if (process.env.DOC_SHOTS) await p.screenshot({path:process.env.DOC_SHOTS+"/startup.png"});
await p.tap(".face"); await p.waitForTimeout(300); // the first tap turns on sound
await p.tap('[data-act="live"]');
await p.waitForTimeout(Number(process.env.WAIT ?? 30000)); // let the queue fill
// Shoot when the playing call shows 0:01 of 0:03.
const atOne = async () => {
  for (let i = 0; i < 350; i++) {
    if (!(await p.getAttribute("#lcd","data-backlight")) && /0:01\s*\/\s*0:03/.test(await p.evaluate(() => document.querySelector(".face")?.textContent ?? ""))) return;
    await p.waitForTimeout(50);
  }
};
const shot = async (name) => { await p.waitForTimeout(3500); /* let color changes finish */ await atOne(); await p.screenshot({ path: `${out}/${name}` }); console.log("wrote", name); };
const night = async (on) => { await p.evaluate((on) => { localStorage.setItem("ts.night", JSON.stringify(on)); document.body.classList.toggle("night", on); }, on); };
const useLayout = async count => {
  await p.tap("#menuBtn");
  await p.selectOption("#quickLayout", `Default ${count} key`);
  await p.tap('[data-close="menuPanel"]');
  await p.waitForFunction(n => !history.state?.panel && document.querySelectorAll(".keys > .key").length === n, count);
};
await useLayout(20);
// Reserve mixed colors for Night mode only.
const keyStyle = style => p.evaluate(async style => {
  const {applyKeyStyle} = await import(document.querySelector('script[src*="app.js"]').src);
  applyKeyStyle(style);
}, style);
await keyStyle("mixed");
await night(true); await shot("night-mode.png"); await night(false);
await keyStyle("unlit");
await useLayout(12);
await p.waitForFunction(() => getComputedStyle(document.getElementById("toast")).opacity === "0");
await p.evaluate(async () => {
  const {scanner, rec, toggleBookmark} = await import(document.querySelector('script[src*="app.js"]').src);
  const e = rec.history.find(e => e.record.short_name === "metro" && e.record.talkgroup === 2001);
  const record = {...e.record, tone_patterns:[{pattern:"two_tone",tones:[781.25,875],origin:"frame",pos:0}]};
  toggleBookmark({...e, record});
  await new Promise(resolve => setTimeout(resolve, 4000));
  scanner.playSearchFrom([{...e, record}],0,{autoplay:false});
});
await p.waitForSelector('#lcd[data-backlight="green"]');
await p.waitForTimeout(1250);
await p.waitForSelector('#history .c-name [data-backlight="cyan"]');
await p.waitForSelector('#history .c-signal [data-backlight="green"]');
await p.screenshot({path:out+"/main.png"});
if (process.env.DOC_SHOTS) {
  for (const [id,name] of [["audioSpectrum","spectrum"],["spectrumBackground","spectrum-background"]]) {
    await p.evaluate(id=>document.getElementById(id).click(),id);
    await p.waitForFunction(()=>{
      const canvas=document.querySelector("#lcd canvas");
      return canvas?.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.some(v=>v);
    });
    await p.waitForTimeout(200);
    await p.screenshot({path:process.env.DOC_SHOTS+"/"+name+".png"});
  }
  await p.evaluate(()=>document.getElementById("audioSpectrum").click());
  await p.evaluate(()=>document.getElementById("hideKeys").click());
  await p.setViewportSize({width:915,height:412});
  await p.waitForSelector("body.landscape.hide-keys");
  await p.waitForTimeout(350);
  await p.screenshot({path:process.env.DOC_SHOTS+"/landscape-history.png"});
  await p.setViewportSize({width:412,height:915});
  await p.evaluate(()=>document.getElementById("hideKeys").click());
  await p.waitForSelector("body:not(.landscape):not(.hide-keys)");
  await p.tap("#queueBtn");
  await p.waitForSelector("#catchQueue");
  await p.screenshot({path:process.env.DOC_SHOTS+"/playback-queue.png"});
  await p.tap("#closeQueue");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.route("**/api/v1/problems", r=>r.fulfill({json:{problems:[]}}));
  await p.route("**/api/v1/storage",r=>r.fulfill({json:{calls:2864,retentionDays:30}}));
  await p.evaluate(async()=>{
    const {rec}=await import(document.querySelector('script[src*="app.js"]').src);
    rec.status={nowS:12862,callsConcluded:438,systems:[{shortName:"metro",activeCalls:2,recording:1,
      callsConcluded:348,sites:[{name:"North",controlChannelHz:851250000,good:985,bad:15}]}]};
    rec.sources=[{index:0,id:1,label:"Metro SDR",centerHz:851000000,rateHz:2000000,dropped:0}];
  });
  await p.tap("#recorderStatusBtn");
  await p.waitForFunction(()=>document.getElementById("recWarnings")?.textContent==="None reported");
  await p.screenshot({path:process.env.DOC_SHOTS+"/recorder-status.png"});
  await p.tap("#sheet [data-done]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.evaluate(async()=>{
    const app=await import(document.querySelector('script[src*="app.js"]').src);
    const e=app.scanner.display;
    app.scanner.display={...e,record:{...e.record,voice_mode:"p25",site:"North",
      clean_voice_pct:98.7,signal:-48.2,snr:19.1,noise:-67.3,lost_frames:6,
      errorList:[{pos:0,len:3,frames:150,bad_frames:2,error_count:15,lost_frames:6}]}};
    app.draw();
  });
  await p.tap("#qualityBtn");
  await p.tap(".dt-loss summary");
  await p.screenshot({path:process.env.DOC_SHOTS+"/recording-quality.png"});
  await p.tap("[data-close-quality]");
  await p.waitForFunction(()=>!history.state?.sheet);
}
await p.tap("#menuBtn");
await p.tap("#signalsBtn");
await p.check("#signalFlash");
await p.locator(".signal-color").first().tap();
await p.waitForTimeout(450);
await p.screenshot({path:out+"/signals.png"});
// Select Talkgroups with a scan list loaded and two talkgroups with alert tones.
await p.evaluate(() => {
  localStorage.setItem("ts.tgBacklights", JSON.stringify({"metro:2001":"cyan","county:501":"orange"}));
  localStorage.setItem("ts.alertTgs", JSON.stringify({ "metro:2001": "chirp", "county:501": "double" }));
  localStorage.setItem("ts.tgNames", JSON.stringify({ "metro:2002": "Fireground" })); // 1.2.0: a talkgroup of yours
  localStorage.setItem("ts.scanLists", JSON.stringify([{ name: "Fire & EMS", on: ["metro:2001", "metro:2002", "county:501"] }]));
  localStorage.setItem("ts.skipDuplicates", "true");
  localStorage.setItem("ts.preferredTgs", JSON.stringify(["metro:2001"]));
  localStorage.setItem("ts.scanListName", JSON.stringify("Fire & EMS"));
  localStorage.setItem("ts.only", JSON.stringify(["metro:2001", "metro:2002", "county:501"]));
});
await p.reload(); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300);
await p.tap('[data-act="select"]'); await p.waitForTimeout(800);
await p.tap('#tgSort [value="group"]');
await p.screenshot({ path: `${out}/select.png` }); console.log("wrote select.png");
if (process.env.DOC_SHOTS) {
  await p.tap('#tgSort [value="az"]');
  await p.tap("#tgGroupEdit");
  for (const id of [2001, 2002]) await p.tap(`[data-tg="metro:${id}"]`);
  await p.tap("#tgEdit");
  await p.tap('#sheet [data-tone="chirp"]');
  await p.tap('#sheet [data-flag="orange"]');
  await p.tap('#sheet [data-backlight="cyan"]');
  await p.waitForTimeout(400);
  await p.screenshot({path:process.env.DOC_SHOTS+"/group-edit.png"});
  await p.tap("#sheet [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.tap("#tgGroupEdit");
}
const fire = p.locator('.tg-btn[data-tg="metro:2001"]');
await fire.scrollIntoViewIfNeeded();
const bounds = await fire.boundingBox();
await p.mouse.move(bounds.x + 10, bounds.y + 10);
await p.mouse.down();
await p.waitForSelector(".sheet-tg");
await p.mouse.up();
await p.waitForTimeout(450);
if (!await p.isChecked("#preferTg")) throw Error("Expected a preferred talkgroup");
await p.screenshot({path:out+"/talkgroup.png"});
if (process.env.DOC_SHOTS) {
  await p.evaluate(() => { history.replaceState(null, ""); localStorage.setItem("ts.signalFlash", "false"); });
  await p.reload();
  await p.tap("#menuBtn");
  await p.tap("#layoutBtn");
  await p.selectOption("#layoutChoice","Default 16 key");
  await p.screenshot({path:process.env.DOC_SHOTS+"/button-layout.png"});
  await p.tap("#keyPaint");
  await p.screenshot({path:process.env.DOC_SHOTS+"/key-colors.png"});
  await p.tap('.paint-options button[value="cyan"]');
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.waitForFunction(() => getComputedStyle(document.getElementById("toast")).opacity === "0");
  await p.tap("#layoutCancel");
  await p.waitForFunction(()=>!history.state?.panel);
  await p.tap('[data-act="search"]');
  await p.waitForSelector('#results tr[data-i="2"]');
  await p.locator('#results tr[data-i="2"] td').nth(2).click({delay:800});
  await p.waitForSelector(".tg-search-actions");
  await p.screenshot({path:process.env.DOC_SHOTS+"/result-options.png"});
  await p.tap(".tg-search-actions [data-call-details]");
  await p.waitForSelector(".dt-actions");
  await p.waitForTimeout(500);
  await p.screenshot({path:process.env.DOC_SHOTS+"/call-details.png"});
  await p.tap("[data-avoid-options]");
  await p.screenshot({path:process.env.DOC_SHOTS+"/avoid-talkgroup.png"});
  await p.tap("#sheet [data-cancel]");
  await p.tap("[data-close-details]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.tap("#savedBtn");
  await p.waitForSelector("#sheetOrder .order-handle");
  await p.screenshot({path:process.env.DOC_SHOTS+"/saved-searches.png"});
  await p.tap("#closeSaved");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.tap("#filterToggle");
  await p.tap("#locationPick summary");
  await p.waitForSelector("#locationPick .voice-mode");
  await p.screenshot({path:process.env.DOC_SHOTS+"/voice-mode.png"});
  await p.tap("#searchPanel .panel-head h2");
  await p.selectOption('#searchForm [name="period"]', "43200");
  await p.tap("#tagPick summary");
  await p.tap("#tagPick [data-tab=signal]");
  await p.locator('#tagPick [name="signal"]').first().check();
  await p.waitForTimeout(800);
  await p.screenshot({path:process.env.DOC_SHOTS+"/search-signals.png"});
  await p.tap("#searchPanel .panel-head h2");
  await p.tap("#searchReset");
  await p.tap("#tgPick summary");
  await p.tap("#useEnabled");
  await p.tap("#tgPick .only-selected");
  await p.waitForFunction(() => getComputedStyle(document.getElementById("toast")).opacity === "0");
  await p.screenshot({path:process.env.DOC_SHOTS+"/search-talkgroups.png"});
  await p.tap("#searchPanel .panel-head h2");
  await p.tap("#searchReset");
  await p.waitForSelector('#results tr[data-i="4"]');
  await p.locator("#results .play-btn").nth(1).click({delay:800});
  await p.waitForSelector("#results tr.marked");
  await p.waitForTimeout(2300);
  await p.check('#searchForm [name="download"]');
  await p.locator(".download-pick").nth(0).tap();
  await p.locator(".download-pick").nth(2).tap();
  await p.waitForFunction(() => document.getElementById("downloadCalls").textContent === "DOWNLOAD (2)");
  await p.screenshot({path:process.env.DOC_SHOTS+"/search-downloads.png"});
  await p.evaluate(()=>history.replaceState(null, ""));
  await p.reload();
  await p.tap("#menuBtn");
  await p.locator("#skipDuplicatesOpt").evaluate(el => el.scrollIntoView({block:"center"}));
  await p.screenshot({path:process.env.DOC_SHOTS+"/duplicates.png"});
  await p.tap("#guideBtn");
  // Fit the entire shortcut table, including X and Esc.
  const shortcutTable = p.locator('#g-computer ~ table').first();
  const height = await shortcutTable.evaluate(t => Math.ceil(t.getBoundingClientRect().bottom - document.getElementById("g-computer").getBoundingClientRect().top + 140));
  await p.setViewportSize({width:412,height});
  await p.click('a[href="#g-computer"]');
  await p.waitForFunction(()=>document.getElementById("g-computer").getBoundingClientRect().top < 118);
  await p.waitForTimeout(300);
  await p.screenshot({path:process.env.DOC_SHOTS+"/shortcuts.png"});
  await p.setViewportSize({width:412,height:915});
  await p.fill("#guideFind","Transcribe plugin");
  await p.waitForSelector(".guide mark");
  await p.screenshot({path:process.env.DOC_SHOTS+"/guide-search.png"});
  await p.tap('[data-close="guidePanel"]');
  await p.tap("#audioOptionsBtn");
  await p.check("#highPass");
  await p.check("#lowPass");
  await p.screenshot({path:process.env.DOC_SHOTS+"/audio-filters.png"});
  await p.uncheck("#lowPass");
  await p.uncheck("#highPass");
  await p.tap('[data-close="audioPanel"]');
  await p.tap("#encryptionOptionsBtn");
  await p.screenshot({path:process.env.DOC_SHOTS+"/encrypted-calls.png"});
  await p.tap('[data-close="encryptionPanel"]');
  await p.tap("#displayOptionsBtn");
  await p.check("#showTranscripts");
  await p.check("#waitTranscripts");
  await p.check("#reverseHistory");
  await p.selectOption("#transcriptMin","0.5");
  await p.check("#audioSpectrum");
  await p.screenshot({path:process.env.DOC_SHOTS+"/display-options.png"});
  await p.locator(".display-fields").evaluate(el=>el.scrollIntoView({block:"start"}));
  await p.locator(".display-fields").screenshot({path:process.env.DOC_SHOTS+"/display-items.png"});
  await p.uncheck("#audioSpectrum");
  await p.tap('[data-close="displayPanel"]');
  await p.tap("#performanceBtn");
  await p.waitForSelector("#perfView");
  await p.selectOption("#perfMetric","elements");
  await p.screenshot({path:process.env.DOC_SHOTS+"/performance.png"});
  await p.tap("#perfView [data-cancel]");
  await p.waitForFunction(()=>!history.state?.sheet);
  await p.locator("#maxQueueSize").evaluate(el => el.scrollIntoView({block:"center"}));
  await p.screenshot({path:process.env.DOC_SHOTS+"/queue-limits.png"});
  await p.tap("#backupRestoreBtn");
  await p.screenshot({path:process.env.DOC_SHOTS+"/backup-restore.png"});
  await p.tap("#sheet [data-cancel]");
  await p.tap("#silentSearchBtn");
  await p.tap("#scanDay");
  await p.waitForSelector(".scan-warning");
  await p.screenshot({path:process.env.DOC_SHOTS+"/silent-scan.png"});
  await p.evaluate(()=>history.replaceState(null, ""));
  await p.setViewportSize({width:915,height:412});
  await p.reload();
  await p.waitForFunction(async () => {
    window.demo = await import(document.querySelector('script[src*="app.js"]').src);
    return demo.rec.history.some(e => e.record.short_name === "metro" && e.record.talkgroup === 2001);
  });
  await p.tap("#clock");
  await p.tap("#clock");
  await p.waitForSelector("body.lcd-only");
  await p.evaluate(() => {
    const {scanner, rec} = demo;
    const e = rec.history.find(e => e.record.short_name === "metro" && e.record.talkgroup === 2001);
    scanner.playSearchFrom([{...e,record:{...e.record,signals:["s7"]}}],0,{autoplay:false});
  });
  await p.waitForSelector('#lcd.lit[data-backlight="green"]');
  await p.waitForTimeout(1250);
  await p.screenshot({path:process.env.DOC_SHOTS+"/landscape.png"});
}
await ctx.close();
// The desktop layout: the scanner on the left, Search (Metro PD Dispatch ticked, with its patched
// calls: patches included by default) on the right, a patched call playing.
const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await d.goto(process.env.URL ?? "http://localhost:8099/"); await d.waitForTimeout(600);
await d.evaluate(() => { localStorage.setItem("ts.tgBacklights", JSON.stringify({"metro:1001":"yellow"})); localStorage.setItem("ts.tgFlags", JSON.stringify({ "metro:1001": "red" })); localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { flag: "blue" } })); }); // 1.2.2: flags in Search
await d.reload(); await d.waitForTimeout(1200);
await d.click(".face .lcd"); await d.waitForTimeout(300);
await d.click('[data-act="live"]'); await d.waitForTimeout(Number(process.env.WAIT ?? 30000) / 2);
await d.click('[data-act="search"]'); await d.waitForSelector('#results tr[data-i="4"]', { state: "attached", timeout: 15000 });
await d.click("#filterToggle"); await d.waitForTimeout(200);
await d.click("#locationPick summary"); await d.check('#locationPick [name="system"][value="metro"]'); await d.click("#searchPanel h2");
await d.waitForTimeout(800);
await d.click("#tgPick summary"); await d.click('#tgPick input[name="talkgroup"][value="1001"]'); await d.click("#searchPanel .panel-head h2"); await d.waitForTimeout(3000);
await d.click("#filterToggle"); await d.waitForTimeout(800);
await d.locator("#results tr[data-i]", { hasText: "Patch:" }).first().locator("button.play-btn").click(); await d.waitForTimeout(400);
for (let i = 0; i < 200 && !/0:01\s*\/\s*0:04/.test(await d.evaluate(() => document.querySelector(".face")?.textContent ?? "")); i++) await d.waitForTimeout(50);
await d.screenshot({ path: `${out}/desktop.png` }); console.log("wrote desktop.png");
if (process.env.DOC_SHOTS) {
  await d.evaluate(()=>document.activeElement.blur());
  await d.keyboard.press("h");
  await d.waitForSelector("#searchPanel",{state:"hidden"});
  await d.keyboard.press("k");
  await d.waitForSelector("body.display-above");
  await d.waitForTimeout(400);
  await d.screenshot({path:process.env.DOC_SHOTS+"/desktop-history.png"});
  await d.evaluate(async()=>{
    const {rec}=await import(document.querySelector('script[src*="app.js"]').src);
    rec.sources=[{index:0,id:1,label:"Metro SDR"}];
    rec.status={systems:[{sites:[{name:"North",controlChannelHz:850750000}]}]};
    rec.calls=[{freqHz:851250000,alphaTag:"Fire Dispatch"}];
  });
  await d.keyboard.press("r");
  await d.waitForSelector("#rfView");
  await d.evaluate(async()=>{
    const {rec}=await import(document.querySelector('script[src*="app.js"]').src);
    let seed=75;
    for(let t=0;t<240;t++){
      const bins=Array.from({length:512},(_,i)=>{
        seed=(seed*16807)%2147483647;
        const peak=x=>Math.exp(-((i-x)**2)/6);
        return -104+6*seed/2147483647+33*peak(192)+(t>156?45*peak(320):0)
          +(t<85?29*peak(104):0)+(t>66&&t<137?37*peak(404):0)+18*peak(60);
      });
      rec._emit("spectrum",{source:0,centerHz:851000000,rateHz:2000000,bins});
    }
  });
  await d.screenshot({path:process.env.DOC_SHOTS+"/rf-monitor.png"});
}
await b.close();
