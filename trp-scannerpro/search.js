import { beginRequest } from "./performance.js?v=1.7.5-11";
// TRP ScannerPro: Search (its filters, results and playing them) and Search > COLUMNS.
// Moved out of app.js with the code unchanged. What ran as app.js loaded is in initSearch() at the
// end, in the same order, and app.js calls it at the same point as before.
import { scanDay, scanState } from "./silent-scan.js?v=1.7.5-11";
import { quality, frameTotals, callNumber, lostFrames, recordedVoice, watchSizes, refreshRowSize } from "./recording.js?v=1.7.5-11";
import { openDetails } from "./details.js?v=1.7.5-11";
import { ANY_SIGNAL, createLocations, createCategories, createTalkgroupFilter, splitTalkgroup } from "./talkgroup-filter.js?v=1.7.5-11";
import { tgKey, encryption, noAudio } from "./engine.js?v=1.7.5-11";
import { callSignals, signalKey, signalName, orderedSignals } from "./signals.js?v=1.7.5-11";
import { canShareAudio, prepareCalls, prepareShare, saveFile, shareFiles } from "./downloads.js?v=1.7.5-11";
import { openSheet, closeSheet, onHold, enableRowOrder } from "./lists.js?v=1.7.5-11";
import { escapeHtml as esc } from "/api/client.js";
import { transcript, learnTranscripts } from "./transcripts.js?v=1.7.5-11";
import {
  $, bookmarks, checkBookmarks, toggleBookmark, allTalkgroups, beep, centerRow, DESKTOP_MQ, dockSearch, drawHistory, dur, flagHtml, hm, hms,
  isPatched, learnPatches, learnUnits, mmdd, openPanel, pref, rec, recordingInfo, recordingUrl, saveUnitDir, scanner, SCROLL_FAST_MS,
  SCROLL_NEXT_MS, startOf, supergroupsOf, systemConfig, systemLabel, systemShortNames, displayType, tgBacklight, tgDesc, tgFlag,
  tgGroup, tgInfo, tgName, tgTag, toast, unitDir, unitFlag, unitKey, unitLabel, units, ymd
} from "./app.js?v=1.7.5-11";

// Set in initSearch().
let form, locations, categories, tgFilter, scrollSpeed, autoplay, DESK_COLS, COL_MAX, cols;

// ---------- Search ----------
const STORE_PAGE = 500;
const MERGED_PAGE = 50;
let search = null;

// A configured empty list is authoritative. Only fall back to learned names
// when the recorder hasn't provided system configuration.
function searchSystems() {
  const {systems, conventional} = rec.config ?? {};
  if (!Array.isArray(systems) && !Array.isArray(conventional)) return systemShortNames();
  const names = [...(systems ?? []), ...(conventional ?? [])].map(s => s.shortName);
  return [...new Set(names.filter(Boolean))].sort();
}
let displayedSystems = [];
function fillSearchSelects() {
  const systems = searchSystems();
  displayedSystems = systems;
  fillSites(systems);
  const all = allTalkgroups(true, systems, true); // only talkgroups the recorder records, as in SELECT TG, and patch supergroups (1.2.0)
  const {scope} = locations;
  tgFilter.render(all, systems);
  const tags = new Set();
  const groups = new Set();
  for (const [sys, list] of all) {
    if (scope.size && !scope.has(sys)) continue;
    for (const t of list) {
      if (t.tag) tags.add(t.tag);
      if (t.group) groups.add(t.group);
    }
  }
  const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  const signals = [];
  for (const sys of systems) {
    if (scope.size && !scope.has(sys)) continue;
    const defs = systemConfig(sys)?.signals;
    if (!defs?.length) continue;
    const label = systemLabel(sys);
    signals.push({label: label === sys ? sys : label + " (" + sys + ")",
      choices: orderedSignals(sys, defs).map(d => ({value:signalKey(sys,d.id), name:signalName(d)}))});
  }
  categories.render([...tags].sort(byName), [...groups].sort(byName), signals);
}
function fillSites(systems = searchSystems()) {
  locations.render(systems, searchSites());
}
// The sites Search offers (1.2.1): each system's sites from the recorder's settings (a site with no
// name is called by its system's short name, as its calls are), and any other site named on the
// calls this phone has seen. Sorted by system, then site.
// Keep site names learned from earlier results when narrowing the search.
const knownSites = new Map();
function searchSites() {
  const out = knownSites;
  const add = (sys, site) => {
    if (sys && site) out.set(JSON.stringify([sys, site]), { sys, site });
  };
  for (const s of rec.config?.systems ?? []) for (const x of s.sites ?? []) add(s.shortName, x.name || s.shortName);
  for (const e of [...rec.history, ...scanner.historyRows, ...(search?.rows ?? [])]) add(e.record.short_name, e.record.site);
  const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  return [...out.values()].sort((a, b) => byName(a.sys, b.sys) || byName(a.site, b.site));
}
function playingSearch() {
  return scanner.search || scanner.current?.from === "search";
}
// Columns and the expanded LCD temporarily cover Search. Back restores it in place.
function searchClosed() {
  return $("searchPanel").hidden && history.state?.panel !== "columnsPanel" && !history.state?.lcdOnly;
}
export function releaseFinishedSearch() {
  if (search && !playingSearch() && searchClosed()) search = null;
}
function closeResults() {
  if (!searchClosed()) return;
  if (search) search.waitingForRecorder = false;
  tgFilter.release();
  clearTimeout(searchTimer);
  exitDownloadMode();
  const body = $("results");
  watchSizes(body, [], recordingUrl, false);
  for (const row of body.querySelectorAll("tr.now")) stopRowScroll(row);
  body.replaceChildren();
  lastMarked = null;
  searchStarted = false;
  lastResultTap = { i: -1, t: 0 };
  releaseFinishedSearch();
}

// Only the two encryption shortcuts opt the next opening into the extra row.
// A saved search can still apply its saved value, named in the result summary.
let encryptionOpening = false, returningToResults = false;
function openSearch() {
  $("encryptionFilter").hidden = !encryptionOpening;
  if (!encryptionOpening && !returningToResults && form.encryption.value) {
    form.encryption.value = "";
    fresh = true;
  }
  encryptionOpening = returningToResults = false;
  if (form.bookmarks.checked) checkBookmarks();
  showFilters(false); // Search opens with its filters folded away, so more lines fit
  fillSearchSelects();
  countFilters();
  // Every opening loads the results afresh, up to now, with the filters as they're set (before
  // this, the list from the first opening stayed until a filter changed). A result still playing
  // is moved to the middle of the new list again.
  // Except while a run through the results is still playing (1.2.0): the list stays as it was, so
  // it shows what will play; the first opening after the run ends (or ■) loads it afresh.
  lastMarked = null;
  if (playingSearch() && search && !fresh) drawResults();
  else runSearch();
  fresh = false;
}
// From a history line's details box (1.2.3): Search set to one system and one talkgroup or one
// radio. The other filters reset and Search loads afresh when it opens.
let fresh = false;
function searchFor({ system, signal = null, anySignal = false, unknownOnly = false, talkgroup = null, unit = "", bookmarks = false, duplicates = false, silent = false, encryptedCalls = false }) {
  if (system && !searchSystems().includes(system)) {
    toast("This system is no longer configured.");
    return false;
  }
  clearTimeout(searchTimer);
  form.reset();
  syncDates();
  for (const c of form.querySelectorAll('input[name="talkgroup"], input[name="tag"], input[name="group"], input[name="signal"]')) c.checked = false;
  for (const d of document.querySelectorAll("details.multi")) d.open = false;
  form.unknownOnly.checked = unknownOnly;
  if (system) locations.scope.set(system, null);
  fillSearchSelects();
  if (anySignal) categories.chooseSignal(ANY_SIGNAL);
  if (signal != null && !categories.chooseSignal(signalKey(system, signal))) {
    toast("This signal is no longer configured.");
    return false;
  }
  if (talkgroup != null) tgFilter.applyRow({short_name: system, talkgroup}, false);
  if (bookmarks) form.bookmarks.checked = true;
  if (duplicates) form.duplicates.checked = true;
  if (silent) form.silent.checked = true;
  encryptionOpening = encryptedCalls;
  if (encryptedCalls) form.encryption.value = "encrypted";
  if (unit) form.unit.value = String(unit);
  countFilters();
  fresh = true;
  return true;
}

// Snapshot Select Talkgroups, independent of its text filter, temporary holds
// and avoids. Keep other Search filters and never mutate the live selection.
function useEnabledTalkgroups(openSearchPanel) {
  const systems = searchSystems();
  const selected = systems.filter(sys => locations.scope.has(sys));
  const enabled = [];
  for (const list of allTalkgroups(true, selected.length ? selected : systems).values()) {
    for (const t of list) {
      if (!scanner.playPatched && t.patched) continue;
      if (!scanner.playUnknown && t.heardOnly && !t.patched) continue;
      if (scanner.isEnabled(t.key)) enabled.push(t.key);
    }
  }
  if (!enabled.length) {
    beep(false);
    toast(selected.length && selected.length < systems.length
      ? "No enabled talkgroups in the selected systems."
      : "No enabled talkgroups to search.");
    return;
  }
  clearTimeout(searchTimer);
  tgFilter.replaceIncluded(enabled);
  if (openSearchPanel) {
    fresh = true;
    openPanel("searchPanel");
  } else {
    countFilters();
    searchSoon(0);
  }
  beep();
  toast(enabled.length + (enabled.length === 1 ? " talkgroup selected" : " talkgroups selected"));
}

// Save the form values, not the resolved unit IDs, patch groups or timestamps.
// Each run uses the current recorder data and the listener's local calendar.
function timeBounds(period, now) {
  if (period === "today" || period === "yesterday") {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === "today") return { from: +today };
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    return { from: +yesterday, to: +today };
  }
  return { from: +now - Number(period) * 60000 };
}

function syncDates() {
  const relative = !!form.period.value;
  form.from.disabled = form.to.disabled = relative;
  if (!relative) return;
  const now = new Date();
  const bounds = timeBounds(form.period.value, now);
  const local = d => ymd(d) + "T" + hm(d);
  form.from.value = local(new Date(bounds.from));
  // Open-ended searches show the time of this run. Keep the preset in saved filters.
  form.to.value = local(bounds.to == null ? now : new Date(bounds.to));
  return bounds;
}

function savedSearches() {
  const rows = pref.get("savedSearches", []);
  return Array.isArray(rows) ? rows.filter((r) => r && typeof r.name === "string" &&
    Array.isArray(r.fields) && r.fields.every((pair) => Array.isArray(pair) && pair.length === 2 &&
      pair.every((v) => typeof v === "string"))) : [];
}

// Preserve the original positive flag in saved searches and backups.
function snapshotFields() {
  const values = new FormData(form);
  values.delete("excludePatched");
  if (!form.encryption.value) values.delete("encryption");
  if (!form.excludePatched.checked) values.set("patched", "on");
  return [...values];
}

function restoreFields(fields) {
  form.reset();
  const values = new URLSearchParams(fields);
  if (!values.has("patched")) values.set("excludePatched", "on");
  values.delete("patched");
  values.delete("download");
  const systems = searchSystems();
  if (!locations.restore(values, systems)) return false;
  if (!tgFilter.restore(values, systems)) return false;
  fillSearchSelects();
  for (const input of form.elements) {
    if (!input.name || ["system","site","talkgroup","exclude"].includes(input.name)) continue;
    if (input.type === "checkbox") input.checked = values.getAll(input.name).includes(input.value);
    else input.value = values.get(input.name) ?? "";
  }
  for (const d of form.querySelectorAll("details.multi")) d.open = false;
  fillSearchSelects();
  syncDates();
  countFilters();
  const restored = new FormData(form);
  // Older presets may contain the retired Include encrypted checkbox.
  return [...values].every(([key, value]) => key === "encrypted" || !value || restored.getAll(key).includes(value));
}

