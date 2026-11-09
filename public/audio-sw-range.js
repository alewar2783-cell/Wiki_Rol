// Lee la cabecera `Range` de una petición de audio (la usa el service worker con importScripts y la prueba
// src/lib/audio/sw-range.test.ts). Devuelve:
//   null                       → no hay cabecera Range: se manda el archivo entero
//   { start, end }             → los bytes pedidos (end incluido, recortado al último byte)
//   "invalid"                  → rango mal escrito o fuera del archivo: responder 416
(function (root) {
  function parseByteRange(header, size) {
    if (header === null || header === undefined || header === "") return null;
    var match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
    if (!match || (match[1] === "" && match[2] === "")) return "invalid";
    var start;
    var end;
    if (match[1] === "") {
      // «los últimos N bytes»
      var suffix = Number(match[2]);
      if (suffix === 0) return "invalid";
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
    }
    if (start >= size || start > end) return "invalid";
    return { start: start, end: end };
  }

  if (typeof module !== "undefined" && module.exports)
    module.exports = { parseByteRange: parseByteRange };
  else root.parseByteRange = parseByteRange;
})(typeof self !== "undefined" ? self : this);
