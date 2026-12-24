/* Service worker de audio y mapas (F8a, STRUCTURE §6.1; F8b): cada archivo se descarga UNA vez por dispositivo.

   Atiende solo GET /w/<mundo>/audio/<id> y GET /w/<mundo>/mapa/<id> (la lista de rutas y la clave de caché están en
   public/sw-routes.js). Las URLs firmadas de Storage cambian en cada pedido, así que el navegador no podría reusar
   su caché; esta dirección estable sí. Pero guardar un archivo no puede abrir una puerta: ANTES de servir de la
   caché, el worker le pregunta al servidor si esta sesión tiene permiso (la ruta responde con un redireccionamiento,
   que casi no pesa). Sin permiso la respuesta es 404 y se borra la entrada guardada.
   La miniatura de un mapa (?t=thumb) se guarda aparte de la imagen completa (otra clave de caché).
   El nombre de la caché también está en src/lib/audio/clear-audio-data.ts (al cerrar sesión se vacía). */

// version.js dice cuál es la app sin conexión de esta publicación: al cambiar, el navegador instala este worker de nuevo.
importScripts(
  "/audio-sw-range.js",
  "/sw-routes.js",
  "/sw-images.js",
  "/sw-offline.js",
  "/sin-conexion/version.js",
);

var CACHE = "wiki-audio-v1";
var MAX_ENTRIES = 50;

self.addEventListener("install", function (event) {
  self.skipWaiting();
  // F12d: la app sin conexión (public/sw-offline.js). Lo único que se guarda acá además del audio y los mapas: lo que cada
  // persona eligió leer sin internet no pasa por el service worker.
  event.waitUntil(precacheOffline(caches, self.OFFLINE_APP));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (name) {
              return (
                (name.indexOf("wiki-audio-") === 0 && name !== CACHE) ||
                staleShellCaches([name], self.OFFLINE_APP).length > 0
              );
            })
            .map(function (name) {
              return caches.delete(name);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  // Las imágenes de Storage viven en otro origen (public/sw-images.js)
  var image = imageKey(request, Date.now());
  if (image) {
    event.respondWith(serveImage(event, image, caches, fetch));
    return;
  }
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (CACHED_PATH.test(url.pathname)) {
    event.respondWith(serve(event, request, cacheKey(url.origin, url.pathname, url.search)));
    return;
  }
  // Abrir una página sin internet: la app sin conexión. Con red, todo pasa tal cual (F12d).
  if (isNavigation(request))
    event.respondWith(fetchWithOfflineFallback(request, fetch, caches, self.OFFLINE_APP));
});

async function serve(event, request, key) {
  var cache = await caches.open(CACHE);

  // 1. ¿Hay permiso? La ruta responde con un redireccionamiento si lo hay y con 404 si no.
  var probe;
  try {
    probe = await fetch(key, { redirect: "manual", credentials: "same-origin" });
  } catch {
    return Response.error(); // sin conexión: el permiso no se puede comprobar
  }
  if (probe.type !== "opaqueredirect") {
    await cache.delete(key);
    return probe;
  }

  // 2. Ya está guardado: se sirve de ahí, con soporte de Range para adelantar y retroceder
  var cached = await cache.match(key);
  if (cached) return fromCache(cached, request.headers.get("range"));

  // 3. Primera vez: se baja entero (sin Range), se guarda mientras se reproduce
  var network;
  try {
    network = await fetch(key, { credentials: "same-origin" });
  } catch {
    return Response.error();
  }
  if (network.ok) event.waitUntil(save(cache, key, network.clone()));
  return network;
}

async function save(cache, key, response) {
  try {
    await cache.put(key, response);
    var keys = await cache.keys(); // en orden de guardado: se borran las más viejas
    for (var i = 0; i < keys.length - MAX_ENTRIES; i += 1) await cache.delete(keys[i]);
  } catch {
    // descarga cortada o sin espacio: se vuelve a bajar la próxima vez
  }
}

async function fromCache(response, rangeHeader) {
  var blob = await response.blob();
  var size = blob.size;
  var type = response.headers.get("content-type") || "audio/mpeg";
  var range = self.parseByteRange(rangeHeader, size);
  if (range === null) {
    return new Response(blob, {
      status: 200,
      headers: { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes" },
    });
  }
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  return new Response(blob.slice(range.start, range.end + 1), {
    status: 206,
    headers: {
      "Content-Type": type,
      "Content-Range": "bytes " + range.start + "-" + range.end + "/" + size,
      "Content-Length": String(range.end - range.start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}