function writeSaved(rows) {
  pref.set("savedSearches", rows);
  if (JSON.stringify(savedSearches()) === JSON.stringify(rows)) return true;
  toast("Could not save on this device");
  return false;
}

function editSavedName(row, editing) {
  const load = row.querySelector("[data-load]");
  const update = row.querySelector("[data-update]");
  const remove = row.querySelector("[data-remove]");
  load.hidden = editing;
  update.textContent = editing ? "SAVE" : "UPDATE";
  remove.textContent = editing ? "CANCEL" : "DELETE";
  remove.classList.toggle("danger", !editing);
  update.setAttribute("aria-label", editing ? "Save name" : "Update " + load.textContent);
  remove.setAttribute("aria-label", editing ? "Cancel rename" : "Delete " + load.textContent);
  if (!editing) {
    row.querySelector("input").remove();
    row.querySelector(".order-handle")?.setAttribute("aria-label", "Move " + load.textContent);
    return;
  }
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 60;
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Saved search name");
  input.value = load.textContent;
  input.onkeydown = ev => {
    if (ev.isComposing || !["Enter", "Escape"].includes(ev.key)) return;
    ev.preventDefault();
    ev.stopPropagation();
    (ev.key === "Enter" ? update : remove).click();
  };
  load.after(input);
  input.select();
  input.focus();
}

function showSaved() {
  const rows = savedSearches();
  const list = rows.map(({ name }, i) => {
    return `<div class="saved-row"><button class="choice" data-load="${i}">${esc(name)}</button>
      <button class="small-key" data-update="${i}" aria-label="Update ${esc(name)}">UPDATE</button>
      <button class="small-key danger" data-remove="${i}" aria-label="Delete ${esc(name)}">DELETE</button></div>`;
  }).join("");
  openSheet("Saved searches", `<p class="sub">Tap a name to run it or hold to rename. UPDATE replaces its filters with the current ones.</p>
    <label class="field" for="presetName">Save current filters as</label>
    <input id="presetName" type="text" maxlength="60" placeholder="Search name" autocomplete="off">
    <div class="row-btns"><button class="small-key" id="savePreset">SAVE</button>
    <button class="small-key" id="closeSaved">CLOSE</button></div>
    <div class="dt-head">ON THIS DEVICE</div><div id="sheetOrder">${list || '<p class="panel-note">No saved searches yet.</p>'}</div>`, (ev) => {
    const button = ev.target.closest("button");
    if (!button) return;
    if (button.id === "closeSaved") return closeSheet();
    const row = button.closest(".saved-row");
    const input = row?.querySelector("input");
    if (input && (button.hasAttribute("data-update") || button.hasAttribute("data-remove"))) {
      if (button.hasAttribute("data-update")) {
        const i = Number(button.dataset.update);
        const name = input.value.trim();
        if (!name || rows.some((r, j) => j !== i && r.name.toLowerCase() === name.toLowerCase())) {
          toast(name ? "That search name is already in use" : "Enter a search name");
          return input.focus();
        }
        const next = rows.slice();
        next[i] = { ...rows[i], name };
        if (!writeSaved(next)) return;
        rows[i] = next[i];
        row.querySelector("[data-load]").textContent = name;
      }
      return editSavedName(row, false);
    }
    if (button.id === "savePreset" || button.dataset.update != null) {
      const update = button.dataset.update;
      const name = update != null ? rows[update].name : $("presetName").value.trim();
      if (!name) return $("presetName").focus();
      const i = update != null ? Number(update) : rows.findIndex((r) => r.name.toLowerCase() === name.toLowerCase());
      if (i >= 0 && !confirm("Replace the filters saved as " + rows[i].name + "?")) return;
      const next = rows.slice();
      next[i < 0 ? rows.length : i] = { name, fields: snapshotFields() };
      if (writeSaved(next)) {
        closeSheet();
        toast(update != null ? "Search updated" : "Search saved");
      }
    } else if (button.dataset.remove != null) {
      const i = Number(button.dataset.remove);
      if (confirm("Delete " + rows[i].name + "?") && writeSaved(rows.filter((_, j) => i !== j))) showSaved();
    } else if (button.dataset.load != null) {
      const before = snapshotFields();
      const saved = rows[Number(button.dataset.load)];
      if (!restoreFields(saved.fields)) {
        restoreFields(before);
        toast("A saved filter is unavailable. Search unchanged.");
        return;
      }
      closeSheet();
      showFilters(false);
      lastMarked = null;
      searchSoon(0);
    }
  });
  enableRowOrder(rows, writeSaved);
}

function readFilters() {
  const fd = new FormData(form);
  const f = Object.fromEntries(fd);
  const ms = (v) => (v ? new Date(v).getTime() : undefined);
  return {
    // Snapshot the selection so edits never change a running search or LOAD MORE.
    locations: new Map([...locations.scope].map(([sys,sites]) => [sys,sites && new Set(sites)])),
    system: locations.scope.size === 1 ? locations.scope.keys().next().value : undefined,
    talkgroups: tgFilter.scoped("talkgroup").map(splitTalkgroup),
    included: new Set(tgFilter.scoped("talkgroup")),
    excluded: new Set(tgFilter.scoped("exclude")),
    // Unit: only digits is a unit ID, as before; anything else is a radio's name (1.2.0), yours
    // or the recorder's, turned into the IDs of the radios it matches (unitsNamed) when searching.
    // Several, separated by commas (1.2.1), find calls from any of them; a name with a comma in it
    // goes in quotes. In a list, an entry of only digits is a unit ID (unitIds), the rest names.
    ...unitFilter(f.unit ?? ""),
    ...(f.period ? syncDates() : { from: ms(f.from), to: ms(f.to) }),
    signals: new Set(fd.getAll("signal")),
    tags: fd.getAll("tag"),
    groups: fd.getAll("group"),
    encryption: f.encryption,
    voiceMode: f.voiceMode,
    minLen: f.minLen ? Number(f.minLen) : 0,
    unknownOnly: !!f.unknownOnly,
    bookmarks: !!f.bookmarks,
    duplicates: !!f.duplicates,
    silent: !!f.silent,
    scan: f.silent ? archiveScan : null,
    emergency: !!f.emergency,
    patched: !f.excludePatched,
    asc: f.sort === "asc",
  };
}
// Only use existing detections. Normal searches never fetch audio to test it.
function hideSilent(f, path) {
  return scanner.skipSilent && !f.silent && !f.encryption &&
    (scanner.silentCalls.has(path) || scanner.lastSilentScan?.has(path));
}
function matches(f, e) {
  if (hideSilent(f, e.path)) return false;
  const r = e.record;
  if (!f.patched && isPatched(r)) return false;
  if (f.unknownOnly && !scanner.isUnknown(r)) return false;
  if (f.voiceMode && recordedVoice(r)?.label !== f.voiceMode) return false;
  // Excluding any member vetoes the whole patch.
  if (f.excluded.size && [r.talkgroup, ...(r.patched_talkgroups ?? [])]
      .some(tg => f.excluded.has(tgKey(r.short_name, tg)))) return false;
  if (!tgHit(f, r)) return false;
  // Ticked tags and groups together: a call passes with any one of them (when patches are
  // included, a patched call passes with any of its talkgroups' tags and groups too).
  const tagOk = (tg) => {
    const x = tg === r.talkgroup ? r : { short_name: r.short_name, talkgroup: tg };
    return f.tags.includes(tgTag(x)) || f.groups.includes(tgGroup(x));
  };
  if ((f.tags.length || f.groups.length) && !patchMembers(f, r).some(tagOk)) return false;
  if (f.locations.size) {
    const sites = f.locations.get(r.short_name);
    if (sites === undefined || (sites && !sites.has(r.site))) return false;
  }
  if (f.minLen && (r.call_length ?? 0) < f.minLen) return false;
  if (f.emergency && !r.emergency) return false;
  const kind = encryption(e);
  switch (f.encryption) {
    case "all": break;
    case "clear": if (kind) return false; break;
    case "encrypted": if (!kind) return false; break;
    case "unavailable": if (!kind || !noAudio(e)) return false; break;
    case "DEC": case "MIX": if (kind !== f.encryption) return false; break;
    default: if (noAudio(e)) return false;
  }
  if (f.signals.size) {
    const matches = callSignals(r);
    if (!matches.length || (!f.signals.has(ANY_SIGNAL) &&
        !matches.some(s => f.signals.has(signalKey(r.short_name, s.id))))) return false;
  }
  // Bookmarks and recent calls are filtered on this device.
  if (f.bookmarks || f.duplicates || f.silent || !rec.capabilities.includes("calls")) {
    if (f.system && r.short_name !== f.system) return false;
    if (f.unit != null && !(r.srcList ?? []).some((s) => s.src === f.unit)) return false;
    if (f.unitName && !unitNameHit(f, r)) return false;
    const t = r.start_time_ms ?? r.start_time * 1000;
    if (f.from != null && t < f.from) return false;
    if (f.to != null && t >= f.to) return false;
  }
  return true;
}

// The call's talkgroup, and when patches are included every talkgroup patched with it.
function patchMembers(f, r) {
  return f.patched && isPatched(r) ? [r.talkgroup, ...r.patched_talkgroups.filter((tg) => tg !== r.talkgroup)] : [r.talkgroup];
}
// No talkgroup ticked, or the call is on one of them (or, when patches are included, one of them
// was patched with it).
function tgHit(f, r) {
  return !f.included.size || patchMembers(f, r).some(tg => f.included.has(tgKey(r.short_name, tg)));
}

