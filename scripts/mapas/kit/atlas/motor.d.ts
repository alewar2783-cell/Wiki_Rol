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
export type EnginePiece = { pieza: string; x: number; y: number; ancho: number; v?: number };
export type EngineStreet = { ancho: number; puntos: Point[] };
export type EngineWall = {
  puntos: Point[];
  alto?: number;
  torre?: number;
  cerrado?: boolean;
  estilo?: string;
};
export type EngineRecipe = {
  nombre: string;
  relleno?: number;
  relieve: EnginePiece[];
  calles: EngineStreet[];
  muros: EngineWall[];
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
type InMap<K extends string, O> = { m: string; k: K; o: O };
export type EngineHit =
  | InMap<"lugares", EnginePlace>
  | InMap<"zonas", EngineZone>
  | InMap<"islas", EngineIsland>
  | InMap<"caminos", EngineRoad>
  | InMap<"relieve", EnginePiece>
  | InMap<"calles", EngineStreet>
  | InMap<"muros", EngineWall>;

/** Pasa una curva suave por esos puntos. */
export function curva(puntos: Point[], n?: number): Point[];
/** A cuánto queda un punto de una línea. */
export function aTrazo(linea: Point[], x: number, y: number): number;

export class Motor {
  constructor(datos: EngineData, ruta?: string);
  /** Cuántos suelos grandes se guardan en memoria. */
  tope?: number;
  /** Nada se edita: caminos y calles se calculan una sola vez, no en cada cuadro. */
  fijo: boolean;
  /** Los suelos ya pedidos, por mapa y tamaño («mapa:1» o «mapa:2»). `b`: la imagen, cuando llegó. */
  suelos: Record<string, { b?: ImageBitmap }>;
  raiz: string;
  R: Record<string, EngineRecipe>;
  A: Record<string, { x: number; y: number; s: number }>;
  arbol: Record<string, EngineNode>;
  hijos: Record<string, string[]>;
  /** Lo que se dibujó la última vez, con su lugar en la pantalla. */
  vistos: (EngineHit & { sx?: number; sy?: number; sw?: number; sh?: number })[];
  /** Cuánto se ve cada mapa en este momento, de 0 a 1. */
  a?: Record<string, number>;
  /** Cambia cuando cambian las zonas: con eso se rehacen las máscaras y los dueños. */
  vers: number;
  alCargar: () => void;
  falla?: () => void;
  urlPieza(archivo: string): string;
  urlSuelo(mapa: string): string;
  urlIsla(mapa: string, isla: string): string;
  aMundo(mapa: string, p: Point): Point;
  aMapa(mapa: string, q: Point): Point;
  /** Por dónde pasa un camino, en el mundo. */
  camino(mapa: string, camino: EngineRoad, a: Record<string, number>): Point[] | null;
  /** El dibujo de una pieza. `lista`: ya se bajó. */
  sprite(
    pieza: string,
    v?: number,
  ): { i: HTMLImageElement & { lista?: boolean }; a: { w: number; h: number } } | null;
  marco(mapa: string): { x: number; y: number; w: number; h: number };
  dueno(mapa: string, x: number, y: number): string | null;
  lugar(mapa: string, id: string): EnginePlace | undefined;
  mapaEn(q: Point): string;
  golpe(
    px: number,
    py: number,
    q: Point,
    opciones?: { solo?: string[]; margen?: number },
  ): EngineHit | null;
  tira(mapa: string): void;
  /** Se queda con las imágenes que ya bajó otro motor de los mismos mapas. */
  hereda(otro: Motor): void;
  pinta(
    x: CanvasRenderingContext2D,
    ancho: number,
    alto: number,
    cam: Camera,
    opciones?: {
      jugador?: boolean;
      dpr?: number;
      sel?: { o: EngineHit["o"] }[] | null;
      /** En pleno gesto: no pide los suelos grandes que faltan. */
      apuro?: boolean;
    },
  ): boolean;
}
