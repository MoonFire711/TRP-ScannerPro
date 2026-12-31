import { chromium } from "playwright";
import fs from "node:fs";
// 1.2.2 flags, against the mock (EVERY=4000):
// - Select TG: a held line's box has FLAG (Off + 8 colors, each with its flag); a pick is saved at
//   once and marked; Off removes it.
// - The unit box (unit name tapped): FLAG saved with the name on SAVE, not on CANCEL; CLEAR removes it.
// - The display: a flag before the talkgroup name and the unit name, in the display's own ink (no
//   color), still; none for calls that aren't flagged.
// - The history: a colored flag before a flagged talkgroup's name; Unit names with each radio's
//   flag, any radio with no name shown by its ID. Rows aren't rewritten on every redraw.
// - Search: the still line and the playing line's scrolling strip carry the colored flags; the text
//   of the cells is unchanged.
// - The former Status column shows emergencies only; tgFlags is in the backup.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, acceptDownloads: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let bad = 0; const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) bad++; };
const URL = process.env.URL ?? "http://localhost:8099/";
const SHOTS = process.env.SHOTS; // a folder for screenshots, if set
const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
const ls = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(`ts.${k}`) ?? "null"), k);
const hold = async (sel, ms = 900) => { await p.locator(sel).first().scrollIntoViewIfNeeded(); const bx = await p.locator(sel).first().boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const sheetOpen = () => p.evaluate(() => !document.getElementById("sheet").hidden);

// ---- Select TG: the talkgroup box ----
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
const K = "metro:1001";
await hold(`.tg-btn[data-tg="${K}"]`);
ok("talkgroup box open", await sheetOpen());
const choices = await p.$$eval("#sheet [data-flag]", (x) => x.map((b) => [b.dataset.flag, b.textContent.trim(), !!b.querySelector(".tflag")]));
ok("FLAG: Off and 8 colors, each color with its flag", choices.length === 9 && choices[0][0] === "" && choices[0][1] === "Off" && !choices[0][2] && choices.slice(1).every((c) => c[2]), JSON.stringify(choices));
ok("FLAG: Off marked at first", await p.evaluate(() => document.querySelector('#sheet [data-flag=""]').classList.contains("on")));
ok("FLAG below ALERT TONE", await p.evaluate(() => { const f = [...document.querySelectorAll("#sheet .field")].map((x) => x.textContent); return f.indexOf("FLAG") > f.indexOf("ALERT TONE") && f.indexOf("ALERT TONE") >= 0; }));
await p.click('#sheet [data-flag="green"]'); await p.waitForTimeout(150);
ok("green: marked, kept only with SAVE (1.2.3)", !(await ls("tgFlags"))?.[K] && await p.evaluate(() => document.querySelector('#sheet [data-flag="green"]').classList.contains("on")));
await p.click('#sheet [data-flag="red"]'); await p.waitForTimeout(150);
await p.click("#sheet [data-save]"); await p.waitForTimeout(300); await hold(`.tg-btn[data-tg="${K}"]`);
ok("red: saved and marked", (await ls("tgFlags"))?.[K] === "red" && await p.evaluate(() => document.querySelector('#sheet [data-flag="red"]').classList.contains("on") && !document.querySelector('#sheet [data-flag="green"]').classList.contains("on")));
ok("no tone set by a flag", !(await ls("alertTgs"))?.[K]);
await shot("tg-box");
await p.click("#sheet [data-cancel]"); await p.waitForTimeout(300); await shot("select-tg"); await hold(`.tg-btn[data-tg="${K}"]`);
await p.click("#sheet [data-cancel]"); await p.waitForTimeout(300);
ok("Select TG line: flag icon only, in its color", await p.evaluate((k) => { const m = document.querySelector(`.tg-btn[data-tg="${k}"] .flagmark`); return !!m && m.textContent === "" && !!m.querySelector(".tflag.f-red"); }, K));
await hold(`.tg-btn[data-tg="metro:1002"]`);
await p.click('#sheet [data-flag="cyan"]'); await p.click("#sheet [data-save]"); await p.waitForTimeout(300); await hold(`.tg-btn[data-tg="metro:1002"]`);
await p.click('#sheet [data-flag=""]'); await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
ok("Off removes it", !(await ls("tgFlags"))?.["metro:1002"] && (await ls("tgFlags"))?.[K] === "red");
ok("Select TG line: no flag mark once Off", await p.evaluate(() => !document.querySelector('.tg-btn[data-tg="metro:1002"] .flagmark') && !!document.querySelector('.tg-btn[data-tg="metro:1001"] .flagmark')));
await p.click('[data-close="selectPanel"]').catch(() => p.tap('[data-act="select"]')); await p.waitForTimeout(300);

// ---- a flagged call on the display ----
await p.tap('[data-act="live"]');
const onTg = async (tg) => { for (let i = 0; i < 360; i++) { if ((await p.textContent("#tgid")) === tg && (await p.textContent("#uid")) === "1234567") return true; await p.waitForTimeout(250); } return false; };
ok("a Metro PD Dispatch call playing", await onTg("1001"));
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300);
const tf = await p.evaluate(() => { const f = document.getElementById("tgflag"); const cs = getComputedStyle(f); const lcd = getComputedStyle(document.getElementById("lcd")); return { shown: !f.hidden && f.offsetWidth > 0, bg: cs.backgroundColor, ink: lcd.color, img: cs.backgroundImage, anim: f.getAnimations().length, left: f.getBoundingClientRect().right <= document.getElementById("tgname").getBoundingClientRect().left + 1 }; });
ok("display: flag before the talkgroup name", tf.shown && tf.left, JSON.stringify(tf));
ok("display: the flag in the display's ink, not a color", tf.bg === tf.ink && tf.img === "none", JSON.stringify(tf));
ok("display: the flag sits still", tf.anim === 0);
ok("display: the name's text unchanged", (await p.textContent("#tgname")) === "Metro PD Dispatch");
ok("display: no unit flag yet", await p.evaluate(() => document.getElementById("unitflag").hidden));