// ---- Unit filter by name ----
// The Unit box split into entries (1.2.1): commas separate them, except inside quotes ("…", or the
// curly quotes a phone keyboard types), which are taken off. Empty entries are dropped.
function unitEntries(text) {
  const out = [];
  let cur = "", quoted = false, inQuote = false;
  const push = () => {
    const t = cur.trim();
    if (t) out.push({ text: t, quoted });
    cur = "";
    quoted = false;
  };
  for (const ch of text) {
    if (ch === '"' || ch === "\u201c" || ch === "\u201d") {
      inQuote = !inQuote;
      quoted = true;
    } else if (ch === "," && !inQuote) push();
    else cur += ch;
  }
  push();
  return out;
}
// unit: one unit ID typed alone, as before 1.2.1. unitName: the box as typed (for messages);
// unitNames: the names in it; unitIds: the unit IDs in a list of several.
function unitFilter(text) {
  const all = unitEntries(text);
  if (all.length === 1 && !all[0].quoted && /^\d+$/.test(all[0].text)) return { unit: Number(all[0].text), unitName: "", unitNames: [], unitIds: [] };
  const ids = all.length > 1 ? all.filter((x) => !x.quoted && /^\d+$/.test(x.text)).map((x) => Number(x.text)) : [];
  const names = all.filter((x) => !(all.length > 1 && !x.quoted && /^\d+$/.test(x.text))).map((x) => x.text);
  return { unit: undefined, unitName: all.length ? text.trim() : "", unitNames: [...new Set(names)], unitIds: [...new Set(ids)] };
}
// The call store filters by unit ID only, so a name is turned into the IDs of the radios it
// matches. Known radios: the names set on this phone (Settings > UNIT NAMES), the recorder's unit
// names and talker aliases, the radios saved from calls seen (unitDir) and those in the recent
// calls. A radio matches when its names, together, hold every word typed (any case). A recorder
// unit name given as a pattern (/…/) covers radios not listed one by one, so it can't be searched.
const UNIT_NAME_MAX = 20; // radios searched at most for one name
const nameWords = (t) => t.toLowerCase().split(/\s+/).filter(Boolean);
function knownUnits() {
  const m = new Map(); // unitKey → { sys, uid, names }
  const add = (sys, uid, name) => {
    if (!(uid > 0)) return;
    const k = unitKey(sys, uid);
    let u = m.get(k);
    if (!u) m.set(k, (u = { sys, uid, names: new Set() }));
    if (name) u.names.add(name);
  };
  for (const [k, v] of Object.entries(units)) {
    const i = k.lastIndexOf(":");
    add(k.slice(0, i), Number(k.slice(i + 1)), v.name);
  }
  for (const [k, name] of Object.entries(unitDir)) {
    const i = k.lastIndexOf(":");
    add(k.slice(0, i), Number(k.slice(i + 1)), name);
  }
  for (const [sys, rows] of Object.entries(rec.unitNameRows ?? {})) for (const r of rows ?? []) if (/^\d+$/.test(String(r.unit))) add(sys, Number(r.unit), r.name);
  for (const [sys, list] of Object.entries(rec.aliases ?? {})) for (const [uid, alias] of Object.entries(list ?? {})) if (/^\d+$/.test(uid)) add(sys, Number(uid), alias);
  for (const e of [...rec.history, ...scanner.historyRows]) for (const x of e.record.srcList ?? []) add(e.record.short_name, x.src, x.tag);
  for (const u of m.values()) {
    const n = rec.unitName(u.sys, u.uid);
    if (n) u.names.add(n);
  }
  return [...m.values()];
}
function unitsNamed(text, locations) {
  const words = nameWords(text);
  return knownUnits()
    .filter((u) => (!locations.size || locations.has(u.sys)) && u.names.size && words.every((w) => [...u.names].join(" ").toLowerCase().includes(w)))
    .sort((a, b) => a.sys.localeCompare(b.sys) || a.uid - b.uid);
}
// No known radio has the name: the newest calls in the call store (UNIT_SCAN_CALLS at most, in
// the system picked) are read once to learn the radios named in them. Once a session for each
// system (or all of them), as what's learned is saved.
const UNIT_SCAN_CALLS = 5000;
const unitScans = new Set();
// Include patched calls (1.2.0): the first search for a talkgroup in a system reads the same newest
// calls once to learn which supergroups its talkgroups were patched into (patchDir), so calls this
// app never saw are found too. Once a session for each system.
const patchScans = new Set();
// TRP queues requests while offline, and a response to a lost socket may never
// arrive. Release the caller on disconnect and remove the listener after each query.
export async function queryCalls(q, signal) {
  if (!rec.connected) throw new Error("Recorder disconnected");
  if (signal?.aborted) throw new Error("Search cancelled");
  let off, cancel, timer;
  const disconnected = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Recorder request timed out after 30 seconds")), 30000);
    cancel = () => reject(new Error("Search cancelled"));
    signal?.addEventListener("abort", cancel, { once:true });
    off = rec.on("connection", (up) => {
      if (!up) reject(new Error("Recorder disconnected"));
    });
  });
  const finishRequest = beginRequest();
  // TRP 0.9 registers one resolver synchronously and ignores unknown reply IDs.
  // Only reclaim that exact registration. Other clients still get the local timeout.
  const pending = rec._asked;
  const id = rec._nextId;
  const track = pending instanceof Map && Number.isSafeInteger(id) && !pending.has(id);
  let resolver;
  try {
    const result = rec.queryCalls(q);
    if (track && rec._asked === pending && rec._nextId === id + 1) resolver = pending.get(id);
    return await Promise.race([result, disconnected]);
  } finally {
    clearTimeout(timer);
    if (typeof resolver === "function" && pending.get(id) === resolver) pending.delete(id);
    finishRequest();
    off();
    signal?.removeEventListener("abort", cancel);
  }
}

async function scanUnits(system) {
  let cursor;
  for (let got = 0; got < UNIT_SCAN_CALLS; ) {
    const res = await queryCalls({ limit: 500, ...(system ? { system } : {}), ...(cursor ? { cursor } : {}) });
    if (res.error) throw new Error(res.error);
    learnUnits(res.entries);
    learnPatches(res.entries, true);
    got += res.entries.length;
    cursor = res.next;
    if (!cursor || !res.entries.length) break;
  }
  // Only a completed scan counts. A disconnect should allow another attempt.
  unitScans.add(system ?? "");
  patchScans.add(system ?? ""); // the same look teaches the patches (1.2.0)
  saveUnitDir();
}
// Without a call store (the recent calls filtered here): a radio found by name, or one whose name
// on the call itself matches.
function unitNameHit(f, r) {
  const lists = f.unitNames.map(nameWords);
  const ids = new Set((f.units ?? []).map((u) => unitKey(u.sys, u.uid)));
  return (r.srcList ?? []).some((x) => ids.has(unitKey(r.short_name, x.src)) || f.unitIds.includes(x.src) || (x.tag && lists.some((words) => words.every((w) => x.tag.toLowerCase().includes(w)))));
}

// Reuse the client's recent calls before asking TRP for a small time range.
// A range may include other talkgroups and simultaneous calls. Only return
// requested paths, and stop paging as soon as they have all been found.
async function queuedCalls(batch, cancelled) {
  const missing = new Map(batch.map(e => [e.path, startMs(e)]));
  const found = [];
  for (const e of rec.history) {
    if (missing.delete(e.path)) found.push(e);
    if (!missing.size) return found;
  }
  if (!rec.connected) throw new Error("Recorder disconnected");
  if (!rec.capabilities.includes("calls")) return found;
  const from = Math.min(...missing.values());
  const to = Math.max(...missing.values()) + 1; // exclusive, including identical start times
  let cursor;
  do {
    if (cancelled()) return [];
    const res = await queryCalls({ from, to, limit: 500, ...(cursor ? { cursor } : {}) });
    if (res.error) throw new Error(res.error);
    for (const e of res.entries) if (missing.delete(e.path)) found.push(e);
    if (res.next && res.next === cursor) throw new Error("Repeated call-store cursor");
    cursor = res.next;
  } while (missing.size && cursor);
  return found;
}

// The recorder only pages backwards. For ascending results, find the start of
// the archive with single-record probes, then reverse complete [from,to) windows.
// Keep the high-water mark fixed so incoming calls cannot shift later pages.
async function storePage(q, cursor, asc, owner) {
  const read = async params => {
    if (owner !== search) throw new Error("Search replaced");
    const result = await queryCalls({ ...q, ...params });
    if (result.error) throw new Error(result.error);
    return result;
  };
  if (!asc) return read(cursor ? { cursor } : {});

  if (!cursor) {
    const first = await read({});
    if (!first.next) return { entries: first.entries.reverse() };
    const end = startMs(first.entries[0]) + 1;
    let high = startMs(first.entries.at(-1));
    let low = q.from ?? 0;
    // Estimate a page's duration from the newest calls. Start by looking
    // back one day, then double the distance until the oldest call is bracketed.
    const span = Math.max(1000, end - high);
    let step = Math.max(span, 86400000);
    while (high - low > span) {
      const to = Math.max(low, high - step);
      if (to === low) break;
      const probe = await read({ to, limit: 1 });
      if (!probe.entries.length) { low = to; break; }
      high = startMs(probe.entries[0]);
      step *= 2;
    }
    while (high - low > span) {
      const to = Math.floor((low + high) / 2);
      const probe = await read({ to, limit: 1 });
      if (probe.entries.length) high = startMs(probe.entries[0]);
      else low = to;
    }
    cursor = { from: low, end, span };
  }

  const { from, end } = cursor;
  let to = Math.min(end, from + cursor.span);
  for (;;) {
    const { entries, next } = await read({ from, to });
    if (next && startMs(entries[0]) > from) {
      // Never reverse a truncated interval. Shrink toward its older end.
      to = Math.min(startMs(entries[0]), Math.floor((from + to) / 2));
      continue;
    }
    // A timestamp shared by more than one page cannot be split by time.
    let token = next;
    while (token) {
      const part = await read({ from, to, cursor: token });
      entries.push(...part.entries);
      token = part.next;
    }
    const scale = Math.min(4, 0.9 * q.limit / Math.max(1, entries.length));
    const span = Math.max(1, Math.round((to - from) * scale));
    return { entries: entries.reverse(), next: to < end ? { from: to, end, span } : undefined };
  }
}

// Results from the latest explicit scan can exceed the 100-call local cache.
// Keep them in memory, never in a saved filter or backup.
// A filter reset or RECENT changes the view without discarding the last scan.
let lastScan = null, archiveScan = null;
function scanProgress(s) {
  const size = s.bytes < 1e6 ? Math.ceil(s.bytes/1000) + " KB" : (s.bytes/1e6).toFixed(1) + " MB";
  return [s.checked + " decoded", s.found.size + " silent", s.excluded && s.excluded + " omitted by size",
    s.failed && s.failed + " unavailable", size + " audio downloaded"].filter(Boolean).join(" · ");
}
function offerDayScan() {
  if (!form.silent.checked) return;
  if (!rec.connected || !rec.capabilities.includes("calls")) {
    toast("Connect to a recorder with searchable calls to scan the last 24 hours.");
    return;
  }
  openSheet("Scan last 24 hours", `
    <p class="scan-warning">This scan may download a large amount of audio and use mobile data. Wi-Fi is recommended.</p>
    <p class="sub">Search filters narrow the last 24 hours. Keep ScannerPro open. Audio is checked without playing or saving it.</p>
    <div class="scan-actions">
      <button class="small-key" data-scan="quick">QUICK SCAN</button>
      <p class="sub">Checks file sizes first and scans unusually small recordings. May miss silent WAV files and recordings with unknown sizes.</p>
      <button class="small-key" data-scan="full">FULL SCAN</button>
      <p class="sub">Downloads every matching recording. A busy recorder may transfer hundreds of MB or more.</p>
      <button class="small-key" data-cancel>CANCEL</button>
    </div>`, ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.scan) startDayScan(b.dataset.scan === "quick");
    else closeSheet();
  });
}
async function startDayScan(quick) {
  const ctx = scanner.player.ctx;
  if (!ctx || ctx.state === "closed") {
    closeSheet();
    toast("Audio decoder unavailable. Tap the display and try again.");
    return;
  }
  const filters = readFilters();
  if (filters.unitName) filters.units = filters.unitNames.flatMap(name => unitsNamed(name, filters.locations));
  const state = scanState();
  const controller = new AbortController();
  const {signal} = controller;
  const title = quick ? "Quick scan" : "Full scan";
  openSheet(title + " · Last 24 hours", `
    <p id="scanProgress" role="status">Reading recording list…</p>
    <p class="sub">You can cancel and review the matches found so far.</p>
    <div class="row-btns"><button class="small-key" data-cancel>CANCEL</button></div>`, ev => {
    if (ev.target.closest("[data-cancel]")) closeSheet();
  });
  const status = $("scanProgress");
  // The same cleanup applies to Cancel, Android Back and tapping outside.
  const observer = new MutationObserver(() => {
    if (!status.isConnected) controller.abort();
  });
  observer.observe($("sheetBody"), {childList:true});
  const progress = setInterval(() => { status.textContent = scanProgress(state); }, 300);
  let outcome = "complete";
  try {
    await scanDay(state, {
      query: q => queryCalls(q,signal), urlFor: recordingUrl, ctx, signal, quick,
      accept: e => (!filters.bookmarks || bookmarks.has(e.path)) && matches(filters,e)
    });
  } catch {
    outcome = "interrupted · archive unavailable";
  } finally {
    clearInterval(progress);
    observer.disconnect();
  }
  if (signal.aborted) outcome = "cancelled";
  if (status.isConnected) closeSheet();
  if (!$("searchPanel").hidden && form.silent.checked) {
    state.summary = title + " " + outcome + " · " + scanProgress(state);
    lastScan = archiveScan = state;
    scanner.rememberScan(state.found);
    clearTimeout(searchTimer);
    runSearch();
    $("silentTools").parentElement.scrollTop = 0;
  }
}

