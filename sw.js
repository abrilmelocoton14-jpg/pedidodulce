/* Service worker: primero pide a internet (así tus cambios se ven al recargar)
   y, si no hay conexión, usa la copia guardada. Los datos de Supabase no se guardan. */
const CACHE = "pedidodulce-v1";
const ARCHIVOS = [
  "./",
  "index.html",
  "css/estilos.css",
  "manifest.json",
  "iconos/icono-192.png",
  "js/config.js",
  "js/utilidades.js",
  "js/reglas.js",
  "js/datos.js",
  "js/componentes.js",
  "js/pantallas.js",
  "js/app.js",
];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
