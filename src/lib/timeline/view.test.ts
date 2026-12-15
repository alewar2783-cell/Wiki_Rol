import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { dayToX } from "@/engines/timeline";
import { eventDateText, fitView, gesture, jumpScale, laneRows, wheelAction } from "./view";

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };

describe("eventDateText", () => {
  it("formatea según la precisión", () => {
    const at = { startDay: 31, endDay: null };
    expect(eventDateText(calendar, { ...at, precision: "day" })).toBe("2 de Brumal de 1 E.H.");
    expect(eventDateText(calendar, { ...at, precision: "month" })).toBe("Brumal de 1 E.H.");
    expect(eventDateText(calendar, { ...at, precision: "year" })).toBe("1 E.H.");
  });

  it("muestra el fin solo si se lee distinto del inicio", () => {
    const year = { startDay: 0, precision: "year" as const };
    expect(eventDateText(calendar, { ...year, endDay: 360 })).toBe("1 E.H. – 2 E.H.");
    expect(eventDateText(calendar, { ...year, endDay: 5 })).toBe("1 E.H.");
  });
});

describe("fitView", () => {
  const spans = [{ id: "a", from: 0, to: 99 }];

  it("deja lugar para el título del último evento", () => {
    const scale = fitView(spans, 1000);
    expect(1000 - dayToX(scale, 100)).toBeGreaterThanOrEqual(120);
    expect(dayToX(scale, 0)).toBeGreaterThan(0);
  });

  it("en una pantalla angosta usa todo el ancho", () => {
    expect(dayToX(fitView(spans, 200), 50)).toBeCloseTo(100);
  });
});

describe("jumpScale", () => {
  it("centra el año pedido", () => {
    const scale = jumpScale(calendar, { day: 360, precision: "year" }, 360);
    expect(dayToX(scale, 540)).toBeCloseTo(180);
    expect(scale.daysPerPixel).toBeCloseTo(360 / 324);
  });

  it("un día se ve con las dos semanas de alrededor", () => {
    const scale = jumpScale(calendar, { day: 100, precision: "day" }, 310);
    expect(dayToX(scale, 100.5)).toBeCloseTo(155);
    expect(scale.daysPerPixel).toBeCloseTo(31 / 279);
  });
});

describe("gesture", () => {
  const start = { fromDay: 100, daysPerPixel: 2 };

  it("arrastrar con un dedo desplaza", () => {
    expect(gesture(start, [{ x: 50 }], [{ x: 80 }])).toEqual({ fromDay: 40, daysPerPixel: 2 });
  });

  it("separar dos dedos acerca alrededor del medio", () => {
    const next = gesture(start, [{ x: 100 }, { x: 200 }], [{ x: 50 }, { x: 250 }]);
    expect(next.daysPerPixel).toBe(1);
    // el día que estaba bajo el medio (x = 150) sigue ahí
    expect(dayToX(next, 400)).toBe(150);
  });

  it("dos dedos en el mismo punto no dividen por cero", () => {
    expect(gesture(start, [{ x: 10 }, { x: 10 }], [{ x: 10 }, { x: 20 }]).daysPerPixel).toBe(2);
  });
});

describe("gesture con dos dedos en cualquier dirección", () => {
  const start = { fromDay: 100, daysPerPixel: 2 };

  it("mide la distancia en las dos dimensiones", () => {
    const before = [
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const after = [
      { x: 100, y: 0 },
      { x: 100, y: 200 },
    ];
    expect(gesture(start, before, after).daysPerPixel).toBe(1);
  });

  it("con los dedos muy juntos solo desplaza", () => {
    const next = gesture(start, [{ x: 10 }, { x: 12 }], [{ x: 20 }, { x: 40 }]);
    expect(next).toEqual({ fromDay: 62, daysPerPixel: 2 });
  });
});

describe("wheelAction", () => {
  const wheel = { deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: false, ctrlKey: false };

  it("la rueda sola acerca o aleja, y más fuerte con ctrl (pellizco del panel táctil)", () => {
    expect(wheelAction(wheel)).toEqual({ kind: "zoom", factor: Math.exp(0.2) });
    const pinch = { ...wheel, ctrlKey: true, deltaY: 5 };
    expect(wheelAction(pinch)).toEqual({ kind: "zoom", factor: Math.exp(0.05) });
  });

  it("con ctrl, una muesca de ratón no salta de golpe", () => {
    const notch = { ...wheel, ctrlKey: true };
    expect(wheelAction(notch)).toEqual({ kind: "zoom", factor: Math.exp(0.25) });
    expect(wheelAction({ ...notch, deltaY: -100 })).toEqual({
      kind: "zoom",
      factor: Math.exp(-0.25),
    });
  });

  it("con Shift desplaza la página", () => {
    expect(wheelAction({ ...wheel, shiftKey: true })).toEqual({ kind: "page", pixels: 100 });
    const swapped = { ...wheel, shiftKey: true, deltaY: 0, deltaX: 3, deltaMode: 1 };
    expect(wheelAction(swapped)).toEqual({ kind: "page", pixels: 48 });
  });

  it("de costado desplaza la línea", () => {
    expect(wheelAction({ ...wheel, deltaX: 200 })).toEqual({ kind: "pan", pixels: 200 });
  });
});

describe("laneRows", () => {
  const event = (id: string, laneId: string | null) => ({
    id,
    laneId,
    title: id,
    summary: "",
    startDay: 5,
    endDay: null,
    precision: "day" as const,
    page: null,
    playthroughId: null,
    playthroughName: null,
  });

  it("reparte los eventos con sus tramos y deja los sueltos al final", () => {
    const lane = { id: "l1", name: "Uno", color: "rojo" as const, position: "a0" };
    const rows = laneRows(calendar, [lane], [event("a", "l1"), event("b", "no-existe")]);
    expect(rows).toEqual([
      { lane, spans: [{ id: "a", from: 5, to: 5 }] },
      { lane: undefined, spans: [{ id: "b", from: 5, to: 5 }] },
    ]);
  });
});

describe("fitView con un solo día", () => {
  it("una marca sola (sin eventos) también da una escala", () => {
    const scale = fitView([{ id: "mark0", from: 500, to: 500 }], 600);
    expect(Number.isFinite(scale.daysPerPixel)).toBe(true);
    expect(scale.daysPerPixel).toBeGreaterThan(0);
  });
});
