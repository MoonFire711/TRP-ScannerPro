import test from "node:test";
import assert from "node:assert/strict";
import { Scanner } from "../trp-scannerpro/engine.js";

const call = id => ({ path: String(id), record: { short_name: "m", talkgroup: 1, start_time_ms: id } });
function scanner() {
  const player = Object.assign(new EventTarget(), { play() {}, stop() { return 1; } });
  return new Scanner({ player, urlFor: e => e.path, store: null });
}
const end = s => s.player.dispatchEvent(new Event("ended"));
const paths = s => [...s.waitingEntries()].map(e => e.path);

test("turning off while paused prevents queued audio after Search", () => {
  const s = scanner();
  s.toggleLiveFeed();
  s.togglePause();
  s.offer(call(1));
  s.toggleLiveFeed();
  assert.equal(s.paused, false);
  s.playSearchFrom([call(2)], 0);
  s.togglePause();
  end(s); // delayed completion while paused
  assert.equal(s.current.resumeAt, 1);
  s.togglePause();
  end(s);
  assert.equal(s.current, null);
  assert.equal(s.waitingCount, 0);
  assert.equal(s.liveFeed, false);
  assert.equal(s.paused, false);
});

test("a single result preserves other matches and returns to the interrupted live call", () => {
  const s = scanner();
  s.toggleLiveFeed();
  for (let i = 1; i <= 4; i++) s.offer(call(i));
  s.playSearchFrom([2, 3, 4].map(call), 2, { autoplay: false });
  assert.deepEqual(paths(s), ["1", "2", "3"]);
  assert.equal(s.liveWaiting, true);
  for (const path of ["1", "2", "3"]) {
    end(s);
    assert.equal(s.current.entry.path, path);
    assert.equal(s.liveWaiting, true);
  }
  end(s);
  assert.equal(s.current, null);
});

test("Search replaces history and Stop keeps only unheard calls waiting for resume", () => {
  const s = scanner();
  s.toggleLiveFeed();
  for (let i = 1; i <= 6; i++) s.offer(call(i));
  end(s);
  end(s);
  s.playHistory(2);
  s.playSearchFrom([4, 5, 6].map(call), 0);
  end(s);
  assert.equal(s.current.entry.path, "5");
  s.stopSearchPlayback();
  assert.equal(s.paused, true);
  assert.deepEqual(paths(s), ["6"]);
  s.togglePause();
  assert.equal(s.current.entry.path, "6");
  s.toggleLiveFeed();
  s.playSearchFrom([call(7)], 0);
  s.togglePause();
  s.stopSearchPlayback();
  assert.equal(s.paused, false);
});

test("interrupting a full buffer preserves order and a late refill cannot undo Live Feed off", async () => {
  const s = scanner();
  let resolve;
  s.fetchBatch = refs => new Promise(done => { resolve = () => done(refs); });
  s.toggleLiveFeed();
  for (let i = 1; i <= 110; i++) s.offer(call(i));
  s.playSearchFrom([201, 202, 203].map(call), 0);
  assert.equal(s.queue.length, 100);
  assert.deepEqual(paths(s), Array.from({length:110}, (_, i) => String(i + 1)));
  s.togglePause();
  s.skipAhead(2);
  assert.equal(s.paused, false);
  assert.equal(s.current.entry.path, "203");
  s.toggleLiveFeed();
  for (let i = 0; i < 25; i++) end(s);
  s.toggleLiveFeed();
  resolve();
  await Promise.resolve();
  assert.equal(s.waitingCount, 0);
  assert.equal(s.current, null);
});

test("PAUSE alone collects, then enables Live Feed only if something is waiting", () => {
  const s = scanner();
  s.togglePause();
  s.togglePause();
  assert.equal(s.liveFeed, false);
  s.togglePause();
  s.offer(call(1));
  s.offer(call(2));
  assert.equal(s.liveFeed, false);
  assert.equal(s.current, null);
  s.togglePause();
  assert.equal(s.liveFeed, true);
  assert.equal(s.current.entry.path, "1");
  s.offer(call(3));
  assert.deepEqual(paths(s), ["2", "3"]);
  end(s);
  end(s);
  assert.equal(s.liveWaiting, true);
  end(s);
  assert.equal(s.liveWaiting, false);
  s.offer(call(4));
  assert.equal(s.current.queued, false);
});

for (const jump of [false, true]) {
  test("paused Search collects with Live Feed off, returns in order on " + (jump ? "tap" : "completion"), () => {
    const s = scanner();
    s.playSearchFrom([call(8),call(9)], 0);
    s.togglePause();
    s.offer(call(1));
    s.offer(call(2));
    assert.equal(s.liveFeed, false);
    if (jump) {
      s.toggleLiveFeed();
      assert.equal(s.liveFeed,true);
      assert.equal(s.paused,true);
      assert.equal(s.current.entry.path,"8");
      assert.deepEqual(paths(s),["1","2"]);
      s.toggleLiveFeed();
    } else {
      s.togglePause();
      end(s);
      assert.equal(s.current.entry.path, "9");
      end(s);
    }
    assert.equal(s.liveFeed, true);
    assert.equal(s.current.entry.path, "1");
    s.offer(call(3));
    assert.deepEqual(paths(s), ["2", "3"]);
  });
}

