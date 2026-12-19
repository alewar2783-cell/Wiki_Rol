import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { SurfaceEdge, SurfaceNode } from "@/lib/surface/types";
import { SurfaceList } from "./surface-list";
import { SurfaceView } from "./surface-view";

const nodes: SurfaceNode[] = [
  { id: "a", x: 0, y: 0, title: "Faro Viejo" },
  { id: "b", x: 300, y: 0, title: "Cofradía <script>" },
];
const edges: SurfaceEdge[] = [
  { id: "e", from: "a", to: "b", type: "hijo", direction: "forward" },
  { id: "huérfana", from: "a", to: "no-está", label: "Secreta" },
];
const noop = () => {};
const view = (readOnly: boolean) =>
  renderToStaticMarkup(
    <SurfaceView
      nodes={nodes}
      edges={edges}
      template="familia"
      readOnly={readOnly}
      renderNode={(n) => <span>{n.title}</span>}
      onMove={noop}
      onConnect={noop}
      onRemove={noop}
    />,
  );

describe("SurfaceView", () => {
  it("dibuja tarjetas y conexiones alcanzables con teclado, sin las que apuntan a algo ausente", () => {
    const html = view(false);
    expect(html).toContain('data-node="a"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain(es.surface.relations.hijo);
    expect(html).not.toContain("Secreta");
    expect(html).not.toContain("<script>");
    expect(html).toContain(`aria-label="${es.surface.tidy}"`);
  });

  it("en solo lectura no ofrece editar", () => {
    const html = view(true);
    for (const label of [es.surface.connect, es.surface.tidy, es.surface.undo])
      expect(html).not.toContain(`aria-label="${label}"`);
    expect(html).not.toContain("data-handle");
    expect(html).toContain(`aria-label="${es.surface.fit}"`);
  });

  it("la lista nombra cada conexión y no muestra controles que no se le dan", () => {
    const html = renderToStaticMarkup(
      <SurfaceList nodes={nodes} edges={edges} template="familia" />,
    );
    expect(html).toContain(es.surface.edge("Faro Viejo", "Cofradía &lt;script&gt;", "Hijo"));
    expect(html).not.toContain("Secreta");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<select");
  });
});
