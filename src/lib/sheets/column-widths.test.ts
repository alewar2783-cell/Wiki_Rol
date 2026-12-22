import { describe, expect, it } from "vitest";
import { MAX_COLUMN, MIN_COLUMN, readColumns, setColumn } from "./column-widths";

describe("el ancho de las columnas", () => {
  it("no deja una columna tan angosta que no se pueda volver a agarrar, ni enorme", () => {
    expect(setColumn({}, "name", 3)).toEqual({ name: MIN_COLUMN });
    expect(setColumn({}, "name", 9000)).toEqual({ name: MAX_COLUMN });
  });

  it("nulo vuelve al ancho de siempre y no toca las demás", () => {
    expect(setColumn({ name: 200, uses: 80 }, "name", null)).toEqual({ uses: 80 });
  });

  it("lo guardado roto o fuera de rango se ignora", () => {
    expect(readColumns("{mal")).toEqual({});
    expect(readColumns('{"name":"ancho"}')).toEqual({});
    expect(readColumns('{"name":1}')).toEqual({});
    expect(readColumns('{"name":120}')).toEqual({ name: 120 });
  });
});
