// TRP ScannerPro: alert tones, flags and your own talkgroup names (the hold boxes), scan lists
// (Select TG > LISTS) and unit names (Settings > UNIT NAMES/FLAGS). Moved out of app.js with the code
// unchanged.
import { entryKey } from "./engine.js?v=1.6.4-9";
import { escapeHtml as esc } from "/api/client.js";
import {
  $, alertTgs, allTalkgroups, beep, centerRow, drawTalkgroups, egg,
  flagHtml, flagOf, FLAGS, keysLocked, myTgName, myUnit, playTone, pref, rec, scanner, setAlertsOn,
  tgDesc, tgInfo, tgBacklight, setTgBacklight, setTgAlert, setTgFlag, setTgName, setUnit, systemLabel, systemShortNames, tapGlow, tgFlags,
  toast, TONES, unitKey, units
} from "./app.js?v=1.6.4-9";

// Set when app.js calls the init function below.
let scanLists, scanListName;

// ---------- 1.1.0: alert tones, scan lists, unit names, settings backup ----------
// A press held 0.6 s on `sel` inside `box` calls onHold(element). Sliding (scrolling) isn't a
// hold, and the release after a hold taps nothing. Firefox on Android ends the touch at its own
// long-press point and sends "contextmenu": that counts as the hold too.
function onHold(box, sel, fn, scroller = null) {
  const HOLD_MS = 600;
  let timer = null, at = null, el = null, fired = false, swallow = false;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    el = null;
  };
  const fire = () => {
    timer = null;
    if (!el) return;
    fired = true;
    swallow = true;
    navigator.vibrate?.(40);
    const target = el;
    el = null;
    fn(target);
  };
  const start = (ev, x, y) => {
    // A new press ends suppression of the previous hold, including taps on Q or the tower.
    fired = false;
    swallow = false;
    if (box.id === "lcd" && ev.target.closest?.("#qualityBtn, #queueBtn, #searchProgress")) return;
    const t = ev.target.closest?.(sel);
    if (!t || !box.contains(t)) return;
    clearTimeout(timer);
    el = t;
    at = { x, y };
    timer = setTimeout(fire, HOLD_MS);
  };
  const move = (x, y) => timer && Math.hypot(x - at.x, y - at.y) > 10 && cancel();
  const released = () => setTimeout(() => (swallow = false), 300);
  box.addEventListener("touchstart", (ev) => (ev.touches.length === 1 ? start(ev, ev.touches[0].clientX, ev.touches[0].clientY) : cancel()), { passive: true });
  box.addEventListener("touchmove", (ev) => move(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
  for (const e of ["touchend", "touchcancel"]) box.addEventListener(e, (ev) => {
    if (timer) cancel();
    else if (fired) {
      if (ev.cancelable) ev.preventDefault();
      released();
    }
  });
  box.addEventListener("pointerdown", (ev) => ev.pointerType !== "touch" && ev.button === 0 && start(ev, ev.clientX, ev.clientY));
  box.addEventListener("pointermove", (ev) => ev.pointerType !== "touch" && move(ev.clientX, ev.clientY));
  box.addEventListener("pointerup", (ev) => {
    if (ev.pointerType === "touch") return;
    if (timer) cancel();
    else if (fired) released();
  });
  scroller?.addEventListener("scroll", () => timer && cancel(), { passive: true });
  box.addEventListener("contextmenu", (ev) => {
    if (!ev.target.closest?.(sel)) return;
    ev.preventDefault();
    if (timer && !fired) {
      clearTimeout(timer);
      fire();
    }
  });
  document.addEventListener("click", (ev) => {
    if (!swallow || !box.contains(ev.target)) return;
    swallow = false;
    ev.stopImmediatePropagation();
    ev.preventDefault();
  }, { capture: true });
}

// The small box: one at a time, over whatever is open. ✕-less: its own buttons close it, and so do
// a tap outside it and the back gesture (which leaves the screen under it open).
let sheetState = null;
let sheetPop = false; // the box closed by its own button: the back that takes its entry away does nothing else
export function clearAvoidButton(key) {
  return `<button type="button" id="sheetClearAvoid" class="small-key" data-key="${esc(key)}"${scanner.avoided.has(key) ? "" : " hidden"}>CLEAR AVOID</button>`;
}

// A box opened by a hold appears under the finger (or mouse) still pressing: the release that ends
// the hold mustn't press whatever button of the box is under it (a tone, say). So the box takes no
// click until a new press starts in it (or a key, for the keyboard).
let sheetArmed = false;
function openSheet(title, html, onClick) {
  $("sheetTitle").textContent = title;
  $("sheetBody").innerHTML = html;
  sheetArmed = false;
  $("sheet").onclick = (ev) => {
    if (!sheetArmed) return;
    if (ev.target === $("sheet")) return closeSheet();
    const clear = ev.target.closest("#sheetClearAvoid");
    if (clear) {
      scanner.clearAvoid(clear.dataset.key);
      beep();
      if (!$("selectPanel").hidden) drawTalkgroups();
      return;
    }
    onClick?.(ev);
  };
  if ($("sheet").hidden) {
    sheetState = history.state;
    history.pushState({ ...(history.state ?? {}), sheet: true }, "");
  }
  $("sheet").hidden = false;
}
let afterSheetClose;
function closeSheet(fromBack = false, afterClose) {
  if ($("sheet").hidden) return;
  $("sheet").hidden = true;
  $("sheet").onclick = null;
  $("sheetBody").innerHTML = "";
  if (tgRenamed) afterTgRename();
  if (!fromBack && history.state?.sheet) {
    afterSheetClose = afterClose;
    sheetPop = true;
    history.back();
  } else afterClose?.();
}

const toneChoices = (cur) =>
  `<div class="choices">${[["", "Off"], ...Object.entries(TONES)].map(([v, t]) => `<button type="button" class="choice${cur !== null && (cur || "") === v ? " on" : ""}" data-tone="${v}">${t}</button>`).join("")}</div>`;
// The flag choices (1.2.2): Off and the colors, each with its flag.
const flagChoices = (cur) =>
  `<div class="choices flag-choices">${[["", "Off"], ...Object.entries(FLAGS)].map(([v, t]) => `<button type="button" class="choice${cur !== null && flagOf(cur) === v ? " on" : ""}" data-flag="${v}">${flagHtml(v)}${t}</button>`).join("")}</div>`;
const markFlag = (v) => $("sheetBody").querySelectorAll("[data-flag]").forEach((b) => b.classList.toggle("on", b.dataset.flag === v));
const markTone = (v) => $("sheetBody").querySelectorAll("[data-tone]").forEach((b) => b.classList.toggle("on", b.dataset.tone === v));

// Select TG: a talkgroup held names it (1.2.0) and picks its alert tone.
function tgByKey(k) {
  for (const list of allTalkgroups(false).values()) for (const t of list) if (t.key === k) return t;
  return null;
}
function pickTgAlert(k, record) {
  const t = tgByKey(k);
  const sys = k.split(":")[0];
  const description = (record ? tgDesc(record) : tgInfo(sys, t?.talkgroup)?.description)?.trim();
  const theirs = t?.recorderTag || "";
  const name = t?.alphaTag || `TG ${k.split(":").pop()}`;
  const header = `
    ${description ? `<p class="tg-description">${esc(description)}</p>` : ""}
    <p class="sub">${esc(systemLabel(sys))} · TG ${esc(k.split(":").pop())}${theirs ? ` · recorder's name: ${esc(theirs)}` : ""}</p>
    ${clearAvoidButton(k)}
    <label class="field" for="tgNameBox">NAME</label><input type="text" id="tgNameBox" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(myTgName(k))}" placeholder="${esc(theirs || "Name this talkgroup")}">`;
  editTgPreferences([k], name, header);
}