function matchingLocalCalls(f) {
  const source = f.duplicates ? scanner.duplicateCalls : f.silent ? (f.scan?.found ?? scanner.silentCalls) : bookmarks;
  const rows = [...source.values()].filter(e => (!f.bookmarks || bookmarks.has(e.path)) && matches(f, e));
  rows.sort((a,b) => startMs(a) - startMs(b) || a.path.localeCompare(b.path));
  return f.asc ? rows : rows.reverse();
}
export function refreshBookmarks(expired) {
  if (!search) return;
  if (search.f.bookmarks || search.f.duplicates || search.f.silent) {
    search.rows = matchingLocalCalls(search.f);
    showResultCount(search);
  }
  for (const path of selectedCalls.keys()) {
    if (expired.includes(path) || (search.f.bookmarks && !bookmarks.has(path))) {
      selectedCalls.delete(path);
      preparedFiles = null;
    }
  }
  updateDownloadButton();
  drawResults();
}
function showResultCount(s) {
  const noun = s.f.duplicates ? "skipped duplicate" : s.f.silent ? "confirmed silent call" : s.f.bookmarks ? "bookmark" : "result";
  $("searchStatus").textContent = `${s.rows.length} ${noun}${s.rows.length === 1 ? "" : "s"}${s.done ? "" : " so far"}${s.local ? " · Recording archive unavailable. Showing recent calls only." : ""}${s.note}`;
  if (s.f.encryption) {
    const option = [...form.encryption.options].find(o => o.value === s.f.encryption);
    if (option) $("searchStatus").textContent += " · " + option.textContent;
  }
}

async function fetchMatches(f, state, maxPages) {
  if (f.bookmarks || f.duplicates || f.silent) return { rows: matchingLocalCalls(f) };
  if (!rec.capabilities.includes("calls")) {
    const rows = rec.history.filter(e => matches(f, e));
    return { rows: f.asc ? rows.reverse() : rows, local: true };
  }
  if (f.talkgroups.length > 1 || f.units || f.sgs?.length) return fetchMulti(f, state, MERGED_PAGE, maxPages);
  const owner = search;
  const q = { limit: STORE_PAGE };
  for (const k of ["system", "unit", "from", "to"]) if (f[k] != null) q[k] = f[k];
  if (f.talkgroups.length === 1) Object.assign(q, f.talkgroups[0]);

  // Keep surplus matches for LOAD MORE so a partial window or local filter
  // doesn't determine the number of results displayed.
  const rows = state?.pending.filter(e => !hideSilent(f, e.path)) ?? [];
  let cursor = state?.cursor;
  // Count calls, not windows: a long interval without traffic costs no scan budget.
  let remaining = STORE_PAGE * maxPages;
  while (rows.length < STORE_PAGE && remaining > 0 && (!state || cursor)) {
    const res = await storePage(q, cursor, f.asc, owner);
    remaining -= res.entries.length;
    for (const e of res.entries) if (matches(f, e)) rows.push(e);
    cursor = res.next;
    if (!cursor) break;
  }
  const pending = rows.splice(STORE_PAGE);
  return { rows, checked: STORE_PAGE * maxPages - remaining, next: cursor || pending.length ? { cursor, pending } : undefined };
}

// Several talkgroups ticked, or a unit name matching radios: the call store is asked for each
// talkgroup and radio (it takes one of each at a time), and their calls are merged in the selected order.
// A call heard in more than one of these lists is shown once. Before 1.1.0 the system's calls were paged through and
// the ticked talkgroups picked out, so a talkgroup with older calls could show only its newest few
// until MORE was pressed many times. `state` carries each talkgroup's place for MORE.
async function fetchMulti(f, state, want, maxPages) {
  // When patches are included, the supergroups the ticked talkgroups were patched into are asked
  // for too; their calls pass only while a ticked talkgroup was in the patch (matches).
  const tgs = f.talkgroups.length ? [...f.talkgroups, ...(f.sgs ?? [])] : [undefined];
  const us = f.units ?? [undefined];
  const st = state ?? { seen: new Set(), lanes: tgs.flatMap(tg => us
    .filter(u => !u?.sys || !tg || tg.system === u.sys)
    .map(u => ({ tg, u, buf: [], cursor: undefined, done: false }))) };
  const out = [];
  let pages = 0, checked = 0;
  const budget = maxPages * st.lanes.length; // as many pages for each talkgroup as one would get
  // Reserve pages before awaiting a response. Workers share the budget and stop
  // taking new work when the filters change or a sibling request fails.
  const owner = search;
  let failed = false;
  const fill = async (lane) => {
    while (!lane.buf.length && !lane.done && pages < budget) {
      if (failed || owner !== search) return;
      pages++;
      const q = { limit: STORE_PAGE };
      if (lane.tg) Object.assign(q, lane.tg);
      for (const k of ["system", "unit", "from", "to"]) if (f[k] != null) q[k] = f[k];
      if (lane.u) Object.assign(q, lane.u.sys ? { system: lane.u.sys, unit: lane.u.uid } : { unit: lane.u.uid });
      const res = await storePage(q, lane.cursor, f.asc, owner);
      checked += res.entries.length;
      for (const e of res.entries) if (matches(f, e)) lane.buf.push(e);
      lane.cursor = res.next;
      if (!res.next) lane.done = true;
    }
  };
  while (out.length < want) {
    const empty = st.lanes.filter((l) => !l.buf.length && !l.done);
    if (empty.length && pages < budget) {
      let index = 0;
      const worker = async () => {
        try {
          while (!failed && owner === search && index < empty.length && pages < budget) {
            await fill(empty[index++]);
          }
        } catch (error) {
          failed = true;
          throw error;
        }
      };
      const results = await Promise.allSettled(Array.from({ length: Math.min(4, empty.length) }, worker));
      const error = results.find((r) => r.status === "rejected");
      if (error) throw error.reason;
      if (owner !== search) break;
    }
    // Wait for every unfinished lane before choosing the next call in either direction.
    if (st.lanes.some((l) => !l.buf.length && !l.done)) break;
    const open = st.lanes.filter((l) => l.buf.length);
    if (!open.length) break;
    const lane = open.reduce((a, b) => {
      const delta = startMs(b.buf[0]) - startMs(a.buf[0]);
      return (f.asc ? delta < 0 : delta > 0) ? b : a;
    });
    const e = lane.buf.shift();
    if (st.seen.has(e.path) || hideSilent(f, e.path)) continue;
    st.seen.add(e.path);
    out.push(e);
  }
  const more = st.lanes.some((l) => l.buf.length || !l.done);
  return { rows: out, checked, next: more ? st : undefined };
}

// TRP announces archive support at the end of its greeting. Until then an
// empty capabilities list does not mean this recorder only has recent calls.
function waitForRecorder(s) {
  s.waitingForRecorder = true;
  $("searchStatus").textContent = "Waiting for recorder…";
  if (rec.connected) searchSoon(0); // reconnected while the failed query settled
}

async function runSearch(more = false) {
  if (searchClosed() || (more && !search)) return;
  const status = $("searchStatus");
  let s0 = search;
  try {
    if (!more) {
      clearDownloads();
      const f = readFilters();
      if (f.bookmarks) checkBookmarks();
      search = { f, note: "", cursor: undefined, rows: [], done: false };
      s0 = search;
      $("results").innerHTML = "";
      $("searchMore").hidden = true;
      const localOnly = f.bookmarks || f.duplicates || f.silent;
      if (!localOnly && !rec.connected) return waitForRecorder(search);
      const store = !localOnly && rec.capabilities.includes("calls");
      if (f.unitName) {
        // Unit names: the radios they match, at most UNIT_NAME_MAX in all (fewer with several
        // talkgroups ticked, as each radio is asked for in each talkgroup). Several names
        // (1.2.1): a radio matching any of them; unit IDs in the list are asked for as they are.
        const named = () => f.unitNames.map((n) => ({ n, found: unitsNamed(n, f.locations) }));
        let per = named();
        if (per.some((x) => !x.found.length) && store && !unitScans.has(f.system ?? "") && !unitScans.has("")) {
          status.textContent = "Looking through recent calls for radios with that name…";
          $("searchMore").disabled = true;
          await scanUnits(f.system);
          if (s0 !== search) return; // the filters changed meanwhile
          per = named();
        }
        const byKey = new Map();
        for (const u of [...f.unitIds.map((uid) => ({ sys: f.system, uid })), ...per.flatMap((x) => x.found)]) byKey.set(unitKey(u.sys ?? "", u.uid), u);
        const found = [...byKey.values()];
        const missing = per.filter((x) => !x.found.length).map((x) => x.n);
        if (missing.length && found.length) search.note += ` · no radio named ${missing.map((n) => `"${n}"`).join(", ")}`;
        const max = Math.max(1, Math.min(UNIT_NAME_MAX, Math.floor(40 / Math.max(1, f.talkgroups.length))));
        if (store && found.length > max) search.note += ` · ${f.unitNames.length + f.unitIds.length > 1 ? "the units match" : "the name matches"} ${found.length} radios; searching the first ${max}`;
        f.units = store ? found.slice(0, max) : found; // the recent calls are all filtered here: no limit needed
      }
      // A large SELECT ALL is cheaper as a system query with a local membership check.
      if (f.talkgroups.length > 40) f.talkgroups = [];
      if (f.patched && f.talkgroups.length && store) {
        if (!patchScans.has(f.system) && !patchScans.has("")) {
          status.textContent = "Looking through recent calls for patches…";
          $("searchMore").disabled = true;
          await scanUnits(f.system);
          if (s0 !== search) return; // the filters changed meanwhile
        }
        f.sgs = [];
        for (const system of new Set(f.talkgroups.map(t => t.system))) {
          const ids = f.talkgroups.filter(t => t.system === system).map(t => t.talkgroup);
          for (const talkgroup of supergroupsOf(system, ids)) f.sgs.push({system, talkgroup});
        }
      }
      if (f.unitName && store && !f.units.length) {
        // No known radio has that name: nothing to ask the call store for.
        search.done = true;
        drawResults();
        const names = f.unitNames.map((n) => `"${n}"`).join(", ");
        status.textContent = `No radio named ${names} in your unit names, the recorder's or recent calls. Search by unit ID, or name the radio in Settings > UNIT NAMES/FLAGS.`;
        return;
      }
    }
    status.textContent = "Searching…";
    $("searchMore").disabled = true;
    const s = search;
    // Site, tags and other local filters can reject a whole batch. Keep
    // paging through empty batches until we can display a match or reach the end.
    let got = await fetchMatches(s.f, s.cursor, 10);
    let checked = 0;
    while (s === search && !got.rows.length && got.next && !$("searchPanel").hidden) {
      checked += got.checked;
      status.textContent = `Searching… ${checked.toLocaleString()} calls checked`;
      got = await fetchMatches(s.f, got.next, 10);
    }
    if (s !== search) return;
    learnTranscripts(got.rows);
    s.rows.push(...got.rows);
    learnUnits(got.rows);
    learnPatches(got.rows, true);
    s.cursor = got.next;
    s.done = !got.next;
    s.local = got.local;
    drawResults();
    showResultCount(s);
  } catch (err) {
    if (s0 !== search || searchClosed()) return;
    if (!more && err.message === "Recorder disconnected") return waitForRecorder(s0);
    status.textContent = `Search failed: ${err.message}`;
  } finally {
    if (s0 === search) $("searchMore").disabled = false;
  }
}

