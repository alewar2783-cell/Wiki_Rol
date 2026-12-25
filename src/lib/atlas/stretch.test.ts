import { describe, expect, it } from "vitest";
import { stretch } from "./stretch";

const [WIDTH, HEIGHT] = [400, 600];
const from = { x: 1000, y: 700, k: 0.5 };
/** Dónde queda en la pantalla un punto del mundo, con esa cámara. */
const screen = (camera: typeof from, [x, y]: [number, number]) => [
  (x - camera.x) * camera.k + WIDTH / 2,
  (y - camera.y) * camera.k + HEIGHT / 2,
];

describe("acercar con los dedos", () => {
  it("cada punto de la foto cae donde lo pondría un dibujo nuevo", () => {
    for (const to of [
      { x: 1020, y: 690, k: 0.6 },
      { x: 990, y: 705, k: 0.45 },
      { x: 1015, y: 700, k: 0.5 },
    ]) {
      const box = stretch(from, to, WIDTH, HEIGHT)!;
      for (const point of [
        [1000, 700],
        [1100, 500],
        [850, 910],
      ] as [number, number][]) {
        const [px, py] = screen(from, point) as [number, number];
        const [x, y] = screen(to, point) as [number, number];
        expect(box.x + (px / WIDTH) * box.width).toBeCloseTo(x);
        expect(box.y + (py / HEIGHT) * box.height).toBeCloseTo(y);
      }
    }
  });

  it("dibuja de nuevo si se estira mucho o si queda pantalla sin cubrir", () => {
    expect(stretch(from, { ...from, k: 0.75 }, WIDTH, HEIGHT)).toBeNull();
    expect(stretch(from, { ...from, k: 0.3 }, WIDTH, HEIGHT)).toBeNull();
    expect(stretch(from, { ...from, x: 1200 }, WIDTH, HEIGHT)).toBeNull();
    expect(stretch(from, { ...from, y: 400 }, WIDTH, HEIGHT)).toBeNull();
  });
});
