import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isAppFont, THEME_FONTS } from "./fonts";

// La lista de fuentes vive en dos lugares: aquí (lo que ofrece el editor) y en la base (lo que acepta save_theme).
// Esta prueba las mantiene iguales, salvo las dos letras de la app: la base no las conoce y por eso no se le mandan
// (storableFonts, resolve.ts).
describe("las fuentes de la app y las de la base", () => {
  it("son las mismas, sin contar las de la app", () => {
    const sql = readFileSync(
      join(process.cwd(), "supabase/migrations/20261117120000_themes.sql"),
      "utf-8",
    );
    const body = /theme_font_ids\(\)[\s\S]*?select array\[([\s\S]*?)\];/.exec(sql)?.[1] ?? "";
    const inDb = [...body.matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1]);
    expect([...inDb].sort()).toEqual(
      THEME_FONTS.map((font) => font.id)
        .filter((id) => !isAppFont(id))
        .sort(),
    );
  });
});
