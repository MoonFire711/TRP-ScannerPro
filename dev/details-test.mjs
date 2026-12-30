// Run the mock with CYCLE=1 so the test radio belongs to Metro on every run.
import { chromium } from "playwright";
// 1.2.3: a history line held opens the recording's details: CALL, TALKGROUP, UNITS, SYSTEM and RECORDING QUALITY, in
// that order, with your name, tone and flag when set, each radio with the times it keyed up, and
// SEARCH THIS TALKGROUP, DOWNLOAD and CLOSE (SHARE on supported devices).
// The release after the hold plays nothing and presses nothing in the box; a double tap still plays.
// A radio tapped opens Search for that radio's calls; SEARCH THIS TALKGROUP for the talkgroup's.
// DOWNLOAD saves the audio; with the audio gone from the recorder, a toast says so.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const URL = process.env.URL ?? "http://localhost:8099/";
const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) process.exitCode = 1; };

const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.routeWebSocket(/.*/, socket => {
  const server = socket.connectToServer();
  server.onMessage(raw => {
    if (typeof raw !== "string") return socket.send(raw);
    const msg = JSON.parse(raw);
    if (msg.type === "config") msg.config.sources = [{id: 12, name: "North antenna"}];
    if (msg.type === "concluded") msg.entry.record.copies = [{source_id: 12}];
    socket.send(JSON.stringify(msg));
  });
});
await p.goto(URL);
await p.evaluate(() => {
  localStorage.clear();
  localStorage.setItem("ts.unitNames", JSON.stringify({ "metro:1234567": { name: "Engine 7", flag: "blue" } }));
});
await p.reload(); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300);
await p.tap('[data-act="live"]');
await p.waitForFunction(() => document.querySelectorAll("#history tr[data-i]").length >= 3, null, { timeout: 30000 });
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
// your name, tone and flag on the first line's talkgroup
const k = await p.evaluate(() => {
  const k = "metro:1001";
  localStorage.setItem("ts.tgNames", JSON.stringify({ [k]: "My Dispatch" }));
  return k;
});
const cdp = await ctx.newCDPSession(p);
const hold = async (sel) => {
  const [x, y] = await p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await p.waitForTimeout(900);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(400);
};
const playingBefore = await p.evaluate(() => document.querySelector("#history tr.now")?.dataset.i ?? null);
const rowRec = await p.evaluate(() => document.querySelector('#history tr[data-i="1"]').textContent);
await hold('#history tr[data-i="1"]');
ok("held line: the details box opens", await p.isVisible("#sheet"));
const heads = await p.$$eval("#sheetBody .dt-head", (x) => x.map((h) => h.textContent).join());
ok("sections in order: Call, Talkgroup, Units, System, Recording Quality", heads === "CALL,TALKGROUP,UNITS,SYSTEM,RECORDING QUALITY", heads);
const labels = await p.$$eval("#sheetBody .dt-row > span", (x) => x.map((s) => s.textContent));
for (const l of ["Date", "Start", "End", "Length", "Frequency", "Emergency", "Encrypted", "Number", "Alpha tag", "Tag", "Group", "Name", "Short name", "Site", "Type"]) ok(`shows ${l}`, labels.includes(l), labels.join("|"));
const source = await p.getAttribute("#sheetBody [data-bookmark]", "data-bookmark");
ok("recorder filename with actual WAV extension", await p.textContent("#callFilename") === source.split("/").pop()+".wav");
ok("file size at end of CALL", labels.slice(labels.indexOf("Number")-2,labels.indexOf("Number")).join() === "Audio file,File size" &&
  /^\d+(?:\.\d+)? (KB|MB)$/.test(await p.textContent("#callFilesize")));
ok("recording source in call details", /Radio sourceNorth antennaReceiver ID12/.test(await p.textContent("#sheetBody")));
ok("number with hex", /\(hex [0-9A-F]+\)/.test(await p.textContent("#sheetBody")));
const units = await p.$$eval("#sheetBody .dt-unit", (x) => x.map((u) => u.textContent.replace(/\s+/g, " ").trim()));
ok("units: each radio with its key-up times", units.length >= 1 && units.every((u) => /\d:\d\d/.test(u)), JSON.stringify(units));
ok("units: your name and flag shown", units.some((u) => /Engine 7/.test(u) && /your name/.test(u)) && !!(await p.$("#sheetBody .dt-unit .tflag.f-blue")), JSON.stringify(units));
const btns = await p.$$eval("#sheetBody .dt-actions button", (x) => x.map((b) => b.textContent));
ok("Call actions are grouped above CALL", btns.includes("AVOID Talkgroup") &&
  await p.isVisible(".dt-actions + .dt-head") && await p.locator(".dt-actions").evaluate(el=>el.scrollWidth<=el.clientWidth));
ok("buttons: SEARCH THIS TALKGROUP, DOWNLOAD, CLOSE; no replay", btns.includes("SEARCH THIS TALKGROUP") && btns.includes("DOWNLOAD") && btns.includes("CLOSE") && !btns.some((t) => /REPLAY|PLAY/.test(t)), btns.join("|"));
ok("the release played nothing", (await p.evaluate(() => document.querySelector("#history tr.now")?.dataset.i ?? null)) === playingBefore);
await p.tap("#sheetBody [data-close-details]"); await p.waitForTimeout(400);
ok("CLOSE closes it", !(await p.isVisible("#sheet")));

