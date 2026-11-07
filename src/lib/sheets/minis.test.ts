import { es } from "@/i18n/es";
import { describe, expect, test } from "vitest";
import {
  durationText,
  groupMinis,
  MAX_MINIS_PER_OWNER,
  MAX_MINIS_PER_PLAYTHROUGH,
  MAX_MODELS_PER_WORLD,
  MINI_NAME_MAX,
  type MiniCard,
  miniRollLabel,
} from "./minis";

const card = (name: string, extra: Partial<MiniCard> = {}): MiniCard => ({
  id: name,
  name,
  portraitAssetId: null,
  templateName: "Compañero",
  starred: false,
  dismissed: false,
  durationKind: null,
  roundsLeft: null,
  ownerParticipationId: null,
  ownerName: null,
  primaryResource: null,
  statuses: [],
  position: "a0",
  ...extra,
});

describe("límites", () => {
  test("coinciden con la spec", () => {
    expect(MAX_MINIS_PER_PLAYTHROUGH).toBe(40);
    expect(MAX_MINIS_PER_OWNER).toBe(20);
    expect(MAX_MODELS_PER_WORLD).toBe(100);
    expect(MINI_NAME_MAX).toBe(80);
  });
});

describe("durationText", () => {
  test("rondas, hasta descansar y sin duración", () => {
    expect(durationText("rounds", 1)).toBe("1 ronda");
    expect(durationText("rounds", 3)).toBe("3 rondas");
    expect(durationText("rounds", 0)).toBe("0 rondas");
    expect(durationText("rest", null)).toBe("Hasta descansar");
    expect(durationText(null, null)).toBe("");
  });
});

describe("groupMinis", () => {
  test("separa las vivas de las despedidas", () => {
    const { alive, dismissed } = groupMinis([
      card("Lobo"),
      card("Sombra", { dismissed: true }),
      card("Búho"),
    ]);
    expect(alive.map((one) => one.name)).toEqual(["Lobo", "Búho"]);
    expect(dismissed.map((one) => one.name)).toEqual(["Sombra"]);
  });

  test("las de estrella van primero y después el orden de la ficha", () => {
    const { alive } = groupMinis([
      card("B", { position: "a1" }),
      card("C", { position: "a2", starred: true }),
      card("A", { position: "a0" }),
    ]);
    expect(alive.map((one) => one.name)).toEqual(["C", "A", "B"]);
  });
});

describe("es.minis.ended", () => {
  test("una sola terminó", () => {
    expect(es.minis.ended(["Lobo gris"])).toBe("Terminó: Lobo gris.");
  });

  test("varias terminaron", () => {
    expect(es.minis.ended(["A", "B"])).toBe("Terminaron: A, B.");
  });
});

describe("miniRollLabel", () => {
  test("con dueño dice «de <personaje>»", () => {
    expect(miniRollLabel("Lobo gris", "Lyra", "Tirar Ataque")).toBe(
      "Lobo gris (de Lyra) · Tirar Ataque",
    );
  });

  test("una suelta lleva solo su nombre", () => {
    expect(miniRollLabel("Sombra", null, "Tirar Ataque")).toBe("Sombra · Tirar Ataque");
  });

  test("sin etiqueta queda solo quién tira", () => {
    expect(miniRollLabel("Lobo gris", "Lyra", "")).toBe("Lobo gris (de Lyra)");
  });

  test("nunca pasa de las 100 letras del registro", () => {
    const label = miniRollLabel("x".repeat(80), "y".repeat(60), "Tirar Ataque");
    expect(label.length).toBeLessThanOrEqual(100);
    expect(label.endsWith("…")).toBe(true);
  });
});
