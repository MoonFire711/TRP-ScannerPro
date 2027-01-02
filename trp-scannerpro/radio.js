import { escapeHtml as esc } from "/api/client.js";
import { openSheet, closeSheet } from "./lists.js?v=1.7.5-11";

const mhz = hz => (hz / 1e6).toFixed(5);
const nameOf = (rec, source) => rec.config?.sources?.find(s => s.id === source.id)?.name?.trim()
  || source.label || "Radio " + (source.index + 1);
const radioState = s => s.released ? "Released" : s.downS != null ? "Offline" : s.ended ? "Ended" : "";
const row = (label, value) => value == null || value === "" ? "" :
  `<div class="dt-row"><span>${esc(label)}</span><b>${esc(String(value))}</b></div>`;
const heading = name => `<h4 class="dt-head">${esc(name)}</h4>`;
const pct = n => Number.isFinite(n) ? n.toFixed(1) + "%" : "";
const freq = n => n > 0 ? mhz(n) + " MHz" : "";

export function recorderDetails(rec, losses) {
  let html = "";
  const reasons = new Map();
  for (const m of losses ?? []) {
    if (!m.why) continue;
    const reason = m.why.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  if (reasons.size) {
    html += heading("Lost calls · 30 min");
    for (const [reason,count] of reasons) html += row(reason[0].toUpperCase()+reason.slice(1), count);
  }
  if (rec.phase?.phase === "running" && rec.status) {
    const status = rec.status;
    html += heading("Activity this run")
      + row("Recording uptime", Number.isFinite(status.nowS) && status.nowS >= 0 ? airtime(Math.floor(status.nowS)) : null)
      + row("Calls saved this run", status.callsConcluded);
    for (const sys of status.systems ?? []) {
      html += heading(sys.shortName) + row("Active calls", sys.activeCalls) + row("Recording now", sys.recording)
        + row("Calls saved this run", sys.callsConcluded) + row("Open conventional channels", sys.conventionalOpen || null);
      for (const site of sys.sites ?? []) {
        const total = site.good + site.bad, id = site.identity ?? {};
        html += row("Site", site.name) + row("Control channel", freq(site.controlChannelHz) || "Searching")
          + row("Decode rate", total > 0 ? pct(100 * site.good / total) : "—")
          + row("Modulation", site.modulation) + row("Active calls",site.activeCalls)
          + row("System ID",id.sysId) + row("WACN",id.wacn) + row("RFSS",id.rfss)
          + row("Site ID",id.site) + row("Neighboring sites",site.adjacent?.length)
          + row("Identity",site.mismatch ? "Mismatch" : null);
      }
    }
    for (const s of rec.sources ?? []) {
      html += heading(nameOf(rec,s)) + row("Receiver ID",s.id) + row("State",radioState(s) || "Running")
        + row("Center",freq(s.centerHz)) + row("Sample rate",s.rateHz > 0 ? s.rateHz.toLocaleString()+" S/s" : "")
        + row("Decoder busy",pct(s.decodingPct)) + row("Queue peak",pct(s.queuePct))
        + row("Lost samples",s.dropped) + row("Errors",s.errors) + row("Last error",s.lastError);
    }
  }
  return html;
}

export async function archiveInfo(target) {
  if (!target) return;
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),5000);
  try {
    const response = await fetch("/api/v1/storage",{cache:"no-store",signal:controller.signal});
    if (!response.ok) throw new Error();
    const data = await response.json();
    const date = ms => Number.isFinite(ms) ? new Date(ms).toLocaleString() : null;
    target.innerHTML = row("Calls",data.calls?.toLocaleString()) + row("Oldest",date(data.oldestMs))
      + row("Newest",date(data.newestMs)) + row("Retention (days)",data.retentionDays);
  } catch {
    target.textContent = "Archive details unavailable";
  } finally { clearTimeout(timer); }
}

