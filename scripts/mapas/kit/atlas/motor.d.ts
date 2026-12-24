// Lo que la wiki usa de motor.js (src/lib/atlas/view.ts). La herramienta de escritorio no lee este archivo.
export const W: number;
export const H: number;

export type Point = [number, number];
export type Camera = { x: number; y: number; k: number };

export type EnginePlace = {
  id: string;
  nombre: string;
  tipo: string;
  pieza: string;
  x: number;
  y: number;
  ancho: number;
  v?: number;
  visto: boolean;
};
export type EngineZone = {
  clave: string;
  nombre: string;
  color: string;
  puntos: Point[];
  rotulo?: Point;
  relleno?: number;
  libre?: boolean;
  visto: boolean;
};
export type EngineIsland = { id: string; nombre: string; costa: Point[][]; visto: boolean };
export type EngineRoad = { de: string; a: string; por: Point[]; visto: boolean };
export type EngineRecipe = {
  nombre: string;
  relleno?: number;
  relieve: { pieza: string; x: number; y: number; ancho: number; v?: number }[];
  calles: { ancho: number; puntos: Point[] }[];
  muros: { puntos: Point[]; alto?: number; torre?: number; cerrado?: boolean; estilo?: string }[];
  lugares: EnginePlace[];
  zonas: EngineZone[];
  caminos: EngineRoad[];
  islas: EngineIsland[];
};
export type EngineNode = {
  en?: string;
  centro?: Point;
  escala?: number;
  zona?: string;
  lugar?: string;
};
export type EngineData = {
  atlas: { raiz: string; mapas: Record<string, EngineNode> };
  mapas: Record<
    string,
    { receta: EngineRecipe; islas: Record<string, number[]>; suelo: string | number }
  >;
  piezas: Record<string, { archivos: { f: string; w: number; h: number }[] }>;
};
export type EngineHit = {
  m: string;
  k: string;
  o: EnginePlace | EngineZone | EngineIsland | EngineRoad;
};

export class Motor {
  constructor(datos: EngineData, ruta?: string);
  /** Cuántos suelos grandes se guardan en memoria. */
  tope?: number;
  raiz: string;
  R: Record<string, EngineRecipe>;
  A: Record<string, { x: number; y: number; s: number }>;
  arbol: Record<string, EngineNode>;
  hijos: Record<string, string[]>;
  alCargar: () => void;
  falla?: () => void;
  urlPieza(archivo: string): string;
  urlSuelo(mapa: string): string;
  urlIsla(mapa: string, isla: string): string;
  aMundo(mapa: string, p: Point): Point;
  marco(mapa: string): { x: number; y: number; w: number; h: number };
  dueno(mapa: string, x: number, y: number): string | null;
  lugar(mapa: string, id: string): EnginePlace | undefined;
  mapaEn(q: Point): string;
  golpe(px: number, py: number, q: Point, opciones?: { solo?: string[] }): EngineHit | null;
  tira(mapa: string): void;
  /** Se queda con las imágenes que ya bajó otro motor de los mismos mapas. */
  hereda(otro: Motor): void;
  pinta(
    x: CanvasRenderingContext2D,
    ancho: number,
    alto: number,
    cam: Camera,
    opciones?: { jugador?: boolean; dpr?: number },
  ): boolean;
}
