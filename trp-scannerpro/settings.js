import { encryptionDefaults } from "./engine.js?v=1.7.5-11";
import { beginRequest } from "./performance.js?v=1.7.5-11";
// TRP ScannerPro: Settings (the menu), BACKUP SETTINGS / RESTORE SETTINGS and EDIT KEYS.
// Moved out of app.js with the code unchanged.
import { escapeHtml as esc } from "/api/client.js";
import { drawResults, search } from "./search.js?v=1.7.5-11";
import {
  appFull, applyOrientation, CAN_FULL, dockSearch, dropAuto, fitHeight, followPhone, fullscreenOn,
  IS_PHONE, layout, lockNow, orient, setFullscreenOn, setNeedsTapForLock
} from "./layout.js?v=1.7.5-11";
import { closeSheet, openSheet, orderSheet } from "./lists.js?v=1.7.5-11";
import {
  $, bookmarks, clearBookmarks, cancelGroupEdit, alertsOn, applyKeyStyle, awake, backlightOff, backlightTimeout, beep, beeps, blotterUrl,
  blotterUrlOf, closeEgg, DEFAULT_KEY_STYLE, DESKTOP_MQ, draw, drawBlotterField, refreshKeyShortcuts, egg, KEY_STYLES, keyStyleLabel, keyStyleOf,
  pref, rangeFill, rec, scanner, scheduleDraw, setAwake, setBacklightOff, setBeeps, setNight,
  discardPendingSaves, setVol, toast, updateWakeLock, VERSION, vol
} from "./app.js?v=1.7.5-11";

// Set when app.js calls the init function below.
let keysNav, defaultLayouts;

// ---------- menu ----------
function drawMenu() {
  $("volSlider").value = vol;
  rangeFill($("volSlider"));
  $("beepsOpt").checked = !beeps; // "Key Beeps off": ticked means no beeps
  $("alertsOpt").checked = !alertsOn; // the box is "Alert Tones off"
  $("skipDuplicatesOpt").checked = scanner.skipDuplicates;
  $("skipSilentOpt").checked = scanner.skipSilent;
  $("awakeOpt").checked = awake;
  $("backlightOffOpt").checked = backlightOff;
  $("backlightTimeoutOpt").value = backlightTimeout;
  $("backlightTimeoutOpt").disabled = backlightOff;
  $("nightOpt").checked = pref.get("night", false) === true;
  $("blotterUrl").value = blotterUrl;
  drawBlotterField(false);
  const canAwake = "wakeLock" in navigator && isSecureContext;
  $("awakeOpt").disabled = !canAwake;
  $("awakeNote").textContent = canAwake ? "" : "Keeping the screen on needs the app opened over https://. Not available on this address.";
  // Phones: a saved On/Off setting. Desktop: a button, since taps never go fullscreen there.
  $("fullscreenOptRow").hidden = !IS_PHONE || !CAN_FULL;
  $("fullscreenOpt").checked = fullscreenOn;
  $("fullscreenNote").hidden = !(IS_PHONE && CAN_FULL && appFull());
  $("fullscreenBtn").hidden = IS_PHONE || !CAN_FULL;
  $("fullscreenBtn").textContent = document.fullscreenElement ? "EXIT FULLSCREEN" : "FULLSCREEN";
  $("about").innerHTML = `TRP ScannerPro <span id="ver">v${VERSION}</span><br>Recorder ${esc(rec.version ?? "—")} · ${rec.connected ? "connected" : "not connected"} · ${esc(rec.access ?? "")} access<br><br>Made for <a href="https://github.com/TrunkRecorder/trunk-recorder-pro" target="_blank" rel="noopener">Trunk Recorder Pro</a>. MIT license.<br><a href="https://github.com/MoonFire711/TRP-ScannerPro" target="_blank" rel="noopener">Source and updates on GitHub</a>`;
}
// ---- Settings backup (BACKUP SETTINGS / RESTORE SETTINGS) ----
// One .json file with every setting kept in this browser (the ts.* entries), except the usage
// stats. Restore takes only the settings it knows, each checked, and asks before replacing.
// Each Main display item defaults on. Shared rows are composed during draw.
const displayItems = document.querySelectorAll(".display-fields input[type=checkbox]");
const BACKUP_KEYS = {
  encryption: "object",
  ...Object.fromEntries([...displayItems].map(box => [box.id, "boolean"])),
  highPass: "boolean", highPassHz: "number", lowPass: "boolean", lowPassHz: "number", heldAudioFilters: "array", recordingDelay: "number",
  reverseHistory: "boolean",
  deskScanLeft: "number?", deskScanAbove: "number?", startLive: "boolean", audioSpectrum: "boolean", spectrumBackground: "boolean",
  startupHistoryMin: "number", showTranscripts: "boolean", waitTranscripts: "boolean", transcriptTimeout: "number", transcriptMin: "number",
  skipDuplicates: "boolean", preferredTgs: "array",
  awake: "boolean", backlightOff: "boolean", beeps: "boolean", alertsOn: "boolean", skipSilent: "boolean", fullscreen: "boolean", keysLocked: "boolean", night: "boolean",
  disableQueueBlink: "boolean", removeKeyLeds: "boolean",
  disableCustomBacklights: "boolean", swapCodesBlotter: "boolean", signalFlash: "boolean", signalDiagnostics: "boolean", signalBacklights: "object", signalOrder: "object",
  codesSingle: "boolean", codesSection: "number", codesHidden: "array", codesOrder: "array", tgSystemOrder: "array", customLayoutIndex: "number",
  playPatched: "boolean", playUnknown: "boolean", showGroups: "boolean", showTags: "boolean", maxAge: "number", maxQueueSize: "number", savedSearches: "array",
  vol: "number", speed: "number", backlightTimeout: "string", keyStyle: "string", dimKeyColors: "boolean", keyMix: "object", orient2: "string", scrollSpeed: "string", blotterUrl: "string", scanListName: "string?", beforeScanList: "array?",
  keyOrder: "array", keyLayouts: "array", activeLayout: "string", tgCollapsed: "array", tgFoldedSections: "array", tgSort: "string", disabled: "array", only: "array?", scanLists: "array", "cols.still": "array", "cols.strip": "array", "cols.history": "array", "cols.desk.still": "array", "cols.desk.history": "array", deskScan: "number?",
  "cols.history.priority": "array", "cols.still.priority": "array",
  "cols.desk.history.priority": "array", "cols.desk.still.priority": "array",
  heard: "object", alertTgs: "object", unitNames: "object", unitOrder: "array", tgNames: "object", tgFlags: "object", tgBacklights: "object", autoplay: "boolean",
};
const typeOk = (v, t) => {
  if (t.endsWith("?") && v === null) return true;
  t = t.replace("?", "");
  if (t === "array") return Array.isArray(v);
  if (t === "object") return !!v && typeof v === "object" && !Array.isArray(v);
  if (t === "number") return typeof v === "number" && Number.isFinite(v);
  return typeof v === t;
};

