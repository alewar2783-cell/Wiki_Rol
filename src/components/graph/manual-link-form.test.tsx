import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { MANUAL_COLORS } from "@/lib/graph/types";
import { manualColor } from "@/lib/graph/style";
import type { AudienceGroups } from "@/lib/visibility";
import { ManualLinkFormView } from "./manual-link-form";
import { initialValue, panelKey } from "./manual-link-panel";
import type { GraphEdge } from "@/lib/graph/types";

vi.mock("@/server/actions/graph-edit", () => ({
  createManualLink: vi.fn(),
  updateManualLink: vi.fn(),
  deleteManualLink: vi.fn(),
}));
vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn(async () => []) }));

const groups: AudienceGroups = {
  campaigns: [],
  playthroughs: [],
  characters: [],
  participations: [],
};
const value = {
  label: "aliado de",
  color: "blue" as const,
  directed: false,
  visibility: { visibility: "gm" as const, visibleTo: [] },
};
const text = es.graph.manual;

function render(overrides: Partial<Parameters<typeof ManualLinkFormView>[0]> = {}) {
  return renderToStaticMarkup(
    <ManualLinkFormView
      value={value}
      groups={groups}
      onChange={() => {}}
      onSubmit={() => {}}
      pending={false}
      error={null}
      {...overrides}
    />,
  );
}

describe("ManualLinkFormView", () => {
  it("la etiqueta admite 60 caracteres", () => {
    const html = render();
    expect(html).toContain('maxLength="60"');
    expect(html).toContain('value="aliado de"');
  });

  it("ofrece los 8 colores con el color del tema y el actual pulsado", () => {
    const html = render();
    expect(html.match(/data-color="/g)).toHaveLength(8);
    for (const key of MANUAL_COLORS) {
      expect(html).toContain(`aria-label="${text.colorNames[key]}"`);
      expect(html).toContain(`background-color:${manualColor(key)}`);
    }
    expect(html).toMatch(/data-color="blue"[^>]*aria-pressed="true"/);
  });

  it("tiene el interruptor de flecha", () => {
    expect(render()).toContain(text.directed);
    expect(render({ value: { ...value, directed: true } })).toMatch(
      /type="checkbox"[^>]*checked=""/,
    );
  });

  it("muestra el selector de visibilidad con «oculta» elegida", () => {
    const html = render();
    expect(html).toContain(es.visibility.hidden);
    expect(html).toContain(text.inheritLabel);
    const radios = [...html.matchAll(/<input type="radio"([^>]*)\/>([^<]*)/g)];
    expect(radios).toHaveLength(3);
    for (const [, attrs, label] of radios) {
      expect((attrs ?? "").includes('checked=""')).toBe(label === es.visibility.hidden);
    }
  });

  it("en modo nueva la visibilidad inicial es «oculta»", () => {
    const page = { id: "a", title: "A" };
    const v = initialValue({ kind: "new", source: page, target: { id: "b", title: "B" } });
    expect(v.visibility).toEqual({ visibility: "gm", visibleTo: [] });
  });

  it("la clave del panel cambia con la conexión abierta", () => {
    const edge = (id: string, linkId: number | null) =>
      ({
        id,
        kind: "manual",
        source: "a",
        target: "b",
        label: null,
        color: "gray",
        directed: false,
        manage: linkId === null ? null : { linkId, visibility: "gm", visibleTo: [] },
      }) as GraphEdge;
    const edit = (e: GraphEdge) => ({
      kind: "edit" as const,
      edge: e,
      sourceTitle: "A",
      targetTitle: "B",
    });
    expect(panelKey(edit(edge("x", 1)))).not.toBe(panelKey(edit(edge("y", 2))));
    expect(panelKey(edit(edge("x", 1)))).toBe(panelKey(edit(edge("z", 1))));
    expect(panelKey(edit(edge("x", null)))).toBe("edit:x");
    const n = (s: string, t: string) => ({
      kind: "new" as const,
      source: { id: s, title: s },
      target: { id: t, title: t },
    });
    expect(panelKey(n("a", "b"))).not.toBe(panelKey(n("a", "c")));
  });

  it("«Invertir» marca si está invertida", () => {
    const base = { onDelete: () => {}, onSwap: () => {} };
    expect(render(base)).toMatch(/aria-pressed="false"[^>]*>(<svg.*?<\/svg>)? ?Invertir/);
    expect(render({ ...base, swapped: true })).toMatch(
      /aria-pressed="true"[^>]*>(<svg.*?<\/svg>)? ?Invertir/,
    );
  });

  it("«Invertir» y «Borrar» solo aparecen al editar", () => {
    const nuevo = render();
    expect(nuevo).not.toContain(text.swap);
    expect(nuevo).not.toContain(text.delete);
    const edit = render({ onDelete: () => {}, onSwap: () => {} });
    expect(edit).toContain(text.swap);
    expect(edit).toContain(text.delete);
  });

  it("el aviso de borrar solo se ve al confirmar", () => {
    const base = { onDelete: () => {}, onSwap: () => {} };
    expect(render(base)).not.toContain(text.confirmDelete);
    const html = render({ ...base, confirmingDelete: true });
    expect(html).toContain(text.confirmDelete);
    expect(html).toContain(text.confirmYes);
  });

  it("deshabilita guardar mientras guarda y muestra el error", () => {
    const html = render({ pending: true, error: "Algo salió mal" });
    expect(html).toMatch(/type="submit"[^>]*disabled=""|disabled=""[^>]*type="submit"/);
    expect(html).toContain("Algo salió mal");
  });

  it("escapa la etiqueta", () => {
    const html = render({ value: { ...value, label: '"><script>x</script>' } });
    expect(html).not.toContain("<script>");
  });
});
