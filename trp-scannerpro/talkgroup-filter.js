// Search choices are independent of the scanner's live selection. System names
// can contain colons, so only the final colon separates the numeric TGID.
import { escapeHtml as esc } from "/api/client.js";
import { voiceModes } from "./recording.js?v=1.7.5-11";
import { tgKey } from "./engine.js?v=1.7.5-11";

export function splitTalkgroup(key) {
  const i = key.lastIndexOf(":");
  return { system: key.slice(0, i), talkgroup: Number(key.slice(i + 1)) };
}

// Unnamed so this view setting never becomes a recording filter or saved field.
const onlySelected = '<label class="only-selected"><input type="checkbox"> Show selected only</label>';

export function createTalkgroupFilter(form, { systemLabel, tgInfo, isUnknown, desktop, changed, scope }) {
  const box = form.querySelector("#tgPick");
  const list = box.querySelector(".multi-list");

  const choices = { talkgroup: new Set(), exclude: new Set() };
  const folded = new Set();
  const foldedMatches = new Set();
  let mode = "talkgroup";
  let catalog = new Map();
  // Keep known selections for when the user switches back, but don't let
  // hidden choices constrain the unknown-only search or its selection counts.
  const scoped = name => [...choices[name]].filter(key => {
    const {system, talkgroup} = splitTalkgroup(key);
    return (!scope.size || scope.has(system)) &&
      (!unknown.checked || isUnknown({short_name: system, talkgroup}));
  });

  list.innerHTML = `
    <div class="multi-head">
      <div class="tg-picker-title">TALKGROUPS <button type="button" class="small-key" data-done>DONE</button></div>
      <div class="tg-tabs" role="group" aria-label="Talkgroup filter">
        <button type="button" data-mode="talkgroup"></button>
        <button type="button" data-mode="exclude"></button>
      </div>
      <label class="unknown-only"><input type="checkbox" name="unknownOnly"> Unknown talkgroups only</label>
      <input type="search" class="multi-find" placeholder="Find name, ID, system or description" enterkeyhint="done"
        autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Find a talkgroup">
      <div class="multi-actions">
        ${onlySelected}
        <button type="button" class="small-key" id="useEnabled">USE ENABLED</button>
        <button type="button" class="small-key multi-select" hidden>SELECT ALL</button>
        <button type="button" class="small-key multi-clear">CLEAR</button>
      </div>
    </div>
    <div class="tg-options"></div>
    <span class="multi-none find-none" hidden>No match</span>`;
  const options = list.querySelector(".tg-options");
  const find = list.querySelector(".multi-find");
  const selected = list.querySelector(".only-selected input");
  const unknown = form.unknownOnly;
  const enabled = list.querySelector("#useEnabled");
  const select = list.querySelector(".multi-select");
  const clear = list.querySelector(".multi-clear");

  function summary() {
    const inc = scoped("talkgroup").length, exc = scoped("exclude").length;
    box.querySelector("summary").textContent = unknown.checked
      ? "Unknown only" + (inc ? " · " + inc + " selected" : "") + (exc ? " · " + exc + " excluded" : "")
      : inc
      ? inc + " selected" + (exc ? " · " + exc + " excluded" : "")
      : exc ? "All except " + exc : "All talkgroups";
    for (const button of list.querySelectorAll("[data-mode]")) {
      button.textContent = button.dataset.mode === "exclude" ? `EXCLUDE (${exc})` : `INCLUDE (${inc})`;
      button.setAttribute("aria-pressed", button.dataset.mode === mode);
    }
    box.classList.toggle("excluding", mode === "exclude");
    clear.disabled = !(mode === "exclude" ? exc : inc);
  }

  function filter() {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const section of options.children) {
      const header = section.querySelector("button");
      const collapsed = header && (words.length ? foldedMatches : folded).has(section.dataset.system);
      header?.setAttribute("aria-expanded", !collapsed);
      let count = 0;
      for (const row of section.querySelectorAll("label")) {
        const hit = (!selected.checked || row.firstElementChild.checked) && words.every(word => row.dataset.find.includes(word));
        row.hidden = !hit || collapsed;
        if (hit) count++;
      }
      section.hidden = !count;
      matches += count;
    }
    enabled.hidden = unknown.checked || mode !== "talkgroup" || words.length > 0;
    select.hidden = !words.length;
    select.disabled = selected.checked || !matches;
    const empty = list.querySelector(".find-none");
    empty.hidden = !!matches;
    empty.textContent = unknown.checked && !words.length && !selected.checked
      ? "No unknown talkgroups listed. Search still checks archived recordings." : "No match";
  }

  function render(all = catalog, systems) {
    // Drop stale active filters only. Saved searches and user preferences stay intact.
    if (systems) for (const keys of Object.values(choices)) {
      for (const key of keys) if (!systems.includes(splitTalkgroup(key).system)) keys.delete(key);
    }
    catalog = all;
    const chosen = choices[mode];
    const groups = new Map();
    for (const [sys, rows] of all) {
      if (!scope.size || scope.has(sys)) groups.set(sys, new Map(rows.map(t => [t.key, t])));
    }
    // An archived or bookmarked call can outlive the recorder's current TG list.
    for (const key of [...scoped("talkgroup"), ...scoped("exclude")]) {
      const { system, talkgroup } = splitTalkgroup(key);
      if (!groups.has(system)) groups.set(system, new Map());
      const rows = groups.get(system);
      if (!rows.has(key)) rows.set(key, { key, talkgroup, alphaTag: tgInfo(system, talkgroup)?.alphaTag });
    }
    const html = [];
    for (const [sys, rows] of groups) {
      const name = systemLabel(sys);
      html.push(`<section data-system="${esc(sys)}">`);
      if (scope.size !== 1) html.push(`<button type="button" class="tg-system">${esc(name)}</button>`);
      const visible = [...rows.values()].filter(t =>
        !unknown.checked || isUnknown({short_name: sys, talkgroup: t.talkgroup}));
      const sorted = visible.map(t => ({
        ...t, label: t.alphaTag || (t.patched ? "Patch" : "TG")
      })).sort((a,b) => a.label.localeCompare(b.label, undefined, {numeric:true, sensitivity:"base"}) || a.talkgroup - b.talkgroup);
      for (const t of sorted) {
        const text = [name, sys, t.label, t.recorderTag, t.talkgroup, tgInfo(sys,t.talkgroup)?.description].join(" ").toLowerCase();
        html.push(`<label class="check" data-find="${esc(text)}"><input type="checkbox" name="${mode}" data-key="${esc(t.key)}" value="${esc(String(t.talkgroup))}"${chosen.has(t.key) ? " checked" : ""}> <span>${esc(t.label)} <small>(${esc(String(t.talkgroup))})</small></span></label>`);
      }
      html.push("</section>");
    }
    options.innerHTML = html.join("");
    summary();
    filter();
    options.scrollTop = 0;
  }

  function choose(key, on) {
    if (on) {
      choices[mode === "exclude" ? "talkgroup" : "exclude"].delete(key);
      choices[mode].add(key);
    } else choices[mode].delete(key);
  }

  function replaceIncluded(keys) {
    choices.talkgroup = new Set(keys);
    choices.exclude.clear();
    mode = "talkgroup";
    find.value = "";
    folded.clear();
    render();
  }

  function applyRow(record, exclude) {
    const key = tgKey(record.short_name, record.talkgroup);
    mode = exclude ? "exclude" : "talkgroup";
    if (!exclude) { choices.talkgroup.clear(); unknown.checked = false; }
    choose(key, true);
    render();
  }

  // Save both tabs, including choices temporarily outside the selected system.
  form.addEventListener("formdata", ({formData}) => {
    for (const [field, keys] of Object.entries(choices)) {
      formData.delete(field);
      for (const key of keys) formData.append(field, key);
    }
  });
  form.addEventListener("reset", () => {
    choices.talkgroup.clear();
    choices.exclude.clear();
    folded.clear();
    mode = "talkgroup";
    find.value = "";
  });
  function restore(values, systems) {
    for (const field of Object.keys(choices)) {
      const keys = values.getAll(field);
      values.delete(field);
      for (let key of keys) {
        if (/^\d+$/.test(key) && scope.size === 1) key = tgKey(scope.keys().next().value, key);
        if (!/^.+:\d+$/.test(key)) return false;
        if (!systems.includes(splitTalkgroup(key).system)) return false;
        if (field === "exclude" && choices.talkgroup.has(key)) return false;
        choices[field].add(key);
        values.append(field, key);
      }
    }
    mode = choices.exclude.size && !choices.talkgroup.size ? "exclude" : "talkgroup";
    return true;
  }

  list.addEventListener("change", ev => {
    if (ev.target === unknown) return render();
    if (!ev.target.dataset.key) return;
    choose(ev.target.dataset.key, ev.target.checked);
    summary();
    if (selected.checked) filter();
  });
  list.addEventListener("click", ev => {
    const button = ev.target.closest("button");
    if (!button) return;
    if (button.dataset.mode) {
      mode = button.dataset.mode;
      render();
    } else if (button.classList.contains("tg-system")) {
      const sys = button.parentElement.dataset.system;
      const groups = find.value.trim() ? foldedMatches : folded;
      if (groups.has(sys)) groups.delete(sys);
      else groups.add(sys);
      filter();
    } else if (button === select || button === clear) {
      const on = button === select;
      if (!on) for (const key of scoped(mode)) choices[mode].delete(key);
      for (const c of options.querySelectorAll("input")) {
        if (on && c.parentElement.hidden) continue;
        c.checked = on;
        choose(c.dataset.key, on);
      }
      summary();
      filter();
      changed();
    }
  });
  find.addEventListener("input", () => { foldedMatches.clear(); filter(); options.scrollTop = 0; });
  bindPicker(box, desktop, filter);
  function release() {
    catalog = new Map();
    options.replaceChildren();
  }
  return { render, applyRow, replaceIncluded, restore, scoped, release };
}

