// Shared with the standalone Codes tab. Keep this module independent of scanner startup.
export const pref = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`ts.${k}`);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`ts.${k}`, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  },
};

// A press held 0.6 s on `sel` inside `box` calls onHold(element). Sliding (scrolling) isn't a
// hold, and the release after a hold taps nothing. Firefox on Android ends the touch at its own
// long-press point and sends "contextmenu": that counts as the hold too.
export function onHold(box, sel, fn, scroller = null) {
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

export function savedOrder(key, ids) {
  return applySavedOrder(pref.get(key, []), ids);
}
export function applySavedOrder(saved, ids) {
  const remaining = new Set(ids);
  const first = Array.isArray(saved) ? saved.filter(id => remaining.delete(id)) : [];
  return first.concat([...remaining]);
}

// Durations are elapsed seconds, independent of time zone and daylight saving.
export function duration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  if (s < 3600) return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const clock = [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  return Math.floor(s / 86400) + ":" + clock.map(n => String(n).padStart(2, "0")).join(":");
}
