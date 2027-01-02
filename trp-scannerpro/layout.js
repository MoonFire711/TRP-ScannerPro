// TRP ScannerPro: rotation (ROTATE, the rotation lock, fullscreen), the desktop layout and its
// divider, and fitting the app to the screen. Moved out of app.js with the code unchanged.
import { form } from "./search.js?v=1.7.5-11";
import {
  $, DESKTOP_MQ, pref, scheduleDraw, toast
} from "./app.js?v=1.7.5-11";

// Set when app.js calls the init function below.
let orient, IS_PHONE, IS_IOS, CAN_FULL, fullscreenOn, needsTapForLock, scanPref;

// ---------- orientation ----------
// The installed app opens full screen by itself (the manifest's "display": "fullscreen"), with no
// fullscreen request from the page, so Android shows no "swipe to exit" hint. There, taps never ask
// for fullscreen; the rotation lock still works, since installed apps may lock without it. In a
// browser tab the page's own fullscreen also matches this media query, hence the second check.
const appFull = () => matchMedia("(display-mode: fullscreen)").matches && !document.fullscreenElement;
// ROTATE's AUTO only where the app isn't kept full screen: with Settings > Fullscreen ticked, or in
// the installed app (always full screen), ROTATE goes PORTRAIT → LANDSCAPE only. A saved AUTO
// becomes PORTRAIT there.
const autoOk = () => !IS_PHONE || !(fullscreenOn || appFull());
function dropAuto() {
  if (orient !== "auto" || autoOk()) return;
  orient = "portrait";
  pref.set("orient2", orient);
}
// AUTO: follow the phone. Unlocking alone goes back to the app's default, and an installed app's
// default is the manifest's portrait, so AUTO stayed portrait there. A lock to "any" turns the
// rotation back over to the phone; where no lock is allowed, unlocking is all there is.
async function followPhone() {
  try {
    await screen.orientation.lock("any");
  } catch {
    try {
      screen.orientation?.unlock?.();
    } catch {
      /* not locked */
    }
  }
}
async function lockNow(mode) {
  try {
    await screen.orientation.lock(mode);
  } catch (err) {
    // Some browsers refuse a new lock over an old one: release, then once more.
    try {
      screen.orientation.unlock();
    } catch {
      /* not locked */
    }
    await screen.orientation.lock(mode);
  }
}
function applyOrientation() {
  // Called inside a tap, before anything else in it, so the browser still counts the tap.
  // On a phone: fullscreen (hides the address bar), then the lock unless ROTATE is on AUTO.
  needsTapForLock = false;
  if (!IS_PHONE) {
    layout();
    return Promise.resolve(false);
  }
  const el = document.documentElement;
  const full = document.fullscreenElement || appFull() || !fullscreenOn
    ? Promise.resolve()
    : el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: "hide" })
      : el.webkitRequestFullscreen
        ? Promise.resolve(el.webkitRequestFullscreen())
        : Promise.reject(new Error("no fullscreen"));
  return full
    .then(() => {
      const mode = activeOrientation();
      if (mode !== "auto") return lockNow(mode);
      return followPhone();
    })
    .then(() => true)
    .catch(() => {
      // Fullscreen off: a lock refused without fullscreen stays refused, so don't ask on every tap.
      needsTapForLock = fullscreenOn;
      return false;
    })
    .finally(layout);
}
// The expanded LCD is a temporary view, underneath sheets and Search in Back history.
// Keep the saved ROTATE choice intact, including AUTO. While the LCD is expanded,
// any request to restore a dropped orientation lock must also use landscape.
function activeOrientation() {
  return history.state?.lcdOnly ? "landscape" : orient;
}
let leavingDisplay = false, returnMode = null;
function leaveDisplay() {
  if (!history.state?.lcdOnly || leavingDisplay) return;
  leavingDisplay = true;
  history.back();
}
function expandDisplay() {
  if (history.state?.lcdOnly || history.state?.sheet) return;
  if (history.state?.panel) $(history.state.panel).hidden = true;
  history.pushState({ lcdOnly: true }, "");
  layout();
  if (IS_PHONE && !IS_IOS) {
    // The browser may have refused the saved lock. Restore the view the user actually saw.
    returnMode = orient === "auto" ? "auto" : document.body.classList.contains("lcd-sideways") ? "portrait" : "landscape";
    if (returnMode === "landscape" && orient === "landscape") return;
    lockNow("landscape").catch(() => {}).finally(remeasure);
  }
}