// Selection follows recording paths through LOAD MORE and column redraws.
const selectedCalls = new Map();
let downloading = false;
// A long fetch can outlast the browser's user gesture. A second tap can
// share the prepared file directly. Release it when the selection changes.
let preparedFiles = null;
function updateDownloadButton() {
  const button = $("downloadCalls");
  $("recordingActions").hidden = !selectedCalls.size;
  $("shareCalls").hidden = !selectedCalls.size || !canShareAudio();
  $("shareCalls").disabled = downloading;
  button.disabled = downloading;
  if (!downloading) button.textContent = "DOWNLOAD (" + selectedCalls.size + ")";
}
function clearDownloads() {
  preparedFiles = null;
  selectedCalls.clear();
  updateDownloadButton();
}
function exitDownloadMode() {
  if (!form.download.checked && !selectedCalls.size) return;
  form.download.checked = false;
  clearDownloads();
  if (search) drawResults();
}
function showPick(button, selected) {
  button.setAttribute("aria-pressed", String(selected));
  button.textContent = selected ? "✓" : "⬇︎";
}
async function saveCalls(share) {
  if (downloading || !selectedCalls.size) return;
  const files = [...selectedCalls.values()].map(recordingInfo);
  downloading = true;
  updateDownloadButton();
  beep();
  try {
    const progress = n => {
      if (files.length > 1) $("downloadCalls").textContent = (share ? "Preparing " : "ZIP ") + n + "/" + files.length;
    };
    if (share) {
      const attachments = preparedFiles ?? await prepareShare(files, progress);
      if (!selectedCalls.size) return;
      preparedFiles = attachments;
      if (!await shareFiles(attachments, toast)) return;
    } else saveFile(await prepareCalls(files, progress, preparedFiles));
    clearDownloads();
    for (const b of $("results").querySelectorAll(".download-pick")) showPick(b, false);
  } catch (err) {
    toast(err.message || "Download failed. Try again.");
  } finally {
    downloading = false;
    updateDownloadButton();
  }
}

function silentReview() {
  return search?.f.silent && scanner.skipSilent;
}
// Playback can confirm silence after a page has loaded. The playback list
// is a separate snapshot, so removing a row cannot advance its cursor.
function pruneSilentRows() {
  if (!search || search.f.silent || !scanner.skipSilent) return false;
  const current = scanner.current?.from === "search" ? scanner.current.entry.path : null;
  const rows = search.rows.filter(e => {
    // Keep Stop available until a manually started call finishes.
    if (e.path === current || !hideSilent(search.f, e.path)) return true;
    if (selectedCalls.delete(e.path)) preparedFiles = null;
    return false;
  });
  if (rows.length === search.rows.length) return false;
  search.rows = rows;
  updateDownloadButton();
  showResultCount(search);
  return true;
}
function stripHtml(e, r, d) {
  return cols.strip.map(id => COL[id])
    .map(c => c.strip ? esc(c.strip(r, d) ?? "") : cellHtml(c, r, d, e, cols.strip))
    .filter(Boolean).join("  ");
}
export function refreshSearchTranscript(matches) {
  const index = cols.still.indexOf("transcript");
  if (!search || $("searchPanel").hidden || (index < 0 && !cols.strip.includes("transcript"))) return;
  const rows = $("results").rows;
  search.rows.forEach((e, i) => {
    if (!matches(e)) return;
    const row = rows[i];
    if (!row || row.dataset.path !== e.path) return;
    const scrolling = !!row._scrollCells;
    if (scrolling) stopRowScroll(row);
    if (index >= 0 && row.cells[index + 1]) row.cells[index + 1].textContent = transcript(e);
    row.dataset.strip = stripHtml(e, e.record, startOf(e.record));
    if (scrolling) startRowScroll(row);
  });
}
function drawResults() {
  if (!search || searchClosed()) return;
  pruneSilentRows();
  $("silentTools").hidden = !search.f.silent;
  $("recentSilent").hidden = !lastScan;
  $("recentSilent").textContent = search.f.scan ? "RECENT" : "LAST SCAN";
  $("scanSummary").textContent = search.f.scan?.summary ?? "Last 100 confirmed on this device. Scan to check calls missed while the app was closed.";
  const review = silentReview();
  $("autoplay").disabled = review;
  $("autoplay").checked = !review && autoplay;
  $("autoplay").parentElement.title = review ? "Skip Silent Recordings is on. Tap a result to play it." : "";
  fillSites(); // sites named on these results (1.2.1)
  const dl = form.download.checked;
  $("results").innerHTML = search.rows
    .map((e, i) => {
      const r = e.record;
      const d = startOf(r);
      const btn = noAudio(e)
        ? `<button class="play-btn no-audio" data-i="${i}" aria-label="No audio, open Call Details">ⓘ</button>`
        : dl
        ? `<button type="button" class="play-btn download-pick" title="Hold to mark or unmark" data-i="${i}" aria-label="Select recording" aria-pressed="${selectedCalls.has(e.path)}">${selectedCalls.has(e.path) ? "✓" : "⬇︎"}</button>`
        : `<button class="play-btn" title="Hold to mark or unmark" data-i="${i}" aria-label="Play">▶</button>`;
      // The still line and the playing line's scrolling text each show the fields picked under COLUMNS.
      // The strip is HTML since 1.2.2 (its flags); each field escaped.
      const strip = stripHtml(e, r, d);
      const cells = cols.still.map((id) => `<td>${cellHtml(COL[id], r, d, e, cols.still)}</td>`).join("");
      return `<tr class="${bookmarks.has(e.path) ? "marked" : ""}" data-i="${i}" data-path="${esc(e.path)}" data-strip="${esc(strip)}"><td>${btn}</td>${cells}</tr>`;
    })
    .join("");
  $("resultsHead").innerHTML = `<tr><th></th>${cols.still.map((id) => `<th class="c-${id}">${esc(COL[id].head)}</th>`).join("")}</tr>`;
  sizeColumns("still");
  $("searchMore").hidden = !search.cursor;
  markSearchPlaying(true);
  watchSizes($("results"), search.rows, recordingUrl, cols.still.includes("size") || cols.strip.includes("size"));
}
let lastMarked = null;
let searchStarted = false; // set when a line is started by hand, until it's been scrolled to
let checkSilence = false;
export function markDuplicate(row, path) {
  const skipped = scanner.duplicateCalls.has(path);
  const winner = scanner.duplicateWinners.has(path);
  row.classList.toggle("duplicate", skipped);
  row.classList.toggle("duplicate-winner", winner);
  if (winner) row.title = "Selected for playback";
  else if (skipped) row.title = "Skipped duplicate";
  else row.removeAttribute("title");
}

// A late copy can change an existing result without changing playback.
let markedDuplicateCount = -1;
function markSearchPlaying(redrawn = false) {
  const updateDuplicates = redrawn || markedDuplicateCount !== scanner.duplicateCount;
  markedDuplicateCount = scanner.duplicateCount;
  const now = scanner.current?.from === "search" && !scanner.current.pending ? scanner.current.entry.path : null;
  if (checkSilence || (lastMarked && lastMarked !== now && search && hideSilent(search.f, lastMarked))) {
    checkSilence = false;
    if (pruneSilentRows()) return drawResults();
  }
  for (const tr of $("results").rows) {
    if (updateDuplicates) markDuplicate(tr, tr.dataset.path);
    const on = tr.dataset.path === now;
    if (on) search.lastPlayed = now;
    // Each search call that starts is scrolled to the middle of the results, as the history does.
    // Quickly when playback starts on a line (▶ or a double-tap), more slowly as the run moves on.
    if (on && now !== lastMarked) centerRow($("searchPanel").querySelector(".panel-body"), tr, searchStarted ? SCROLL_FAST_MS : SCROLL_NEXT_MS);
    tr.classList.toggle("now", on);
    if (on) startRowScroll(tr);
    else stopRowScroll(tr);
    const b = tr.querySelector("button.play-btn:not(.download-pick, .no-audio)");
    if (b) {
      const symbol = on ? "■" : "▶";
      if (b.textContent !== symbol) {
        b.textContent = symbol;
        b.setAttribute("aria-label", on ? "Stop" : "Play");
      }
    }
  }
  lastMarked = now;
  if (now) searchStarted = false;
}
// The playing search line scrolls as one strip, right to left, so the whole line can be read.
// Only the stop button stays put. The row's own cells are kept and put back when it stops.
// Search > COLUMNS > Scroll speed (saved): pixels a second.
const SCROLL_SPEEDS = { slow: 30, normal: 50, fast: 75 };
function startRowScroll(tr) {
  if (tr._scrollCells) return;
  const cells = [...tr.cells].slice(1);
  const html = tr.dataset.strip ?? cells.map((td) => esc(td.textContent)).join("   ");
  const width = tr.clientWidth;
  if (!width) return; // panel hidden: try again on the next tick
  tr._scrollCells = cells;
  for (const td of cells) td.remove();
  const td = document.createElement("td");
  td.colSpan = cells.length;
  td.className = "strip-cell";
  const box = document.createElement("div");
  box.className = "strip";
  const run = document.createElement("span");
  run.className = "strip-run";
  const a = document.createElement("span");
  a.innerHTML = html; // built by drawResults from escaped fields and the app's own flag and signal markup
  const b = a.cloneNode(true); // second copy follows the first so the loop has no gap
  run.append(a, b);
  box.append(run);
  td.append(box, "\u00a0"); // the space keeps the row height
  tr.append(td);
  refreshRowSize(tr);
  const dist = a.offsetWidth;
  if (dist) {
    tr._scrollAnim = run.animate(
      [{ transform: "translateX(0)" }, { transform: `translateX(-${dist}px)` }],
      { duration: (dist / SCROLL_SPEEDS[scrollSpeed]) * 1000, iterations: Infinity, easing: "linear" },
    );
  }
}
function stopRowScroll(tr) {
  if (!tr._scrollCells) return;
  tr._scrollAnim?.cancel();
  tr.querySelector(".strip-cell")?.remove();
  tr.append(...tr._scrollCells);
  refreshRowSize(tr);
  tr._scrollCells = null;
  tr._scrollAnim = null;
}
const startMs = (e) => e.record.start_time_ms ?? e.record.start_time * 1000;
// Keep the originating results available if the filters change during playback.
const playbackResults = new WeakMap();
export function returnToSearch() {
  const saved = playbackResults.get(scanner.search ?? scanner.current);
  if (saved && search !== saved.results) {
    clearTimeout(searchTimer);
    const before = snapshotFields();
    if (!restoreFields(saved.fields)) {
      restoreFields(before);
      fresh = true;
      openPanel("searchPanel");
      return;
    }
    search = saved.results;
    archiveScan = search.f.scan;
    if (search.f.bookmarks || search.f.duplicates || search.f.silent) {
      search.rows = matchingLocalCalls(search.f);
      showResultCount(search);
    } else $("searchStatus").textContent = saved.status;
    $("searchMore").disabled = false;
  }
  returningToResults = !!saved;
  openPanel("searchPanel");
}

