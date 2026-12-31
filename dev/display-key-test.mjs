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
    await press("#layoutSave");
    await p.waitForSelector("#layoutEditor",{state:"hidden"});
    await p.reload();
    await p.waitForSelector(".keys "+key);
    assert(await p.locator(key).evaluate(btn=>{
      const [a,c]=btn.children;
      return a.offsetTop<c.offsetTop && btn.scrollHeight<=btn.clientHeight && btn.scrollWidth<=btn.clientWidth;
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
    assert.deepEqual(errors,[]);
    console.log("PASS Display Options key",width);
    await p.close();
  }
} finally {await b.close()}
