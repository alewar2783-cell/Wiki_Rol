import { describe, expect, it } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import {
  canApplyBulk,
  canGroupBy,
  type Column,
  columnText,
  type Entry,
  filterEntries,
  groupEntries,
  inRange,
  numberRange,
  sortEntries,
} from "./table";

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
  { id: "bestia", label: "Bestia" },
  { id: "dragon", label: "Dragón" },
]);
const habitat = column("habitat", "multi_select", [
  { id: "bosque", label: "Bosque" },
  { id: "montana", label: "Montaña" },
]);
const nivel = column("nivel", "number");
const peligrosa = column("peligrosa", "checkbox");
const notas = column("notas", "text");
const columns = [tipo, habitat, nivel, peligrosa, notas];

const entry = (title: string, cells: Entry["cells"]): Entry => ({
  id: title,
  title,
  icon: null,
  knownByActive: true,
  visibility: null,
  cells,
  cellVisibility: {},
});
const lobo = entry("Lobo", {
  tipo: { option_id: "bestia" },
  habitat: { option_ids: ["bosque", "montana"] },
  nivel: { number: 2 },
  peligrosa: { checked: false },
  notas: { text: "Caza en grupo" },
});
const dragon = entry("Dragón", {
  tipo: { option_id: "dragon" },
  habitat: { option_ids: ["montana"] },
  nivel: { number: 20 },
  peligrosa: { checked: true },
});
const araña = entry("Araña 10", { nivel: { number: 5 } });
const araña2 = entry("Araña 9", {});
const all = [lobo, dragon, araña, araña2];
const titles = (list: Entry[]) => list.map((item) => item.title);

describe("sortEntries", () => {
  it("por nombre, con números en orden natural", () => {
    expect(titles(sortEntries(all, columns, null))).toEqual([
      "Araña 9",
      "Araña 10",
      "Dragón",
      "Lobo",
    ]);
  });

  it("por número, de mayor a menor, con las vacías al final", () => {
    expect(titles(sortEntries(all, columns, { by: "nivel", dir: "desc" }))).toEqual([
      "Dragón",
      "Araña 10",
      "Lobo",
      "Araña 9",
    ]);
  });

  it("por texto de una opción, y las vacías siempre al final", () => {
    expect(titles(sortEntries(all, columns, { by: "tipo", dir: "asc" }))).toEqual([
      "Lobo",
      "Dragón",
      "Araña 9",
      "Araña 10",
    ]);
    expect(titles(sortEntries(all, columns, { by: "tipo", dir: "desc" })).slice(0, 2)).toEqual([
      "Dragón",
      "Lobo",
    ]);
  });
});

describe("filterEntries", () => {
  it("el texto busca en el nombre y en las celdas, sin tildes", () => {
    expect(titles(filterEntries(all, columns, "montana", []))).toEqual(["Lobo", "Dragón"]);
    expect(titles(filterEntries(all, columns, "GRUPO", []))).toEqual(["Lobo"]);
    expect(titles(filterEntries(all, columns, "araña", []))).toEqual(["Araña 10", "Araña 9"]);
  });

  it("filtra por opción, etiqueta, casilla y rango de números", () => {
    expect(
      titles(filterEntries(all, columns, "", [{ columnId: "tipo", value: "dragon" }])),
    ).toEqual(["Dragón"]);
    expect(
      titles(filterEntries(all, columns, "", [{ columnId: "habitat", value: "bosque" }])),
    ).toEqual(["Lobo"]);
    expect(
      titles(filterEntries(all, columns, "", [{ columnId: "peligrosa", value: "true" }])),
    ).toEqual(["Dragón"]);
    expect(titles(filterEntries(all, columns, "", [{ columnId: "nivel", value: ">=5" }]))).toEqual([
      "Dragón",
      "Araña 10",
    ]);
  });

  it("un filtro de una columna que no llegó (oculta) no hace nada", () => {
    expect(filterEntries(all, columns, "", [{ columnId: "secreta", value: "x" }])).toHaveLength(4);
  });
});

