import { describe, expect, it } from "vitest";
import {
  imageBounds,
  isDragClick,
  isInternalHref,
  isModifiedClick,
  layersOn,
  mapImageUrl,
  maxBoundsFor,
  maxZoomFor,
  pinMarker,
  pinWrapClass,
  stackedLayers,
  visiblePins,
} from "./viewer";
import type { MapLayer, MapPin } from "./types";

const layer = (id: string, position: string, opacity = 1): MapLayer => ({
  id,
  name: id,
  assetId: `asset-${id}`,
  opacity,
  position,
});

const pin = (over: Partial<MapPin>): MapPin => ({
  id: "p1",
  layerId: null,
  x: 10,
  y: 20,
  label: "Castillo",
  icon: "castle",
  color: "gold",
  target: { kind: "none" },
  ...over,
});

const iconSvg = (key: string) => `<svg data-key="${key}"></svg>`;
const ctx = { worldSlug: "eldoria", mapId: "map-1", iconSvg };

describe("geometría del visor", () => {
  it("los límites de la imagen son [[0,0],[alto,ancho]]", () => {
    expect(imageBounds({ width: 800, height: 600 })).toEqual([
      [0, 0],
      [600, 800],
    ]);
  });

  it("maxBounds deja un 20 % de margen por cada lado", () => {
    expect(maxBoundsFor({ width: 800, height: 600 })).toEqual([
      [-120, -160],
      [720, 960],
    ]);
  });

  it("el margen se puede cambiar", () => {
    expect(maxBoundsFor({ width: 100, height: 100 }, 0)).toEqual([
      [0, 0],
      [100, 100],
    ]);
  });

  it("el zoom máximo es el encaje más 3 niveles", () => {
    expect(maxZoomFor(-1.25)).toBe(1.75);
    expect(maxZoomFor(0)).toBe(3);
  });
});

describe("imágenes", () => {
  it("usa la ruta estable del mundo", () => {
    expect(mapImageUrl("eldoria", "abc")).toBe("/w/eldoria/mapa/abc");
  });
});

describe("capas", () => {
  it("al empezar están todas encendidas; lo apagado se anota aparte", () => {
    const layers = [layer("a", "a0"), layer("b", "a1")];
    expect(layersOn(layers, {})).toEqual({ a: true, b: true });
    expect(layersOn(layers, { b: true })).toEqual({ a: true, b: false });
    expect(layersOn([], {})).toEqual({});
  });

  it("una capa nueva (que no estaba al empezar) nace encendida", () => {
    expect(layersOn([layer("nueva", "a0")], { vieja: true })).toEqual({ nueva: true });
  });

  it("apila solo las encendidas, por position ascendente (la última queda encima)", () => {
    const layers = [layer("c", "a2"), layer("a", "a0"), layer("b", "a1")];
    expect(stackedLayers(layers, { a: true, b: false, c: true }).map((l) => l.id)).toEqual([
      "a",
      "c",
    ]);
  });

  it("ordena como la base (collate C): mayúsculas antes que minúsculas, sin tocar el original", () => {
    const layers = [layer("lower", "a0"), layer("upper", "Zz"), layer("mid", "a05")];
    const stacked = stackedLayers(layers, { lower: true, upper: true, mid: true });
    expect(stacked.map((l) => l.id)).toEqual(["upper", "lower", "mid"]);
    expect(layers.map((l) => l.id)).toEqual(["lower", "upper", "mid"]);
  });

  it("una capa que no figura en `on` cuenta como apagada", () => {
    expect(stackedLayers([layer("a", "a0")], {})).toEqual([]);
  });

  it("los pines de una capa apagada no se dibujan; los sueltos sí", () => {
    const pins = [
      pin({ id: "suelto", layerId: null }),
      pin({ id: "enA", layerId: "a" }),
      pin({ id: "enB", layerId: "b" }),
    ];
    expect(visiblePins(pins, { a: true, b: false }).map((p) => p.id)).toEqual(["suelto", "enA"]);
  });
});

