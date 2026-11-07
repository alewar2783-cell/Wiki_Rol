import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { WorldMini } from "@/lib/sheets/minis";
import { CatalogMinis } from "./catalog-minis";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/minis", () => ({
  createWorldMini: vi.fn(),
  deleteWorldMini: vi.fn(),
  setWorldMiniPublic: vi.fn(),
  takeWorldMini: vi.fn(),
}));

const model = (name: string, extra: Partial<WorldMini> = {}): WorldMini => ({
  id: `id-${name}`,
  name,
  templateName: "Compañero",
  primaryResourceLabel: "Vida",
  ...extra,
});

const templates = [{ id: "t1", name: "Aliado", preset: "mini_aliado" }];
const target = { playthroughId: "pt", ownerParticipationId: "p1" };

function render(options: {
  models: WorldMini[];
  isGm: boolean;
  invokeTarget?: { playthroughId: string; ownerParticipationId: string | null } | null;
}) {
  return renderToStaticMarkup(
    <CatalogMinis
      worldSlug="eldoria"
      models={options.models}
      templates={templates}
      isGm={options.isGm}
      invokeTarget={options.invokeTarget === undefined ? target : options.invokeTarget}
    />,
  );
}

describe("CatalogMinis", () => {
  test("el GM ve el interruptor de visibilidad y Nuevo modelo", () => {
    const html = render({ models: [model("Lobo", { isPublic: true })], isGm: true });
    expect(html).toContain("Visible para jugadores: Lobo");
    expect(html).toContain("Nuevo modelo");
    expect(html).toContain(">Aliado<");
    expect(html).toContain('href="/w/eldoria/fichas/id-Lobo"');
  });

  test("un jugador no ve el interruptor ni Nuevo modelo", () => {
    const html = render({ models: [model("Lobo")], isGm: false });
    expect(html).not.toContain("Visible para jugadores");
    expect(html).not.toContain("Nuevo modelo");
    expect(html).not.toContain("Borrar");
    expect(html).toContain("Lobo");
    expect(html).toContain("Compañero");
    expect(html).toContain("Vida");
  });

  test("un jugador no abre la ficha del modelo: no hay enlace", () => {
    expect(render({ models: [model("Lobo")], isGm: false })).not.toContain("/fichas/");
  });

  test("Invocar aparece solo si hay una ficha que reciba", () => {
    expect(render({ models: [model("Lobo")], isGm: false })).toContain("Invocar");
    expect(render({ models: [model("Lobo")], isGm: false, invokeTarget: null })).not.toContain(
      "Invocar",
    );
  });

  test("sin modelos dice que no hay", () => {
    expect(render({ models: [], isGm: false })).toContain("Todavía no hay modelos");
  });
});
