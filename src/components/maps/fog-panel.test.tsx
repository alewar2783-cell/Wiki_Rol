import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { ComponentProps } from "react";
import { FogPanelView } from "./fog-panel";

const t = es.maps.fog;
const noop = () => {};

const base: ComponentProps<typeof FogPanelView> = {
  state: "on",
  playthroughName: "Campaña del Norte",
  tool: "brush-reveal",
  brushSize: 40,
  bounds: { min: 10, max: 400, default: 40 },
  canUndo: true,
  asPlayer: false,
  busy: false,
  error: null,
  onTool: noop,
  onBrushSize: noop,
  onEnable: noop,
  onDisable: noop,
  onRevealAll: noop,
  onHideAll: noop,
  onUndo: noop,
  onAsPlayer: noop,
};

const render = (props: Partial<ComponentProps<typeof FogPanelView>> = {}) =>
  renderToStaticMarkup(<FogPanelView {...base} {...props} />);

/** El `<button>` cuya etiqueta contiene `label`. */
function buttonWith(html: string, label: string): string {
  const match = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].find((m) =>
    m[0].includes(label),
  );
  if (!match) throw new Error(`no hay botón «${label}»`);
  return match[0];
}

describe("FogPanelView", () => {
  it("sin partida en curso: solo el mensaje, sin botones de pintar", () => {
    const html = render({ state: "no-playthrough" });
    expect(html).toContain(t.noPlaythrough);
    expect(html).not.toContain("<button");
    expect(html).not.toContain('type="range"');
  });

  it("«Ver como…»: solo el mensaje", () => {
    const html = render({ state: "view-as" });
    expect(html).toContain(t.viewAs);
    expect(html).not.toContain("<button");
  });

  it("desactivada: ofrece «Activar niebla» y ninguna herramienta", () => {
    const html = render({ state: "off" });
    expect(html).toContain(t.enable);
    expect(html).toContain(t.enableHint);
    expect(html).not.toContain(t.revealAll);
    expect(html).not.toContain('type="range"');
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it("activada: dice para qué partida, y muestra herramientas, tamaño y acciones", () => {
    const html = render();
    expect(html).toContain(t.enabledFor("Campaña del Norte"));
    for (const label of [
      t.tools["brush-reveal"],
      t.tools["brush-hide"],
      t.tools["rect-reveal"],
      t.tools["rect-hide"],
      t.tools["ellipse-reveal"],
      t.tools["ellipse-hide"],
      t.revealAll,
      t.hideAll,
      t.undo,
      t.asPlayer,
      t.disable,
    ]) {
      expect(html).toContain(label);
    }
  });

  it("el deslizador del pincel tiene etiqueta accesible y sus límites", () => {
    const html = render();
    expect(html).toMatch(/<input[^>]*type="range"/);
    expect(html).toContain(`aria-label="${t.brushSize}"`);
    expect(html).toContain('min="10"');
    expect(html).toContain('max="400"');
    expect(html).toContain('value="40"');
  });

  it("solo la herramienta activa lleva aria-pressed=true", () => {
    const html = render({ tool: "rect-hide" });
    expect(buttonWith(html, t.tools["rect-hide"])).toContain('aria-pressed="true"');
    expect(buttonWith(html, t.tools["brush-reveal"])).toContain('aria-pressed="false"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  it("«Deshacer» está deshabilitado sin historial y habilitado con él", () => {
    expect(buttonWith(render({ canUndo: false }), t.undo)).toContain('disabled=""');
    expect(buttonWith(render({ canUndo: true }), t.undo)).not.toContain('disabled=""');
  });

  it("«Ver como jugador» refleja su estado con aria-pressed", () => {
    expect(buttonWith(render({ asPlayer: true }), t.asPlayer)).toContain('aria-pressed="true"');
    expect(buttonWith(render({ asPlayer: false }), t.asPlayer)).toContain('aria-pressed="false"');
  });

  it("ocupado: las acciones que cambian la niebla se deshabilitan", () => {
    const html = render({ busy: true });
    for (const label of [t.revealAll, t.hideAll, t.undo, t.disable]) {
      expect(buttonWith(html, label)).toContain('disabled=""');
    }
    expect(buttonWith(render({ state: "off", busy: true }), t.enable)).toContain('disabled=""');
  });

  it("un error se muestra como alerta en cualquier estado con acciones", () => {
    for (const state of ["on", "off"] as const) {
      const html = render({ state, error: "No se pudo guardar" });
      expect(html).toMatch(/role="alert"[^>]*>No se pudo guardar</);
    }
    expect(render()).not.toContain('role="alert"');
  });

  it("escapa el nombre de la partida", () => {
    const html = render({ playthroughName: "<b>x</b>" });
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("el panel tiene una región etiquetada", () => {
    expect(render()).toContain(`aria-label="${t.panelLabel}"`);
  });
});
