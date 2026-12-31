import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const ROOT = process.argv[2], CLIENT = process.argv[3], PORT = Number(process.env.PORT || 8099);
// The 5th entry is the talkgroup's description (1.2.0: shown under the name on the display).
const TG = { metro: [[1001,"Metro PD Dispatch","Law Dispatch","Police","Patrol dispatch for all districts"],[1002,"Metro PD Tac 1","Law Tac","Police","Tactical ops for special events"],[2001,"Metro Fire Dispatch","Fire Dispatch","Fire",process.env.LONGDESC ? "Metro Fire Department main dispatch channel for all stations north and south of the river, including mutual aid" : "Station alerting and incident dispatch"],[2002,"Metro Fire Tac","Fire-Tac","Fire","Fireground operations"]], county: [[501,"County EMS","EMS Dispatch","EMS","Ambulance dispatch and hospital patches"],[502,"Public Works","Public Works","Services","Roads, water and snow removal"]] };
let n = 0;
// ONESYS=1 (1.2.0, one-system-search-test): a recorder with only the Metro system.
const ONESYS = !!process.env.ONESYS;
// SITES=1 (1.2.1, site-search-test): Metro has sites North, South and West (West never heard), its
// calls taking North and South in turn, and now and then "Old Name", a site no longer in the
// settings (as after renaming one); County has one site with no name (its calls say "county").
const SITES = !!process.env.SITES;
if (ONESYS) delete TG.county;
function entry(sys, tgi, t, len = 3) {
  if (ONESYS) sys = "metro";
  const [tg, alpha, tag, group, desc] = TG[sys][tgi];
  n++;
  return { path: `${sys}/2026/12/5/${tg}-${t}-${n}`, record: { short_name: sys, talkgroup: tg, talkgroup_tag: alpha, talkgroup_description: desc, talkgroup_group_tag: tag, talkgroup_group: group,
    start_time: Math.floor(t/1000), start_time_ms: t, stop_time: Math.floor(t/1000)+len, call_length: len, freq: 851012500 + tgi*25000, emergency: tg===2001 && n%5===0 ? 1 : 0, encrypted: 0,
    system_type: "p25", srcList: [{ src: 1234567, tag: "Unit 12", pos: 0 }, { src: 7654321, tag: "", pos: len/2 }], site: SITES ? (sys === "metro" ? (n % 7 === 0 ? "Old Name" : n % 2 ? "North" : "South") : "county") : "Site 1" } };
}
const now = Date.now();
const hist = [entry("metro",0,now-60000), entry("county",0,now-40000), entry("metro",2,now-20000)].reverse();
const store = [...hist]; for (let i=0;i<120;i++) store.push(entry(i%2?"metro":"county", i%2?i%4:i%2, now-90000-i*60000, 2+i%5));
// BULK=1 (multi-tg-search-test): a busy talkgroup with 8000 calls over the last ~3 days (Metro PD
// Dispatch, every 30 s), a quiet one with a call today and one a day for 4 days before (Metro PD
// Tac 1), and none at all for Metro Fire Tac. Set EVERY high so no live calls arrive.
if (process.env.BULK) {
  store.length = 0;
  for (let i = 0; i < 8000; i++) store.push(entry("metro", 0, now - 2 * 3600000 - i * 30000));
  for (const d of [0, 1, 2, 3, 4]) store.push(entry("metro", 1, now - 30 * 60000 - d * 86400000));
  store.sort((a, b) => b.record.start_time_ms - a.record.start_time_ms);
}
// PATCHES=1 (patch-search-test, 1.2.0): calls on patch supergroups not in the talkgroup list, as a
// Harris dynamic patch is recorded. 65012 carries Metro PD Dispatch (1001) + Metro Fire Dispatch
// (2001): one in the recent history, two in the store; later 65012 is reused for Metro PD Tac 1
// (1002) + Ops 5 (3005). 65020 (1001 + 3002) is only far back in the store, past the recent history.
// The recorder records unknown talkgroups off, as it records supergroups only while a listed
// talkgroup is patched in.
function patchCall(sg, members, t, len = 4) {
  n++;
  return { path: `metro/2026/12/5/${sg}-${t}-${n}`, record: { short_name: "metro", talkgroup: sg, talkgroup_tag: "", talkgroup_description: "", talkgroup_group_tag: "", talkgroup_group: "",
    start_time: Math.floor(t/1000), start_time_ms: t, stop_time: Math.floor(t/1000)+len, call_length: len, freq: 851137500, emergency: 0, encrypted: 0,
    system_type: "p25", patched_talkgroups: [...members, sg].sort((a, b) => a - b), srcList: [{ src: 1300001, tag: "PD 41", pos: 0 }], site: "Site 1" } };
}
if (process.env.PATCHES) {
  hist.unshift(patchCall(65012, [1001, 2001], now - 10000));
  store.unshift(hist[0]);
  store.push(patchCall(65012, [1001, 2001], now - 30 * 60000), patchCall(65012, [1002, 3005], now - 20 * 60000), patchCall(65020, [1001, 3002], now - 5 * 3600000));
  store.sort((a, b) => b.record.start_time_ms - a.record.start_time_ms);
}
function wav(sec, f) { const sr=8000, n=sr*sec, b=Buffer.alloc(44+n*2); b.write("RIFF",0); b.writeUInt32LE(36+n*2,4); b.write("WAVEfmt ",8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(sr,24); b.writeUInt32LE(sr*2,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36); b.writeUInt32LE(n*2,40); if (process.env.SPECTRUM_DEMO) {
  // Vary the simulated call across speech bands for the screenshot gallery.
  for (let i=0;i<n;i++) {
    let sample=0;
    for(let j=0;j<16;j++) sample+=Math.sin(2*Math.PI*125*(j+1)*i/sr)*(1+Math.cos(6*i/sr+j*2))*1800/(1+j*.24);
    b.writeInt16LE(Math.round(sample),44+i*2);
  }
} else for(let i=0;i<n;i++) b.writeInt16LE(Math.round(Math.sin(2*Math.PI*f*i/sr)*3000),44+i*2); return b; }
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/client.js") { res.writeHead(200, {"content-type":"text/javascript"}); return res.end(fs.readFileSync(CLIENT)); }
  if (u.pathname.startsWith("/calls/")) { const all=[...store]; const e = all.find(x => "/calls/"+x.path.split("/").map(encodeURIComponent).join("/")+".wav" === u.pathname.replace(/\.m4a$/, ".wav")); const w = wav(e?.record.call_length ?? 3, 440); const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range||""); if (m) { const st=+m[1], en=m[2]?+m[2]:w.length-1; res.writeHead(206,{"content-type":"audio/wav","accept-ranges":"bytes","content-range":`bytes ${st}-${en}/${w.length}`,"content-length":en-st+1}); return res.end(w.subarray(st,en+1)); } res.writeHead(200,{"content-type":"audio/wav","accept-ranges":"bytes","content-length":w.length}); return res.end(w); }
  let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (u.pathname.endsWith("/")) p = path.join(p, "index.html");
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end("nf"); }
  const ext = path.extname(p); const types = {".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json",".json":"application/json"};
  res.writeHead(200, {"content-type": types[ext] ?? "application/octet-stream"}); res.end(fs.readFileSync(p));
});
function frame(s) { const d = Buffer.from(s); let h; if (d.length<126) h=Buffer.from([0x81,d.length]); else if (d.length<65536) { h=Buffer.alloc(4); h[0]=0x81; h[1]=126; h.writeUInt16BE(d.length,2);} else { h=Buffer.alloc(10); h[0]=0x81; h[1]=127; h.writeBigUInt64BE(BigInt(d.length),2);} return Buffer.concat([h,d]); }
server.on("upgrade", (req, sock) => {
  const key = crypto.createHash("sha1").update(req.headers["sec-websocket-key"]+"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
  const send = (m) => { try { sock.write(frame(JSON.stringify(m))); } catch {} };
  send({type:"state", phase:"running", error:null, ended:false, restartNeeded:false, appRestart:[]});
  send({type:"config", version:1, config:{systems:ONESYS ? [{shortName:"metro", name:"Metro P25", enabled:true}] : (SITES ? [{shortName:"metro", name:"Metro P25", enabled:true, sites:[{name:"North"},{name:"South"},{name:"West"}]},{shortName:"county", name:"County", enabled:true, sites:[{name:""}]}] : [{shortName:"metro", name:"Metro P25", enabled:true},{shortName:"county", name:"County", enabled:true},{shortName:"offsys", name:"Switched Off", enabled:false}]), conventional:[], recording:{recordUnknown:!process.env.PATCHES, recordEncrypted:false}}});
  for (const s of Object.keys(TG)) send({type:"talkgroups", system:s, talkgroups: [...TG[s].map(([number, alphaTag, tag, category, description]) => ({number, mode:"D", alphaTag, description, tag, category, priority:1, preferredNac:0, preferredSite:"", ignore:false})), {number: s==="metro"?1999:599, mode:"D", alphaTag:"IGNORED ONE", description:"", tag:"Law Tac", category:"", priority:-1, preferredNac:0, preferredSite:"", ignore:true}, {number: s==="metro"?1500:550, mode:"DE", alphaTag:"ENCRYPTED ONE", description:"", tag:"Law Tac", category:"", priority:1, preferredNac:0, preferredSite:"", ignore:false}, ...Array.from({length: 20}, (_, i) => ({number: (s==="metro"?3000:600)+i, mode:"D", alphaTag:`${s} Ops ${i}`, description:"", tag:"Operations", category:"", priority:1, preferredNac:0, preferredSite:"", ignore:false}))]});
  send({type:"history", entries: hist});
  send({type:"hello", version:"0.7.2-mock", platform:"linux", api:1, surveyBands:[], capabilities:["calls"], access:"listen"});
  let buf = Buffer.alloc(0);
  sock.on("data", (d) => { buf = Buffer.concat([buf,d]); while (buf.length>=2) { let len=buf[1]&127, off=2; if(len===126){len=buf.readUInt16BE(2);off=4;} else if(len===127){len=Number(buf.readBigUInt64BE(2));off=10;} if (buf.length<off+4+len) break; const mask=buf.slice(off,off+4); const pl=Buffer.from(buf.slice(off+4,off+4+len)); for(let i=0;i<pl.length;i++) pl[i]^=mask[i%4]; const op=buf[0]&15; buf=buf.slice(off+4+len); if(op===8){sock.end();return;} if(op!==1) continue; const m=JSON.parse(pl.toString());
    if (m.type==="callsQuery") { let r = store.filter(e => (!m.system||e.record.short_name===m.system) && (m.talkgroup==null||e.record.talkgroup===m.talkgroup) && (m.unit==null||(e.record.srcList??[]).some(x=>x.src===m.unit)) && (m.from==null||e.record.start_time_ms>=m.from) && (m.to==null||e.record.start_time_ms<m.to)).sort((a,b)=>b.record.start_time_ms-a.record.start_time_ms); const start = Number(m.cursor||0); const lim=m.limit||100; send({type:"callsResult", id:m.id, entries:r.slice(start,start+lim), ...(start+lim<r.length?{next:String(start+lim)}:{})}); }
  }});
  // A predictable stream for tests that need a particular talkgroup or radio.
  let sequence = 0;
  const timer = setInterval(() => {
    const cycle = process.env.CYCLE === "1";
    const s = cycle || ONESYS || Math.random() < .6 ? "metro" : "county";
    const i = cycle ? sequence++ % TG[s].length : Math.floor(Math.random() * TG[s].length);
    const e = entry(s, i, Date.now(), 3);
    store.unshift(e);
    send({ type: "concluded", entry: e });
  }, Number(process.env.EVERY || 2500));
  sock.on("close", () => clearInterval(timer)); sock.on("error", () => clearInterval(timer));
});
server.listen(PORT, process.env.MOCK_HOST, () => console.log("mock on", PORT));
