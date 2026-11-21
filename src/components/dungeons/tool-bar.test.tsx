import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { ToolBar } from "./tool-bar";

const noop = () => {};
const render = (extra: Partial<Parameters<typeof ToolBar>[0]> = {}) =>
  renderToStaticMarkup(
    <ToolBar
      editing
      tool="select"
      error={null}
      pending={false}
      onToggleEdit={noop}
      onTool={noop}
      onDismissError={noop}
      {...extra}
    />,
  );

describe("ToolBar", () => {
  it("fuera de edición solo muestra el botón Editar", () => {
    const html = render({ editing: false });
    expect(html).toContain("data-edit-toggle");
    expect(html).toContain(es.dungeons.edit);
    expect(html).not.toContain("data-tool=");
  });

  it("en edición muestra el botón Listo y las seis herramientas", () => {
    const html = render();
    expect(html).toContain(es.dungeons.done);
    for (const tool of ["select", "room", "corridor", "door", "pin", "erase"]) {
      expect(html).toContain(`data-tool="${tool}"`);
    }
  });

  it("marca la herramienta elegida", () => {
    expect(render({ tool: "room" })).toMatch(/data-tool="room"[^>]*aria-pressed="true"/);
  });

  it("muestra el error de la última acción", () => {
    const html = render({ error: es.dungeons.errors.overlap });
    expect(html).toContain("data-dungeon-error");
    expect(html).toContain(es.dungeons.errors.overlap);
  });

  it("las seis herramientas están habilitadas (puerta y pin ya funcionan)", () => {
    const html = render();
    expect(html).not.toMatch(/ disabled(=""| )/);
    expect(html).not.toContain(es.dungeons.tools.soon);
  });

  describe("modo Dirigir", () => {
    it("sin onToggleDirect no hay botón Dirigir (como antes)", () => {
      expect(render()).not.toContain("data-direct-toggle");
    });

    it("con onToggleDirect aparece el botón Dirigir, también en pantallas chicas", () => {
      const html = render({ editing: false, onToggleDirect: noop });
      const button = html.match(/<button[^>]*data-direct-toggle[^>]*>/)?.[0] ?? "";
      expect(button).toContain('aria-pressed="false"');
      expect(button).not.toMatch(/class="[^"]*hidden/);
      expect(html).toContain(es.dungeons.play.direct);
    });

    it("dirigiendo, el botón dice Listo y está presionado", () => {
      const html = render({ editing: false, directing: true, onToggleDirect: noop });
      expect(html.match(/<button[^>]*data-direct-toggle[^>]*>/)?.[0]).toContain(
        'aria-pressed="true"',
      );
      expect(html).toContain(es.dungeons.play.directDone);
    });

    it("las herramientas de Dirigir van en la barra solo mientras se dirige", () => {
      const tools = <span data-test-direct-tools="" />;
      expect(render({ editing: false, onToggleDirect: noop, directTools: tools })).not.toContain(
        "data-test-direct-tools",
      );
      expect(
        render({ editing: false, directing: true, onToggleDirect: noop, directTools: tools }),
      ).toContain("data-test-direct-tools");
    });

    it("dirigiendo no muestra la ayuda ni las herramientas del editor", () => {
      const html = render({ editing: false, directing: true, onToggleDirect: noop });
      expect(html).not.toContain("data-tool=");
      expect(html).not.toContain(es.dungeons.editHint);
    });
  });
});
