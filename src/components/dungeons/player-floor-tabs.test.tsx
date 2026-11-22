import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlayerFloor } from "@/lib/dungeons/player-types";
import { PlayerFloorTabs } from "./player-floor-tabs";

const floor = (id: string, name: string, position: string): PlayerFloor => ({
  id,
  name,
  cols: 4,
  rows: 4,
  position,
});

const render = (floors: PlayerFloor[], currentId: string) =>
  renderToStaticMarkup(
    <PlayerFloorTabs floors={floors} currentId={currentId} onSelect={() => {}} />,
  );

describe("PlayerFloorTabs", () => {
  it("con un solo piso no dibuja pestañas", () => {
    expect(render([floor("f1", "Piso 1", "a0")], "f1")).toBe("");
  });

  it("con varios, un botón por piso y el actual marcado", () => {
    const html = render([floor("f1", "Piso 1", "a0"), floor("f2", "Sótano", "a1")], "f2");
    expect(html).toContain("Piso 1");
    expect(html).toContain("Sótano");
    expect(html).toContain('aria-current="page"');
    expect(html.match(/aria-current/g)).toHaveLength(1);
    expect(html.match(/type="button"/g)).toHaveLength(2);
  });

  it("los nombres se escapan", () => {
    const html = render([floor("f1", "<b>x</b>", "a0"), floor("f2", "B", "a1")], "f1");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;");
  });
});
