import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Quest } from "@/lib/quests/types";
import type { QuestEventContext } from "@/server/actions/quests";
import { StatusWithEventView } from "./status-with-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/server/actions/quests", () => ({}));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: async () => [] }));

const text = es.quests.proposal;
const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const line = {
  id: "t1",
  name: "Historia",
  description: "",
  calendarId: "c1",
  position: "a0",
  visibility: "all" as const,
  visibleTo: [],
};
const quest: Pick<Quest, "id" | "title" | "pageId"> = {
  id: "q1",
  title: "Rescatar al herrero",
  pageId: "pg",
};
const playthrough = { id: "p1", name: "Mesa A" };
const editor = (over: Partial<QuestEventContext["editor"]> = {}): QuestEventContext["editor"] => ({
  timelines: [line],
  calendars: [calendar],
  lanes: { t1: [] },
  groups: { campaigns: [], playthroughs: [], characters: [], participations: [] },
  expansions: [],
  campaigns: [
    {
      id: "k",
      name: "Cenizas",
      startDay: 1,
      playthroughs: [{ id: "p1", name: "Mesa A", currentDay: 120 }],
    },
  ],
  ...over,
});

const render = (
  state: Parameters<typeof StatusWithEventView>[0]["state"],
  to: "active" | "completed" = "completed",
) =>
  renderToStaticMarkup(
    <StatusWithEventView
      worldSlug="mundo"
      quest={quest}
      pageTitle="El herrero"
      playthrough={playthrough}
      to={to}
      state={state}
      onChangeWithout={() => {}}
      changing={false}
      changeError={null}
      onDone={() => {}}
      setStatus={async () => null}
    />,
  );

describe("StatusWithEventView", () => {
  it("abre el formulario ya lleno: título, página, partida y «Guardar el evento» / «Saltear»", () => {
    const html = render({ status: "ready", data: { editor: editor(), existing: null } });
    expect(html).toContain(text.title("Rescatar al herrero", es.quests.status.completed));
    expect(html).toContain('value="Rescatar al herrero"');
    expect(html).toContain(es.timeline.edit.linkedPage("El herrero"));
    expect(html).toContain(text.inPlaythrough("Mesa A"));
    expect(html).toContain(text.save);
    expect(html).toContain(`>${text.skip}<`);
    expect(html).not.toContain(text.update);
    // no pregunta de qué partida es: ya se sabe
    expect(html).not.toContain(es.timeline.partida.question);
    // un evento propuesto no se borra desde acá
    expect(html).not.toContain(es.timeline.edit.deleteEvent);
  });

  it("sin «hoy» marcado la fecha queda vacía para que la elija el GM", () => {
    const withToday = render({ status: "ready", data: { editor: editor(), existing: null } });
    const without = render({
      status: "ready",
      data: {
        editor: editor({
          campaigns: [
            {
              id: "k",
              name: "C",
              startDay: 1,
              playthroughs: [{ id: "p1", name: "Mesa A", currentDay: null }],
            },
          ],
        }),
        existing: null,
      },
    });
    expect(withToday).not.toEqual(without);
  });

  it("si la misión ya tiene un evento ofrece actualizarlo", () => {
    const html = render({
      status: "ready",
      data: {
        editor: editor(),
        existing: {
          id: "e1",
          timelineId: "t1",
          title: "Ya estaba",
          startDay: 90,
          precision: "day",
          playthroughId: "p1",
          playthroughName: "Mesa A",
        },
      },
    });
    expect(html).toContain(text.update);
    expect(html).not.toContain(`>${text.save}<`);
    expect(html).toContain('value="Ya estaba"');
  });

  it("sin línea de tiempo con calendario explica y deja cambiar el estado sin evento", () => {
    const html = render({
      status: "ready",
      data: { editor: editor({ timelines: [], lanes: {} }), existing: null },
    });
    expect(html).toContain(text.noTimeline);
    expect(html).toContain(text.changeWithout);
    expect(html).not.toContain(text.save);
  });

  it("mientras carga y si falla", () => {
    expect(render({ status: "loading" })).toContain(text.loading);
    const html = render({ status: "error", message: "mal" });
    expect(html).toContain(text.loadError);
    expect(html).toContain(text.changeWithout);
  });
});
