import { describe, expect, it } from "vitest";
import { formatTime } from "./time";

describe("formatTime", () => {
  it("muestra minutos y segundos", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(75.4)).toBe("1:15");
    expect(formatTime(3599)).toBe("59:59");
  });

  it("pasa a horas desde los 60 minutos", () => {
    expect(formatTime(3661)).toBe("1:01:01");
  });

  it("lo que no es un tiempo válido es 0:00", () => {
    expect(formatTime(Number.NaN)).toBe("0:00");
    expect(formatTime(-5)).toBe("0:00");
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe("0:00");
  });
});
