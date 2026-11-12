import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { defaultStrokeWidth, EditorScreenView, screenKey } from "./editor-screen-view";

const noop = () => {};
const base = {
  desktopOnly: false,
  loading: false,
  loadError: null,
  busy: null,
  error: null,
  edited: false,
  dirty: true,
  onApply: noop,
  onDownload: noop,
  onCancel: noop,
  onRevert: noop,
  toolbar: <div data-testid="toolbar" />,
  stage: <div data-testid="stage" />,
  filters: <div data-testid="filters" />,
};

const render = (props: Partial<Parameters<typeof EditorScreenView>[0]> = {}) =>
  renderToStaticMarkup(<EditorScreenView {...base} {...props} />);

describe("EditorScreenView", () => {
  it("en pantalla chica solo avisa que el editor es para escritorio", () => {
    const html = render({ desktopOnly: true });
    expect(html).toContain(es.imageEditor.screen.desktopOnly);
    expect(html).not.toContain('data-testid="stage"');
    expect(html).not.toContain(es.imageEditor.screen.apply);
  });

  it("en escritorio muestra la barra, el lienzo, los filtros y los botones Aplicar, Descargar y Cancelar", () => {
    const html = render();
    expect(html).not.toContain(es.imageEditor.screen.desktopOnly);
    for (const testid of ["toolbar", "stage", "filters"]) {
      expect(html).toContain(`data-testid="${testid}"`);
    }
    for (const label of [
      es.imageEditor.screen.apply,
      es.imageEditor.screen.download,
      es.imageEditor.screen.cancel,
    ]) {
      expect(html).toContain(label);
    }
  });

  it("«Volver a la original» solo aparece si la imagen ya fue editada", () => {
    expect(render({ edited: false })).not.toContain(es.imageEditor.screen.revert);
    expect(render({ edited: true })).toContain(es.imageEditor.screen.revert);
  });

  it("muestra el error en un aviso accesible", () => {
    const html = render({ error: es.imageEditor.errors.changed });
    expect(html).toContain('role="alert"');
    expect(html).toContain(es.imageEditor.errors.changed);
    expect(render()).not.toContain('role="alert"');
  });

  it("Aplicar está desactivado sin cambios, y todo se desactiva mientras algo está en marcha", () => {
    const count = (html: string) => html.match(/ disabled=""/g)?.length ?? 0;
    expect(count(render({ dirty: true }))).toBe(0);
    expect(count(render({ dirty: false }))).toBe(1);
    const applying = render({ busy: "apply" });
    expect(applying).toContain(es.imageEditor.screen.applying);
    expect(count(applying)).toBe(3);
    expect(count(render({ busy: "download", edited: true }))).toBe(4);
  });

  it("al volver a la original se avisa de que está en curso", () => {
    expect(render({ edited: true, busy: "revert" })).toContain(es.imageEditor.screen.reverting);
  });

  it("mientras carga la original muestra el aviso en lugar del lienzo", () => {
    const html = render({ loading: true });
    expect(html).toContain(es.imageEditor.screen.loading);
    expect(html).not.toContain('data-testid="stage"');
  });

  it("si la original no se pudo cargar muestra el error de carga", () => {
    const html = render({ loadError: es.imageEditor.errors.loadFailed });
    expect(html).toContain(es.imageEditor.errors.loadFailed);
    expect(html).not.toContain('data-testid="stage"');
  });
});

describe("defaultStrokeWidth", () => {
  it("crece con la imagen, entre 2 y 12", () => {
    expect(defaultStrokeWidth(100, 80)).toBe(2);
    expect(defaultStrokeWidth(1200, 800)).toBe(4);
    expect(defaultStrokeWidth(800, 1500)).toBe(5);
    expect(defaultStrokeWidth(4096, 4096)).toBe(12);
  });
  it("una medida rara cae en el valor de siempre", () => {
    expect(defaultStrokeWidth(Number.NaN, Number.NaN)).toBe(4);
  });
});

describe("screenKey", () => {
  const data = { currentAssetId: "a", sourceAssetId: "s", edited: false };
  it("cambia con cada visita y con cualquier cambio de la imagen abierta", () => {
    const base = screenKey(data, 0);
    expect(screenKey(data, 0)).toBe(base);
    expect(screenKey(data, 1)).not.toBe(base);
    expect(screenKey({ ...data, currentAssetId: "b" }, 0)).not.toBe(base);
    expect(screenKey({ ...data, sourceAssetId: "t" }, 0)).not.toBe(base);
    expect(screenKey({ ...data, edited: true }, 0)).not.toBe(base);
  });
});
