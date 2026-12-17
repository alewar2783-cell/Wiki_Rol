import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

const BOM = "\uFEFF";

describe("parseCsv", () => {
  it("lee punto y coma con CRLF", () => {
    expect(parseCsv("a;b\r\n1;2")).toEqual({
      rows: [
        ["a", "b"],
        ["1", "2"],
      ],
      separator: ";",
    });
  });

  it("quita el BOM, detecta coma y no deja fila final vacía", () => {
    const r = parseCsv(`${BOM}a,b\n1,2\n`);
    expect(r.separator).toBe(",");
    expect(r.rows).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("detecta tabulador", () => {
    const r = parseCsv("a\tb\n1\t2");
    expect(r.separator).toBe("\t");
    expect(r.rows).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("empate entre separadores se resuelve a punto y coma", () => {
    expect(parseCsv("a;b,c\n1;2,3").separator).toBe(";");
    expect(parseCsv("a").separator).toBe(";");
  });

  it("cuenta separadores solo fuera de comillas en la primera línea", () => {
    const r = parseCsv('"a;b;c",d\n1,2');
    expect(r.separator).toBe(",");
    expect(r.rows).toEqual([
      ["a;b;c", "d"],
      ["1", "2"],
    ]);
  });

  it("lee celdas entrecomilladas", () => {
    expect(parseCsv('"x;y";z').rows).toEqual([["x;y", "z"]]);
    expect(parseCsv('"di ""hola"""').rows).toEqual([['di "hola"']]);
  });

  it("conserva saltos de línea dentro de comillas", () => {
    expect(parseCsv('"a\nb";c\r\nd;e').rows).toEqual([
      ["a\nb", "c"],
      ["d", "e"],
    ]);
  });

  it("texto vacío da cero filas", () => {
    expect(parseCsv("").rows).toEqual([]);
    expect(parseCsv(BOM).rows).toEqual([]);
  });
});

describe("toCsv", () => {
  it("usa BOM, punto y coma, CRLF y entrecomilla solo lo necesario", () => {
    const out = toCsv([
      ["a", "b;c"],
      ['d"e', "f\ng"],
    ]);
    expect(out).toBe(`${BOM}a;"b;c"\r\n"d""e";"f\ng"`);
  });

  it("entrecomilla celdas con retorno de carro", () => {
    expect(toCsv([["a\rb"]])).toBe(`${BOM}"a\rb"`);
  });

  it("ida y vuelta idéntica", () => {
    const x = [
      ["Nombre", "Notas", "Etiquetas"],
      ['Dijo "hola"', "a;b", "x, y"],
      ["línea1\nlínea2", "", "🐉 dragón"],
      ["", "", ""],
      ["r\r\nn", '""', "fin"],
    ];
    expect(parseCsv(toCsv(x)).rows).toEqual(x);
  });

  it("entrecomilla comas y tabuladores para no confundir al detector de separador", () => {
    const x = [
      ["Nombre", "Fuerza, destreza, vigor"],
      ["a\tb", "c"],
    ];
    const out = toCsv(x);
    expect(out).toContain('"Fuerza, destreza, vigor"');
    const parsed = parseCsv(out);
    expect(parsed.separator).toBe(";");
    expect(parsed.rows).toEqual(x);
    expect(out.startsWith(BOM + "Nombre")).toBe(true);
  });
});
