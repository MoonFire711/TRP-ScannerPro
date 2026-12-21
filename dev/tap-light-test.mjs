import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const portrait = { width: 412, height: 915 };
const landscape = { width: 915, height: 412 };
async function check(mode) {
  const initial = mode === "landscape" ? landscape : portrait;
  const p = await browser.newPage({ viewport: initial, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36" });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(4000);
  await p.addInitScript(mode => {
    localStorage.setItem("ts.fullscreen", "false");
    localStorage.setItem("ts.orient2", JSON.stringify(mode));
    localStorage.setItem("ts.backlightOff", JSON.stringify(mode !== "portrait"));
    localStorage.setItem("ts.keysLocked", JSON.stringify(mode === "auto"));
    window.locks = [];
    screen.orientation.lock = async value => { locks.push(value); };
  }, mode);
  await p.goto(process.env.URL ?? "http://localhost:8099/");
  await p.waitForFunction(() => document.querySelector("#ver").textContent);
  const toggle = async () => { await p.tap("#clock"); await p.tap("#clock"); };
  assert(await p.isVisible("#lcd:not(.lit)"));
  await p.tap("#clock");
  await p.waitForSelector("#lcd.lit");
  const start = Date.now();
  await p.waitForTimeout(6400);
  assert(await p.isVisible("#lcd.lit"));
  await p.waitForSelector("#lcd:not(.lit)", { timeout: 1500 });
  assert(Math.abs(Date.now() - start - 7000) < 500);
  await toggle();
  await p.waitForSelector("body.lcd-only");
  assert.equal(await p.evaluate(() => locks.at(-1)), "landscape");
  await p.setViewportSize(landscape);
  await p.waitForSelector("body.lcd-only:not(.lcd-sideways)");
  await p.waitForTimeout(450);
  assert(await p.isVisible("#lcd:not(.lit)"));
  if (mode === "auto") await p.evaluate(() => history.back());
  else await toggle();
  await p.waitForSelector("body:not(.lcd-only)");
  assert.equal(await p.evaluate(() => locks.at(-1)), mode === "auto" ? "any" : mode);
  await p.setViewportSize(initial);
  await p.waitForSelector(initial === portrait ? "body:not(.landscape)" : "body.landscape");
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.orient2")), JSON.stringify(mode));
  assert.equal(await p.evaluate(() => localStorage.getItem("ts.backlightOff")), JSON.stringify(mode !== "portrait"));
  assert.deepEqual(errors, []);
  console.log("PASS", mode, "seven-second light, landscape toggle and rotation restoration");
}
try {
  await Promise.all(["portrait", "landscape", "auto"].map(check));
} finally {
  await browser.close();
}
