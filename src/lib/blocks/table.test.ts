import { describe, expect, it } from "vitest";
import {
  addCol,
  addRow,
  newTable,
  removeCol,
  removeRow,
  setCell,
  TABLE_MAX_COLS,
  TABLE_MAX_ROWS,
  tableOf,
  tableToMarkdown,
} from "./table";

describe("tabla simple", () => {
  it("una tabla nueva es 3×3 con encabezado", () => {
    const table = newTable();
    expect(table.header).toBe(true);
    expect(table.rows).toHaveLength(3);
    expect(table.rows.every((row) => row.length === 3)).toBe(true);
  });

  it("tableOf arregla lo que venga mal guardado", () => {
    expect(tableOf({}).rows).toHaveLength(3);
    expect(tableOf({ rows: [["a"], ["b", "c"]] }).rows).toEqual([
      ["a", ""],
      ["b", "c"],
    ]);
    expect(tableOf({ rows: [[1, null, "x"]] }).rows).toEqual([["", "", "x"]]);
    expect(tableOf({ header: false, rows: [["a"]] }).header).toBe(false);
  });

  it("agrega y quita filas y columnas, sin dejar la tabla vacía", () => {
    let table = setCell(newTable(), 0, 0, "Nombre");
    table = addRow(table, 0);
    expect(table.rows).toHaveLength(4);
    expect(table.rows[0]?.[0]).toBe("Nombre");
    expect(table.rows[1]?.[0]).toBe("");
    table = addCol(table, 0);
    expect(table.rows.every((row) => row.length === 4)).toBe(true);
    expect(removeCol(table, 1).rows[0]).toHaveLength(3);
    let tiny = { header: true, rows: [["x"]] };
    tiny = removeRow(tiny, 0);
    tiny = removeCol(tiny, 0);
    expect(tiny.rows).toEqual([["x"]]);
  });

  it("respeta los límites de filas y columnas", () => {
    let table = newTable();
    for (let i = 0; i < 80; i += 1) table = addRow(table);
    for (let i = 0; i < 40; i += 1) table = addCol(table);
    expect(table.rows).toHaveLength(TABLE_MAX_ROWS);
    expect(table.rows[0]).toHaveLength(TABLE_MAX_COLS);
  });

  it("se exporta como tabla de Markdown", () => {
    const table = {
      header: true,
      rows: [
        ["Item", "Peso"],
        ["Daga | corta", "1"],
      ],
    };
    expect(tableToMarkdown(table)).toEqual([
      "| Item | Peso |",
      "| --- | --- |",
      "| Daga \\| corta | 1 |",
    ]);
    expect(tableToMarkdown({ header: false, rows: [["a", "b"]] })).toEqual([
      "|  |  |",
      "| --- | --- |",
      "| a | b |",
    ]);
  });
});
