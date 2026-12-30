import { chromium } from "playwright"; // npm install playwright
// Menu > USER'S GUIDE: opens a scrollable page; ✕ and back both return to the Menu; contents links scroll.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport:{width:412,height:915}, isMobile:true, hasTouch:true, deviceScaleFactor:2 })).newPage();
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
const ok = (name, cond, info="") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
const shown = (id) => p.$eval("#" + id, (e) => !e.hidden);
await p.goto(process.env.URL ?? "http://localhost:8099/"); await p.waitForTimeout(1000);
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.click("#guideBtn"); await p.waitForTimeout(300);
ok("guide open, menu hidden", (await shown("guidePanel")) && !(await shown("menuPanel")));
if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/guide-top.png" });
const sc = await p.$eval("#guidePanel .panel-body", (e) => ({ h: e.scrollHeight, c: e.clientHeight }));
ok("guide scrolls", sc.h > sc.c * 2, JSON.stringify(sc));
const links = await p.$$eval(".guide-toc a", as => as.map(a => a.hash.slice(1)));
const headings = await p.$$eval("#guidePanel h3[id]", hs => hs.map(h => h.id));
ok("contents match section order", links.length > 0 && links.join() === headings.join());
const buttons = await p.$$eval(".keys .key", keys => keys.map(k => [...k.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim()));
const keyGuide = await p.$$eval(".guide-keys dt", entries => entries.map(e => e.textContent.trim()));
ok("guide matches the default keypad", buttons.length === 12 && buttons.every((name, i) => keyGuide[i] === name));
await p.click('#guidePanel a[href="#g-lights"]');
// Smooth scrolling takes longer when the destination is farther down the page.
await p.waitForFunction(() => document.getElementById("g-lights").getBoundingClientRect().top < 120, null, { timeout: 5000 });
const top = await p.$eval("#g-lights", (e) => e.getBoundingClientRect().top);
ok("contents link scrolls to Lights", top < 120, String(top));
ok("address unchanged", !(await p.evaluate(() => location.hash)));
for (const width of [320,412,1440]) {
  await p.setViewportSize({width,height:915});
  ok("tables fit at "+width, await p.evaluate(()=>{
    const tables=[...document.querySelectorAll(".guide table")];
    return tables.length===4 && tables.every(t=>t.offsetWidth<=t.parentElement.clientWidth && t.scrollWidth<=t.clientWidth+1);
  }));
}
await p.setViewportSize({width:412,height:915});
await p.fill("#guideFind","Go back one level");
ok("shortcut table is searchable", await p.isVisible('.guide-reference td mark'));
await p.fill("#guideFind","PLAYBACK");
const first = await p.innerText("#guideMatches");
ok("first match", /^1\/\d+$/.test(first));
await p.click("#guidePrev");
const total = first.split("/")[1];
ok("previous wraps", await p.innerText("#guideMatches") === total+"/"+total);
await p.click("#guideNext");
ok("next wraps", await p.innerText("#guideMatches") === first);
await p.fill("#guideFind","Open BACKUP/RESTORE");
ok("match across bold text", await p.locator(".guide mark").count() === 2);
ok("match in view", await p.$eval(".guide mark",el=>{
  const box=el.getBoundingClientRect(), body=el.closest(".guide").getBoundingClientRect();
  return box.top>=body.top && box.bottom<=body.bottom;
}));
// Simulate a keyboard that shrinks the visual viewport, then pans it during typing.
await p.evaluate(() => {
  Object.defineProperty(visualViewport,"height",{configurable:true,value:365});
  visualViewport.dispatchEvent(new Event("resize"));
});
await p.fill("#guideFind","scannerpro-backup.txt");
await p.evaluate(() => {
  Object.defineProperty(visualViewport,"offsetTop",{configurable:true,value:135});
  visualViewport.dispatchEvent(new Event("scroll"));
});
ok("keyboard keeps field and match visible", await p.evaluate(() => {
  const input = document.querySelector("#guideFind");
  const hit = document.querySelector(".guide mark").getBoundingClientRect();
  const field = input.getBoundingClientRect();
  return document.activeElement===input && field.top>=135 && hit.top>field.bottom && hit.bottom<=500;
}));
await p.evaluate(() => {
  delete visualViewport.height;
  delete visualViewport.offsetTop;
  visualViewport.dispatchEvent(new Event("resize"));
});
await p.fill("#guideFind","[no match]");
ok("no matches", await p.isDisabled("#guideNext") && await p.innerText("#guideMatches")==="No matches");
if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/guide-lights.png" });
await p.click('[data-close="guidePanel"]'); await p.waitForTimeout(400);
ok("✕ returns to the Menu", (await shown("menuPanel")) && !(await shown("guidePanel")));
await p.click("#guideBtn"); await p.waitForTimeout(300);
ok("opens again at the top", (await p.$eval("#guidePanel .panel-body", (e) => e.scrollTop)) === 0);
await p.goBack(); await p.waitForTimeout(400);
ok("back returns to the Menu", (await shown("menuPanel")) && !(await shown("guidePanel")));
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(400);
ok("closing the Menu goes to the main screen", !(await shown("menuPanel")) && !(await shown("guidePanel")));
await p.click("#menuBtn"); await p.waitForTimeout(300); await p.click("#guideBtn"); await p.waitForTimeout(300);
await p.goBack(); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
ok("back twice: guide, then Menu closed", !(await shown("menuPanel")) && !(await shown("guidePanel")));
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
