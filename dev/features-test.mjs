import { chromium } from "playwright";
import fs from "node:fs";
// 1.1.0 features in the browser, against the mock (EVERY=4000):
// - Alert tones: a held Select TG line opens the alert box (the release toggles nothing), a tone
//   shows a bell on the line and is kept; a flagged call shows ALERT; Settings > Alert Tones off ticked: none.
// - Scan lists: LISTS, SAVE AS loads the list (name in the heading), a change leaves it, UPDATE
//   saves the new choices, No list unloads, SELECT TG held leaves the list, DELETE.
// - Unit names: tapping the unit name opens the unit box; a saved name shows on the display (over the
//   recording's own tag) and in Settings > UNIT NAMES; ADD by ID; DELETE; back closes only the box.
// - Backup: BACKUP SETTINGS downloads ScannerPro-backup-YYYY-MM-DD_HHMM.json; RESTORE SETTINGS
//   puts it back after asking; a foreign file is refused.
// - Settings > Key Beeps off: unticked at first (beeps on), ticked turns beeps off.
// - New installs start with Backlight off keys; someone who used the app before without picking a style keeps orange.
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, acceptDownloads: true });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let bad = 0; const ok = (name, cond, info = "") => { console.log(cond ? "PASS" : "FAIL", name, info); if (!cond) bad++; };
const URL = process.env.URL ?? "http://localhost:8099/";
await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
const ls = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(`ts.${k}`) ?? "null"), k);
const hold = async (sel, ms = 900) => { await p.locator(sel).first().scrollIntoViewIfNeeded(); const bx = await p.locator(sel).first().boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(300); };
const sheetOpen = () => p.evaluate(() => !document.getElementById("sheet").hidden);
const dot = (k) => p.evaluate((k) => document.querySelector(`.tg-btn[data-tg="${k}"] .dot`)?.className, k);
p.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Renamed" : undefined));

// ---- default key style ----
ok("new install: Backlight off keys", await p.evaluate(() => document.body.classList.contains("keys-unlit") && JSON.parse(localStorage.getItem("ts.keyStyle")) === "unlit"));
await p.reload(); await p.waitForTimeout(600);
ok("new install, opened again: still Backlight off", await p.evaluate(() => document.body.classList.contains("keys-unlit")));
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("ts.vol", "12"); }); await p.reload(); await p.waitForTimeout(600);
ok("used before 1.1.0 with no style picked: keeps orange", await p.evaluate(() => document.body.classList.contains("keys-orange") && JSON.parse(localStorage.getItem("ts.keyStyle")) === "orange"));
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);

// ---- Key Beeps off ----
await p.tap('[data-act="pause"]'); await p.tap('[data-act="pause"]'); await p.waitForTimeout(300);
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("Key Beeps off: the label", (await p.textContent('label:has(#beepsOpt)')).trim() === "Key Beeps off");
ok("Key Beeps off: unticked at first (beeps on)", !(await p.isChecked("#beepsOpt")));
await p.click("#beepsOpt"); ok("ticked: beeps saved off", (await ls("beeps")) === false);
await p.click("#beepsOpt"); ok("unticked: beeps saved on", (await ls("beeps")) === true);
ok("Alert Tones off: unticked at first", !(await p.isChecked("#alertsOpt")));
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);

