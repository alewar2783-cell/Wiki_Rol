import { describe, expect, it } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type RawChange, summarizeChange, summarizeChanges } from "./summary";

const doc = (text: string) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
});
const block = (text: string, extra: Record<string, unknown> = {}) => ({
  type: "paragraph",
  content: doc(text),
  position: "a0",
  parent_block_id: null,
  visibility: "all",
  visible_to: [],
  deleted_at: null,
  ...extra,
});
const change = (partial: Partial<RawChange>): RawChange => ({
  table: "blocks",
  op: "update",
  row_id: "x",
  old: null,
  new: null,
  ...partial,
});

describe("summarizeChange", () => {
  it("bloque nuevo: dice qué se escribió", () => {
    expect(summarizeChange(change({ op: "insert", new: block("Hola") }))).toEqual({
      action: "added",
      subject: "Texto",
      before: null,
      after: "Hola",
    });
  });

  it("texto cambiado: antes y después", () => {
    expect(summarizeChange(change({ old: block("Hola"), new: block("Adiós") }))).toMatchObject({
      action: "edited",
      before: "Hola",
      after: "Adiós",
    });
  });

  it("mandado a la papelera y recuperado", () => {
    const trashed = block("Hola", { deleted_at: "2026-10-26T10:00:00Z" });
    expect(summarizeChange(change({ old: block("Hola"), new: trashed }))).toMatchObject({
      action: "removed",
      before: "Hola",
    });
    expect(summarizeChange(change({ old: trashed, new: block("Hola") }))?.action).toBe("restored");
  });

  it("transformado: muestra el tipo de antes y el de ahora", () => {
    const summary = summarizeChange(
      change({ old: block("Hola"), new: block("Hola", { type: "heading_1" }) }),
    );
    expect(summary?.subject).toBe("Texto → Título 1");
  });

  it("solo movido o solo visibilidad", () => {
    expect(
      summarizeChange(change({ old: block("Hola"), new: block("Hola", { position: "b0" }) }))
        ?.action,
    ).toBe("moved");
    expect(
      summarizeChange(change({ old: block("Hola"), new: block("Hola", { visibility: "gm" }) }))
        ?.action,
    ).toBe("visibility");
  });

  it("textos largos se acortan", () => {
    const summary = summarizeChange(change({ op: "insert", new: block("x".repeat(200)) }));
    expect(summary?.after).toHaveLength(80);
  });

  it("valor de la Infobox: usa el nombre de la propiedad y el texto de la opción", () => {
    const property = {
      label: "Rango",
      type: "select",
      config: {
        options: [
          { id: "o1", label: "Rey" },
          { id: "o2", label: "Mendigo" },
        ],
      },
    };
    expect(
      summarizeChange(
        change({
          table: "page_property_values",
          old: { value: { option_id: "o1" } },
          new: { value: { option_id: "o2" } },
          property,
        }),
      ),
    ).toEqual({ action: "edited", subject: "Propiedad «Rango»", before: "Rey", after: "Mendigo" });
  });

  it("título de la página", () => {
    expect(
      summarizeChange(
        change({ table: "pages", old: { title: "Aldric" }, new: { title: "Aldric II" } }),
      ),
    ).toEqual({ action: "edited", subject: "Título", before: "Aldric", after: "Aldric II" });
  });

  it("cambios que no dicen nada se omiten", () => {
    expect(
      summarizeChanges([
        change({
          table: "pages",
          old: { title: "A", updated_at: 1 },
          new: { title: "A", updated_at: 2 },
        }),
        change({ table: "otra_tabla" }),
      ]),
    ).toEqual([]);
  });
});

describe("fechas en el historial", () => {
  const calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
  const value = (day: number | null) => ({ value: { day, precision: "day" } });
  const property = { label: "Nacimiento", type: "date", config: null };
  const dateChange = (before: number | null, after: number, extra = {}) =>
    change({
      table: "page_property_values",
      old: value(before),
      new: value(after),
      property: { ...property, calendar, ...extra },
    });

  it("antes y después, con el calendario de la propiedad", () => {
    expect(summarizeChange(dateChange(0, 41))).toEqual({
      action: "edited",
      subject: "Propiedad «Nacimiento»",
      before: "1 de Albor de 1 E.H.",
      after: "12 de Brumal de 1 E.H.",
    });
  });

  it("de vacía a una fecha es «agregada»", () => {
    expect(summarizeChange(dateChange(null, 41))).toMatchObject({ action: "added", before: null });
  });

  it("calendario borrado o que no se pudo leer", () => {
    expect(summarizeChange(dateChange(0, 41, { calendar: null }))?.after).toBe(
      es.calendar.date.deleted,
    );
    expect(summarizeChange(dateChange(0, 41, { calendar: undefined }))?.after).toBe(
      es.calendar.date.unavailable,
    );
  });
});
