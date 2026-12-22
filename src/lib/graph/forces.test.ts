import { describe, expect, it } from "vitest";
import {
  type Body,
  centerOf,
  DEFAULT_FORCES,
  type GraphForces,
  restingForces,
  type Spring,
  stepForces,
} from "./forces";

const body = (x: number, y: number, fixed = false): Body => ({ x, y, vx: 0, vy: 0, fixed });
const springs: Spring[] = [
  { a: 0, b: 1, weight: 1 },
  { a: 1, b: 2, weight: 3 },
];
const layout = () => [body(0, 0), body(110, 20), body(180, 120)];

/** Corre hasta enfriarse. `move` cambia el acomodo después de tomar el reposo. */
function settle(bodies: Body[], forces: GraphForces, move?: (bodies: Body[]) => void) {
  const center = centerOf(bodies);
  const resting = restingForces(bodies, springs, center);
  move?.(bodies);
  let steps = 0;
  for (let heat = 1; heat > 0 && steps < 1000; steps += 1)
    heat = stepForces(bodies, springs, forces, center, resting, heat);
  return steps;
}
const distance = (a: Body, b: Body) => Math.hypot(a.x - b.x, a.y - b.y);

describe("stepForces", () => {
  it("con las fuerzas de fábrica el acomodo de partida no se mueve, y se enfría", () => {
    const bodies = layout();
    expect(settle(bodies, DEFAULT_FORCES)).toBeLessThan(1000);
    layout().forEach((start, index) => expect(distance(start, bodies[index]!)).toBeLessThan(0.01));
  });

  it("al arrastrar una página las conectadas la siguen", () => {
    const bodies = layout();
    settle(bodies, DEFAULT_FORCES, (moved) => {
      moved[0]!.x = -400;
      moved[0]!.fixed = true;
    });
    expect(bodies[0]).toMatchObject({ x: -400, y: 0 });
    expect(bodies[1]!.x).toBeLessThan(80);
  });

  it("más repulsión separa y más fuerza de gravedad junta", () => {
    const spread = (forces: Partial<GraphForces>) => {
      const bodies = layout();
      settle(bodies, { ...DEFAULT_FORCES, ...forces });
      return distance(bodies[0]!, bodies[2]!);
    };
    const start = distance(layout()[0]!, layout()[2]!);
    expect(spread({ repulsion: 3 })).toBeGreaterThan(start);
    expect(spread({ gravity: 3 })).toBeLessThan(start);
    expect(spread({ length: 200 })).toBeGreaterThan(start);
  });

  it("dos páginas en el mismo punto no dan un número roto", () => {
    const bodies = [body(5, 5), body(5, 5), body(5, 5)];
    settle(bodies, { ...DEFAULT_FORCES, repulsion: 2 });
    for (const one of bodies) expect(Number.isFinite(one.x + one.y)).toBe(true);
  });
});
