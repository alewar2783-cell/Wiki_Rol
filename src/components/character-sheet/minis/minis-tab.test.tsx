import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { MiniCard } from "@/lib/sheets/minis";
import type { SheetView } from "@/lib/sheets/variables";
import { MinisTab } from "./minis-tab";
import { PinnedMinis } from "./pinned-minis";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/minis", () => ({ createMini: vi.fn() }));

const card = (name: string, extra: Partial<MiniCard> = {}): MiniCard => ({
  id: `id-${name}`,
  name,
  portraitAssetId: null,
  templateName: "Compañero",
  starred: false,
  dismissed: false,
  durationKind: null,
  roundsLeft: null,
  ownerParticipationId: "p1",
  ownerName: "Lyra",
  primaryResource: { label: "Vida", current: 12, max: 20 },
  statuses: [],
  position: "a0",
  ...extra,
});

const sheet = { id: "s1", playthroughId: "pt", participationId: "p1" } as SheetView;

function render(
  cards: MiniCard[],
  options: {
    canEdit?: boolean;
    templates?: { id: string; name: string; preset: string | null }[];
  } = {},
) {
  return renderToStaticMarkup(
    <MinisTab
      worldSlug="eldoria"
      sheet={sheet}
      cards={cards}
      templates={options.templates ?? []}
      images={{}}
      errors={{}}
      canEdit={options.canEdit ?? true}
      onStar={() => {}}
      onRestore={() => {}}
    />,
  );
}

describe("MinisTab", () => {
  test("una viva con estrella aparece primero", () => {
    const html = render([
      card("Búho", { position: "a0" }),
      card("Lobo", { starred: true, position: "a1" }),
    ]);
    expect(html.indexOf("Lobo")).toBeGreaterThan(-1);
    expect(html.indexOf("Lobo")).toBeLessThan(html.indexOf("Búho"));
  });

  test("una despedida solo se ve dentro de Despedidas", () => {
    const html = render([card("Búho"), card("Sombra", { dismissed: true })]);
    const section = html.indexOf("Despedidas");
    expect(section).toBeGreaterThan(-1);
    expect(html.indexOf("Sombra")).toBeGreaterThan(section);
    expect(html.indexOf("Búho")).toBeLessThan(section);
    expect(html).toContain("Traer de vuelta");
  });

  test("sin despedidas no hay sección", () => {
    expect(render([card("Búho")])).not.toContain("Despedidas");
  });

  test("un compañero no crea ni cambia la estrella", () => {
    const html = render([card("Lobo", { starred: true })], { canEdit: false });
    expect(html).not.toContain("Nueva mini-ficha");
    expect(html).not.toContain("aria-pressed");
    expect(html).not.toContain("<input");
  });

  test("quien maneja puede crear y marcar la estrella", () => {
    const html = render([card("Lobo")]);
    expect(html).toContain("Nueva mini-ficha");
    expect(html).toContain("aria-pressed");
  });

  test("el GM elige el molde; un jugador no", () => {
    const templates = [{ id: "t1", name: "Aliado", preset: "mini_aliado" }];
    expect(render([], { templates })).toContain(">Aliado<");
    expect(render([])).not.toContain("<select");
  });

  test("la barra del primer recurso muestra 12/20", () => {
    const html = render([card("Lobo")]);
    expect(html).toContain("Vida");
    expect(html).toContain("12/20");
    expect(html).toContain('role="progressbar"');
  });

  test("muestra estados, duración, molde y el enlace a su ficha", () => {
    const html = render([
      card("Lobo", { statuses: ["Herido"], durationKind: "rounds", roundsLeft: 3 }),
    ]);
    expect(html).toContain("Herido");
    expect(html).toContain("3 rondas");
    expect(html).toContain("Compañero");
    expect(html).toContain('href="/w/eldoria/fichas/id-Lobo"');
  });

  test("sin mini-fichas aparece el texto vacío", () => {
    expect(render([])).toContain("Todavía no hay mini-fichas.");
  });

  test("un recurso sin tope muestra solo el número", () => {
    const html = render([
      card("Lobo", { primaryResource: { label: "Carga", current: 4, max: null } }),
    ]);
    expect(html).toContain("4");
    expect(html).not.toContain("progressbar");
  });
});

describe("PinnedMinis", () => {
  test("muestra las de estrella, enlazadas, y no las despedidas", () => {
    const html = renderToStaticMarkup(
      <PinnedMinis
        worldSlug="eldoria"
        cards={[
          card("Lobo", { starred: true }),
          card("Búho"),
          card("Sombra", { starred: true, dismissed: true }),
        ]}
      />,
    );
    expect(html).toContain("Lobo");
    expect(html).toContain('href="/w/eldoria/fichas/id-Lobo"');
    expect(html).not.toContain("Búho");
    expect(html).not.toContain("Sombra");
  });

  test("sin estrellas no pinta nada", () => {
    expect(renderToStaticMarkup(<PinnedMinis worldSlug="eldoria" cards={[card("Búho")]} />)).toBe(
      "",
    );
  });
});
