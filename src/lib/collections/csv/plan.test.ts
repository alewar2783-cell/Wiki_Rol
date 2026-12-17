import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { MAX_RELATED_PAGES } from "@/lib/infobox/schema";
import type { Column } from "../table";
import { planImport, type ImportContext } from "./plan";

function col(id: string, type: Column["type"], extra: Partial<Column> = {}): Column {
  return {
    id,
    key: id,
    label: id.toUpperCase(),
    type,
    options: [],
    relation: { collectionId: null, multiple: true },
    position: id,
    calendar: null,
    visibility: null,
    visibleTo: [],
    ...extra,
  };
}

const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const context: ImportContext = {
  columns: [
    col("t", "text", { label: "Descripción" }),
    col("n", "number", { label: "Nivel" }),
    col("c", "checkbox", { label: "Vivo" }),
    col("s", "select", {
      label: "Clase",
      options: [
        { id: "o1", label: "Guerrero" },
        { id: "o2", label: "Mago, oscuro" },
      ] as Column["options"],
    }),
    col("m", "multi_select", {
      label: "Rasgos",
      options: [
        { id: "o1", label: "Ágil" },
        { id: "o2", label: "Fuerte" },
        { id: "o3", label: "Sabio, viejo" },
      ] as Column["options"],
    }),
    col("d", "date", { label: "Nacimiento" }),
    col("r", "relation", { label: "Aliados" }),
    col("i", "image", { label: "Retrato" }),
  ],
  entries: [
    { id: "e1", title: "Aldric" },
    { id: "e2", title: "Dup" },
    { id: "e3", title: "dup" },
  ],
  pages: [
    { id: UUID(1), title: "Rey" },
    { id: UUID(2), title: "Reina | Madre" },
    { id: UUID(3), title: "Repe" },
    { id: UUID(4), title: "repe" },
  ],
};

const H = ["Nombre", "Descripción", "Nivel", "Vivo", "Clase", "Rasgos", "Nacimiento", "Aliados"];

function one(row: string[], header = H) {
  const plan = planImport(context, [header, row]);
  return plan;
}
const cellOf = (plan: ReturnType<typeof planImport>, id: string) =>
  [...plan.create, ...plan.update][0]?.cells.find((c) => c.columnId === id)?.value;

