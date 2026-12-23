import { describe, expect, it } from "vitest";
import { clockInput, readCount } from "./clock";
import { draftToFields, emptyDraft, validTrapDraft } from "./pin-draft";
import { pinShown } from "./play-view";
import { canRollTrap, NO_TRAP, validTrapDice } from "./trap";

describe("pines por partida", () => {
  it("lo que se decide en la partida manda sobre el pin; sin decidir, manda el pin", () => {
    expect(pinShown({ playerVisible: true }, undefined)).toBe(true);
    expect(pinShown({ playerVisible: true }, { resolved: true })).toBe(true);
    expect(pinShown({ playerVisible: true }, { resolved: false, revealed: false })).toBe(false);
    expect(pinShown({ playerVisible: false }, { resolved: false, revealed: true })).toBe(true);
  });
});

describe("trampas", () => {
  it("acepta dados y rechaza lo que no se puede tirar", () => {
    for (const good of ["", "1d20", "2d6 + 3"]) expect(validTrapDice(good)).toBe(true);
    for (const bad of ["hola", "2d6 +", "1d20 + @fuerza"]) expect(validTrapDice(bad)).toBe(false);
  });

  it("solo se tira una trampa con dificultad o daño", () => {
    expect(canRollTrap({ kind: "trap", trap: NO_TRAP })).toBe(false);
    expect(canRollTrap({ kind: "trap", trap: { ...NO_TRAP, target: 12 } })).toBe(true);
    expect(canRollTrap({ kind: "note", trap: { ...NO_TRAP, damageDice: "1d4" } })).toBe(false);
  });

  it("el borrador guarda la tirada de una trampa y la suelta si cambia de tipo", () => {
    const draft = { ...emptyDraft(), kind: "trap" as const, checkTarget: "14", damageDice: "2d6" };
    const place = { dx: null, dy: null };
    expect(validTrapDraft(draft)).toBe(true);
    expect(draftToFields(draft, place)).toMatchObject({ check_target: 14, damage_dice: "2d6" });
    expect(draftToFields({ ...draft, kind: "note" }, place)).toMatchObject({
      check_target: null,
      damage_dice: "",
    });
    for (const checkTarget of ["0", "1000", "x"])
      expect(validTrapDraft({ ...draft, checkTarget })).toBe(false);
  });
});

describe("turnos", () => {
  it("un campo vacío es «no se cuenta» y un texto raro se rechaza", () => {
    expect(readCount(" ", null)).toBeNull();
    expect(readCount("3", null)).toBe(3);
    const fields = { turn: 1, lightLeft: null, encounterEvery: 0, encounterDie: 6, encounters: "" };
    expect(clockInput.safeParse(fields).success).toBe(true);
    expect(clockInput.safeParse({ ...fields, turn: readCount("-1", 0) }).success).toBe(false);
    expect(clockInput.safeParse({ ...fields, encounterDie: 0 }).success).toBe(false);
  });
});
