import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, type Page, test } from "@playwright/test";

// La app sin conexión al publicar versiones nuevas (T6a): se reemplaza entera o sigue la anterior, nunca por mitades.
// Usa un servidor propio con los archivos de public/, para poder «publicar» en el medio. No usa la base.

const APP = "public/sin-conexion";
const compiled = readFileSync(
  `${APP}/${readdirSync(APP).find((name) => name.endsWith(".html"))}`,
  "utf8",
);

type Release = { html: string; version: string; broken?: "missing" | "cut" };
const release = (name: string, broken?: Release["broken"]): Release => {
  const html = compiled.replace("</head>", `<meta name="publicacion" content="${name}" /></head>`);
  return { html, version: createHash("sha256").update(html).digest("hex").slice(0, 12), broken };
};

let live: Release;
let server: Server;
let origin: string;

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    const js = { "content-type": "text/javascript", "cache-control": "no-cache" };
    const html = { "content-type": "text/html; charset=utf-8" };
    if (path === "/sin-conexion/version.js")
      return response
        .writeHead(200, js)
        .end(`self.OFFLINE_APP = "/sin-conexion/${live.version}.html";`);
    if (path === `/sin-conexion/${live.version}.html`) {
      if (live.broken === "missing") return response.writeHead(404).end();
      if (live.broken === "cut") {
        // Se corta la conexión con el archivo a medio bajar
        response.writeHead(200, { ...html, "content-length": Buffer.byteLength(live.html) });
        return response.write(live.html.slice(0, 5_000), () => response.destroy());
      }
      return response.writeHead(200, html).end(live.html);
    }
    if (/^\/[\w-]+\.js$/.test(path))
      return response.writeHead(200, js).end(readFileSync(`public${path}`));
    if (path.startsWith("/sin-conexion/")) return response.writeHead(404).end();
    return response
      .writeHead(200, html)
      .end(`<h1>Con internet</h1><script>navigator.serviceWorker.register("/sw.js")</script>`);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const shells = (page: Page) =>
  page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith("wiki-shell-"));
    const full = await Promise.all(
      names.map(async (name) => (await (await caches.open(name)).keys()).length),
    );
    return names.filter((_, index) => (full[index] ?? 0) > 0);
  });

/** Lo que se abre sin internet, y de qué publicación es. */
async function openOffline(page: Page): Promise<string | null> {
  await page.context().setOffline(true);
  await page.goto(`${origin}/w/eldoria/fichas/lo-que-sea`);
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  // Lo dibujó el programa, no el aviso fijo del archivo
  await expect(page.locator("[data-programa]")).toBeVisible();
  const from = await page.locator('meta[name="publicacion"]').getAttribute("content");
  // (se va antes de que vuelva la red: la app se recarga sola al volver, y pisaría la visita que sigue)
  await page.goto("about:blank");
  await page.context().setOffline(false);
  return from;
}

async function visit(page: Page) {
  await page.goto(`${origin}/`);
  await expect(page.getByRole("heading", { name: "Con internet" })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
}

test("una publicación nueva reemplaza entera a la app sin conexión; una que falla no la toca", async ({
  page,
}) => {
  live = release("primera");
  await visit(page);
  await expect.poll(() => shells(page)).toEqual([`wiki-shell-${live.version}`]);
  expect(await openOffline(page)).toBe("primera");

  // Se publica otra: con una visita alcanza, y de la anterior no queda nada
  live = release("segunda");
  await visit(page);
  await expect.poll(() => shells(page)).toEqual([`wiki-shell-${live.version}`]);
  expect(await openOffline(page)).toBe("segunda");

  // Dos publicaciones que no se pueden bajar (falta el archivo, se corta a la mitad): sigue la anterior, completa
  const good = live.version;
  for (const broken of ["missing", "cut"] as const) {
    live = release(`rota-${broken}`, broken);
    await visit(page);
    const failed = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const update = await registration!.update().catch(() => null);
      const next = update?.installing;
      if (!next) return true;
      return new Promise<boolean>((resolve) => {
        const look = () => {
          if (next.state === "redundant") resolve(true);
          if (next.state === "activated") resolve(false);
        };
        next.addEventListener("statechange", look);
        look();
      });
    });
    expect(failed).toBe(true);
    expect(await shells(page)).toEqual([`wiki-shell-${good}`]);
    expect(await openOffline(page)).toBe("segunda");
  }

  // Y la siguiente que sí se puede bajar entra sola
  live = release("tercera");
  await visit(page);
  await expect.poll(() => shells(page)).toEqual([`wiki-shell-${live.version}`]);
  expect(await openOffline(page)).toBe("tercera");
});
