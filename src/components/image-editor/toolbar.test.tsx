import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { FIXED_PALETTE } from "./palette";
import { ToolbarView } from "./toolbar";

const noop = () => {};
const base = {
  tool: "pencil" as const,
  color: "#ef4444",
  strokeWidth: 4,
  palette: FIXED_PALETTE,
  canUndo: true,
  canRedo: true,
  onTool: noop,
  onColor: noop,
  onWidth: noop,
  onUndo: noop,
  onRedo: noop,
};

describe("ToolbarView", () => {
  it("dibuja un botón por herramienta y solo la activa lleva aria-pressed=true", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} tool="arrow" />);
    for (const label of Object.values({
      pencil: es.imageEditor.tools.pencil,
      line: es.imageEditor.tools.line,
      arrow: es.imageEditor.tools.arrow,
      rect: es.imageEditor.tools.rect,
      ellipse: es.imageEditor.tools.ellipse,
      text: es.imageEditor.tools.text,
      eraser: es.imageEditor.tools.eraser,
    })) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    const arrowButton = html.match(
      new RegExp(`<button[^>]*aria-label="${es.imageEditor.tools.arrow}"[^>]*>`),
    )![0];
    expect(arrowButton).toContain('aria-pressed="true"');
    const pencilButton = html.match(
      new RegExp(`<button[^>]*aria-label="${es.imageEditor.tools.pencil}"[^>]*>`),
    )![0];
    expect(pencilButton).toContain('aria-pressed="false"');
  });

  it("la herramienta activa se distingue: fondo de acento y texto de fondo, sin clases de reposo en conflicto", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} tool="arrow" />);
    const classOf = (label: string) => {
      const tag = html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))![0];
      return tag.match(/class="([^"]*)"/)![1]!.split(" ");
    };
    const active = classOf(es.imageEditor.tools.arrow);
    expect(active).toContain("bg-wiki-accent");
    expect(active).toContain("text-wiki-bg");
    expect(active).not.toContain("text-wiki-text");
    expect(active).not.toContain("hover:bg-wiki-header");
    const idle = classOf(es.imageEditor.tools.pencil);
    expect(idle).toContain("text-wiki-text");
    expect(idle).toContain("hover:bg-wiki-header");
    expect(idle).not.toContain("bg-wiki-accent");
    expect(idle).not.toContain("text-wiki-bg");
  });

  it("deshacer y rehacer van desactivados cuando no se puede", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} canUndo={false} canRedo={false} />);
    const undo = html.match(
      new RegExp(`<button[^>]*aria-label="${es.imageEditor.toolbar.undo}"[^>]*>`),
    )![0];
    const redo = html.match(
      new RegExp(`<button[^>]*aria-label="${es.imageEditor.toolbar.redo}"[^>]*>`),
    )![0];
    expect(undo).toMatch(/ disabled=""/);
    expect(redo).toMatch(/ disabled=""/);
  });

  it("con historial, deshacer y rehacer están activos", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} />);
    const undo = html.match(
      new RegExp(`<button[^>]*aria-label="${es.imageEditor.toolbar.undo}"[^>]*>`),
    )![0];
    expect(undo).not.toMatch(/ disabled=""/);
  });

  it("muestra 8 colores o más, el actual marcado", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} color="#3b82f6" />);
    const swatches = html.match(/data-color="#[0-9a-f]{6}"/g) ?? [];
    expect(swatches.length).toBeGreaterThanOrEqual(8);
    const blue = html.match(/<button[^>]*data-color="#3b82f6"[^>]*>/)![0];
    expect(blue).toContain('aria-pressed="true"');
    const red = html.match(/<button[^>]*data-color="#ef4444"[^>]*>/)![0];
    expect(red).toContain('aria-pressed="false"');
  });

  it("incluye los colores del tema que se le pasan", () => {
    const palette = [
      ...FIXED_PALETTE,
      { value: "#d4a24c", label: es.imageEditor.palette.themeAccent },
    ];
    const html = renderToStaticMarkup(<ToolbarView {...base} palette={palette} />);
    expect(html).toContain('data-color="#d4a24c"');
    expect(html).toContain(es.imageEditor.palette.themeAccent);
  });

  it("el grosor es un deslizador con nombre y valor", () => {
    const html = renderToStaticMarkup(<ToolbarView {...base} strokeWidth={12} />);
    expect(html).toContain(`aria-label="${es.imageEditor.toolbar.width}"`);
    expect(html).toContain('value="12"');
    expect(html).toContain('max="40"');
  });
});
