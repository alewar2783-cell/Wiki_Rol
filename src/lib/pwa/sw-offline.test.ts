import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";

// public/sw-offline.js lo usa el service worker (importScripts) y lo prueba este archivo (CommonJS). Que una versión nueva se
// guarde entera o no se guarde lo prueba un navegador de verdad: e2e/offline-version.spec.ts.
const { shellCache, isNavigation, precacheOffline, fetchWithOfflineFallback, staleShellCaches } =
  createRequire(import.meta.url)("../../../public/sw-offline.js") as {
    shellCache: (appUrl: string) => string;
    isNavigation: (request: { mode: string; method: string }) => boolean;
    precacheOffline: (cachesApi: CacheStorage, appUrl: string) => Promise<void>;
    fetchWithOfflineFallback: (
      request: Request,
      fetchFn: typeof fetch,
      cachesApi: CacheStorage,
      appUrl: string,
    ) => Promise<Response>;
    staleShellCaches: (names: string[], appUrl: string) => string[];
  };

const APP = "/sin-conexion/abc123.html";

/** Un CacheStorage mínimo en memoria que registra qué se abrió y qué se pidió guardar. */
function fakeCaches(options: { stored?: Response; addFails?: boolean } = {}) {
  const opened: string[] = [];
  const added: string[] = [];
  const cachesApi = {
    async open(name: string) {
      opened.push(name);
      return {
        async add(url: string) {
          if (options.addFails) throw new TypeError("sin red");
          added.push(url);
        },
        async match(url: string) {
          return url === APP ? options.stored : undefined;
        },
      };
    },
  } as unknown as CacheStorage;
  return { cachesApi, opened, added };
}

const request = new Request("https://wiki.test/panel");
const offline = async () => {
  throw new TypeError("Failed to fetch");
};

describe("isNavigation", () => {
  it("solo es navegación el GET con mode navigate", () => {
    expect(isNavigation({ mode: "navigate", method: "GET" })).toBe(true);
    expect(isNavigation({ mode: "no-cors", method: "GET" })).toBe(false); // un <audio>
    expect(isNavigation({ mode: "cors", method: "GET" })).toBe(false);
    expect(isNavigation({ mode: "navigate", method: "POST" })).toBe(false);
  });
});

describe("precacheOffline", () => {
  it("guarda un solo archivo, en una caché con el nombre de su versión", async () => {
    const { cachesApi, opened, added } = fakeCaches();
    await precacheOffline(cachesApi, APP);
    expect(shellCache(APP)).toBe("wiki-shell-abc123");
    expect(opened).toEqual(["wiki-shell-abc123"]);
    expect(added).toEqual([APP]);
  });

  it("si no se puede guardar, lanza: el worker nuevo no se instala y sigue el anterior", async () => {
    const { cachesApi } = fakeCaches({ addFails: true });
    await expect(precacheOffline(cachesApi, APP)).rejects.toThrow("sin red");
  });
});

describe("fetchWithOfflineFallback", () => {
  it("una respuesta del servidor (200, 404, 500, redirección) pasa tal cual, sin tocar la caché", async () => {
    for (const response of [
      new Response("ok", { status: 200 }),
      new Response("no", { status: 404 }),
      new Response("mal", { status: 500 }),
      Response.redirect("https://wiki.test/panel", 302),
    ]) {
      const { cachesApi, opened } = fakeCaches({ stored: new Response("offline") });
      const result = await fetchWithOfflineFallback(request, async () => response, cachesApi, APP);
      expect(result).toBe(response);
      expect(opened).toEqual([]);
    }
  });

  it("sin red devuelve la app guardada; si no hay, un error de red", async () => {
    const stored = new Response("offline");
    const { cachesApi } = fakeCaches({ stored });
    expect(await fetchWithOfflineFallback(request, offline, cachesApi, APP)).toBe(stored);
    const empty = fakeCaches().cachesApi;
    expect((await fetchWithOfflineFallback(request, offline, empty, APP)).type).toBe("error");
  });
});

describe("staleShellCaches", () => {
  it("devuelve las cachés del shell viejas y nunca las de audio", () => {
    const names = ["wiki-shell-v2", "wiki-shell-abc123", "wiki-audio-v1", "otra"];
    expect(staleShellCaches(names, APP)).toEqual(["wiki-shell-v2"]);
  });
});

describe("la app compilada", () => {
  let compiled: { html: string; version: string; modules: string[] };
  beforeAll(async () => {
    const { compilar } = await import("../../../scripts/sin-conexion/compilar.mjs");
    compiled = await compilar();
  }, 60_000);

  it("avisa y deja reintentar aunque su programa no llegue a correr", () => {
    const fixed = compiled.html.split("<script")[0];
    expect(fixed).toContain("Sin conexión");
    expect(fixed).toContain("Reintentar");
  });

  it("es autosuficiente: no pide nada de afuera", () => {
    expect(compiled.html).not.toMatch(/<script[^>]*\ssrc=/i);
    expect(compiled.html).not.toMatch(/<link\b|\/_next\//i);
  });

  it("no arrastra lo pesado de la web (los textos generales, zod)", () => {
    const heavy = compiled.modules.filter((id) => /[\\/]i18n[\\/]es\.ts|[\\/]zod[\\/]/.test(id));
    expect(heavy).toEqual([]);
  });
});
