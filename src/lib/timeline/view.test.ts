import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { dayToX } from "@/engines/timeline";
import { eventDateText, fitView, gesture, jumpScale } from "./view";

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