// Settings > RESET APP (1.1.0): everything this app keeps in the browser goes (every "ts." entry:
// settings, Select TG choices, avoids, scan lists, alert tones, unit names, the BLOTTER URL, key
// layout, columns, usage stats), after a box that says so and offers RESET or CANCEL. Then the app
// starts again as on a first install, on the main screen. The recorder's recordings aren't touched.
function resetApp() {
  discardPendingSaves(); // Prevent pagehide from restoring cleared radio names or listening stats.
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith("ts.")) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* private mode */
  }
  location.replace(location.pathname + location.search); // a fresh start on the main screen
}
// ---------- Edit Keys ----------
// Keep all 12, 16 or 20 positions, including gaps. Move the original nodes so holds, LEDs
// and shortcuts still belong to the same keys after editing.
const MAX_KEYS = 20;
const requiredKeys = new Set(["live", "pause"]);
const keyEls = () => [...keysNav.querySelectorAll(":scope > .key")];
const activeOrder = () => keyEls().map(k => k.dataset.act ?? null);
let buttons, extraKeys, editor, layoutBefore, drag;
let layoutEditing = false;
let favorites, activeName, editingName, draftLayouts, draftActive;
const DEFAULT = "Default 12 key", CUSTOM = "Custom";
let resetCustom = false;
function validOrder(order) {
  if (!Array.isArray(order) || ![12, 16, MAX_KEYS].includes(order.length)) return false;
  const used = order.filter(a => a !== null);
  return new Set(used).size === used.length && used.every(a => buttons.has(a))
    && [...requiredKeys].every(a => used.includes(a));
}
// Preserve interior gaps, dropping only completely empty rows beyond the first 12 slots.
function trimmedOrder(order) {
  let end = order.length;
  while (end > 12 && !order.slice(end - 4, end).some(Boolean)) end -= 4;
  return order.slice(0, end);
}
function loadLayouts() {
  const saved = pref.get("keyLayouts", []);
  const layouts = Array.isArray(saved) ? saved : [];
  favorites = new Map(defaultLayouts);
  const legacy = pref.get("keyOrder", null);

  let active = pref.get("activeLayout", "");
  // Before 1.5.0 these names were available for favorites. Preserve those
  // arrangements and their active selection when upgrading or restoring a backup.
  const reserved = new Set([...defaultLayouts.keys()].map(n => n.toLowerCase()));
  const taken = new Set(layouts.map(item => String(item?.name).toLowerCase()));
  for (const item of layouts) {
    if (typeof item?.name !== "string" || !item.name.trim() || item.name.length > 40 ||
        item.name === CUSTOM || !validOrder(item.order)) continue;
    let name = item.name;
    if (reserved.has(name.toLowerCase())) {
      let i = 1;
      do {
        name = item.name + (i === 1 ? " (saved)" : ` (saved ${i})`);
        i++;
      } while (taken.has(name.toLowerCase()));
      taken.add(name.toLowerCase());
      if (active === item.name) active = name;
    }
    if (!favorites.has(name)) favorites.set(name, trimmedOrder(item.order));
  }
  // Custom's keys live separately for compatibility with older backups.
  if (validOrder(legacy)) {
    const entries = [...favorites];
    const index = pref.get("customLayoutIndex", 0);
    entries.splice(defaultLayouts.size + (Number.isInteger(index) && index > 0 ? index : 0), 0, [CUSTOM, trimmedOrder(legacy)]);
    favorites = new Map(entries);
  }
  if (active === "Default") active = DEFAULT;
  // Preserve selections saved with the shorter built-in names unless a favorite owns the name.
  if (!favorites.has(active) && defaultLayouts.has(active + " key")) active += " key";
  activeName = favorites.has(active) ? active : favorites.has(CUSTOM) ? CUSTOM : DEFAULT;
  applyKeyOrder(favorites.get(activeName));
  fillLayouts($("quickLayout"), activeName);
}
function fillLayouts(select, name) {
  select.replaceChildren();
  const editing = select === $("layoutChoice");
  for (const key of (editing ? draftLayouts : favorites).keys()) select.add(new Option(key, key));
  select.value = name;
  if (editing) {
    $("layoutOrder").hidden = draftLayouts.size < defaultLayouts.size + 2;
    $("layoutRename").disabled = defaultLayouts.has(name);
    $("layoutDelete").disabled = defaultLayouts.has(name);
  } else $("quickLayoutRow").hidden = favorites.size < 2;
}
function storeLayout(name, order) {
  if (layoutEditing) favorites = new Map(draftLayouts);
  if (defaultLayouts.has(name) && order.join() !== defaultLayouts.get(name).join()) name = CUSTOM;
  if (layoutEditing && resetCustom && name === DEFAULT && draftActive === CUSTOM) favorites.delete(CUSTOM);
  if (!defaultLayouts.has(name)) favorites.set(name, order);
  // Legacy Custom is stored separately. Do not resurrect it on reload or restore.
  if (favorites.has(CUSTOM)) {
    pref.set("keyOrder", favorites.get(CUSTOM));
    pref.set("customLayoutIndex", [...favorites.keys()].indexOf(CUSTOM) - defaultLayouts.size);
  } else {
    try { localStorage.removeItem("ts.keyOrder"); } catch { /* private mode */ }
  }
  pref.set("keyLayouts", [...favorites].filter(([n]) => !defaultLayouts.has(n) && n !== CUSTOM)
    .map(([name, order]) => ({name, order})));
  activeName = name;
  pref.set("activeLayout", name);
  fillLayouts($("quickLayout"), activeName);
}
function chooseLayout(name, reset = false) {
  resetCustom = reset;
  dropDrag(false);
  selectKey(null);
  editingName = name;
  if (paint.value) choosePaint();
  applyKeyOrder(draftLayouts.get(name));
  fillLayouts($("layoutChoice"), name);
}
function saveAs() {
  const order = activeOrder();
  for (const [name, saved] of draftLayouts) {
    if (saved.length !== order.length || !saved.every((act, i) => act === order[i])) continue;
    openSheet("Layout already saved", `<p>This key arrangement is already saved as “${esc(name)}”.</p>
      <div class="row-btns"><button class="small-key" data-ok>OK</button></div>`, ev => {
      if (ev.target.closest("[data-ok]")) closeSheet();
    });
    return;
  }
  nameLayout(false);
}
function nameLayout(rename) {
  if (rename && defaultLayouts.has(editingName)) return;
  openSheet(rename ? "Rename layout" : "Save layout as", `<input id="layoutName" type="text" maxlength="40" placeholder="Layout name" aria-label="Layout name">
    <p id="layoutError" role="alert"></p><div class="row-btns">
    <button class="small-key" data-cancel>CANCEL</button><button class="small-key" data-create>${rename ? "RENAME" : "SAVE"}</button></div>`, ev => {
    if (ev.target.closest("[data-cancel]")) closeSheet();
    if (!ev.target.closest("[data-create]")) return;
    const name = $("layoutName").value.trim();
    const taken = [...draftLayouts.keys()].some(n =>
      !(rename && n === editingName) && n.toLowerCase() === name.toLowerCase());
    if (!name || taken || name.toLowerCase() === CUSTOM.toLowerCase() || name.toLowerCase() === "default") {
      $("layoutError").textContent = name ? "Choose a different name." : "Enter a name.";
      return;
    }
    if (!rename) return closeSheet(false, () => saveLayout(name, askForAnotherLayout));
    draftLayouts = new Map([...draftLayouts].map(([key, order]) => [key === editingName ? name : key, order]));
    if (draftActive === editingName) draftActive = name;
    editingName = name;
    fillLayouts($("layoutChoice"), name);
    closeSheet();
    toast("Tap SAVE to keep the new name");
  });
  if (rename) {
    $("layoutName").value = editingName;
    $("layoutName").select();
  }
  $("layoutName").onkeydown = ev => {
    if (ev.key === "Enter") $("sheetBody").querySelector("[data-create]").click();
  };
  $("layoutName").focus();
}
function askForAnotherLayout() {
  // Back or Cancel now discards only edits made after this save.
  beginLayoutDraft();
  chooseLayout(activeName);
  openSheet("Layout saved", `<p>“${esc(activeName)}” is saved. Would you like to create another key layout?</p>
    <div class="row-btns"><button class="small-key" data-finish>NO</button>
    <button class="small-key" data-more>YES</button></div>`, ev => {
    if (ev.target.closest("[data-more]")) closeSheet();
    if (ev.target.closest("[data-finish]")) closeSheet(false, () => endLayout(true));
  });
}
function deleteLayout() {
  if (defaultLayouts.has(editingName)) return;
  const useDefault = editingName === draftActive || editingName === CUSTOM;
  openSheet("Delete layout?", `<p>Tap SAVE in Edit Keys to delete “${esc(editingName)}”.${useDefault ? " The keypad will return to Default 12 key." : ""}</p>
    <div class="row-btns"><button class="small-key" data-cancel>CANCEL</button>
    <button class="small-key danger" data-delete>DELETE</button></div>`, ev => {
    if (ev.target.closest("[data-delete]")) {
      draftLayouts.delete(editingName);
      if (useDefault) draftActive = DEFAULT;
      chooseLayout(draftActive);
      closeSheet();
    } else if (ev.target.closest("[data-cancel]")) closeSheet();
  });
}
function gap() {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "key empty-slot";
  el.setAttribute("aria-label", "Empty key position");
  return el;
}
function applyKeyOrder(order) {
  for (const empty of keysNav.querySelectorAll(".empty-slot")) empty.remove();
  for (const act of order) keysNav.append(act ? buttons.get(act) : gap());
  for (const [act, key] of buttons) if (!order.includes(act)) extraKeys.insertBefore(key, $("emptyTarget"));
  sizeKeyGrids();
}
function sizeKeyGrids() {
  // Preserve every slot for editing. Only complete leading rows can give space to History.
  const slots = keyEls();
  const columns = slots.length > 12 ? 4 : 3;
  const first = slots.findIndex(key => key.dataset.act);
  const leading = first - first % columns;
  slots.forEach((key, i) => key.classList.toggle("leading-gap", i < leading));
  keysNav.classList.toggle("wide-keys", keysNav.childElementCount > 12);
  keysNav.classList.toggle("five-rows", keysNav.childElementCount === MAX_KEYS);
  $("addTarget").hidden = keysNav.childElementCount === MAX_KEYS && !keysNav.querySelector(".empty-slot");
  refreshKeyShortcuts();
  const n = extraKeys.childElementCount;
  extraKeys.style.setProperty("--rows", Math.ceil(n / 3));
  extraKeys.style.setProperty("--wide-rows", Math.ceil(n / 4));
}
// Colors belong to the key function, independent of the current layout.
let paint, draftMix, useDraftMix;
function currentMix() {
  const saved = pref.get("keyMix", null);
  const base = keyStyleOf(pref.get("keyStyle", DEFAULT_KEY_STYLE));
  return Object.fromEntries([...buttons.keys()].map(act => {
    const color = keyStyleOf(saved ? saved[act] : base);
    return [act, color === "mixed" ? DEFAULT_KEY_STYLE : color];
  }));
}
const paintLabel = color => color ? "Color: " + color[0].toUpperCase() + color.slice(1) : "Arrange keys";
function choosePaint() {
  paint.textContent = paintLabel(paint.value);
  dropDrag(false);
  selectKey(null);
  editor.classList.toggle("painting", !!paint.value);
  if (paint.value) {
    // Preview the saved mix before painting. Only Save commits the mode.
    useDraftMix = true;
    applyKeyStyle("mixed", draftMix);
    paint.dataset.keyColor = paint.value;
    editor.querySelector(".layout-hint").textContent = "Choose Arrange keys to move keys again.";
  } else {
    delete paint.dataset.keyColor;
    // Keep Mixed colors in the draft while arranging both sets of keys in Unlit.
    const style = pref.get("keyStyle", DEFAULT_KEY_STYLE);
    applyKeyStyle(style === "mixed" ? "unlit" : style);
  }
}

