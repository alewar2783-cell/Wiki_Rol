// Las tiradas escritas en un texto común: «[Daño: 2d8 + @fuerza]», como en los bloques de las páginas.

export type TextPiece = { text: string } | { label: string; formula: string };

const ROLL = /\[([^[\]:]{1,60}):\s*([^[\]]{1,200})\]/g;
// Sin un dado adentro es un corchete cualquiera («[Nota: ver página 3]») y queda como está
const HAS_DICE = /(^|[^\p{L}\d_@])\d*d\d+/iu;

/** Parte el texto en lo que se lee y lo que se tira. */
export function textRolls(text: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  let from = 0;
  for (const match of text.matchAll(ROLL)) {
    const label = match[1]!.trim();
    const formula = match[2]!.trim();
    if (!label || !HAS_DICE.test(formula)) continue;
    if (match.index > from) pieces.push({ text: text.slice(from, match.index) });
    pieces.push({ label, formula });
    from = match.index + match[0].length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}
