import { describe, expect, it } from "vitest";
import { esProposals as t } from "@/i18n/proposals";
import { changeLines, lostText, removesALot, reviewLines, type Proposal } from "./proposals";

const proposal = (rest: Partial<Proposal>): Proposal => ({
  id: "p",
  status: "pending",
  target: "sheet",
  summary: "Un retoque",
  connection: "Claude",
  created_at: "2026-12-23T10:00:00Z",
  reviewed_at: null,
  sheet_id: "s",
  page_id: null,
  title: "Ficha",
  folder: null,
  title_taken: false,
  players_read: false,
  verified: false,
  undone: false,
  undoable: false,
  ops: { valores: {}, nuevos: [], notas: [], objetos: [] },
  seen: {},
  plan: { valores: [], nuevos: [], notas: [], objetos: [] },
  paragraphs: null,
  ...rest,
});

const plain = {
  changed: false,
  shared: false,
  hidden: false,
  nested: false,
  names: null,
  formatted: null,
};

describe("reviewLines", () => {
  it("en la ficha muestra lo que hay hoy y lo que quedaría, sin recortar", () => {
    const long = "palabra ".repeat(100).trim();
    const lines = reviewLines(
      proposal({
        seen: {
          fuerza: { number: 10 },
          historia: {},
          vida: { number: 5 },
          "objeto:soga": { cantidad: 1 },
        },
        ops: {
          valores: {},
          nuevos: [],
          notas: [{ titulo: "Botín", texto: long }],
          objetos: [{ ref: "soga", nombre: "Soga", cuerpo: "De seda" }],
        },
        plan: {
          valores: [
            {
              clave: "fuerza",
              estado: "pisa",
              nombre: "Fuerza",
              tipo: "number",
              actual: { number: 10 },
              nuevo: { number: 12 },
            },
            {
              clave: "historia",
              estado: "entra",
              nombre: "Historia",
              tipo: "text",
              actual: {},
              nuevo: { text: long },
            },
            {
              clave: "vida",
              estado: "pisa",
              nombre: "Vida",
              tipo: "number",
              actual: { number: 6 },
              nuevo: { number: 9 },
            },
            { clave: "oculto", estado: "no_reconocido" },
          ],
          nuevos: [],
          notas: [{ indice: 0, estado: "entra", titulo: "Botín" }],
          objetos: [
            {
              indice: 0,
              estado: "pisa",
              nombre: "Soga",
              ref: "soga",
              item_id: "i",
              actual: { cantidad: 1 },
              nuevo: { cantidad: 3 },
              cuerpo: true,
            },
          ],
        },
      }),
    );
    expect(lines.map((one) => [one.pick, one.before, one.after, one.blocked])).toEqual([
      ["v:fuerza", "10", "12", null],
      ["v:historia", t.empty_value, long, null],
      ["v:vida", "6", "9", t.blocked.changed],
      ["v:oculto", null, null, t.blocked.gone],
      ["o:0", null, "De seda", null],
      ["t:0", null, long, null],
    ]);
    expect(lines[4]!.details).toEqual(["Cantidad: 1 → 3"]);
  });

  it("en el diario avisa lo que cambió después, lo compartido y lo que pierde formato", () => {
    const now = { ...plain, formatted: false };
    const lines = reviewLines(
      proposal({
        target: "journal",
        plan: null,
        seen: null,
        ops: {
          text: "Fin",
          changes: ["a", "b", "c"].map((id) => ({ id, text: id === "a" ? "" : "Nuevo" })),
        },
        paragraphs: {
          a: { ...now, text: "Uno", shared: true, formatted: true },
          b: { ...now, text: "Dos", changed: true },
        },
      }),
    );
    expect(lines.map((one) => [one.pick, one.before, one.after, one.blocked])).toEqual([
      ["c:a", "Uno", "", null],
      ["c:b", "Dos", "Nuevo", t.blocked.changed],
      ["c:c", null, "Nuevo", t.blocked.gone],
      ["text", null, "Fin", null],
    ]);
    expect(lines[0]!.notes).toEqual([t.shared, t.formatted]);
  });

  it("en la wiki dice qué está oculto, adónde va lo nuevo y qué no se puede borrar", () => {
    const [hidden, nested] = reviewLines(
      proposal({
        target: "wiki",
        page_id: "g",
        ops: { changes: ["a", "b"].map((id) => ({ id, text: id === "a" ? "Nuevo" : "" })) },
        paragraphs: {
          a: { ...plain, text: "Uno", hidden: true },
          b: { ...plain, text: "Dos", nested: true, names: ["El traidor"] },
        },
      }),
    );
    expect([hidden!.notes, hidden!.blocked]).toEqual([[t.hiddenParagraph], null]);
    expect([nested!.risky, nested!.notes, nested!.blocked]).toEqual([
      true,
      [t.namesHidden("El traidor")],
      t.blocked.nested,
    ]);
    const [page] = reviewLines(
      proposal({
        target: "wiki",
        folder: "Lugares",
        title_taken: true,
        ops: { title: "La taberna", text: "Hola", changes: [] },
      }),
    );
    expect([page!.name, page!.after, page!.notes]).toEqual([
      t.newPage("La taberna"),
      "Hola",
      [t.inside("Lugares"), t.titleTaken, t.bornHidden],
    ]);
  });
});

it("advierte si borra mucho, aunque lo reemplace por otro texto", () => {
  expect(lostText("uno dos tres", "tres uno")).toBe(3);
  const removing = (before: string, after: string) => {
    const [line] = reviewLines(
      proposal({
        target: "journal",
        ops: { changes: [{ id: "a", text: after }] },
        paragraphs: { a: { ...plain, text: before } },
      }),
    );
    return line!;
  };
  const long = Array.from({ length: 60 }, (_, n) => `palabra${n}`).join(" ");
  expect(removesALot([removing(long, "otra cosa")])).toBe(true);
  expect(removesALot([removing(long, `${long} y sigue`)])).toBe(false);
  expect(removesALot([removing("Uno", ""), removing("Dos", "")])).toBe(false);
  expect(removesALot([removing("Uno", ""), removing("Dos", ""), removing("Tres", "")])).toBe(true);
});

it("el GM ve el cambio ya hecho, con el antes y el después", () => {
  const lines = changeLines({
    id: "p",
    sheet_id: "s",
    title: "Ficha",
    connection: "Claude",
    reviewed_at: "2026-12-23T10:00:00Z",
    verified: false,
    undone: false,
    undoable: true,
    fields: [
      { label: "Fuerza", kind: "number", before: { number: 1 }, after: { number: 2 } },
      { label: "Lema", kind: "text", before: null, after: { text: "Ni un paso" } },
    ],
    items: [{ despues: { nombre: "Soga", cantidad: 2 } }],
    notes: ["Botín", "Un mapa"],
  });
  expect(lines.map((one) => [one.name, one.before, one.after])).toEqual([
    ["Fuerza", "1", "2"],
    ["Lema", null, "Ni un paso"],
    ["Soga", null, null],
    [t.notes, null, "Botín\nUn mapa"],
  ]);
});
