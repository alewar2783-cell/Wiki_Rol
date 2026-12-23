import type { PanelKind } from "./routes";

/** Algo del mundo que se puede abrir, poner en una pestaña o en los accesos. El servidor manda solo lo que la persona ve. */
export type Card = {
  href: string;
  title: string;
  kind: PanelKind | "folder" | "collection";
  /** El id completo de una página (para pedir su grafo). */
  id?: string;
  /** La página de una ficha de personaje: es lo que se pone en un lienzo. Solo le llega al GM. */
  pageId?: string;
  /** Una línea chica debajo del nombre. */
  note?: string;
  /** El ícono propio de una página (una imagen o un símbolo). */
  icon?: string | null;
  /** Marcas que solo le llegan al GM. */
  visibility?: "all" | "gm" | "custom" | "private" | null;
  /** El personaje activo no lo conoce (R-02). */
  unknown?: boolean;
  /** No aparece en la lista general: es una herramienta, no contenido. */
  tool?: boolean;
  /** Pertenece a Personajes (ficha, diario, lo que cuelga de ellos): no sale en la Wiki. */
  apart?: boolean;
};

/** `folder`: se dibuja como carpeta que se abre y se cierra (cerrada al principio). */
export type CardGroup = {
  title: string;
  cards: Card[];
  folder?: boolean;
  /** Se completa con el menú, que llega aparte. */
  fill?: "diaries";
};

export type SectionId = "wiki" | "people" | "world" | "dungeons" | "requests";

/** Un apartado de la barra: la misma lista con distinto recorte. */
export type Section = {
  id: SectionId;
  title: string;
  groups: CardGroup[];
  /** Pendientes (solo el GM). */
  count?: number;
};
