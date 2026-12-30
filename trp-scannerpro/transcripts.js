import { beginRequest } from "./performance.js?v=1.6.5-34";
// TRP sends transcripts separately after a call concludes. Keep text in memory only.
import { completedMs, tgKey } from "./engine.js?v=1.6.5-34";

const recent = new Map();
const pending = new Set();
const lastCheck = new Map();
const learned = new Map();
const checked = new WeakSet();
const MISS_LIMIT = 3;
const WEEK = 7 * 86400000;
let saveTimer, saveLearned;
const textOf = p => p?.kind === "transcript" && typeof p.data?.text === "string" ? p.data.text.trim() : "";

function embedded(e) {
  for (const list of [e?.products, e?.record?.products]) {
    if (Array.isArray(list)) for (const p of list) if (textOf(p)) return textOf(p);
  }
  return "";
}

function bounded(map, key, value, limit) {
  map.delete(key);
  map.set(key, value);
  while (map.size > limit) map.delete(map.keys().next().value);
}

function saveState(key, state) {
  bounded(learned, key, state, 2000);
  if (!saveTimer) saveTimer = setTimeout(() => {
    saveTimer = null;
    saveLearned?.();
  }, 500);
}

// Listen clients cannot read plugin settings. Live products are fresh evidence,
// but replaying or searching older calls must never undo a suspension.
function learn(record, live = false) {
  if (!record?.short_name || record.talkgroup == null) return;
  const key = tgKey(record.short_name, record.talkgroup);
  const state = learned.get(key);
  const now = Date.now();
  const seen = live ? now : Math.min(completedMs({record}), now);
  if (!Number.isFinite(seen) || now - seen >= WEEK) return;
  if (!live && state && seen <= state.time) return;
  if (state && !state.misses && seen - state.time < 3600000) return;
  saveState(key, {time: seen, misses: 0});
}

export function transcriptTimedOut(e) {
  // Count only distinct waits with a successful metadata lookup. Network
  // failures, skipped calls and short calls provide no evidence.
  if (!checked.delete(e) || transcript(e)) return;
  const key = tgKey(e.record.short_name, e.record.talkgroup);
  const state = learned.get(key);
  if (!state || state.misses >= MISS_LIMIT) return;
  saveState(key, {time: Date.now(), misses: state.misses + 1});
}

export function expectsTranscript(e) {
  const state = learned.get(tgKey(e.record.short_name, e.record.talkgroup));
  return !!state && state.misses < MISS_LIMIT && Date.now() - state.time < WEEK;
}

export function transcript(e) {
  return recent.get(e?.record?.transmission_id) || recent.get(e?.path) || embedded(e);
}

let notify;
function remember(id, path, text, record, live = false) {
  if (!text || !(id || path)) return;
  learn(record, live);
  if ((id && recent.get(id) === text) || (path && recent.get(path) === text)) return;
  for (const key of [id, path]) if (key) bounded(recent, key, text, 600);
  notify?.(e => !!e && ((id && id === e.record?.transmission_id) || (path && path === e.path)));
}

// Learn from metadata TRP already sent. Never request a transcript for each list row.
export function learnTranscripts(entries) {
  const found = new Map();
  for (const e of entries) {
    const text = embedded(e);
    if (!text) continue;
    learn(e.record);
    if (e.path && recent.get(e.path) !== text) found.set(e.path, text);
  }
  // A reconnect or Search can supply a missed product, including the waiting
  // call. Refresh existing views once per batch rather than once per result.
  if (!found.size) return;
  for (const [path, text] of found) bounded(recent, path, text, 600);
  notify?.(e => !!e && found.has(e.path));
}

export function connectTranscripts(rec, query, changed, pref) {
  notify = changed;
  for (const [key, value] of Object.entries(pref.get("transcribedTgs", {}) || {})) {
    // Earlier builds stored just the last learned timestamp.
    const {time, misses} = typeof value === "number" ? {time: value, misses: 0} : value || {};
    if (Number.isFinite(time) && Date.now() - time < WEEK && Number.isInteger(misses) &&
        misses >= 0 && misses <= MISS_LIMIT) bounded(learned, key, {time, misses}, 2000);
  }
  saveLearned = () => pref.set("transcribedTgs", Object.fromEntries(learned));
  rec.on("product", p => {
    const record = p.call ?? rec.history.find(e => e.record.transmission_id === p.transmission_id)?.record;
    remember(p.transmission_id, p.call?.path, textOf(p), record, true);
  });
  rec.subscribe?.(["product"]);
  return async (e, manual = false) => {
    if (!e?.path || transcript(e) || !rec.connected || pending.has(e.path)) return;
    if (!manual && Date.now() - (lastCheck.get(e.path) || 0) < 4000) return;
    bounded(lastCheck, e.path, Date.now(), 100);
    pending.add(e.path);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      let data;
      if (rec.capabilities.includes("calls")) {
        const page = await query({ path: e.path, limit: 1 }, controller.signal);
        data = page.entries?.find(row => row.path === e.path);
      } else {
        const finishRequest = beginRequest();
        try {
          const response = await fetch(rec.callUrl(e, "json"), { cache: "no-store", signal: controller.signal });
          if (response.ok) data = await response.json();
        } finally { finishRequest(); }
      }
      if (data) checked.add(e);
      if (!transcript(e)) remember(e.record.transmission_id, e.path, embedded(data), e.record);
    } catch { /* Older recorders can lack transcript metadata. */ }
    finally {
      clearTimeout(timer);
      pending.delete(e.path);
    }
  };
}