// Stage edits until SAVE. Cancel and Back leave the saved layouts unchanged.
function beginLayoutDraft() {
  $("layoutDimKeys").checked = $("dimKeyColors").checked;
  draftMix = currentMix();
  useDraftMix = false;
  paint.value = "";
  choosePaint();
  resetCustom = false;
  layoutBefore = activeOrder();
  draftLayouts = new Map(favorites);
  draftActive = activeName;
}
function startLayout() {
  if (layoutEditing) return;
  // Direct entry from KEY COLORS needs its own Back entry. Replace an open panel as usual.
  for (const id of panels) $(id).hidden = true;
  if (history.state?.panel) history.replaceState({ panel: "layout" }, "");
  else history.pushState({ panel: "layout" }, "");
  dockSearch();
  suppressClick = true; // the opening hold must not select the key on release
  beginLayoutDraft();
  editingName = activeName;
  fillLayouts($("layoutChoice"), editingName);
  layoutEditing = true;
  $("activePanel").append(keysNav);
  $("app").inert = true;
  document.body.classList.add("layout-edit");
  editor.hidden = false;
}
function saveLayout(name = editingName, afterSave) {
  const order = layoutEditing ? activeOrder() : favorites.get(name);
  const commit = () => {
    if (layoutEditing && $("layoutDimKeys").checked !== $("dimKeyColors").checked)
      saveDimKeys($("layoutDimKeys").checked);
    if (layoutEditing && useDraftMix) {
      pref.set("keyMix", draftMix);
      pref.set("keyStyle", "mixed");
    }
    storeLayout(name, order);
    if (afterSave) return afterSave();
    if (layoutEditing) endLayout(true);
    else {
      applyKeyOrder(order);
      layout();
      toast(`Layout: ${name}`);
    }
  };
  const before = layoutEditing ? layoutBefore : activeOrder();
  const removed = [
    ["holdSys", "HOLD SYS", scanner.holdSys, () => scanner.holdSystem()],
    ["holdTg", "HOLD TG", scanner.holdTg, () => scanner.holdTalkgroup()],
    ["avoid", "AVOID", scanner.avoided.size, () => scanner.clearAllAvoids()]
  ].filter(([act, , active]) => active && before.includes(act) && !order.includes(act));
  if (!removed.length) return commit();
  const names = removed.map(([,name]) => name).join(", ");
  openSheet("Clear active filters?", `<p>Removing ${names} clears the associated filters. Other filters stay active.</p>
    <div class="row-btns"><button class="small-key" data-cancel>CANCEL</button>
    <button class="small-key danger" data-confirm>CLEAR &amp; SAVE</button></div>`, ev => {
    if (ev.target.closest("[data-cancel]")) closeSheet();
    if (ev.target.closest("[data-confirm]")) {
      for (const [, , , clear] of removed) clear();
      closeSheet(false, commit);
    }
  });
}
function endLayout(save) {
  if (!layoutEditing) return;
  dropDrag(false);
  selectKey(null);
  if (save) toast("Key layout saved");
  else {
    previewDimKeys($("dimKeyColors").checked);
    applyKeyOrder(layoutBefore);
  }
  applyKeyStyle(pref.get("keyStyle", DEFAULT_KEY_STYLE));
  layoutEditing = false;
  $("app").inert = false;
  $("deskSplit").before(keysNav);
  document.body.classList.remove("layout-edit");
  editor.hidden = true;
  if (history.state?.panel === "layout") history.back();
  layout();
}
function inUse(k) { return k.parentElement === keysNav; }
function exchange(a, b) {
  if (!a || !b || a === b || !a.dataset.act) return;
  if (b === $("addTarget")) {
    if (inUse(a)) return;
    // Fill a gap first. Only grow when all current positions are occupied.
    b = keysNav.querySelector(".empty-slot");
    if (!b) {
      if (keysNav.childElementCount >= MAX_KEYS) return;
      b = gap();
      keysNav.append(b, gap(), gap(), gap());
    }
  }
  if (!inUse(a) && !inUse(b)) return;
  if (inUse(a) !== inUse(b) && requiredKeys.has((inUse(a) ? a : b).dataset.act)) {
    toast("This key must stay on the keypad");
    beep(false);
    return;
  }
  if (b === $("emptyTarget")) {
    a.replaceWith(gap());
    extraKeys.insertBefore(a, b);
  } else if (!b.dataset.act && !inUse(a)) {
    b.replaceWith(a);
  } else {
    const mark = document.createElement("i");
    a.replaceWith(mark);
    b.replaceWith(a);
    mark.replaceWith(b);
  }
  // A move into a gap can empty the last row just like a removal.
  const slots = trimmedOrder(activeOrder()).length;
  while (keysNav.childElementCount > slots) keysNav.lastElementChild.remove();
  sizeKeyGrids();
  navigator.vibrate?.(15);
}
let selectedKey, defaultHint, suppressClick = false;
function selectKey(key) {
  selectedKey?.classList.remove("selected");
  selectedKey?.removeAttribute("aria-pressed");
  selectedKey = key;
  selectedKey?.classList.add("selected");
  selectedKey?.setAttribute("aria-pressed", "true");
  editor.querySelector(".layout-hint").textContent = key
    ? (inUse(key) ? "Tap a destination or tap again to cancel." : $("addTarget").hidden
      ? "Keypad full. Tap a key to replace it." : "Tap + Add or choose a spot to replace.")
    : defaultHint;
}
function tapKey(key) {
  if (!key) return;
  if (paint.value) {
    if (!inUse(key) || !key.dataset.act) return;
    draftMix[key.dataset.act] = paint.value;
    key.dataset.keyColor = paint.value;
    return;
  }
  if (key === $("addTarget")) {
    if (!selectedKey || inUse(selectedKey)) {
      toast("Choose a key from Additional Keys first");
      return;
    }
    const source = selectedKey;
    selectKey(null);
    exchange(source, key);
    return;
  }
  if (!selectedKey || key === selectedKey || (!inUse(key) && !inUse(selectedKey))) {
    selectKey(key !== selectedKey && key.dataset.act ? key : null);
    return;
  }
  const source = selectedKey;
  selectKey(null);
  exchange(source, key);
}
const LIFT_MS = 400, HOVER_MS = 500;
function dragStart(key, cx, cy) {
  suppressClick = false;
  if (paint.value || !key?.dataset.act || drag) return;
  const rect = key.getBoundingClientRect();
  drag = { key, startX: cx, startY: cy, over: null };
  drag.liftTimer = setTimeout(() => {
    selectKey(null);
    suppressClick = true;
    // Additional keys stay in their grid until release. Only active keys
    // need a separate preview because hover swaps can move the original.
    if (!inUse(key)) {
      drag.preview = key;
    } else {
      const copy = key.cloneNode(true);
      copy.removeAttribute("data-act");
      for (const node of [copy, ...copy.querySelectorAll("[id]")]) node.removeAttribute("id");
      copy.setAttribute("aria-hidden", "true");
      copy.tabIndex = -1;
      Object.assign(copy.style, {left: rect.x+"px", top: rect.y+"px", width: rect.width+"px", height: rect.height+"px"});
      key.classList.add("lifted");
      editor.append(copy);
      drag.preview = copy;
    }
    drag.preview.classList.add("dragging");
    drag.preview.style.transform = "scale(1.05)";
    beep();
    navigator.vibrate?.(30);
  }, LIFT_MS);
}
function dragMove(cx, cy) {
  if (!drag) return;
  if (!drag.preview) {
    if (Math.hypot(cx - drag.startX, cy - drag.startY) > 12) {
      suppressClick = true;
      dropDrag(false);
    }
    return;
  }
  drag.preview.style.transform = `translate(${cx-drag.startX}px,${cy-drag.startY}px) scale(1.05)`;
  const hit = document.elementFromPoint(cx, cy)?.closest(".key, #emptyTarget, #addTarget");
  const over = hit && hit !== drag.key && editor.contains(hit) ? hit : null;
  if (over === drag.over) return;
  drag.over?.classList.remove("swap-target");
  clearTimeout(drag.hoverTimer);
  drag.over = over;
  if (!over) return;
  over.classList.add("swap-target");
  // Hover swaps stay within the keypad. Cross the divider only on a deliberate drop.
  if (inUse(drag.key) && inUse(over)) {
    drag.hoverTimer = setTimeout(() => {
      over.classList.remove("swap-target");
      exchange(drag.key, over);
      drag.over = null;
    }, HOVER_MS);
  }
}
function dropDrag(swap = true) {
  if (!drag) return;
  clearTimeout(drag.liftTimer);
  clearTimeout(drag.hoverTimer);
  const {key, preview, over} = drag;
  drag = null;
  key.classList.remove("lifted");
  over?.classList.remove("swap-target");
  if (preview === key) {
    key.classList.remove("dragging");
    key.style.removeProperty("transform");
  } else preview?.remove();
  if (swap && preview && over) exchange(key, over);
}
// Touch uses touch events: Firefox on Android cancels the pointer at its own long-press point,
// but the touch carries on. A mouse or pen uses pointer events.
const inBar = (ev) => ev.target !== $("addTarget") && !!ev.target.closest?.("#layoutBar, #keyPaint, .dim-preview");