test("Stop keeps a pause-only backlog silent until explicitly resumed", () => {
  const s = scanner();
  s.playSearchFrom([call(1)], 0);
  s.togglePause();
  s.offer(call(2));
  s.stopSearchPlayback();
  assert.equal(s.paused, true);
  assert.equal(s.liveFeed, false);
  assert.equal(s.current, null);
  s.catchUpQueue();
  assert.equal(s.liveFeed, true);
  assert.equal(s.current.entry.path, "2");
});

test("Search Live Feed toggle preserves playback and clears queued calls even while paused", () => {
  const s = scanner();
  s.playSearchFrom([call(1),call(2)],0);
  s.toggleSearchLive();
  s.offer(call(3));
  assert.deepEqual(paths(s),["3"]);
  s.togglePause();
  s.toggleSearchLive();
  s.offer(call(4));
  assert.deepEqual(paths(s),[]);
  assert.equal(s.paused,true);
  s.togglePause();
  assert.equal(s.current.entry.path,"1");
  assert.equal(s.liveFeed,false);
  end(s);
  assert.equal(s.current.entry.path,"2");
  s.toggleSearchLive();
  s.offer(call(5));
  end(s);
  assert.equal(s.current.entry.path,"5");
});

test("patch switch filters current live, waiting and overflow calls, but leaves Search intact", () => {
  const s = scanner();
  const patch = id => {
    const e = call(id);
    e.record.patched_talkgroups = [1,2];
    return e;
  };
  s.toggleLiveFeed();
  s.offer(patch(1));
  assert.equal(s.current.entry.path, "1");
  for (let i=2; i<=105; ++i) s.offer(patch(i));
  assert.equal(s.waitingCount,104);
  s.setPlayPatched(false);
  assert.equal(s.current,null);
  assert.equal(s.waitingCount,0);
  s.offer(patch(106));
  assert.equal(s.current,null);
  s.playSearchFrom([patch(1),patch(2)],0);
  s.setPlayPatched(false);
  assert.equal(s.current.entry.path,"1");
  s.offer(call(107));
  end(s);
  assert.equal(s.current.entry.path,"2");
  end(s);
  assert.equal(s.current.entry.path,"107");
  s.setPlayPatched(true);
  s.offer(patch(108));
  assert.deepEqual(paths(s),["108"]);
});

for (const autoplay of [true,false]) {
  test("main Live Feed key collects first, then jumps in queue order, autoplay " + autoplay, () => {
    const s = scanner();
    s.playSearchFrom([call(1),call(2)],0,{autoplay});
    const current=s.current, run=s.search;
    s.toggleLiveFeed();
    assert.equal(s.current,current);
    assert.equal(s.search,run);
    assert.equal(s.liveFeed,true);
    s.offer(call(3));
    s.offer(call(4));
    assert.deepEqual(paths(s),["3","4"]);
    s.toggleLiveFeed();
    assert.equal(s.search,null);
    assert.equal(s.current.entry.path,"3");
    assert.deepEqual(paths(s),["4"]);
    assert.equal(s.liveFeed,true);
  });
}

test("first main Live Feed tap lets Search finish before playing new arrivals", () => {
  const s=scanner();
  s.playSearchFrom([call(1),call(2)],0);
  s.toggleLiveFeed();
  s.offer(call(3));
  end(s);
  assert.equal(s.current.entry.path,"2");
  end(s);
  assert.equal(s.current.entry.path,"3");
});

test("History continues through disabled Search calls, then applies Select TG to queued and live calls", () => {
  for (const useList of [false, true]) {
    const s = scanner();
    const disabled = id => ({path:String(id), record:{...call(id).record, talkgroup:2}});
    if (useList) s.setSelection(["m:1"]);
    else s.setEnabled(["m:2"], false);
    s.toggleLiveFeed();
    s.playSearchFrom([call(1), disabled(2), call(3)], 0);
    end(s); end(s); end(s);
    assert.deepEqual(s.played.map(e => e.path), ["3","2","1"]);
    s.playHistory(2);
    s.offer(disabled(4));
    s.offer(call(5));
    assert.deepEqual(paths(s), ["5"]);
    end(s);
    assert.equal(s.current.entry.path, "2");
    assert.equal(s.current.from, "replay");
    end(s);
    assert.equal(s.current.entry.path, "3");
    end(s);
    assert.equal(s.current.entry.path, "5");
    end(s);
    s.offer(disabled(6));
    assert.equal(s.current, null);
    assert.equal(s.isEnabled("m:2"), false);
  }
});
