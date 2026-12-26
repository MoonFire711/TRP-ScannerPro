// An explicit archive scan never enters the playback engine, triggers alerts,
// or counts a call as heard/skipped. Keep only metadata for confirmed matches.
import { decodeRecording, scanFileSize } from "./recording.js?v=1.5.7-10";
import { digitallySilent } from "./player.js?v=1.5.7-10";

export function scanState(to = Date.now()) {
  return { from: to - 86400000, to, found: new Map(), checked: 0, excluded: 0, failed: 0, bytes: 0 };
}

export async function scanDay(state, {query, urlFor, accept, ctx, signal, quick}) {
  const seen = new Set(), cursors = new Set();
  const {from, to} = state;
  let cursor;
  const addBytes = n => { state.bytes += n; };
  async function inspect(e) {
    const r = e.record;
    const time = r.start_time_ms ?? r.start_time * 1000;
    if (!(time >= from && time < to) || seen.has(e.path) || !accept(e)) return;
    seen.add(e.path);
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, {once:true});
    const timer = setTimeout(abort, 30000);
    try {
      const url = urlFor(e);
      if (quick) {
        // A size heuristic only. Container overhead and encoder bit rates vary.
        const seconds = (r.call_length_ms / 1000) || Number(r.call_length) || 0;
        const bytes = await scanFileSize(url, request.signal);
        if (signal.aborted) return;
        if (!(bytes > 0) || bytes > 4096 + 1024 * seconds) {
          state.excluded++;
          return;
        }
      }
      const buf = await decodeRecording(ctx, url, request.signal, addBytes);
      if (signal.aborted) return;
      if (!buf?.length || request.signal.aborted) throw new Error("No decoded audio");
      if (digitallySilent(buf)) state.found.set(e.path, {path:e.path, record:r});
      state.checked++;
    } catch {
      if (!signal.aborted) state.failed++;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }

  // Freeze both endpoints and follow the recorder cursor even across empty
  // filtered pages. Limit network and decode pressure alongside live playback.
  do {
    const page = await query({from, to, cursor, limit:500});
    if (signal.aborted) return;
    if (page.error || !Array.isArray(page.entries) || (page.next && cursors.has(page.next))) {
      throw new Error("Archive query failed");
    }
    let index = 0;
    async function worker() {
      while (!signal.aborted && index < page.entries.length) await inspect(page.entries[index++]);
    }
    await Promise.all([worker(),worker()]);
    cursor = page.next;
    if (cursor) cursors.add(cursor);
  } while (cursor && !signal.aborted);
}
