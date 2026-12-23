import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { FogToolbarView } from "./fog-toolbar";

const noop = () => {};

const render = (extra: Partial<Parameters<typeof FogToolbarView>[0]> = {}) =>
  renderToStaticMarkup(
    <FogToolbarView
      mode="show"
      size={1}
      shape="brush"
      canUndo
      canClear
      onMode={noop}
      onSize={noop}
      onShape={noop}
      onUndo={noop}
      onClear={noop}
      {...extra}
    />,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

// El atributo `disabled` (y no la clase `disabled:opacity-40`)
const isDisabled = (markup: string) => /\sdisabled(=|\s|>)/.test(markup);

describe("FogToolbarView", () => {
  it("ofrece Mostrar/Tapar, los tres tamaños, Pincel/Rectángulo, Deshacer y Borrar pincel", () => {
    const html = render();
    expect(html).toContain(esDungeons.play.paint.show);
    expect(html).toContain(esDungeons.play.paint.hide);
    for (const hook of [
      'data-paint-mode="show"',
      'data-paint-mode="hide"',
      'data-paint-size="1"',
      'data-paint-size="2"',
      'data-paint-size="3"',
      'data-paint-shape="brush"',
      'data-paint-shape="rect"',
      "data-paint-undo",
      "data-paint-clear",
    ]) {
      expect(tag(html, "button", hook)).toContain('type="button"');
    }
  });

  it("marca con aria-pressed lo elegido", () => {
    const html = render({ mode: "hide", size: 3, shape: "rect" });
    expect(tag(html, "button", 'data-paint-mode="hide"')).toContain('aria-pressed="true"');
    expect(tag(html, "button", 'data-paint-mode="show"')).toContain('aria-pressed="false"');
    expect(tag(html, "button", 'data-paint-size="3"')).toContain('aria-pressed="true"');
    expect(tag(html, "button", 'data-paint-size="1"')).toContain('aria-pressed="false"');
    expect(tag(html, "button", 'data-paint-shape="rect"')).toContain('aria-pressed="true"');
  });

  it("con el rectángulo el tamaño no cuenta: sus botones quedan deshabilitados", () => {
    expect(isDisabled(tag(render({ shape: "rect" }), "button", 'data-paint-size="2"'))).toBe(true);
    expect(isDisabled(tag(render({ shape: "brush" }), "button", 'data-paint-size="2"'))).toBe(
      false,
    );
  });

  it("Deshacer y Borrar pincel se deshabilitan cuando no hay nada que hacer", () => {
    const html = render({ canUndo: false, canClear: false });
    expect(isDisabled(tag(html, "button", "data-paint-undo"))).toBe(true);
    expect(isDisabled(tag(html, "button", "data-paint-clear"))).toBe(true);
    const enabled = render();
    expect(isDisabled(tag(enabled, "button", "data-paint-undo"))).toBe(false);
    expect(isDisabled(tag(enabled, "button", "data-paint-clear"))).toBe(false);
  });

  it("agrupa los controles con nombre y tiene una leyenda de una línea", () => {
    const html = render();
    expect(html).toContain(`aria-label="${esDungeons.play.paint.label}"`);
    expect(html).toContain(`aria-label="${esDungeons.play.paint.sizeLabel}"`);
    expect(html).toContain(esDungeons.play.paint.legendHidden);
    expect(html).toContain(esDungeons.play.paint.legendShown);
    expect(html).toContain(esDungeons.play.paint.legendCovered);
  });

  it("solo usa tokens del tema, nunca colores fijos", () => {
    const html = render();
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
  });
});
