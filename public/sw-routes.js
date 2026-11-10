// Qué rutas atiende el service worker y con qué clave guarda cada una (lo usa public/sw.js con importScripts y la
// prueba src/lib/maps/sw-routes.test.ts). Rutas: /w/<mundo>/audio/<id> y /w/<mundo>/mapa/<id>.
(function (root) {
  var CACHED_PATH = /^\/w\/[^/]+\/(audio|mapa)\/[0-9a-f-]{36}$/i;
  var MAP_PATH = /^\/w\/[^/]+\/mapa\//i;

  // Clave de caché: la ruta sin search. Salvo la miniatura de un mapa (?t=thumb), que lleva su propia clave:
  // si no, chocaría con la imagen completa de la misma ruta. Cualquier otro parámetro se ignora.
  function cacheKey(origin, pathname, search) {
    var key = origin + pathname;
    if (search === "?t=thumb" && MAP_PATH.test(pathname)) key += "?t=thumb";
    return key;
  }

  var exported = { CACHED_PATH: CACHED_PATH, cacheKey: cacheKey };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else {
    root.CACHED_PATH = CACHED_PATH;
    root.cacheKey = cacheKey;
  }
})(typeof self !== "undefined" ? self : this);
