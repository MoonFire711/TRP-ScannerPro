import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const p = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  // Simulate stored readings returned only by the call store, never in live messages.
  await p.routeWebSocket(/.*/, socket => {
    const server = socket.connectToServer();
    server.onMessage(raw => {
      if (typeof raw !== "string") return socket.send(raw);
      const msg = JSON.parse(raw);
      if (msg.type === "config") {
        msg.config.sources = [{id: 8, name: "Other site"}, {id: 0, name: "Roof <East> & West"}];
      }
      if (msg.type === "callsResult" && msg.entries[2]) {
        Object.assign(msg.entries[2].record, {snr: 17.2, clean_voice_pct: 96.5, copies: [{source_id: 8}]});
      }
      socket.send(JSON.stringify(msg));
    });
  });
  await p.goto(process.env.URL || "http://localhost:8099/");
  await p.waitForFunction(() => document.querySelector("#ver").textContent);
  const btn = p.locator("#qualityBtn");
  assert.equal(await btn.isVisible(), false);
  const show = data => p.evaluate(async data => {
    const { scanner, draw } = await import(document.querySelector('script[src*="app.js"]').src);
    scanner.display = { path: "test", record: { short_name: "metro", talkgroup: 1001,
      start_time: 1770000000, call_length: 10, site_id: 2, site: "North", ...data } };
    draw();
  }, data);
  const close = async () => {
    await p.tap("[data-close-quality]");
    await p.waitForFunction(() => !history.state?.sheet);
  };
  const record = { talkgroup_group_tag: "Long tag ".repeat(20), clean_voice_pct: 99.6, signal: -42.3, noise: -65.8, freq_error: -12,
    copies: [{ site_id: 1, snr: 3, source_id: 8 }, { site_id: 2, snr: 23.5, source_id: 0,
      frames: 750, bad_frames: 3, error_count: 42 }] };
  for (const pct of [100, 96, 92, 85, 75, null]) {
    await show({snr: 22, clean_voice_pct: pct});
    const mismatches = await p.evaluate(() => {
      const lcd = document.querySelector(".lcd");
      const saved = [document.body.className, lcd.className];
      const failures = [];
      const color = selector => getComputedStyle(document.querySelector(selector)).color;
      for (const mode of ["", "retro retro-green", "retro retro-amber"]) {
        for (const night of [false, true]) for (const lit of [false, true]) {
          document.body.className = saved[0] + " " + mode;
          document.body.classList.toggle("night", night);
          lcd.classList.toggle("lit", lit);
          if (color("#qualityPct") !== color("#clock") || color("#qualityPct") !== color("#qualityBtn i.filled"))
            failures.push({mode, night, lit});
        }
      }
      [document.body.className, lcd.className] = saved;
      return failures;
    });
    assert.deepEqual(mismatches, [], "meter color at " + pct);
  }
  await show({...record, voice_mode:"p25", lost_frames:14,
    errorList:[{pos:0,len:10,lost_frames:14}]});
  await btn.tap();
  assert.match(await p.innerText("#sheetBody"), /0.28 s/);
  await p.tap(".dt-loss summary");
  assert.match(await p.innerText("#sheetBody"), /14 lost/);
  await close();
  await show(record);
  assert.equal(await btn.locator(".filled").count(), 4);
  assert.equal(await p.textContent("#qualityPct"), "99.6%");
  for (const [width,height] of [[320,640],[360,800],[390,844],[740,360],[1440,900]]) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(300);
    assert.ok(await btn.evaluate(el => {
      const row = el.parentElement.getBoundingClientRect();
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const initial = rect("#qualityBtn");
      const tower = rect("#qualityBtn svg").left;
      for (const [time, age, q, pct] of [
        ["00:00:00", "", "Q:0", "—"], ["11:11:11", "0:01", "Q:9", "5%"],
        ["23:59:59", "123:45", "Q:1234", "100%"], ["12:34:56", "12:34", "Q:42", "99.6%"]
      ]) {
        for (const [id, value] of Object.entries({clock: time, queueAge: age, queue: q, qualityPct: pct}))
          document.getElementById(id).textContent = value;
        const box = rect("#qualityBtn");
        if (Math.abs(box.left + box.right - row.left - row.right) > 1 ||
            box.left !== initial.left || tower !== rect("#qualityBtn svg").left ||
            rect("#clock").right > box.left || box.right > rect("#queueBtn").left ||
            rect("#queue").right > row.right + 1 || rect("#queue").bottom > row.bottom + 1 ||
            (age && rect("#queueAge").right > rect("#queue").left) ||
            box.right > innerWidth || box.bottom > innerHeight || el.scrollWidth > el.clientWidth) return false;
      }
      return true;
    }), "meter fits at " + width);
  }
  await p.setViewportSize({width:320,height:640});
  await p.waitForTimeout(400);
  await btn.tap();
  const body = p.locator("#sheetBody");
  await body.waitFor();
  await show({snr:0,clean_voice_pct:0});
  for (const s of ["Excellent","99.6%","-42.3 dBFS","-65.8 dBFS","23.5 dB","-12.0 Hz","750","Bad frames3","Corrected bit errors42","Receiver ID0","Radio sourceRoof <East> & West"])
    assert.ok((await body.textContent()).includes(s), s);
  await close();
  assert.equal(await btn.locator(".filled").count(), 1);
  assert.equal(await p.textContent("#qualityPct"), "0%");
  await show({snr:10,clean_voice_pct:null,copies:[{site_id:2,frames:0}]});
  assert.equal(await btn.locator(".filled").count(), 3);
  assert.equal(await p.textContent("#qualityPct"), "—");
  await btn.tap();
  assert.doesNotMatch(await body.textContent(), /Voice frames|Clean voice|Receiver ID/);
  assert.match(await body.textContent(), /Radio sourceUnknown/);
  await close();
  await p.evaluate(async () => {
    const { rec } = await import(document.querySelector('script[src*="app.js"]').src);
    rec.sources = [{id: 3, label: "SDR South"}, {id: 0, label: "USB 1"}];
  });
  await show({clean_voice_pct: 95, copies: [{snr: 15, source_id: 3, frames: 100, bad_frames: 5, error_count: 12}]});
  assert.equal(await btn.locator(".filled").count(), 3);
  await btn.tap();
  assert.match(await body.textContent(), /Receiver ID3/);
  assert.match(await body.textContent(), /Radio sourceSDR South/);
  assert.match(await body.textContent(), /Bad frames5/);
  await close();
  await show({copies: [{site_id: 2, source_id: 42}]});
  await btn.tap();
  assert.match(await body.textContent(), /Radio sourceUnknownReceiver ID42/);
  await close();
  await show({site: "", site_id: null, snr: 6, clean_voice_pct: 98});
  assert.equal(await btn.locator(".filled").count(), 2);
  assert.equal(await p.textContent("#qualityPct"), "98%");
  await show({copies: [{site_id: 7, snr: 22}]});
  assert.equal(await btn.locator(".filled").count(), 0);
  await btn.tap();
  assert.match(await body.textContent(), /No reception measurements/);
  await close();
  await show({errorList:[{frames:100,bad_frames:1,error_count:3},{frames:25,bad_frames:0,error_count:5}]});
  await btn.tap();
  assert.match(await body.textContent(), /Voice frames125/);
  assert.match(await body.textContent(), /Corrected bit errors8/);
  await close();
  await p.setViewportSize({width:412,height:915});
  await p.tap('[data-act="search"]');
  await p.tap('#results tr[data-i="2"] button.play-btn');
  await p.waitForFunction(() => document.querySelector("#qualityPct").textContent === "96.5%");
  await btn.tap();
  await body.waitFor();
  assert.match(await body.textContent(), /Signal-to-noise17.2 dB/);
  assert.match(await body.textContent(), /Clean voice96.5%/);
  assert.match(await body.textContent(), /Radio sourceOther site/);
  console.log("PASS stored Search result playback and tower details");
  assert.deepEqual(errors, []);
  console.log("PASS quality meter, layouts, selected site, call snapshot, zeros, analog, missing data and intervals");
} finally { await browser.close(); }
