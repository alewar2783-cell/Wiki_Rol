// La forma de las copias de lectura, sin nada más: la usan también el dispositivo y la app sin conexión (src/sin-conexion).
// Las arma reading-copy.ts, en el servidor.

export type CopyBlock = {
  /** Cómo se dibuja. */
  kind:
    | "text"
    | "h1"
    | "h2"
    | "h3"
    | "quote"
    | "code"
    | "bullet"
    | "number"
    | "todo"
    | "divider"
    | "table"
    | "panel"
    | "toggle"
    | "group"
    | "note"
    | "image";
  text?: string;
  /** La imagen que hay que bajar aparte (solo en la ficha y el diario). */
  asset?: string;
  /** El número de un elemento de lista numerada. */
  n?: number;
  checked?: boolean;
  header?: boolean;
  rows?: string[][];
  /** R-02: lo ve la persona, pero no su personaje activo. */
  unknown?: true;
  /** La copia del GM: no todos los jugadores lo ven. */
  secret?: true;
  children?: CopyBlock[];
  /** Solo en mi diario: se puede cambiar sin conexión (T6b). `seen` es la versión que se vio; `closed`, que es privado. */
  edit?: { id: string; seen: string; closed?: true };
};

export type CopyFact = {
  section: string | null;
  label: string;
  value: string;
  unknown?: true;
  secret?: true;
};

export type CopyContent = {
  worldName: string;
  worldSlug: string;
  title: string;
  unknown?: true;
  secret?: true;
  facts: CopyFact[];
  blocks: CopyBlock[];
};

/** Lo que responde la ruta de la copia. `account` dice de quién es: el dispositivo no la guarda si no coincide. */
export type ReadingCopy = CopyContent & { account: string; id: string; version: string };

/** Las imágenes que nombran unos bloques. */
export function copyImages(blocks: readonly CopyBlock[]): string[] {
  return blocks.flatMap((block) => [
    ...(block.asset ? [block.asset] : []),
    ...copyImages(block.children ?? []),
  ]);
}
