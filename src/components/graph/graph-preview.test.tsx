import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { PagePreview } from "@/server/actions/links";

// El módulo importa una server action: en Vitest no hay servidor, así que se cambia por un doble.
vi.mock("@/server/actions/links", () => ({ getPagePreview: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { GraphHoverCardView, GraphTouchCardView, hoverCardPosition } from "./graph-preview";

const ID = "11111111-1111-4111-8111-111111111111";

const preview: PagePreview = {
  id: ID,
  title: "Aldric III",
  icon: null,
  crumbs: [],
  summary: "Rey de Eldoria",
  knownByActive: true,
  imageUrl: null,
  properties: [],
};

describe("hoverCardPosition", () => {
  const viewport = { width: 1000, height: 700 };

  it("va a la derecha del nodo si cabe", () => {
    const { left, top } = hoverCardPosition({ x: 100, y: 200 }, viewport);
    expect(left).toBeGreaterThan(100);
    expect(top).toBeLessThanOrEqual(200);
  });

  it("pasa a la izquierda cuando no cabe a la derecha", () => {
    const { left } = hoverCardPosition({ x: 950, y: 200 }, viewport);
    expect(left).toBeLessThan(950);
  });

  it("nunca se sale de la ventana", () => {
    const corner = hoverCardPosition({ x: 5, y: 690 }, viewport);
    expect(corner.left).toBeGreaterThanOrEqual(8);
    expect(corner.top).toBeGreaterThanOrEqual(8);
    expect(corner.top).toBeLessThan(700);
    const top = hoverCardPosition({ x: 500, y: 0 }, viewport);
    expect(top.top).toBeGreaterThanOrEqual(8);
  });
});

describe("GraphHoverCardView", () => {
  it("dibuja la vista previa en una posición fija y sin recibir el puntero", () => {
    const html = renderToStaticMarkup(
      <GraphHoverCardView
        preview={preview}
        worldSlug="mi-mundo"
        position={{ left: 120, top: 40 }}
      />,
    );
    expect(html).toContain("Aldric III");
    expect(html).toContain("Rey de Eldoria");
    expect(html).toContain("pointer-events-none");
    expect(html).toContain("left:120px");
    expect(html).toContain("top:40px");
  });

  it("muestra «cargando» mientras llega la vista previa", () => {
    const html = renderToStaticMarkup(
      <GraphHoverCardView preview="loading" worldSlug="mi-mundo" position={{ left: 0, top: 0 }} />,
    );
    expect(html).toContain(es.mentions.previewLoading);
  });
});

describe("GraphTouchCardView", () => {
  it("lleva el botón «Abrir página» hacia la página y un botón para cerrar", () => {
    const html = renderToStaticMarkup(
      <GraphTouchCardView
        preview={preview}
        worldSlug="mi-mundo"
        pageId={ID}
        title="Aldric III"
        onClose={() => {}}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain(es.graph.openPage);
    expect(html).toContain(`/w/mi-mundo/p/`);
    expect(html).toContain(`aria-label="${es.graph.closeCard}"`);
  });

  it("sin vista previa disponible igual deja abrir la página", () => {
    const html = renderToStaticMarkup(
      <GraphTouchCardView
        preview={null}
        worldSlug="mi-mundo"
        pageId={ID}
        title="Aldric III"
        onClose={() => {}}
      />,
    );
    expect(html).toContain(es.mentions.previewUnavailable);
    expect(html).toContain(es.graph.openPage);
  });
});