// Keep the same fields mounted while the on-screen keyboard changes size.
function bindPicker(box, desktop, filter) {
  const panel = box.closest(".panel");
  const list = box.querySelector(".multi-list");
  const find = list.querySelector(".multi-find");
  const selected = list.querySelector(".only-selected input");
  const options = list.querySelector(".tg-options");
  if (selected) selected.onchange = () => {
    filter();
    options.scrollTop = 0;
  };
  list.querySelector("[data-done]").onclick = finish;
  find.addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); find.blur(); }
  });

  // Keep the input mounted while the visual viewport moves above the keyboard.
  let expanded = false;
  function fit() {
    if (!expanded) return;
    const vv = window.visualViewport;
    list.style.top = (vv?.offsetTop ?? 0) + "px";
    list.style.height = (vv?.height ?? innerHeight) + "px";
  }
  function finish() {
    find.blur();
    box.open = false;
  }
  find.addEventListener("focus", () => {
    if (expanded || desktop.matches) return;
    expanded = true;
    box.classList.add("expanded");
    panel.classList.add("tg-expanded");
    options.scrollTop = 0;
    history.pushState({ ...history.state, tgPicker: true }, "");
    fit();
  });
  window.visualViewport?.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("scroll", fit);
  window.addEventListener("popstate", ev => {
    if (!expanded) return;
    ev.stopImmediatePropagation();
    expanded = false;
    find.blur();
    box.open = false;
    box.classList.remove("expanded");
    panel.classList.remove("tg-expanded");
    list.style.removeProperty("top");
    list.style.removeProperty("height");
  }, true);
  box.addEventListener("toggle", () => {
    if (box.open) { options.scrollTop = 0; return; }
    if (expanded && history.state?.tgPicker) history.back();
    if (selected) selected.checked = false;
    find.value = "";
    filter();
  });
}

