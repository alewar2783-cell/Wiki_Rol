import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { MapLayer } from "@/lib/maps/types";
import { LayerPanel } from "./layer-panel";

const layer = (id: string, name: string): MapLayer => ({
  id,
  name,
  assetId: `asset-${id}`,
  opacity: 1,
  position: "a0",
});

describe("LayerPanel", () => {
  it("dibuja una casilla por capa con su nombre, marcadas según `on`", () => {
    const html = renderToStaticMarkup(
      <LayerPanel
        layers={[layer("l1", "Ruinas"), layer("l2", "Rutas secretas")]}
        on={{ l1: true, l2: false }}
        onToggle={() => {}}
      />,
    );
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    expect(html).toContain("Ruinas");
    expect(html).toContain("Rutas secretas");
    expect(html).toContain(es.maps.layers);
    // Solo la primera está marcada
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html.indexOf('checked=""')).toBeLessThan(html.indexOf("Rutas secretas"));
  });

  it("una capa que no figura en `on` sale sin marcar", () => {
    const html = renderToStaticMarkup(
      <LayerPanel layers={[layer("l1", "Ruinas")]} on={{}} onToggle={() => {}} />,
    );
    expect(html).not.toContain('checked=""');
  });

  it("escapa el nombre de la capa", () => {
    const html = renderToStaticMarkup(
      <LayerPanel layers={[layer("l1", "<b>x</b>")]} on={{ l1: true }} onToggle={() => {}} />,
    );
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("sin capas no dibuja nada", () => {
    expect(renderToStaticMarkup(<LayerPanel layers={[]} on={{}} onToggle={() => {}} />)).toBe("");
  });
});