// ---- alert tones ----
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
const K = "metro:1001";
const before = await dot(K);
await hold(`.tg-btn[data-tg="${K}"]`);
ok("held line: alert box open", await sheetOpen());
ok("held line: the release didn't toggle it", (await dot(K)) === before, `${before} -> ${await dot(K)}`);
ok("buttons: CLEAR, CANCEL, SAVE (1.2.3)", await p.evaluate(() => [...document.querySelectorAll("#sheetBody .row-btns button")].map((b) => b.textContent).join() === "CLEAR,CANCEL,SAVE"));
await p.click('#sheet [data-tone="double"]'); await p.waitForTimeout(200);
ok("tone picked: marked, not kept before SAVE", await p.evaluate(() => document.querySelector('#sheet [data-tone="double"]').classList.contains("on")) && !(await ls("alertTgs"))?.[K]);
await p.click("#sheet [data-cancel]"); await p.waitForTimeout(300);
ok("CANCEL: closed, nothing kept", !(await sheetOpen()) && !(await ls("alertTgs"))?.[K]);
await hold(`.tg-btn[data-tg="${K}"]`);
await p.fill("#tgNameBox", "My Dispatch"); await p.click('#sheet [data-tone="double"]'); await p.waitForTimeout(200);
ok("name typed: not kept before SAVE", !(await ls("tgNames"))?.[K]);
await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
ok("SAVE: box closed, Select TG still open, name and tone kept", !(await sheetOpen()) && !(await p.evaluate(() => document.getElementById("selectPanel").hidden)) && (await ls("alertTgs"))?.[K] === "double" && (await ls("tgNames"))?.[K] === "My Dispatch");
ok("bell on the line, icon only (1.2.2)", await p.evaluate((k) => { const b = document.querySelector(`.tg-btn[data-tg="${k}"] .bell`); return b?.textContent === "🔔" && b.title === "Alert tone: Double chirp"; }, K));
await p.tap(`.tg-btn[data-tg="${K}"]`); await p.waitForTimeout(200);
ok("a tap still toggles the line", (await dot(K)) !== before);
await p.tap(`.tg-btn[data-tg="${K}"]`); await p.waitForTimeout(200);
// Back with the box open closes only the box.
await hold(`.tg-btn[data-tg="${K}"]`);
await p.click('#sheet [data-tone="chirp"]'); await p.waitForTimeout(100);
await p.goBack(); await p.waitForTimeout(400);
ok("back: box closed, Select TG still open, the tone picked not kept", !(await sheetOpen()) && !(await p.evaluate(() => document.getElementById("selectPanel").hidden)) && (await ls("alertTgs"))?.[K] === "double");
await hold(`.tg-btn[data-tg="${K}"]`);
await p.click("#sheet [data-clear]"); await p.waitForTimeout(300);
ok("CLEAR: name and tone removed, closed", !(await sheetOpen()) && !(await ls("alertTgs"))?.[K] && !(await ls("tgNames"))?.[K]);
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
// Every talkgroup flagged: a call plays with ALERT.
await p.evaluate(() => {
  const all = {}; for (const s of ["metro", "county"]) for (const tg of [1001, 1002, 2001, 2002, 501, 502, 503, 504]) all[`${s}:${tg}`] = "chirp";
  localStorage.setItem("ts.alertTgs", JSON.stringify(all));
});
await p.reload(); await p.waitForTimeout(800);
await p.tap('[data-act="live"]');
let flagged = false;
for (let i = 0; i < 24 && !flagged; i++) { await p.waitForTimeout(500); flagged = /ALERT/.test(await p.textContent("#flags")); }
ok("flagged call: ALERT on the display", flagged, await p.textContent("#flags"));
ok("Alert Tones off ticked: tones off stored", await p.evaluate(() => { const c = document.getElementById("alertsOpt"); c.checked = true; c.dispatchEvent(new Event("change")); return localStorage.getItem("ts.alertsOn"); }) === "false");
await p.evaluate(() => localStorage.setItem("ts.alertsOn", "false"));
await p.reload(); await p.waitForTimeout(800);
await p.click("#menuBtn"); await p.waitForTimeout(300);
ok("Alert Tones off: still ticked after a reload", await p.isChecked("#alertsOpt"));
await p.click('[data-close="menuPanel"]'); await p.waitForTimeout(300);
await p.tap('[data-act="live"]');
let seen = false, any = false;
for (let i = 0; i < 24; i++) { await p.waitForTimeout(500); const f = await p.textContent("#flags"); if (/ALERT/.test(f)) seen = true; if (await p.evaluate(() => !!document.querySelector("#history tr[data-i]"))) any = true; }
ok("Alert tones off: no ALERT", any && !seen);
await p.tap('[data-act="live"]'); await p.waitForTimeout(300);

