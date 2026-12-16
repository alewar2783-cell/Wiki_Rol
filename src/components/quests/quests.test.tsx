import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Quest, QuestLibrary as Library } from "@/lib/quests/types";
import { QuestBoard } from "./quest-board";
import { QuestLibrary } from "./quest-library";
import { QuestsScreen } from "./quests-screen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/server/actions/quests", () => ({}));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: async () => [] }));

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const quest = (id: string, title: string, position: string): Quest => ({
  id,
  campaignId: "k1",
  title,
  pageId: null,
  requirements: "",
  rewards: "",
  suggestedStartDay: null,
  suggestedEndDay: null,
  expansionId: null,
  position,
});
const library = (over: Partial<Library> = {}): Library => ({
  quests: [quest("q1", "El faro", "a0"), quest("q2", "La mina", "a1")],
  links: [{ id: "l1", fromQuestId: "q1", toQuestId: "q2", kind: "requires" }],
  states: [{ playthroughId: "p1", questId: "q1", status: "completed", timelineEventId: null }],
  playthroughs: [{ id: "p1", name: "Mesa A" }],
  ...over,
});
const base = {
  worldSlug: "mundo",
  calendar,
  expansions: [],
  pageTitles: {},
};

const text = es.quests;

describe("QuestLibrary", () => {
  const render = (lib: Library) =>
    renderToStaticMarkup(<QuestLibrary {...base} campaignId="k1" library={lib} />);

  it("el GM ve las misiones con sus controles", () => {
    const html = render(library());
    expect(html).toContain("El faro");
    expect(html).toContain("La mina");
    expect(html).toContain(text.library.create);
    expect(html).toContain(`aria-label="${text.library.edit}: El faro"`);
    expect(html).toContain(`aria-label="${text.library.delete}: El faro"`);
    expect(html).toContain(`aria-label="${text.library.up}: La mina"`);
  });

  it("muestra los enlaces de cada misión", () => {
    const html = render(library());
    expect(html).toContain(text.links.requires("La mina"));
    expect(html).toContain(text.links.requiredBy("El faro"));
  });

  it("sin misiones ofrece crear la primera", () => {
    const html = render(library({ quests: [], links: [], states: [] }));
    expect(html).toContain(text.library.empty);
    expect(html).toContain(text.library.createFirst);
  });

  it("borrar pide confirmación con el título", () => {
    expect(text.library.confirmDelete("El faro")).toContain("«El faro»");
  });
});

describe("QuestBoard", () => {
  const render = (lib: Library) => renderToStaticMarkup(<QuestBoard {...base} library={lib} />);

  it("una misión sin fila se ve «Oculta»", () => {
    const html = render(library());
    expect(html).toContain(`aria-label="${text.board.state("La mina")}"`);
    expect(html).toMatch(/<option value="hidden" selected="">Oculta<\/option>/);
    expect(html).toMatch(/<option value="completed" selected="">Completada<\/option>/);
  });

  it("marca las pendientes y cuenta cuántas son", () => {
    const html = render(library());
    expect(html).toContain(text.board.pendingCount(1));
    expect(html.split(text.board.pending).length - 1).toBe(1);
  });

  it("si no queda nada pendiente lo dice", () => {
    const html = render(
      library({
        states: [
          { playthroughId: "p1", questId: "q1", status: "completed", timelineEventId: null },
          { playthroughId: "p1", questId: "q2", status: "failed", timelineEventId: null },
        ],
      }),
    );
    expect(html).toContain(text.board.allDone);
  });

  it("tiene el botón «Eventos predeterminados» y marca la misión que ya tiene evento", () => {
    const html = render(
      library({
        states: [{ playthroughId: "p1", questId: "q1", status: "active", timelineEventId: "e1" }],
      }),
    );
    expect(html).toContain(`aria-expanded="false"`);
    expect(html).toContain(text.predefined.button);
    expect(html.split(text.board.hasEvent).length - 1).toBe(1);
  });

  it("sin partidas dice el texto vacío", () => {
    const html = render(library({ playthroughs: [], states: [] }));
    expect(html).toContain(text.board.noPlaythroughs);
    expect(html).not.toContain("<select");
  });

  it("sin misiones dice el texto vacío", () => {
    const html = render(library({ quests: [], links: [] }));
    expect(html).toContain(text.board.noQuests);
  });
});

describe("QuestsScreen", () => {
  const campaigns = [
    { id: "k1", name: "Cenizas" },
    { id: "k2", name: "Brasas" },
  ];
  it("el GM ve biblioteca y tablero", () => {
    const html = renderToStaticMarkup(
      <QuestsScreen {...base} campaigns={campaigns} campaignId="k1" library={library()} />,
    );
    expect(html).toContain(text.screen.library);
    expect(html).toContain(text.screen.board);
    expect(html).toContain("Cenizas");
    expect(html).toContain("Brasas");
  });

  it("sin campañas, el texto vacío", () => {
    const html = renderToStaticMarkup(
      <QuestsScreen {...base} campaigns={[]} campaignId={null} library={null} />,
    );
    expect(html).toContain(text.screen.noCampaigns);
  });
});
