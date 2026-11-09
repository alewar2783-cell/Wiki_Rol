import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { PinFormValue } from "@/lib/maps/editor";
import { PIN_COLOR_KEYS, PIN_ICONS } from "@/lib/maps/pins";
import type { MapLayer } from "@/lib/maps/types";
import { PinForm } from "./pin-form";

vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn(async () => []) }));

const value: PinFormValue = {
  label: "Torre del Cuervo",
  icon: "castle",
  color: "red",
  layerId: null,
  targetPageId: null,
  targetMapId: null,
};

const layers: MapLayer[] = [
  { id: "l1", name: "Rutas secretas", assetId: "a1", opacity: 1, position: "a0" },
  { id: "l2", name: "Ruinas", assetId: "a2", opacity: 0.5, position: "a1" },
];

const maps = [
  { id: "m-este", name: "Mapa que se edita" },
  { id: "m-otro", name: "Isla del Norte" },
];

function render(overrides: Partial<Parameters<typeof PinForm>[0]> = {}) {
  return renderToStaticMarkup(
    <PinForm
      worldSlug="mundo"
      currentMapId="m-este"
      maps={maps}
      layers={layers}
      value={value}
      targetPageTitle={null}
      onChange={() => {}}
      onPickPage={() => {}}
      onDelete={() => {}}
      {...overrides}
    />,
  );
}

describe("PinForm", () => {
  it("muestra la etiqueta del pin", () => {
    const html = render();
    expect(html).toContain(es.maps.editor.pin.label);
    expect(html).toContain('value="Torre del Cuervo"');
  });

  it("ofrece los 22 íconos y «Ícono de la página», con el actual marcado", () => {
    const html = render();
    expect(PIN_ICONS).toHaveLength(23);
    expect(html.match(/data-icon="/g)).toHaveLength(PIN_ICONS.length);
    for (const key of PIN_ICONS) {
      expect(html).toContain(`data-icon="${key}"`);
      expect(html).toContain(`aria-label="${es.maps.editor.pin.iconNames[key]}"`);
    }
    expect(html).toContain("Ícono de la página");
    // Solo el ícono actual está pulsado
    expect(html).toMatch(/data-icon="castle"[^>]*aria-pressed="true"/);
  });

  it("el ícono de la página solo se puede elegir con una página destino", () => {
    const sin = render();
    expect(sin).toMatch(/data-icon="page"[^>]*disabled=""/);
    const con = render({ value: { ...value, targetPageId: "pg" }, targetPageTitle: "Aldaris" });
    expect(con).not.toMatch(/data-icon="page"[^>]*disabled=""/);
  });

  it("ofrece los 8 colores", () => {
    const html = render();
    expect(PIN_COLOR_KEYS).toHaveLength(8);
    expect(html.match(/data-color="/g)).toHaveLength(8);
    for (const key of PIN_COLOR_KEYS) {
      expect(html).toContain(`aria-label="${es.maps.editor.pin.colorNames[key]}"`);
    }
  });

  it("tiene el buscador de la página destino", () => {
    const html = render();
    expect(html).toContain(`aria-label="${es.maps.editor.pageSearch.label}"`);
    expect(html).toContain('type="search"');
  });

  it("lista los mapas destino sin el propio mapa", () => {
    const html = render();
    expect(html).toContain("Isla del Norte");
    expect(html).not.toContain("Mapa que se edita");
    expect(html).toContain(es.maps.editor.pin.noMap);
  });

  it("ofrece la capa con «Sin capa» y las capas del mapa", () => {
    const html = render();
    expect(html).toContain("Sin capa");
    expect(html).toContain("Rutas secretas");
    expect(html).toContain("Ruinas");
  });

  it("tiene el botón «Borrar el pin»", () => {
    expect(render()).toContain("Borrar el pin");
  });

  it("con una página destino elegida muestra su nombre y ofrece quitarla", () => {
    const html = render({
      value: { ...value, targetPageId: "pg" },
      targetPageTitle: "Reino de Aldaris",
    });
    expect(html).toContain(es.maps.editor.pin.targetPage("Reino de Aldaris"));
    expect(html).toContain(es.maps.editor.pin.clearTarget);
  });

  it("con un mapa destino elegido muestra su nombre", () => {
    const html = render({ value: { ...value, targetMapId: "m-otro" } });
    expect(html).toContain(es.maps.editor.pin.targetMap("Isla del Norte"));
  });

  it("sin destino lo dice y no ofrece quitarlo", () => {
    const html = render();
    expect(html).toContain(es.maps.editor.pin.noTarget);
    expect(html).not.toContain(es.maps.editor.pin.clearTarget);
  });

  it("escapa los textos del GM", () => {
    const html = render({ value: { ...value, label: '"><script>x</script>' } });
    expect(html).not.toContain("<script>");
  });
});
