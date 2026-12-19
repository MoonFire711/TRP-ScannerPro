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
function allows(def, tg) {
  const rules = def.talkgroups ?? [];
  return Array.isArray(rules) && (!rules.length || (Number.isInteger(tg) && rules.some(rule => includesTalkgroup(rule, tg))));
}

// Only Call Details needs the largest out-of-tolerance difference.
function matches(def, p, miss) {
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
  for (const [i, hz] of tones.entries()) {
    const heard = p.tones[i];
    if (!Number.isFinite(hz) || !Number.isFinite(heard) || hz <= 0 || heard <= 0) return false;
    const frameTolerance = 15.7 + 0.005 * hz;
    if (hz + frameTolerance < 156.25 || hz - frameTolerance > 3812.5) return false;
    const tolerance = p.origin === "frame" ? frameTolerance : 0.015 * hz;
    const limit = tolerance + hz * extra / 100;
    const delta = Math.abs(hz - heard);
    if (delta > limit) {
      if (!miss) return false;
      matched = false;
      if (delta - limit > (miss.excess ?? 0))
        Object.assign(miss, {i, hz, heard, delta, limit, excess:delta - limit});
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
      if (validId(def) && p.pattern === def.pattern && allows(def, record.talkgroup) && matches(def, p)) ids.add(def.id);
    }
    for (const id of ids) add(id).push(p);
  }
  return results;
}

export function signalDiagnostics(record, defs) {
  const patterns = Array.isArray(record.tone_patterns) ? record.tone_patterns.filter(Boolean) : [];
  if (!patterns.length) return [record.tones?.length
    ? "Individual tones were saved, but no tone patterns. Current signals cannot be checked."
    : "No saved tone patterns. Current signals cannot be checked."];
  const configured = defs.filter(validId);
  if (!configured.length) return ["No signal definitions available for this system."];
  return patterns.map(p => {
    const label = [Number.isFinite(p.pos) ? p.pos + " s" : "", p.pattern?.replace?.(/_/g, " ") || "Unknown pattern",
      toneKinds.has(p.pattern) ? (p.origin === "frame" ? "frame" : "audio tolerance") : ""].filter(Boolean).join(" · ");
    const same = configured.filter(d => d.pattern === p.pattern);
    if (!same.length) return label + " — No signal of this type configured.";
    const eligible = same.filter(d => allows(d, record.talkgroup));
    if (!eligible.length) return label + " — Talkgroup " + (record.talkgroup ?? "unknown") + " excluded by signal filters.";
    const found = [];
    let closest;
    for (const d of eligible) {
      const miss = {name:d.name?.trim() || d.id};
      if (matches(d, p, miss)) found.push(miss.name);
      else if (miss.excess && (!closest || miss.excess < closest.excess)) closest = miss;
    }
    if (found.length) return label + " — Matched " + found.join(", ") + ".";
    if (closest) {
      const {name, i, heard, hz, delta, limit} = closest;
      return label + " — Closest signal " + name + ", tone " + (i + 1) + ". Saved " + heard +
        " Hz, expected " + hz + " Hz. Difference " + delta.toFixed(2) + " Hz, allowed " + limit.toFixed(2) + " Hz.";
    }
    if (p.pattern === "digits" || p.pattern === "morse") return label + " — Code or format does not match.";
    if (!Array.isArray(p.tones) || !p.tones.length) return label + " — No frequencies saved for this pattern.";
    if (!eligible.some(d => d.tonesHz?.length === p.tones.length)) return label + " — Tone count does not match.";
    return label + " — Invalid or unsupported tone data.";
  });
}
