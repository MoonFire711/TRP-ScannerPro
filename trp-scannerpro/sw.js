// TRP ScannerPro service worker. Runs only when the app is opened over https://.
// Keeps the app's own files so it opens without a network; always tries the network
// first so a new version is picked up. Recordings, the recorder's API, scannerpro-backup.json, scannerpro-backup.txt and radio-codes.txt are never cached.
const CACHE = "trp-scannerpro-v1.7.5-11";
const SHELL = ["./", "index.html", "sleep.html", "codes.html", "ui-helpers.js?v=1.7.5-11", "style.css?v=1.7.5-11", "app.js?v=1.7.5-11", "radio.js?v=1.7.5-11", "transcripts.js?v=1.7.5-11", "search.js?v=1.7.5-11", "talkgroup-filter.js?v=1.7.5-11", "downloads.js?v=1.7.5-11", "recording.js?v=1.7.5-11", "silent-scan.js?v=1.7.5-11", "layout.js?v=1.7.5-11", "lists.js?v=1.7.5-11", "settings.js?v=1.7.5-11", "performance.js?v=1.7.5-11", "details.js?v=1.7.5-11", "codes.js?v=1.7.5-11", "signals.js?v=1.7.5-11", "signal-matches.js?v=1.7.5-11", "signal-diagnostics.js?v=1.7.5-11", "engine.js?v=1.7.5-11", "playback-controls.js?v=1.7.5-11", "player.js?v=1.7.5-11", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "/api/client.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/calls/") || (url.pathname.startsWith("/api/") && url.pathname !== "/api/client.js")) return;
  if (url.pathname.endsWith("/scannerpro-backup.json") || url.pathname.endsWith("/scannerpro-backup.txt") || url.pathname.endsWith("/radio-codes.txt")) return; // an optional file of the owner's own: always from the server, never kept
  // Ask the server every time (no-cache), so a stale copy in the browser's own cache can't win.
  const req = e.request.mode === "navigate" ? e.request : new Request(e.request, { cache: "no-cache" });
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
