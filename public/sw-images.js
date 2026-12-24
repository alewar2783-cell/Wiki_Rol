// Las imágenes de Storage, una sola vez por dispositivo (lo usa public/sw.js con importScripts y lo prueba
// src/lib/images/sw-images.test.ts). La dirección firmada cambia en cada pedido, así que el navegador las bajaba de nuevo en
// cada página. Acá se guardan por su ruta, sin la firma: un archivo nunca cambia de contenido (una imagen nueva es otro id).
// El permiso lo sigue dando el servidor: quien no puede ver la imagen no recibe su dirección. Una firma vencida no se
// responde de lo guardado: va a la red, como siempre. Al cerrar sesión se vacía (src/lib/audio/clear-audio-data.ts).
(function (root) {
  var IMAGE_CACHE = "wiki-imagenes-v1";
  var MAX_IMAGES = 300;
  var SIGNED_PATH = /^\/storage\/v1\/object\/sign\/world-assets\/[0-9a-f-]{36}\/[^/]+$/i;

  // Cuándo vence la firma, en milisegundos. 0: no se entiende
  function expiry(token) {
    try {
      var payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return Number(JSON.parse(atob(payload)).exp) * 1000 || 0;
    } catch {
      return 0;
    }
  }

  // Con qué clave se guarda este pedido. null: no es una imagen firmada vigente y pasa de largo
  function imageKey(request, now) {
    if (request.method !== "GET" || request.destination !== "image") return null;
    var url = new URL(request.url);
    if (!SIGNED_PATH.test(url.pathname)) return null;
    if (expiry(url.searchParams.get("token") || "") <= now) return null;
    return url.origin + url.pathname;
  }

  async function keep(cache, key, response) {
    try {
      await cache.put(key, response);
      var keys = await cache.keys(); // en orden de guardado: se borran las más viejas
      for (var i = 0; i < keys.length - MAX_IMAGES; i += 1) await cache.delete(keys[i]);
    } catch {
      // descarga cortada o sin espacio: se vuelve a bajar la próxima vez
    }
  }

  // Cualquier problema con lo guardado termina en el pedido original: una imagen nunca se pierde por esto
  async function serveImage(event, key, caches, fetch) {
    var cache = null;
    try {
      cache = await caches.open(IMAGE_CACHE);
      var saved = await cache.match(key);
      if (saved) return saved;
    } catch {
      cache = null;
    }
    if (!cache) return fetch(event.request);
    var response;
    try {
      // Con CORS para poder saber si salió bien: una respuesta opaca no lo dice y ocupa de más
      response = await fetch(event.request.url, { mode: "cors", credentials: "omit" });
    } catch {
      return fetch(event.request);
    }
    if (response.status === 200) event.waitUntil(keep(cache, key, response.clone()));
    return response;
  }

  var exported = { IMAGE_CACHE: IMAGE_CACHE, imageKey: imageKey, serveImage: serveImage };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else Object.assign(root, exported);
})(typeof self !== "undefined" ? self : this);