describe("pinMarker", () => {
  const pageId = "11111111-2222-3333-4444-555555555555";

  it("pin a una página: enlace con data-mention-id y sin recuadro", () => {
    const { html, tooltip } = pinMarker(
      pin({ icon: "page", target: { kind: "page", pageId, pageIcon: "🏰" } }),
      ctx,
    );
    expect(html).toContain('href="/w/eldoria/p/55555555"');
    expect(html).toContain(`data-mention-id="${pageId}"`);
    expect(html).toContain("🏰");
    expect(tooltip).toBeNull();
  });

  it("pin a un mapa: enlace con ?desde= y sin data-mention-id; el recuadro lleva el nombre", () => {
    const { html, tooltip } = pinMarker(
      pin({ target: { kind: "map", mapId: "map-2", mapName: "Las minas" } }),
      ctx,
    );
    expect(html).toContain('href="/w/eldoria/mapas/map-2?desde=map-1"');
    expect(html).not.toContain("data-mention-id");
    expect(tooltip).toBe("Las minas");
  });

  it("pin sin destino: un span sin enlace", () => {
    const { html } = pinMarker(pin({}), ctx);
    expect(html.startsWith("<span")).toBe(true);
    expect(html).not.toContain("href=");
    expect(html).not.toContain("data-mention-id");
  });

  it("pin enmascarado: span gris sin enlace ni data-mention-id ni recuadro", () => {
    const { html, tooltip } = pinMarker(
      pin({ icon: "pin", color: "gray", label: "???", target: { kind: "hidden" } }),
      ctx,
    );
    expect(html.startsWith("<span")).toBe(true);
    expect(html).toContain("???");
    expect(html).toContain("#8a8a8a");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("data-mention-id");
    expect(tooltip).toBeNull();
  });

  it("usa el ícono Lucide de la clave del pin", () => {
    expect(pinMarker(pin({ icon: "ship" }), ctx).html).toContain('data-key="ship"');
  });

  it("«page» sin emoji usa el ícono de reserva", () => {
    const { html } = pinMarker(
      pin({ icon: "page", target: { kind: "page", pageId, pageIcon: null } }),
      ctx,
    );
    expect(html).toContain('data-key="page"');
  });

  it("escapa la etiqueta del GM", () => {
    const { html } = pinMarker(pin({ label: '<img src=x onerror="alert(1)">' }), ctx);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("clics en los pines", () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

  it("un clic normal no está modificado", () => {
    expect(isModifiedClick(click)).toBe(false);
  });

  it("ctrl, cmd, shift, alt o un botón que no es el izquierdo piden dejar al navegador", () => {
    expect(isModifiedClick({ ...click, ctrlKey: true })).toBe(true);
    expect(isModifiedClick({ ...click, metaKey: true })).toBe(true);
    expect(isModifiedClick({ ...click, shiftKey: true })).toBe(true);
    expect(isModifiedClick({ ...click, altKey: true })).toBe(true);
    expect(isModifiedClick({ ...click, button: 1 })).toBe(true);
  });

  it("solo se navega por dentro del sitio", () => {
    expect(isInternalHref("/w/eldoria/p/abc")).toBe(true);
    expect(isInternalHref("//otro.sitio")).toBe(false);
    expect(isInternalHref("/\\otro.sitio")).toBe(false);
    expect(isInternalHref("https://otro.sitio")).toBe(false);
    expect(isInternalHref("")).toBe(false);
    expect(isInternalHref(null)).toBe(false);
  });

  describe("isDragClick", () => {
    const start = { x: 10, y: 10 };

    it("un clic de ratón tras mover más de 5 px es un arrastre", () => {
      expect(isDragClick({ start, detail: 1, x: 30, y: 10 })).toBe(true);
    });

    it("un clic de ratón casi sin movimiento no es un arrastre", () => {
      expect(isDragClick({ start, detail: 1, x: 11, y: 12 })).toBe(false);
    });

    it("sin pulsación previa no es un arrastre", () => {
      expect(isDragClick({ start: null, detail: 1, x: 30, y: 10 })).toBe(false);
    });

    it("un clic de teclado (detail 0, coordenadas del centro) tras una pulsación lejana NO es un arrastre", () => {
      expect(isDragClick({ start, detail: 0, x: 400, y: 300 })).toBe(false);
    });
  });
});

describe("pinWrapClass", () => {
  it("el pin seleccionado lleva la clase de resalte; los demás no", () => {
    expect(pinWrapClass(false)).toBe("wiki-map-pin-wrap");
    expect(pinWrapClass(true)).toBe("wiki-map-pin-wrap is-selected");
  });
});
