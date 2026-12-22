import { describe, expect, it } from "vitest";
import { calculate } from "./calc";
import { dataOfForm, emptyForm, formOf, NEW, speciesFormOf } from "./form";
import { dataOf } from "./schema";
import { factoryLibrary, recipeOf } from "./test-library";
import { emptyRecipe, type Piece, PIECE_KINDS } from "./types";

const lib = factoryLibrary();
const refsOf = (form: { typeId: string; groupId: string; abilityId: string }) => ({
  typeId: form.typeId || null,
  groupId: form.groupId || null,
  abilityId: form.abilityId || null,
});

describe("el formulario de una pieza", () => {
  it.each(PIECE_KINDS)("%s: con el nombre alcanza", (kind) => {
    const form = { ...emptyForm(kind, lib, emptyRecipe()), name: "Nueva" };
    expect(dataOfForm(form, refsOf(form))).not.toBeNull();
  });

  it.each(PIECE_KINDS)("%s: abrir y guardar sin tocar nada no cambia nada", (kind) => {
    for (const piece of lib[kind] as Piece[]) {
      const form = formOf(piece, lib, emptyRecipe());
      expect(dataOfForm(form, refsOf(form)), piece.name).toEqual(dataOf(piece));
    }
  });

  it("un número que no se entiende no se guarda", () => {
    const form = emptyForm("modifier", lib, emptyRecipe());
    const changes = form.changes.map((one) => ({ ...one, value: "mucho" }));
    expect(dataOfForm({ ...form, name: "X", changes }, refsOf(form))).toBeNull();
    const species = emptyForm("species", lib, emptyRecipe());
    const stats = { ...species.stats, hp: "" };
    expect(dataOfForm({ ...species, name: "X", stats }, refsOf(species))).toBeNull();
  });

  it("«crear uno nuevo» nunca se guarda como si fuera un id", () => {
    const form = { ...emptyForm("species", lib, emptyRecipe()), name: "X", typeId: NEW };
    expect(dataOfForm(form, refsOf(form))).toBeNull();
  });

  it("convertir en especie conserva los números, las habilidades y las reglas", () => {
    const recipe = recipeOf(lib, "arana", ["gigante", "jefe", "venenoso"], [["armadura", "oro"]]);
    const beast = calculate(lib, recipe)!;
    const form = speciesFormOf(lib, recipe)!;
    const data = dataOfForm(form, refsOf(form));
    expect(form.name).toBe(beast.name);
    expect(data).toMatchObject({
      stats: Object.fromEntries(
        Object.entries(beast.stats).map(([stat, result]) => [stat, result.value]),
      ),
      abilities: beast.abilities.map((one) => one.id),
    });
    for (const rule of beast.rules) expect(form.fights).toContain(rule.text);
    expect(speciesFormOf(lib, emptyRecipe())).toBeNull();
  });
});
