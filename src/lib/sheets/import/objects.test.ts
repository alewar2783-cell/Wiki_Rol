import { describe, expect, test } from "vitest";
import {
  batchPayload,
  defaultPicks,
  pickObject,
  planSchema,
  savePayload,
  splitIntoBatches,
} from "./plan";
import { parseAiResponse } from "./validate";

// Todo inventado: ninguna ficha real.
const SHEET_ID = "11111111-1111-4111-8111-111111111111";

const parse = (extra: Record<string, unknown>) => {
  const result = parseAiResponse(
    JSON.stringify({ formato: "wikirol-ficha/1", ficha_id: SHEET_ID, ...extra }),
    { sheetId: SHEET_ID, targets: [] },
  );
  if (!result.ok) throw new Error(`${result.error} ${result.part ?? ""}`);
  return result.value;
};

const daga = {
  ref: "objeto-daga-1",
  nombre: "Daga de ejemplo",
  cantidad: 2,
  tipos: ["Poli", "Arma"],
  rareza: "Raro",
  equipado: true,
  usos: 5,
  efectos: "Corta; +1 al ataque",
  espacio: "armas",
  costo_espacio: 1,
  cuerpo: "Texto largo del objeto.",
  habilidades: ["hab-golpe-1"],
};

const many = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ ref: `obj-${index}`, nombre: `Objeto ${index}` }));

describe("sección objetos", () => {
  test("un archivo sin objetos sigue importando (sección opcional)", () => {
    const parsed = parse({});
    expect(parsed.objects).toEqual([]);
    expect(batchPayload(splitIntoBatches(parsed)[0]!).objetos).toBeUndefined();
  });

  test("un objeto completo se lee con sus campos", () => {
    const parsed = parse({ objetos: [daga] });
    expect(parsed.hasErrors).toBe(false);
    expect(parsed.objects[0]).toMatchObject({
      ref: "objeto-daga-1",
      name: "Daga de ejemplo",
      invalid: false,
    });
    expect(parsed.objects[0]!.object).toMatchObject({
      cantidad: 2,
      tipos: ["Poli", "Arma"],
      equipado: true,
    });
  });

  test("los valores por defecto: cantidad 1, sin tipos, sin equipar", () => {
    const parsed = parse({ objetos: [{ ref: "a", nombre: "Soga" }] });
    expect(parsed.objects[0]!.object).toMatchObject({
      cantidad: 1,
      tipos: [],
      equipado: false,
      habilidades: [],
    });
  });

  test("sin ref, con clave de más o con un tope pasado: línea inválida, el resto sigue", () => {
    const parsed = parse({
      objetos: [
        { nombre: "Sin ref" },
        { ref: "x", nombre: "Con extra", poder: 9 },
        { ref: "y", nombre: "Mucho", cantidad: 2_000_000 },
        { ref: "z", nombre: "Bien" },
      ],
    });
    expect(parsed.objects.map((line) => line.invalid)).toEqual([true, true, true, false]);
    expect(parsed.objects[0]!.name).toBe("Sin ref");
    expect(parsed.hasErrors).toBe(true);
    // Lo inválido no viaja; lo bueno sí
    expect(splitIntoBatches(parsed)[0]!.objects).toHaveLength(1);
  });

  test("un ref repetido en el archivo: el primero entra, el segundo queda para revisar", () => {
    const parsed = parse({
      objetos: [
        { ref: "a", nombre: "Uno" },
        { ref: "a", nombre: "Otro" },
      ],
    });
    expect(parsed.objects.map((line) => line.invalid)).toEqual([false, true]);
  });

  test("el cuerpo es texto de hasta 20 000 caracteres", () => {
    expect(
      parse({ objetos: [{ ref: "a", nombre: "A", cuerpo: "x".repeat(20_000) }] }).hasErrors,
    ).toBe(false);
    expect(
      parse({ objetos: [{ ref: "a", nombre: "A", cuerpo: "x".repeat(20_001) }] }).hasErrors,
    ).toBe(true);
  });

  test("100 objetos van en 3 tandas de hasta 40 y los valores solo en la primera", () => {
    const batches = splitIntoBatches(parse({ objetos: many(100) }));
    expect(batches.map((batch) => batch.objects.length)).toEqual([40, 40, 20]);
  });

  test("más de 300 objetos no entran en un archivo", () => {
    const result = parseAiResponse(
      JSON.stringify({ formato: "wikirol-ficha/1", ficha_id: SHEET_ID, objetos: many(301) }),
      { sheetId: SHEET_ID, targets: [] },
    );
    expect(result).toMatchObject({ ok: false, error: "bad_shape", part: "objetos" });
  });

  test("guardar: solo los objetos marcados, con el valor visto de los que ya existían", () => {
    const parsed = parse({
      objetos: [
        { ref: "a", nombre: "Nuevo" },
        { ref: "b", nombre: "Ya estaba" },
      ],
    });
    const batch = splitIntoBatches(parsed)[0]!;
    const payload = batchPayload(batch);
    const plan = planSchema.parse({
      valores: [],
      nuevos: [],
      notas: [],
      objetos: [
        { indice: 0, estado: "entra", ref: "a", nombre: "Nuevo" },
        { indice: 1, estado: "pisa", ref: "b", nombre: "Ya estaba", actual: { cantidad: 3 } },
      ],
    });
    expect([...defaultPicks(plan)]).toEqual([pickObject(0)]);
    const saved = savePayload(payload, plan, new Set([pickObject(0), pickObject(1)]));
    expect(saved.objetos?.map((item) => item.ref)).toEqual(["a", "b"]);
    expect(saved.vistos).toEqual({ "objeto:b": { cantidad: 3 } });
    const none = savePayload(payload, plan, new Set());
    expect(none.objetos).toBeUndefined();
  });

  test("una vista previa sin objetos (base anterior) sigue siendo válida", () => {
    expect(planSchema.parse({ valores: [], nuevos: [], notas: [] }).objetos).toEqual([]);
  });
});
