// Match the recorder's saved patterns against today's system definitions.
// Mirrors TRP's Signal::matches_heard and talkgroup_matches.
function includesTalkgroup(rule, tg) {
  const pattern = String(rule).trim();
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(pattern);
  if (range) {
    const a = Number(range[1]), b = Number(range[2]);
    return Math.max(a, b) <= 0xffffffff && tg >= Math.min(a, b) && tg <= Math.max(a, b);
  }
  // Track matching prefixes of the decimal ID. * consumes zero or more digits.
  const text = String(tg);
  let ends = new Set([0]);
  for (const ch of pattern) {
    if (ch === "*") {
      for (let i = Math.min(...ends); i <= text.length; i++) ends.add(i);
    } else {
      const next = new Set();
      for (const i of ends) if (i < text.length && (ch === "?" || ch === text[i])) next.add(i + 1);
      if (!next.size) return false;
      ends = next;
    }
  }
  return ends.has(text.length);
}

const lowerAscii = text => text.replace(/[A-Z]/g, c => c.toLowerCase());
const toneKinds = new Set(["two_tone", "hi_low", "long", "pulsed", "sequence", "beep"]);

const validId = def => typeof def?.id === "string" && /^[A-Za-z0-9_-]+$/.test(def.id);
// TRP 0.8.4+ also tests a nearly one-second beep against long-tone rules.
// Use the first tone's length, never the total span of a repeating pattern.
const f32 = Math.fround;
function compatiblePattern(def, p) {
  return def.pattern === p.pattern || (def.pattern === "long" && p.pattern === "beep" &&
    Number.isFinite(p.lengths?.[0]) && f32(p.lengths[0]) >= f32(0.85));
}
function allows(def, tg) {
  const rules = def.talkgroups ?? [];
  return Array.isArray(rules) && (!rules.length || (Number.isInteger(tg) && rules.some(rule => includesTalkgroup(rule, tg))));
}

// Playback takes the fast boolean path. Only Call Details collects measurements.
function toleranceLimit(hz, base, extra) {
  return f32(base + f32(f32(hz * f32(extra)) / 100));
}
function matches(def, p, measurements) {
  if (p.pattern === "digits" || p.pattern === "morse") {
    const want = typeof def.digits === "string" && def.digits.trim();
    if (!want || typeof p.digits !== "string") return false;
    return p.pattern === "morse" ? lowerAscii(want) === lowerAscii(p.digits)
      : !!def.knox === !!p.knox && want === p.digits;
  }
  const tones = def.tonesHz;
  if (!toneKinds.has(p.pattern) || !Array.isArray(tones) || !tones.length ||
      !Array.isArray(p.tones) || tones.length !== p.tones.length) return false;
  if ((p.pattern === "two_tone" || p.pattern === "hi_low") && tones.length !== 2) return false;
  const extra = def.extraTolerancePct ?? 0;
  if (!Number.isFinite(extra)) return false;
  let matched = true;
  // TRP 0.9.0 uses single precision at each step, including at tolerance boundaries.
  for (const [i, tone] of tones.entries()) {
    if (!Number.isFinite(tone) || !Number.isFinite(p.tones[i])) return false;
    const hz = f32(tone), heard = f32(p.tones[i]);
    if (!Number.isFinite(hz) || !Number.isFinite(heard) || hz <= 0 || heard <= 0) return false;
    const frameTolerance = f32(f32(15.7) + f32(f32(0.005) * hz));
    if (f32(hz + frameTolerance) < 156.25 || f32(hz - frameTolerance) > 3812.5) return false;
    const tolerance = p.origin === "frame" ? frameTolerance : f32(f32(0.015) * hz);
    const limit = toleranceLimit(hz, tolerance, extra);
    const delta = Math.abs(f32(hz - heard));
    if (measurements) measurements.push({hz, heard, delta, base:tolerance, limit, pass:delta <= limit});
    if (delta > limit) {
      if (!measurements) return false;
      matched = false;
    }
  }
  return matched;
}

const idsOf = obj => Array.isArray(obj.signals) ? obj.signals.filter(id => typeof id === "string" && id) : [];

// Each ID appears once, with all its occurrences for Call Details. Never write
// inferred IDs into the original recording: a later config can change the match.
export function signalMatches(record, defs) {
  const patterns = Array.isArray(record.tone_patterns) ? record.tone_patterns.filter(Boolean) : [];
  const recorded = idsOf(record);
  const results = new Map();
  const add = id => {
    if (!results.has(id)) results.set(id, []);
    return results.get(id);
  };
  // With only a call-level ID there is no time to sort it by. Keep TRP's order.
  const timed = new Set(patterns.flatMap(idsOf));
  if (recorded.some(id => !timed.has(id))) recorded.forEach(add);
  patterns.sort((a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity));
  for (const p of patterns) {
    const ids = new Set(idsOf(p));
    for (const def of defs) {
      if (validId(def) && compatiblePattern(def, p) && allows(def, record.talkgroup) && matches(def, p)) ids.add(def.id);
    }
    for (const id of ids) add(id).push(p);
  }
  // Keep inferred matches on older recordings, but never let one displace
  // a saved signal for the display or backlight. Preserve order within each group.
  for (const id of recorded) timed.add(id);
  if (timed.size && results.size > timed.size) {
    for (const [id, occurrences] of [...results]) {
      if (timed.has(id)) continue;
      results.delete(id);
      results.set(id, occurrences);
    }
  }
  return results;
}

const definitionName = d => d.name?.trim() || d.id;

