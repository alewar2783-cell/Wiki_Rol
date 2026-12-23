// Los [[enlaces]] escritos en un texto simple (la descripción de una habilidad u objeto): se leen como
// en Obsidian, [[Página#título|texto]]. Lo que no lleva a una página que quien mira ve queda como texto.

export type TextLinkPiece = { text: string } | { target: string; label: string };
/** Título normalizado → la página a la que lleva. */
export type TextLinks = Record<string, { id: string; title: string }>;

type TreeLike = { id: string; title: string; children: readonly TreeLike[] };

const LINK = /(!?)\[\[([^[\]\n]+)\]\]/g;

/** "Mímicos" y "mimicos" son la misma página. */
export const linkKey = (title: string) =>
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** El texto en partes. Un incrustado (`![[foto.png]]`) no se dibuja: en un texto simple no hay dónde. */
export function textLinkPieces(text: string): TextLinkPiece[] {
  const pieces: TextLinkPiece[] = [];
  const push = (value: string) => {
    if (value) pieces.push({ text: value });
  };
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    push(text.slice(last, match.index));
    last = match.index + match[0].length;
    if (match[1]) continue;
    // (dentro de una tabla de Obsidian la barra viene escapada: «\|»)
    const [path = "", ...rest] = match[2]!.replace(/\\\|/g, "|").split("|");
    const [page = "", anchor = ""] = path.split("#");
    const target = page.split("/").pop()!.trim();
    const label = rest.join("|").trim() || target || anchor.trim();
    if (target) pieces.push({ target, label });
    else push(label);
  }
  push(text.slice(last));
  return pieces;
}

/** El mismo texto para leer, sin corchetes: para resúmenes y textos cortados. */
export function withoutLinkMarks(text: string): string {
  if (!text.includes("[[")) return text;
  return textLinkPieces(text)
    .map((piece) => ("text" in piece ? piece.text : piece.label))
    .join("");
}

/**
 * A qué página lleva cada enlace de estos textos, entre las del árbol que ve quien mira. Si hay dos con
 * el mismo título gana la que cuelga de `rootId` (las notas del personaje, antes que las del mundo).
 */
export function resolveTextLinks(
  texts: readonly string[],
  tree: readonly TreeLike[],
  rootId: string,
): TextLinks {
  const wanted = new Set(
    texts.flatMap((text) =>
      textLinkPieces(text).flatMap((piece) => ("target" in piece ? [linkKey(piece.target)] : [])),
    ),
  );
  const found = new Map<string, { id: string; title: string; own: boolean }>();
  const visit = (nodes: readonly TreeLike[], own: boolean) => {
    for (const node of nodes) {
      const inside = own || node.id === rootId;
      const key = linkKey(node.title);
      const previous = found.get(key);
      if (wanted.has(key) && (!previous || (inside && !previous.own)))
        found.set(key, { id: node.id, title: node.title, own: inside });
      visit(node.children, inside);
    }
  };
  if (wanted.size > 0) visit(tree, false);
  return Object.fromEntries([...found].map(([key, { id, title }]) => [key, { id, title }]));
}