// your talkgroup name, tone and flag show when set
await p.evaluate(() => {
  localStorage.setItem("ts.alertTgs", JSON.stringify({ "metro:1001": "chirp" }));
  localStorage.setItem("ts.tgFlags", JSON.stringify({ "metro:1001": "red" }));
});
await p.reload(); await p.waitForTimeout(1200);
await p.tap(".face"); await p.waitForTimeout(300);
await p.tap('[data-act="live"]');
await p.waitForFunction(() => [...document.querySelectorAll("#history tr[data-i]")].some((t) => /My Dispatch/.test(t.textContent)), null, { timeout: 40000 });
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
const mine = await p.evaluate(() => [...document.querySelectorAll("#history tr[data-i]")].find((t) => /My Dispatch/.test(t.textContent)).dataset.i);
await hold(`#history tr[data-i="${mine}"]`);
const txt = await p.textContent("#sheetBody");
ok("your talkgroup name, alert tone and flag", /Your nameMy Dispatch/.test(txt) && /Alert toneChirp/.test(txt) && /FlagRed/.test(txt), txt.slice(0, 400));
ok("Call Details above the talkgroup name", (await p.textContent("#sheetTitle")) === "Call Details" &&
  (await p.textContent("#sheetBody > .dt-talkgroup:first-child")) === "My Dispatch");

// a radio: Search for its calls
const uid = await p.$eval("#sheetBody .dt-unit", (u) => u.dataset.unit);
await p.tap("#sheetBody .dt-unit"); await p.waitForTimeout(1500);
ok("a radio: Search opens", await p.isVisible("#searchPanel"));
ok("a radio: Search set to its ID", (await p.inputValue('#searchForm [name="unit"]')) === uid, uid);
await p.waitForFunction(() => document.querySelectorAll("#results tr[data-i]").length > 0, null, { timeout: 15000 }).catch(() => {});
ok("a radio: its calls found", (await p.$$("#results tr[data-i]")).length > 0);
await p.goBack(); await p.waitForTimeout(500);

// SEARCH THIS TALKGROUP
await hold(`#history tr[data-i="${mine}"]`);
await p.tap("#sheetBody [data-search-tg]"); await p.waitForTimeout(1500);
const ticked = await p.$$eval('#tgPick input[name="talkgroup"]:checked', (x) => x.map((c) => c.value));
ok("SEARCH THIS TALKGROUP: only that talkgroup ticked, unit cleared", ticked.join() === "1001" && (await p.inputValue('#searchForm [name="unit"]')) === "", ticked.join());
ok("SEARCH THIS TALKGROUP: Search open", await p.isVisible("#searchPanel"));
await p.goBack(); await p.waitForTimeout(500);

// a double tap still plays the line
await p.tap('#history tr[data-i="0"]'); await p.waitForTimeout(100); await p.tap('#history tr[data-i="0"]'); await p.waitForTimeout(600);
ok("double tap still plays", await p.evaluate(() => !!document.querySelector("#history tr.now")));
ok("no page errors", errs.length === 0, errs.join(" | "));
await ctx.close();

// A computer: DOWNLOAD saves the audio; gone from the recorder, a toast says so.
const dctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
const d = await dctx.newPage();
await d.goto(URL); await d.waitForTimeout(1200);
await d.click(".face"); await d.click('[data-act="live"]');
await d.waitForFunction(() => document.querySelectorAll("#history tr[data-i]").length >= 2, null, { timeout: 30000 });
await d.click('[data-act="live"]'); await d.waitForTimeout(300);
const box = await d.$('#history tr[data-i="1"]'); const r = await box.boundingBox();
await d.mouse.move(r.x + 30, r.y + r.height / 2); await d.mouse.down(); await d.waitForTimeout(900); await d.mouse.up(); await d.waitForTimeout(300);
ok("computer: mouse held opens the box", await d.isVisible("#sheet"));
const [dl] = await Promise.all([d.waitForEvent("download", { timeout: 8000 }).catch(() => null), d.click("#sheetBody [data-download]")]);
ok("DOWNLOAD saves the audio", !!dl && /^metro|county/.test(dl.suggestedFilename()) && /\.wav$/.test(dl.suggestedFilename()), dl?.suggestedFilename());
await d.route("**/calls/**", (rt) => rt.fulfill({ status: 404, body: "nf" }));
await d.click("#sheetBody [data-close-details]"); await d.waitForTimeout(300);
await d.mouse.move(r.x + 30, r.y + r.height / 2); await d.mouse.down(); await d.waitForTimeout(900); await d.mouse.up(); await d.waitForTimeout(300);
await d.click("#sheetBody [data-download]"); await d.waitForTimeout(800);
ok("audio gone: a toast says so", /could not provide this call's audio/.test(await d.textContent("body")));
await b.close();