function picker(box, desktop, title, placeholder, tabs = "") {
  const list = box.querySelector(".multi-list");
  list.innerHTML = `<div class="multi-head">
    <div class="tg-picker-title">${title}<button type="button" class="small-key" data-done>DONE</button></div>
    ${tabs}
    <input type="search" class="multi-find" autocomplete="off" enterkeyhint="done" placeholder="${placeholder}" aria-label="${placeholder}">
    <div class="multi-actions">
      ${tabs ? onlySelected : ""}
      ${tabs ? '<button type="button" class="small-key multi-select">SELECT ALL</button>' : ""}
      <button type="button" class="small-key multi-clear">CLEAR</button>
    </div>
  </div><div class="tg-options"></div><span class="multi-none find-none" hidden>No match</span>`;
  const options = list.querySelector(".tg-options");
  const find = list.querySelector(".multi-find");
  const selected = list.querySelector(".only-selected input");
  const clear = list.querySelector(".multi-clear");
  const select = list.querySelector(".multi-select");
  const filter = () => {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const section of options.querySelectorAll("section")) {
      const header = section.querySelector(".tg-system");
      if (!header && section.hidden) continue;
      const folded = header?.getAttribute("aria-expanded") === "false";
      let hits = 0;
      for (const row of section.querySelectorAll("label")) {
        const text = (row.textContent + " " + (section.dataset.find || row.closest("[data-find]")?.dataset.find || "")).toLowerCase();
        const hit = (!selected?.checked || row.firstElementChild.checked) && words.every(w => text.includes(w));
        row.hidden = !hit || folded;
        if (hit) hits++;
      }
      if (header) section.hidden = !hits;
      count += hits;
    }
    list.querySelector(".find-none").hidden = !!count;
    if (select) select.disabled = selected.checked || !count;
  };
  find.oninput = () => {
    for (const h of options.querySelectorAll(".tg-system")) h.setAttribute("aria-expanded","true");
    filter();
    options.scrollTop = 0;
  };
  bindPicker(box, desktop, filter);
  return {options, clear, select, filter, find, summary:box.querySelector("summary")};
}

