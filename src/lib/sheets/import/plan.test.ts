import { describe, expect, test } from "vitest";
import { describeValue, reviewNote } from "./describe";
import { IMPORT_LIMITS } from "./format";
import {
  batchPayload,
  defaultPicks,
  pickNew,
  pickNote,
  pickValue,
  type Plan,
  planSchema,
  savePayload,
  splitIntoBatches,
} from "./plan";
import { parseAiResponse } from "./validate";

// Todo inventado: ninguna ficha real.
const SHEET_ID = "11111111-1111-4111-8111-111111111111";
const targets = [
  { key: "fuerza", kind: "number" as const },
  { key: "vida", kind: "resource" as const },
];

const parse = (extra: Record<string, unknown>) => {
  const result = parseAiResponse(
    JSON.stringify({ formato: "wikirol-ficha/1", ficha_id: SHEET_ID, ...extra }),
    { sheetId: SHEET_ID, targets },
  );
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

const news = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ref: `cosa_${index}`,
    nombre: `Cosa ${index}`,
    tipo: "number",
    valor: { number: index },
  }));

describe("tandas", () => {
  test("una ficha chica es una sola tanda, con todos sus valores", () => {
    const batches = splitIntoBatches(
      parse({ valores: { fuerza: { number: 3 } }, nuevos: news(2), notas: "hola" }),
    );
    expect(batches).toHaveLength(1);
    expect(batches[0]?.values.map((line) => line.key)).toEqual(["fuerza"]);
  });

  test("100 cosas y 90 notas se parten en tandas que la base acepta", () => {
    // El archivo admite 50 campos nuevos por respuesta: el resto va en otra respuesta; las notas sí
    const notes = Array.from({ length: 90 }, (_, index) => ({ titulo: `N${index}`, texto: "x" }));
    const batches = splitIntoBatches(
      parse({ valores: { fuerza: { number: 3 } }, nuevos: news(50), notas: notes }),
    );
    expect(batches).toHaveLength(3);
    for (const batch of batches) {
      expect(batch.newFields.length).toBeLessThanOrEqual(IMPORT_LIMITS.batchNewFields);
      expect(batch.notes.length).toBeLessThanOrEqual(IMPORT_LIMITS.batchNotes);
    }
    // Los valores van solo en la primera; no se pierde ni se repite ninguna nota
    expect(batches[1]?.values).toEqual([]);
    expect(batches.flatMap((batch) => batch.notes.map((note) => note.title))).toEqual(
      notes.map((note) => note.titulo),
    );
  });

  test("una línea inválida no viaja y no frena el resto", () => {
    const batch = splitIntoBatches(
      parse({
        valores: { fuerza: { number: "no" }, vida: { current: 1, max: 2 } },
        nuevos: [{ nombre: "Mal", tipo: "number", valor: "texto" }, ...news(1)],
      }),
    )[0];
    expect(Object.keys(batchPayload(batch!).valores)).toEqual(["vida"]);
    expect(batchPayload(batch!).nuevos.map((item) => item.nombre)).toEqual(["Cosa 0"]);
  });

  test("el «ref» de la IA viaja con el campo nuevo", () => {
    const payload = batchPayload(splitIntoBatches(parse({ nuevos: news(1) }))[0]!);
    expect(payload.nuevos[0]).toMatchObject({ ref: "cosa_0", nombre: "Cosa 0", tipo: "number" });
  });

  test("la IA puede poner el nombre de la tanda", () => {
    expect(parse({ tanda: "reliquias" }).batch).toBe("reliquias");
    expect(parse({}).batch).toBeNull();
  });
});

