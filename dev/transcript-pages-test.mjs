import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({viewport:{width:375,height:812}});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(process.env.URL || "http://localhost:8099/");
  await page.waitForSelector("#history tr");
  const check = await page.evaluate(async () => {
    const {scanner,draw,rec} = await import(document.querySelector('script[src*="app.js"]').src);
    const text = Array.from({length:64}, (_,i) => "Unit"+i).join(" ");
    const entry = {...rec.history[0],products:[{kind:"transcript", data:{text}}]};
    document.getElementById("showTranscripts").checked = true;
    scanner.display = entry;
    scanner.current = {entry,from:"replay",resumeAt:1};
    const rows = ["tgdesc","descNext"].map(id => document.getElementById(id));
    const seen = [];
    let clipped = false;
    for(let i=0; i<100; i++){
      scanner.current.resumeAt = 1+i/50;
      draw();
      const words = rows.map(el => el.textContent).join(" ").trim();
      if (words !== seen.at(-1)) seen.push(words);
      if (rows.some(el => el.scrollWidth > el.clientWidth)) clipped=true;
    }
    scanner.current = {entry,from:"replay",resumeAt:0};
    draw();
    const restart = rows.map(el => el.textContent).join(" ").trim() === seen[0];
    scanner.current.resumeAt = 1.5;
    draw();
    const mid = rows.map(el => el.textContent).join(" ");
    scanner.paused = true;
    draw();
    await new Promise(resolve => setTimeout(resolve, 600));
    const held = mid === rows.map(el => el.textContent).join(" ");
    scanner.paused = false;
    scanner.current.resumeAt = 2.9;
    draw();
    const resumed = rows.map(el => el.textContent).join(" ").trim() === seen.at(-1);
    for (const ending of ["OK", "OK now"]) {
      const short = {...entry,record:{...entry.record,call_length:10},
        products:[{kind:"transcript",data:{text:seen[0]+" "+ending}}]};
      scanner.display = short;
      scanner.current = {entry:short,from:"replay",resumeAt:0};
      const read = time => {
        scanner.current.resumeAt = time;
        draw();
        return rows.map(el => el.textContent).join(" ").trim();
      };
      if (read(0) !== seen[0] || read(7) !== seen[0] || read(9) !== ending)
        throw Error("Unexpected timing for short ending: "+ending);
    }
    return {count:seen.length, complete:seen.join(" ")===text,clipped,restart,held,resumed};
  });
  assert.ok(check.count > 2);
  assert.ok(check.held && check.resumed);
  assert.ok(check.complete && !check.clipped && check.restart,JSON.stringify(check));
  assert.deepEqual(errors,[]);
  console.log("PASS late transcript pages fit, finish before end and restart on replay",check);
} finally { await browser.close(); }
