// Activa o Pasiva. La habilidad puede tenerlo guardado; si no, se deduce del texto: lo que dice
// «pasiva» es pasiva; lo que dice «activa», cuesta algo o tiene usos, activa; lo demás, sin decidir.

export type AbilityNature = "active" | "passive";

const PASSIVE = /\bpasiv[ao]s?\b/;
const ACTIVE =
  /\bactiv[ao]s?\b|\b(cuesta|gasta|consume|lanza|invoca)\b|\bpor (turno|ronda|d[ií]a|combate)\b/;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Lo que dice el texto; nulo si no alcanza para saber. */
export function guessNature(
  text: string,
  { hasCost = false, hasUses = false }: { hasCost?: boolean; hasUses?: boolean } = {},
): AbilityNature | null {
  const words = normalize(text);
  if (PASSIVE.test(words)) return "passive";
  if (hasCost || hasUses || ACTIVE.test(words)) return "active";
  return null;
}

/** Lo guardado o, si no hay, lo que se deduce. */
export function natureOf(ability: {
  nature?: AbilityNature | null;
  description: string;
  costs?: readonly unknown[];
  usesMax?: number | null;
}): AbilityNature | null {
  return (
    ability.nature ??
    guessNature(ability.description, {
      hasCost: (ability.costs?.length ?? 0) > 0,
      hasUses: ability.usesMax !== null && ability.usesMax !== undefined,
    })
  );
}
