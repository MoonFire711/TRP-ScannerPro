import { chromium } from "playwright";
import assert from "node:assert/strict";

// Run against the same mock recorder as display-names-test.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(process.env.URL || "http://localhost:8099/");
  await p.waitForFunction(() => document.querySelector("#ver").textContent);
  const show = (description, tg = 65535) => p.evaluate(async ({description,tg}) => {
    const {scanner, draw} = await import(document.querySelector('script[src*="app.js"]').src);
    scanner.display = {path:"example",record:{short_name:"metro",talkgroup:tg,start_time:1770000000,
      call_length:12,talkgroup_description:description,srcList:[{src:1234567,tag:"Engine 7",pos:0}]}};
    draw();
  }, {description,tg});
  const read = () => p.evaluate(() => {
    const el = id => document.getElementById(id);
    const rect = id => el(id).getBoundingClientRect();
    const rows = [el("tgdesc"),el("descNext")];
    return {
      lines: rows.map(row => row.textContent),
      fits: rows.every(row => row.scrollWidth <= row.clientWidth && !row.getAnimations().length) &&
        rect("descNext").right <= el("tgid").parentElement.getBoundingClientRect().left + 1,
      height: rect("lcd").height
    };
  });
  const text = "Station alerting and dispatch for all Metro fire and rescue units responding to emergency calls across the county";
  assert.deepEqual((await read()).lines, ["",""]);
  for (const width of [320,360,390,430]) {
    await p.setViewportSize({width,height:844});
    await p.waitForTimeout(300);
    await show("Fire dispatch");
    const short = await read();
    assert.deepEqual(short.lines, ["Fire dispatch",""]);
    await show(text);
    const long = await read();
    const [first,second] = long.lines;
    assert.ok(long.fits && first && second.endsWith("..."), JSON.stringify(long));
    const prefix = first + " " + second.slice(0,-3);
    assert.ok(text.startsWith(prefix + " "));
    assert.equal(long.height,short.height);
    await show(prefix);
    assert.deepEqual((await read()).lines,[first,second.slice(0,-3)]);
    await show(text,7);
    assert.ok((await read()).fits);
    console.log("PASS two fixed rows, whole words, ellipsis and changing TGID at",width);
  }
  await show(text);
  const before = await read();
  await p.waitForTimeout(4200);
  assert.deepEqual(await read(),before);
  const box = await p.locator("#tgdesc").boundingBox();
  await p.mouse.move(box.x+10,box.y+5);
  await p.mouse.down();
  await p.waitForTimeout(750);
  await p.mouse.up();
  assert.ok(await p.isVisible("#sheet"));
  assert.ok((await p.textContent("#sheetBody")).includes(text));
  assert.deepEqual(errors,[]);
  console.log("PASS stationary description and full text in Call Details");
} finally { await browser.close(); }
