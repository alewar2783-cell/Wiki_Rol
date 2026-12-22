// El equipamiento por zonas, a los dos lados de la figura: Cabeza, Cuerpo y Brazos a la izquierda;
// Armas, Piernas y Reliquias a la derecha. Cada espacio cae en una zona por su nombre; lo que no se
// reconoce va a Reliquias (la zona de lo suelto).

export const ZONES = ["cabeza", "cuerpo", "brazos", "armas", "piernas", "reliquias"] as const;
export type EquipmentZone = (typeof ZONES)[number];

const RULES: readonly [EquipmentZone, RegExp][] = [
  ["armas", /\b(arma|armas|escudo|mano (principal|secundaria|derecha|izquierda))\b/],
  ["reliquias", /\breliquia/],
  ["cabeza", /\b(casco|cabeza|lentes?|gorros?|mascara|corona|sombrero|ojos?)\b/],
  ["brazos", /\b(brazos?|coderas?|antebrazos?|guantes?|manos|anillos?|brazaletes?|pulseras?)\b/],
  ["piernas", /\b(grebas?|rodilleras?|pantorrillas?|botas?|piernas?|pies|tobilleras?)\b/],
  [
    "cuerpo",
    /\b(cuello|pechera|pecho|espaldar|abdomen|hombreras?|colgantes?|capa|torso|cinturon|armadura)\b/,
  ],
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_/]/g, " ");
}

function zoneMatch(text: string): EquipmentZone | null {
  const name = normalize(text);
  for (const [zone, rule] of RULES) if (rule.test(name)) return zone;
  return null;
}

/** La zona de un espacio, por su nombre. */
export function zoneOf(slotLabel: string): EquipmentZone {
  return zoneMatch(slotLabel) ?? "reliquias";
}

/**
 * La zona de un objeto equipado sin espacio: un arma o una reliquia, por su tipo; lo demás, por su
 * nombre («Botas Mímico» a Piernas, «Anillo de daño» a Brazos).
 */
export function itemZone(item: { name: string; types: readonly string[] }): EquipmentZone {
  const types = item.types.map(normalize);
  if (types.some((type) => /\barmas?\b/.test(type))) return "armas";
  if (types.some((type) => /\breliquias?\b/.test(type))) return "reliquias";
  return zoneMatch(item.name) ?? "reliquias";
}
