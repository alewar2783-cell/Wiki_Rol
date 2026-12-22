import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/theme/contrast";
import { collectionColors, edgeStyle, manualColor, nodeIconUrl, nodeSize } from "./style";
import { PAGE_ICON_ART } from "@/lib/theme/page-icon-art";
import { MANUAL_COLORS, type GraphCollection } from "./types";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("nodeSize", () => {
  it("va de 24 a 56 px", () => {
    expect(nodeSize(0, 0)).toBe(24);
    expect(nodeSize(5, 0)).toBe(24);
    expect(nodeSize(0, 100)).toBe(24);
    expect(nodeSize(100, 100)).toBe(56);
  });

  it("es monótona con el grado", () => {
    let previous = 0;
    for (let degree = 0; degree <= 50; degree += 1) {
      const size = nodeSize(degree, 50);
      expect(size).toBeGreaterThanOrEqual(previous);
      previous = size;
    }
  });
});

describe("collectionColors", () => {
  const collections: GraphCollection[] = Array.from({ length: 12 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    name: `Colección ${i}`,
    count: i,
  }));
  const themes = [
    { bg: "#ffffff", accent: "#7c3aed", text: "#111111" },
    { bg: "#101014", accent: "#a78bfa", text: "#eeeeee" },
  ];

  for (const theme of themes) {
    it(`cada color contrasta >= 3 con el fondo ${theme.bg}`, () => {
      const colors = collectionColors(collections, theme);
      expect(colors.size).toBe(12);
      for (const color of colors.values()) {
        expect(contrastRatio(color, theme.bg)).toBeGreaterThanOrEqual(3);
      }
    });

    it(`los primeros 8 son distintos con el fondo ${theme.bg}`, () => {
      const colors = collectionColors(collections, theme);
      const first = collections.slice(0, 8).map((c) => colors.get(c.id));
      expect(new Set(first).size).toBe(8);
    });
  }

  it("con un fondo de tono medio prueba también la otra dirección", () => {
    const theme = { bg: "#999999", accent: "#7c3aed", text: "#111111" };
    const colors = collectionColors(collections, theme);
    for (const color of colors.values()) {
      expect(contrastRatio(color, theme.bg)).toBeGreaterThanOrEqual(3);
    }
    const first = collections.slice(0, 8).map((c) => colors.get(c.id));
    expect(new Set(first).size).toBe(8);
  });

  it("es determinista", () => {
    expect([...collectionColors(collections, themes[0]!)]).toEqual([
      ...collectionColors(collections, themes[0]!),
    ]);
  });
});

describe("edgeStyle", () => {
  it("la mención es fina, gris y sin flecha", () => {
    const mention = edgeStyle("mention");
    expect(mention.arrow).toBe(false);
    expect(mention.opacityKey).toBe("muted");
  });

  it("la relación es más gruesa y con flecha", () => {
    const relation = edgeStyle("relation");
    expect(relation.arrow).toBe(true);
    expect(relation.opacityKey).toBe("normal");
    expect(relation.width).toBeGreaterThan(edgeStyle("mention").width);
  });
});

describe("edgeStyle manual", () => {
  it("es solida, con color del tema y flecha solo si es dirigida", () => {
    const plain = edgeStyle("manual", { color: "red", directed: false });
    expect(plain.arrow).toBe(false);
    expect(plain.dashed).toBe(false);
    expect(plain.color).toBe(manualColor("red"));
    expect(edgeStyle("manual", { color: "red", directed: true }).arrow).toBe(true);
  });

  it("la oculta (solo GM) es punteada", () => {
    expect(edgeStyle("manual", { color: "gold", hidden: true }).dashed).toBe(true);
    expect(edgeStyle("relation").dashed).toBe(false);
  });

  it("sin color usa gray y hay un color distinto por nombre", () => {
    expect(edgeStyle("manual").color).toBe(manualColor("gray"));
    expect(new Set(MANUAL_COLORS.map(manualColor)).size).toBe(8);
  });
});

describe("nodeIconUrl", () => {
  it("un emoji pasa a un data URL svg", () => {
    expect(nodeIconUrl("🗡️", "eldoria")).toMatch(/^data:image\/svg\+xml/);
  });

  it("una imagen del mundo pasa a su ruta", () => {
    expect(nodeIconUrl(`asset:${UUID}`, "eldoria")).toBe(`/w/eldoria/imagen/${UUID}`);
  });

  it("codifica el slug del mundo en la ruta", () => {
    expect(nodeIconUrl(`asset:${UUID}`, "a/b?x")).toBe(`/w/a%2Fb%3Fx/imagen/${UUID}`);
  });

  it("uno de la galería se dibuja con sus trazos y el color pedido", () => {
    const url = nodeIconUrl("icon:espada", "eldoria", { paths: PAGE_ICON_ART, ink: "#0b1a30" });
    const svg = decodeURIComponent(url ?? "");
    expect(svg).toContain('fill="#0b1a30"');
    expect(svg).toContain(PAGE_ICON_ART.espada);
    expect(nodeIconUrl("icon:nada", "eldoria", { paths: PAGE_ICON_ART, ink: "#000" })).toBeNull();
  });

  it("nulo o inválido da null", () => {
    expect(nodeIconUrl("asset:roto", "eldoria")).toBeNull();
    expect(nodeIconUrl(null, "eldoria")).toBeNull();
  });
});
