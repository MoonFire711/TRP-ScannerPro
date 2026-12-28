// Local mock. Verify diagnostics from held Search rows and both ways back.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(async()=>{
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected && app.rec.history.length;
  });
  await p.evaluate(()=>{
    const rec = app.rec;
    rec.config.systems.find(s=>s.shortName==="metro").signals = [
      {id:"EMS",name:"EMS <East>",pattern:"two_tone",tonesHz:[788.5,879],extraTolerancePct:0.1},
      {id:"Pager",name:"Pager",pattern:"long",tonesHz:[660]}
    ];
    const pattern = {pattern:"two_tone",tones:[781.25,895],origin:"audio",pos:2.45,len:3.96,
      lengths:[0.98,2.98],format:"Quick Call II",src:1234567};
    // Supply the transcript so its separate lookup doesn't affect signal query counts.
    const record = {...rec.history[0].record,products:[{kind:"transcript",data:{text:"Test"}}],short_name:"metro",talkgroup:2001,signals:["legacy"],
      tones:[{type:"tone",value:"781.25",origin:"frame",level:-12,src:1234567,len:0.98,pos:2.45}]};
    const entries = [
      {path:"metro/page",record:{...record,tone_patterns:[pattern,{...pattern,origin:"frame",pos:10},
        {pattern:"beep",tones:[659.87],lengths:[0.98],len:0.98,pos:15,origin:"audio"}]}},
      {path:"metro/raw",record:{...record,tone_patterns:[]}}
    ];
    window.queries = [];
    rec.queryCalls = async q=>{queries.push(q);return {entries};};
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.copied=text;}}});
  });
  const open = async path=>{
    await p.locator('#results tr[data-path="metro/'+path+'"] td').nth(2).click({delay:750});
    await p.tap("#sheet [data-call-details]");
    await p.waitForSelector('#sheet [data-bookmark="metro/'+path+'"]');
  };
  const back = async gesture=>{
    if (gesture) await p.goBack();
    else await p.tap("[data-close-details]");
    await p.waitForFunction(()=>!history.state?.sheet);
    assert.ok(await p.isVisible("#results"));
    assert.equal(await p.locator("#results tr[data-path]").count(),2);
  };
  await p.tap('[data-act="search"]');
  await open("page");
  assert.equal(await p.locator(".signal-report").count(),0);
  const initial = await p.evaluate(()=>queries);
  await back(false);
  await p.evaluate(()=>document.querySelector("#signalDiagnostics").checked=true);
  await open("page");
  const cards = p.locator(".diag-card");
  assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(n=>n.open)),[true,false,false,false]);
  assert.match(await cards.first().innerText(),/Near match/);
  assert.ok(await cards.first().evaluate(n=>n.scrollWidth<=n.clientWidth));
  await p.tap("[data-copy-diag]");
  await p.waitForFunction(()=>window.copied);
  const text = await p.evaluate(()=>copied);
  for (const s of ["TGID 2001","Recorder match · legacy","00:02.45","Quick Call II","1234567",
      "781.25 Hz","895 Hz","Tone A ✓ Pass","Tone B ✕ Fail","Minimum extra needed 0.33%",
      "Current match EMS <East>","Current match Pager","at least 0.85 s","Digital frame","-12 dBm0","2.98 s"]) assert.ok(text.includes(s),s);
  await back(true);
  await open("raw");
  assert.match(await p.innerText(".signal-report"),/Individual tones were saved.*no tone patterns/);
  await p.evaluate(()=>navigator.clipboard.writeText=async()=>{throw Error("denied");});
  await p.tap("[data-copy-diag]");
  assert.match(await p.inputValue(".signal-report textarea"),/781.25 Hz/);
  await back(false);
  assert.deepEqual(await p.evaluate(()=>queries),initial);
  assert.deepEqual(errors,[]);
  console.log("PASS held Search details, mobile report, clipboard, manual copy, Back and Close");
} finally {
  await browser.close();
}