describe("numberRange", () => {
  it("entiende comparaciones y rangos", () => {
    expect(numberRange("7")).toEqual({ min: 7, max: 7 });
    expect(numberRange("3-8")).toEqual({ min: 3, max: 8 });
    expect(numberRange(">= 10")).toEqual({ min: 10, max: Infinity });
    expect(numberRange("<5")).toEqual({ min: -Infinity, max: 5, maxOpen: true });
    expect(inRange(5, numberRange("<5")!)).toBe(false);
    expect(inRange(4.5, numberRange("<5")!)).toBe(true);
    expect(numberRange("mucho")).toBeNull();
  });
});

describe("groupEntries", () => {
  it("agrupa por opción en su orden, con las vacías al final", () => {
    const groups = groupEntries(all, tipo, ["Sí", "No"]);
    expect(groups.map((group) => [group.label, titles(group.entries)])).toEqual([
      ["Bestia", ["Lobo"]],
      ["Dragón", ["Dragón"]],
      [null, ["Araña 10", "Araña 9"]],
    ]);
  });

  it("con etiquetas, una entrada sale en cada grupo", () => {
    const groups = groupEntries(all, habitat, ["Sí", "No"]);
    expect(groups.map((group) => [group.label, group.entries.length])).toEqual([
      ["Bosque", 1],
      ["Montaña", 2],
      [null, 2],
    ]);
  });

  it("por casilla: Sí y No", () => {
    const groups = groupEntries(all, peligrosa, ["Sí", "No"]);
    expect(groups.map((group) => [group.label, group.entries.length])).toEqual([
      ["Sí", 1],
      ["No", 3],
    ]);
  });
});

describe("columnas de fecha", () => {
  const fecha = column("fecha", "date");
  const dated = (title: string, day: number | null) =>
    entry(title, { fecha: { day, precision: "day" } });
  const list = [
    dated("c", 900),
    entry("sin celda", {}),
    dated("a", -400),
    dated("vacía", null),
    dated("b", 3),
  ];
  const sorted = (dir: "asc" | "desc") => titles(sortEntries(list, [fecha], { by: "fecha", dir }));

  it("ordena por el número de día en ambos sentidos, con las vacías al final", () => {
    expect(sorted("asc")).toEqual(["a", "b", "c", "sin celda", "vacía"]);
    expect(sorted("desc")).toEqual(["c", "b", "a", "sin celda", "vacía"]);
  });

  it("filtra por «antes de» y «desde» sobre el día", () => {
    const filter = (value: string) =>
      titles(filterEntries(list, [fecha], "", [{ columnId: "fecha", value }]));
    expect(filter("<58")).toEqual(["a", "b"]);
    expect(filter(">=58")).toEqual(["c"]);
    expect(filter("<-399")).toEqual(["a"]);
  });

  it("no se ofrece para agrupar", () => {
    expect(canGroupBy(fecha)).toBe(false);
  });

  it("su texto sale del calendario de la columna", () => {
    const calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
    const value = { day: 41, precision: "day" };
    expect(columnText({ ...fecha, calendar }, value)).toBe("12 de Brumal de 1 E.H.");
    expect(columnText(fecha, value)).toBe(es.calendar.date.deleted);
    expect(columnText({ ...fecha, calendarError: true }, value)).toBe(es.calendar.date.unavailable);
  });
});

describe("canApplyBulk", () => {
  it("una fecha no se aplica hasta tener un valor: si no, borraría todas las marcadas", () => {
    const fecha = column("fecha", "date");
    expect(canApplyBulk(fecha, null)).toBe(false);
    expect(canApplyBulk(fecha, { day: 3, precision: "day" })).toBe(true);
    expect(canApplyBulk(nivel, null)).toBe(true);
  });
});
