import { describe, expect, it } from "vitest";
import { draftOfPin, draftToFields, emptyDraft, normalizeDraft, patchDraft } from "./pin-draft";
import type { Pin } from "./types";

const pin: Pin = {
  id: "p1",
  roomId: "r1",
  dx: 1,
  dy: 2,
  kind: "stairs",
  label: "Bajada",
  quantity: 1,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "floor", floorId: "f2", floorName: "Sótano" },
};

describe("pin-draft", () => {
  it("el borrador vacío es un enemigo suelto", () => {
    expect(emptyDraft()).toMatchObject({ kind: "enemy", quantity: "1", targetFloorId: null });
  });

  it("el borrador de un pin trae sus valores y su destino", () => {
    expect(draftOfPin(pin)).toEqual({
      checkTarget: "",
      checkDice: "",
      damageDice: "",
      kind: "stairs",
      label: "Bajada",
      quantity: "1",
      notes: "",
      targetPageId: null,
      targetPageTitle: null,
      targetFloorId: "f2",
      playerVisible: false,
      beast: null,
    });
    const withPage = draftOfPin({
      ...pin,
      kind: "npc",
      target: { kind: "page", pageId: "pg", title: "Mira", icon: null },
    });
    expect(withPage.targetPageId).toBe("pg");
    expect(withPage.targetPageTitle).toBe("Mira");
    expect(withPage.targetFloorId).toBeNull();
  });

  it("«Visible para jugadores»: arranca apagado, se copia del pin y viaja al guardar", () => {
    expect(emptyDraft().playerVisible).toBe(false);
    expect(draftOfPin({ ...pin, playerVisible: true }).playerVisible).toBe(true);
    const on = patchDraft(emptyDraft(), { playerVisible: true });
    expect(on.playerVisible).toBe(true);
    expect(draftToFields(on, { dx: 0, dy: 0 })?.player_visible).toBe(true);
    expect(draftToFields(emptyDraft(), { dx: 0, dy: 0 })?.player_visible).toBe(false);
  });

  it("cambiar el tipo a otro que no es escalera suelta el piso destino", () => {
    const stairs = draftOfPin(pin);
    expect(patchDraft(stairs, { kind: "loot" }).targetFloorId).toBeNull();
    expect(patchDraft(stairs, { kind: "stairs" }).targetFloorId).toBe("f2");
    expect(patchDraft(stairs, { label: "Otra" }).targetFloorId).toBe("f2");
  });

  it("arma los campos de savePin con el lugar dado", () => {
    const draft = {
      ...emptyDraft(),
      label: "  Orco  ",
      quantity: "3",
      notes: " nota ",
      targetPageId: "pg",
      targetPageTitle: "Clan",
    };
    expect(draftToFields(draft, { dx: 2, dy: 1 })).toEqual({
      check_target: null,
      check_dice: "",
      damage_dice: "",
      beast: null,
      dx: 2,
      dy: 1,
      kind: "enemy",
      label: "Orco",
      quantity: 3,
      notes: "nota",
      target_page_id: "pg",
      target_floor_id: null,
      player_visible: false,
    });
    // sin lugar fijo: los dos van null
    expect(draftToFields(draft, { dx: null, dy: null })).toMatchObject({ dx: null, dy: null });
  });

  it("una cantidad fuera de 1–999 o que no es entera no se arma", () => {
    for (const bad of ["0", "1000", "", "2.5", "-1", "abc"]) {
      expect(draftToFields({ ...emptyDraft(), quantity: bad }, { dx: 0, dy: 0 })).toBeNull();
    }
    for (const good of ["1", "999", "42"]) {
      expect(draftToFields({ ...emptyDraft(), quantity: good }, { dx: 0, dy: 0 })).not.toBeNull();
    }
  });

  it("solo una escalera lleva el piso destino al guardar", () => {
    const loose = { ...emptyDraft(), kind: "loot" as const, targetFloorId: "f2" };
    expect(draftToFields(loose, { dx: 0, dy: 0 })?.target_floor_id).toBeNull();
  });
  it("elegir una página suelta el piso destino, y elegir un piso suelta la página", () => {
    const stairs = draftOfPin(pin);
    const withPage = patchDraft(stairs, { targetPageId: "pg", targetPageTitle: "Mira" });
    expect(withPage.targetPageId).toBe("pg");
    expect(withPage.targetFloorId).toBeNull();
    const back = patchDraft(withPage, { targetFloorId: "f3" });
    expect(back.targetFloorId).toBe("f3");
    expect(back.targetPageId).toBeNull();
    expect(back.targetPageTitle).toBeNull();
  });

  it("quitar un destino no toca el otro, y otros cambios tampoco", () => {
    const stairs = draftOfPin(pin);
    expect(patchDraft(stairs, { targetPageId: null, targetPageTitle: null }).targetFloorId).toBe(
      "f2",
    );
    expect(patchDraft(stairs, { targetFloorId: null }).targetPageId).toBeNull();
    expect(patchDraft(stairs, { label: "x" }).targetFloorId).toBe("f2");
  });

  it("nunca arma los dos destinos a la vez", () => {
    const both = { ...draftOfPin(pin), targetPageId: "pg", targetPageTitle: "Mira" };
    const fields = draftToFields(both, { dx: 0, dy: 0 });
    expect(fields?.target_page_id === null || fields?.target_floor_id === null).toBe(true);
  });

  it("al abrir un pin, un piso destino que es el actual o ya no existe pasa a null", () => {
    const floors = [{ id: "f3", name: "Torre" }];
    expect(normalizeDraft(draftOfPin(pin), floors).targetFloorId).toBeNull();
    const ok = { ...draftOfPin(pin), targetFloorId: "f3" };
    expect(normalizeDraft(ok, floors).targetFloorId).toBe("f3");
    expect(normalizeDraft(emptyDraft(), floors).targetFloorId).toBeNull();
  });
});