const check = (name, value, text, extra = "") =>
  `<label class="check ${extra}"><input type="checkbox" name="${name}" value="${esc(value)}"> ${esc(text)}</label>`;

// An empty map means all systems. A null entry includes the whole system,
// including older calls without a site. Otherwise the entry is a set of site names.
export function createLocations(box, desktop, systemLabel, changed) {
  const {options, clear, filter, summary} = picker(box, desktop, "SYSTEMS / SITES", "Find a system or site");
  const scope = new Map();
  const all = document.createElement("label");
  all.className = "check all-systems";
  all.innerHTML = '<input type="checkbox"> All systems';
  options.before(all);
  const mode = document.createElement("label");
  mode.className = "voice-mode";
  mode.innerHTML = `Voice mode <select name="voiceMode">
    <option value="">All voice modes</option>
  </select>`;
  clear.before(mode);
  const voice = mode.querySelector("select");
  for (const {label} of voiceModes.values()) {
    voice.add(new Option(label.replace("P25-", "P25 Phase "), label));
  }
  let previous = "";
  function sync() {
    let whole = 0, sites = 0;
    for (const [sys, selected] of scope) {
      if (selected) sites += selected.size;
      else whole++;
    }
    const only = scope.size === 1 ? scope.keys().next().value : null;
    summary.textContent = !scope.size ? "All systems" : only && whole ? systemLabel(only)
      : only && sites === 1 ? [...scope.get(only)][0] + " · " + systemLabel(only)
      : [whole && whole + (whole === 1 ? " system" : " systems"), sites && sites + (sites === 1 ? " site" : " sites")].filter(Boolean).join(" · ");
    if (voice.value) summary.textContent = voice.value + " · " + summary.textContent;
    all.firstChild.checked = !scope.size;
    clear.disabled = !scope.size && !voice.value;
    for (const section of options.children) {
      const sys = section.dataset.system, chosen = scope.get(sys);
      section.querySelector("small").textContent = chosen === null ? "All" : chosen?.size || "";
      section.querySelector('[name="system"]').checked = chosen === null;
      for (const c of section.querySelectorAll('[name="site"]')) c.checked = !!chosen?.has(c.dataset.site);
    }
  }
  function render(systems, sites) {
    const bySystem = new Map(systems.map(sys=>[sys,new Set()]));
    for (const sys of scope.keys()) if (!bySystem.has(sys)) scope.delete(sys);
    for (const {sys,site} of sites) bySystem.get(sys)?.add(site);
    for (const [sys, selected] of scope) if (selected) for (const site of selected) bySystem.get(sys)?.add(site);
    all.hidden = systems.length === 1;
    if (all.hidden && !scope.size) scope.set(systems[0],null);
    const key = JSON.stringify([...bySystem].map(([sys,names])=>[sys,systemLabel(sys),[...names]]));
    if (key !== previous) {
      previous = key;
      options.innerHTML = [...bySystem].map(([sys,names]) => `
        <section data-system="${esc(sys)}" data-find="${esc(sys+" "+systemLabel(sys))}">
          <button type="button" class="tg-system" aria-expanded="true">${esc(systemLabel(sys))}<small></small></button>
          ${check("system",sys,"All sites")}
          ${[...names].map(site=>check("site",JSON.stringify([sys,site]),site,"site")).join("")}
        </section>`).join("");
      for (const c of options.querySelectorAll('[name="site"]')) c.dataset.site = JSON.parse(c.value)[1];
      filter();
    }
    sync();
  }
  function reset() { scope.clear(); voice.value = ""; sync(); }
  clear.onclick = () => { reset(); changed(); };
  all.firstChild.onchange = () => { scope.clear(); sync(); changed(); };
  voice.onchange = sync;
  options.onclick = ev => {
    const heading = ev.target.closest(".tg-system");
    if (!heading) return;
    heading.setAttribute("aria-expanded",heading.getAttribute("aria-expanded") !== "true");
    filter();
  };
  options.onchange = ev => {
    const c = ev.target, sys = c.closest("section").dataset.system;
    if (c.name === "system") {
      if (c.checked) scope.set(sys,null);
      else scope.delete(sys);
    } else {
      const sites = scope.get(sys) || new Set();
      if (c.checked) sites.add(c.dataset.site);
      else sites.delete(c.dataset.site);
      if (sites.size) scope.set(sys,sites);
      else scope.delete(sys);
    }
    sync();
    changed();
  };
  function restore(values, systems) {
    scope.clear();
    for (const sys of values.getAll("system")) {
      if (!sys) continue;
      if (!systems.includes(sys)) return false;
      scope.set(sys,null);
    }
    for (const value of values.getAll("site")) {
      if (!value) continue;
      let pair;
      try { pair = JSON.parse(value); } catch { return false; }
      if (!Array.isArray(pair) || pair.length !== 2 || !systems.includes(pair[0]) || typeof pair[1] !== "string" || !pair[1]) return false;
      const [sys,site] = pair;
      const sites = scope.get(sys) || new Set();
      sites.add(site);
      scope.set(sys,sites);
    }
    // Legacy searches stored both the parent system and its single site.
    values.delete("system");
    for (const [sys,sites] of scope) if (!sites) values.append("system",sys);
    return true;
  }
  return {scope, render, reset, restore};
}

