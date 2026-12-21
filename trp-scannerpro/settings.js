// TRP ScannerPro: Settings (the menu), BACKUP SETTINGS / RESTORE SETTINGS and BUTTON LAYOUT.
// Moved out of app.js with the code unchanged.
import { escapeHtml as esc } from "/api/client.js";
import { drawResults, search } from "./search.js?v=1.3.4-13";
import {
  appFull, applyOrientation, CAN_FULL, dockSearch, dropAuto, fitHeight, followPhone, fullscreenOn,
  IS_PHONE, layout, lockNow, orient, setFullscreenOn, setNeedsTapForLock
} from "./layout.js?v=1.3.4-13";
import { closeSheet, openSheet } from "./lists.js?v=1.3.4-13";
import {
  $, alertsOn, applyKeyStyle, awake, backlightOff, backlightTimeout, beep, beeps, blotterUrl,
  blotterUrlOf, closeEgg, DEFAULT_KEY_STYLE, draw, drawBlotterField, egg, KEY_STYLES, keyStyleOf,
  pref, rangeFill, rec, scanner, scheduleDraw, setAwake, setBacklightOff, setBeeps, setNight,
  setUnitDirDirty, setVol, setVolKeysOff, speed, toast, updateWakeLock, VERSION, vol, volKeysOff
} from "./app.js?v=1.3.4-13";

// Set when app.js calls the init function below.
let keysNav, DEFAULT_ORDER;

// ---------- menu ----------
function drawMenu() {
  $("volSlider").value = vol;
  rangeFill($("volSlider"));
  $("speedSlider").value = speed;
  rangeFill($("speedSlider"));
  $("beepsOpt").checked = !beeps; // "Key Beeps off": ticked means no beeps
  $("alertsOpt").checked = !alertsOn; // the box is "Alert Tones off"
  $("volKeysOffOpt").checked = volKeysOff;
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
  $("about").innerHTML = `TRP ScannerPro v${VERSION}<br>Recorder ${esc(rec.version ?? "—")} · ${rec.connected ? "connected" : "not connected"} · ${esc(rec.access ?? "")} access<br>Call store: ${rec.capabilities.includes("calls") ? "open" : "not open (search covers recent calls only)"}<br>Avoided this session: ${scanner.avoided.size}<br><br>Made for <a href="https://github.com/TrunkRecorder/trunk-recorder-pro" target="_blank" rel="noopener">Trunk Recorder Pro</a>. MIT license.<br><a href="https://github.com/MoonFire711/TRP-ScannerPro" target="_blank" rel="noopener">Source and updates on GitHub</a>`;
}
// ---- Settings backup (BACKUP SETTINGS / RESTORE SETTINGS) ----
// One .json file with every setting kept in this browser (the ts.* entries), except the usage
// stats. Restore takes only the settings it knows, each checked, and asks before replacing.
const BACKUP_KEYS = {
  awake: "boolean", backlightOff: "boolean", beeps: "boolean", alertsOn: "boolean", fullscreen: "boolean", keysLocked: "boolean", night: "boolean", volKeysOff: "boolean",
  disableCustomBacklights: "boolean", swapCodesBlotter: "boolean", signalFlash: "boolean", signalDiagnostics: "boolean", signalBacklights: "object",
  maxAge: "number", savedSearches: "array",
  vol: "number", speed: "number", backlightTimeout: "string", keyStyle: "string", orient2: "string", scrollSpeed: "string", blotterUrl: "string", scanListName: "string?",
  keyOrder: "array", tgCollapsed: "array", disabled: "array", only: "array?", scanLists: "array", "cols.still": "array", "cols.strip": "array", "cols.history": "array", "cols.desk.still": "array", "cols.desk.history": "array", deskScan: "number?",
  heard: "object", retroLcd: "string", alertTgs: "object", unitNames: "object", tgNames: "object", tgFlags: "object", tgBacklights: "object", autoplay: "boolean",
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
// settings, Select TG choices, avoids, scan lists, alert tones, unit names, the BLOTTER URL, button
// layout, columns, usage stats), after a box that says so and offers RESET or CANCEL. Then the app
// starts again as on a first install, on the main screen. The recorder's recordings aren't touched.
function resetApp() {
  setUnitDirDirty(false); // the saved radio names aren't written back as the page closes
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
// ---------- Button Layout ----------
const keyEls = () => [...keysNav.querySelectorAll(":scope > .key")];
function applyKeyOrder(order) {
  const byAct = new Map(keyEls().map((k) => [k.dataset.act, k]));
  for (const a of order) keysNav.append(byAct.get(a));
}
function savedKeyOrder() {
  const o = pref.get("keyOrder", null);
  const ok = Array.isArray(o) && o.length === DEFAULT_ORDER.length && DEFAULT_ORDER.every((a) => o.includes(a));
  return ok ? o : DEFAULT_ORDER;
}

let layoutEditing = false;
let layoutBefore = null; // the order when editing started, put back by CANCEL or back
// Slide every key from where it was to where the DOM now puts it (FLIP).
function slideKeys(change, ms = 260, skip = null) {
  const before = new Map(keyEls().map((k) => [k, k.getBoundingClientRect()]));
  change();
  for (const k of keyEls()) {
    if (k === skip) continue;
    const a = before.get(k), b = k.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (dx || dy) k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ms, easing: "ease-out" });
  }
}
function startLayout() {
  beep();
  $("menuPanel").hidden = true;
  history.replaceState({ panel: "layout" }, ""); // back (or CANCEL / SAVE) leaves the editor
  layoutBefore = keyEls().map((k) => k.dataset.act);
  layoutEditing = true;
  document.body.classList.add("layout-edit");
}
function endLayout(save) {
  if (!layoutEditing) return;
  dropDrag(false);
  layoutEditing = false;
  document.body.classList.remove("layout-edit");
  const order = keyEls().map((k) => k.dataset.act);
  if (save) {
    if (order.join() === DEFAULT_ORDER.join()) {
      try { localStorage.removeItem("ts.keyOrder"); } catch { /* private mode */ }
    } else pref.set("keyOrder", order);
    toast("Button layout saved");
  } else applyKeyOrder(layoutBefore);
  // SAVE or CANCEL: take the editor's history entry away too, the same as ✕ does for the panels.
  // (Before 1.0.0 it was left behind, so the next back did nothing and a second back was needed to
  // leave the app.) When back ended the editor, the entry is already gone.
  if (history.state?.panel === "layout") history.back();
  scheduleDraw();
}