// Extra tolerance is one setting shared by all tones, not an increment to add
// to the current setting. Round up and check the actual matcher at the boundary.
function minimumExtra(rows) {
  let required = 0;
  for (const {hz,delta,base} of rows) required = Math.max(required, (delta - base) * 100 / hz);
  const rounded = Math.floor(required * 100);
  return (rounded + Number(rows.some(t => t.delta > toleranceLimit(t.hz, t.base, rounded / 100)))) / 100;
}

function compare(def, p) {
  const tones = [];
  const pass = matches(def, p, tones);
  if (!tones.length || tones.length !== p.tones.length) return null;
  const extra = def.extraTolerancePct ?? 0;
  const required = minimumExtra(tones);
  const reversed = !pass && p.pattern === "two_tone" && matches(def, {...p, tones:[...p.tones].reverse()});
  // Rank by the largest miss in Hz, breaking ties by total distance.
  let excess = 0, distance = 0;
  for (const t of tones) {
    excess = Math.max(excess, t.delta - t.limit);
    distance += t.delta;
  }
  return {def, name:definitionName(def), tones, extra, required, pass, reversed, excess, distance};
}

function diagnose(p, defs, tg) {
  const fail = message => ({state:"miss", message, comparisons:[]});
  if (!defs.length) return fail("No signal definitions available for this system.");
  const same = defs.filter(d => compatiblePattern(d, p));
  if (!same.length && p.pattern === "beep" && defs.some(d => d.pattern === "long")) {
    return fail(Number.isFinite(p.lengths?.[0])
      ? "This beep is shorter than the 0.85 s minimum for a long tone signal."
      : "No individual beep duration saved. A long tone signal requires at least 0.85 s.");
  }
  if (!same.length) return fail("No signal of this type configured. Check the pattern type.");
  const eligible = same.filter(d => allows(d, tg));
  const blocked = same.filter(d => !allows(d, tg) && matches(d, p)).map(definitionName);
  if (!eligible.length) {
    const excluded = "Talkgroup " + (tg ?? "unknown") + " excluded by signal filters.";
    return fail(excluded + (blocked.length ? " Otherwise matches " + blocked.join(", ") + "." : ""));
  }
  const result = diagnoseEligible(p, eligible);
  if (blocked.length) result.filtered = "Talkgroup " + tg + " excluded by signal filters for " + blocked.join(", ") + ".";
  return result;
}

function diagnoseEligible(p, eligible) {
  const fail = message => ({state:"miss", message, comparisons:[]});
  if (p.pattern === "digits" || p.pattern === "morse") {
    const names = eligible.filter(d => matches(d,p)).map(definitionName);
    return names.length ? {state:"match", names, comparisons:[]} : fail("Code or format does not match.");
  }
  if (!Array.isArray(p.tones) || !p.tones.length) return fail("No frequencies saved for this pattern.");
  if (!eligible.some(d => d.tonesHz?.length === p.tones.length)) return fail("Tone count does not match.");
  const candidates = eligible.map(d => compare(d,p)).filter(Boolean);
  if (!candidates.length) return fail("Invalid or unsupported tone data.");
  const matched = candidates.filter(c => c.pass);
  if (matched.length) return {state:"match", names:matched.map(c => c.name), comparisons:matched};
  candidates.sort((a,b) => a.excess - b.excess || a.distance - b.distance);
  const closest = candidates[0];
  const reversed = candidates.filter(c => c.reversed);
  if (reversed.length) return {
    state:"miss", message:"Tone A and B appear reversed for " + reversed.map(c => c.name).join(", ") + ". Check the order before changing tolerance.",
    comparisons:reversed
  };
  // A near match is a diagnostic hint, never a signal match. Avoid treating
  // unrelated, far-away frequencies as close just because no other rule exists.
  const near = closest.tones.every(t => t.delta <= t.limit + t.base);
  const result = {state:near ? "near" : "miss", comparisons:[closest],
    message:near ? "Outside frequency tolerance." : "Outside frequency tolerance. Check the signal and pattern before widening tolerance."};
  // Check the actual sample separately from a potential overlap of two
  // acceptance windows. Changing one definition never edits the others.
  const others = candidates.slice(1);
  result.shared = others.filter(c => matches({...c.def, extraTolerancePct:closest.required},p)).map(c=>c.name);
  result.overlap = others.filter(c => closest.tones.every((t,i) =>
    Math.abs(t.hz - c.tones[i].hz) <= t.base + t.hz * closest.required / 100 + c.tones[i].limit)).map(c=>c.name);
  return result;
}

export function signalDiagnostics(record, defs) {
  const patterns = Array.isArray(record.tone_patterns) ? record.tone_patterns.filter(Boolean) : [];
  const configured = defs.filter(validId);
  const name = id => {
    const def = configured.find(d => d.id === id);
    return def ? definitionName(def) : id;
  };
  const timed = new Set(patterns.flatMap(idsOf));
  const recorded = idsOf(record).filter(id=>!timed.has(id)).map(name);
  const individual = Array.isArray(record.tones) ? record.tones.filter(t=>t != null) : [];
  const message = patterns.length ? "" : individual.length
    ? "Individual tones were saved, but no tone patterns. Current signals cannot be checked."
    : "No saved tone patterns. Current signals cannot be checked.";
  patterns.sort((a,b) => (a.pos ?? Infinity) - (b.pos ?? Infinity));
  return {recorded, message, individual, patterns:patterns.map(pattern => ({
    pattern, recorded:idsOf(pattern).map(name), ...diagnose(pattern, configured, record.talkgroup)
  }))};
}
