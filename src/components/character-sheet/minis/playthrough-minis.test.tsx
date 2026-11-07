import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { MiniCard } from "@/lib/sheets/minis";
import { PlaythroughMinis } from "./playthrough-minis";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/minis", () => ({ createMini: vi.fn(), assignMini: vi.fn() }));

const card = (name: string, extra: Partial<MiniCard> = {}): MiniCard => ({
  id: `id-${name}`,
  name,
  portraitAssetId: null,
  templateName: "Compañero",
  starred: false,
  dismissed: false,
  durationKind: null,
  roundsLeft: null,
  ownerParticipationId: null,
  ownerName: null,
  primaryResource: null,
  statuses: [],
  position: "a0",
  ...extra,
});

const participations = [
  { id: "p1", name: "Lyra" },
  { id: "p2", name: "Tork" },
];

function render(cards: MiniCard[]) {
  return renderToStaticMarkup(
    <PlaythroughMinis
      worldSlug="eldoria"
      playthroughId="pt"
      cards={cards}
      templates={[{ id: "t1", name: "Aliado", preset: "mini_aliado" }]}
      participations={participations}
    />,
  );
}

describe("PlaythroughMinis", () => {
  test("una suelta se ve como suelta y se puede asignar", () => {
    const html = render([card("Sombra")]);
    expect(html).toContain("Sombra");
    expect(html).toContain("Suelta");
    expect(html).toContain("Asignar");
    expect(html).toContain('href="/w/eldoria/fichas/id-Sombra"');
  });

  test("una asignada muestra el nombre del personaje", () => {
    const html = render([card("Lobo", { ownerParticipationId: "p1", ownerName: "Lyra" })]);
    expect(html).toContain("Lyra");
    expect(html).not.toContain("Suelta");
  });

  test("una despedida lo dice", () => {
    expect(render([card("Búho", { dismissed: true })])).toContain("Despedida");
  });

  test("tiene su formulario para crear, con molde y dueño opcional", () => {
    const html = render([]);
    expect(html).toContain("Nueva mini-ficha");
    expect(html).toContain(">Aliado<");
    expect(html).toContain("Sin dueño");
    expect(html).toContain("Todavía no hay mini-fichas en esta partida.");
  });
});