// ---- scan lists ----
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
await p.tap("#tgAllOff"); await p.waitForTimeout(200);
await p.tap('.tg-btn[data-tg="metro:2001"]'); await p.tap('.tg-btn[data-tg="metro:2002"]'); await p.waitForTimeout(200);
await p.tap("#tgLists"); await p.waitForTimeout(300);
ok("LISTS: box open", await sheetOpen());
await p.fill("#listNew", "Fire"); await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
ok("SAVE AS: list kept", JSON.stringify(await ls("scanLists")) === JSON.stringify([{ name: "Fire", on: ["metro:2001", "metro:2002"] }]), JSON.stringify(await ls("scanLists")));
ok("SAVE AS: loaded (new talkgroups off)", JSON.stringify(await ls("only")) === '["metro:2001","metro:2002"]');
await p.click("#sheet [data-done]"); await p.waitForTimeout(300);
ok("heading shows the list", (await p.textContent("#listName")) === "Fire");
await p.tap('.tg-btn[data-tg="county:501"]'); await p.waitForTimeout(200);
ok("editing leaves the list", (await p.textContent("#listName")) === "" && await ls("only") === null && await ls("scanListName") === null);
ok("saved selection unchanged", (await ls("scanLists"))[0].on.length === 2);
await p.tap("#tgLists"); await p.waitForTimeout(300);
ok("No list selected without subtext", await p.textContent("#sheet .loaded [data-none]") === "No list");
await p.click('#sheet [data-update="0"]'); await p.waitForTimeout(200);
ok("UPDATE: saved and loaded", (await ls("scanLists"))[0].on.length === 3 && (await p.textContent("#listName")) === "Fire");
await p.click('#sheet [data-rename="0"]'); await p.waitForTimeout(200);
ok("RENAME", (await ls("scanLists"))[0].name === "Renamed" && (await ls("scanListName")) === "Renamed");
await p.click("#sheet [data-none]"); await p.waitForTimeout(200);
ok("No list: unloaded, choices kept, new ones on", (await ls("only")) === null && (await p.textContent("#listName")) === "" && (await dot("metro:2001")) === "dot on" && (await dot("metro:1001")) === "dot off");
await p.click('#sheet [data-load="0"]'); await p.waitForTimeout(200);
ok("load again", (await p.textContent("#listName")) === "Renamed" && (await ls("only")).length === 3);
await p.click("#sheet [data-done]"); await p.waitForTimeout(200);
await p.tap('.tg-btn[data-tg="metro:2001"]');
ok("turning off leaves the list and preserves the other choices", await ls("only") === null && await dot("metro:2001") === "dot off" && await dot("metro:2002") === "dot on" && await dot("metro:1001") === "dot off");
await p.tap("#tgLists");
await p.click('#sheet [data-load="0"]');
await p.click("#sheet [data-done]"); await p.waitForTimeout(200);
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);
ok("SELECT TG light: some off, live off", await p.evaluate(() => /\bsome\b/.test(document.querySelector('[data-act="select"] .led').className)));
await hold('[data-act="select"]');
ok("SELECT TG held: all on, list left", (await ls("only")) === null && (await ls("scanListName")) === null && /left the list Renamed/.test(await p.textContent("#toast")));
await p.tap('[data-act="select"]'); await p.waitForTimeout(400);
await p.tap("#tgLists"); await p.waitForTimeout(300);
await p.click('#sheet [data-del="0"]'); await p.waitForTimeout(200);
ok("DELETE", (await ls("scanLists")).length === 0);
await p.click("#sheet [data-done]"); await p.waitForTimeout(200);
await p.click('[data-close="selectPanel"]'); await p.waitForTimeout(300);

