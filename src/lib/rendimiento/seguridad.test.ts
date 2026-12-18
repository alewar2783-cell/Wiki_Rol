import { describe, expect, it } from "vitest";
// @ts-expect-error módulo .mjs sin tipos
import { assertDirEsAparte, assertEsEntornoAparte, leerProjectId } from "../../../scripts/rendimiento/seguridad.mjs";

describe("assertEsEntornoAparte", () => {
  it("rechaza el puerto 54321 (base del usuario)", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:54321", projectId: "wiki-rol-perf" }),
    ).toThrow(/54321/);
  });
  it("rechaza el puerto 54322", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:54322", projectId: "wiki-rol-perf" }),
    ).toThrow(/54322/);
  });
  it("rechaza otro project_id", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:55321", projectId: "wiki-rol" }),
    ).toThrow(/wiki-rol-perf/);
  });
  it("acepta el entorno aparte", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:55321", projectId: "wiki-rol-perf" }),
    ).not.toThrow();
  });
});

describe("assertDirEsAparte", () => {
  const cfg = (id: string) => `# x\nproject_id = "${id}"\n[api]\nport = 1\n`;
  const leer = (contenido: string | null) => () => contenido;

  it("rechaza la ruta del repo (el nombre no empieza con wiki-rol-perf)", () => {
    expect(() => assertDirEsAparte("D:\\Ale\\Wiki_Rol", leer(cfg("wiki-rol-perf")))).toThrow(/wiki-rol-perf/);
    expect(() => assertDirEsAparte("/tmp", leer(null))).toThrow();
  });
  it("rechaza un dir cuyo config.toml tiene project_id wiki-rol", () => {
    expect(() =>
      assertDirEsAparte("C:\\tmp\\wiki-rol-perf", leer(cfg("wiki-rol")), { exigirConfig: true }),
    ).toThrow(/project_id/);
  });
  it("rechaza si exige config y no existe", () => {
    expect(() =>
      assertDirEsAparte("C:\\tmp\\wiki-rol-perf", leer(null), { exigirConfig: true }),
    ).toThrow(/config\.toml/);
  });
  it("acepta uno válido (con y sin exigir config)", () => {
    expect(() =>
      assertDirEsAparte("C:\\tmp\\wiki-rol-perf-2", leer(cfg("wiki-rol-perf")), { exigirConfig: true }),
    ).not.toThrow();
    expect(() => assertDirEsAparte("/tmp/wiki-rol-perf", leer(null))).not.toThrow();
  });
  it("leerProjectId extrae el id", () => {
    expect(leerProjectId(cfg("abc"))).toBe("abc");
    expect(leerProjectId("nada")).toBeNull();
  });
});
