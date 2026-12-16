import { describe, expect, test } from "vitest";
import {
  eventDraftFor,
  eventInitialFor,
  changeBlocked,
  defaultPlaythrough,
  eventOf,
  launchTarget,
  needsEvent,
  pendingQuests,
  questsView,
  statusOf,
  todayOf,
  visibleToPlayer,
} from "./rules";
import { questStatuses, type Quest, type QuestState, type QuestStatus } from "./types";

const quest = (id: string, position: string, title = id): Quest => ({
  id,
  campaignId: "c",
  title,
  pageId: null,
  requirements: "",
  rewards: "",
  suggestedStartDay: null,
  suggestedEndDay: null,
  expansionId: null,
  position,
});
const state = (questId: string, status: QuestStatus, playthroughId = "p1"): QuestState => ({
  playthroughId,
  questId,
  status,
  timelineEventId: null,
});

describe("visibleToPlayer", () => {
  test.each(questStatuses)("%s", (status) => {
    expect(visibleToPlayer(status)).toBe(status !== "hidden" && status !== "discarded");
  });
});

describe("statusOf", () => {
  test("sin fila es oculta", () => {
    expect(statusOf([], "p1", "q1")).toBe("hidden");
  });
  test("mira la partida y la misión", () => {
    const states = [state("q1", "active", "p2"), state("q1", "completed"), state("q2", "failed")];
    expect(statusOf(states, "p1", "q1")).toBe("completed");
    expect(statusOf(states, "p2", "q1")).toBe("active");
    expect(statusOf(states, "p3", "q1")).toBe("hidden");
  });
});

describe("pendingQuests", () => {
  const quests = [
    quest("d", "a3"),
    quest("a", "a0"),
    quest("c", "a2"),
    quest("b", "a1"),
    quest("e", "a4"),
    quest("f", "a5"),
    quest("g", "a6"),
  ];
  test("oculta, disponible y en curso, por posición", () => {
    const states = [
      state("a", "available"),
      state("b", "completed"),
      state("c", "active"),
      state("d", "failed"),
      state("e", "discarded"),
      state("f", "active", "otra"),
    ];
    // g no tiene fila: oculta; f solo es de otra partida: oculta acá
    expect(pendingQuests(quests, states, "p1").map((q) => q.id)).toEqual(["a", "c", "f", "g"]);
  });
  test("sin misiones", () => {
    expect(pendingQuests([], [], "p1")).toEqual([]);
  });
  test("las posiciones se comparan como texto, no como números ni con la configuración regional", () => {
    const list = [quest("x", "a10"), quest("y", "B0"), quest("z", "a2")];
    expect(pendingQuests(list, [], "p1").map((q) => q.id)).toEqual(["y", "x", "z"]);
  });
  test("a igual posición, por título y por id", () => {
    const list = [quest("2", "a0", "B"), quest("1", "a0", "B"), quest("3", "a0", "A")];
    expect(pendingQuests(list, [], "p1").map((q) => q.id)).toEqual(["3", "1", "2"]);
  });
});

describe("needsEvent", () => {
  test.each(questStatuses)("a en curso o completada desde %s", (from) => {
    expect(needsEvent(from, "active")).toBe(from !== "active");
    expect(needsEvent(from, "completed")).toBe(from !== "completed");
  });
  test.each(["hidden", "available", "failed", "discarded"] as const)("a %s nunca", (to) => {
    for (const from of questStatuses) expect(needsEvent(from, to)).toBe(false);
  });
});

describe("eventDraftFor", () => {
  const withPage = { ...quest("q1", "a0", "Rescatar al herrero"), pageId: "pg" };
  test("título, página, partida y el «hoy» de la partida", () => {
    expect(eventDraftFor(withPage, { id: "p1" }, 120)).toEqual({
      title: "Rescatar al herrero",
      pageId: "pg",
      playthroughId: "p1",
      startDay: 120,
    });
  });
  test("sin «hoy» marcado, sin fecha", () => {
    expect(eventDraftFor(quest("q", "a0"), { id: "p1" }, null)).toMatchObject({
      pageId: null,
      startDay: null,
    });
  });
  test("el día 0 es una fecha válida", () => {
    expect(eventDraftFor(quest("q", "a0"), { id: "p1" }, 0).startDay).toBe(0);
  });
});