const panels = ["encryptionPanel", "audioPanel", "displayPanel", "searchPanel", "selectPanel", "menuPanel", "guidePanel", "columnsPanel", "historyColsPanel", "unitsPanel", "signalsPanel"];

// What ran here as app.js loaded, in the same order; app.js calls it at the same point.
let guideHits = [], guideIndex = -1;

// Keep the header inside the visible area while the keyboard resizes or pans it.
// Scroll only the guide text, never the browser viewport or the search input.
function centerGuideMatch() {
  const body = $("guidePanel").querySelector(".guide");
  const mark = body.querySelector("mark");
  if (!mark) return;
  const box = mark.getBoundingClientRect();
  body.scrollTop += box.top - body.getBoundingClientRect().top + (box.height - body.clientHeight) / 2;
}

function fitGuide() {
  const panel = $("guidePanel");
  if (panel.hidden) return;
  const vv = window.visualViewport;
  const fit = vv && !DESKTOP_MQ.matches && Math.abs(vv.scale - 1) < 0.01 && vv.height > 0;
  panel.style.top = fit ? vv.offsetTop + "px" : "";
  panel.style.height = fit ? vv.height + "px" : "";
  if (document.activeElement === $("guideFind")) centerGuideMatch();
}

function showGuideMatch(index) {
  const body = $("guidePanel").querySelector(".guide");
  for (const mark of body.querySelectorAll("mark")) {
    const parent = mark.parentNode;
    mark.replaceWith(mark.textContent);
    parent.normalize();
  }
  const count = guideHits.length;
  $("guidePrev").disabled = $("guideNext").disabled = count < 2;
  $("guideMatches").textContent = "";
  if (!count) {
    if ($("guideFind").value.trim()) $("guideMatches").textContent = "No matches";
    return;
  }
  guideIndex = (index + count) % count;
  $("guideMatches").textContent = (guideIndex + 1) + "/" + count;
  // Match across inline formatting without replacing guide links or their targets.
  const { block, start, end } = guideHits[guideIndex];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const parts = [];
  let pos = 0;
  for (let node; pos < end && (node = walker.nextNode());) {
    const next = pos + node.length;
    if (next > start && node.length) {
      const range = document.createRange();
      range.setStart(node, Math.max(0, start - pos));
      range.setEnd(node, Math.min(node.length, end - pos));
      parts.push(range);
    }
    pos = next;
  }
  for (const range of parts) range.surroundContents(document.createElement("mark"));
  centerGuideMatch();
}

export function resetGuideSearch() {
  $("guideFind").value = "";
  fitGuide();
  guideHits = [];
  showGuideMatch(0);
}

function previewDimKeys(on) {
  document.body.classList.toggle("dim-keys", on);
}
function saveDimKeys(on) {
  pref.set("dimKeyColors", on);
  $("dimKeyColors").checked = on;
  previewDimKeys(on);
}

