import { HEX_COLOR } from "./schema";

// El vidrio (sistema de diseño v2): los paneles dejan ver, muy difusa, la imagen del mundo que está detrás. Para que el
// texto se lea sobre cualquier imagen, el velo del fondo nunca baja de un mínimo fijo (decisión del dueño, 2026-12-20:
// «siempre oscurecido», no se configura por mundo). Las cuentas de acá las usa la prueba de contraste.

export const GLASS = {
  /** Cuánto del color del lienzo lleva un panel (el resto es la escena). */
  panel: 72,
  /** Popups, menús y la barra del celular: casi opacos. */
  strong: 95,
  /** El velo mínimo, en %, del color de fondo sobre la imagen del mundo. */
  minVeil: 60,
} as const;

/** El velo que se usa de verdad: el del tema, pero nunca menos que el mínimo. */
export const effectiveVeil = (veil: number) => Math.max(veil, GLASS.minVeil);

const rgb = (hex: string): [number, number, number] => {
  if (!HEX_COLOR.test(hex)) return [0, 0, 0];
  const at = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return [at(1), at(3), at(5)];
};

const toHex = (channels: number[]) =>
  `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/** `color-mix(in srgb, a pct%, b)`, en hex. */
export function mixHex(a: string, b: string, pct: number): string {
  const [ra, ga, ba] = rgb(a);
  const [rb, gb, bb] = rgb(b);
  const t = pct / 100;
  return toHex([ra * t + rb * (1 - t), ga * t + gb * (1 - t), ba * t + bb * (1 - t)]);
}

/** El color que queda detrás del texto de un panel de vidrio, con una imagen dada y el velo efectivo. */
export function glassOver(canvas: string, bg: string, image: string, veil: number): string {
  const scene = mixHex(bg, image, effectiveVeil(veil));
  return mixHex(canvas, scene, GLASS.panel);
}
