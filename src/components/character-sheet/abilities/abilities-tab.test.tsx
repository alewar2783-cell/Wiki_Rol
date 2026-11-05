import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { CatalogAbility, SheetAbilities, SheetAbility } from "@/lib/sheets/abilities";
import type { SheetModule } from "@/lib/sheets/variables";
import type { ModuleContext } from "../sheet-module";
import { AbilitiesTab } from "./abilities-tab";
import { AbilityPanel } from "./ability-panel";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/inventory", () => ({}));
vi.mock("@/server/actions/effects", () => ({}));
vi.mock("@/server/actions/sheets", () => ({}));
vi.mock("@/server/actions/abilities", () => ({
  createAbility: vi.fn(),
  deleteAbility: vi.fn(),
  restoreAbility: vi.fn(),
  setAbilityHidden: vi.fn(),
  addAbilityCategory: vi.fn(),
  ensureAbilityPage: vi.fn(),
  takeCatalogAbility: vi.fn(),
  saveAbilityToCatalog: vi.fn(),
}));

const ability = (
  name: string,
  category: string | null,
  extra: Partial<SheetAbility> = {},
): SheetAbility => ({
  id: name,
  name,
  category,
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
  ...extra,
});

const abilitiesModule: SheetModule = {
  id: "m",
  key: "habilidades",
  label: "Habilidades",
  group: "habilidades",
  hud: false,
  isPublic: false,
  position: "a",
};
const context = { isGm: false, canEdit: true, onPublic: () => {} } as unknown as ModuleContext;
const data = (over: Partial<SheetAbilities> = {}): SheetAbilities => ({
  abilities: [],
  deleted: [],
  categories: ["Hechizos", "Técnicas"],
  extraCategories: [],
  policy: "warn",
  lastUse: null,
  ...over,
});

function tab(props: {
  data: SheetAbilities;
  canEdit?: boolean;
  isGm?: boolean;
  query?: string;
  catalog?: CatalogAbility[] | null;
}) {
  return renderToStaticMarkup(
    <AbilitiesTab
      worldSlug="eldoria"
      sheetId="s"
      sheetHref="/w/eldoria/fichas/s"
      module={abilitiesModule}
      context={{ ...context, canEdit: props.canEdit ?? true, isGm: props.isGm ?? false }}
      data={props.data}
      abilities={props.data.abilities}
      errors={{}}
      costContext={{ fields: [], items: [] }}
      use={null}
      catalog={props.catalog ?? null}
      initialQuery={props.query ?? ""}
    />,
  );
}

describe("AbilitiesTab", () => {
  const list = [ability("Rayo", "Hechizos"), ability("Golpe", "Técnicas"), ability("Sigilo", null)];

  test("agrupa por categoría, con «sin categoría» al final", () => {
    const html = tab({ data: data({ abilities: list }) });
    const at = (text: string) => html.indexOf(text);
    expect(at("Hechizos")).toBeGreaterThan(-1);
    expect(at("Hechizos")).toBeLessThan(at("Técnicas"));
    expect(at("Técnicas")).toBeLessThan(at("Sin categoría"));
    expect(html).toContain("?habilidad=Rayo");
  });

  test("la búsqueda filtra por nombre", () => {
    const html = tab({ data: data({ abilities: list }), query: "gol" });
    expect(html).toContain("Golpe");
    expect(html).not.toContain("Rayo");
  });

  test("un compañero no ve Nueva habilidad", () => {
    const html = tab({ data: data({ abilities: list }), canEdit: false });
    expect(html).not.toContain("Nueva habilidad");
    expect(tab({ data: data({ abilities: list }) })).toContain("Nueva habilidad");
  });

  test("Del catálogo aparece solo si hay un catálogo y se puede editar", () => {
    const catalog = [
      {
        ...ability("Rayo", "Hechizos"),
        usesCurrent: undefined,
        isPublic: true,
      } as unknown as CatalogAbility,
    ];
    expect(tab({ data: data(), catalog })).toContain("Del catálogo");
    expect(tab({ data: data() })).not.toContain("Del catálogo");
    expect(tab({ data: data(), catalog, canEdit: false })).not.toContain("Del catálogo");
  });

  test("lo borrado se puede restaurar", () => {
    const html = tab({ data: data({ deleted: [ability("Vieja", null)] }) });
    expect(html).toContain("Habilidades borradas");
    expect(html).toContain("Restaurar Vieja");
  });
});

describe("AbilityPanel", () => {
  const panel = (isGm: boolean) =>
    renderToStaticMarkup(
      <AbilityPanel
        worldSlug="eldoria"
        ability={ability("Rayo", "Hechizos")}
        closeHref="/w/eldoria/fichas/s"
        canEdit
        isGm={isGm}
        showPage={false}
        sheetId="s"
        categories={["Hechizos"]}
        change={() => {}}
        error={undefined}
        page={null}
        costContext={{ fields: [], items: [] }}
        use={null}
        effects={{ targets: [], recipe: defaultEffectRecipe() }}
      />,
    );

  test("solo el GM ve Ocultar al jugador", () => {
    expect(panel(true)).toContain("Ocultar al jugador");
    expect(panel(false)).not.toContain("Ocultar al jugador");
  });

  test("solo el GM ve Guardar en el catálogo", () => {
    expect(panel(true)).toContain("Guardar en el catálogo");
    expect(panel(false)).not.toContain("Guardar en el catálogo");
  });
});