export let toggleAudioFilters;
function initAudioOptions(player) {
  const delay = $("recordingDelay");
  const initial = pref.get(delay.id, Number(delay.defaultValue));
  delay.value = initial;
  if (delay.valueAsNumber !== initial) delay.value = delay.defaultValue;
  function applyDelay() {
    scanner.recordingDelay = delay.valueAsNumber;
    const label = scanner.recordingDelay + " ms";
    $("recordingDelayValue").textContent = label;
    delay.setAttribute("aria-valuetext", label);
    rangeFill(delay);
  }
  delay.oninput = applyDelay;
  delay.onchange = () => pref.set(delay.id, delay.valueAsNumber);
  applyDelay();
  const controls = ["highPass", "lowPass"].map(id => ({
    enabled: $(id), slider: $(id + "Hz"), value: $(id + "Value")
  }));
  const saved = pref.get("heldAudioFilters", []);
  let held = controls.filter(({enabled}) => Array.isArray(saved) && saved.includes(enabled.id));
  const active = () => controls.filter(({enabled}) => enabled.checked);
  function saveSelection() {
    for (const {enabled} of controls) pref.set(enabled.id, enabled.checked);
    pref.set("heldAudioFilters", held.map(({enabled}) => enabled.id));
    apply();
  }
  toggleAudioFilters = () => {
    if (held.length) {
      for (const {enabled} of held) enabled.checked = true;
      held = [];
      toast("Audio filters restored");
    } else {
      held = active();
      if (!held.length) {
        toast("No audio filters enabled");
        return false;
      }
      for (const {enabled} of held) enabled.checked = false;
      toast("Audio filters off");
    }
    saveSelection();
    return true;
  };
  function apply() {
    for (const {enabled, slider, value} of controls) {
      slider.disabled = !enabled.checked;
      value.textContent = slider.valueAsNumber.toLocaleString("en-US") + " Hz";
      slider.setAttribute("aria-valuetext", value.textContent);
    }
    player.setCallFilters(...controls.map(({enabled, slider}) => enabled.checked ? slider.valueAsNumber : 0));
  }
  for (const {enabled, slider} of controls) {
    enabled.checked = pref.get(enabled.id, false) === true;
    const hz = pref.get(slider.id, null);
    // Validate restored values against the range and step defined by the slider.
    slider.value = hz;
    if (slider.valueAsNumber !== hz) slider.value = slider.defaultValue;
    rangeFill(slider);
    enabled.onchange = () => {
      held = [];
      saveSelection();
    };
    slider.oninput = apply;
    slider.onchange = () => pref.set(slider.id, slider.valueAsNumber);
  }
  if (active().length) held = [];
  $("resetAudioFilters").onclick = () => {
    beep();
    delay.value = delay.defaultValue;
    applyDelay();
    pref.set(delay.id, scanner.recordingDelay);
    for (const {enabled, slider} of controls) {
      enabled.checked = false;
      slider.value = slider.defaultValue;
      rangeFill(slider);
      pref.set(slider.id, slider.valueAsNumber);
    }
    held = [];
    saveSelection();
  };
  apply();
}

function encryptionOptions(saved) {
  const options = { ...encryptionDefaults };
  for (const key of Object.keys(options)) {
    const value = saved?.[key];
    if (key === "limit" ? [0, 10, 25, 50].includes(value) : typeof value === "boolean") options[key] = value;
  }
  return options;
}

function initEncryption() {
  const controls = [...$("encryptionPanel").querySelectorAll("[data-encryption]")];
  scanner.encryption = encryptionOptions(pref.get("encryption", {}));
  function sync() {
    for (const input of controls) {
      const value = scanner.encryption[input.dataset.encryption];
      if (input.type === "checkbox") input.checked = value;
      else input.value = String(value);
    }
  }
  function apply(next) {
    scanner.setEncryption(next);
    pref.set("encryption", next);
    sync();
  }
  for (const input of controls) input.onchange = () => apply({
    ...scanner.encryption, [input.dataset.encryption]: input.type === "checkbox" ? input.checked : Number(input.value)
  });
  $("resetEncryption").onclick = () => apply({ ...encryptionDefaults });
  sync();
}

