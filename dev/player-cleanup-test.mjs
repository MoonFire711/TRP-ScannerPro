import test from "node:test";
import assert from "node:assert/strict";
import { StreamPlayer } from "../trp-scannerpro/player.js";

test("release alert and call sources while preserving paused audio", async () => {
  const player = new StreamPlayer({}, "");
  player.ctx = {
    currentTime: 0,
    createBufferSource: () => ({
      connect() {}, start() {},
      stop() { this.stopped = true; },
      disconnect() { this.disconnected = true; },
    }),
  };
  player.resume = () => {};
  let loads = 0, ends = 0;
  player.addEventListener("ended", () => ends++);
  player._loadAudio = async () => {
    loads++;
    return {duration: 1, length: 1, numberOfChannels: 1, getChannelData: () => [1]};
  };
  await player.play("call", 0, {duration: 0.2});
  const lead = player.leadSrc, first = player.src;
  lead.onended();
  assert.equal(player.leadSrc, null);
  assert.equal(ends, 0);
  player.stop({keepAudio:true});
  assert.ok(first.stopped && player.buf);
  await player.play("call");
  assert.equal(loads, 1);
  const second = player.src;
  player.stretched.set(1.2, {duration: 0.8});
  player.rate = 1.2;
  const last = player.src;
  last.onended();
  assert.equal(ends, 1);
  assert.equal(player.audio, null);
  assert.equal(player.buf, null);
  assert.equal(player.stretched.size, 0);
  for (const src of [lead, first, second, last]) {
    assert.ok(src.disconnected);
    assert.equal(src.onended, null);
  }
});
