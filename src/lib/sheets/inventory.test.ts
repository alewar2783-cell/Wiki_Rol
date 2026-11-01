import { describe, expect, test } from "vitest";
import { coinConversion } from "./inventory";

describe("coinConversion", () => {
  test("usa solo lo que se convierte", () => {
    expect(coinConversion(15, 1, 10)).toEqual({ used: 10, received: 1 });
  });

  test("baja a una moneda menor", () => {
    expect(coinConversion(1, 100, 1)).toEqual({ used: 1, received: 100 });
  });

  test("si no alcanza para una, no usa nada", () => {
    expect(coinConversion(5, 1, 10)).toEqual({ used: 0, received: 0 });
  });

  test("funciona con valores que no son múltiplos", () => {
    expect(coinConversion(2, 3, 2)).toEqual({ used: 2, received: 3 });
  });

  test("no redondea mal con los valores más altos", () => {
    expect(coinConversion(999_999_999_999, 1, 1_000_000)).toEqual({
      used: 999_999_000_000,
      received: 999_999,
    });
  });

  test("una cantidad que no es un entero no convierte", () => {
    expect(coinConversion(1.5, 1, 10)).toEqual({ used: 0, received: 0 });
  });
});
