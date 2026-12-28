import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.routeWebSocket(/.*/, socket => {
    const server = socket.connectToServer();
    server.onMessage(raw => {
      if (typeof raw !== "string") return socket.send(raw);
      const msg = JSON.parse(raw);
      if (msg.type === "config") {
        msg.config.systems[0].signals = [{id:"a",name:"Station 7",pattern:"two_tone",tonesHz:[788.5,879],talkgroups:["2001"]},{id:"b",name:"Rescue 2"},{id:"c"}];
        msg.config.conventional = [{shortName:"fm",name:"County Fire",signals:[{id:"a",name:"West <Base>"}]}];
      }
      socket.send(JSON.stringify(msg));
    });
  });
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  const ready = () => p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await ready();
  const menu = async () => {
    await p.tap("#menuBtn");
    await p.tap("#unitsBtn + #signalsBtn");
    await p.waitForSelector("#signalsPanel");
  };
  const close = async id => {
    await p.tap('[data-close="' + id + '"]');
    await p.waitForSelector("#"+id, {state:"hidden"});
  };
  const shot = async name => {
    if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS + "/" + name + ".png"});
  };
  await menu();
  assert.equal(await p.isChecked("#signalFlash"),false);
  const pickers = p.locator("#signalList .signal-color");
  assert.equal(await pickers.count(),4);
  assert.equal(await p.locator("#signalList b").last().textContent(),"West <Base>");
  await pickers.nth(0).click();
  await p.click(`.signal-palette [data-backlight="red"]`);
  await pickers.nth(1).click();
  await p.click(`.signal-palette [data-backlight="purple"]`);
  await pickers.nth(3).click();
  await p.click(`.signal-palette [data-backlight="cyan"]`);
  await shot("signal-settings");
  await p.locator("#signalList .order-handle").first().press("ArrowDown");
  assert.equal(await pickers.first().textContent(),"Purple");
  await close("signalsPanel");
  await close("menuPanel");
  await p.evaluate(() => {
    const { scanner, setTgBacklight } = app;
    setTgBacklight("metro:2001","green");
    scanner.player.play = () => {};
    scanner.player.stop = () => 1;
    window.play = (signals,sys,tg) => {
      const record = {short_name:sys,talkgroup:tg,system_type:"p25",talkgroup_tag:"Fire Dispatch",
        talkgroup_group_tag:"Fire Dispatch",start_time:1770000000,call_length:8,freq:851012500,
        talkgroup_description:"Fire and rescue dispatch across the entire county and surrounding areas",
        signals, tone_patterns: signals.includes("a") ? [{pattern:"two_tone",tones:[781.25,875],pos:2,signals:["a"]}] : []};
      scanner.playSearchFrom([{path:"test",record}],0,{autoplay:false});
      scanner.player.dispatchEvent(new Event("playing"));
      app.draw();
    };
  });
  const play = (ids,sys="metro",tg=2001) => p.evaluate(args => window.play(...args), [ids,sys,tg]);
  const rowColor = () => p.locator("#history tr.now td").first().evaluate(el => getComputedStyle(el).backgroundColor);
  const tint = () => p.getAttribute("#lcd","data-backlight");
  await play([]);
  const greenRow = await rowColor();
  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  await p.check("#disableCustomBacklights");
  await p.check("#nightOpt");
  await close("displayPanel");
  await close("menuPanel");
  await play(["a"]);
  assert.equal(await tint(),null);
  assert.ok(await p.isVisible("body.night #lcd.lit"));
  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  await p.uncheck("#disableCustomBacklights");
  await p.uncheck("#nightOpt");
  await close("displayPanel");
  await close("menuPanel");
  await p.waitForSelector('#lcd[data-backlight="red"]');
  await play([]);
  const height = await p.locator("#lcd").evaluate(el => el.offsetHeight);
  assert.ok(await p.textContent("#descNext"));
  const description = await p.textContent("#descNext");
  await p.evaluate(() => {
    document.querySelector("#sleepMinutes").value = "65";
    document.querySelector("#sleepStart").click();
  });
  await p.waitForSelector("#sleepLine");
  assert.equal(await p.textContent("#sleepLine"),"Sleep 01:05:00");
  assert.ok(await p.isHidden("#descNext"));
  await play(["a"]);
  assert.ok(await p.isVisible("#signalLine"));
  assert.ok(await p.isHidden("#sleepLine"));
  await p.waitForFunction(()=>document.querySelector("#sleepLine").textContent==="Sleep 01:04:59");
  await play([]);
  assert.ok(await p.isVisible("#sleepLine"));
  assert.equal(await p.locator("#lcd").evaluate(el=>el.offsetHeight),height);
  await p.evaluate(()=>document.querySelector("#sleepCancel").click());
  await p.waitForSelector("#descNext");
  assert.equal(await p.textContent("#descNext"),description);
  console.log("PASS signal, sleep countdown and description priority");
  await play(["a","b","c","a"]);
  await p.waitForTimeout(1100);
  assert.equal(await p.locator("#lcd").evaluate(el => getComputedStyle(el).animationName), "none");
  assert.equal(await tint(),"red");
  assert.equal(await p.textContent("#signalNames"),"Station 7, Rescue 2");
  assert.equal(await p.textContent("#signalMore"),"+1");
  assert.equal(await p.locator("#lcd").evaluate(el => el.offsetHeight),height);
  assert.ok(await p.evaluate(() => getComputedStyle(document.querySelector("#signalLine svg")).stroke === getComputedStyle(document.querySelector("#clock")).color));
  await shot("signal-call");
  await p.tap("#signalLine");
  assert.ok(await p.isHidden("#sheet"));
  const lcd = await p.locator("#lcd").boundingBox();
  await p.mouse.move(lcd.x+24,lcd.y+36);
  await p.mouse.down();
  await p.waitForSelector("#sheet");
  await p.mouse.up();
  assert.equal(await p.locator("#sheet .dt-head").last().textContent(),"SIGNALS");
  assert.deepEqual(await p.locator(".dt-signal strong").allTextContents(),["Station 7","Rescue 2","c"]);
  assert.match(await p.locator(".dt-signal").first().textContent(),/0:02.*781.25 → 875 Hz/);
  await p.locator("[data-close-details]").scrollIntoViewIfNeeded();
  await shot("signal-details");
  await p.tap("[data-close-details]");
  await p.waitForFunction(() => !history.state?.sheet);
  // A recording made before any signal was configured, with only the measured tones.
  const oldCall = (tones = [781.25,875], origin = "frame") => p.evaluate(({tones, origin}) => {
    const record = {short_name:"metro", talkgroup:2001, start_time:1770000000, call_length:8,
      tone_patterns:[{pattern:"two_tone",tones,pos:3,origin}]};
    app.scanner.playSearchFrom([{path:"old",record}],0,{autoplay:false});
    app.scanner.player.dispatchEvent(new Event("playing"));
    app.draw();
  }, {tones, origin});
  await oldCall();
  await p.mouse.move(lcd.x+24,lcd.y+36);
  assert.equal(await p.textContent("#signalNames"),"Station 7");
  assert.equal(await tint(),"red");
  await p.mouse.down();
  await p.waitForSelector("#sheet");
  await p.mouse.up();
  assert.match(await p.locator(".dt-signal").textContent(),/Station 7.*0:03.*781.25 → 875 Hz/);
  await p.tap("[data-close-details]");
  await p.waitForFunction(() => !history.state?.sheet);
  await p.evaluate(() => {
    const sys = app.rec.config.systems[0];
    const defs = sys.signals;
    sys.signals = [];
    app.draw();
    if (!document.querySelector("#signalLine").hidden) throw Error("Stale signal");
    sys.signals = defs;
    app.draw();
  });
  assert.equal(await p.textContent("#signalNames"),"Station 7");
  await play(["missing","b","a"]);
  assert.equal(await tint(),"purple");
  const endCall = () => p.evaluate(() => {
    app.scanner.player.dispatchEvent(new Event("ended"));
    app.draw();
    if (app.scanner.current) throw Error("Expected idle scanner");
  });
  await endCall();
  assert.equal(await tint(),"purple");
  // The earlier tap on the signal line also starts the seven-second manual light.
  await p.waitForSelector('#lcd:not(.lit)[data-backlight="purple"]', {timeout: 8500});
  await play(["a"],"fm");
  assert.equal(await tint(),"cyan");
  assert.equal(await p.textContent("#signalNames"),"West <Base>");
  await play(["c"]);
  assert.equal(await tint(),"green");
  await menu();
  assert.equal(await p.isChecked("#signalDiagnostics"),false);
  await p.check("#signalDiagnostics");
  await p.check("#signalFlash");
  await p.goBack();
  await p.waitForSelector("#menuPanel");
  const disable = "#disableCustomBacklights";
  await p.tap("#displayOptionsBtn");
  assert.equal(await p.isChecked(disable), false);
  assert.ok(await p.evaluate(() => document.querySelector("#backlightOffOpt").parentElement.nextElementSibling
    .querySelector("input").id === "disableCustomBacklights"));
  await p.check(disable);
  await p.waitForSelector("#lcd:not([data-backlight])");
  await close("displayPanel");
  await p.click("#backupRestoreBtn");
  const [download] = await Promise.all([p.waitForEvent("download"),p.click("#backupBtn")]);
  await p.click("#sheet [data-cancel]");
  const file = await download.path();
  const settings = JSON.parse(fs.readFileSync(file)).settings;
  assert.equal(settings.disableCustomBacklights,true);
  assert.equal(settings.signalFlash,true);
  assert.equal(settings.signalDiagnostics,true);
  assert.equal(Object.keys(settings.signalBacklights).length,3);
  await close("menuPanel");
  await oldCall();
  assert.equal(await tint(),null);
  assert.notEqual(await rowColor(), greenRow);
  assert.equal(await p.textContent("#signalNames"),"Station 7");
  assert.equal(await p.locator("#lcd.signal-flash").count(),0);
  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  await p.uncheck(disable);
  await close("displayPanel");
  await close("menuPanel");
  await p.waitForSelector('#lcd[data-backlight="green"]');
  await oldCall();
  assert.equal(await tint(),"red");
  assert.equal(await rowColor(), "rgb(255, 115, 115)");
  const pulse = await p.locator("#lcd").evaluate(el => {
    const animation = el.getAnimations().find(a => a.animationName === "signal-flicker");
    const {duration, iterations} = animation.effect.getTiming();
    return {duration, iterations, levels: new Set(animation.effect.getKeyframes().map(k => k.filter)).size};
  });
  assert.deepEqual(pulse, {duration:250, iterations:12, levels:2});
  await p.waitForTimeout(2600);
  assert.equal(await tint(),"red");
  await p.waitForSelector('#lcd[data-backlight="green"]', {timeout:1100});
  assert.equal(await rowColor(), greenRow);
  assert.equal(await p.locator("#lcd").evaluate(el => getComputedStyle(el).animationName), "none");
  await p.evaluate(() => {
    app.scanner.togglePause();
    app.scanner.togglePause();
    app.scanner.player.dispatchEvent(new Event("playing"));
    app.draw();
  });
  assert.equal(await tint(),"green");
  await endCall();
  assert.equal(await tint(),"green");
  await play(["a"],"metro",2002);
  assert.equal(await tint(),"red");
  await p.waitForSelector("#lcd:not([data-backlight])");
  await play(["b"]);
  await endCall();
  await p.waitForSelector('#lcd:not(.lit):not(.signal-flash)[data-backlight="purple"]');
  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  await p.check(disable);
  await p.waitForSelector("#lcd:not([data-backlight]):not(.signal-flash)");
  await p.uncheck(disable);
  await close("displayPanel");
  await close("menuPanel");
  await play([]);
  assert.equal(await tint(),"green");
  assert.ok(await p.isHidden("#signalLine"));
  assert.ok(await p.textContent("#descNext"));
  const checkDetails = async expected => {
    await p.mouse.move(lcd.x+24,lcd.y+36);
    await p.mouse.down();
    await p.waitForSelector("#sheet");
    await p.mouse.up();
    assert.equal(await p.locator("#sheet .dt-head").last().textContent(),"SIGNAL DIAGNOSTICS");
    assert.match(await p.textContent("#sheet"),expected);
    await p.tap("[data-close-details]");
    await p.waitForFunction(() => !history.state?.sheet);
  };
  await checkDetails(/No saved tone patterns/);
  await oldCall([775,880],"audio");
  await checkDetails(/Station 7.*Difference -13.50 Hz.*Total tolerance ±11.83 Hz/);
  await p.evaluate(() => localStorage.clear());
  await p.tap("#menuBtn");
  p.once("dialog",dialog=>dialog.accept());
  await Promise.all([p.waitForEvent("load"),p.setInputFiles("#restoreFile",file)]);
  await ready();
  await menu();
  assert.equal(await p.isChecked("#signalFlash"),true);
  assert.equal(await p.isChecked("#signalDiagnostics"),true);
  assert.equal(await pickers.first().textContent(),"Purple");
  await p.locator(".signal-heading button").first().tap();
  assert.equal(await pickers.first().textContent(),"Red");
  await close("signalsPanel");
  await close("menuPanel");

  await p.tap("#menuBtn");
  await p.tap("#displayOptionsBtn");
  assert.equal(await p.isChecked(disable),true);
  await p.uncheck(disable);
  await close("displayPanel");
  await close("menuPanel");

  // After restore the real player is back. Check the flash on a mock recording.
  await p.setViewportSize({width:320,height:640});
  await p.tap(".face");
  await p.evaluate(async () => {
    const e = (await app.rec.queryCalls({limit:30})).entries.find(e => e.record.call_length >= 5);
    const record = {...e.record, short_name:"metro", talkgroup:2001, signals:["a","b","c"]};
    app.rec.config.systems[0].signals[0].name = "Long station name that will not fit beside the talkgroup ID";
    app.scanner.playSearchFrom([{...e, record}], 0, {autoplay:false});
  });
  await p.waitForSelector("#lcd.signal-flash");
  assert.equal(await p.textContent("#signalMore"),"+2");
  assert.ok(await p.evaluate(() => document.querySelector("#signalLine").getBoundingClientRect().right <=
    document.querySelector("#tgid").getBoundingClientRect().left));
  await p.waitForFunction(() => !document.querySelector("#lcd.signal-flash"));
  await p.waitForFunction(() => getComputedStyle(document.querySelector("#lcd")).backgroundColor === "rgb(101, 222, 139)");
  assert.deepEqual(errors,[]);
  console.log("PASS signal names, details, color priority, flash, navigation and backup/restore");
} finally { await browser.close(); }
