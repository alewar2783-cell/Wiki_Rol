import { describe, expect, it } from "vitest";
import { draftOfPin, draftToFields, emptyDraft, patchDraft } from "./pin-draft";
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
  target: { kind: "floor", floorId: "f2", floorName: "Sótano" },
};

describe("pin-draft", () => {
  it("el borrador vacío es un enemigo suelto", () => {
    expect(emptyDraft()).toMatchObject({ kind: "enemy", quantity: "1", targetFloorId: null });
  });

  it("el borrador de un pin trae sus valores y su destino", () => {
    expect(draftOfPin(pin)).toEqual({
      kind: "stairs",
      label: "Bajada",
      quantity: "1",
      notes: "",
      targetPageId: null,
      targetPageTitle: null,
      targetFloorId: "f2",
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
      dx: 2,
      dy: 1,
      kind: "enemy",
      label: "Orco",
      quantity: 3,
      notes: "nota",
      target_page_id: "pg",
      target_floor_id: null,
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
});
