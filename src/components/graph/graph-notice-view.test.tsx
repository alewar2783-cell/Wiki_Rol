import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { GraphCollection } from "@/lib/graph/types";
import { GraphNoticeView } from "./graph-notice-view";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const collections: GraphCollection[] = [
  { id: A, name: "Personajes", count: 1200 },
  { id: B, name: "Lugares <i>", count: 1 },
];

describe("GraphNoticeView", () => {
  it("`empty` dice que no hay nada que mostrar", () => {
    const html = renderToStaticMarkup(<GraphNoticeView kind="empty" worldSlug="mi-mundo" />);
    expect(html).toContain(es.graph.emptyNotice);
    expect(html).toContain('role="status"');
  });

  it("`truncated` lista un enlace por colección con ?c=<id> y el total", () => {
    const html = renderToStaticMarkup(
      <GraphNoticeView
        kind="truncated"
        worldSlug="mi-mundo"
        totalNodes={4321}
        collections={collections}
      />,
    );
    expect(html).toContain("4321");
    expect(html).toContain(`href="/w/mi-mundo/grafo?c=${A}"`);
    expect(html).toContain(`href="/w/mi-mundo/grafo?c=${B}"`);
    expect(html).toContain("Personajes (1200 páginas)");
    expect(html).toContain("(1 página)");
    // explica cómo abrir el grafo local
    expect(html).toContain(es.graph.truncatedHelp);
    // escapa el nombre
    expect(html).not.toContain("<i>");
  });

  it("`truncated` sin colecciones solo explica cómo enfocar", () => {
    const html = renderToStaticMarkup(
      <GraphNoticeView kind="truncated" worldSlug="mi-mundo" totalNodes={2000} />,
    );
    expect(html).toContain("2000");
    expect(html).toContain(es.graph.truncatedHelp);
    expect(html).not.toContain("<ul");
  });

  it("`trimmed` avisa que se muestran las páginas más cercanas", () => {
    const html = renderToStaticMarkup(<GraphNoticeView kind="trimmed" worldSlug="mi-mundo" />);
    expect(html).toContain(es.graph.trimmedNotice);
  });

  it("`error` avisa con role=alert y sin detalles", () => {
    const html = renderToStaticMarkup(<GraphNoticeView kind="error" worldSlug="mi-mundo" />);
    expect(html).toContain(es.graph.errorNotice);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("<a");
  });

  it("`notFound` no menciona ningún título", () => {
    const html = renderToStaticMarkup(
      <GraphNoticeView
        kind="notFound"
        worldSlug="mi-mundo"
        collections={collections}
        totalNodes={5}
      />,
    );
    expect(html).toContain(es.graph.notFoundNotice);
    expect(html).not.toContain("Personajes");
    expect(html).not.toContain("<a");
  });
});
