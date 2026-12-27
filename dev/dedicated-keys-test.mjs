import { chromium } from "playwright";
import assert from "node:assert/strict";

const b = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await b.newPage({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  const press = act => p.tap(`[data-act="${act}"]`);
  const hold = async act => {
    const r = await p.locator(`[data-act="${act}"]`).boundingBox();
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await p.mouse.down();
    await p.waitForTimeout(700);
    await p.mouse.up();
  };
  const labels = async (live,lighting) => {
    assert.equal(await p.isVisible("#blotterHint"),live);
    assert.equal(await p.isVisible("#orientHint"),live);
    for (const act of ["holdSys","holdTg"])
      assert.equal(await p.isVisible(`[data-act="${act}"] .hold`),lighting);
    assert(await p.isVisible("#orientLabel"));
  };
  const finish = () => p.waitForFunction(()=>!history.state?.panel);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.evaluate(()=>{
    localStorage.setItem("ts.blotterUrl",JSON.stringify("https://blotter.example.test/"));
    localStorage.setItem("ts.swapCodesBlotter","true");
  });
  await p.context().route("https://blotter.example.test/**",r=>r.fulfill({body:"Test"}));
  await p.reload();
  await p.waitForSelector("#ver:not(:empty)");
  await labels(true,true);
  await p.tap("#menuBtn");
  await p.tap("#layoutBtn");
  // Hints on unused keys follow the active keypad as soon as a replacement moves.
  for (const [replacement, keys] of [["guide",["settings"]],["codes",["orient"]],["dayNight",["holdSys","holdTg"]]]) {
    for (const act of keys) {
      if (await p.isVisible(`.keys [data-act="${act}"]`)) {
        await press(act);
        await p.tap("#emptyTarget");
      }
    }
    const checkHints = async visible => {
      for (const act of keys) {
        const key = p.locator(`#extraKeys [data-act="${act}"]`);
        assert(await key.isVisible());
        assert.equal(await key.locator(".hold").isVisible(),visible,act);
      }
    };
    await checkHints(true);
    await press(replacement); await p.tap("#addTarget");
    await checkHints(false);
    await press(replacement); await p.tap("#emptyTarget");
    await checkHints(true);
    await p.tap("#layoutDefault");
  }
  await press("codes"); await p.tap("#addTarget");
  await labels(false,true);
  await press("dayNight"); await p.tap("#addTarget");
  await labels(false,false);
  await press("keyColors"); await p.tap("#addTarget");
  await p.tap("#layoutSave");
  await finish();
  await p.reload();
  await p.waitForSelector('.keys [data-act="keyColors"]');
  await labels(false,false);
  assert(await p.isVisible("#codesHint"));
  assert.equal(await p.textContent("#codesLabel"),"BLOTTER");
  assert.equal(await p.textContent("#codesHint"),"Codes");
  const [tab] = await Promise.all([p.context().waitForEvent("page",{timeout:5000}),press("codes")]);
  await tab.waitForURL("https://blotter.example.test/");
  await tab.close();
  assert(await p.isHidden("#codesPanel"));
  await hold("codes");
  await p.waitForSelector("#codesPanel");
  assert.equal(p.context().pages().length,1);
  await p.tap('[data-close="codesPanel"]');
  await finish();
  const read = () => p.evaluate(async()=>{
    const {scanner} = await import(document.querySelector('script[src*="app.js"]').src);
    return [scanner.liveFeed,scanner.holdSys,scanner.holdTg,document.body.className,
      document.querySelector("#orientLabel").textContent,document.querySelector("#codesPanel").hidden];
  });
  const initial = await read();
  for (const act of ["live","holdSys","holdTg","orient"]) {
    await hold(act);
    assert.deepEqual(await read(),initial,act);
  }
  await press("live");
  assert.notEqual((await read())[0],initial[0]);
  await press("live");
  await press("keyColors");
  assert.equal(await p.getAttribute("#keyStyleOpt","value"),"orange");
  await press("keyColors");
  assert.equal(await p.getAttribute("#keyStyleOpt","value"),"green");
  await p.tap("#menuBtn");
  await p.fill("#blotterUrl","");
  await p.locator("#blotterUrl").blur();
  assert.equal(await p.textContent("#codesLabel"),"CODES");
  assert(await p.isHidden("#codesHint"));
  await p.fill("#blotterUrl","https://blotter.example.test/");
  await p.locator("#blotterUrl").blur();
  assert.equal(await p.textContent("#codesLabel"),"BLOTTER");
  await p.uncheck("#swapCodesBlotter");
  assert.equal(await p.textContent("#codesLabel"),"CODES");
  assert.equal(await p.textContent("#codesHint"),"Blotter");
  assert.match(await p.textContent("#blotterNote"),/Hold CODES/);
  await p.tap('[data-close="menuPanel"]');
  await finish();
  await labels(false,false);
  await hold("live");
  assert.equal(p.context().pages().length,1);
  await p.tap("#menuBtn");
  await p.tap("#layoutBtn");
  await p.tap("#layoutDefault");
  await labels(true,true);
  await p.tap("#layoutCancel");
  await finish();
  await labels(false,false);
  await p.tap("#menuBtn");
  await p.selectOption("#quickLayout","Default 12 key");
  await p.tap('[data-close="menuPanel"]');
  await finish();
  await labels(true,true);
  await hold("live");
  await p.waitForSelector("#codesPanel");
  assert.equal(await p.getAttribute("#keyStyleOpt","value"),"green");
  await p.tap('[data-close="codesPanel"]');
  await finish();
  await hold("holdSys");
  assert(await p.isChecked("#backlightOffOpt"));
  await hold("holdTg");
  assert(await p.isChecked("#nightOpt"));
  assert.deepEqual(errors,[]);
  console.log("PASS dedicated keys, disabled holds, taps, layout changes and restored holds");
} finally { await b.close(); }
