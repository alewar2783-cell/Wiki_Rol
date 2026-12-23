import { describe, expect, it } from "vitest";
import {
  analyzeSection,
  audienceChange,
  chapterTitle,
  type DayBlock,
  dayNumber,
  isDayTitle,
  nextChapterNumber,
  nextDayNumber,
  planMove,
  sortDays,
  splitDays,
} from "./journal-days";

const rich = (text: string) => ({
  rich: {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  },
});
const block = (id: string, type: string, text = "", children: DayBlock[] = []): DayBlock => ({
  id,
  type,
  content: text ? rich(text) : {},
  children,
});
const toggle = (id: string, text: string, children: DayBlock[] = []) =>
  block(id, "toggle", text, children);

describe("isDayTitle y dayNumber", () => {
  it("reconoce «Día» seguido de algo, con o sin tilde", () => {
    for (const title of ["Día 45", "dia 2", " Día X", "DÍA 3: el puente"]) {
      expect(isDayTitle(title)).toBe(true);
    }
    for (const title of ["Día", "Diario", "El día 3", "Díaz"]) {
      expect(isDayTitle(title)).toBe(false);
    }
  });
  it("saca el número si lo tiene", () => {
    expect(dayNumber("Día 45 - mercado")).toBe(45);
    expect(dayNumber("Día X")).toBeNull();
  });
});

describe("splitDays", () => {
  it("separa los desplegables que son días de lo demás", () => {
    const segments = splitDays([
      block("a", "paragraph", "Intro"),
      toggle("d1", "Día 1", [block("x", "paragraph", "uno")]),
      toggle("otro", "Notas sueltas"),
    ]);
    expect(segments.map((segment) => segment.kind)).toEqual(["rest", "day", "rest"]);
    expect(segments[1]).toMatchObject({ key: "d1", number: 1, body: [{ id: "x" }] });
  });
  it("un título se lleva lo que le sigue hasta otro día o un título mayor", () => {
    const segments = splitDays([
      block("h", "heading_2", "Día 1"),
      block("p", "paragraph", "texto"),
      block("sub", "heading_3", "Por la tarde"),
      block("h2", "heading_2", "Día 2"),
      block("fin", "heading_1", "Apéndice"),
    ]);
    expect(segments.map((segment) => segment.blocks.map((one) => one.id))).toEqual([
      ["h", "p", "sub"],
      ["h2"],
      ["fin"],
    ]);
  });
});

describe("analyzeSection", () => {
  it("una sección «Día 1» es un día entero", () => {
    const section = analyzeSection("Día 1", [block("p", "paragraph", "hola")]);
    expect(section).toMatchObject({ isDay: true, isChapter: false });
    expect(section.segments).toMatchObject([{ key: "section", number: 1 }]);
  });
  it("es capítulo si se llama así o tiene días", () => {
    expect(analyzeSection("Capítulo 2 «La costa»", []).isChapter).toBe(true);
    expect(analyzeSection("El viaje", [toggle("d", "Día 9")]).isChapter).toBe(true);
    expect(analyzeSection("Lista de pendientes", [toggle("t", "Comprar")]).isChapter).toBe(false);
  });
  it("si el día ya tiene su desplegable con el mismo título, se lee lo de dentro", () => {
    const section = analyzeSection("Día 3", [toggle("d", "Día 3", [block("x", "paragraph")])]);
    expect(section.segments[0]).toMatchObject({ body: [{ id: "x" }] });
  });
});

describe("ordenar y numerar", () => {
  it("por número, y sin número al final", () => {
    const days = [{ number: null }, { number: 46 }, { number: 2 }];
    expect(sortDays(days).map((day) => day.number)).toEqual([2, 46, null]);
  });
  it("propone el número que sigue", () => {
    expect(nextDayNumber([45, null, 12])).toBe(46);
    expect(nextDayNumber([])).toBe(1);
    expect(nextChapterNumber(["Capítulo 3 «X»", "El viaje"])).toBe(4);
    expect(nextChapterNumber(["El viaje", "La vuelta"])).toBe(3);
  });
  it("un capítulo nuevo siempre se reconoce como capítulo", () => {
    expect(chapterTitle("", "Capítulo 2")).toBe("Capítulo 2");
    expect(chapterTitle("La costa", "Capítulo 2")).toBe("Capítulo 2: La costa");
    expect(chapterTitle("Capítulo final", "Capítulo 2")).toBe("Capítulo final");
  });
});

describe("planMove", () => {
  it("un día dentro de un capítulo se mueve tal cual", () => {
    const plan = planMove("Capítulo 1", [toggle("d", "Día 1")], "d");
    expect(plan).toMatchObject({ wrapTitle: null, wholeSection: false });
    expect(plan?.blocks.map((one) => one.id)).toEqual(["d"]);
  });
  it("una sección suelta que es un día se envuelve en un desplegable", () => {
    const plan = planMove("Día 4", [block("p", "paragraph", "x")], "section");
    expect(plan).toMatchObject({ wrapTitle: "Día 4", wholeSection: true });
  });
  it("y no se envuelve dos veces si ya tiene el suyo", () => {
    expect(planMove("Día 4", [toggle("d", "Día 4")], "section")?.wrapTitle).toBeNull();
  });
  it("si el día ya no está, no hay plan", () => {
    expect(planMove("Capítulo 1", [], "d")).toBeNull();
  });
});

describe("audienceChange", () => {
  it("avisa cuando alguien más podrá leerlo, y quién dejará de hacerlo", () => {
    expect(audienceChange([], ["Tork"])).toMatchObject({ gains: true, lose: [] });
    expect(audienceChange(["Tork"], ["Tork"])).toMatchObject({ gains: false, lose: [] });
    expect(audienceChange(["Tork"], [])).toMatchObject({ gains: false, lose: ["Tork"] });
  });
});
