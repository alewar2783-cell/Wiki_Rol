import { es } from "@/i18n/es";
import { describe, expect, it } from "vitest";
import {
  clampPoint,
  fromLatLng,
  maskPins,
  PIN_COLOR_KEYS,
  PIN_COLORS,
  PIN_ICONS,
  pinHtml,
  toLatLng,
} from "./pins";
import type { RawPin } from "./types";

describe("coordenadas", () => {
  it("pasa de píxeles de la imagen (y hacia abajo) a lat/lng de Leaflet (y hacia arriba)", () => {
    expect(toLatLng({ x: 10, y: 30 }, 100)).toEqual([70, 10]);
  });

  it("fromLatLng deshace toLatLng", () => {
    const point = { x: 123, y: 456 };
    expect(fromLatLng(toLatLng(point, 800), 800)).toEqual(point);
  });

  it("clampPoint deja el punto dentro de la imagen", () => {
    expect(clampPoint({ x: -5, y: 900 }, { width: 800, height: 600 })).toEqual({ x: 0, y: 600 });
    expect(clampPoint({ x: 400, y: 300 }, { width: 800, height: 600 })).toEqual({ x: 400, y: 300 });
  });
});

describe("claves de íconos y colores", () => {
  it("hay 22 íconos más el especial «page»", () => {
    expect(PIN_ICONS).toHaveLength(23);
    expect(PIN_ICONS).toContain("page");
    for (const key of [
      "pin",
      "castle",
      "city",
      "temple",
      "camp",
      "mountain",
      "forest",
      "ship",
      "port",
      "danger",
      "battle",
      "flag",
      "house",
      "tavern",
      "treasure",
      "fire",
      "water",
      "mine",
      "crossroads",
      "landmark",
      "star",
      "question",
    ]) {
      expect(PIN_ICONS).toContain(key);
    }
  });

  it("PIN_COLOR_KEYS lista las 8 claves de color", () => {
    expect([...PIN_COLOR_KEYS].sort()).toEqual(Object.keys(PIN_COLORS).sort());
    expect(PIN_COLOR_KEYS).toHaveLength(8);
  });

  it("hay 8 colores con su hex", () => {
    expect(PIN_COLORS).toEqual({
      gold: "#d4a24c",
      red: "#c0392b",
      green: "#2e8b57",
      blue: "#2f6fb5",
      purple: "#7d4fb0",
      white: "#f2f2f2",
      black: "#222222",
      gray: "#8a8a8a",
    });
  });
});

