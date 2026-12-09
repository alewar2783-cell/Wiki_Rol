import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { GraphData, GraphEdge, GraphNode } from "@/lib/graph/types";
import { GraphListView } from "./graph-list-view";

const node = (id: string, title: string, icon: string | null = null): GraphNode => ({
  id,
  title,
  icon,
  kind: "page",
  collectionId: null,
  degree: 1,
});

const data: GraphData = {
  nodes: [node("p1", "Aldea Norte", "🏰"), node("p2", "Reina Ana"), node("p3", "Cofre <script>")],
  edges: [
    {
      id: "e1",
      kind: "mention",
      source: "p1",
      target: "p2",
      label: null,
      color: null,
      directed: false,
      manage: null,
    },
    {
      id: "e2",
      kind: "relation",
      source: "p2",
      target: "p3",
      label: "gobierna",
      color: null,
      directed: true,
      manage: null,
    },
  ],
  collections: [],
  positions: {},
  truncated: false,
  trimmed: false,
  totalNodes: 3,
};

describe("GraphListView", () => {
  it("es una tabla accesible con caption y encabezados con scope", () => {
    const html = renderToStaticMarkup(<GraphListView data={data} worldSlug="mi-mundo" />);
    expect(html).toContain("<table");
    expect(html).toContain(`<caption`);
    expect(html).toContain(es.graph.listCaption);
    expect(html.match(/<th scope="col"/g)).toHaveLength(3);
    for (const header of [es.graph.listSource, es.graph.listConnection, es.graph.listTarget]) {
      expect(html).toContain(header);
    }
  });

  it("dibuja una fila por arista", () => {
    const html = renderToStaticMarkup(<GraphListView data={data} worldSlug="mi-mundo" />);
    const body = html.slice(html.indexOf("<tbody"));
    expect(body.match(/<tr/g)).toHaveLength(2);
  });

  it("vincula origen y destino con data-mention-id", () => {
    const html = renderToStaticMarkup(<GraphListView data={data} worldSlug="mi-mundo" />);
    expect(html).toContain('data-mention-id="p1"');
    expect(html).toContain('data-mention-id="p2"');
    expect(html).toContain('data-mention-id="p3"');
    expect(html).toMatch(/<a [^>]*data-mention-id="p1"[^>]*href="\/w\/mi-mundo\/p\/[^"]*"/);
    expect(html).toContain("Aldea Norte");
    expect(html).toContain("Reina Ana");
  });

  it("muestra el tipo de conexión y su etiqueta", () => {
    const html = renderToStaticMarkup(<GraphListView data={data} worldSlug="mi-mundo" />);
    expect(html).toContain(es.graph.edgeKind("mention"));
    expect(html).toContain(es.graph.edgeKind("relation"));
    expect(html).toContain("gobierna");
  });

  it("escapa los títulos", () => {
    const html = renderToStaticMarkup(<GraphListView data={data} worldSlug="mi-mundo" />);
    expect(html).not.toContain("<script>");
    expect(html).toContain("Cofre &lt;script&gt;");
  });

  it("ignora una arista cuyo nodo no está en el grafo", () => {
    const broken: GraphData = {
      ...data,
      edges: [
        {
          id: "e9",
          kind: "mention",
          source: "p1",
          target: "nadie",
          label: null,
          color: null,
          directed: false,
          manage: null,
        },
      ],
    };
    const html = renderToStaticMarkup(<GraphListView data={broken} worldSlug="mi-mundo" />);
    expect(html).not.toContain("<tbody");
    expect(html).toContain(es.graph.listEmpty);
  });

  it("sin aristas muestra el aviso en lugar de una tabla vacía", () => {
    const html = renderToStaticMarkup(
      <GraphListView data={{ ...data, edges: [] }} worldSlug="mi-mundo" />,
    );
    expect(html).not.toContain("<table");
    expect(html).toContain(es.graph.listEmpty);
  });

  it("muestra las conexiones manuales con su etiqueta, o «Conexión» si no tienen", () => {
    const base: GraphEdge = {
      id: "m0",
      kind: "manual",
      source: "p1",
      target: "p2",
      label: null,
      color: "gray",
      directed: false,
      manage: null,
    };
    const manual: GraphData = {
      ...data,
      edges: [
        { ...base, id: "m1", kind: "manual", label: "aliado de", color: "red" },
        { ...base, id: "m2", kind: "manual", label: null, color: "gray" },
      ],
    };
    const html = renderToStaticMarkup(<GraphListView data={manual} worldSlug="mi-mundo" />);
    expect(html).toContain("aliado de");
    expect(html.match(new RegExp(`>${es.graph.edgeKind("manual")}</span>`, "g"))).toHaveLength(2);
  });
});
