// La app sin conexión (F12d, T4 y T6a). Lo usa public/sw.js con importScripts y lo prueba src/lib/pwa/sw-offline.test.ts.
// Es UN archivo HTML con todo adentro (scripts/sin-conexion/compilar.mjs), idéntico para todos y sin datos: por eso no puede
// quedar guardado por mitades. Su dirección lleva la huella del contenido y la caché se llama igual: una versión nueva se
// guarda entera ANTES de que el service worker nuevo tome el lugar del viejo; si no se puede, sigue el viejo con lo suyo.
// REGLA: lo del mundo NO pasa por acá. Lo que cada persona eligió guardar está en IndexedDB (src/lib/offline).
(function (root) {
  var PREFIX = "wiki-shell-";

  // «/sin-conexion/<huella>.html» → «wiki-shell-<huella>»
  function shellCache(appUrl) {
    return PREFIX + appUrl.replace(/^.*\/|\.html$/g, "");
  }

  // Abrir una página (no un <audio>, no un fetch de datos): solo ahí tiene sentido mostrar la app sin conexión.
  function isNavigation(request) {
    return request.mode === "navigate" && request.method === "GET";
  }

  // Al instalarse el worker. Si falla, LANZA: el navegador descarta el worker nuevo, sigue el anterior con su versión
  // guardada, y se reintenta en la próxima visita.
  async function precacheOffline(cachesApi, appUrl) {
    var cache = await cachesApi.open(shellCache(appUrl));
    await cache.add(appUrl);
  }

  // Con red, la respuesta del servidor tal cual (aunque sea 404, 500 o una redirección). Solo si el fetch LANZA
  // (no hay internet) se devuelve la app guardada.
  async function fetchWithOfflineFallback(request, fetchFn, cachesApi, appUrl) {
    try {
      return await fetchFn(request);
    } catch {
      var cache = await cachesApi.open(shellCache(appUrl));
      return (await cache.match(appUrl)) || Response.error();
    }
  }

  // Las de versiones anteriores (se borran al activarse la nueva, que ya guardó la suya). Las de audio no se tocan acá.
  function staleShellCaches(names, appUrl) {
    return names.filter(function (name) {
      return name.indexOf(PREFIX) === 0 && name !== shellCache(appUrl);
    });
  }

  var exported = {
    shellCache: shellCache,
    isNavigation: isNavigation,
    precacheOffline: precacheOffline,
    fetchWithOfflineFallback: fetchWithOfflineFallback,
    staleShellCaches: staleShellCaches,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else for (var name in exported) root[name] = exported[name];
})(typeof self !== "undefined" ? self : this);
