import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { GraphData } from "@/lib/graph/types";

// El módulo importa server actions (y detrás, `server-only`): en Vitest no hay servidor, así que se cambian por dobles.
vi.mock("@/server/actions/graph", () => ({ loadLocalGraph: vi.fn() }));
vi.mock("@/server/actions/links", () => ({ getPagePreview: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { LocalGraphPanelView, localGraphStatus } from "./local-graph-panel";

const PAGE = "11111111-1111-4111-8111-111111111111";

const empty: GraphData = {
  nodes: [],
  edges: [],
  collections: [],
  truncated: false,
  trimmed: false,
  totalNodes: 0,
};

const base = {
  worldSlug: "mi-mundo",
  pageId: PAGE,
  onToggle: () => {},
  onHopsChange: () => {},
};

describe("localGraphStatus", () => {
  it("distingue cargando, error, vacío y listo", () => {
    expect(localGraphStatus(undefined)).toBe("loading");
    expect(localGraphStatus(null)).toBe("error");
    expect(localGraphStatus(empty)).toBe("empty");
    const node = {
      id: PAGE,
      title: "A",
      icon: null,
      kind: "page" as const,
      collectionId: null,
      degree: 0,
    };
    // Solo la página enfocada, sin aristas: no hay conexiones
    expect(localGraphStatus({ ...empty, nodes: [node] })).toBe("empty");
    expect(
      localGraphStatus({
        ...empty,
        nodes: [node],
        edges: [{ id: "e", kind: "mention", source: PAGE, target: PAGE, label: null }],
      }),
    ).toBe("ready");
  });
});

describe("LocalGraphPanelView", () => {
  it("plegado: solo el título «Conexiones», con aria-expanded=false y sin cuerpo", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanelView {...base} open={false} hops={1} status="loading" />,
    );
    expect(html).toContain(es.graph.panelTitle);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('id="local-graph-body"');
    expect(html).not.toContain(es.graph.seeInGraph);
  });

  it("desplegado y listo: selector de saltos 1–3, enlace «Ver en el grafo» y el lienzo", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanelView {...base} open hops={2} status="ready">
        <div data-testid="canvas" />
      </LocalGraphPanelView>,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain(es.graph.hopsOption(1));
    expect(html).toContain(es.graph.hopsOption(2));
    expect(html).toContain(es.graph.hopsOption(3));
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain(es.graph.seeInGraph);
    expect(html).toContain(`href="/w/mi-mundo/grafo?foco=${PAGE}&amp;saltos=2"`);
    expect(html).toContain('data-testid="canvas"');
  });

  it("cargando, error y vacío muestran su texto y ni lienzo ni enlace", () => {
    for (const [status, text] of [
      ["loading", es.graph.panelLoading],
      ["error", es.graph.panelError],
      ["empty", es.graph.panelEmpty],
    ] as const) {
      const html = renderToStaticMarkup(
        <LocalGraphPanelView {...base} open hops={1} status={status}>
          <div data-testid="canvas" />
        </LocalGraphPanelView>,
      );
      expect(html).toContain(text);
      expect(html).not.toContain('data-testid="canvas"');
      expect(html).not.toContain(es.graph.seeInGraph);
    }
  });

  it("avisa cuando el grafo se recortó", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanelView {...base} open hops={3} status="ready" trimmed />,
    );
    expect(html).toContain(es.graph.trimmedNotice);
  });
});
