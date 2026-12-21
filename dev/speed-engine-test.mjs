// Playback speed: the time-stretch alone, no browser. A 440 Hz tone must come out shorter or
// longer by the speed but still at 440 Hz (pitch kept). Run: node dev/speed-engine-test.mjs
import { timeStretch } from "../trp-scannerpro/player.js";
let fail = 0;
const check = (ok, msg) => (console.log(ok ? "ok  " : "FAIL", msg), ok || fail++);
for (const sr of [8000, 44100, 48000]) {
  const sec = 3, f = 440, x = new Float32Array(sr * sec);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * f * i) / sr) * 0.5;
  for (const rate of [0.6, 0.8, 1.2, 1.4, 1.6, 1.8, 2]) {
    const t0 = performance.now();
    const [y] = timeStretch([x], sr, rate);
    const ms = performance.now() - t0;
    const want = Math.round(x.length / rate);
    // pitch: count upward zero crossings in the middle (skip the ends)
    let z = 0; const a = Math.floor(y.length * 0.1), b = Math.floor(y.length * 0.9);
    for (let i = a + 1; i < b; i++) if (y[i - 1] < 0 && y[i] >= 0) z++;
    const hz = z / ((b - a) / sr);
    let peak = 0; for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(y[i]));
    check(y.length === want, `${sr} Hz, ${rate}x: length ${(y.length / sr).toFixed(2)} s (want ${(want / sr).toFixed(2)})`);
    check(Math.abs(hz - f) < 6, `${sr} Hz, ${rate}x: pitch ${hz.toFixed(1)} Hz (want ${f}), ${ms.toFixed(0)} ms`);
    check(peak > 0.4 && peak < 0.6, `${sr} Hz, ${rate}x: level ${peak.toFixed(2)} (want about 0.5)`);
  }
}
// a 60 s call at 48 kHz, slowest speed: how long the phone would wait
{
  const sr = 48000, x = new Float32Array(sr * 60);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.05) * Math.sin(i * 0.0003) * 0.5;
  const t0 = performance.now(); timeStretch([x], sr, 0.6);
  console.log(`60 s call at 0.6x: ${(performance.now() - t0).toFixed(0)} ms on this machine`);
}
console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
