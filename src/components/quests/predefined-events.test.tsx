import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { Quest, QuestState } from "@/lib/quests/types";
import { PredefinedListView, PredefinedPanelView } from "./predefined-events";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/server/actions/quests", () => ({}));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: async () => [] }));

const text = es.quests.predefined;
const quest = (id: string, title: string, position: string): Quest => ({
  id,
  campaignId: "k",
  title,
  pageId: null,
  requirements: "",
  rewards: "",
  suggestedStartDay: null,
  suggestedEndDay: null,
  expansionId: null,
  position,
});
const state = (questId: string, status: QuestState["status"]): QuestState => ({
  playthroughId: "p1",
  questId,
  status,
  timelineEventId: null,
});
const quests = [
  quest("q1", "El faro", "a0"),
  quest("q2", "La mina", "a1"),
  quest("q3", "El puerto", "a2"),
  quest("q4", "La torre", "a3"),
  quest("q5", "El bosque", "a4"),
];
const states = [
  state("q2", "available"),
  state("q3", "active"),
  state("q4", "completed"),
  state("q5", "failed"),
];

describe("PredefinedListView", () => {
  const render = (over: Partial<Parameters<typeof PredefinedListView>[0]> = {}) =>
    renderToStaticMarkup(
      <PredefinedListView
        quests={quests}
        states={states}
        playthroughId="p1"
        busy={false}
        onLaunch={() => {}}
        {...over}
      />,
    );

  it("lista las pendientes y deja afuera completadas, fallidas y descartadas", () => {
    const html = render({ states: [...states, state("q1", "discarded")] });
    expect(html).toContain("La mina");
    expect(html).toContain("El puerto");
    expect(html).not.toContain("El faro");
    expect(html).not.toContain("La torre");
    expect(html).not.toContain("El bosque");
  });

  it("«Lanzar» está en las ocultas y disponibles; la que está en curso no se lanza", () => {
    const html = render({ states: [state("q3", "active")], quests: [quests[0]!, quests[2]!] });
    expect(html).toContain(`aria-label="${text.launchQuest("El faro")}"`);
    expect(html).toContain(text.willBe(es.quests.status.available));
    expect(html).not.toContain(`aria-label="${text.launchQuest("El puerto")}"`);
    expect(html).toContain(text.alreadyActive);
    const available = render({ states, quests: [quests[1]!] });
    expect(available).toContain(text.willBe(es.quests.status.active));
  });

  it("sin pendientes lo dice", () => {
    const html = render({ quests: [quests[3]!], states });
    expect(html).toContain(text.none);
  });
});

describe("PredefinedPanelView", () => {
  const campaigns = [
    {
      id: "k",
      name: "Cenizas",
      startDay: 1,
      playthroughs: [
        { id: "p1", name: "Mesa A", currentDay: null },
        { id: "p2", name: "Mesa B", currentDay: null },
      ],
    },
  ];
  const render = (over: Partial<Parameters<typeof PredefinedPanelView>[0]> = {}) =>
    renderToStaticMarkup(
      <PredefinedPanelView
        campaigns={campaigns}
        playthroughId="p1"
        onPlaythrough={() => {}}
        load={{ status: "loading" }}
        onClose={() => {}}
        list={null}
        {...over}
      />,
    );

  it("elige la partida y avisa que está cargando", () => {
    const html = render();
    expect(html).toContain(text.title);
    expect(html).toContain("Mesa B");
    expect(html).toContain(text.loading);
  });

  it("sin partidas lo dice", () => {
    const html = render({ campaigns: [], playthroughId: null });
    expect(html).toContain(text.noPlaythroughs);
    expect(html).not.toContain("<select");
  });

  it("si falla la carga lo dice", () => {
    expect(render({ load: { status: "error", message: "mal" } })).toContain("mal");
  });
});
