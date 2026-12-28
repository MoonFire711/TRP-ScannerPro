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

const report = (pattern, defs=[page]) =>
  signalDiagnostics({talkgroup:2001, tone_patterns:[pattern]}, defs).patterns[0];

test("diagnostics separate missing data, configuration and talkgroup filters", () => {
  assert.match(signalDiagnostics({},[page]).message, /No saved tone patterns/);
  assert.match(signalDiagnostics({tones:[{}]},[page]).message, /Individual tones/);
  assert.match(report(heard,[]).message, /No signal definitions/);
  assert.match(report(heard,[{...page,pattern:"beep"}]).message, /No signal of this type/);
  assert.match(report(heard,[{...page,talkgroups:["2002"]}]).message, /Talkgroup 2001 excluded.*EMS/);
  assert.deepEqual(report(heard).names, ["EMS"]);
  assert.match(report({...heard,tones:[788]}).message,/Tone count/);
  assert.match(report({...heard,tones:[788,null]}).message,/Invalid/);
});

test("closest eligible signal uses playback tolerances", () => {
  const p = {...heard,origin:"audio",tones:[775,880]};
  const far = {...page,id:"Fire",tonesHz:[780,1200]};
  const near = report(p,[far,page]);
  assert.equal(near.state,"near");
  const [c] = near.comparisons;
  assert.equal(c.name,"EMS");
  assert.equal(c.tones[0].delta,13.5);
  assert.equal(c.tones[0].limit.toFixed(2),"11.83");
  assert.equal(c.required,0.22);
  assert.deepEqual(report(p,[{...page,extraTolerancePct:1}]).names,["EMS"]);
  assert.deepEqual(report({...p,origin:"frame"}).names,["EMS"]);
  assert.equal(report(p,[far]).state,"miss");
});

test("minimum is the total extra setting rounded up for both tones", () => {
  const p = {...heard,origin:"audio",tones:[781.25,895]};
  const [c] = report(p,[{...page,extraTolerancePct:0.1}]).comparisons;
  assert.deepEqual(c.tones.map(t=>t.pass),[true,false]);
  assert.equal(c.required,0.33);
  assert.ok(!match({...page,extraTolerancePct:0.32},p));
  assert.ok(match({...page,extraTolerancePct:c.required},p));
  assert.match(report({...heard,tones:[879,788.5]}).message,/reversed/);
});

test("recorded and current IDs remain separate and overlapping definitions are flagged", () => {
  const defs = [1000,999].map((hz,i)=>({...page,id:"S"+i,tonesHz:[1000,hz]}));
  const p = {...heard,origin:"audio",tones:[1020,1000],signals:["Old"]};
  const result = report(p,defs);
  assert.deepEqual(result.recorded,["Old"]);
  assert.deepEqual(result.shared,["S1"]);
  assert.deepEqual(result.overlap,["S1"]);
  assert.deepEqual(report({...p,tones:[1000,1000]},defs).names,["S0","S1"]);
  assert.deepEqual(p.tones,[1020,1000]);
});

test("TRP long signals also accept individual beeps from 0.85 s, in one direction only",()=>{
  const long={id:"Long",pattern:"long",talkgroups:["2001"],tonesHz:[660]};
  const beep={...long,id:"Beep",pattern:"beep"};
  for(const seconds of [0.5,0.84,0.85,0.86,0.98]) {
    const p={pattern:"beep",origin:"audio",tones:[659.87],lengths:[seconds],len:seconds};
    assert.equal(match(long,p,2001),seconds>=0.85);
    assert.equal(report(p,[long]).state,seconds>=0.85?"match":"miss");
    assert(match(beep,p,2001));
    assert(!match(long,p,2002));
    assert(!match(long,{...p,tones:[710]},2001));
    assert(!match(long,{...p,pattern:"pulsed",len:3},2001));
    assert(!match(beep,{...p,pattern:"long"},2001));
  }
  const p={pattern:"beep",tones:[660],len:2};
  assert(!match(long,p,2001));
  assert(!match(long,{...p,lengths:[0.4,0.4,0.4]},2001));
  assert.deepEqual(report({...p,lengths:[0.98]},[long,beep]).names,["Long","Beep"]);
});

test("saved signals take precedence over earlier inferred signals without duplicates",()=>{
  const p = {...heard, pos:2, signals:["Saved"]};
  const matches = signalMatches({talkgroup:20341,tone_patterns:[{...heard,pos:0},p]},[page]);
  assert.deepEqual([...matches.keys()],["Saved","EMS"]);
  assert.equal(matches.get("EMS").length,2);
  assert.deepEqual(signalMatches({signals:["Saved"]},[]).get("Saved"),[]);
});

test("tolerance boundaries use TRP's single precision for audio and frame tones",()=>{
  const def={id:"Page",pattern:"long",tonesHz:[660]};
  const tone=(hz,origin)=>({pattern:"long",tones:[hz],origin});
  // 669.9 rounds up to 669.9000244 in the recorder.
  assert(!match(def,tone(669.9,"audio")));
  assert(match(def,tone(669.89,"audio")));
  assert(match(def,tone(679,"frame")));
  assert(!match(def,tone(679.01,"frame")));
});