// Always navigate in playback order, independent of the displayed sort order.
// Keep the last result on this search so single-play can step again after it ends.
export function stepSearch(delta, usePlaybackList = false) {
  // The main keypad follows the playing list even if Search now shows different filters.
  const saved = usePlaybackList && playbackResults.get(scanner.search ?? scanner.current);
  const results = saved?.results ?? search;
  const path = scanner.current?.from === "search" ? scanner.current.entry.path : search?.lastPlayed;
  const index = results?.rows.findIndex(e => e.path === path) ?? -1;
  if (index < 0) {
    beep(false);
    toast("Play a result in this list first");
    return;
  }
  playSearchRow(index, delta, saved);
}

function playSearchRow(i, delta = 0, origin = null) {
  const results = origin?.results ?? search;
  const e = results.rows[i];
  if (!e) return;
  const list = [...results.rows].sort((a, b) => startMs(a) - startMs(b) || a.path.localeCompare(b.path));
  const here = list.indexOf(e);
  let start = here;
  for (let i = here, left = Math.abs(delta); left > 0;) {
    i += Math.sign(delta);
    if (!list[i]) break;
    if (scanner.autoPlayable(list[i])) {
      start = i;
      left--;
    }
  }
  if (delta && start === here) {
    beep(false);
    toast(delta < 0 ? "Already at the oldest loaded result" : "Already at the newest loaded result");
    return;
  }
  if (noAudio(list[start])) {
    beep(false);
    toast("No audio available for this call");
    return;
  }
  searchStarted = true;
  // All remaining results in this view would be skipped. Avoid downloading
  // each again and preserve the usual autoplay preference for other searches.
  scanner.playSearchFrom(list, start, { autoplay: autoplay && !(results.f.silent && scanner.skipSilent) });
  const saved = origin || {results:search, fields:snapshotFields(), status:$("searchStatus").textContent};
  playbackResults.set(scanner.search ?? scanner.current, saved);
  beep();
  markSearchPlaying();
}
let lastResultTap = { i: -1, t: 0 };

function filterByRow(i) {
  const entry = search?.rows[i];
  const record = entry?.record;
  if (!record) return false;
  const name = tgName(record);
  openSheet("Search result options", `
    <h4 class="dt-head">${esc(name)}</h4>
    <p class="sub">${esc(systemLabel(record.short_name))} · TGID ${esc(String(record.talkgroup))}</p>
    <div class="tg-search-actions">
      <button type="button" class="small-key" data-include>SEARCH THIS TALKGROUP</button>
      <button type="button" class="small-key danger" data-exclude>EXCLUDE THIS TALKGROUP</button>
      <button type="button" class="small-key" data-call-details>CALL DETAILS</button>
      <button type="button" class="small-key" data-bookmark="${esc(entry.path)}">${bookmarks.has(entry.path) ? "UNMARK" : "MARK"}</button>
      <button type="button" class="small-key" data-cancel>CANCEL</button>
    </div>`, ev => {
    const button = ev.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-cancel")) return closeSheet();
    if (button.hasAttribute("data-bookmark")) {
      beep();
      // In a bookmarks-only search, unmarking removes the row and shifts its index.
      toggleBookmark(entry);
      return;
    }
    if (button.hasAttribute("data-call-details")) {
      beep();
      openDetails(entry); // Replace the sheet and keep its Back entry over Search.
      return;
    }
    const exclude = button.hasAttribute("data-exclude");
    closeSheet(false, () => {
      if (!searchSystems().includes(record.short_name)) {
        toast("This system is no longer configured.");
        return;
      }
      if (!exclude) {
        const sites = locations.scope.get(record.short_name);
        locations.scope.clear();
        locations.scope.set(record.short_name, sites ?? null);
        fillSearchSelects();
      }
      tgFilter.applyRow(record, exclude);
      countFilters();
      searchSoon(0);
      if (exclude) toast("Excluded " + name);
      else showFilters(true);
      beep();
    });
  });
  return true;
}
// Results follow the filters as they change: no Search button. Typing waits for a pause.
let searchTimer = null;
function searchSoon(ms) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch(false), ms);
}
// FILTER folds the whole form (From through RESET) away. While folded, the button shows how many
// filters are set, so a filtered list is never mistaken for everything.
export function toggleFilters() { showFilters(form.hidden); }
function showFilters(open) {
  $("searchPanel").scrollTop = 0;
  if (!open) exitDownloadMode();
  form.hidden = !open;
  // Keep the same controls and live progress between the filters and results.
  const summary = $("searchStatus").closest(".search-summary");
  if (open) form.after(summary);
  else $("filterToggle").closest(".search-bar").append(summary);
  dockSearch();
  $("filterToggle").setAttribute("aria-expanded", String(open));
  $("filterToggle").classList.toggle("open", open);
}
function countFilters() {
  $("duplicateFilter").hidden = !form.duplicates.checked;
  $("silentFilter").hidden = !form.silent.checked;
  const set = new Set();
  const onlySystem = searchSystems().length === 1;
  for (const [k, v] of new FormData(form)) if (v !== "" && !(k === "sort" && v === "desc") && !(k === "system" && onlySystem)) set.add(k);
  for (const name of ["talkgroup", "exclude"]) if (!tgFilter.scoped(name).length) set.delete(name);
  for (const input of [form.emergency, form.bookmarks, form.excludePatched]) {
    input.closest("label").classList.toggle("filter-active", set.has(input.name));
  }
  for (const label of form.querySelectorAll(":scope > label:not(.check)")) {
    label.classList.toggle("filter-active", set.has(label.control.name));
  }
  for (const [id, ...keys] of [["tgPick","talkgroup","exclude","unknownOnly"], ["tagPick","tag","group","signal"], ["locationPick","system","site","voiceMode"]]) {
    $(id).parentElement.classList.toggle("filter-active", keys.some(k => set.has(k)));
  }
  const n = set.size;
  $("filterCount").hidden = !n;
  $("filterCount").textContent = n;
}

// ---------- Search > COLUMNS ----------
// The fields a search line can show. get() gives the still line's cell; strip() (when set) the text
// for the playing line's scrolling strip, where there are no column headings.
const unitIds = (r) => [...new Set((r.srcList?.length ? r.srcList.map((s) => s.src) : [r.src]).filter((u) => u > 0))];
// Use the same labels for column sizing, History and both Search lines.
function unitNames(r, html = false) {
  const list = r.srcList?.length ? r.srcList : [{ src: r.src }];
  const radios = new Map();
  for (const u of list) {
    if (!(u.src > 0)) continue;
    const id = String(u.src);
    // A later transmission may supply a name missing from the first.
    if (!radios.get(id)) radios.set(id, String(unitLabel(r.short_name, u)).trim());
  }
  const labels = new Map();
  for (const [id, name] of radios) {
    const label = name || `UID:${id}`;
    if (!labels.has(label)) labels.set(label, html ? flagHtml(unitFlag(r.short_name, id)) + esc(label) : label);
  }
  return [...labels.values()].join(", ");
}
const mhz = (f) => (f / 1e6).toFixed(5).replace(/0$/, "");
function outlinedName(name, color) {
  return color && name
    ? `<span class="outlined-name" data-backlight="${color}">${esc(name)}</span>`
    : esc(name);
}
function signalNamesHtml(record) {
  return callSignals(record).map(({ name, color }) => outlinedName(name, color)).join(", ");
}
const columnTgName = r => tgName(r, String(r.talkgroup ?? ""));
function talkgroupNameHtml(r) {
  const color = tgBacklight(tgKey(r.short_name ?? "", r.talkgroup));
  return flagHtml(tgFlag(r.short_name, r.talkgroup)) + outlinedName(columnTgName(r), color);
}
const COLUMNS = [
  { id: "date", label: "Date (mm/dd)", head: "Date", get: (r, d) => mmdd(d) },
  { id: "time", label: "Time (hh:mm)", head: "Time", get: (r, d) => hm(d) },
  { id: "name", label: "Talkgroup name (alpha tag)", head: "TG Name", get: columnTgName, html: talkgroupNameHtml },
  { id: "system", label: "System", head: "System", get: (r) => r.short_name },
  { id: "len", label: "Length", head: "Dur", get: (r) => dur(r.call_length) },
  { id: "unitNames", label: "Unit Names", head: "Unit names", get: (r) => unitNames(r), html: (r) => unitNames(r, true) },
  { id: "units", label: "Unit IDs", head: "Units", get: (r) => unitIds(r).join(", "), strip: (r) => (unitIds(r).length ? `U: ${unitIds(r).join(", ")}` : "") },
  { id: "site", label: "Site", head: "Site", get: (r) => (r.site ?? "") === "" ? "" : String(r.site) },
  { id: "type", label: "System type", head: "Type", get: displayType },
  { id: "voice", label: "Voice mode", head: "Voice", get: r => recordedVoice(r)?.label ?? r.voice_mode ?? "" },
  { id: "tg", label: "TGID", head: "TGID", get: (r) => String(r.talkgroup) },
  { id: "callNum", label: "Call number", head: "Call #", get: callNumber,
    strip: r => callNumber(r) ? "Call #" + callNumber(r) : "" },
  { id: "desc", label: "Description", head: "Desc", get: (r) => tgDesc(r) },
  { id: "transcript", label: "Transcript", head: "Transcript", get: (r,d,e) => transcript(e) },
  { id: "tag", label: "Tag", head: "Tag", get: (r) => tgTag(r) },
  { id: "group", label: "Group", head: "Group", get: (r) => tgGroup(r) },
  { id: "signal", label: "Signal", head: "Signal", html: signalNamesHtml },
  { id: "freq", label: "Frequency (MHz)", head: "MHz", get: (r) => (r.freq ? mhz(r.freq) : ""), strip: (r) => (r.freq ? `${mhz(r.freq)} MHz` : "") },
  { id: "emergency", label: "Emergency", head: "Emerg", html: r => r.emergency
    ? '<svg class="emergency-icon" role="img" aria-label="Emergency" viewBox="0 0 24 24"><path d="M5 19v-6a7 7 0 0 1 14 0v6zM2 20h20v3H2z"/><path stroke="#ed2939" stroke-width="2.3" stroke-linecap="round" d="M12 1v2M3 4l2 2M21 4l-2 2M1 12h1M22 12h1"/><path d="M8 16v-3q0-3 3-4" stroke="white" stroke-width="2" fill="none"/></svg>'
    : "" },
  { id: "quality", label: "Quality", head: "Quality", get: r => {
    const { clean } = quality(r);
    return clean == null ? "—" : Number(clean.toFixed(1)) + "%";
  } },
  { id: "badFrames", label: "Bad Frames", head: "Err", get: r => {
    const n = frameTotals(r).bad;
    return n === "" ? "—" : n;
  }, strip: r => {
    const n = frameTotals(r).bad;
    return n === "" ? "" : n + " bad frames";
  } },
  { id: "lostFrames", label: "Lost Frames", head: "Lost", get: r => lostFrames(r, quality(r).copy) ?? "—",
    strip: r => {
      const n = lostFrames(r, quality(r).copy);
      return n == null ? "" : n + " lost frames";
    } },
  { id: "size", label: "Audio Size", head: "Size", html: () => '<span class="audio-size">—</span>' },
  { id: "bookmark", label: "Bookmark", head: "Mark", html: (r,d,e) => bookmarks.has(e.path) ? '<span class="bookmark-icon" role="img" aria-label="Bookmarked"></span>' : "" },
  { id: "encryption", label: "Encryption", head: "Enc", get: (r,d,e) => encryption(e) || "Clear",
    html: (r,d,e) => encryptionBadge(encryption(e)) || "Clear" },
  { id: "timeSec", label: "Time (hh:mm:ss)", head: "Time", get: (r, d) => hms(d) },
];
const columnIds = COLUMNS.map(c => c.id);
const defaultFields = ["date", "time", "name", "unitNames", "len"];
const COL_DEFAULTS = { still: defaultFields, strip: columnIds.slice(0, 6), history: defaultFields };
const COL = Object.fromEntries(COLUMNS.map((c) => [c.id, c]));
// A cell's HTML: html() where a field has one (flags), else its text, escaped.
export function encryptionBadge(kind) {
  if (!kind) return "";
  return `<b class="enc-badge enc-${kind}">${kind}</b>`;
}
const cellHtml = (c, r, d, e, ids = []) => {
  if (c.id === "size" && noAudio(e)) return "—";
  const text = c.html ? c.html(r, d, e) : esc(String(c.get(r, d, e) ?? ""));
  if (scanner.encryption.indicators && c.id === (ids.includes("name") ? "name" : ids[0]) && !ids.includes("encryption"))
    return encryptionBadge(encryption(e)) + text;
  return text;
};
// A computer keeps its own history and still-line choices (ts.cols.desk.*), apart from the phone's,
// so picking 8 there never touches the 5 on a phone using the same backup. The strip is shared.
const colKey = (list) => (DESK_COLS && list !== "strip" ? `cols.desk.${list}` : `cols.${list}`);
// Keep compact fields and the playback button readable. Text fields share the rest.
const fixedWidths = { encryption: 51, bookmark: 45, emergency: 51, quality: 63, size: 65, badFrames: 36, lostFrames: 41, date: 51, time: 51, timeSec: 72, len: 47, freq: 74, type: 58, voice: 72, tg: 47, callNum: 57 };
const priorities = {};
const priorityKey = list => colKey(list) + ".priority";
function loadPriority(list) {
  const saved = pref.get(priorityKey(list), null);
  priorities[list] = new Set(Array.isArray(saved)
    ? saved.filter(id => columnIds.includes(id) && !fixedWidths[id]) : ["name"]);
}
function priorityButton(list, id) {
  if (list === "strip" || fixedWidths[id]) return "";
  const on = priorities[list].has(id);
  return `<button type="button" class="col-star" aria-label="Prioritize ${esc(COL[id].head)}" aria-pressed="${on}">${on ? "★" : "☆"}</button>`;
}