function restoreOrientation() {
  const mode = returnMode;
  returnMode = null;
  if (!mode || mode === "landscape") return;
  const restore = mode === "auto" ? followPhone() : lockNow(mode);
  restore.catch(() => {}).finally(remeasure);
}

let deskZoom = 1, scanKey, stacked = false;
function layout() {
  // The layout follows the screen as it actually is, so nothing overlaps even if a lock fails.
  // Firefox on Android can keep innerWidth and innerHeight from before a turn while the visual
  // viewport already has the new size, so that's used when it can be: not zoomed in, and no typing
  // box open (the phone keyboard shrinks the visual viewport, not the window). Elsewhere they agree.
  const vv = window.visualViewport;
  const useVV = vv && Math.abs(vv.scale - 1) < 0.01 && vv.width > 0 && vv.height > 0 && !typing();
  const w = useVV ? vv.width : innerWidth;
  const h = heldHeight || (useVV ? vv.height : innerHeight);
  const expanded = !!history.state?.lcdOnly;
  const desktop = !expanded && DESKTOP_MQ.matches;
  const landscape = !desktop && w > h && Math.min(w, h) < 700;
  document.body.classList.toggle("desktop", desktop);
  const hidden = $("hideKeys").checked;
  stacked = desktop && hidden && $("displayPosition").value === "above";
  document.body.classList.toggle("hide-keys", hidden);
  // Keep enough room for the clock, meter and queue in the narrower left column.
  if (landscape && hidden && !expanded) {
    document.body.style.setProperty("--compact-lcd", String(Math.min(1, w * 0.5 / 340)));
  }
  document.body.classList.toggle("display-above", stacked);
  $("displayPositionRow").hidden = !desktop || !hidden;
  const key = stacked ? "deskScanAbove" : hidden ? "deskScanLeft" : "deskScan";
  if (scanKey !== key) {
    scanKey = key;
    scanPref = pref.get(key, null);
  }
  // Desktop: the app fills the window's width (8px margins), up to 2400px on ultrawide screens, where
  // it stays centered. It's drawn at its normal size; the browser's own zoom makes it larger or
  // smaller, and the divider sizes the display and keys. (--desk-z stays 1: it was an automatic
  // zoom, taken out in favor of the browser's.)
  const cw = document.documentElement.clientWidth;
  const deskW = Math.min(cw - 16, 2400);
  deskZoom = 1;
  document.documentElement.style.setProperty("--desk-z", String(deskZoom));
  document.documentElement.style.setProperty("--desk-w", `${(deskW / deskZoom).toFixed(2)}px`);
  document.body.classList.toggle("landscape", landscape);
  // A tall desktop window still has an upright display. Android tablets can report mobile=false.
  const rotateLCD = IS_PHONE || IS_IOS || /Android/i.test(navigator.userAgent);
  document.body.classList.toggle("lcd-sideways", expanded && rotateLCD && w < h);
  document.body.classList.toggle("lcd-only", expanded);
  if (expanded) {
    const face = document.querySelector(".face");
    // Leave space for long names, the signal meter and a second row of flags.
    const scale = Math.min(face.clientHeight / 254, face.clientWidth / 410);
    document.body.style.setProperty("--lcd-scale", String(scale));
  }
  applyScan();
  dockSearch();
  scheduleDraw();
}
let scanNow = 1;
function scanLimits() {
  const root = document.documentElement;
  const k = Number(root.style.getPropertyValue("--scan-k")) || 1;
  const s = deskZoom * k;
  const top = $("lcd").getBoundingClientRect().top;
  const app = $("app").getBoundingClientRect();
  if ($("hideKeys").checked) {
    const height = ($("lcd").getBoundingClientRect().height + $("soundAsk").getBoundingClientRect().height) / s;
    // Leave space for History and the panels that open over it.
    const byHeight = (app.bottom - top - (stacked ? 280 : 32)) / height;
    const byWidth = (app.width - (stacked ? 24 : 522)) / 440;
    return { min: 1, max: Math.max(1, Math.floor(Math.min(byHeight, byWidth) * 100) / 100) };
  }
  const keys = [...document.querySelectorAll(".keys .key")];
  const bottom = keys.length ? Math.max(...keys.map((x) => x.getBoundingClientRect().bottom)) : top;
  const perScale = (bottom - top) / s; // the display, the sound line and the keys at 1x
  const byHeight = (root.clientHeight - 10 - top) / perScale;
  const byWidth = (app.width - (24 + 18 + 480) * deskZoom) / 440;
  return { min: 1, max: Math.max(1, Math.floor(Math.min(byHeight, byWidth) * 100) / 100) };
}
function applyScan() {
  if (document.body.classList.contains("layout-edit")) return;
  const root = document.documentElement, split = $("deskSplit");
  if (!document.body.classList.contains("desktop")) {
    root.style.removeProperty("--scan-k");
    return;
  }
  split.setAttribute("aria-orientation", stacked ? "horizontal" : "vertical");
  split.setAttribute("aria-label", $("hideKeys").checked ? "Display size" : "Size of the display and keys");
  split.title = "Drag " + (stacked ? "up or down" : "left or right") + " to resize. Double-click to reset.";
  const want = typeof scanPref === "number" && Number.isFinite(scanPref) ? scanPref : deskZoom;
  // Twice: the first pass measures the scanner at its old size, the second checks the new one.
  for (let i = 0; i < 2; i++) {
    const { min, max } = scanLimits();
    scanNow = Math.min(max, Math.max(min, want));
    root.style.setProperty("--scan-k", (scanNow / deskZoom).toFixed(4));
    split.setAttribute("aria-valuemin", String(Math.round(min * 100)));
    split.setAttribute("aria-valuemax", String(Math.round(max * 100)));
  }
  split.setAttribute("aria-valuenow", String(Math.round(scanNow * 100)));
  split.setAttribute("aria-valuetext", scanPref == null ? `${Math.round(scanNow * 100)}% (automatic)` : `${Math.round(scanNow * 100)}%`);
}
function setScan(v, save) {
  scanPref = v;
  applyScan();
  if (v != null) scanPref = scanNow; // kept as it's shown, within what fits
  if (save) {
    if (scanPref == null) {
      try { localStorage.removeItem("ts." + scanKey); } catch {}
    } else pref.set(scanKey, Math.round(scanPref * 100) / 100);
  }
  dockSearch();
  scheduleDraw();
}
// Search sits below the backlit display (beside it in landscape, where the history stays under the
// display), so the call playing stays in view. The display is covered only while the filters are
// open (and by the COLUMNS screen, which is a page of its own). The keys are under Search as before.
function dockSearch() {
  const open = !$("searchPanel").hidden;
  const docked = open && form.hidden && !document.body.classList.contains("lcd-only");
  document.body.classList.toggle("search-docked", docked);
  const s = document.body.style;
  if (document.body.classList.contains("desktop")) {
    // Desktop: Search, Select TG, Settings and the other screens all open in the history's place in
    // the right-hand panel, so the display and keys stay in view and can be used.
    // The screens are drawn at the same zoom as the app, so their place is given in zoomed pixels.
    const h = document.querySelector(".history-wrap").getBoundingClientRect();
    const z = deskZoom;
    s.setProperty("--dock-top", `${(h.top / z).toFixed(2)}px`);
    s.setProperty("--dock-left", `${(h.left / z).toFixed(2)}px`);
    s.setProperty("--dock-right", `${((document.documentElement.clientWidth - h.right) / z).toFixed(2)}px`);
    s.setProperty("--dock-bottom", `${((document.documentElement.clientHeight - h.bottom) / z).toFixed(2)}px`);
    return;
  }
  if (!docked) return;
  const lcd = $("lcd").getBoundingClientRect();
  if (document.body.classList.contains("landscape")) {
    const top = $("hideKeys").checked ? $("app").getBoundingClientRect().top : lcd.top;
    s.setProperty("--dock-top", `${Math.round(top)}px`);
    s.setProperty("--dock-left", `${Math.round(lcd.right + 10)}px`);
  } else {
    s.setProperty("--dock-top", `${Math.round(lcd.bottom + 8)}px`);
    s.setProperty("--dock-left", "0px");
  }
}
function cycleOrientation() {
  if (IS_IOS) {
    toast("iPhone doesn't let web apps lock rotation: use Rotation Lock in Control Center");
    return true;
  }
  orient = { portrait: "landscape", landscape: "auto", auto: "portrait" }[orient];
  if (orient === "auto" && !autoOk()) orient = "portrait";
  pref.set("orient2", orient);
  if (!IS_PHONE) {
    toast("Rotation lock works on phones only");
    return true;
  }
  (fullscreenOn ? applyOrientation() : rotateWithoutFullscreen()).then((ok) => toast(orient === "auto" ? "Rotation unlocked: follows the phone" : ok ? `Locked to ${orient}` : "This browser won't lock rotation here"));
  return true;
}
// Keeping the lock (1.1.0). Firefox on Android can drop a page's lock while it's full screen (its own
// media handling sets the rotation again, for one), and the app then turned with the phone though
// ROTATE said PORTRAIT or LANDSCAPE. So when the screen turns to the other way than ROTATE asks
// while the app is full screen, the lock is made again. At most once a second, so a browser that
// keeps refusing it isn't asked over and over. Where the lock holds (Chrome) this never comes up.
let relockAt = 0;
function keepLock() {
  const mode = activeOrientation();
  if (!IS_PHONE || mode === "auto" || needsTapForLock) return;
  if (!(document.fullscreenElement || appFull())) return;
  const type = screen.orientation?.type ?? "";
  if (!type || type.startsWith(mode)) return;
  if (Date.now() - relockAt < 1000) return;
  relockAt = Date.now();
  lockNow(mode).catch(() => {}).finally(layout);
}
// ROTATE with Settings > Fullscreen off. Where the browser locks rotation without fullscreen (some
// installed apps), it just locks. Where it needs fullscreen, this ROTATE press goes fullscreen for
// the lock (the Fullscreen setting itself stays off), and turning ROTATE to AUTO leaves the
// fullscreen that ROTATE started. The back gesture also leaves it, which ends the lock until ROTATE
// is pressed again.
let rotateFull = false; // in fullscreen because ROTATE asked for it
async function rotateWithoutFullscreen() {
  if (orient === "auto") {
    await followPhone();
    if (rotateFull && document.fullscreenElement) {
      rotateFull = false;
      try {
        await document.exitFullscreen();
      } catch {
        /* already out */
      }
    }
    layout();
    return true;
  }
  try {
    await lockNow(orient);
    return true;
  } catch {
    // Refused without fullscreen: go fullscreen (the tap still counts), then lock.
    if (document.fullscreenElement || appFull()) return false; // already full screen: the lock itself was refused
    try {
      const el = document.documentElement;
      await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : Promise.resolve(el.webkitRequestFullscreen?.()));
      rotateFull = !!document.fullscreenElement;
      await lockNow(orient);
      return true;
    } catch {
      return false;
    } finally {
      layout();
    }
  }
}
// ---------- fitting the screen ----------
// The app is as tall as the window measured here (100dvh in the CSS is only the fallback). Coming
// back from another tab or app (the Blotter page, a call, the home screen) or going in or out of
// fullscreen, the browser's toolbars can still be sliding when the first event comes, and a height
// taken then could leave the bottom keys partly off the screen. So the height is taken again on
// every way back and once more a little later, when the toolbars have settled. While a typing box
// has focus nothing is changed, so the on-screen keyboard doesn't squeeze the app (the boxes make
// their own room as before).
function typing() {
  const a = document.activeElement;
  return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["range", "checkbox", "radio", "button"].includes(a.type)));
}
// In installed Android fullscreen, Back can temporarily reserve space for
// the system bars. Keep the measured fullscreen height while the screen
// itself is unchanged. A different window, rotation or large resize refits.
let installedAndroid = false, fullSize = null, heldHeight = 0;
function stableHeight(h) {
  heldHeight = 0;
  if (!installedAndroid) return h;
  const {width, height} = screen;
  if (fullSize && fullSize.width === width && fullSize.height === height &&
      fullSize.windowWidth === innerWidth && h < fullSize.appHeight && fullSize.appHeight - h <= 128) {
    heldHeight = fullSize.appHeight;
    return heldHeight;
  }
  // Never stretch a smaller window to the physical screen dimensions.
  fullSize = Math.abs(innerWidth - width) <= 2 && Math.abs(h - height) <= 2
    ? {width, height, windowWidth:innerWidth, appHeight:h} : null;
  return h;
}

