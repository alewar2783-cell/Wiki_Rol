import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { IMAGE_CACHE_NAME } from "@/lib/audio/clear-audio-data";

// public/sw-images.js lo usa el service worker (importScripts) y lo prueba este archivo (CommonJS).
type Req = { method: string; destination: string; url: string };
type FakeEvent = { request: Req; waitUntil: (work: Promise<unknown>) => void };
const { IMAGE_CACHE, imageKey, serveImage } = createRequire(import.meta.url)(
  "../../../public/sw-images.js",
) as {
  IMAGE_CACHE: string;
  imageKey: (request: Req, now: number) => string | null;
  serveImage: (event: FakeEvent, key: string, caches: unknown, fetch: unknown) => Promise<Response>;
};

const WORLD = "e1d00000-0000-4000-8000-000000000001";
const BASE = `https://datos.test/storage/v1/object/sign/world-assets/${WORLD}`;
const NOW = 1_000_000_000_000;
const token = (exp: number, extra = "") =>
  `a.${Buffer.from(JSON.stringify({ exp: exp / 1000, extra })).toString("base64url")}.b`;
const image = (url: string, over: Partial<Req> = {}): Req => ({
  method: "GET",
  destination: "image",
  url,
  ...over,
});

describe("imageKey", () => {
  it("la misma imagen con otra firma tiene la misma clave", () => {
    const one = imageKey(image(`${BASE}/foto.webp?token=${token(NOW + 1000, "ñ?>")}`), NOW);
    const two = imageKey(image(`${BASE}/foto.webp?token=${token(NOW + 9000)}`), NOW);
    expect(one).toBe(`${BASE}/foto.webp`);
    expect(two).toBe(one);
  });

  it("la miniatura y la imagen completa se guardan aparte", () => {
    const query = `?token=${token(NOW + 1000)}`;
    expect(imageKey(image(`${BASE}/foto_thumb.webp${query}`), NOW)).not.toBe(
      imageKey(image(`${BASE}/foto.webp${query}`), NOW),
    );
  });

  it("una firma vencida, rota o ausente va siempre a la red", () => {
    for (const query of [`?token=${token(NOW)}`, "?token=x", "?token=a.b.c", ""]) {
      expect(imageKey(image(`${BASE}/foto.webp${query}`), NOW)).toBeNull();
    }
  });

  it("lo que no es una imagen de un mundo pasa de largo", () => {
    const query = `?token=${token(NOW + 1000)}`;
    expect(imageKey(image(`${BASE}/a.mp3${query}`, { destination: "audio" }), NOW)).toBeNull();
    expect(imageKey(image(`${BASE}/foto.webp${query}`, { destination: "" }), NOW)).toBeNull();
    expect(imageKey(image(`${BASE}/foto.webp${query}`, { method: "HEAD" }), NOW)).toBeNull();
    expect(imageKey(image(`https://otra.test/foto.webp${query}`), NOW)).toBeNull();
  });
});

describe("serveImage", () => {
  const KEY = `${BASE}/foto.webp`;

  function setup(open?: () => Promise<never>) {
    const saved = new Map<string, Response>();
    const cache = {
      match: async (key: string) => saved.get(key)?.clone(),
      put: async (key: string, response: Response) => void saved.set(key, response),
      keys: async () => [...saved.keys()],
      delete: async (key: string) => saved.delete(key),
    };
    const pending: Promise<unknown>[] = [];
    const event: FakeEvent = {
      request: image(`${KEY}?token=${token(NOW + 1000)}`),
      waitUntil: (work) => void pending.push(work),
    };
    return { saved, event, caches: { open: open ?? (async () => cache) }, pending };
  }

  it("la baja una vez y después la responde de lo guardado", async () => {
    const { event, caches, pending } = setup();
    const fetch = vi.fn(async () => new Response("foto"));
    expect(await (await serveImage(event, KEY, caches, fetch)).text()).toBe("foto");
    await Promise.all(pending);
    expect(await (await serveImage(event, KEY, caches, fetch)).text()).toBe("foto");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("un error de Storage no se guarda", async () => {
    const { event, caches, saved, pending } = setup();
    const response = await serveImage(
      event,
      KEY,
      caches,
      async () => new Response("", { status: 400 }),
    );
    await Promise.all(pending);
    expect(response.status).toBe(400);
    expect(saved.size).toBe(0);
  });

  it("sin caché, o si falla el pedido con CORS, usa el pedido original", async () => {
    const broken = setup(async () => {
      throw new Error("bloqueada");
    });
    const fetch = vi.fn(async () => new Response("foto"));
    await serveImage(broken.event, KEY, broken.caches, fetch);
    expect(fetch).toHaveBeenCalledWith(broken.event.request);

    const { event, caches } = setup();
    const flaky = vi.fn(async (request: unknown) => {
      if (typeof request === "string") throw new TypeError("CORS");
      return new Response("foto");
    });
    expect(await (await serveImage(event, KEY, caches, flaky)).text()).toBe("foto");
  });

  it("al pasar el tope borra las más viejas", async () => {
    const { event, caches, saved, pending } = setup();
    for (let i = 0; i < 300; i += 1) saved.set(`vieja-${i}`, new Response(""));
    await serveImage(event, KEY, caches, async () => new Response("foto"));
    await Promise.all(pending);
    expect(saved.size).toBe(300);
    expect(saved.has("vieja-0")).toBe(false);
    expect(saved.has(KEY)).toBe(true);
  });
});

it("al cerrar sesión se borra la misma caché que usa el service worker", () => {
  expect(IMAGE_CACHE_NAME).toBe(IMAGE_CACHE);
});