function initMenu(player) {
  initEncryption();
  initAudioOptions(player);
  $("volSlider").addEventListener("input", (e) => setVol(Number(e.target.value)));
  const dim = $("dimKeyColors");
  dim.checked = pref.get("dimKeyColors", false) === true;
  previewDimKeys(dim.checked);
  dim.onchange = () => saveDimKeys(dim.checked);
  $("layoutDimKeys").onchange = e => previewDimKeys(e.target.checked);
  const styleButton = $("keyStyleOpt");
  styleButton.onclick = () => {
    const choices = KEY_STYLES.map(v => `<button type="button" class="choice" value="${v}" aria-pressed="${v === styleButton.value}">
      <span class="style-name" data-key-color="${v}">${keyStyleLabel(v)}</span></button>`).join("");
    openSheet("Key colors", `<div class="choices key-styles">${choices}</div>
      <div class="row-btns"><button type="button" class="small-key" data-cancel>CANCEL</button></div>`, ev => {
      const button = ev.target.closest("button");
      if (!button) return;
      const v = button.value;
      if (KEY_STYLES.includes(v) && v !== styleButton.value) {
        if (v === "mixed") {
          pref.set("keyMix", currentMix());
          toast("Choose colors in EDIT KEYS → Arrange keys");
        }
        pref.set("keyStyle", v);
        applyKeyStyle(v);
      }
      closeSheet(false, () => styleButton.focus({preventScroll:true}));
    });
    $("sheetBody").querySelector('[aria-pressed="true"]').focus();
  };
  $("beepsOpt").addEventListener("change", (e) => setBeeps(!e.target.checked));
  for (const kind of ["display", "audio", "encryption"]) {
    $(kind + "OptionsBtn").onclick = () => {
      beep();
      drawMenu();
      const panel = $(kind + "Panel");
      history.replaceState({ panel: "menuPanel", options: true }, "");
      history.pushState({ panel: panel.id }, "");
      $("menuPanel").hidden = true;
      panel.hidden = false;
      panel.querySelector(".panel-body").scrollTop = 0;
    };
  }
  $("startLive").checked = pref.get("startLive", false) === true;
  $("startLive").onchange = ev => pref.set("startLive", ev.target.checked);
  for (const box of displayItems) {
    const target = box.dataset.target && $(box.dataset.target);
    box.checked = pref.get(box.id, true) !== false;
    if (target) target.hidden = !box.checked;
    box.onchange = () => {
      pref.set(box.id, box.checked);
      if (target) target.hidden = !box.checked;
      scheduleDraw();
    };
  }
  const startup = $("startupHistoryMin");
  startup.value = String(pref.get("startupHistoryMin", 0));
  if (!startup.value) startup.value = "0";
  startup.onchange = () => pref.set("startupHistoryMin", Number(startup.value));
  const transcripts = $("showTranscripts");
  transcripts.checked = pref.get("showTranscripts", false) === true;
  const wait = $("waitTranscripts"), timeout = $("transcriptTimeout");
  wait.checked = pref.get("waitTranscripts", false) === true;
  timeout.value = String(pref.get("transcriptTimeout", 30));
  if (!timeout.value) timeout.value = "30";
  const minimum = $("transcriptMin");
  minimum.add(new Option("Off", "0"));
  for (let tenths = 1; tenths <= 600; tenths += tenths < 10 ? 1 : 10) {
    const seconds = tenths / 10;
    minimum.add(new Option(seconds === 1 ? "1 second" : seconds + " seconds", String(seconds)));
  }
  minimum.value = String(pref.get("transcriptMin", 1));
  if (!minimum.value) minimum.value = "1";
  function applyWait() {
    wait.disabled = !transcripts.checked;
    timeout.disabled = wait.disabled || !wait.checked;
    $("transcriptMinRow").hidden = $("transcriptMinNote").hidden = timeout.disabled;
    scanner.transcriptMinMs = Math.round(Number(minimum.value) * 1000);
    scanner.transcriptWaitMs = timeout.disabled ? 0 : Number(timeout.value) * 1000;
    scanner.refreshTranscriptWait();
  }
  applyWait();
  wait.onchange = () => {
    pref.set("waitTranscripts", wait.checked);
    applyWait();
  };
  minimum.onchange = () => {
    pref.set("transcriptMin", Number(minimum.value));
    applyWait();
  };
  timeout.onchange = () => {
    pref.set("transcriptTimeout", Number(timeout.value));
    applyWait();
  };
  transcripts.onchange = () => {
    applyWait();
    pref.set("showTranscripts", transcripts.checked);
    scheduleDraw();
  };
  $("skipDuplicatesOpt").onchange = e => {
    scanner.setSkipDuplicates(e.target.checked);
    pref.set("skipDuplicates", scanner.skipDuplicates);
  };
  $("skipSilentOpt").addEventListener("change", e => {
    scanner.skipSilent = e.target.checked;
    pref.set("skipSilent", scanner.skipSilent);
  });
  $("awakeOpt").addEventListener("change", (e) => (setAwake(e.target.checked), pref.set("awake", awake), updateWakeLock()));
  $("backlightOffOpt").checked = backlightOff;
  $("backlightTimeoutOpt").disabled = backlightOff;
  $("backlightOffOpt").addEventListener("change", (e) => setBacklightOff(e.target.checked));
  for (const [id, cls] of [["disableQueueBlink", "steady-counts"], ["removeKeyLeds", "no-key-leds"]]) {
    const box = $(id);
    box.checked = pref.get(id, false) === true;
    document.body.classList.toggle(cls, box.checked);
    box.onchange = () => {
      document.body.classList.toggle(cls, box.checked);
      pref.set(id, box.checked);
    };
  }
  $("hideKeys").onchange = $("displayPosition").onchange = e => {
    if (e.target === $("hideKeys")) $("displayPosition").value = "left";
    layout();
    refreshKeyShortcuts();
    e.target.scrollIntoView({block:"nearest"});
  };
  $("reverseHistory").checked = pref.get("reverseHistory", false) === true;
  $("reverseHistory").onchange = e => {
    pref.set("reverseHistory", e.target.checked);
    scheduleDraw();
  };
  $("nightOpt").addEventListener("change", (e) => setNight(e.target.checked));
  $("fullscreenOpt").addEventListener("change", async (e) => {
    setFullscreenOn(e.target.checked);
    pref.set("fullscreen", fullscreenOn);
    if (fullscreenOn) {
      dropAuto(); // AUTO isn't offered while Fullscreen is on
      scheduleDraw();
      // This tap counts: go fullscreen and lock now.
      if (!(await applyOrientation())) toast("This browser won't go fullscreen here");
    } else {
      setNeedsTapForLock(false);
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
      } catch {
        /* already out */
      }
      // Keep ROTATE's lock where the browser allows it without fullscreen (an installed app).
      (orient === "auto" ? followPhone() : lockNow(orient)).catch(() => {});
      layout();
    }
  });
  $("fullscreenBtn").onclick = async () => {
    beep();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    } catch {
      toast("This browser won't go fullscreen here");
    }
    drawMenu();
  };
}
// Bookmarks merge by recorder-relative path. Keep them outside BACKUP_KEYS
// so a settings-only backup can never clear the device's existing bookmarks.
const MAX_BACKUP_BYTES = 20_000_000;
function backupBookmarks(rows) {
  const unique = new Map();
  if (!Array.isArray(rows)) return unique;
  for (const row of rows) {
    const { path, record } = row ?? {};
    // Custom formats can put a file at the root. callUrl encodes each segment, including #.
    if (typeof path !== "string" || /[\\?:\x00-\x1f]/.test(path)
        || path.split("/").some(part => !part || part === "." || part === "..")) continue;
    try { encodeURIComponent(path); } catch { continue; }
    if (!typeOk(record, "object") || typeof record.short_name !== "string" || !record.short_name
        || !["string", "number"].includes(typeof record.talkgroup)
        || !(Number(record.start_time_ms) > 0 || Number(record.start_time) > 0)
        || (record.srcList != null && !Array.isArray(record.srcList))) continue;
    unique.set(path, { path, record, ...(row.audio === false ? { audio:false } : {}) });
  }
  return unique;
}
function restoreBackup(take, incoming) {
  const merged = new Map(bookmarks);
  for (const [path, entry] of incoming) if (!merged.has(path)) merged.set(path, entry);
  const added = merged.size > bookmarks.size;
  const keys = Object.keys(take).length ? Object.keys(BACKUP_KEYS) : [];
  const affected = added ? [...keys, "bookmarksChecked"] : keys;
  // Retain the previous settings if the combined collection exceeds browser storage.
  const previous = affected.map(k => ["ts." + k, localStorage.getItem("ts." + k)]);
  try {
    for (const k of keys) localStorage.removeItem("ts." + k);
    for (const [k, v] of Object.entries(take)) localStorage.setItem("ts." + k, JSON.stringify(v));
    if (added) {
      localStorage.removeItem("ts.bookmarksChecked");
      localStorage.setItem("ts.bookmarks", JSON.stringify([...merged.values()]));
    }
  } catch (err) {
    for (const k of keys) localStorage.removeItem("ts." + k);
    for (const [key, value] of previous) if (value !== null) localStorage.setItem(key, value);
    throw err;
  }
}
function showBackupSetup() {
  openSheet("No server backup found", `
    <ol class="backup-steps">
      <li>On the device with the settings you want, open Settings → BACKUP/RESTORE and choose one option.
        <p><b>BACKUP SETTINGS</b> — Rename the downloaded file to <b>scannerpro-backup.json</b>.</p>
        <p><b>SHARE SETTINGS</b> — Save the shared file as <b>scannerpro-backup.txt</b>.</p>
      </li>
      <li>Copy the file beside <b>index.html</b> in the ScannerPro interface folder on the TRP server, or ask the server owner to do this.</li>
      <li>Return to BACKUP/RESTORE and tap <b>LOAD FROM SERVER</b>. If both files exist, ScannerPro uses the JSON file.</li>
    </ol>
    <p class="sub">Anyone with access to the file can read your settings, bookmarks and Blotter URL. Keep a separate copy in case an update replaces the folder.</p>
    <div class="row-btns"><button type="button" class="small-key" data-ok>CLOSE</button></div>`, ev => {
    if (ev.target.closest("[data-ok]")) openBackupMenu();
  });
}

