import { beginRequest } from "./performance.js?v=1.6.4-9";
// TRP sends transcripts separately after a call concludes. Keep text in memory only.
import { tgKey } from "./engine.js?v=1.6.4-9";

const recent = new Map();
const pending = new Set();
const lastCheck = new Map();
const learned = new Map();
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

function learn(record) {
  if (!record?.short_name || record.talkgroup == null) return;
  const key = tgKey(record.short_name, record.talkgroup);
  const now = Date.now();
  if (now - (learned.get(key) || 0) < 3600000) return;
  bounded(learned, key, now, 2000);
  if (!saveTimer) saveTimer = setTimeout(() => {
    saveTimer = null;
    saveLearned?.();
  }, 500);
}

export function expectsTranscript(e) {
  const seen = learned.get(tgKey(e.record.short_name, e.record.talkgroup));
  return !!seen && Date.now() - seen < WEEK;
}

export function transcript(e) {
  return recent.get(e?.record?.transmission_id) || recent.get(e?.path) || embedded(e);
}

let notify;
function remember(id, path, text, record) {
  if (!text || !(id || path)) return;
  learn(record);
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
  for (const [key, time] of Object.entries(pref.get("transcribedTgs", {}) || {})) {
    if (Number.isFinite(time) && Date.now() - time < WEEK) bounded(learned, key, time, 2000);
  }
  saveLearned = () => pref.set("transcribedTgs", Object.fromEntries(learned));
  rec.on("product", p => {
    const record = p.call ?? rec.history.find(e => e.record.transmission_id === p.transmission_id)?.record;
    remember(p.transmission_id, p.call?.path, textOf(p), record);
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
      if (!transcript(e)) remember(e.record.transmission_id, e.path, embedded(data), e.record);
    } catch { /* Older recorders can lack transcript metadata. */ }
    finally {
      clearTimeout(timer);
      pending.delete(e.path);
    }
  };
}
