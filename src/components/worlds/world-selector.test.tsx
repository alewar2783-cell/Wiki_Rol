import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type SelectorData, WorldSelector } from "./world-selector";

vi.mock("@/server/actions/settings", () => ({ setCurrentPlaythrough: vi.fn() }));
vi.mock("@/server/actions/invites", () => ({ setActiveParticipation: vi.fn() }));

const data = (over: Partial<SelectorData> = {}): SelectorData => ({
  worldId: "w1",
  isGm: true,
  worlds: [
    { slug: "costa", name: "Costa Gris" },
    { slug: "otro", name: "Otro mundo" },
  ],
  currentSlug: "costa",
  playthroughs: [
    { id: "p1", name: "Los Halcones", campaignId: "c1", campaignName: "La marea" },
    { id: "p2", name: "Mesa del jueves", campaignId: "c1", campaignName: "La marea" },
    { id: "p3", name: "La otra mesa", campaignId: "c2", campaignName: "El yermo" },
  ],
  currentPlaythroughId: "p2",
  activeParticipationId: null,
  ...over,
});

const pressed = (html: string) =>
  [...html.matchAll(/aria-pressed="true"[^>]*>(?:<span[^>]*>)?([^<]+)/g)].map((m) => m[1]);

describe("WorldSelector", () => {
  it("marca el mundo, la campaña y la partida actuales, y muestra solo las partidas de esa campaña", () => {
    const html = renderToStaticMarkup(<WorldSelector data={data()} />);
    expect(html).toContain('aria-current="true" class=');
    expect(pressed(html)).toEqual(["La marea", "Mesa del jueves"]);
    expect(html).not.toContain("La otra mesa");
    expect(html).toContain('href="/w/otro"');
    // el GM puede dejar el mundo sin partida en curso
    expect(html).toContain("Sin partida en curso");
  });

  it("el jugador ve con quién juega y no tiene la opción de dejarlo sin partida", () => {
    const html = renderToStaticMarkup(
      <WorldSelector
        data={data({
          isGm: false,
          currentPlaythroughId: "p1",
          activeParticipationId: "a1",
          playthroughs: [
            {
              id: "p1",
              name: "Los Halcones",
              campaignId: "c1",
              campaignName: "La marea",
              participations: [{ id: "a1", label: "Mira" }],
            },
          ],
        })}
      />,
    );
    expect(html).toContain('aria-label="Juegas como"');
    expect(html).toContain(">Mira</button>");
    expect(html).not.toContain("Sin partida en curso");
  });
});