// Divide space by weight, releasing unused width from short fields first.
function shareWidths(fields, available) {
  let weight = fields.reduce((sum, f) => sum + f.weight, 0);
  const needed = fields.reduce((sum, f) => sum + f.need, 0);
  if (needed <= available) {
    for (const f of fields) f.width = f.need + (available - needed) * f.weight / weight;
    return;
  }
  fields.sort((a, b) => a.need / a.weight - b.need / b.weight);
  for (const f of fields) {
    f.width = Math.min(f.need, available * f.weight / weight);
    available -= f.width;
    weight -= f.weight;
  }
}

function sizeColumns(list) {
  const history = list === "history";
  const table = $(history ? "historyHead" : "resultsHead").parentElement;
  const heads = table.tHead.rows[0]?.cells;
  const ids = cols[list];
  const offset = history ? 0 : 1;
  if (!heads || heads.length !== ids.length + offset) return;
  // Conventional frequency-based TGIDs and some trunked IDs need more digits.
  // Reserve extra space only while longer IDs or system names are present.
  const widths = {...fixedWidths};
  const entries = history ? scanner.historyRows : search?.rows ?? [];
  const hasTg = ids.includes("tg"), hasType = ids.includes("type");
  const hasCallNum = ids.includes("callNum");
  if (hasTg || hasType || hasCallNum) for (const {record} of entries) {
    if (hasCallNum) widths.callNum = Math.max(widths.callNum, callNumber(record).length * 7.3 + 13);
    if (hasTg) widths.tg = Math.max(widths.tg, Math.min(10, String(record.talkgroup).length) * 7.3 + 13);
    if (hasType && displayType(record).length > 6) widths.type = 72;
  }
  const active = ids.some(id => priorities[list].has(id));
  table.classList.toggle("weighted", active);
  if (!active) {
    for (const th of heads) th.style.removeProperty("width");
    for (const id of ["badFrames", "lostFrames", "type", "tg", "callNum"]) {
      const i = ids.indexOf(id);
      if (i >= 0) heads[i + offset].style.width = widths[id] + "px";
    }
    return;
  }
  let available = table.parentElement.clientWidth;
  if (!available) return; // ResizeObserver will retry when the panel opens.
  if (!history) {
    heads[0].style.width = "42px";
    available -= 42;
  }
  const fields = [];
  ids.forEach((id, i) => {
    const index = i + offset;
    const th = heads[index];
    if (fixedWidths[id]) {
      th.style.width = widths[id] + "px";
      available -= widths[id];
    } else {
      fields.push({ th, index, weight: priorities[list].has(id) ? 2 : 1, need: 0 });
    }
  });
  // Reserve the 6px padding on both sides before sharing any text space.
  // Both tables use 12px monospace. Estimate the longest entry without measuring layout per cell.
  const gap = 12;
  const space = Math.max(20 * fields.length, available - fields.length * gap);
  if (fields.length === 1) {
    fields[0].th.style.width = (space + gap) + "px";
    return;
  }
  for (const f of fields) f.need = f.th.textContent.length * 7.3;
  for (const row of table.tBodies[0].rows) {
    for (const f of fields) {
      const cell = row._scrollCells ? row._scrollCells[f.index - 1] : row.cells[f.index];
      f.need = Math.max(f.need, cell.textContent.length * 7.3 + cell.childElementCount * 14);
    }
  }
  // If a 2:1 split would squeeze an ordinary field below 32px, reserve
  // that minimum first, then divide the remaining space among starred fields.
  const starred = fields.filter(f => f.weight === 2);
  const minimum = Math.min(32, space / fields.length);
  if (space < minimum * (fields.length + starred.length)) {
    for (const f of fields) f.width = minimum;
    shareWidths(starred, space - minimum * (fields.length - starred.length));
  } else {
    shareWidths(fields, space);
  }
  for (const f of fields) f.th.style.width = (gap + f.width) + "px";
}

function savedCols(list) {
  const v = pref.get(colKey(list), null);
  // Status and Emergency used to be separate choices. Keep the first saved position.
  const saved = Array.isArray(v) ? v.map(id => id === "flags" ? "emergency" : id) : [];
  let ids = [...new Set(saved.filter(id => Object.hasOwn(COL, id)))];
  ids = ids.slice(0, COL_MAX[list]);
  return ids.length ? ids : [...COL_DEFAULTS[list]];
}
function saveCols(list) {
  const same = cols[list].join() === COL_DEFAULTS[list].join();
  if (same) {
    try { localStorage.removeItem(`ts.${colKey(list)}`); } catch { /* private mode */ }
  } else pref.set(colKey(list), cols[list]);
}
// Each list: the ticked fields in their order (drag the handles), then the unticked ones.
function drawColumns(lists = ["still", "strip"]) {
  for (const list of lists) {
    const on = cols[list];
    const order = [...on, ...columnIds.filter((id) => !on.includes(id))];
    $(`${list}Cols`).innerHTML = order
      .map((id) => {
        const i = on.indexOf(id);
        const ticked = i >= 0;
        const full = !ticked && on.length >= COL_MAX[list];
        const last = ticked && on.length === 1; // a line keeps at least one field
        return `<li class="col-row${ticked ? " on" : ""}" data-id="${id}">
          <label><input type="checkbox" ${ticked ? "checked" : ""} ${full || last ? "disabled" : ""}><span>${esc(COL[id].label)}</span></label>
          ${ticked ? priorityButton(list, id) : ""}
        </li>`;
      })
      .join("");
    enableRowOrder(on.slice(), next => {
      cols[list] = next;
      saveCols(list);
      if (list === "history") drawHistory();
    }, $(list + "Cols"), id => COL[id].label);
  }
  $("stillCount").textContent = `${cols.still.length} of ${COL_MAX.still}`;
  $("historyCount").textContent = `${cols.history.length} of ${COL_MAX.history}`;
  for (const k of document.querySelectorAll("[data-speed]")) {
    const sel = k.dataset.speed === scrollSpeed;
    k.classList.toggle("sel", sel);
    k.setAttribute("aria-pressed", String(sel));
  }
}
function colsChange(ev) {
  const box = ev.target.closest('input[type="checkbox"]');
  if (!box) return;
  const list = box.closest(".col-list").dataset.list;
  const id = box.closest(".col-row").dataset.id;
  const on = cols[list];
  if (box.checked && !on.includes(id) && on.length < COL_MAX[list]) on.push(id);
  else if (!box.checked && on.length > 1) on.splice(on.indexOf(id), 1);
  saveCols(list);
  beep();
  redrawCols(list);
}
// Search Columns lists still and strip; History Columns lists history.
function redrawCols(list) {
  if (list === "history") {
    drawColumns(["history"]);
    drawHistory();
  } else drawColumns();
}
function colsClick(ev) {
  const star = ev.target.closest(".col-star");
  if (star) {
    const list = star.closest(".col-list").dataset.list;
    const id = star.closest(".col-row").dataset.id;
    const selected = priorities[list];
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    pref.set(priorityKey(list), [...selected]);
    star.setAttribute("aria-pressed", selected.has(id));
    star.textContent = selected.has(id) ? "★" : "☆";
    if (list === "history") sizeColumns(list);
    beep();
    return;
  }
  const def = ev.target.closest("[data-col-defaults]");
  const sp = ev.target.closest("[data-speed]");
  if (def) {
    const list = def.dataset.colDefaults;
    if (list !== "strip") {
      priorities[list] = new Set(["name"]);
      pref.set(priorityKey(list), ["name"]);
      if (list === "history") sizeColumns(list);
    }
    cols[list] = [...COL_DEFAULTS[list]];
    saveCols(list);
  } else if (sp) {
    scrollSpeed = sp.dataset.speed;
    pref.set("scrollSpeed", scrollSpeed);
  } else return;
  beep();
  redrawCols(def?.dataset.colDefaults ?? "still");
}