// Dragging: hold a key (0.4 s) to pick it up; it follows the finger. Resting over another key
// for half a second slides that key into the picked-up key's place; letting go over a key swaps them at
// once; letting go anywhere else puts the key back in its place.
const LIFT_MS = 400, HOVER_MS = 500;
let drag = null; // { key, id, x0, y0, liftTimer, lifted, over, hoverTimer }
function slotOf(k) { return { x: k.offsetLeft, y: k.offsetTop }; }
function keyUnder(x, y) {
  return keyEls().find((k) => {
    if (k === drag?.key) return false;
    const r = k.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}
function swapWith(other) {
  const k = drag.key;
  slideKeys(() => {
    const mark = document.createElement("i");
    k.replaceWith(mark);
    other.replaceWith(k);
    mark.replaceWith(other);
  }, 260, k);
  navigator.vibrate?.(15);
}
function followPointer(x, y) {
  const s = slotOf(drag.key);
  drag.key.style.transform = `translate(${x - drag.grabX - s.x}px, ${y - drag.grabY - s.y}px) scale(1.06)`;
}
function dropDrag(swap = true) {
  if (!drag) return;
  clearTimeout(drag.liftTimer);
  clearTimeout(drag.hoverTimer);
  const { key, lifted, over } = drag;
  if (lifted) {
    if (swap && over) swapWith(over);
    const from = key.style.transform;
    key.style.transform = "";
    key.classList.remove("dragging");
    if (from) key.animate([{ transform: from }, { transform: "none" }], { duration: 200, easing: "ease-out" });
  }
  drag = null;
}
const navPoint = (cx, cy) => {
  const r = keysNav.getBoundingClientRect();
  return { x: cx - r.left, y: cy - r.top };
};
function dragStart(key, cx, cy) {
  if (!key || drag) return;
  const p = navPoint(cx, cy), s = slotOf(key);
  drag = { key, grabX: p.x - s.x, grabY: p.y - s.y, startX: cx, startY: cy, lifted: false, over: null };
  drag.liftTimer = setTimeout(() => {
    if (!drag) return;
    drag.lifted = true;
    key.classList.add("dragging");
    beep();
    navigator.vibrate?.(30);
  }, LIFT_MS);
}
function dragMove(cx, cy) {
  if (!drag) return;
  if (!drag.lifted) {
    // Moving well before the hold time is up isn't a hold: forget it.
    if (Math.hypot(cx - drag.startX, cy - drag.startY) > 12) dropDrag(false);
    return;
  }
  const p = navPoint(cx, cy);
  followPointer(p.x, p.y);
  const over = keyUnder(cx, cy) ?? null;
  if (over === drag.over) return;
  drag.over?.classList.remove("swap-target");
  clearTimeout(drag.hoverTimer);
  drag.over = over;
  if (!over) return;
  over.classList.add("swap-target");
  drag.hoverTimer = setTimeout(() => {
    if (!drag || drag.over !== over) return;
    over.classList.remove("swap-target");
    swapWith(over);
    drag.over = null;
    followPointer(p.x, p.y); // its new place moved under the finger
  }, HOVER_MS);
}
// Touch uses touch events: Firefox on Android cancels the pointer at its own long-press point,
// but the touch carries on. A mouse or pen uses pointer events.
const inBar = (ev) => !!ev.target.closest?.("#layoutBar");

const panels = ["searchPanel", "selectPanel", "menuPanel", "guidePanel", "columnsPanel", "historyColsPanel", "unitsPanel", "signalsPanel"];

// What ran here as app.js loaded, in the same order; app.js calls it at the same point.
function initMenu() {
  $("volSlider").addEventListener("input", (e) => setVol(Number(e.target.value)));
  {
    const saved = pref.get("keyStyle", DEFAULT_KEY_STYLE);
    $("keyStyleOpt").value = keyStyleOf(saved);
  }
  $("keyStyleOpt").addEventListener("change", (e) => {
    const v = KEY_STYLES.includes(e.target.value) ? e.target.value : DEFAULT_KEY_STYLE;
    pref.set("keyStyle", v);
    applyKeyStyle(v);
  });
  $("beepsOpt").addEventListener("change", (e) => (setBeeps(!e.target.checked), pref.set("beeps", beeps)));
  $("volKeysOffOpt").addEventListener("change", (e) => {
    setVolKeysOff(e.target.checked);
  });
  $("awakeOpt").addEventListener("change", (e) => (setAwake(e.target.checked), pref.set("awake", awake), updateWakeLock()));
  $("backlightOffOpt").checked = backlightOff;
  $("backlightTimeoutOpt").disabled = backlightOff;
  $("backlightOffOpt").addEventListener("change", (e) => setBacklightOff(e.target.checked));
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
function initBackup() {
  $("backupBtn").onclick = () => {
    beep();
    const settings = {};
    for (const k of Object.keys(BACKUP_KEYS)) {
      try {
        const raw = localStorage.getItem(`ts.${k}`);
        if (raw !== null) settings[k] = JSON.parse(raw);
      } catch {
        /* unreadable: left out */
      }
    }
    const d = new Date();
    const two = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`; // local time, no colons
    const file = { app: "TRP ScannerPro", kind: "settings", version: VERSION, saved: d.toISOString(), settings };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    a.download = `ScannerPro-backup-${stamp}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast("Settings saved to a file");
  };
  $("restoreBtn").onclick = () => {
    beep();
    $("restoreFile").value = "";
    $("restoreFile").click();
  };
  $("restoreFile").addEventListener("change", async () => {
    const f = $("restoreFile").files?.[0];
    $("restoreFile").value = ""; // the same file can be picked again
    if (!f) return;
    let data = null;
    try {
      if (f.size > 2_000_000) throw new Error("too big");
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
      } else take[k] = v;
    }
    const n = Object.keys(take).length;
    if (!n) {
      beep(false);
      toast("Nothing in that file this app can use");
      return;
    }
    const what = [
      `${n} settings`,
      take.savedSearches?.length ? `${take.savedSearches.length} saved searches` : "",
      take.scanLists?.length ? `${take.scanLists.length} scan lists` : "",
      take.unitNames ? `${Object.keys(take.unitNames).length} unit names` : "",
      take.tgNames ? `${Object.keys(take.tgNames).length} talkgroup names` : "",
      take.tgFlags ? `${Object.keys(take.tgFlags).length} talkgroup flags` : "",
      take.signalBacklights ? `${Object.keys(take.signalBacklights).length} signal backlights` : "",
      take.tgBacklights ? `${Object.keys(take.tgBacklights).length} talkgroup backlights` : "",
      take.disabled || take.only ? "Select TG choices" : "",
    ].filter(Boolean).join(", ");
    if (!confirm(`Restore from ${data.saved ? new Date(data.saved).toLocaleString() : "this file"}?\n\n${what}.\n\nReplace my settings? The app will restart.`)) return;
    for (const k of Object.keys(BACKUP_KEYS)) {
      try {
        localStorage.removeItem(`ts.${k}`);
      } catch {
        /* private mode */
      }
    }
    for (const [k, v] of Object.entries(take)) pref.set(k, v);
    location.reload();
  });
  $("resetAppBtn").onclick = () => {
    beep();
    openSheet(
      "Reset the app?",
      `<p class="sub">Everything you've set in this app on this ${IS_PHONE ? "phone" : "device"} goes back to the way it was when first installed: all settings, Select TG choices and avoids, scan lists, alert tones, unit names, the BLOTTER URL, the button layout, the columns and the usage stats. This can't be undone, so tap BACKUP SETTINGS first if you may want them back. The recordings on the recorder aren't touched. The app restarts.</p><div class="row-btns"><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key danger" data-reset>RESET</button></div>`,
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
  DEFAULT_ORDER = keyEls().map((k) => k.dataset.act);
  applyKeyOrder(savedKeyOrder());
  $("layoutBtn").onclick = startLayout;
  $("layoutSave").onclick = () => (beep(true), endLayout(true));
  $("layoutCancel").onclick = () => (beep(), endLayout(false));
  $("layoutDefault").onclick = () => {
    beep();
    dropDrag(false);
    slideKeys(() => applyKeyOrder(DEFAULT_ORDER), 450);
  };
  for (const type of ["click", "contextmenu"]) {
    keysNav.addEventListener(type, (ev) => {
      if (!layoutEditing || inBar(ev)) return;
      ev.stopPropagation(); // while editing, the keys do nothing else
      ev.preventDefault();
    }, { capture: true });
  }
  keysNav.addEventListener("touchstart", (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    const t = ev.changedTouches[0];
    dragStart(ev.target.closest(".key"), t.clientX, t.clientY);
  }, { capture: true, passive: true });
  keysNav.addEventListener("touchmove", (ev) => {
    if (!layoutEditing || !drag) return;
    ev.stopPropagation();
    if (ev.cancelable) ev.preventDefault(); // no scrolling while a key is held
    const t = ev.touches[0];
    dragMove(t.clientX, t.clientY);
  }, { capture: true, passive: false });
  for (const type of ["touchend", "touchcancel"]) {
    keysNav.addEventListener(type, (ev) => {
      if (!layoutEditing || inBar(ev)) return;
      ev.stopPropagation();
      dropDrag(type === "touchend");
    }, { capture: true });
  }
  keysNav.addEventListener("pointerdown", (ev) => {
    if (!layoutEditing || inBar(ev)) return;
    ev.stopPropagation();
    if (ev.pointerType === "touch") return;
    const key = ev.target.closest(".key");
    key?.setPointerCapture?.(ev.pointerId);
    dragStart(key, ev.clientX, ev.clientY);
  }, { capture: true });
  keysNav.addEventListener("pointermove", (ev) => {
    if (!layoutEditing || ev.pointerType === "touch") return;
    dragMove(ev.clientX, ev.clientY);
  }, { capture: true });
  for (const type of ["pointerup", "pointercancel"]) {
    keysNav.addEventListener(type, (ev) => {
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
    if (layoutEditing) endLayout(false); // back cancels Button Layout
    for (const id of panels) $(id).hidden = true;
    // A double tap can expand the LCD above a docked Search or desktop panel.
    if (document.body.classList.contains("lcd-only") && history.state?.panel) {
      $(history.state.panel).hidden = false;
      return;
    }
    // Back from the User's Guide returns to the Menu it was opened from.
    if (history.state?.panel === "menuPanel" && (history.state.guide || history.state.histCols || history.state.units || history.state.signals)) {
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
    $("guidePanel").querySelector(".panel-body").scrollTop = 0;
  };
  // The guide's contents links scroll within the page, without changing the address or history.
  $("guidePanel").addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#g-"]');
    if (!a) return;
    ev.preventDefault();
    $(a.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("ver").textContent = `v${VERSION}`;
  fitHeight();
  layout();
  draw();
}

export {
  drawMenu, initBackup, initButtonLayout, initMenu, layoutEditing, panels
};