// ---- unit names ----
await p.evaluate(() => localStorage.removeItem("ts.alertTgs"));
await p.reload(); await p.waitForTimeout(800);
await hold("#clock");
ok("display held with nothing on it: no box", !(await sheetOpen()));
await p.tap('[data-act="live"]');
for (let i = 0; i < 24 && (await p.textContent("#uid")) !== "1234567"; i++) await p.waitForTimeout(250);
await p.tap('[data-act="pause"]'); await p.waitForTimeout(300); // hold the call on screen, first unit talking
const uid = await p.textContent("#uid");
ok("a call on the display, unit 1234567 talking", uid === "1234567", uid);
ok("before: the recording's own tag", (await p.textContent("#unitname")) === "Unit 12");
await p.tap("#unitname");
ok("unit name tapped: unit box open", await sheetOpen() && /Unit 1234567/.test(await p.textContent("#sheetTitle")));
await p.fill("#unitNameBox", "Engine 7"); await p.click('#sheet [data-tone="warble"]'); await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
const sys = await p.textContent("#system");
const saved = await ls("unitNames");
ok("saved by system and ID", Object.values(saved ?? {})[0]?.name === "Engine 7" && Object.values(saved)[0].alert === "warble" && /:1234567$/.test(Object.keys(saved)[0]), JSON.stringify(saved));
ok("your name wins on the display", (await p.textContent("#unitname")) === "Engine 7");
ok("nothing drawn over the display by the hold", await p.evaluate(() => !document.querySelector(".lcd-crack")));
await p.tap('[data-act="pause"]'); await p.tap('[data-act="live"]'); await p.waitForTimeout(300);
await p.click("#menuBtn"); await p.waitForTimeout(300);
const order = await p.$$eval(".settings-buttons > *", (x) => x.map((e) => e.id || e.className));
ok("Display options and search shortcuts in Settings, BACKUP/RESTORE after USER'S GUIDE", order.slice(0, 5).join() === "audioOptionsBtn,displayOptionsBtn,settingsSearchBtn,settingsSelectBtn,unitsBtn" && order.indexOf("backupRestoreBtn") === order.indexOf("guideBtn") + 1, order.join());
await p.click("#unitsBtn"); await p.waitForTimeout(300);
ok("UNIT NAMES: listed", /Engine 7/.test(await p.textContent("#unitList")) && /1234567/.test(await p.textContent("#unitList")) && /Warble/.test(await p.textContent("#unitList")));
await p.selectOption("#unitAddSys", "county"); await p.fill("#unitAddId", "4242"); await p.click("#unitAddBtn"); await p.waitForTimeout(300);
ok("ADD: box for that ID", /Unit 4242/.test(await p.textContent("#sheetTitle")));
await p.fill("#unitNameBox", "Medic 1"); await p.click("#sheet [data-save]"); await p.waitForTimeout(300);
ok("ADD: saved and listed", (await ls("unitNames"))["county:4242"]?.name === "Medic 1" && /Medic 1/.test(await p.textContent("#unitList")));
await p.click('#unitList [data-del="county:4242"]'); await p.waitForTimeout(300);
ok("DELETE", !(await ls("unitNames"))["county:4242"] && !/Medic 1/.test(await p.textContent("#unitList")));
await p.goBack(); await p.waitForTimeout(400);
ok("back from UNIT NAMES: Settings", !(await p.evaluate(() => document.getElementById("menuPanel").hidden)) && await p.evaluate(() => document.getElementById("unitsPanel").hidden));

// ---- backup and restore ----
await p.evaluate(() => { localStorage.setItem("ts.blotterUrl", JSON.stringify("https://example.test/b")); localStorage.setItem("ts.vol", "9"); localStorage.setItem("ts.stats", '{"x":1}'); });
await p.click("#backupRestoreBtn");
const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backupBtn")]);
await p.click("#sheet [data-cancel]");
const name = dl.suggestedFilename();
ok("backup: file name", /^ScannerPro-backup-\d{4}-\d{2}-\d{2}_\d{4}\.json$/.test(name), name);
const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
ok("backup: settings in it", file.app === "TRP ScannerPro" && file.settings.vol === 9 && file.settings.blotterUrl === "https://example.test/b" && file.settings.unitNames && !("stats" in file.settings), JSON.stringify(file.settings).slice(0, 200));
// Change things, then restore.
await p.evaluate(() => { localStorage.setItem("ts.vol", "3"); localStorage.removeItem("ts.unitNames"); });
const tmp = `/tmp/backup-test-${Date.now()}.json`;
fs.writeFileSync(tmp, JSON.stringify(file));
await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", tmp)]); await p.waitForTimeout(500);
ok("restore: put back after asking (reloaded)", (await ls("vol")) === 9 && (await ls("unitNames"))?.[Object.keys(file.settings.unitNames)[0]]?.name === "Engine 7");
// A foreign or tampered file.
fs.writeFileSync(tmp, JSON.stringify({ hello: 1 }));
await p.click("#menuBtn"); await p.waitForTimeout(300);
await p.setInputFiles("#restoreFile", tmp); await p.waitForTimeout(400);
ok("restore: a foreign file refused", /isn't a TRP ScannerPro settings file/.test(await p.textContent("#toast")));
const tmp2 = tmp.replace(".json", "-2.json");
fs.writeFileSync(tmp2, JSON.stringify({ app: "TRP ScannerPro", kind: "settings", settings: { blotterUrl: "javascript:alert(1)", vol: "loud", evil: 1, night: true } }));
await Promise.all([p.waitForEvent("load"), p.setInputFiles("#restoreFile", tmp2)]); await p.waitForTimeout(500);
ok("restore: bad values and unknown keys left out", (await ls("night")) === true && (await ls("evil")) === null && typeof (await ls("vol")) === "number" && (await ls("blotterUrl")) === null);
fs.unlinkSync(tmp); fs.unlinkSync(tmp2);

console.log(errs.length ? "page errors: " + errs : "no page errors"); if (errs.length) bad++;
console.log(bad ? `${bad} FAILED` : "ALL PASS");
await b.close();
process.exitCode = bad ? 1 : 0;
