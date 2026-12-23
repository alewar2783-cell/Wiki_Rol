// La pantalla de «sin conexión» (F12d, NFR-04b). Lo usa public/sw.js con importScripts y lo prueba
// src/lib/pwa/sw-offline.test.ts. REGLA: el service worker solo guarda /sin-conexion.html y su script, idénticos para todos
// y sin datos. Las páginas del mundo NO pasan por acá: quien prende «Guardar páginas para leer sin internet» (T4, apagado
// por defecto) tiene copias de lectura en IndexedDB, que maneja src/lib/offline y se borran al cerrar sesión.
// Al cambiar cualquiera de los dos archivos hay que subir la versión de SHELL_CACHE.
(function (root) {
  var OFFLINE_URL = "/sin-conexion.html";
  var OFFLINE_SCRIPT = "/sin-conexion.js";
  var SHELL_CACHE = "wiki-shell-v2";

  // Abrir una página (no un <audio>, no un fetch de datos): solo ahí tiene sentido mostrar la pantalla de sin conexión.
  function isNavigation(request) {
    return request.mode === "navigate" && request.method === "GET";
  }

  // Al instalarse el worker. Si no se puede guardar, no pasa nada: el audio y los mapas no dependen de esto.
  async function precacheOffline(cachesApi) {
    try {
      var cache = await cachesApi.open(SHELL_CACHE);
      await cache.addAll([OFFLINE_URL, OFFLINE_SCRIPT]); // los dos o ninguno
    } catch {
      // sin red al instalar: se reintenta en la próxima versión del worker
    }
  }

  // Con red, la respuesta del servidor tal cual (aunque sea 404, 500 o una redirección). Solo si el fetch LANZA
  // (no hay internet) se devuelve la pantalla guardada, o su script si es lo que se pidió.
  async function fetchWithOfflineFallback(request, fetchFn, cachesApi, saved) {
    try {
      return await fetchFn(request);
    } catch {
      var cache = await cachesApi.open(SHELL_CACHE);
      return (await cache.match(saved || OFFLINE_URL)) || Response.error();
    }
  }

  // Cachés del shell de versiones anteriores (se borran al activarse). Las de audio no se tocan acá.
  function staleShellCaches(names) {
    return names.filter(function (name) {
      return name.indexOf("wiki-shell-") === 0 && name !== SHELL_CACHE;
    });
  }

  var exported = {
    OFFLINE_URL: OFFLINE_URL,
    OFFLINE_SCRIPT: OFFLINE_SCRIPT,
    SHELL_CACHE: SHELL_CACHE,
    isNavigation: isNavigation,
    precacheOffline: precacheOffline,
    fetchWithOfflineFallback: fetchWithOfflineFallback,
    staleShellCaches: staleShellCaches,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else {
    root.OFFLINE_URL = OFFLINE_URL;
    root.OFFLINE_SCRIPT = OFFLINE_SCRIPT;
    root.SHELL_CACHE = SHELL_CACHE;
    root.isNavigation = isNavigation;
    root.precacheOffline = precacheOffline;
    root.fetchWithOfflineFallback = fetchWithOfflineFallback;
    root.staleShellCaches = staleShellCaches;
  }
})(typeof self !== "undefined" ? self : this);