function editTgGroup(keys, onSaved, tag = "") {
  const title = `${tag ? tag + " · " : ""}Edit ${keys.length} talkgroup${keys.length === 1 ? "" : "s"}`;
  editTgPreferences(keys, title, `<p class="sub">Only highlighted choices will change. Tap again to deselect. CLEAR resets all three when you save.</p>`, onSaved);
}

function editTgPreferences(keys, name, header, onSaved) {
  // In group mode null means keep each talkgroup’s value, while "" means Off or Default.
  const group = !!onSaved;
  const k = keys[0];
  let backlight = group ? null : tgBacklight(k);
  let tone = group ? null : alertTgs[k] ?? "";
  let flag = group ? null : flagOf(tgFlags[k]);
  const choose = (previous, value) => group && previous === value ? null : value;
  const markBacklight = () => {
    for (const choice of $("sheetBody").querySelectorAll("[data-backlight]"))
      choice.setAttribute("aria-pressed", String(choice.dataset.backlight === backlight));
  };
  openSheet(name, `<div class="sheet-tg"${group ? "" : ` data-tg="${esc(k)}"`}>
    ${header}
    <label class="field">ALERT TONE</label><p class="sub">A tone plays just before its calls.</p>${toneChoices(tone)}
    <label class="field">FLAG</label><p class="sub">A flag before its name in the history and Search, and on the display.</p>${flagChoices(flag)}
    <label class="field" id="backlightLabel">BACKLIGHT</label>
    <p class="sub">Use this color while the talkgroup plays in day or Night mode.</p>
    <div class="choices backlight-choices" role="group" aria-labelledby="backlightLabel">
      ${[["", "Default"], ...Object.entries(FLAGS)].map(([color, label]) =>
        `<button type="button" class="choice" data-backlight="${color}" aria-pressed="${color === backlight}">${label}</button>`).join("")}
    </div>
    <div class="row-btns"><button type="button" class="small-key" data-clear>CLEAR</button><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key" data-save>SAVE</button></div></div>`, (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.tone !== undefined) {
      tone = choose(tone, b.dataset.tone);
      markTone(tone);
      if (tone) playTone(tone);
      else beep(false);
    } else if (b.dataset.flag !== undefined) {
      flag = choose(flag, flagOf(b.dataset.flag));
      markFlag(flag);
      beep(!!flag);
    } else if (b.dataset.backlight !== undefined) {
      backlight = choose(backlight, flagOf(b.dataset.backlight));
      markBacklight();
      beep(!!backlight);
    } else if (b.dataset.cancel !== undefined) closeSheet();
    else if (b.dataset.clear !== undefined || b.dataset.save !== undefined) {
      const save = b.dataset.save !== undefined;
      if (group) {
        if (!save) {
          tone = flag = backlight = "";
          markTone(tone);
          markFlag(flag);
          markBacklight();
          beep(false);
          return;
        }
        if (tone !== null) setTgAlert(keys, tone);
        if (flag !== null) setTgFlag(keys, flag);
        if (backlight !== null) setTgBacklight(keys, backlight);
        beep();
        closeSheet();
        onSaved();
        toast(`${keys.length} talkgroup${keys.length === 1 ? "" : "s"} saved`);
        return;
      }
      const newName = save ? $("tgNameBox").value : "";
      if (myTgName(k) !== String(newName).trim().slice(0, 40)) tgRenamed = k; // redrawn and centered as it closes
      setTgName(k, newName);
      setTgAlert(k, save ? tone : "");
      setTgFlag(k, save ? flag : "");
      setTgBacklight(k, save ? backlight : "");
      if (save) {
        beep();
        toast(`${myTgName(k) || name} saved`);
      } else {
        beep(false);
        toast(`${name}: talkgroup settings cleared`);
      }
      closeSheet();
      drawTalkgroups();
    }
  });
}
// A talkgroup renamed: once its box closes (DONE, back or a tap outside), the list is redrawn in
// the new order and scrolled so that talkgroup sits in the middle of it again.
let tgRenamed = null;
function afterTgRename() {
  const k = tgRenamed;
  tgRenamed = null;
  if (!k || $("selectPanel").hidden) return;
  drawTalkgroups();
  const btn = [...$("tgList").querySelectorAll(".tg-btn")].find((b) => b.dataset.tg === k);
  centerRow($("tgList"), btn);
}
const knownKeys = () => [...allTalkgroups(true).values()].flat().map((t) => t.key);
function talkgroupsOff() {
  if (!scanner.only) return scanner.disabled.size;
  return knownKeys().filter((k) => !scanner.only.has(k)).length;
}
function saveLists() {
  pref.set("scanLists", scanLists);
  pref.set("scanListName", scanListName);
}
function loadedList() {
  if (!scanner.only) return null; // ALL ON (or SELECT TG held) left the list
  const list = scanLists.find((l) => l.name === scanListName);
  // Older installs may still have a modified selection stored under a saved name.
  return list && list.on.length === scanner.only.size && list.on.every((k) => scanner.only.has(k)) ? list : null;
}
function drawListName() {
  $("listName").textContent = loadedList()?.name ?? "";
}
function leaveList() {
  const off = knownKeys().filter((k) => !scanner.isEnabled(k));
  scanListName = null;
  pref.set("scanListName", null);
  scanner.setSelection(null, off);
}
export function setTalkgroupsEnabled(keys, on) {
  const changed = scanner.only && keys.some((k) => scanner.isEnabled(k) !== on);
  scanner.setEnabled(keys, on);
  if (changed) leaveList();
}
function currentOn() {
  return scanner.only ? [...scanner.only] : knownKeys().filter((k) => scanner.isEnabled(k));
}
// Only the handle takes over touch scrolling. Keep the controls and any typed name
// in place, and commit the order once on release (or an arrow key).
export function enableRowOrder(items, save, box = $("sheetOrder"), label = item => item.name) {
  if (items.length < 2) return;
  const sheet = box.closest(".sheet, .panel-body");
  const rows = Array.from(box.children).slice(0, items.length);
  const boundary = rows.at(-1).nextElementSibling;
  let drag;
  function move(from, to) {
    if (from === to || to < 0 || to >= rows.length) return;
    const next = items.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    if (save(next) === false) return;
    items.splice(0, items.length, ...next);
    const [row] = rows.splice(from, 1);
    rows.splice(to, 0, row);
    box.insertBefore(row, rows[to + 1] ?? boundary);
    rows.forEach((el, i) => {
      for (const button of el.querySelectorAll("button")) {
        for (const key of ["load","update","rename","del","remove"]) {
          // Unit actions use permanent system:ID keys, not row positions.
          if (/^\d+$/.test(button.dataset[key])) button.dataset[key] = i;
        }
      }
    });
  }
  for (const [i, row] of rows.entries()) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "order-handle";
    handle.title = "Drag to reorder or use the up and down arrow keys";
    handle.setAttribute("aria-label", "Move " + label(items[i]));
    row.prepend(handle);
    handle.onkeydown = ev => {
      if (ev.key === "Escape" && drag) return finish(false);
      if (!["ArrowUp","ArrowDown"].includes(ev.key) || drag) return;
      ev.preventDefault();
      const index = rows.indexOf(row);
      move(index, index + (ev.key === "ArrowUp" ? -1 : 1));
      handle.focus({preventScroll:true});
      row.scrollIntoView({block:"nearest"});
    };
    handle.onpointerdown = ev => {
      if (drag || !ev.isPrimary || ev.button !== 0) return;
      handle.setPointerCapture(ev.pointerId);
      const rects = rows.map(el => el.getBoundingClientRect());
      const from = rows.indexOf(row);
      drag = {id:ev.pointerId, from, to:from, rects, start:ev.clientY, y:ev.clientY, scroll:sheet.scrollTop};
      row.classList.add("moving");
      drag.frame = requestAnimationFrame(tick);
    };
    handle.onpointermove = ev => { if (drag?.id === ev.pointerId) drag.y = ev.clientY; };
    handle.onpointerup = ev => {
      if (drag?.id !== ev.pointerId) return;
      position(ev.clientY);
      finish(true);
    };
    handle.onpointercancel = handle.onlostpointercapture = ev => {
      if (drag?.id === ev.pointerId) finish(false);
    };
  }
  function tick() {
    if (!rows[0].isConnected || !box.getClientRects().length) return finish(false);
    const {top,bottom} = sheet.getBoundingClientRect();
    const y = drag.y;
    if (Math.abs(y - drag.start) > 4) {
      const speed = Math.min(0, y - top - 36) + Math.max(0, y - bottom + 36);
      sheet.scrollTop += Math.max(-10, Math.min(10, speed / 4));
    }
    position(y);
    drag.frame = requestAnimationFrame(tick);
  }
  function position(y) {
    const {rects,from,scroll,start} = drag;
    const delta = y - start + sheet.scrollTop - scroll;
    // Drop into the original slot under the finger, including rows of unequal height.
    const pointer = start + delta;
    let to = from;
    while (to > 0 && pointer <= rects[to - 1].bottom) to--;
    while (to < rows.length - 1 && pointer >= rects[to + 1].top) to++;
    const min = rects[0].top - rects[from].top;
    const max = rects.at(-1).bottom - rects[from].bottom;
    rows[from].style.transform = `translateY(${Math.max(min, Math.min(delta, max))}px)`;
    if (to === drag.to) return;
    drag.to = to;
    const step = rects[from].height + rects[1].top - rects[0].bottom;
    rows.forEach((row, i) => {
      if (i === from) return;
      const offset = i >= to && i < from ? step : i > from && i <= to ? -step : 0;
      row.style.transform = offset ? `translateY(${offset}px)` : "";
    });
  }
  function finish(commit) {
    const {from,to,frame} = drag;
    drag = null;
    cancelAnimationFrame(frame);
    rows[from].classList.remove("moving");
    for (const row of rows) row.style.transform = "";
    if (commit) move(from, to);
  }
}

