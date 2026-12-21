import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { GraphParams } from "@/lib/graph/params";
import type { GraphCollection, GraphEdgeKind } from "@/lib/graph/types";
import { DEFAULT_GRAPH_PREFS } from "@/lib/graph/view-prefs";
import { activeFilters, GraphActionsView, GraphFiltersView } from "./graph-filters-view";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const collections: GraphCollection[] = [
  { id: A, name: "Personajes", count: 12 },
  { id: B, name: "Lugares", count: 7 },
];

const baseParams: GraphParams = { collectionIds: [], focus: null, hops: 1, orphans: false };
const both: ReadonlySet<GraphEdgeKind> = new Set<GraphEdgeKind>(["mention", "relation"]);

function render(
  overrides: {
    params?: Partial<GraphParams>;
    enabledKinds?: ReadonlySet<GraphEdgeKind>;
    mode?: "graph" | "list";
    collections?: GraphCollection[];
    canEdit?: boolean;
    connectMode?: boolean;
    prefs?: Partial<typeof DEFAULT_GRAPH_PREFS>;
    physicsAvailable?: boolean;
    onCollections?: (ids: string[]) => void;
  } = {},
) {
  return renderToStaticMarkup(
    <>
      <GraphActionsView
        mode={overrides.mode ?? "graph"}
        onModeChange={() => {}}
        canEdit={overrides.canEdit}
        connectMode={overrides.connectMode}
        onToggleConnect={() => {}}
        onUnpinAll={() => {}}
      />
      <GraphFiltersView
        worldSlug="mi-mundo"
        params={{ ...baseParams, ...overrides.params }}
        collections={overrides.collections ?? collections}
        enabledKinds={overrides.enabledKinds ?? both}
        onToggleKind={() => {}}
        prefs={{ ...DEFAULT_GRAPH_PREFS, ...overrides.prefs }}
        onPrefs={() => {}}
        minWeight={1}
        onMinWeight={() => {}}
        physicsAvailable={overrides.physicsAvailable ?? true}
        onRearrange={() => {}}
        onCollections={overrides.onCollections}
      />
    </>,
  );
}

/** La etiqueta `<label>…</label>` que contiene el texto dado. */
function labelWith(html: string, text: string): string {
  const at = html.indexOf(text);
  const start = html.lastIndexOf("<label", at);
  return html.slice(start, html.indexOf("</label>", at));
}

/** El enlace `<a …>…</a>` cuyo texto empieza por `text`. */
function linkWith(html: string, text: string): string {
  const match = new RegExp(`<a [^>]*>${text}`).exec(html);
  return match ? match[0] : "";
}

