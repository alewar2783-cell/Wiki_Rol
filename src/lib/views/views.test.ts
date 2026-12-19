import { describe, expect, it } from "vitest";
import type { Column, Entry } from "@/lib/collections/table";
import { runView, summarize, summariesFor } from "./index";

// Datos inventados: un alijo de ejemplo.
const column = (id: string, type: Column["type"], options: Column["options"] = []): Column => ({
  id,
  key: id,
  label: id,
  type,
  options,
  relation: { collectionId: null, multiple: true },
  position: "a0",
  visibility: null,
  visibleTo: [],
  calendar: null,
});
const tipo = column("tipo", "select", [
  { id: "arma", label: "Arma" },
  { id: "equipo", label: "Equipo" },
]);
const peso = column("peso", "number");
const cantidad = column("cantidad", "number");
const nota = column("nota", "text");
const columns = [tipo, peso, cantidad, nota];

const row = (id: string, title: string, cells: Entry["cells"]): Entry => ({
  id,
  title,
  icon: null,
  knownByActive: true,
  visibility: null,
  cells,
  cellVisibility: {},
});
const rows = [
  row("1", "Daga de ejemplo", {
    tipo: { option_id: "arma" },
    peso: { number: 1.5 },
    cantidad: { number: 3 },
  }),
  row("2", "Cuerda de ejemplo", {
    tipo: { option_id: "equipo" },
    peso: { number: 0.5 },
    cantidad: { number: 3 },
  }),
  row("3", "Hacha de ejemplo", {
    tipo: { option_id: "arma" },
    peso: { number: 4 },
    cantidad: { number: 1 },
  }),
  row("4", "Piedra de ejemplo", { cantidad: { number: 2 } }),
];
const base = { text: "", filters: [], sorts: [], groupBy: "" };
const titles = (list: Entry[]) => list.map((entry) => entry.title);
const yesNo = ["Sí", "No"] as const;

describe("runView: ordenar por varios criterios", () => {
  it("el segundo criterio desempata al primero", () => {
    const result = runView(
      rows,
      columns,
      {
        ...base,
        sorts: [
          { by: "cantidad", dir: "desc" },
          { by: "peso", dir: "asc" },
        ],
      },
      yesNo,
    );
    expect(titles(result.entries)).toEqual([
      "Cuerda de ejemplo", // cantidad 3, peso 0,5
      "Daga de ejemplo", // cantidad 3, peso 1,5
      "Piedra de ejemplo",
      "Hacha de ejemplo",
    ]);
  });

  it("las celdas vacías van al final en los dos sentidos", () => {
    for (const dir of ["asc", "desc"] as const) {
      const result = runView(rows, columns, { ...base, sorts: [{ by: "peso", dir }] }, yesNo);
      expect(result.entries.at(-1)?.title).toBe("Piedra de ejemplo");
    }
  });

  it("una columna que no llegó se ordena por el nombre y no rompe", () => {
    const result = runView(
      rows,
      columns,
      { ...base, sorts: [{ by: "oculta", dir: "asc" }] },
      yesNo,
    );
    expect(titles(result.entries)).toEqual([
      "Cuerda de ejemplo",
      "Daga de ejemplo",
      "Hacha de ejemplo",
      "Piedra de ejemplo",
    ]);
  });

  it("no cambia la lista original ni depende de su orden", () => {
    const copy = [...rows];
    const a = runView(rows, columns, base, yesNo).entries;
    const b = runView([...rows].reverse(), columns, base, yesNo).entries;
    expect(rows).toEqual(copy);
    expect(titles(a)).toEqual(titles(b));
  });
});

describe("runView: filtrar y agrupar", () => {
  it("varios filtros se cumplen todos", () => {
    const result = runView(
      rows,
      columns,
      {
        ...base,
        filters: [
          { columnId: "tipo", value: "arma" },
          { columnId: "peso", value: ">2" },
        ],
      },
      yesNo,
    );
    expect(titles(result.entries)).toEqual(["Hacha de ejemplo"]);
  });

  it("un filtro sobre una columna que no llegó se ignora: no filtra ni revela", () => {
    const result = runView(
      rows,
      columns,
      { ...base, filters: [{ columnId: "oculta", value: "x" }] },
      yesNo,
    );
    expect(result.entries).toHaveLength(4);
  });

  it("agrupa por una selección y deja las vacías al final", () => {
    const result = runView(rows, columns, { ...base, groupBy: "tipo" }, yesNo);
    expect(result.groups.map((g) => [g.label, g.entries.length])).toEqual([
      ["Arma", 2],
      ["Equipo", 1],
      [null, 1],
    ]);
  });

  it("agrupar por una columna que no llegó o no se puede agrupar no da grupos", () => {
    expect(runView(rows, columns, { ...base, groupBy: "oculta" }, yesNo).groups).toEqual([]);
    expect(runView(rows, columns, { ...base, groupBy: "peso" }, yesNo).groups).toEqual([]);
  });
});

describe("summarize: totales sobre lo recibido", () => {
  it("suma, promedio, mínimo y máximo ignoran las celdas vacías", () => {
    expect(summarize(rows, peso, "sum")).toBe(6);
    expect(summarize(rows, peso, "avg")).toBe(2);
    expect(summarize(rows, peso, "min")).toBe(0.5);
    expect(summarize(rows, peso, "max")).toBe(4);
  });

  it("cuenta filas, llenas y vacías", () => {
    expect(summarize(rows, peso, "count")).toBe(4);
    expect(summarize(rows, peso, "filled")).toBe(3);
    expect(summarize(rows, peso, "empty")).toBe(1);
    expect(summarize(rows, nota, "filled")).toBe(0);
  });

  it("sin filas: la suma es 0 y el resto no existe", () => {
    expect(summarize([], peso, "sum")).toBe(0);
    expect(summarize([], peso, "avg")).toBeNull();
    expect(summarize([], peso, "max")).toBeNull();
  });

  it("sumar texto no tiene sentido y no se ofrece", () => {
    expect(summarize(rows, nota, "sum")).toBeNull();
    expect(summariesFor(nota)).toEqual(["count", "filled", "empty"]);
    expect(summariesFor(peso)).toContain("sum");
  });

  it("el total sale solo de las filas dadas: sin la fila recortada no la incluye", () => {
    const visible = rows.filter((entry) => entry.id !== "3"); // la «oculta» nunca llegó
    expect(summarize(visible, peso, "sum")).toBe(2);
    expect(summarize(visible, peso, "count")).toBe(3);
  });
});