// Keep new entries in their original order after any saved, still available entries.
export function savedOrder(key, ids) {
  return applySavedOrder(pref.get(key, []), ids);
}
export function applySavedOrder(saved, ids) {
  const remaining = new Set(ids);
  const first = Array.isArray(saved) ? saved.filter(id => remaining.delete(id)) : [];
  return first.concat([...remaining]);
}

export function orderSheet(title, ids, label, apply, note = "") {
  const rows = ids.map(id => `<div class="order-row"><span>${esc(label(id))}</span></div>`).join("");
  openSheet(title, `<p class="sub">Drag the handles to reorder. ${esc(note)}</p>
    <div id="sheetOrder">${rows}</div>
    <div class="row-btns"><button type="button" class="small-key" data-done>DONE</button></div>`,
    ev => { if (ev.target.closest("[data-done]")) closeSheet(); });
  enableRowOrder(ids, apply, $("sheetOrder"), label);
}

function orderLists() {
  enableRowOrder(scanLists, next => {
    pref.set("scanLists", next);
    if (JSON.stringify(pref.get("scanLists", [])) === JSON.stringify(next)) return true;
    toast("Could not save on this device");
    return false;
  });
}

function listRows(editable) {
  const l = loadedList();
  return scanLists
    .map((x, i) => {
      const here = x === l;
      const actions = editable ? `<button type="button" class="small-key" data-update="${i}">UPDATE</button><button type="button" class="small-key" data-rename="${i}">RENAME</button><button type="button" class="small-key" data-del="${i}">DELETE</button>` : "";
      return `<div class="list-row${here ? " loaded" : ""}"><button type="button" class="pick" data-load="${i}"><b>${esc(x.name)}</b><span>${x.on.length} talkgroups${here ? " · loaded" : ""}</span></button>${actions}</div>`;
    })
    .join("");
}
function drawLists() {
  const l = loadedList();
  const rows = listRows(true);
  const none = `<div class="list-row${l ? "" : " loaded"}"><button type="button" class="pick" data-none><b>No list</b></button></div>`;
  return `<p class="sub">Tap a list to load it. While one is loaded, talkgroups heard for the first time come in off.</p><div id="sheetOrder">${rows || `<p class="sub">No lists yet.</p>`}</div>${none}<div class="save-as"><input type="text" id="listNew" maxlength="30" placeholder="New list name" autocomplete="off" enterkeyhint="done"><button type="button" class="small-key" data-save>SAVE AS</button></div><div class="row-btns"><button type="button" class="small-key" data-done>DONE</button></div>`;
}
function listsChanged() {
  saveLists();
  drawListName();
  if (!$("selectPanel").hidden) drawTalkgroups();
  $("sheetBody").innerHTML = drawLists();
  orderLists();
}
function loadList(x) {
  scanner.setSelection(x.on);
  scanListName = x.name;
  toast("Scan list: " + x.name);
}
function switchList(x) {
  loadList(x);
  saveLists();
  drawListName();
  if (!$("selectPanel").hidden) drawTalkgroups();
}
function cycleLists() {
  if (!scanLists.length) return toast("No saved scan lists");
  switchList(scanLists[(scanLists.indexOf(loadedList()) + 1) % scanLists.length]);
}
function pickScanList() {
  const rows = listRows(false) || '<p class="sub">No saved lists. Create one in Select Talkgroups → LISTS.</p>';
  openSheet("Scan lists", rows + '<div class="row-btns"><button type="button" class="small-key" data-done>CLOSE</button></div>', ev => {
    const button = ev.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-done")) return closeSheet();
    const list = scanLists[button.dataset.load];
    if (!list) return;
    switchList(list);
    beep();
    closeSheet();
  });
}
function openLists() {
  openSheet("Scan lists", drawLists(), (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.done !== undefined) return closeSheet();
    if (d.load !== undefined) {
      loadList(scanLists[Number(d.load)]);
      beep();
    } else if (d.none !== undefined) {
      leaveList();
      beep();
      toast("No scan list: new talkgroups come in on");
    } else if (d.update !== undefined) {
      const x = scanLists[Number(d.update)];
      x.on = currentOn();
      if (!scanner.only) scanner.setSelection(x.on);
      scanListName = x.name;
      beep();
      toast(`Saved into ${x.name}`);
    } else if (d.rename !== undefined) {
      const x = scanLists[Number(d.rename)];
      const name = prompt("New name for this list", x.name)?.trim().slice(0, 30);
      if (!name || name === x.name) return;
      if (scanLists.some((y) => y.name === name)) return toast("There's already a list with that name");
      if (scanListName === x.name) scanListName = name;
      x.name = name;
      beep();
    } else if (d.del !== undefined) {
      const x = scanLists[Number(d.del)];
      if (!confirm(`Delete the list "${x.name}"? The talkgroups on now stay on.`)) return;
      scanLists.splice(Number(d.del), 1);
      if (scanListName === x.name) {
        leaveList();
      }
      beep(false);
    } else if (d.save !== undefined) {
      const name = $("listNew").value.trim().slice(0, 30);
      if (!name) return toast("Type a name for the list first");
      const on = currentOn();
      const have = scanLists.find((y) => y.name === name);
      if (have && !confirm(`Replace the list "${name}" with the talkgroups on now?`)) return;
      if (have) have.on = on;
      else scanLists.push({ name, on });
      scanner.setSelection(on);
      scanListName = name;
      beep();
      toast(`Saved and loaded: ${name}`);
    } else return;
    listsChanged();
  });
  orderLists();
}

