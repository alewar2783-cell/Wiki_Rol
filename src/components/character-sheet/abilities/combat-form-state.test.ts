import { describe, expect, test } from "vitest";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";
import { es } from "@/i18n/es";
import {
  emptyDraft,
  emptyMod,
  emptyOption,
  emptyRoll,
  fromDraft,
  toDraft,
  type CombatDraft,
} from "./combat-form-state";

const example = (name: string) => {
  const found = EXAMPLE_ABILITIES.find((ability) => ability.name === name);
  if (!found) throw new Error(name);
  return found.combat;
};
const BATIDO = example("Batido de velocidad");
const DISPARO = example("Disparo certero");

const attack = (patch: Partial<CombatDraft> = {}): CombatDraft => ({
  ...toDraft(DISPARO),
  ...patch,
});

describe("toDraft / fromDraft", () => {
  test.each(EXAMPLE_ABILITIES.map((ability) => [ability.name, ability.combat] as const))(
    "ida y vuelta de %s",
    (_name, combat) => {
      const draft = toDraft(combat);
      expect(draft.enabled).toBe(true);
      expect(fromDraft(draft)).toEqual({ ok: true, combat });
    },
  );

  test("sin nada guardado el borrador queda apagado y guarda null", () => {
    const draft = toDraft(null);
    expect(draft.enabled).toBe(false);
    expect(fromDraft(draft)).toEqual({ ok: true, combat: null });
    // Apagado no valida lo que haya escrito a medias
    expect(fromDraft({ ...emptyDraft(), enabled: false, damageMult: "((" })).toEqual({
      ok: true,
      combat: null,
    });
  });

  test("una mejora a uno mismo y una sin concentración se conservan", () => {
    const draft = { ...toDraft(BATIDO), target: "self" as const };
    const result = fromDraft(draft);
    expect(result.ok && result.combat?.type === "buff" && result.combat.target).toBe("self");
    const none = fromDraft({ ...draft, concentration: false });
    expect(none.ok && none.combat?.concentration).toBeNull();
  });

  test("un ataque nuevo con valores de partida es válido una vez prendido", () => {
    expect(fromDraft({ ...emptyDraft(), enabled: true })).toMatchObject({
      ok: true,
      combat: { type: "attack", target: "enemy", onHit: [] },
    });
  });
});

describe("errores en español", () => {
  const errorsOf = (draft: CombatDraft) => {
    const result = fromDraft(draft);
    if (result.ok) throw new Error("se esperaba un error");
    return result.errors;
  };

  test("una fórmula mala de daño", () => {
    expect(errorsOf(attack({ damageMult: "1,5 +" }))).toEqual([
      es.abilities.combatForm.errors.formula("Daño ×"),
    ]);
  });

  test("dados fuera del sangrado no valen, y dentro del sangrado sí", () => {
    expect(errorsOf(attack({ damageMult: "1d6" }))).toHaveLength(1);
    const bleed = attack({
      onHit: [
        { ...emptyRoll(), options: [{ ...emptyOption(), label: "Torso", damagePerTurn: "1d4" }] },
      ],
    });
    expect(fromDraft(bleed).ok).toBe(true);
    const inMod = attack({
      onHit: [
        {
          ...emptyRoll(),
          options: [
            { ...emptyOption(), label: "Brazo", modifiers: [{ ...emptyMod(), value: "1d4" }] },
          ],
        },
      ],
    });
    expect(errorsOf(inMod)).toEqual([
      es.abilities.combatForm.errors.formula("Efecto 1, opción 1, modificador 1, valor"),
    ]);
  });

  test("probabilidades fuera de rango o no enteras", () => {
    const t = es.abilities.combatForm;
    expect(errorsOf(attack({ concentrationChance: "150" }))).toEqual([
      t.errors.integer(t.where.concentration, 1, 100),
    ]);
    expect(errorsOf(attack({ critBonus: "-3" }))).toHaveLength(1);
    const roll = { ...emptyRoll(), chance: "0", options: [{ ...emptyOption(), label: "A" }] };
    expect(errorsOf(attack({ onHit: [roll] }))).toEqual([
      t.errors.integer("Efecto 1, probabilidad", 1, 100),
    ]);
    expect(errorsOf(attack({ onHit: [{ ...roll, chance: "12,5" }] }))).toHaveLength(1);
  });

  test("falta el nombre de una opción y turnos mal escritos", () => {
    const roll = {
      ...emptyRoll(),
      options: [{ ...emptyOption(), modifiers: [{ ...emptyMod(), value: "2", turns: "0" }] }],
    };
    const errors = errorsOf(attack({ onHit: [roll] }));
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("nombre");
    expect(errors[1]).toContain("turnos");
  });

  test("junta todos los errores y avisa los límites de cantidad", () => {
    const many = Array.from({ length: 7 }, () => ({ ...emptyMod(), value: "1" }));
    const draft = {
      ...toDraft(BATIDO),
      modifiers: many,
      concentration: true,
      concentrationChance: "0",
    };
    expect(errorsOf(draft)).toHaveLength(2);
  });

  test("el segundo nivel de «y además» no admite más niveles", () => {
    const deep = {
      ...emptyRoll(),
      options: [{ ...emptyOption(), label: "B", then: [emptyRoll()] }],
    };
    const draft = attack({
      onHit: [{ ...emptyRoll(), options: [{ ...emptyOption(), label: "A", then: [deep] }] }],
    });
    const result = fromDraft(draft);
    expect(
      result.ok &&
        result.combat?.type === "attack" &&
        result.combat.onHit[0]?.options[0]?.then[0]?.options[0]?.then,
    ).toEqual([]);
  });
});
