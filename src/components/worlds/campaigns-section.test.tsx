import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { GameSession } from "@/server/queries/sessions";
import type { PlaythroughDetail, WorldDetail } from "@/server/queries/worlds";
import { Campaigns } from "./campaigns-section";

vi.mock("@/lib/env", () => ({ getPublicEnv: () => ({ siteUrl: "https://wiki.test" }) }));
vi.mock("@/server/actions/invites", () => ({ createInvite: vi.fn(), revokeInvite: vi.fn() }));
vi.mock("@/server/actions/gm-characters", () => ({
  assignCharacterPlayer: vi.fn(),
  createCharacterInvite: vi.fn(),
  createUnassignedCharacter: vi.fn(),
}));
vi.mock("@/server/actions/sessions", () => ({
  startSession: vi.fn(),
  endSession: vi.fn(),
  setSummaryTemplate: vi.fn(),
}));
vi.mock("@/server/actions/settings", () => ({
  setCampaignStatus: vi.fn(),
  setPlaythroughStatus: vi.fn(),
}));
vi.mock("@/server/actions/sheets", () => ({ createSheet: vi.fn() }));
vi.mock("@/server/actions/trash", () => ({ trashCampaign: vi.fn(), trashPlaythrough: vi.fn() }));
vi.mock("@/server/actions/worlds", () => ({ createCampaign: vi.fn(), createPlaythrough: vi.fn() }));

const playthrough = (extra: Partial<PlaythroughDetail> = {}): PlaythroughDetail => ({
  id: "p1",
  name: "Los Cuervos",
  status: "active",
  invite: { id: "i1", code: "llave-de-partida", uses: 2 },
  participants: [
    {
      participationId: "x1",
      characterId: "c1",
      characterName: "Brisa",
      sheetId: null,
      sheetPageId: null,
      hasSheet: false,
      playerName: null,
      playerUserId: null,
      characterInvite: { id: "i2", code: "llave-de-personaje", expiresAt: null },
      isMine: false,
    },
  ],
  ...extra,
});

const session = (number: number, endedAt: string | null): GameSession => ({
  id: `s${number}`,
  number,
  title: null,
  startedAt: "2026-01-01T20:00:00Z",
  endedAt,
  auto: false,
  playthroughId: "p1",
  summaryPageId: null,
});

function render(one: PlaythroughDetail, sessions: GameSession[] = []) {
  const world = {
    id: "w",
    name: "Mundo",
    slug: "mundo",
    description: null,
    myRole: "gm",
    campaigns: [
      { id: "k", name: "El norte", description: null, status: "active", playthroughs: [one] },
    ],
    members: [],
    myParticipations: [],
    activeParticipationId: null,
  } satisfies WorldDetail;
  return renderToStaticMarkup(
    <Campaigns
      world={world}
      sessions={new Map([["p1", sessions]])}
      sheetTemplates={[{ id: "t", name: "Base" }]}
      sessionTemplates={[{ id: "s", name: "Acta" }]}
      summaryTemplates={new Map([["p1", "s"]])}
      currentPlaythroughId="p1"
    />,
  );
}

describe("Campaigns", () => {
  test("cerrada dice estado, personajes, sesiones y quién juega", () => {
    const html = render(playthrough(), [session(2, "2026-01-02T00:00:00Z"), session(1, null)]);
    expect(html).toContain("En curso · 1 personaje · 2 sesiones");
    expect(html).toContain("Brisa (sin jugador)");
    expect(html).toContain("partida en curso");
  });

  test("un enlace de invitación es una llave: no se escribe en la pantalla hasta pedirlo", () => {
    const html = render(playthrough());
    expect(html).not.toContain("llave-de-partida");
    expect(html).not.toContain("llave-de-personaje");
    expect(html).toContain("Mostrar el enlace de Los Cuervos");
    expect(html).toContain("Copiar: Brisa");
  });

  test("lo próximo es iniciar la sesión, o terminar la que está en curso; una partida terminada no ofrece ninguna", () => {
    expect(render(playthrough())).toContain("Iniciar sesión en Los Cuervos");
    expect(render(playthrough(), [session(1, null)])).toContain(
      "Terminar la sesión de Los Cuervos",
    );
    expect(render(playthrough({ status: "finished" }))).not.toContain("Iniciar sesión");
  });

  test("siguen las funciones de antes: ficha, jugador, estado y papelera", () => {
    const html = render(playthrough());
    for (const text of [
      "Crear ficha",
      "Generar otro enlace",
      "Los Cuervos: estado",
      "Mandar a la papelera: Los Cuervos",
      "Plantilla del resumen de Los Cuervos",
      "Mandar a la papelera: El norte",
      "Nueva partida",
      "Nueva campaña",
      "Nuevo personaje",
    ])
      expect(html).toContain(text);
  });
});
