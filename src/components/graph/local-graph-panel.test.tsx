import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { GraphData } from "@/lib/graph/types";

// El módulo importa server actions (y detrás, `server-only`): en Vitest no hay servidor, así que se cambian por dobles.
vi.mock("@/server/actions/graph", () => ({ loadLocalGraph: vi.fn() }));
vi.mock("@/server/actions/links", () => ({ getPagePreview: vi.fn() }));
vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn() }));
vi.mock("@/server/actions/graph-edit", () => ({
  createManualLink: vi.fn(),
  updateManualLink: vi.fn(),
  deleteManualLink: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import {
  LocalGraphPanel,
  LocalGraphPanelView,
  localGraphStatus,
  manualRowsOf,
} from "./local-graph-panel";

const PAGE = "11111111-1111-4111-8111-111111111111";

const empty: GraphData = {
  nodes: [],
  edges: [],
  positions: {},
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
        edges: [
          {
            id: "e",
            kind: "mention",
            source: PAGE,
            target: PAGE,
            label: null,
            color: null,
            directed: false,
            manage: null,
          },
        ],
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
    expect(html).not.toContain(es.graph.panelLoading);
    expect(html).not.toContain("aria-controls");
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

describe("LocalGraphPanel (estado inicial)", () => {
  it("arranca plegado: ni «cargando» ni lienzo ni selector de saltos", () => {
    const html = renderToStaticMarkup(<LocalGraphPanel pageId={PAGE} worldSlug="mi-mundo" />);
    expect(html).toContain(es.graph.panelTitle);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain(es.graph.panelLoading);
    expect(html).not.toContain(es.graph.hopsOption(1));
    expect(html).not.toContain("<canvas");
    expect(html).not.toContain(es.graph.screenLabel);
  });

  it("con initial.open desplegado muestra «cargando» hasta que lleguen los datos", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanel pageId={PAGE} worldSlug="mi-mundo" initial={{ open: true, hops: 2 }} />,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain(es.graph.panelLoading);
  });

  it("los ids son únicos entre dos paneles (páginas ocultas siguen en el DOM)", () => {
    const html = renderToStaticMarkup(
      <>
        <LocalGraphPanel pageId={PAGE} worldSlug="mi-mundo" />
        <LocalGraphPanel pageId={PAGE} worldSlug="mi-mundo" />
      </>,
    );
    const ids = [...html.matchAll(/<h2 id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});

const OTHER = "22222222-2222-4222-8222-222222222222";
const THIRD = "33333333-3333-4333-8333-333333333333";
const mkNode = (id: string, title: string) => ({
  id,
  title,
  icon: null,
  kind: "page" as const,
  collectionId: null,
  degree: 1,
});
const manualEdge = (id: string, source: string, target: string, over = {}) => ({
  id,
  kind: "manual" as const,
  source,
  target,
  label: null,
  color: "gray" as const,
  directed: false,
  manage: { linkId: 1, visibility: "all" as const, visibleTo: [] },
  ...over,
});

describe("manualRowsOf", () => {
  it("toma solo las manuales que tocan la página, con el título de la otra", () => {
    const data: GraphData = {
      ...empty,
      nodes: [mkNode(PAGE, "Yo"), mkNode(OTHER, "Otra"), mkNode(THIRD, "Tercera")],
      edges: [
        manualEdge("a", PAGE, OTHER, { label: "aliado de", directed: true }),
        manualEdge("b", THIRD, PAGE),
        manualEdge("c", OTHER, THIRD),
        { ...manualEdge("d", PAGE, THIRD), kind: "mention" as const },
      ],
    };
    const rows = manualRowsOf(data, PAGE);
    expect(rows.map((row) => [row.edge.id, row.otherTitle, row.outgoing])).toEqual([
      ["a", "Otra", true],
      ["b", "Tercera", false],
    ]);
    expect(manualRowsOf(null, PAGE)).toEqual([]);
  });
});

describe("LocalGraphPanelView: gestión de conexiones manuales", () => {
  const rows = [
    {
      edge: manualEdge("a", PAGE, OTHER, {
        label: "aliado de",
        directed: true,
        manage: { linkId: 1, visibility: "gm" as const, visibleTo: [] },
      }),
      otherTitle: "Otra",
      outgoing: true,
    },
    { edge: manualEdge("b", THIRD, PAGE), otherTitle: "Tercera", outgoing: false },
  ];

  it("con canEdit muestra «Agregar conexión», la lista, «oculta» y «Editar»", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanelView
        {...base}
        open
        hops={1}
        status="empty"
        canEdit
        manualRows={rows}
        onAdd={() => {}}
        onEdit={() => {}}
      />,
    );
    expect(html).toContain(es.graph.manual.listTitle);
    expect(html).toContain(es.graph.manual.add);
    expect(html).toContain("aliado de");
    expect(html).toContain("Otra");
    expect(html).toContain("Tercera");
    expect(html).toContain(es.graph.manual.untitled);
    expect(html).toContain(`>${es.graph.manual.hidden}<`);
    expect(html.split(es.graph.manual.edit).length - 1).toBe(2);
  });

  it("sin canEdit no muestra nada de gestión", () => {
    const html = renderToStaticMarkup(
      <LocalGraphPanelView {...base} open hops={1} status="empty" manualRows={rows} />,
    );
    expect(html).not.toContain(es.graph.manual.listTitle);
    expect(html).not.toContain(es.graph.manual.add);
    expect(html).not.toContain(es.graph.manual.edit);
    expect(html).not.toContain(`>${es.graph.manual.hidden}<`);
  });
});
