import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { FACTORY_THEME } from "./defaults";
import type { Theme } from "./schema";
import { exportTheme, importTheme } from "./transfer";

const custom: Theme = {
  ...FACTORY_THEME,
  colors: { ...FACTORY_THEME.colors, accent: "#112233" },
  fonts: { display: "lora", body: "inter" },
  background: {
    assetId: "e1d00000-0000-4000-8000-000000000f77",
    fit: "repeat",
    veil: 40,
    fixed: false,
  },
};

describe("exportTheme", () => {
  it("lleva la versión y no lleva la imagen de fondo", () => {
    const parsed = JSON.parse(exportTheme(custom));
    expect(parsed.wikiRolTheme).toBe(1);
    expect(parsed.background).toEqual({ fit: "repeat", veil: 40, fixed: false });
    expect(exportTheme(custom)).not.toContain("e1d00000");
  });
});

describe("importTheme", () => {
  it("ida y vuelta, con el fondo sin imagen", () => {
    const result = importTheme(exportTheme(custom));
    expect(result).toEqual({
      ok: true,
      theme: { ...custom, background: { ...custom.background, assetId: null } },
    });
  });

  it("un archivo que no es JSON da un error en español", () => {
    expect(importTheme("esto no es json")).toEqual({ ok: false, error: es.theme.import.notJson });
  });

  it("una versión desconocida se rechaza", () => {
    const raw = JSON.parse(exportTheme(custom));
    expect(importTheme(JSON.stringify({ ...raw, wikiRolTheme: 2 }))).toEqual({
      ok: false,
      error: es.theme.import.wrongVersion,
    });
  });

  it("un color roto o un campo de más se rechazan", () => {
    const raw = JSON.parse(exportTheme(custom));
    const broken = { ...raw, colors: { ...raw.colors, bg: "#12" } };
    expect(importTheme(JSON.stringify(broken))).toEqual({
      ok: false,
      error: es.theme.import.invalid,
    });
    expect(importTheme(JSON.stringify({ ...raw, extra: 1 }))).toEqual({
      ok: false,
      error: es.theme.import.invalid,
    });
  });

  it("rechaza algo que no es un objeto", () => {
    expect(importTheme("[]")).toEqual({ ok: false, error: es.theme.import.invalid });
    expect(importTheme("null")).toEqual({ ok: false, error: es.theme.import.invalid });
  });
});