describe("guardar", () => {
  const payload = batchPayload(
    splitIntoBatches(
      parse({
        valores: { fuerza: { number: 3 }, vida: { current: 5, max: 9 } },
        nuevos: news(2),
        notas: [{ titulo: "A", texto: "uno" }],
      }),
    )[0]!,
  );
  const plan: Plan = planSchema.parse({
    valores: [
      {
        clave: "fuerza",
        estado: "pisa",
        campo_id: "f1",
        tipo: "number",
        actual: { number: 16 },
        nuevo: { number: 3 },
      },
      {
        clave: "vida",
        estado: "entra",
        campo_id: "f2",
        tipo: "resource",
        actual: { current: 0, max: 0 },
        nuevo: { current: 5, max: 9 },
      },
    ],
    nuevos: [
      {
        indice: 0,
        estado: "entra",
        nombre: "Cosa 0",
        tipo: "number",
        ref: "cosa_0",
        nuevo: { number: 0 },
      },
      // Ya existía por su «ref»: se actualiza, y la vista previa trae la clave y el valor mostrado
      {
        indice: 1,
        estado: "pisa",
        nombre: "Cosa 1",
        tipo: "number",
        ref: "cosa_1",
        clave: "cosa_1_ab12",
        campo_id: "f3",
        actual: { number: 7 },
        nuevo: { number: 1 },
      },
    ],
    notas: [{ indice: 0, estado: "entra", titulo: "A" }],
  });

  test("lo que entra viene marcado y lo que se pisa, no", () => {
    const picks = defaultPicks(plan);
    expect(picks.has(pickValue("vida"))).toBe(true);
    expect(picks.has(pickValue("fuerza"))).toBe(false);
    expect(picks.has(pickNew(0))).toBe(true);
    expect(picks.has(pickNew(1))).toBe(false);
    expect(picks.has(pickNote(0))).toBe(true);
  });

  test("«vistos» lleva el valor mostrado de cada campo que cambia, también por «ref»", () => {
    const picks = new Set([...defaultPicks(plan), pickValue("fuerza"), pickNew(1)]);
    const body = savePayload(payload, plan, picks);
    expect(body.vistos).toEqual({
      fuerza: { number: 16 },
      vida: { current: 0, max: 0 },
      cosa_1_ab12: { number: 7 },
    });
    expect(Object.keys(body.valores).sort()).toEqual(["fuerza", "vida"]);
    expect(body.nuevos.map((item) => item.ref)).toEqual(["cosa_0", "cosa_1"]);
    expect(body.notas).toHaveLength(1);
  });

  test("lo que no se marca no viaja, ni su «visto»", () => {
    const body = savePayload(payload, plan, new Set([pickValue("vida")]));
    expect(Object.keys(body.valores)).toEqual(["vida"]);
    expect(body.nuevos).toEqual([]);
    expect(body.vistos).toEqual({ vida: { current: 0, max: 0 } });
  });

  test("una línea que la base dejó «para revisar» nunca viaja, aunque esté marcada", () => {
    const flagged: Plan = planSchema.parse({
      valores: [
        { clave: "fuerza", estado: "revisar", motivo: "valor_invalido" },
        { clave: "otra", estado: "no_reconocido" },
      ],
      nuevos: [{ indice: 0, estado: "revisar", motivo: "tope_importacion" }],
      notas: [],
    });
    const all = new Set([pickValue("fuerza"), pickValue("otra"), pickNew(0)]);
    const body = savePayload(payload, flagged, all);
    expect(body).toEqual({ valores: {}, nuevos: [], notas: [], vistos: {} });
  });
});

describe("mostrar valores y pasar a notas", () => {
  const texts = { yes: "sí", no: "no", empty: "vacío" };
  test("cada tipo se lee corto", () => {
    expect(describeValue("number", { number: 16 }, texts)).toBe("16");
    expect(describeValue("resource", { current: 7, max: 10 }, texts)).toBe("7 / 10");
    expect(describeValue("training", { current: 2, target: 8 }, texts)).toBe("2 / 8");
    expect(describeValue("dice", { notation: "1d8+3" }, texts)).toBe("1d8+3");
    expect(describeValue("status", { on: true }, texts)).toBe("sí");
    expect(describeValue("checkbox", { checked: false }, texts)).toBe("no");
    expect(describeValue("text", { text: "" }, texts)).toBe("vacío");
    expect(describeValue("text", { text: "x".repeat(300) }, texts)).toHaveLength(141);
    expect(describeValue("number", undefined, texts)).toBe("vacío");
  });

  test("pasar a Notas no pierde nada, aunque sea larguísimo", () => {
    const raw = { relato: "palabra ".repeat(6000) };
    const notes = reviewNote("Para revisar: relato", raw);
    expect(notes.length).toBeGreaterThan(1);
    for (const note of notes) expect(note.text.length).toBeLessThanOrEqual(IMPORT_LIMITS.noteText);
    expect(notes.map((note) => note.text).join("")).toBe(JSON.stringify(raw, null, 2));
  });
});
