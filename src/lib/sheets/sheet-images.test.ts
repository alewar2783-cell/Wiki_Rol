import { describe, expect, it } from "vitest";
import { pickSheetImages, sectionOf, type SubpageImage } from "./sheet-images";

const img = (assetId: string, path: string[], width: number, height: number): SubpageImage => ({
  assetId,
  caption: "",
  path,
  width,
  height,
});

// Un personaje inventado, importado como lo deja Notion: la página principal y sus carpetas
const tree = [
  img("ancha", ["Original de Notion", "Kira"], 800, 450),
  img("cuadrada", ["Original de Notion", "Kira"], 600, 580),
  img("cuerpo", ["Original de Notion", "Kira", "Información", "Datos"], 900, 1600),
  img("cara", ["Original de Notion", "Kira", "Información", "Datos"], 400, 500),
  img("gato", ["Original de Notion", "Kira", "Habilidades y Rasgos", "Invocaciones"], 500, 400),
  img("espada", ["Original de Notion", "Kira", "Inventario"], 300, 300),
];

describe("sectionOf", () => {
  it("usa la carpeta más cercana que nombra una pestaña, sin importar tildes", () => {
    expect(sectionOf(["Kira", "Información", "Datos"])).toBe("trasfondo");
    expect(sectionOf(["Kira", "Habilidades y Rasgos", "Invocaciones"])).toBe("habilidades");
    expect(sectionOf(["Original de Notion", "Kira"])).toBeNull();
  });
});

describe("pickSheetImages", () => {
  it("elige un retrato alto, una portada ancha y una imagen por tarjeta", () => {
    const pick = pickSheetImages(tree, null);
    expect(pick.portraitId).toBe("cuerpo");
    expect(pick.coverId).toBe("ancha");
    expect(pick.sections).toEqual({
      trasfondo: "cara",
      stats: "cuadrada",
      habilidades: "gato",
      inventario: "espada",
    });
    expect(pick.galleryIds).toEqual(["cuerpo", "cara"]);
  });

  it("respeta el retrato elegido a mano", () => {
    expect(pickSheetImages(tree, "propio").portraitId).toBe("propio");
  });

  it("sin imágenes no inventa nada", () => {
    expect(pickSheetImages([], null)).toEqual({
      portraitId: null,
      coverId: null,
      sections: {},
      galleryIds: [],
    });
  });

  it("sin imagen alta usa la primera del personaje y las tarjetas toman las que sobran", () => {
    const pick = pickSheetImages([tree[0]!, tree[1]!], null);
    expect(pick.portraitId).toBe("ancha");
    expect(pick.coverId).toBeNull();
    expect(pick.sections.trasfondo).toBe("cuadrada");
  });
});
