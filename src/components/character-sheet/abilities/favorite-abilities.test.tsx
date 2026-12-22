import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import type { AbilitySummary, SheetAbility } from "@/lib/sheets/abilities";
import { FavoriteAbilities, StarToggle } from "./favorite-abilities";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const ability = (name: string, extra: Partial<SheetAbility> = {}): SheetAbility => ({
  id: name,
  name,
  category: null,
  level: null,
  rangeText: null,
  description: "",
  pageId: null,
  costs: [{ kind: "resource", key: "mana", amount: 1 }],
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
  ...extra,
});

const render = (props: Partial<Parameters<typeof FavoriteAbilities>[0]> = {}) =>
  renderToStaticMarkup(
    <FavoriteAbilities
      abilities={[
        ability("Rayo", { starred: true, usesMax: 3, usesCurrent: 2 }),
        ability("Niebla"),
      ]}
      canEdit
      pending={false}
      onUse={() => {}}
      onUndo={() => {}}
      lastUse={null}
      {...props}
    />,
  );

describe("FavoriteAbilities", () => {
  test("lista solo las favoritas, con sus usos", () => {
    const html = render();
    expect(html).toContain(es.abilities.favorites.title);
    expect(html).toContain("Rayo");
    expect(html).toContain("2/3");
    expect(html).not.toContain("Niebla");
  });

  test("sin favoritas la zona no existe, ni para un compañero (que solo recibe el resumen)", () => {
    expect(render({ abilities: [ability("Niebla")] })).toBe("");
    const summary: AbilitySummary = {
      id: "x",
      name: "Rayo",
      category: null,
      level: null,
      rangeText: null,
      description: "",
    };
    expect(render({ abilities: [summary] })).toBe("");
  });

  test("Usar se desactiva mientras se guarda", () => {
    expect(render()).not.toContain('disabled=""');
    expect(render({ pending: true })).toContain('disabled=""');
  });

  test("Deshacer aparece solo si hay un uso reciente", () => {
    expect(render()).not.toContain(es.abilities.undo);
    expect(render({ lastUse: { id: "u" } })).toContain(es.abilities.undo);
  });

  test("quien no puede editar solo puede plegar la tarjeta", () => {
    const html = render({ canEdit: false, lastUse: { id: "u" } });
    expect(html).toContain("Rayo");
    expect(html.match(/<button[^>]*>/g)).toEqual([expect.stringContaining("aria-expanded")]);
  });
});

describe("StarToggle", () => {
  test("dice si está marcada y se puede apagar", () => {
    const on = renderToStaticMarkup(
      <StarToggle name="Rayo" starred disabled={false} onToggle={() => {}} />,
    );
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain(es.abilities.favorites.unstar("Rayo"));
    const off = renderToStaticMarkup(
      <StarToggle name="Rayo" starred={false} disabled={false} onToggle={() => {}} />,
    );
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain(es.abilities.favorites.star("Rayo"));
  });
});
