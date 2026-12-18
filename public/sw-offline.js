// La pantalla de «sin conexión» (F12d, NFR-04b). Lo usa public/sw.js con importScripts y lo prueba
// src/lib/pwa/sw-offline.test.ts. REGLA: lo único que se guarda en el dispositivo es /sin-conexion.html, una página
// idéntica para todos y sin datos. Nada del mundo, nada de nadie: por eso no hay nada que borrar al cerrar sesión.
(function (root) {
  var OFFLINE_URL = "/sin-conexion.html";
  var SHELL_CACHE = "wiki-shell-v1";

  // Abrir una página (no un <audio>, no un fetch de datos): solo ahí tiene sentido mostrar la pantalla de sin conexión.
  function isNavigation(request) {
    return request.mode === "navigate" && request.method === "GET";
  }

  // Al instalarse el worker. Si no se puede guardar, no pasa nada: el audio y los mapas no dependen de esto.
  async function precacheOffline(cachesApi) {
    try {
      var cache = await cachesApi.open(SHELL_CACHE);
      await cache.add(OFFLINE_URL);
    } catch {
      // sin red al instalar: se reintenta en la próxima versión del worker
    }
  }

  // Con red, la respuesta del servidor tal cual (aunque sea 404, 500 o una redirección). Solo si el fetch LANZA
  // (no hay internet) se devuelve la pantalla guardada.
  async function fetchWithOfflineFallback(request, fetchFn, cachesApi) {
    try {
      return await fetchFn(request);
    } catch {
      var cache = await cachesApi.open(SHELL_CACHE);
      var saved = await cache.match(OFFLINE_URL);
      return saved || Response.error();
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
    SHELL_CACHE: SHELL_CACHE,
    isNavigation: isNavigation,
    precacheOffline: precacheOffline,
    fetchWithOfflineFallback: fetchWithOfflineFallback,
    staleShellCaches: staleShellCaches,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else {
    root.OFFLINE_URL = OFFLINE_URL;
    root.SHELL_CACHE = SHELL_CACHE;
    root.isNavigation = isNavigation;
    root.precacheOffline = precacheOffline;
    root.fetchWithOfflineFallback = fetchWithOfflineFallback;
    root.staleShellCaches = staleShellCaches;
  }
})(typeof self !== "undefined" ? self : this);
