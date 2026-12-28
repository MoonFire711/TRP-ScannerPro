import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: {width: 390, height: 844} });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("ts.startupHistoryMin", "30");
    localStorage.setItem("ts.showTranscripts", "true");
    localStorage.setItem("ts.disabled", JSON.stringify(["county:501"]));
    navigator.canShare = () => true;
    navigator.share = async ({files}) => { window.shared = JSON.parse(await files[0].text()); };
    window.confirm = () => true;
  });
  await page.goto(process.env.URL || "http://localhost:8099/");
  await page.waitForSelector("#history tr[data-i]");
  const result = await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    const mod = name => import(new URL(name + ".js" + new URL(document.querySelector('script[src*="app.js"]').src).search, location.href));
    const {cols} = await mod("search");
    const {openDetails} = await mod("details");
    const {scanner, rec, draw} = app;
    const rows = scanner.historyRows;
    const idle = !scanner.current && !scanner.played.length && !scanner.queue.length;
    const entry = rows[0];
    cols.history = ["transcript"];
    scanner.display = entry;
    draw();
    openDetails(entry);
    const missing = document.querySelector("#callTranscript").hidden;
    rec._emit("product", {kind:"transcript", call:{path:entry.path}, data:{text:"Engine <7> ready"}});
    draw();
    const read = selector => document.querySelector(selector).textContent;

    return {idle, missing, ids: rows.map(e => e.record.talkgroup), lcd:read("#tgdesc"),
      row:read("#history .c-transcript"), details:read("#callTranscript div")};
  });
  assert.deepEqual(result, {idle:true, missing:true, ids:[2001,1001], lcd:"Engine <7> ready",
    row:"Engine <7> ready", details:"Engine <7> ready"});
  await page.goBack();
  await page.click("#menuBtn");
  await page.click("#backupRestoreBtn");
  await page.click("#shareSettingsBtn");
  await page.waitForFunction(() => window.shared?.settings?.startupHistoryMin === 30);
  await page.reload();
  await page.waitForSelector("#history tr[data-i]");
  await page.click('[data-act="search"]');
  await page.waitForSelector("#results tr[data-i]");
  const searchResult = await page.evaluate(async () => {
    const url = new URL(document.querySelector('script[src*="app.js"]').src);
    const {rec} = await import(url.href);
    const {cols, search, drawResults} = await import(new URL("search.js" + url.search, url).href);
    cols.still = cols.strip = ["transcript"];
    const [first, second] = search.rows;
    first.products = [{kind:"transcript", data:{text:"On scene"}}];
    drawResults();
    const rows = document.getElementById("results").rows;
    const button = rows[1].querySelector("button");
    rec._emit("product", {kind:"transcript", call:{path:second.path}, data:{text:"Clear <3>"}});
    return [rows[0].cells[1].textContent, rows[1].cells[1].textContent,
      rows[1].dataset.strip, button.isConnected];
  });
  assert.deepEqual(searchResult, ["On scene","Clear <3>","Clear &lt;3&gt;",true]);
  assert.deepEqual(errors, []);
  console.log("PASS startup selection, late transcript, settings attachment");
} finally { await browser.close(); }
