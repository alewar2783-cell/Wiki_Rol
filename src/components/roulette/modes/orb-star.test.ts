import { describe, expect, test } from "vitest";
import { RANKS } from "@/lib/roulette";
import { ARC_PART, COLOR_AT, starPath, starScene, starSparks } from "./orb-star";

describe("escena de la estrella fugaz", () => {
  test("los rangos bajos tienen la escena corta y la estrella chica", () => {
    for (const rank of ["F", "E", "D", "C"] as const) {
      expect(starScene(rank)).toEqual({
        tier: 1,
        totalMs: 2400,
        flightMs: 1100,
        sizePx: 14,
        sparks: 10,
      });
    }
  });

  test("B y A son intermedios; S y SS, la escena larga y la estrella grande", () => {
    expect(starScene("B")).toEqual({
      tier: 2,
      totalMs: 3600,
      flightMs: 2300,
      sizePx: 20,
      sparks: 16,
    });
    expect(starScene("A")).toEqual(starScene("B"));
    expect(starScene("S")).toEqual({
      tier: 3,
      totalMs: 5200,
      flightMs: 3900,
      sizePx: 28,
      sparks: 24,
    });
    expect(starScene("SS")).toEqual(starScene("S"));
  });

  test("ni la duración ni el tamaño bajan al subir de rango", () => {
    const scenes = RANKS.map(starScene);
    for (let i = 1; i < scenes.length; i++) {
      expect(scenes[i]?.totalMs).toBeGreaterThanOrEqual(scenes[i - 1]?.totalMs ?? Infinity);
      expect(scenes[i]?.sizePx).toBeGreaterThanOrEqual(scenes[i - 1]?.sizePx ?? Infinity);
    }
  });

  test("el vuelo es la escena menos el despegue (0,5 s) y el destello (0,8 s)", () => {
    for (const rank of RANKS) {
      const scene = starScene(rank);
      expect(scene.flightMs).toBe(scene.totalMs - 500 - 800);
    }
  });
});

describe("curva de la estrella", () => {
  const screens = [
    [375, 812],
    [1280, 720],
    [768, 1024],
  ] as const;

  test("sale de la esquina inferior izquierda y termina un poco por encima del centro", () => {
    for (const [width, height] of screens) {
      const path = starPath(width, height, 14);
      const at = (deg: number) => ({
        x: path.centerX + path.radius * Math.cos((deg * Math.PI) / 180),
        y: path.centerY + path.radius * Math.sin((deg * Math.PI) / 180),
      });
      expect(at(path.fromDeg).x).toBeCloseTo(0.06 * width, 3);
      expect(at(path.fromDeg).y).toBeCloseTo(1.05 * height, 3);
      expect(at(path.toDeg).x).toBeCloseTo(0.5 * width, 3);
      expect(at(path.toDeg).y).toBeCloseTo(0.42 * height, 3);
    }
  });

  test("gira en sentido horario, avanza siempre hacia la derecha y no se sale por arriba", () => {
    for (const [width, height] of screens) {
      const path = starPath(width, height, 14);
      expect(path.toDeg).toBeGreaterThan(path.fromDeg);
      let lastX = -Infinity;
      for (let i = 1; i <= 20; i++) {
        const deg = path.fromDeg + ((path.toDeg - path.fromDeg) * i) / 20;
        const x = path.centerX + path.radius * Math.cos((deg * Math.PI) / 180);
        const y = path.centerY + path.radius * Math.sin((deg * Math.PI) / 180);
        expect(x).toBeGreaterThan(lastX);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1.05 * height);
        lastX = x;
      }
    }
  });

  test("al final la cabeza crece hasta cubrir la pantalla", () => {
    const path = starPath(375, 812, 14);
    expect(path.nearScale * 14).toBeGreaterThan(Math.hypot(375, 812));
  });
});

describe("chispas de la estela", () => {
  const scene = starScene("S");
  const path = starPath(375, 812, scene.sizePx);
  const sparks = starSparks(scene, path);
  const fractionOf = (angleDeg: number) => (angleDeg - path.fromDeg) / (path.toDeg - path.fromDeg);

  test("hay tantas como pide la escena, repartidas a lo largo de la curva", () => {
    expect(sparks).toHaveLength(scene.sparks);
    for (let i = 1; i < sparks.length; i++)
      expect(sparks[i]?.angleDeg).toBeGreaterThan(sparks[i - 1]?.angleDeg ?? Infinity);
    expect(sparks[0]?.angleDeg).toBeGreaterThan(path.fromDeg);
    expect(sparks.at(-1)?.angleDeg).toBeLessThan(path.toDeg);
  });

  test("cada chispa se enciende justo cuando la estrella pasa por su lugar", () => {
    for (const spark of sparks) {
      expect(spark.delayMs).toBeCloseTo(
        500 + scene.flightMs * ARC_PART * fractionOf(spark.angleDeg),
        5,
      );
    }
  });

  test("hay chispas blancas (antes del cambio de color) y del color del rango (después)", () => {
    for (let i = 1; i < sparks.length; i++) {
      if (sparks[i - 1]?.colored) expect(sparks[i]?.colored).toBe(true);
    }
    for (const spark of sparks) {
      const flight = ARC_PART * fractionOf(spark.angleDeg);
      if (Math.abs(flight - COLOR_AT) > 1e-6) expect(spark.colored).toBe(flight > COLOR_AT);
    }
    expect(sparks.some((spark) => spark.colored)).toBe(true);
    expect(sparks.some((spark) => !spark.colored)).toBe(true);
  });

  test("se desvían poco de la trayectoria y siempre igual (sin azar)", () => {
    for (const spark of sparks) expect(Math.abs(spark.jitterPx)).toBeLessThanOrEqual(14);
    expect(starSparks(scene, path)).toEqual(sparks);
  });
});
