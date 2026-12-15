import { describe, expect, test } from "vitest";
import { eventDraftFor, needsEvent, pendingQuests, statusOf, visibleToPlayer } from "./rules";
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
