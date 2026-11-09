import { describe, expect, it } from "vitest";
import {
  MAX_LAYERS,
  MAX_MAP_BYTES,
  MAX_MAP_SIDE,
  MAX_PINS,
  THUMB_SIDE,
  WARN_MAP_BYTES,
} from "./limits";
import { layerInput, mapInput, pinInput } from "./schema";

const ID = "00000000-0000-4000-8000-0000000000a1";

describe("límites", () => {
  it("coinciden con las Global Constraints", () => {
    expect(MAX_MAP_SIDE).toBe(8000);
    expect(THUMB_SIDE).toBe(480);
    expect(MAX_MAP_BYTES).toBe(30 * 1024 * 1024);
    expect(WARN_MAP_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_LAYERS).toBe(12);
    expect(MAX_PINS).toBe(300);
  });
});

describe("pinInput", () => {
  const valid = {
    layerId: ID,
    x: 10,
    y: 20,
    label: "Torre",
    icon: "castle",
    color: "gold",
    targetPageId: null,
    targetMapId: null,
  };

  it("acepta un pin válido", () => {
    expect(pinInput.safeParse(valid).success).toBe(true);
  });

  it("acepta un pin sin capa y con destino a una página", () => {
    expect(pinInput.safeParse({ ...valid, layerId: null, targetPageId: ID }).success).toBe(true);
  });

  it("rechaza coordenadas negativas o que no son número", () => {
    expect(pinInput.safeParse({ ...valid, x: -1 }).success).toBe(false);
    expect(pinInput.safeParse({ ...valid, y: -0.5 }).success).toBe(false);
    expect(pinInput.safeParse({ ...valid, x: Number.NaN }).success).toBe(false);
    expect(pinInput.safeParse({ ...valid, y: Number.POSITIVE_INFINITY }).success).toBe(false);
  });

  it("rechaza coordenadas más allá del lado máximo del mapa", () => {
    expect(pinInput.safeParse({ ...valid, x: MAX_MAP_SIDE }).success).toBe(true);
    expect(pinInput.safeParse({ ...valid, x: MAX_MAP_SIDE + 1 }).success).toBe(false);
    expect(pinInput.safeParse({ ...valid, y: MAX_MAP_SIDE + 1 }).success).toBe(false);
  });

  it("rechaza una etiqueta de más de 80 letras", () => {
    expect(pinInput.safeParse({ ...valid, label: "a".repeat(80) }).success).toBe(true);
    expect(pinInput.safeParse({ ...valid, label: "a".repeat(81) }).success).toBe(false);
  });

  it("rechaza un ícono o un color desconocido", () => {
    expect(pinInput.safeParse({ ...valid, icon: "dragon" }).success).toBe(false);
    expect(pinInput.safeParse({ ...valid, color: "naranja" }).success).toBe(false);
  });

  it("rechaza dos destinos a la vez", () => {
    expect(pinInput.safeParse({ ...valid, targetPageId: ID, targetMapId: ID }).success).toBe(false);
  });
});

describe("mapInput", () => {
  it("acepta un nombre", () => {
    expect(mapInput.safeParse({ name: "Costa Norte" }).success).toBe(true);
  });

  it("rechaza un nombre vacío, de solo espacios o de más de 120 letras", () => {
    expect(mapInput.safeParse({ name: "" }).success).toBe(false);
    expect(mapInput.safeParse({ name: "   " }).success).toBe(false);
    expect(mapInput.safeParse({ name: "a".repeat(121) }).success).toBe(false);
  });
});

describe("layerInput", () => {
  it("acepta una capa válida", () => {
    expect(layerInput.safeParse({ name: "Rutas", opacity: 0.5 }).success).toBe(true);
  });

  it("rechaza una opacidad fuera de 0..1", () => {
    expect(layerInput.safeParse({ name: "Rutas", opacity: 1.5 }).success).toBe(false);
    expect(layerInput.safeParse({ name: "Rutas", opacity: -0.1 }).success).toBe(false);
  });

  it("rechaza un nombre vacío o de más de 60 letras", () => {
    expect(layerInput.safeParse({ name: "", opacity: 1 }).success).toBe(false);
    expect(layerInput.safeParse({ name: "a".repeat(61), opacity: 1 }).success).toBe(false);
  });
});