// ---- the unit box ----
await p.tap("#unitname");
ok("unit box open with FLAG", await sheetOpen() && (await p.$$("#sheet [data-flag]")).length === 9);
await p.click('#sheet [data-flag="blue"]'); await p.click("#sheet [data-cancel]"); await p.waitForTimeout(300);
ok("CANCEL: no flag saved", !(await ls("unitNames")));
await p.tap("#unitname");
await p.click('#sheet [data-flag="blue"]'); await shot("unit-box"); await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
const un = await ls("unitNames");
ok("SAVE: the flag alone kept (no name or tone)", JSON.stringify(Object.values(un ?? {})[0]) === '{"flag":"blue"}' && /^metro:1234567$/.test(Object.keys(un)[0]), JSON.stringify(un));
const uf = await p.evaluate(() => { const f = document.getElementById("unitflag"); return { shown: !f.hidden && f.offsetWidth > 0, bg: getComputedStyle(f).backgroundColor, ink: getComputedStyle(document.getElementById("lcd")).color }; });
ok("display: flag before the unit name, in the display's ink", uf.shown && uf.bg === uf.ink, JSON.stringify(uf));
ok("display: unit name unchanged", (await p.textContent("#unitname")) === "Unit 12");
await p.tap("#unitname");
ok("unit box: blue marked when opened again", await p.evaluate(() => document.querySelector('#sheet [data-flag="blue"]').classList.contains("on")));
await p.click("#sheet [data-cancel]"); await p.waitForTimeout(300);
// a second radio, with no name anywhere, flagged too (as if from UNIT NAMES)
await p.evaluate(() => { const u = JSON.parse(localStorage.getItem("ts.unitNames")); u["metro:7654321"] = { flag: "yellow" }; localStorage.setItem("ts.unitNames", JSON.stringify(u)); });
await p.reload(); await p.waitForTimeout(1000);

// ---- the history ----
await p.evaluate(() => { localStorage.setItem("ts.cols.history", JSON.stringify(["time", "name", "unitNames", "tg", "len"])); });
await p.reload(); await p.waitForTimeout(800);
await p.tap('[data-act="live"]');
const tgs = () => p.$$eval("#history tr[data-i] .c-tg", (x) => x.map((t) => t.textContent));
for (let i = 0; i < 360; i++) { const t = await tgs(); if (t.includes("1001") && t.some((x) => x !== "1001")) break; await p.waitForTimeout(250); }
await p.tap('[data-act="pause"]'); await p.waitForTimeout(400);
const rows = await p.$$eval("#history tr[data-i]", (r) => r.map((tr) => ({ tg: tr.querySelector(".c-tg")?.textContent, name: tr.querySelector(".c-name")?.textContent, nameFlag: tr.querySelector(".c-name .tflag")?.className ?? "", units: tr.querySelector(".c-unitNames")?.textContent, unitFlags: [...tr.querySelectorAll(".c-unitNames .tflag")].map((f) => f.className) })));
const r1001 = rows.filter((r) => r.tg === "1001"), rOther = rows.filter((r) => r.tg !== "1001");
ok("history: red flag before Metro PD Dispatch", r1001.length > 0 && r1001.every((r) => r.nameFlag === "tflag f-red" && r.name === "Metro PD Dispatch"), JSON.stringify(r1001[0]));
ok("history: other talkgroups unflagged", rOther.length > 0 && rOther.every((r) => r.nameFlag === ""), JSON.stringify(rOther[0]));
const metro = rows.filter((r) => ["1001", "1002", "2001", "2002"].includes(r.tg)), county = rows.filter((r) => ["501", "502"].includes(r.tg));
ok("history: Metro unit names with blue and yellow flags, the nameless one by ID", metro.length > 0 && metro.every((r) => r.units === "Unit 12, UID:7654321" && r.unitFlags.join() === "tflag f-blue,tflag f-yellow"), JSON.stringify(metro[0]));
ok("history: county radios (another system) unflagged and unnamed radio shown by UID", county.every((r) => r.units === "Unit 12, UID:7654321" && !r.unitFlags.length), JSON.stringify(county[0]));
const hist1 = await p.$eval("#history", (h) => { h.firstElementChild._mark = 1; return 1; });
await p.waitForTimeout(1500);
ok("history: not rewritten on every redraw", await p.$eval("#history", (h) => h.firstElementChild._mark === 1));
await shot("history");
await p.tap('[data-act="pause"]'); await p.tap('[data-act="live"]'); await p.waitForTimeout(300);

