// Datos del motor de superficie (lienzo y árbol de relaciones). Sin React ni DOM: el que use el
// componente traduce sus filas de la base a estas formas.

export type Point = { x: number; y: number };
export type Size = { w: number; h: number };
export type Rect = Point & Size;

/** Colores de una conexión: nombres del tema, nunca valores. El cálido queda para lo elegido. */
export const SURFACE_COLORS = ["muted", "link", "success", "warning", "danger"] as const;
export type SurfaceColor = (typeof SURFACE_COLORS)[number];

export const DIRECTIONS = ["none", "forward", "both"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export type SurfaceNode = {
  id: string;
  /** Esquina superior izquierda, en coordenadas de la superficie. */
  x: number;
  y: number;
  /** Nombre para el teclado, el lector de pantalla y la vista de lista. */
  title: string;
};

export type SurfaceEdge = {
  id: string;
  from: string;
  to: string;
  /** Texto libre; vacío = se muestra el nombre del tipo (si tiene). */
  label?: string | null;
  /** Tipo de vínculo de la plantilla del árbol (ver templates.ts). */
  type?: string | null;
  /** Color elegido a mano en un lienzo; en un árbol manda el del tipo. */
  color?: SurfaceColor | null;
  direction?: Direction | null;
};

export type EdgeChanges = Partial<Omit<SurfaceEdge, "id">>;
export type NodeMove = { id: string; x: number; y: number };
