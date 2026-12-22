// Las físicas del grafo (mockup v3c, como Obsidian): las páginas se repelen, cada conexión es un resorte y una gravedad suave
// las junta. Cuentas puras: el lienzo pone las posiciones y las vuelve a leer en cada cuadro.
//
// El lienzo arranca ya acomodado por `fcose`. Ese acomodo se toma como el punto de reposo (`restingForces`): así, con las
// fuerzas de fábrica, nada se mueve solo; se mueve al arrastrar una página o al cambiar una fuerza.

export type GraphForces = {
  /** Cuánto se repelen las páginas. */
  repulsion: number;
  /** Cuánto tira cada conexión. */
  link: number;
  /** El largo al que tiende cada conexión. */
  length: number;
  /** Cuánto se juntan hacia el centro. */
  gravity: number;
  /** Las uniones con más peso son más cortas y tiran más. */
  weights: boolean;
};

export const DEFAULT_FORCES: GraphForces = {
  repulsion: 1,
  link: 1,
  length: 90,
  gravity: 1,
  weights: true,
};

export const FORCE_RANGES = {
  repulsion: { min: 0, max: 3, step: 0.1 },
  link: { min: 0, max: 3, step: 0.1 },
  length: { min: 30, max: 240, step: 10 },
  gravity: { min: 0, max: 3, step: 0.1 },
} as const;

/** Con más páginas que estas, las cuentas de cada cuadro ya no llegan a tiempo: no hay físicas. */
export const PHYSICS_MAX_NODES = 400;
/** Por debajo de este calor el grafo está quieto. */
export const COLD = 0.02;

const REPULSION = 900;
const REPULSION_REACH = 400;
const SPRING = 0.03;
const GRAVITY = 0.004;
const DAMPING = 0.8;
const COOLING = 0.985;
const MAX_SPEED = 30;

export type Body = { x: number; y: number; vx: number; vy: number; fixed: boolean };
export type Spring = { a: number; b: number; weight: number };
export type Point = { x: number; y: number };

export const centerOf = (bodies: readonly Point[]): Point => ({
  x: bodies.reduce((sum, one) => sum + one.x, 0) / Math.max(bodies.length, 1),
  y: bodies.reduce((sum, one) => sum + one.y, 0) / Math.max(bodies.length, 1),
});

/** La fuerza que recibe cada página con el acomodo actual. */
export function netForces(
  bodies: readonly Point[],
  springs: readonly Spring[],
  forces: GraphForces,
  center: Point,
): Point[] {
  const net = bodies.map((one) => ({
    x: (center.x - one.x) * GRAVITY * forces.gravity,
    y: (center.y - one.y) * GRAVITY * forces.gravity,
  }));
  bodies.forEach((a, i) => {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const square = dx * dx + dy * dy;
      if (square > REPULSION_REACH ** 2) continue;
      // Dos páginas en el mismo punto se separan de lado
      const distance = Math.max(Math.sqrt(square), 1);
      const push = (forces.repulsion * REPULSION) / Math.max(square, 100);
      const ux = square === 0 ? 1 : dx / distance;
      const uy = square === 0 ? 0 : dy / distance;
      net[i]!.x -= ux * push;
      net[i]!.y -= uy * push;
      net[j]!.x += ux * push;
      net[j]!.y += uy * push;
    }
  });
  for (const { a, b, weight } of springs) {
    const from = bodies[a]!;
    const to = bodies[b]!;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    const factor = forces.weights ? Math.sqrt(weight) : 1;
    const pull = ((distance - forces.length / factor) * SPRING * forces.link * factor) / distance;
    net[a]!.x += dx * pull;
    net[a]!.y += dy * pull;
    net[b]!.x -= dx * pull;
    net[b]!.y -= dy * pull;
  }
  return net;
}

/** Las fuerzas que se restan para que el acomodo de partida quede en reposo con las fuerzas de fábrica. */
export const restingForces = (
  bodies: readonly Point[],
  springs: readonly Spring[],
  center: Point,
): Point[] => netForces(bodies, springs, DEFAULT_FORCES, center);

/** Avanza un cuadro (mueve `bodies`) y devuelve el calor que queda. Las páginas fijas no se mueven. */
export function stepForces(
  bodies: Body[],
  springs: readonly Spring[],
  forces: GraphForces,
  center: Point,
  resting: readonly Point[],
  heat: number,
): number {
  const net = netForces(bodies, springs, forces, center);
  bodies.forEach((body, index) => {
    if (body.fixed) {
      body.vx = 0;
      body.vy = 0;
      return;
    }
    body.vx = (body.vx + net[index]!.x - (resting[index]?.x ?? 0)) * DAMPING;
    body.vy = (body.vy + net[index]!.y - (resting[index]?.y ?? 0)) * DAMPING;
    const speed = Math.hypot(body.vx, body.vy);
    const limit = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
    body.vx *= limit;
    body.vy *= limit;
    body.x += body.vx * heat;
    body.y += body.vy * heat;
  });
  const next = heat * COOLING;
  return next < COLD ? 0 : next;
}
