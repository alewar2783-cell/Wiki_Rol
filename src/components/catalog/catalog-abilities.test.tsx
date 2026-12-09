import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import type { CatalogAbility } from "@/lib/sheets/abilities";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { CatalogAbilities } from "./catalog-abilities";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }));
vi.mock("@/server/actions/abilities", () => ({}));
vi.mock("@/server/actions/combat", () => ({}));
vi.mock("@/server/actions/inventory", () => ({}));
vi.mock("@/server/actions/sheets", () => ({}));
vi.mock("@/server/actions/effects", () => ({}));

const ability = (name: string, extra: Partial<CatalogAbility> = {}): CatalogAbility => ({
  id: name,
  name,
  category: null,
  level: null,
  rangeText: null,
  description: "",
  pageId: null,
  costs: [],
  usesMax: null,
  recovery: "manual",
  notify: "all",
  useName: null,
  useKind: null,
  useRounds: null,
  useMode: "renew",
  catalogAbilityId: null,
  position: "a0",
  passiveLines: [],
  useLines: [],
  isPublic: false,
  ...extra,
});

const list = [
  ability("Rayo", { category: "Hechizos", isPublic: true }),
  ability("Escudo", { category: "Defensa" }),
  ability("Salto"),
];

const render = (props: Partial<Parameters<typeof CatalogAbilities>[0]> = {}) =>
  renderToStaticMarkup(
    <CatalogAbilities
      worldSlug="eldoria"
      abilities={list}
      categories={["Hechizos", "Defensa"]}
      effectTargets={[]}
      recipe={defaultEffectRecipe()}
      isGm
      takeTarget={null}
      sheets={[]}
      openId={null}
      page={null}
      {...props}
    />,
  );

describe("CatalogAbilities", () => {
  test("lista las habilidades agrupadas por categoría", () => {
    const html = render();
    for (const name of ["Rayo", "Escudo", "Salto"]) expect(html).toContain(name);
    expect(html).toContain("Hechizos");
    expect(html).toContain(es.abilities.noCategory);
  });

  test("filtra por lo que se busca, sin importar mayúsculas ni tildes", () => {
    const html = render({ initialQuery: "RAYO" });
    expect(html).toContain("Rayo");
    expect(html).not.toContain("Escudo");
    expect(html).not.toContain("Salto");
  });

  test("filtra por categoría", () => {
    const html = render({ initialCategory: "Defensa" });
    expect(html).toContain("Escudo");
    expect(html).not.toContain("Rayo");
  });

  test("avisa cuando nada coincide", () => {
    expect(render({ initialQuery: "zzz" })).toContain(es.abilities.noResults);
  });

  test("el GM ve Nueva habilidad y el interruptor de público; un jugador no", () => {
    const gm = render();
    expect(gm).toContain(es.abilities.newAbility);
    expect(gm).toContain(es.abilities.catalog.visibleOf("Rayo"));
    const player = render({ isGm: false, abilities: [list[0] as CatalogAbility] });
    expect(player).not.toContain(es.abilities.newAbility);
    expect(player).not.toContain(es.abilities.catalog.visibleOf("Rayo"));
    expect(player).toContain("Rayo");
  });

  test("Tomar aparece solo si hay una ficha para recibirla", () => {
    expect(render()).not.toContain(es.abilities.catalog.take);
    expect(render({ takeTarget: "sheet-1" })).toContain(es.abilities.catalog.take);
  });
});

describe("botón de ejemplos", () => {
  test("lo ve el GM en un mundo Rolleandou", () => {
    expect(render({ combatEnabled: true })).toContain(es.abilities.catalog.examples);
  });

  test("no aparece sin sistema de combate", () => {
    expect(render({ combatEnabled: false })).not.toContain(es.abilities.catalog.examples);
  });

  test("no aparece para un jugador", () => {
    expect(render({ combatEnabled: true, isGm: false })).not.toContain(
      es.abilities.catalog.examples,
    );
  });
});