const colors = ["#060c19","#11265a","#215bbc","#13c7d3","#aceda5","#ffcd48","#ff6347"];
const clamp = x => Math.min(1,Math.max(0,x));
function palette() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 1;
  const ctx = c.getContext("2d"), gradient = ctx.createLinearGradient(0,0,256,0);
  colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,256,1);
  return ctx.getImageData(0,0,256,1).data;
}

// Only subscribe while the view is visible. The spectrum topic uses the
// running source's index, which need not match its stable receiver ID.
export function openMonitor(rec, watch) {
  openSheet("RF MONITOR", `<div id="rfView">
    <div class="rf-tools"><select aria-label="Radio receiver"></select>
      <button class="small-key" data-expand aria-pressed="false" aria-label="Expand spectrum">EXPAND</button>
      <button class="small-key" data-freeze>FREEZE</button><button class="small-key" data-done>CLOSE</button></div>
    <div id="rfReadout" role="status"></div>
    <div class="rf-plot">
    <div id="rfDb"></div>
    <canvas id="rfTrace" aria-label="Live spectrum in dBFS"></canvas>
    <span class="rf-unit">MHz</span><div id="rfScale"></div>
    <canvas id="rfFall" width="512" height="240" aria-label="Waterfall, newest samples at top"></canvas>
    </div>
    <div id="rfLevels"></div>
    <div class="rf-legend"><span id="rfLow"></span><b>Control</b><b>Active call</b><span id="rfHigh"></span></div>
    <div id="rfChannels"></div></div>`, ev=>{
    if (ev.target.closest("[data-done]")) closeSheet();
    const expand = ev.target.closest("[data-expand]");
    if (expand) {
      const large = view.classList.toggle("expanded");
      expand.setAttribute("aria-pressed",String(large));
      expand.textContent = large ? "RESTORE" : "EXPAND";
    }
    if (ev.target.closest("[data-freeze]")) {
      frozen = !frozen;
      freeze.textContent = frozen ? "RESUME" : "FREEZE";
      update();
    }
  });
  const view = document.getElementById("rfView");
  view.closest(".sheet").scrollTop = 0;
  const get = sel => view.querySelector(sel);
  const select = get("select"), freeze = get("[data-freeze]"), readout = get("#rfReadout");
  const canvas = get("#rfTrace"), trace = canvas.getContext("2d");
  const fall = get("#rfFall").getContext("2d"), line = fall.createImageData(512,1), lut = palette();
  get("#rfLevels").style.background = "linear-gradient(to right," + colors.join(",") + ")";
  let index = null, frozen = false, range = "", menu = "", low, timeout;
  function reset() {
    range = "";
    delete get("#rfChannels").dataset.labels;
    trace.clearRect(0,0,canvas.width,canvas.height);
    fall.clearRect(0,0,512,240);
    for (const id of ["rfChannels","rfScale","rfLow","rfHigh","rfDb"]) get("#"+id).textContent = "";
  }
  function waiting() {
    clearTimeout(timeout);
    timeout = setTimeout(()=>{readout.textContent = "Waiting for spectrum data…";},3000);
  }
  function update() {
    const sources = rec.sources ?? [];
    const options = sources.map(s=>[s.index,nameOf(rec,s),s.id]);
    const signature = JSON.stringify(options);
    if (signature !== menu) {
      const prior = select.value;
      menu = signature;
      select.replaceChildren(...options.map(([i,label])=>new Option(label,i)));
      if (options.some(([i])=>String(i)===prior)) select.value = prior;
      if (!sources.length) select.add(new Option("No receivers",""));
      select.disabled = !sources.length;
      reset();
    }
    const source = sources.find(s=>String(s.index)===select.value);
    const state = !rec.connected ? "Disconnected" : rec.phase?.phase !== "running" ? "Recorder idle"
      : !source ? "Waiting for a receiver…" : radioState(source);
    const next = state || frozen || document.hidden ? null : source.index;
    if (state || (index != null && index !== next && !frozen)) reset();
    if (state || frozen || document.hidden) {
      clearTimeout(timeout);
      readout.textContent = state || (frozen ? "Frozen" : "Paused");
    } else if (next !== index || !range) readout.textContent = "Waiting for spectrum data…";
    index = next;
    watch(index);
  }
  select.onchange = () => { frozen = false; freeze.textContent = "FREEZE"; reset(); update(); };
  function frame({source,centerHz,rateHz,bins}) {
    if (index == null || source !== index || !view.isConnected || bins?.length !== 512 ||
        !Number.isFinite(centerHz) || !(rateHz > 0) || !bins.every(Number.isFinite)) return;
    waiting();
    const left = centerHz-rateHz/2;
    const band = [centerHz,rateHz].join("/");
    if (range !== band) {
      reset();
      range = band;
      // Fix the color scale for this tuned band so signal changes stay comparable.
      low = Math.floor([...bins].sort((a,b)=>a-b)[128]/5)*5 - 5;
      get("#rfLow").textContent = low+" dBFS";
      get("#rfHigh").textContent = (low+60)+" dBFS";
      for (let i=0;i<=4;i++) {
        const label = document.createElement("span");
        label.textContent = low + 60 - 15*i;
        label.style.top = (25*i)+"%";
        get("#rfDb").append(label);
      }
      for (const fraction of [0,.5,1]) {
        const label = document.createElement("span");
        label.textContent = mhz(left+rateHz*fraction);
        get("#rfScale").append(label);
      }
    }
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio,2);
    if (canvas.width !== Math.floor(width*scale) || canvas.height !== Math.floor(height*scale)) {
      canvas.width = width*scale; canvas.height = height*scale;
    }
    trace.setTransform(scale,0,0,scale,0,0);
    trace.clearRect(0,0,width,height);
    trace.fillStyle = "#203047";
    for (let i=1;i<8;i++) trace.fillRect(i*width/8,0,1,height);
    for (let i=0;i<=4;i++) trace.fillRect(0,Math.min(height-1,i*height/4),width,1);
    trace.beginPath();
    let peak = 0;
    bins.forEach((db,i)=>{
      if (db > bins[peak]) peak = i;
      const level = clamp((db-low)/60), offset = Math.round(level*255)*4;
      line.data.set(lut.subarray(offset,offset+4),i*4);
      trace.lineTo(i*width/511,height*(1-level));
    });
    trace.lineWidth = 1.4;
    trace.strokeStyle = "#62ead3";
    trace.stroke();
    trace.lineTo(width,height); trace.lineTo(0,height);
    trace.fillStyle = "#32d6dd26"; trace.fill();
    fall.drawImage(fall.canvas,0,1);
    const labels = [];
    function mark(hz,label,control) {
      const x = (hz-left)/rateHz;
      if (!(x>=0 && x<1)) return;
      trace.fillStyle = control ? "#ffcb58" : "#ff84bb";
      trace.fillRect(x*width,0,1.5,height);
      labels.push([trace.fillStyle,label+" · "+mhz(hz)]);
    }
    for (const sys of rec.status?.systems ?? []) for (const site of sys.sites ?? [])
      if (site.controlChannelHz) mark(site.controlChannelHz,site.name+" CC",true);
    for (const call of rec.calls ?? []) mark(call.freqHz,call.alphaTag || "TG "+call.talkgroup,false);
    const channels = get("#rfChannels");
    const signature = JSON.stringify(labels);
    if (channels.dataset.labels !== signature) {
      channels.dataset.labels = signature;
      channels.replaceChildren(...labels.map(([color,text])=>{
        const tag = document.createElement("span");
        tag.style.color = color;
        tag.textContent = text;
        return tag;
      }));
    }
    fall.putImageData(line,0,0);
    readout.textContent = "Peak "+mhz(left+rateHz*peak/512)+" MHz · "+bins[peak].toFixed(1)+" dBFS";
  }
  const stop = [rec.on("spectrum",frame), ...["status","connection","state"].map(type=>rec.on(type,update))];
  document.addEventListener("visibilitychange",update);
  const observer = new MutationObserver(()=>{
    if (view.isConnected) return;
    observer.disconnect();
    clearTimeout(timeout);
    document.removeEventListener("visibilitychange",update);
    stop.forEach(off=>off());
    watch(null);
  });
  observer.observe(document.getElementById("sheetBody"),{childList:true});
  update();
}