describe("launchTarget", () => {
  test("oculta pasa a disponible, disponible a en curso", () => {
    expect(launchTarget("hidden")).toBe("available");
    expect(launchTarget("available")).toBe("active");
  });
  test.each(["active", "completed", "failed", "discarded"] as const)("%s no se lanza", (status) => {
    expect(launchTarget(status)).toBeNull();
  });
});

describe("todayOf", () => {
  const campaigns = [
    { id: "k", name: "K", startDay: 1, playthroughs: [{ id: "p1", name: "A", currentDay: 50 }] },
    { id: "j", name: "J", startDay: 1, playthroughs: [{ id: "p2", name: "B", currentDay: null }] },
  ];
  test("el «hoy» de la partida, o nulo si no está marcado o no existe", () => {
    expect(todayOf(campaigns, "p1")).toBe(50);
    expect(todayOf(campaigns, "p2")).toBeNull();
    expect(todayOf(campaigns, "nadie")).toBeNull();
  });
});

describe("eventOf", () => {
  test("el evento que ya tiene la misión en esa partida", () => {
    const states = [{ ...state("q1", "active"), timelineEventId: "e1" }, state("q2", "active")];
    expect(eventOf(states, "p1", "q1")).toBe("e1");
    expect(eventOf(states, "p1", "q2")).toBeNull();
    expect(eventOf(states, "p2", "q1")).toBeNull();
  });
});

describe("eventInitialFor", () => {
  const draft = { title: "Rescatar", pageId: "pg", playthroughId: "p1", startDay: 120 };
  test("llena el formulario con título, página, partida, línea y la fecha de hoy al día", () => {
    expect(eventInitialFor(draft, { timelineId: "t1", pageTitle: "El herrero" })).toEqual({
      timelineId: "t1",
      title: "Rescatar",
      pageId: "pg",
      pageTitle: "El herrero",
      playthroughId: "p1",
      startDay: 120,
      precision: "day",
    });
  });
  test("sin «hoy», sin fecha; el título se corta en 120 letras", () => {
    const initial = eventInitialFor(
      { ...draft, title: "x".repeat(150), startDay: null, pageId: null },
      { timelineId: "t1", pageTitle: null },
    );
    expect(initial.startDay).toBeUndefined();
    expect(initial.title).toHaveLength(120);
    expect(initial.pageId).toBeNull();
  });
});

describe("defaultPlaythrough", () => {
  const campaigns = [
    { id: "k0", name: "Vacía", startDay: null, playthroughs: [] },
    {
      id: "k1",
      name: "K1",
      startDay: 1,
      playthroughs: [
        { id: "p1", name: "A", currentDay: null },
        { id: "p2", name: "B", currentDay: null },
      ],
    },
    {
      id: "k2",
      name: "K2",
      startDay: 1,
      playthroughs: [{ id: "p3", name: "C", currentDay: null }],
    },
  ];
  test("con el filtro en una partida, esa; en una campaña, la primera de ella", () => {
    expect(defaultPlaythrough(campaigns, { kind: "playthrough", id: "p2" })).toBe("p2");
    expect(defaultPlaythrough(campaigns, { kind: "campaign", id: "k2" })).toBe("p3");
  });
  test("sin filtro útil, la primera partida que haya", () => {
    expect(defaultPlaythrough(campaigns, { kind: "all" })).toBe("p1");
    expect(defaultPlaythrough(campaigns, { kind: "common" })).toBe("p1");
    expect(defaultPlaythrough(campaigns, { kind: "campaign", id: "k0" })).toBe("p1");
    expect(defaultPlaythrough(campaigns, { kind: "playthrough", id: "borrada" })).toBe("p1");
  });
  test("sin partidas, nada", () => {
    expect(defaultPlaythrough([campaigns[0]!], { kind: "all" })).toBeNull();
    expect(defaultPlaythrough([], { kind: "all" })).toBeNull();
  });
});

describe("questsView", () => {
  test("solo el GM sin «ver como» ve la biblioteca", () => {
    expect(questsView("gm", false)).toBe("library");
    expect(questsView("gm", true)).toBe("diary");
    expect(questsView("player", false)).toBe("diary");
    expect(questsView("player", true)).toBe("diary");
  });
});

describe("changeBlocked", () => {
  test("bloquea con una propuesta abierta o un cambio en marcha", () => {
    expect(changeBlocked({ proposalOpen: true, pending: false })).toBe(true);
    expect(changeBlocked({ proposalOpen: false, pending: true })).toBe(true);
    expect(changeBlocked({ proposalOpen: false, pending: false })).toBe(false);
  });
});