// ---- unit names ----
function editUnit(sys, uid) {
  const u = myUnit(sys, uid) ?? {};
  const theirs = rec.unitName(sys, uid) || "";
  let tone = u.alert ?? "";
  let flag = flagOf(u.flag);
  openSheet(`Unit ${uid}`, `<p class="sub">${esc(systemLabel(sys))}${theirs ? ` · recorder's name: ${esc(theirs)}` : " · no name from the recorder"}</p>
    <label class="field" for="unitNameBox">NAME</label><input type="text" id="unitNameBox" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(u.name ?? "")}" placeholder="${esc(theirs || "Name this radio")}">
    <label class="field">ALERT TONE</label>${toneChoices(tone)}
    <label class="field">FLAG</label>${flagChoices(flag)}
    <div class="row-btns"><button type="button" class="small-key" data-clear>CLEAR</button><button type="button" class="small-key" data-cancel>CANCEL</button><button type="button" class="small-key" data-save>SAVE</button></div>`, (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.tone !== undefined) {
      tone = b.dataset.tone;
      markTone(tone);
      if (tone) playTone(tone);
      else beep(false);
    } else if (b.dataset.flag !== undefined) {
      flag = flagOf(b.dataset.flag);
      markFlag(flag);
      beep(!!flag);
    } else if (b.dataset.cancel !== undefined) closeSheet();
    else if (b.dataset.clear !== undefined) {
      setUnit(sys, uid, {});
      beep(false);
      toast(`Unit ${uid}: talkgroup settings cleared`);
      closeSheet();
      drawUnits();
    } else if (b.dataset.save !== undefined) {
      setUnit(sys, uid, { name: $("unitNameBox").value, alert: tone, flag });
      beep();
      toast(myUnit(sys, uid) ? `Unit ${uid} saved` : `Unit ${uid}: nothing set`);
      closeSheet();
      drawUnits();
    }
  });
  $("sheetBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "unitNameBox") ev.target.blur();
  });
}
// Settings > UNIT NAMES: every name and unit alert set on this phone, by system and ID.
// A radio with only a tone set shows its own name: the recorder's, else the tag it had on a recent
// call (as the display showed it), else "Unit 1234". That's for the list only, and isn't saved as a
// name of yours (1.1.0).
function ownUnitName(sys, uid) {
  const theirs = rec.unitName(sys, uid);
  if (theirs) return theirs;
  for (let i = rec.history.length - 1; i >= 0; i--) {
    const r = rec.history[i]?.record ?? rec.history[i];
    if (r?.short_name !== sys) continue;
    const tag = r.srcList?.find((x) => x.src === uid && x.tag)?.tag;
    if (tag) return tag;
  }
  return `Unit ${uid}`;
}
export function prepareUnits() {
  $("unitAddSys").innerHTML = systemShortNames().map((s) => `<option value="${esc(s)}">${esc(systemLabel(s))}</option>`).join("");
  $("unitsPanel").querySelector(".panel-body").scrollTop = 0;
  drawUnits();
}

function drawUnits() {
  if ($("unitsPanel").hidden) return;
  const byId = new Map(Object.entries(units).map(([key, value]) => {
    const i = key.lastIndexOf(":");
    return [key, { ...value, sys: key.slice(0, i), uid: Number(key.slice(i + 1)) }];
  }));
  const sorted = [...byId.keys()].sort((a, b) => {
    const x = byId.get(a), y = byId.get(b);
    return x.sys.localeCompare(y.sys) || x.uid - y.uid;
  });
  const ids = savedOrder("unitOrder", sorted);
  const all = ids.map(key => byId.get(key));
  $("unitList").innerHTML = all.length
    ? all.map((u) => `<div class="list-row"><button type="button" class="pick" data-edit="${esc(unitKey(u.sys, u.uid))}"><b>${esc(u.name || ownUnitName(u.sys, u.uid))} <small>${u.alert ? `🔔 ${esc(TONES[u.alert] ?? "")}` : ""}${flagOf(u.flag) ? `${u.alert ? " " : ""}<i class="flagmark" title="${FLAGS[u.flag]} flag">${flagHtml(u.flag)}</i>` : ""}</small></b><span>${esc(systemLabel(u.sys))} · ${u.uid}</span></button><button type="button" class="small-key" data-edit="${esc(unitKey(u.sys, u.uid))}">EDIT</button><button type="button" class="small-key" data-del="${esc(unitKey(u.sys, u.uid))}">DELETE</button></div>`).join("")
    : `<p class="panel-note">No unit names yet.</p>`;
  enableRowOrder(ids, next => {
    pref.set("unitOrder", next);
    if (JSON.stringify(pref.get("unitOrder", [])) === JSON.stringify(next)) return true;
    toast("Could not save on this device");
    return false;
  }, $("unitList"), key => {
    const u = byId.get(key);
    return `${u.name || "Unit"} · ${systemLabel(u.sys)} · ${u.uid}`;
  });
}

// What ran here as app.js loaded, in the same order; app.js calls it at the same point.
function initLists(openDetails) {
  for (const t of ["pointerdown", "touchstart", "keydown"]) $("sheet").addEventListener(t, () => (sheetArmed = true), { capture: true, passive: true });
  // Back with the box open closes only the box (runs before the panels' own back handling).
  addEventListener("popstate", (ev) => {
    if (sheetPop) {
      sheetPop = false;
      ev.stopImmediatePropagation();
      const done = afterSheetClose;
      afterSheetClose = null;
      done?.();
      return;
    }
    if ($("sheet").hidden) return;
    ev.stopImmediatePropagation();
    closeSheet(true);
    history.replaceState(sheetState, "");
  }, { capture: true });
  onHold($("tgList"), "button.tg-btn", btn => pickTgAlert(btn.dataset.tg), $("tgList"));
  $("sheetBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "tgNameBox") ev.target.blur();
  });
  $("alertsOpt").addEventListener("change", (e) => {
    setAlertsOn(!e.target.checked); // ticked = Alert Tones off
  });

  // ---- scan lists (Select TG > LISTS) ----
  // A list is a name and the talkgroups on in it. Loading one turns exactly those on; while it's
  // loaded, talkgroups heard for the first time come in off. Nothing is saved into a list unless
  // SAVE AS or UPDATE is pressed; changing which talkgroups are on leaves the list.
  scanLists = (Array.isArray(pref.get("scanLists", [])) ? pref.get("scanLists", []) : []).filter((l) => l && typeof l.name === "string" && Array.isArray(l.on));
  scanListName = pref.get("scanListName", null);
  $("sheetBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "listNew") ev.target.blur();
  });
  $("tgLists").onclick = () => { beep(); openLists(); };
  const lcd = $("lcd");
  lcd.addEventListener("click", tapGlow);
  // Capture what was visible when the press began, even if another unit or call starts.
  const displayed = () => ({ entry: scanner.display, uid: Number($("uid").textContent) });
  let pressed;
  lcd.addEventListener("pointerdown", () => { pressed = displayed(); }, { capture: true });
  onHold(lcd, "#lcd", () => {
    if (egg || !pressed?.entry) return;
    if (keysLocked) return beep(false);
    openDetails(pressed.entry);
  });
  function editDisplayed(ev) {
    ev.stopPropagation();
    if (egg) return;
    if (keysLocked) return beep(false);
    const { entry, uid } = ev.detail && pressed ? pressed : displayed();
    if (!entry?.record) return;
    if (ev.currentTarget === $("tgname")) pickTgAlert(entryKey(entry), entry.record);
    else if (uid > 0) editUnit(entry.record.short_name ?? "", uid);
  }
  $("tgname").addEventListener("click", editDisplayed);
  $("unitname").addEventListener("click", editDisplayed);
  $("unitList").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const k = b.dataset.edit ?? b.dataset.del;
    if (!k) return;
    const i = k.lastIndexOf(":");
    const sys = k.slice(0, i), uid = Number(k.slice(i + 1));
    if (b.dataset.edit) {
      beep();
      editUnit(sys, uid);
    } else if (confirm(`Remove your name${units[k]?.alert ? " and alert" : ""} for unit ${uid}?`)) {
      setUnit(sys, uid, {});
      beep(false);
      drawUnits();
    }
  });
  $("unitAddBtn").onclick = () => {
    const uid = Number($("unitAddId").value.trim());
    if (!Number.isInteger(uid) || uid <= 0) {
      beep(false);
      return toast("Type the unit's ID (a number)");
    }
    $("unitAddId").value = "";
    beep();
    editUnit($("unitAddSys").value, uid);
  };
  $("unitAddId").addEventListener("keydown", (ev) => ev.key === "Enter" && $("unitAddBtn").click());
  // A page of its own, on top of Settings; ✕ or back returns to Settings.
  $("unitsBtn").onclick = () => {
    beep();
    history.replaceState({ panel: "menuPanel", units: true }, "");
    history.pushState({ panel: "unitsPanel" }, "");
    $("menuPanel").hidden = true;
    $("unitsPanel").hidden = false;
    prepareUnits();
  };
}

// For app.js, which can't assign to this file's variables.
function setScanListName(v) {
  return (scanListName = v);
}

export {
  closeSheet, cycleLists, pickScanList, drawListName, editTgGroup, initLists, loadedList, onHold, openSheet, saveLists, scanListName,
  setScanListName, talkgroupsOff
};
