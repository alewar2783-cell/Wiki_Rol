import { describe, expect, it } from "vitest";
import { exampleCalendar, toDay } from "@/engines/calendar";
import { es } from "@/i18n/es";
import {
  clampChoice,
  copiesNotice,
  draftFrom,
  type EventDraft,
  eventFromDraft,
  formAfterBulk,
  initialFrom,
  lineWarning,
  pageToSend,
  partidaPlan,
} from "./form";

const calendar = exampleCalendar;
const day = (year: number, month = 0, date = 1) => toDay(calendar, { year, month, day: date });

const draft = (more: Partial<EventDraft> = {}): EventDraft => ({
  ...draftFrom({}, []),
  title: "Guerra",
  start: { day: day(10, 2, 5), precision: "day" },
  ...more,
});

const value = (more: Partial<EventDraft> = {}) => {
  const result = eventFromDraft(calendar, draft(more));
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

describe("eventFromDraft", () => {
  it("un evento de un día, sin carril ni expansión, nace solo para el GM", () => {
    expect(value()).toEqual({
      title: "Guerra",
      summary: "",
      laneId: null,
      startDay: day(10, 2, 5),
      endDay: null,
      precision: "day",
      expansionId: null,
      visibility: "gm",
      visibleTo: [],
    });
  });

  it("pide título y fecha de inicio", () => {
    expect(eventFromDraft(calendar, draft({ title: "   " }))).toEqual({
      ok: false,
      error: es.timeline.errors.noTitle,
    });
    expect(eventFromDraft(calendar, draft({ start: { day: null, precision: "year" } }))).toEqual({
      ok: false,
      error: es.timeline.errors.noStart,
    });
  });

  it("rechaza un fin anterior al inicio", () => {
    expect(
      eventFromDraft(calendar, draft({ end: { day: day(10, 2, 4), precision: "day" } })),
    ).toEqual({ ok: false, error: es.timeline.errors.endBeforeStart });
  });

  it("la precisión es la del inicio y el fin se acomoda a ella", () => {
    // inicio por año, fin escrito con día: cuenta el año del fin
    const byYear = value({
      start: { day: day(10), precision: "year" },
      end: { day: day(10, 5, 3), precision: "day" },
    });
    expect(byYear).toMatchObject({ precision: "year", endDay: day(10) });
    // inicio con día, fin solo con año: hasta el último día de ese año
    const byDay = value({ end: { day: day(10), precision: "year" } });
    expect(byDay).toMatchObject({ precision: "day", endDay: day(11) - 1 });
    // inicio por mes, fin solo con año: su último mes
    const byMonth = value({
      start: { day: day(10, 2), precision: "month" },
      end: { day: day(12), precision: "year" },
    });
    expect(byMonth).toMatchObject({ precision: "month", endDay: day(12, 11) });
  });

  it("antes de la era 1 los años cuentan hacia atrás", () => {
    // el año interno 0 es «1 A.C.», anterior al año 1
    const result = value({
      start: { day: day(-9), precision: "year" },
      end: { day: day(0), precision: "year" },
    });
    expect(result.startDay).toBeLessThan(result.endDay!);
    expect(result.endDay).toBeLessThan(day(1));
    expect(
      eventFromDraft(
        calendar,
        draft({
          start: { day: day(0), precision: "year" },
          end: { day: day(-9), precision: "year" },
        }),
      ),
    ).toEqual({ ok: false, error: es.timeline.errors.endBeforeStart });
  });
});

const event = {
  id: "e1",
  laneId: "l1",
  title: "Coronación",
  summary: "La reina",
  startDay: 40,
  endDay: 50,
  precision: "day" as const,
  page: { id: "p1", title: "La reina", icon: null },
  playthroughId: null,
  playthroughName: null,
  visibility: "all" as const,
  visibleTo: [],
  expansionId: "x1",
};

describe("initialFrom y draftFrom", () => {
  it("un evento guardado vuelve a su borrador", () => {
    const initial = initialFrom(event, "t1");
    expect(initial).toMatchObject({ timelineId: "t1", pageId: "p1", pageTitle: "La reina" });
    expect(draftFrom(initial, [{ id: "l1" }])).toMatchObject({
      laneId: "l1",
      start: { day: 40, precision: "day" },
      end: { day: 50, precision: "day" },
      expansionId: "x1",
      visibility: { visibility: "all", visibleTo: [] },
    });
  });

  it("un carril que no es de la línea se descarta", () => {
    expect(draftFrom({ laneId: "otro" }, [{ id: "l1" }]).laneId).toBe("");
  });

  it("de una página en la papelera no llega nada", () => {
    expect(initialFrom({ ...event, page: null }, "t1")).toMatchObject({
      pageId: null,
      pageTitle: null,
    });
  });
});

describe("ida y vuelta sin tocar nada", () => {
  const lanes = [{ id: "l1" }];
  const saved = (startDay: number, endDay: number | null, precision: "year" | "month" | "day") => ({
    ...event,
    startDay,
    endDay,
    precision,
  });

  // los guardados con año o mes pueden caer a mitad del período si después cambió el calendario
  it.each([
    ["un día", saved(40, null, "day")],
    ["con fin", saved(40, 50, "day")],
    ["antes de la era 1, por año y con fin", saved(day(-9, 3, 4), day(0, 5, 2), "year")],
    ["antes de la era 1, por mes", saved(day(-3, 1, 7), day(-3, 4, 9), "month")],
    ["fin a mitad del mismo año que el inicio", saved(day(5, 3, 4), day(5, 3, 4), "year")],
  ])("%s", (_, one) => {
    const draft = draftFrom(initialFrom(one, "t1"), lanes);
    expect(eventFromDraft(calendar, draft)).toEqual({
      ok: true,
      value: {
        title: one.title,
        summary: one.summary,
        laneId: one.laneId,
        startDay: one.startDay,
        endDay: one.endDay,
        precision: one.precision,
        expansionId: one.expansionId,
        visibility: one.visibility,
        visibleTo: one.visibleTo,
      },
    });
  });
});

describe("pageToSend", () => {
  it("sin tocar el buscador, un evento guardado no manda el enlace", () => {
    expect(pageToSend({ id: "e1", pageId: "p1" }, undefined)).toBeUndefined();
    expect(pageToSend({ id: "e1", pageId: null }, undefined)).toBeUndefined();
  });

  it("al elegir manda el id y al quitar manda null", () => {
    expect(pageToSend({ id: "e1" }, { id: "p2", title: "Otra" })).toBe("p2");
    expect(pageToSend({ id: "e1", pageId: "p1" }, null)).toBeNull();
  });

  it("un evento nuevo manda el enlace que ya traía puesto", () => {
    expect(pageToSend({ pageId: "p1" }, undefined)).toBe("p1");
    expect(pageToSend({}, undefined)).toBeUndefined();
  });
});

describe("lineWarning", () => {
  const edit = es.timeline.edit;

  it("avisa al revelar en una línea oculta o revelada solo a algunos, cada una con su texto", () => {
    expect(lineWarning("gm", "all")).toBe(edit.hiddenLine);
    expect(lineWarning("custom", "all")).toBe(edit.partialLine);
    expect(lineWarning("custom", "custom")).toBe(edit.partialLine);
  });

  it("no avisa si el evento sigue oculto o la línea la ven todos", () => {
    expect(lineWarning("gm", "gm")).toBeNull();
    expect(lineWarning("custom", "gm")).toBeNull();
    expect(lineWarning("all", "all")).toBeNull();
    expect(lineWarning(undefined, "all")).toBeNull();
  });
});

describe("formAfterBulk", () => {
  it("cierra el formulario de un evento que cambió, para que no vuelva a guardar lo viejo", () => {
    expect(formAfterBulk({ id: "e1" }, ["e1", "e2"])).toBeNull();
  });

  it("deja el de otro evento, el de uno nuevo y el cerrado", () => {
    const other = { id: "e3" };
    const fresh = { timelineId: "t1" };
    expect(formAfterBulk(other, ["e1"])).toBe(other);
    expect(formAfterBulk(fresh, ["e1"])).toBe(fresh);
    expect(formAfterBulk(null, ["e1"])).toBeNull();
  });
});

describe("partidaPlan", () => {
  const text = es.timeline.partida;

  it("historia común, una partida y varias arman cada una su pedido", () => {
    expect(partidaPlan({ asks: true, editing: false, choice: { kind: "common" } })).toEqual({
      ok: true,
      plan: { mode: "one", playthroughId: null },
    });
    expect(partidaPlan({ asks: true, editing: false, choice: { kind: "one", id: "p1" } })).toEqual({
      ok: true,
      plan: { mode: "one", playthroughId: "p1" },
    });
    expect(
      partidaPlan({ asks: true, editing: false, choice: { kind: "many", ids: ["p1", "p2"] } }),
    ).toEqual({ ok: true, plan: { mode: "many", playthroughIds: ["p1", "p2"] } });
  });

  it("si hay que preguntar y no se eligió, no deja guardar", () => {
    expect(partidaPlan({ asks: true, editing: false, choice: undefined })).toEqual({
      ok: false,
      error: text.choose,
    });
  });

  it("«varias» pide al menos dos", () => {
    expect(
      partidaPlan({ asks: true, editing: false, choice: { kind: "many", ids: ["p1"] } }),
    ).toEqual({ ok: false, error: text.chooseTwo });
    expect(partidaPlan({ asks: true, editing: false, choice: { kind: "many", ids: [] } })).toEqual({
      ok: false,
      error: text.chooseTwo,
    });
  });

  it("sin nada que preguntar no manda partida: el evento es común", () => {
    expect(partidaPlan({ asks: false, editing: false, choice: undefined })).toEqual({
      ok: true,
      plan: { mode: "one" },
    });
  });

  it("al editar sin tocar la partida no la manda, con o sin pregunta", () => {
    for (const asks of [true, false]) {
      const result = partidaPlan({ asks, editing: true, choice: undefined });
      expect(result).toEqual({ ok: true, plan: { mode: "one" } });
      expect(result.ok && "playthroughId" in result.plan).toBe(false);
    }
  });

  it("al editar y tocarla manda la nueva, o nulo para volverla común", () => {
    expect(partidaPlan({ asks: true, editing: true, choice: { kind: "common" } })).toEqual({
      ok: true,
      plan: { mode: "one", playthroughId: null },
    });
    expect(partidaPlan({ asks: true, editing: true, choice: { kind: "one", id: "p2" } })).toEqual({
      ok: true,
      plan: { mode: "one", playthroughId: "p2" },
    });
  });
});

describe("clampChoice", () => {
  it("descarta lo elegido que ya no se puede elegir", () => {
    expect(clampChoice({ kind: "one", id: "p1" }, ["p2"])).toBeUndefined();
    expect(clampChoice({ kind: "one", id: "p1" }, ["p1"])).toEqual({ kind: "one", id: "p1" });
    expect(clampChoice({ kind: "many", ids: ["p1", "p2"] }, ["p2"])).toEqual({
      kind: "many",
      ids: ["p2"],
    });
    // «varias» sigue abierta aunque no quede ninguna marcada
    expect(clampChoice({ kind: "many", ids: [] }, ["p1"])).toEqual({ kind: "many", ids: [] });
    expect(clampChoice({ kind: "many", ids: ["p1"] }, [])).toEqual({ kind: "many", ids: [] });
    expect(clampChoice({ kind: "common" }, [])).toEqual({ kind: "common" });
    expect(clampChoice(undefined, ["p1"])).toBeUndefined();
  });
});

describe("copiesNotice", () => {
  it("avisa de las copias que quedan solo si hay", () => {
    expect(copiesNotice(0)).toBeNull();
    expect(copiesNotice(1)).toBe(es.timeline.partida.copiesLeft(1));
    expect(copiesNotice(3)).toContain("3 copias más");
  });
});