// Fetch only on expansion. Opening the disclosure keeps unsaved talkgroup edits intact.
let queryNumber = 0;
export function siteActivity(container, rec, system, key) {
  if (!system || !Number.isSafeInteger(key) || key <= 0) return;
  container.innerHTML = `<details class="coverage"><summary>SITE ACTIVITY</summary>
    <label>Recorder activity <select aria-label="Activity period"><option value="1">Last hour</option>
    <option value="24" selected>Last 24 hours</option><option value="168">Last 7 days</option></select></label>
    <div class="coverage-results"></div></details>`;
  const panel = container.firstElementChild, select = panel.querySelector("select");
  const results = panel.querySelector(".coverage-results");
  let cancel;
  function refresh() {
    cancel?.();
    if (!panel.open || !panel.isConnected) return;
    if (!rec.connected) {
      results.textContent = "Recorder disconnected";
      return;
    }
    const hours = Number(select.value);
    const id = "coverage-" + ++queryNumber;
    const pending = new Set(["tg","sites"]);
    results.innerHTML = "<div>Checking talkgroup…</div><div>Checking sites…</div>";
    const [summary, sites] = results.children;
    const off = rec.on("radioResult",m=>{
      if (m.id !== id+"-"+m.what || !pending.delete(m.what)) return;
      if (m.what === "tg") {
        const r = m.row;
        summary.innerHTML = !r ? "Talkgroup statistics unavailable" :
          row("Calls heard",r.calls) + row("Airtime",airtime(r.secs)) + row("Encrypted",pct(r.encPct))
          + row("Affiliated now",m.affiliated?.length === 200 ? "200+" : m.affiliated?.length)
          + row("First heard",stamp(r.first)) + row("Last heard",stamp(r.last)) + row("All-time calls",r.totalCalls);
      } else {
        sites.innerHTML = !Array.isArray(m.sites) ? "Site activity unavailable" :
          !m.sites.length ? "No multisite activity reported." :
          '<p class="sub">Includes unrecorded calls. The same call can appear at several sites. Share is based on airtime.</p>' +
          m.sites.map(s=>heading(s.site + (s.top ? " · Most active" : "")) +
            row("Calls",s.calls) + row("Airtime",airtime(s.secs)) + row("Share",pct(s.share)) +
            `<meter min="0" max="100" value="${Number(s.share)}" aria-label="Airtime share"></meter>` +
            row("Affiliated now",s.affiliated) + row("Last heard",stamp(s.last))).join("");
      }
      if (!pending.size) cancel();
    });
    const timer = setTimeout(()=>{
      if (pending.has("tg")) summary.textContent = "Talkgroup statistics unavailable";
      if (pending.has("sites")) sites.textContent = "Site activity unavailable";
      cancel();
    },6000);
    const observer = new MutationObserver(()=>{ if (!panel.isConnected) cancel(); });
    observer.observe(document.getElementById("sheetBody"),{childList:true});
    cancel = ()=>{ off(); clearTimeout(timer); observer.disconnect(); };
    for (const what of pending) rec.send({type:"radioQuery",id:id+"-"+what,what,system,key,hours});
  }
  panel.ontoggle = select.onchange = refresh;
}
function stamp(seconds) {
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds*1000).toLocaleString() : "—";
}
function airtime(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  const n = Math.round(seconds);
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
}
