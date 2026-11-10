import { describe, expect, it } from "vitest";
import { MAX_LAYERS, MAX_PINS } from "./limits";
import {
  canMoveLayer,
  destinationMaps,
  layerLimitReached,
  movedLayerPosition,
  newPinInput,
  nextLayerPosition,
  pinFormValue,
  pinLimitReached,
  sanitizePoint,
  sortedLayers,
} from "./editor";
import type { MapLayer, MapPin } from "./types";

const layer = (id: string, position: string): MapLayer => ({
  id,
  name: id,
  assetId: `asset-${id}`,
  opacity: 1,
  position,
});

const size = { width: 1000, height: 600 };

describe("sanitizePoint", () => {
  it("deja los puntos válidos y recorta los que se salen de la imagen", () => {
    expect(sanitizePoint({ x: 10, y: 20 }, size)).toEqual({ x: 10, y: 20 });
    expect(sanitizePoint({ x: -5, y: 700 }, size)).toEqual({ x: 0, y: 600 });
  });

  it("rechaza NaN e infinitos", () => {
    expect(sanitizePoint({ x: Number.NaN, y: 1 }, size)).toBeNull();
    expect(sanitizePoint({ x: 1, y: Number.POSITIVE_INFINITY }, size)).toBeNull();
  });
});

describe("newPinInput", () => {
  it("crea un pin de oro con el ícono genérico, sin etiqueta ni destino ni capa", () => {
    expect(newPinInput({ x: 12.5, y: 30 }, size)).toEqual({
      layerId: null,
      x: 12.5,
      y: 30,
      label: "",
      icon: "pin",
      color: "gold",
      targetPageId: null,
      targetMapId: null,
    });
  });

  it("recorta al borde y devuelve null si el punto no es un número", () => {
    expect(newPinInput({ x: 5000, y: -1 }, size)).toMatchObject({ x: 1000, y: 0 });
    expect(newPinInput({ x: Number.NaN, y: 0 }, size)).toBeNull();
  });
});

describe("pinFormValue", () => {
  const pin = (target: MapPin["target"]): MapPin => ({
    id: "p1",
    layerId: "l1",
    x: 1,
    y: 2,
    label: "Torre",
    icon: "castle",
    color: "red",
    target,
  });

  it("copia lo que se edita y reparte el destino en página o mapa", () => {
    expect(pinFormValue(pin({ kind: "page", pageId: "pg", pageIcon: "🏰" }))).toEqual({
      label: "Torre",
      icon: "castle",
      color: "red",
      layerId: "l1",
      targetPageId: "pg",
      targetMapId: null,
    });
    expect(pinFormValue(pin({ kind: "map", mapId: "m2", mapName: "Otro" }))).toMatchObject({
      targetPageId: null,
      targetMapId: "m2",
    });
    expect(pinFormValue(pin({ kind: "none" }))).toMatchObject({
      targetPageId: null,
      targetMapId: null,
    });
    expect(pinFormValue(pin({ kind: "hidden" }))).toMatchObject({
      targetPageId: null,
      targetMapId: null,
    });
  });
});

describe("orden de capas", () => {
  const layers = [layer("c", "a2"), layer("a", "a0"), layer("b", "a1")];

  it("sortedLayers ordena de abajo hacia arriba sin tocar la lista original", () => {
    expect(sortedLayers(layers).map((l) => l.id)).toEqual(["a", "b", "c"]);
    expect(layers.map((l) => l.id)).toEqual(["c", "a", "b"]);
  });

  it("nextLayerPosition: la primera capa y las siguientes van arriba de todo", () => {
    expect(nextLayerPosition([])).toBe("a0");
    const next = nextLayerPosition(layers);
    expect(next > "a2").toBe(true);
  });

  it("subir una capa la pone entre la siguiente y la que va después", () => {
    const key = movedLayerPosition(layers, "a", "up");
    expect(key).not.toBeNull();
    expect(key! > "a1" && key! < "a2").toBe(true);
  });

  it("subir la penúltima la pone arriba de todo; bajar la segunda, abajo de todo", () => {
    const top = movedLayerPosition(layers, "b", "up");
    expect(top! > "a2").toBe(true);
    const bottom = movedLayerPosition(layers, "b", "down");
    expect(bottom! < "a0").toBe(true);
  });

  it("bajar una capa la pone entre las dos de abajo", () => {
    const key = movedLayerPosition(layers, "c", "down");
    expect(key! > "a0" && key! < "a1").toBe(true);
  });

  it("no hay movimiento en los extremos ni con una capa que no existe", () => {
    expect(movedLayerPosition(layers, "c", "up")).toBeNull();
    expect(movedLayerPosition(layers, "a", "down")).toBeNull();
    expect(movedLayerPosition(layers, "zzz", "up")).toBeNull();
    expect(canMoveLayer(layers, "c", "up")).toBe(false);
    expect(canMoveLayer(layers, "a", "down")).toBe(false);
    expect(canMoveLayer(layers, "b", "up")).toBe(true);
    expect(canMoveLayer(layers, "b", "down")).toBe(true);
    expect(canMoveLayer(layers, "zzz", "up")).toBe(false);
  });

  it("claves iguales no rompen: no hay movimiento", () => {
    const same = [layer("x", "a0"), layer("y", "a0"), layer("z", "a0")];
    expect(movedLayerPosition(same, "x", "up")).toBeNull();
  });
});

describe("destinationMaps", () => {
  it("quita el propio mapa de los destinos", () => {
    const maps = [
      { id: "m1", name: "Este" },
      { id: "m2", name: "Otro" },
    ];
    expect(destinationMaps(maps, "m1")).toEqual([{ id: "m2", name: "Otro" }]);
  });
});

describe("límites", () => {
  it("avisan al llegar al tope y no antes", () => {
    expect(layerLimitReached(MAX_LAYERS - 1)).toBe(false);
    expect(layerLimitReached(MAX_LAYERS)).toBe(true);
    expect(pinLimitReached(MAX_PINS - 1)).toBe(false);
    expect(pinLimitReached(MAX_PINS)).toBe(true);
  });
});
