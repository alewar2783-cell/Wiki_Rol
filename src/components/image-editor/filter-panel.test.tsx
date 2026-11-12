import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { DEFAULT_FILTERS } from "@/lib/image-edit/schema";
import { FilterPanelView } from "./filter-panel";
import { FIXED_PALETTE } from "./palette";

const noop = () => {};
const base = { filters: DEFAULT_FILTERS, tintColors: FIXED_PALETTE, onChange: noop, onReset: noop };
const f = es.imageEditor.filters;

describe("FilterPanelView", () => {
  it("dibuja un deslizador con aria-label por cada filtro numérico", () => {
    const html = renderToStaticMarkup(<FilterPanelView {...base} />);
    for (const label of [
      f.brightness,
      f.contrast,
      f.saturation,
      f.hue,
      f.pixelate,
      f.posterize,
      f.tintAmount,
    ]) {
      expect(html).toMatch(
        new RegExp(
          `<input[^>]*type="range"[^>]*aria-label="${label}"|<input[^>]*aria-label="${label}"[^>]*type="range"`,
        ),
      );
    }
    expect(html.match(/type="range"/g)).toHaveLength(7);
  });

  it("los deslizadores usan los rangos del esquema y muestran el valor actual", () => {
    const html = renderToStaticMarkup(
      <FilterPanelView
        {...base}
        filters={{ ...DEFAULT_FILTERS, brightness: 0.3, contrast: -40, hue: 90, pixelate: 12 }}
      />,
    );
    const slider = (label: string) =>
      html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))![0];
    expect(slider(f.brightness)).toContain('min="-1"');
    expect(slider(f.brightness)).toContain('max="1"');
    expect(slider(f.brightness)).toContain('value="0.3"');
    expect(slider(f.contrast)).toContain('min="-100"');
    expect(slider(f.contrast)).toContain('value="-40"');
    expect(slider(f.hue)).toContain('max="180"');
    expect(slider(f.hue)).toContain('value="90"');
    expect(slider(f.pixelate)).toContain('max="40"');
    expect(slider(f.pixelate)).toContain('value="12"');
    expect(slider(f.posterize)).toContain('max="32"');
  });

  it("sepia y blanco y negro son interruptores que reflejan su estado", () => {
    const off = renderToStaticMarkup(<FilterPanelView {...base} />);
    const on = renderToStaticMarkup(
      <FilterPanelView {...base} filters={{ ...DEFAULT_FILTERS, sepia: true }} />,
    );
    const sw = (html: string, label: string) =>
      html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))![0];
    expect(sw(off, f.sepia)).toContain('aria-checked="false"');
    expect(sw(on, f.sepia)).toContain('aria-checked="true"');
    expect(sw(on, f.sepia)).toContain("checked");
    expect(sw(on, f.grayscale)).toContain('aria-checked="false"');
    expect(sw(on, f.sepia)).toContain('role="switch"');
  });

  it("tiene el botón «Restablecer»", () => {
    const html = renderToStaticMarkup(<FilterPanelView {...base} />);
    expect(html).toContain(f.reset);
    expect(html).toMatch(/<button[^>]*>[^<]*Restablecer/);
  });

  it("el tinte ofrece colores y la intensidad está desactivada sin tinte", () => {
    const html = renderToStaticMarkup(<FilterPanelView {...base} />);
    expect((html.match(/data-tint="#[0-9a-f]{6}"/g) ?? []).length).toBeGreaterThanOrEqual(8);
    const amount = html.match(new RegExp(`<input[^>]*aria-label="${f.tintAmount}"[^>]*>`))![0];
    expect(amount).toMatch(/ disabled=""/);
  });

  it("con tinte, el color elegido va marcado y la intensidad queda activa", () => {
    const html = renderToStaticMarkup(
      <FilterPanelView
        {...base}
        filters={{ ...DEFAULT_FILTERS, tint: { color: "#3b82f6", amount: 0.4 } }}
      />,
    );
    const chosen = html.match(/<button[^>]*data-tint="#3b82f6"[^>]*>/)![0];
    expect(chosen).toContain('aria-pressed="true"');
    const amount = html.match(new RegExp(`<input[^>]*aria-label="${f.tintAmount}"[^>]*>`))![0];
    expect(amount).not.toMatch(/ disabled=""/);
    expect(amount).toContain('value="0.4"');
  });
});
