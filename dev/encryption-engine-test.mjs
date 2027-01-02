import test from "node:test";
import assert from "node:assert/strict";
import {Scanner, encryption, noAudio, droppedEncrypted} from "../trp-scannerpro/engine.js";

const call = (path, fields = {}) => ({path, record:{short_name:"metro", talkgroup:1500,
  start_time:1, call_length:3, encrypted:1, ...fields}});
const locked = path => call(path, {call_length_ms:0});
const clear = path => call(path, {encrypted:0});
const dec = call("dec", {decrypted:1});
function setup(options = {}) {
  const player = Object.assign(new EventTarget(), {play(){}, stop(){return 0;}, unlocked:true});
  const s = new Scanner({player, urlFor:e=>e.path});
  s.setEncryption({...s.encryption, ...options});
  s.toggleLiveFeed();
  return {s, end:()=>player.dispatchEvent(new Event("ended"))};
}

test("reported audio and encryption flags are independent", () => {
  assert.equal(encryption(dec),"DEC");
  assert.equal(encryption(call("short",{call_length:0,call_length_ms:125})),"MIX");
  assert.equal(encryption(locked("a")),"ENC");
  assert.equal(encryption(clear("clear")),"");
  assert.equal(noAudio({...dec,audio:false}),true);
  const {s} = setup();
  s.offer(locked("x"));
  assert.equal(s.historyRows.length,0);
  s.offer(call("mix"));
  assert.equal(s.current.entry.path,"mix");
  s.offer(dec);
  assert.equal(s.waitingCount,1);
});

test("activity respects selection and caps and never interrupts or moves replay", () => {
  const {s,end} = setup({showNoAudio:true, showSkipped:true, limit:10, playDecrypted:false});
  s.offer(clear("first")); end(); s.offer(clear("second"));
  s.offer(dec);
  assert.equal(s.current.entry.path,"second");
  assert.equal(s.waitingCount,0);
  assert.equal(s.historyRows[0].path,"dec");
  end();
  s.replay();
  assert.equal(s.current.entry.path,"second");
  s.playHistory(2);
  for (let n=0;n<15;n++) s.offer(locked("x"+n));
  assert.equal(s.historyRows.length,12);
  assert.equal(s.current.entry.path,"first");
  assert.equal(s.playHistory(0),false);
  end();
  assert.equal(s.current.entry.path,"second");
  end();
  assert.equal(s.current,null);
  s.avoided.add("metro:1500");
  s.offer(locked("avoid"));
  assert.equal(s.historyRows[0].path,"x14");
  s.setEncryption({...s.encryption,showNoAudio:false});
  assert.deepEqual(s.historyRows.map(e=>e.path),["second","first"]);
});

test("manual playback, autoplay, unsaved events and startup", () => {
  const {s,end} = setup({playMixed:false,playDecrypted:false,showSkipped:true,showNoAudio:true});
  const loss = {stage:"notSaved",why:"encrypted",system:"metro",talkgroup:1500,startTime:1,lengthS:2,callNum:9};
  assert.equal(droppedEncrypted({...loss,why:"short"}),null);
  s.addStartup([droppedEncrypted(loss),dec],0,5000);
  assert.equal(s.historyRows.length,2);
  assert.equal(s.playHistory(0),false);
  assert.equal(s.playHistory(1),true);
  assert.equal(s.current.entry.path,"dec");
  end();
  s.playSearchFrom([dec,locked("a"),call("mix"),clear("b")],0);
  assert.equal(s.current.entry.path,"dec");
  end();
  assert.equal(s.current.entry.path,"b");
});

test("changing playback controls while queued keeps the current audio", () => {
  const {s,end} = setup({showSkipped:true});
  s.offer(clear("playing"));
  s.offer(dec);
  s.offer(call("mix"));
  s.offer(clear("next"));
  s.setEncryption({...s.encryption, playDecrypted:false, playMixed:false});
  assert.equal(s.current.entry.path,"playing");
  assert.equal(s.waitingCount,1);
  assert.deepEqual(s.historyRows.map(e=>e.path),["mix","dec","playing"]);
  assert.equal(s.playSearchFrom([locked("x")],0),false);
  end();
  assert.equal(s.current.entry.path,"next");
});
