import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { ToolBar } from "./tool-bar";

const noop = () => {};
const render = (extra: Partial<Parameters<typeof ToolBar>[0]> = {}) =>
  renderToStaticMarkup(
    <ToolBar
      editing
      tool="select"
      error={null}
      pending={false}
      onTool={noop}
      onDismissError={noop}
      {...extra}
    />,
  );

describe("ToolBar", () => {
  it("fuera de edición no muestra herramientas", () => {
    expect(render({ editing: false })).not.toContain("data-tool=");
  });

  it("en edición muestra las seis herramientas", () => {
    const html = render();
    for (const tool of ["select", "room", "corridor", "door", "pin", "erase"]) {
      expect(html).toContain(`data-tool="${tool}"`);
    }
  });

  it("marca la herramienta elegida", () => {
    expect(render({ tool: "room" })).toMatch(/data-tool="room"[^>]*aria-pressed="true"/);
  });

  it("muestra el error de la última acción", () => {
    const html = render({ error: esDungeons.errors.overlap });
    expect(html).toContain("data-dungeon-error");
    expect(html).toContain(esDungeons.errors.overlap);
  });

  it("las seis herramientas están habilitadas (puerta y pin ya funcionan)", () => {
    const html = render();
    expect(html).not.toMatch(/ disabled(=""| )/);
    expect(html).not.toContain(esDungeons.tools.soon);
  });

  it("muestra las herramientas de Dirigir, sin la ayuda ni las del editor", () => {
    const html = render({ editing: false, directTools: <span data-test-direct-tools="" /> });
    expect(html).toContain("data-test-direct-tools");
    expect(html).not.toContain("data-tool=");
    expect(html).not.toContain(esDungeons.editHint);
  });
});
