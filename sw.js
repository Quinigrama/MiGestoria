// Mi Gestoría — funciona sin conexión. Cambiar VERSION en cada publicación.
const VERSION = "mg-2026-12-25-f5d";
const ARCHIVOS = ["./", "index.html", "css/app.css", "js/motor-irpf.js", "js/motor-alquiler.js", "js/minimos.js", "js/lectores.js", "js/datos.js", "js/apartados.js", "js/nube.js", "js/alquileres.js", "js/app.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon-64.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))); self.clients.claim(); });
// Primero la red (para ver siempre lo último), y si no hay conexión, lo guardado
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
