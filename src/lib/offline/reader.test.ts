import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import * as policy from "./policy";

// public/sin-conexion.js corre suelto en la pantalla «Sin conexión»: repite los nombres de policy.ts porque no puede importarlos.
type Copy = {
  id: string;
  account: string;
  worldSlug: string;
  path: string;
  checkedAt: number;
  openedAt: number;
};
const reader = createRequire(import.meta.url)("../../../public/sin-conexion.js") as Record<
  "DB_NAME" | "DB_VERSION" | "COPIES" | "META" | "META_KEY" | "MAX_AGE_MS",
  unknown
> & {
  readableCopies: (copies: Copy[], account: string, now: number) => Copy[];
  copyForPath: (copies: Copy[], pathname: string) => Copy | null;
};

const NOW = 1_800_000_000_000;
const ID = "0f5a1c7e-1111-4222-8333-9abcf5270756";
const copy = (over: Partial<Copy> = {}): Copy => ({
  id: ID,
  account: "ana",
  worldSlug: "eldoria",
  path: "/w/eldoria/p/la-cueva-f5270756",
  checkedAt: NOW,
  openedAt: NOW,
  ...over,
});

describe("public/sin-conexion.js", () => {
  it("usa la misma base y el mismo vencimiento que la app", () => {
    for (const name of [
      "DB_NAME",
      "DB_VERSION",
      "COPIES",
      "META",
      "META_KEY",
      "MAX_AGE_MS",
    ] as const) {
      expect(reader[name]).toBe(policy[name]);
    }
  });

  it("no muestra las de otra cuenta ni las vencidas, y ordena por la última abierta", () => {
    const shown = reader.readableCopies(
      [
        copy({ id: "ajena", account: "bruno" }),
        copy({ id: "vencida", checkedAt: NOW - policy.MAX_AGE_MS - 1 }),
        copy({ id: "adelantada", checkedAt: NOW + 3 * 24 * 60 * 60 * 1000 }),
        copy({ id: "antes", openedAt: NOW - 5 }),
        copy({ id: "ahora" }),
      ],
      "ana",
      NOW,
    );
    expect(shown.map((one) => one.id)).toEqual(["ahora", "antes"]);
  });

  it("encuentra la página por su dirección, por el id corto con cualquier título y por el id entero", () => {
    const copies = [copy()];
    for (const path of [
      "/w/eldoria/p/la-cueva-f5270756",
      "/w/eldoria/p/otro-titulo-f5270756",
      "/w/eldoria/p/f5270756",
      `/w/eldoria/p/${ID}`,
      "/w/eldoria/p/los-lobos/la-cueva-f5270756",
    ]) {
      expect(reader.copyForPath(copies, path)?.id, path).toBe(ID);
    }
    // Una dirección sin código (enlaces lindos): la misma con que se visitó
    const pretty = [copy({ path: "/w/eldoria/p/los-lobos/la-cuev%C3%A1" })];
    expect(reader.copyForPath(pretty, "/w/eldoria/p/los-lobos/la-cuevá")?.id).toBe(ID);
  });

  it("encuentra la guardada con su dirección linda, del mundo o de una partida, y también por su código", () => {
    for (const path of ["/w/eldoria/p/la-cueva", "/w/eldoria/p/los-lobos/la-cueva"]) {
      const copies = [copy({ id: "otra", path: "/w/eldoria/p/el-faro" }), copy({ path })];
      for (const asked of [
        path,
        `${path}/`,
        "/w/eldoria/p/la-cueva-f5270756",
        `/w/eldoria/p/${ID}`,
      ])
        expect(reader.copyForPath(copies, asked)?.id, asked).toBe(ID);
    }
    // La de una partida no responde por la del mundo con el mismo título, ni al revés
    const scoped = [copy({ path: "/w/eldoria/p/los-lobos/la-cueva" })];
    expect(reader.copyForPath(scoped, "/w/eldoria/p/la-cueva")).toBeNull();
  });

  it("no confunde otra página, otro mundo ni otra pantalla", () => {
    for (const path of [
      "/w/eldoria/p/la-cueva",
      "/w/otro/p/la-cueva-f5270756",
      "/w/eldoria/mapas/f5270756",
      "/panel",
    ]) {
      expect(reader.copyForPath([copy()], path), path).toBeNull();
    }
  });

  it("dibuja lo guardado como texto, nunca como HTML", () => {
    const source = readFileSync("public/sin-conexion.js", "utf8");
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
  });
});
