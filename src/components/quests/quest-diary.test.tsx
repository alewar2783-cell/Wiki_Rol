import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { DiaryPlaythrough, DiaryQuest } from "@/lib/quests/types";
import { QuestDiary } from "./quest-diary";
import { RequestFromQuest } from "./request-from-quest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/server/actions/requests", () => ({}));

const text = es.quests.diary;
const quest = (over: Partial<DiaryQuest> & { id: string; title: string }): DiaryQuest => ({
  status: "active",
  requirements: "",
  rewards: "",
  page: null,
  links: [],
  ...over,
});
const playthrough = (over: Partial<DiaryPlaythrough> = {}): DiaryPlaythrough => ({
  playthroughId: "p1",
  playthroughName: "Mesa A",
  campaignName: "La Niebla",
  quests: [quest({ id: "q1", title: "El faro" })],
  ...over,
});
const render = (list: DiaryPlaythrough[], journalEntries?: { id: string; title: string }[]) =>
  renderToStaticMarkup(
    <QuestDiary worldSlug="mundo" playthroughs={list} journalEntries={journalEntries} />,
  );

describe("QuestDiary", () => {
  it("sin misiones dice que todavía no hay", () => {
    expect(render([])).toContain(text.empty);
  });

  it("agrupa por partida con el nombre de la campaña, estado, requisitos y recompensas", () => {
    const html = render([
      playthrough({
        quests: [
          quest({
            id: "q1",
            title: "El faro",
            status: "completed",
            requirements: "Una llave",
            rewards: "Un mapa",
          }),
        ],
      }),
      playthrough({
        playthroughId: "p2",
        playthroughName: "Mesa B",
        campaignName: "Otra campaña",
        quests: [quest({ id: "q2", title: "La mina" })],
      }),
    ]);
    expect(html).toContain("Mesa A");
    expect(html).toContain("La Niebla");
    expect(html).toContain("Mesa B");
    expect(html).toContain("Otra campaña");
    expect(html).toContain("El faro");
    expect(html).toContain("La mina");
    expect(html).toContain(es.quests.status.completed);
    expect(html).toContain("Una llave");
    expect(html).toContain("Un mapa");
  });

  it("una página visible lleva a ella y no ofrece pedir información", () => {
    const html = render(
      [
        playthrough({
          quests: [
            quest({
              id: "q1",
              title: "El faro",
              page: {
                id: "9b2f7c52-0000-4000-8000-000000000001",
                title: "El Faro Viejo",
                icon: null,
              },
            }),
          ],
        }),
      ],
      [],
    );
    expect(html).toContain("El Faro Viejo");
    expect(html).toContain("/w/mundo/p/");
    expect(html).not.toContain(es.requests.ask);
    expect(html).not.toContain(text.hiddenPage);
  });

  it("una página oculta se ve como ??? y ofrece pedir información", () => {
    const html = render(
      [playthrough({ quests: [quest({ id: "q1", title: "El faro", page: { hidden: true } })] })],
      [],
    );
    expect(html).toContain(text.hiddenPage);
    expect(html).toContain(es.requests.ask);
  });

  it("sin personaje elegido (o el GM mirando) no hay botón de pedir", () => {
    const html = render(
      [playthrough({ quests: [quest({ id: "q1", title: "El faro", page: { hidden: true } })] })],
      undefined,
    );
    expect(html).toContain(text.hiddenPage);
    expect(html).not.toContain(es.requests.ask);
  });

  it("una misión sin página no muestra nada de página", () => {
    const html = render([playthrough()], []);
    expect(html).not.toContain(text.hiddenPage);
    expect(html).not.toContain(es.requests.ask);
  });

  it("dibuja los enlaces requiere y desbloquea, de ida y de vuelta", () => {
    const html = render([
      playthrough({
        quests: [
          quest({
            id: "q1",
            title: "El faro",
            links: [
              { kind: "requires", otherId: "q2", otherTitle: "La mina", direction: "out" },
              { kind: "unlocks", otherId: "q3", otherTitle: "El puerto", direction: "out" },
              { kind: "requires", otherId: "q4", otherTitle: "La torre", direction: "in" },
              { kind: "unlocks", otherId: "q5", otherTitle: "La cripta", direction: "in" },
            ],
          }),
        ],
      }),
    ]);
    expect(html).toContain(es.quests.links.requires("La mina"));
    expect(html).toContain(es.quests.links.unlocks("El puerto"));
    expect(html).toContain(es.quests.links.requiredBy("La torre"));
    expect(html).toContain(es.quests.links.unlockedBy("La cripta"));
  });

  it("no dibuja misiones ocultas ni descartadas aunque llegaran", () => {
    const html = render([
      playthrough({
        quests: [
          quest({ id: "q1", title: "El faro" }),
          quest({ id: "q2", title: "Secreta", status: "hidden" }),
          quest({ id: "q3", title: "Vieja", status: "discarded" }),
        ],
      }),
    ]);
    expect(html).toContain("El faro");
    expect(html).not.toContain("Secreta");
    expect(html).not.toContain("Vieja");
  });

  it("una partida sin misiones visibles no se dibuja", () => {
    const html = render([
      playthrough({ quests: [quest({ id: "q2", title: "Secreta", status: "hidden" })] }),
    ]);
    expect(html).toContain(text.empty);
    expect(html).not.toContain("Mesa A");
  });

  it("no muestra fechas sugeridas aunque el dato llegara", () => {
    const sneaky = {
      ...quest({ id: "q1", title: "El faro" }),
      suggestedStartDay: 12345,
      suggestedEndDay: 67890,
    } as DiaryQuest;
    const html = render([playthrough({ quests: [sneaky] })]);
    expect(html).not.toContain("12345");
    expect(html).not.toContain("67890");
  });
});

describe("RequestFromQuest", () => {
  it("ofrece el botón de pedir información", () => {
    const html = renderToStaticMarkup(
      <RequestFromQuest
        worldSlug="mundo"
        playthroughId="p1"
        quest={{ id: "q1", title: "El faro" }}
        journalEntries={[]}
      />,
    );
    expect(html).toContain(es.requests.ask);
  });
});
