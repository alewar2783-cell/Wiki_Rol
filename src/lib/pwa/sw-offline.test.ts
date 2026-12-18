import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// public/sw-offline.js lo usa el service worker (importScripts) y lo prueba este archivo (CommonJS).
const {
  OFFLINE_URL,
  SHELL_CACHE,
  isNavigation,
  precacheOffline,
  fetchWithOfflineFallback,
  staleShellCaches,
} = createRequire(import.meta.url)("../../../public/sw-offline.js") as {
  OFFLINE_URL: string;
  SHELL_CACHE: string;
  isNavigation: (request: { mode: string; method: string }) => boolean;
  precacheOffline: (cachesApi: CacheStorage) => Promise<void>;
  fetchWithOfflineFallback: (
    request: Request,
    fetchFn: typeof fetch,
    cachesApi: CacheStorage,
  ) => Promise<Response>;
  staleShellCaches: (names: string[]) => string[];
};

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
          return url === OFFLINE_URL ? options.stored : undefined;
        },
      };
    },
  } as unknown as CacheStorage;
  return { cachesApi, opened, added };
}

const request = new Request("https://wiki.test/panel");

describe("constantes", () => {
  it("la única página guardada es la de sin conexión, en la caché del shell", () => {
    expect(OFFLINE_URL).toBe("/sin-conexion.html");
    expect(SHELL_CACHE).toBe("wiki-shell-v1");
  });
});

describe("isNavigation", () => {
  it("solo es navegación el GET con mode navigate", () => {
    expect(isNavigation({ mode: "navigate", method: "GET" })).toBe(true);
    expect(isNavigation({ mode: "no-cors", method: "GET" })).toBe(false); // un <audio>
    expect(isNavigation({ mode: "cors", method: "GET" })).toBe(false);
    expect(isNavigation({ mode: "navigate", method: "POST" })).toBe(false);
  });
});

describe("precacheOffline", () => {
  it("guarda solo /sin-conexion.html y solo en la caché del shell", async () => {
    const { cachesApi, opened, added } = fakeCaches();
    await precacheOffline(cachesApi);
    expect(opened).toEqual(["wiki-shell-v1"]);
    expect(added).toEqual(["/sin-conexion.html"]);
  });

  it("si no se puede guardar, no lanza (la instalación del worker no depende de esto)", async () => {
    const { cachesApi } = fakeCaches({ addFails: true });
    await expect(precacheOffline(cachesApi)).resolves.toBeUndefined();
  });
});

describe("fetchWithOfflineFallback", () => {
  it("con red devuelve la respuesta del servidor", async () => {
    const { cachesApi, opened } = fakeCaches();
    const ok = new Response("ok", { status: 200 });
    const result = await fetchWithOfflineFallback(request, async () => ok, cachesApi);
    expect(result).toBe(ok);
    expect(opened).toEqual([]);
  });

  it("una respuesta HTTP (404, 500, redirección) pasa tal cual, sin tocar la caché", async () => {
    for (const response of [
      new Response("no", { status: 404 }),
      new Response("mal", { status: 500 }),
      Response.redirect("https://wiki.test/panel", 302),
    ]) {
      const { cachesApi, opened } = fakeCaches({ stored: new Response("offline") });
      const result = await fetchWithOfflineFallback(request, async () => response, cachesApi);
      expect(result).toBe(response);
      expect(opened).toEqual([]);
    }
  });

  it("sin red devuelve la pantalla guardada", async () => {
    const stored = new Response("offline");
    const { cachesApi } = fakeCaches({ stored });
    const result = await fetchWithOfflineFallback(
      request,
      async () => {
        throw new TypeError("Failed to fetch");
      },
      cachesApi,
    );
    expect(result).toBe(stored);
  });

  it("sin red y sin nada guardado devuelve un error de red", async () => {
    const { cachesApi } = fakeCaches();
    const result = await fetchWithOfflineFallback(
      request,
      async () => {
        throw new TypeError("Failed to fetch");
      },
      cachesApi,
    );
    expect(result.type).toBe("error");
  });
});

describe("staleShellCaches", () => {
  it("devuelve las cachés del shell viejas y nunca las de audio", () => {
    expect(staleShellCaches(["wiki-shell-v0", "wiki-shell-v1", "wiki-audio-v1", "otra"])).toEqual([
      "wiki-shell-v0",
    ]);
  });
});

describe("public/sin-conexion.html", () => {
  const html = readFileSync("public/sin-conexion.html", "utf8");

  it("avisa y deja reintentar", () => {
    expect(html).toContain("<style");
    expect(html).toContain("Sin conexión");
    expect(html).toContain("Reintentar");
  });

  it("es autosuficiente: sin scripts, estilos ni recursos de afuera", () => {
    expect(html).not.toMatch(/<script[^>]+src=|<link\b|https?:\/\/|\/_next\//i);
  });
});
