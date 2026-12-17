import { describe, expect, it } from "vitest";
import type { Column, Entry } from "../table";
import { parseCsv } from "./csv";
import { csvColumns, entriesToCsv } from "./export";

function col(
  id: string,
  type: Column["type"],
  position: string,
  extra: Partial<Column> = {},
): Column {
  return {
    id,
    key: id,
    label: id.toUpperCase(),
    type,
    options: [],
    relation: { collectionId: null, multiple: false },
    position,
    calendar: null,
    visibility: null,
    visibleTo: [],
    ...extra,
  };
}

const options = [
  { id: "o1", label: "Aliado" },
  { id: "o2", label: "Rival" },
];
const columns: Column[] = [
  col("tx", "text", "a"),
  col("nu", "number", "b"),
  col("ch", "checkbox", "c"),
  col("se", "select", "d", { options }),
  col("ms", "multi_select", "e", { options }),
  col("da", "date", "f"),
  col("re", "relation", "g"),
  col("im", "image", "h"),
  col("au", "audio", "i"),
];

function entry(cells: Entry["cells"], title = "Ana"): Entry {
  return {
    id: "e1",
    title,
    icon: null,
    knownByActive: true,
    visibility: null,
    cells,
    cellVisibility: {},
  };
}

describe("csvColumns", () => {
  it("deja las que viajan, en orden por position", () => {
    const shuffled = [columns[2], columns[8], columns[0], columns[7]] as Column[];
    expect(csvColumns(shuffled).map((c) => c.id)).toEqual(["tx", "ch"]);
  });
});

describe("entriesToCsv", () => {
  it("escribe la cabecera sin image ni audio", () => {
    const { rows } = parseCsv(entriesToCsv(columns, []));
    expect(rows[0]).toEqual(["Nombre", "TX", "NU", "CH", "SE", "MS", "DA", "RE"]);
  });

  it("escribe una celda de cada tipo", () => {
    const e = entry({
      tx: { text: "hola" },
      nu: { number: 1234.5 },
      ch: { checked: true },
      se: { option_id: "o2" },
      ms: { option_ids: ["o1", "o2"] },
      da: { day: 42 },
      re: {
        pages: [
          { id: "p1", title: "Uno", icon: null },
          { hidden: true },
          { id: "p2", title: "Dos", icon: null },
        ],
      },
    });
    const { rows } = parseCsv(entriesToCsv(columns, [e]));
    expect(rows[1]).toEqual([
      "Ana",
      "hola",
      "1234.5",
      "sí",
      "Rival",
      "Aliado, Rival",
      "42",
      "Uno | Dos",
    ]);
  });

  it("deja vacías las celdas sin valor y pone no en una casilla sin marcar", () => {
    const e = entry({ ch: { checked: false } });
    const { rows } = parseCsv(entriesToCsv(columns, [e]));
    expect(rows[1]).toEqual(["Ana", "", "", "no", "", "", "", ""]);
  });

  it("antepone ' a lo que empieza con = + - @", () => {
    const e = entry({ tx: { text: "=SUMA(1)" } }, "-x");
    const { rows } = parseCsv(entriesToCsv(columns, [e]));
    expect(rows[1]![0]).toBe("'-x");
    expect(rows[1]![1]).toBe("'=SUMA(1)");
  });

  it("no antepone ' a un número negativo", () => {
    const { rows } = parseCsv(entriesToCsv(columns, [entry({ nu: { number: -3 } })]));
    expect(rows[1]![2]).toBe("-3");
  });
});
