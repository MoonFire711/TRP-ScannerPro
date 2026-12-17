import { chromium } from "playwright";
// 1.2.1: the display's frequency label is FREQ where the line has room, F where FREQ would cut off
// the frequency or the talk time (a 320-wide phone, a small phone held sideways); turning the
// phone switches it. Needs the mock recorder on 8099 (EVERY=3000).
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (n, c, i = "") => { console.log(c ? "PASS" : "FAIL", n, i); if (!c) process.exitCode = 1; };
const errs = [];
const st = (p) => p.evaluate(() => { const [f, t] = document.querySelector(".lcd-freq").children; return { label: document.getElementById("freqLabel").textContent, clipped: f.scrollWidth > f.clientWidth + 1 || t.scrollWidth > t.clientWidth + 1 }; });
try {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8099/"); await p.waitForTimeout(1000);
  await p.tap(".face"); await p.tap('[data-act="live"]');
  for (let i = 0; i < 40 && (await p.textContent("#freq")) === "0 Hz"; i++) await p.waitForTimeout(300);
  await p.tap('[data-act="pause"]'); await p.waitForTimeout(500); // keep the call on the display
  let s = await st(p);
  ok("412 wide: FREQ, nothing cut off", s.label === "FREQ" && !s.clipped, JSON.stringify(s));
  await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(800);
  s = await st(p);
  ok("320 wide: F, nothing cut off", s.label === "F" && !s.clipped, JSON.stringify(s));
  await p.setViewportSize({ width: 568, height: 320 }); await p.waitForTimeout(800);
  s = await st(p);
  ok("small phone sideways: F, nothing cut off", s.label === "F" && !s.clipped, JSON.stringify(s));
  await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(800);
  ok("back upright: FREQ again", (await st(p)).label === "FREQ");
  ok("no page errors", !errs.length, errs.join("; "));
} finally {
  await b.close();
}
