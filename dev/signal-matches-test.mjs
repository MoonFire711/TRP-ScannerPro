import test from "node:test";
import assert from "node:assert/strict";
import { signalMatches, signalDiagnostics } from "../trp-scannerpro/signal-matches.js";

const page = {id:"EMS", pattern:"two_tone", tonesHz:[788.5,879]};
const heard = {pattern:"two_tone", tones:[781.25,875], origin:"frame", pos:2};
const match = (def, p = heard, tg = 20341) =>
  signalMatches({talkgroup:tg, tone_patterns:[p]}, [def]).has(def.id);

test("TRP paging tones use the recorded origin, order and extra tolerance", () => {
  assert.ok(match(page));
  const audio = {origin:"audio",pattern:"two_tone",tones:[788,880]};
  assert.ok(match({...page,lengthsS:[1,3]}, {...audio,lengths:[0.8,3.1]}));
  assert.ok(!match(page, {...audio,tones:[775,880]}));
  assert.ok(match(page, {...heard,tones:[775,880]}));
  assert.ok(!match(page, {...heard,tones:[875,781.25]}));
  assert.ok(!match(page, {...heard,pattern:"hi_low"}));
  assert.ok(match({...page,extraTolerancePct:2.5}, {...audio,tones:[760,880]}));
  assert.ok(!match(page, {...audio,tones:[760,880]}));
});

test("talkgroup filters match whole IDs, ranges and wildcards", () => {
  for (const rules of [[],["20341"],[20341],["20340 - 20341"],["20400-20341"],["203*"],["1","2?3*1"],["*41"],["20341*"]])
    assert.ok(match({...page,talkgroups:rules}), JSON.stringify(rules));
  for (const rule of ["20342","2034","1-20340","204*","2034??","*42","bad"])
    assert.ok(!match({...page,talkgroups:[rule]}),rule);
});

test("KNOX and DTMF are distinct, leading zeros matter, Morse ignores case", () => {
  const code = {id:"Siren",pattern:"digits",digits:"0123"};
  assert.ok(match(code,code));
  assert.ok(!match(code,{...code,knox:true}));
  assert.ok(match({...code,knox:true},{...code,knox:true}));
  assert.ok(!match(code,{...code,digits:"123"}));
  const cw = {id:"Base",pattern:"morse",digits:"KAB123"};
  assert.ok(match(cw,{...cw,digits:"kab123",tones:[990]}));
  assert.ok(!match(cw,{...cw,digits:"kab124"}));
});

test("all saved tone types require complete, ordered tone lists", () => {
  for (const pattern of ["hi_low","beep","long","pulsed","sequence"]) {
    const tones = pattern === "hi_low" ? [900,1200] : [900];
    const def = {id:"test",pattern,tonesHz:tones};
    assert.ok(match(def,{pattern,tones}));
    assert.ok(!match(def,{pattern,tones:[]}));
    assert.ok(!match(def,{pattern,tones:[...tones,900]}));
  }
  assert.ok(!match(page,{pattern:"two_tone"}));
  assert.ok(!match({...page,pattern:"other"},{...heard,pattern:"other"}));
  assert.equal(signalMatches({tones:[{value:"788.5"}]},[page]).size,0);
});

test("recorded IDs survive, new matches follow time order, and occurrences stay separate", () => {
  const later = {...heard,pos:8,signals:["old","EMS"]};
  const record = {talkgroup:20341,signals:["old","EMS"],tone_patterns:[later,heard]};
  const original = structuredClone(record);
  const found = signalMatches(record,[page]);
  assert.deepEqual([...found.keys()],["EMS","old"]);
  assert.deepEqual(found.get("EMS"),[heard,later]);
  assert.deepEqual(found.get("old"),[later]);
  assert.deepEqual(record,original);
  assert.deepEqual([...signalMatches(record,[]).keys()],["old","EMS"]);
  assert.deepEqual([...signalMatches({signals:["b","a"]},[]).keys()],["b","a"]);
});

test("diagnostics separate missing data, configuration and talkgroup filters", () => {
  const record = {talkgroup:2001, tone_patterns:[heard]};
  assert.match(signalDiagnostics({},[page])[0], /No saved tone patterns/);
  assert.match(signalDiagnostics({tones:[{}]},[page])[0], /Individual tones/);
  assert.match(signalDiagnostics(record,[])[0], /No signal definitions/);
  assert.match(signalDiagnostics(record,[{...page,pattern:"beep"}])[0], /No signal of this type/);
  assert.match(signalDiagnostics(record,[{...page,talkgroups:["2002"]}])[0], /Talkgroup 2001 excluded/);
  assert.match(signalDiagnostics(record,[page])[0], /Matched EMS/);
});

test("diagnostics report the closest eligible signal using the same tolerance as playback", () => {
  const record = {tone_patterns:[{...heard,origin:"audio",tones:[775,880]}]};
  const far = {...page,id:"Fire",tonesHz:[780,1200]};
  assert.match(signalDiagnostics(record,[far,page])[0], /EMS, tone 1.*775 Hz.*788.5 Hz.*13.50 Hz, allowed 11.83 Hz/);
  assert.match(signalDiagnostics(record,[{...page,extraTolerancePct:1}])[0], /Matched EMS/);
  record.tone_patterns[0].origin = "frame";
  assert.match(signalDiagnostics(record,[page])[0], /Matched EMS/);
});
