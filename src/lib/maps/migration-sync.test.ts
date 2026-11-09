import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PIN_COLOR_KEYS, PIN_ICONS } from "./pins";

// Los íconos y los colores de un pin viven en dos lugares: aquí (lo que ofrece el editor) y en la base
// (los `check` de map_pins). Esta prueba las mantiene iguales: si agregás uno en un lado, falla hasta que
// lo agregues también en el otro (en la base hace falta una migración nueva).
const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261119120000_maps.sql"),
  "utf-8",
);

/** Los literales de `<columna> in ('a', 'b', …)` de la migración, como lista. */
function literalsOf(column: string): string[] {
  const body = new RegExp(String.raw`${column} in \(([^)]*)\)`).exec(sql)?.[1] ?? "";
  return [...body.matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1] ?? "");
}

describe("los pines de la app y los de la base", () => {
  it("los íconos son los mismos", () => {
    const inDb = literalsOf("icon");
    expect(inDb.length).toBeGreaterThan(0);
    expect([...inDb].sort()).toEqual([...PIN_ICONS].sort());
  });

  it("los colores son los mismos", () => {
    const inDb = literalsOf("color");
    expect(inDb.length).toBeGreaterThan(0);
    expect([...inDb].sort()).toEqual([...PIN_COLOR_KEYS].sort());
  });
});
