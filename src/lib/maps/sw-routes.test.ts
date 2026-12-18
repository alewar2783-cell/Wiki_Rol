import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// public/sw-routes.js lo usa el service worker (importScripts) y lo prueba este archivo (CommonJS).
const { CACHED_PATH, cacheKey } = createRequire(import.meta.url)(
  "../../../public/sw-routes.js",
) as {
  CACHED_PATH: RegExp;
  cacheKey: (origin: string, pathname: string, search: string) => string;
};

const ID = "e1d00000-0000-4000-8000-000000000f91";
const ORIGIN = "https://wiki.test";

describe("CACHED_PATH", () => {
  it("acepta las rutas de audio y de mapa", () => {
    expect(CACHED_PATH.test(`/w/eldoria/audio/${ID}`)).toBe(true);
    expect(CACHED_PATH.test(`/w/eldoria/mapa/${ID}`)).toBe(true);
    expect(CACHED_PATH.test(`/w/eldoria/mapa/${ID.toUpperCase()}`)).toBe(true);
  });

  it("rechaza cualquier otra ruta", () => {
    for (const path of [
      `/w/eldoria/imagen/${ID}`,
      `/w/eldoria/mapas/${ID}`,
      `/w/eldoria/mapa/${ID}/extra`,
      `/w/eldoria/mapa/abc`,
      `/w/eldoria/mapa/`,
      `/w/a/b/mapa/${ID}`,
      `/x/eldoria/mapa/${ID}`,
      `/w/eldoria/audio/${ID}.mp3`,
    ]) {
      expect(CACHED_PATH.test(path)).toBe(false);
    }
  });
});

describe("cacheKey", () => {
  it("el audio y la imagen completa de un mapa usan la ruta sin search", () => {
    expect(cacheKey(ORIGIN, `/w/eldoria/audio/${ID}`, "")).toBe(`${ORIGIN}/w/eldoria/audio/${ID}`);
    expect(cacheKey(ORIGIN, `/w/eldoria/mapa/${ID}`, "")).toBe(`${ORIGIN}/w/eldoria/mapa/${ID}`);
  });

  it("la miniatura de un mapa (?t=thumb) tiene su propia clave", () => {
    const full = cacheKey(ORIGIN, `/w/eldoria/mapa/${ID}`, "");
    const thumb = cacheKey(ORIGIN, `/w/eldoria/mapa/${ID}`, "?t=thumb");
    expect(thumb).toBe(`${ORIGIN}/w/eldoria/mapa/${ID}?t=thumb`);
    expect(thumb).not.toBe(full);
  });

  it("otros parámetros se ignoran (no multiplican entradas) y ?t=thumb solo cuenta en mapas", () => {
    expect(cacheKey(ORIGIN, `/w/eldoria/mapa/${ID}`, "?t=otra")).toBe(
      `${ORIGIN}/w/eldoria/mapa/${ID}`,
    );
    expect(cacheKey(ORIGIN, `/w/eldoria/mapa/${ID}`, "?x=1&t=thumb")).toBe(
      `${ORIGIN}/w/eldoria/mapa/${ID}`,
    );
    expect(cacheKey(ORIGIN, `/w/eldoria/audio/${ID}`, "?t=thumb")).toBe(
      `${ORIGIN}/w/eldoria/audio/${ID}`,
    );
  });
});

describe("public/sw.js", () => {
  const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

  it("carga las rutas compartidas y usa la sonda de permiso sin seguir redirecciones", () => {
    expect(source).toContain(
      'importScripts("/audio-sw-range.js", "/sw-routes.js", "/sw-offline.js")',
    );
    expect(source).toContain("CACHED_PATH.test(url.pathname)");
    expect(source).toContain("cacheKey(url.origin, url.pathname, url.search)");
    expect(source).toContain('redirect: "manual"');
  });
});
