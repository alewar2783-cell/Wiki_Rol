import { describe, expect, it } from "vitest";
import { safeName, uniquePath } from "./paths";

describe("safeName", () => {
  it("reemplaza los caracteres prohibidos por guiones", () => {
    expect(safeName("a/b:c?")).toBe("a-b-c-");
    expect(safeName('x\\y*"z<>|')).toBe("x-y--z---");
  });
  it("reemplaza caracteres de control", () => {
    expect(safeName("a\nb\u0000c")).toBe("a-b-c");
  });
  it("recorta a 80 caracteres", () => {
    expect(safeName("a".repeat(200))).toHaveLength(80);
  });
  it("antepone un guion a los nombres reservados de Windows", () => {
    for (const n of ["CON", "prn", "AUX", "NUL", "COM1", "com9", "LPT1", "lpt9", "CON.txt"])
      expect(safeName(n)).toBe(`-${n}`);
    expect(safeName("CONSOLA")).toBe("CONSOLA");
  });
  it("saca puntos y espacios del final", () => {
    expect(safeName("Aldric. . ")).toBe("Aldric");
    expect(safeName("  hola  ")).toBe("hola");
  });
  it("un nombre solo de puntos no sale de la carpeta", () => {
    for (const n of [".", "..", "...", " .. "]) expect(safeName(n)).toBe("sin-titulo");
  });
  it("no corta un par sustituto al recortar", () => {
    const out = safeName("😀".repeat(100));
    expect(Array.from(out)).toHaveLength(80);
    expect(out).toBe("😀".repeat(80));
  });
  it("un título vacío pasa a sin-titulo", () => {
    expect(safeName("")).toBe("sin-titulo");
    expect(safeName("   ")).toBe("sin-titulo");
  });
});

describe("uniquePath", () => {
  it("agrega el id corto solo si choca y lo registra", () => {
    const used = new Set<string>();
    expect(uniquePath(used, "paginas", "Aldric", "md", "ab12cd34")).toBe("paginas/Aldric.md");
    expect(uniquePath(used, "paginas", "Aldric", "md", "ab12cd34")).toBe(
      "paginas/Aldric (ab12cd34).md",
    );
    expect(used.size).toBe(2);
  });
  it("sin carpeta no pone barra", () => {
    expect(uniquePath(new Set(), "", "Aldric", "md", "x")).toBe("Aldric.md");
  });
  it("compara sin distinguir mayúsculas (Windows)", () => {
    const used = new Set<string>();
    uniquePath(used, "p", "Aldric", "md", "1");
    expect(uniquePath(used, "p", "ALDRIC", "md", "2")).toBe("p/ALDRIC (2).md");
  });
});
