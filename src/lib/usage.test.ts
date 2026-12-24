import { describe, expect, it } from "vitest";
import { leftoverBytes, type MyUsage, nearlyFull, usedPart, worldCapReached } from "./usage";

const world = (bytes: number, state: MyUsage["worlds"][number]["state"] = "active") => ({
  id: String(bytes),
  name: "Mundo",
  bytes,
  state,
});
const usage = (extra: Partial<MyUsage> = {}): MyUsage => ({
  canCreate: true,
  maxWorlds: 2,
  maxBytes: 100,
  bytes: 0,
  worlds: [],
  ...extra,
});

describe("uso de un DM", () => {
  it("avisa desde el 80 %, y nunca a quien no tiene tope", () => {
    expect(nearlyFull(79, 100)).toBe(false);
    expect(nearlyFull(80, 100)).toBe(true);
    expect(nearlyFull(10 ** 12, null)).toBe(false);
  });

  it("un tope de 0 está lleno desde el principio", () => {
    expect(usedPart(0, 0)).toBe(1);
    expect(usedPart(300, 100)).toBe(1);
  });

  it("la papelera y lo que está a medio restaurar también cuentan como mundos", () => {
    expect(worldCapReached(usage({ worlds: [world(1)] }))).toBe(false);
    expect(worldCapReached(usage({ worlds: [world(1, "trash"), world(2, "restoring")] }))).toBe(
      true,
    );
    expect(worldCapReached(usage({ maxWorlds: null, worlds: [world(1), world(2)] }))).toBe(false);
    expect(worldCapReached(null)).toBe(false);
  });

  it("lo que quedó de mundos borrados es lo que no está en ningún mundo", () => {
    expect(leftoverBytes(usage({ bytes: 50, worlds: [world(20), world(10)] }))).toBe(20);
    expect(leftoverBytes(usage({ bytes: 30, worlds: [world(20), world(10)] }))).toBe(0);
  });
});
