import { rankIndex, type Rank } from "@/lib/roulette";

/** Tiempos fijos de la escena; el resto es el vuelo de la estrella. Coinciden con app.css (`.wish`). */
const LAUNCH_MS = 500; // el orbe sale disparado y el cielo se oscurece
const FLASH_MS = 800; // destello final

/** Qué parte del vuelo es la curva; el resto, la estrella viene hacia la pantalla. Coincide con app.css. */
export const ARC_PART = 0.62;
/** En qué fracción del vuelo la estrella blanca toma el color del rango (en plena curva). */
export const COLOR_AT = 0.38;

export type StarScene = {
  /** 1 = rangos bajos (F–C), 2 = medios (B, A), 3 = altos (S, SS). */
  tier: 1 | 2 | 3;
  totalMs: number;
  flightMs: number;
  /** Diámetro de la cabeza y grosor de la estela. */
  sizePx: number;
  sparks: number;
};

const SCENES: Record<1 | 2 | 3, Omit<StarScene, "tier" | "flightMs">> = {
  1: { totalMs: 2400, sizePx: 14, sparks: 10 },
  2: { totalMs: 3600, sizePx: 20, sparks: 16 },
  3: { totalMs: 5200, sizePx: 28, sparks: 24 },
};

/** Cuánto dura y qué tan grande es la escena: más larga y vistosa cuanto más alto el rango. */
export function starScene(rank: Rank): StarScene {
  const index = rankIndex(rank);
  const tier = index >= rankIndex("S") ? 3 : index >= rankIndex("B") ? 2 : 1;
  const scene = SCENES[tier];
  return { tier, ...scene, flightMs: scene.totalMs - LAUNCH_MS - FLASH_MS };
}

export type StarPath = {
  /** Centro del arco de círculo que recorre la estrella, en píxeles de pantalla. */
  centerX: number;
  centerY: number;
  radius: number;
  /** Ángulos (grados, sentido horario, 0 = hacia la derecha) donde empieza y termina la curva. */
  fromDeg: number;
  toDeg: number;
  /** Cuánto crece la cabeza al final para llenar la pantalla. */
  nearScale: number;
};

/**
 * La curva de la estrella para una pantalla dada: sale de la esquina inferior izquierda (desde debajo del borde),
 * sube derecho y se va acostando hacia la derecha hasta un punto un poco por encima del centro. Es un arco de círculo
 * con el centro a la altura de la salida, así la estrella arranca en vertical y nunca se sale por el costado.
 */
export function starPath(width: number, height: number, sizePx: number): StarPath {
  const start = { x: 0.06 * width, y: 1.05 * height };
  const end = { x: 0.5 * width, y: 0.42 * height };
  const rise = start.y - end.y;
  const centerX = (end.x * end.x - start.x * start.x + rise * rise) / (2 * (end.x - start.x));
  const centerY = start.y;
  const radius = centerX - start.x;
  const fromDeg = 180; // la salida queda justo a la izquierda del centro del arco
  let toDeg = (Math.atan2(end.y - centerY, end.x - centerX) * 180) / Math.PI;
  if (toDeg < fromDeg) toDeg += 360; // siempre gira en sentido horario: la estela queda detrás
  return {
    centerX,
    centerY,
    radius,
    fromDeg,
    toDeg,
    nearScale: Math.ceil((Math.hypot(width, height) / sizePx) * 1.1),
  };
}

export type Spark = {
  /** Lugar del arco donde queda la chispa. */
  angleDeg: number;
  /** Cuándo se enciende: cuando la estrella pasa por ahí. */
  delayMs: number;
  /** Desvío hacia adentro o afuera del arco. */
  jitterPx: number;
  /** false = blanca (antes del cambio de color). */
  colored: boolean;
};

/** Las chispas que la estrella va dejando en la curva. Sin azar: la misma escena da siempre las mismas. */
export function starSparks(scene: StarScene, path: StarPath): Spark[] {
  const span = path.toDeg - path.fromDeg;
  return Array.from({ length: scene.sparks }, (_, index) => {
    // Repartidas en el tramo visible de la curva (del 12 % al 96 %)
    const fraction = 0.12 + (0.84 * (index + 0.5)) / scene.sparks;
    return {
      angleDeg: path.fromDeg + span * fraction,
      delayMs: LAUNCH_MS + scene.flightMs * ARC_PART * fraction,
      jitterPx: (((index * 7) % 5) - 2) * 6,
      colored: ARC_PART * fraction >= COLOR_AT,
    };
  });
}
