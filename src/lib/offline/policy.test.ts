import { describe, expect, it } from "vitest";
import { type CopyDates, isExpired, MAX_AGE_MS, MAX_BYTES, MAX_COPIES, toEvict } from "./policy";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const copy = (id: string, over: Partial<CopyDates> = {}): CopyDates => ({
  id,
  bytes: 1000,
  checkedAt: NOW,
  openedAt: NOW,
  ...over,
});

describe("isExpired", () => {
  it("vale 7 días desde la última comprobación, ni un milisegundo más", () => {
    expect(isExpired({ checkedAt: NOW - MAX_AGE_MS }, NOW)).toBe(false);
    expect(isExpired({ checkedAt: NOW - MAX_AGE_MS - 1 }, NOW)).toBe(true);
    expect(MAX_AGE_MS).toBe(7 * DAY);
  });

  it("con el reloj atrasado a propósito no se estira; una diferencia chica no molesta", () => {
    expect(isExpired({ checkedAt: NOW + 2 * DAY }, NOW)).toBe(true);
    expect(isExpired({ checkedAt: NOW + 60_000 }, NOW)).toBe(false);
    expect(isExpired({ checkedAt: Number.NaN }, NOW)).toBe(true);
  });
});

describe("toEvict", () => {
  it("si todo entra y nada venció, no borra nada", () => {
    expect(toEvict([copy("a"), copy("b")], NOW)).toEqual([]);
  });

  it("pasado el tope de páginas borra las que hace más que no se abren", () => {
    const copies = Array.from({ length: MAX_COPIES + 2 }, (_, i) =>
      copy(`p${i}`, { openedAt: NOW - i }),
    );
    expect(toEvict(copies, NOW)).toEqual([`p${MAX_COPIES}`, `p${MAX_COPIES + 1}`]);
  });

  it("pasado el tope de tamaño también, y las vencidas no ocupan lugar", () => {
    const half = MAX_BYTES / 2;
    const copies = [
      copy("vencida", { bytes: half, checkedAt: NOW - 8 * DAY }),
      copy("vieja", { bytes: half, openedAt: NOW - 3 }),
      copy("nueva", { bytes: half, openedAt: NOW - 1 }),
      copy("media", { bytes: half, openedAt: NOW - 2 }),
    ];
    expect(toEvict(copies, NOW).sort()).toEqual(["vencida", "vieja"]);
  });
});
