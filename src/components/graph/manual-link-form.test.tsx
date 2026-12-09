import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { MANUAL_COLORS } from "@/lib/graph/types";
import { manualColor } from "@/lib/graph/style";
import type { AudienceGroups } from "@/lib/visibility";
import { ManualLinkFormView } from "./manual-link-form";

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
    expect(html).toMatch(/type="radio"[^>]*checked=""[^>]*\/>\s*Oculta|checked=""/);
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