// ---- Search ----
await p.tap('[data-act="search"]'); await p.waitForSelector('#results tr[data-i="2"]', { state: "attached", timeout: 15000 });
ok("search still line shows names and UID fallback", await p.$$eval("#results tr[data-i]", rows =>
  rows.every(tr => tr.cells[4].textContent === "Unit 12, UID:7654321")));
const sr = await p.$$eval("#results tr[data-i]", (r) => r.map((tr) => ({ text: tr.cells[3]?.textContent, flag: tr.cells[3]?.querySelector(".tflag")?.className ?? "" })));
ok("search still line: red flag before Metro PD Dispatch only", sr.some((r) => r.text === "Metro PD Dispatch") && sr.every((r) => (r.text === "Metro PD Dispatch") === (r.flag === "tflag f-red")), JSON.stringify(sr.slice(0, 4)));
const i1001 = await p.$$eval("#results tr[data-i]", (r) => r.findIndex((tr) => tr.cells[3]?.textContent === "Metro PD Dispatch"));
await p.tap(`#results tr[data-i="${i1001}"] .play-btn`); await p.waitForTimeout(900);
const strip = await p.$eval("#results tr.now .strip-run span", (s) => ({ text: s.textContent, flags: [...s.querySelectorAll(".tflag")].map((f) => f.className) }));
ok("scrolling line: UID fallback", strip.text.includes("Unit 12, UID:7654321"), strip.text);
ok("scrolling line: talkgroup and unit flags", strip.flags.join() === "tflag f-red,tflag f-blue,tflag f-yellow" && /  Metro PD Dispatch  metro  /.test(strip.text), JSON.stringify(strip));
await shot("search");
await p.click("#columnsBtn"); await p.waitForTimeout(200);
ok("COLUMNS: Emergency", (await p.textContent('#stillCols .col-row[data-id="emergency"] span')) === "Emergency");
await p.click('#stillCols .col-row[data-id="date"] input'); await p.click('#stillCols .col-row[data-id="emergency"] input');
await p.click('[data-close="columnsPanel"]'); await p.waitForTimeout(400);
ok("Search heading: Emerg", (await p.$$eval("#resultsHead th", (t) => t.map((x) => x.textContent))).includes("Emerg"));
await p.click('[data-close="searchPanel"]').catch(() => {}); await p.waitForTimeout(300);

// ---- backup ----
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("Settings: UNIT NAMES/FLAGS button", (await p.textContent("#unitsBtn")) === "UNIT NAMES/FLAGS");
await p.click("#unitsBtn"); await p.waitForTimeout(300);
ok("UNIT NAMES/FLAGS page: its title", (await p.textContent("#unitsPanel h2")) === "Unit Names/Flags");
const ul = await p.$$eval("#unitList .list-row", (r) => r.map((x) => ({ text: x.querySelector("b")?.textContent.trim(), flag: x.querySelector(".flagmark .tflag")?.className ?? "" })));
ok("UNIT NAMES/FLAGS page: each radio's flag icon, no color name", ul.length === 2 && ul.some((r) => r.flag === "tflag f-blue" && r.text === "Unit 12") && ul.some((r) => r.flag === "tflag f-yellow" && !/Yellow/.test(r.text)), JSON.stringify(ul));
await shot("unit-list");
await p.click('[data-close="unitsPanel"]'); await p.waitForTimeout(300);
const setOrder = await p.$$eval("#displayPanel label.check", labels => labels.map(l => l.querySelector("input").id).join());
ok("Display options order", setOrder === "backlightOffOpt,disableCustomBacklights,nightOpt,reverseHistory,audioSpectrum,spectrumBackground,hideKeys,awakeOpt,fullscreenOpt,showTranscripts,waitTranscripts,displayClock,displayQuality,displayQueue,displaySearch,displaySystem,displaySystemType,displayGroup,displayTag,displaySpeed,displayTgName,displayDescription,displaySignals,displaySleep,displayTgid,displayUnitName,displayUid,displayFrequency,displayDuration,displayBookmark,displayTimestamp,displaySite,displayVolume,displayLowerLabels", setOrder);
await p.click("#backupRestoreBtn");
const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backupBtn")]);
await p.click("#sheet [data-cancel]");
const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
ok("backup: talkgroup flags and unit flags in it", file.settings.tgFlags?.[K] === "red" && file.settings.unitNames?.["metro:1234567"]?.flag === "blue", JSON.stringify(file.settings.tgFlags));
const appVersion = (await (await fetch(URL + "interface.json")).json()).version;
ok("backup: the app's version", file.version === appVersion, `${file.version} / ${appVersion}`);

ok("no page errors", errs.length === 0, errs.join(" | "));
await b.close();
console.log(bad ? `${bad} FAILED` : "ALL PASS");
process.exit(bad ? 1 : 0);
