// Run against the local mock. Hold the response body open to verify cancellation on the wire.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const url = process.env.URL ?? "http://localhost:8099/";
const wav = Buffer.from(await (await fetch(new URL("/calls/sample.wav",url))).arrayBuffer());
const requests = [];
const server = createServer((req,res) => {
  requests.push(res);
  res.writeHead(200, {"Content-Type":"audio/wav","Content-Length":wav.length,
    "Access-Control-Allow-Origin":new URL(url).origin});
  res.write(wav.subarray(0,44));
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
const wait = async predicate => {
  for (let i=0;i<200;i++) {
    if (predicate()) return;
    await delay(20);
  }
  assert.fail("Timed out waiting for "+predicate);
};
const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {});
try {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(url);
  await p.waitForFunction(async () => {
    window.app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.rec.connected;
  });
  await p.tap("#lcd");
  await p.evaluate(base => {
    window.s = app.scanner;
    s.urlFor = e => base + e.path;
    window.run = (...paths) => s.playSearchFrom(paths.map(path=>({...app.rec.history[0],path})),0);
    window.plays = [];
    s.player.addEventListener("playing",()=>plays.push(s.current.entry.path));
    s.player.addEventListener("error",()=>plays.push("error"));
  }, "http://127.0.0.1:"+server.address().port+"/");
  await p.tap("#menuBtn");
  await p.tap("#performanceBtn");
  await p.evaluate(()=>run("one","two","three","unused"));
  await wait(()=>requests.length===1);
  await p.waitForFunction(()=>document.querySelector("#perf-downloads").textContent==="1");
  assert(Number(await p.innerText("#perf-requests"))>=1);
  await p.evaluate(()=>{s.togglePause(); s.togglePause(); s.togglePause();});
  requests[0].end(wav.subarray(44));
  await p.evaluate(async()=>{ await s.player.audio.ready; s.togglePause(); });
  await p.waitForFunction(()=>s.player.playing && s.position>0.15);
  await wait(()=>requests.length===2);
  await p.evaluate(()=>{
    s.togglePause();
    window.saved = {buf:s.player.buf,pos:s.position};
    s.player.rate = 1.25;
    s.togglePause();
  });
  await p.waitForFunction(()=>s.player.playing);
  assert(await p.evaluate(()=>s.player.buf===saved.buf && s.player.offset===saved.pos && s.player.speedNow===1.25));
  // Pause cancels the speculative second request. Resume reloads only that copy.
  await wait(()=>requests[1].destroyed && requests.length===3);
  await p.evaluate(()=>s.skip());
  assert(await p.evaluate(()=>s.player.audio.url.endsWith("/two")));
  await p.evaluate(()=>s.skip());
  await wait(()=>requests[2].destroyed && requests.length===4);
  await p.evaluate(()=>run("replacement"));
  await wait(()=>requests[3].destroyed && requests.length===5);
  await p.evaluate(()=>{s.togglePause(); s.stopSearchPlayback();});
  await wait(()=>requests[4].destroyed);
  assert.deepEqual(requests.map(r=>r.req.url),["/one","/two","/two","/three","/replacement"]);
  assert.deepEqual(await p.evaluate(()=>plays),["one","one"]);
  assert(await p.evaluate(()=>!s.current && !s.player.buf && !s.player.audio && !s.player.ahead));
  // A transfer lost while paused must be retried, with no stale error on resume.
  await p.evaluate(()=>run("retry"));
  await wait(()=>requests.length===6);
  await p.evaluate(()=>s.togglePause());
  requests[5].destroy();
  await p.waitForFunction(()=>!s.player.audio);
  await p.evaluate(()=>s.togglePause());
  await wait(()=>requests.length===7);
  requests[6].end(wav.subarray(44));
  await p.waitForFunction(()=>!s.current);
  assert.deepEqual(await p.evaluate(()=>plays),["one","one","retry"]);
  assert(await p.evaluate(()=>!s.player.audio && !s.player.buf && !s.player.stretched.size));
  // Both calls ended before the first scheduled performance sample.
  const [report]=await Promise.all([p.waitForEvent("download"), p.tap("#perfExport")]);
  const {readFileSync}=await import("node:fs");
  const current=JSON.parse(readFileSync(await report.path(),"utf8")).currentSession.current;
  assert(current.peakWorkspace>0 && current.peakAudio>current.peakWorkspace && current.longestMs>0);
  assert.equal(current.audioSources,0);
  assert.equal(current.downloads,0);
  assert.equal(current.audioTotal,0);
  assert.equal(current.played,2);
  assert.deepEqual(errors,[]);
  console.log("PASS one request across pauses, same position and buffer, skip, replacement and stop cancel transfers");
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
}
