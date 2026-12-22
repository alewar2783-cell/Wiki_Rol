import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { AbilityPanel } from "./ability-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }));
vi.mock("@/server/actions/abilities", () => ({}));
vi.mock("@/server/actions/inventory", () => ({}));
vi.mock("@/server/actions/effects", () => ({}));

const blank: SheetAbility = {
  id: "a1",
  name: "Llamarada",
  category: null,
  level: null,
  rangeText: null,
  description: "",
  pageId: null,
  costs: [],
  usesMax: null,
  usesCurrent: null,
  recovery: "manual",
  isActive: true,
  starred: false,
  isHidden: false,
  notify: "all",
  useName: null,
  useKind: null,
  useRounds: null,
  useMode: "renew",
  catalogAbilityId: null,
  position: "a0",
  passiveLines: [],
  useLines: [],
};
const full = { ...blank, rangeText: "9 m", description: "Una llama.", usesMax: 3, usesCurrent: 2 };

const render = (ability: SheetAbility, canEdit = true) =>
  renderToStaticMarkup(
    <AbilityPanel
      worldSlug="m"
      sheetId="s"
      ability={ability}
      closeHref="/"
      canEdit={canEdit}
      isGm={false}
      showPage
      categories={[]}
      change={vi.fn()}
      error={undefined}
      page={null}
      costContext={{ fields: [], items: [] }}
      use={canEdit ? ({ busy: false, use: vi.fn() } as never) : null}
      effects={{ targets: [], recipe: defaultEffectRecipe() }}
    />,
  );

describe("AbilityPanel", () => {
  const t = es.abilities;

  it("se abre para leer: datos, descripción y Usar, sin formulario", () => {
    const html = render(full);
    for (const text of ["9 m", "Una llama.", "2/3", t.useAbility("Llamarada")]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(es.sheets.hero.edit);
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<select");
    expect(html).not.toContain(es.inventory.form.writeHere);
  });

  it("una recién creada se abre para completarla", () => {
    expect(render(blank)).toContain(t.panel.rules);
  });

  it("quien no puede cambiarla no ve Editar ni Usar, aunque esté vacía", () => {
    const html = render(blank, false);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<input");
  });
});
