import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertEsStackPrueba,
  elegirE2e,
  resumen,
  TRANSVERSALES,
} from "../../../scripts/verificar/logica.mjs";

const specs = ["canary", "minis", "fog", "dungeons"];

describe("assertEsStackPrueba", () => {
  const ok = { apiUrl: "http://127.0.0.1:56321", projectId: "wiki-rol-test" };
  it("acepta el stack de pruebas", () => {
    expect(() => assertEsStackPrueba(ok)).not.toThrow();
  });
  it.each(["54321", "54322", "55321", "55322"])("niega el puerto %s", (p) => {
    expect(() => assertEsStackPrueba({ ...ok, apiUrl: `http://127.0.0.1:${p}` })).toThrow(
      /Me niego/,
    );
  });
  it("niega otro project_id", () => {
    expect(() => assertEsStackPrueba({ ...ok, projectId: "wiki-rol" })).toThrow(/Me niego/);
    expect(() => assertEsStackPrueba({ ...ok, projectId: "wiki-rol-perf" })).toThrow(/Me niego/);
  });
  it.each([
    "https://abc.supabase.co",
    "https://127.0.0.1:56321",
    "http://example.com:56321",
    "http://127.0.0.1:56322",
    "http://127.0.0.1",
  ])("niega «%s» (lista permitida)", (apiUrl) => {
    expect(() => assertEsStackPrueba({ ...ok, apiUrl })).toThrow(/Me niego/);
  });
  it("acepta localhost en el puerto del stack", () => {
    expect(() => assertEsStackPrueba({ ...ok, apiUrl: "http://localhost:56321" })).not.toThrow();
  });
  it("niega una URL inválida o vacía", () => {
    expect(() => assertEsStackPrueba({ ...ok, apiUrl: "" })).toThrow(/Me niego/);
  });
});

describe("elegirE2e", () => {
  it("sin cambios corre solo el canario", () => {
    expect(elegirE2e({ cambiados: [], specs }).specs).toEqual(["canary"]);
  });
  it("suma los specs modificados", () => {
    const r = elegirE2e({ cambiados: ["e2e/minis.spec.ts", "docs/x.md"], specs });
    expect(r.specs).toEqual(["canary", "minis"]);
  });
  it("un cambio transversal corre todos", () => {
    for (const f of ["supabase/migrations/1_x.sql", "src/proxy.ts", "src/app/layout.tsx"]) {
      expect(elegirE2e({ cambiados: [f], specs }).specs).toBe("todos");
    }
  });
  it("lo forzado reemplaza la elección", () => {
    const r = elegirE2e({ cambiados: ["src/proxy.ts"], specs, forzados: ["fog"] });
    expect(r.specs).toEqual(["fog"]);
  });
  it("--e2e todos corre toda la suite", () => {
    expect(elegirE2e({ cambiados: [], specs, forzados: ["todos"] }).specs).toBe("todos");
  });
  it("un nombre forzado que no existe falla", () => {
    expect(() => elegirE2e({ cambiados: [], specs, forzados: ["nada"] })).toThrow(/nada/);
  });
});

describe("TRANSVERSALES", () => {
  it.each(TRANSVERSALES as string[])("existe en el repo: %s", (ruta: string) => {
    expect(fs.existsSync(path.resolve(process.cwd(), ruta))).toBe(true);
  });
  it("un cambio en el login o en la visibilidad corre todos", () => {
    for (const f of ["src/components/auth/password-auth-form.tsx", "src/lib/visibility.ts"]) {
      expect(elegirE2e({ cambiados: [f], specs }).specs).toBe("todos");
    }
  });
});

describe("resumen", () => {
  it("ok si todo pasó u se omitió a propósito", () => {
    const r = resumen([
      { nombre: "lint", ok: true, ms: 1000 },
      { nombre: "e2e", ok: true, ms: 0, omitido: true },
    ]);
    expect(r.ok).toBe(true);
    expect(r.texto).toContain("lint");
  });
  it("falla si un paso falló", () => {
    const r = resumen([{ nombre: "lint", ok: false, ms: 2500 }]);
    expect(r.ok).toBe(false);
    expect(r.texto).toContain("✗");
  });
});
