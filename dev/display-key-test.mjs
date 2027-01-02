import assert from "node:assert/strict";
import {chromium} from "playwright";
const b=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  for (const [width,height] of [[320,640],[640,320],[1440,900]]) {
    const mobile=width<1000;
    const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const press=id=>mobile?p.tap(id):p.click(id);
    const key='[data-act="displayOptions"]';
    await p.goto(process.env.URL ?? "http://localhost:8099/");
    await press("#menuBtn");
    await press("#layoutBtn");
    await p.selectOption("#layoutChoice","Default 20 key");
    await press("#extraKeys "+key);
    await press('.keys [data-act="keyBeep"]');
    const audio = '[data-act="audioFilters"]';
    await press("#extraKeys "+audio);
    await press('.keys [data-act="dayNight"]');
    if (!mobile) {
      await press('#extraKeys [data-act="unknown"]');
      await press('.keys [data-act="codes"]');
    }
    await press("#layoutSave");
    await p.waitForSelector("#layoutEditor",{state:"hidden"});
    await p.reload();
    await p.waitForSelector(".keys "+key);
    assert(await p.locator(key).evaluate(btn=>{
      const [a,c]=btn.children;
      return a.textContent==="DISPLAY" && c.matches("small.hold") && c.textContent==="RF Monitor" &&
        parseFloat(getComputedStyle(c).fontSize)<parseFloat(getComputedStyle(a).fontSize) &&
        a.offsetTop<c.offsetTop && btn.scrollHeight<=btn.clientHeight && btn.scrollWidth<=btn.clientWidth;
    }));
    await press(key);
    await p.waitForSelector("#displayPanel");
    assert(await p.isHidden("#menuPanel"));
    await p.uncheck("#displayClock");
    await press("#displayPanel .close");
    await p.waitForSelector("#displayPanel",{state:"hidden"});
    assert(await p.isHidden("#menuPanel") && await p.isHidden("#clock"));
    await press(key);
    await p.waitForSelector("#displayPanel");
    if (mobile) await p.goBack(); else await press(key);
    await p.waitForSelector("#displayPanel",{state:"hidden"});
    assert(await p.isHidden("#menuPanel"));
    const audioKey = p.locator(".keys "+audio);
    assert(await audioKey.evaluate(btn=>{
      const [a,b]=btn.children;
      return a.offsetTop<b.offsetTop && btn.scrollHeight<=btn.clientHeight && btn.scrollWidth<=btn.clientWidth;
    }));
    await press(audio);
    await p.waitForSelector("#audioPanel");
    assert(await p.isHidden("#menuPanel"));
    assert.equal(await p.innerText("#audioPanel h2"),"AUDIO FILTERS");
    await p.check("#highPass");
    await p.focus("#highPassHz");
    if (mobile) await p.goBack(); else await p.keyboard.press("Escape");
    await p.waitForSelector("#audioPanel",{state:"hidden"});
    assert(await p.isHidden("#menuPanel"));
    await press(audio);
    await p.waitForSelector("#audioPanel");
    assert(await p.isChecked("#highPass"));
    if (mobile) await press("#audioPanel .close"); else await press(audio);
    await p.waitForSelector("#audioPanel",{state:"hidden"});
    const holdAudio = async message => {
      if (mobile) {
        const cdp = await p.context().newCDPSession(p);
        const {x,y,width,height} = await audioKey.boundingBox();
        await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
        await p.waitForTimeout(750);
        await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await cdp.detach();
      } else await audioKey.click({delay:750});
      assert.equal(await p.innerText("#toast.show"),message);
      assert(await p.isHidden("#audioPanel"));
      assert.equal(await audioKey.locator(".hold").count(),0);
    };
    const cutoffs = async (highpass,lowpass) => {
      assert.deepEqual(await p.evaluate(async()=>{
        const {scanner}=await import(document.querySelector('script[src*="app.js"]').src);
        return scanner.player.cutoffs;
      }),{highpass,lowpass});
      assert.equal(await p.isChecked("#highPass"),!!highpass);
      assert.equal(await p.isChecked("#lowPass"),!!lowpass);
    };
    await holdAudio("Audio filters off");
    await cutoffs(0,0);
    await holdAudio("Audio filters restored");
    await cutoffs(150,0);
    if (!mobile) {
      // A pointer click on UNKNOWN also clicks the underlying checkbox.
      // Space must still pause and resume without activating UNKNOWN again.
      await p.waitForFunction(async()=>{
        window.app=await import(document.querySelector('script[src*="app.js"]').src);
        return app.rec.history.length>=3;
      });
      const state=()=>p.evaluate(()=>[app.scanner.paused,app.scanner.playUnknown]);
      await p.keyboard.press("Enter");
      await press('.keys [data-act="unknown"]');
      const [,unknown]=await state();
      for (const paused of [true,false]) {
        await p.keyboard.press("Space");
        assert.deepEqual(await state(),[paused,unknown]);
      }
      await p.keyboard.press("Tab");
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.press("Space");
      assert.deepEqual(await state(),[false,!unknown]);
      await p.evaluate(()=>{
        const s=app.scanner;
        s.played=app.rec.history.slice(0,3);
        s.playHistory(1);
      });
      for (const message of ["Audio filters off","Audio filters restored"]) {
        await holdAudio(message);
        await p.keyboard.press("Space");
        assert.equal((await state())[0],true);
        assert(await p.isHidden("#audioPanel"));
        await p.keyboard.press("Space");
        await p.keyboard.press("ArrowLeft");
        await p.keyboard.press("ArrowLeft");
        await p.waitForSelector('#history tr.now[data-i="2"]');
        await p.keyboard.press("ArrowRight");
        await p.waitForSelector('#history tr.now[data-i="1"]');
      }
      await press(audio);
      await p.waitForSelector("#audioPanel");
      const checkSpeed = async () => {
        await p.keyboard.press("ArrowUp");
        assert.equal(Number(await p.inputValue("#speedSlider")),1.2);
        await p.keyboard.press("ArrowDown");
        assert.equal(Number(await p.inputValue("#speedSlider")),1);
      };
      await checkSpeed();
      await p.keyboard.press("ArrowLeft");
      await p.keyboard.press("ArrowLeft");
      await p.waitForFunction(()=>app.scanner._replayIdx===2);
      await p.focus("#highPassHz");
      await p.keyboard.press("ArrowUp");
      assert.equal(Number(await p.inputValue("#speedSlider")),1);
      await p.keyboard.press("ArrowDown");
      await p.keyboard.press("ArrowRight");
      assert.equal(await p.inputValue("#highPassHz"),"175");
      assert.equal(await p.evaluate(()=>app.scanner._replayIdx),2);
      await p.click("#audioPanel h2");
      await p.keyboard.press("ArrowRight");
      await p.waitForFunction(()=>app.scanner._replayIdx===1);
      assert(await p.isVisible("#audioPanel"));
      await p.keyboard.press("Escape");
      await p.waitForSelector("#audioPanel",{state:"hidden"});
      await press('.keys [data-act="select"]');
      await p.waitForSelector("#selectPanel");
      await checkSpeed();
      await p.keyboard.press("ArrowLeft");
      await p.keyboard.press("ArrowLeft");
      await p.waitForFunction(()=>app.scanner._replayIdx===2);
      await p.fill("#tgFilter","Fire");
      await p.$eval("#tgFilter",el=>el.setSelectionRange(0,0));
      await p.keyboard.press("ArrowRight");
      assert.equal(await p.$eval("#tgFilter",el=>el.selectionStart),1);
      assert.equal(await p.evaluate(()=>app.scanner._replayIdx),2);
      await p.click("#selectPanel h2");
      await p.keyboard.press("ArrowRight");
      await p.waitForFunction(()=>app.scanner._replayIdx===1);
      assert(await p.isVisible("#selectPanel"));
      await p.keyboard.press("Escape");
      await p.waitForSelector("#selectPanel",{state:"hidden"});
      const close = async () => {
        await p.keyboard.press("Escape");
        await p.waitForSelector("#audioPanel",{state:"hidden"});
      };
      await press(audio);
      await p.fill("#highPassHz","225");
      await p.check("#lowPass");
      await p.fill("#lowPassHz","1900");
      await close();
      await holdAudio("Audio filters off");
      await cutoffs(0,0);
      await p.reload();
      await audioKey.waitFor();
      await holdAudio("Audio filters restored");
      await cutoffs(225,1900);
      await holdAudio("Audio filters off");
      await press(audio);
      await p.check("#lowPass");
      await close();
      await holdAudio("Audio filters off");
      await holdAudio("Audio filters restored");
      await cutoffs(0,1900);
      await holdAudio("Audio filters off");
      await press(audio);
      await press("#resetAudioFilters");
      await close();
      await holdAudio("No audio filters enabled");
      await cutoffs(0,0);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Display Options and Audio Filters keys",width);
    await p.close();
  }
} finally {await b.close()}