describe("planImport", () => {
  it("empareja la cabecera sin mayúsculas ni acentos e ignora desconocidas", () => {
    const plan = planImport(context, [
      ["NOMBRE", "descripcion", "Otra", "Retrato"],
      ["X", "hola", "", ""],
    ]);
    expect(plan.ignoredColumns).toEqual(["Otra", "Retrato"]);
    expect(plan.create[0]!.cells).toEqual([
      { columnId: "t", type: "text", value: { text: "hola" } },
    ]);
  });

  it("sin columna Nombre lanza", () => {
    expect(() => planImport(context, [["Nivel"], ["1"]])).toThrow("sin-nombre");
  });

  it("existente actualiza, nuevo crea, vacío se salta", () => {
    const plan = planImport(
      context,
      [["Nombre"], ["ALDRIC"], ["Nuevo"], [""], ["", "x"]].map((r, i) => (i === 4 ? ["", "x"] : r)),
    );
    expect(plan.update.map((r) => [r.line, r.entryId])).toEqual([[2, "e1"]]);
    expect(plan.create.map((r) => [r.line, r.title, r.entryId])).toEqual([[3, "Nuevo", null]]);
    expect(plan.skipped.map((s) => s.line)).toEqual([5]);
  });

  it("ignora filas totalmente vacías", () => {
    const plan = planImport(context, [["Nombre", "Nivel"], ["", ""], [""], ["A", "1"]]);
    expect(plan.skipped).toEqual([]);
    expect(plan.create.map((r) => r.line)).toEqual([4]);
  });

  it("título repetido en el CSV o en existentes se salta", () => {
    const plan = planImport(context, [["Nombre"], ["Igual"], ["igual"], ["Dup"], ["Otro"]]);
    expect(plan.skipped.map((s) => s.line)).toEqual([2, 3, 4]);
    expect(plan.create.map((r) => r.title)).toEqual(["Otro"]);
    expect(plan.update).toEqual([]);
  });

  it("cada tipo produce el valor exacto", () => {
    const plan = one([
      "X",
      "hola",
      "1234,5",
      "Sí",
      "Guerrero",
      "agil, fuerte",
      "-12",
      "Rey | reina | madre",
    ]);
    expect(cellOf(plan, "t")).toEqual({ text: "hola" });
    expect(cellOf(plan, "n")).toEqual({ number: 1234.5 });
    expect(cellOf(plan, "c")).toEqual({ checked: true });
    expect(cellOf(plan, "s")).toEqual({ option_id: "o1" });
    expect(cellOf(plan, "m")).toEqual({ option_ids: ["o1", "o2"] });
    expect(cellOf(plan, "d")).toEqual({ day: -12, precision: "day" });
    expect(cellOf(plan, "r")).toEqual({ page_ids: [UUID(1), UUID(2)] });
    expect(plan.create[0]!.problems).toEqual([]);
  });

  it("acepta 1234.5 y casillas variadas", () => {
    expect(cellOf(one(["X", "", "1234.5"]), "n")).toEqual({ number: 1234.5 });
    for (const [v, b] of [
      ["no", false],
      ["TRUE", true],
      ["false", false],
      ["1", true],
      ["0", false],
    ] as const) {
      expect(cellOf(one(["X", "", "", v]), "c")).toEqual({ checked: b });
    }
  });

  it("celda vacía no entra en cells", () => {
    expect(one(["X", "", "", "", "", "", "", ""]).create[0]!.cells).toEqual([]);
  });

  it("problemas por celda sin perder las demás", () => {
    const bad = one(["X", "ok", "1.234,5", "quizá", "Nada", "Ágil, Zzz", "1.5", "Fantasma"]);
    const row = bad.create[0]!;
    expect(row.cells.map((c) => c.columnId)).toEqual(["t"]);
    expect(row.problems).toHaveLength(6);
    expect(row.problems).toContain(es.csv.plan.invalidNumber("Nivel", "1.234,5"));
    expect(row.problems.join("\n")).toContain("Nada");
    expect(row.problems.join("\n")).toContain("Fantasma");
    expect(one(["X", "", "", "", "", "", "", "Repe"]).create[0]!.problems).toEqual([
      es.csv.plan.ambiguousPage("Aliados", "Repe"),
    ]);
  });

  it("quita la comilla de guarda solo ante = + - @", () => {
    expect(one(["'=SUMA(1)", "'=SUMA(1)"]).create[0]!.title).toBe("=SUMA(1)");
    expect(cellOf(one(["X", "'=SUMA(1)"]), "t")).toEqual({ text: "=SUMA(1)" });
    expect(cellOf(one(["X", "'hola"]), "t")).toEqual({ text: "'hola" });
  });

  it("etiquetas y títulos con separador dentro no rompen", () => {
    expect(cellOf(one(["X", "", "", "", "Mago, oscuro"]), "s")).toEqual({ option_id: "o2" });
    expect(cellOf(one(["X", "", "", "", "", "Sabio, viejo, Ágil"]), "m")).toEqual({
      option_ids: ["o3", "o1"],
    });
    expect(cellOf(one(["X", "", "", "", "", "", "", "Reina | Madre | Rey"]), "r")).toEqual({
      page_ids: [UUID(2), UUID(1)],
    });
  });

  it("importar lo que ya existe no crea nada", () => {
    const plan = planImport(context, [["Nombre"], ["Aldric"]]);
    expect(plan.create).toEqual([]);
    expect(plan.update).toHaveLength(1);
  });

  it("el tope de relaciones cuenta ids distintos", () => {
    const pages = Array.from({ length: MAX_RELATED_PAGES + 1 }, (_, i) => ({
      id: UUID(100 + i),
      title: `Pag${i}`,
    }));
    const ctx: ImportContext = { ...context, pages };
    const titles = (n: number) => pages.slice(0, n).map((p) => p.title);
    const run = (cell: string) =>
      planImport(ctx, [
        ["Nombre", "Aliados"],
        ["X", cell],
      ]).create[0]!;
    const ok = run(titles(MAX_RELATED_PAGES).join(" | "));
    expect(ok.problems).toEqual([]);
    expect(ok.cells[0]!.value).toEqual({
      page_ids: pages.slice(0, MAX_RELATED_PAGES).map((p) => p.id),
    });
    const over = run(titles(MAX_RELATED_PAGES + 1).join(" | "));
    expect(over.cells).toEqual([]);
    expect(over.problems).toEqual([
      es.csv.plan.tooManyPages("Aliados", MAX_RELATED_PAGES, MAX_RELATED_PAGES + 1),
    ]);
    // 50 distintos más un repetido: tras quitar repetidos son 50, pasa.
    const dup = run([...titles(MAX_RELATED_PAGES), "pag0"].join(" | "));
    expect(dup.problems).toEqual([]);
    expect(dup.cells[0]!.value).toEqual({
      page_ids: pages.slice(0, MAX_RELATED_PAGES).map((p) => p.id),
    });
  });

  it("ignora huecos vacíos en las listas", () => {
    expect(cellOf(one(["X", "", "", "", "", "Ágil, "]), "m")).toEqual({ option_ids: ["o1"] });
    const plan = one(["X", "", "", "", "", "", "", "Rey | "]);
    expect(plan.create[0]!.problems).toEqual([]);
    expect(cellOf(plan, "r")).toEqual({ page_ids: [UUID(1)] });
  });
});
