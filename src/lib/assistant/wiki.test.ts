import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WikiLink } from "./storage";
import { LinkLost, wikiClient, WikiDown } from "./wiki";

const old: WikiLink = {
  connectionId: "c",
  clientId: "cliente",
  accessToken: "vieja",
  refreshToken: "r1",
  canPropose: true,
};
let saved: WikiLink;
const store = { read: () => saved, write: (link: WikiLink) => void (saved = link) };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ok = json.bind(null, { result: { content: [{ type: "text", text: "hola" }] } });

beforeEach(() => {
  saved = old;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://base.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publica");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://wiki.test");
  // Un candado de verdad: uno por vez
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal("navigator", {
    locks: { request: (_: string, run: () => Promise<unknown>) => (last = last.then(run, run)) },
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("renueva la llave vencida una sola vez aunque haya dos pedidos juntos", async () => {
  const renewals: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("http://base.test")) {
      renewals.push(String(init.body));
      return json({ access_token: "nueva", refresh_token: "r2" });
    }
    const auth = (init.headers as Record<string, string>).Authorization;
    return auth === "Bearer nueva" ? ok() : json({}, 401);
  });
  const wiki = wikiClient(store);
  const both = await Promise.all([wiki.use("buscar", {}), wiki.use("buscar", {})]);
  expect(both.map((one) => one.text)).toEqual(["hola", "hola"]);
  expect(renewals).toHaveLength(1);
  expect(saved).toMatchObject({ accessToken: "nueva", refreshToken: "r2", connectionId: "c" });
});

it("si la cortaron, hay que volver a permitir; si la wiki falla, no", async () => {
  vi.stubGlobal("fetch", async () => json({}, 401));
  await expect(wikiClient(store).use("buscar", {})).rejects.toBeInstanceOf(LinkLost);
  vi.stubGlobal("fetch", async () => json({}, 503));
  await expect(wikiClient(store).use("buscar", {})).rejects.toBeInstanceOf(WikiDown);
});

it("un pedido mal armado se le cuenta a la IA", async () => {
  vi.stubGlobal("fetch", async () => json({ error: { message: "Invalid arguments: id" } }));
  expect(await wikiClient(store).use("leer_pagina", {})).toEqual({
    text: "Invalid arguments: id",
    isError: true,
  });
});
