import { chromium } from "playwright";
// Volume steps are even to the ear (2.5 dB each below full, 0 silent), the call audio's gain follows
// them, and the key beeps follow the same volume: quieter as it goes down, none at 0.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };
await p.addInitScript(() => {
  // Record every beep: the gain each oscillator is played at.
  window.__beeps = [];
  const AC = window.AudioContext;
  const cg = AC.prototype.createGain;
  AC.prototype.createGain = function () { const g = cg.call(this); const c = g.connect.bind(g); g.connect = (d, ...r) => { if (d === this.destination && g.__beep) window.__beeps.push(g.gain.value); return c(d, ...r); }; return g; };
  const co = AC.prototype.createOscillator;
  AC.prototype.createOscillator = function () { const o = co.call(this); const c = o.connect.bind(o); o.connect = (g, ...r) => { g.__beep = true; return c(g, ...r); }; return o; };
});
await p.goto(process.env.URL ?? "http://localhost:8099/");
await p.evaluate(() => localStorage.setItem("ts.vol", "15")); await p.reload(); await p.waitForTimeout(800);
await p.tap(".face"); await p.waitForTimeout(300);
const beepsNow = () => p.evaluate(() => window.__beeps.splice(0));
await beepsNow();
const rows = [];
for (let v = 15; v >= 0; v--) {
  if (v < 15) { await p.tap('[data-act="volDown"]'); await p.waitForTimeout(250); }
  const bs = await beepsNow();
  rows.push({ v, beep: bs.at(-1) ?? null });
}
console.log(rows.map((r) => `${r.v}:${r.beep === null ? "none" : r.beep.toFixed(4)}`).join("  "));
const db = (x) => 20 * Math.log10(x);
ok("beeps get quieter every step", rows.slice(1, 15).every((r, i) => r.beep !== null && r.beep < (rows[i].beep ?? 1)));
ok("about 2.5 dB per step", rows.slice(1, 15).every((r, i) => i === 0 || Math.abs(db(rows[i].beep) - db(r.beep) - 2.5) < 0.2));
ok("volume 1 is quiet (about -35 dB)", Math.abs(db(rows[14].beep / 0.04) + 35) < 0.5, db(rows[14].beep / 0.04).toFixed(1));
ok("no beep at volume 0", rows[15].beep === null);
await p.tap('[data-act="volUp"]'); await p.waitForTimeout(250);
ok("beep comes back at volume 1", (await beepsNow()).length > 0);
ok("no page errors", !errs.length, errs.join("; "));
await b.close();
