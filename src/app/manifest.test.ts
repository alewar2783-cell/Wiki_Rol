import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import manifest from "./manifest";

describe("manifest de la PWA", () => {
  const m = manifest();

  it("tiene lo mínimo para que Chrome ofrezca instalar", () => {
    expect(m.name).toBe(es.app.name);
    expect(m.short_name).toBe(es.app.name);
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("es");
    expect(m.theme_color).toBe("#090f1a");
    expect(m.background_color).toBe("#090f1a");
  });

  it("trae íconos PNG de 192 y 512 y uno maskable de 512 en rutas propias", () => {
    const icons = m.icons ?? [];
    const find = (sizes: string, purpose: string) =>
      icons.find((i) => i.sizes === sizes && i.purpose === purpose);
    for (const icon of [
      find("192x192", "any"),
      find("512x512", "any"),
      find("512x512", "maskable"),
    ]) {
      expect(icon?.type).toBe("image/png");
      expect(icon?.src).toMatch(/^\/pwa-icon-(192|512|maskable)$/);
    }
  });
});
