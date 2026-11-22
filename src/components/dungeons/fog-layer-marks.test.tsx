import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FogLayerView } from "./fog-layer-marks";

// 4x2: fila 0 = «0 1 2 0»; fila 1 = «0 0 0 0»
const cells = "01200000";

const render = (extra: Partial<Parameters<typeof FogLayerView>[0]> = {}) =>
  renderToStaticMarkup(
    <svg>
      <FogLayerView
        cols={4}
        rows={2}
        cell={10}
        cells={cells}
        visible={[false, true, false, false, true, true, true, true]}
        {...extra}
      />
    </svg>,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("FogLayerView", () => {
  it("raya las casillas que los jugadores no ven, en tiras (no una casilla por elemento)", () => {
    const html = render();
    // fila 0: casillas 0, 2 y 3 no se ven → dos tiras (0) y (2..3)
    expect(html).toContain('data-fog-hidden="0,0,1"');
    expect(html).toContain('data-fog-hidden="2,0,2"');
    expect(html).not.toContain('data-fog-hidden="0,1');
    const strip = tag(html, "rect", 'data-fog-hidden="2,0,2"');
    expect(strip).toContain('x="20"');
    expect(strip).toContain('width="20"');
    expect(strip).toContain('fill="url(#dungeon-hidden-hatch)"');
  });

  it("dibuja aparte lo mostrado (borde continuo) y lo tapado (borde punteado)", () => {
    const html = render();
    expect(html).toContain('data-fog-brush="show"');
    expect(html).toContain('data-fog-brush="hide"');
    const show = /<g data-fog-brush="show">(.*?)<\/g>/.exec(html)?.[1] ?? "";
    const hide = /<g data-fog-brush="hide">(.*?)<\/g>/.exec(html)?.[1] ?? "";
    expect(show).toContain("var(--wiki-accent)");
    expect(show).not.toContain("stroke-dasharray");
    expect(hide).toContain("var(--wiki-danger)");
    expect(hide).toContain('stroke-dasharray="5 3"');
  });

  it("sin pincel no dibuja ningún grupo de pincel; sin casillas ocultas, ninguna raya", () => {
    const html = render({ cells: null, visible: new Array(8).fill(true) });
    expect(html).not.toContain("data-fog-brush");
    expect(html).not.toContain("data-fog-hidden");
  });

  it("la vista previa del rectángulo es un contorno punteado en píxeles del plano", () => {
    const html = render({ previewRect: { x: 1, y: 0, w: 2, h: 2 } });
    const preview = tag(html, "rect", "data-fog-preview");
    expect(preview).toContain('x="10"');
    expect(preview).toContain('width="20"');
    expect(preview).toContain('height="20"');
    expect(render()).not.toContain("data-fog-preview");
  });

  it("no captura el puntero y solo usa tokens del tema", () => {
    const html = render({ previewRect: { x: 0, y: 0, w: 1, h: 1 } });
    expect(tag(html, "g", "data-fog-layer")).toContain('pointer-events="none"');
    const colors = [...html.matchAll(/\b(?:fill|stroke)="([^"]*)"/g)].map((match) => match[1]);
    expect(colors.length).toBeGreaterThan(0);
    for (const color of colors) expect(color).not.toMatch(/#[0-9a-f]{3,8}|rgb\(/i);
  });
});