async function exportSettings(share) {
  beep();
  const settings = { skipDuplicates: scanner.skipDuplicates, preferredTgs: [...scanner.preferredTgs], skipSilent: scanner.skipSilent, bookmarks: [...bookmarks.values()] };
  for (const k of Object.keys(BACKUP_KEYS)) {
    try {
      const raw = localStorage.getItem(`ts.${k}`);
      if (raw !== null) settings[k] = JSON.parse(raw);
    } catch {
      /* unreadable: left out */
    }
  }
  // Include defaults even when the stored preferences came from a partial backup.
  settings.encryption = encryptionOptions(settings.encryption ?? scanner.encryption);
  const d = new Date();
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`; // local time, no colons
  const file = { app: "TRP ScannerPro", kind: "settings", version: VERSION, saved: d.toISOString(), settings };
  // Share the same backup data as plain text on every browser, including manual fallback.
  const name = `ScannerPro-backup-${stamp}.${share ? "txt" : "json"}`;
  const attachment = new File([JSON.stringify(file)], name, {
    type: share ? "text/plain" : "application/json",
  });
  if (attachment.size > MAX_BACKUP_BYTES) return toast("Backup exceeds 20 MB. Reduce bookmarks and try again.");
  if (share) {
    const payload = { files: [attachment] };
    try {
      if (navigator.share && navigator.canShare?.(payload)) {
        if (!confirm("Share settings and bookmarks? The file includes call details and any Blotter URL. Only share with someone you trust.")) return;
        await navigator.share(payload);
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
    }
    if (!confirm("File sharing is unavailable. Download a .txt backup to share manually?")) return;
  }
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(attachment);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast("Settings and bookmarks backed up");
}
async function loadServerBackup(load) {
  beep();
  load.disabled = true;
  load.textContent = "LOADING…";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let filename = "scannerpro-backup.json";
  const finishRequest = beginRequest();
  try {
    const options = { cache: "no-store", redirect: "error", signal: controller.signal };
    let response = await fetch("./" + filename, options);
    if (response.status === 404) {
      filename = "scannerpro-backup.txt";
      response = await fetch("./" + filename, options);
    }
    if (!load.isConnected) return;
    if (response.status === 404) return showBackupSetup();
    if (!response.ok || !response.body) return toast(`Cannot load ${filename} from the server`);
    // Bound the decoded download even when the server omits Content-Length.
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BACKUP_BYTES) {
        controller.abort();
        return toast("Backup exceeds the 20 MB limit");
      }
      chunks.push(value);
    }
    finishRequest();
    if (load.isConnected) await reviewBackup(new Blob(chunks), filename);
  } catch {
    if (load.isConnected) toast(`Could not download ${filename}. Check the server connection.`);
  } finally {
    finishRequest();
    clearTimeout(timeout);
    load.disabled = false;
    load.textContent = "LOAD FROM SERVER";
  }
}
async function reviewBackup(f, filename = "") {
  let data = null;
  try {
    if (f.size > MAX_BACKUP_BYTES) return toast("Backup exceeds the 20 MB limit");
    data = JSON.parse(await f.text());
  } catch {
    data = null;
  }
  if (!data || data.app !== "TRP ScannerPro" || data.kind !== "settings" || !typeOk(data.settings, "object")) {
    beep(false);
    toast("That isn't a TRP ScannerPro settings file");
    return;
  }
  const take = {};
  for (const [k, v] of Object.entries(data.settings)) {
    if (!Object.hasOwn(BACKUP_KEYS, k) || !typeOk(v, BACKUP_KEYS[k])) continue;
    if (k === "blotterUrl") {
      const u = blotterUrlOf(v);
      if (v && !u) continue; // the same check as the Settings box
      take[k] = u;
    } else take[k] = k === "encryption" ? encryptionOptions(v) : v;
  }
  const incoming = backupBookmarks(data.settings.bookmarks);
  const n = Object.keys(take).length;
  if (!n && !incoming.size) {
    beep(false);
    toast("Nothing in that file this app can use");
    return;
  }
  const what = [
    `${n} settings`,
    Array.isArray(data.settings.bookmarks) ? `${incoming.size} bookmark${incoming.size === 1 ? "" : "s"}` : "",
    take.savedSearches?.length ? `${take.savedSearches.length} saved searches` : "",
    take.scanLists?.length ? `${take.scanLists.length} scan lists` : "",
    take.unitNames ? `${Object.keys(take.unitNames).length} unit names` : "",
    take.tgNames ? `${Object.keys(take.tgNames).length} talkgroup names` : "",
    take.tgFlags ? `${Object.keys(take.tgFlags).length} talkgroup flags` : "",
    take.signalBacklights ? `${Object.keys(take.signalBacklights).length} signal backlights` : "",
    take.tgBacklights ? `${Object.keys(take.tgBacklights).length} talkgroup backlights` : "",
    take.disabled || take.only ? "Select TG choices" : "",
  ].filter(Boolean).join(", ");
  const note = incoming.size ? "Merge bookmarks with this device, skipping duplicates. Use the same recorder. No audio is included.\n\n" : "";
  const source = filename ? "Server " + filename + (/^\d+\.\d+\.\d+$/.test(data.version) ? " · v" + data.version : "") + "\n" : "";
  if (!confirm(`${source}Restore from ${data.saved ? new Date(data.saved).toLocaleString() : "this file"}?\n\n${what}.\n\n${note}${n ? "Replace my settings?" : "Restore bookmarks?"} The app will restart.`)) return;
  try {
    restoreBackup(take, incoming);
  } catch {
    beep(false);
    toast("Restore failed. Check available browser storage.");
    return;
  }
  location.reload();
}

function openBackupMenu() {
  openSheet("BACKUP/RESTORE", `
    <div class="backup-actions">
      <button id="backupBtn" type="button" class="small-key">BACKUP SETTINGS</button>
      <button id="shareSettingsBtn" type="button" class="small-key">SHARE SETTINGS</button>
      <button id="restoreBtn" type="button" class="small-key">RESTORE SETTINGS</button>
      <button id="loadServerBtn" type="button" class="small-key">LOAD FROM SERVER</button>
    </div>
    <div class="row-btns"><button type="button" class="small-key" data-cancel>CLOSE</button></div>`, ev => {
    if (ev.target.closest("[data-cancel]")) closeSheet();
  });
  $("backupBtn").onclick = () => exportSettings(false);
  $("shareSettingsBtn").onclick = () => exportSettings(true);
  $("restoreBtn").onclick = () => {
    beep();
    $("restoreFile").value = "";
    $("restoreFile").click();
  };
  $("loadServerBtn").onclick = ev => loadServerBackup(ev.currentTarget);
}

function initBackup() {
  $("backupRestoreBtn").onclick = () => {
    beep();
    openBackupMenu();
  };
  $("restoreFile").addEventListener("change", async () => {
    const f = $("restoreFile").files?.[0];
    $("restoreFile").value = ""; // the same file can be picked again
    if (!f) return;
    await reviewBackup(f);
  });
  $("clearBookmarksBtn").onclick = () => {
    beep();
    openSheet("Clear all bookmarks?", `
      <p class="sub">This will permanently remove all bookmarks stored on this device. You cannot undo this. Recordings on the recorder and your other settings will stay intact.</p>
      <div class="row-btns">
        <button type="button" class="small-key" data-cancel>CANCEL</button>
        <button type="button" class="small-key danger" data-clear-bookmarks>CLEAR BOOKMARKS</button>
      </div>`, ev => {
      if (ev.target.closest("[data-clear-bookmarks]")) {
        if (!clearBookmarks()) return;
        toast("Bookmarks cleared");
      } else if (!ev.target.closest("[data-cancel]")) return;
      beep();
      closeSheet();
    });
  };
  $("resetAppBtn").onclick = () => {
    beep();
    openSheet(
      "Reset the app?",
      `<p class="sub">Everything you've set in this app on this ${IS_PHONE ? "phone" : "device"} goes back to the way it was when first installed: all settings, Select TG choices and avoids, scan lists, alert tones, unit names, the BLOTTER URL, the key layout, the columns, bookmarks and listening stats. Use BACKUP SETTINGS first to keep your settings and bookmarks. Listening stats cannot be restored. The recordings on the recorder aren't touched. The app restarts.</p><div class="row-btns"><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key danger" data-reset>RESET</button></div>`,
      (ev) => {
        if (ev.target.closest("[data-cancel]")) {
          beep();
          closeSheet();
        } else if (ev.target.closest("[data-reset]")) {
          beep();
          resetApp();
        }
      }
    );
  };
}
function initButtonLayout() {
  // The keys' order is the grid's order. A custom order is saved in this browser only (localStorage),
  // as a list of the keys' data-act names; each key keeps its own tap, hold and light wherever it sits.
  keysNav = document.querySelector(".keys");
  // Capture the original 3 × 4 keypad before applying any saved preference.
  defaultLayouts = new Map([
    [DEFAULT, activeOrder()],
    ["Default 16 key", [
      "live", "holdSys", "holdTg", "select",
      "pause", "avoid", "replay", "skip",
      "codes", "keyColors", "speedUp", "volUp",
      "orient", "search", "speedDown", "volDown"
    ]],
    ["Default 20 key", [
      "live", "holdSys", "holdTg", "select",
      "pause", "keyColors", "dayNight", "avoid",
      "codes", "keyBeep", "replay", "skip",
      "settings", "signals", "speedUp", "volUp",
      "orient", "search", "speedDown", "volDown"
    ]]
  ]);
  editor = $("layoutEditor");
  paint = $("keyPaint");
  // Native phone pickers can discard the text color of individual options.
  paint.onclick = () => {
    const options = ["", ...KEY_STYLES.filter(color => color !== "mixed")].map(color =>
      `<button type="button" class="choice" value="${color}" aria-pressed="${color === paint.value}">
        <span${color ? ` class="style-name" data-key-color="${color}"` : ""}>${paintLabel(color)}</span></button>`);
    openSheet("Edit Keys", `<div class="choices key-styles paint-options">${options.join("")}</div>
      <div class="row-btns"><button type="button" class="small-key" data-cancel>CANCEL</button></div>`, ev => {
      const choice = ev.target.closest(".paint-options button");
      if (choice) {
        paint.value = choice.value;
        choosePaint();
      } else if (!ev.target.closest("[data-cancel]")) return;
      closeSheet(false, () => paint.focus({preventScroll:true}));
    });
    $("sheetBody").querySelector('[aria-pressed="true"]').focus();
  };
  extraKeys = $("extraKeys");
  defaultHint = editor.querySelector(".layout-hint").textContent;
  buttons = new Map([...keyEls(), ...extraKeys.querySelectorAll(".key")].map(k => [k.dataset.act, k]));
  for (const act of requiredKeys) {
    const button = buttons.get(act);
    button.classList.add("required-key");
    button.setAttribute("aria-description", "Required key. Can be moved within the keypad.");
  }
  loadLayouts();
  $("quickLayout").onchange = e => {
    const name = e.target.value;
    e.target.value = activeName;
    saveLayout(name);
  };
  $("layoutChoice").onchange = e => chooseLayout(e.target.value);
  $("layoutSaveAs").onclick = saveAs;
  $("layoutOrder").onclick = () => {
    const names = [...draftLayouts.keys()].filter(name => !defaultLayouts.has(name));
    orderSheet("Custom layouts", names, name => name, next => {
      draftLayouts = new Map([...defaultLayouts, ...next.map(name => [name, draftLayouts.get(name)])]);
      fillLayouts($("layoutChoice"), editingName);
    }, "Tap SAVE in Edit Keys to keep the order.");
  };
  $("layoutRename").onclick = () => nameLayout(true);
  $("layoutDelete").onclick = deleteLayout;
  $("layoutBtn").onclick = () => { beep(); startLayout(); };
  $("layoutSave").onclick = () => (beep(true), saveLayout());
  $("layoutCancel").onclick = () => (beep(), endLayout(false));
  $("layoutDefault").onclick = () => {
    beep();
    chooseLayout(DEFAULT, true);
  };
  for (const type of ["click", "contextmenu"]) {
    editor.addEventListener(type, (ev) => {
      if (!layoutEditing || inBar(ev)) return;
      if (type === "click" && (!suppressClick || ev.detail === 0)) tapKey(ev.target.closest(".key, #emptyTarget, #addTarget"));
      ev.stopPropagation(); // while editing, the keys do nothing else
      ev.preventDefault();
    }, { capture: true });
  }
  editor.addEventListener("touchstart", (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    const t = ev.changedTouches[0];
    dragStart(ev.target.closest(".key"), t.clientX, t.clientY);
  }, { capture: true, passive: true });
  editor.addEventListener("touchmove", (ev) => {
    if (!layoutEditing || !drag) return;
    ev.stopPropagation();
    if (ev.cancelable) ev.preventDefault(); // no scrolling while a key is held
    const t = ev.touches[0];
    dragMove(t.clientX, t.clientY);
  }, { capture: true, passive: false });
  for (const type of ["touchend", "touchcancel"]) {
    editor.addEventListener(type, (ev) => {
      if (!layoutEditing || inBar(ev)) return;
      ev.stopPropagation();
      dropDrag(type === "touchend");
    }, { capture: true });
  }
  editor.addEventListener("pointerdown", (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    if (ev.pointerType === "touch") return;
    const key = ev.target.closest(".key");
    key?.setPointerCapture?.(ev.pointerId);
    dragStart(key, ev.clientX, ev.clientY);
  }, { capture: true });
  editor.addEventListener("pointermove", (ev) => {
    if (!layoutEditing || ev.pointerType === "touch") return;
    dragMove(ev.clientX, ev.clientY);
  }, { capture: true });
  for (const type of ["pointerup", "pointercancel"]) {
    editor.addEventListener(type, (ev) => {
      if (!layoutEditing || inBar(ev)) return;
      ev.stopPropagation();
      if (ev.pointerType !== "touch") dropDrag(type === "pointerup");
    }, { capture: true });
  }
  addEventListener("popstate", () => {
    if (egg) {
      closeEgg(true); // back closes the boot screen / stats, and nothing else
      return;
    }
    // Keyboard-expanded pickers handle Back in bindPicker. An ordinary
    // dropdown shares Search's history entry, so restore it after Back.
    if (!$("searchPanel").hidden && !DESKTOP_MQ.matches) {
      const picker = $("searchForm").querySelector("details.multi[open]");
      if (picker) {
        picker.open = false;
        history.pushState({ panel: "searchPanel" }, "");
        return;
      }
    }
    if (!history.state?.panel && cancelGroupEdit()) {
      history.pushState({ panel: "selectPanel" }, "");
      return;
    }
    if (layoutEditing) endLayout(false); // back cancels Edit Keys
    for (const id of panels) $(id).hidden = true;
    // A double tap can expand the LCD above a docked Search or desktop panel.
    if (document.body.classList.contains("lcd-only") && history.state?.panel) {
      $(history.state.panel).hidden = false;
      return;
    }
    // Back from the User's Guide returns to the Menu it was opened from.
    if (history.state?.panel === "menuPanel" && (history.state.options || history.state.guide || history.state.histCols || history.state.units || history.state.signals)) {
      history.replaceState({ panel: "menuPanel" }, "");
      $("menuPanel").hidden = false;
      drawMenu();
    } else if (history.state?.panel === "searchPanel" && history.state.columns) {
      // Back from COLUMNS returns to Search, with its lines redrawn in the new columns.
      history.replaceState({ panel: "searchPanel" }, "");
      $("searchPanel").hidden = false;
      dockSearch();
      if (search) drawResults();
    } else if (history.state?.panel) history.replaceState(null, "");
    dockSearch();
    scheduleDraw(); // LIVE FEED's light depends on whether Search is open
  });
  // Menu > USER'S GUIDE: a page of its own, on top of the Menu; ✕ or back returns to the Menu.
  $("guideBtn").onclick = () => {
    beep();
    history.replaceState({ panel: "menuPanel", guide: true }, "");
    history.pushState({ panel: "guidePanel" }, "");
    $("menuPanel").hidden = true;
    $("guidePanel").hidden = false;
    resetGuideSearch();
    $("guidePanel").querySelector(".panel-body").scrollTop = 0;
  };
  const find = $("guideFind");
  window.visualViewport?.addEventListener("resize", fitGuide);
  window.visualViewport?.addEventListener("scroll", fitGuide);
  find.addEventListener("focus", fitGuide);
  find.oninput = () => {
    const term = find.value.trim().toLowerCase();
    guideHits = [];
    if (term) {
      const body = $("guidePanel").querySelector(".guide");
      for (const block of body.querySelectorAll("h3, p, li, dt, dd, th, td, pre")) {
        const text = block.textContent.toLowerCase();
        for (let start = text.indexOf(term); start >= 0; start = text.indexOf(term, start + term.length)) {
          guideHits.push({ block, start, end: start + term.length });
        }
      }
    }
    showGuideMatch(0);
  };
  $("guidePrev").onclick = () => showGuideMatch(guideIndex - 1);
  $("guideNext").onclick = () => showGuideMatch(guideIndex + 1);
  find.onkeydown = ev => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    showGuideMatch(guideIndex + (ev.shiftKey ? -1 : 1));
  };
  // The guide's contents links scroll within the page, without changing the address or history.
  $("guidePanel").addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#g-"]');
    if (!a) return;
    ev.preventDefault();
    const target = $(a.hash.slice(1));
    const body = a.closest(".guide");
    if (target) body.scrollBy({ top: target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8, behavior: "smooth" });
  });

  $("ver").textContent = `v${VERSION}`;
  fitHeight();
  layout();
  draw();
}

export {
  drawMenu, initBackup, initButtonLayout, initMenu, layoutEditing, panels, startLayout
};