function fitHeight() {
  if (typing()) return;
  const vv = window.visualViewport;
  let h = innerHeight;
  // Not zoomed in: the visual viewport is the truest height, and it's never stale when innerHeight is.
  if (vv && Math.abs(vv.scale - 1) < 0.01 && vv.height > 0) h = Math.min(h, vv.height);
  h = Math.round(h);
  if (h <= 0) return;
  const visibleHeight = h;
  h = stableHeight(h);
  document.documentElement.style.setProperty("--bars-height", (h - visibleHeight) + "px");
  document.documentElement.classList.toggle("system-bars-overlay", !!heldHeight);
  document.documentElement.style.setProperty("--app-h", `${h}px`);
  // The page itself never scrolls; a scroll left over from the toolbars would push the keys down.
  if (scrollX || scrollY) scrollTo(0, 0);
}
let refitTimers = [];
function remeasure() {
  fitHeight();
  layout();
  refitTimers.forEach(clearTimeout);
  refitTimers = [250, 800, 1600].map((ms) =>
    setTimeout(() => {
      fitHeight();
      layout();
    }, ms)
  );
}

// What ran here as app.js loaded, in the same order; app.js calls it at the same point.
function initLayout() {
  installedAndroid = /Android/i.test(navigator.userAgent) && appFull();
  // Installed Android launches in portrait even if the previous session
  // ended in landscape. Browser tabs keep their saved ROTATE preference.
  orient = installedAndroid ? "portrait" : pref.get("orient2", "portrait");
  if (installedAndroid && history.state?.lcdOnly) history.replaceState(null, "");
  // Fullscreen and the rotation lock are for phones only, never a desktop browser.
  IS_PHONE = navigator.userAgentData?.mobile ?? /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  // iPhone / iPad (an iPad's Safari says "Macintosh", but has a touch screen). iOS has no rotation lock
  // for web pages, and on iPhone no fullscreen for the page: those are left out there, with a note.
  IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  document.body.classList.toggle("ios", IS_IOS);
  // Whether this browser can put the page in fullscreen at all (Android: yes; iPhone: no).
  CAN_FULL = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  // Menu > Fullscreen (phones, saved): on, a tap goes fullscreen (and back, after leaving it); off,
  // taps never do, and only the rotation lock is tried (installed apps allow it without fullscreen).
  fullscreenOn = pref.get("fullscreen", true) && CAN_FULL; // the saved choice is left as it is
  needsTapForLock = IS_PHONE;
  dropAuto();
  // Desktop: the divider between the scanner and the right-hand panel sizes the display and keys.
  // scanPref is the size picked (1 = handheld size; null = automatic: 1x, the same as the rest of the app).
  // It's kept within what fits: at least 1x so it stays readable, and no larger than lets every key
  // stay on screen and leaves the right-hand panel 480px of room. --scan-k scales the display and keys
  // on top of the app's zoom.
  // Always start with the keypad accessible, including after a settings restore.
  $("hideKeys").checked = false;
  $("displayPosition").value = "left";
  try {
    localStorage.removeItem("ts.hideKeys");
    localStorage.removeItem("ts.displayPosition");
  } catch {}
  {
    const split = $("deskSplit");
    let drag = null;
    split.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const height = $("lcd").getBoundingClientRect().height + $("soundAsk").getBoundingClientRect().height;
      drag = { start: stacked ? ev.clientY : ev.clientX, s: scanNow, unit: stacked ? height / scanNow : 440 };
      split.setPointerCapture(ev.pointerId);
      split.classList.add("dragging");
      document.body.classList.add("split-dragging");
    });
    split.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      const pos = stacked ? ev.clientY : ev.clientX;
      setScan(drag.s + (pos - drag.start) / drag.unit, false);
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      split.classList.remove("dragging");
      document.body.classList.remove("split-dragging");
      setScan(scanPref, true);
    };
    split.addEventListener("pointerup", end);
    split.addEventListener("pointercancel", end);
    split.addEventListener("lostpointercapture", end);
    split.addEventListener("dblclick", () => setScan(null, true)); // back to the automatic size
    split.addEventListener("keydown", (ev) => {
      const step = { ArrowLeft: -0.05, ArrowDown: stacked ? 0.05 : -0.05, ArrowRight: 0.05, ArrowUp: stacked ? -0.05 : 0.05 }[ev.key];
      if (step) setScan(scanNow + step, true);
      else if (ev.key === "Home") setScan(1, true);
      else if (ev.key === "End") setScan(99, true);
      else if (ev.key === "Enter" || ev.key === "Delete" || ev.key === "Backspace") setScan(null, true);
      else return;
      ev.preventDefault();
    });
  }
  // The manifest covers launch. Also request the lock directly for existing
  // installations and when returning from the background. Never request
  // browser fullscreen here. If denied, firstTouch retries on a user gesture.
  function lockInstalled() {
    if (!installedAndroid || document.hidden || !screen.orientation?.lock) return;
    const mode = activeOrientation();
    needsTapForLock = true;
    screen.orientation.lock(mode).then(() => {
      if (activeOrientation() === mode) needsTapForLock = false;
    }).catch(() => {});
  }
  lockInstalled();
  screen.orientation?.addEventListener?.("change", keepLock);
  // Sheet close handlers consume popstate. Recheck the underlying view after they run.
  addEventListener("popstate", () => {
    leavingDisplay = false;
    const wasExpanded = document.body.classList.contains("lcd-only");
    if (wasExpanded && !history.state?.lcdOnly) restoreOrientation();
    if (history.state?.lcdOnly || wasExpanded) requestAnimationFrame(layout);
  }, true);
  addEventListener("resize", remeasure);
  screen.orientation?.addEventListener?.("change", remeasure);
  window.visualViewport?.addEventListener("resize", () => {
    if (!typing()) remeasure();
  });
  addEventListener("focus", remeasure);
  addEventListener("pageshow", remeasure);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      lockInstalled();
      remeasure();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    // Leaving fullscreen (back gesture, switching apps) ends the lock: make it again on the next tap.
    if (!document.fullscreenElement && IS_PHONE && fullscreenOn) needsTapForLock = true;
    if (!document.fullscreenElement) {
      rotateFull = false;
      // Android may consume Back to leave browser fullscreen instead of firing popstate.
      // Pop only the top entry, so an open sheet closes before the expanded display.
      if (!document.hidden && history.state?.lcdOnly) leaveDisplay();
    }
    remeasure();
  });
  document.addEventListener("webkitfullscreenchange", remeasure);
  // Firefox on Android, full screen, turned to landscape: its resize and orientation events can come
  // before the window has its new size, and none comes after, so the app kept the portrait layout in
  // a landscape window and the keys sat over the display (1.1.0). The page's own size changing is
  // watched as well, whatever the events say, and so is the orientation media query.
  if (window.ResizeObserver) {
    let seen = "";
    new ResizeObserver(() => {
      const now = `${document.documentElement.clientWidth}x${document.documentElement.clientHeight}`;
      if (now === seen) return;
      seen = now;
      remeasure();
    }).observe(document.documentElement);
  }
  matchMedia("(orientation: landscape)").addEventListener?.("change", remeasure);
  // A typing box closing: the keyboard is going away, so measure once it has.
  document.addEventListener("focusout", (ev) => {
    const t = ev.target;
    if (t?.tagName === "TEXTAREA" || (t?.tagName === "INPUT" && !["range", "checkbox", "radio", "button"].includes(t.type))) setTimeout(() => !typing() && remeasure(), 300);
  });
}

// For app.js, which can't assign to this file's variables.
function setFullscreenOn(v) {
  return (fullscreenOn = v);
}
function setNeedsTapForLock(v) {
  return (needsTapForLock = v);
}

export {
  appFull, applyOrientation, expandDisplay, leaveDisplay, CAN_FULL, cycleOrientation, dockSearch, dropAuto, fitHeight,
  followPhone, fullscreenOn, initLayout, IS_IOS, IS_PHONE, layout, lockNow, needsTapForLock,
  orient, remeasure, setFullscreenOn, setNeedsTapForLock
};