// Individual signal keys are JSON pairs. This choice also covers retired IDs.
export const ANY_SIGNAL = "any";
export function createCategories(box, desktop, changed) {
  const {options, filter, clear, select, summary, find} = picker(box, desktop, "GROUPS / TAGS / SIGNALS", "Find a group, tag or signal",
    '<div class="tg-tabs"><button type="button" data-tab="group">GROUPS</button><button type="button" data-tab="tag">TAGS</button><button type="button" data-tab="signal">SIGNALS</button></div>');
  const tabs = box.querySelectorAll("[data-tab]");
  let current = "group";
  function sync() {
    const titles = [];
    for (const tab of tabs) {
      const name = tab.dataset.tab;
      const section = options.querySelector('[data-kind="'+name+'"]');
      const checked = section.querySelectorAll("input:checked");
      const n = checked.length;
      if (n) titles.push(name === "signal" && n === 1 ? checked[0].parentElement.textContent.trim() : n+" "+name+(n===1?"":"s"));
      section.hidden = name !== current;
      tab.setAttribute("aria-pressed", name === current);
      tab.textContent = name.toUpperCase()+"S ("+n+")";
      if (name === current) clear.disabled = !n;
    }
    summary.textContent = titles.join(" · ") || "All";
    filter();
  }
  function render(tags, groups, signals) {
    const previous = new Set([...options.querySelectorAll("input:checked")].map(c=>JSON.stringify([c.name,c.value])));
    options.innerHTML = [["group",groups],["tag",tags]].map(([name,values]) =>
      `<section data-kind="${name}">${values.map(v=>check(name,v,v)).join("")}</section>`).join("") +
      '<section data-kind="signal">' + check("signal", ANY_SIGNAL, "Any signal") + signals.map(({label,choices}) =>
        `<div class="signal-system" data-find="${esc(label)}"><h4>${esc(label)}</h4>${choices.map(c=>check("signal",c.value,c.name)).join("")}</div>`).join("") + '</section>';
    for (const c of options.querySelectorAll("input")) c.checked = previous.has(JSON.stringify([c.name,c.value]));
    sync();
  }
  for (const tab of tabs) tab.onclick = () => {
    current = tab.dataset.tab;
    find.value = "";
    options.scrollTop = 0;
    sync();
  };
  options.onchange = ({target}) => {
    if (target.name === "signal" && target.checked) {
      for (const c of options.querySelectorAll('input[name="signal"]:checked')) {
        if (target.value === ANY_SIGNAL || c.value === ANY_SIGNAL) c.checked = c === target;
      }
    }
    sync();
  };
  for (const button of [select,clear]) button.onclick = () => {
    const inputs = options.querySelectorAll('input[name="'+current+'"]');
    // SELECT ALL keeps selecting the visible named signals when available.
    const named = current === "signal" && [...inputs].some(c => c.value !== ANY_SIGNAL && !c.parentElement.hidden);
    for (const c of inputs) {
      if (named && c.value === ANY_SIGNAL) c.checked = false;
      else if (button === clear || !c.parentElement.hidden) c.checked = button === select;
    }
    sync();
    changed();
  };
  function chooseSignal(value) {
    const input = [...options.querySelectorAll('[name="signal"]')].find(c => c.value === value);
    if (!input) return false;
    current = "signal";
    input.checked = true;
    sync();
    return true;
  }
  return {render, chooseSignal, reset() { current = "group"; find.value = ""; }};
}
