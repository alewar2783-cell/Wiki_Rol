import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Las superficies de contenido siguen la forma del tema (grosor del borde y sombra, y el redondeo que ya viene de
// `rounded-wiki`). Lista cerrada: solo las superficies que muestran contenido del mundo; los botones, campos y
// separadores de 1 px NO cambian con el tema. Cada fila: archivo, un trozo de las clases que identifica el contenedor
// y la clase que debe llevar.
const SURFACES: { file: string; anchor: string; cls: string; why: string }[] = [
  {
    file: "src/components/panels/settings-popup.tsx",
    anchor: "wiki-float wiki-surface relative flex",
    cls: "wiki-surface",
    why: "el popup de Ajustes es lo primero que el GM ve al probar un tema",
  },
  {
    file: "src/components/infobox/infobox-view.tsx",
    anchor: "self-start border pane-lg:sticky",
    cls: "wiki-surface",
    why: "la infobox es la superficie más característica de una página",
  },
  {
    file: "src/components/collections/collection-table.tsx",
    anchor: "relative overflow-auto border",
    cls: "wiki-surface",
    why: "la tabla de una colección es una tarjeta con borde",
  },
  {
    file: "src/components/collections/collection-gallery.tsx",
    anchor: "flex flex-col overflow-hidden border",
    cls: "wiki-surface",
    why: "la tarjeta de la galería es una superficie independiente",
  },
  {
    file: "src/components/editor/block-view.tsx",
    anchor: "flex flex-col gap-2 border p-3",
    cls: "wiki-surface",
    why: "el bloque panel es un contenedor con borde completo",
  },
  {
    file: "src/components/editor/block-view.tsx",
    anchor: "flex gap-2 border-l-4 p-3",
    cls: "wiki-shadow",
    why: "el callout solo lleva borde a la izquierda: toma la sombra, no el grosor del borde",
  },
  {
    file: "src/components/character-sheet/minis/mini-card.tsx",
    anchor: "relative flex flex-col gap-2 border p-2",
    cls: "wiki-surface",
    why: "la tarjeta de una mini-ficha es una superficie independiente",
  },
];

describe("las superficies de contenido siguen la forma del tema", () => {
  for (const { file, anchor, cls, why } of SURFACES) {
    test(`${file}: «${anchor.slice(0, 40)}…» lleva ${cls} (${why})`, () => {
      const line = readFileSync(file, "utf8")
        .split("\n")
        .find((candidate) => candidate.includes(anchor));
      expect(line, `no se encontró el contenedor en ${file}`).toBeDefined();
      expect(line).toContain(cls);
    });
  }

  test("el fondo del mundo es una capa propia que cubre toda la página, no el fondo del body", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const layer = /body::before\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(layer).toContain("position: var(--wiki-bg-layer)");
    expect(layer).toContain("inset: 0");
    expect(layer).toContain("var(--wiki-bg-image)");
    // el fondo del body sigue siendo el color liso: una imagen ahí solo cubriría la primera pantalla
    const body = /\nbody\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(body).not.toContain("background-image");
  });

  test("los estilos globales definen las dos clases", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\.wiki-surface\s*\{[^}]*border-width:\s*var\(--wiki-border-width\)/);
    expect(css).toMatch(/\.wiki-shadow\s*\{[^}]*box-shadow:\s*var\(--wiki-shadow\)/);
  });
});