describe("GraphFiltersView", () => {
  it("marca como seleccionada la colección de los parámetros", () => {
    const html = render({ params: { collectionIds: [A] } });
    const selected = linkWith(html, "Personajes");
    expect(selected).toContain('aria-current="true"');
    // Su enlace la quita de la selección
    expect(selected).toContain('href="/w/mi-mundo/grafo"');
    const other = linkWith(html, "Lugares");
    expect(other).not.toContain("aria-current");
    // La otra se suma a la selección
    expect(other).toContain(`href="/w/mi-mundo/grafo?c=${A},${B}"`);
    expect(linkWith(html, "Todas")).not.toContain("aria-current");
  });

  it("sin colecciones elegidas marca «Todas»", () => {
    const html = render();
    expect(linkWith(html, "Todas")).toContain('aria-current="true"');
    expect(linkWith(html, "Personajes")).not.toContain("aria-current");
    expect(linkWith(html, "Personajes")).toContain(`href="/w/mi-mundo/grafo?c=${A}"`);
  });

  it("muestra la cantidad de páginas de cada colección", () => {
    const html = render();
    expect(html).toContain("12");
    expect(html).toContain("7");
  });

  it("marca los saltos de los parámetros y conserva el resto en los enlaces", () => {
    const html = render({ params: { collectionIds: [A], focus: B, hops: 2, orphans: true } });
    expect(linkWith(html, "2 saltos")).toContain('aria-current="true"');
    expect(linkWith(html, "1 salto")).not.toContain("aria-current");
    expect(linkWith(html, "1 salto")).toContain(
      `href="/w/mi-mundo/grafo?c=${A}&amp;foco=${B}&amp;huerfanas=1"`,
    );
    expect(linkWith(html, "3 saltos")).toContain(
      `href="/w/mi-mundo/grafo?c=${A}&amp;foco=${B}&amp;saltos=3&amp;huerfanas=1"`,
    );
  });

  it("los saltos solo aparecen con una página enfocada", () => {
    const without = render();
    expect(without).not.toContain(es.graph.hops);
    expect(without).not.toContain("2 saltos");
    const withFocus = render({ params: { focus: B } });
    expect(withFocus).toContain(es.graph.hops);
    expect(withFocus).toContain("2 saltos");
  });

  it("cambiar de colección no pierde el foco ni los saltos", () => {
    const html = render({ params: { focus: B, hops: 3 } });
    expect(linkWith(html, "Personajes")).toContain(
      `href="/w/mi-mundo/grafo?c=${A}&amp;foco=${B}&amp;saltos=3"`,
    );
  });

  it("el enlace de huérfanas alterna el parámetro", () => {
    const off = render();
    expect(off).toContain(es.graph.showOrphans);
    const offLink = linkWith(off, es.graph.showOrphans);
    expect(offLink).toContain('href="/w/mi-mundo/grafo?huerfanas=1"');
    expect(offLink).not.toContain("aria-current");

    const on = render({ params: { orphans: true } });
    const onLink = linkWith(on, es.graph.showOrphans);
    expect(onLink).toContain('href="/w/mi-mundo/grafo"');
    expect(onLink).toContain('aria-current="true"');
  });

  it("con ambos tipos activos las dos casillas salen marcadas", () => {
    const html = render();
    expect(labelWith(html, es.graph.kindMention)).toContain('checked=""');
    expect(labelWith(html, es.graph.kindRelation)).toContain('checked=""');
    expect(labelWith(html, es.graph.kindMention)).toContain('type="checkbox"');
  });

  it("sin `relation` la casilla de relaciones no está marcada", () => {
    const html = render({ enabledKinds: new Set<GraphEdgeKind>(["mention"]) });
    expect(labelWith(html, es.graph.kindMention)).toContain('checked=""');
    expect(labelWith(html, es.graph.kindRelation)).not.toContain('checked=""');
  });

  it("marca si se ve el lienzo o la lista", () => {
    expect(render({ mode: "graph" })).toMatch(/aria-pressed="true"[^>]*>Lienzo/);
    expect(render({ mode: "list" })).toMatch(/aria-pressed="true"[^>]*>Lista/);
  });

  it("las fuerzas solo salen con las físicas encendidas y posibles", () => {
    expect(render()).toContain(es.graph.forces.repulsion);
    expect(render({ prefs: { physics: false } })).not.toContain(es.graph.forces.repulsion);
    const crowded = render({ physicsAvailable: false });
    expect(crowded).not.toContain(es.graph.forces.repulsion);
    expect(crowded).toContain(es.graph.physicsUnavailable);
  });

  it("en el inicio del mundo las colecciones no cambian de pantalla", () => {
    const html = render({ onCollections: () => {} });
    expect(html).not.toContain("href=");
    expect(html).toContain("Personajes");
    expect(html).not.toContain(es.graph.showOrphans);
  });

  it("cuenta los filtros puestos", () => {
    const all = new Set<GraphEdgeKind>(["mention", "relation", "manual"]);
    expect(activeFilters(baseParams, all, 1)).toBe(0);
    expect(activeFilters({ ...baseParams, collectionIds: [A], orphans: true }, both, 2)).toBe(4);
  });

  it("sin colecciones no dibuja el selector", () => {
    const html = render({ collections: [] });
    expect(html).not.toContain(es.graph.allCollections);
  });

  it("escapa el nombre de la colección", () => {
    const html = render({ collections: [{ id: A, name: "<b>x</b>", count: 1 }] });
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("«Manuales» sale siempre; «Conectar» y «Soltar todos» solo con canEdit", () => {
    const player = render();
    expect(player).toContain(es.graph.kindManual);
    expect(player).not.toContain(es.graph.connect);
    expect(player).not.toContain(es.graph.unpinAll);

    const gm = render({ canEdit: true });
    expect(gm).toContain(es.graph.connect);
    expect(gm).toContain(es.graph.unpinAll);
    expect(gm).toMatch(/aria-pressed="false"[^>]*>Conectar/);
    expect(render({ canEdit: true, connectMode: true })).toMatch(
      /aria-pressed="true"[^>]*>Conectar/,
    );
  });

  it("el interruptor «Manuales» refleja si el tipo está activo", () => {
    const on = render({ enabledKinds: new Set<GraphEdgeKind>(["manual"]) });
    expect(labelWith(on, es.graph.kindManual)).toContain('checked=""');
    expect(labelWith(on, es.graph.kindMention)).not.toContain('checked=""');
  });
});