describe("pinHtml", () => {
  const base = {
    label: "Torre",
    icon: "castle" as const,
    color: "gold" as const,
    pageIcon: null,
    href: null,
    mentionId: null,
    iconSvg: '<svg viewBox="0 0 256 256"></svg>',
  };

  it("escapa la etiqueta: nada del GM se dibuja como HTML", () => {
    const html = pinHtml({ ...base, label: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("escapa comillas y apóstrofos de la etiqueta", () => {
    const html = pinHtml({ ...base, label: `"a" & 'b'` });
    expect(html).toContain("&quot;a&quot; &amp; &#39;b&#39;");
  });

  it("con href y mentionId es un enlace con data-mention-id", () => {
    const html = pinHtml({ ...base, href: "/w/mundo/torre", mentionId: "abc" });
    expect(html).toContain("<a");
    expect(html).toContain('href="/w/mundo/torre"');
    expect(html).toContain('data-mention-id="abc"');
  });

  it("el enlace lleva aria-label con la etiqueta (el ícono solo no tiene nombre)", () => {
    const html = pinHtml({ ...base, href: "/w/mundo/torre", mentionId: "abc" });
    expect(html).toContain('aria-label="Torre"');
  });

  it("la etiqueta con HTML o comillas sale escapada también en el aria-label", () => {
    const html = pinHtml({
      ...base,
      label: '"><img src=x onerror=alert(1)>',
      href: "/w/mundo/torre",
    });
    expect(html).toContain('aria-label="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"');
    expect(html).not.toContain("<img");
  });

  it("un enlace sin etiqueta lleva un aria-label genérico", () => {
    const html = pinHtml({ ...base, label: "", href: "/w/mundo/torre" });
    expect(html).toContain(`aria-label="${es.maps.pinFallbackLabel}"`);
  });

  it("el pin sin enlace (span) no lleva aria-label", () => {
    expect(pinHtml(base)).not.toContain("aria-label");
    expect(pinHtml({ ...base, label: "" })).not.toContain("aria-label");
  });

  it("sin href ni mentionId no hay enlace ni data-mention-id", () => {
    const html = pinHtml(base);
    expect(html).not.toContain("<a");
    expect(html).not.toContain("data-mention-id");
  });

  it("un href que no empieza por «/» no se incrusta (iría a otro sitio)", () => {
    const html = pinHtml({ ...base, href: "https://malo.example/x", mentionId: null });
    expect(html).not.toContain("malo.example");
    expect(html).not.toContain("<a");
    const proto = pinHtml({ ...base, href: "//malo.example/x" });
    expect(proto).not.toContain("malo.example");
  });

  it("un href con tabulador o salto de línea tras la «/» no se incrusta (el navegador lo lee como «//»)", () => {
    for (const href of ["/\t/evil.com", "/\n/evil.com", "/\r/evil.com"]) {
      const html = pinHtml({ ...base, href, mentionId: "abc" });
      expect(html).not.toContain("evil.com");
      expect(html).not.toContain("<a");
      expect(html).not.toContain("data-mention-id");
    }
  });

  it("escapa el href y el mentionId", () => {
    const html = pinHtml({ ...base, href: '/x"onmouseover="alert(1)', mentionId: '"><b>' });
    expect(html).not.toContain('"onmouseover');
    expect(html).not.toContain("<b>");
  });

  it("con ícono «page» y emoji usa el emoji (escapado) en vez del SVG", () => {
    const html = pinHtml({ ...base, icon: "page", pageIcon: "🏰" });
    expect(html).toContain("🏰");
    expect(html).not.toContain("<svg");
  });

  it("con ícono «page» y uno de la galería usa su dibujo; con una clave desconocida, el del pin", () => {
    expect(pinHtml({ ...base, icon: "page", pageIcon: "icon:faro" })).toContain("#faro");
    const unknown = pinHtml({ ...base, icon: "page", pageIcon: "icon:nada" });
    expect(unknown).toContain("<svg");
    expect(unknown).not.toContain("icon:");
  });

  it("con ícono «page» sin emoji (o con una imagen) cae al SVG del pin", () => {
    expect(pinHtml({ ...base, icon: "page", pageIcon: null })).toContain("<svg");
    expect(
      pinHtml({
        ...base,
        icon: "page",
        pageIcon: "asset:00000000-0000-4000-8000-0000000000a1",
      }),
    ).toContain("<svg");
  });

  it("usa el color de la clave", () => {
    expect(pinHtml({ ...base, color: "red" })).toContain("#c0392b");
  });
});

describe("maskPins", () => {
  const pin = (over: Partial<RawPin> = {}): RawPin => ({
    id: "p1",
    layerId: null,
    x: 10,
    y: 20,
    label: "Torre del Alba",
    icon: "castle",
    color: "gold",
    targetPageId: null,
    targetMapId: null,
    ...over,
  });
  const visible = {
    pages: new Map([["page-1", { icon: "🏰" }]]),
    maps: new Map([["map-1", { name: "Subsuelo" }]]),
  };

  it("un pin hacia una página visible conserva etiqueta y destino", () => {
    const [masked] = maskPins([pin({ targetPageId: "page-1" })], visible);
    expect(masked).toMatchObject({
      label: "Torre del Alba",
      target: { kind: "page", pageId: "page-1", pageIcon: "🏰" },
    });
  });

  it("un pin hacia una página que no se ve queda en «???» y sin destino", () => {
    const [masked] = maskPins([pin({ targetPageId: "page-secreta" })], visible);
    expect(masked?.label).toBe("???");
    expect(masked?.target).toEqual({ kind: "hidden" });
    expect(JSON.stringify(masked)).not.toContain("page-secreta");
    expect(JSON.stringify(masked)).not.toContain("Torre del Alba");
  });

  it("un pin hacia un mapa visible lleva el nombre del mapa", () => {
    const [masked] = maskPins([pin({ targetMapId: "map-1" })], visible);
    expect(masked?.target).toEqual({ kind: "map", mapId: "map-1", mapName: "Subsuelo" });
    expect(masked?.label).toBe("Torre del Alba");
  });

  it("un pin hacia un mapa que no se ve queda en «???» y sin destino", () => {
    const [masked] = maskPins([pin({ targetMapId: "map-secreto" })], visible);
    expect(masked?.label).toBe("???");
    expect(masked?.target).toEqual({ kind: "hidden" });
    expect(JSON.stringify(masked)).not.toContain("map-secreto");
  });

  it("un pin sin destino conserva la etiqueta", () => {
    const [masked] = maskPins([pin()], visible);
    expect(masked?.target).toEqual({ kind: "none" });
    expect(masked?.label).toBe("Torre del Alba");
  });

  it("con ícono «page» y emoji conserva el ícono «page»", () => {
    const [masked] = maskPins([pin({ icon: "page", targetPageId: "page-1" })], visible);
    expect(masked?.icon).toBe("page");
    expect(masked?.target).toMatchObject({ kind: "page", pageIcon: "🏰" });
  });

  it("un pin enmascarado sale siempre con el ícono «pin» y gris (sin insinuar qué hay detrás)", () => {
    const [fromPage] = maskPins([pin({ icon: "page", targetPageId: "page-secreta" })], visible);
    expect(fromPage).toMatchObject({ icon: "pin", color: "gray" });
    const [castle] = maskPins([pin({ icon: "castle", targetPageId: "page-secreta" })], visible);
    expect(castle).toMatchObject({ icon: "pin", color: "gray" });
    const [map] = maskPins(
      [pin({ icon: "danger", color: "red", targetMapId: "map-secreto" })],
      visible,
    );
    expect(map).toMatchObject({ icon: "pin", color: "gray" });
  });

  it("conserva el resto de los campos y el orden", () => {
    const result = maskPins(
      [pin({ id: "a", layerId: "L1", x: 1, y: 2 }), pin({ id: "b", x: 3, y: 4 })],
      visible,
    );
    expect(result.map((p) => p.id)).toEqual(["a", "b"]);
    expect(result[0]).toMatchObject({ layerId: "L1", x: 1, y: 2, icon: "castle", color: "gold" });
  });
});