// What ran as app.js loaded, in order.
function initSearch() {
  form = $("searchForm");
  scanner.player.addEventListener("silent", () => { checkSilence = true; });
  scanner.player.addEventListener("playing", ev => { if (ev.silent) checkSilence = true; });
  $("skipSilentOpt").addEventListener("change", () => { fresh = true; });
  const changed = () => { countFilters(); searchSoon(150); };
  locations = createLocations($("locationPick"), DESKTOP_MQ, systemLabel, () => {
    fillSearchSelects();
    changed();
  });
  categories = createCategories($("tagPick"), DESKTOP_MQ, changed);
  tgFilter = createTalkgroupFilter(form, {systemLabel, tgInfo, isUnknown: scanner.isUnknown, desktop: DESKTOP_MQ, changed, scope: locations.scope});
  $("useEnabled").onclick = () => useEnabledTalkgroups(false);
  $("tgSearchEnabled").onclick = () => useEnabledTalkgroups(true);
  form.addEventListener("reset", () => {
    archiveScan = null;
    locations.reset();
    categories.reset();
  });
  // Download mode is transient, never a search filter or saved preference.
  form.addEventListener("formdata", ev => ev.formData.delete("download"));
  form.addEventListener("reset", clearDownloads);
  new MutationObserver(closeResults).observe($("searchPanel"), { attributes: true, attributeFilter: ["hidden"] });
  $("scanDay").onclick = offerDayScan;
  $("recentSilent").onclick = () => {
    archiveScan = search?.f.scan ? null : lastScan;
    searchSoon(0);
  };
  $("downloadCalls").onclick = () => saveCalls(false);
  $("shareCalls").onclick = () => saveCalls(true);
  for (const [id, step, jump] of [["searchLast", -1, -10], ["searchSkip", 1, 5]]) {
    const button = $(id);
    button.onclick = () => stepSearch(step);
    onHold(button, "#" + id, () => stepSearch(jump), $("searchPanel"));
  }
  $("searchPause").onclick = () => {
    scanner.togglePause();
    beep();
  };
  $("searchLive").onclick = () => {
    scanner.toggleSearchLive();
    beep();
  };
  onHold($("sheetBody"), ".saved-row [data-load]", button => {
    if (button.isConnected && !button.hidden) editSavedName(button.closest(".saved-row"), true);
  });
  onHold($("filterToggle"), "#filterToggle", () => {
    $("searchReset").click();
    toast("Search filters reset");
  });
  function adjustToAfterFrom() {
    // datetime-local numbers represent wall time, so a calendar day keeps the same hour across DST.
    const from = form.from.valueAsNumber;
    if (!form.period.value && from > form.to.valueAsNumber) form.to.valueAsNumber = from + 86400000;
  }
  form.from.addEventListener("input", adjustToAfterFrom);
  form.from.addEventListener("change", adjustToAfterFrom);
  form.period.addEventListener("change", () => {
    if (!form.period.value) form.from.value = form.to.value = "";
    syncDates();
  });
  $("savedBtn").onclick = $("saveFilters").onclick = () => { beep(); showSaved(); };
  // Tapping anywhere else closes an open list.
  document.addEventListener("click", (ev) => {
    for (const d of document.querySelectorAll("details.multi[open]")) if (!d.contains(ev.target)) d.open = false;
  });
  scrollSpeed = SCROLL_SPEEDS[pref.get("scrollSpeed", "normal")] ? pref.get("scrollSpeed", "normal") : "normal";
  // Search > AUTOPLAY (saved, on at first): on, a line plays and then the newer results; off, just
  // the line picked. Unticked during a run, the run ends once the call playing is over.
  autoplay = pref.get("autoplay", true) !== false;
  $("autoplay").checked = autoplay;
  $("autoplay").addEventListener("change", (ev) => {
    autoplay = ev.target.checked;
    pref.set("autoplay", autoplay);
    if (!autoplay) scanner.endSearchRun();
    beep();
  });
  {
    const HOLD_MS = 600;
    let timer = null;
    let at = null; // where the press started
    let row = null;
    let fired = false;
    let swallow = null;
    // The click that follows the release comes at once, or not at all: a tap after that is a tap.
    const released = () => {
      fired = false;
      row = null;
      setTimeout(() => (swallow = null), 300);
    };
    const fire = () => {
      timer = null;
      if (!row) return;
      fired = true;
      swallow = row;
      lastResultTap = { i: -1, t: 0 };
      const ok = filterByRow(Number(row.dataset.i));
      beep(ok);
      if (ok) navigator.vibrate?.(40);
    };
    const cancel = () => {
      clearTimeout(timer);
      timer = null;
      row = null;
    };
    const start = (ev, x, y) => {
      // The sheet can receive the release. A new press always ends the old
      // gesture, even when Play handles the new press itself.
      cancel();
      fired = false;
      swallow = null;
      const tr = ev.target.closest?.("tr[data-i]");
      if (!tr || ev.target.closest(".play-btn")) return;
      row = tr;
      at = { x, y };
      timer = setTimeout(fire, HOLD_MS);
    };
    const move = (x, y) => {
      if (timer && Math.hypot(x - at.x, y - at.y) > 10) cancel(); // sliding the list, not holding
    };
    const res = $("results");
    res.addEventListener("touchstart", (ev) => ev.touches.length === 1 ? start(ev, ev.touches[0].clientX, ev.touches[0].clientY) : cancel(), { passive: true });
    res.addEventListener("touchmove", (ev) => move(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
    for (const e of ["touchend", "touchcancel"]) res.addEventListener(e, (ev) => {
      if (timer) cancel();
      // Releasing the original hold must not activate a dialog action.
      else if (fired) {
        if (ev.cancelable) ev.preventDefault();
        released();
      }
    });
    res.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && ev.button === 0 && start(ev, ev.clientX, ev.clientY));
    res.addEventListener("pointermove", (ev) => ev.pointerType !== "touch" && move(ev.clientX, ev.clientY));
    res.addEventListener("pointerup", (ev) => {
      if (ev.pointerType === "touch") return;
      if (timer) cancel();
      else if (fired) released();
    });
    $("searchPanel").querySelector(".panel-body").addEventListener("scroll", () => timer && cancel(), { passive: true });
    // Firefox on Android ends the touch at its own long-press point and sends "contextmenu": that
    // counts as the hold. Elsewhere it's just the browser's menu, which a line doesn't need.
    res.addEventListener("contextmenu", (ev) => {
      if (!ev.target.closest("tr[data-i]") || ev.target.closest(".play-btn")) return;
      ev.preventDefault();
      if (timer && !fired) {
        clearTimeout(timer);
        fire();
      }
    });
    // Suppress only the click generated by releasing the hold.
    document.addEventListener("click", (ev) => {
      if (!swallow || !res.contains(ev.target)) return;
      swallow = null;
      ev.stopImmediatePropagation();
      ev.preventDefault();
    }, { capture: true });
  }
  onHold($("results"), ".play-btn", b => {
    if (b.isConnected && !downloading) toggleBookmark(search.rows[Number(b.dataset.i)]);
  }, $("searchPanel").querySelector(".panel-body"));
  $("results").addEventListener("click", (ev) => {
    const b = ev.target.closest("button.play-btn");
    if (b) {
      const e = search.rows[Number(b.dataset.i)];
      if (noAudio(e)) return openDetails(e);
      if (form.download.checked) {
        if (downloading) return;
        preparedFiles = null;
        if (selectedCalls.has(e.path)) selectedCalls.delete(e.path);
        else selectedCalls.set(e.path, e);
        showPick(b, selectedCalls.has(e.path));
        updateDownloadButton();
        beep();
        return;
      }
      if (scanner.current?.from === "search" && scanner.current.entry.path === e.path) {
        scanner.stopSearchPlayback();
        beep();
        markSearchPlaying();
      } else playSearchRow(Number(b.dataset.i));
      return;
    }
    // Double-tap a line to play it.
    const tr = ev.target.closest("tr[data-i]");
    if (!tr || form.download.checked) return;
    const i = Number(tr.dataset.i);
    const now = Date.now();
    if (lastResultTap.i === i && now - lastResultTap.t < 450) {
      playSearchRow(i);
      lastResultTap = { i: -1, t: 0 };
    } else lastResultTap = { i, t: now };
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault(); // Enter on the keyboard: search now
    searchSoon(0);
  });
  form.addEventListener("input", (ev) => {
    if (ev.target.name === "download" || !ev.target.name) return; // not a filter (the talkgroup find box)
    const typing = ev.target.type === "number" || ev.target.type === "text";
    searchSoon(typing ? 600 : 250);
  });
  form.addEventListener("change", (ev) => {
    if (ev.target.name === "download" || !ev.target.name) return;
    searchSoon(ev.target.type === "number" ? 600 : 150);
  });
  form.download.addEventListener("change", () => {
    clearDownloads();
    if (search) drawResults();
  });
  $("filterToggle").onclick = () => {
    beep();
    toggleFilters();
  };
  form.addEventListener("input", countFilters);
  form.addEventListener("change", countFilters);
  $("searchReset").onclick = () => {
    form.reset();
    syncDates();
    // The multi-select checkboxes are redrawn with ticks kept, so form.reset() alone
    // would put them back: untick them all here.
    for (const c of form.querySelectorAll('input[name="talkgroup"], input[name="tag"], input[name="group"], input[name="signal"]')) c.checked = false;
    fillSearchSelects();
    for (const d of document.querySelectorAll("details.multi")) d.open = false;
    countFilters();
    beep();
    searchSoon(0);
  };
  $("searchMore").onclick = () => (beep(), runSearch(true));
  // ⟳ (1.2.0): load the results afresh, up to now, with the filters as they're set; even while
  // results play (they carry on to the end), as it's asked for.
  $("searchRefresh").onclick = () => {
    beep();
    lastMarked = null;
    searchSoon(0);
  };
  // Keep separate saved layouts on desktop, with the same initial order on every device.
  DESK_COLS = DESKTOP_MQ.matches;
  const limit = DESK_COLS ? COLUMNS.length : 5;
  COL_MAX = { still: limit, history: limit, strip: Infinity };
  cols = { still: savedCols("still"), strip: savedCols("strip"), history: savedCols("history") };
  for (const list of ["history", "still"]) {
    loadPriority(list);
    const table = $(list === "history" ? "historyHead" : "resultsHead").parentElement;
    let width;
    new ResizeObserver(([entry]) => {
      if (width === entry.contentRect.width) return;
      width = entry.contentRect.width;
      if (width) sizeColumns(list);
    }).observe(table.parentElement);
  }
  // COLUMNS opens on top of Search; ✕ or back returns to Search.
  function refreshSignalResults() {
    if (search && (cols.still.includes("signal") || cols.strip.includes("signal"))) drawResults();
  }
  rec.on("connection", up => {
    if (!up || !search?.waitingForRecorder || searchClosed()) return;
    fillSearchSelects();
    countFilters();
    searchSoon(0); // one request with the latest filters, even after repeated reconnects
  });
  rec.on("config", () => {
    if ($("searchPanel").hidden) return;
    const filteringSignals = form.querySelector('input[name="signal"]:checked');
    const previous = displayedSystems;
    fillSearchSelects();
    countFilters();
    if (filteringSignals || previous.length !== displayedSystems.length || previous.some((sys,i) => sys !== displayedSystems[i])) {
      searchSoon(0);
    } else refreshSignalResults();
  });
  rec.on("talkgroups", () => {
    if (!$("searchPanel").hidden) {
      fillSearchSelects();
      countFilters();
    }
  });
  $("signalList").addEventListener("change", refreshSignalResults);
  $("columnsBtn").onclick = () => {
    beep();
    history.replaceState({ panel: "searchPanel", columns: true }, "");
    history.pushState({ panel: "columnsPanel" }, "");
    drawColumns();
    $("searchPanel").hidden = true;
    dockSearch();
    $("columnsPanel").hidden = false;
    $("columnsPanel").querySelector(".panel-body").scrollTop = 0;
  };
  for (const id of ["columnsPanel", "historyColsPanel"]) {
    $(id).addEventListener("change", colsChange);
    $(id).addEventListener("click", colsClick);
  }
  // Settings > HISTORY COLUMNS: a page of its own, on top of Settings; ✕ or back returns to Settings.
  $("historyColsBtn").onclick = () => {
    beep();
    history.replaceState({ panel: "menuPanel", histCols: true }, "");
    history.pushState({ panel: "historyColsPanel" }, "");
    drawColumns(["history"]);
    $("menuPanel").hidden = true;
    $("historyColsPanel").hidden = false;
    $("historyColsPanel").querySelector(".panel-body").scrollTop = 0;
  };
}

export {
  queuedCalls, cellHtml, COL, cols, sizeColumns, drawResults, fillSites, form, initSearch, markSearchPlaying,
  openSearch, search, searchFor, startMs
};
